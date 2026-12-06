// Number Pattern — find the next number in the sequence.
import { rnd, pick, numberOptions, hearts } from "./engine.js";

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43];

export function patternSpec(level) {
  return { rounds: Math.min(10, 4 + Math.floor(level / 4)), per: Math.max(10, 40 - Math.floor(level * 1.2)), lives: 3 };
}

// Each generator returns the whole sequence; the last number is the answer.
const GENS = [
  [1, (l, n) => { const s = rnd(1, 20), d = rnd(2, 5 + l); return Array.from({ length: n }, (_, i) => s + d * i); }],
  [2, (l, n) => { const s = rnd(1, 4), r = rnd(2, 3); return Array.from({ length: Math.min(n, 6) }, (_, i) => s * r ** i); }],
  [3, (l, n) => { const k = rnd(1, 6), c = rnd(0, 5 + l); return Array.from({ length: n }, (_, i) => (i + k) ** 2 + c); }],
  [4, (l, n) => { const a = rnd(2, 5 + l), b = rnd(2, 5 + l); let v = rnd(1, 20); return Array.from({ length: n }, (_, i) => { const x = v; v += i % 2 ? b : a; return x; }); }],
  [5, (l, n) => { const x = [rnd(1, 5), rnd(2, 7)]; while (x.length < n) x.push(x[x.length - 1] + x[x.length - 2]); return x; }],
  [6, (l, n) => { const s = rnd(1, 10), d = rnd(1, 4), e = rnd(1, 3 + Math.floor(l / 4)); return Array.from({ length: n }, (_, i) => s + d * i + (e * i * (i - 1)) / 2); }],
  [8, (l, n) => { const a = rnd(1, 9), da = rnd(2, 5), b = rnd(10, 30), db = rnd(2, 6); return Array.from({ length: n }, (_, i) => (i % 2 ? b + db * ((i - 1) / 2) : a + da * (i / 2))); }],
  [10, (l, n) => { const m = rnd(1, 3), cube = Math.random() < 0.5; return Array.from({ length: n }, (_, i) => m * (cube ? (i + 1) ** 3 : ((i + 1) * (i + 2)) / 2)); }],
  [12, (l, n) => { const m = rnd(2, 3), c = rnd(-2, 3); let v = rnd(1, 4); return Array.from({ length: n }, () => { const x = v; v = v * m + c; return x; }); }],
  [15, (l, n) => { let v = rnd(1, 10), o = rnd(0, 4); return Array.from({ length: n }, () => { const x = v; v += PRIMES[o++ % PRIMES.length]; return x; }); }],
];

export function makePuzzle(level) {
  const n = level >= 8 ? 7 : 6;
  const gen = pick(GENS.filter(([min]) => level >= min));
  const seq = gen[1](level, n);
  const ans = seq[seq.length - 1];
  const last = Math.abs(seq[seq.length - 1] - seq[seq.length - 2]) || 3;
  return { shown: seq.slice(0, -1), ans, options: numberOptions(ans, Math.max(3, Math.ceil(last * 0.8))) };
}

export default {
  id: "pattern", name: "Number Pattern", icon: "🔢", color: "#0891b2",
  desc: "Spot the rule and name the next number.",
  spec(level) { const s = patternSpec(level); return { text: `${s.rounds} puzzles · ${s.per}s each · ${s.lives} lives` }; },
  mount(body, ctx) {
    const s = patternSpec(ctx.level);
    let done = 0, lives = s.lives, left = s.per, p = null, tick = null;
    const hud = () => ctx.hud({ Puzzle: `${Math.min(done + 1, s.rounds)}/${s.rounds}`, Time: `${left}s`, Lives: hearts(lives) });

    const miss = (why) => { lives--; hud(); if (lives <= 0) return ctx.lose(why); next(); };
    const next = () => {
      left = s.per; p = makePuzzle(ctx.level); hud();
      body.innerHTML = `<div class="g-seq">${p.shown.map((v) => `<span>${v}</span>`).join("")}<span class="g-qm">?</span></div>
        <div class="g-opts">${p.options.map((o) => `<button class="g-opt" data-v="${o}">${o}</button>`).join("")}</div>`;
    };
    body.addEventListener("click", (e) => {
      const b = e.target.closest(".g-opt");
      if (!b || !p) return;
      if (+b.dataset.v === p.ans) { done++; if (done >= s.rounds) return ctx.win("All patterns found"); next(); }
      else { b.classList.add("bad"); miss("Too many wrong answers."); }
    });
    tick = ctx.every(() => { left--; hud(); if (left <= 0) miss("Time ran out."); }, 1000);
    next();
  },
};
