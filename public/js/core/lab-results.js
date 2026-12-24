// js/core/lab-results.js — which labs a student has finished, with the best score.
//   users/{uid}/labs/{labId} = { title, best, count, finishedAt }
import { auth, db, doc, setDoc, getDocs, collection, increment, onAuthStateChanged } from "./firebase.js";

const KEY = "labs_v1";
const local = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const currentUser = () => new Promise((done) => { const off = onAuthStateChanged(auth, (u) => { done(u); setTimeout(() => off?.(), 0); }); });

export async function saveLabResult({ id, title, score }) {
  const user = await currentUser().catch(() => null);
  if (!user) return;
  const all = local(), mine = (all[user.uid] ||= {}), old = mine[id] || { best: 0 };
  mine[id] = { title, best: Math.max(old.best || 0, score), finishedAt: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private window */ }
  try { await setDoc(doc(db, "users", user.uid, "labs", id), { ...mine[id], count: increment(1) }, { merge: true }); }
  catch (e) { console.warn("[labs] saved on this device only:", e.code || e.message); }
}
export async function getLabResults(uid) {
  const out = { ...(local()[uid] || {}) };
  try {
    (await getDocs(collection(db, "users", uid, "labs"))).docs.forEach((d) => { const r = d.data(); if (!out[d.id] || (r.best || 0) >= (out[d.id].best || 0)) out[d.id] = r; });
  } catch (e) { console.warn("[labs]", e.code || e.message); }
  return out;
}
