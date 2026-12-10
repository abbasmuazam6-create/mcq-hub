// js/admin/views/import.js
// Smart import: ONE Excel file. Staff choose the subject, put Chapter + Topic in the sheet.
// New chapters/topics are created (after approval), duplicate questions are skipped and listed.
import {
  db, collection, doc, setDoc, writeBatch, getDocs, query, where, increment, updateDoc,
} from "../../core/firebase.js";
import { $, esc, toast } from "../../core/dom.js";
import { getSyllabus, getNode, kidsOf, invalidateSyllabus, invalidateQuestions } from "../../core/store.js";
import { bumpCacheVersion } from "../../core/cache.js";
import { clearCounts } from "../../core/counts.js";
import { detectDoubleMCQ } from "../../core/mcq.js";
import { pickerHTML, mountPicker } from "../picker.js";
import { readSheets, buildPlan, norm, LETTERS } from "../importplan.js";

const imp = {
  subjectId: null, sheets: null, fileName: "", bank: null, bankFor: null,
  overrides: new Map(), allowNear: new Set(), plan: null, filter: "all", undoArmed: null,
};

export default async function () {
  await getSyllabus({ all: true });
  return { html: render(), mount: wire };
}

/* ======================= screen ======================= */
function render() {
  return `
    <style>
      .imp-step{display:flex;gap:.7rem;align-items:flex-start;margin:.2rem 0 .9rem}
      .imp-no{flex:none;width:28px;height:28px;border-radius:50%;background:var(--primary,#4f46e5);color:#fff;font-weight:700;display:grid;place-items:center;font-size:.85rem}
      .imp-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.6rem;margin:.8rem 0}
      .imp-sum>div{border:1px solid var(--border,#e2e8f0);border-radius:12px;padding:.7rem .8rem;background:var(--card,#fff)}
      .imp-sum b{display:block;font-size:1.5rem;line-height:1.1}
      .imp-sum small{color:var(--muted,#64748b)}
      .imp-tabs{display:flex;gap:.4rem;flex-wrap:wrap;margin:.6rem 0}
      .imp-tabs button{border:1px solid var(--border,#e2e8f0);background:transparent;border-radius:999px;padding:.3rem .8rem;cursor:pointer;font:inherit;font-size:.85rem}
      .imp-tabs button.on{background:var(--primary,#4f46e5);color:#fff;border-color:transparent}
      .imp-new{display:flex;flex-wrap:wrap;gap:.35rem;margin:.4rem 0 .8rem}
      .imp-new span{background:#ecfdf5;color:#047857;border-radius:8px;padding:.15rem .55rem;font-size:.82rem}
      .imp-ask{border:1px solid #fcd34d;background:#fffbeb;border-radius:12px;padding:.7rem .85rem;margin:.5rem 0;color:#78350f}
      .imp-ask label{display:block;margin:.25rem 0;cursor:pointer}
      .imp-big{font-size:1.05rem;padding:.8rem 1.4rem}
      tr.imp-dup td{background:#f8fafc;color:#64748b} tr.imp-fix td{background:#fef2f2} tr.imp-near td{background:#fffbeb}
    </style>

    <div class="card"><h2 style="margin-top:0">Import questions from Excel</h2>
      <p class="muted" style="margin-top:0">Everything is done for you: new chapters and topics are created, repeated questions are skipped.</p>

      <div class="imp-step"><span class="imp-no">1</span><div style="flex:1;min-width:0">
        <b>Choose the subject</b>
        <div class="grid4" id="impPk" style="margin-top:.4rem">${pickerHTML("subject")}</div>
        <p class="muted" id="impTarget" style="margin:.4rem 0 0"></p>
      </div></div>

      <div class="imp-step"><span class="imp-no">2</span><div>
        <b>Get the Excel sheet</b> <span class="muted">(only once — then keep using the same file)</span>
        <div style="margin-top:.4rem"><button class="btn ghost" data-imp="tpl">⬇ Download Excel sheet to fill</button></div>
        <p class="muted" style="margin:.4rem 0 0">Columns: Chapter · Topic · Question · A · B · C · D · E · Answer · Explanation</p>
      </div></div>

      <div class="imp-step" style="margin-bottom:0"><span class="imp-no">3</span><div>
        <b>Upload your filled Excel file</b>
        <div style="margin-top:.4rem"><input type="file" id="xlsFile" accept=".xlsx,.xls" style="max-width:340px" disabled></div>
        <p class="muted" id="impHint" style="margin:.4rem 0 0">Choose the subject first.</p>
      </div></div>
    </div>

    <div id="impPreview"></div>
    <div id="impDone"></div>
    <div class="card"><h3 style="margin-top:0">Recent imports</h3><div id="impHistory" class="muted">Loading…</div></div>`;
}

function wire(root) {
  mountPicker($("#impPk", root), {
    stopAt: "subject",
    persistKey: "impPickSubject",
    onSelect: ({ nodeId, level, node }) => {
      const ok = Boolean(nodeId && level === "subject");
      imp.subjectId = ok ? nodeId : null;
      imp.sheets = null; imp.plan = null; imp.bank = null; imp.bankFor = null;
      $("#impPreview", root).innerHTML = "";
      $("#xlsFile", root).disabled = !ok;
      $("#xlsFile", root).value = "";
      $("#impHint", root).textContent = ok ? "Now upload your Excel file." : "Choose the subject first.";
      $("#impTarget", root).textContent = ok ? `Questions will be added to: ${node.name}` : "";
    },
  });

  $("#xlsFile", root).addEventListener("change", (e) => { if (e.target.files[0]) handleFile(e.target.files[0]); });

  root.addEventListener("click", (e) => {
    const t = e.target.closest("[data-imp]");
    if (!t) return;
    const a = t.dataset.imp;
    if (a === "tpl") downloadTemplate();
    else if (a === "commit") commitImport();
    else if (a === "problems") downloadProblems();
    else if (a === "filter") { imp.filter = t.dataset.f; draw(); }
    else if (a === "undo") undoImport(t.dataset.id, t);
  });
  root.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("[data-maybe]")) {
      if (t.value === "new") imp.overrides.set(t.dataset.maybe, "new"); else imp.overrides.delete(t.dataset.maybe);
      replan();
    } else if (t.matches("[data-near]")) {
      const n = +t.dataset.near;
      if (t.checked) imp.allowNear.add(n); else imp.allowNear.delete(n);
      replan();
    }
  });
  loadHistory();
}

/* ======================= template ======================= */
function downloadTemplate() {
  if (!window.XLSX) return toast("Excel library not loaded.", "bad");
  const head = ["Chapter", "Topic", "Question", "A", "B", "C", "D", "E", "Answer", "Explanation"];
  const q = XLSX.utils.aoa_to_sheet([
    head,
    ["Cell Biology", "Mitochondria", "Which organelle is called the powerhouse of the cell?", "Nucleus", "Mitochondria", "Ribosome", "Golgi body", "", "B", "Mitochondria make most of the cell's energy (ATP)."],
    ["Cell Biology", "", "The basic unit of life is the…", "Atom", "Tissue", "Cell", "Organ", "", "C", ""],
  ]);
  q["!cols"] = [{ wch: 18 }, { wch: 18 }, { wch: 55 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 14 }, { wch: 9 }, { wch: 40 }];

  const how = XLSX.utils.aoa_to_sheet([
    ["HOW TO FILL THIS SHEET"],
    [""],
    ["1. Write ONE question in each row. Do not leave empty rows between questions."],
    ["2. Chapter: write the chapter name. It is required. If the chapter is new, it will be created for you."],
    ["3. Topic: write the topic name. You can leave it empty. If the topic is new, it will be created for you."],
    ["4. A, B, C, D: the options. E is optional."],
    ["5. Answer: write only the letter of the right option — A, B, C, D or E."],
    ["6. Explanation: optional."],
    ["7. If a question is already in the system, it will be skipped automatically and you will be told which ones."],
    ["8. Do not worry about spelling in capital/small letters or extra spaces."],
    [""],
    ["اردو ہدایات"],
    ["۱۔ ہر قطار (row) میں صرف ایک سوال لکھیں۔ سوالوں کے درمیان خالی قطار نہ چھوڑیں۔"],
    ["۲۔ Chapter کا نام ضرور لکھیں۔ نیا chapter خود بن جائے گا۔"],
    ["۳۔ Topic کا نام لکھیں، یا خالی چھوڑ دیں۔ نیا topic خود بن جائے گا۔"],
    ["۴۔ Answer میں صرف صحیح جواب کا حرف لکھیں: A, B, C, D یا E۔"],
    ["۵۔ اگر سوال پہلے سے موجود ہوا تو خود بخود چھوڑ دیا جائے گا اور آپ کو بتایا جائے گا۔"],
  ]);
  how["!cols"] = [{ wch: 110 }];

  const list = [["Board", "Class", "Subject", "Chapter", "Topic"]];
  const nm = (id) => getNode(id)?.name || "";
  const subjects = [];
  const walk = (parentId) => kidsOf(parentId).forEach((n) => { if (n.level === "subject") subjects.push(n); else walk(n.id); });
  walk(null);
  for (const s of subjects) {
    const [b, c] = [s.path?.[0], s.path?.[1]].map(nm);
    const chs = kidsOf(s.id).filter((k) => k.level === "chapter");
    if (!chs.length) list.push([b, c, s.name, "", ""]);
    chs.forEach((ch) => {
      const tps = kidsOf(ch.id).filter((k) => k.level === "topic");
      if (!tps.length) list.push([b, c, s.name, ch.name, ""]);
      tps.forEach((t) => list.push([b, c, s.name, ch.name, t.name]));
    });
  }
  const names = XLSX.utils.aoa_to_sheet(list);
  names["!cols"] = [{ wch: 16 }, { wch: 14 }, { wch: 20 }, { wch: 28 }, { wch: 28 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, q, "Questions");
  XLSX.utils.book_append_sheet(wb, how, "How to fill");
  XLSX.utils.book_append_sheet(wb, names, "My chapters and topics");
  XLSX.writeFile(wb, "questions-to-fill.xlsx");
}

/* ======================= read + plan ======================= */
async function loadBank(subjectId) {
  if (imp.bank && imp.bankFor === subjectId) return imp.bank;
  const snap = await getDocs(query(collection(db, "questions"), where("path", "array-contains", subjectId)));
  imp.bank = snap.docs.map((d) => { const x = d.data(); return { id: d.id, text: x.text || "", nodeId: x.nodeId }; });
  imp.bankFor = subjectId;
  return imp.bank;
}

async function handleFile(file) {
  if (!window.XLSX) return toast("Excel library not loaded.", "bad");
  const box = $("#impPreview");
  $("#impDone").innerHTML = "";
  try {
    box.innerHTML = `<div class="card center">Reading your file…</div>`;
    const wb = XLSX.read(await file.arrayBuffer());
    imp.sheets = wb.SheetNames.map((name) => ({
      name, rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: false }),
    }));
    imp.fileName = file.name;
    imp.overrides = new Map(); imp.allowNear = new Set(); imp.filter = "all";
    box.innerHTML = `<div class="card center">Checking against the questions already in the bank…</div>`;
    await getSyllabus({ all: true, force: true });
    await loadBank(imp.subjectId);
    imp.raw = readSheets(imp.sheets);
    if (!imp.raw.length) {
      box.innerHTML = `<div class="card"><b>No questions found in this file.</b>
        <p class="muted">Please use the Excel sheet from “Download Excel sheet to fill” and keep the first row (the column names) as it is.</p></div>`;
      return;
    }
    replan();
  } catch (e) {
    box.innerHTML = "";
    toast("Could not read this file: " + e.message, "bad");
  }
}

function replan() {
  imp.plan = buildPlan({
    rows: imp.raw, subject: getNode(imp.subjectId),
    nodes: { kidsOf, getNode }, bank: imp.bank || [],
    overrides: imp.overrides, allowNear: imp.allowNear,
  });
  draw();
}

/* ======================= review screen ======================= */
const STATUS = {
  ok: ["badge ok", "Will be added"],
  dup: ["badge", "Skipped – already exists"],
  near: ["badge warn", "Check – looks the same"],
  fix: ["badge bad", "Needs fixing"],
};

function draw() {
  const p = imp.plan;
  if (!p) return;
  const c = p.counts;
  const subj = getNode(imp.subjectId);
  const shown = p.rows.filter((r) => imp.filter === "all" || r.status === imp.filter).slice(0, 400);
  const tab = (f, label, n) => `<button class="${imp.filter === f ? "on" : ""}" data-imp="filter" data-f="${f}">${label} (${n})</button>`;

  const maybes = p.maybes.map((m) => `
    <div class="imp-ask">
      The file says <b>“${esc(m.name)}”</b> (${m.level} in ${esc(m.parentName)}), which looks like <b>“${esc(m.suggest.name)}”</b>.
      <label><input type="radio" name="mb-${esc(m.key)}" data-maybe="${esc(m.key)}" value="existing" ${m.usingExisting ? "checked" : ""}> Same thing — use “${esc(m.suggest.name)}”</label>
      <label><input type="radio" name="mb-${esc(m.key)}" data-maybe="${esc(m.key)}" value="new" ${m.usingExisting ? "" : "checked"}> Different — create a new ${m.level} “${esc(m.name)}”</label>
    </div>`).join("");

  const created = (p.newChapters.length || p.newTopics.length) ? `
    <p style="margin:.6rem 0 0"><b>These will be created for you:</b></p>
    <div class="imp-new">
      ${p.newChapters.map((n) => `<span>📘 Chapter: ${esc(n.name)}</span>`).join("")}
      ${p.newTopics.map((n) => `<span>🔖 Topic: ${esc(n.name)} <small>(in ${esc(n.parent.name)})</small></span>`).join("")}
    </div>` : `<p class="muted" style="margin:.6rem 0 0">All chapters and topics in your file already exist. Nothing new will be created.</p>`;

  $("#impPreview").innerHTML = `
    <div class="card">
      <h3 style="margin-top:0">Review — ${esc(imp.fileName)} <span class="muted" style="font-weight:400">→ ${esc(subj?.name || "")}</span></h3>
      <div class="imp-sum">
        <div><b style="color:#059669">${c.ok}</b><small>will be added</small></div>
        <div><b style="color:#64748b">${c.dup}</b><small>skipped (already exist)</small></div>
        <div><b style="color:#d97706">${c.near}</b><small>please check</small></div>
        <div><b style="color:#dc2626">${c.fix}</b><small>need fixing</small></div>
      </div>
      ${maybes}
      ${created}
      <div class="row between" style="margin-top:.8rem">
        <button class="btn imp-big" data-imp="commit" id="impBtn" ${c.ok ? "" : "disabled"}>Add ${c.ok} question${c.ok === 1 ? "" : "s"}</button>
        ${(c.dup + c.fix + c.near) ? `<button class="btn ghost" data-imp="problems">⬇ Download skipped &amp; problem rows (Excel)</button>` : ""}
      </div>
      <div class="imp-tabs">
        ${tab("all", "All", c.total)}${tab("ok", "Will be added", c.ok)}${tab("dup", "Skipped", c.dup)}
        ${tab("near", "Please check", c.near)}${tab("fix", "Need fixing", c.fix)}
      </div>
      <div class="tablewrap">
        <table><thead><tr><th>Row</th><th>Question</th><th>Goes to</th><th>What will happen</th></tr></thead>
        <tbody>${shown.map((r) => {
          const [cls, label] = STATUS[r.status];
          return `<tr class="imp-${r.status}">
            <td>${r.n}${imp.raw.some((x) => x.sheet !== r.sheet) ? `<br><small>${esc(r.sheet)}</small>` : ""}</td>
            <td>${esc((r.text || "").slice(0, 110))}</td>
            <td>${esc(r.nodeLabel || [r.chapter, r.topic].filter(Boolean).join(" › "))}</td>
            <td><span class="${cls}">${label}</span>
              ${r.message ? `<div class="muted" style="font-size:.82rem;margin-top:.2rem">${esc(r.message)}</div>` : ""}
              ${r.near ? `<label style="font-size:.82rem;display:block;margin-top:.2rem"><input type="checkbox" data-near="${r.n}" ${imp.allowNear.has(r.n) ? "checked" : ""}> It is different — add it anyway</label>` : ""}
            </td></tr>`;
        }).join("")}</tbody></table>
      </div>
      ${p.rows.length > 400 ? `<p class="muted">Showing the first 400 rows of this list. Everything is still checked and imported.</p>` : ""}
    </div>`;
}

/* ======================= skipped / problems file ======================= */
function downloadProblems() {
  if (!window.XLSX || !imp.plan) return;
  const why = { dup: "Skipped (already exists)", near: "Check (looks the same)", fix: "Needs fixing" };
  const rows = imp.plan.rows.filter((r) => r.status !== "ok");
  const aoa = [["Why", "Chapter", "Topic", "Question", "A", "B", "C", "D", "E", "Answer", "Explanation", "Row in your file"]];
  rows.forEach((r) => aoa.push([
    `${why[r.status]}: ${r.message}`, r.chapter, r.topic, r.text,
    r.options[0] || "", r.options[1] || "", r.options[2] || "", r.options[3] || "", r.options[4] || "",
    r.answerRaw || "", r.explanation, r.n,
  ]));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 50 }, { wch: 18 }, { wch: 18 }, { wch: 55 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 8 }, { wch: 30 }, { wch: 8 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Skipped and problems");
  XLSX.writeFile(wb, "skipped-and-problem-questions.xlsx");
}

/* ======================= save ======================= */
async function commitImport() {
  const p = imp.plan;
  if (!p || !p.counts.ok) return;
  const btn = $("#impBtn");
  btn.disabled = true; btn.textContent = "Saving… please wait";

  try {
    const subject = getNode(imp.subjectId);
    const now = Date.now();
    const batchRef = doc(collection(db, "imports"));
    const good = p.rows.filter((r) => r.status === "ok");

    // 1) real ids for the new chapters / topics
    const refs = new Map();
    [...p.newChapters, ...p.newTopics].forEach((v) => refs.set(v.id, doc(collection(db, "nodes"))));
    const idOf = (n) => (n.virtual ? refs.get(n.id).id : n.id);
    const fullPath = (n) => (n.virtual ? [...fullPath(n.parent), idOf(n)] : [...(n.path || []), n.id]);

    // 2) how many questions go to each node
    const tally = new Map();
    good.forEach((r) => tally.set(r.node.id, (tally.get(r.node.id) || 0) + 1));

    // 3) create nodes (chapters first)
    const nodeWrites = [];
    let order = Math.max(0, ...kidsOf(subject.id).map((k) => k.order || 0));
    p.newChapters.forEach((v) => nodeWrites.push([refs.get(v.id), {
      level: "chapter", name: v.name, parentId: subject.id, path: fullPath(subject),
      order: ++order, active: true, qCount: tally.get(v.id) || 0, createdAt: now, importBatchId: batchRef.id,
    }]));
    const topicOrder = new Map();
    p.newTopics.forEach((v) => {
      const pid = idOf(v.parent);
      if (!topicOrder.has(pid)) topicOrder.set(pid, Math.max(0, ...(v.parent.virtual ? [] : kidsOf(v.parent.id)).map((k) => k.order || 0)));
      const o = topicOrder.get(pid) + 1; topicOrder.set(pid, o);
      nodeWrites.push([refs.get(v.id), {
        level: "topic", name: v.name, parentId: pid, path: fullPath(v.parent),
        order: o, active: true, qCount: tally.get(v.id) || 0, createdAt: now, importBatchId: batchRef.id,
      }]);
    });
    for (let i = 0; i < nodeWrites.length; i += 400) {
      const b = writeBatch(db);
      nodeWrites.slice(i, i + 400).forEach(([ref, data]) => b.set(ref, data));
      await b.commit();
    }

    // 4) questions
    for (let i = 0; i < good.length; i += 400) {
      const b = writeBatch(db);
      good.slice(i, i + 400).forEach((r) => {
        const n = r.node;
        b.set(doc(collection(db, "questions")), {
          text: r.text, options: r.options, correct: r.correct,
          explanation: r.explanation, difficulty: r.difficulty, status: "active", version: 1,
          nodeId: idOf(n), nodeLevel: n.level, topicId: n.level === "topic" ? idOf(n) : null,
          path: fullPath(n), rand: Math.random(),
          textKey: norm(r.text),
          isDouble: detectDoubleMCQ({ text: r.text, options: r.options }), doubleManual: false,
          createdAt: now, updatedAt: now, reviewedAt: now, importBatchId: batchRef.id,
        });
      });
      await b.commit();
    }

    // 5) counts on nodes that already existed
    for (const [id, k] of tally) {
      if (!id.startsWith("new:")) { try { await updateDoc(doc(db, "nodes", id), { qCount: increment(k) }); } catch { /* non-fatal */ } }
    }

    // 6) history record (used for the report + Undo)
    const skipped = p.rows.filter((r) => r.status !== "ok");
    await setDoc(batchRef, {
      nodeId: subject.id, nodeName: subject.name, nodeLevel: "subject", subjectId: subject.id,
      fileName: imp.fileName, total: p.rows.length, created: good.length,
      skippedDuplicate: p.counts.dup + p.counts.near, failed: p.counts.fix,
      newNodeIds: nodeWrites.map(([ref]) => ref.id).reverse(),
      newChapterNames: p.newChapters.map((v) => v.name), newTopicNames: p.newTopics.map((v) => v.name),
      status: "done", at: now, by: window.__ctx.user.uid,
    });

    // 7) refresh caches
    await getSyllabus({ all: true, force: true });
    invalidateSyllabus(); bumpCacheVersion(); clearCounts();
    try { invalidateQuestions(subject.id); } catch { /* ignore */ }

    showReport({ id: batchRef.id, added: good.length, p, skippedRows: skipped.length });
    imp.bank = null; imp.bankFor = null;
    loadHistory();
  } catch (e) {
    toast("Import failed: " + e.message, "bad");
    btn.disabled = false; btn.textContent = "Try again";
  }
}

function showReport({ id, added, p }) {
  const c = p.counts;
  $("#impPreview").innerHTML = "";
  $("#xlsFile").value = "";
  $("#impDone").innerHTML = `
    <div class="card" style="border-color:#6ee7b7">
      <h3 style="margin-top:0">✅ Done — ${added} question${added === 1 ? "" : "s"} added</h3>
      <ul style="line-height:1.8;margin:.4rem 0 .8rem 1.1rem">
        <li><b>${added}</b> added</li>
        <li><b>${c.dup}</b> skipped because they already exist</li>
        ${c.near ? `<li><b>${c.near}</b> skipped because they looked the same (you did not approve them)</li>` : ""}
        <li><b>${c.fix}</b> could not be added — need fixing</li>
        <li>New chapters created: <b>${p.newChapters.length}</b>${p.newChapters.length ? " — " + esc(p.newChapters.map((n) => n.name).join(", ")) : ""}</li>
        <li>New topics created: <b>${p.newTopics.length}</b></li>
      </ul>
      <div class="row">
        ${(c.dup + c.fix + c.near) ? `<button class="btn ghost" data-imp="problems">⬇ Download skipped &amp; problem rows (Excel)</button>` : ""}
        <button class="btn ghost" data-imp="undo" data-id="${esc(id)}">↩ Undo this import</button>
      </div>
    </div>`;
}

/* ======================= undo ======================= */
async function undoImport(id, btn) {
  if (imp.undoArmed !== id) {
    imp.undoArmed = id;
    btn.textContent = "Click again to confirm undo";
    setTimeout(() => { if (imp.undoArmed === id) { imp.undoArmed = null; btn.textContent = "↩ Undo this import"; } }, 5000);
    return;
  }
  imp.undoArmed = null;
  btn.disabled = true; btn.textContent = "Undoing…";
  try {
    const snap = await getDocs(query(collection(db, "questions"), where("importBatchId", "==", id)));
    const perNode = new Map();
    snap.docs.forEach((d) => { const n = d.data().nodeId; perNode.set(n, (perNode.get(n) || 0) + 1); });
    for (let i = 0; i < snap.docs.length; i += 400) {
      const b = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => b.delete(doc(db, "questions", d.id)));
      await b.commit();
    }
    const impDoc = (await getDocs(query(collection(db, "imports"), where("status", "==", "done")))).docs.find((d) => d.id === id);
    const newIds = new Set(impDoc?.data().newNodeIds || []);
    for (const [nid, k] of perNode) {
      if (!newIds.has(nid)) { try { await updateDoc(doc(db, "nodes", nid), { qCount: increment(-k) }); } catch { /* ignore */ } }
    }
    // remove chapters/topics this import created, if nothing else lives in them now
    const gone = new Set();
    for (const nid of (impDoc?.data().newNodeIds || [])) {
      const used = await getDocs(query(collection(db, "questions"), where("nodeId", "==", nid)));
      const hasKids = kidsOf(nid).some((k) => !gone.has(k.id));
      if (used.empty && !hasKids) { const b = writeBatch(db); b.delete(doc(db, "nodes", nid)); await b.commit(); gone.add(nid); }
    }
    await updateDoc(doc(db, "imports", id), { status: "undone", undoneAt: Date.now() });
    await getSyllabus({ all: true, force: true });
    invalidateSyllabus(); bumpCacheVersion(); clearCounts();
    imp.bank = null; imp.bankFor = null;
    $("#impDone").innerHTML = `<div class="card">↩ Import undone — ${snap.size} question${snap.size === 1 ? "" : "s"} removed.</div>`;
    toast("Import undone", "ok");
    loadHistory();
  } catch (e) {
    toast("Could not undo: " + e.message, "bad");
    btn.disabled = false; btn.textContent = "↩ Undo this import";
  }
}

/* ======================= history ======================= */
async function loadHistory() {
  const box = $("#impHistory");
  if (!box) return;
  try {
    const snap = await getDocs(query(collection(db, "imports"), where("status", "==", "done")));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 15);
    box.innerHTML = rows.length ? `<div class="tablewrap"><table>
      <thead><tr><th>When</th><th>File</th><th>Subject</th><th>Added</th><th>Skipped</th><th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td>${new Date(r.at).toLocaleString()}</td>
        <td>${esc(r.fileName)}</td>
        <td>${esc(r.nodeName)}</td>
        <td>${r.created}</td>
        <td>${(r.skippedDuplicate || 0) + (r.failed || 0)}</td>
        <td><button class="btn ghost sm" data-imp="undo" data-id="${esc(r.id)}">↩ Undo</button></td></tr>`).join("")}</tbody></table></div>`
      : "No imports yet.";
  } catch (e) { box.textContent = e.message; }
}
