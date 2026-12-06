// js/components/graph-picker.js — pick an existing graph or create a new one for an MCQ
//
// Usage: mountGraphPicker(container, { question, onChange })
//   question  - the draft question object; the picker sets/removes question.graph on it
//   onChange  - called after a graph is attached or removed
// Call it ONCE per container (handlers are assigned with on* properties, so a second
// call replaces the first instead of stacking duplicates).
import { esc, toast } from "../core/dom.js";
import {
  loadGraphLibrary, saveGraphToLibrary, attachGraphToQuestion,
  getQuestionGraph, chartSpec, sanitizeSvg, safeHttpUrl,
} from "../core/graphs.js";
import { renderGraph, destroyGraphs } from "./graph-view.js";

const csvNums = (s) => String(s || "").split(",").map((v) => v.trim()).filter(Boolean).map(Number).filter((n) => !Number.isNaN(n));
const csvLabels = (s) => String(s || "").split(",").map((v) => v.trim()).filter(Boolean);

function draftFromGraph(g) {
  const d = {
    id: "", title: "", subject: "General", kind: "chart", tags: "",
    graph_alt: "", graph_caption: "", graph_url: "", graph_svg: "",
    chartType: "line", chartDatasetLabel: "Series A", chartLabels: "A, B, C, D", chartValues: "12, 19, 8, 15",
    chartJson: "", saveToLib: true,
  };
  if (!g) return d;
  d.id = g.id || "";
  d.kind = g.kind;
  d.title = g.caption || g.alt || "";
  d.graph_alt = g.alt || "";
  d.graph_caption = g.caption || "";
  d.graph_url = g.url || "";
  d.graph_svg = g.svg || "";
  const spec = chartSpec(g);
  if (spec) {
    const ds = spec.data?.datasets;
    const simple = ["line", "bar"].includes(spec.type) && Array.isArray(ds) && ds.length === 1 &&
      Array.isArray(ds[0].data) && ds[0].data.every((n) => typeof n === "number");
    if (simple) {
      d.chartType = spec.type;
      d.chartDatasetLabel = ds[0].label || "Values";
      d.chartLabels = (spec.data.labels || []).join(", ");
      d.chartValues = ds[0].data.join(", ");
    } else {
      d.chartJson = JSON.stringify(spec, null, 2);
    }
  }
  return d;
}

export function mountGraphPicker(container, { question, onChange } = {}) {
  let library = loadGraphLibrary();
  let mode = "library";
  let search = "";
  let subjectFilter = "ALL";
  let draft = draftFromGraph(getQuestionGraph(question));
  if (!getQuestionGraph(question)) draft.id = "";

  /* ---- build a library-style graph object from the form (throws a readable Error) ---- */
  function buildDraftGraph() {
    const base = {
      id: draft.id, title: draft.title, subject: draft.subject, tags: draft.tags,
      graph_alt: draft.graph_alt || draft.title, graph_caption: draft.graph_caption,
      kind: draft.kind, graph_url: "", graph_svg: "", chart: null,
    };
    if (draft.kind === "url") {
      const u = safeHttpUrl(draft.graph_url);
      if (!u) throw new Error("Enter a valid http(s) image link.");
      return { ...base, graph_url: u };
    }
    if (draft.kind === "svg") {
      const clean = sanitizeSvg(draft.graph_svg);
      if (!clean) throw new Error("That SVG is empty or not valid. Paste a full <svg>…</svg> block.");
      return { ...base, graph_svg: clean };
    }
    let spec;
    if (draft.chartJson.trim()) {
      try { spec = JSON.parse(draft.chartJson); }
      catch (e) { throw new Error("Chart JSON is not valid: " + e.message); }
      if (!spec || typeof spec !== "object" || !spec.data) throw new Error('Chart JSON needs a "data" section.');
    } else {
      const labels = csvLabels(draft.chartLabels);
      const data = csvNums(draft.chartValues);
      if (!labels.length || !data.length) throw new Error("Provide comma-separated labels and numeric values.");
      spec = {
        type: draft.chartType || "line",
        data: { labels, datasets: [{ label: draft.chartDatasetLabel || "Values", data,
          borderColor: "#22d3ee", backgroundColor: "rgba(34,211,238,0.25)", tension: 0.25 }] },
        options: { responsive: true, maintainAspectRatio: false },
      };
    }
    return { ...base, chart: spec };
  }

  const asGraph = (obj) => (obj ? { ...obj, kind: obj.kind } : null);

  function previewTarget() {
    if (mode === "create") {
      try { return asGraph(buildDraftGraph()); } catch { return null; }
    }
    return getQuestionGraph(question);
  }

  function filteredLibrary() {
    const q = search.trim().toLowerCase();
    return library.filter((g) => {
      const okSub = subjectFilter === "ALL" || g.subject === subjectFilter;
      const hay = `${g.title} ${g.subject} ${g.kind} ${(g.tags || []).join(" ")}`.toLowerCase();
      return okSub && (!q || hay.includes(q));
    });
  }

  function paintPreview() {
    const box = container.querySelector("#gp-preview-box");
    if (!box) return;
    const g = previewTarget();
    if (!g) {
      box.innerHTML = `<p class="muted">${mode === "create" ? "Fill in the graph details to see a live preview." : "No graph attached to this MCQ."}</p>`;
      return;
    }
    box.innerHTML = "";
    const slot = document.createElement("div");
    box.appendChild(slot);
    // library items / drafts use the library field names; the renderer wants the question.graph shape
    const shaped = g.kind && g.url !== undefined ? g : {
      id: g.id, kind: g.kind, url: g.graph_url || "", svg: g.graph_svg || "",
      chart: g.chart ? (typeof g.chart === "string" ? g.chart : JSON.stringify(g.chart)) : "",
      alt: g.graph_alt || g.title || "", caption: g.graph_caption || "",
    };
    renderGraph(slot, shaped);
  }

  function detachFromParentForm() {
    // The picker lives inside the question <form>. Detach its controls so Enter in a graph
    // field does not submit the question and half-filled graph fields never block saving.
    container.querySelectorAll("input, select, textarea").forEach((el) => el.setAttribute("form", "gp-detached"));
  }

  function draw() {
    destroyGraphs(container);
    const attached = getQuestionGraph(question);
    const subjects = ["ALL", ...new Set(library.map((g) => g.subject).filter(Boolean))];
    const matches = filteredLibrary();

    container.innerHTML = `
      <div class="gp card-3d">
        <div class="gp-top">
          <div>
            <h3>MCQ Graph</h3>
            <small class="muted">Choose a graph from your library or create a new one.</small>
          </div>
          <div class="gp-tabs">
            <button type="button" class="chip ${mode === "library" ? "on" : ""}" data-gp-mode="library">Library (${library.length})</button>
            <button type="button" class="chip ${mode === "create" ? "on" : ""}" data-gp-mode="create">+ Create New</button>
            ${attached ? `<button type="button" class="chip" data-gp-edit>Edit Current</button><button type="button" class="chip" data-gp-clear>Remove Graph</button>` : ""}
          </div>
        </div>

        ${mode === "library" ? `
          <div class="gp-filters">
            <input type="search" id="gp-search" placeholder="Search by title, subject or tag…" value="${esc(search)}" />
            <select id="gp-subject">
              ${subjects.map((s) => `<option value="${esc(s)}" ${s === subjectFilter ? "selected" : ""}>${s === "ALL" ? "All subjects" : esc(s)}</option>`).join("")}
            </select>
          </div>
          <div class="gp-list">
            ${matches.length ? matches.map((g) => `
              <div class="gp-item ${attached?.id === g.id ? "selected" : ""}">
                <div>
                  <b>${esc(g.title)}</b>
                  <div class="muted">${esc(g.subject)} · <span class="gp-badge">${esc(String(g.kind || "").toUpperCase())}</span>${g.tags?.length ? ` · ${esc(g.tags.join(", "))}` : ""}</div>
                </div>
                <button type="button" class="btn btn-sm" data-pick-id="${esc(g.id)}">${attached?.id === g.id ? "Selected ✓" : "Use Graph"}</button>
              </div>`).join("") : `<div class="muted">No matching graphs. Switch to <b>+ Create New</b>.</div>`}
          </div>
        ` : `
          <div class="gp-form">
            <div class="gp-row">
              <label>Graph Type
                <select id="gp-kind">
                  <option value="chart" ${draft.kind === "chart" ? "selected" : ""}>Chart (Line / Bar)</option>
                  <option value="svg" ${draft.kind === "svg" ? "selected" : ""}>Inline SVG Diagram</option>
                  <option value="url" ${draft.kind === "url" ? "selected" : ""}>Image URL</option>
                </select>
              </label>
              <label>Subject <input type="text" id="gp-sub" value="${esc(draft.subject)}" placeholder="e.g. Physics, Math" /></label>
              <label>Title <input type="text" id="gp-title" value="${esc(draft.title)}" placeholder="Short descriptive title" /></label>
            </div>

            ${draft.kind === "chart" ? `
              <div class="gp-row">
                <label>Chart Style
                  <select id="gp-ctype">
                    <option value="line" ${draft.chartType === "line" ? "selected" : ""}>Line</option>
                    <option value="bar" ${draft.chartType === "bar" ? "selected" : ""}>Bar</option>
                  </select>
                </label>
                <label>Series Label <input type="text" id="gp-clabel" value="${esc(draft.chartDatasetLabel)}" /></label>
              </div>
              <div class="gp-row">
                <label>X-Axis Labels (comma-separated) <input type="text" id="gp-labels" value="${esc(draft.chartLabels)}" placeholder="0s, 1s, 2s, 3s" /></label>
                <label>Values (comma-separated numbers) <input type="text" id="gp-values" value="${esc(draft.chartValues)}" placeholder="0, 5, 10, 15" /></label>
              </div>
              <label>Custom Chart.js JSON (optional, overrides the fields above)
                <textarea id="gp-json" rows="4" placeholder='{"type":"line","data":{...}}'>${esc(draft.chartJson)}</textarea>
              </label>
            ` : draft.kind === "svg" ? `
              <label>SVG Markup
                <textarea id="gp-svg" rows="5" placeholder='<svg viewBox="0 0 300 180">...</svg>'>${esc(draft.graph_svg)}</textarea>
              </label>
            ` : `
              <label>Image URL <input type="text" id="gp-url" value="${esc(draft.graph_url)}" placeholder="https://.../graph.png" /></label>
            `}

            <div class="gp-row">
              <label>Caption <input type="text" id="gp-cap" value="${esc(draft.graph_caption)}" placeholder="Optional caption" /></label>
              <label>Alt Text <input type="text" id="gp-alt" value="${esc(draft.graph_alt)}" placeholder="Describe the key trend or values" /></label>
              <label>Tags <input type="text" id="gp-tags" value="${esc(draft.tags)}" placeholder="slope, velocity" /></label>
            </div>

            <div class="gp-actions">
              <label class="gp-check"><input type="checkbox" id="gp-save-lib" ${draft.saveToLib ? "checked" : ""} /> Save to reusable library</label>
              <div class="gp-btn-group">
                <button type="button" class="chip" data-gp-preview>Preview</button>
                <button type="button" class="btn" data-gp-attach>Save &amp; Attach to MCQ</button>
              </div>
            </div>
          </div>
        `}

        <div class="gp-preview">
          <div class="gp-preview-head"><small class="muted">${mode === "create" ? "Draft preview" : "Attached graph"}</small></div>
          <div id="gp-preview-box"></div>
        </div>
      </div>`;

    detachFromParentForm();
    paintPreview();
  }

  function readForm() {
    const v = (sel) => container.querySelector(sel)?.value;
    draft.subject = v("#gp-sub") ?? draft.subject;
    draft.title = v("#gp-title") ?? draft.title;
    draft.graph_caption = v("#gp-cap") ?? draft.graph_caption;
    draft.graph_alt = v("#gp-alt") ?? draft.graph_alt;
    draft.tags = v("#gp-tags") ?? draft.tags;
    const lib = container.querySelector("#gp-save-lib");
    if (lib) draft.saveToLib = lib.checked;
    if (draft.kind === "chart") {
      draft.chartType = v("#gp-ctype") ?? draft.chartType;
      draft.chartDatasetLabel = v("#gp-clabel") ?? draft.chartDatasetLabel;
      draft.chartLabels = v("#gp-labels") ?? draft.chartLabels;
      draft.chartValues = v("#gp-values") ?? draft.chartValues;
      draft.chartJson = v("#gp-json") ?? draft.chartJson;
    } else if (draft.kind === "svg") draft.graph_svg = v("#gp-svg") ?? draft.graph_svg;
    else draft.graph_url = v("#gp-url") ?? draft.graph_url;
  }

  /* ---- events (assigned, not added: a re-mount replaces them) ---- */
  let previewTimer;
  container.oninput = (e) => {
    if (e.target.id === "gp-search") { search = e.target.value; draw(); container.querySelector("#gp-search")?.focus(); return; }
    if (mode !== "create") return;
    readForm();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(paintPreview, 250);            // debounce: charts are not redrawn on every key
  };

  container.onchange = (e) => {
    if (e.target.id === "gp-subject") { subjectFilter = e.target.value; draw(); return; }
    if (mode !== "create") return;
    readForm();
    if (e.target.id === "gp-kind") { draft.kind = e.target.value; draw(); }
  };

  container.onclick = (e) => {
    const modeBtn = e.target.closest("[data-gp-mode]");
    if (modeBtn) {
      if (mode === "create") readForm();
      mode = modeBtn.dataset.gpMode;
      if (mode === "create" && !getQuestionGraph(question)) draft = { ...draftFromGraph(null), subject: draft.subject };
      draw();
      return;
    }

    const pick = e.target.closest("[data-pick-id]");
    if (pick) {
      const chosen = library.find((g) => g.id === pick.dataset.pickId);
      if (!chosen) return;
      attachGraphToQuestion(question, chosen);
      toast(`Attached "${chosen.title}"`, "ok");
      onChange?.(question);
      draw();
      return;
    }

    if (e.target.closest("[data-gp-clear]")) {
      attachGraphToQuestion(question, null);
      toast("Graph removed from this MCQ", "ok");
      onChange?.(question);
      draw();
      return;
    }

    if (e.target.closest("[data-gp-edit]")) {
      draft = draftFromGraph(getQuestionGraph(question));
      mode = "create";
      draw();
      return;
    }

    if (e.target.closest("[data-gp-preview]")) {
      readForm();
      try { buildDraftGraph(); paintPreview(); } catch (err) { toast(err.message, "warn"); }
      return;
    }

    if (e.target.closest("[data-gp-attach]")) {
      readForm();
      try {
        let built = buildDraftGraph();
        if (draft.saveToLib) {
          built = saveGraphToLibrary(built);
          library = loadGraphLibrary();
        }
        attachGraphToQuestion(question, built);
        toast("Graph attached to this MCQ", "ok");
        onChange?.(question);
        mode = "library";
        draw();
      } catch (err) {
        toast(err.message, "warn");
      }
    }
  };

  draw();
}