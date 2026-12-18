// Long Haul – online: journey reports, achievements, the global leaderboard and cloud saves for the signed-in
// player. Accounts and sessions are js/auth.js (supabase/longhaul-accounts.sql); every write here goes through a
// function that takes the player from the session, so nobody can write as someone else.
// Every call fails quietly: the game never waits on the network or breaks without it.
import { SUPABASE_URL, SUPABASE_ANON_KEY, identity, rpc as authRpc } from "./auth.js";
export { identity } from "./auth.js";
const HEADERS = { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" };

// One row per game load for the admin logs (supabase/longhaul-launches.sql). Guests are logged too, with no username.
export function logLaunch(user, { hasSave = false } = {}) {
  let device = null, framed = true;
  try { device = localStorage.getItem("xorbit_device_uuid"); } catch (e) {}
  try { framed = window.parent !== window; } catch (e) {}
  const platform = /\bElectron\//.test(navigator.userAgent) ? "desktop" : framed ? "xorbit" : "web";
  authRpc("longhaul_log_launch", { p_row: {
    platform, device_uuid: device, user_agent: navigator.userAgent,
    page_url: location.href.slice(0, 500), referrer: document.referrer ? document.referrer.slice(0, 500) : null,
    has_save: !!hasSave, screen: `${screen.width}x${screen.height}`,
  } }).catch(() => {});
}

export function newTripId() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
  const h = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Writes and the player's own reads: through auth.js with the session (keepalive lets the last report go out as the
// tab closes; browsers only allow it for small bodies)
const rpc = (name, args) => authRpc(name, args, { keepalive: true });
async function select(path, extra = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { ...HEADERS, ...extra } });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
}

export function reportTrip(user, trip, ended = false, cause = null) {
  if (!user || !trip || !trip.id) return Promise.resolve(false);
  return rpc("longhaul_report_trip", {
    p_trip: trip.id, p_distance: trip.distance, p_days: trip.days, p_play_time: trip.playTime,
    p_sites: trip.sites, p_difficulty: trip.diff, p_hostile: trip.hostile, p_ended: ended, p_cause: cause,
  }).then(() => true, () => false);
}
export function pushAchievements(user, ids) {
  if (!user || !ids.length) return Promise.resolve(false);
  return rpc("longhaul_add_achievements", { p_ids: ids }).then(() => true, () => false);
}

// The player's own achievements on the account → [id] or null when unreachable
export async function fetchAchievements(user) {
  try {
    const r = await select(`longhaul_players?select=achievements&username=eq.${encodeURIComponent(user)}`);
    const [row] = await r.json();
    return row && row.achievements ? Object.keys(row.achievements) : [];
  } catch (e) { return null; }
}

export const BOARDS = { trip: "best_m", total: "total_m", days: "best_days" };
const COLS = "username,best_m,total_m,trips,best_days,achievements";

// → { rows, me, rank } (me/rank: the player's own row when outside the top 25), or null when unreachable
export async function fetchBoard(kind, user) {
  const col = BOARDS[kind] || BOARDS.trip;
  try {
    const rows = await (await select(`longhaul_board?select=${COLS}&order=${col}.desc,username.asc&limit=25`)).json();
    let me = null, rank = 0;
    if (user && !rows.some((r) => r.username === user)) {
      const [mine] = await (await select(`longhaul_board?select=${COLS}&username=eq.${encodeURIComponent(user)}`)).json();
      if (mine) {
        const r = await select(`longhaul_board?select=username&${col}=gt.${Number(mine[col]) || 0}`, { Prefer: "count=exact", Range: "0-0" });
        const total = Number((r.headers.get("content-range") || "").split("/")[1]);
        me = mine; rank = (isFinite(total) ? total : 0) + 1;
      }
    }
    return { rows, me, rank };
  } catch (e) { return null; }
}

// The player's own row: totals over every device they play on → row | null
export async function fetchMine(user) {
  if (!user) return null;
  try {
    const [row] = await (await select(`longhaul_board?select=${COLS}&username=eq.${encodeURIComponent(user)}`)).json();
    return row || null;
  } catch (e) { return null; }
}

// ── Cloud saves (supabase/longhaul-cloud-saves.sql): one journey per account ──
export function putSave(user, data) {
  if (!user || !data) return Promise.resolve(false);
  return rpc("longhaul_put_save", { p_data: data }).then(() => true, () => false);
}
export function dropSave(user, trip) {
  if (!user || !trip) return Promise.resolve(false);
  return rpc("longhaul_drop_save", { p_trip: trip }).then(() => true, () => false);
}
// → { data, at } | null (nothing saved) | undefined (unreachable)
export async function getSave(user) {
  if (!user) return null;
  try {
    const row = await (await rpc("longhaul_get_save", {})).json();
    return row && row.data ? { data: row.data, at: Date.parse(row.saved_at) || 0 } : null;
  } catch (e) { return undefined; }
}
