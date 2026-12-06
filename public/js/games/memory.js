// Memory Match — flip cards, find every pair before the moves run out.
import { shuffled } from "./engine.js";

const EMOJI = ["🍎", "🍌", "🍇", "🍉", "🍓", "🍒", "🥝", "🍑", "🥥", "🍍", "🥕", "🌽", "🍄", "🌸", "🌙", "⭐", "⚡", "🔥", "💧", "🍀",
  "🎈", "🎧", "🚀", "🎲", "🧩", "🔔", "🦊", "🐼", "🐸", "🦄", "🐙", "🦋", "🐝", "🐳", "🌵", "🍩"];

export function memorySpec(level) {
  const pairs = Math.min(20, 3 + Math.ceil(level / 2));
  const slack = Math.max(1, Math.round(pairs * Math.max(0.25, 1.6 - level * 0.06)));
  const total = pairs * 2;
  return {
    pairs, limit: pairs + slack,
    peek: Math.max(0, 2200 - level * 90),
    cols: total <= 12 ? 4 : total <= 20 ? 5 : total <= 30 ? 6 : 8,
  };
}

export default {
  id: "memory", name: "Memory Match", icon: "🃏", color: "#6366f1",
  desc: "Find all the pairs before your moves run out.",
  spec(level) { const s = memorySpec(level); return { text: `${s.pairs} pairs · ${s.limit} moves${s.peek ? " · quick peek at the start" : " · no peek"}` }; },
  mount(body, ctx) {
    const s = memorySpec(ctx.level);
    const faces = shuffled(EMOJI).slice(0, s.pairs);
    const cards = shuffled([...faces, ...faces]).map((f, i) => ({ i, f, up: false, done: false }));
    let moves = 0, matched = 0, first = null, lock = true;

    body.innerHTML = `<div class="g-grid g-mem" style="--cols:${s.cols}">${cards.map((c) =>
      `<button class="g-card" data-i="${c.i}" aria-label="card"><span class="g-front">?</span><span class="g-back">${c.f}</span></button>`).join("")}</div>`;
    const els = [...body.querySelectorAll(".g-card")];
    const paint = () => els.forEach((el, i) => { el.classList.toggle("up", cards[i].up || cards[i].done); el.classList.toggle("done", cards[i].done); });
    const hud = () => ctx.hud({ Moves: `${moves}/${s.limit}`, Pairs: `${matched}/${s.pairs}` });
    hud();

    cards.forEach((c) => { c.up = s.peek > 0; });
    paint();
    ctx.after(() => { cards.forEach((c) => { c.up = false; }); paint(); lock = false; }, s.peek || 50);

    body.addEventListener("click", (e) => {
      const b = e.target.closest(".g-card");
      if (!b || lock) return;
      const c = cards[+b.dataset.i];
      if (c.up || c.done) return;
      c.up = true; paint();
      if (!first) { first = c; return; }
      moves++;
      const a = first; first = null;
      if (a.f === c.f) {
        a.done = c.done = true; matched++; paint(); hud();
        if (matched === s.pairs) return ctx.after(() => ctx.win(`Cleared in ${moves} moves`), 350);
      } else {
        lock = true;
        ctx.after(() => { a.up = c.up = false; lock = false; paint(); }, 650);
      }
      hud();
      if (moves >= s.limit && matched < s.pairs) { lock = true; ctx.after(() => ctx.lose("You ran out of moves."), 700); }
    });
  },
};
