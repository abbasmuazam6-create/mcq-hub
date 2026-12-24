// js/views/today.js — "Today": the student's daily tasks (#/today)
import { esc } from "../core/dom.js";
import { getSyllabus } from "../core/store.js";
import { getProgress } from "../core/progress.js";
import { practiceHref } from "../core/practice-link.js";
import { dailyTasks, streakOf, getGoal, setGoal, GOALS, oncePerDay } from "../core/daily.js";
import { celebrate, feedback } from "../core/feedback.js";

const linkOf = (t) => (t.href === "practice" ? practiceHref() : t.href);

export function taskListHTML(tasks) {
  return `<ul class="td-list">${tasks.map((t) => `
    <li><a class="td-task ${t.complete ? "is-done" : ""}" href="${linkOf(t)}">
      <span class="td-ic" aria-hidden="true">${t.complete ? "✓" : t.icon}</span>
      <span class="td-b"><b>${esc(t.title)}</b>
        <span class="td-bar"><i style="width:${Math.round((t.done / t.target) * 100)}%"></i></span></span>
      <span class="td-n">${t.complete ? "Done" : `${t.done} of ${t.target}`}</span>
    </a></li>`).join("")}</ul>`;
}

export default async function () {
  await getSyllabus();
  const uid = window.__ctx.user.uid;
  let p;
  try { p = await getProgress(uid); }
  catch (e) { return `<div class="st-empty"><p>Your tasks could not be loaded: ${esc(e.message)}</p><a class="btn" href="#/home">Back to Home</a></div>`; }
  const goal = getGoal(uid), plan = dailyTasks({ ...p, goal }), streak = streakOf(p.attempts);

  const html = `
    <section class="bhead" style="--fg:#0f9d58"><div class="bhead-ic">✅</div>
      <div class="bhead-t"><small>${esc(new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }))}</small>
        <h1>${plan.allDone ? "All done for today" : "Today's tasks"}</h1>
        <div class="bhead-pills"><span>${plan.completed} of ${plan.total} done</span>${streak ? `<span>🔥 ${streak}-day streak</span>` : ""}</div></div></section>
    <div class="card">${taskListHTML(plan.tasks)}</div>
    <div class="card"><h2 style="margin:0 0 .25rem;font-size:1.05rem">Daily goal</h2>
      <p class="muted" style="margin:0 0 .75rem">How many questions do you want to answer each day?</p>
      <div class="td-goals" role="group" aria-label="Daily goal">${GOALS.map((n) => `<button type="button" data-goal="${n}" aria-pressed="${n === goal}">${n}</button>`).join("")}</div></div>`;

  return { html, mount(root) {
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-goal]");
      if (!b) return;
      setGoal(uid, +b.dataset.goal);
      feedback("tap");
      window.dispatchEvent(new HashChangeEvent("hashchange"));   // draw again with the new goal
    });
    if (plan.allDone && oncePerDay(uid, "tasks")) celebrate({ icon: "🏆", title: "Daily tasks complete", text: streak > 1 ? `That is ${streak} days in a row.` : "See you tomorrow for new ones." });
  } };
}
