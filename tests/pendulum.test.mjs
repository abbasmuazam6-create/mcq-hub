import test from "node:test"; import assert from "node:assert/strict";
import { PLACES, stepPendulum, measureG, differentLengths } from "../public/labs/pendulum-math.js";
const run = (g, length, deg, swings = 10, damping = 0.012) => { const s = { angle: (deg * Math.PI) / 180, speed: 0, swings: 0 }; let t = 0; while (s.swings < swings && t < 200) { stepPendulum(s, 1 / 240, { g, length, damping }); t += 1 / 240; } return t / swings; };
for (const [place, g] of Object.entries(PLACES)) test(`period on ${place} matches 2π√(L/g)`, () => { const T = 2 * Math.PI * Math.sqrt(0.8 / g); assert.ok(Math.abs(run(g, 0.8, 5) - T) / T < 0.004); });
test("large angles swing more slowly, as in reality", () => { const r = run(9.81, 1, 60, 10, 0) / run(9.81, 1, 5, 10, 0); assert.ok(r > 1.065 && r < 1.08, String(r)); });  // theory: 1.073
test("graph gives g", () => { const rows = [0.3, 0.6, 0.9].map((length) => ({ length, period: run(9.81, length, 10) })); assert.ok(Math.abs(measureG(rows).g - 9.81) < 0.12); assert.equal(differentLengths(rows), 3); });
