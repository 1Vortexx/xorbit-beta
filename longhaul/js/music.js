// Long Haul – soundtrack. Reads audio/music/manifest.json and plays a "menu" playlist on the menus and a "radio"
// playlist while driving. Works with zero tracks (reports an empty playlist), skips files that are missing or in a
// format the browser cannot play, cross-fades between tracks and never plays two copies of the same list.
// Volume is applied to the <audio> elements directly so music does not depend on the WebAudio context.
import { emit } from "./core/bus.js";
import { live } from "./radio-live.js";

const MANIFEST = "audio/music/manifest.json";
const LOCAL_RADIO = "radio-library/";
const TYPES = { mp3: "audio/mpeg", ogg: "audio/ogg", oga: "audio/ogg", opus: 'audio/ogg; codecs="opus"', m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac" };
const FADE = 1.4; // seconds

const lists = { menu: [], radio: [], cue: [] };
const cues = {};               // named one-shot tracks for scenes, e.g. cues.opening
let base = "none";             // the playlist main asks for; a cue sounds over it until it ends or is stopped
let cueOpts = null;            // { name, at, quiet } while a cue is playing
const options = { menuOrder: "sequence", radioOrder: "shuffle", loop: true };
const problems = [];           // human-readable notes about tracks that were skipped
let loaded = false, unlocked = false, paused = false;
let library = null;
let soundtrackRadio = [], folderTracks = null, radioStep = 0, radioPaused = false, radioVolume = 1;
let radioCursor = -1;
const radioHistory = [];
let context = "none";          // which playlist should be sounding: "menu" | "radio" | "cue" | "follow" | "none"
// Live radio (radio-live.js): the station tuned in, and the stations seeking steps through (favourites or results)
let liveStation = null, liveDial = [];
const liveTracks = new Map();   // station id → its track object (kept, so the same station is the same track)
const followLive = new Map();   // station id → station, looked up for convoy friends' radios (null while looking)
function liveTrack(st) {
  let t = liveTracks.get(st.id);
  if (!t || t.url !== st.url) {
    t = { url: st.url, file: st.url, title: st.name, artist: ["Live", st.country, st.tags].filter(Boolean).join(" · "), live: true, station: st, bad: false };
    liveTracks.set(st.id, t);
  }
  return t;
}
let followWant = null;         // riding in a convoy friend's truck: { k, t, at } what their radio plays (see follow)
let volume = 0.5;              // master × music, 0..1 (0 when muted)
let current = null;            // { el, track, list, level, target }
const fading = new Set();      // elements on their way out
const index = { menu: -1, radio: -1, cue: -1 };
const decks = { menu: [], radio: [] };   // shuffle order still to play (see pick)
const played = { menu: [], radio: [] };  // the last few tracks dealt, oldest first
let timer = null, serial = 0;
const audioSupport = new Map();

function playable(file) {
  const ext = String(file).split("?")[0].split(".").pop().toLowerCase();
  if (!TYPES[ext]) return `unsupported file type ".${ext}"`;
  if (audioSupport.has(ext)) return audioSupport.get(ext);
  try {
    const a = document.createElement("audio");
    const problem = a.canPlayType(TYPES[ext]) ? null : `this browser cannot play .${ext} files`;
    audioSupport.set(ext, problem);
    return problem;
  } catch (e) { return "audio is not available"; }
}

function readList(raw, name, directory = "audio/music/", streamed = false) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const root = new URL(directory, document.baseURI);
  for (const t of raw) {
    if (!t || typeof t.file !== "string" || !t.file.trim()) { problems.push(`${name}: an entry has no "file"`); continue; }
    const path = t.file.split(/[?#]/, 1)[0];
    const parent = /(?:^|\/|\\|%2f|%5c)(?:\.|%2e){2}(?=$|\/|\\|%2f|%5c)/i;
    if (/^[a-z][a-z\d+.-]*:/i.test(path) || /^[\\/]/.test(path) || parent.test(path)) {
      problems.push(`${t.file}: expected a relative audio path`);
      continue;
    }
    const why = playable(t.file);
    if (why) { problems.push(`${t.file}: ${why}`); continue; }
    const url = new URL(t.file, root);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) {
      problems.push(`${t.file}: audio file is outside the station folder`);
      continue;
    }
    out.push({
      cover: t.cover ? "audio/music/" + t.cover : null,
      file: t.file, url: streamed ? url.href : directory + t.file.replace(/^\.?\//, ""),
      title: t.title || t.file.replace(/\.[^.]+$/, ""), artist: t.artist || "", license: t.license || "", bad: false,
      achievement: t.achievement,
      chance: typeof t.chance === "number" && t.chance > 0 && t.chance < 1 ? t.chance : 0,
    });
  }
  return out;
}

async function loadLocalRadio() {
  if (!["127.0.0.1", "localhost"].includes(location.hostname)) return null;
  try {
    const res = await fetch(LOCAL_RADIO + "manifest.json", { cache: "no-store", signal: AbortSignal.timeout(3500) });
    if (res.status === 404) return null;
    if (!res.ok) throw Error(`HTTP ${res.status}`);
    const data = await res.json();
    const tracks = readList(data.tracks, "local radio", LOCAL_RADIO);
    if (tracks.length) return { tracks, name: data.name || "Local Mixes" };
    return null;
  } catch (error) {
    problems.push("The local radio library could not be read");
    return null;
  }
}

async function loadHostedRadio(catalogUrl) {
  if (!catalogUrl) return null;
  try {
    const catalog = new URL(catalogUrl);
    if (catalog.protocol !== "https:" || catalog.username || catalog.password) throw Error("The catalog must use an HTTPS URL without credentials.");
    const res = await fetch(catalog, { cache: "no-cache", redirect: "error", signal: AbortSignal.timeout(7000) });
    if (!res.ok) throw Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.tracks)) throw Error("The station catalog has no track list.");
    const tracks = readList(data.tracks, "hosted radio", new URL(".", catalog).href, true);
    if (tracks.length) return { tracks, name: data.name || "Online Radio", streamed: true };
    return null;
  } catch (error) {
    problems.push("The online radio station could not be reached.");
    return null;
  }
}

const gain = cur => Math.max(0, Math.min(1, cur.level * volume * ((cur.list === "radio" || cur.list === "follow") ? radioVolume : 1)));
function tick() {
  const step = 0.05 / FADE;
  if (current) {
    current.level += Math.max(-step, Math.min(step, current.target - current.level));
    current.el.volume = gain(current);
  }
  for (const f of [...fading]) {
    f.level -= step;
    if (f.level <= 0) {
      try { f.el.pause(); f.el.removeAttribute("src"); f.el.load(); } catch (e) {}
      if (f.objectUrl) URL.revokeObjectURL(f.objectUrl);
      fading.delete(f);
    }
    else f.el.volume = gain(f);
  }
  if (!current && !fading.size) { clearInterval(timer); timer = null; }
}
function ensureTimer() { if (!timer) timer = setInterval(tick, 50); }

function fadeOutCurrent() {
  if (!current) return;
  current.el.onended = current.el.onerror = null;
  fading.add(current);
  current = null;
  ensureTimer();
  emit("music:track", null);
}

function pick(name, dir = 1) {
  // Rare tracks ("chance") sit outside the rotation: each new track is one of them with that probability
  const all = lists[name].filter((t) => !t.bad);
  for (const t of all) if (t.chance > 0 && t !== (current && current.track) && Math.random() < t.chance) return t;
  const list = all.filter((t) => !(t.chance > 0));
  if (!list.length) return all[0] || null;
  const order = name === "menu" ? options.menuOrder : options.radioOrder;
  if (order === "shuffle" && list.length > 1) {
    // A shuffled deck: every track plays once before the order is reshuffled, so nothing repeats early, and a fresh
    // deck never opens with the track that just finished. A new page load deals a new order (a different first track).
    let deck = (decks[name] || []).filter((t) => !t.bad);
    if (!deck.length) {
      deck = list.slice();
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      // The last few tracks heard go to the back half of the new deck, so a song never comes round again early
      const recent = played[name].slice(-Math.floor(deck.length / 2));
      deck = [...deck.filter((t) => !recent.includes(t)), ...deck.filter((t) => recent.includes(t))];
    }
    const t = deck.shift();
    decks[name] = deck;
    played[name] = [...played[name], t].slice(-8);
    return t;
  }
  index[name] = (index[name] + dir + list.length) % list.length;
  return list[index[name]];
}

function radioHistoryIndex(dir) {
  for (let i = radioCursor + dir; i >= 0 && i < radioHistory.length; i += dir) if (!radioHistory[i].bad) return i;
  return -1;
}

function pickRadio(dir) {
  if (liveStation) return liveTrack(liveStation);
  const known = radioHistoryIndex(dir);
  if (known >= 0) {
    radioCursor = known;
    return radioHistory[known];
  }
  if (dir < 0) return null;
  const track = pick("radio");
  if (track && radioHistory[radioCursor] !== track) {
    radioHistory.splice(radioCursor + 1);
    radioHistory.push(track);
    if (radioHistory.length > 100) radioHistory.shift();
    radioCursor = radioHistory.length - 1;
  }
  return track;
}

function startTrack(name, dir = 1) {
  const track = name === "radio" ? pickRadio(dir) : pick(name, dir);
  if (!track && dir < 0) return;
  fadeOutCurrent();
  if (!track) return;
  const my = ++serial;
  const el = new Audio();
  const objectUrl = track.sourceFile ? URL.createObjectURL(track.sourceFile) : null;
  el.preload = name === "radio" ? "none" : "auto";
  el.src = objectUrl || track.url;
  el.volume = 0;
  const playNow = name !== "radio" || !radioPaused;
  const cur = { el, track, list: name, level: 0, target: playNow ? 1 : 0, objectUrl };
  if (name === "cue" && cueOpts && cueOpts.at > 0) {
    const at = cueOpts.at;
    el.addEventListener("loadedmetadata", () => { if (at < el.duration) el.currentTime = at; }, { once: true });
  }
  if (track.live) el.addEventListener("playing", () => { track.retried = false; }, { once: true });
  el.onplaying = () => {
    if (current === cur && context === "menu" && track.achievement) {
      emit("music:discovery", track.achievement);
    }
  };
  el.onended = () => {
    if (my !== serial || context !== name) return;
    if (name === "cue") { endCue(); return; }
    if (track.live) {          // a stream that dropped: try it again once, after a moment
      if (!track.retried) { track.retried = true; setTimeout(() => { if (my === serial && context === "radio" && liveStation?.id === track.station.id) startTrack("radio"); }, 3000); }
      else { fadeOutCurrent(); emit("music:live-problem", { station: track.title }); }
      return;
    }
    if (!options.loop && lists[name].filter((t) => !t.bad).length <= 1) { fadeOutCurrent(); return; }
    startTrack(name);
  };
  el.onerror = () => {
    if (track.live) {          // off the air (or blocked): say so and stay quiet until something is tuned
      if (my === serial) fadeOutCurrent();
      emit("music:live-problem", { station: track.title });
      return;
    }
    track.bad = true;
    problems.push(`${track.title}: could not be loaded`);
    emit("music:problem", { file: track.title });
    if (my === serial && context === name) {
      fadeOutCurrent();
      if (name === "cue") endCue(); else startTrack(name);
    }
  };
  current = cur;
  ensureTimer();
  const p = playNow ? el.play() : null;
  if (p && p.catch) p.catch(() => { /* blocked until a user gesture; resume() retries */ });
  if (!(name === "cue" && cueOpts && cueOpts.quiet)) emit("music:track", { title: track.title, artist: track.artist, cover: track.cover, list: name });
}
function endCue() {
  if (!cueOpts) return;
  cueOpts = null;
  lists.cue = [];
  if (current && current.list === "cue") fadeOutCurrent();
  context = base;
  sync();
}

// ── Riding along: the driver's radio, heard from the passenger seat ──
// The driver's game sends the track (its URL, only ever looked up in this player's own radio list, never played as
// given) and how far in it is; this plays the same track at the same point and keeps within a few seconds of it.
const followTrack = (w) => {
  if (!w) return null;
  if (w.l) { const st = followLive.get(w.l); return st ? liveTrack(st) : null; }
  return typeof w.k === "string" ? lists.radio.find((t) => !t.bad && !t.sourceFile && t.url === w.k) || null : null;
};
// A friend's live station: looked up in the directory by its id (once), then played if they're still on it
function lookUpLive(id) {
  if (followLive.has(id)) return;
  followLive.set(id, null);
  live.byId(id).then((st) => {
    if (!st) return;
    followLive.set(id, st);
    if (context === "follow" && followWant?.l === id) sync();
  }).catch(() => followLive.delete(id));
}
const followAt = () => followWant ? followWant.t + Math.max(0, performance.now() - followWant.at) / 1000 : 0;
function startFollow(track) {
  fadeOutCurrent();
  const my = ++serial;
  const el = new Audio();
  el.preload = "auto"; el.src = track.url; el.volume = 0;
  const cur = { el, track, list: "follow", level: 0, target: 1 };
  el.addEventListener("loadedmetadata", () => {
    if (cur === current && !track.live && isFinite(el.duration)) el.currentTime = Math.max(0, Math.min(followAt(), el.duration - 0.5));
  }, { once: true });
  el.onerror = () => {
    if (!track.live) { track.bad = true; problems.push(`${track.title}: could not be loaded`); }
    if (my === serial) fadeOutCurrent();
  };
  current = cur;
  ensureTimer();
  const p = el.play();
  if (p && p.catch) p.catch(() => {});
  emit("music:track", { title: track.title, artist: track.artist, cover: track.cover, list: "radio" });
}
function syncFollow() {
  const track = followTrack(followWant);
  if (!track) { if (current) fadeOutCurrent(); return; }
  if (current?.list === "follow" && current.track === track) {
    current.target = 1;
    const el = current.el, want = followAt();
    if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
    if (!track.live && el.readyState >= 1 && isFinite(el.duration) && want < el.duration && Math.abs(el.currentTime - want) > 4) el.currentTime = want;
    ensureTimer();
    return;
  }
  startFollow(track);
}

function sync() {
  if (!loaded || !unlocked) return;
  if (paused || context === "none") { if (current) current.target = 0, pauseSoon(); return; }
  if (context === "follow") { syncFollow(); return; }
  if (context === "radio" && radioStep) {
    const direction = radioStep;
    radioStep = 0;
    startTrack("radio", direction);
    return;
  }
  if (context === "radio" && radioPaused) {
    if (current?.list === "radio") { current.target = 0; current.el.pause(); }
    else fadeOutCurrent();
    return;
  }
  if (current && current.list === context) {
    current.target = 1;
    if (current.el.paused) { const p = current.el.play(); if (p && p.catch) p.catch(() => {}); }
    ensureTimer();
    return;
  }
  startTrack(context);
}
// Fade down, then pause in place (so resuming continues the same track)
function pauseSoon() {
  ensureTimer();
  const cur = current;
  setTimeout(() => { if (cur === current && cur.target === 0) { try { cur.el.pause(); } catch (e) {} } }, FADE * 1000 + 100);
}

export const music = {
  // Loads the manifest. Never rejects: a missing or broken manifest simply means an empty playlist.
  async init() {
    const localRadio = loadLocalRadio();
    let catalogUrl;
    try {
      const res = await fetch(MANIFEST, { cache: "no-cache", signal: AbortSignal.timeout(10000) });
      if (res.ok) {
        const m = await res.json();
        catalogUrl = m.radioStream?.catalog;
        lists.menu = readList(m.menu, "menu");
        soundtrackRadio = readList(m.radio, "radio");
        if (m.cues && typeof m.cues === "object") for (const [k, t] of Object.entries(m.cues)) { const [c] = readList([t], "cues." + k); if (c) cues[k] = c; }
        if (m.options) {
          if (["sequence", "shuffle"].includes(m.options.menuOrder)) options.menuOrder = m.options.menuOrder;
          if (["sequence", "shuffle"].includes(m.options.radioOrder)) options.radioOrder = m.options.radioOrder;
          if (typeof m.options.loop === "boolean") options.loop = m.options.loop;
        }
      } else problems.push("audio/music/manifest.json was not found");
    } catch (e) { problems.push("audio/music/manifest.json could not be read"); }
    lists.radio = [...soundtrackRadio];
    loaded = true;
    sync();
    const station = await loadHostedRadio(catalogUrl) || await localRadio;
    if (station && !folderTracks) library = { name: station.name, count: station.tracks.length, ...(station.streamed ? { streamed: true } : {}) };
    lists.radio = [...soundtrackRadio, ...(folderTracks || station?.tracks || [])];
    decks.radio = [];
    sync();
    return this.info();
  },
  // Call from the first user gesture
  unlock() { unlocked = true; sync(); },
  useRadioFolder(files) {
    const tracks = Array.from(files).filter(file => !playable(file.name)).map(file => {
      const label = file.name.replace(/\.[^.]+$/, "");
      const split = label.indexOf(" - ");
      return { sourceFile: file, file: file.webkitRelativePath || file.name, title: split < 0 ? label : label.slice(split + 3),
        artist: split < 0 ? "" : label.slice(0, split), bad: false };
    });
    if (!tracks.length) return false;
    folderTracks = tracks;
    library = { name: tracks[0].sourceFile.webkitRelativePath?.split("/")[0] || "Local Mixes", count: tracks.length };
    lists.radio = [...soundtrackRadio, ...tracks];
    decks.radio = [];
    played.radio = [];
    index.radio = -1;
    radioHistory.length = 0;
    radioCursor = -1;
    if (current?.list === "radio") fadeOutCurrent();
    sync();
    return true;
  },
  // What this player's radio is playing, for convoy friends riding along: { k: track URL, t: seconds in }, { o: 1 }
  // for music from their own computer (nobody else has it), or null when it isn't sounding
  radioShare() {
    if (context !== "radio" || paused || radioPaused || current?.list !== "radio" || current.el.paused) return null;
    const tr = current.track;
    if (tr.live) return { l: tr.station.id };
    return tr.sourceFile ? { o: 1 } : { k: tr.url, t: Math.round(current.el.currentTime * 10) / 10 };
  },
  // Riding in a friend's truck: s is their radioShare() as received, at: when (performance.now()). Call it every
  // frame along with setContext("follow"). Returns "own" when they play music only they have, "missing" when the
  // track isn't in this player's radio list, "off" when their radio is silent, else "on".
  follow(s, at = performance.now()) {
    followWant = s && typeof s.l === "string" ? { l: s.l, t: 0, at } : s && typeof s.k === "string" && typeof s.t === "number" ? { k: s.k, t: s.t, at } : null;
    if (followWant?.l) lookUpLive(followWant.l);
    if (context === "follow" && loaded && unlocked && !paused) syncFollow();
    if (!s) return "off";
    if (s.o) return "own";
    if (followWant?.l) return followTrack(followWant) ? "on" : "tuning";
    return followTrack(followWant) ? "on" : "missing";
  },
  setContext(name) { base = name; if (cueOpts || name === context) return; context = name; sync(); },
  // Plays a named cue from the manifest once, over whatever playlist is asked for, then hands back to it.
  // at: start this many seconds in (a resumed scene); quiet: no now-playing announcement.
  cue(name, { at = 0, quiet = false } = {}) {
    const t = cues[name];
    if (!t || t.bad) return false;
    if (cueOpts && cueOpts.name === name) return true;
    cueOpts = { name, at, quiet };
    lists.cue = [t];
    index.cue = -1;
    context = "cue";
    if (current && current.list === "cue") fadeOutCurrent();
    sync();
    return true;
  },
  // Seconds into the cue that is actually sounding (null when it is not playing), so a scene can follow the music
  cueTime(name) {
    if (!cueOpts || (name && cueOpts.name !== name) || !current || current.list !== "cue" || current.el.paused) return null;
    return current.el.currentTime;
  },
  stopCue(name) { if (cueOpts && (!name || cueOpts.name === name)) endCue(); },
  setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (current) current.el.volume = gain(current); },
  setRadioVolume(v) { radioVolume = Math.max(0, Math.min(1, v)); if (current?.list === "radio") current.el.volume = gain(current); },
  setRadioPaused(value) { radioPaused = !!value; sync(); },
  pause() { paused = true; sync(); },
  resume() { paused = false; sync(); },
  next() { if (unlocked && context !== "none" && !paused) startTrack(context, 1); },
  skipRadio(direction = 1) {
    if (liveStation) {         // seek: the next (or previous) station on the dial
      if (liveDial.length < 2) return false;
      const i = liveDial.findIndex((st) => st.id === liveStation.id);
      liveStation = liveDial[(i + (direction < 0 ? -1 : 1) + liveDial.length) % liveDial.length];
      live.click(liveStation.id);
      radioStep = 1;
      sync();
      return true;
    }
    if (direction < 0 ? radioHistoryIndex(-1) < 0 : !lists.radio.some(t => !t.bad)) return false;
    radioStep = direction < 0 ? -1 : 1;
    sync();
    return true;
  },
  // Tune the car radio to a live station (radio-live.js cleanStation); dial: the stations seeking steps through.
  // null goes back to the music (soundtrack, folder or hosted station).
  tuneLive(station, dial = []) {
    const was = liveStation?.id;
    liveStation = station && station.url ? station : null;
    liveDial = liveStation ? (dial.some((st) => st.id === liveStation.id) ? dial.slice() : [liveStation, ...dial]) : [];
    if (liveStation) { const t = liveTrack(liveStation); t.bad = false; t.retried = false; if (liveStation.id !== was) live.click(liveStation.id); }
    if ((liveStation?.id || null) !== (was || null)) {
      radioPaused = false;
      if (current?.list === "radio") fadeOutCurrent();
      if (context === "radio") radioStep = 1;
      sync();
    }
  },
  setLiveDial(dial) { if (liveStation) liveDial = dial.some((st) => st.id === liveStation.id) ? dial.slice() : [liveStation, ...dial]; },
  liveStation() { return liveStation; },
  radioStatus() {
    const track = current?.list === "radio" ? current.track : null;
    if (liveStation) return { title: track?.title, artist: track?.artist, station: "Live: " + liveStation.name, live: true, paused: radioPaused,
      ready: true, previous: liveDial.length > 1 };
    return { title: track?.title, artist: track?.artist, station: library?.name, paused: radioPaused,
      ready: lists.radio.some(t => !t.bad), previous: radioHistoryIndex(-1) >= 0 };
  },
  info() {
    const all = new Map();
    for (const t of [...lists.menu, ...lists.radio, ...Object.values(cues)]) {
      if (!t.sourceFile && !t.url.startsWith(LOCAL_RADIO) && !all.has(t.file)) all.set(t.file, t);
    }
    return {
      loaded, menu: lists.menu.length, radio: lists.radio.length, tracks: lists.menu.length + lists.radio.length + Object.keys(cues).length,
      library,
      current: current ? { title: current.track.title, artist: current.track.artist, cover: current.track.cover, list: current.list } : null,
      credits: Array.from(all.values(), t => ({ title: t.title, artist: t.artist, license: t.license })),
      problems: [...problems],
    };
  },
};
