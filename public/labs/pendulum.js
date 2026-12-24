// public/labs/pendulum.js — physics room: time a pendulum, plot T² against L, find g.
import { THREE, textTexture } from "./engine.js";
import { esc, feedback } from "./ui.js";
import { PLACES, stepPendulum, measureG, differentLengths } from "./pendulum-math.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PIVOT = V(0, 2.3, -3.05), NEED = 3;

export const INTRO = {
  title: "Physics laboratory",
  text: "Walk to the bench with the pendulum. Time its swings for at least three different lengths, and the graph will give you the strength of gravity.",
};

export default function pendulum(world, ui) {
  const { scene } = world;
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
  const solid = [];                                // things to walk around: { x, z, w, d }
  const box = (w, h, d, m, x, y, z, parent = scene) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };

  scene.background = new THREE.Color(0xbfe0f5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 2));
  const sun = new THREE.DirectionalLight(0xfff3da, 1.6); sun.position.set(5, 6, 4); scene.add(sun);

  /* room 11 x 10 x 3.4 */
  const tiles = document.createElement("canvas"); tiles.width = tiles.height = 128;
  const g2 = tiles.getContext("2d"); g2.fillStyle = "#d9d3c7"; g2.fillRect(0, 0, 128, 128); g2.strokeStyle = "#bdb5a5"; g2.lineWidth = 3; g2.strokeRect(0, 0, 128, 128);
  const floorTex = new THREE.CanvasTexture(tiles); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(14, 13); floorTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 10), mat(0xffffff, { map: floorTex })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const wall = mat(0xeef3f7), trim = mat(0x1f4b7a);
  box(11, 0.1, 10, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.35 }), 0, 3.45, 0);
  box(11, 3.4, 0.1, wall, 0, 1.7, -5); box(11, 3.4, 0.1, wall, 0, 1.7, 5); box(0.1, 3.4, 10, wall, 5.5, 1.7, 0);
  box(0.1, 1, 10, wall, -5.5, 0.5, 0); box(0.1, 0.6, 10, wall, -5.5, 3.1, 0);                      // window wall
  for (let z = -5; z <= 5; z += 2.5) box(0.12, 1.9, 0.12, trim, -5.5, 1.9, z);
  box(11, 0.12, 0.03, trim, 0, 0.06, -4.94); box(0.03, 0.12, 10, trim, 5.44, 0.06, 0);
  for (const x of [-2.6, 2.6]) box(1.6, 0.06, 0.5, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.7 }), x, 3.38, 0);

  const poster = (lines, x, y, z, ry, w = 1.9, h = 1.2, bg = "#12355b", ink = "#fff", size = 40) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(lines, { w: 640, h: Math.round((640 * h) / w), bg, ink, size }), transparent: true }));
    p.position.set(x, y, z); p.rotation.y = ry; scene.add(p);
  };
  poster(["T = time for one full swing", "T = 2π √(L / g)", "T² = (4π² / g) × L"], -3.25, 2.05, -4.93, 0, 3.2, 1.3, "#154734", "#f3fff8", 46);
  poster(["Keep the angle small", "Time many swings,", "then divide"], 5.43, 1.9, -1.5, -Math.PI / 2, 1.9, 1.2);
  poster(["Change one thing", "at a time"], 5.43, 1.9, 1.6, -Math.PI / 2, 1.9, 1, "#7a3b12");

  /* benches and stools */
  const top = mat(0x8a5a33), leg = mat(0x39424e);
  const bench = (x, z, w = 2.6, d = 0.95) => {
    box(w, 0.07, d, top, x, 0.9, z); for (const sx of [-1, 1]) box(0.08, 0.88, d - 0.1, leg, x + sx * (w / 2 - 0.1), 0.44, z);
    solid.push({ x, z, w, d });
  };
  const stool = (x, z) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 20), top); s.position.set(x, 0.58, z); scene.add(s); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.15, 0.56, 10), leg); l.position.set(x, 0.28, z); scene.add(l); solid.push({ x, z, w: 0.36, d: 0.36 }); };
  bench(0, -3.2, 3, 1); bench(-3, 1); bench(3, 1); stool(-3.6, 1.9); stool(-2.4, 1.9); stool(2.4, 1.9); stool(3.6, 1.9);
  box(0.5, 0.32, 0.36, mat(0x2b6cb0), -3.3, 1.1, 1); const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), mat(0x2f80c9)); globe.position.set(3.4, 1.25, 1); scene.add(globe);
  box(0.03, 0.2, 0.03, leg, 3.4, 1, 1); box(0.32, 0.05, 0.24, mat(0xb23b3b), 2.6, 0.96, 1); box(0.3, 0.05, 0.22, mat(0xe0a030), 2.62, 1.01, 1);

  /* the stand and the pendulum */
  const steel = mat(0x9aa7b4, { metalness: 0.7, roughness: 0.35 });
  box(0.5, 0.05, 0.36, mat(0x333b46), -0.42, 0.955, PIVOT.z - 0.12); box(0.035, 1.42, 0.035, steel, -0.42, 1.68, PIVOT.z - 0.12); box(0.5, 0.035, 0.035, steel, -0.2, 2.34, PIVOT.z - 0.12); box(0.05, 0.08, 0.16, steel, 0, 2.33, PIVOT.z - 0.05);
  const swing = new THREE.Group(); swing.position.copy(PIVOT); scene.add(swing);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 6), mat(0xf4f1e8)); swing.add(string);
  const bob = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), mat(0xd23f31, { metalness: 0.35, roughness: 0.35 })); swing.add(bob);
  const dial = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.215, 40, 1, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1f4b7a, side: THREE.DoubleSide })); dial.position.copy(PIVOT).add(V(0, 0, -0.05)); scene.add(dial);

  /* the experiment */
  const e = { length: 0.5, degrees: 10, mass: 100, place: "Earth", running: false, watch: 0, timing: false, from: 0, counted: 0, rows: [], done: false, note: "" };
  const s = { angle: 0, speed: 0, swings: 0 };
  let panel = null, right = 0;
  const pose = () => {
    string.scale.y = e.length; string.position.y = -e.length / 2; bob.position.y = -e.length; bob.scale.setScalar(0.032 + Math.cbrt(e.mass) * 0.0062); swing.rotation.z = s.angle;
  };
  const rest = () => { Object.assign(s, { angle: (e.degrees * Math.PI) / 180, speed: 0, swings: 0 }); Object.assign(e, { running: false, timing: false, watch: 0, counted: 0 }); pose(); };
  rest();

  const rowsHere = () => e.rows.filter((r) => r.place === e.place);
  const goal = () => {
    const n = differentLengths(rowsHere());
    ui.goal(world.enabled ? "Walk to the pendulum" : n < NEED ? `Measure ${NEED} different lengths` : "Read g from your graph", `${Math.min(n, NEED)} of ${NEED}`);
    ui.pointTo(PIVOT);
  };

  const spot = world.addSpot({ id: "pendulum", position: V(0, 1.6, -2), radius: 1.55, label: "Use the pendulum", onUse: open });
  world.constrain = (p, prev) => {
    const R = 0.32;
    for (const b of solid) {
      const inX = Math.abs(p.x - b.x) < b.w / 2 + R, inZ = Math.abs(p.z - b.z) < b.d / 2 + R;
      if (!inX || !inZ) continue;
      if (Math.abs(prev.x - b.x) >= b.w / 2 + R) p.x = prev.x; else if (Math.abs(prev.z - b.z) >= b.d / 2 + R) p.z = prev.z; else p.copy(prev);
    }
    p.x = Math.min(5.1, Math.max(-5.1, p.x)); p.z = Math.min(4.6, Math.max(-4.6, p.z));
  };

  const slider = (id, name, min, max, step, value, unit) => `<label class="ctl"><span>${name}<output id="o-${id}">${value} ${unit}</output></span><input type="range" id="i-${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}"></label>`;
  function open() {
    const wide = world.mount.clientWidth > world.mount.clientHeight;
    panel = ui.panel(`
      <div class="p-top"><h2>Pendulum</h2><button type="button" class="link" data-a="leave">Walk away</button></div>
      <div class="p-row"><button type="button" class="lab-btn" data-a="release" autofocus>Release</button><button type="button" class="lab-btn alt" data-a="watch">Start stopwatch</button></div>
      <div class="p-read"><div><small>Stopwatch</small><b id="r-watch">0.00 s</b></div><div><small>Full swings</small><b id="r-swings">0</b></div></div>
      <p class="p-note" id="r-note" aria-live="polite"></p>
      ${slider("length", "Length L", 0.2, 1.2, 0.05, e.length, "m")}${slider("degrees", "Angle", 5, 60, 5, e.degrees, "°")}${slider("mass", "Mass", 50, 500, 50, e.mass, "g")}
      <label class="ctl"><span>Place</span><select id="i-place">${Object.keys(PLACES).map((p) => `<option ${p === e.place ? "selected" : ""}>${p}</option>`).join("")}</select></label>
      <div id="r-table"></div><canvas id="r-graph" width="560" height="330" role="img" aria-label="Graph of T squared against length"></canvas>
      <div id="r-result"></div>`, "panel");
    const at = wide ? V(0.75, 1.75, -0.75) : V(0, 1.45, 0.1), look = wide ? V(0.62, 1.68, -3.05) : V(0, 0.75, -3.05);
    world.flyTo(at, look); note(""); draw(); goal();
    panel.oninput = (ev) => {
      const id = ev.target.id.slice(2); if (!id) return;
      if (id === "place") e.place = ev.target.value; else { e[id] = +ev.target.value; panel.querySelector(`#o-${id}`).textContent = `${e[id]} ${ev.target.dataset.unit}`; }
      rest(); note(""); draw(); goal();
    };
    panel.onclick = (ev) => { const a = ev.target.closest("[data-a]")?.dataset.a; if (a) actions[a](); };
    ui._onClose = actions.leave;
  }
  const note = (t) => { e.note = t; const n = panel?.querySelector("#r-note"); if (n) n.textContent = t || (e.degrees > 15 ? "Large angle: the formula works best up to about 15°." : "Release the bob, then time 10 full swings."); };

  const actions = {
    async leave() { ui.close(); world.enabled = false; panel = null; rest(); await world.backToWalking(); goal(); },
    release() { rest(); e.running = true; feedback("tap"); note(""); buttons(); },
    watch() {
      if (!e.timing) {
        if (!e.running) { rest(); e.running = true; }
        e.timing = true; e.watch = 0; e.from = s.swings; feedback("tap"); note("Stop after 10 or more full swings.");
      } else {
        e.timing = false; const n = s.swings - e.from;
        if (n < 5) note("Too few swings. Time at least 5, and 10 is better.");
        else { e.rows.push({ length: e.length, mass: e.mass, degrees: e.degrees, place: e.place, swings: n, time: e.watch, period: e.watch / n }); feedback("correct"); note(`${n} swings in ${e.watch.toFixed(2)} s, so T = ${(e.watch / n).toFixed(3)} s.`); draw(); goal(); }
      }
      buttons();
    },
    remove(i) { e.rows.splice(i, 1); draw(); goal(); },
    async report() {
      const m = measureG(rowsHere()), real = PLACES[e.place], off = Math.abs((m.g - real) / real) * 100, saved = panel;
      await ui.card({ title: `You measured g = ${m.g.toFixed(2)} m/s²`, text: `The accepted value ${e.place === "Earth" ? "on Earth" : `on ${e.place === "Moon" ? "the Moon" : e.place}`} is ${real} m/s². Your result is ${off.toFixed(1)}% away from it.`,
        facts: [off < 3 ? "Excellent measurement." : off < 8 ? "Good measurement." : "Try smaller angles and more swings for a closer result.", "Timing many swings makes your reaction time matter less."], button: "Next" });
      if (!e.done) {
        const qs = [
          { question: "You make the bob twice as heavy. What happens to the time of one swing?", options: ["It stays the same", "It doubles", "It halves", "It becomes four times longer"], correct: 0, why: "Mass is not in T = 2π√(L/g). Try it: change only the mass and time it again." },
          { question: "You make the string four times longer. What happens to T?", options: ["It doubles", "It becomes four times longer", "It stays the same", "It halves"], correct: 0, why: "T depends on the square root of L, and √4 = 2." },
          { question: "Why does the pendulum swing more slowly on the Moon?", options: ["Gravity is weaker there", "There is no air there", "The bob weighs more there", "The string gets shorter"], correct: 0, why: "g is smaller on the Moon, so T = 2π√(L/g) is larger." },
        ];
        right = 0; for (const q of qs) if (await ui.ask(q)) right++;
        e.done = true;
        ui.finish({ title: "Experiment complete", text: `g = ${m.g.toFixed(2)} m/s², and ${right} of ${qs.length} questions correct.`, score: Math.round((right / qs.length) * 60 + Math.max(0, 40 - off * 2)) });
      }
      if (saved) { world.enabled = false; open(); }
    },
  };
  const buttons = () => {
    if (!panel) return;
    const w = panel.querySelector('[data-a="watch"]'); w.textContent = e.timing ? "Stop and record" : "Start stopwatch"; w.classList.toggle("on", e.timing);
    panel.querySelector('[data-a="release"]').textContent = e.running ? "Release again" : "Release";
  };

  function draw() {
    if (!panel) return;
    buttons();
    const rows = rowsHere(), n = differentLengths(rows);
    panel.querySelector("#r-table").innerHTML = rows.length ? `<table><thead><tr><th>L (m)</th><th>Swings</th><th>Time (s)</th><th>T (s)</th><th>T² (s²)</th><th></th></tr></thead><tbody>${e.rows.map((r, i) => (r.place !== e.place ? "" : `<tr><td>${r.length.toFixed(2)}</td><td>${r.swings}</td><td>${r.time.toFixed(2)}</td><td>${r.period.toFixed(3)}</td><td>${(r.period ** 2).toFixed(3)}</td><td><button type="button" class="link" data-del="${i}" aria-label="Delete reading">✕</button></td></tr>`)).join("")}</tbody></table>` : `<p class="p-note">Your readings for ${esc(e.place)} will appear here.</p>`;
    panel.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => actions.remove(+b.dataset.del)));
    const m = measureG(rows);
    panel.querySelector("#r-result").innerHTML = n >= NEED ? `<p><b>Slope = ${m.slope.toFixed(2)} s²/m.</b> g = 4π² ÷ slope = <b>${m.g.toFixed(2)} m/s²</b></p><button type="button" class="lab-btn" data-a="report">Finish the report</button>` : "";
    const c = panel.querySelector("#r-graph"); c.hidden = !rows.length; if (!rows.length) return;
    const g = c.getContext("2d"), css = getComputedStyle(panel), ink = css.color, W = c.width, H = c.height, L = 62, B = 48;
    const maxX = 1.3, maxY = Math.max(...rows.map((r) => r.period ** 2)) * 1.25, px = (x) => L + (x / maxX) * (W - L - 16), py = (y) => H - B - (y / maxY) * (H - B - 16);
    g.clearRect(0, 0, W, H); g.font = "600 19px system-ui"; g.fillStyle = g.strokeStyle = ink; g.lineWidth = 2;
    g.beginPath(); g.moveTo(L, 16); g.lineTo(L, H - B); g.lineTo(W - 16, H - B); g.stroke();
    g.textAlign = "center"; for (const x of [0.4, 0.8, 1.2]) g.fillText(x.toFixed(1), px(x), H - B + 22); g.fillText("L (m)", px(1.02), H - 6);
    g.textAlign = "right"; for (const k of [0.4, 0.8]) g.fillText((maxY * k).toFixed(1), L - 8, py(maxY * k) + 6); g.textAlign = "left"; g.fillText("T² (s²)", L + 10, 26);
    if (n >= 2) { g.strokeStyle = "#06b6d4"; g.lineWidth = 3; g.beginPath(); g.moveTo(px(0), py(0)); const x = Math.min(maxX, maxY / m.slope); g.lineTo(px(x), py(m.slope * x)); g.stroke(); }
    g.fillStyle = "#f59e0b"; for (const r of rows) { g.beginPath(); g.arc(px(r.length), py(r.period ** 2), 7, 0, 7); g.fill(); }
  }

  world.place(0, 1.6, 4, 0, -0.06);
  goal();
  return {
    e, s, actions, open, spot,
    update(dt) {
      if (!e.running) return;
      stepPendulum(s, dt, { g: PLACES[e.place], length: e.length });
      if (e.timing) e.watch += dt;
      swing.rotation.z = s.angle;
      if (panel) { panel.querySelector("#r-watch") && (panel.querySelector("#r-watch").textContent = `${e.watch.toFixed(2)} s`); const n = panel.querySelector("#r-swings"); if (n) n.textContent = String(e.timing ? s.swings - e.from : s.swings); }
    },
  };
}
