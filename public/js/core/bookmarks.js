// js/core/bookmarks.js — bookmarks in the one format both apps understand.
//   users/{uid}/bookmarks/{questionId} = { question_id, is_bookmarked, syncedAt, at, ...snapshot }
// Removing a bookmark keeps a small record with is_bookmarked: false, so the phone learns about it.
import { db, doc, setDoc, serverTimestamp } from "./firebase.js";

export const isSaved = (data) => !!data && data.is_bookmarked !== false;

export function saveBookmark(uid, id, snapshot = {}) {
  return setDoc(doc(db, "users", uid, "bookmarks", id),
    { ...snapshot, question_id: id, is_bookmarked: true, at: Date.now(), syncedAt: serverTimestamp() });
}

export function removeBookmark(uid, id) {
  return setDoc(doc(db, "users", uid, "bookmarks", id),
    { question_id: id, is_bookmarked: false, at: Date.now(), syncedAt: serverTimestamp() });
}
