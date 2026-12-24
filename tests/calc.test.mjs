import test from "node:test"; import assert from "node:assert/strict";
import { evaluate, format, toFraction, CalcError } from "../public/js/core/calc.js";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const OK = [["1+2×3", 7], ["(1+2)×3", 9], ["-2^2", -4], ["(-2)^2", 4], ["2^3^2", 512], ["2^-1", .5], ["2π", 2 * Math.PI], ["3(4+1)", 15], ["(2)(3)", 6],
  ["5!", 120], ["0!", 1], ["50%", .5], ["200×10%", 20], ["5C2", 10], ["5P2", 20], ["2×5C2", 20], ["52C5", 2598960], ["sin(30)", .5], ["cos(90)", 0], ["sin(180)", 0], ["tan(45)", 1],
  ["asin(1)", 90], ["atan(1)", 45], ["√(16)", 4], ["cbrt(-27)", -3], ["log(1000)", 3], ["ln(e)", 1], ["1.5E3", 1500], ["2E-3×4", .008], ["(-8)^(1÷3)", -2], ["√(9", 3], ["2sin(30)", 1],
  ["10÷4", 2.5], ["8÷2(2+2)", 16], ["--3", 3], ["5−-3", 8], ["abs(-4)", 4], ["sinh(0)", 0], ["6.022E23", 6.022e23]];
for (const [s, v] of OK) test(s, () => near(evaluate(s), v));
test("radians", () => { near(evaluate("sin(π÷2)", { degrees: false }), 1); near(evaluate("acos(-1)", { degrees: false }), Math.PI); assert.equal(evaluate("sin(π)", { degrees: false }), 0); });
test("Ans", () => near(evaluate("Ans×2", { ans: 21 }), 42));
for (const s of ["1÷0", "√(-1)", "log(0)", "tan(90)", "asin(2)", "3.5!", "171!", "2+", ")", "1+)", "sin30", "(-4)^0.5", "", "10^400", "0^-1", "1..2.3.", "abc"])
  test(`error: ${s}`, () => assert.throws(() => evaluate(s), CalcError));
test("format", () => { assert.equal(format(.1 + .2), "0.3"); assert.equal(format(1e12), "1×10^12"); assert.equal(format(-0.00000012), "-1.2×10^-7"); assert.equal(format(1 / 3), "0.3333333333"); assert.equal(format(120), "120"); });
test("fractions", () => { assert.equal(toFraction(.75), "3/4"); assert.equal(toFraction(-1 / 3), "-1/3"); assert.equal(toFraction(Math.PI), null); assert.equal(toFraction(5), null); assert.equal(toFraction(2.125), "17/8"); });
