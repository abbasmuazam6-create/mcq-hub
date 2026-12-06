// js/core/graphs.js — graph schema, sanitizers and the reusable graph library
//
// A question stores ONE map field:
//   question.graph = { id, kind: "chart"|"svg"|"url", url, svg, chart, alt, caption }
//   - chart is a JSON *string* (Firestore rejects nested arrays / odd shapes, a string always saves)
//   - svg is stored already sanitized
// Older / experimental flat fields (graph_url, graphSvg, chart object, ...) are still READ,
// and are removed the next time the question is saved (see LEGACY_GRAPH_KEYS).

const STORAGE_KEY = "mcq_hub_graph_library_v1";

export const LEGACY_GRAPH_KEYS = [
  "graph_id", "graph_url", "graph_svg", "graph_alt", "graph_caption",
  "graphId", "graphUrl", "graphSvg", "graphAlt", "graphCaption", "chart",
];

const DEFAULT_GRAPHS = [
  {
    id: "g-vel-time-01",
    title: "Velocity vs. Time (Uniform Acceleration)",
    subject: "Physics",
    kind: "chart",
    tags: ["kinematics", "velocity", "acceleration", "slope"],
    graph_alt: "Line graph showing velocity increasing linearly from 0 to 20 m/s over 4 seconds",
    graph_caption: "Velocity (m/s) vs. Time (s)",
    chart: {
      type: "line",
      data: {
        labels: ["0s", "1s", "2s", "3s", "4s"],
        datasets: [{
          label: "Velocity (m/s)",
          data: [0, 5, 10, 15, 20],
          borderColor: "#22d3ee",
          backgroundColor: "rgba(34, 211, 238, 0.2)",
          tension: 0.2,
        }],
      },
      options: { plugins: { legend: { display: true } }, scales: { y: { beginAtZero: true } } },
    },
  },
  {
    id: "g-right-tri-01",
    title: "Right Triangle (3-4-5)",
    subject: "Math",
    kind: "svg",
    tags: ["geometry", "triangle", "pythagoras", "trigonometry"],
    graph_alt: "Right triangle with base 4, height 3, and hypotenuse 5",
    graph_caption: "Right triangle with legs 3 and 4",
    graph_svg: `<svg viewBox="0 0 280 170" width="100%" height="170" role="img" aria-label="Right triangle">
      <polygon points="50,135 210,135 50,35" fill="rgba(99,102,241,0.18)" stroke="#818cf8" stroke-width="2.5" />
      <polyline points="50,121 64,121 64,135" fill="none" stroke="#22d3ee" stroke-width="2" />
      <text x="130" y="155" fill="currentColor" font-size="13" text-anchor="middle">base = 4</text>
      <text x="24" y="88" fill="currentColor" font-size="13" text-anchor="middle">h = 3</text>
      <text x="148" y="76" fill="currentColor" font-size="13">hyp = 5</text>
    </svg>`,
  },
];

/* ---------------- safety helpers ---------------- */
export function safeHttpUrl(u) {
  try {
    const x = new URL(String(u || "").trim());
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : "";
  } catch { return ""; }
}

const BAD_TAGS = new Set([
  "script", "foreignobject", "iframe", "object", "embed", "audio", "video",
  "link", "meta", "style", "animate", "set", "animatetransform", "animatemotion",
]);

// Students render this markup, so it is cleaned: no scripts, no event handlers,
// no external references. Returns "" when the markup is not a valid <svg>.
export function sanitizeSvg(markup) {
  const src = String(markup || "").trim();
  if (!src) return "";
  let doc;
  try { doc = new DOMParser().parseFromString(src, "image/svg+xml"); } catch { return ""; }
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) return "";

  const walk = (el) => {
    for (const child of [...el.children]) {
      if (BAD_TAGS.has(child.localName.toLowerCase())) { child.remove(); continue; }
      walk(child);
    }
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on")) el.removeAttribute(attr.name);
      else if ((name === "href" || name === "xlink:href") && !val.startsWith("#")) el.removeAttribute(attr.name);
      else if (name === "style" && /url\(|expression|javascript:/i.test(val)) el.removeAttribute(attr.name);
    }
  };
  walk(root);
  if (!root.getAttribute("viewBox") && root.getAttribute("width") && root.getAttribute("height")) {
    root.setAttribute("viewBox", `0 0 ${parseFloat(root.getAttribute("width"))} ${parseFloat(root.getAttribute("height"))}`);
  }
  root.setAttribute("width", "100%");
  root.removeAttribute("height");
  return new XMLSerializer().serializeToString(root);
}

/* ---------------- schema ---------------- */
// Accepts the new map, the snake_case library shape, or the camelCase fields that were
// saved by the first experiment. Always returns the new shape (or null).
export function normalizeGraph(raw) {
  if (!raw || typeof raw !== "object") return null;
  const url = raw.url ?? raw.graph_url ?? raw.graphUrl ?? "";
  const svg = raw.svg ?? raw.graph_svg ?? raw.graphSvg ?? "";
  let chart = raw.chart ?? "";
  if (chart && typeof chart === "object") chart = JSON.stringify(chart);
  chart = String(chart || "");

  const has = { chart: !!chart, svg: !!String(svg).trim(), url: !!String(url).trim() };
  let kind = raw.kind;
  if (!has[kind]) kind = has.chart ? "chart" : has.svg ? "svg" : has.url ? "url" : "";
  if (!kind) return null;

  return {
    id: String(raw.id ?? raw.graph_id ?? raw.graphId ?? ""),
    kind,
    url: kind === "url" ? String(url).trim() : "",
    svg: kind === "svg" ? String(svg) : "",
    chart: kind === "chart" ? chart : "",
    alt: String(raw.alt ?? raw.graph_alt ?? raw.graphAlt ?? raw.title ?? ""),
    caption: String(raw.caption ?? raw.graph_caption ?? raw.graphCaption ?? ""),
  };
}

export function getQuestionGraph(q) {
  if (!q) return null;
  return normalizeGraph(q.graph) || normalizeGraph({
    id: q.graph_id ?? q.graphId,
    url: q.graph_url ?? q.graphUrl,
    svg: q.graph_svg ?? q.graphSvg,
    chart: q.chart,
    alt: q.graph_alt ?? q.graphAlt,
    caption: q.graph_caption ?? q.graphCaption,
  });
}

export const hasGraph = (q) => Boolean(getQuestionGraph(q));

export function chartSpec(g) {
  if (!g || g.kind !== "chart" || !g.chart) return null;
  try {
    const spec = JSON.parse(g.chart);
    return spec && typeof spec === "object" && spec.data ? spec : null;
  } catch { return null; }
}

// Attach (or, with null, remove) a graph on an in-memory question object.
export function attachGraphToQuestion(question, graph) {
  LEGACY_GRAPH_KEYS.forEach((k) => { delete question[k]; });
  delete question.graph;
  const g = normalizeGraph(graph);
  if (g) question.graph = g;
  return question;
}

/* ---------------- reusable library (this browser) ---------------- */
export function loadGraphLibrary() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_GRAPHS));
      return [...DEFAULT_GRAPHS];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_GRAPHS];
  } catch {
    return [...DEFAULT_GRAPHS];
  }
}

export function saveGraphToLibrary(graph) {
  const list = loadGraphLibrary();
  const entry = {
    id: graph.id || `g-${Date.now().toString(36)}`,
    title: (graph.title || "Untitled Graph").trim(),
    subject: (graph.subject || "General").trim(),
    kind: graph.kind || "chart",
    tags: Array.isArray(graph.tags)
      ? graph.tags
      : String(graph.tags || "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
    graph_alt: (graph.graph_alt || graph.title || "MCQ graph").trim(),
    graph_caption: (graph.graph_caption || "").trim(),
    graph_url: (graph.graph_url || "").trim(),
    graph_svg: (graph.graph_svg || "").trim(),
    chart: graph.chart || null,
  };
  const idx = list.findIndex((item) => item.id === entry.id);
  if (idx >= 0) list[idx] = entry; else list.unshift(entry);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* quota */ }
  return entry;
}