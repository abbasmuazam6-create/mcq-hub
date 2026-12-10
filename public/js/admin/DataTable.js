// js/admin/DataTable.js
// One config-driven table for every admin entity.
// Usage:
//   const dt = new DataTable({ mount: "#host", config, rows, onRefresh });
//   dt.render();

import { $, esc, toast } from "../core/dom.js";

const DEFAULT_PAGE_SIZES = [15, 50, 100, 250, 500];

const TABLE_STYLES = `
  <style id="dtStyles">
    .dt, .dt * { box-sizing: border-box; }
    .dt .card { padding: .5rem .65rem; margin-bottom: .5rem; border-radius: 6px; box-shadow: none; }
    .dt .dt-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; min-width: 0; }
    .dt .dt-toolbar > * { min-width: 0; max-width: 100%; }
    .dt .dt-toolbar input[type="search"], .dt .dt-toolbar select, .dt .dt-footer select {
      font-size: .75rem; padding: .2rem .45rem; min-height: 26px; width: auto; margin: 0; border-radius: 5px;
    }
    .dt .btn { font-size: .72rem; padding: .2rem .55rem; min-height: 26px; line-height: 1.1; white-space: nowrap; border-radius: 5px; }
    .dt .dt-bulkbar { margin-top: .35rem; gap: .3rem; font-size: .72rem; }
    .dt .dt-scroll { max-height: calc(100vh - 250px); min-height: 160px; overflow: auto; position: relative; min-width: 0; border: 1px solid #e2e8f0; border-radius: 6px; }
    .dark .dt .dt-scroll { border-color: #263044; }
    .dt .dt-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: .75rem; }
    .dt .dt-table th, .dt .dt-table td { padding: .28rem .5rem !important; line-height: 1.3; vertical-align: middle; text-align: left; border-bottom: 1px solid #eef1f6; background: #fff; }
    .dark .dt .dt-table th, .dark .dt .dt-table td { border-bottom-color: #1c2538; background: #0f1524; }
    .dt .dt-table tbody tr:nth-child(even) td { background: #fafbfd; }
    .dark .dt .dt-table tbody tr:nth-child(even) td { background: #121a2b; }
    .dt .dt-table tbody tr:hover td { background: #eef2ff; }
    .dark .dt .dt-table tbody tr:hover td { background: #1a2440; }
    /* sticky header */
    .dt .dt-table thead th {
      position: sticky; top: 0; z-index: 3; background: #e9edf4; color: #334155;
      font-size: .68rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; white-space: nowrap;
      border-bottom: 1px solid #cbd5e1;
    }
    .dark .dt .dt-table thead th { background: #1b2438; color: #cbd5e1; border-bottom-color: #2f3b55; }
    .dt .dt-table thead th.sortable { cursor: pointer; user-select: none; }
    .dt .dt-table thead th.sortable:hover { background: #dde3ee; }
    .dark .dt .dt-table thead th.sortable:hover { background: #243050; }
    .dt .dt-table thead th .dt-arrow { display: inline-block; margin-left: .25rem; opacity: .3; font-size: .7rem; }
    .dt .dt-table thead th.sorted .dt-arrow { opacity: 1; color: #4f46e5; }
    .dark .dt .dt-table thead th.sorted .dt-arrow { color: #a5b4fc; }
    /* totals row: its own colour, always visible at the bottom of the list */
    .dt .dt-table tfoot td {
      position: sticky; bottom: 0; z-index: 3; background: #dbe4ff !important; color: #1e2a78;
      font-weight: 700; border-top: 1px solid #a5b4fc; border-bottom: 0; white-space: nowrap;
    }
    .dark .dt .dt-table tfoot td { background: #26306b !important; color: #e0e7ff; border-top-color: #4f5bd5; }
    .dt .dt-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem; margin-top: .35rem; min-width: 0; font-size: .72rem; }
    .dt .dt-footer-right { display: inline-flex; flex-wrap: wrap; align-items: center; gap: .45rem; min-width: 0; }
    .dt .badge { font-size: .65rem; padding: .08rem .35rem; }
    .dt .dt-empty { padding: 1rem; text-align: center; color: #64748b; font-size: .8rem; }
  </style>
`;


const NO_SORT = new Set(["actions", "_actions", "_act", ""]);
const NO_SUM = /(order|rank|level|version|year|phone|^id$|Id$)/;
const plain = (h) => String(h ?? "").replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();

function isSortable(c) {
  if (c.type === "checkbox" || !c.key || NO_SORT.has(c.key) || !c.label) return false;
  return true;
}

// The value used to sort a column: the raw field when it is simple, else the text the cell shows.
function sortVal(c, r, dt) {
  if (typeof c.sortBy === "function") return c.sortBy(r);
  const v = r[c.key];
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") return v.toLowerCase();
  if (v == null && c.render) {
    const t = plain(c.render(r, dt));
    const n = parseFloat(t.replace(/,/g, ""));
    return /^-?[\d,.]+\s*\S{0,4}$/.test(t) && Number.isFinite(n) ? n : t.toLowerCase();
  }
  if (Array.isArray(v)) return v.join(" ").toLowerCase();
  return String(v ?? "").toLowerCase();
}

function sumColumn(c, rows) {
  if (c.total === false || c.type === "checkbox" || !c.key || NO_SORT.has(c.key) || NO_SUM.test(c.key)) return null;
  if (c.total !== true && !rows.length) return null;
  let sum = 0, seen = 0;
  for (const r of rows) {
    const v = r[c.key];
    if (v == null || v === "") continue;
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    // timestamps are numbers too: do not add those up
    if (v > 1e11 && c.total !== true) return null;
    sum += v; seen++;
  }
  return seen ? sum : null;
}

function sanitizeSizes(list) {
  const arr = Array.isArray(list) ? list : DEFAULT_PAGE_SIZES;
  return [...new Set(arr.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0 && n !== 25))]
    .sort((a, b) => a - b);
}

export class DataTable {
  constructor({ mount, config, rows = [], onRefresh }) {
    this.mount = typeof mount === "string" ? $(mount) : mount;
    this.config = config || {};
    this.rows = Array.isArray(rows) ? rows : [];
    this.onRefresh = onRefresh;
    this.sel = new Set();
    this.sortKey = this.config.defaultSort || null;
    this.sortDir = this.config.defaultSortDir || "asc";
    this.filters = Object.fromEntries(
      (this.config.filters || []).map((f) => [f.key, f.default ?? "all"])
    );
    this.filter = this.filters[this.config.filters?.[0]?.key] ?? "all";
    this.search = "";
    this.page = 1;
    this.pageSizes = sanitizeSizes(this.config.pageSizes);
    if (!this.pageSizes.length) this.pageSizes = [...DEFAULT_PAGE_SIZES];
    const initialSize = Number(this.config.pageSize);
    this.pageSize = (Number.isFinite(initialSize) && initialSize > 0 && initialSize !== 25)
      ? initialSize
      : (this.pageSizes.includes(50) ? 50 : this.pageSizes[0]);
    this._refreshing = false;
    this._wire();
  }

  setConfig(config) {
    this.config = config || {};
    const nextFilters = {};
    for (const f of this.config.filters || []) {
      nextFilters[f.key] = this.filters[f.key] ?? f.default ?? "all";
    }
    this.filters = nextFilters;
    this.filter = this.filters[this.config.filters?.[0]?.key] ?? "all";

    if (this.config.pageSizes) {
      const cleaned = sanitizeSizes(this.config.pageSizes);
      if (cleaned.length) this.pageSizes = cleaned;
    }
    if (!this.pageSize || this.pageSize === 25) {
      const cfgSize = Number(this.config.pageSize);
      this.pageSize = (Number.isFinite(cfgSize) && cfgSize > 0 && cfgSize !== 25)
        ? cfgSize
        : (this.pageSizes.includes(50) ? 50 : this.pageSizes[0]);
    }
  }

  setRows(rows, { preserveState = true } = {}) {
    this.rows = Array.isArray(rows) ? rows : [];
    if (!preserveState) {
      this.sel.clear();
      this.page = 1;
    } else {
      const idKey = this.config.idKey || "id";
      const validIds = new Set(this.rows.map((r) => String(r[idKey])));
      for (const id of [...this.sel]) {
        if (!validIds.has(String(id))) this.sel.delete(id);
      }
      const totalPages = Math.max(1, Math.ceil(this._filtered().length / this.pageSize));
      if (this.page > totalPages) this.page = totalPages;
    }
    this.render();
  }

  _wire() {
    if (!this.mount) return;
    if (this.mount._dtWired) {
      this.mount._dt = this;
      return;
    }
    this.mount._dtWired = true;
    this.mount._dt = this;
    this.mount.addEventListener("click", (e) => {
      if (this.mount._dt) this.mount._dt._onClick(e);
    });
    this.mount.addEventListener("change", (e) => {
      if (this.mount._dt) this.mount._dt._onChange(e);
    });
    this.mount.addEventListener("input", (e) => {
      if (this.mount._dt) this.mount._dt._onInput(e);
    });
  }

  _uniqueFilters() {
    const seen = new Set();
    return (this.config.filters || []).filter((f) => {
      if (!f?.key || seen.has(f.key)) return false;
      seen.add(f.key);
      return true;
    });
  }

  _hasConfigRefreshAction() {
    return (this.config.headerActions || []).some((a) =>
      a.id === "refresh" || /refresh/i.test(a.label || "")
    );
  }

  _totalLabel() {
    const shown = this._filtered().length;
    const all = this.rows.length;
    return shown === all ? `${all} total` : `${shown} of ${all} total`;
  }

  _sizeOptions() {
    const base = sanitizeSizes(this.pageSizes);
    if (this.pageSize && this.pageSize !== 25 && !base.includes(this.pageSize)) {
      base.push(this.pageSize);
    }
    return base.sort((a, b) => a - b);
  }

  render() {
    if (!this.mount) return;
    this.mount._dt = this;

    const c = this.config;
    const compactClass = c.compact !== false ? "dt-compact" : "";
    const filters = this._uniqueFilters();
    const showBuiltInRefresh = Boolean(this.onRefresh && !this._hasConfigRefreshAction());
    const sizes = this._sizeOptions();

    this.mount.innerHTML = `
      ${TABLE_STYLES}
      <div class="dt ${compactClass}">
        <div class="card">
          <div class="dt-toolbar">
            <input type="search" placeholder="Search…" value="${esc(this.search)}" data-dt="search" style="min-width:180px">
            ${filters.map((f) => {
              const cur = this.filters[f.key] ?? f.default ?? "all";
              return `<select data-dt="filter" data-key="${esc(f.key)}">
                ${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(cur) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
              </select>`;
            }).join("")}
            ${c.headerActions ? c.headerActions.map((a) =>
              `<button type="button" class="btn ${a.kind || ""}" data-dt-act="${esc(a.id)}">${esc(a.label)}</button>`).join("") : ""}
            ${showBuiltInRefresh ? `<button type="button" class="btn ghost" data-dt="refresh" style="margin-left:auto" ${this._refreshing ? "disabled" : ""}>${this._refreshing ? "Refreshing…" : "↻ Refresh"}</button>` : ""}
          </div>
          <div class="dt-bulkbar ${this.sel.size ? "on" : ""}" data-dt="bulkbar">
            <small>${this.sel.size} selected</small>
            ${(c.bulkActions || []).map((b) =>
              `<button type="button" class="btn sm ${b.destructive ? "danger" : "ghost"}" data-dt-bulk="${esc(b.id)}">${esc(b.label)}</button>`).join("")}
            <button type="button" class="btn sm ghost" data-dt-bulk="__clear">Clear</button>
          </div>
        </div>
        <div class="card">
          <div class="tablewrap dt-scroll">${this._tableHTML()}</div>
          <div class="dt-footer">
            <span data-dt="total">${this._totalLabel()}</span>
            <div class="dt-footer-right">
              <label style="display:inline-flex;align-items:center;gap:.3rem;margin:0">
                <span class="muted">Per page</span>
                <select data-dt="pagesize">
                  ${sizes.map((n) => `<option value="${n}" ${Number(n) === Number(this.pageSize) ? "selected" : ""}>${n}</option>`).join("")}
                </select>
              </label>
              <span data-dt="pager">${this._pagerHTML()}</span>
            </div>
          </div>
        </div>
      </div>`;
  }

  _filtered() {
    const q = this.search.trim().toLowerCase();
    let rows = this.rows.slice();

    for (const f of this._uniqueFilters()) {
      const val = this.filters[f.key] ?? f.default ?? "all";
      if (f.predicate) {
        rows = rows.filter((r) => f.predicate(r, val, this));
      } else if (val !== "all" && val !== "") {
        rows = rows.filter((r) => String(r[f.key] ?? "") === String(val));
      }
    }

    if (q) {
      const keys = this.config.searchKeys || this.config.columns.filter((c) => c.searchable).map((c) => c.key);
      rows = rows.filter((r) =>
        keys.some((k) => {
          const v = r[k];
          return Array.isArray(v)
            ? v.join(" ").toLowerCase().includes(q)
            : String(v ?? "").toLowerCase().includes(q);
        })
      );
    }

    if (this.sortKey) {
      const col = (this.config.columns || []).find((c) => c.key === this.sortKey);
      if (col) {
        const dir = this.sortDir === "asc" ? 1 : -1;
        const keyed = rows.map((r) => [sortVal(col, r, this), r]);
        keyed.sort((x, y) => {
          const a = x[0], b = y[0];
          if (typeof a === "number" && typeof b === "number") return (a - b) * dir;
          if (typeof a === "number") return -1 * dir;
          if (typeof b === "number") return 1 * dir;
          return String(a).localeCompare(String(b), undefined, { numeric: true }) * dir;
        });
        rows = keyed.map((k) => k[1]);
      }
    }
    return rows;
  }

  _pagerHTML() {
    const total = this._filtered().length;
    const pages = Math.max(1, Math.ceil(total / this.pageSize));
    if (pages <= 1) return "";
    return `<span>
      <button type="button" class="btn sm ghost" data-dt-page="${this.page - 1}" ${this.page <= 1 ? "disabled" : ""}>‹</button>
      <span style="margin:0 .4rem">${this.page} / ${pages}</span>
      <button type="button" class="btn sm ghost" data-dt-page="${this.page + 1}" ${this.page >= pages ? "disabled" : ""}>›</button>
    </span>`;
  }

  _totalsRow(rows, cols) {
    let labelled = false;
    const cells = cols.map((c) => {
      if (c.type === "checkbox") return `<td></td>`;
      if (!labelled) {
        labelled = true;
        const n = rows.length, all = this.rows.length;
        return `<td>Total: ${n.toLocaleString()} row${n === 1 ? "" : "s"}${n !== all ? ` <span style="font-weight:500;opacity:.75">of ${all.toLocaleString()}</span>` : ""}</td>`;
      }
      const sum = sumColumn(c, rows);
      return `<td>${sum == null ? "" : sum.toLocaleString()}</td>`;
    });
    return `<tr>${cells.join("")}</tr>`;
  }

  _tableHTML() {
    const rows = this._filtered();
    const start = (this.page - 1) * this.pageSize;
    const page = rows.slice(start, start + this.pageSize);
    if (!page.length) return `<div class="dt-empty">Nothing matches.</div>`;

    const cols = this.config.columns;
    const idKey = this.config.idKey || "id";
    const allSel = page.length > 0 && page.every((r) => this.sel.has(r[idKey]));
    const head = cols.map((c) => {
      if (c.type === "checkbox") return `<th><input type="checkbox" data-dt="all" ${allSel ? "checked" : ""}></th>`;
      const sortable = isSortable(c) && c.key !== "qc";
      const on = sortable && this.sortKey === c.key;
      return `<th class="${sortable ? "sortable" : ""}${on ? " sorted" : ""}" data-dt-sort="${sortable ? c.key : ""}">${esc(c.label || "")}${sortable ? `<span class="dt-arrow">${on ? (this.sortDir === "asc" ? "▲" : "▼") : "↕"}</span>` : ""}</th>`;
    }).join("");

const body = page.map((r) => {
      const id = r[idKey];
      // Evaluate rowClass from config if provided
      const customRowClass = typeof this.config.rowClass === "function" ? this.config.rowClass(r) : "";
      
      return `<tr class="${customRowClass}">${cols.map((c) => {
        if (c.type === "checkbox")
          return `<td><input type="checkbox" data-dt="row" value="${esc(id)}" ${this.sel.has(id) ? "checked" : ""}></td>`;
        const raw = r[c.key];
        const html = c.render ? c.render(r, this) : esc(raw ?? "");
        return `<td class="${c.className || ""}">${html}</td>`;
      }).join("")}</tr>`;
    }).join("");
    
    return `<table class="dt-table">
      <thead><tr>${head}</tr></thead>
      <tbody>${body}</tbody>
      <tfoot>${this._totalsRow(rows, cols)}</tfoot>
    </table>`;
  }

  /* ============ events ============ */
  _onInput(e) {
    const input = e.target.closest('[data-dt="search"]');
    if (!input || !this.mount.contains(input)) return;
    this.search = input.value;
    this.page = 1;
    this._rerenderBody();
  }

  _onChange(e) {
    const t = e.target.closest("[data-dt]");
    if (!t || !this.mount.contains(t)) return;

    if (t.dataset.dt === "all") {
      const idKey = this.config.idKey || "id";
      const rows = this._pageRows();
      rows.forEach((r) => {
        const id = r[idKey];
        t.checked ? this.sel.add(id) : this.sel.delete(id);
      });
      this.render();
    } else if (t.dataset.dt === "row") {
      t.checked ? this.sel.add(t.value) : this.sel.delete(t.value);
      this.render();
    } else if (t.dataset.dt === "filter") {
      const key = t.dataset.key || this.config.filters?.[0]?.key;
      if (key) this.filters[key] = t.value;
      if (key === this.config.filters?.[0]?.key) this.filter = t.value;
      this.page = 1;
      this.render();
    } else if (t.dataset.dt === "pagesize") {
      const next = parseInt(t.value, 10);
      if (Number.isFinite(next) && next > 0 && next !== 25) {
        this.pageSize = next;
        if (this.config) this.config.pageSize = next;
        this.page = 1;
        this.render();
      }
    }
  }

  _pageRows() {
    const start = (this.page - 1) * this.pageSize;
    return this._filtered().slice(start, start + this.pageSize);
  }

  _rerenderBody() {
    const tableWrap = this.mount.querySelector(".tablewrap");
    if (tableWrap) tableWrap.innerHTML = this._tableHTML();
    const totalEl = this.mount.querySelector('[data-dt="total"]');
    if (totalEl) totalEl.textContent = this._totalLabel();
    const pagerEl = this.mount.querySelector('[data-dt="pager"]');
    if (pagerEl) pagerEl.innerHTML = this._pagerHTML();
  }

  async triggerRefresh() {
    if (!this.onRefresh || this._refreshing) return;
    this._refreshing = true;
    const btn = this.mount?.querySelector('[data-dt="refresh"]');
    if (btn) { btn.disabled = true; btn.textContent = "Refreshing…"; }
    try {
      await this.onRefresh();
    } finally {
      this._refreshing = false;
      const liveBtn = this.mount?.querySelector('[data-dt="refresh"]');
      if (liveBtn) { liveBtn.disabled = false; liveBtn.textContent = "↻ Refresh"; }
    }
  }

  async _onClick(e) {
    const t = e.target.closest("[data-dt], [data-dt-sort], [data-dt-page], [data-dt-act], [data-dt-bulk]");
    if (!t || !this.mount.contains(t)) return;

    if (t.dataset.dt === "refresh") {
      await this.triggerRefresh();
      return;
    }
    if (t.dataset.dtSort !== undefined) {
      const key = t.dataset.dtSort;
      if (!key) return;
      if (this.sortKey === key) this.sortDir = this.sortDir === "asc" ? "desc" : "asc";
      else { this.sortKey = key; this.sortDir = "asc"; }
      this.render();
      return;
    }
    if (t.dataset.dtPage !== undefined) {
      this.page = +t.dataset.dtPage;
      this.render();
      return;
    }
    if (t.dataset.dtAct !== undefined) {
      const action = (this.config.headerActions || []).find((a) => a.id === t.dataset.dtAct);
      if (action?.onClick) action.onClick(this);
      return;
    }
    if (t.dataset.dtBulk !== undefined) {
      if (t.dataset.dtBulk === "__clear") { this.sel.clear(); this.render(); return; }
      const action = (this.config.bulkActions || []).find((b) => b.id === t.dataset.dtBulk);
      if (!action) return;
      const ids = [...this.sel];
      if (!ids.length) return toast("Select rows first.", "warn");
      if (action.destructive && !confirm(`Confirm: ${action.label} — ${ids.length} item(s)?`)) return;
      try {
        await action.run(ids, this);
        this.sel.clear();
        if (this.onRefresh) await this.triggerRefresh();
      } catch (err) {
        console.error(err); toast(err.message, "bad");
      }
      return;
    }
  }
}
