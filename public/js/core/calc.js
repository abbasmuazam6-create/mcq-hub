// js/core/calc.js — the scientific calculator's engine. No DOM, no eval.
// The Android app uses the same rules (lib/features/tools/calc_engine.dart): change both together.
//
//   expr  = term (("+" | "-") term)*
//   term  = comb (("*" | "/" | nothing) comb)*        "nothing" = implied multiply: 2π, 3(4+1)
//   comb  = unary (("C" | "P") unary)*                 5C2, 5P2
//   unary = ("-" | "+") unary | power
//   power = post ("^" unary)?                          2^3^2 = 2^9, -2^2 = -4
//   post  = atom ("!" | "%")*
export class CalcError extends Error {}
const fail = (m) => { throw new CalcError(m); };

const FUNCS = ["asinh", "acosh", "atanh", "asin", "acos", "atan", "sinh", "cosh", "tanh", "sin", "cos", "tan", "log", "ln", "sqrt", "cbrt", "abs", "exp"];

function tokenize(src) {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt").replace(/π/g, "pi").replace(/\s+/g, "");
  const out = [];
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    const num = rest.match(/^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/);
    if (num) { out.push({ t: "num", v: Number(num[0]) }); i += num[0].length; continue; }
    const fn = FUNCS.find((f) => rest.startsWith(f));
    if (fn) { out.push({ t: "fn", v: fn }); i += fn.length; continue; }
    if (rest.startsWith("Ans")) { out.push({ t: "ans" }); i += 3; continue; }
    if (rest.startsWith("pi")) { out.push({ t: "num", v: Math.PI }); i += 2; continue; }
    if (s[i] === "e") { out.push({ t: "num", v: Math.E }); i++; continue; }
    if ("+-*/^()!%CP".includes(s[i])) { out.push({ t: s[i] }); i++; continue; }
    fail("Syntax error");
  }
  return out;
}

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) fail("! needs a whole number, 0 or more");
  if (n > 170) fail("Number too large");
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
function choose(n, r, ordered) {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0) fail("nCr and nPr need whole numbers");
  if (r > n) return 0;
  if (!ordered) r = Math.min(r, n - r);
  if (r > 100000) fail("Number too large");
  let v = 1;
  for (let i = 1; i <= r; i++) { v *= n - r + i; if (!ordered) v /= i; }
  return ordered ? v : Math.round(v) > 9e15 ? v : Math.round(v);
}

export function evaluate(src, { degrees = true, ans = 0 } = {}) {
  const tk = tokenize(src);
  if (!tk.length) fail("Nothing to calculate");
  let i = 0;
  const peek = () => tk[i]?.t, take = () => tk[i++];
  const toRad = (x) => (degrees ? (x * Math.PI) / 180 : x), fromRad = (x) => (degrees ? (x * 180) / Math.PI : x);
  const snap = (x) => (Math.abs(x) < 1e-15 ? 0 : x);

  function apply(fn, x) {
    switch (fn) {
      case "sin": return snap(degrees && x % 180 === 0 ? 0 : Math.sin(toRad(x)));
      case "cos": return snap(degrees && Math.abs(x % 180) === 90 ? 0 : Math.cos(toRad(x)));
      case "tan": {
        if (degrees && Math.abs(x % 180) === 90) fail("tan is not defined at this angle");
        if (degrees && x % 180 === 0) return 0;
        const c = Math.cos(toRad(x)); if (Math.abs(c) < 1e-15) fail("tan is not defined at this angle");
        return Math.sin(toRad(x)) / c;
      }
      case "asin": case "acos": if (x < -1 || x > 1) fail(`${fn === "asin" ? "sin⁻¹" : "cos⁻¹"} needs a value from -1 to 1`); return fromRad(Math[fn](x));
      case "atan": return fromRad(Math.atan(x));
      case "acosh": if (x < 1) fail("cosh⁻¹ needs 1 or more"); return Math.acosh(x);
      case "atanh": if (x <= -1 || x >= 1) fail("tanh⁻¹ needs a value between -1 and 1"); return Math.atanh(x);
      case "log": case "ln": if (x <= 0) fail("log needs a number above 0"); return fn === "ln" ? Math.log(x) : Math.log10(x);
      case "sqrt": if (x < 0) fail("√ needs 0 or more"); return Math.sqrt(x);
      default: return Math[fn](x);            // sinh cosh tanh asinh cbrt abs exp
    }
  }
  function group() {                          // after "(": a missing ")" at the end is allowed
    const v = expr();
    if (peek() === ")") take(); else if (i < tk.length) fail("Syntax error");
    return v;
  }
  function atom() {
    const t = take();
    if (!t) fail("Syntax error");
    if (t.t === "num") return t.v;
    if (t.t === "ans") return ans;
    if (t.t === "(") return group();
    if (t.t === "fn") { if (peek() !== "(") fail("Syntax error"); take(); return apply(t.v, group()); }
    return fail("Syntax error");
  }
  function post() {
    let v = atom();
    while (peek() === "!" || peek() === "%") v = take().t === "!" ? factorial(v) : v / 100;
    return v;
  }
  function power() {
    const b = post();
    if (peek() !== "^") return b;
    take();
    const e = unary();
    if (b < 0 && !Number.isInteger(e)) {
      const root = 1 / e;                     // (-8)^(1/3) = -2
      if (Math.abs(root - Math.round(root)) < 1e-9 && Math.round(root) % 2 !== 0) return -Math.pow(-b, e);
      fail("Not a real number");
    }
    if (b === 0 && e < 0) fail("Cannot divide by zero");
    return Math.pow(b, e);
  }
  function unary() {
    if (peek() === "-") { take(); return -unary(); }
    if (peek() === "+") { take(); return unary(); }
    return power();
  }
  function comb() {
    let v = unary();
    while (peek() === "C" || peek() === "P") { const p = take().t === "P"; v = choose(v, unary(), p); }
    return v;
  }
  function term() {
    let v = comb();
    for (;;) {
      const p = peek();
      if (p === "*") { take(); v *= comb(); }
      else if (p === "/") { take(); const d = comb(); if (d === 0) fail("Cannot divide by zero"); v /= d; }
      else if (p === "num" || p === "fn" || p === "(" || p === "ans") v *= comb();
      else return v;
    }
  }
  function expr() {
    let v = term();
    while (peek() === "+" || peek() === "-") v = take().t === "+" ? v + term() : v - term();
    return v;
  }
  const v = expr();
  if (i < tk.length) fail("Syntax error");
  if (!Number.isFinite(v)) fail("Number too large");
  return v === 0 ? 0 : v;
}

export function format(x) {
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e10 || a < 1e-6) {
    const [m, e] = x.toExponential(9).split("e");
    return `${Number(m)}×10^${Number(e)}`;
  }
  return String(Number(x.toPrecision(10)));
}

// "3/4" for 0.75, or null when there is no simple fraction.
export function toFraction(x, maxDen = 9999) {
  if (Number.isInteger(x) || Math.abs(x) > 1e7) return null;
  const sign = x < 0 ? "-" : "", v = Math.abs(x);
  let [h0, h1, k0, k1, b] = [0, 1, 1, 0, v];
  for (let n = 0; n < 24; n++) {
    const a = Math.floor(b);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (Math.abs(v - h1 / k1) < 1e-11 * Math.max(1, v)) return `${sign}${h1}/${k1}`;
    b = 1 / (b - a);
  }
  return null;
}
