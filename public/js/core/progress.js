// js/core/progress.js — this student's finished tests and mistake count, shared by Home, Today and Messages.
import { db, collection, query, where, getDocs, getCountFromServer } from "./firebase.js";

let cache = null;   // { uid, at, data }
export const clearProgress = () => { cache = null; };

export async function getProgress(uid) {
  if (cache && cache.uid === uid && Date.now() - cache.at < 60_000) return cache.data;
  const [attempts, mistakes] = await Promise.all([
    getDocs(query(collection(db, "attempts"), where("uid", "==", uid))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    getCountFromServer(collection(db, "users", uid, "wrong")).then((s) => s.data().count).catch(() => 0),
  ]);
  const data = { attempts, mistakes };
  cache = { uid, at: Date.now(), data };
  return data;
}
