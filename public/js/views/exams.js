// js/views/exams.js — Exam Prep: syllabus-based tests.
//   #/exams        list of tests defined by the admin (each with its own syllabus)
//   #/exams/<id>   the syllabus of one test (subjects, chapters, share of questions) + start
import { esc } from "../core/dom.js";
import { getSyllabus, getNode } from "../core/store.js";
import {
  getExamSyllabi, getExamSyllabus, examShares, examSubjectLine, sectionLabel, sectionTrail, sectionOutline, sectionNodes,
} from "../core/exams.js";
import { hydrate, qnHTML } from "../core/qcount.js";

const COLORS = ["#6366f1", "#0891b2", "#a855f7", "#f97316", "#0f9d58", "#e11d48"];

export default async function ({ arg } = {}) {
  await getSyllabus();
  return arg ? detail(arg) : list();
}

/* ---------------- list ---------------- */
async function list() {
  let rows = [];
  let err = "";
  try { rows = await getExamSyllabi(); } catch (e) { err = e.message; }
  const mine = localStorage.getItem("examTrack");
  rows.sort((a, b) => (b.id === mine) - (a.id === mine));

  const html = `
    <section class="bhead card-3d" style="--fg:#6366f1"><div class="bhead-ic">🎓</div>
      <div class="bhead-t"><small>Exam Prep</small><h1>Syllabus tests</h1>
        <div class="bhead-pills"><span>Every test only contains questions from its own syllabus</span></div></div></section>
    ${err ? `<div class="st-empty"><div class="big">⚠️</div><p>${esc(err)}</p></div>` :
      rows.length ? `<div class="bgrid">${rows.map((ex, i) => card(ex, i, ex.id === mine)).join("")}</div>`
      : `<div class="st-empty"><div class="big">📭</div><p>No exam tests have been set up yet.<br>Your teacher will add them soon. Meanwhile you can practise by board or build a custom test.</p>
         <a class="btn" href="#/custom">Build a custom test</a></div>`}`;
  return { html, mount: (root) => hydrate(root, rows.flatMap(sectionNodes), () => {}) };
}

function card(ex, i, last) {
  const fg = ex.color || COLORS[i % COLORS.length];
  const shares = examShares(ex);
  const nodes = sectionNodes(ex);
  return `<a class="bcard card-3d" href="#/exams/${ex.id}" style="--fg:${fg};--i:${Math.min(i, 12)}">
    <span class="bcard-ic">${esc(ex.icon || "🎓")}</span>
    <span class="bcard-n">${esc(ex.name)}</span>
    <span class="bcard-m">${esc(examSubjectLine(ex)) || "No sections yet"}</span>
    <span class="x-bar">${shares.map(({ pct }, k) => `<i style="width:${pct}%;background:${COLORS[k % COLORS.length]}"></i>`).join("")}</span>
    <span class="bcard-m">${nodes.length} section${nodes.length === 1 ? "" : "s"}${last ? " · last taken" : ""}</span>
    <span class="bcard-arrow">View →</span></a>`;
}

/* ---------------- detail ---------------- */
async function detail(id) {
  let ex = null;
  try { ex = await getExamSyllabus(id); } catch { /* handled below */ }
  if (!ex || ex.status === "archived" || (ex.status === "draft" && window.__ctx?.profile?.role === "student")) {
    return `<div class="st-empty"><div class="big">🔍</div><p>That test is not available.</p><a class="btn" href="#/exams">Back to Exam Prep</a></div>`;
  }
  const fg = ex.color || "#6366f1";
  const shares = examShares(ex);

  const sections = shares.map(({ s, pct }, i) => {
    const out = sectionOutline(s);
    const col = COLORS[i % COLORS.length];
    return `<div class="cgroup card-3d x-sec" style="border-left:5px solid ${col}">
      <div class="x-sec-h"><div><b>${esc(sectionLabel(s))}</b><small class="muted" style="display:block">${esc(sectionTrail(s))}</small></div>
        <div class="x-sec-r"><span class="x-pct" style="background:${col}">${pct}%</span><small class="muted">${qnHTML(s.nodeId, "qs")}</small></div></div>
      ${out.length ? `<details class="x-det"><summary>See the syllabus (${out.length} ${getNode(s.nodeId)?.level === "subject" ? "chapters" : "items"})</summary>
        <ul class="x-list">${out.map(({ node, kids }) => `<li><b>${esc(node.name)}</b>${kids.length ? `<span class="muted"> — ${kids.map((k) => esc(k.name)).join(", ")}</span>` : ""}</li>`).join("")}</ul></details>` : ""}
    </div>`;
  }).join("");

  const html = `
    <button class="back" data-go>← Exam Prep</button>
    <section class="bhead card-3d" style="--fg:${fg}"><div class="bhead-ic">${esc(ex.icon || "🎓")}</div>
      <div class="bhead-t"><small>Syllabus test</small><h1>${esc(ex.name)}</h1>
        <div class="bhead-pills">${shares.map(({ s, pct }) => `<span>${esc(sectionLabel(s))} ${pct}%</span>`).join("")}</div></div></section>
    ${ex.description ? `<p class="muted" style="margin:.2rem 0 1rem">${esc(ex.description)}</p>` : ""}
    <h2 class="section-title">What is in this test</h2>
    ${sections || `<div class="st-empty">No sections yet.</div>`}
    <div class="dock card-3d"><div><b>${esc(ex.short || ex.name)}</b><small class="muted"> · questions come only from the syllabus above</small></div>
      <button class="btn btn-3d" data-start ${shares.length ? "" : "disabled"}>Choose questions →</button></div>`;

  return {
    html,
    mount: (root) => {
      hydrate(root, sectionNodes(ex), () => {});
      root.addEventListener("click", (e) => {
        if (e.target.closest("[data-go]")) location.hash = "#/exams";
        if (e.target.closest("[data-start]")) {
          // no count in the link: the quiz asks "how many questions?" first
          location.hash = `#/quiz?exam=${ex.id}`;
        }
      });
    },
  };
}
