// public/labs/ui.js — everything drawn over the 3D world: joystick, goal, cards, questions, results.
import { esc } from "../js/core/dom.js";
import { feedback, celebrate } from "../js/core/feedback.js";

const $ = (s, r = document) => r.querySelector(s);

export class LabUI {
  constructor(root, world, { fly }) {
    this.root = root; this.world = world;
    this.goalEl = $("#goal", root); this.cardEl = $("#card", root); this.useEl = $("#use", root); this.arrow = $("#arrow", root);
    this.target = null;
    $("#lift", root).hidden = !fly;
    this._stick(); this._lift();
    this.useEl.onclick = () => world.use();
    world.onNear = (spot) => { this.useEl.hidden = !spot; if (spot) { this.useEl.textContent = spot.label; feedback("tap"); } };
    world.updaters.push(() => this._point());
    addEventListener("keydown", (e) => { if (e.key === "Escape" && this._onClose) this._onClose(); });
  }

  _stick() {
    const base = $("#stick", this.root), knob = $("#knob", this.root), w = this.world;
    let id = null;
    const set = (e) => {
      const r = base.getBoundingClientRect(), max = r.width / 2 - 14;
      let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(x, y); if (d > max) { x *= max / d; y *= max / d; }
      knob.style.transform = `translate(${x}px, ${y}px)`;
      const dead = (v) => (Math.abs(v) < 0.12 ? 0 : v);
      w.stick.x = dead(x / max); w.stick.y = dead(-y / max);
    };
    const stop = () => { id = null; knob.style.transform = ""; w.stick.x = w.stick.y = 0; };
    base.addEventListener("pointerdown", (e) => { id = e.pointerId; base.setPointerCapture(id); set(e); e.preventDefault(); });
    base.addEventListener("pointermove", (e) => { if (e.pointerId === id) set(e); });
    base.addEventListener("pointerup", stop); base.addEventListener("pointercancel", stop);
  }
  _lift() {
    this.root.querySelectorAll("[data-lift]").forEach((b) => {
      const v = +b.dataset.lift, on = (e) => { this.world.lift = v; e.preventDefault(); }, off = () => { this.world.lift = 0; };
      b.addEventListener("pointerdown", on); ["pointerup", "pointercancel", "pointerleave"].forEach((n) => b.addEventListener(n, off));
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    });
  }

  goal(text, progress = "") { this.goalEl.innerHTML = `<b>${esc(text)}</b>${progress ? `<span>${esc(progress)}</span>` : ""}`; }
  // An arrow and a distance to the next place, so nobody gets lost.
  pointTo(position) { this.target = position; if (!position) this.arrow.hidden = true; }
  _point() {
    if (!this.target || !this.world.enabled) { this.arrow.hidden = true; return; }
    const p = this.world.project(this.target), far = this.world.pos.distanceTo(this.target);
    const w = this.root.clientWidth, h = this.root.clientHeight;
    let x = p.x, y = p.y;
    if (!p.ahead) { x = -x; y = -y; const m = Math.max(Math.abs(x), Math.abs(y), 1e-3); x /= m; y /= m; }
    const off = !p.ahead || Math.abs(x) > 0.8 || Math.abs(y) > 0.62;
    if (off) { const m = Math.max(Math.abs(x) / 0.8, Math.abs(y) / 0.5, 1e-3); x /= m; y /= m; }
    this.arrow.hidden = false;
    this.arrow.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px)`;
    $("i", this.arrow).style.transform = off ? `rotate(${Math.atan2(x * w, y * h)}rad)` : "rotate(180deg)";
    $("span", this.arrow).textContent = `${Math.round(far)} m`;
  }

  _open(html, cls = "") {
    this.world.enabled = false; this.world._blur();
    this.cardEl.className = `card-box ${cls}`; this.cardEl.innerHTML = html; this.cardEl.hidden = false;
    this.cardEl.scrollTop = 0;
    (this.cardEl.querySelector("[autofocus]") || this.cardEl.querySelector("button"))?.focus({ preventScroll: true });
  }
  close() { this.cardEl.hidden = true; this.cardEl.innerHTML = ""; this._onClose = null; this.world.enabled = true; }

  // Information, resolves when the student continues.
  card({ title, text, facts = [], button = "Continue" }) {
    return new Promise((done) => {
      this._open(`<h2>${esc(title)}</h2><p>${esc(text)}</p>${facts.length ? `<ul>${facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
        <button class="lab-btn" type="button" autofocus>${esc(button)}</button>`);
      const end = () => { this.close(); done(); };
      this._onClose = end; $("button", this.cardEl).onclick = end;
    });
  }
  // One question. Resolves true when the first answer was right.
  ask({ question, options, correct, why }) {
    return new Promise((done) => {
      const order = options.map((o, i) => i).sort(() => Math.random() - 0.5);
      this._open(`<h2>Quick check</h2><p>${esc(question)}</p><div class="opts">${order.map((i) => `<button type="button" data-o="${i}">${esc(options[i])}</button>`).join("")}</div><div class="why" aria-live="polite"></div>`);
      this.cardEl.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => {
        const ok = +b.dataset.o === correct;
        feedback(ok ? "correct" : "wrong");
        this.cardEl.querySelectorAll("[data-o]").forEach((x) => { x.disabled = true; if (+x.dataset.o === correct) x.classList.add("ok"); });
        if (!ok) b.classList.add("bad");
        $(".why", this.cardEl).innerHTML = `<p><b>${ok ? "Correct." : "Not quite."}</b> ${esc(why)}</p><button class="lab-btn" type="button">Continue</button>`;
        const go = $(".why button", this.cardEl); go.focus();
        go.onclick = () => { this.close(); done(ok); };
      }));
    });
  }
  panel(html, cls = "panel") { this._open(html, cls); return this.cardEl; }

  finish({ title, text, score }) {
    celebrate({ icon: "🏅", title, text });
    window.dispatchEvent(new CustomEvent("lab-finished", { detail: { score } }));
  }
}
export { esc, feedback };
