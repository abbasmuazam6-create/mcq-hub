// Quick Math — answer as many sums as needed before the clock or your lives run out.
import { rnd, pick, numberOptions, hearts } from "./engine.js";

export function mathSpec(level) {
  const need = Math.min(25, 5 + Math.floor(level / 2));
  const per = Math.max(3.2, 8 - level * 0.2);
  return { need, time: Math.round(need * per), lives: 3 };
}

export function makeQuestion(level) {
  const d = Math.min(4, 1 + Math.floor((level - 1) / 4));
  const max = 10 ** d - 1, min = d === 1 ? 1 : 10 ** (d - 1);
  const kinds = ["+", "-"];
  if (level >= 3) kinds.push("×");
  if (level >= 6) kinds.push("mix");
  if (level >= 10) kinds.push("÷", "sq");
  const k = pick(kinds);
  let text, ans;
  if (k === "+") { const a = rnd(min, max), b = rnd(min, max); text = `${a} + ${b}`; ans = a + b; }
  else if (k === "-") { const a = rnd(min, max), b = rnd(min, a); text = `${a} − ${b}`; ans = a - b; }
  else if (k === "×") { const m = Math.min(30, 8 + level); const a = rnd(2, m), b = rnd(2, m); text = `${a} × ${b}`; ans = a * b; }
  else if (k === "mix") {
    const a = rnd(2, 20 + level), b = rnd(2, 12), c = rnd(2, 12);
    if (Math.random() < 0.5) { text = `${a} + ${b} × ${c}`; ans = a + b * c; }
    else { const big = a + b; text = `(${big} − ${b}) × ${c}`; ans = a * c; }
  } else if (k === "÷") { const b = rnd(2, 12 + Math.floor(level / 2)), q = rnd(2, 15 + Math.floor(level / 2)); text = `${b * q} ÷ ${b}`; ans = q; }
  else { const a = rnd(11, 15 + level); text = `${a}²`; ans = a * a; }
  return { text, ans, options: numberOptions(ans, Math.max(3, Math.ceil(Math.abs(ans) * 0.12))) };
}

export default {
  id: "math", name: "Quick Math", icon: "➗", color: "#f97316",
  desc: "Race the clock with sums that get tougher every level.",
  spec(level) { const s = mathSpec(level); return { text: `${s.need} correct answers in ${s.time}s · ${s.lives} lives` }; },
  mount(body, ctx) {
    const s = mathSpec(ctx.level);
    let got = 0, lives = s.lives, left = s.time, q = null;
    const hud = () => ctx.hud({ Solved: `${got}/${s.need}`, Time: `${left}s`, Lives: hearts(lives) });

    const next = () => {
      q = makeQuestion(ctx.level);
      body.innerHTML = `<div class="g-q">${q.text} = ?</div><div class="g-opts">${q.options.map((o) => `<button class="g-opt" data-v="${o}">${o}</button>`).join("")}</div>`;
    };
    body.addEventListener("click", (e) => {
      const b = e.target.closest(".g-opt");
      if (!b || !q) return;
      if (+b.dataset.v === q.ans) { got++; hud(); if (got >= s.need) return ctx.win(`${left}s to spare`); }
      else { lives--; hud(); b.classList.add("bad"); if (lives <= 0) return ctx.lose("You ran out of lives."); }
      if (+b.dataset.v === q.ans) next(); else setTimeout(() => b.classList.remove("bad"), 250);
    });
    ctx.every(() => { left--; hud(); if (left <= 0) ctx.lose("Time is up."); }, 1000);
    hud(); next();
  },
};
