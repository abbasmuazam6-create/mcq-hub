// js/views/inbox.js — Messages (#/inbox)
import { esc, fmtDate } from "../core/dom.js";
import { getSyllabus } from "../core/store.js";
import { getProgress } from "../core/progress.js";
import { getAnnouncements, personalMessages, seenIds, markAllSeen, refreshBadge } from "../core/messages.js";

const ICON = { info: "📢", content: "📚", exam: "🎓" };
const safeLink = (u) => (/^(https:\/\/|#\/)/.test(u || "") ? u : "");

function row(m, unread) {
  const href = safeLink(m.href || m.link);
  const inner = `<span class="td-ic" aria-hidden="true">${m.icon || ICON[m.kind] || "📢"}</span>
    <span class="td-b"><b>${esc(m.title)}${unread ? ` <span class="ib-new">New</span>` : ""}</b><span class="ib-body">${esc(m.body || "")}</span>
    ${m.personal && !m.id.startsWith("result:") ? "" : `<small class="muted">${fmtDate(m.at || m.publishedAt)}</small>`}</span>`;
  return `<li>${href ? `<a class="td-task" href="${esc(href)}" ${href.startsWith("https") ? 'target="_blank" rel="noopener"' : ""}>${inner}</a>` : `<div class="td-task">${inner}</div>`}</li>`;
}

export default async function () {
  await getSyllabus();
  const uid = window.__ctx.user.uid;
  const [news, progress] = await Promise.all([
    getAnnouncements({ force: true }).catch((e) => { console.warn("[inbox]", e.message); return null; }),
    getProgress(uid).catch(() => null),
  ]);
  const seen = seenIds(uid), mine = progress ? personalMessages({ ...progress, uid }) : [];
  const html = `
    <section class="bhead" style="--fg:#4338ca"><div class="bhead-ic">🔔</div><div class="bhead-t"><small>Topper Hub</small><h1>Messages</h1></div></section>
    ${mine.length ? `<div class="card"><h2 style="margin:0 0 .5rem;font-size:1.05rem">For you</h2><ul class="td-list">${mine.map((m) => row(m, false)).join("")}</ul></div>` : ""}
    <div class="card"><h2 style="margin:0 0 .5rem;font-size:1.05rem">Announcements</h2>
      ${news === null ? `<p class="muted">Announcements could not be loaded. Check your connection and open this page again.</p>`
        : news.length ? `<ul class="td-list">${news.map((m) => row(m, !seen.has(m.id))).join("")}</ul>`
        : `<p class="muted">No announcements yet.</p>`}</div>`;
  return { html, mount() { markAllSeen(uid, (news || []).map((r) => r.id)); refreshBadge(uid); } };
}
