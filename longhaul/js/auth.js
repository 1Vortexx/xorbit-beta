// Long Haul – player accounts. Sign-in is Supabase Auth over plain REST (email and password, or Discord through
// Supabase's OAuth), and the profile comes from supabase/longhaul-accounts.sql (longhaul_me and friends). A session
// is kept in this browser and refreshed before it runs out; a player who has signed in before can keep playing
// offline with their cached profile, but a first sign-in needs the network.
// The Long Haul accounts project (convoy sync and voice still use the X-ORBIT project: js/net/realtime.js, voice.js)
export const SUPABASE_URL = "https://ygszqdvsbeywztbgynsp.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_DywwJctAsnOiAYDvSWmiNA_CWXoq57V";   // publishable key: public by design

const STORE = "longhaul-auth";
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
try { localStorage.removeItem("longhaul-account"); } catch (e) {}       // the old X-ORBIT sign-in choice

// session: { access_token, refresh_token, expires_at (ms), user: { id, email }, profile }
let session = read(STORE);
const listeners = new Set();
const save = () => write(STORE, session);
// Called when another tab (the account page) signs in or out; this tab's own changes don't call it
export const onAuthChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
// Signed in or out in another tab (the account page): pick it up here too
if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (e.key !== STORE) return;
  session = read(STORE);
  for (const f of listeners) try { f(); } catch (err) {}
});

// Where Supabase sends the player back to after Discord sign-in: this page, without its hash
const here = () => location.origin + location.pathname + location.search;
// The TopHat account page lives on its own domain, accounts.tophatinteractive.co (built from longhaul/account/ by
// tools/build-accounts.sh). Email links land there, so nobody waits for the game to load to confirm an email or reset
// a password. Testing on this computer keeps everything on the dev server: longhaul/account/ beside the game.
const LOCAL = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
export const ACCOUNT_URL = LOCAL ? new URL("../account/", import.meta.url).href : "https://accounts.tophatinteractive.co/";
export const GAME_URL = LOCAL ? new URL("../", import.meta.url).href : "https://longhaul.tophatinteractive.co/";

export function profile() { return session?.profile || null; }
export function email() { return session?.user?.email || null; }
// The player's name, or null when signed out or banned (the game asks for an account before the menu)
export function identity() { const p = session?.profile; return p && p.username && !p.banned ? p.username : null; }
export function signedIn() { return !!(session && session.refresh_token); }

async function gotrue(path, { method = "POST", body, token } = {}) {
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method, headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) { return { error: "offline" }; }
  let j = null;
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) return { error: friendly(j, r.status), status: r.status, raw: j };
  return { data: j };
}
function friendly(j, status) {
  const m = String((j && (j.error_description || j.msg || j.message || j.error)) || "");
  if (/invalid login credentials/i.test(m)) return "Wrong email or password.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you, then sign in.";
  if (/already registered|already exists/i.test(m)) return "There's already an account with that email. Sign in instead.";
  if (/password should be|weak password|at least/i.test(m)) return "Choose a longer password: at least 8 characters, with letters and numbers.";
  if (/rate limit|too many/i.test(m) || status === 429) return "Too many tries. Wait a minute and try again.";
  if (/unable to validate email|invalid email/i.test(m)) return "That doesn't look like an email address.";
  return m || "Something went wrong. Try again.";
}
function take(d) {
  if (!d || !d.access_token) return false;
  session = {
    access_token: d.access_token, refresh_token: d.refresh_token,
    expires_at: Date.now() + (Number(d.expires_in) || 3600) * 1000,
    user: d.user ? { id: d.user.id, email: d.user.email } : session?.user || null,
    profile: session?.profile && session.user?.id === d.user?.id ? session.profile : null,
  };
  save();
  return true;
}

// A fresh access token (refreshing it a minute before it expires). null when signed out or unreachable.
export async function token() {
  if (!session || !session.refresh_token) return null;
  if (session.expires_at - Date.now() > 60000) return session.access_token;
  const r = await gotrue("token?grant_type=refresh_token", { body: { refresh_token: session.refresh_token } });
  if (r.data && take(r.data)) return session.access_token;
  if (r.error !== "offline" && r.status >= 400 && r.status < 500) { session = null; save(); }   // revoked: sign in again
  return null;
}
export async function authHeaders() {
  const t = await token();
  // (a publishable key is not a JWT: it goes in apikey only, and Authorization carries the player's session when there is one)
  return { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}
export async function rpc(name, args = {}, { keepalive = false } = {}) {
  const body = JSON.stringify(args);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { method: "POST", headers: await authHeaders(), body, keepalive: keepalive && body.length < 60000 });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r;
}

// Fetch the profile (and mark the player as seen). → profile | null; keeps the cached one when offline.
export async function loadProfile() {
  if (!signedIn()) return null;
  try {
    const p = await (await rpc("longhaul_me")).json();
    if (p && session) { session.profile = p; save(); }
    return p;
  } catch (e) { return session?.profile || null; }
}

// ── Signing in and up ──
// → { ok } | { confirm: true } (check your email) | { error }
export async function signUp(emailv, password, username) {
  const r = await gotrue(`signup?redirect_to=${encodeURIComponent(ACCOUNT_URL)}`, { body: { email: String(emailv).trim(), password, data: { username } } });
  if (r.error) return { error: r.error };
  if (take(r.data)) { await loadProfile(); return { ok: true }; }
  return { confirm: true };
}
export async function signIn(emailv, password) {
  const r = await gotrue("token?grant_type=password", { body: { email: String(emailv).trim(), password } });
  if (r.error) return { error: r.error };
  take(r.data);
  const p = await loadProfile();
  if (!p) return { error: "Signed in, but your profile couldn't be loaded. Try again." };
  return { ok: true };
}
// Off to Discord (via Supabase); the player comes back to this page signed in
export function discordSignIn(returnTo = here()) {
  location.href = `${SUPABASE_URL}/auth/v1/authorize?provider=discord&redirect_to=${encodeURIComponent(returnTo)}`;
}
export async function resendConfirmation(emailv) {
  const r = await gotrue(`resend?redirect_to=${encodeURIComponent(ACCOUNT_URL)}`, { body: { type: "signup", email: String(emailv).trim() } });
  return r.error ? { error: r.error } : { ok: true };
}
export async function forgotPassword(emailv) {
  const r = await gotrue(`recover?redirect_to=${encodeURIComponent(ACCOUNT_URL)}`, { body: { email: String(emailv).trim() } });
  return r.error ? { error: r.error } : { ok: true };
}
// → { ok } | { reauth: true } (Supabase wants a code from the reauthentication email first) | { error }
export async function setPassword(password, nonce) {
  const t = await token();
  if (!t) return { error: "Your session has run out. Sign in again." };
  const r = await gotrue("user", { method: "PUT", body: nonce ? { password, nonce } : { password }, token: t });
  if (r.error && /reauthenticat/i.test(JSON.stringify(r.raw || ""))) return { reauth: true };
  if (r.error && /same.*password|different from the old/i.test(JSON.stringify(r.raw || ""))) return { error: "That's your current password. Choose a different one." };
  return r.error ? { error: r.error } : { ok: true };
}
// Emails a short code (the Reauthentication template) for a sensitive change
export async function reauthenticate() {
  const t = await token();
  if (!t) return { error: "Your session has run out. Sign in again." };
  const r = await gotrue("reauthenticate", { method: "GET", token: t });
  return r.error ? { error: r.error } : { ok: true };
}
// Change the account's email: Supabase emails a confirmation link (to both addresses with "Secure email change" on)
export async function changeEmail(newEmail) {
  const t = await token();
  if (!t) return { error: "Your session has run out. Sign in again." };
  const r = await gotrue(`user?redirect_to=${encodeURIComponent(ACCOUNT_URL)}`, { method: "PUT", body: { email: String(newEmail).trim() }, token: t });
  return r.error ? { error: r.error } : { ok: true };
}
// The sign-in methods on the account → { email, identities: [{ id, provider, name }] } | null
export async function getUser() {
  const t = await token();
  if (!t) return null;
  const r = await gotrue("user", { method: "GET", token: t });
  if (!r.data) return null;
  if (session) { session.user = { id: r.data.id, email: r.data.email }; save(); }
  return {
    email: r.data.email, newEmail: r.data.new_email || null, createdAt: r.data.created_at,
    identities: (r.data.identities || []).map((i) => ({ id: i.identity_id || i.id, provider: i.provider, name: i.identity_data?.full_name || i.identity_data?.name || i.identity_data?.email || "" })),
  };
}
// Add Discord to an account made with email (needs "Allow manual linking" in Supabase → Authentication → Sign In)
export async function linkDiscord() {
  const t = await token();
  if (!t) return { error: "Your session has run out. Sign in again." };
  const back = (await manageLink()).url || ACCOUNT_URL;
  const r = await gotrue(`user/identities/authorize?provider=discord&skip_http_redirect=true&redirect_to=${encodeURIComponent(back)}`, { method: "GET", token: t });
  if (r.data && r.data.url) { location.href = r.data.url; return { ok: true }; }
  if (/manual linking/i.test(JSON.stringify(r.raw || ""))) return { error: "Linking Discord isn't switched on yet (Supabase → Authentication → Sign In → Allow manual linking)." };
  return { error: r.error || "Couldn't open Discord." };
}
// Sign out of every device (the refresh tokens everywhere stop working)
export async function signOutEverywhere() {
  const t = session?.access_token;
  session = null; save();
  if (t) await gotrue("logout?scope=global", { token: t });
}
export async function signOut() {
  const t = session?.access_token;
  session = null; save();
  if (t) gotrue("logout", { token: t });
}

// Coming back from Discord or an email link: the tokens are in the address hash. → { signedIn, recovery, error }
export async function handleRedirect() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ""));
  const q = new URLSearchParams(location.search);
  const err = h.get("error_description") || q.get("error_description");
  const note = h.get("message");
  if (note && !h.get("access_token")) { history.replaceState(null, "", location.pathname + location.search); return { message: note.replace(/\+/g, " ") }; }
  if (!h.get("access_token") && !err) return {};
  history.replaceState(null, "", location.pathname + (q.get("error_description") ? "" : location.search));
  if (err) return { error: err.replace(/\+/g, " ") };
  take({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_in: h.get("expires_in") });
  const u = await gotrue("user", { method: "GET", token: session.access_token });
  if (u.data) { session.user = { id: u.data.id, email: u.data.email }; save(); }
  await loadProfile();
  return { signedIn: true, type: h.get("type") || "", recovery: h.get("type") === "recovery" };
}

// ── One-time account-page links (longhaul/account/<kind>-<code>) ──
// Email links carry Supabase's token hash; redeeming it signs the player in. kind: c confirm sign-up, r reset
// password, e email change, m magic link, i invite. → { ok, type } | { error }
const VERIFY = { c: ["email", "signup"], r: ["recovery"], e: ["email_change"], m: ["magiclink", "email"], i: ["invite"] };
export async function redeemEmailLink(kind, code) {
  const types = VERIFY[kind];
  if (!types || !code) return { error: "That link isn't valid." };
  let last = null;
  for (const type of types) {
    const r = await gotrue("verify", { body: { type, token_hash: code } });
    if (r.data && r.data.access_token) { take(r.data); await loadProfile(); return { ok: true, type }; }
    if (r.data && !r.data.access_token) return { ok: true, type, pending: true };      // first half of a two-address email change
    last = r;
    if (r.error === "offline") break;
  }
  return { error: last?.error === "offline" ? "offline" : "This link has expired or has already been used." };
}
// "Manage account": a one-time link that signs this player in on the account page. The account page is on another
// domain, so it can't see this tab's session; the account-handoff Edge Function (supabase/functions/) checks the
// session and returns a magic-link token hash without sending an email, and the account page redeems it (m-<hash>,
// single use). If the function isn't deployed or can't be reached, the page opens on its sign-in form instead.
// → { url, signin? } | { error: "signedout" }
export async function manageLink() {
  const t = await token();
  if (!t) return { error: "signedout" };
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/account-handoff`, {
      method: "POST", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: "{}" });
  } catch (e) { return { url: ACCOUNT_URL, signin: true }; }
  if (r.status === 401) return { error: "signedout" };
  const d = r.ok ? await r.json().catch(() => null) : null;
  return d && typeof d.code === "string" && d.code ? { url: ACCOUNT_URL + "m-" + d.code } : { url: ACCOUNT_URL, signin: true };
}
// Older ten-minute database codes (a-<code>, supabase longhaul_account_link); only useful where the game and the account
// page share a domain
export async function spendManageLink(code) {
  try { return (await (await rpc("longhaul_account_link_use", { p_code: code })).json()) === true; } catch (e) { return false; }
}

// ── The profile ──
export async function usernameAvailable(name) {
  try { return await (await rpc("longhaul_username_available", { p_name: name })).json(); } catch (e) { return null; }
}
// → "ok" | "invalid" | "taken" | "wait" | "offline"
export async function setUsername(name) {
  try { const r = await (await rpc("longhaul_set_username", { p_name: name })).json(); if (r === "ok") await loadProfile(); return r; }
  catch (e) { return "offline"; }
}
export async function deleteAccount() {
  try { await rpc("longhaul_delete_account"); } catch (e) { return false; }
  session = null; save();
  return true;
}
