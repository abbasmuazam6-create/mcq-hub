// js/core/feedback.js — sound, vibration and celebrations, shared by every screen.
// Sounds are made in the browser, so there are no files to download.
import { esc } from "./dom.js";

const KEY = "feedback_v1";
const DEFAULTS = { sound: true, vibration: true, animation: true };

export function getFeedback() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { ...DEFAULTS }; }
}
export function setFeedback(patch) {
  const next = { ...getFeedback(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ }
  return next;
}
export const motionOn = () => getFeedback().animation && !matchMedia("(prefers-reduced-motion: reduce)").matches;

let audio = null;
// notes: [frequency, start second, length]
const TUNES = {
  correct: [[660, 0, .09], [880, .08, .14]],
  wrong: [[220, 0, .16], [175, .12, .2]],
  tap: [[520, 0, .04]],
  complete: [[523, 0, .12], [659, .11, .12], [784, .22, .22]],
  celebrate: [[523, 0, .12], [659, .1, .12], [784, .2, .12], [1047, .3, .34]],
};
const BUZZ = { correct: 18, wrong: [30, 40, 30], tap: 8, complete: [20, 40, 40], celebrate: [25, 50, 25, 50, 70] };

export function feedback(kind) {
  const s = getFeedback();
  if (s.vibration) { try { navigator.vibrate?.(BUZZ[kind] || 10); } catch { /* unsupported */ } }
  if (!s.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    for (const [freq, at, len] of TUNES[kind] || TUNES.tap) {
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + at;
      osc.type = kind === "wrong" ? "triangle" : "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain).connect(audio.destination);
      osc.start(t); osc.stop(t + len + 0.02);
    }
  } catch { /* no audio on this device */ }
}

function confetti(host) {
  const c = document.createElement("canvas");
  c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  host.prepend(c);
  const w = c.width = innerWidth, h = c.height = innerHeight, g = c.getContext("2d");
  const colors = ["#4f46e5", "#06b6d4", "#10b981", "#f59e0b", "#f43f5e"];
  const bits = Array.from({ length: Math.min(110, Math.round(w / 6)) }, (_, i) => ({
    x: w / 2 + (Math.random() - .5) * w * .3, y: h * .35, vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 3,
    s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: colors[i % colors.length],
  }));
  const t0 = performance.now();
  (function frame(t) {
    const age = t - t0;
    if (age > 2200 || !c.isConnected) return c.remove();
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.min(1, (2200 - age) / 600);
    for (const b of bits) {
      b.vy += .28; b.x += b.vx; b.y += b.vy; b.vx *= .99; b.r += b.vr;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
    }
    requestAnimationFrame(frame);
  })(t0);
}

// Full-screen "well done" moment. Closes by itself, on tap or with Escape.
export function celebrate({ icon = "🎉", title, text = "" }) {
  document.getElementById("celebrate")?.remove();
  feedback("celebrate");
  const el = document.createElement("div");
  el.id = "celebrate";
  el.setAttribute("role", "status");
  el.style.cssText = "position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;background:rgba(8,12,25,.55)";
  el.innerHTML = `<div style="position:relative;background:var(--card);color:var(--ink);border-radius:20px;padding:28px 32px;text-align:center;max-width:340px;box-shadow:0 20px 60px rgba(0,0,0,.3)">
    <div style="font-size:52px;line-height:1.1" aria-hidden="true">${esc(icon)}</div>
    <h2 style="margin:.6rem 0 .3rem;font-size:1.3rem">${esc(title)}</h2>
    <p style="margin:0 0 1rem;color:var(--muted)">${esc(text)}</p>
    <button class="btn" type="button">Continue</button></div>`;
  const close = () => { el.remove(); removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  el.addEventListener("click", close);
  addEventListener("keydown", onKey);
  document.body.appendChild(el);
  if (motionOn()) {
    el.firstElementChild.animate?.([{ transform: "scale(.7)", opacity: 0 }, { transform: "scale(1.04)", opacity: 1, offset: .7 }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" });
    confetti(el);
  }
  setTimeout(() => el.isConnected && close(), 6000);
}
