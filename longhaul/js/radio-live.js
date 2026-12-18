// Long Haul – live radio stations from the Radio Browser directory (https://www.radio-browser.info: a free, open,
// community-run list of internet radio stations, made for apps to use). Searching and browsing come from here;
// music.js plays the chosen station's stream on the car radio.
// Only HTTPS streams are offered: the game is served over HTTPS and browsers block plain-HTTP audio on such pages.
// Nothing about the player is sent: just the search, and a "click" when a station is tuned in (Radio Browser counts
// those to rank popular stations, and asks apps to send them).
const FALLBACK = ["de1.api.radio-browser.info", "de2.api.radio-browser.info", "fi1.api.radio-browser.info"];
const LIMIT = 40;
let servers = null, serverAt = 0;
const byId = new Map();          // stations seen this session, by id

// Genres offered as quick picks in the Radio menu (Radio Browser tags)
export const LIVE_TAGS = [["country", "Country"], ["rock", "Rock"], ["classic rock", "Classic rock"], ["pop", "Pop"], ["oldies", "Oldies"],
  ["jazz", "Jazz"], ["blues", "Blues"], ["hip hop", "Hip hop"], ["electronic", "Electronic"], ["classical", "Classical"], ["news", "News"], ["talk", "Talk"]];

async function serverList() {
  if (servers && performance.now() - serverAt < 30 * 60e3) return servers;
  try {
    const res = await fetch("https://all.api.radio-browser.info/json/servers", { signal: AbortSignal.timeout(5000) });
    const list = (await res.json()).map((s) => s && s.name).filter((n) => typeof n === "string" && /^[a-z0-9.-]+\.radio-browser\.info$/i.test(n));
    servers = [...new Set(list)];
  } catch (e) { servers = []; }
  if (!servers.length) servers = FALLBACK.slice();
  for (let i = servers.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [servers[i], servers[j]] = [servers[j], servers[i]]; }
  serverAt = performance.now();
  return servers;
}

// GET a Radio Browser path, trying the next server when one fails
async function get(path) {
  const list = await serverList();
  let last = null;
  for (const host of list.slice(0, 3)) {
    try {
      const res = await fetch(`https://${host}${path}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) { last = e; }
  }
  throw last || Error("Radio Browser could not be reached");
}

const text = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.username && !x.password ? x.href : null; } catch (e) { return null; } };

// A station as the game keeps it (also what's saved in favourites), or null if it can't be played here
export function cleanStation(s) {
  if (!s || typeof s !== "object") return null;
  const id = text(s.stationuuid || s.id, 64), url = safeUrl(s.url_resolved || s.url);
  if (!/^[0-9a-f-]{8,64}$/i.test(id) || !url || (s.lastcheckok === 0)) return null;
  // Playlists and HLS need a player of their own: the <audio> element only plays a plain stream
  if (s.hls === 1 || /\.(m3u8?|pls|asx|xspf)$/i.test(new URL(url).pathname)) return null;
  const st = { id, url, name: text(s.name, 80) || "Unnamed station", country: text(s.countrycode || s.country, 40),
    tags: text(s.tags, 120).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 3).join(", ") };
  const codec = text(s.codec, 12), bitrate = Number(s.bitrate) || 0;
  if (codec) st.codec = codec;
  if (bitrate > 0 && bitrate < 10000) st.bitrate = Math.round(bitrate);
  return st;
}
function keep(list) {
  const out = [], seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const s = cleanStation(raw);
    if (!s || seen.has(s.id) || seen.has(s.name.toLowerCase())) continue;
    seen.add(s.id); seen.add(s.name.toLowerCase());
    byId.set(s.id, s);
    out.push(s);
  }
  return out;
}
const qs = (o) => Object.entries(o).filter(([, v]) => v !== "" && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

export const live = {
  // Stations by name, genre or country code (any of them), most popular first
  async search({ name = "", tag = "", country = "" } = {}) {
    const q = qs({ name: text(name, 60), tag: text(tag, 40), countrycode: /^[a-z]{2}$/i.test(country) ? country.toUpperCase() : "",
      is_https: "true", hidebroken: "true", order: "clickcount", reverse: "true", limit: LIMIT * 2 });
    return keep(await get(`/json/stations/search?${q}`)).slice(0, LIMIT);
  },
  // The most listened-to stations right now
  async popular() { return keep(await get(`/json/stations/topclick/${LIMIT * 3}?hidebroken=true`)).slice(0, LIMIT); },
  // One station by its id (a convoy friend's radio is looked up here, never played from a URL they sent)
  async byId(id) {
    if (typeof id !== "string" || !/^[0-9a-f-]{8,64}$/i.test(id)) return null;
    if (byId.has(id)) return byId.get(id);
    return keep(await get(`/json/stations/byuuid/${encodeURIComponent(id)}`))[0] || null;
  },
  // Tell Radio Browser a station was tuned in (it ranks stations by this); failures don't matter
  click(id) { if (/^[0-9a-f-]{8,64}$/i.test(id || "")) get(`/json/url/${encodeURIComponent(id)}`).catch(() => {}); },
  // Saved favourites, cleaned (prefs come from storage)
  cleanList(list, n = 30) { return keep(list).slice(0, n); },
};
