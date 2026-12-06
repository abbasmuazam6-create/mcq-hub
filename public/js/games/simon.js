// Sequence Memory — watch the pads light up, then repeat the order. Every 5th level you repeat it BACKWARDS.
import { rnd, hearts } from "./engine.js";

const COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#06b6d4", "#ec4899", "#84cc16", "#f97316"];

export function simonSpec(level) {
  const pads = level < 4 ? 4 : level < 8 ? 6 : 9;
  return { pads, cols: pads === 4 ? 2 : 3, length: level <= 12 ? level + 2 : 14 + Math.floor((level - 12) / 2), show: Math.max(220, 650 - level * 18), reverse: level % 5 === 0, lives: 2 };
}

export default {
  id: "simon", name: "Sequence Memory", icon: "🎵", color: "#e11d48",
  desc: "Remember the order of the flashing pads.",
  spec(level) { const s = simonSpec(level); return { text: `${s.length} steps · ${s.pads} pads${s.reverse ? " · repeat it BACKWARDS" : ""}` }; },
  mount(body, ctx) {
    const s = simonSpec(ctx.level);
    const seq = Array.from({ length: s.length }, () => rnd(0, s.pads - 1));
    let lives = s.lives, step = 0, accept = false;
    const need = () => (s.reverse ? [...seq].reverse() : seq);
    const hud = () => ctx.hud({ Steps: `${step}/${s.length}`, Lives: hearts(lives, s.lives) });

    body.innerHTML = `<p class="g-hint" data-msg></p><div class="g-grid g-simon" style="--cols:${s.cols}">${Array.from({ length: s.pads }, (_, i) =>
      `<button class="g-pad" data-p="${i}" style="--c:${COLORS[i]}" aria-label="pad ${i + 1}"></button>`).join("")}</div>`;
    const pads = [...body.querySelectorAll(".g-pad")], msg = body.querySelector("[data-msg]");
    const flash = (i, ms) => { pads[i].classList.add("lit"); ctx.after(() => pads[i].classList.remove("lit"), ms); };

    const show = () => {
      accept = false; step = 0; hud();
      msg.textContent = s.reverse ? "Watch… then repeat in REVERSE order" : "Watch carefully…";
      seq.forEach((p, k) => ctx.after(() => flash(p, s.show * 0.7), 700 + k * (s.show + 120)));
      ctx.after(() => { accept = true; msg.textContent = s.reverse ? "Your turn — last one first!" : "Your turn!"; }, 700 + seq.length * (s.show + 120));
    };

    body.addEventListener("click", (e) => {
      const b = e.target.closest(".g-pad");
      if (!b || !accept) return;
      const i = +b.dataset.p;
      flash(i, 180);
      if (need()[step] === i) {
        step++; hud();
        if (step >= s.length) { accept = false; ctx.after(() => ctx.win("Perfect memory"), 400); }
      } else {
        lives--; accept = false; hud();
        if (lives <= 0) return ctx.after(() => ctx.lose("Wrong pad."), 350);
        msg.textContent = "Not quite — watch again";
        ctx.after(show, 900);
      }
    });
    show();
  },
};
