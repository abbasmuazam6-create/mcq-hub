// js/core/countpick.js — "How many questions?" picker used by practice, custom tests and exam syllabus tests.
// Quick chips + a slider + a number box, all kept in sync. Maximum 250 questions.

export const MAX_Q = 250;
export const MIN_Q = 5;
export const COUNT_PRESETS = [10, 20, 30, 50, 100, 150, 200, 250];

export function clampCount(n, available = null) {
  const cap = available && available > 0 ? Math.min(MAX_Q, available) : MAX_Q;
  const v = Math.round(Number(n) || 0);
  return Math.max(Math.min(MIN_Q, cap), Math.min(cap, v));
}

export function lastCount(fallback = 20) {
  try { return clampCount(localStorage.getItem("qn") || fallback); } catch { return fallback; }
}

/**
 * @param id        unique dom id prefix
 * @param value     initial count
 * @param available number of questions that exist for this selection (null = unknown)
 */
export function countPickerHTML({ id = "cp", value = 20, available = null } = {}) {
  const cap = available && available > 0 ? Math.min(MAX_Q, available) : MAX_Q;
  const v = clampCount(value, available);
  return `
    <div class="cp" id="${id}" data-cap="${cap}">
      <div class="chip-row cp-chips">
        ${COUNT_PRESETS.map((n) => `<button type="button" class="chip ${n === v ? "on" : ""}" data-cp-n="${n}" ${n > cap ? "disabled" : ""}>${n}</button>`).join("")}
      </div>
      <div class="cp-custom">
        <input type="range" class="cp-range" min="${Math.min(MIN_Q, cap)}" max="${cap}" step="1" value="${v}" aria-label="Number of questions">
        <label class="cp-num"><input type="number" class="cp-input" min="${Math.min(MIN_Q, cap)}" max="${cap}" value="${v}" inputmode="numeric"><span>questions</span></label>
      </div>
      <small class="muted cp-hint">${available ? `${available} questions available · ` : ""}up to ${MAX_Q} per test</small>
    </div>`;
}

/** Wires a picker created by countPickerHTML. Returns { get(), set(n) }. */
export function mountCountPicker(root, { id = "cp", onChange } = {}) {
  const el = root.querySelector(`#${id}`);
  if (!el) return { get: () => 20, set() {} };
  const cap = +el.dataset.cap || MAX_Q;
  const range = el.querySelector(".cp-range"), input = el.querySelector(".cp-input");
  let value = +input.value || 20;

  const paint = (fromInput = false) => {
    range.value = value;
    if (!fromInput) input.value = value;
    el.querySelectorAll("[data-cp-n]").forEach((b) => b.classList.toggle("on", +b.dataset.cpN === value));
    onChange?.(value);
  };
  const set = (n, fromInput = false) => {
    value = Math.max(Math.min(MIN_Q, cap), Math.min(cap, Math.round(Number(n) || 0)));
    paint(fromInput);
  };

  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cp-n]");
    if (b && !b.disabled) set(b.dataset.cpN);
  });
  range.addEventListener("input", () => set(range.value));
  input.addEventListener("input", () => { if (input.value !== "") set(input.value, true); });
  input.addEventListener("blur", () => set(input.value || value));
  return { get: () => value, set };
}
