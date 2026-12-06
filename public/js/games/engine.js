// js/games/engine.js — shared shell for every game: progress, HUD, timers, win/lose.
// A game is a plain object:
//   { id, name, icon, color, desc,
//     spec(level) -> { text }            // one line shown before the level starts
//     mount(body, ctx)                   // builds the level; calls ctx.win() / ctx.lose()
//   }
// ctx: { level, spec, after(fn,ms), every(fn,ms), clear(t), hud({label:value}), win(note), lose(note) }
import { esc } from "../core/dom.js";

const KEY = "games:v1";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* quota / private mode */ } };
const blank = () => ({ level: 1, best: 0, wins: 0, plays: 0 });

export const getStat = (id) => ({ ...blank(), ...read()[id] });

/** level = next level to play, best = highest level cleared */
export function recordResult(id, level, won) {
  const all = read();
  const s = { ...blank(), ...all[id] };
  s.plays++;
  if (won) { s.wins++; s.best = Math.max(s.best, level); if (level >= s.level) s.level = level + 1; }
  all[id] = s;
  write(all);
  return s;
}

export const totalCleared = (defs) => defs.reduce((a, d) => a + getStat(d.id).best, 0);

/** Runs one level inside `box`. Returns { stop() }. onEnd(won, note) fires once. */
export function play(def, box, level, { onEnd } = {}) {
  const timers = new Set();
  let over = false;
  const state = {};

  box.innerHTML = `<div class="g-hud" data-hud></div><div class="g-body" data-body></div>`;
  const hudEl = box.querySelector("[data-hud]"), body = box.querySelector("[data-body]");

  const paint = () => {
    hudEl.innerHTML = `<span class="g-pill"><small>Level</small><b>${level}</b></span>` +
      Object.entries(state).map(([k, v]) => `<span class="g-pill"><small>${esc(k)}</small><b>${esc(v)}</b></span>`).join("");
  };
  const killTimers = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers.clear(); };
  const finish = (won, note) => {
    if (over) return;
    over = true;
    killTimers();
    onEnd?.(won, note || "");
  };

  const ctx = {
    level,
    spec: def.spec(level),
    after(fn, ms) { const t = setTimeout(() => { timers.delete(t); if (!over) fn(); }, ms); timers.add(t); return t; },
    every(fn, ms) { const t = setInterval(() => { if (!over) fn(); }, ms); timers.add(t); return t; },
    clear(t) { clearTimeout(t); clearInterval(t); timers.delete(t); },
    hud(o) { Object.assign(state, o); paint(); },
    win: (note) => finish(true, note),
    lose: (note) => finish(false, note),
  };
  paint();
  def.mount(body, ctx);
  return { stop() { over = true; killTimers(); } };
}

/* ---------- small helpers shared by the games ---------- */
export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export const hearts = (n, max = 3) => "❤".repeat(Math.max(0, n)) + "·".repeat(Math.max(0, max - n));

/** four answer options around `ans`, all different, never negative unless ans is */
export function numberOptions(ans, spread) {
  const set = new Set([ans]);
  let guard = 0;
  while (set.size < 4 && guard++ < 60) {
    const off = rnd(1, Math.max(3, spread)) * (Math.random() < 0.5 ? -1 : 1);
    const v = ans + off;
    if (v === ans || (ans >= 0 && v < 0)) continue;
    set.add(v);
  }
  let k = 1;
  while (set.size < 4) set.add(ans + k++);
  return shuffled([...set]);
}
