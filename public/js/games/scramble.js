// Word Scramble — rebuild the word from its shuffled letters. Longer words and decoy letters as you level up.
import { rnd, pick, shuffled, hearts } from "./engine.js";

export const WORDS = [
  ["atom", "Smallest unit of an element"], ["gene", "Unit of heredity"], ["cell", "Basic unit of life"], ["acid", "Turns blue litmus red"],
  ["mass", "Amount of matter in an object"], ["wave", "Carries energy without moving matter"], ["lens", "Curved glass that bends light"], ["bone", "Part of the skeleton"],
  ["force", "A push or a pull"], ["virus", "Tiny infectious particle"], ["prism", "Splits white light into colours"], ["nerve", "Carries signals in the body"],
  ["oxide", "Compound of oxygen and another element"], ["power", "Work done per unit time"], ["ratio", "Comparison of two numbers"], ["angle", "Space between two lines"],
  ["graph", "Diagram showing data"], ["lymph", "Fluid of the immune system"], ["enzyme", "Biological catalyst"], ["proton", "Positive particle in the nucleus"],
  ["neuron", "Nerve cell"], ["carbon", "Element with symbol C"], ["vector", "Quantity with size and direction"], ["sphere", "Perfectly round solid"],
  ["matrix", "Rectangular array of numbers"], ["plasma", "Fourth state of matter"], ["tissue", "Group of similar cells"], ["isotope", "Same protons, different neutrons"],
  ["mitosis", "Cell division that makes identical cells"], ["voltage", "Electric potential difference"], ["polygon", "Closed shape with straight sides"], ["cathode", "Negative electrode"],
  ["ecology", "Study of living things and their surroundings"], ["gravity", "Force pulling objects towards Earth"], ["habitat", "Natural home of an organism"], ["inertia", "Resistance to change in motion"],
  ["neutron", "Neutral particle in the nucleus"], ["organism", "A living thing"], ["friction", "Force that opposes motion"], ["electron", "Negative particle"],
  ["momentum", "Mass times velocity"], ["reaction", "A chemical change"], ["molecule", "Group of bonded atoms"], ["variable", "Symbol that can change value"],
  ["bacteria", "Single-celled microorganisms"], ["abundant", "Plentiful"], ["diligent", "Hard-working"], ["eloquent", "Fluent and persuasive"],
  ["velocity", "Speed in a given direction"], ["catalyst", "Speeds up a reaction"], ["evolution", "Gradual change of species over time"], ["magnetism", "Attraction of iron"],
  ["algorithm", "Step-by-step method"], ["frequency", "Waves per second"], ["ecosystem", "Community of living things and environment"], ["conductor", "Lets electricity flow"],
  ["resilient", "Able to recover quickly"], ["ambiguous", "Open to more than one meaning"], ["diffusion", "Spreading from high to low concentration"], ["chromosome", "Thread of DNA"],
  ["meticulous", "Very careful and precise"], ["benevolent", "Kind and generous"], ["hypothesis", "Testable explanation"], ["metabolism", "Chemical processes in the body"],
  ["hemoglobin", "Oxygen-carrying protein in blood"], ["centrifuge", "Spins samples to separate them"], ["equilibrium", "State of balance"], ["respiration", "Releases energy from food"],
  ["circulation", "Flow of blood around the body"], ["temperature", "How hot or cold something is"], ["electricity", "Flow of electric charge"], ["antibiotics", "Medicines that kill bacteria"],
  ["conservation", "Protecting natural resources"], ["reproduction", "Making new organisms"],
];

export function scrambleSpec(level) {
  const minLen = Math.min(11, 4 + Math.floor((level - 1) / 3));
  return {
    minLen, maxLen: Math.min(13, minLen + 2),
    words: Math.min(10, 3 + Math.floor(level / 3)),
    per: Math.max(15, Math.round(45 - level * 1.2)),
    decoys: level >= 12 ? Math.min(4, Math.floor((level - 8) / 4)) : 0,
    lives: 3,
  };
}

export function chooseWords(level, count) {
  const s = scrambleSpec(level);
  let pool = WORDS.filter(([w]) => w.length >= s.minLen && w.length <= s.maxLen);
  if (pool.length < 3) pool = [...WORDS].sort((a, b) => Math.abs(a[0].length - s.minLen) - Math.abs(b[0].length - s.minLen)).slice(0, 8);
  const out = [];
  let bag = shuffled(pool);
  while (out.length < count) { if (!bag.length) bag = shuffled(pool); out.push(bag.pop()); }
  return out;
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
export function scramble(word, decoys = 0) {
  const letters = word.split("");
  for (let i = 0; i < decoys; i++) letters.push(pick(LETTERS.split("")));
  let out = shuffled(letters), guard = 0;
  while (out.join("").slice(0, word.length) === word && guard++ < 10) out = shuffled(letters);
  return out;
}

export default {
  id: "scramble", name: "Word Scramble", icon: "🔤", color: "#a855f7",
  desc: "Unscramble science and vocabulary words.",
  spec(level) { const s = scrambleSpec(level); return { text: `${s.words} words · ${s.minLen}-${s.maxLen} letters · ${s.per}s each${s.decoys ? ` · ${s.decoys} decoy letter${s.decoys > 1 ? "s" : ""}` : ""}` }; },
  mount(body, ctx) {
    const s = scrambleSpec(ctx.level);
    const list = chooseWords(ctx.level, s.words);
    let idx = 0, lives = s.lives, left = s.per, word = "", hint = "", tiles = [], used = [], ans = [];
    const hud = () => ctx.hud({ Word: `${Math.min(idx + 1, s.words)}/${s.words}`, Time: `${left}s`, Lives: hearts(lives) });

    const draw = () => {
      body.innerHTML = `<p class="g-hint">💡 ${hint}</p>
        <div class="g-slots">${Array.from({ length: word.length }, (_, i) => `<button class="g-slot ${ans[i] ? "full" : ""}" data-slot="${i}">${ans[i] ? ans[i].c.toUpperCase() : ""}</button>`).join("")}</div>
        <div class="g-tiles">${tiles.map((t, i) => `<button class="g-tile" data-tile="${i}" ${used[i] ? "disabled" : ""}>${t.toUpperCase()}</button>`).join("")}</div>
        <div class="g-actions"><button class="btn ghost sm" data-clear>Clear</button><button class="btn ghost sm" data-skip>Skip (−1 life)</button></div>`;
    };
    const load = () => {
      [word, hint] = list[idx];
      tiles = scramble(word, s.decoys); used = tiles.map(() => false); ans = []; left = s.per;
      hud(); draw();
    };
    const wrong = (why) => { lives--; hud(); if (lives <= 0) return ctx.lose(why); ans = []; used = tiles.map(() => false); draw(); };

    body.addEventListener("click", (e) => {
      const t = e.target.closest("[data-tile]"), sl = e.target.closest("[data-slot]");
      if (t && !t.disabled) {
        const i = +t.dataset.tile;
        if (ans.length >= word.length) return;
        used[i] = true; ans.push({ c: tiles[i], i }); draw();
        if (ans.length === word.length) {
          if (ans.map((a) => a.c).join("") === word) {
            idx++;
            if (idx >= s.words) return ctx.win("Every word unscrambled");
            return ctx.after(load, 250);
          }
          const box = body.querySelector(".g-slots"); box?.classList.add("shake");
          ctx.after(() => wrong("Too many wrong words."), 350);
        }
      } else if (sl) {
        const i = +sl.dataset.slot;
        if (ans[i] && i === ans.length - 1) { used[ans[i].i] = false; ans.pop(); draw(); }
      } else if (e.target.closest("[data-clear]")) { ans = []; used = tiles.map(() => false); draw(); }
      else if (e.target.closest("[data-skip]")) { lives--; hud(); if (lives <= 0) return ctx.lose("You skipped too many."); idx++; if (idx >= s.words) return ctx.win("You made it through"); load(); }
    });
    ctx.every(() => { left--; hud(); if (left <= 0) wrong("Time ran out."), left = s.per; }, 1000);
    load();
  },
};
