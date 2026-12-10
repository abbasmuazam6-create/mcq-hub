// js/admin/importplan.js
// Pure logic for the "smart import" (no Firebase, no DOM) so it can be tested on its own.
//
//   readSheets(workbookRows)  -> raw rows with chapter/topic/question fields
//   buildPlan({...})          -> decides, for every row: add / skip (duplicate) / fix
//                                and which chapters + topics must be created.

export const LETTERS = "ABCDE";

/* ---------- text helpers ---------- */
export const norm = (s) =>
  String(s ?? "").toLowerCase().replace(/\s+/g, " ").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();

export function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// 1 = identical, 0 = nothing in common
export const nameSimilarity = (a, b) => {
  const x = norm(a), y = norm(b);
  if (!x || !y) return 0;
  return 1 - lev(x, y) / Math.max(x.length, y.length);
};

const words = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 1 || /\d/.test(w)));
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}
const longestWord = (set) => { let best = ""; for (const w of set) if (w.length > best.length) best = w; return best; };

/* ---------- reading one spreadsheet row ---------- */
const GENERIC_SHEET = /^(sheet\s*\d*|questions?|mcqs?|data|template)$/i;

export function parseRow(raw, sheetName = "") {
  const r = {};
  for (const [k, v] of Object.entries(raw)) r[String(k).toLowerCase().replace(/[^a-z0-9]/g, "")] = String(v ?? "").trim();
  const has = (...ks) => ks.some((k) => k in r);
  const pick = (...ks) => { for (const k of ks) if (r[k]) return r[k]; return ""; };

  const hasChapterCol = has("chapter", "chaptername", "unit");
  let chapter = pick("chapter", "chaptername", "unit");
  if (!hasChapterCol && sheetName && !GENERIC_SHEET.test(sheetName.trim())) chapter = sheetName.trim();
  const topic = pick("topic", "topicname", "subtopic");

  const text = pick("question", "questiontext", "text", "q");
  const raws = [
    pick("a", "optiona", "option1", "1"), pick("b", "optionb", "option2", "2"),
    pick("c", "optionc", "option3", "3"), pick("d", "optiond", "option4", "4"),
    pick("e", "optione", "option5", "5"),
  ];
  const last = raws.map(Boolean).lastIndexOf(true);
  const options = raws.slice(0, last + 1);
  const problems = [];
  if (!text) problems.push("The question is empty.");
  if (options.length < 2) problems.push("Needs at least 2 options (A and B).");
  else if (options.some((o) => !o)) problems.push("An option in the middle is empty (for example C is empty but D is filled).");

  let correct = -1;
  let c = pick("answer", "correct", "ans", "correctanswer", "correctoption", "rightanswer");
  if (!c) problems.push("The Answer column is empty.");
  else {
    const m = c.match(/^(?:option\s*)?\(?([a-e])\)?[.):]?$/i);
    if (m) correct = LETTERS.indexOf(m[1].toUpperCase());
    else if (/^[1-5]$/.test(c)) correct = +c - 1;
    else correct = options.findIndex((o) => o.toLowerCase() === c.toLowerCase());
    if (correct < 0 || correct >= options.length) {
      problems.push(`Answer "${c}" is not one of the options. Write A, B, C, D or E.`);
      correct = -1;
    }
  }
  let difficulty = pick("difficulty", "level").toLowerCase();
  if (!["easy", "medium", "hard"].includes(difficulty)) difficulty = "medium";

  return {
    chapter, topic, text, options, correct, answerRaw: c,
    explanation: pick("explanation", "explain", "reason"), difficulty, problems,
  };
}

// sheets: [{ name, rows: [objects] }]  (a sheet without a question column is ignored)
export function readSheets(sheets) {
  const out = [];
  let lastChapter = "";
  for (const sh of sheets) {
    const rows = sh.rows || [];
    if (!rows.length) continue;
    const keys = Object.keys(rows[0]).map((k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (!keys.some((k) => ["question", "questiontext", "text", "q"].includes(k))) continue;
    lastChapter = "";
    rows.forEach((raw, i) => {
      const p = parseRow(raw, sh.name);
      if (!p.text && !p.options.length && !p.chapter && !p.topic && !p.answerRaw) return;   // blank line
      // Merged / blank chapter cells: keep using the chapter above.
      if (p.chapter) lastChapter = p.chapter; else if (lastChapter) p.chapter = lastChapter;
      out.push({ ...p, sheet: sh.name, n: i + 2 });
    });
  }
  return out;
}

/* ---------- the plan ---------- */
// nodes: { kidsOf(id) -> [{id,name,level,...}], getNode(id) }
// bank:  [{ id, text, nodeId, correctText }]  questions already in this subject
// overrides: Map<"c|key" | "t|chkey|key", "new"> — staff chose "create new" instead of "use existing"
// allowNear: Set<rowNumberKey> — staff approved a possible duplicate
export function buildPlan({ rows, subject, nodes, bank = [], overrides = new Map(), allowNear = new Set() }) {
  const pathName = (id) => {
    const out = []; let n = nodes.getNode(id);
    while (n && n.level !== "subject" && n.level !== "class" && n.level !== "board") { out.unshift(n.name); n = nodes.getNode(n.parentId); }
    return out.join(" › ");
  };

  // index of the existing bank
  const bankByKey = new Map();
  const byWord = new Map();
  for (const q of bank) {
    const key = norm(q.text);
    if (!key) continue;
    if (!bankByKey.has(key)) bankByKey.set(key, q);
    const ws = words(q.text);
    const lw = longestWord(ws);
    if (lw) { if (!byWord.has(lw)) byWord.set(lw, []); byWord.get(lw).push({ q, ws }); }
  }

  // node resolution -------------------------------------------------
  const created = new Map();   // key -> virtual node
  const maybes = new Map();    // key -> { level, name, parentName, suggest, usingExisting }
  const existingKids = (parentId) => (parentId ? nodes.kidsOf(parentId) : []);

  function resolve(level, name, parent) {   // parent: real or virtual node
    const key = norm(name);
    const ckey = `${level[0]}|${parent.id}|${key}`;
    const real = parent.virtual ? [] : existingKids(parent.id).filter((k) => k.level === level);
    const exact = real.find((k) => norm(k.name) === key);
    if (exact) return exact;
    if (created.has(ckey)) return created.get(ckey);

    // Looks almost the same as something that already exists (or was just created)?
    const pool = [...real, ...[...created.values()].filter((v) => v.level === level && v.parent === parent)];
    let best = null, score = 0;
    for (const k of pool) { const s = nameSimilarity(k.name, name); if (s > score) { score = s; best = k; } }
    if (best && score >= 0.8 && key.length >= 4) {
      const ovKey = ckey;
      if (overrides.get(ovKey) !== "new") {
        maybes.set(ovKey, { key: ovKey, level, name, parentName: parent.name, suggest: best, usingExisting: true });
        return best;
      }
      maybes.set(ovKey, { key: ovKey, level, name, parentName: parent.name, suggest: best, usingExisting: false });
    }
    const v = { id: `new:${ckey}`, virtual: true, level, name: name.replace(/\s+/g, " ").trim(), parent, parentId: parent.id };
    created.set(ckey, v);
    return v;
  }

  // rows ------------------------------------------------------------
  const seenInFile = new Map();
  const result = rows.map((r) => {
    const row = { ...r, status: "ok", message: "", node: null, nodeLabel: "" };
    if (r.problems.length) { row.status = "fix"; row.message = r.problems.join(" "); return row; }
    if (!r.chapter) {
      row.status = "fix";
      row.message = "The Chapter name is empty. Write the chapter in the Chapter column.";
      return row;
    }

    const key = norm(r.text);
    const inBank = bankByKey.get(key);
    if (inBank) {
      row.status = "dup";
      row.message = `Already in the question bank${inBank.nodeId ? ` (${pathName(inBank.nodeId) || "same subject"})` : ""}.`;
      return row;
    }
    const inFile = seenInFile.get(key);
    if (inFile) {
      row.status = "dup";
      row.message = `Same question appears earlier in this file (row ${inFile}).`;
      return row;
    }
    seenInFile.set(key, r.n);

    // very similar wording?
    const ws = words(r.text);
    const lw = longestWord(ws);
    for (const c of (byWord.get(lw) || [])) {
      if (ws.size >= 4 && c.ws.size >= 4 && jaccard(ws, c.ws) >= 0.8) {
        row.near = { text: c.q.text, where: pathName(c.q.nodeId) };
        row.status = allowNear.has(r.n) ? "ok" : "near";
        row.message = `Looks almost the same as an existing question: “${c.q.text.slice(0, 90)}${c.q.text.length > 90 ? "…" : ""}”${row.near.where ? ` (${row.near.where})` : ""}.`;
        break;
      }
    }

    if (row.status !== "ok") return row;   // skipped rows must not create chapters/topics

    const ch = resolve("chapter", r.chapter, subject);
    const tp = r.topic ? resolve("topic", r.topic, ch) : null;
    row.node = tp || ch;
    row.nodeLabel = tp ? `${ch.name} › ${tp.name}` : ch.name;
    return row;
  });

  const newNodes = [...created.values()];
  const count = (s) => result.filter((r) => r.status === s).length;
  return {
    rows: result,
    newChapters: newNodes.filter((n) => n.level === "chapter"),
    newTopics: newNodes.filter((n) => n.level === "topic"),
    maybes: [...maybes.values()],
    counts: { ok: count("ok"), dup: count("dup"), near: count("near"), fix: count("fix"), total: result.length },
  };
}
