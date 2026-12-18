// Long Haul – gameplay HUD. Pure presentation: main.js feeds real state through hud.update() every frame and this
// module diffs it against what is already on screen, touching the DOM only when a value changed.
//
// Layout (minimal; nothing sits on screen that isn't needed right now):
//   top left      objective: one short line, a quieter detail line under it
//   top right     a short feed of notifications, newest at the bottom
//   bottom left   round radar, with health (left) and stamina (right) arcs round its rim; food, water and energy
//                 appear beside it only when they run low
//   bottom right  driving: speed, gear, fuel; engine and truck warnings above it. On foot: what's in your hands
//   centre        a dot, and next to it what you're looking at and what you can do with it
//   bottom centre one prompt, a progress line, then subtitles
// Holding Status (Left Alt / O, or tapping the radar) shows everything for as long as it's held: time, day, weather,
// money, all needs, the vehicle and trip, and the key hints. Time/money/weather also surface briefly when they change.
import { on, sfx } from "../core/bus.js";
import { bindingLabel, isDown } from "../input.js";
import { icon, critIcon, esc, clamp01, fmtDist, weatherIcon } from "./icons.js";

const NEEDS = [
  ["hunger", "food", "Food", 35],
  ["thirst", "thirst", "Water", 35],
  ["energy", "energy", "Energy", 28],
];
const HEALTH_LOW = 35;
const NEED_RECOVERY_MARGIN = 5;
const WARN_ICON = { fuel: "fuel", temp: "temp", oil: "oil", coolant: "coolant", battery: "battery", tyre: "tyre", engine: "engine", body: "body" };
const IGN = { off: "Engine off", on: "Ignition on", cranking: "Starting", running: "" };
const PRIO = { crit: 3, warn: 2, good: 1, info: 0 };
const NOTE_MS = { crit: 8000, warn: 5500, good: 3500, info: 3500 };
const PEEK_MS = 4500;                      // how long the status line stays after time-of-day, money or weather changes
// Radar rim: two arcs of a circle with radius R in a 100×100 box, a gap at the top and bottom
const R = 48.5, RC = 2 * Math.PI * R, ARC = RC * 0.42;

let root, vig, fadeEl, el = {};
let prefs = null;
let visible = false, dimmed = false, lockedNow = false;
let showMode = "full", critOnly = true;
let lastMusic = "", pushedMusic = null;
let sig = { actions: "", warns: "", held: "", pips: "", keys: "", enc: "" };
let saySub = null, sayTimer = 0, argSub = null;
let actionRows = [];
let touchReveal = false, peekUntil = 0, seen = { hour: null, money: null, weather: null, day: null };

// ── tiny diffing helpers ───────────────────────────────────────────────────
const memo = (e) => e._m || (e._m = {});
const text = (e, v) => { const m = memo(e); if (m.t !== v) { m.t = v; e.textContent = v; } };
const html = (e, v) => { const m = memo(e); if (m.h !== v) { m.h = v; e.innerHTML = v; } };
const cls = (e, n, onv) => { const m = memo(e), k = "c" + n; onv = !!onv; if (m[k] !== onv) { m[k] = onv; e.classList.toggle(n, onv); } };
const css = (e, n, v) => { const m = memo(e), k = "s" + n; if (m[k] !== v) { m[k] = v; e.style.setProperty(n, v); } };
const attr = (e, n, v) => { const m = memo(e), k = "a" + n; if (m[k] !== v) { m[k] = v; e.setAttribute(n, v); } };
const vis = (e, onv) => { const m = memo(e); onv = !!onv; if (m.v !== onv) { m.v = onv; e.hidden = !onv; } };
const q2 = (v) => Math.round(clamp01(v) * 200) / 200;
const cap = (k) => `<kbd>${esc(k)}</kbd>`;
const arcDash = (f) => `${(ARC * clamp01(f)).toFixed(2)} ${RC.toFixed(2)}`;

function build() {
  root = document.getElementById("hud");
  if (!root) { root = document.createElement("div"); root.id = "hud"; document.body.appendChild(root); }
  root.className = "hud";
  root.setAttribute("data-mode", "foot");
  const needs = NEEDS.map(([k, ic, label]) =>
    `<div class="need" data-need="${k}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" hidden>
       <svg viewBox="0 0 36 36" aria-hidden="true"><circle class="n-bg" cx="18" cy="18" r="15.5"/><circle class="n-v" cx="18" cy="18" r="15.5" pathLength="100"/></svg>
       ${icon(ic)}</div>`).join("");
  root.innerHTML = `
  <div class="h-tl">
  <section class="h-obj" data-k="enc" data-level="info" role="status" aria-live="polite" hidden>
    <div class="obj-k"><span data-k="encIcon"></span><span data-k="encLabel">Objective</span></div>
    <div class="obj-t" data-k="encTitle"></div>
    <div class="obj-d" data-k="encText" hidden></div>
    <div class="obj-p" data-k="encPur" hidden><span class="pips" data-k="encPips" aria-hidden="true"></span><span data-k="encPurTxt"></span></div>
  </section>
  </div>

  <section class="h-feed" data-k="notes" role="status" aria-live="polite"></section>

  <section class="h-radar">
    <div class="status" data-k="status" aria-hidden="true">
      <div class="st-time"><b data-k="clock">--:--</b><span data-k="day">Day 1</span></div>
      <div class="st-meta"><span data-k="wxIcon"></span><span data-k="weather"></span><span class="sep"></span><span data-k="tempC"></span><span class="sep"></span><b data-k="money"></b></div>
      <div class="st-trip only-drive"><span data-k="vehicle"></span><span class="sep"></span>${icon("road")}<span data-k="trip">0.0 km</span></div>
    </div>
    <div class="radar" data-k="radar">
      <div class="hud-map"></div>
      <svg class="rim" viewBox="0 0 100 100" aria-hidden="true">
        <g transform="rotate(90 50 50)">
          <circle class="rim-bg" cx="50" cy="50" r="${R}" stroke-dasharray="${ARC.toFixed(2)} ${RC.toFixed(2)}" transform="rotate(${360 * 0.04} 50 50)"/>
          <circle class="rim-bg" cx="50" cy="50" r="${R}" stroke-dasharray="${ARC.toFixed(2)} ${RC.toFixed(2)}" transform="rotate(${360 * 0.54} 50 50)"/>
          <circle class="rim-hp" data-k="hpArc" cx="50" cy="50" r="${R}" transform="rotate(${360 * 0.04} 50 50)"/>
          <circle class="rim-st" data-k="stArc" cx="50" cy="50" r="${R}" transform="translate(0 100) scale(1 -1) rotate(${360 * 0.04} 50 50)"/>
        </g>
      </svg>
      <span class="north" aria-hidden="true">N</span>
    </div>
    <div class="needs" data-k="needs">${needs}</div>
  </section>

  <section class="h-right">
    <div class="warns" data-k="warns" role="status" aria-live="polite"></div>
    <div class="drive only-drive" data-k="cluster">
      <div class="ign" data-k="ign" hidden></div>
      <div class="spd"><b data-k="speed">0</b><span data-k="unit">km/h</span></div>
      <div class="drv">
        <span class="gear"><b data-k="gear">P</b><i data-k="gearMode"></i></span>
        <span class="gauge" data-k="fuelRow">${icon("fuel")}<span class="bar"><i data-k="fuelBar"></i></span><span data-k="fuelTxt"></span></span>
        <span class="gauge hot" data-k="tempRow" hidden>${icon("temp")}<span data-k="tempTxt"></span></span>
        <span class="lamp" data-k="lampLights" hidden>${icon("lights")}</span>
        <span class="lamp" data-k="lampBrake" hidden>${icon("pbrake")}</span>
      </div>
      <div class="rpm" aria-hidden="true"><i data-k="rpmBar"></i></div>
    </div>
    <div class="held only-foot" data-k="held" hidden>
      <div class="held-n"><b data-k="heldName"></b><span data-k="heldQty"></span></div>
      <div class="keys" data-k="heldHints"></div>
    </div>
    <div class="cargo only-foot" data-k="cargo" hidden>${icon("box")}<span data-k="cargoTxt"></span></div>
  </section>

  <section class="h-centre" data-k="centre">
    <div class="dot" data-k="cross" aria-hidden="true"></div>
    <div class="target" data-k="target" hidden>
      <div class="t-card" data-k="tCard"><div class="t-name" data-k="tName"></div><div class="t-info" data-k="tInfo"></div></div>
      <div class="acts" data-k="acts"></div>
    </div>
  </section>

  <section class="h-bottom">
    <div class="prompt" data-k="prompt" hidden></div>
    <div class="prog" data-k="prog" hidden><span data-k="progLabel"></span><span class="bar"><i data-k="progBar"></i></span></div>
    <div class="stam only-foot" data-k="stam" hidden><i data-k="stamBar"></i></div>
    <div class="sub" data-k="sub" role="status" aria-live="polite" hidden><b data-k="subName"></b><span data-k="subText"></span></div>
    <div class="keys hint-row" data-k="keys" aria-hidden="true"></div>
  </section>

  <div class="lockhint" data-k="lock" hidden>${cap(bindingLabel("grab"))}<span>Look around</span></div>`;
  for (const n of root.querySelectorAll("[data-k]")) el[n.dataset.k] = n;
  el.need = {};
  for (const n of root.querySelectorAll("[data-need]")) el.need[n.dataset.need] = { row: n, bar: n.querySelector(".n-v") };

  // A tap on the radar shows the status for a moment (touch has no Status key)
  const peek = () => { touchReveal = true; clearTimeout(peek.t); peek.t = setTimeout(() => { touchReveal = false; }, PEEK_MS); };
  el.radar.addEventListener("pointerdown", peek);
  window.addEventListener("lh-hud-peek", peek);

  vig = document.getElementById("hud-vignette") || mk("hud-vignette");
  vig.innerHTML = `<i class="v-hurt"></i><i class="v-tired"></i><i class="v-hit"></i>`;
  fadeEl = document.getElementById("hud-fade") || mk("hud-fade");
  fadeEl.innerHTML = `<span></span>`;
  fadeEl.hidden = true;
}
function mk(id) { const d = document.createElement("div"); d.id = id; root.after(d); return d; }

// Key hints for the current mode, shown only while Status is held
function renderKeys(mode) {
  const list = mode === "drive"
    ? [["ignition", "Engine"], ["exit", "Get out"], ["lights", "Lights"], ["parkingBrake", "Handbrake"], ["camera", "Camera"], ["map", "Map"], ["inventory", "Inventory"]]
    : [["inventory", "Inventory"], ["map", "Map"], ["journal", "Journal"], ["consume", "Use item"], ["flashlight", "Torch"]];
  const k = mode + list.map(([a]) => bindingLabel(a)).join();
  if (k === sig.keys) return;
  sig.keys = k;
  el.keys.innerHTML = list.map(([a, l]) => `<span>${cap(bindingLabel(a))}${esc(l)}</span>`).join("");
}

// ── notifications ─────────────────────────────────────────────────────────
const notes = { active: [], waiting: [] };
const maxNotes = () => (innerHeight < 500 ? 2 : 3);
function noteGlyph(n) {
  return n.level === "crit" ? critIcon() : n.level === "warn" ? icon("warn") : n.level === "good" ? icon("good") : "";
}
function noteRender(n) {
  n.el.className = `note lv-${n.level}`;
  n.el.innerHTML = `${noteGlyph(n)}<span class="n-text"></span>`;
  n.el.querySelector(".n-text").textContent = n.text;
}
function noteShow(n) {
  n.el = document.createElement("div");
  noteRender(n);
  el.notes.appendChild(n.el);
  notes.active.push(n);
  noteArm(n);
}
function noteArm(n) { clearTimeout(n.timer); n.timer = setTimeout(() => noteDrop(n), n.ms || NOTE_MS[n.level] || 3500); }
function noteDrop(n, instant) {
  const i = notes.active.indexOf(n);
  if (i < 0) return;
  notes.active.splice(i, 1);
  clearTimeout(n.timer);
  if (instant) n.el.remove();
  else { n.el.classList.add("out"); setTimeout(() => n.el.remove(), 260); }
  if (notes.waiting.length && notes.active.length < maxNotes()) noteShow(notes.waiting.shift());
}
function onNotify(n) {
  if (!root || !n || !n.text) return;
  n = { text: String(n.text), level: PRIO[n.level] != null ? n.level : "info", icon: n.icon || "", key: n.key || null, ms: n.ms || 0 };
  if (showMode === "off" && !(critOnly && n.level === "crit")) return;
  const same = (x) => (n.key ? x.key === n.key : x.text === n.text && x.level === n.level);
  const a = notes.active.find(same);
  if (a) {                                             // coalesce: update in place and restart its timer
    const relevel = a.level !== n.level;
    a.text = n.text; a.ms = n.ms; a.level = n.level;
    if (relevel) noteRender(a); else a.el.querySelector(".n-text").textContent = n.text;
    noteArm(a);
    return;
  }
  const w = notes.waiting.find(same);
  if (w) { Object.assign(w, n); return; }
  if (notes.active.length < maxNotes()) { noteShow(n); return; }
  // full: a more important message replaces the least important (oldest first) visible one
  let low = notes.active[0];
  for (const x of notes.active) if (PRIO[x.level] < PRIO[low.level]) low = x;
  if (PRIO[n.level] > PRIO[low.level]) { noteDrop(low, true); if (notes.active.length < maxNotes()) noteShow(n); else notes.waiting.unshift(n); return; }
  notes.waiting.push(n);
  notes.waiting.sort((x, y) => PRIO[y.level] - PRIO[x.level]);
  if (notes.waiting.length > 8) notes.waiting.length = 8;
}

// ── updates ───────────────────────────────────────────────────────────────
function updNeeds(needs, s, reveal) {
  // Health and stamina live on the radar rim
  const hp = Number.isFinite(needs?.health) ? Math.max(0, Math.min(100, needs.health)) : 100;
  attr(el.hpArc, "stroke-dasharray", arcDash(Math.round(hp) / 100));
  cls(el.radar, "hp-low", hp <= HEALTH_LOW); cls(el.radar, "hp-crit", hp < 12);
  const st = s.mode === "drive" ? 1 : s.stamina == null ? 1 : s.stamina;
  attr(el.stArc, "stroke-dasharray", arcDash(q2(st)));
  cls(el.radar, "st-low", st < 0.2);
  // Food, water and energy step out beside the radar only when they get low (or while Status is held)
  for (const [k, , , warnAt] of NEEDS) {
    const e = el.need[k], value = needs?.[k];
    const v = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 100;
    const low = v <= warnAt + (e.row.hidden || !memo(e.row).low ? 0 : NEED_RECOVERY_MARGIN);
    memo(e.row).low = low;
    vis(e.row, low || reveal);
    attr(e.bar, "stroke-dasharray", `${Math.round(v)} 100`);
    attr(e.row, "aria-valuenow", String(Math.round(v)));
    cls(e.row, "low", low); cls(e.row, "crit", v < 12);
  }
}

function updStatus(s, reveal) {
  text(el.day, `Day ${s.day ?? 1}`);
  text(el.clock, s.clock ?? "");
  html(el.wxIcon, icon(weatherIcon(s.weather, s.clock)));
  text(el.weather, s.weather ?? "");
  text(el.tempC, s.tempC == null ? "" : `${Math.round(s.tempC)}°C`);
  text(el.money, `$${Math.floor(s.money ?? 0)}`);
  text(el.vehicle, s.vehicleName || "");
  text(el.trip, fmtDist(s.trip, s.units));
  // Surface the status line briefly when the hour, day, money or weather changes (not on the first frame)
  const hour = String(s.clock ?? "").slice(0, 2), money = Math.floor(s.money ?? 0), now = performance.now();
  if (seen.hour !== null && (hour !== seen.hour || money !== seen.money || s.weather !== seen.weather || s.day !== seen.day)) peekUntil = now + PEEK_MS;
  seen = { hour, money, weather: s.weather, day: s.day };
  cls(el.status, "on", reveal || now < peekUntil);
}

function updDrive(s) {
  const t = s.tel;
  if (!t) return;
  const mi = s.units === "mi";
  text(el.speed, String(Math.round(Math.abs(t.speed || 0) * (mi ? 2.23694 : 3.6))));
  text(el.unit, mi ? "mph" : "km/h");
  text(el.gear, String(t.gear ?? "–"));
  text(el.gearMode, t.gearMode === "manual" ? "M" : "");
  const ign = IGN[t.ignition] ?? "";
  vis(el.ign, !!ign); text(el.ign, ign);
  const red = t.redline || 5000, max = Math.ceil((red * 1.14) / 500) * 500, rpm = t.rpm || 0;
  css(el.rpmBar, "--v", String(Math.round(clamp01(rpm / max) * 120) / 120));
  cls(el.cluster, "redline", rpm >= red);

  const tank = t.tank || 1, ff = clamp01((t.fuel || 0) / tank);
  css(el.fuelBar, "--v", String(q2(ff)));
  text(el.fuelTxt, `${(t.fuel || 0).toFixed((t.fuel || 0) < 10 ? 1 : 0)} L`);
  cls(el.fuelRow, "low", ff < 0.15); cls(el.fuelRow, "crit", ff < 0.06);

  const hot = !!t.overheating || (t.temp || 0) > 108;
  vis(el.tempRow, hot);
  if (hot) { text(el.tempTxt, `${Math.round(t.temp ?? 0)}°C`); cls(el.tempRow, "crit", !!t.overheating); }
  vis(el.lampLights, !!t.lights);
  vis(el.lampBrake, !!t.parkingBrake);
}

function updWarns(s) {
  let list = s.mode === "drive" && s.tel && Array.isArray(s.tel.warnings) ? s.tel.warnings : [];
  if (showMode !== "full") list = list.filter((w) => w.level === "crit");
  if (showMode === "off" && !critOnly) list = [];
  let k = "";
  for (const w of list) k += `${w.id}|${w.level}|${w.text};`;
  if (k === sig.warns) return;
  sig.warns = k;
  const sorted = [...list].sort((a, b) => (b.level === "crit") - (a.level === "crit"));
  el.warns.innerHTML = sorted.slice(0, 4).map((w) => {
    const c = w.level === "crit";
    return `<div class="warn ${c ? "crit" : "warn"}">${icon(WARN_ICON[w.id] || "info")}<span>${esc(w.text)}</span></div>`;
  }).join("");
}

function fmtQty(q) {
  if (q == null || q === "") return "";
  return typeof q === "number" ? (Number.isInteger(q) ? String(q) : q.toFixed(1)) : String(q);
}
function keyRow(hints) {
  return hints.map((x) => {
    let key, label;
    if (typeof x === "string") { const i = x.indexOf(" "); key = i > 0 ? x.slice(0, i) : ""; label = i > 0 ? x.slice(i + 1) : x; }
    else { key = x.key; label = x.label; }
    return `<span>${key ? cap(key) : ""}${esc(label)}</span>`;
  }).join("");
}

function updTarget(s) {
  // what you're looking at, and what you can do with it
  const t = s.target, acts = Array.isArray(s.actions) ? s.actions : [];
  const showT = !!t || acts.length > 0;
  vis(el.target, showT);
  cls(el.centre, "has-target", showT);
  cls(el.cross, "aim", showT);
  if (showT) {
    text(el.tName, t ? String(t.name ?? "") : "");
    const repeatsDoorState = t?.name && acts.length === 1 && /^(open|closed)$/i.test(t.note || "") &&
      acts[0].label?.toLowerCase().endsWith(t.name.toLowerCase());
    const info = [];
    if (t) {
      if (t.cond != null) { const c = Math.round(t.cond); info.push(`<span class="t-cond${c < 25 ? " bad" : ""}"><span class="bar"><i style="--v:${clamp01(c / 100)}"></i></span>${c}%</span>`); }
      if (t.qty != null && t.qty !== "") info.push(`<span>${esc(fmtQty(t.qty))}</span>`);
      if (t.note) info.push(`<span class="t-note">${esc(t.note)}</span>`);
    }
    html(el.tInfo, info.join(`<i class="sep"></i>`));
    vis(el.tInfo, info.length > 0);
    vis(el.tCard, !!t && !(repeatsDoorState && t.cond == null && t.qty == null));
    let k = "";
    for (const a of acts) k += `${a.key}|${a.label}|${a.blocked || ""}|${a.progress != null ? 1 : 0};`;
    if (k !== sig.actions) {
      sig.actions = k;
      el.acts.innerHTML = acts.slice(0, s.mode === "drive" ? 5 : 4).map((a) => {
        const key = /^[a-z]/.test(String(a.key)) ? bindingLabel(a.key) : a.key;   // accept action names as well as labels
        return `<div class="act${a.blocked ? " blocked" : ""}">${cap(key)}<span class="a-l">${esc(a.label)}</span>${a.blocked ? `<span class="a-b">${esc(a.blocked)}</span>` : ""}<span class="a-p" hidden><i></i></span></div>`;
      }).join("");
      actionRows = [...el.acts.children].map((r) => ({ row: r, p: r.querySelector(".a-p"), bar: r.querySelector(".a-p i") }));
    }
    for (let i = 0; i < actionRows.length; i++) {
      const a = acts[i], r = actionRows[i], has = a.progress != null && !a.blocked;
      vis(r.p, has);
      if (has) css(r.bar, "--v", String(q2(a.progress)));
    }
  } else if (sig.actions) { sig.actions = ""; el.acts.innerHTML = ""; actionRows = []; }
}

function updFoot(s) {
  // in your hands
  const hd = s.held;
  vis(el.held, !!hd);
  if (hd) {
    text(el.heldName, String(hd.name ?? ""));
    text(el.heldQty, fmtQty(hd.qty));
    const hints = Array.isArray(hd.hints) ? hd.hints : [];
    const k = hints.map((x) => (typeof x === "string" ? x : `${x.key} ${x.label}`)).join("|");
    if (k !== sig.held) { sig.held = k; el.heldHints.innerHTML = keyRow(hints); }
  }
  vis(el.cargo, !!s.cargoHint);
  if (s.cargoHint) text(el.cargoTxt, s.cargoHint);

  // stamina also gets a thin line under the prompt while sprinting, where your eyes are
  const st = s.stamina == null ? 1 : s.stamina;
  const showS = !!s.sprinting && st < 0.98;
  vis(el.stam, showS);
  if (showS) { css(el.stamBar, "--v", String(q2(st))); cls(el.stam, "low", st < 0.2); }
}

// Threat / pursuit / objective. Level is carried by the label and its icon, never colour alone.
function updEncounter(s) {
  const e = s.encounter && (s.encounter.title || s.encounter.text) ? s.encounter : null;
  vis(el.enc, !!e);
  if (e) {
    const lv = e.level === "crit" || e.level === "warn" ? e.level : "info";
    attr(el.enc, "data-level", lv);
    const [task, ...details] = String(e.text || e.title || "").split(" · ");
    const title = e.objective ? task : (e.title || task);
    const detail = e.objective ? details.join(" · ") : (e.title ? e.text : "");
    // A story objective is labelled with the mission it belongs to ("The Window Seat"), not the whole campaign path
    const missionName = e.objective && e.title ? String(e.title).split(" · ").pop() : "";
    html(el.encIcon, lv === "crit" ? critIcon() : lv === "warn" ? icon("warn") : "");
    text(el.encLabel, e.objective ? (missionName || "Objective") : lv === "crit" ? "Danger" : lv === "warn" ? "Warning" : "On the road");
    text(el.encTitle, String(title));
    text(el.encText, String(detail || ""));
    vis(el.encText, !!detail);
    const said = `${title}|${lv}`;
    if (said !== sig.enc) { sig.enc = said; el.enc.classList.remove("fresh"); void el.enc.offsetWidth; el.enc.classList.add("fresh"); }
    const p = e.pursuers && e.pursuers.total > 0 ? e.pursuers : null;
    vis(el.encPur, !!p);
    if (p) {
      const total = Math.min(12, Math.round(p.total)), able = Math.max(0, Math.min(total, Math.round(p.able)));
      const k = `${able}/${total}`;
      if (k !== sig.pips) {
        sig.pips = k;
        let out = "";
        for (let i = 0; i < total; i++) out += `<i class="${i < able ? "on" : ""}"></i>`;
        el.encPips.innerHTML = out;
      }
      text(el.encPurTxt, able === 0 ? (total === 1 ? "Pursuer out of the chase" : `All ${total} out of the chase`) : `${able} of ${total} still chasing`);
    }
  }
  // One line of "what can I do now": main's prompt first, else the encounter's own (given without a key).
  let pr = s.prompt ? String(s.prompt) : "", key = "";
  const m = /^(\S{1,6}) {2,}(\S.*)$/.exec(pr);            // "E  Talk to the hitchhiker"
  if (m) { key = m[1]; pr = m[2]; }
  else if (!pr && s.encounter && s.encounter.prompt) {
    const drive = s.mode === "drive", aimed = !drive && (s.target || (Array.isArray(s.actions) && s.actions.length));
    if (!aimed) { pr = String(s.encounter.prompt); key = bindingLabel(drive ? "talk" : "use"); }
  }
  vis(el.prompt, !!pr);
  if (pr) html(el.prompt, `${key ? cap(key) : ""}<span>${esc(pr)}</span>`);
  if (s.subtitle !== undefined) argSub = s.subtitle && s.subtitle.text ? s.subtitle : null;
  showSub();
}
function showSub() {
  const sub = argSub || saySub;
  vis(el.sub, !!sub);
  if (!sub) return;
  text(el.subName, String(sub.name || ""));
  vis(el.subName, !!sub.name);
  text(el.subText, String(sub.text));
}
// bus "npc:say" { npc?, name, text, ms }: a subtitle for ms (also when main passes none) and one soft blip per line,
// pitched per speaker so two people do not sound alike.
function onSay(d) {
  if (!root || !d || !d.text) return;
  saySub = { name: d.name ? String(d.name) : "", text: String(d.text) };
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { saySub = null; showSub(); }, Math.max(800, d.ms || 3500));
  showSub();
  let h = 0;
  for (const c of saySub.name) h = (h * 31 + c.charCodeAt(0)) & 0xffff;
  sfx("npc_talk", { pos: d.pos || (d.npc && d.npc.pos) || undefined, rate: 0.8 + (h % 9) * 0.06 });
}

function updShared(s) {
  updEncounter(s);
  const p = s.progress;
  vis(el.prog, !!p);
  if (p) { text(el.progLabel, `${p.label ?? ""} ${Math.round(clamp01(p.pct) * 100)}%`); css(el.progBar, "--v", String(q2(p.pct))); }
  // A new song gets one quiet line in the feed
  const m = s.music !== undefined ? s.music : pushedMusic, key = m && m.title ? `${m.title}\n${m.artist || ""}` : "";
  if (key !== lastMusic) {
    lastMusic = key;
    if (key) onNotify({ text: m.artist ? `♪  ${m.title} – ${m.artist}` : `♪  ${m.title}`, level: "info", key: "music", ms: 5000 });
  }
}

function refreshLock() {
  if (!root) return;
  vis(el.lock, visible && !dimmed && !lockedNow && showMode !== "off");
}

export const hud = {
  init({ prefs: p } = {}) {
    if (!root) {
      build();
      on("notify", onNotify);
      on("npc:say", onSay);
      on("pointerlock", (v) => { lockedNow = !!v; refreshLock(); });
    }
    lockedNow = !!document.pointerLockElement;
    root.hidden = !visible;
    if (p) hud.applyPrefs(p);
    refreshLock();
    return hud;
  },
  applyPrefs(p) {
    prefs = p || prefs;
    if (!root || !prefs) return;
    const h = prefs.hud || {}, a = prefs.a11y || {};
    root.style.setProperty("--hud-scale", String(Math.max(0.75, Math.min(1.5, h.scale ?? 1))));
    root.style.setProperty("--hud-opacity", String(Math.max(0.3, Math.min(1, h.opacity ?? 1))));
    showMode = h.show === "minimal" || h.show === "off" ? h.show : "full";
    critOnly = h.critical !== false;
    root.classList.toggle("show-minimal", showMode === "minimal");
    root.classList.toggle("show-off", showMode === "off");
    root.classList.toggle("keep-crit", critOnly);
    root.classList.toggle("no-help", h.help === false);
    root.classList.toggle("hc", !!a.highContrast);
    document.documentElement.classList.toggle("lh-reduce-motion", !!a.reduceMotion);
    sig.warns = "\0";                                   // re-filter warnings on the next update
    if (showMode === "off") for (const n of [...notes.active]) if (!(critOnly && n.level === "crit")) noteDrop(n, true);
    refreshLock();
  },
  setVisible(v) { visible = !!v; if (root) { root.hidden = !visible; refreshLock(); } },
  dim(v) { dimmed = !!v; if (root) { root.classList.toggle("dim", dimmed); refreshLock(); } },
  // Called every frame with the state object of ARCHITECTURE §10.
  update(s) {
    if (!root || !s) return;
    const mode = s.mode === "drive" ? "drive" : "foot";
    // Status is held (or the radar was tapped); the pause menu and inventory show it too
    const reveal = touchReveal || dimmed || (!!visible && isDown("status"));
    attr(root, "data-mode", mode);
    cls(root, "reveal", reveal);
    cls(root, "has-journal", !!s.journal);
    updStatus(s, reveal);
    updNeeds(s.needs, s, reveal);
    updWarns(s);
    updTarget(s);
    if (mode === "drive") updDrive(s); else updFoot(s);
    updShared(s);
    renderKeys(mode);
  },
  // Taking a hit: the screen edges flash red, harder for a bigger hit (0..1), then fade over about half a second
  damageFlash(strength = 0.6) {
    const hit = vig && vig.querySelector(".v-hit");
    if (!hit) return;
    const s = Math.max(0.25, Math.min(1, strength));
    hit.style.transition = "none";
    hit.style.opacity = String(s);
    void hit.offsetWidth;                    // restart the fade even if a flash is already running
    hit.style.transition = `opacity ${0.35 + 0.4 * s}s ease-out`;
    hit.style.opacity = "0";
  },
  // hurt / tired 0..1 – red-brown and dark edge vignettes
  setVignette({ hurt = 0, tired = 0 } = {}) {
    if (!vig) return;
    css(vig, "--hurt", String(q2(hurt)));
    css(vig, "--tired", String(q2(tired)));
  },
  // Full-screen fade (sleeping, blackouts). opacity 0..1, optional centred text.
  fade(opacity, txt) {
    if (!fadeEl) return;
    const o = q2(opacity);
    vis(fadeEl, o > 0);
    css(fadeEl, "--o", String(o));
    text(fadeEl.firstChild, txt || "");
  },
  // Alternative to state.music: push the current track ({title, artist} | null); one line shows when it changes.
  setNowPlaying(t) { pushedMusic = t && t.title ? t : null; },
  // Drop any subtitle still on screen (new journey, back to the menu).
  clearSubtitle() { saySub = argSub = null; clearTimeout(sayTimer); if (root) showSub(); },
  // Direct access for main.js / tests (bus "notify" is the normal route).
  notify: onNotify,
  get root() { return root; },
};
export default hud;
