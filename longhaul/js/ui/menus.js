// Long Haul – front end: gate, loading, main menu, new journey, settings, controls, credits, pause and the in-game
// overlay screens (inventory, shop, dialogue, game over, sleep). Presentation only: receives data, calls handlers.
import { sfx } from "../core/bus.js";
import { BINDINGS, bindingLabel, bindingLabels } from "../input.js";
import { CHANGELOG } from "../changelog.js";
import { icon, critIcon, esc, fmtDist, hasIcon } from "./icons.js";
import { desktop } from "../desktop.js";

const DEFAULT_DIFFS = [
  { id: "easy", label: "Easygoing", desc: "Needs drain slowly and parts wear gently. Room to explore and make mistakes." },
  { id: "survival", label: "Survival", desc: "The intended balance. Supplies and fluids matter; plan your stops." },
  { id: "hardcore", label: "Hardcore", desc: "Needs drain fast, parts wear hard and money is tight. Little margin for error." },
];
// Fallback names for the fixed item ids of ARCHITECTURE §4 (used when a stock entry carries no name).
const ITEM_NAMES = {
  water: "Water bottle (0.5 L)", waterjug: "Water jug (4 L)", beans: "Canned beans", jerky: "Jerky", chips: "Chips", soda: "Soda",
  coffee: "Coffee", medkit: "Medkit", bandage: "Bandage", fuelcan: "Fuel can (10 L)", jerrycan: "Jerrycan (20 L)",
  oil: "Engine oil (1 L)", oiljug: "Engine oil jug (4 L)", coolant: "Coolant (4 L)", wrench: "Wrench", jack: "Jack and lug wrench",
  repairkit: "Repair kit", flashlight: "Flashlight", engine_i6: "Inline-six engine", engine_v8: "V8 engine", engine_i4: "Four-cylinder engine",
  battery: "Battery", radiator: "Radiator", wheel_16: "16″ wheel (pickup)", wheel_14: "14″ wheel (sedan)",
};
const STAT_LABELS = {
  distance: "Distance travelled", driven: "Distance driven", walked: "Distance walked", days: "Days survived", day: "Day",
  fuelUsed: "Fuel burned", money: "Money", earned: "Money earned", spent: "Money spent", repairs: "Repairs made",
  itemsUsed: "Items used", sites: "Places discovered", discovered: "Places discovered", playtime: "Time played", topSpeed: "Top speed",
};

const logoUrl = new URL("../../assets/branding/long-haul-logo.png", import.meta.url).href;
// The people behind the game, from CREDITS.md (the roles on The Long Haul Discord, 2026-11-22): [name, username]
const MUD = ["#1 My Name Is Mud", "dvflw1"], VORTEXX = ["1Vortexx", "vortexx.js"], LESTER = ["Michael Lester", "villagernose27"], GLITZ = ["GlitzerX", "glitzerx"],
  KUNNII = ["Kunnii", "dotkunnii"], METAL = ["Metal", "m3tals"], POTATO = ["Sad_potato_950", "sad_potato_950"], FOX = ["Star Fox", "star_fox01."], COLZIC = ["Colzic", "cmoney0268"];
const CREDIT_SECTIONS = [
  ["Studio lead", [VORTEXX]],
  ["Development", [VORTEXX, LESTER]],
  ["Voice cast", [MUD, GLITZ, KUNNII, METAL, POTATO, FOX]],
  ["Contributors", [MUD, COLZIC, GLITZ, KUNNII, METAL, LESTER, POTATO, FOX, ["ZeeAnimate", ""]]],
  ["Quality assurance", [MUD, COLZIC, ["GATO", "agent_maverick2"], GLITZ, ["ironbull", "ironbull307"], METAL, LESTER, ["Reddy", "sm64fan"], ["Ulyrn", "im_pancak3"], ["vector visuals", "luna20220349"]]],
  ["Content creators", [MUD, VORTEXX, LESTER]],
  ["Community moderation", [POTATO]],
  ["Special thanks", [["DieselMan999", "dieselman999"], ["feminineindividual", "trainman45"], ["JJ", "jj_bedbug22"], ["SpoonerMan", "liamspoonman"]]],
];
const LOGO = `<img class="lh-logo" src="${logoUrl}" alt="Long Haul" width="2172" height="724">`;
const brand = (sub) => `<div class="lh-brand"><div class="lh-kicker">Desert road-trip survival</div>${LOGO}${sub ? `<p class="lh-tag">${esc(sub)}</p>` : ""}</div>`;

let root = null, prefs = null, handlers = {};
let rootName = null, data = {}, stack = [];
let nowPlaying = null, message = "", gestureDone = false;
let shotInfo = null;   // the menu film's caption: { title, sub } (js/menuscene.js)
let dlgPicked = false, dlgReadyAt = 0;   // a dialogue answers once; a short guard after (re)opening absorbs double clicks
const ui = { tabs: { settings: "graphics", inventory: "pockets", controls: "driving", career: "stats", board: "trip" }, nj: { difficulty: null, seed: "", hostile: true, confirm: false, slot: "1", mode: "solo" },
slotDel: null, section: null,
code: "", login: { id: "", pass: "" },
  auth: { mode: "signin", email: "", pass: "", pass2: "", user: "" }, acc: { name: "", xid: "", xpass: "", confirmDelete: false } };

const call = (name, ...args) => { const f = handlers[name]; if (typeof f === "function") return f(...args); };
const screen = () => (stack.length ? stack[stack.length - 1] : rootName);
const units = () => (prefs && prefs.units === "mi" ? "mi" : "km");
const getPref = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), prefs);
function setPref(path, v) {
  const keys = path.split(".");
  let o = prefs;
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]] || (o[keys[i]] = {});
  o[keys[keys.length - 1]] = v;
  applyOwnPrefs();
  call("onPrefs", prefs);
}
function applyOwnPrefs() {
  document.documentElement.classList.toggle("lh-reduce-motion", !!(prefs.a11y && prefs.a11y.reduceMotion));
  root?.classList.toggle("hc", !!prefs.a11y?.highContrast);
}
let initDiffs = null;
const diffs = () => (Array.isArray(data.difficulties) && data.difficulties.length ? data.difficulties : initDiffs || DEFAULT_DIFFS);
const SAVE_ERRORS = {
  corrupt: "Your previous journey could not be read. Nothing was deleted: it has been kept as a backup, and you can start a new journey.",
  newer: "Your journey was saved by a newer version of Long Haul and cannot be opened here. It has not been changed.",
  unavailable: "This window cannot store data, so progress will not be kept after you close it. You can still play.",
};
function diffLabel(id) {
  if (id == null) return "";
  const d = [...diffs(), ...DEFAULT_DIFFS].find((x) => x.id === id || x.label === id);
  return d ? d.label : String(id);
}
// "Day 4 · 37.2 km · Survival · Pickup" from a save preview / summary object (field names read defensively).
function summaryParts(p) {
  if (!p || typeof p !== "object") return [];
  const dist = p.distance ?? p.dist ?? p.trip;
  const veh = p.vehicle ?? p.vehicleName;
  return [p.day != null ? `Day ${p.day}` : "", dist != null ? fmtDist(dist, units()) : "", diffLabel(p.difficulty ?? p.diff), veh ? String(veh) : ""].filter(Boolean);
}
function fmtStat(k, v) {
  if (typeof v !== "number") return String(v);
  if (/^(distance|driven|walked)$/.test(k)) return fmtDist(v, units());
  if (/^(money|earned|spent)$/.test(k)) return `$${Math.round(v)}`;
  if (k === "fuelUsed") return `${v.toFixed(1)} L`;
  if (k === "topSpeed") return units() === "mi" ? `${Math.round(v * 2.23694)} mph` : `${Math.round(v * 3.6)} km/h`;
  if (k === "playtime") { const m = Math.round(v / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; }
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
function achSummary() {
  const c = data.career;
  return c ? `${c.list.filter((x) => c.ach[x.id]).length} of ${c.list.length} achievements` : "";
}
function statRows(stats) {
  if (!stats) return [];
  if (Array.isArray(stats)) return stats.map((s) => (Array.isArray(s) ? [String(s[0]), String(s[1])] : [String(s.label), String(s.value)]));
  return Object.entries(stats).filter(([, v]) => v != null && typeof v !== "object")
    .map(([k, v]) => [STAT_LABELS[k] || k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()), fmtStat(k, v)]);
}
const kv = (rows) => `<dl class="lh-kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
const keys = (labels) => labels.map((l) => `<kbd>${esc(l)}</kbd>`).join("");
const k = (action) => `<kbd>${esc(bindingLabel(action))}</kbd>`;
const item = (act, label, opts = {}) =>
  `<button type="button" class="lh-item${opts.cls ? " " + opts.cls : ""}" data-act="${act}"${opts.arg != null ? ` data-arg="${esc(opts.arg)}"` : ""}${opts.focus ? " data-autofocus" : ""}><span>${esc(label)}</span>${opts.sub ? `<small>${esc(opts.sub)}</small>` : ""}</button>`;
function npContents() {
  if (!nowPlaying) return "";
  const { cover, title, artist } = nowPlaying;
  return `${cover ? `<img class="lh-cover" src="${esc(cover)}" alt="">` : icon("note")}
    <div class="lh-np-copy"><strong class="lh-track-title">${esc(title)}</strong>
      ${artist ? `<span>${esc(artist)}</span>` : ""}</div>`;
}
const shotContents = () => (shotInfo ? `<i aria-hidden="true"></i><b>${esc(shotInfo.title)}</b><span>${esc(shotInfo.sub || "")}</span>` : "");
const shotLine = () => `<div class="lh-shot" aria-hidden="true"${shotInfo ? "" : " hidden"}>${shotContents()}</div>`;
const npLine = (inline = false) => `<div class="lh-np${inline ? " lh-np-inline" : ""}"${nowPlaying ? "" : " hidden"}>${npContents()}</div>`;
const navHint = (back) => `<div class="lh-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> Select</span><span><kbd>Enter</kbd> Confirm</span>${back ? `<span><kbd>Esc</kbd> ${back}</span>` : ""}</div>`;
const panel = (title, body, opts = {}) => `
  <section class="lh-panel${opts.cls ? " " + opts.cls : ""}" role="dialog" aria-label="${esc(title)}">
    <header class="lh-head">${opts.noBack ? "" : `<button type="button" class="lh-back" data-act="back">${icon("back")}<span>${esc(opts.backLabel || "Back")}</span></button>`}<h2>${esc(title)}</h2>${opts.headExtra || ""}</header>
    ${opts.tabs || ""}
    <div class="lh-scroll">${body}</div>
    ${opts.foot || ""}
  </section>`;
const tabsBar = (id, list) => `<div class="lh-tabs" role="tablist">${list.map(([tid, label]) =>
  `<button type="button" role="tab" class="lh-tab" aria-selected="${ui.tabs[id] === tid}" data-act="tab" data-arg="${id}:${tid}">${esc(label)}</button>`).join("")}</div>`;

// Live stations in the Radio menu: what's tuned, search, genres, the list, favourites
function liveStationList(list, where, lv) {
  if (!list.length) return "";
  const on = lv.station?.id, fav = new Set(lv.favIds || []);
  return `<ul class="lh-stations">${list.map((st, i) => {
    const sub = [st.country, st.tags, st.bitrate ? `${st.bitrate} kbps` : ""].filter(Boolean).join(" · ");
    return `<li${st.id === on ? ' class="lh-on"' : ""}>
      <button type="button" class="lh-st-play" data-act="rlplay" data-arg="${where}:${i}" aria-label="Tune to ${esc(st.name)}"${st.id === on ? ' aria-current="true"' : ""}>
        <b>${st.id === on ? "▶ " : ""}${esc(st.name)}</b><span>${esc(sub)}</span></button>
      <button type="button" class="lh-st-fav" data-act="rlfav" data-arg="${where}:${i}" aria-pressed="${fav.has(st.id)}" aria-label="${fav.has(st.id) ? "Remove from" : "Add to"} favourites">${fav.has(st.id) ? "★" : "☆"}</button></li>`;
  }).join("")}</ul>`;
}
function liveRadioBody(lv) {
  const st = lv.station;
  return `
    ${rowWrap("Tuned to", st ? `<b class="lh-st-now">${esc(st.name)}</b>${esc([st.country, st.tags].filter(Boolean).join(" · "))}` : "Nothing yet. Pick a station below.", "", "")}
    <div class="lh-seedrow lh-st-search"><input type="text" id="lh-rsearch" class="lh-input" maxlength="60" autocomplete="off" spellcheck="false" placeholder="Search stations by name" value="${esc(ui.rsearch ?? lv.query ?? "")}" aria-label="Search stations">
      <button type="button" class="lh-btn lh-btn-s" data-act="rlsearch">Search</button></div>
    <div class="lh-st-tags" role="group" aria-label="Genres"><button type="button" class="lh-segb" data-act="rlpopular" aria-pressed="${!lv.tag && !lv.query}">Popular</button>${(lv.tags || []).map(([id, label]) =>
      `<button type="button" class="lh-segb" data-act="rltag" data-arg="${esc(id)}" aria-pressed="${lv.tag === id}">${esc(label)}</button>`).join("")}</div>
    ${lv.favs?.length ? `<h3 class="lh-st-h">Favourites</h3>${liveStationList(lv.favs, "f", lv)}` : ""}
    <h3 class="lh-st-h">${esc(lv.title || "Stations")}</h3>
    ${lv.loading ? `<p class="lh-help">Looking for stations…</p>` : lv.error ? `<p class="lh-help">${esc(lv.error)}</p>` : liveStationList(lv.results || [], "r", lv)}
    <p class="lh-help">Stations from the <a href="https://www.radio-browser.info" target="_blank" rel="noopener noreferrer">Radio Browser</a> directory. Seek on the car radio (${k("radioNext")}) steps through your favourites, or this list if you have none. Only stations that stream securely are shown.</p>`;
}

// ── settings controls ─────────────────────────────────────────────────────
const pct = (v) => `${Math.round(v * 100)}%`;
const FMT = { pct, deg: (v) => `${Math.round(v)}°`, x: (v) => `${Number(v).toFixed(2)}×` };
function rowWrap(label, help, control, value, id) {
  return `<div class="lh-row"><div class="lh-rl"><label${id ? ` for="${id}"` : ""}>${esc(label)}</label>${help ? `<small>${help}</small>` : ""}</div><div class="lh-rc">${control}</div><output class="lh-rv" data-out="${id || ""}">${esc(value ?? "")}</output></div>`;
}
function slider(path, label, min, max, step, fmt, help) {
  const v = Number(getPref(path) ?? min), id = `lh-p-${path.replace(/\./g, "-")}`;
  return rowWrap(label, help, `<input type="range" id="${id}" data-pref="${path}" data-fmt="${fmt}" min="${min}" max="${max}" step="${step}" value="${v}" aria-valuetext="${FMT[fmt](v)}">`, FMT[fmt](v), id);
}
function seg(path, label, options, help) {
  const cur = getPref(path);
  const b = options.map(([val, text]) => `<button type="button" class="lh-segb" data-act="seg" data-pref="${path}" data-val="${val}" aria-pressed="${cur === val}">${esc(text)}</button>`).join("");
  return rowWrap(label, help, `<div class="lh-seg" role="group" aria-label="${esc(label)}">${b}</div>`, "", `seg-${path}`);
}
function toggle(path, label, help) {
  const onv = !!getPref(path);
  return rowWrap(label, help, `<button type="button" class="lh-switch" role="switch" aria-checked="${onv}" aria-label="${esc(label)}" data-act="toggle" data-pref="${path}"><i></i></button>`, onv ? "On" : "Off", `tg-${path}`);
}

function bindingTable(groups) {
  const names = { always: "Always", drive: "Driving", foot: "On foot", photo: "Photo mode" };
  return groups.map((g) => {
    const rows = BINDINGS.filter((b) => b.group === g && !/^slot[2-6]$/.test(b.action)).map((b) =>
      b.action === "slot1" ? `<div><span>Pocket 1–6 to hands</span><span class="lh-kc"><kbd>1</kbd>–<kbd>6</kbd></span></div>`
        : `<div><span>${esc(b.desc)}</span><span class="lh-kc">${keys(bindingLabels(b))}</span></div>`).join("");
    return `<h3>${names[g]}</h3><div class="lh-binds">${rows}</div>`;
  }).join("");
}

// The two halves of the Leaderboard screen
function careerPane() {
    const c = data.career, t = ui.tabs.career;
    if (!c) return `<p class="lh-empty">No career yet.</p>`;
    let body;
    if (t === "stats") {
      const a = c.totals, cl = data.cloud;
      body = `<h3>On this browser</h3>${kv([
        ["Distance driven", fmtDist(a.distance, units())], ["Journeys", a.trips], ["Days on the road", a.days],
        ["Longest journey", fmtDist(c.best.km * 1000, units())], ["Most days in one journey", c.best.days],
        ["Places discovered", a.sites], ["Fuel bought", `${Math.round(a.litres)} L`], ["Pursuits escaped", a.escapes],
        ["Passengers delivered", a.rides], ["Time played", fmtStat("playtime", a.playTime)],
      ])}`;
      if (data.account) {
        body += `<h3>On your TopHat account</h3>` + (cl ? kv([
          ["Distance driven", fmtDist(cl.total_m, units())], ["Journeys", cl.trips], ["Longest journey", fmtDist(cl.best_m, units())],
          ["Most days in one journey", cl.best_days], ["Achievements", cl.achievements],
        ]) : `<p class="lh-empty">${data.cloud === null ? "Nothing on your account yet, or the account server can't be reached right now." : "Loading…"}</p>`)
          + `<p class="lh-help">Your account adds up journeys from every device you play on. Journeys under 0.5 km don't count.</p>`;
      } else {
        body += `<p class="lh-help">${icon("person")} Sign in from Account on the main menu to keep your career on your TopHat account and join the global leaderboard.</p>`;
      }
    } else {
      const got = c.list.filter((x) => c.ach[x.id]).length;
      body = `<p class="lh-lead">${got} of ${c.list.length} unlocked</p><ul class="lh-achs">${[...c.list].sort((x, y) => !!c.ach[y.id] - !!c.ach[x.id]).map((x) => {
        const on = !!c.ach[x.id];
        return `<li class="${on ? "lh-got" : ""}">${icon(on ? "good" : "box")}<div><b>${esc(x.name)}</b><span>${esc(x.desc)}</span></div>
          <em>${on ? esc(new Date(c.ach[x.id]).toLocaleDateString()) : "Locked"}</em></li>`;
      }).join("")}</ul>`;
    }
    return body;
}
function boardPane() {
    const kind = ui.tabs.board, b = data.board && data.board.kind === kind ? data.board : { loading: true };
    const col = { trip: "Longest journey", total: "Total distance", days: "Most days" }[kind];
    const val = (r) => (kind === "days" ? `${r.best_days} ${r.best_days === 1 ? "day" : "days"}` : fmtDist(kind === "total" ? r.total_m : r.best_m, units()));
    const row = (r, rank) => `<li class="${r.username === data.account ? "lh-me" : ""}"><b class="lh-rank${rank <= 3 ? " lh-top" : ""}">${rank}</b>
      <span>@${esc(r.username)}</span><strong>${esc(val(r))}</strong><em>${r.trips} ${r.trips === 1 ? "trip" : "trips"}</em></li>`;
    let body;
    if (b.loading) body = `<p class="lh-empty">Loading the leaderboard…</p>`;
    else if (b.error) body = `<p class="lh-empty">${icon("warn")} The leaderboard can't be reached right now. Try again later.</p>`;
    else if (!b.rows.length) body = `<p class="lh-empty">No journeys on the board yet. Sign in and drive to be the first.</p>`;
    else body = `<ol class="lh-board"><li class="lh-bhead"><b>#</b><span>Driver</span><strong>${esc(col)}</strong><em></em></li>
      ${b.rows.map((r, i) => row(r, i + 1)).join("")}${b.me ? `<li class="lh-gap" aria-hidden="true">…</li>${row(b.me, b.rank)}` : ""}</ol>`;
    body += data.account ? `<p class="lh-help">Signed in as @${esc(data.account)}. Your journeys are added as you drive.</p>`
      : `<p class="lh-help">${icon("person")} Sign in from Account on the main menu to put your journeys on the board.</p>`;
    return body;
}

// ── sidebar screens (title and pause): badge, logo, rows, footer ──
const sideRow = (act, ic, label, value, focus, arg) => `<button type="button" class="lh-ri" data-act="${act}"${arg != null ? ` data-arg="${esc(arg)}"` : ""}${focus ? " data-autofocus" : ""}>${icon(ic)}<span>${esc(label)}</span><em>${value ? esc(value) : ""}</em>${icon("chevron", "lh-ri-chev")}</button>`;
const sideHead = (sub) => `<div class="lh-side-brand"><b>TopHat</b><span>Interactive</span></div><h1 class="lh-side-logo">${LOGO}</h1><div class="lh-side-sub">${esc(sub)}</div>`;
const sideFoot = (extra = "") => `<footer class="lh-side-foot">${extra}<div class="lh-side-ver">V${esc(CHANGELOG[0].version)} · TopHat Interactive · 2026</div></footer>`;
const deckCard = (label, body, cls = "") => `<div class="lh-dcard${cls}"><small>${esc(label)}</small>${body}</div>`;
const songCard = () => `<button type="button" class="lh-dcard lh-dcard-np" data-act="skiptrack" title="Skip to the next song" aria-label="Now playing – skip to the next song"><small>Now playing<i>Skip ${icon("skip")}</i></small><div class="lh-np"${nowPlaying ? "" : " hidden"}>${npContents()}</div></button>`;
const slotName = (id) => (id === "convoy" ? "Convoy journey" : `Slot ${id}`);
// The slot a New Journey goes into: the one asked for, else the first empty one, else slot 1
const firstFree = () => ((data.slots || []).find((x) => !x.save) || { id: "1" }).id;

// ── screens ───────────────────────────────────────────────────────────────
const SCREENS = {
  gate: () => `<div class="lh-col lh-gate lh-studio-splash">
    <img src="${new URL("../../assets/branding/tophat-interactive.png", import.meta.url).href}" width="1200" height="328" alt="TopHat Interactive">
    <button type="button" class="lh-gatebtn" data-act="gate" data-autofocus><span>Click or press any key to start</span></button>
  </div>`,

  loading: () => `<div class="lh-col lh-loading">${brand()}
    <div class="lh-load" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Loading">
      <div class="lh-loadbar"><i></i></div>
      <div class="lh-loadrow"><span class="lh-loadlabel"></span><b class="lh-loadpct"></b></div>
      <p class="lh-help lh-loading-tip" role="status"></p>
    </div></div>`,

  // The title screen over the menu film (js/menuscene.js): a dark sidebar on the left – studio badge, title, the menu
  // as one list of rows (icon, label, value or chevron; the selected row boxed), version footer – and over the film on
  // the right a few cards: the journey, what's on screen, what's playing, and road tips.
  main() {
    const s = data.save, cs = data.cloudSave, parts = summaryParts(s), cparts = cs ? summaryParts(cs) : [];
    const ver = "V" + CHANGELOG[0].version, row = sideRow;
    let h = `<aside class="lh-side">${sideHead("TopHat Interactive 2026")}`;
    if (data.saveError) {
      h += `<div class="lh-alert" role="alert">${icon("warn")}<p>${esc(SAVE_ERRORS[data.saveError] || (typeof data.saveError === "string" ? data.saveError : SAVE_ERRORS.corrupt))}</p></div>`;
    }
    // Three doors – Play, Settings, What's New – each opening its own menu beneath it when chosen
    const sec = ui.section, open = (id) => sec === id;
    const head = (id, ic, label, value) => `<button type="button" class="lh-ri lh-ri-sec${open(id) ? " lh-open" : ""}" data-act="section" data-arg="${id}" aria-expanded="${open(id)}"${!sec && id === "play" ? " data-autofocus" : ""}>${icon(ic)}<span>${esc(label)}</span><em>${value ? esc(value) : ""}</em>${icon("chevron", "lh-ri-chev")}</button>`;
    const sub = (act, label, value, focus, arg) => sideRow(act, "next", label, value, focus, arg).replace('class="lh-ri"', 'class="lh-ri lh-ri-sub"');
    h += `<nav class="lh-side-nav" aria-label="Main menu">`;
    h += head("play", "play", "Play", s ? (data.saveSlot ? slotName(data.saveSlot) : "") : "");
    if (open("play")) {
      h += `<div class="lh-sub" role="group" aria-label="Play">`;
      // Continue: the slot played most recently (cloudSave: slot 1's journey on the account, when newer or different)
      if (s) h += sub("continue", "Continue", data.saveSlot ? slotName(data.saveSlot) : parts[0] || "", true, data.saveSlot);
      if (cs && !cs.same) h += sub("continuecloud", s ? "Continue (account)" : "Continue", cparts[0] || "", !s);
      h += sub("play", "Singleplayer", `${(data.slots || []).filter((x) => x.save).length}/3`, !s && !cs);
      if (data.prologueReady) h += sub("prologue", "The Way Back", data.prologue && data.prologue.mission ? data.prologue.mission : "Story");
      h += sub("convoy", "Convoy", data.convoySave ? "Saved" : "");
      if (data.dev) h += sub("devmap", "Dev Map", "Test");
      h += `</div>`;
    }
    h += head("settingsec", "gear", "Settings", "");
    if (open("settingsec")) h += `<div class="lh-sub" role="group" aria-label="Settings">${sub("settings", "Settings", "", true)}${sub("controls", "Controls", "")}${sub("account", "Account", data.account ? "@" + data.account : "Sign in")}</div>`;
    h += head("newsec", "sparkle", "What's New", ver);
    if (open("newsec")) h += `<div class="lh-sub" role="group" aria-label="What's New">${sub("whatsnew", "Patch notes", ver, true)}${sub("leaderboard", "Career", data.career ? `${data.career.list.filter((x) => data.career.ach[x.id]).length}/${data.career.list.length}` : "")}${desktop.app ? "" : sub("download", "Download", "")}${sub("credits", "Credits", "")}</div>`;
    if (data.hostAvailable) h += `<i class="lh-side-rule" aria-hidden="true"></i>` + row("host", "back", "Return to host", "");
    h += `</nav>${sideFoot(`<div class="lh-side-links"><button type="button" class="lh-link" data-act="account">${icon("person")}<span>${data.account ? `@${esc(data.account)}` : "Sign in"}</span></button>
        <button type="button" class="lh-link" data-act="credits"><span>Credits</span></button></div>`)}</aside>`;
    // The deck over the film
    const jp = s ? parts : cs ? cparts : [];
    const card = deckCard;
    const tips = [["fuel", "Keep fuel, oil and coolant topped up before a long stretch."], ["thirst", "Carry food and water: towns are far apart out here."],
      ["dust", "Soft sand bogs a spinning truck. Ease off and rock it free."], ["person", "Stop beside a hitchhiker and press E to talk."]];
    h += `<section class="lh-deck" aria-label="Journey">
      <div class="lh-dgrid">
        ${card(s && data.saveSlot ? `Last played · ${slotName(data.saveSlot)}` : "Current journey", jp.length ? `<b>${esc(jp[0])}</b><span>${jp.slice(1).map(esc).join(" · ")}</span>` : `<b>—</b><span>No journey yet</span>`)}
        ${card("Now showing", `<div class="lh-shot"${shotInfo ? "" : " hidden"}>${shotContents()}</div>`)}
        ${songCard()}
      </div>
      <div class="lh-dcard lh-tips"><small>${icon("road")}On the road</small><ul>${tips.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join("")}</ul></div>
    </section>`;
    return h;
  },

  // Play: the three save slots – carry on, start over or clear each one
  play() {
    const list = data.slots || [], last = data.saveSlot;
    const cards = list.map((x) => {
      const p = x.save, parts = summaryParts(p), when = p && p.at ? new Date(p.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
      const head = `<div class="lh-slot-head"><b>${esc(slotName(x.id))}</b>${x.id === "1" ? `<small>${icon("person")} syncs with your TopHat account</small>` : ""}</div>`;
      if (ui.slotDel === x.id) return `<div class="lh-slot lh-slot-del">${head}<p class="lh-lead">Delete this journey${parts.length ? ` (${parts.slice(0, 2).map(esc).join(" · ")})` : ""}? This can't be undone.</p>
        <div class="lh-btns"><button type="button" class="lh-btn" data-act="slotdelno" data-autofocus>Keep it</button><button type="button" class="lh-btn lh-danger" data-act="slotdelyes" data-arg="${x.id}">Delete</button></div></div>`;
      if (!p) return `<div class="lh-slot lh-slot-empty">${head}<p>${x.error ? `${icon("warn")} ${esc(SAVE_ERRORS[x.error] || "This journey couldn't be read.")}` : "Empty"}</p>
        <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="slotnew" data-arg="${x.id}"${!last && x.id === firstFree() ? " data-autofocus" : ""}>${icon("play")}<span>New journey</span></button></div></div>`;
      return `<div class="lh-slot">${head}<p class="lh-slot-sum">${parts.map(esc).join(" <i>·</i> ")}</p>${when ? `<p class="lh-help">Last played ${esc(when)}</p>` : ""}
        <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="slotplay" data-arg="${x.id}"${x.id === last ? " data-autofocus" : ""}>${icon("play")}<span>Continue</span></button>
        <button type="button" class="lh-btn" data-act="slotnew" data-arg="${x.id}">Start over</button>
        <button type="button" class="lh-btn lh-btn-s lh-quietbtn" data-act="slotdel" data-arg="${x.id}" aria-label="Delete ${esc(slotName(x.id))}">${icon("x")}<span>Delete</span></button></div></div>`;
    }).join("");
    return panel("Play", `<p class="lh-lead">Singleplayer journeys. Each slot keeps its own road, truck and supplies.</p>
      <div class="lh-slots">${cards}</div>
      <p class="lh-help">Convoy journeys are kept separately: start or continue one from Convoy on the main menu.</p>`, { foot: navHint("Back") });
  },

  // Paused: the same sidebar as the title screen over the stilled world, with the journey on cards to the right
  pause() {
    const j = data.journey || {}, c = data.convoy || {};
    let h = `<aside class="lh-side">${sideHead("Paused")}<nav class="lh-side-nav" aria-label="Pause menu">`
      + sideRow("resume", "play", "Resume", "", true);
    // Convoy only belongs to a convoy journey (started from the main menu)
    if (data.convoySession) h += sideRow("convoy", "car", "Convoy", c.code ? c.code : "Offline");
    h += sideRow("radio", "note", "Radio", data.music?.library?.name || "")
      + sideRow("controls", "pad", "Controls", "") + sideRow("settings", "gear", "Settings", "")
      + `<i class="lh-side-rule" aria-hidden="true"></i>` + sideRow("savemenu", "back", "Save & quit", "Menu");
    h += `</nav>${sideFoot(`<p class="lh-side-note">${data.saved === false ? `${icon("warn")} Your journey could not be saved: this window cannot store data. Leaving now loses your progress.`
      : "Your journey saves automatically."}</p>`)}</aside>`;
    h += `<section class="lh-deck" aria-label="Journey"><div class="lh-dgrid">
      ${deckCard("Current journey", `<b>Day ${esc(j.day ?? "")}</b><span>${esc([j.distance != null ? fmtDist(j.distance, units()) : "", j.diff].filter(Boolean).join(" · "))}</span>`)}
      ${deckCard("Saved in", `<b>${esc(j.slot || "")}</b><span>${esc(j.vehicle || "")}</span>`)}
      ${songCard()}
    </div></section>`;
    return h;
  },

  radio() {
    const m = data.music, lv = m?.live || {}, isLive = lv.source === "live";
    const source = m?.library?.name || (m?.radio ? "Soundtrack" : "No station selected");
    const count = m?.radio ? `${m.library?.streamed ? "Streaming · " : ""}${m.radio.toLocaleString()} tracks` : "";
    const srcSeg = `<div class="lh-seg" role="group" aria-label="Radio source">${[["music", "My music"], ["live", "Live stations"]].map(([v, t]) =>
      `<button type="button" class="lh-segb" data-act="rlsource" data-arg="${v}" aria-pressed="${(isLive ? "live" : "music") === v}">${t}</button>`).join("")}</div>`;
    return panel("Radio", `
      ${toggle("radio", "Radio power", `While seated, turn on the ignition and press ${k("radioPower")} to toggle.`)}
      ${slider("vol.music", "Music volume", 0, 1, 0.05, "pct")}
      ${rowWrap("Source", "Your own music, or real radio stations streaming live from around the world.", srcSeg, "", "seg-radiosource")}
      ${isLive ? liveRadioBody(lv) : `
      ${rowWrap("Station", esc(source), `<button type="button" class="lh-btn lh-btn-s" data-act="radiofolder">Choose music folder</button>`, count)}
      ${m?.radio ? `<div class="lh-btns"><button type="button" class="lh-btn lh-btn-s" data-act="skipcartrack">${icon("skip")}<span>Next track</span></button></div>` : ""}`}
      ${npLine(true)}
      <p class="lh-msg" role="status">${esc(message)}</p>
    `, { foot: navHint("Back") });
  },

  newjourney() {
    const nj = ui.nj, list = diffs();
    if (!list.some((d) => d.id === nj.difficulty)) nj.difficulty = (list.find((d) => d.id === (data.difficulty || "survival")) || list[Math.min(1, list.length - 1)]).id;
    const convoyMode = nj.mode === "convoy", where = convoyMode ? "your convoy journey" : `the journey in ${slotName(nj.slot)}`;
    const saved = convoyMode ? data.convoySave : ((data.slots || []).find((x) => x.id === nj.slot) || {}).save || (nj.slot === "1" ? data.cloudSave : null), parts = summaryParts(saved);
    if (nj.confirm) {
      return panel("Replace your journey?", `
        <div class="lh-confirm">${icon("warn")}<div><p class="lh-lead">This replaces ${where}${parts.length ? `: <b>${parts.slice(0, 2).map(esc).join(" · ")}</b>` : ""}.</p>
        <p>The saved journey is overwritten as soon as the new one starts. This cannot be undone.</p></div></div>
        <div class="lh-btns"><button type="button" class="lh-btn" data-act="cancelconfirm" data-autofocus>Keep my journey</button>
        <button type="button" class="lh-btn lh-danger" data-act="confirmstart">Replace and start</button></div>`, { cls: "lh-narrow" });
    }
    const cards = list.map((d) => `<button type="button" class="lh-card" data-act="diff" data-arg="${esc(d.id)}" aria-pressed="${d.id === nj.difficulty}">
      <b>${esc(d.label)}</b><span>${esc(d.desc || "")}</span><em>${d.id === nj.difficulty ? "Selected" : "Select"}</em></button>`).join("");
    return panel(convoyMode ? "Host a Convoy" : `New Journey · ${slotName(nj.slot)}`, `
      ${convoyMode ? `<p class="lh-lead">A new journey for you and your friends. It's kept in its own convoy slot, apart from your singleplayer journeys, and gets a code to share as soon as it starts.</p>` : ""}
      <h3>Difficulty</h3><div class="lh-cards" role="group" aria-label="Difficulty">${cards}</div>
      <h3>Strangers</h3>
      ${rowWrap("Hostile encounters", "Off: strangers are peaceful – no robberies, pursuits or capture.",
        `<button type="button" class="lh-switch" role="switch" aria-checked="${nj.hostile}" aria-label="Hostile encounters" data-act="hostile"><i></i></button>`, nj.hostile ? "On" : "Off", "nj-hostile")}
      <h3><label for="lh-seed">World seed</label></h3>
      <div class="lh-seedrow"><input type="text" id="lh-seed" class="lh-input" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Leave blank for a random world" value="${esc(nj.seed)}">
        <button type="button" class="lh-btn lh-btn-s" data-act="randseed">${icon("dice")}<span>Randomise</span></button></div>
      <p class="lh-help">Words or numbers. The same seed always builds the same road, places and loot.</p>
      ${saved ? `<p class="lh-help lh-warnline">${icon("warn")}<span>There's already ${where}${parts.length ? ` (${parts.slice(0, 2).map(esc).join(" · ")})` : ""}. Starting a new one replaces it – you will be asked to confirm.</span></p>` : ""}
      <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="start" data-autofocus>${convoyMode ? "Start convoy" : "Start journey"}</button></div>`,
    { foot: navHint("Back") });
  },

  prologue() {
    const saved=data.prologue;
    if(ui.prologueConfirm) return panel("Restart the prologue?", `<p>This replaces only The Way Back prologue save. Your free-roam journey is kept.</p><div class="lh-btns"><button class="lh-btn lh-primary" data-act="restartprologue">Restart prologue</button><button class="lh-btn" data-act="cancelprologue">Cancel</button></div>`);
    return panel("The Way Back", `<p class="lh-lead">Prologue · Before the Dust</p><p>Meet Cal and Grevyn, enter government service, uncover the evidence, and attempt the evacuation. Explore Westhaven and Drywell via Highway 9 and the original highway.</p><div class="lh-btns">${saved?`<button class="lh-btn lh-primary" data-act="continueprologue">Continue · ${esc(saved.mission)}</button>`:""}<button class="lh-btn" data-act="newprologue">${saved?"Restart":"Start"} prologue</button></div><p class="lh-help">Four missions. Later chapters are in development. J opens objectives and object hints; Enter advances dialogue, hold Enter to skip a cutscene.</p>`);
  },
  // In-game campaign journal: the mission and its objectives, hints on request, tapes to replay, notes and chapters
  journal() {
    const m = data.mission || {}, ch = m.chapter;
    const objs = (m.objectives || []).map((o) => `<li class="lh-obj${o.done ? " lh-done" : ""}">${icon(o.done ? "good" : "next")}<span>${esc(o.text)}${o.optional ? " <small>(optional)</small>" : ""}${o.hint ? `<small class="lh-hint">${esc(o.hint)}</small>` : ""}</span></li>`).join("");
    const tapes = (data.tapes || []).map((t) => `<li><button type="button" class="lh-btn lh-btn-s" data-act="tape" data-arg="${esc(t.key)}">${icon("note")}<span>${esc(t.title)}</span></button></li>`).join("");
    const notes = (data.journal || []).map((j) => `<li>“${esc(j.text)}”<small>Day ${esc(j.day)} · ${esc(j.mission)}</small></li>`).join("");
    const chapters = (data.chapters || []).map((c) => `<li class="lh-campch"><b>${c.n}. ${esc(c.title)}</b><small>${c.missions.map((x) => `${x.done ? "✓" : x.current ? "▸" : "·"} ${esc(x.title)}${x.playable ? "" : " (in development)"}`).join(" · ")}</small></li>`).join("");
    return panel("Journal", `
      <p class="lh-tag">${esc(data.weekday || "")} · day ${esc(data.day)}</p>
      ${m.playable ? `<h3>${ch ? `Chapter ${ch.n} · ${esc(ch.title)}: ` : ""}${esc(m.title || "")}</h3><ul class="lh-objs">${objs}</ul>
        ${data.help ? "" : `<div class="lh-btns"><button type="button" class="lh-btn lh-btn-s" data-act="camphelp">${icon("info")}<span>I'm stuck: show hints</span></button></div>`}`
      : `<p class="lh-lead">${data.ended ? "That's everything playable in the campaign for now. The next chapter is still being built; the road is yours until then." : ""}</p>`}
      ${tapes ? `<h3>Tapes</h3><ul class="lh-tapes">${tapes}</ul>` : ""}
      ${notes ? `<h3>Notes</h3><ul class="lh-notes">${notes}</ul>` : ""}
      <h3>${esc(data.title || "The Way Back")}</h3><ol class="lh-campchs">${chapters}</ol>`, {
      cls: "lh-over", backLabel: "Close",
      foot: `<div class="lh-keys" aria-hidden="true"><span>${k("journal")} / <kbd>Esc</kbd> Close</span></div>`,
    });
  },

  // A roadside conversation: who speaks, what they say, and the replies as a list. Never dismissable without a reply.
  dialogue() {
    const choices = dlgChoices(), hasBack = choices.some((c) => c.id === "back" && !c.disabled);
    const speaker = data.speaker || "Stranger", lines = Array.isArray(data.lines) ? data.lines : data.lines ? [data.lines] : [];
    const first = choices.findIndex((c) => !c.disabled && !c.danger && c.id !== "back"), auto = first >= 0 ? first : choices.findIndex((c) => !c.disabled);
    const rows = choices.map((c, i) => `<button type="button" class="lh-choice${c.danger ? " lh-risk" : ""}" data-act="choice" data-arg="${esc(c.id)}"${c.disabled ? ` aria-disabled="true"` : ""}${i === auto ? " data-autofocus" : ""}>
        ${i < 9 ? `<kbd aria-hidden="true">${i + 1}</kbd>` : `<kbd aria-hidden="true">·</kbd>`}
        <span class="lh-cl"><b>${esc(c.label)}</b>${c.danger ? `<em class="lh-tagrisk">${icon("warn")}Risky</em>` : ""}
          ${c.detail ? `<small>${esc(c.detail)}</small>` : ""}${c.disabled ? `<small class="lh-why">${icon("x")}<span>Not possible: ${esc(c.disabled === true ? "unavailable" : c.disabled)}</span></small>` : ""}</span>
        ${c.cost != null && c.cost !== "" ? `<span class="lh-cost"><i>Cost</i><b>${esc(c.cost)}</b></span>` : ""}</button>`).join("");
    return `<section class="lh-panel lh-over lh-narrow lh-dlg" role="dialog" aria-label="Conversation with ${esc(speaker)}">
      <header class="lh-dlghead"><span class="lh-face" aria-hidden="true">${icon("person")}</span>
        <div><div class="lh-kicker">${esc(data.role || "Stranger")}</div><h2>${esc(speaker)}</h2></div></header>
      <div class="lh-scroll">
        <div class="lh-said">${lines.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
        ${data.note ? `<p class="lh-dlgnote" role="status">${icon("warn")}<span>${esc(data.note)}</span></p>` : ""}
        <h3 id="lh-dlg-q">Your answer</h3>
        <div class="lh-choices" role="group" aria-labelledby="lh-dlg-q">${rows}</div>
      </div>
      <div class="lh-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> Select</span><span><kbd>Enter</kbd> Answer</span>${choices.length > 1 ? `<span><kbd>1</kbd>–<kbd>${Math.min(9, choices.length)}</kbd> Quick answer</span>` : ""}${hasBack ? `<span><kbd>Esc</kbd> ${esc(choices.find((c) => c.id === "back").label)}</span>` : ""}</div>
    </section>`;
  },

  settings() {
    const t = ui.tabs.settings;
    let body = "";
    if (t === "graphics") {
      const fsOk = !!document.fullscreenEnabled, fs = !!document.fullscreenElement;
      body = seg("quality", "Quality", [["auto", "Auto"], ["high", "High"], ["lite", "Lite"]],
        "Auto switches to Lite when the frame rate stays low. Quality only changes rendering cost (resolution, shadows, distant decoration). It never changes the world, loot or physics.")
        + rowWrap("Fullscreen", fsOk ? "" : "Not available in this window.",
          `<button type="button" class="lh-switch" role="switch" aria-checked="${fs}" aria-label="Fullscreen" data-act="fullscreen"${fsOk ? "" : " disabled"}><i></i></button>`, fs ? "On" : "Off", "fs");
    } else if (t === "camera") {
      body = slider("fov", "Field of view", 55, 100, 1, "deg")
        + slider("camMotion", "Camera motion", 0, 1.5, 0.05, "pct", "Head bob, suspension sway and engine vibration. 0% keeps the camera still.")
        + seg("camera", "Default driving camera", [["cab", "Cab"], ["chase", "Chase"]], `Switch any time while driving with ${k("camera")}.`)
        + slider("chaseZoom", "Chase camera distance", 0.5, 2.5, 0.05, "x", `Also the mouse wheel, or ${k("camZoomIn")} / ${k("camZoomOut")}, while driving in chase view.`);
    } else if (t === "controls") {
      body = slider("sens", "Mouse sensitivity", 0.3, 2.5, 0.05, "x")
        + toggle("invertY", "Invert mouse Y")
        + seg("gearbox", "Gearbox", [["auto", "Automatic"], ["manual", "Manual"]], `Manual: ${k("shiftUp")} shifts up, ${k("shiftDown")} shifts down. ${k("gearMode")} switches while driving.`)
        + seg("units", "Speed & distance", [["km", "KM/H"], ["mi", "MPH"]])
        + `<div class="lh-bindwrap"><p class="lh-help">Key bindings (fixed in this version)</p>${bindingTable(["always", "drive", "foot", "photo"])}</div>`;
    } else if (t === "hud") {
      body = slider("hud.scale", "HUD size", 0.75, 1.5, 0.05, "pct", "Small windows cap the size so panels never overlap.")
        + slider("hud.opacity", "HUD opacity", 0.3, 1, 0.05, "pct")
        + seg("hud.show", "HUD visibility", [["full", "Full"], ["minimal", "Minimal"], ["off", "Off"]], "Minimal keeps speed, fuel, low vitals, interaction prompts and critical warnings.")
        + toggle("hud.critical", "Always show critical warnings", "Shown even when the HUD is off.")
        + toggle("hud.help", "Show control hints");
    } else if (t === "audio") {
      const m = data.music;
      body = slider("vol.master", "Master volume", 0, 1, 0.05, "pct")
        + slider("vol.music", "Music", 0, 1, 0.05, "pct")
        + slider("vol.sfx", "Engine & effects", 0, 1, 0.05, "pct")
        + slider("vol.ambience", "Ambience", 0, 1, 0.05, "pct")
        + slider("vol.speech", "Character voices", 0, 1, 0.05, "pct")
        + slider("vol.voice", "Convoy voice chat", 0, 1, 0.05, "pct")
        + seg("voiceMode", "Your microphone", [["open", "Open mic"], ["ptt", "Push to talk"]], `Push to talk: hold ${k("talk")} while you speak.`)
        + toggle("muted", "Mute all sound", "Silences music, engine, effects and ambience.")
        + toggle("radio", "Radio", "Plays the soundtrack while you travel.")
        + rowWrap("Soundtrack", "", m && m.tracks === 0
          ? `<span class="lh-empty">No soundtrack files installed</span>`
          : `<button type="button" class="lh-btn lh-btn-s" data-act="radionext">${icon("skip")}<span>Next track</span></button>`, "", "trk")
        + npLine(true);
    } else {
      body = toggle("a11y.reduceMotion", "Reduce motion", "Turns off menu and HUD animation and blinking. Your system setting is respected as well.")
        + toggle("a11y.highContrast", "High-contrast HUD", "Solid black plates, white text and stronger borders.");
    }
    return panel("Settings", body, {
      tabs: tabsBar("settings", [["graphics", "Graphics"], ["camera", "Camera"], ["controls", "Controls"], ["hud", "HUD"], ["audio", "Audio"], ["a11y", "Accessibility"]]),
      foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> Select</span><span><kbd>←</kbd><kbd>→</kbd> Change</span><span><kbd>Esc</kbd> Back</span></div>`,
    });
  },

  controls() {
    const t = ui.tabs.controls;
    let body = "";
    if (t === "driving") {
      body = `<p class="lh-lead">Open a door with ${k("use")}, then look at the seat and press ${k("use")} to get in. ${k("door")} closes it again from inside; it swings shut by itself once you drive off. Turn the key with ${k("ignition")}, then hold ${k("throttle")}. Release the parking brake (${k("parkingBrake")}) first.</p>
        <ul class="lh-list"><li>The engine needs fuel, a charged battery and an engine in the bay. Watch the warning lights in the bottom-right corner.</li>
        <li>${k("brake")} brakes, and reverses once you have stopped. ${k("handbrake")} locks the rear wheels.</li>
        <li>Automatic gearbox by default. ${k("gearMode")} switches to manual: ${k("shiftUp")} up, ${k("shiftDown")} down.</li>
        <li>Stuck or on your roof? ${k("recover")} puts the vehicle back on its wheels.</li></ul>${bindingTable(["drive"])}`;
    } else if (t === "foot") {
      body = `<p class="lh-lead">Look with the mouse. The crosshair opens into a ring when you can interact; the prompts beside it show exactly which key does what.</p>
        <ul class="lh-list"><li>${k("use")} is the main action, ${k("alt")} the second one. Some actions need the key held – a bar fills while you hold.</li>
        <li>A greyed prompt tells you what is missing, for example a tool.</li></ul>${bindingTable(["foot", "always"])}`;
    } else if (t === "cargo") {
      body = `<p class="lh-lead">Everything you find is a physical object. Small things go in your six pockets; bulky things are carried in your hands, one at a time.</p>
        <ul class="lh-list"><li>${k("grab")} picks up what you are looking at and puts it down again. ${k("throw")} throws it.</li>
        <li>Hold ${k("rotate")} and move the mouse to turn the item in your hands.</li>
        <li>${k("stow")} moves the held item into a pocket if it fits, or takes the selected pocket item into your hands.</li>
        <li>${k("slot1")}–${k("slot6")} take that pocket's item into your hands; press the same key again to put it away, or another to swap. The mouse wheel only selects a pocket. ${k("consume")} eats, drinks or uses the selected item.</li>
        <li><b>Securing cargo:</b> aim a held item at a truck bed or boot floor. An outline shows where it will sit; put it down to secure it. Secured cargo rides with the vehicle and does not fall out. Pick it up to free it.</li></ul>`;
    } else if (t === "maint") {
      body = `<p class="lh-lead">The truck is worn. Keep an eye on the gauges and carry spares.</p>
        <dl class="lh-dl">
        <div><dt>${icon("fuel")}Fuel</dt><dd>Hold a fuel can, aim at the filler cap and hold ${k("use")} to pour. At a station pump, hold ${k("use")} to fill the nearest parked vehicle or the can in your hands; it costs money.</dd></div>
        <div><dt>${icon("oil")}Oil</dt><dd>Open the hood, read the dipstick and pour oil into the filler. Running low on oil ruins the engine.</dd></div>
        <div><dt>${icon("coolant")}Coolant</dt><dd>Top up at the radiator cap with the hood open. If the temperature warning shows, stop and let the engine cool.</dd></div>
        <div><dt>${icon("tyre")}Tyres</dt><dd>A flat or missing wheel stops you. You need a jack to take a wheel off and fit another.</dd></div>
        <div><dt>${icon("battery")}Battery</dt><dd>A dead battery will not crank the engine. It charges while the engine runs. Swap it with a wrench, hood open.</dd></div>
        <div><dt>${icon("engine")}Engine & radiator</dt><dd>Removed and fitted with a wrench, hood open. Parts must fit the vehicle. A repair kit restores engine and body condition.</dd></div>
        </dl><p class="lh-help">Open the inventory (${k("inventory")}) and choose Vehicle to see the condition of every part.</p>`;
    } else if (t === "strangers") {
      body = `<p class="lh-lead">You are not alone out here. Most people on the road want a lift or a few dollars; some want everything you have.</p>
        <dl class="lh-dl">
        <div><dt>${icon("person")}Hitchhikers</dt><dd>Stop beside someone with a thumb out and press ${k("talk")} from the driver's seat, or walk up and press ${k("use")}. They tell you where they are going and what they offer. Take them or leave them – a passenger needs a free seat and gets out at the destination, or when you ask.</dd></div>
        <div><dt>${icon("warn")}Roadblocks</dt><dd>Warning signs come first. When the leader waves you down you can <b>pay</b> what is asked, <b>refuse</b>, <b>back away</b> the way you came, <b>ram</b> the barricade or <b>go around</b> through the desert. Every price is shown before you agree, and paying settles it for good.</dd></div>
        <div><dt>${icon("body")}Pursuit</dt><dd>Force your way past and they come after you in their cars. They give up only when they cannot drive on: out-drive them until they crash, roll, get stuck or break down. The plate at the top of the screen counts who is still chasing.</dd></div>
        <div><dt>${icon("heart")}Capture</dt><dd>Stopped or on foot with a pursuer beside you, you are caught. That can cost supplies, money, health – or the journey.</dd></div>
        </dl><p class="lh-help">Prefer a quiet road? Turn off “Hostile encounters” when you start a new journey: strangers stay peaceful.</p>`;
    } else {
      body = `<p class="lh-lead">Health, food, water and energy appear in the lower-left corner when they run low. Check Condition in Inventory to see all four at any time.</p>
        <ul class="lh-list"><li>Eat and drink what you scavenge or buy. Select it in your pockets and press ${k("consume")}, or use it from the inventory.</li>
        <li>Sleep restores energy: use a bed, or ${k("sleep")} in the cab.</li>
        <li>Medkits and bandages restore health. Starving, dehydration and crashes take it away.</li>
        <li>Search houses, garages, wrecks and containers. Shop counters sell supplies, fluids and parts.</li>
        <li>Heat, dust and storms change how far you can see and how hard the engine works.</li>
        <li>The journey saves automatically.</li></ul>`;
    }
    return panel("Controls / How to Play", body, {
      tabs: tabsBar("controls", [["driving", "Driving"], ["foot", "On foot"], ["cargo", "Carrying & cargo"], ["maint", "Maintenance"], ["survival", "Survival"], ["strangers", "Strangers"]]),
      foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>←</kbd><kbd>→</kbd> Section</span><span><kbd>Esc</kbd> Back</span></div>`,
    });
  },

  // Your career on the left, the global leaderboard on the right (stacked on narrow windows)
  leaderboard() {
    return panel("Career", `<div class="lh-split">
      <section class="lh-pane" aria-label="Your career"><h3>Your career</h3>${tabsBar("career", [["stats", "Stats"], ["achievements", "Achievements"]])}<div class="lh-panebody">${careerPane()}</div></section>
      <section class="lh-pane" aria-label="Global leaderboard"><h3>Global leaderboard</h3>${tabsBar("board", [["trip", "Longest journey"], ["total", "Total distance"], ["days", "Most days"]])}<div class="lh-panebody">${boardPane()}</div></section>
    </div>`, { cls: "lh-wide", foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>←</kbd><kbd>→</kbd> Tab</span><span><kbd>Esc</kbd> Back</span></div>` });
  },

  // Multiplayer: start one (pause menu), join one by code, or see who is in yours
  convoy() {
    const c = data.convoy || {};
    let body;
    if (c.code) {
      const rows = (c.members || []).map((m) => `<li><b>@${esc(m.name)}${m.paused ? ` <i class="lh-paused" role="img" aria-label="paused"></i>` : ""}${m.voice ? ` <i class="lh-vc${m.speaking ? " lh-vc-talk" : ""}" role="img" aria-label="on voice"></i>` : ""}</b><span>${esc(m.where)}</span><em>${m.paused ? "paused" : m.voice ? (m.connected ? "on voice" : c.voice && c.voice.on ? "connecting voice…" : "on voice") : ""}</em></li>`).join("");
      body = `<p class="lh-lead">Your convoy code</p><div class="lh-code" tabindex="0" data-autofocus aria-label="Convoy code ${esc(c.code.split("").join(" "))}">${esc(c.code)}</div>
        <p class="lh-help">Friends join from their main menu → Convoy → Join with a code. Up to 6 drivers.</p>
        <h3>Drivers</h3><ul class="lh-tracks"><li><b>@${esc(c.me)}</b><span>you</span><em></em></li>${rows}</ul>
        ${c.status !== "joined" ? `<p class="lh-help">${icon("warn")} ${c.status === "reconnecting" ? "Connection lost. Reconnecting…" : "Connecting…"}</p>` : ""}
        <h3>Voice chat</h3>
        ${c.voice.on ? `<p class="lh-help">${c.voice.muted ? `${icon("warn")} Your microphone is muted.` : c.voice.mode === "ptt" ? `Push to talk: hold ${k("talk")} while you speak.` : "Open mic: everyone with voice on hears you."}</p>
          <div class="lh-btns"><button type="button" class="lh-btn" data-act="voicemute">${c.voice.muted ? "Unmute mic" : "Mute mic"}</button>
          <button type="button" class="lh-btn" data-act="voicemode">${c.voice.mode === "ptt" ? "Use open mic" : "Use push to talk"}</button>
          <button type="button" class="lh-btn" data-act="voiceoff">Turn voice off</button></div>`
        : `<p class="lh-help">Talk to the rest of the convoy. Your browser will ask to use the microphone.</p>
          ${c.voice.error ? `<p class="lh-help lh-warnline">${icon("warn")}<span>${c.voice.error === "denied" ? "The microphone was blocked. Allow it for this site in your browser and try again." : "Voice chat doesn't work in this browser."}</span></p>` : ""}
          <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="voiceon">Turn voice on</button></div>`}
        ${c.msg ? `<p class="lh-msg">${esc(c.msg)}</p>` : ""}
        <div class="lh-btns"><button type="button" class="lh-btn lh-danger" data-act="convoyleave">Leave convoy</button></div>`;
    } else {
      body = `<p class="lh-lead">Drive the same road with friends. You see each other's vehicles and where everyone is.</p>
        <ul class="lh-list"><li>Everyone keeps their own supplies, loot, strangers and damage. Only where you are is shared.</li>
        <li>Other drivers are see-through to collisions: you can't crash into each other.</li></ul>`;
      const cs = data.convoySave, cparts = summaryParts(cs);
      if (c.inJourney && c.session && !c.dev) {
        // Back on the convoy's road after leaving it: open it again
        body += `<h3>Reopen the convoy</h3><p class="lh-help">Get a new code to share. Friends who join appear right behind you on this road.</p>
          <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="convoyhost" data-autofocus>Open convoy</button></div>`;
      } else if (c.inJourney) {
        body += `<p class="lh-help">${icon("info")} ${c.dev ? "Convoys aren't available on the Dev Map." : "Convoys start from the main menu: Convoy → Host a convoy. They're kept apart from your singleplayer journeys."}</p>`;
      } else {
        body += `<h3>Host a convoy</h3>`
          + (cs ? `<div class="lh-slot"><div class="lh-slot-head"><b>Your convoy journey</b></div><p class="lh-slot-sum">${cparts.map(esc).join(" <i>·</i> ")}</p>
            <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="convoycontinue" data-autofocus>${icon("play")}<span>Continue and host</span></button>
            <button type="button" class="lh-btn" data-act="convoynew">New convoy journey</button></div></div>`
          : `<p class="lh-help">Start a new journey for the convoy and get a code to share. It's saved in its own slot, apart from your singleplayer journeys.</p>
            <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="convoynew" data-autofocus>${icon("play")}<span>Host a convoy</span></button></div>`);
      }
      if (!c.dev && !c.inJourney) {
        body += `<h3><label for="lh-code">Join with a code</label></h3>
          <div class="lh-seedrow"><input type="text" id="lh-code" class="lh-input" maxlength="5" autocomplete="off" spellcheck="false" placeholder="ABCDE" value="${esc(ui.code)}">
          <button type="button" class="lh-btn lh-btn-s" data-act="convoyjoin"${c.busy ? " disabled" : ""}><span>${c.busy ? "Joining…" : "Join"}</span></button></div>
          <p class="lh-help">Starts a convoy journey on their road, right behind one of the drivers.</p>`;
        if (cs) body += `<p class="lh-help lh-warnline">${icon("warn")}<span>Joining replaces your saved convoy journey. Your singleplayer journeys aren't touched.</span></p>`;
        if (!c.account) body += `<p class="lh-help">${icon("person")} You're not signed in (Account on the main menu), so you'll show up as a guest.</p>`;
      }
      if (c.msg) body += `<p class="lh-msg" role="status">${esc(c.msg)}</p>`;
    }
    return panel("Convoy", body, { cls: "lh-narrow", foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>Enter</kbd> Confirm</span><span><kbd>Esc</kbd> Back</span></div>` });
  },

  // Signing in is required to play: a Long Haul modal over the blurred world, the first screen after the splash
  auth() {
    const A = ui.auth, d = data.auth || {}, busy = !!d.busy, mode = d.mode || A.mode;
    const field = (id, label, type, val, ac, hint = "", extra = "") => `<label class="lh-am-f" for="${id}"><span>${label}${hint ? `<small>${hint}</small>` : ""}</span>
      <input type="${type}" id="${id}" class="lh-am-in" autocomplete="${ac}" spellcheck="false" maxlength="200" value="${esc(val)}"${extra}></label>`;
    const primary = (label, busyLabel) => `<button type="button" class="lh-am-go" data-act="authsubmit"${busy ? " disabled" : ""}><span>${busy ? busyLabel : label}</span>${busy ? `<i class="lh-am-spin" aria-hidden="true"></i>` : icon("chevron")}</button>`;
    const link = (act, arg, label) => `<button type="button" class="lh-am-link" data-act="${act}"${arg ? ` data-arg="${arg}"` : ""}>${label}</button>`;
    const discord = `<div class="lh-am-or" aria-hidden="true"><i></i><span>or</span><i></i></div>
      <button type="button" class="lh-am-discord" data-act="authdiscord"${busy ? " disabled" : ""}>${icon("discord")}<span>Continue with Discord</span></button>`;
    const msg = `<p class="lh-am-msg${d.error ? " lh-bad" : ""}" role="status">${d.msg ? esc(d.msg) : ""}</p>`;
    const tabs = (mode === "signin" || mode === "signup") ? `<div class="lh-am-tabs" role="tablist">
      <button type="button" role="tab" aria-selected="${mode === "signin"}" data-act="authmode" data-arg="signin">Sign in</button>
      <button type="button" role="tab" aria-selected="${mode === "signup"}" data-act="authmode" data-arg="signup">Create account</button></div>` : "";
    let head = "", body = "";
    if (mode === "signup") {
      head = `<h2 class="lh-am-title lh-sr" id="lh-am-title">Create your account</h2>`;
      body = `<div class="lh-am-fields">${field("lh-a-user", "Username", "text", A.user, "username", "3–20 letters, numbers or _", ' data-autofocus maxlength="20"')}
        ${field("lh-a-email", "Email", "email", A.email, "email")}
        <div class="lh-am-pair">${field("lh-a-pass", "Password", "password", A.pass, "new-password", "8+ characters")}${field("lh-a-pass2", "Confirm", "password", A.pass2, "new-password")}</div></div>
        ${primary("Create account", "Creating your account")}${msg}${discord}`;
    } else if (mode === "forgot") {
      head = `<h2 class="lh-am-title" id="lh-am-title">Reset your password</h2><p class="lh-am-lead">Enter the email you signed up with and we'll send you a link to choose a new one.</p>`;
      body = `<div class="lh-am-fields">${field("lh-a-email", "Email", "email", A.email, "email", "", " data-autofocus")}</div>
        ${primary("Send reset link", "Sending")}${msg}<div class="lh-am-row">${link("authmode", "signin", "Back to sign in")}</div>`;
    } else if (mode === "confirm") {
      head = `<div class="lh-am-badge" aria-hidden="true">${icon("mail")}</div><h2 class="lh-am-title" id="lh-am-title">Check your email</h2>
        <p class="lh-am-lead">We sent a confirmation link to <b>${esc(A.email)}</b>. Open it in this browser: it confirms your account in a new tab, and this screen lets you straight in.</p>`;
      body = `<button type="button" class="lh-am-go lh-am-quiet" data-act="authresend"${busy ? " disabled" : ""}><span>${busy ? "Sending" : "Send the email again"}</span></button>${msg}
        <div class="lh-am-row">${link("authmode", "signin", "Back to sign in")}</div>`;
    } else if (mode === "recover") {
      head = `<h2 class="lh-am-title" id="lh-am-title">Choose a new password</h2>`;
      body = `<div class="lh-am-fields"><div class="lh-am-pair">${field("lh-a-pass", "New password", "password", A.pass, "new-password", "8+ characters", " data-autofocus")}${field("lh-a-pass2", "Confirm", "password", A.pass2, "new-password")}</div></div>
        ${primary("Save password", "Saving")}${msg}`;
    } else if (mode === "banned") {
      head = `<div class="lh-am-badge lh-bad" aria-hidden="true">${icon("warn")}</div><h2 class="lh-am-title" id="lh-am-title">Account suspended</h2>
        <p class="lh-am-lead">This account can't play right now.${d.reason ? `<br><span class="lh-am-dim">Reason: ${esc(d.reason)}</span>` : ""}${d.until ? `<br><span class="lh-am-dim">Until ${esc(new Date(d.until).toLocaleString())}</span>` : ""}</p>`;
      body = `<button type="button" class="lh-am-go lh-am-quiet" data-act="signout"><span>Sign out</span></button>`;
    } else {
      head = `<h2 class="lh-am-title lh-sr" id="lh-am-title">Sign in</h2>`;
      body = `<div class="lh-am-fields">${field("lh-a-email", "Email", "email", A.email, "email", "", " data-autofocus")}
        ${field("lh-a-pass", "Password", "password", A.pass, "current-password")}</div>
        <div class="lh-am-row lh-am-right">${link("authmode", "forgot", "Forgot password?")}</div>
        ${primary("Sign in", "Signing in")}${msg}${discord}`;
    }
    return `<section class="lh-am" role="dialog" aria-modal="true" aria-labelledby="lh-am-title" data-mode="${esc(mode)}">
      <div class="lh-am-sun" aria-hidden="true"></div>
      <header class="lh-am-brand"><img src="${logoUrl}" alt="Long Haul" width="2172" height="724"><p class="lh-am-kicker">The Way Back</p></header>
      ${tabs}${head}${body}
      <footer class="lh-am-foot"><p>One account keeps your career, cloud save and leaderboard place on every device.</p><span class="lh-am-road" aria-hidden="true"></span></footer>
    </section>`;
  },

  // The signed-in account in short; everything else is on the account page (longhaul/account/)
  account() {
    const a = data.acct || {}, p = a.profile || {};
    let body = `<p class="lh-lead">Signed in as <b>@${esc(p.username || a.user || "")}</b></p>
      <p class="lh-help">${p.discord ? `${icon("discord")} Discord: ${esc(p.discord_username || "connected")}` : `Email: ${esc(a.email || "")}`}</p>
      <h3>Manage your account</h3><p class="lh-help">Change your username, email or password, connect Discord, sign out everywhere or delete your account. It opens in your browser, so you don't have to leave the game.</p>
      <div class="lh-btns"><button type="button" class="lh-btn lh-primary" data-act="manageaccount" data-autofocus><span>Manage account</span></button></div>`;
    if (a.msg) body += `<p class="lh-msg" role="status">${esc(a.msg)}</p>`;
    body += `<h3>Sign out</h3><div class="lh-btns"><button type="button" class="lh-btn" data-act="signout"><span>Sign out</span></button></div>`;
    return panel("Account", body, { cls: "lh-narrow", foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>Enter</kbd> Confirm</span><span><kbd>Esc</kbd> Back</span></div>` });
  },

  // The full map (M). The canvas is drawn by js/map.js through handlers.onMapCanvas.
  map() {
    const legend = (data.legend || []).filter((l) => l.kind !== "wreck").map((l) =>
      `<li><i class="lh-mapdot" style="background:${esc(l.color)}">${esc(l.letter)}</i>${esc(l.label)}</li>`).join("");
    const story = data.campaign ? `<li><i class="lh-mapdot lh-mapstory">★</i>Story place</li><li><i class="lh-mapdot lh-mapdest">⬤</i>Your destination</li>` : "";
    let side = `<h3>Key</h3><ul class="lh-mapkey"><li><i class="lh-mapme"></i>You</li>${data.convoy ? `<li><i class="lh-mapdot lh-mapmember"></i>Convoy driver</li>` : ""}${story}${legend}
      <li><i class="lh-mapdot lh-mapruin">F</i>Closed down</li></ul>`;
    if (data.digimap) {
      side += `<h3>Digimap: next ahead</h3><ul class="lh-mapkey">${data.next.map((n) =>
        `<li><i class="lh-mapdot lh-mapintel" style="color:${esc(n.color)}">${esc(n.letter)}</i><span>${esc(n.label)}<small>${n.name ? `${esc(n.name)} · ${esc(n.dist)}` : "none open in range"}</small></span></li>`).join("")}</ul>
        <p class="lh-help">${icon("warn")} While you carry the Digimap, far fewer places ahead are still open.</p>`;
    } else if (data.paper) {
      side += `<p class="lh-help">Your paper map: the whole highway and everything along it.</p>`;
    } else {
      side += `<p class="lh-help">Only the road you've driven and places you've found are on the map. ${data.campaign ? "" : "A Digimap shows what's ahead."}</p>`;
    }
    if (data.campaign) side += `<p class="lh-help">Click the map to set a destination; click a ★ to head there. Right-click clears it.</p>`;
    return panel("Map", `<div class="lh-mapwrap"><canvas class="lh-mapcv" aria-label="Map of the road you've travelled"></canvas><aside class="lh-mapside">${side}</aside></div>`, {
      cls: "lh-over lh-mapscreen", backLabel: "Close",
      foot: `<div class="lh-keys" aria-hidden="true"><span>Drag Move</span><span>Wheel <kbd>+</kbd><kbd>−</kbd> Zoom</span><span><kbd>C</kbd> Centre</span>${data.campaign ? "<span>Click Set destination</span>" : ""}<span><kbd>M</kbd> Close</span></div>`,
    });
  },

  whatsnew() {
    const body = CHANGELOG.map((r) => `
      <h3>v${esc(r.version)}${r.name ? ` · ${esc(r.name)}` : ""} <small>${esc(r.date)}</small></h3>
      ${r.sections.map(([head, lines]) => `<h4>${esc(head)}</h4><ul class="lh-list">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`).join("")}`).join("");
    return panel("What's New", `<div class="lh-changelog">${body}</div>`, { cls: "lh-narrow", foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>Esc</kbd> Back</span></div>` });
  },

  credits() {
    const m = data.music, list = m && Array.isArray(m.credits) ? m.credits : [];
    const music = list.length
      ? `<ul class="lh-tracks">${list.map((c) => `<li><b>${esc(c.title)}</b><span>${esc(c.artist || "Unknown artist")}</span><em>${esc(c.license || "")}</em></li>`).join("")}</ul>`
      : `<p class="lh-empty">No music is installed in this build, so there is nothing to credit here.</p>`;
    return panel("Credits", `
      <div class="lh-credits">
        <h3>Long Haul</h3>
        <p>A TopHat Interactive game. Created by Demitri Burns.</p>
        <p>A desert road-trip survival sandbox.</p>
        <p>All models, textures and sound effects are generated procedurally by the game.</p>
        ${CREDIT_SECTIONS.map(([title, people]) => `<h3>${esc(title)}</h3><ul class="lh-tracks">${people.map(([n, user]) => `<li><b>${esc(n)}</b><span>${user ? "@" + esc(user) : ""}</span><em></em></li>`).join("")}</ul>`).join("")}
        <h3>Technology</h3>
        <p><b>Three.js</b> r170 – 3D rendering library. MIT License, © 2010–2024 three.js authors.</p>
        <h3>Music</h3>${music}
      </div>`, { cls: "lh-narrow", foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>Esc</kbd> Back</span></div>` });
  },

  inventory() {
    const t = ui.tabs.inventory;
    let body = "";
    if (t === "pockets") {
      const slots = Array.isArray(data.slots) ? data.slots : [];
      const selected = Math.max(0, Math.min(5, data.selected | 0)), item = slots[selected];
      let rows = "";
      for (let i = 0; i < 6; i++) {
        const it = slots[i];
        rows += `<button type="button" class="lh-pocket${i === selected ? " selected" : ""}${it ? "" : " empty"}" data-act="selectslot" data-arg="${i}" aria-pressed="${i === selected}" aria-label="Pocket ${i + 1}: ${esc(it?.name || "Empty")}">
          <kbd>${i + 1}</kbd><span class="lh-glyph">${it ? glyph(it.icon) : ""}</span><span class="lh-pocket-name">${esc(it?.name || "Empty")}</span>${it ? meta(it) : ""}</button>`;
      }
      const h = data.held;
      body = `<div class="lh-pocket-layout"><div class="lh-pocket-grid" role="group" aria-label="Six inventory pockets">${rows}</div>
        <aside class="lh-pocket-actions"><span class="lh-inv-label">Pocket ${selected + 1}</span><b>${esc(item?.name || "Empty pocket")}</b>
          <button type="button" class="lh-btn lh-btn-s" data-act="use" data-arg="${selected}"${item ? "" : " disabled"}>${k("consume")} Use</button>
          <button type="button" class="lh-btn lh-btn-s" data-act="hands" data-arg="${selected}"${item ? "" : " disabled"}>${icon("person")} To hands</button>
          <button type="button" class="lh-btn lh-btn-s" data-act="drop" data-arg="${selected}"${item ? "" : " disabled"}>${icon("box")} Drop one</button>
        </aside></div>
        <div class="lh-inv-held">${icon("bag")}<span><small>In hands</small><b>${esc(h?.name || "Nothing held")}</b></span>${h ? `<button type="button" class="lh-btn lh-btn-s" data-act="stow">${k("stow")} Stow</button>` : ""}</div>
        ${data.needs ? `<details class="lh-inv-condition"><summary>Condition</summary>${needBars(data.needs)}</details>` : ""}
        <p class="lh-msg" role="status" aria-live="polite">${esc(message)}</p>`;
    } else if (t === "vehicle") {
      const vo = data.vehicle, v = Array.isArray(vo) ? vo : vo && Array.isArray(vo.parts) ? vo.parts : null;
      if (!v) body = `<p class="lh-empty">No vehicle nearby. Stand next to a vehicle or sit in it to inspect its parts.</p>`;
      else {
        const f = data.fluids || (vo && vo.tel) || data.tel, vname = (vo && vo.name) || data.vehicleName || "Vehicle";
        const parts = v.map((p) => {
          const missing = !p.item && p.cond == null, c = missing ? 0 : Math.round(p.cond ?? 0);
          const bad = missing || c < 25 || /flat|missing|dead/i.test(p.note || "");
          return `<div class="lh-part${bad ? " bad" : ""}"><span class="lh-pn">${bad ? icon("warn") : ""}${esc(p.label || p.slot)}</span>
            <span class="lh-bar"><i style="--v:${c / 100}"></i></span><b>${missing ? "—" : c + "%"}</b><em>${esc(p.note || (missing ? "Missing" : ""))}</em></div>`;
        }).join("");
        const fl = f ? [["fuel", "Fuel", f.fuel, f.tank], ["oil", "Oil", f.oil, f.oilCap], ["coolant", "Coolant", f.coolant, f.coolantCap]]
          .filter((x) => x[2] != null).map(([ic, label, val, capv]) => {
            const fr = capv ? Math.max(0, Math.min(1, val / capv)) : 0;
            return `<div class="lh-part${fr < 0.15 ? " bad" : ""}"><span class="lh-pn">${icon(ic)}${label}</span><span class="lh-bar"><i style="--v:${fr}"></i></span><b>${val.toFixed(1)} L</b><em>${capv ? `of ${Math.round(capv)} L` : ""}</em></div>`;
          }).join("") : "";
        body = `<h3>${esc(vname)} – parts</h3>${parts}${fl ? `<h3>Fluids</h3>${fl}` : ""}`;
      }
    } else {
      const j = data.journey || data, st = data.stats || {};
      if (Array.isArray(st)) return panel("Inventory", st.length ? kv(statRows(st)) : `<p class="lh-empty">No journey statistics yet.</p>`, invOpts());
      const rows = [];
      if (j.day != null) rows.push(["Day", String(j.day)]);
      const dist = j.distance ?? j.trip ?? st.distance;
      if (dist != null) rows.push(["Distance travelled", fmtDist(dist, units())]);
      if (j.difficulty ?? j.diff) rows.push(["Difficulty", diffLabel(j.difficulty ?? j.diff)]);
      if (j.weather) rows.push(["Weather", `${j.weather}${j.tempC != null ? `, ${Math.round(j.tempC)}°C` : ""}`]);
      if (j.money != null) rows.push(["Money", `$${Math.floor(j.money)}`]);
      if (j.seed != null) rows.push(["World seed", String(j.seed)]);
      const extra = statRows(st).filter(([l]) => !rows.some(([r]) => r === l));
      body = rows.length + extra.length ? kv([...rows, ...extra]) : `<p class="lh-empty">No journey statistics yet.</p>`;
    }
    return panel("Inventory", body, invOpts());
  },

  shop() {
    const stock = Array.isArray(data.stock) ? data.stock : [], money = Math.floor(data.money ?? 0);
    const rows = stock.map((s) => {
      const name = s.name || ITEM_NAMES[s.type] || String(s.type), cant = s.price > money, out = s.left === 0 || s.soldOut;
      return `<div class="lh-shoprow"><span class="lh-glyph">${glyph(s.icon || "bag")}</span><span class="lh-sn"><b>${esc(name)}</b>${s.bulky ? `<small>Bulky – placed on the counter</small>` : s.desc ? `<small>${esc(s.desc)}</small>` : ""}</span>
        <b class="lh-price">$${Math.round(s.price)}</b>
        <button type="button" class="lh-btn lh-btn-s" data-act="buy" data-arg="${esc(s.type)}"${cant || out ? ` aria-disabled="true"` : ""}>${out ? "Sold out" : cant ? "Too dear" : "Buy"}</button></div>`;
    }).join("");
    return panel((data.site && data.site.name) || "Roadside shop", `
      ${rows || `<p class="lh-empty">Nothing for sale here.</p>`}
      <p class="lh-msg" role="status" aria-live="polite">${esc(message)}</p>
      <p class="lh-help">Small items go to your pockets. Bulky items are placed on the counter for you to carry out.</p>`, {
      cls: "lh-over lh-narrow", backLabel: "Leave",
      headExtra: `<span class="lh-money" aria-label="Your money">$${money}</span>`,
      foot: `<div class="lh-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> Select</span><span><kbd>Enter</kbd> Buy</span><span><kbd>Esc</kbd> Leave</span></div>`,
    });
  },

  gameover() {
    const rows = statRows(data.stats);
    return `<section class="lh-panel lh-over lh-narrow lh-end" role="dialog" aria-label="Journey over">
      <header class="lh-endhead"><div class="lh-kicker">Journey over</div><h1 class="lh-h1">End of the road</h1><div class="lh-lines" aria-hidden="true"><i></i><i></i></div></header>
      <div class="lh-scroll"><p class="lh-lead">${esc(data.cause || "Your journey has ended.")}</p>${rows.length ? kv(rows) : ""}
      <div class="lh-btns">${data.campaign ? `<button type="button" class="lh-btn lh-primary" data-act="continuecampaign" data-autofocus>Back to the last checkpoint</button>`
        : `<button type="button" class="lh-btn lh-primary" data-act="newjourney" data-autofocus>New Journey</button>`}
      <button type="button" class="lh-btn" data-act="mainmenu">Main Menu</button></div></div></section>`;
  },

  sleep: () => `<div class="lh-sleep" role="status">${icon("moon")}<p>${esc(data.text || "Sleeping…")}</p></div>`,
};
const dlgChoices = () => (Array.isArray(data.choices) ? data.choices.filter((c) => c && c.id != null) : []);
// Answer the open dialogue. Fires onDialogueChoice at most once per show()/refresh(); disabled replies only explain why.
function choose(id) {
  if (rootName !== "dialogue" || stack.length) return;
  const c = dlgChoices().find((x) => String(x.id) === String(id));
  if (!c || dlgPicked || performance.now() < dlgReadyAt) return;
  if (c.disabled) { sfx("error"); return; }
  dlgPicked = true;
  sfx(c.id === "back" ? "ui_back" : "ui_click");
  call("onDialogueChoice", c.id);
}
const invOpts = () => ({
  cls: "lh-over lh-inventory-drawer", backLabel: "Close", headExtra: icon("bag"),
  tabs: tabsBar("inventory", [["pockets", "Pockets"], ["vehicle", "Vehicle"], ["journey", "Journey"]]),
  foot: `<div class="lh-keys"><span>${k("inventory")} Tap to toggle · hold to peek</span><span><kbd>Esc</kbd> Close</span></div>`,
});
const glyph = (g) => (hasIcon(g) ? icon(g) : esc(g || "•"));
function meta(it) {
  const bits = [];
  if (it.count > 1) bits.push(`×${it.count}`);
  if (it.qty != null && it.qty !== "") bits.push(typeof it.qty === "number" ? (Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(1)) : String(it.qty));
  if (it.cond != null) bits.push(`${Math.round(it.cond)}%`);
  return bits.length ? `<small>${esc(bits.join(" · "))}</small>` : "";
}
function needBars(n) {
  return [["health", "heart", "Health"], ["hunger", "food", "Food"], ["thirst", "thirst", "Water"], ["energy", "energy", "Energy"]].map(([key, ic, label]) => {
    const v = Math.round(Math.max(0, Math.min(100, n[key] ?? 0)));
    return `<div class="lh-part${v < 28 ? " bad" : ""}"><span class="lh-pn">${icon(ic)}${label}</span><span class="lh-bar"><i style="--v:${v / 100}"></i></span><b>${v}%</b><em>${v < 12 ? "Critical" : v < 28 ? "Low" : ""}</em></div>`;
  }).join("");
}

// ── rendering, focus, navigation ──────────────────────────────────────────
const focusables = () => [...root.querySelectorAll("button:not([disabled]), input:not([disabled]), [tabindex='0']")].filter((e) => e.offsetParent !== null);
const fkey = (e) => `${e.dataset.act || e.id || e.tagName}:${e.dataset.arg || ""}:${e.dataset.pref || ""}:${e.dataset.val || ""}`;

function render(keep) {
  if (!root || !rootName) return;
  const name = screen();
  const prevKey = keep && root.contains(document.activeElement) ? fkey(document.activeElement) : null;
  const sc = keep ? root.querySelector(".lh-scroll") : null, top = sc ? sc.scrollTop : 0;
  root.hidden = false;
  // Entrance animations play when a screen first appears, not every time it redraws (a section opening, a refresh)
  root.classList.toggle("lh-still", root.dataset.screen === name && root.dataset.root === rootName);
  root.dataset.screen = name;
  root.dataset.root = rootName;
  root.innerHTML = `<div class="lh-scrim"></div><div class="lh-stage">${SCREENS[name]()}</div>${name === "main" || name === "pause" ? npLine() : ""}`;
  if (name === "loading") updateLoading();
  if (name === "map") call("onMapCanvas", root.querySelector(".lh-mapcv"));
  const list = focusables();
  let target = prevKey ? list.find((e) => fkey(e) === prevKey) : null;
  if (!target) target = root.querySelector("[data-autofocus]") || list.find((e) => !e.classList.contains("lh-back") && e.getAttribute("role") !== "tab") || list[0];
  if (target) target.focus({ preventScroll: true });
  const sc2 = root.querySelector(".lh-scroll");
  if (sc2 && top) sc2.scrollTop = top;
}
function updateLoading() {
  const p = Math.max(0, Math.min(1, data.pct ?? 0)), bar = root.querySelector(".lh-loadbar i");
  if (!bar) return;
  bar.style.setProperty("--v", String(p));
  root.querySelector(".lh-load").setAttribute("aria-valuenow", String(Math.round(p * 100)));
  root.querySelector(".lh-loadlabel").textContent = data.label || "Loading";
  const tips = ["Keep fuel, oil and coolant topped up before a long drive.", "Stop beside a hitchhiker and press E to talk.", "A paid roadblock gives you safe passage.", "Bring food and water before leaving a station.", "A spare wheel and a wrench can save a long walk."];
  const tip = root.querySelector(".lh-loading-tip");
  if (tip) tip.textContent = data.error ? "" : "Tip · " + tips[Math.min(tips.length - 1, Math.floor((data.pct || 0) * tips.length))];

  root.querySelector(".lh-loadpct").textContent = data.error ? "" : `${Math.round(p * 100)}%`;
  root.querySelector(".lh-load").classList.toggle("lh-loaderr", !!data.error);
}
function push(name) { stack.push(name); if (name === "newjourney") ui.nj.confirm = false; sfx("ui_click"); render(); }
function back() {
  if (stack.length) {
    if (screen() === "gate") return;
    if (screen() === "newjourney" && ui.nj.confirm) ui.nj.confirm = false;
    else stack.pop();
    sfx("ui_back"); render();
    return;
  }
  if (rootName === "main" && ui.section) {       // Esc folds the open section back up
    const id = ui.section; ui.section = null; sfx("ui_back"); render();
    root.querySelector(`[data-act="section"][data-arg="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (rootName === "dialogue") { if (dlgChoices().some((c) => c.id === "back" && !c.disabled)) choose("back"); return; }
  if (rootName === "pause") { sfx("ui_back"); call("onResume"); }
  else if (rootName === "inventory" || rootName === "shop" || rootName === "map" || rootName === "journal") { sfx("ui_back"); call("onCloseOverlay"); }
}
function move(dir) {
  const list = focusables();
  if (!list.length) return;
  const i = list.indexOf(document.activeElement);
  const n = list[(i < 0 ? (dir > 0 ? 0 : list.length - 1) : i + dir + list.length) % list.length];
  n.focus({ preventScroll: true });
  n.scrollIntoView({ block: "nearest" });
}
function seedFrom(textv) {
  const t = String(textv || "").trim();
  if (!t) return (Math.floor(Math.random() * 0xfffffffe) + 1) >>> 0;
  if (/^\d{1,15}$/.test(t)) return (Number(t) % 4294967296) >>> 0;
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.toLowerCase().charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function startJourney() {
  const nj = ui.nj;
  sfx("ui_click");
  const opts = { difficulty: nj.difficulty, hostile: nj.hostile, seed: seedFrom(nj.seed), seedText: nj.seed.trim() };
  if (nj.mode === "convoy") call("onNewConvoy", opts);
  else call("onNewJourney", { ...opts, slot: nj.slot });
}

function act(e, a) {
  const arg = e ? e.dataset.arg : undefined;
  switch (a) {
    case "gate": firstGesture(); break;
    case "continue": sfx("ui_click"); call("onContinue", arg); break;
    case "play": ui.slotDel = null; push("play"); break;
    case "section": ui.section = ui.section === arg ? null : arg; sfx("ui_click"); render(); {
      // keep the chosen heading in view and focused, or land on the first item of the menu it opened
      const first = ui.section && root.querySelector(".lh-sub [data-autofocus]") || root.querySelector(`[data-act="section"][data-arg="${arg}"]`);
      if (first) first.focus({ preventScroll: true });
    } break;
    case "slotplay": sfx("ui_click"); call("onContinue", arg); break;
    case "slotnew": Object.assign(ui.nj, { slot: arg, mode: "solo", seed: "", confirm: false }); push("newjourney"); break;
    case "slotdel": ui.slotDel = arg; sfx("ui_click"); render(); break;
    case "slotdelno": ui.slotDel = null; sfx("ui_back"); render(); break;
    case "slotdelyes": ui.slotDel = null; sfx("ui_back"); call("onDeleteSlot", arg); break;
    case "convoycontinue": sfx("ui_click"); call("onContinueConvoy"); break;
    case "convoynew": Object.assign(ui.nj, { mode: "convoy", seed: "", confirm: false }); push("newjourney"); break;
    case "continuecloud": sfx("ui_click"); call("onContinueCloud"); break;
    case "newjourney": Object.assign(ui.nj, { slot: arg || firstFree(), mode: "solo", confirm: false }); push(a); break;
    case "settings": case "controls": case "credits": case "whatsnew": case "radio": push(a); break;
    case "prologue": push(a); break;
    case "continueprologue": call("onContinuePrologue"); break;
    case "newprologue": if(data.prologue){ui.prologueConfirm=true;render();}else call("onNewPrologue"); break;
    case "restartprologue": ui.prologueConfirm=false;call("onNewPrologue");break;
    case "cancelprologue": ui.prologueConfirm=false;render();break;
    case "continuecampaign": sfx("ui_click"); call("onContinueCampaign"); break;
    case "camphelp": sfx("ui_click"); call("onJournalHelp"); break;
    case "tape": sfx("ui_click"); call("onReplayTape", arg); break;
    case "career": case "leaderboard": data.cloud = undefined; push("leaderboard"); call("onOpenCareer"); call("onOpenBoard", ui.tabs.board); break;
    case "convoy": push(a); call("onOpenConvoy"); break;
    case "account": push(a); call("onOpenAccount"); break;
    case "authmode": ui.auth.mode = arg; data.auth = { mode: arg }; sfx("ui_click"); call("onAuthMode", arg); render(); break;
    case "authsubmit": sfx("ui_click"); call("onAuthSubmit", (data.auth && data.auth.mode) || ui.auth.mode, { ...ui.auth }); break;
    case "authdiscord": sfx("ui_click"); call("onAuthDiscord"); break;
    case "authresend": sfx("ui_click"); call("onAuthResend", ui.auth.email); break;
    case "setname": sfx("ui_click"); call("onSetUsername", (ui.acc.name || "").trim()); break;
    case "manageaccount": sfx("ui_click"); call("onManageAccount"); break;
    case "askdelete": ui.acc.confirmDelete = true; sfx("ui_click"); render(); break;
    case "canceldelete": ui.acc.confirmDelete = false; sfx("ui_back"); render(); break;
    case "deleteacct": ui.acc.confirmDelete = false; call("onDeleteAccount"); break;
    case "signin": {
      sfx("ui_click");
      const L = ui.login, p = call("onSignIn", L.id, L.pass);
      L.pass = "";                     // never kept around after an attempt
      if (p && p.then) p.then((ok) => { if (ok) L.id = ""; });
      break;
    }
    case "signout": sfx("ui_click"); call("onSignOut"); break;
    case "convoyhost": sfx("ui_click"); call("onConvoyHost"); break;
    case "convoyjoin": sfx("ui_click"); call("onConvoyJoin", ui.code); break;
    case "convoyleave": sfx("ui_back"); call("onConvoyLeave"); break;
    case "voiceon": sfx("ui_click"); call("onVoice", "on"); break;
    case "voiceoff": sfx("ui_back"); call("onVoice", "off"); break;
    case "voicemute": sfx("ui_click"); call("onVoice", "mute"); break;
    case "voicemode": sfx("ui_click"); call("onVoice", "mode"); break;
    case "skiptrack": sfx("ui_click"); call("onRadioNext"); break;
    case "download": sfx("ui_click"); window.open(new URL("../../download/", import.meta.url).href, "_blank", "noopener,noreferrer"); break;
    case "host": sfx("ui_click"); call("onReturnToHost"); break;
    case "devmap": sfx("ui_click"); call("onDevMap"); break;
    case "back": back(); break;
    case "resume": sfx("ui_click"); call("onResume"); break;
    case "savemenu": sfx("ui_click"); call("onSaveAndMenu"); break;
    case "mainmenu": sfx("ui_click"); if (handlers.onMainMenu) call("onMainMenu"); else call("onSaveAndMenu"); break;
    case "tab": { const [id, tid] = arg.split(":"); if (ui.tabs[id] !== tid) { ui.tabs[id] = tid; sfx("ui_click"); render(true); if (id === "board") call("onOpenBoard", tid); } break; }
    case "seg": setPref(e.dataset.pref, e.dataset.val); sfx("ui_click"); render(true); break;
    case "toggle": setPref(e.dataset.pref, !getPref(e.dataset.pref)); sfx("ui_click"); render(true); break;
    case "fullscreen":
      sfx("ui_click");
      try {
        const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => {});
      } catch { /* not allowed here */ }
      break;
    case "radionext": sfx("ui_click"); call("onRadioNext"); break;
    case "skipcartrack": sfx("ui_click"); call("onSkipCarRadio"); break;
    case "rlsource": sfx("ui_click"); call("onRadioSource", arg); break;
    case "rlsearch": sfx("ui_click"); call("onLiveSearch", ui.rsearch ?? ""); break;
    case "rltag": sfx("ui_click"); ui.rsearch = ""; call("onLiveTag", arg); break;
    case "rlpopular": sfx("ui_click"); ui.rsearch = ""; call("onLivePopular"); break;
    case "rlplay": case "rlfav": { sfx("ui_click"); const [w, i] = String(arg).split(":"); call(a === "rlplay" ? "onLivePlay" : "onLiveFav", w, Number(i)); break; }
    case "radiofolder": {
      const picker = document.createElement("input");
      picker.type = "file";
      picker.webkitdirectory = true;
      picker.multiple = true;
      picker.addEventListener("change", () => { if (picker.files?.length) call("onRadioFolder", picker.files); }, { once: true });
      picker.click();
      break;
    }
    case "hostile": ui.nj.hostile = !ui.nj.hostile; sfx("ui_click"); render(true); break;
    case "choice": choose(arg); break;
    case "diff": ui.nj.difficulty = arg; sfx("ui_click"); render(true); break;
    case "randseed": ui.nj.seed = String(Math.floor(Math.random() * 900000) + 100000); sfx("ui_click"); render(true); break;
    case "start": {
      const target = ui.nj.mode === "convoy" ? data.convoySave : ((data.slots || []).find((x) => x.id === ui.nj.slot) || {}).save || (ui.nj.slot === "1" ? data.cloudSave : null);
      if (target) { ui.nj.confirm = true; sfx("ui_click"); render(); } else startJourney();
      break;
    }
    case "confirmstart": startJourney(); break;
    case "cancelconfirm": back(); break;
    case "use": call("onUseSlot", Number(arg)); break;
    case "selectslot": call("onSelectSlot", Number(arg)); break;
    case "hands": call("onPocketHands", Number(arg)); break;
    case "stow": call("onStowItem"); break;
    case "drop": call("onDropSlot", Number(arg)); break;
    case "buy": if (e.getAttribute("aria-disabled") === "true") { sfx("error"); menus.setMessage(e.textContent === "Sold out" ? "Sold out." : "You cannot afford that."); } else call("onBuy", arg); break;
  }
}

function onClick(ev) {
  const e = ev.target.closest("[data-act]");
  if (e && root.contains(e) && !e.disabled) act(e, e.dataset.act);
}
function onInput(ev) {
  const e = ev.target;
  if (e.id === "lh-seed") { ui.nj.seed = e.value; return; }
  if (e.id === "lh-user") { ui.login.id = e.value; return; }
  const AUTH = { "lh-a-email": "email", "lh-a-pass": "pass", "lh-a-pass2": "pass2", "lh-a-user": "user" }, ACC = { "lh-acc-name": "name", "lh-acc-xid": "xid", "lh-acc-xpass": "xpass" };
  if (AUTH[e.id]) { ui.auth[AUTH[e.id]] = e.value; return; }
  if (ACC[e.id]) { ui.acc[ACC[e.id]] = e.value; return; }
  if (e.id === "lh-pass") { ui.login.pass = e.value; return; }
  if (e.id === "lh-rsearch") { ui.rsearch = e.value; return; }
  if (e.id === "lh-code") { ui.code = e.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5); if (e.value !== ui.code) e.value = ui.code; return; }
  if (e.type !== "range" || !e.dataset.pref) return;
  const v = Number(e.value), txt = FMT[e.dataset.fmt](v);
  setPref(e.dataset.pref, v);
  e.setAttribute("aria-valuetext", txt);
  const out = root.querySelector(`[data-out="${e.id}"]`);
  if (out) out.textContent = txt;
}
function onKey(ev) {
  if (!rootName || !root || root.hidden) return;
  const name = screen();
  if (name === "gate" || name === "loading" || name === "sleep") return;   // the gate is handled by the first-gesture listener
  const t = ev.target, isText = t.tagName === "INPUT" && (t.type === "text" || t.type === "password"), isRange = t.tagName === "INPUT" && t.type === "range";
  const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
  if (rootName === "inventory" && !stack.length && !isText && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.repeat) {
    if (/^[1-6]$/.test(ev.key)) { stop(); call("onSelectSlot", Number(ev.key) - 1); return; }
    const hasKey = a => BINDINGS.find(b => b.action === a)?.keys.includes(ev.code);
    if (hasKey("consume")) { stop(); call("onUseSlot", data.selected | 0); return; }
    if (hasKey("stow")) { stop(); call("onStowItem"); return; }
  }
  if (name === "dialogue") {
    if (/^[1-9]$/.test(ev.key) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      stop();
      const c = dlgChoices()[Number(ev.key) - 1];
      if (c && !ev.repeat) {
        const b = [...root.querySelectorAll(".lh-choice")][Number(ev.key) - 1];
        if (b) b.focus({ preventScroll: true });
        choose(c.id);
      }
      return;
    }
    if ((ev.key === "Enter" || ev.key === " ") && ev.repeat) { stop(); return; }   // a held key answers once
  }
  switch (ev.key) {
    case "Escape": stop(); if (!ev.repeat) back(); return;
    case "Tab":
      stop();
      if (rootName === "inventory" && !stack.length && BINDINGS.find(b => b.action === "inventory")?.keys.includes("Tab")) { if (!ev.repeat) back(); } else move(ev.shiftKey ? -1 : 1);
      return;
    case "ArrowDown": stop(); move(1); return;
    case "ArrowUp": stop(); move(-1); return;
    case "ArrowLeft": case "ArrowRight": {
      if (isText || isRange) { ev.stopPropagation(); return; }
      const dir = ev.key === "ArrowRight" ? 1 : -1;
      stop();
      const bar = t.closest(".lh-tabs") || t.closest(".lh-pane")?.querySelector(".lh-tabs") || root.querySelector(".lh-tabs");
      const tabs = bar ? [...bar.querySelectorAll(".lh-tab")] : [];
      const group = t.closest ? t.closest(".lh-seg, .lh-cards") : null;
      if (group) {
        const opts = [...group.querySelectorAll("button")], n = opts[opts.indexOf(t) + dir];
        if (n) { n.focus(); act(n, n.dataset.act); }
      } else if (tabs.length && (t.classList.contains("lh-tab") || !t.closest(".lh-btns"))) {
        const i = tabs.findIndex((x) => x.getAttribute("aria-selected") === "true"), n = tabs[(i + dir + tabs.length) % tabs.length];
        const wasTab = t.classList.contains("lh-tab");
        act(n, "tab");
        if (wasTab) { const again = root.querySelector('.lh-tab[aria-selected="true"]'); if (again) again.focus(); }
      } else move(dir);
      return;
    }
    case "Enter":
      if (isText && t.id === "lh-code") { stop(); act(t, "convoyjoin"); return; }
      if (isText && t.id === "lh-rsearch") { stop(); act(t, "rlsearch"); return; }
      if (isText && t.id === "lh-user") { stop(); const pw = root.querySelector("#lh-pass"); if (pw) pw.focus(); return; }
      if (isText && t.id === "lh-pass") { stop(); act(t, "signin"); return; }
      if (isText && /^lh-a-/.test(t.id)) {
        stop();
        const list = [...root.querySelectorAll(".lh-am-fields input")], i = list.indexOf(t);
        if (i >= 0 && i < list.length - 1) list[i + 1].focus(); else act(t, "authsubmit");
        return;
      }
      if (isText && t.id === "lh-acc-name") { stop(); act(t, "setname"); return; }
      if (isText) { stop(); const b = root.querySelector('[data-act="start"]'); if (b) b.focus(); } else ev.stopPropagation(); return;
    case "m": case "M": if (rootName === "map" && !stack.length && !isText) { stop(); if (!ev.repeat) back(); } return;
    case "j": case "J": if (rootName === "journal" && !stack.length && !isText) { stop(); if (!ev.repeat) back(); } return;
    case "c": case "C": if (rootName === "map" && !isText) { stop(); call("onMapCentre"); } return;
    case "+": case "=": if (rootName === "map") { stop(); call("onMapZoom", 1.25); } return;
    case "-": case "_": if (rootName === "map") { stop(); call("onMapZoom", 0.8); } return;
    default: ev.stopPropagation();
  }
}

let gateFading = false;
function firstGesture() {
  if (gateFading || screen() !== "gate") return;
  gateFading = true;
  if (!gestureDone) { gestureDone = true; call("onFirstGesture"); }
  call("onStudioStart");
  root.classList.add("lh-splash-exit");
  setTimeout(() => {
    root.classList.remove("lh-splash-exit");
    gateFading = false;
    call("onStudioContinue");
  }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450);
}

function onAnyGesture(ev) {
  if (document.getElementById("splash")) return;      // the opening handles its own keys (main.js → menus.gesture)
  if (ev.type === "keydown" && (["Shift", "Control", "Alt", "Meta", "Escape", "Tab"].includes(ev.key) || ev.metaKey || ev.ctrlKey || ev.altKey)) return;
  if (screen() !== "gate") return;
  if (!root) return;
  if (screen() === "gate") { ev.preventDefault(); ev.stopPropagation(); }
  firstGesture();
}

export const menus = {
  init({ prefs: p, handlers: h, difficulties } = {}) {
    if (Array.isArray(difficulties) && difficulties.length) initDiffs = difficulties;
    prefs = p || prefs || {};
    handlers = h || {};
    prefs.vol = prefs.vol || { master: 0.8, music: 0.6, sfx: 0.8, ambience: 0.7 };
    prefs.hud = prefs.hud || { scale: 1, opacity: 1, show: "full", critical: true, help: true };
    prefs.a11y = prefs.a11y || { reduceMotion: false, highContrast: false };
    if (!root) {
      root = document.getElementById("menus");
      if (!root) { root = document.createElement("div"); root.id = "menus"; document.body.appendChild(root); }
      root.className = "lh-menus";
      root.hidden = true;
      root.addEventListener("click", onClick);
      root.addEventListener("input", onInput);
      document.addEventListener("keydown", onKey, true);
      addEventListener("pointerdown", onAnyGesture, true);
      addEventListener("keydown", onAnyGesture, true);
      document.addEventListener("fullscreenchange", () => { if (screen() === "settings") render(true); });
      const boot = document.getElementById("boot");
      if (boot) boot.remove();
    }
    applyOwnPrefs();
    return menus;
  },
  // name: "gate" | "loading" | "main" | "pause" | "gameover" | "inventory" | "shop" | "sleep"
  //     | "dialogue" { speaker, role, lines: [string], note?, choices: [{ id, label, detail?, cost?, disabled?, danger? }] }
  //       → handlers.onDialogueChoice(id), once. refresh({ note, choices, … }) updates it in place and re-arms it.
  show(name, d = {}) {
    if (!root || !SCREENS[name]) return;
    if (name === "loading" && rootName === "loading" && !stack.length) { data = d || {}; updateLoading(); return; }
    data = d || {};
    rootName = name;
    stack = [];
    message = "";
    if (name === "dialogue") { dlgPicked = false; dlgReadyAt = performance.now() + 200; }
    // The studio splash appears once per page load, including after earlier loading-screen input.
    // The opening prompt is owned by index.html. Never insert another gate.
    document.documentElement.dataset.lhMenu = name;
    render();
  },
  // Re-render the current screen with new data (shallow-merged), keeping focus, tab and scroll position.
  refresh(d) {
    if (!rootName) return;
    data = { ...data, ...(d || {}) };
    if (rootName === "dialogue") { if (dlgPicked) dlgReadyAt = performance.now() + 200; dlgPicked = false; }
    if (screen() === "loading") updateLoading(); else render(true);
  },
  hide() {
    if (!root) return;
    const had = root.contains(document.activeElement);
    rootName = null; stack = [];
    root.hidden = true;
    root.innerHTML = "";
    delete root.dataset.screen;
    delete document.documentElement.dataset.lhMenu;
    if (had) { const c = document.getElementById("game"); if (c) c.focus({ preventScroll: true }); }
  },
  setMessage(textv) {
    message = textv || "";
    const m = root && root.querySelector(".lh-msg");
    if (m) m.textContent = message;
  },
  setNowPlaying(np) {
    nowPlaying = np && np.title ? { title: String(np.title), cover: np.cover, artist: np.artist ? String(np.artist) : "" } : null;
    if (!root) return;
    for (const n of root.querySelectorAll(".lh-np")) {
      n.hidden = !nowPlaying;
      n.innerHTML = npContents();
    }
  },
  // Caption for the shot of the menu film on screen; updated in place (with a short fade) without re-rendering
  setShot(info) {
    const next = info && info.title ? { title: String(info.title), sub: info.sub ? String(info.sub) : "" } : null;
    const same = next && shotInfo && next.title === shotInfo.title;
    shotInfo = next;
    const n = root && root.querySelector(".lh-shot");
    if (!n) return;
    n.hidden = !shotInfo;
    n.innerHTML = shotContents();
    if (!same) { n.classList.remove("lh-shot-in"); void n.offsetWidth; n.classList.add("lh-shot-in"); }
  },
  // The player has pressed a key or clicked (the opening): sound may start, and no start gate is needed
  gesture() { firstGesture(); },
  get current() { return rootName; },   // the name passed to show(), or null
  get screen() { return rootName ? screen() : null; },   // includes sub-screens: "settings", "controls", "credits", "whatsnew", "newjourney", "leaderboard", "convoy", "account", "gate"
};
export default menus;
