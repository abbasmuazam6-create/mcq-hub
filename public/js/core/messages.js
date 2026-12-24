// js/core/messages.js — the student's inbox: announcements from the team plus personal
// messages worked out from their own progress. Personal messages are never stored on the server.
import { db, collection, query, where, limit, getDocs } from "./firebase.js";
import { dailyTasks, streakOf, getGoal, dayKey } from "./daily.js";

let cache = null;   // { at, rows }
export async function getAnnouncements({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < 5 * 60_000) return cache.rows;
  const snap = await getDocs(query(collection(db, "announcements"), where("status", "==", "active"), limit(50)));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  cache = { at: Date.now(), rows };
  return rows;
}

export function personalMessages({ attempts, mistakes, uid, now = new Date() }) {
  const out = [], day = dayKey(now), add = (id, icon, title, body, href) => out.push({ id: `${id}:${day}`, icon, title, body, href, at: now.getTime(), personal: true });
  const { tasks, completed, total, allDone } = dailyTasks({ attempts, mistakes, goal: getGoal(uid), now });
  const streak = streakOf(attempts, now);
  if (allDone) add("done", "🏆", "All of today's tasks are done", "Come back tomorrow for new ones.", "#/today");
  else {
    const next = tasks.find((t) => !t.complete);
    add("tasks", "✅", `${total - completed} task${total - completed === 1 ? "" : "s"} left today`, `Next: ${next.title.toLowerCase()}.`, "#/today");
  }
  const practisedToday = attempts.some((a) => a.createdAt && dayKey(new Date(a.createdAt)) === day);
  if (streak >= 2 && !practisedToday) add("streak", "🔥", `Keep your ${streak}-day streak`, "One short practice today is enough.", "#/today");
  if (mistakes >= 5) add("revise", "🔁", `${mistakes} mistakes to revise`, "Revising them soon helps you remember.", "#/wrong");
  const last = [...attempts].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  if (last) out.push({ id: `result:${last.id}`, icon: "📊", title: `${last.title}: ${last.pct}%`, body: `${last.correct} of ${last.total} correct.`, href: `#/result/${last.id}`, at: last.createdAt || 0, personal: true });
  return out;
}

const seenKey = (uid) => `inbox_seen:${uid}`;
export function seenIds(uid) { try { return new Set(JSON.parse(localStorage.getItem(seenKey(uid)) || "[]")); } catch { return new Set(); } }
export function markAllSeen(uid, ids) {
  const all = [...new Set([...ids, ...seenIds(uid)])].slice(0, 300);
  try { localStorage.setItem(seenKey(uid), JSON.stringify(all)); } catch { /* ignore */ }
}
export async function refreshBadge(uid) {
  try {
    const seen = seenIds(uid), n = (await getAnnouncements()).filter((r) => !seen.has(r.id)).length;
    document.querySelectorAll("[data-inbox-badge]").forEach((b) => { b.textContent = n > 9 ? "9+" : String(n); b.hidden = !n; });
  } catch { /* the badge is optional */ }
}
