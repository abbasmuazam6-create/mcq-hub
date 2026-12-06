// js/core/qcount.js
// Accurate question counts for student cards.
//  - counts ONLY active questions (exactly what a student can practise)
//  - every level counts questions whose `path` contains the node, which is the same rule the
//    practice picker (core/picks.js) uses - so a card never promises more or fewer than you get
//  - Firestore aggregate count(): no documents are downloaded (~1 read per 1000 matches)
//  - cached in memory + localStorage (5 min), painted instantly then refreshed
//
// This replaces the old denormalised `qCount` field on topic nodes. That field is only
// incremented by some code paths, so it drifts - which is why some topics showed 0/short counts.
import { db, collection, query, where, getCountFromServer } from "./firebase.js";
import { kidsOf } from "./store.js";

const KEY = "qcnt:v3";
const TTL = 5 * 60_000;
const FMT = {
  n: (n) => String(n),
  qs: (n) => `${n} Qs`,
  q: (n) => `${n} Q`,
  question: (n) => `${n} question${n === 1 ? "" : "s"}`,
};

let store = {};
try { store = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { store = {}; }
let saveT;
const persist = () => {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* quota */ } }, 300);
};

export const cachedCount = (id) => (store[id] ? store[id].n : null);
const fresh = (id) => store[id] && Date.now() - store[id].at < TTL;

const agg = async (...c) => (await getCountFromServer(query(collection(db, "questions"), ...c))).data().count;
const ACTIVE = () => where("status", "==", "active");

async function countActive(node) {
  try {
    return await agg(where("path", "array-contains", node.id), ACTIVE());
  } catch (e) {
    // The path+status index (see firestore.indexes.json) is not deployed yet. Fall back to
    // queries that only need Firestore's automatic indexes, so cards still show real numbers.
    console.warn("[qcount] path+status index missing, using fallback:", e.code || e.message);
    if (node.level === "topic") return agg(where("nodeId", "==", node.id), ACTIVE());
    if (node.level === "chapter") {
      const ids = [node.id, ...kidsOf(node.id).map((k) => k.id)];
      const parts = await Promise.all(ids.map((id) => agg(where("nodeId", "==", id), ACTIVE())));
      return parts.reduce((a, b) => a + b, 0);
    }
    throw e;
  }
}

const inflight = new Map();
function fetchOne(node) {
  if (inflight.has(node.id)) return inflight.get(node.id);
  const p = countActive(node).finally(() => inflight.delete(node.id));
  inflight.set(node.id, p);
  return p;
}

// onEach(id, count|null) is called immediately for cached values, then again when fresh ones arrive.
export async function refreshCounts(nodes, onEach, { force = false, concurrency = 6 } = {}) {
  const uniq = [...new Map(nodes.filter(Boolean).map((n) => [n.id, n])).values()];
  uniq.forEach((n) => { const c = cachedCount(n.id); if (c != null) onEach?.(n.id, c); });
  const todo = uniq.filter((n) => force || !fresh(n.id));
  let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const n = todo[i++];
      try {
        const c = await fetchOne(n);
        store[n.id] = { n: c, at: Date.now() };
        onEach?.(n.id, c);
      } catch (e) {
        console.warn("[qcount]", n.name, e.code || e.message);
        if (cachedCount(n.id) == null) onEach?.(n.id, null);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  persist();
}

/* ---- rendering ---- */
// <span data-qn="NODE_ID" data-fmt="qs|q|question|n">…</span>
export function qnHTML(id, fmt = "n") {
  const c = cachedCount(id);
  return `<span data-qn="${id}" data-fmt="${fmt}">${c == null ? "…" : FMT[fmt](c)}</span>`;
}

// Any element with data-qn-gate="NODE_ID" is greyed out (and disabled, if a button) when that node has 0 questions.
export function paintOne(root, id, n) {
  root.querySelectorAll(`[data-qn="${id}"]`).forEach((el) => {
    el.textContent = n == null ? "—" : (FMT[el.dataset.fmt] || FMT.n)(n);
  });
  root.querySelectorAll(`[data-qn-gate="${id}"]`).forEach((el) => {
    const empty = n === 0;
    el.classList.toggle("is-empty", empty);
    if (el.tagName === "BUTTON") el.disabled = empty;
    el.setAttribute("aria-disabled", empty ? "true" : "false");
  });
}

export function hydrate(root, nodes, onEach) {
  return refreshCounts(nodes, (id, n) => { paintOne(root, id, n); onEach?.(id, n); });
}