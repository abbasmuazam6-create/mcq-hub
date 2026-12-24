import test from "node:test"; import assert from "node:assert/strict";
import { dailyTasks, streakOf } from "../public/js/core/daily.js";
const now = new Date(2026, 11, 24, 12), at = (days, h = 10) => new Date(2026, 11, 24 - days, h).getTime();
test("a new student has two tasks and nothing to revise", () => {
  const r = dailyTasks({ attempts: [], mistakes: 0, now });
  assert.deepEqual(r.tasks.map((t) => t.id), ["practice", "test"]); assert.equal(r.completed, 0); assert.equal(r.allDone, false);
});
test("progress counts only today and never passes the target", () => {
  const r = dailyTasks({ attempts: [{ createdAt: at(0), correct: 20, wrong: 5 }, { createdAt: at(1), correct: 50, wrong: 0 }], mistakes: 0, now });
  assert.equal(r.answered, 25); assert.equal(r.tasks[0].done, 20); assert.equal(r.allDone, true);
});
test("revision task follows the number of mistakes left and stays after they are fixed", () => {
  const rev = (attempts, mistakes) => dailyTasks({ attempts, mistakes, now }).tasks.find((t) => t.id === "revise");
  assert.equal(rev([], 2).target, 2); assert.equal(rev([], 40).target, 5);
  const fixed = rev([{ createdAt: at(0), kind: "mistakes", correct: 2, wrong: 0 }], 0);
  assert.equal(fixed.target, 2); assert.equal(fixed.complete, true);
  assert.equal(rev([{ createdAt: at(0), mode: "mistakes", correct: 3, wrong: 0 }], 10).done, 3);
});
test("streak survives until the day is over and breaks after a missed day", () => {
  assert.equal(streakOf([{ createdAt: at(1) }, { createdAt: at(2) }], now), 2);
  assert.equal(streakOf([{ createdAt: at(0) }, { createdAt: at(1) }], now), 2);
  assert.equal(streakOf([{ createdAt: at(2) }], now), 0);
});
