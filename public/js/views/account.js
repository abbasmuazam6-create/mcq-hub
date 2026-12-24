// js/views/account.js — #/account : profile, password reset, sign out, delete account + data.
import { getFeedback, setFeedback, feedback } from "../core/feedback.js";
import {
  auth, db, collection, doc, getDocs, writeBatch, deleteDoc, updateDoc, query, where,
  sendPasswordResetEmail, reauthenticateWithCredential, EmailAuthProvider, deleteUser,
} from "../core/firebase.js";
import { esc, toast } from "../core/dom.js";
import { logout } from "../common.js";

const SUBS = ["bookmarks", "wrong", "stats", "seen", "attempts", "custom_mcqs", "study_blocks", "labs"];

async function wipe(refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
}

// Removes everything we store about this student, then the login itself.
async function deleteEverything(uid) {
  for (const s of SUBS) {
    const snap = await getDocs(collection(db, "users", uid, s));
    await wipe(snap.docs.map((d) => doc(db, "users", uid, s, d.id)));
  }
  for (const c of ["attempts", "attemptDetails"]) {
    const snap = await getDocs(query(collection(db, c), where("uid", "==", uid)));
    await wipe(snap.docs.map((d) => doc(db, c, d.id)));
  }
  await deleteDoc(doc(db, "leaderboard", uid)).catch(() => {});
  await deleteDoc(doc(db, "users", uid));
  await deleteUser(auth.currentUser);
}

export default async function () {
  const { user, profile } = window.__ctx;
  const role = profile.role || "student";
  const joined = profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : "—";

  const html = `
    <section class="bhead" style="--fg:#475569"><div class="bhead-ic">👤</div>
      <div class="bhead-t"><small>Your account</small><h1>${esc(profile.name || "Student")}</h1>
      <div class="bhead-pills"><span>${esc(user.email || "")}</span><span style="text-transform:capitalize">${esc(role)}</span><span>Joined ${esc(joined)}</span></div></div>
    </section>

    <div class="card">
      <h3>Profile</h3>
      <form id="acName" style="display:flex;gap:.5rem;align-items:flex-end;flex-wrap:wrap;max-width:28rem">
        <label style="flex:1;min-width:12rem">Display name
          <input name="name" value="${esc(profile.name || "")}" maxlength="60" required>
        </label>
        <button class="btn" type="submit">Save</button>
      </form>
      <p class="muted" style="margin:.5rem 0 0">This name is shown on the leaderboard.</p>
    </div>

    <div class="card">
      <h3>Password</h3>
      <p class="muted" style="margin-top:0">We will email a link to <b>${esc(user.email || "")}</b> so you can set a new password.</p>
      <button class="btn ghost" id="acReset" type="button">Send password reset email</button>
    </div>

    <div class="card" id="acFb">
      <h2 style="margin:0 0 .5rem;font-size:1.05rem">Sound, vibration and animation</h2>
      ${[["sound", "Sound effects"], ["vibration", "Vibration on phones"], ["animation", "Celebration animations"]].map(([k, l]) => `
        <label style="display:flex;align-items:center;gap:.6rem;min-height:40px"><input type="checkbox" data-fb="${k}" ${getFeedback()[k] ? "checked" : ""}> ${l}</label>`).join("")}
    </div>

    <div class="card">
      <h3>Session</h3>
      <button class="btn ghost" id="acOut" type="button">Sign out</button>
    </div>

    <div class="card" style="border-color:var(--bad)">
      <h3 style="color:var(--bad)">Delete my account</h3>
      <p class="muted" style="margin-top:0">This permanently removes your login, your progress, bookmarks, mistakes, quiz history and leaderboard entry. It cannot be undone.</p>
      <details>
        <summary class="btn danger" style="display:inline-flex;list-style:none;cursor:pointer">I want to delete my account</summary>
        <form id="acDel" style="margin-top:.7rem;max-width:26rem;display:grid;gap:.5rem">
          <label>Your password<input type="password" name="pw" autocomplete="current-password" required></label>
          <label>Type <b>DELETE</b> to confirm<input name="word" autocomplete="off" required></label>
          <button class="btn danger" type="submit">Delete everything</button>
        </form>
      </details>
    </div>`;

  return {
    html,
    mount(root) {
      root.querySelector("#acFb").addEventListener("change", (e) => {
        if (!e.target.dataset.fb) return;
        setFeedback({ [e.target.dataset.fb]: e.target.checked });
        feedback("correct");
      });
      root.querySelector("#acName").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = new FormData(e.target).get("name").toString().trim();
        if (!name) return;
        try {
          await updateDoc(doc(db, "users", user.uid), { name });
          profile.name = name;
          document.querySelector("#who").textContent = name;
          toast("Name updated", "ok");
        } catch (err) { toast(err.message, "bad"); }
      });

      root.querySelector("#acReset").onclick = async () => {
        try { await sendPasswordResetEmail(auth, user.email); toast("Reset email sent. Check your inbox.", "ok"); }
        catch (err) { toast(err.message, "bad"); }
      };
      root.querySelector("#acOut").onclick = logout;

      root.querySelector("#acDel").addEventListener("submit", async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        if (f.get("word").toString().trim() !== "DELETE") return toast("Type DELETE exactly to confirm.", "warn");
        const btn = e.target.querySelector("button");
        btn.disabled = true; btn.textContent = "Deleting…";
        try {
          await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(user.email, f.get("pw").toString()));
          await deleteEverything(user.uid);
          location.replace("index.html?deleted=1");
        } catch (err) {
          btn.disabled = false; btn.textContent = "Delete everything";
          toast(/wrong-password|invalid-credential/.test(err.code || err.message) ? "Wrong password." : err.message, "bad");
        }
      });
    },
  };
}
