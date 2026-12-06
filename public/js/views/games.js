// js/views/games.js — Games hub (#/games) and one game (#/games/<id>). Infinite levels, each harder than the last.
import { esc } from "../core/dom.js";
import { GAMES } from "../games/index.js";
import { getStat, recordResult, totalCleared, play } from "../games/engine.js";

let live = null;   // the running level, so leaving the page stops its timers
const stopLive = () => { live?.stop(); live = null; };

export default async function ({ arg } = {}) {
  stopLive();
  const def = GAMES.find((g) => g.id === arg);
  return def ? gamePage(def) : hub();
}

/* ---------------- hub ---------------- */
function hub() {
  const cleared = totalCleared(GAMES);
  const html = `
    <section class="bhead card-3d" style="--fg:#f97316"><div class="bhead-ic">🎮</div>
      <div class="bhead-t"><small>Brain games</small><h1>Games</h1>
        <div class="bhead-pills"><span>Endless levels — every level is harder than the last</span><span>${cleared} level${cleared === 1 ? "" : "s"} cleared</span></div></div></section>
    <div class="bgrid">${GAMES.map((g, i) => {
      const s = getStat(g.id);
      return `<a class="bcard card-3d" href="#/games/${g.id}" style="--fg:${g.color};--i:${i}">
        <span class="bcard-ic">${g.icon}</span><span class="bcard-n">${esc(g.name)}</span>
        <span class="bcard-m">${esc(g.desc)}</span>
        <span class="g-badge" style="background:${g.color}">${s.best ? `Level ${s.level}` : "New"}</span>
        <span class="bcard-arrow">Play →</span></a>`;
    }).join("")}</div>
    <p class="muted" style="margin-top:1rem">Your progress is saved on this device.</p>`;
  return { html, mount() {} };
}

/* ---------------- one game ---------------- */
function gamePage(def) {
  const html = `
    <button class="back" data-go>← Games</button>
    <section class="bhead card-3d" style="--fg:${def.color}"><div class="bhead-ic">${def.icon}</div>
      <div class="bhead-t"><small>Game</small><h1>${esc(def.name)}</h1><div class="bhead-pills"><span>${esc(def.desc)}</span></div></div></section>
    <div id="gStage"></div>`;

  return {
    html,
    mount(root) {
      const stage = root.querySelector("#gStage");
      let lvl = getStat(def.id).level;

      root.querySelector("[data-go]").onclick = () => { stopLive(); location.hash = "#/games"; };
      window.addEventListener("hashchange", stopLive, { once: true });

      const intro = () => {
        stopLive();
        const s = getStat(def.id), sp = def.spec(lvl);
        stage.innerHTML = `<div class="card g-card-intro">
          <div class="g-level"><button class="btn ghost sm" data-step="-1" ${lvl <= 1 ? "disabled" : ""} aria-label="Previous level">‹</button>
            <div><small class="muted">Level</small><b>${lvl}</b></div>
            <button class="btn ghost sm" data-step="1" ${lvl >= s.level ? "disabled" : ""} aria-label="Next level">›</button></div>
          <p class="g-spec">${esc(sp.text)}</p>
          <p class="muted" style="margin:0 0 1rem">${s.best ? `Highest level cleared: ${s.best}` : "Clear a level to unlock the next one."}</p>
          <button class="btn btn-3d" data-play>${lvl < s.level ? "Replay" : "Start"} level ${lvl} →</button></div>`;
      };

      const start = () => {
        stopLive();
        stage.innerHTML = `<div class="card g-play" data-box></div>`;
        live = play(def, stage.querySelector("[data-box]"), lvl, { onEnd: (won, note) => end(won, note) });
      };

      const end = (won, note) => {
        const s = recordResult(def.id, lvl, won);
        stage.innerHTML = `<div class="card g-card-intro g-end ${won ? "win" : "lose"}">
          <div class="g-big">${won ? "🎉" : "😅"}</div>
          <h2>${won ? `Level ${lvl} cleared!` : "Not this time"}</h2>
          <p class="muted">${esc(note)}${won ? ` Next up: level ${lvl + 1}, a little harder.` : " Give it another go."}</p>
          <div class="row" style="justify-content:center">
            ${won ? `<button class="btn btn-3d" data-next>Level ${lvl + 1} →</button>` : `<button class="btn btn-3d" data-play>Try again</button>`}
            <button class="btn ghost" data-menu>${won ? "Replay this level" : "Choose level"}</button>
            <a class="btn ghost" href="#/games">All games</a></div></div>`;
        stage.querySelector("[data-menu]").onclick = () => { if (won) start(); else intro(); };
        const nx = stage.querySelector("[data-next]");
        if (nx) nx.onclick = () => { lvl = Math.min(lvl + 1, s.level); start(); };
      };

      stage.addEventListener("click", (e) => {
        const st = e.target.closest("[data-step]");
        if (st) { lvl = Math.max(1, Math.min(getStat(def.id).level, lvl + +st.dataset.step)); return intro(); }
        if (e.target.closest("[data-play]")) start();
      });
      intro();
    },
  };
}
