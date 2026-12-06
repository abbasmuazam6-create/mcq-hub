// js/views/custom.js — custom test builder (cards + chips, no dropdowns)
//   1 · subjects   2 · chapters (optional)   3 · topics (optional)   4 · how many questions (up to 250)
import { getSyllabus, kidsOf, getNode } from "../core/store.js";
import { pickQuestions } from "../core/picks.js";
import { esc, toast, shuffle } from "../core/dom.js";
import { hydrate, qnHTML, cachedCount } from "../core/qcount.js";
import { MAX_Q, clampCount, lastCount, countPickerHTML, mountCountPicker } from "../core/countpick.js";

const PAL = ["#6366f1", "#0891b2", "#a855f7", "#f97316", "#0f9d58", "#e11d48"];
const MAX_NODES = 30;   // Firestore array-contains-any limit

export default async function () {
  await getSyllabus();
  return { html: `<div id="cb"></div>`, mount: wire };
}

function wire(root) {
  const el = root.querySelector("#cb");
  const subs = [];
  for (const b of kidsOf(null)) for (const c of kidsOf(b.id)) for (const s of kidsOf(c.id)) subs.push({ s, label: `${b.name} · ${c.name}` });
  const S = new Set(), C = new Set(), T = new Set();
  let n = lastCount(20), picker = null;

  // The syllabus nodes the test will really draw from (most specific selection wins).
  const targets = () => {
    const ids = [];
    for (const sid of S) {
      const chs = kidsOf(sid).filter((k) => C.has(k.id));
      if (!chs.length) { ids.push(sid); continue; }
      for (const ch of chs) {
        const tps = kidsOf(ch.id).filter((k) => T.has(k.id));
        if (tps.length) ids.push(...tps.map((t) => t.id)); else ids.push(ch.id);
      }
    }
    return ids;
  };
  const availableFor = (ids) => {
    let sum = 0;
    for (const id of ids) { const c = cachedCount(id); if (c == null) return null; sum += c; }
    return sum || null;
  };

  const chip = (k, key, on) => `<button class="chip ${on ? "on" : ""}" data-${key}="${k.id}" data-qn-gate="${k.id}">${esc(k.name)} <small class="muted">${qnHTML(k.id, "n")}</small></button>`;

  const draw = () => {
    const picked = subs.filter(({ s }) => S.has(s.id));
    const chosenChapters = picked.flatMap(({ s }) => kidsOf(s.id)).filter((c) => C.has(c.id));
    const ids = targets();
    const avail = availableFor(ids);
    n = clampCount(n, avail);
    const tooMany = ids.length > MAX_NODES;
    const shown = [...picked.flatMap(({ s }) => kidsOf(s.id)), ...chosenChapters.flatMap((c) => kidsOf(c.id)), ...ids.map(getNode).filter(Boolean)];
    let step = 2;

    el.innerHTML = `
      <section class="bhead card-3d" style="--fg:#6366f1"><div class="bhead-ic">🧩</div>
        <div class="bhead-t"><small>Builder</small><h1>Custom test</h1><div class="bhead-pills"><span>Choose subjects, chapters and topics, then how many questions</span></div></div></section>
      <h2 class="section-title">1 · Choose subjects</h2>
      ${subs.length ? `<div class="bgrid">${subs.map(({ s, label }, i) => `
        <button class="bcard card-3d ${S.has(s.id) ? "on" : ""}" data-s="${s.id}" data-qn-gate="${s.id}" style="--fg:${PAL[i % 6]};--i:${i}">
          <span class="bcard-ic">${S.has(s.id) ? "✓" : "📚"}</span><span class="bcard-n">${esc(s.name)}</span><span class="bcard-m">${esc(label)} · ${qnHTML(s.id, "q")}</span></button>`).join("")}</div>`
        : `<div class="st-empty"><div class="big">📭</div>No subjects yet.</div>`}
      ${picked.length ? `<h2 class="section-title">${++step - 1} · Narrow by chapter <small>(optional)</small></h2>
        ${picked.map(({ s }) => `<div class="cgroup card-3d"><b>${esc(s.name)}</b><div class="chip-row">
          ${kidsOf(s.id).map((c) => chip(c, "c", C.has(c.id))).join("") || `<small class="muted">All chapters</small>`}</div></div>`).join("")}` : ""}
      ${chosenChapters.some((c) => kidsOf(c.id).length) ? `<h2 class="section-title">${++step - 1} · Narrow by topic <small>(optional)</small></h2>
        ${chosenChapters.filter((c) => kidsOf(c.id).length).map((c) => `<div class="cgroup card-3d"><b>${esc(c.name)}</b><div class="chip-row">
          ${kidsOf(c.id).map((t) => chip(t, "t", T.has(t.id))).join("")}</div></div>`).join("")}` : ""}
      <h2 class="section-title">${++step - 1} · How many questions?</h2>
      <div class="card" style="padding:1.1rem 1.2rem">${countPickerHTML({ id: "cbCount", value: n, available: avail })}</div>
      <div class="dock card-3d"><div><b id="cbN">${n}</b> questions<small class="muted"> · ${S.size} subject${S.size === 1 ? "" : "s"}${C.size ? ` · ${chosenChapters.length} chapter${chosenChapters.length === 1 ? "" : "s"}` : ""}${T.size ? ` · ${T.size} topic${T.size === 1 ? "" : "s"}` : ""}${tooMany ? ` · <span style="color:#e11d48">too many selections (max ${MAX_NODES})</span>` : ""}</small></div>
        <button class="btn btn-3d" id="go" ${S.size && !tooMany ? "" : "disabled"}>Start test →</button></div>`;

    picker = mountCountPicker(el, { id: "cbCount", onChange: (v) => { n = v; const b = el.querySelector("#cbN"); if (b) b.textContent = v; } });
    hydrate(el, [...subs.map((x) => x.s), ...shown], () => {
      const a = availableFor(targets());
      const hint = el.querySelector(".cp-hint");
      if (hint && a) hint.textContent = `${a} questions available in your selection · up to ${MAX_Q} per test`;
    });
  };

  const dropChildren = (id) => kidsOf(id).forEach((k) => { C.delete(k.id); kidsOf(k.id).forEach((t) => T.delete(t.id)); });

  el.addEventListener("click", async (e) => {
    const s = e.target.closest("[data-s]"), c = e.target.closest("[data-c]"), t = e.target.closest("[data-t]");
    if (s && !s.disabled) { const id = s.dataset.s; S.has(id) ? (S.delete(id), dropChildren(id)) : S.add(id); return draw(); }
    if (c && !c.disabled) { const id = c.dataset.c; C.has(id) ? (C.delete(id), kidsOf(id).forEach((k) => T.delete(k.id))) : C.add(id); return draw(); }
    if (t && !t.disabled) { const id = t.dataset.t; T.has(id) ? T.delete(id) : T.add(id); return draw(); }
    if (e.target.closest("#go")) {
      const ids = targets();
      const btn = e.target.closest("#go"); btn.disabled = true; btn.textContent = "Building…";
      try {
        const uid = window.__ctx.user.uid;
        const count = picker ? picker.get() : n;
        try { localStorage.setItem("qn", String(count)); } catch { /* ignore */ }
        const info = await pickQuestions(ids, count, { uid });
        if (!info.qs.length) { toast("No questions found for that selection.", "warn"); return draw(); }
        if (info.qs.length < count) toast(`Only ${info.qs.length} questions exist for this selection.`, "warn");
        window.__customSession = { mode: "practice", title: "Custom test", qs: shuffle(info.qs), answers: {}, idx: 0, startedAt: Date.now(), limitSec: 0 };
        location.hash = "#/quiz";
      } catch (err) { toast(err.message, "bad"); draw(); }
    }
  });
  draw();
}
