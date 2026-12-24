// public/labs/cell.js — a tour inside an animal cell. Sizes and distances are not to scale.
import { THREE, label, seeded } from "./engine.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const CELL = 46, NUC = 12, GATE = 0.36;            // GATE: half angle of the large nuclear pore
const NC = V(0, 0, -6);

const STOPS = [
  { id: "membrane", name: "Cell membrane", at: V(0, 4, 39), r: 9, show: V(0, 6, 45),
    text: "You came in through the cell membrane. It is a thin double layer of phospholipids with proteins in it, and it decides what enters and leaves the cell.",
    facts: ["Selectively permeable", "The heads face the water, the tails face each other"],
    q: ["What is the cell membrane mainly made of?", ["Phospholipids and proteins", "Cellulose", "Starch and fats", "DNA and proteins"], 0, "It is a phospholipid bilayer with proteins. Cellulose is in plant cell walls."] },
  { id: "mito", name: "Mitochondrion", at: V(22, 6, 12), r: 8, show: V(22, 3.5, 12),
    text: "This mitochondrion is cut open so you can look inside. Aerobic respiration happens here and makes ATP, the energy the cell uses.",
    facts: ["The folds are called cristae: they give more surface for making ATP", "It has its own DNA and ribosomes"],
    q: ["Why is the inner membrane folded into cristae?", ["To give more surface area for making ATP", "To store water", "To protect the nucleus", "To make the cell heavier"], 0, "More folds mean more surface, so more ATP can be made."] },
  { id: "nucleus", name: "Nucleus", at: V(0, 0, 8.5), r: 5, show: V(0, 0, 6),
    text: "This is the nucleus, the control centre. A double membrane with many pores surrounds it. Fly in through the large glowing pore.",
    facts: ["It holds the chromosomes, made of DNA and proteins", "Messenger RNA leaves through the pores"],
    q: ["How does messenger RNA leave the nucleus?", ["Through the nuclear pores", "Through the cell membrane", "Through the centrioles", "It never leaves"], 0, "Nuclear pores let mRNA out to the ribosomes."] },
  { id: "nucleolus", name: "Nucleolus", at: V(2, 0, -8), r: 5.2, show: V(3, -1, -9),
    text: "You are inside the nucleus. The dense ball is the nucleolus, and the long threads around you are chromatin.",
    facts: ["It makes ribosomal RNA and starts building ribosomes", "It is not surrounded by a membrane"],
    q: ["What is made in the nucleolus?", ["Parts of ribosomes", "Glucose", "ATP", "Lipids"], 0, "The nucleolus makes rRNA and assembles ribosome subunits."] },
  { id: "rer", name: "Rough endoplasmic reticulum", at: V(-20, 2, 3), r: 7, show: V(-17, 1, -4),
    text: "These curved sheets are the rough endoplasmic reticulum. The dots on it are ribosomes, where proteins are made.",
    facts: ["It is rough because ribosomes sit on it", "It passes proteins on to the Golgi apparatus"],
    q: ["What makes the rough ER look rough?", ["Ribosomes on its surface", "Folded DNA", "Holes in its membrane", "Crystals of salt"], 0, "Ribosomes attached to the outside make it look rough."] },
  { id: "golgi", name: "Golgi apparatus", at: V(-18, -5, 21), r: 7, show: V(-20, -7, 17),
    text: "This stack of flat sacs is the Golgi apparatus. It finishes, sorts and packs proteins, then sends them out in small vesicles.",
    facts: ["Watch the vesicles leave the edges", "It also makes lysosomes"],
    q: ["What is the main job of the Golgi apparatus?", ["To modify and pack proteins", "To make ATP", "To copy DNA", "To absorb light"], 0, "It modifies, sorts and packs proteins from the ER."] },
  { id: "lysosome", name: "Lysosome", at: V(15, -12, 24), r: 6, show: V(15, -14, 21),
    text: "Lysosomes are sacs filled with digestive enzymes. They break down worn-out organelles and food.",
    facts: ["One membrane keeps the enzymes away from the rest of the cell", "Inside it is acidic"],
    q: ["What do lysosomes contain?", ["Digestive enzymes", "Chlorophyll", "Chromosomes", "Oxygen"], 0, "Their hydrolytic enzymes digest waste and old organelles."] },
  { id: "ser", name: "Smooth endoplasmic reticulum", at: V(24, -4, -10), r: 7, show: V(24, -5, -16),
    text: "These tubes have no ribosomes, so this is the smooth endoplasmic reticulum. It makes lipids and helps remove poisons.",
    facts: ["Liver cells have a lot of it", "In muscles it stores calcium"],
    q: ["Which of these is a job of the smooth ER?", ["Making lipids", "Making proteins", "Storing DNA", "Digesting organelles"], 0, "Smooth ER makes lipids. Proteins are made on ribosomes."] },
  { id: "centriole", name: "Centrioles", at: V(6, 20, 14), r: 6, show: V(6, 22, 9),
    text: "Two centrioles lie at right angles. They help to form the spindle that pulls chromosomes apart when an animal cell divides.",
    facts: ["Each has nine groups of three tiny tubes", "Higher plant cells do not have centrioles"],
    q: ["When are centrioles most important?", ["During cell division", "During digestion", "During photosynthesis", "While storing fat"], 0, "They help organise the spindle fibres in cell division."] },
];

export const INTRO = {
  title: "You are now smaller than a bacterium",
  text: "Fly through a living animal cell and find its nine main parts. Follow the arrow, come close, and press the button that appears.",
};

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o });
const glass = (color, opacity, o = {}) => mat(color, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...o });

// Points spread evenly over a ball.
function spread(n, fn) {
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; fn(V(Math.cos(a) * r, y, Math.sin(a) * r), i); }
}
function dots(geometry, material, list) {          // thousands of copies in one draw
  const m = new THREE.InstancedMesh(geometry, material, list.length), o = new THREE.Object3D();
  list.forEach((d, i) => { o.position.copy(d.p); o.scale.setScalar(d.s ?? 1); if (d.look) o.lookAt(d.look); else o.rotation.set(0, 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  return m;
}

export default function cell(world, ui) {
  const { scene } = world, rnd = seeded(7), moving = [];
  scene.background = new THREE.Color(0x0b2a3a);
  scene.fog = new THREE.FogExp2(0x0b2a3a, 0.0135);
  scene.add(new THREE.HemisphereLight(0xcdeffc, 0x24405a, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.7); sun.position.set(14, 30, 24); scene.add(sun);
  const lamp = new THREE.PointLight(0xffffff, 6, 24, 1); scene.add(lamp);   // travels with the student

  /* membrane: a double layer */
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(CELL + 1.2, 48, 32), mat(0xd98f5c, { side: THREE.BackSide })));
  const heads = []; spread(3800, (d) => heads.push({ p: d.multiplyScalar(CELL) }));
  scene.add(dots(new THREE.SphereGeometry(0.72, 7, 5), mat(0xf6b26b), heads));
  const gates = []; spread(46, (d) => gates.push({ p: d.clone().multiplyScalar(CELL - 0.3), look: V(0, 0, 0) }));
  scene.add(dots(new THREE.TorusGeometry(1.1, 0.5, 8, 14), mat(0x7a5cd6), gates));

  /* nucleus: hollow, with one large pore to fly through */
  const nucleus = new THREE.Group(); nucleus.position.copy(NC); scene.add(nucleus);
  for (const [r, c, o] of [[NUC, 0x8a63d2, 0.62], [NUC - 0.55, 0xb79cf0, 0.35]]) {
    const g = new THREE.SphereGeometry(r, 48, 32, 0, Math.PI * 2, GATE, Math.PI - GATE); g.rotateX(Math.PI / 2);
    nucleus.add(new THREE.Mesh(g, glass(c, o)));
  }
  const gate = new THREE.Mesh(new THREE.TorusGeometry(NUC * Math.sin(GATE), 0.42, 12, 40), mat(0xffd76a, { emissive: 0xffb300, emissiveIntensity: 0.9 }));
  gate.position.z = NUC * Math.cos(GATE); nucleus.add(gate);
  moving.push((t) => { gate.material.emissiveIntensity = 0.7 + Math.sin(t * 3) * 0.35; });
  const pores = []; spread(90, (d) => { if (d.angleTo(V(0, 0, 1)) > GATE + 0.18) pores.push({ p: d.clone().multiplyScalar(NUC + 0.05), look: V(0, 0, 0) }); });
  nucleus.add(dots(new THREE.TorusGeometry(0.42, 0.17, 6, 12), mat(0x5b3aa6), pores));
  const nucleolus = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 3), mat(0x4a2a86, { roughness: 0.9 })); nucleolus.position.set(3, -1, -3); nucleus.add(nucleolus);
  for (let i = 0; i < 7; i++) {                    // chromatin threads
    const pts = Array.from({ length: 9 }, () => V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(5.5 + rnd() * 4.2));
    nucleus.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 110, 0.13, 5, true), mat([0xff8fb1, 0x7fd6ff, 0xffd37a][i % 3])));
  }

  /* rough ER: curved sheets around the nucleus, with ribosomes */
  const rer = new THREE.Group(); rer.position.copy(NC); scene.add(rer);
  const ribo = [];
  [14.4, 16, 17.6, 19.2].forEach((r, i) => {
    const from = Math.PI * -0.34 + i * 0.07, span = Math.PI * (0.66 - i * 0.07), t0 = 0.9 + i * 0.05, tl = 1.35 - i * 0.1;
    rer.add(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 20, from, span, t0, tl), mat(0x3fa7a0, { side: THREE.DoubleSide })));
    for (let k = 0; k < 230; k++) {
      const p = from + rnd() * span, t = t0 + rnd() * tl;
      ribo.push({ p: V(-Math.cos(p) * Math.sin(t), Math.cos(t), Math.sin(p) * Math.sin(t)).multiplyScalar(r + 0.16) });
    }
  });
  rer.add(dots(new THREE.SphereGeometry(0.17, 6, 5), mat(0xffe08a), ribo));
  const free = []; for (let i = 0; i < 420; i++) { const p = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(21 + rnd() * 22); free.push({ p, s: 0.7 + rnd() * 0.6 }); }
  scene.add(dots(new THREE.SphereGeometry(0.16, 6, 5), mat(0xffe08a), free));

  /* mitochondria: one cut open, the others whole */
  const big = new THREE.Group(); big.position.set(22, 2, 12); big.rotation.set(0.15, 0.5, 0); scene.add(big);
  const outline = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; return new THREE.Vector2(Math.max(0.001, Math.sin(a) ** 0.62 * 3.4), -Math.cos(a) * 7); });
  const half = (s, color) => { const g = new THREE.LatheGeometry(outline, 32, Math.PI, Math.PI); g.scale(s, s, s); g.rotateZ(Math.PI / 2); return new THREE.Mesh(g, mat(color, { side: THREE.DoubleSide })); };
  big.add(half(1, 0xd9573f), half(0.92, 0xf08a5d));
  for (let i = 0; i < 11; i++) {
    const x = -5 + i, r = Math.sqrt(Math.max(0.1, 1 - (x / 6.7) ** 2)) * 2.95, g = new THREE.CylinderGeometry(r, r, 0.26, 22, 1, false, Math.PI, Math.PI);
    g.rotateZ(Math.PI / 2); const m = new THREE.Mesh(g, mat(0xffb385)); m.position.x = x; m.scale.y = i % 2 ? 0.95 : 0.8; big.add(m);
  }
  const atp = []; for (let i = 0; i < 26; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), mat(0xfff27a, { emissive: 0xffe14d, emissiveIntensity: 0.9 })); s.userData.k = rnd(); atp.push(s); scene.add(s); }
  moving.push((t) => atp.forEach((s, i) => { const u = (t * 0.09 + s.userData.k) % 1, a = i * 2.4; s.position.set(22 + Math.cos(a) * (1 + u * 5), 2.5 + u * 8, 12 + Math.sin(a) * (1 + u * 5)); s.scale.setScalar(Math.sin(u * Math.PI)); s.rotation.y = t; }));
  for (const [x, y, z, ry] of [[-30, 14, 2, 1], [10, -24, -4, 2.2], [30, 16, -8, 0.4], [-8, 26, -14, 1.8], [-24, -20, -12, 0.2]]) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(2, 5.5, 8, 18), mat(0xd9573f)); m.position.set(x, y, z); m.rotation.set(1.2, ry, 0.6); scene.add(m);
    moving.push((t) => { m.rotation.y = ry + Math.sin(t * 0.2 + x) * 0.2; m.position.y = y + Math.sin(t * 0.35 + z) * 0.6; });
  }

  /* Golgi: a stack of curved sacs sending out vesicles */
  const golgi = new THREE.Group(); golgi.position.set(-20, -9, 17); golgi.rotation.set(0.3, 0.5, 0.15); scene.add(golgi);
  for (let i = 0; i < 6; i++) {                    // a rounded, bent disc: flat sac with swollen edges
    const R = 5 - Math.abs(i - 2.5) * 0.45, up = [], down = [];
    for (let k = 0; k <= 14; k++) { const u = k / 14, bend = u * u * 0.9, thick = 0.16 + u ** 5 * 0.3; up.push(new THREE.Vector2(u * R, bend + thick)); down.unshift(new THREE.Vector2(u * R, bend - thick)); }
    const rim = Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 2 - ((k + 1) / 7) * Math.PI; return new THREE.Vector2(R + Math.cos(a) * 0.46, 0.9 + Math.sin(a) * 0.46); });
    const sac = new THREE.Mesh(new THREE.LatheGeometry([...up, ...rim, ...down], 36), mat(i % 2 ? 0xd98e24 : 0xf6cf6e, { side: THREE.DoubleSide }));
    sac.position.y = -4 + i * 1.45; golgi.add(sac);
  }
  const vesicles = Array.from({ length: 16 }, () => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), mat(0xf6d58a)); s.userData.k = rnd(); s.userData.a = rnd() * 6.28; golgi.add(s); return s; });
  moving.push((t) => vesicles.forEach((s, i) => { const u = (t * 0.06 + s.userData.k) % 1, r = 4 + u * 9; s.position.set(Math.cos(s.userData.a) * r, (i % 6) * 0.9 - 1 + u * 3, Math.sin(s.userData.a) * r); s.scale.setScalar(Math.min(1, u * 6, (1 - u) * 4)); }));

  /* lysosomes */
  for (const [x, y, z, r] of [[15, -14, 21, 2.3], [19, -17, 18, 1.5], [-6, -18, 26, 1.4], [-32, 2, 14, 1.6]]) {
    const l = new THREE.Group(); l.position.set(x, y, z); scene.add(l);
    l.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), glass(0x59c36a, 0.45)));
    for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.17), mat(0x1f6f3a)); b.position.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(r * 1.05); l.add(b); }
    moving.push((t) => { l.rotation.y = t * 0.25; l.rotation.x = t * 0.1; });
  }

  /* smooth ER: a net of tubes */
  for (let i = 0; i < 7; i++) {
    const pts = Array.from({ length: 6 }, () => V(24 + (rnd() - 0.5) * 11, -5 + (rnd() - 0.5) * 9, -17 + (rnd() - 0.5) * 7));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 70, 0.55, 8, true), mat(0x4f8fe0)));
  }

  /* centrioles: two barrels of nine triplets */
  for (const turn of [0, 1]) {
    const c = new THREE.Group(); c.position.set(6 + turn * 3.4, 22, 8); if (turn) c.rotation.z = Math.PI / 2; scene.add(c);
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) {
      const a = (i / 9) * Math.PI * 2 + k * 0.16, r = 1.15 + k * 0.2, tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.6, 8), mat(0xe06aa8));
      tube.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); c.add(tube);
    }
  }

  /* microtubules */
  for (let i = 0; i < 16; i++) {
    const a = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(CELL - 2), b = a.clone().applyAxisAngle(V(0.3, 1, 0.2).normalize(), 1 + rnd()), mid = a.clone().add(b).multiplyScalar(0.62);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 30, 0.09, 5), glass(0xbfe6ff, 0.35)));
  }

  /* walls the student cannot pass */
  const rel = V(0, 0, 0);
  world.constrain = (p, prev) => {
    if (p.length() > CELL - 3) p.setLength(CELL - 3);
    rel.copy(p).sub(NC);
    const d = rel.length(), inside = prev.distanceTo(NC) < NUC, open = rel.angleTo(V(0, 0, 1)) < GATE * 0.86;
    if (open || d < 0.01) return;
    if (!inside && d < NUC + 1) p.copy(NC).add(rel.setLength(NUC + 1));
    else if (inside && d > NUC - 1.4) p.copy(NC).add(rel.setLength(NUC - 1.4));
  };

  /* the tour */
  const found = new Set(); let right = 0, busy = false, done = false;
  const next = () => STOPS.find((s) => !found.has(s.id));
  const refresh = () => {
    const n = next();
    ui.goal(n ? `Find: ${n.name}` : "Tour complete. Explore freely.", `${found.size} of ${STOPS.length}`);
    // Coming out of the nucleus or going in: point at the big pore first.
    ui.pointTo(n ? n.show : null);
  };
  STOPS.forEach((s) => {
    const tag = label(s.name, 5.4); tag.position.copy(s.show).add(V(0, { nucleus: 6, golgi: 7, mito: 5.5, membrane: 3 }[s.id] ?? 4.2, 0)); scene.add(tag);
    world.addSpot({ id: s.id, position: s.at, radius: s.r, get label() { return found.has(s.id) ? `Read again: ${s.name}` : `Explore: ${s.name}`; }, onUse: () => visit(s) });
  });
  async function visit(s) {
    if (busy) return; busy = true;
    await ui.card({ title: s.name, text: s.text, facts: s.facts, button: found.has(s.id) ? "Close" : "Next" });
    if (!found.has(s.id)) {
      const [question, options, correct, why] = s.q;
      if (await ui.ask({ question, options, correct, why })) right++;
      found.add(s.id); refresh();
      if (!next() && !done) { done = true; ui.finish({ title: "Cell tour complete", text: `You found all ${STOPS.length} parts and answered ${right} of ${STOPS.length} questions correctly.`, score: Math.round((right / STOPS.length) * 100) }); }
    }
    busy = false;
  }
  world.place(0, 3, 40, 0, -0.05);
  refresh();

  let t = 0;
  const target = V(0, 0, 0);
  return {
    stops: STOPS, found, visit,
    update(dt) {
      t += dt; for (const m of moving) m(t);
      lamp.position.copy(world.camera.position);
      const n = next(); if (!n) return;            // the arrow never leads through the wall of the nucleus
      const here = world.pos, inside = here.distanceTo(NC) < NUC, wants = n.id === "nucleolus";
      if (inside && !wants) return ui.pointTo(target.copy(NC).add(V(0, 0, NUC + 5)));
      if (!inside && wants) return ui.pointTo(here.distanceTo(target.copy(NC).add(V(0, 0, NUC))) < 5 ? n.show : target);
      const way = n.show.clone().sub(here), k = Math.max(0, Math.min(1, NC.clone().sub(here).dot(way) / way.lengthSq()));
      const close = here.clone().addScaledVector(way, k).sub(NC);
      if (n.id !== "nucleus" && !wants && k > 0.02 && close.length() < NUC + 1.5) { if (close.lengthSq() < 0.01) close.set(0, 1, 0); return ui.pointTo(target.copy(NC).add(close.setLength(NUC + 8))); }
      ui.pointTo(n.show);
    },
  };
}
