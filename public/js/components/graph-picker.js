// js/components/graph-picker.js — select existing or create new graph for an MCQ
import { esc, toast } from "../core/dom.js";
import {
  loadGraphLibrary,
  saveGraphToLibrary,
  attachGraphToQuestion,
} from "../core/graphs.js";

function parseCsvNumbers(str) {
  return String(str || "")
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((n) => !Number.isNaN(n));
}

function parseCsvLabels(str) {
  return String(str || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function mountGraphPicker(container, { question, onChange }) {
  let library = loadGraphLibrary();
  let mode = question?.chart ? "chart" : question?.graph_svg ? "svg" : question?.graph_url ? "url" : "library";
  let search = "";
  let subjectFilter = "ALL";
  let draft = {
    id: question?.graph_id || "",
    title: question?.graph_caption || question?.graph_alt || "",
    subject: "General",
    kind: question?.graph_svg ? "svg" : question?.graph_url ? "url" : "chart",
    tags: "",
    graph_alt: question?.graph_alt || "",
    graph_caption: question?.graph_caption || "",
    graph_url: question?.graph_url || "",
    graph_svg: question?.graph_svg || "",
    chartType: question?.chart?.type || "line",
    chartDatasetLabel: question?.chart?.data?.datasets?.[0]?.label || "Series A",
    chartLabels: (question?.chart?.data?.labels || ["A", "B", "C", "D"]).join(", "),
    chartValues: (question?.chart?.data?.datasets?.[0]?.data || [12, 19, 8, 15]).join(", "),
    chartJson: question?.chart ? JSON.stringify(question.chart, null, 2) : "",
    saveToLib: true,
  };

  let previewChartInstance = null;

  function buildDraftGraphObject() {
    if (draft.kind === "url") {
      return {
        ...draft,
        kind: "url",
        chart: null,
        graph_svg: "",
      };
    }
    if (draft.kind === "svg") {
      return {
        ...draft,
        kind: "svg",
        chart: null,
        graph_url: "",
      };
    }

    // Chart mode: use custom JSON if provided, otherwise build from labels + values
    let chartSpec = null;
    if (draft.chartJson.trim()) {
      chartSpec = JSON.parse(draft.chartJson);
    } else {
      const labels = parseCsvLabels(draft.chartLabels);
      const data = parseCsvNumbers(draft.chartValues);
      if (!labels.length || !data.length) {
        throw new Error("Provide comma-separated labels and numeric values.");
      }
      chartSpec = {
        type: draft.chartType || "line",
        data: {
          labels,
          datasets: [
            {
              label: draft.chartDatasetLabel || "Values",
              data,
              borderColor: "#22d3ee",
              backgroundColor: "rgba(34, 211, 238, 0.25)",
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
        },
      };
    }

    return {
      ...draft,
      kind: "chart",
      chart: chartSpec,
      graph_url: "",
      graph_svg: "",
    };
  }

  function renderPreview(el, graphObj) {
    if (previewChartInstance) {
      previewChartInstance.destroy();
      previewChartInstance = null;
    }
    const box = el.querySelector("#gp-preview-box");
    if (!box) return;

    if (!graphObj) {
      box.innerHTML = `<p class="muted">No graph attached to this MCQ.</p>`;
      return;
    }

    if (graphObj.kind === "url" && graphObj.graph_url) {
      box.innerHTML = `
        <img src="${esc(graphObj.graph_url)}" alt="${esc(graphObj.graph_alt || "Graph preview")}" class="gp-img" />
        ${graphObj.graph_caption ? `<div class="gp-cap">${esc(graphObj.graph_caption)}</div>` : ""}
      `;
      return;
    }

    if (graphObj.kind === "svg" && graphObj.graph_svg) {
      box.innerHTML = `
        <div class="gp-svg">${graphObj.graph_svg}</div>
        ${graphObj.graph_caption ? `<div class="gp-cap">${esc(graphObj.graph_caption)}</div>` : ""}
      `;
      return;
    }

    if (graphObj.kind === "chart" && graphObj.chart) {
      box.innerHTML = `
        <div class="gp-canvas-wrap"><canvas id="gp-chart-canvas"></canvas></div>
        ${graphObj.graph_caption ? `<div class="gp-cap">${esc(graphObj.graph_caption)}</div>` : ""}
      `;
      const canvas = box.querySelector("#gp-chart-canvas");
      if (canvas && typeof Chart !== "undefined") {
        previewChartInstance = new Chart(canvas, graphObj.chart);
      }
      return;
    }

    box.innerHTML = `<p class="muted">Enter graph details to see a live preview.</p>`;
  }

  function filteredLibrary() {
    const q = search.trim().toLowerCase();
    return library.filter((g) => {
      const matchSub = subjectFilter === "ALL" || g.subject === subjectFilter;
      const hay = `${g.title} ${g.subject} ${g.kind} ${(g.tags || []).join(" ")}`.toLowerCase();
      const matchQ = !q || hay.includes(q);
      return matchSub && matchQ;
    });
  }

  function draw() {
    const subjects = ["ALL", ...new Set(library.map((g) => g.subject).filter(Boolean))];
    const matches = filteredLibrary();

    container.innerHTML = `
      <div class="gp card-3d">
        <div class="gp-top">
          <div>
            <h3>MCQ Graph</h3>
            <small class="muted">Select an existing graph from your library or create a new one.</small>
          </div>
          <div class="gp-tabs">
            <button type="button" class="chip ${mode === "library" ? "on" : ""}" data-gp-mode="library">Library (${library.length})</button>
            <button type="button" class="chip ${mode === "create" ? "on" : ""}" data-gp-mode="create">+ Create New</button>
            ${(question?.chart || question?.graph_svg || question?.graph_url)
              ? `<button type="button" class="chip" id="gp-clear">Remove Graph</button>`
              : ""}
          </div>
        </div>

        ${mode === "library" ? `
          <div class="gp-filters">
            <input type="search" id="gp-search" placeholder="Search by topic, tag, or title…" value="${esc(search)}" />
            <select id="gp-subject">
              ${subjects.map((s) => `<option value="${esc(s)}" ${s === subjectFilter ? "selected" : ""}>${s === "ALL" ? "All subjects" : esc(s)}</option>`).join("")}
            </select>
          </div>
          <div class="gp-list">
            ${matches.length ? matches.map((g) => `
              <div class="gp-item ${question?.graph_id === g.id ? "selected" : ""}">
                <div>
                  <b>${esc(g.title)}</b>
                  <div class="muted">${esc(g.subject)} · <span class="gp-badge">${esc(g.kind.toUpperCase())}</span>${g.tags?.length ? ` · ${esc(g.tags.join(", "))}` : ""}</div>
                </div>
                <button type="button" class="btn btn-sm" data-pick-id="${esc(g.id)}">
                  ${question?.graph_id === g.id ? "Selected ✓" : "Use Graph"}
                </button>
              </div>
            `).join("") : `<div class="muted">No matching graphs found. Switch to <b>+ Create New</b>.</div>`}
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
              <label>Subject
                <input type="text" id="gp-sub" value="${esc(draft.subject)}" placeholder="e.g. Physics, Math" />
              </label>
              <label>Title
                <input type="text" id="gp-title" value="${esc(draft.title)}" placeholder="Short descriptive title" />
              </label>
            </div>

            ${draft.kind === "chart" ? `
              <div class="gp-row">
                <label>Chart Style
                  <select id="gp-ctype">
                    <option value="line" ${draft.chartType === "line" ? "selected" : ""}>Line</option>
                    <option value="bar" ${draft.chartType === "bar" ? "selected" : ""}>Bar</option>
                  </select>
                </label>
                <label>Series Label
                  <input type="text" id="gp-clabel" value="${esc(draft.chartDatasetLabel)}" />
                </label>
              </div>
              <div class="gp-row">
                <label>X-Axis Labels (comma-separated)
                  <input type="text" id="gp-labels" value="${esc(draft.chartLabels)}" placeholder="0s, 1s, 2s, 3s" />
                </label>
                <label>Values (comma-separated numbers)
                  <input type="text" id="gp-values" value="${esc(draft.chartValues)}" placeholder="0, 5, 10, 15" />
                </label>
              </div>
              <label>Custom Chart.js JSON (optional — overrides above if filled)
                <textarea id="gp-json" rows="4" placeholder='{"type":"line","data":{...}}'>${esc(draft.chartJson)}</textarea>
              </label>
            ` : draft.kind === "svg" ? `
              <label>SVG Markup
                <textarea id="gp-svg" rows="5" placeholder='<svg viewBox="0 0 300 180">...</svg>'>${esc(draft.graph_svg)}</textarea>
              </label>
            ` : `
              <label>Image URL
                <input type="url" id="gp-url" value="${esc(draft.graph_url)}" placeholder="https://.../graph.png" />
              </label>
            `}

            <div class="gp-row">
              <label>Caption (shown below graph)
                <input type="text" id="gp-cap" value="${esc(draft.graph_caption)}" placeholder="Optional caption" />
              </label>
              <label>Alt Text (accessibility)
                <input type="text" id="gp-alt" value="${esc(draft.graph_alt)}" placeholder="Describe key trend or values" />
              </label>
              <label>Tags (comma-separated)
                <input type="text" id="gp-tags" value="${esc(draft.tags)}" placeholder="slope, velocity, q1" />
              </label>
            </div>

            <div class="gp-actions">
              <label class="gp-check">
                <input type="checkbox" id="gp-save-lib" ${draft.saveToLib ? "checked" : ""} />
                Save to reusable graph library
              </label>
              <div class="gp-btn-group">
                <button type="button" class="chip" id="gp-refresh-preview">Preview</button>
                <button type="button" class="btn" id="gp-attach-new">Save & Attach to MCQ</button>
              </div>
            </div>
          </div>
        `}

        <div class="gp-preview">
          <div class="gp-preview-head"><small class="muted">Live Preview</small></div>
          <div id="gp-preview-box"></div>
        </div>
      </div>
    `;

    // Render preview for current attached graph or draft
    try {
      const activePreview = mode === "create"
        ? buildDraftGraphObject()
        : library.find((g) => g.id === question?.graph_id) || (question?.chart || question?.graph_svg || question?.graph_url ? question : null);
      renderPreview(container, activePreview);
    } catch {
      renderPreview(container, null);
    }
  }

  function syncInputsToDraft() {
    const getVal = (sel) => container.querySelector(sel)?.value ?? "";
    draft.subject = getVal("#gp-sub") || draft.subject;
    draft.title = getVal("#gp-title") || draft.title;
    draft.graph_caption = getVal("#gp-cap");
    draft.graph_alt = getVal("#gp-alt") || draft.title;
    draft.tags = getVal("#gp-tags");
    draft.saveToLib = Boolean(container.querySelector("#gp-save-lib")?.checked);

    if (draft.kind === "chart") {
      draft.chartType = getVal("#gp-ctype") || "line";
      draft.chartDatasetLabel = getVal("#gp-clabel") || "Values";
      draft.chartLabels = getVal("#gp-labels");
      draft.chartValues = getVal("#gp-values");
      draft.chartJson = getVal("#gp-json");
    } else if (draft.kind === "svg") {
      draft.graph_svg = getVal("#gp-svg");
    } else if (draft.kind === "url") {
      draft.graph_url = getVal("#gp-url");
    }
  }

  container.addEventListener("input", (e) => {
    if (e.target.id === "gp-search") {
      search = e.target.value;
      draw();
    } else if (mode === "create") {
      syncInputsToDraft();
      try {
        renderPreview(container, buildDraftGraphObject());
      } catch {
        // Keep typing smoothly even if JSON or numbers are half-typed
      }
    }
  });

  container.addEventListener("change", (e) => {
    if (e.target.id === "gp-subject") {
      subjectFilter = e.target.value;
      draw();
    } else if (e.target.id === "gp-kind") {
      syncInputsToDraft();
      draft.kind = e.target.value;
      draw();
    } else if (mode === "create") {
      syncInputsToDraft();
      draw();
    }
  });

  container.addEventListener("click", (e) => {
    const modeBtn = e.target.closest("[data-gp-mode]");
    if (modeBtn) {
      if (mode === "create") syncInputsToDraft();
      mode = modeBtn.dataset.gpMode;
      draw();
      return;
    }

    const pickBtn = e.target.closest("[data-pick-id]");
    if (pickBtn) {
      const chosen = library.find((g) => g.id === pickBtn.dataset.pickId);
      if (!chosen) return;
      attachGraphToQuestion(question, chosen);
      toast(`Attached "${chosen.title}"`, "ok");
      onChange?.(question);
      draw();
      return;
    }

    if (e.target.closest("#gp-clear")) {
      attachGraphToQuestion(question, null);
      toast("Graph removed from MCQ", "info");
      onChange?.(question);
      draw();
      return;
    }

    if (e.target.closest("#gp-refresh-preview")) {
      syncInputsToDraft();
      try {
        renderPreview(container, buildDraftGraphObject());
      } catch (err) {
        toast(err.message, "bad");
      }
      return;
    }

    if (e.target.closest("#gp-attach-new")) {
      syncInputsToDraft();
      try {
        let built = buildDraftGraphObject();
        if (built.saveToLib) {
          built = saveGraphToLibrary(built);
          library = loadGraphLibrary();
        }
        attachGraphToQuestion(question, built);
        toast("Graph attached to MCQ", "ok");
        onChange?.(question);
        mode = "library";
        draw();
      } catch (err) {
        toast(err.message, "bad");
      }
    }
  });

  draw();
}