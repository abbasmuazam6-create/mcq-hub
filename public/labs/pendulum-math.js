// public/labs/pendulum-math.js — the physics of the pendulum lab, without any drawing, so it can be tested.
export const PLACES = { Earth: 9.81, Moon: 1.62, Mars: 3.71, Jupiter: 24.79 };

// One step of the real equation of motion (not the small-angle shortcut), Runge-Kutta 4.
export function stepPendulum(s, dt, { g, length, damping = 0.012 }) {
  const f = (a, w) => [w, -(g / length) * Math.sin(a) - damping * w];
  const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
  for (let i = 0; i < n; i++) {
    const [a1, w1] = f(s.angle, s.speed), [a2, w2] = f(s.angle + (a1 * h) / 2, s.speed + (w1 * h) / 2);
    const [a3, w3] = f(s.angle + (a2 * h) / 2, s.speed + (w2 * h) / 2), [a4, w4] = f(s.angle + a3 * h, s.speed + w3 * h);
    const before = s.speed;
    s.angle += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4); s.speed += (h / 6) * (w1 + 2 * w2 + 2 * w3 + w4);
    // back at the side it was released from = one full swing
    if (s.angle > 0 && before > 0 && s.speed <= 0) s.swings++;
  }
  return s;
}
// T² = (4π² / g) L, so the slope of the line through zero gives g.
export function measureG(rows) {
  const xy = rows.reduce((n, r) => n + r.length * r.period ** 2, 0), xx = rows.reduce((n, r) => n + r.length ** 2, 0);
  const slope = xx ? xy / xx : 0;
  return { slope, g: slope ? (4 * Math.PI ** 2) / slope : 0 };
}
export const differentLengths = (rows) => new Set(rows.map((r) => r.length.toFixed(2))).size;
