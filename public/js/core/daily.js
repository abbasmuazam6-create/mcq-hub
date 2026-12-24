// js/core/daily.js — today's tasks. The same rules are used in the Android app
// (lib/features/daily/daily_plan.dart): change both together.
export const GOALS = [10, 20, 30, 50];
export const DEFAULT_GOAL = 20;
export const REVISE_TARGET = 5;

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function getGoal(uid) {
  try { const n = Number(localStorage.getItem(`daily_goal:${uid}`)); return GOALS.includes(n) ? n : DEFAULT_GOAL; }
  catch { return DEFAULT_GOAL; }
}
export function setGoal(uid, n) { try { localStorage.setItem(`daily_goal:${uid}`, String(n)); } catch { /* ignore */ } }

const isMistakes = (a) => a.kind === "mistakes" || a.mode === "mistakes";
const answeredIn = (a) => (a.correct || 0) + (a.wrong || 0);

// attempts: finished tests of this student (any day). mistakes: questions still in the mistakes list.
export function dailyTasks({ attempts, mistakes, goal = DEFAULT_GOAL, now = new Date() }) {
  const today = attempts.filter((a) => a.createdAt && dayKey(new Date(a.createdAt)) === dayKey(now));
  const answered = today.reduce((n, a) => n + answeredIn(a), 0);
  const revised = today.filter(isMistakes).reduce((n, a) => n + answeredIn(a), 0);
  const tasks = [
    { id: "practice", icon: "🎯", title: `Answer ${goal} questions`, done: answered, target: goal, href: "practice" },
    { id: "test", icon: "📝", title: "Finish one test", done: today.length, target: 1, href: "#/custom" },
  ];
  // Only when there is something to revise, or it was already revised today.
  if (mistakes > 0 || revised > 0) {
    const target = Math.max(1, Math.min(REVISE_TARGET, mistakes + revised));
    tasks.splice(1, 0, { id: "revise", icon: "🔁", title: `Revise ${target} mistake${target === 1 ? "" : "s"}`, done: revised, target, href: "#/wrong" });
  }
  tasks.forEach((t) => { t.done = Math.min(t.done, t.target); t.complete = t.done >= t.target; });
  const completed = tasks.filter((t) => t.complete).length;
  return { tasks, completed, total: tasks.length, allDone: completed === tasks.length, answered };
}

// Days in a row with practice. Yesterday still counts until today is over.
export function streakOf(attempts, now = new Date()) {
  const days = new Set(attempts.filter((a) => a.createdAt).map((a) => dayKey(new Date(a.createdAt))));
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// True once per day per student for each name, e.g. the "all tasks done" celebration.
export function oncePerDay(uid, name) {
  const k = `once:${name}:${uid}`;
  try { if (localStorage.getItem(k) === dayKey()) return false; localStorage.setItem(k, dayKey()); return true; }
  catch { return false; }
}
