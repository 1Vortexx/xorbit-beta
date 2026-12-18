// Long Haul – the player's status for Discord, relayed through Supabase to the desktop app.
// Inside the desktop app (js/desktop.js) the game writes a small snapshot – menu or on the road, where (a named place
// such as a diner or fuel stop, a town, the region), what's next up the road, distance, day, vehicle, convoy size – to
// longhaul_presence (supabase/longhaul-desktop-presence.sql) under the app's launch key. The app listens to that row
// over Supabase Realtime and passes it to Discord Rich Presence. Writes go through longhaul_presence_put, which ties
// the row to the signed-in player, so nobody else can change it. Every call fails quietly; the game never waits on one.
import { desktop } from "./desktop.js";
import { rpc, signedIn } from "./auth.js";

const TICK = 5000;          // how often the snapshot is taken (ms)
const MIN_GAP = 10000;      // never more often than this
const HEARTBEAT = 30000;    // re-sent this often even when nothing changed, so the app knows the game is alive

let timer = null, last = "", lastAt = 0, busy = false;

// getState() → plain object (see main.js presenceState); called every few seconds
export function startPresence(getState) {
  if (!desktop.key || timer) return;
  timer = setInterval(() => send(getState), TICK);
  addEventListener("pagehide", () => {
    if (signedIn()) rpc("longhaul_presence_end", { p_key: desktop.key }, { keepalive: true }).catch(() => {});
  });
}

async function send(getState) {
  if (busy || !signedIn() || document.hidden && Date.now() - lastAt < HEARTBEAT) return;
  let state;
  try { state = getState(); } catch (e) { return; }
  if (!state) return;
  // What counts as a change: everything except the speedometer (that rides along with the next update)
  const { speedKmh, ...meaningful } = state, sig = JSON.stringify(meaningful), now = Date.now();
  if (now - lastAt < MIN_GAP || (sig === last && now - lastAt < HEARTBEAT)) return;
  busy = true;
  try {
    await rpc("longhaul_presence_put", { p_key: desktop.key, p_state: state });
    last = sig; lastAt = now;
  } catch (e) {
    lastAt = now;           // back off for a beat (offline, or the table isn't set up yet)
  } finally { busy = false; }
}
