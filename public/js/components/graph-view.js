// js/components/graph-view.js — draws a question graph into any element
import { esc } from "../core/dom.js";
import { chartSpec, sanitizeSvg, safeHttpUrl } from "../core/graphs.js";

const CHART_SRC = "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js";
let chartPromise = null;

// Neither app.html nor admin.html ship Chart.js, so it is loaded the first time a chart is needed.
export function loadChartJs() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (!chartPromise) {
    chartPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = CHART_SRC;
      s.async = true;
      s.onload = () => (window.Chart ? resolve(window.Chart) : reject(new Error("Chart.js did not initialise")));
      s.onerror = () => { chartPromise = null; reject(new Error("Chart.js could not be downloaded")); };
      document.head.appendChild(s);
    });
  }
  return chartPromise;
}

let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  const s = document.createElement("style");
  s.id = "graph-view-style";
  s.textContent = `
    .gv-fig { margin: .9rem 0 1rem; padding: .75rem; border-radius: .85rem; color: inherit;
      border: 1px solid rgba(148,163,184,.35); background: rgba(148,163,184,.07); }
    .gv-img { display: block; max-width: 100%; max-height: 340px; margin: 0 auto; border-radius: .5rem; background: #fff; }
    .gv-svg { max-width: 560px; margin: 0 auto; }
    .gv-svg svg { display: block; width: 100%; height: auto; max-height: 340px; }
    .gv-chart { position: relative; height: 260px; max-width: 640px; margin: 0 auto; }
    .gv-cap { margin-top: .55rem; font-size: .8rem; text-align: center; opacity: .8; }
    .gv-note { padding: .7rem .9rem; border-radius: .7rem; font-size: .82rem; background: rgba(245,158,11,.12); border: 1px solid rgba(245,158,11,.4); }
  `;
  document.head.appendChild(s);
}

const note = (t) => `<div class="gv-note">${esc(t)}</div>`;

export function destroyGraphs(root) {
  root?.querySelectorAll?.("[data-graph]").forEach((el) => {
    if (el._chart) { try { el._chart.destroy(); } catch { /* already gone */ } el._chart = null; }
  });
}

/**
 * @param el  container element
 * @param g   graph in the question.graph shape (or null to clear)
 */
export async function renderGraph(el, g, { caption = true } = {}) {
  if (!el) return;
  ensureStyle();
  if (el._chart) { try { el._chart.destroy(); } catch { /* ignore */ } el._chart = null; }
  const token = (el._gvToken = (el._gvToken || 0) + 1);
  el.setAttribute("data-graph", "1");

  if (!g) { el.innerHTML = ""; return; }
  const cap = caption && g.caption ? `<figcaption class="gv-cap">${esc(g.caption)}</figcaption>` : "";

  if (g.kind === "url") {
    const u = safeHttpUrl(g.url);
    if (!u) { el.innerHTML = note("This graph image link is not a valid http(s) address."); return; }
    el.innerHTML = `<figure class="gv-fig"><img class="gv-img" src="${esc(u)}" alt="${esc(g.alt || "Graph")}" loading="lazy" referrerpolicy="no-referrer">${cap}</figure>`;
    el.querySelector("img").onerror = () => { el.innerHTML = note("The graph image could not be loaded."); };
    return;
  }

  if (g.kind === "svg") {
    const clean = sanitizeSvg(g.svg);
    el.innerHTML = clean
      ? `<figure class="gv-fig"><div class="gv-svg" role="img" aria-label="${esc(g.alt || "Graph")}">${clean}</div>${cap}</figure>`
      : note("This SVG diagram is not valid.");
    return;
  }

  if (g.kind === "chart") {
    const spec = chartSpec(g);
    if (!spec) { el.innerHTML = note("This chart definition is not valid."); return; }
    el.innerHTML = `<figure class="gv-fig"><div class="gv-chart"><canvas role="img" aria-label="${esc(g.alt || "Chart")}"></canvas></div>${cap}</figure>`;
    try {
      const Chart = await loadChartJs();
      if (token !== el._gvToken || !el.isConnected) return;          // a newer render replaced this one
      const canvas = el.querySelector("canvas");
      if (!canvas) return;
      Chart.defaults.borderColor = "rgba(148,163,184,.28)";
      const color = getComputedStyle(el).color || "#64748b";
      spec.options = { responsive: true, maintainAspectRatio: false, color, ...(spec.options || {}) };
      el._chart = new Chart(canvas, spec);
    } catch (e) {
      if (token === el._gvToken) el.innerHTML = note("Chart could not be drawn: " + e.message);
    }
    return;
  }

  el.innerHTML = "";
}