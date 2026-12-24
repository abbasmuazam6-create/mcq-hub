// js/admin/nodes/usage.js — what is still attached to a syllabus node.
// Used before deleting, so nothing is left behind without a chapter.
import { db, collection, query, where, getCountFromServer } from "../../core/firebase.js";

const KINDS = [["questions", "question"], ["materials", "note"], ["videos", "video"]];

// -> { total, text } e.g. { total: 3, text: "2 notes and 1 video" }. Throws if it cannot check.
export async function nodeUsage(nodeId) {
  const counts = await Promise.all(KINDS.map(([c]) =>
    getCountFromServer(query(collection(db, c), where("nodeId", "==", nodeId))).then((s) => s.data().count)));
  const parts = KINDS.map(([, label], i) => counts[i] && `${counts[i]} ${label}${counts[i] === 1 ? "" : "s"}`).filter(Boolean);
  return {
    total: counts.reduce((a, b) => a + b, 0),
    text: parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] || "",
  };
}
