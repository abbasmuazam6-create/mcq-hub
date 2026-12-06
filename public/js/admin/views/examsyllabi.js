// js/admin/views/examsyllabi.js — Admin module: define which part of the question bank each exam test may use.
// Example: "MDCAT Full Syllabus Test" = Biology 54% + Chemistry 23% + Physics 23% ...
// Students see these under "Exam Prep" and only ever receive questions from the listed sections.
import { $, esc, toast } from "../../core/dom.js";
import { getSyllabus, getNode } from "../../core/store.js";
import { pickerHTML, mountPicker, LEVEL_LABEL } from "../picker.js";
import {
  getExamSyllabi, saveExamSyllabus, deleteExamSyllabus, examShares, sectionLabel, sectionTrail,
} from "../../core/exams.js";
import { hydrate, qnHTML } from "../../core/qcount.js";

const ICONS = ["🩺", "⚙️", "🧬", "🧪", "📐", "💻", "📚", "🎓", "⚖️", "📊", "🔬", "🌍"];
const COLORS = ["#e11d48", "#6366f1", "#0891b2", "#0f9d58", "#f97316", "#a855f7"];

let rows = [];

export default async function () {
  await getSyllabus({ all: true });
  rows = await getExamSyllabi({ all: true, force: true }).catch((e) => { toast(e.message, "bad"); return []; });
  return { html: shell(), mount: wire };
}

function shell() {
  return `
    <div class="card"><div class="row between" style="margin:0">
      <div><h2 style="margin:0">Exam syllabi</h2>
      <p class="muted" style="margin:.25rem 0 0">Each exam test (MDCAT, Engineering, …) has its own syllabus. Students only get questions from the sections you list here.</p></div>
      <button class="btn" id="xNew">+ New exam syllabus</button></div></div>
    <div id="xList">${list()}</div>`;
}

function list() {
  if (!rows.length) return `<div class="card"><p class="muted" style="margin:0">No exam syllabi yet. Create one, add its subjects/chapters, set the share of each, and publish it.</p></div>`;
  return rows.map((r) => {
    const shares = examShares(r);
    return `<div class="card" data-id="${esc(r.id)}">
      <div class="row between" style="margin:0">
        <div style="min-width:0"><b style="font-size:1.05rem">${esc(r.icon || "🎓")} ${esc(r.name)}</b>
          <span class="badge ${r.status === "active" ? "ok" : r.status === "archived" ? "warn" : ""}" style="margin-left:.5rem">${esc(r.status || "draft")}</span>
          <div class="muted" style="margin-top:.2rem">${shares.map(({ s, pct }) => `${esc(sectionLabel(s))} ${pct}%`).join(" · ") || "No sections"}</div></div>
        <div class="row" style="margin:0">
          <button class="btn sm ghost" data-edit="${esc(r.id)}">Edit</button>
          <button class="btn sm ghost" data-toggle="${esc(r.id)}">${r.status === "active" ? "Unpublish" : "Publish"}</button>
          <button class="btn sm ghost" data-del="${esc(r.id)}">Delete</button></div></div></div>`;
  }).join("");
}

function wire(root) {
  const host = $("#xList", root);
  const refresh = async () => { rows = await getExamSyllabi({ all: true, force: true }); host.innerHTML = list(); };

  $("#xNew", root).onclick = () => openEditor(null, refresh);
  host.addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-edit]"), tg = e.target.closest("[data-toggle]"), dl = e.target.closest("[data-del]");
    try {
      if (ed) return openEditor(rows.find((r) => r.id === ed.dataset.edit), refresh);
      if (tg) {
        const r = rows.find((x) => x.id === tg.dataset.toggle);
        const { id, ...rest } = r;
        await saveExamSyllabus(id, { ...rest, status: r.status === "active" ? "draft" : "active" });
        toast(r.status === "active" ? "Unpublished" : "Published", "ok");
        return refresh();
      }
      if (dl) {
        const r = rows.find((x) => x.id === dl.dataset.del);
        if (!confirm(`Delete "${r.name}"? Students will no longer see this test. Past results stay.`)) return;
        await deleteExamSyllabus(r.id);
        toast("Deleted", "ok");
        return refresh();
      }
    } catch (err) { toast(err.message, "bad"); }
  });
}

/* ---------------- editor dialog ---------------- */
function openEditor(row, done) {
  const dlg = document.getElementById("dlg");
  const r = row || { name: "", short: "", description: "", icon: ICONS[0], color: COLORS[0], status: "draft", order: rows.length, defaultCount: 50, sections: [] };
  let sections = (r.sections || []).map((s) => ({ ...s }));

  dlg.innerHTML = `<div class="card" style="max-width:760px">
    <h2 style="margin:0 0 .75rem">${row ? "Edit" : "New"} exam syllabus</h2>
    <form id="xForm" class="form-stack">
      <label>Test name <small class="muted">(students see this — make the content obvious)</small>
        <input name="name" required maxlength="80" value="${esc(r.name)}" placeholder="e.g. MDCAT — Biology, Chemistry, Physics, English"></label>
      <div class="grid4">
        <label>Short name<input name="short" maxlength="24" value="${esc(r.short || "")}" placeholder="MDCAT"></label>
        <label>Default questions<input type="number" name="defaultCount" min="5" max="250" value="${r.defaultCount || 50}"></label>
        <label>Order<input type="number" name="order" value="${r.order ?? 0}"></label>
        <label>Status<select name="status">${["draft", "active", "archived"].map((v) => `<option ${v === r.status ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div>
      <label>Description <small class="muted">(optional, shown before the test starts)</small>
        <input name="description" maxlength="240" value="${esc(r.description || "")}" placeholder="What this test covers and who it is for"></label>
      <div><div class="muted" style="font-size:.78rem;margin-bottom:.3rem">Icon</div>
        <div class="chip-row" id="xIcons">${ICONS.map((i) => `<button type="button" class="chip ${i === r.icon ? "on" : ""}" data-icon="${i}">${i}</button>`).join("")}</div>
        <input type="hidden" name="icon" value="${esc(r.icon || ICONS[0])}">
        <div class="chip-row" id="xColors">${COLORS.map((c) => `<button type="button" class="chip ${c === r.color ? "on" : ""}" data-color="${c}" style="border-left:12px solid ${c}">${c}</button>`).join("")}</div>
        <input type="hidden" name="color" value="${esc(r.color || COLORS[0])}"></div>

      <h3 style="margin:.6rem 0 .2rem">Syllabus sections</h3>
      <p class="muted" style="margin:0 0 .4rem">Pick a subject (or a single chapter/topic) and add it. The weight decides the share of questions.</p>
      <div class="grid4" id="xPk">${pickerHTML("topic")}</div>
      <div class="row"><button type="button" class="btn sm" id="xAdd" disabled>+ Add selected to syllabus</button>
        <small class="muted" id="xPicked">Nothing selected</small></div>
      <div id="xSecs"></div>
      <div class="row" style="margin-top:.6rem">
        <button class="btn" type="submit">Save</button>
        <button class="btn ghost" type="button" id="xCancel">Cancel</button></div>
    </form></div>`;
  dlg.showModal();

  const form = dlg.querySelector("#xForm");
  let cur = null;
  // #dlg is shared and re-used, so listeners must go away when this editor closes
  const ac = new AbortController();
  dlg.addEventListener("close", () => ac.abort(), { once: true });

  const secs = () => {
    const box = dlg.querySelector("#xSecs");
    const shares = examShares({ sections });
    box.innerHTML = sections.length ? `<div class="x-adm-secs">${sections.map((s, i) => {
      const pct = shares.find((x) => x.s === s)?.pct;
      return `<div class="x-adm-row"><div style="min-width:0"><b>${esc(sectionLabel(s))}</b>
        <small class="muted" style="display:block">${esc(sectionTrail(s))} · ${qnHTML(s.nodeId, "qs")}</small></div>
        <label class="x-w">weight <input type="number" min="0" max="100" value="${s.weight ?? 1}" data-w="${i}"></label>
        <span class="x-pct-s">${pct ?? 0}%</span>
        <button type="button" class="btn sm ghost" data-rm="${i}">✕</button></div>`;
    }).join("")}</div>` : `<p class="muted">No sections yet. A test needs at least one.</p>`;
    hydrate(box, sections.map((s) => getNode(s.nodeId)).filter(Boolean), () => {});
  };
  secs();

  mountPicker(dlg.querySelector("#xPk"), {
    stopAt: "topic", persistKey: "examPick",
    onSelect: ({ nodeId, level }) => {
      cur = nodeId ? { nodeId, level } : null;
      dlg.querySelector("#xAdd").disabled = !cur || cur.level === "board";
      dlg.querySelector("#xPicked").textContent = cur
        ? `${LEVEL_LABEL[cur.level]}: ${getNode(cur.nodeId)?.name || ""}${cur.level === "board" ? " (pick at least a class)" : ""}` : "Nothing selected";
    },
  });

  dlg.querySelector("#xAdd").onclick = () => {
    if (!cur) return;
    if (sections.some((s) => s.nodeId === cur.nodeId)) return toast("Already in the syllabus.", "warn");
    // a chapter inside a subject that is already listed would make the same questions appear twice
    const path = [];
    for (let n = getNode(cur.nodeId); n; n = getNode(n.parentId)) path.push(n.id);
    if (sections.some((s) => path.includes(s.nodeId) && s.nodeId !== cur.nodeId)) toast("Note: a parent of this item is already listed, so questions may overlap.", "warn");
    sections.push({ nodeId: cur.nodeId, label: "", weight: 1 });
    secs();
  };

  dlg.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]"), ic = e.target.closest("[data-icon]"), co = e.target.closest("[data-color]");
    if (rm) { sections.splice(+rm.dataset.rm, 1); secs(); }
    if (ic) { form.icon.value = ic.dataset.icon; dlg.querySelectorAll("[data-icon]").forEach((b) => b.classList.toggle("on", b === ic)); }
    if (co) { form.color.value = co.dataset.color; dlg.querySelectorAll("[data-color]").forEach((b) => b.classList.toggle("on", b === co)); }
  }, { signal: ac.signal });
  dlg.addEventListener("input", (e) => {
    const w = e.target.closest("[data-w]");
    if (!w) return;
    sections[+w.dataset.w].weight = Math.max(0, +w.value || 0);
    const shares = examShares({ sections });
    dlg.querySelectorAll(".x-pct-s").forEach((el, i) => { el.textContent = `${shares[i]?.pct ?? 0}%`; });
  }, { signal: ac.signal });
  dlg.querySelector("#xCancel").onclick = () => dlg.close();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    if (!sections.length) return toast("Add at least one syllabus section.", "warn");
    const data = {
      name: String(f.get("name")).trim(),
      short: String(f.get("short") || "").trim(),
      description: String(f.get("description") || "").trim(),
      icon: String(f.get("icon") || ICONS[0]),
      color: String(f.get("color") || COLORS[0]),
      status: String(f.get("status")),
      order: +f.get("order") || 0,
      defaultCount: Math.min(250, Math.max(5, +f.get("defaultCount") || 50)),
      sections: sections.map((s) => ({ nodeId: s.nodeId, label: s.label || "", weight: Math.max(0, +s.weight || 0) })),
      createdAt: row?.createdAt || Date.now(),
    };
    try {
      await saveExamSyllabus(row?.id || null, data);
      dlg.close();
      toast("Saved", "ok");
      done?.();
    } catch (err) { toast(err.message, "bad"); }
  };
}
