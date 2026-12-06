// js/core/exams.js — exam syllabi ("Exam Prep").
//
// An exam syllabus is defined by an admin and says exactly which part of the question bank a
// test may use, so an MDCAT student never gets mathematics and an engineering student never
// gets biology.
//
//   examSyllabi/{id} = {
//     name:        "MDCAT Full Syllabus Test",
//     short:       "MDCAT",
//     description: "Biology, Chemistry, Physics and English as in the PMC syllabus",
//     icon:        "🩺",  color: "#e11d48",
//     sections:    [{ nodeId, label, weight }],   // nodeId = any syllabus node (subject / chapter / topic)
//     status:      "active" | "draft" | "archived",
//     order:       0,  defaultCount: 50,  updatedAt
//   }
//
// Questions are drawn from each section in proportion to its weight.
import {
  db, collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where,
} from "./firebase.js";
import { getNode, kidsOf } from "./store.js";
import { pickQuestions } from "./picks.js";
import { shuffle } from "./dom.js";

let cache = null;   // { rows, at }
const TTL = 2 * 60_000;

export const invalidateExams = () => { cache = null; };

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name));

/** Student view: active syllabi only. Admin view: pass { all: true }. */
export async function getExamSyllabi({ all = false, force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < TTL) {
    return all ? cache.rows : cache.rows.filter((r) => r.status === "active");
  }
  const col = collection(db, "examSyllabi");
  // Students are only allowed to read active ones (rules), so ask for exactly that.
  const snap = await getDocs(all ? col : query(col, where("status", "==", "active")));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder);
  if (all) cache = { rows, at: Date.now() };
  else cache = null;
  return rows;
}

export async function getExamSyllabus(id) {
  const snap = await getDoc(doc(db, "examSyllabi", id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveExamSyllabus(id, data) {
  const ref = id ? doc(db, "examSyllabi", id) : doc(collection(db, "examSyllabi"));
  await setDoc(ref, { ...data, updatedAt: Date.now() }, { merge: false });
  invalidateExams();
  return ref.id;
}

export async function deleteExamSyllabus(id) {
  await deleteDoc(doc(db, "examSyllabi", id));
  invalidateExams();
}

/* ---------- helpers for display ---------- */
export function sectionLabel(s) {
  return s.label || getNode(s.nodeId)?.name || "Removed section";
}
export function sectionTrail(s) {
  const out = [];
  for (let n = getNode(getNode(s.nodeId)?.parentId); n; n = getNode(n.parentId)) out.unshift(n.name);
  return out.join(" · ");
}
export function sectionNodes(ex) {
  return (ex.sections || []).map((s) => getNode(s.nodeId)).filter(Boolean);
}
export function examSubjectLine(ex) {
  return (ex.sections || []).map(sectionLabel).join(" · ");
}
/** "Biology 54% · Chemistry 23% · ..." */
export function examShares(ex) {
  const secs = (ex.sections || []).filter((s) => getNode(s.nodeId));
  const ws = secs.map((s) => Math.max(0, +s.weight || 0));
  const w = ws.reduce((a, b) => a + b, 0) > 0 ? ws : ws.map(() => 1);
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  return secs.map((s, i) => ({ s, pct: Math.round((w[i] / sum) * 100) }));
}

/* ---------- building a test ---------- */
// Split n across the weights (largest-remainder), never returning a negative share.
export function allocate(n, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  const w = total > 0 ? weights : weights.map(() => 1);
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (x / sum) * n);
  const out = raw.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) out[i]++; });
  return out;
}

/**
 * Builds n questions that all come from the syllabus of `ex`.
 * @returns { qs, perSection:[{label, wanted, got}], short }
 */
export async function buildExamTest(ex, n, { uid } = {}) {
  const secs = (ex.sections || []).filter((s) => getNode(s.nodeId));
  if (!secs.length) throw new Error("This syllabus has no sections yet.");
  const want = allocate(n, secs.map((s) => Math.max(0, +s.weight || 0)));

  const results = await Promise.all(secs.map((s, i) =>
    want[i] ? pickQuestions([s.nodeId], want[i], { uid }).catch(() => ({ qs: [] })) : Promise.resolve({ qs: [] })));

  const seen = new Set(), picked = [];
  const perSection = secs.map((s, i) => {
    let got = 0;
    for (const q of results[i].qs) if (!seen.has(q.id)) { seen.add(q.id); picked.push(q); got++; }
    return { label: sectionLabel(s), wanted: want[i], got };
  });

  // A section ran short (not enough questions yet): top up from the rest of the SAME syllabus.
  let short = n - picked.length;
  if (short > 0) {
    const ids = secs.map((s) => s.nodeId);
    const extra = await pickQuestions(ids, Math.min(250, short + picked.length), { uid }).catch(() => ({ qs: [] }));
    for (const q of shuffle(extra.qs)) {
      if (short <= 0) break;
      if (!seen.has(q.id)) { seen.add(q.id); picked.push(q); short--; }
    }
  }
  return { qs: shuffle(picked).slice(0, n), perSection, short: Math.max(0, short) };
}

/** Chapters (and topics) below a section, for the "see the syllabus" view. */
export function sectionOutline(s) {
  const node = getNode(s.nodeId);
  if (!node) return [];
  if (node.level === "topic") return [{ node, kids: [] }];
  if (node.level === "chapter") return [{ node, kids: kidsOf(node.id) }];
  if (node.level === "subject") return kidsOf(node.id).map((ch) => ({ node: ch, kids: kidsOf(ch.id) }));
  // board / class: show the subjects
  return kidsOf(node.id).map((x) => ({ node: x, kids: [] }));
}
