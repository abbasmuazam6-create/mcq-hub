// public/labs/lab.js — opens one lab: lab.html?id=cell
import { getLab } from "./catalog.js";
import { World, webglWorks } from "./engine.js";
import { LabUI, esc } from "./ui.js";
import { getFeedback, setFeedback } from "../js/core/feedback.js";

const root = document.getElementById("lab"), $ = (s) => root.querySelector(s);
const app = window.__LAB_APP || null;              // set by the Android app, which has its own copy of the labs
const lab = getLab(app ? app.id : new URLSearchParams(location.search).get("id")), inApp = !!app;
if (app) setFeedback({ sound: app.sound, vibration: app.vibration, animation: app.animation });

function leave() {
  if (window.TopperLab) return window.TopperLab.postMessage(JSON.stringify({ type: "close" }));
  location.href = "app.html#/labs";
}
$("#back").onclick = leave;

const stop = (title, text) => { $("#start").innerHTML = `<div class="card-box still"><h1>${esc(title)}</h1><p>${esc(text)}</p><button class="lab-btn" type="button">Back to labs</button></div>`; $("#start button").onclick = leave; };

async function open() {
  if (!lab) return stop("Lab not found", "This lab does not exist, or it has been moved.");
  document.title = `${lab.title} · Topper Hub`;
  $("#title").textContent = lab.title;
  if (!webglWorks()) return stop("3D is not available here", "This phone or browser cannot show 3D. Update your browser, or try another device.");
  let mod;
  try { mod = await lab.load(); } catch (e) { console.error(e); return stop("The lab could not be loaded", "Check your internet connection and try again."); }

  const fly = lab.id === "cell";
  const touch = matchMedia("(pointer: coarse)").matches || inApp;
  root.classList.toggle("keys", !touch);
  const world = new World($("#stage"), fly ? { fly: true, speed: 8.5, far: 130 } : { speed: 2.9 });
  world.enabled = false;
  const ui = new LabUI(root, world, { fly });
  const run = mod.default(world, ui);
  world.updaters.push((dt) => run.update(dt));
  world.start();
  window.__lab = { world, ui, run };               // used by the automatic tests

  $("#start").innerHTML = `<div class="card-box still"><small>${esc(lab.subject)}</small><h1>${esc(mod.INTRO.title)}</h1><p>${esc(mod.INTRO.text)}</p>
    <ul class="how">${(touch ? ["Left circle: move", "Drag the screen: look around", fly ? "▲ ▼ buttons: up and down" : "Come close to use things"]
      : ["W A S D or arrow keys: move", "Drag with the mouse: look around", fly ? "Space and C: up and down" : "E: use what is in front of you"]).map((t) => `<li>${t}</li>`).join("")}</ul>
    <button class="lab-btn" type="button">Enter the lab</button></div>`;
  const go = $("#start button"); go.focus();
  go.onclick = () => { $("#start").hidden = true; root.classList.add("live"); world.enabled = true; };

  const sound = $("#sound"), paint = () => { const on = getFeedback().sound; sound.textContent = on ? "Sound on" : "Sound off"; sound.setAttribute("aria-pressed", on); };
  sound.onclick = () => { setFeedback({ sound: !getFeedback().sound }); paint(); }; paint();
  addEventListener("lab-finished", (e) => {
    const result = { id: lab.id, title: lab.title, score: e.detail.score };
    window.TopperLab?.postMessage(JSON.stringify({ type: "finished", ...result }));
    if (!inApp) import("../js/core/lab-results.js").then((m) => m.saveLabResult(result)).catch((e) => console.warn("[labs]", e));
  });
}
open();
