// js/core/graphs.js — reusable graph library + MCQ attachment helpers
const STORAGE_KEY = "mcq_hub_graph_library_v1";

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
        datasets: [
          {
            label: "Velocity (m/s)",
            data: [0, 5, 10, 15, 20],
            borderColor: "#22d3ee",
            backgroundColor: "rgba(34, 211, 238, 0.2)",
            tension: 0.2,
          },
        ],
      },
      options: {
        plugins: { legend: { display: true } },
        scales: { y: { beginAtZero: true } },
      },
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
      : String(graph.tags || "")
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
    graph_alt: (graph.graph_alt || graph.title || "MCQ graph").trim(),
    graph_caption: (graph.graph_caption || "").trim(),
    graph_url: (graph.graph_url || "").trim(),
    graph_svg: (graph.graph_svg || "").trim(),
    chart: graph.chart || null,
  };
  const idx = list.findIndex((item) => item.id === entry.id);
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return entry;
}

/**
 * Copies the selected or newly created graph fields onto an MCQ question object.
 */
export function attachGraphToQuestion(question, graph) {
  if (!graph) {
    delete question.graph_id;
    delete question.graph_url;
    delete question.graph_svg;
    delete question.chart;
    delete question.graph_alt;
    delete question.graph_caption;
    return question;
  }

  question.graph_id = graph.id;
  question.graph_alt = graph.graph_alt || graph.title || "Question graph";
  question.graph_caption = graph.graph_caption || "";
  question.graph_url = graph.kind === "url" ? graph.graph_url : "";
  question.graph_svg = graph.kind === "svg" ? graph.graph_svg : "";
  question.chart = graph.kind === "chart" ? graph.chart : null;
  return question;
}