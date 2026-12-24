// js/admin/views/announcements.js — messages sent to every student (#/announcements)
import { db, collection, doc, addDoc, updateDoc, deleteDoc, getDocs } from "../../core/firebase.js";
import { $, esc, toast, fmtDate } from "../../core/dom.js";
import { DataTable } from "../DataTable.js";

const KINDS = { info: "General", content: "New content", exam: "Exam news" };
const LINK = /^(https:\/\/\S+|#\/\S+)$/;
let dt = null;

export default async function () {
  return { html: `<div class="card"><h2>Announcements</h2>
      <p class="muted" style="margin:0">Students see these under Messages, on the website and in the app.${window.__isAdmin ? "" : " Only an admin can add or change them."}</p></div>
    <div id="annHost"></div>`, mount };
}

async function load() {
  const snap = await getDocs(collection(db, "announcements"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.publishedAt || b.createdAt || 0) - (a.publishedAt || a.createdAt || 0));
}
const refresh = async () => { dt.setRows(await load()); dt.render(); };

function config() {
  const admin = window.__isAdmin;
  return {
    idKey: "id", pageSize: 50, searchKeys: ["title", "body"],
    headerActions: admin ? [{ id: "add", label: "+ New announcement", onClick: () => edit(null) }] : [],
    columns: [
      { key: "title", label: "Title", sortable: true, render: (r) => `<b>${esc(r.title)}</b>` },
      { key: "kind", label: "Type", render: (r) => esc(KINDS[r.kind] || r.kind) },
      { key: "status", label: "Status", render: (r) => `<span class="badge ${r.status === "active" ? "ok" : ""}">${r.status === "active" ? "Sent" : "Draft"}</span>` },
      { key: "publishedAt", label: "Sent on", sortable: true, render: (r) => esc(fmtDate(r.publishedAt) || "–") },
      { key: "actions", label: "", render: (r) => (admin ? `<button class="btn sm ghost" data-ann-edit="${esc(r.id)}">Edit</button> <button class="btn sm ghost" data-ann-del="${esc(r.id)}">Delete</button>` : "") },
    ],
  };
}

async function mount() {
  const host = $("#annHost");
  let rows = [];
  try { rows = await load(); }
  catch (e) { host.innerHTML = `<div class="card">Announcements could not be loaded: ${esc(e.message)}. If this is the first time, deploy the new security rules.</div>`; return; }
  dt = new DataTable({ mount: "#annHost", config: config(), rows, onRefresh: refresh });
  dt.render();
  host.addEventListener("click", (e) => {
    const ed = e.target.closest("[data-ann-edit]"), del = e.target.closest("[data-ann-del]");
    if (ed) edit(dt.rows.find((r) => r.id === ed.dataset.annEdit));
    if (del) remove(dt.rows.find((r) => r.id === del.dataset.annDel));
  });
}

function remove(row) {
  const dlg = $("#dlg");
  dlg.innerHTML = `<div class="card"><h2 style="margin:0 0 .75rem">Delete announcement?</h2><p style="margin:0 0 .75rem"><b>${esc(row.title)}</b> will disappear for every student.</p>
    <div class="row"><button class="btn danger" id="annDel" type="button">Delete</button><button class="btn ghost" type="button" onclick="document.getElementById('dlg').close()">Cancel</button></div></div>`;
  dlg.showModal();
  dlg.querySelector("#annDel").onclick = async () => {
    try { await deleteDoc(doc(db, "announcements", row.id)); dlg.close(); toast("Deleted", "ok"); await refresh(); }
    catch (e) { toast("Not deleted: " + e.message, "bad"); }
  };
}

function edit(row) {
  const r = row || { title: "", body: "", kind: "info", link: "", status: "active" };
  const dlg = $("#dlg");
  dlg.innerHTML = `<div class="card"><h2 style="margin:0 0 .75rem">${row ? "Edit" : "New"} announcement</h2>
    <form id="annForm" class="form-stack">
      <label>Title<input name="title" required maxlength="80" value="${esc(r.title)}"></label>
      <label>Message<textarea name="body" rows="4" required maxlength="500">${esc(r.body)}</textarea></label>
      <label>Type<select name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${k === r.kind ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Link (optional)<input name="link" value="${esc(r.link || "")}" placeholder="https://…"></label>
      <label style="display:flex;align-items:center;gap:.5rem"><input type="checkbox" name="active" ${r.status === "active" ? "checked" : ""}> Send to all students</label>
      <div class="row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" onclick="document.getElementById('dlg').close()">Cancel</button></div>
    </form></div>`;
  dlg.showModal();
  dlg.querySelector("#annForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), link = String(f.get("link")).trim(), active = f.get("active") === "on";
    if (link && !LINK.test(link)) return toast("The link must start with https://", "warn");
    const data = { title: String(f.get("title")).trim(), body: String(f.get("body")).trim(), kind: f.get("kind"), link, status: active ? "active" : "draft", updatedAt: Date.now() };
    if (active) data.publishedAt = r.publishedAt || Date.now();
    try {
      if (row) await updateDoc(doc(db, "announcements", row.id), data);
      else await addDoc(collection(db, "announcements"), { ...data, createdAt: Date.now(), createdBy: window.__ctx.user.uid });
      dlg.close(); toast(active ? "Sent to all students" : "Saved as draft", "ok"); await refresh();
    } catch (err) { toast("Not saved: " + err.message, "bad"); }
  };
}
