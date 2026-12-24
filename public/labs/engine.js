// public/labs/engine.js — the 3D world every lab runs in: camera, joystick, looking around,
// collisions, "come closer" spots, and automatic quality for slower phones.
// Labs only describe what is in the world. Works with touch, mouse and keyboard.
import * as THREE from "./vendor/three.module.min.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function webglWorks() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

export class World {
  constructor(mount, { fly = false, speed = 3, eye = 1.6, near = 0.05, far = 200 } = {}) {
    this.THREE = THREE;
    this.mount = mount;
    this.fly = fly; this.speed = speed; this.eye = eye;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, near, far);
    this.camera.rotation.order = "YXZ";
    this.renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: "high-performance" });
    this.maxRatio = Math.min(devicePixelRatio || 1, 1.75);
    this.ratio = this.maxRatio;
    mount.prepend(this.renderer.domElement);
    this.renderer.domElement.setAttribute("aria-hidden", "true");

    this.pos = new THREE.Vector3(0, eye, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.stick = { x: 0, y: 0 };
    this.lift = 0;
    this.keys = new Set();
    this.enabled = true;       // false while a panel or an experiment has the camera
    this.constrain = null;     // (next, previous) => void: the lab's own walls
    this.spots = [];           // { id, position, radius, label, onUse }
    this.near = null;
    this.onNear = null;
    this.shot = null;          // a camera move in progress
    this.updaters = [];
    this._bindInput();
    this._resize = () => this.resize();
    addEventListener("resize", this._resize);
    this.resize();
  }

  /* ---------- size and quality ---------- */
  resize() {
    const w = this.mount.clientWidth || 1, h = this.mount.clientHeight || 1;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 78 : 65;            // a wider view when the phone is upright
    this.camera.updateProjectionMatrix();
  }
  _quality(dt) {                                  // slow phone: draw fewer pixels instead of stuttering
    this._t = (this._t || 0) + dt; this._n = (this._n || 0) + 1;
    if (this._t < 1.5) return;
    const fps = this._n / this._t; this._t = 0; this._n = 0;
    if (fps < 28 && this.ratio > 0.7) { this.ratio = Math.max(0.7, this.ratio * 0.8); this.resize(); }
    else if (fps > 56 && this.ratio < this.maxRatio && !this._settled) { this._settled = true; }
  }

  /* ---------- input ---------- */
  _bindInput() {
    const el = this.renderer.domElement;
    el.style.touchAction = "none";
    let id = null, x = 0, y = 0;
    el.addEventListener("pointerdown", (e) => { if (id !== null) return; id = e.pointerId; x = e.clientX; y = e.clientY; el.setPointerCapture(id); });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      if (this.enabled) this.look((e.clientX - x) * 0.0045, (e.clientY - y) * 0.0045);
      x = e.clientX; y = e.clientY;
    });
    const end = (e) => { if (e.pointerId === id) id = null; };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    this._down = (e) => {
      if (e.target.closest?.("input, select, textarea, button, [role=dialog]") && !/^Key|^Arrow/.test(e.code)) return;
      if (e.target.matches?.("input, select, textarea")) return;
      this.keys.add(e.code);
      if (e.code === "KeyE" && this.enabled && !e.repeat) this.use();
      if (this.enabled && /^Arrow|^Space$/.test(e.code)) e.preventDefault();
    };
    this._up = (e) => this.keys.delete(e.code);
    this._blur = () => { this.keys.clear(); this.stick.x = this.stick.y = 0; this.lift = 0; };
    addEventListener("keydown", this._down); addEventListener("keyup", this._up); addEventListener("blur", this._blur);
  }
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.45, 1.45); }
  use() { if (this.near) this.near.onUse?.(); }

  /* ---------- moving ---------- */
  place(x, y, z, yaw = 0, pitch = 0) { this.pos.set(x, y, z); this.yaw = yaw; this.pitch = pitch; this.velocity.set(0, 0, 0); this._applyCamera(); }

  _move(dt) {
    const k = this.keys, on = (...c) => c.some((x) => k.has(x));
    let sx = this.stick.x + (on("KeyD") ? 1 : 0) - (on("KeyA") ? 1 : 0);
    let sy = this.stick.y + (on("KeyW", "ArrowUp") ? 1 : 0) - (on("KeyS", "ArrowDown") ? 1 : 0);
    const turn = (on("ArrowLeft") ? 1 : 0) - (on("ArrowRight") ? 1 : 0);
    this.yaw += turn * 1.9 * dt;
    const len = Math.hypot(sx, sy); if (len > 1) { sx /= len; sy /= len; }
    const lift = clamp(this.lift + (on("Space") ? 1 : 0) - (on("KeyC", "ShiftLeft") ? 1 : 0), -1, 1);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), want = new THREE.Vector3();
    if (this.fly) {                               // fly where you look
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      want.set(-sin * cp * sy + cos * sx, sp * sy + lift, -cos * cp * sy - sin * sx);
    } else want.set(-sin * sy + cos * sx, 0, -cos * sy - sin * sx);
    want.multiplyScalar(this.speed);
    this.velocity.lerp(want, 1 - Math.exp(-dt * (this.fly ? 4 : 11)));   // soft start and stop
    if (this.velocity.lengthSq() < 1e-6) return;
    const prev = this.pos.clone();
    this.pos.addScaledVector(this.velocity, dt);
    this.constrain?.(this.pos, prev);
    if (!this.fly) this.pos.y = this.eye;
  }

  /* ---------- camera moves (to a bench, back again) ---------- */
  flyTo(position, target, seconds = 0.9) {
    const m = new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0));
    const to = new THREE.Quaternion().setFromRotationMatrix(m);
    return new Promise((done) => {
      this.shot = { t: 0, seconds: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.001 : seconds,
        p0: this.camera.position.clone(), p1: position.clone(), q0: this.camera.quaternion.clone(), q1: to, done };
    });
  }
  async backToWalking(seconds = 0.7) {
    const look = new THREE.Vector3(-Math.sin(this.yaw), Math.tan(this.pitch), -Math.cos(this.yaw)).add(this.pos);
    await this.flyTo(this.pos, look, seconds);
    this.enabled = true;
  }
  _applyCamera() { this.camera.position.copy(this.pos); this.camera.rotation.set(this.pitch, this.yaw, 0); }

  /* ---------- things to come close to ---------- */
  addSpot(spot) { this.spots.push(spot); return spot; }
  _findNear() {
    let best = null, d = Infinity;
    if (this.enabled) for (const s of this.spots) {
      if (s.off) continue;
      const x = this.pos.distanceTo(s.position) - s.radius;
      if (x < 0 && x < d) { best = s; d = x; }
    }
    if (best !== this.near) { this.near = best; this.onNear?.(best); }
  }
  // Screen position of a point, for the direction arrow. { x, y, ahead }
  project(v) {
    const p = v.clone().project(this.camera), ahead = p.z < 1;
    return { x: p.x, y: p.y, ahead };
  }

  /* ---------- loop ---------- */
  start() {
    let last = performance.now();
    const frame = (now) => {
      this._raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); 
      this._quality((now - last) / 1000); last = now;
      this.step(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this._visible = () => {                       // no work and no battery use in the background
      cancelAnimationFrame(this._raf);
      if (!document.hidden) { last = performance.now(); this._t = this._n = 0; this._raf = requestAnimationFrame(frame); }
    };
    document.addEventListener("visibilitychange", this._visible);
    this._raf = requestAnimationFrame(frame);
  }
  step(dt) {
    if (this.shot) {
      const s = this.shot; s.t = Math.min(1, s.t + dt / s.seconds);
      const e = s.t * s.t * (3 - 2 * s.t);
      this.camera.position.lerpVectors(s.p0, s.p1, e); this.camera.quaternion.slerpQuaternions(s.q0, s.q1, e);
      if (s.t >= 1) { this.shot = null; s.done(); }
    } else if (this.enabled) { this._move(dt); this._applyCamera(); }
    this._findNear();
    for (const u of this.updaters) u(dt);
  }
  dispose() {
    cancelAnimationFrame(this._raf);
    removeEventListener("resize", this._resize); removeEventListener("keydown", this._down);
    removeEventListener("keyup", this._up); removeEventListener("blur", this._blur);
    document.removeEventListener("visibilitychange", this._visible);
    this.scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}

/* ---------- small helpers shared by labs ---------- */
export function textTexture(lines, { w = 512, h = 256, bg = null, ink = "#fff", size = 44, align = "center", line = 1.3 } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 28); g.fill(); }
  g.fillStyle = ink; g.textAlign = align; g.textBaseline = "middle"; g.font = `600 ${size}px system-ui, sans-serif`;
  const all = [].concat(lines), top = h / 2 - ((all.length - 1) * size * line) / 2;
  all.forEach((t, i) => g.fillText(t, align === "center" ? w / 2 : 30, top + i * size * line, w - 40));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function label(text, width = 4) {
  const long = Math.max(256, text.length * 30 + 70);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(text, { w: long, h: 84, bg: "rgba(8,14,30,.78)", size: 44 }), transparent: true, depthWrite: false }));
  s.scale.set((width * long) / 420, (width * 84) / 420, 1);
  return s;
}
// The same random numbers every time, so a lab looks the same for every student.
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export { THREE };
