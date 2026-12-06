// Sharp Eyes — tap the one square whose colour is slightly different. Differences shrink as you level up.
import { rnd, hearts } from "./engine.js";

export function oddSpec(level) {
  return {
    n: Math.min(8, 2 + Math.floor((level + 2) / 3)),
    rounds: Math.min(15, 6 + Math.floor(level / 3)),
    delta: Math.max(1.5, 26 - level * 1.3),
    per: Math.max(3, Math.round(9 - level * 0.2)),
    lives: 3,
  };
}

export default {
  id: "oddone", name: "Sharp Eyes", icon: "👁️", color: "#0f9d58",
  desc: "Find the square with a slightly different colour.",
  spec(level) { const s = oddSpec(level); return { text: `${s.rounds} rounds · ${s.n}×${s.n} grid · ${s.per}s each` }; },
  mount(body, ctx) {
    const s = oddSpec(ctx.level);
    let done = 0, lives = s.lives, left = s.per, odd = 0;
    const hud = () => ctx.hud({ Round: `${Math.min(done + 1, s.rounds)}/${s.rounds}`, Time: `${left}s`, Lives: hearts(lives) });

    const miss = (why) => { lives--; hud(); if (lives <= 0) return ctx.lose(why); next(); };
    const next = () => {
      left = s.per; hud();
      const hue = rnd(0, 359), sat = rnd(55, 80), light = rnd(40, 62);
      const off = (Math.random() < 0.5 ? -1 : 1) * s.delta;
      odd = rnd(0, s.n * s.n - 1);
      body.innerHTML = `<div class="g-grid g-odd" style="--cols:${s.n}">${Array.from({ length: s.n * s.n }, (_, i) =>
        `<button class="g-sq" data-i="${i}" style="background:hsl(${hue} ${sat}% ${i === odd ? light + off : light}%)" aria-label="square"></button>`).join("")}</div>`;
    };
    body.addEventListener("click", (e) => {
      const b = e.target.closest(".g-sq");
      if (!b) return;
      if (+b.dataset.i === odd) { done++; if (done >= s.rounds) return ctx.win("Eagle eyes!"); next(); }
      else miss("Too many misses.");
    });
    ctx.every(() => { left--; hud(); if (left <= 0) miss("Time ran out."); }, 1000);
    next();
  },
};
