// js/views/quiz.js — Practice mode (instant feedback) + Timed Test mode (countdown, palette, auto-submit)
import { $, $$, esc, toast, fmtTime } from "../core/dom.js";
import { getNode, kidsOf, getQuestionCount } from "../core/store.js";
import { MAX_Q, clampCount, lastCount, countPickerHTML, mountCountPicker } from "../core/countpick.js";
import { getExamSyllabus, buildExamTest, examShares, sectionLabel } from "../core/exams.js";
import { recordAttempt } from "../core/stats.js";
import { pickQuestions, markSeen } from "../core/picks.js";
import { getQuestionGraph } from "../core/graphs.js";
import { isSaved, saveBookmark, removeBookmark } from "../core/bookmarks.js";
import { feedback } from "../core/feedback.js";
import { clearProgress } from "../core/progress.js";
import { isDoubleQuestion, prettyStatements } from "../core/mcq.js";
import { renderGraph, destroyGraphs } from "../components/graph-view.js";
import { db, doc, collection, getDocs, query, limit, setDoc, deleteDoc, writeBatch } from "../core/firebase.js";

let session = null;
let timer = null;
let advanceTimer = null;
let finishing = false;
let loadedUid = null;
const marks = { bm: new Map(), wrong: new Map() };
const letters = "ABCDE";

const QUICK_MINUTES = [0, 5, 10, 15, 20, 30];

export default async function () {
  const params = Object.fromEntries(new URLSearchParams(location.hash.split("?")[1] || ""));
  const key = location.hash;

  await ensureMarksLoaded();

  if (window.__customSession) {
    clearAdvanceTimer();
    session = { ...window.__customSession };
    window.__customSession = null;
    session.answers = session.answers || {};
    session.idx = session.idx || 0;
    session.maxIdx = session.maxIdx || 0;
    session.limitSec = Math.max(0, Number(session.limitSec) || 0);
    session.key = key;
    session.startedAt = 0;
    session.needsStartPopup = true;
  } else if (needsSetup(params)) {
    // practice / syllabus test opened without a question count: ask for it first
    stopTimer();
    clearAdvanceTimer();
    session = null;
    return await setupView(params);
  } else if (!session || session.key !== key) {
    stopTimer();
    clearAdvanceTimer();
    session = null;
    await startSession(params);
    if (session) {
      session.key = key;
      session.startedAt = 0;
      session.needsStartPopup = true;
    }
  }

  if (!session) return { html: "", mount() {} };
  return {
    html: renderQuiz(),
    mount: (root) => {
      mountQuiz(root);
      if (session.needsStartPopup) {
        openStartTimerPopup(root);
      } else {
        startTimer();
      }
    },
  };
}

async function ensureMarksLoaded() {
  const uid = window.__ctx?.user?.uid;
  if (!uid || loadedUid === uid) return;
  loadedUid = uid;
  marks.bm.clear();
  marks.wrong.clear();
  try {
    const [bmSnap, wrongSnap] = await Promise.all([
      getDocs(query(collection(db, "users", uid, "bookmarks"), limit(300))),
      getDocs(query(collection(db, "users", uid, "wrong"), limit(300))),
    ]);
    bmSnap.forEach((d) => { if (isSaved(d.data())) marks.bm.set(d.id, d.data()); });
    wrongSnap.forEach((d) => marks.wrong.set(d.id, d.data()));
  } catch (e) {
    console.warn("[quiz marks]", e);
  }
}

/* ---------------- starting ---------------- */
function announce(info) {
  if (!info) return;
  if (info.repeated && !info.fresh) {
    toast("You've seen every question here - starting a fresh round (oldest first).", "warn");
  } else if (info.repeated) {
    toast(`${info.repeated} question(s) repeated - you've covered almost everything in this selection.`, "warn");
  }
}

/* ---------------- "how many questions?" step ---------------- */
const needsSetup = (p) => (p.topic || p.exam || p.id) && !p.n;

async function setupView(params) {
  const topicId = params.topic || params.id;
  let title, kind, pills = "", available = null, note = "", preset = null;

  if (params.exam) {
    const ex = await getExamSyllabus(params.exam);
    if (!ex || ex.status === "archived") {
      toast("That test is not available.", "warn");
      location.hash = "#/exams";
      return { html: "", mount() {} };
    }
    title = ex.name; kind = "Syllabus test";
    if (ex.defaultCount) preset = clampCount(ex.defaultCount);
    pills = examShares(ex).map(({ s, pct }) => `<span>${esc(sectionLabel(s))} ${pct}%</span>`).join("");
    note = `<p class="muted" style="margin:.2rem 0 0">Every question comes from this syllabus only.</p>`;
  } else {
    const node = getNode(topicId);
    title = params.name || node?.name || "Practice";
    kind = node?.level ? `Practice · ${node.level}` : "Practice";
    const q = node ? getQuestionCount(node.id) : 0;
    available = q > 0 ? q : null;
    if (available) pills = `<span>${available} questions available</span>`;
  }

  const start = preset || lastCount(20);
  const html = `
    <button class="back" id="qsBack">← Back</button>
    <section class="bhead" style="--fg:#6366f1"><div class="bhead-ic">🎯</div>
      <div class="bhead-t"><small>${esc(kind)}</small><h1>${esc(title)}</h1>
        <div class="bhead-pills">${pills}</div></div></section>
    ${note}
    <h2 class="section-title">How many questions?</h2>
    <div class="card" style="padding:1.1rem 1.2rem">${countPickerHTML({ id: "qsCount", value: start, available })}</div>
    <div class="dock card-3d" style="position:static"><div><b id="qsN">${clampCount(start, available)}</b> questions<small class="muted"> · max ${MAX_Q}</small></div>
      <button class="btn btn-3d" id="qsGo">Continue →</button></div>`;

  return {
    html,
    mount: (root) => {
      const picker = mountCountPicker(root, { id: "qsCount", onChange: (n) => { root.querySelector("#qsN").textContent = n; } });
      root.querySelector("#qsBack").onclick = () => history.length > 1 ? history.back() : (location.hash = "#/home");
      root.querySelector("#qsGo").onclick = () => {
        const n = picker.get();
        try { localStorage.setItem("qn", String(n)); } catch { /* ignore */ }
        const base = location.hash.split("?")[0];
        const q = new URLSearchParams(location.hash.split("?")[1] || "");
        q.set("n", String(n));
        if (params.id && !params.topic) { q.set("topic", params.id); q.delete("id"); }
        location.hash = `${base}?${q.toString()}`;
      };
    },
  };
}

async function startSession(params) {
  const uid = window.__ctx.user.uid;
  const requestedSec = Math.max(0, Number(params.timer || params.limitSec || 0) || 0);
  const n = clampCount(params.n || 25);

  if (params.quick) {
    // Random questions from every board used to mix unrelated subjects. Choose a syllabus instead.
    toast("Pick an exam syllabus so you only get questions from your own subjects.", "warn");
    location.hash = "#/exams";
    return;
  }

  if (params.exam) {
    const ex = await getExamSyllabus(params.exam);
    if (!ex) { toast("That test no longer exists.", "warn"); location.hash = "#/exams"; return; }
    const built = await buildExamTest(ex, n, { uid });
    if (!built.qs.length) {
      toast("No questions are available for this syllabus yet.", "warn");
      location.hash = "#/exams";
      return;
    }
    if (built.short) toast(`Only ${built.qs.length} questions exist for this syllabus right now.`, "warn");
    try { localStorage.setItem("examTrack", ex.id); } catch { /* ignore */ }
    session = newSession("practice", `${ex.short || ex.name} · Syllabus test`, built.qs, requestedSec);
    return;
  }

  const topicId = params.topic || params.id;
  const name = params.name || getNode(topicId)?.name || "Practice";
  if (!topicId) {
    location.hash = "#/home";
    return;
  }

  // path contains the node itself, so this covers the node AND everything below it
  const info = await pickQuestions([topicId], n, { uid });
  if (!info.qs.length) {
    toast("No questions available there yet.", "warn");
    location.hash = "#/home";
    return;
  }
  announce(info);
  session = newSession("practice", name, info.qs, requestedSec);
}

function newSession(mode, title, qs, limitSec) {
  const sec = Math.max(0, Number(limitSec) || 0);
  return {
    mode,
    title,
    qs,
    answers: {},
    idx: 0,
    maxIdx: 0,
    startedAt: 0,
    limitSec: sec,
    needsStartPopup: true,
  };
}

function applyTimerAndBegin(root, nextSec) {
  if (!session) return;
  const sec = Math.max(0, Math.floor(Number(nextSec) || 0));
  stopTimer();
  session.limitSec = sec;
  session.startedAt = sec ? Date.now() : 0;
  session.needsStartPopup = false;
  rerender(root, true);
  if (sec) {
    startTimer();
  }
}

/* ---------------- start popup (quick chips + custom input, no dropdown) ---------------- */
function openStartTimerPopup(root) {
  if (!session) return;
  stopTimer();
  document.getElementById("quiz-start-popup")?.remove();

  const initialMin = session.limitSec > 0 ? Math.round((session.limitSec / 60) * 10) / 10 : "";
  const formattedCurrent = session.limitSec > 0 ? fmtTime(session.limitSec) : "No Timer (Untimed)";

  const overlay = document.createElement("div");
  overlay.id = "quiz-start-popup";
  overlay.className = "qstart-backdrop";
  overlay.innerHTML = `
    <div class="qstart-modal card" role="dialog" aria-modal="true" aria-labelledby="qstart-title">
      <div class="qstart-head">
        <div>
          <div class="muted" style="font-size:.78rem">${esc(session.title)} · ${session.qs.length} questions</div>
          <h3 id="qstart-title" style="margin:.15rem 0 0">Set Your Quiz Timer</h3>
        </div>
        <span class="qstart-current-pill" id="qstart-current">Timer: <b>${esc(formattedCurrent)}</b></span>
      </div>

      <p class="muted" style="font-size:.85rem;margin:.6rem 0 .85rem">
        Pick a quick option below or type custom minutes (leave blank or 0 for no timer).
      </p>

      <div class="qstart-chips" id="qstart-chips">
        ${QUICK_MINUTES.map((m) => {
          const active = (m === 0 && !session.limitSec) || (m > 0 && session.limitSec === m * 60);
          return `<button type="button" class="chip ${active ? "on" : ""}" data-qmin="${m}">${m === 0 ? "No Timer" : `${m} min`}</button>`;
        }).join("")}
      </div>

      <div class="qstart-custom">
        <label for="qstart-min-input">Custom minutes</label>
        <div class="qstart-input-row">
          <input
            type="number"
            id="qstart-min-input"
            min="0"
            max="300"
            step="1"
            inputmode="numeric"
            placeholder="e.g. 12"
            value="${esc(String(initialMin))}"
          />
          <span class="muted" style="font-size:.82rem">mins</span>
        </div>
      </div>

      <div class="qstart-foot">
        <button type="button" class="btn ghost" id="qstart-notimer">Start Without Timer</button>
        <button type="button" class="btn" id="qstart-go">Start Quiz →</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const input = overlay.querySelector("#qstart-min-input");
  const currentBadge = overlay.querySelector("#qstart-current b");

  const syncFromMinutes = (rawVal) => {
    const num = Math.max(0, Number(rawVal) || 0);
    const sec = Math.round(num * 60);
    currentBadge.textContent = sec > 0 ? fmtTime(sec) : "No Timer (Untimed)";
    overlay.querySelectorAll("[data-qmin]").forEach((btn) => {
      const bMin = Number(btn.dataset.qmin);
      const isMatch = (bMin === 0 && sec === 0) || (bMin > 0 && sec === bMin * 60);
      btn.classList.toggle("on", isMatch);
    });
  };

  overlay.querySelectorAll("[data-qmin]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = Number(btn.dataset.qmin);
      input.value = m === 0 ? "" : String(m);
      syncFromMinutes(m);
    });
  });

  input.addEventListener("input", () => {
    syncFromMinutes(input.value);
  });

  const closePopup = () => {
    overlay.remove();
  };

  overlay.querySelector("#qstart-notimer").addEventListener("click", () => {
    closePopup();
    applyTimerAndBegin(root, 0);
  });

  overlay.querySelector("#qstart-go").addEventListener("click", () => {
    const mins = Math.max(0, Number(input.value) || 0);
    closePopup();
    applyTimerAndBegin(root, Math.round(mins * 60));
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      overlay.querySelector("#qstart-go").click();
    }
  });
}

/* ---------------- timer ---------------- */
const leftSec = () => {
  if (!session?.limitSec || !session?.startedAt) return 0;
  return session.limitSec - Math.floor((Date.now() - session.startedAt) / 1000);
};

function stopTimer() {
  clearInterval(timer);
  timer = null;
}

function clearAdvanceTimer() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
}

function startTimer() {
  stopTimer();
  window.removeEventListener("hashchange", onLeave);
  window.addEventListener("hashchange", onLeave);
  if (!session?.limitSec) return;
  if (!session.startedAt) session.startedAt = Date.now();
  timer = setInterval(tick, 1000);
  tick();
}

function onLeave() {
  document.getElementById("quiz-start-popup")?.remove();
  if (!location.hash.startsWith("#/quiz")) {
    stopTimer();
    clearAdvanceTimer();
    destroyGraphs(document);
    window.removeEventListener("hashchange", onLeave);
  }
}

function tick() {
  if (!session || !session.limitSec) {
    stopTimer();
    return;
  }
  const left = leftSec();
  const el = document.getElementById("qtimer");
  if (el) {
    const b = el.querySelector("b");
    if (b) b.textContent = fmtTime(Math.max(0, left));
    el.classList.toggle("warn", left <= 60 && left > 15);
    el.classList.toggle("crit", left <= 15);
  }
  if (left <= 0) {
    stopTimer();
    toast("Time is up - submitting your test.", "warn");
    finish();
  }
}

/* ---------------- render ---------------- */
function ensureQuizStyles() {
  if (document.getElementById("quiz-extra-style")) return;
  const s = document.createElement("style");
  s.id = "quiz-extra-style";
  s.textContent = `
    .quiz-timer {
      display: inline-flex;
      align-items: center;
      gap: .35rem;
      padding: .2rem .7rem;
      border-radius: 999px;
      font-size: .85rem;
      font-weight: 700;
      background: rgba(99,102,241,.12);
      border: 1px solid rgba(99,102,241,.3);
      font-variant-numeric: tabular-nums;
    }
    .quiz-timer.warn { background: rgba(245,158,11,.16); border-color: rgba(245,158,11,.5); color: #b45309; }
    .quiz-timer.crit { background: rgba(239,68,68,.16); border-color: rgba(239,68,68,.55); color: #dc2626; animation: qpulse 1s ease-in-out infinite; }
    @keyframes qpulse { 50% { transform:scale(1.06); } }

    .qpalette { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: 1rem; }
    .qpalette button {
      width: 2.1rem; height: 2.1rem; border-radius: .6rem; font-weight: 700; font-size: .78rem; cursor: pointer;
      border: 1px solid rgba(148,163,184,.4); background: transparent; color: inherit;
    }
    .qpalette button.done { background: rgba(16,185,129,.16); border-color: rgba(16,185,129,.55); }
    .qpalette button.cur { outline: 2px solid #6366f1; outline-offset: 1px; }

    /* Start timer popup */
    .qstart-backdrop {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: grid;
      place-items: center;
      padding: 1rem;
      background: rgba(2, 6, 23, 0.72);
      backdrop-filter: blur(6px);
    }
    .qstart-modal {
      width: min(100%, 440px);
      padding: 1.25rem;
      border-radius: 1rem;
    }
    .qstart-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: .75rem;
    }
    .qstart-current-pill {
      padding: .28rem .65rem;
      border-radius: 999px;
      font-size: .78rem;
      background: rgba(34, 211, 238, 0.14);
      border: 1px solid rgba(34, 211, 238, 0.35);
      white-space: nowrap;
    }
    .qstart-chips {
      display: flex;
      flex-wrap: wrap;
      gap: .45rem;
      margin-bottom: .95rem;
    }
    .qstart-custom {
      display: grid;
      gap: .4rem;
      margin-bottom: 1.1rem;
    }
    .qstart-custom label {
      font-size: .8rem;
      font-weight: 700;
    }
    .qstart-input-row {
      display: flex;
      align-items: center;
      gap: .5rem;
    }
    .qstart-input-row input {
      width: 7.5rem;
      padding: .5rem .7rem;
      border-radius: .65rem;
      border: 1px solid rgba(148, 163, 184, 0.4);
      background: rgba(15, 23, 42, 0.65);
      color: inherit;
      font: inherit;
      font-weight: 700;
    }
    .qstart-foot {
      display: flex;
      justify-content: flex-end;
      gap: .55rem;
      flex-wrap: wrap;
    }

    /* Right + Wrong feedback animations */
    @keyframes rightPopPulse {
      0% { transform: scale(1); }
      45% { transform: scale(1.03); }
      100% { transform: scale(1); }
    }
    @keyframes wrongDangerShake {
      0%, 100% { transform: translateX(0); }
      18% { transform: translateX(-8px) rotate(-0.8deg); }
      36% { transform: translateX(8px) rotate(0.8deg); }
      54% { transform: translateX(-6px); }
      72% { transform: translateX(6px); }
      88% { transform: translateX(-3px); }
    }
    @keyframes dangerPulseGlow {
      0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.5); }
      50% { box-shadow: 0 0 0 9px rgba(239, 68, 68, 0); }
    }
    .opt.is-right-anim {
      animation: rightPopPulse 0.55s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .opt.is-wrong-anim {
      animation: wrongDangerShake 0.55s cubic-bezier(0.36, 0.07, 0.19, 0.97), dangerPulseGlow 0.9s ease-out;
      border-color: rgba(239, 68, 68, 0.85) !important;
      background: rgba(239, 68, 68, 0.16) !important;
    }
  `;
  document.head.appendChild(s);
}

function renderQuiz() {
  ensureQuizStyles();
  const s = session;
  const q = s.qs[s.idx];
  const test = s.mode === "test";
  s.maxIdx = Math.max(s.maxIdx || 0, s.idx);
  const ch = s.answers[q.id];
  const shown = !test && ch !== undefined;
  const last = s.idx === s.qs.length - 1;

  const opts = q.options.map((o, i) => {
    let c = "opt";
    if (shown) {
      if (i === q.correct) {
        c += " correct is-right-anim animate-correct-pop";
      } else if (i === ch) {
        c += " wrong is-wrong-anim animate-wrong-shake";
      }
    } else if (ch === i) {
      c += " sel";
    }
    return `<button class="${c}" data-opt="${i}" ${shown ? "disabled" : ""}><b>${letters[i]}</b><span>${esc(o)}</span></button>`;
  }).join("");

  const answered = Object.keys(s.answers).length;
  const palette = test ? `
    <div class="card" style="margin-top:1rem">
      <div class="muted" style="font-size:.78rem;margin-bottom:.25rem">${answered} of ${s.qs.length} answered</div>
      <div class="qpalette">${s.qs.map((x, i) =>
        `<button data-goto="${i}" class="${s.answers[x.id] !== undefined ? "done" : ""} ${i === s.idx ? "cur" : ""}">${i + 1}</button>`).join("")}</div>
    </div>` : "";

  const footer = test
    ? `<button class="btn ghost" data-act="prev" ${s.idx === 0 ? "disabled" : ""}>← Previous</button>
       ${last
         ? `<button class="btn" data-act="submit">Submit Test</button>`
         : `<button class="btn" data-act="next">Next →</button>`}`
    : `<button class="btn ghost" data-act="finish">End Session</button>
       ${last
         ? `<button class="btn animate-pulse-subtle" data-act="finish">Finish Test</button>`
         : `<button class="btn" data-act="next">${!shown ? "Skip" : "Next Question →"}</button>`}`;

  return `
    <div class="card quiz-card animate-fade-in">
      <div class="qhead" style="gap:.6rem;flex-wrap:wrap">
        <span class="muted">${esc(s.title)} · Question ${s.idx + 1} of ${s.qs.length}</span>
        ${s.limitSec ? `<span class="quiz-timer" id="qtimer">⏱ <b>${fmtTime(Math.max(0, leftSec()))}</b></span>` : ""}
        <button class="icon ${marks.bm.has(q.id) ? "on" : ""}" data-act="bm" title="Bookmark" aria-label="Bookmark">★</button>
      </div>
      <div class="progress"><i style="width:${((s.idx + (shown || (test && ch !== undefined) ? 1 : 0)) / s.qs.length) * 100}%"></i></div>
      ${isDoubleQuestion(q) ? `<span class="badge warn" style="display:inline-block;margin-bottom:.4rem">Statement question</span>` : ""}
      <h3 class="qtext" style="white-space:pre-line">${esc(prettyStatements(q.text))}</h3>
      ${getQuestionGraph(q) ? `<div class="qgraph" data-qgraph></div>` : ""}
      <div class="opts ${shown ? "shown" : ""}">${opts}</div>
      ${shown ? `<div class="expl ${ch === q.correct ? "ok" : "bad"} animate-slide-up">
        <b>${ch === q.correct ? "Correct! 🎉" : "Not quite. ⚠️"}</b> Answer: ${letters[q.correct]}.${q.explanation ? " " + esc(q.explanation) : ""}
      </div>` : ""}
      <div class="row between" style="margin-top: 20px;">${footer}</div>
    </div>${palette}`;
}

function triggerAnswerFeedback(root, chosenIdx, correctIdx) {
  const isRight = chosenIdx === correctIdx;
  feedback(isRight ? "correct" : "wrong");
  const correctBtn = root.querySelector(`[data-opt="${correctIdx}"]`);
  const wrongBtn = !isRight ? root.querySelector(`[data-opt="${chosenIdx}"]`) : null;

  if (correctBtn) {
    correctBtn.classList.add("correct", "is-right-anim", "animate-correct-pop");
    // Only show the flying celebration bubble when the user actually picked the right answer
    if (isRight) {
      spawnFlyingBubble(correctBtn);
    }
  }
  if (wrongBtn) {
    wrongBtn.classList.add("wrong", "is-wrong-anim", "animate-wrong-shake");
    spawnDangerBubbleDown(wrongBtn);
  }
}

function mountQuiz(root) {
  ensureBubbleStyles();
  const test = session.mode === "test";

  // draw this question's graph (image / SVG / chart), if it has one
  const gEl = root.querySelector("[data-qgraph]");
  if (gEl) renderGraph(gEl, getQuestionGraph(session.qs[session.idx]));

  root.querySelectorAll("[data-opt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!session || finishing || session.needsStartPopup) return;
      const i = +btn.dataset.opt;
      const q = session.qs[session.idx];

      if (test) {
        if (session.answers[q.id] === i) delete session.answers[q.id];
        else session.answers[q.id] = i;
        rerender(root, true);
        return;
      }

      if (session.answers[q.id] !== undefined) return;
      btn.classList.add("clicked");
      session.answers[q.id] = i;
      trackAnswer(q, i === q.correct);
      triggerAnswerFeedback(root, i, q.correct);
      clearAdvanceTimer();
      advanceTimer = setTimeout(() => rerender(root), 1250);
    });
  });

  root.querySelector("[data-act=next]")?.addEventListener("click", () => {
    clearAdvanceTimer();
    if (session && session.idx < session.qs.length - 1) {
      session.idx++;
      rerender(root, test);
    }
  });

  root.querySelector("[data-act=prev]")?.addEventListener("click", () => {
    clearAdvanceTimer();
    if (session && session.idx > 0) {
      session.idx--;
      rerender(root, true);
    }
  });

  root.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => {
    clearAdvanceTimer();
    if (!session) return;
    session.idx = +b.dataset.goto;
    rerender(root, true);
  }));

  root.querySelectorAll("[data-act=finish]").forEach((btn) => btn.addEventListener("click", finish));

  root.querySelector("[data-act=submit]")?.addEventListener("click", () => {
    if (!session) return;
    const open = session.qs.filter((q) => session.answers[q.id] === undefined).length;
    if (open && !confirm(`${open} question(s) are unanswered. Submit anyway?`)) return;
    finish();
  });

  root.querySelector("[data-act=bm]")?.addEventListener("click", () => {
    if (!session) return;
    const q = session.qs[session.idx];
    const uid = window.__ctx.user.uid;
    if (marks.bm.has(q.id)) {
      marks.bm.delete(q.id);
      removeBookmark(uid, q.id).catch(() => {});
    } else {
      const snap = snapOf(q);
      marks.bm.set(q.id, snap);
      saveBookmark(uid, q.id, snap).catch(() => {});
    }
    rerender(root, true);
  });
}

function ensureBubbleStyles() {
  const existing = document.getElementById("flying-bubble-style");
  if (existing) existing.remove();

  const style = document.createElement("style");
  style.id = "flying-bubble-style";
  style.textContent = `
    @keyframes flyAwayBubble {
      0% { transform: translateY(0) scale(0.5) rotate(-6deg); opacity: 0; }
      15% { transform: translateY(-25px) scale(1.12) rotate(4deg); opacity: 1; }
      60% { transform: translateY(-90px) scale(1) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-150px) scale(0.95) rotate(6deg); opacity: 0; }
    }
    @keyframes dangerSinkBubble {
      0% { transform: translateY(0) scale(0.6) rotate(-4deg); opacity: 0; }
      18% { transform: translateY(18px) scale(1.08) rotate(3deg); opacity: 1; }
      65% { transform: translateY(62px) scale(1) rotate(0deg); opacity: 1; }
      100% { transform: translateY(112px) scale(0.92) rotate(-4deg); opacity: 0; }
    }
    @keyframes gradientShift {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    .flying-correct-bubble {
      position: fixed; z-index: 99999; pointer-events: none;
      background: linear-gradient(135deg, #10b981, #06b6d4, #6366f1); background-size: 200% 200%;
      animation: gradientShift 2s ease infinite, flyAwayBubble 1.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      color: white; padding: 9px 18px; border-radius: 30px; font-weight: 800; font-size: 0.92rem;
      box-shadow: 0 10px 30px rgba(16, 185, 129, 0.45); white-space: nowrap; letter-spacing: 0.02em;
    }
    .flying-danger-bubble {
      position: fixed; z-index: 99999; pointer-events: none;
      background: linear-gradient(135deg, #ef4444, #dc2626, #991b1b);
      animation: dangerSinkBubble 1.35s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      color: #fff5f5; padding: 8px 16px; border-radius: 30px; font-weight: 800; font-size: 0.88rem;
      border: 1px solid rgba(254, 202, 202, 0.45);
      box-shadow: 0 10px 28px rgba(220, 38, 38, 0.5); white-space: nowrap; letter-spacing: 0.02em;
    }
  `;
  document.head.appendChild(style);
}

function spawnFlyingBubble(btn) {
  const praises = ["Brilliant! 🌟", "Spot on! 🎯", "Genius! ⚡", "Nailed it! 🔥", "Awesome! ✨", "Perfection! 💎"];
  const rect = btn.getBoundingClientRect();
  const bubble = document.createElement("div");
  bubble.className = "flying-correct-bubble";
  bubble.textContent = praises[Math.floor(Math.random() * praises.length)];
  bubble.style.left = `${rect.left + rect.width / 2 - 50}px`;
  bubble.style.top = `${rect.top}px`;
  document.body.appendChild(bubble);
  setTimeout(() => bubble.remove(), 1400);
}

function spawnDangerBubbleDown(btn) {
  const failures = ["Wrong! ❌", "Failed! 💥", "Incorrect! ⚠️", "Missed it! 🔻"];
  const rect = btn.getBoundingClientRect();
  const bubble = document.createElement("div");
  bubble.className = "flying-danger-bubble";
  bubble.textContent = failures[Math.floor(Math.random() * failures.length)];
  bubble.style.left = `${rect.left + rect.width / 2 - 50}px`;
  bubble.style.top = `${rect.bottom - 6}px`;
  document.body.appendChild(bubble);
  setTimeout(() => bubble.remove(), 1350);
}

function rerender(root, instant = false) {
  if (!session || finishing) return;
  const paint = () => {
    if (!session || finishing) return;
    destroyGraphs(root);                 // free the previous question's chart before replacing the DOM
    root.innerHTML = renderQuiz();
    mountQuiz(root);
    tick();
  };
  const card = root.querySelector(".quiz-card");
  if (card && !instant) {
    card.classList.add("animate-slide-out");
    clearAdvanceTimer();
    advanceTimer = setTimeout(paint, 180);
  } else {
    paint();
  }
}

function snapOf(q) {
  return {
    text: q.text,
    options: q.options,
    correct: q.correct,
    explanation: q.explanation || "",
    topicId: q.topicId || "",
    graph: getQuestionGraph(q) || null,     // keep the graph with bookmarks / mistakes
    at: Date.now(),
  };
}

function trackAnswer(q, ok) {
  const ref = doc(db, "users", window.__ctx.user.uid, "wrong", q.id);
  if (!ok) {
    const snap = snapOf(q);
    marks.wrong.set(q.id, snap);
    setDoc(ref, snap).catch(() => {});
  } else if (marks.wrong.has(q.id)) {
    marks.wrong.delete(q.id);
    deleteDoc(ref).catch(() => {});
  }
}

/* ---------------- finish ---------------- */
async function finish() {
  const s = session;
  if (!s || finishing) return;
  finishing = true;
  stopTimer();
  clearAdvanceTimer();
  document.getElementById("quiz-start-popup")?.remove();
  destroyGraphs(document);
  try {
    let c = 0, w = 0, sk = 0;
    const qs = s.qs.map((q) => {
      const ch = s.answers[q.id];
      if (ch === undefined) sk++;
      else if (ch === q.correct) c++;
      else w++;
      return { ...q, graph: getQuestionGraph(q) || null, chosen: ch === undefined ? -1 : ch };
    });
    const total = qs.length;
    const uid = window.__ctx.user.uid;
    const sum = {
      uid,
      mode: s.mode,
      kind: s.kind || "",
      title: s.title,
      total,
      correct: c,
      wrong: w,
      skipped: sk,
      pct: total ? Math.round((c / total) * 100) : 0,
      durationSec: s.startedAt ? Math.round((Date.now() - s.startedAt) / 1000) : 0,
      limitSec: s.limitSec || 0,
      createdAt: Date.now(),
    };
    const ref = doc(collection(db, "attempts"));
    const b = writeBatch(db);
    b.set(ref, sum);
    // a record may not pass 1 MB: very long tests with many drawings are stored without the drawings
    const slim = JSON.stringify(qs).length > 800_000 ? qs.map(({ graph, ...q }) => q) : qs;
    b.set(doc(db, "attemptDetails", ref.id), { uid, qs: slim });
    try {
      await b.commit();
    } catch (e) {
      console.warn(e);
      toast("Result could not be saved: " + e.message, "bad");
    }

    // timed tests reveal answers only now, so feed the Mistakes Bank at the end
    if (s.mode === "test") {
      qs.forEach((q) => {
        if (q.chosen >= 0) trackAnswer(q, q.chosen === q.correct);
      });
    }

    // remember what the student has been shown, so the next test uses different questions
    const shownQs = s.mode === "test" ? s.qs : s.qs.slice(0, (s.maxIdx || 0) + 1);
    markSeen(uid, shownQs.map((q) => q.id)).catch(() => {});

    window.__lastResult = { id: ref.id, ...sum, qs };
    window.__justFinished = ref.id;
    clearProgress();
    recordAttempt(sum, qs).catch(() => {});
    session = null;
    location.hash = "#/result/" + ref.id;
  } finally {
    finishing = false;
  }
}