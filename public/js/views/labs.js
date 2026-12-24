// js/views/labs.js — list of virtual labs (#/labs)
import { esc } from "../core/dom.js";
import { LABS } from "../../labs/catalog.js";
import { getLabResults } from "../core/lab-results.js";

export default async function () {
  const done = await getLabResults(window.__ctx.user.uid);
  return `
    <section class="bhead" style="--fg:#0891b2"><div class="bhead-ic">🔬</div>
      <div class="bhead-t"><small>Walk in and explore</small><h1>Virtual labs</h1>
      <div class="bhead-pills"><span>${LABS.filter((l) => done[l.id]).length} of ${LABS.length} finished</span></div></div></section>
    <div class="lab-list">${LABS.map((l) => `
      <a class="card lab-tile" href="lab.html?id=${l.id}" style="--fg:${l.color}">
        <span class="lab-ic" aria-hidden="true">${l.icon}</span>
        <span class="lab-t"><small>${esc(l.subject)} · about ${l.minutes} min</small><b>${esc(l.title)}</b><span>${esc(l.about)}</span></span>
        <span class="lab-s">${done[l.id] ? `Best ${done[l.id].best}%` : "Enter"}</span></a>`).join("")}</div>
    <p class="muted" style="font-size:.85rem">More labs are on the way.</p>`;
}
