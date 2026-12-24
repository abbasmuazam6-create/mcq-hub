// js/views/calculator.js — scientific calculator (#/calculator)
import { esc, toast } from "../core/dom.js";
import { evaluate, format, toFraction, CalcError } from "../core/calc.js";
import { feedback } from "../core/feedback.js";

const LS = "calc_v1";
let st = { expr: "", ans: 0, deg: true, mem: 0, history: [] };
try { st = { ...st, ...JSON.parse(localStorage.getItem(LS) || "{}") }; } catch { /* first use */ }
let shift = false, shown = null, frac = false, error = "";
const save = () => { try { localStorage.setItem(LS, JSON.stringify({ ...st, history: st.history.slice(0, 20) })); } catch { /* ignore */ } };

// [label, inserted text, label with 2nd, text with 2nd]
const SCI = [
  ["sin", "sin(", "sin⁻¹", "asin("], ["cos", "cos(", "cos⁻¹", "acos("], ["tan", "tan(", "tan⁻¹", "atan("], ["ln", "ln(", "eˣ", "e^("], ["log", "log(", "10ˣ", "10^("],
  ["√", "√(", "∛", "cbrt("], ["x²", "^2", "x³", "^3"], ["xʸ", "^", "ʸ√x", "^(1÷"], ["x!", "!", "|x|", "abs("], ["EXP", "E", "1/x", "^-1"],
  ["(", "(", "sinh", "sinh("], [")", ")", "cosh", "cosh("], ["π", "π", "tanh", "tanh("], ["nCr", "C", "nPr", "P"], ["%", "%", "e", "e"],
];
const PAD = ["7", "8", "9", "DEL", "AC", "4", "5", "6", "×", "÷", "1", "2", "3", "+", "−", "0", ".", "Ans", "F↔D", "="];

const pretty = (s) => esc(s).replace(/sqrt/g, "√").replace(/cbrt/g, "∛").replace(/asin/g, "sin⁻¹").replace(/acos/g, "cos⁻¹").replace(/atan/g, "tan⁻¹");
const memKeys = [["MC", "mc"], ["MR", "mr"], ["M+", "m+"], ["M−", "m-"]];

export default function () {
  return { html: `
    <div class="calc card" id="calc">
      <h1 class="calc-h">Scientific calculator</h1>
      <div class="calc-screen">
        <div class="calc-flags"><span id="cFlag"></span><span id="cMem"></span></div>
        <div class="calc-expr" id="cExpr" aria-label="Expression"></div>
        <output class="calc-out" id="cOut" aria-live="polite"></output>
      </div>
      <div class="calc-top">
        <button type="button" data-k="2nd" aria-pressed="false">2nd</button><button type="button" data-k="mode"></button>
        ${memKeys.map(([l, k]) => `<button type="button" data-k="${k}">${l}</button>`).join("")}
      </div>
      <div class="calc-grid sci" id="cSci"></div>
      <div class="calc-grid pad">${PAD.map((k) => `<button type="button" data-k="${k}" class="${k === "=" ? "eq" : /[0-9.]/.test(k) ? "" : "op"}">${k}</button>`).join("")}</div>
      <p class="muted" style="font-size:.8rem;margin:.75rem 0 0">Calculators are not allowed in the MDCAT and ECAT exam halls. Use this for learning and checking.</p>
      <details class="calc-hist"><summary>History</summary><div id="cHist"></div></details>
    </div>`, mount };
}

function mount(root) {
  const $ = (s) => root.querySelector(s);
  const draw = () => {
    $("#cFlag").textContent = st.deg ? "DEG" : "RAD";
    $("#cMem").textContent = st.mem ? `M = ${format(st.mem)}` : "";
    $("#cExpr").innerHTML = pretty(st.expr) || "0";
    $("#cExpr").scrollLeft = 1e6;
    const f = shown !== null && toFraction(shown);
    $("#cOut").textContent = error || (shown === null ? "" : `= ${frac && f ? f : format(shown)}`);
    $("#cOut").classList.toggle("bad", !!error);
    $('[data-k="mode"]').textContent = st.deg ? "DEG" : "RAD";
    $('[data-k="2nd"]').setAttribute("aria-pressed", shift);
    $("#cSci").innerHTML = SCI.map(([a, , b], i) => `<button type="button" data-s="${i}">${shift ? b : a}</button>`).join("");
    $("#cHist").innerHTML = st.history.length
      ? st.history.map((h, i) => `<button type="button" data-h="${i}"><span>${pretty(h.e)}</span><b>${format(h.v)}</b></button>`).join("") + `<button type="button" data-k="clearh" class="op">Clear history</button>`
      : `<p class="muted">Your calculations will appear here.</p>`;
  };
  // After "=", a number starts a new sum and an operator continues from the answer.
  const put = (t) => {
    if (shown !== null) st.expr = /^[+−×÷^!%CPE]/.test(t) ? "Ans" : "";
    shown = null; error = ""; frac = false; st.expr += t;
  };
  const value = () => (shown !== null ? shown : evaluate(st.expr, { degrees: st.deg, ans: st.ans }));
  const run = (fn) => { try { fn(); } catch (e) { if (!(e instanceof CalcError)) throw e; error = e.message; feedback("wrong"); } };

  function key(k) {
    if (k === "=") {
      if (!st.expr || shown !== null) return;
      run(() => { const v = value(); st.history.unshift({ e: st.expr, v }); st.history.length = Math.min(st.history.length, 20); st.ans = v; shown = v; error = ""; });
    } else if (k === "AC") { st.expr = ""; shown = null; error = ""; }
    else if (k === "DEL") {
      if (shown !== null) { shown = null; } else st.expr = st.expr.replace(/(Ans|a?(sin|cos|tan)h?\(|cbrt\(|abs\(|log\(|ln\(|√\(|.)$/u, "");
      error = "";
    } else if (k === "2nd") shift = !shift;
    else if (k === "mode") { st.deg = !st.deg; shown = null; }
    else if (k === "F↔D") { if (shown === null) return; if (!toFraction(shown)) return toast("This answer has no simple fraction."); frac = !frac; }
    else if (k === "mc") st.mem = 0;
    else if (k === "mr") put(`(${String(st.mem).replace("e", "E").replace("E+", "E")})`);
    else if (k === "m+") run(() => { st.mem += value(); });
    else if (k === "m-") run(() => { st.mem -= value(); });
    else if (k === "clearh") st.history = [];
    else put(k);
    save(); draw();
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.s !== undefined) { const s = SCI[+b.dataset.s]; put(shift ? s[3] : s[1]); shift = false; save(); draw(); return; }
    if (b.dataset.h !== undefined) { st.expr = st.history[+b.dataset.h].e; shown = null; error = ""; draw(); return; }
    if (b.dataset.k) key(b.dataset.k);
  });
  const onKey = (e) => {
    if (!root.isConnected) return removeEventListener("keydown", onKey);
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    const map = { Enter: "=", "=": "=", Backspace: "DEL", Escape: "AC", "*": "×", "/": "÷", "-": "−" };
    const k = map[e.key] || (/^[0-9.+^()!%]$/.test(e.key) ? e.key : null);
    if (!k) return;
    e.preventDefault(); key(k);
  };
  addEventListener("keydown", onKey);
  draw();
}
