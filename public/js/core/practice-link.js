// js/core/practice-link.js — where "practise now" should take this student.
import { getNode } from "./store.js";

export function practiceHref() {
  try {
    const last = JSON.parse(localStorage.getItem("sel") || "{}").lastTopic;
    if (last && getNode(last)) return `#/quiz?topic=${last}`;
    const exam = localStorage.getItem("examTrack");
    if (exam) return `#/quiz?exam=${exam}`;
  } catch { /* ignore */ }
  return "#/custom";
}
