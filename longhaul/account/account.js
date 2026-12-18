// TopHat account page: accounts.tophatinteractive.co in production (tools/build-accounts.sh puts this folder at the
// site root), longhaul/account/ on the dev server. Light on purpose: no game, no loading screen.
// It only ever opens through a one-time link, <account page>/<kind>-<code>:
//   c- confirm sign-up, r- reset password, e- confirm an email change (Supabase's token hash from the email),
//   m- Manage account from the game (a magic-link token from the account-handoff Edge Function: no email is sent), and
//   a- the older ten-minute database code (only works where the game and this page share a domain).
// Loading the page itself (or reloading it, or a used / expired link) asks you to sign in: your email and password,
// or Discord, every time. The code is taken out of the address bar as soon as it is read, so a reload always lands on
// the sign-in form.
import {
  signIn, discordSignIn, forgotPassword, signOut, signOutEverywhere, setPassword, reauthenticate, changeEmail,
  handleRedirect, loadProfile, getUser, setUsername, linkDiscord, deleteAccount, signedIn, profile, email as sessionEmail, ACCOUNT_URL, GAME_URL,
  redeemEmailLink, spendManageLink,
} from "../js/auth.js";

const app = document.getElementById("app"), barRight = document.getElementById("bar-right");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ICONS = {
  user: "M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM4.5 20a7.5 7.5 0 0 1 15 0",
  shield: "M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5c-4.3-1.3-7.5-4.9-7.5-9.5V6z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13",
  discord: "M7.5 6.5c3-1.3 6-1.3 9 0l2.3 9.5c-1.7 1.4-3.5 2.2-5.1 2.6l-.9-1.7M10.2 16.9l-.9 1.7c-1.6-.4-3.4-1.2-5.1-2.6L6.5 6.5M8 15.3c2.6 1.2 5.4 1.2 8 0M9.6 12.3h.01M14.4 12.3h.01",
  mail: "M3.5 6h17v12h-17zM3.8 6.4L12 13l8.2-6.6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  lock: "M6.5 11h11v9h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2",
  key: "M14.5 9.5a4 4 0 1 1-8 0a4 4 0 0 1 8 0zM13.5 12.5L20 19M17 16l2-2",
  arrow: "M5 12h14M13 6l6 6-6 6",
};
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const val = (id) => (document.getElementById(id)?.value || "").trim();
const raw = (id) => document.getElementById(id)?.value || "";

// view: loading | home | recover | one of NOTES
const S = { view: "loading", user: null, msgs: {}, reauth: false, confirmDelete: false, section: "profile", notice: null };
function say(key, text, kind = "info") {
  S.msgs[key] = { text, kind };
  const el = document.querySelector(`[data-msg="${key}"]`);
  if (el) { el.textContent = text; el.className = "note " + kind; }
}
const note = (key) => { const m = S.msgs[key] || {}; return `<p class="note ${m.kind || ""}" data-msg="${key}" role="status">${esc(m.text || "")}</p>`; };
function busy(key, on) { document.querySelectorAll(`[data-busy="${key}"]`).forEach((b) => { b.disabled = on; }); }
const field = (id, label, type, ac, extra = "") => `<label class="f" for="${id}">${label}<input id="${id}" type="${type}" autocomplete="${ac}" spellcheck="false" maxlength="200"${extra}></label>`;
const avatar = (p, size) => `<span class="ava ${size}">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="">` : esc((p.username || "?").slice(0, 1).toUpperCase())}</span>`;
const row = (title, desc, body, inline = false) => `<div class="row"><div class="k"><b>${title}</b>${desc ? `<span>${desc}</span>` : ""}</div><div class="v${inline ? " inline" : ""}">${body}</div></div>`;

// ── The account (signed in through a valid link) ──
const SECTIONS = [["profile", "Profile", "user"], ["security", "Sign-in & security", "shield"], ["connections", "Connections", "link"], ["data", "Data & privacy", "trash"]];
function homeView() {
  const p = profile() || {}, u = S.user || { email: sessionEmail() };
  const ids = u.identities || [];
  // (from the profile when the sign-in methods couldn't be fetched)
  const hasEmail = ids.length ? ids.some((i) => i.provider === "email") : p.provider === "email";
  const discord = ids.find((i) => i.provider === "discord") || (!ids.length && p.discord ? { name: p.discord_username || "Discord" } : null);
  const joined = p.created_at ? new Date(p.created_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "";
  const side = `<nav class="side" aria-label="Account sections">
      <div class="game"><img src="../assets/branding/long-haul-logo.png" alt="Long Haul" width="2172" height="724"><small>Your account for<br>Long Haul: The Way Back</small></div>
      ${SECTIONS.map(([id, label, ic]) => `<a href="#${id}" data-act="section" data-arg="${id}" class="${S.section === id ? "on" : ""}">${icon(ic)}${label}</a>`).join("")}
    </nav>`;
  const pwRows = S.reauth
    ? `${field("pwcode", "Verification code (sent to your email)", "text", "one-time-code", ' inputmode="numeric" maxlength="10"')}
       <div class="actions"><button class="btn primary" data-act="pass" data-busy="pass" data-primary>Confirm</button><button class="btn link" data-act="resendcode">Send a new code</button></div>`
    : `<div class="actions"><button class="btn primary" data-act="pass" data-busy="pass" data-primary>${hasEmail ? "Update password" : "Set password"}</button></div>`;
  return `<div class="shell">${side}<main>
    <h1>Account settings</h1><p class="lede">Manage how you sign in to TopHat Interactive and how you appear in Long Haul.</p>

    <section class="group" id="profile"><h2>Profile</h2><p>Shown on leaderboards and to other drivers in convoys.</p>
      <div class="box">
        <div class="profile">${avatar(p, "lg")}<div><b>${esc(p.username || "")}</b><span>${joined ? `Member since ${esc(joined)}` : ""}</span>
          <div class="tags">${p.role && p.role !== "player" ? `<span class="tag gold">${esc(p.role[0].toUpperCase() + p.role.slice(1))}</span>` : ""}${discord ? `<span class="tag">${icon("discord")}Discord</span>` : ""}${hasEmail ? `<span class="tag">${icon("mail")}Email</span>` : ""}</div></div></div>
        <div class="row" data-form><div class="k"><b>Username</b><span>${p.needs_username ? "Your username was generated when you signed up. Your first change is free." : "3–20 letters, numbers or underscores. You can change it once every 30 days."}</span></div>
          <div class="v">${field("nm", "New username", "text", "username", ` maxlength="20" value="${esc(p.username || "")}"`)}
            <div class="actions"><button class="btn primary" data-act="name" data-busy="name" data-primary>Save</button></div>${note("name")}</div></div>
      </div></section>

    <section class="group" id="security"><h2>Sign-in & security</h2><p>Your email address and password, and where you're signed in.</p>
      <div class="box">
        <div class="row" data-form><div class="k"><b>Email address</b><span>Currently <span style="display:inline;color:var(--text)">${esc(u.email || "not set")}</span>.${u.newEmail ? ` Waiting for you to confirm ${esc(u.newEmail)}.` : ""} We'll send a confirmation link to the new address.</span></div>
          <div class="v">${field("em", "New email address", "email", "email")}
            <div class="actions"><button class="btn primary" data-act="email" data-busy="email" data-primary>Change email</button></div>${note("email")}</div></div>
        <div class="row" data-form><div class="k"><b>Password</b><span>${hasEmail ? "Use at least 8 characters. You'll stay signed in on this device." : "Add a password so you can also sign in with your email address."}</span></div>
          <div class="v"><div class="two">${field("pw", "New password", "password", "new-password")}${field("pw2", "Confirm password", "password", "new-password")}</div>${pwRows}${note("pass")}</div></div>
        ${row("Sessions", "Sign out here, or on every device where this account is signed in.", `<button class="btn secondary" data-act="signout">Sign out</button><button class="btn secondary" data-act="signoutall">Sign out everywhere</button>`, true)}
      </div></section>

    <section class="group" id="connections"><h2>Connections</h2><p>Accounts you can use to sign in.</p>
      <div class="box">
        ${row(`<span style="display:flex;align-items:center;gap:8px">${icon("mail")}Email and password</span>`, hasEmail ? esc(u.email || "") : "Not set up", hasEmail ? `<span class="status">${icon("check")}Connected</span>` : `<span class="status off">Set a password above</span>`, true)}
        <div class="row"><div class="k"><b style="display:flex;align-items:center;gap:8px">${icon("discord")}Discord</b><span>${discord ? esc(discord.name || "") : "Sign in with your Discord account."}</span></div>
          <div class="v inline">${discord ? `<span class="status">${icon("check")}Connected</span>` : `<button class="btn discord" data-act="linkdiscord" data-busy="link">${icon("discord")}Connect</button>`}${note("link")}</div></div>
      </div></section>

    <section class="group" id="data"><h2>Data & privacy</h2><p>Permanently remove your account.</p>
      <div class="box danger-zone"><div class="row" data-form><div class="k"><b>Delete account</b><span>Deletes your TopHat account and your Long Haul career, achievements and cloud save. This can't be undone.</span></div>
        <div class="v">${S.confirmDelete
          ? `${field("del", `Type <b style="color:var(--text)">${esc(p.username || "")}</b> to confirm`, "text", "off")}<div class="actions"><button class="btn danger solid" data-act="delete" data-busy="delete" data-primary>Delete account</button><button class="btn secondary" data-act="canceldelete">Cancel</button></div>`
          : `<div class="actions"><button class="btn danger" data-act="askdelete">Delete account…</button></div>`}${note("delete")}</div></div></div></section>
  </main></div>`;
}

// ── Single-panel screens ──
function panel(markKind, markIcon, title, text, body = "", foot = "") {
  return `<div class="solo"><div class="panel"><div class="mark ${markKind}">${icon(markIcon)}</div><h1>${title}</h1><p>${text}</p>${body}${foot ? `<div class="foot">${foot}</div>` : ""}</div></div>`;
}
const toGame = `<a class="btn primary" href="${GAME_URL}">Go to Long Haul ${icon("arrow")}</a>`;
const howToOpen = "To manage your account, open Long Haul and choose <b>Account → Manage account</b>.";
const NOTES = {
  expired: () => panel("warn", "clock", "This link has expired", "Links from emails work once and only for a short time. Ask for a new email from Long Haul, or sign in to your account here.",
    `<a class="btn primary" href="${ACCOUNT_URL}" data-act="login">Sign in</a>`),
  forgotsent: () => panel("ok", "mail", "Check your email", "If there's an account for that address, we've sent a link to reset your password. It works once and runs out after an hour.",
    `<a class="btn secondary" href="${ACCOUNT_URL}" data-act="login">Back to sign in</a>`),
  offline: () => panel("warn", "clock", "We can't reach our servers", "Check your connection, then open the link again.", ""),
  confirmed: () => panel("ok", "check", "Email confirmed", "Your TopHat account is ready, and you're signed in on this browser.", toGame),
  emailchanged: () => panel("ok", "check", "Email address updated", "From now on, sign in with your new email address.", toGame),
  emailhalf: () => panel("", "mail", "One more step", "We confirmed one of your addresses. Open the link we sent to the other address to finish changing your email.", ""),
  passwordchanged: () => panel("ok", "check", "Password updated", "Use your new password the next time you sign in.", toGame),
  signedoutdone: () => panel("", "lock", "You're signed out", "You've been signed out of TopHat Interactive on this browser.", toGame),
  deleted: () => panel("ok", "check", "Account deleted", "Your account and everything on it have been permanently deleted.", toGame),
};
// Sign in to see the account. Always asks, even if the game is signed in on this browser.
function loginView() {
  const forgot = S.loginMode === "forgot";
  const body = forgot
    ? `<div class="fields" data-form>${field("li-email", "Email address", "email", "email", " autofocus")}</div>
       <button class="btn primary" style="width:100%;height:40px" data-act="forgot" data-busy="login" data-primary>Send reset link</button>${note("login").replace('class="note', 'style="margin-top:12px" class="note')}
       <p style="margin:16px 0 0;text-align:center"><button class="btn link" data-act="loginmode" data-arg="">Back to sign in</button></p>`
    : `<div class="fields" data-form>${field("li-email", "Email address", "email", "email", " autofocus")}${field("li-pass", "Password", "password", "current-password")}</div>
       <div style="display:flex;justify-content:flex-end;margin:-6px 0 16px"><button class="btn link" data-act="loginmode" data-arg="forgot">Forgot password?</button></div>
       <button class="btn primary" style="width:100%;height:40px" data-act="login" data-busy="login" data-primary>Sign in</button>${note("login").replace('class="note', 'style="margin-top:12px" class="note')}
       <div style="display:flex;align-items:center;gap:12px;margin:18px 0;color:var(--faint);font-size:12px"><span style="flex:1;height:1px;background:var(--line)"></span>or<span style="flex:1;height:1px;background:var(--line)"></span></div>
       <button class="btn discord" style="width:100%;height:40px" data-act="logindiscord" data-busy="login">${icon("discord")}Continue with Discord</button>`;
  return panel("", "lock", forgot ? "Reset your password" : "Sign in to your account",
    forgot ? "Enter the email address on your account and we'll send you a link to choose a new password." : "Sign in with your TopHat account to manage your settings.",
    body, forgot ? "" : `New to Long Haul? Create your account in the game. <a href="${GAME_URL}" style="color:var(--text)">Open Long Haul</a>`);
}

function recoverView() {
  return panel("", "shield", "Set a new password", "Choose a new password for your TopHat account. Use at least 8 characters.",
    `<div class="fields" data-form>${field("rc-pass", "New password", "password", "new-password", " autofocus")}${field("rc-pass2", "Confirm password", "password", "new-password")}</div>
     <button class="btn primary" style="width:100%;height:40px" data-act="recover" data-busy="recover" data-primary>Update password</button>${note("recover").replace('class="note', 'style="margin-top:12px" class="note')}`);
}

function render() {
  if (S.view === "loading") return;
  const p = profile();
  barRight.innerHTML = S.view === "home" && p ? `<span class="who-mini">${avatar(p, "sm")}<span>${esc(p.username)}</span></span>` : `<a href="${GAME_URL}" style="text-decoration:none">Long Haul</a>`;
  app.innerHTML = S.view === "home" ? homeView() : S.view === "recover" ? recoverView() : S.view === "login" ? loginView() : (NOTES[S.view] || loginView)();
  if (S.notice) { const n = S.notice; S.notice = null; say(n.key, n.text, n.kind); }
  const af = app.querySelector("[autofocus]"); if (af) af.focus();
}
const go = (view) => { S.view = view; S.msgs = {}; render(); };

async function toHome() {
  S.user = await getUser();
  await loadProfile();
  go("home");
  if (profile()?.banned) say("name", `This account is suspended${profile().ban_reason ? `: ${profile().ban_reason}` : "."}`, "bad");
}

// ── Actions ──
const ACTIONS = {
  login(arg) {
    if (S.view !== "login") { S.loginMode = ""; return go("login"); }
    return ACTIONS.dologin();
  },
  async dologin() {
    const e = val("li-email"), p = raw("li-pass");
    if (!e || !p) return say("login", "Enter your email address and password.", "bad");
    busy("login", true); const r = await signIn(e, p); busy("login", false);
    if (r.error) return say("login", r.error === "offline" ? "We can't reach our servers. Check your connection." : r.error, "bad");
    toHome();
  },
  loginmode(arg) { S.loginMode = arg || ""; go("login"); },
  logindiscord() { busy("login", true); discordSignIn(ACCOUNT_URL); },
  async forgot() {
    const e = val("li-email");
    if (!/^\S+@\S+\.\S+$/.test(e)) return say("login", "Enter a valid email address.", "bad");
    busy("login", true); const r = await forgotPassword(e); busy("login", false);
    if (r.error) return say("login", r.error, "bad");
    S.loginMode = ""; go("forgotsent");
  },
  section(id) {
    S.section = id; document.querySelectorAll("nav.side a").forEach((a) => a.classList.toggle("on", a.dataset.arg === id));
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  },
  async recover() {
    const p = raw("rc-pass"), p2 = raw("rc-pass2");
    if (p.length < 8) return say("recover", "Use at least 8 characters.", "bad");
    if (p !== p2) return say("recover", "The passwords don't match.", "bad");
    busy("recover", true); const r = await setPassword(p); busy("recover", false);
    if (r.error) return say("recover", r.error, "bad");
    go("passwordchanged");
  },
  async name() {
    const n = val("nm");
    busy("name", true); const r = await setUsername(n); busy("name", false);
    const text = { ok: `Your username is now ${n}.`, invalid: "Use 3–20 letters, numbers or underscores.", taken: `${n} is already taken.`,
      wait: "You can change your username once every 30 days.", offline: "We can't reach our servers right now." }[r] || "That didn't work. Try again.";
    if (r === "ok") { S.notice = { key: "name", text, kind: "good" }; render(); } else say("name", text, "bad");
  },
  async email() {
    const e = val("em");
    if (!/^\S+@\S+\.\S+$/.test(e)) return say("email", "Enter a valid email address.", "bad");
    busy("email", true); const r = await changeEmail(e); busy("email", false);
    if (r.error) return say("email", r.error, "bad");
    S.user = await getUser();
    S.notice = { key: "email", text: `We sent a confirmation link to ${e}. The change takes effect once you open it.`, kind: "good" }; render();
  },
  async pass() {
    const p = raw("pw"), p2 = raw("pw2"), code = val("pwcode");
    if (p.length < 8) return say("pass", "Use at least 8 characters.", "bad");
    if (p !== p2) return say("pass", "The passwords don't match.", "bad");
    busy("pass", true); const r = await setPassword(p, S.reauth ? code : undefined); busy("pass", false);
    if (r.reauth) {
      const a = await reauthenticate();
      S.reauth = true; S.notice = { key: "pass", text: a.error || "For your security, we emailed you a verification code.", kind: a.error ? "bad" : "info" };
      render(); document.getElementById("pw").value = p; document.getElementById("pw2").value = p2; document.getElementById("pwcode")?.focus();
      return;
    }
    if (r.error) return say("pass", r.error, "bad");
    S.reauth = false; S.user = await getUser(); S.notice = { key: "pass", text: "Your password has been updated.", kind: "good" }; render();
  },
  async resendcode() { const a = await reauthenticate(); say("pass", a.error || "We sent you a new code.", a.error ? "bad" : "info"); },
  async linkdiscord() { busy("link", true); const r = await linkDiscord(); busy("link", false); if (r.error) say("link", r.error, "bad"); },
  async signout() { await signOut(); S.loginMode = ""; go("login"); say("login", "You're signed out.", "good"); },
  async signoutall() { await signOutEverywhere(); S.loginMode = ""; go("login"); say("login", "You're signed out on every device.", "good"); },
  askdelete() { S.confirmDelete = true; render(); document.getElementById("del")?.focus(); },
  canceldelete() { S.confirmDelete = false; render(); },
  async delete() {
    const p = profile() || {};
    if (val("del") !== p.username) return say("delete", `Type ${p.username} exactly to confirm.`, "bad");
    busy("delete", true); const ok = await deleteAccount(); busy("delete", false);
    if (!ok) return say("delete", "We couldn't delete your account right now. Try again later.", "bad");
    S.confirmDelete = false; go("deleted");
  },
};
app.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b || b.disabled) return;
  if (b.tagName === "A") ev.preventDefault();
  const f = ACTIONS[b.dataset.act];
  if (f) f(b.dataset.arg);
});
// Enter submits the form the field belongs to
app.addEventListener("keydown", (ev) => {
  if (ev.key !== "Enter" || ev.target.tagName !== "INPUT") return;
  const form = ev.target.closest("[data-form]") || ev.target.closest(".panel");
  const btn = form && (form.querySelector("[data-primary]") || form.parentElement?.querySelector("[data-primary]"));
  if (btn && !btn.disabled) { ev.preventDefault(); btn.click(); }
});
// Keep the side menu in step with scrolling
addEventListener("scroll", () => {
  if (S.view !== "home") return;
  let cur = SECTIONS[0][0];
  for (const [id] of SECTIONS) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < 140) cur = id; }
  if (cur !== S.section) { S.section = cur; document.querySelectorAll("nav.side a").forEach((a) => a.classList.toggle("on", a.dataset.arg === cur)); }
}, { passive: true });

// ── Start: read the one-time link, take it out of the address bar, then open what it is for ──
function linkCode() {
  // /<kind>-<code> on accounts.tophatinteractive.co, /longhaul/account/<kind>-<code> on the dev server
  // (or, from a host's 404 fallback, remembered in sessionStorage / ?k=)
  let seg = decodeURIComponent(location.pathname.replace(/^.*\/account(\/|$)/, "/").replace(/^\/+|\/+$/g, "").replace(/^index\.html$/, ""));
  if (!seg) { try { seg = sessionStorage.getItem("lh-account-link") || ""; sessionStorage.removeItem("lh-account-link"); } catch (e) {} }
  if (!seg) seg = new URLSearchParams(location.search).get("k") || "";
  const m = /^([acremi])-([A-Za-z0-9_-]{8,200})$/.exec(seg);
  return m ? { kind: m[1], code: m[2] } : seg ? { kind: "?", code: "" } : null;
}
(async () => {
  const link = linkCode();
  const back = await handleRedirect().catch(() => ({}));     // tokens in the hash after connecting Discord
  history.replaceState(null, "", ACCOUNT_URL);              // the code is spent: never leave it in the address bar
  if (!link) {
    // Back from "Continue with Discord" on this page: that was a fresh sign-in, so open the account
    if (back.signedIn && signedIn()) return toHome();
    if (back.error) { go("login"); return say("login", back.error, "bad"); }
    return go("login");
  }
  if (link.kind === "?") return go("expired");
  if (link.kind === "a") {
    if (!signedIn()) { go("login"); return say("login", "Sign in to open your account.", "info"); }
    if (!(await spendManageLink(link.code))) return go("expired");
    await toHome();
    if (back.error) say("link", back.error, "bad");
    else if (back.signedIn) say("link", "Discord is now connected.", "good");
    return;
  }
  const r = await redeemEmailLink(link.kind, link.code);
  if (r.error) return go(r.error === "offline" ? "offline" : "expired");
  if (link.kind === "m") {                                  // Manage account from the game (or back from connecting Discord)
    await toHome();
    if (back.error) say("link", back.error, "bad");
    else if (back.signedIn) say("link", "Discord is now connected.", "good");
    return;
  }
  if (link.kind === "r") return go("recover");
  if (link.kind === "e") return go(r.pending ? "emailhalf" : "emailchanged");
  go("confirmed");
})();
