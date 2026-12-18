// Long Haul – maps: the minimap in the HUD and the full map (M). The desert itself is always drawn; roads and places
// only where this player has found them: the stretches of road they have driven, their own off-road tracks and the places
// they have discovered. Routes to where the player is headed are drawn over the top. A Digimap in the
// pockets or hands adds the road ahead and the next open fuel and services (main.js decides what it reveals).
// Convoy members are drawn too. Forward along the road (+z) is up; the road's left (+x) is screen-left.
import { roadX, getSeed } from "./world/terrain.js";
import { groundColorAt } from "./world/index.js";

// ── What this player has seen (saved with the journey) ──
const NEAR_ROAD = 120;     // closer than this to the road counts as driving it…
const SEE = 250;           // …and reveals this far along it either way
const TRAIL_STEP = 25;     // metres between remembered off-road points
const TRAIL_MAX = 20000;

export class MapMemory {
  constructor() { this.road = []; this.trail = []; }      // road: sorted, merged [z0, z1]; trail: [x, z] points
  reset() { this.road = []; this.trail = []; }
  serialize() { return { road: this.road.map(([a, b]) => [Math.round(a), Math.round(b)]), trail: this.trail }; }
  restore(d) {
    this.reset();
    if (!d || typeof d !== "object") return;
    if (Array.isArray(d.road)) for (const r of d.road) if (Array.isArray(r) && isFinite(r[0]) && isFinite(r[1])) this.addRoad(r[0], r[1]);
    if (Array.isArray(d.trail)) this.trail = d.trail.filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).slice(-TRAIL_MAX);
  }
  addRoad(a, b) {
    const R = this.road;
    let i = 0;
    while (i < R.length && R[i][1] < a) i++;
    let j = i;
    while (j < R.length && R[j][0] <= b) { a = Math.min(a, R[j][0]); b = Math.max(b, R[j][1]); j++; }
    R.splice(i, j - i, [a, b]);
  }
  covered(z) { return this.road.some(([a, b]) => z >= a && z <= b); }
  record(x, z) {
    if (Math.abs(x - roadX(z)) < NEAR_ROAD) {
      const R = this.road;
      if (!R.some(([a, b]) => z - SEE >= a && z + SEE <= b)) this.addRoad(z - SEE, z + SEE);
      return;
    }
    const l = this.trail[this.trail.length - 1];
    if (!l || Math.hypot(l[0] - x, l[1] - z) > TRAIL_STEP) {
      this.trail.push([Math.round(x), Math.round(z)]);
      if (this.trail.length > TRAIL_MAX) this.trail.shift();
    }
  }
  get extent() { return this.road.length ? [this.road[0][0], this.road[this.road.length - 1][1]] : null; }
}

// ── Ground colour tiles ──
// Squares of the whole desert in the terrain's own colours, built a few at a time and kept (per seed). Level 0 is 256 m
// sampled every 8 m; each level up doubles the square (same 32 samples a side), so a zoomed-out map stays cheap.
const TILE = 256, TPX = 32, TILE_CAP = 1600;
const tiles = new Map();
let tileSeed = null;
const _rgb = [0, 0, 0];
const toS = (c) => Math.round(255 * Math.min(1, Math.pow(Math.max(0, c), 1 / 2.2)));
// The tile level for a zoom: tiles at least ~28 px across on screen
const tileLevel = (scale) => Math.max(0, Math.min(8, Math.ceil(Math.log2(28 / (TILE * scale)))));
function buildTile(tx, tz, size, paper) {
  const c = document.createElement("canvas");
  c.width = c.height = TPX;
  const g = c.getContext("2d"), img = g.createImageData(TPX, TPX), step = size / TPX;
  for (let j = 0; j < TPX; j++) for (let i = 0; i < TPX; i++) {
    // canvas x grows to the road's right (−x), canvas y grows backwards (−z)
    groundColorAt((tx + 1) * size - (i + 0.5) * step, (tz + 1) * size - (j + 0.5) * step, _rgb);
    const o = (j * TPX + i) * 4;
    const red = toS(_rgb[0]), green = toS(_rgb[1]), blue = toS(_rgb[2]);
    if (paper) {
      const ink = (red * .25 + green * .55 + blue * .2 - 143) * 1.3;
      img.data[o] = 171 + ink;
      img.data[o + 1] = 132 + ink;
      img.data[o + 2] = 86 + ink * .85;
    } else {
      img.data[o] = red; img.data[o + 1] = green; img.data[o + 2] = blue;
    }
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
// ── Drawing ──
export const KIND_STYLE = {
  start:    { letter: "⌂", color: "#f1e9d8", label: "Home" },
  station:  { letter: "F", color: "#f2aa2e", label: "Fuel" },
  garage:   { letter: "G", color: "#7fc3b5", label: "Garage" },
  diner:    { letter: "D", color: "#e98b6d", label: "Diner" },
  motel:    { letter: "M", color: "#c7a0e0", label: "Motel" },
  home:     { letter: "H", color: "#c9bfae", label: "House" },
  junkyard: { letter: "J", color: "#a9a18f", label: "Junkyard" },
  wreck:    { letter: "×", color: "#a9a18f", label: "Wreck" },
};
const STORY = "#ffc23d", DEST = "#4fa8ff";
const MEMBER = "#5fc4d6", ME = "#f2aa2e", ROAD = "#3a3631", ROAD_EDGE = "rgba(241,233,216,0.75)", INTEL = "#f2aa2e";

// view: { cx, cz (world point at the centre), scale (px per metre) }
// d: { memory, sites: [{ x, z, kind, name, start?, state: "found" | "ruin" | "intel", route? }], reveal: [z0, z1] | null,
//      me: { x, z, yaw }, members: [{ name, x, z, paused }], labels, edge (clamp members to the border), dpr,
//      pins: [{ x, z, name, current }] (story places; the current objective's is ringed), waypoint: { x, z, name } | null,
//      paper: use the HUD chart's terrain palette, reduceMotion, tileMs: time allowed for building ground tiles }
// → true when ground tiles are still waiting to be built (draw again soon)
export function drawMap(ctx, w, h, view, d) {
  const { cx, cz, scale } = view, k = d.dpr || 1;
  const sx = (x) => w / 2 - (x - cx) * scale, sy = (z) => h / 2 - (z - cz) * scale;
  const zLo = cz - h / 2 / scale - 50, zHi = cz + h / 2 / scale + 50;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = d.paper ? "#aa8153" : "#110e0b"; ctx.fillRect(0, 0, w, h);

  // The ground, in its own colours…
  if (getSeed() !== tileSeed) { tiles.clear(); tileSeed = getSeed(); }
  if (tiles.size > TILE_CAP) tiles.clear();
  const L = tileLevel(scale), size = TILE * (1 << L), xHalfV = w / 2 / scale, tpx = size * scale;
  const until = performance.now() + (d.tileMs || 4);
  let pending = false;
  ctx.imageSmoothingEnabled = true;
  // The whole desert, nearest the middle of the view first so the part you're looking at fills in first
  const want = [];
  for (let tz = Math.floor(zLo / size); tz <= Math.floor(zHi / size); tz++)
    for (let tx = Math.floor((cx - xHalfV) / size); tx <= Math.floor((cx + xHalfV) / size); tx++) want.push([tx, tz]);
  want.sort((a, b) => Math.hypot((a[0] + 0.5) * size - cx, (a[1] + 0.5) * size - cz) - Math.hypot((b[0] + 0.5) * size - cx, (b[1] + 0.5) * size - cz));
  for (const [tx, tz] of want) {
    const key = `${d.paper ? "paper" : "terrain"}:${L}:${tx},${tz}`;
    let t = tiles.get(key);
    if (t === undefined) {
      if (performance.now() > until) { pending = true; continue; }
      tiles.set(key, t = buildTile(tx, tz, size, d.paper));
    }
    ctx.drawImage(t, sx((tx + 1) * size), sy((tz + 1) * size), tpx + 0.5, tpx + 0.5);
  }

  const grid = d.paper ? 200 : scale > 0.004 ? 1000 : 10000;
  ctx.strokeStyle = d.paper ? "#f4d7aa43" : "#f1e9d812"; ctx.lineWidth = .8 * k;
  ctx.beginPath();
  for (let z = Math.ceil(zLo / grid) * grid; z < zHi; z += grid) { ctx.moveTo(0, sy(z)); ctx.lineTo(w, sy(z)); }
  const xHalf = w / 2 / scale;
  for (let x = Math.ceil((cx - xHalf) / grid) * grid; x < cx + xHalf; x += grid) { ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), h); }
  ctx.stroke();

  const step = Math.max(8, 5 * k / scale);
  const roadPath = (a, b) => {
    a = Math.max(a, zLo); b = Math.min(b, zHi);
    if (a >= b) return;
    ctx.beginPath();
    for (let z = a; ; z += step) { const zz = Math.min(z, b); const X = sx(roadX(zz)), Y = sy(zz); z === a ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); if (zz >= b) break; }
    ctx.stroke();
  };
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  // Digimap: the road ahead, dashed
  if (d.reveal) {
    ctx.strokeStyle = "rgba(242,170,46,0.55)"; ctx.lineWidth = Math.max(1.5 * k, 6 * scale); ctx.setLineDash([5 * k, 5 * k]);
    roadPath(d.reveal[0], d.reveal[1]);
    ctx.setLineDash([]);
  }
  // Side tracks to places found
  ctx.strokeStyle = "rgba(90,70,48,0.85)"; ctx.lineWidth = Math.max(1.5 * k, 4 * scale);
  for (const s of d.sites) if (s.route && s.state !== "intel") {
    ctx.beginPath(); s.route.pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.z)) : ctx.moveTo(sx(p.x), sy(p.z)))); ctx.stroke();
  }
  // Road driven: asphalt with pale edges
  ctx.strokeStyle = d.paper ? "#261b13" : ROAD_EDGE; ctx.lineWidth = Math.max(4 * k, 11 * scale);
  for (const [a, b] of d.memory.road) roadPath(a, b);
  ctx.strokeStyle = d.paper ? "#f3dcb0" : ROAD; ctx.lineWidth = Math.max(2 * k, 8 * scale);
  if (d.paper) ctx.setLineDash([4 * k, 2.8 * k]);
  for (const [a, b] of d.memory.road) roadPath(a, b);
  ctx.setLineDash([]);
  // Off-road tracks
  ctx.strokeStyle = "rgba(60,44,30,0.8)"; ctx.lineWidth = 1.5 * k; ctx.setLineDash([2 * k, 3 * k]);
  ctx.beginPath();
  let prev = null;
  for (const p of d.memory.trail) {
    if (p[1] < zLo - 500 || p[1] > zHi + 500) { prev = null; continue; }
    if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 120) ctx.lineTo(sx(p[0]), sy(p[1])); else ctx.moveTo(sx(p[0]), sy(p[1]));
    prev = p;
  }
  ctx.stroke(); ctx.setLineDash([]);

  // The way to go: along the highway from you to the objective (gold) and to your own destination (blue)
  for (const rt of d.routes || []) {
    if (!rt.pts || rt.pts.length < 2) continue;
    const path = () => { ctx.beginPath(); rt.pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.z)) : ctx.moveTo(sx(p.x), sy(p.z)))); };
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (d.paper && rt.road) {
      ctx.strokeStyle = "#2e2117";
      ctx.lineWidth = (rt.highway ? 5.2 : 2.6) * k;
      path(); ctx.stroke();
      ctx.strokeStyle = rt.highway ? "#f1daa9" : "#bc9768";
      ctx.lineWidth = (rt.highway ? 2.1 : 1.1) * k;
      if (rt.highway) ctx.setLineDash([4 * k, 2.4 * k]);
    } else {
      path(); ctx.strokeStyle = "#0d0a07d9"; ctx.lineWidth = Math.max(6 * k, 13 * scale); ctx.stroke();
      ctx.strokeStyle = rt.color; ctx.lineWidth = Math.max(3.5 * k, 8 * scale);
      ctx.setLineDash([9 * k, 6 * k]);
      ctx.lineDashOffset = d.reduceMotion ? 0 : -performance.now() / 40 * k;
    }
    path(); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }

  // Places
  const r = (d.labels ? 8 : 6) * k;
  ctx.font = `700 ${Math.round(r * 1.25)}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const s of d.sites) {
    if (s.z < zLo || s.z > zHi) continue;
    const st = KIND_STYLE[s.start ? "start" : s.kind] || KIND_STYLE.wreck, X = sx(s.x), Y = sy(s.z);
    if (X < -r || X > w + r) continue;
    const ruin = s.state === "ruin", intel = s.state === "intel";
    ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2);
    ctx.fillStyle = intel ? "rgba(17,14,11,0.9)" : ruin ? "#4a443c" : st.color; ctx.fill();
    ctx.lineWidth = 1.5 * k; ctx.strokeStyle = intel ? INTEL : "rgba(0,0,0,0.6)";
    if (intel) ctx.setLineDash([2 * k, 2 * k]);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = intel ? INTEL : ruin ? "#a9a18f" : "#16120d";
    ctx.fillText(st.letter, X, Y + 0.5 * k);
    if (ruin) { ctx.strokeStyle = "#c9bfae"; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(X - r * 0.8, Y + r * 0.8); ctx.lineTo(X + r * 0.8, Y - r * 0.8); ctx.stroke(); }
    if (d.labels && scale > 0.012 && s.name) label(ctx, s.name + (ruin ? " (closed down)" : ""), X + r + 4 * k, Y, k, intel ? INTEL : "#e7dcc6", "left");
  }

  // Story places: gold stars, the one the current objective sends you to ringed (and held at the minimap's edge)
  const clampEdge = (X, Y) => {
    if (!d.edge) return [X, Y, false];
    if (d.round) {                       // a round radar: hold markers on its rim
      const R = Math.min(w, h) / 2 - 10 * k, dx = X - w / 2, dy = Y - h / 2, dd = Math.hypot(dx, dy);
      return dd <= R ? [X, Y, false] : [w / 2 + dx / dd * R, h / 2 + dy / dd * R, true];
    }
    const pad = 9 * k, cX = Math.min(w - pad, Math.max(pad, X));
    let top = pad, bottom = h - pad;
    if (d.paper) {
      // Leave the north tab and the clipped paper corner clear of markers.
      top += .15 * h * Math.min(1, Math.max(0, (.32 * w + pad - cX) / (.14 * w)));
      bottom -= .12 * h * Math.max(0, (cX + pad - .88 * w) / (.12 * w));
    }
    const cY = Math.min(bottom, Math.max(top, Y));
    return [cX, cY, cX !== X || cY !== Y];
  };
  const pulse = d.reduceMotion ? .5 : .5 + .5 * Math.sin(performance.now() / 260);
  for (const pin of d.pins || []) {
    if (d.paper && !pin.current) continue;
    let X = sx(pin.x), Y = sy(pin.z), off = false;
    if (pin.current) [X, Y, off] = clampEdge(X, Y);
    else if (X < -r || X > w + r || Y < -r || Y > h + r) continue;
    const pr = (off ? 0.75 : 1) * r * (pin.current ? 1.15 : 0.95);
    if (d.paper) {
      ctx.beginPath(); ctx.arc(X, Y, pr, 0, Math.PI * 2);
      ctx.fillStyle = "#fff0d7"; ctx.fill(); ctx.lineWidth = 1.5 * k; ctx.strokeStyle = "#21160d"; ctx.stroke();
      ctx.beginPath(); ctx.arc(X, Y, 2 * k, 0, Math.PI * 2);
      ctx.fillStyle = "#21160d"; ctx.fill();
      continue;
    }
    if (pin.current && !off) {
      ctx.beginPath(); ctx.arc(X, Y, pr + (4 + 4 * pulse) * k, 0, Math.PI * 2);
      ctx.lineWidth = 2 * k; ctx.strokeStyle = `rgba(255,194,61,${0.35 + 0.5 * pulse})`; ctx.stroke();
    }
    star(ctx, X, Y, pr, pin.current ? STORY : "#c99a35");
    if (d.labels && pin.name && (pin.current || scale > 0.006)) label(ctx, pin.name, X + pr + 4 * k, Y, k, STORY, "left");
  }
  // Your destination: a blue pin (held at the minimap's edge when it's off it)
  if (d.waypoint) {
    let [X, Y, off] = clampEdge(sx(d.waypoint.x), sy(d.waypoint.z));
    const s = (off ? 6 : 8) * k;
    ctx.beginPath();
    ctx.moveTo(X, Y); ctx.lineTo(X - s * 0.7, Y - s * 1.3); ctx.arc(X, Y - s * 1.6, s * 0.75, Math.PI * 0.8, Math.PI * 0.2); ctx.closePath();
    ctx.fillStyle = DEST; ctx.fill(); ctx.lineWidth = 1.5 * k; ctx.strokeStyle = "#0d0a07"; ctx.stroke();
    ctx.beginPath(); ctx.arc(X, Y - s * 1.6, s * 0.3, 0, Math.PI * 2); ctx.fillStyle = "#0d0a07"; ctx.fill();
    if (d.labels) label(ctx, d.waypoint.name || "Destination", X + s + 4 * k, Y - s * 1.4, k, DEST, "left");
  }

  // Convoy members (clamped to the edge on the minimap when out of view)
  for (const m of d.members || []) {
    let X = sx(m.x), Y = sy(m.z), off = false;
    if (d.edge && d.round) [X, Y, off] = clampEdge(X, Y);
    else if (d.edge) {
      const pad = 8 * k, cX = Math.min(w - pad, Math.max(pad, X)), cY = Math.min(h - pad, Math.max(pad, Y));
      off = cX !== X || cY !== Y; X = cX; Y = cY;
    }
    ctx.beginPath(); ctx.arc(X, Y, (off ? 4 : 6) * k, 0, Math.PI * 2);
    ctx.fillStyle = m.paused ? "#8a8274" : MEMBER; ctx.fill();
    ctx.lineWidth = 1.5 * k; ctx.strokeStyle = "#0d0a07"; ctx.stroke();
    if (m.paused && !off) { ctx.fillStyle = "#0d0a07"; ctx.fillRect(X - 2.5 * k, Y - 3 * k, 1.8 * k, 6 * k); ctx.fillRect(X + 0.7 * k, Y - 3 * k, 1.8 * k, 6 * k); }
    if (d.labels) label(ctx, "@" + m.name + (m.paused ? " (paused)" : ""), X + 9 * k, Y, k, m.paused ? "#c9bfae" : MEMBER, "left");
  }

  // You
  if (d.me) {
    const X = sx(d.me.x), Y = sy(d.me.z), fx = -Math.sin(d.me.yaw), fy = -Math.cos(d.me.yaw), s = 9 * k;
    ctx.beginPath();
    ctx.moveTo(X + fx * s, Y + fy * s);
    ctx.lineTo(X - fx * s * 0.6 + fy * s * 0.6, Y - fy * s * 0.6 - fx * s * 0.6);
    ctx.lineTo(X - fx * s * 0.25, Y - fy * s * 0.25);
    ctx.lineTo(X - fx * s * 0.6 - fy * s * 0.6, Y - fy * s * 0.6 + fx * s * 0.6);
    ctx.closePath();
    ctx.fillStyle = ME; ctx.fill(); ctx.lineWidth = 1.5 * k; ctx.strokeStyle = "#0d0a07"; ctx.stroke();
  }
  ctx.restore();
  return pending;
}
function star(ctx, X, Y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r * 1.05;
    i ? ctx.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr) : ctx.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = "#0d0a07"; ctx.stroke();
}
function label(ctx, text, x, y, k, color, align) {
  ctx.save();
  ctx.font = `600 ${Math.round(11 * k)}px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.lineWidth = 3 * k; ctx.strokeStyle = "rgba(13,10,7,0.9)"; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.restore();
}

function fit(canvas) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  return dpr;
}

// ── HUD minimap: centred on you, ~2 km across ──
export class Minimap {
  constructor() { this.el = null; this.cv = null; this.t = 0; }
  mount() {
    if (this.el && this.el.isConnected) return true;
    const host = document.querySelector("#hud .hud-map");
    if (!host) return false;
    this.el = document.createElement("div");
    this.el.className = "lh-minimap"; this.el.setAttribute("aria-hidden", "true");
    this.el.innerHTML = `<canvas></canvas>`;
    this.cv = this.el.querySelector("canvas");
    host.appendChild(this.el);
    return true;
  }
  // data(): the drawMap data; drawn ~8×/s
  update(dt, visible, data) {
    if (!this.mount()) return;
    this.el.hidden = !visible;
    const hud = this.el.closest("#hud");
    hud?.classList.toggle("no-map", !visible);   // the radar's rim and needs stay; only the map itself steps aside
    if (!visible || (this.t -= dt) > 0) return;
    this.t = 0.12;
    const dpr = fit(this.cv), d = data();
    if (!d.me) return;
    const w = this.cv.width, h = this.cv.height;
    const span = hud?.dataset.mode === "drive" ? 1900 : d.pins?.length ? 900 : 1400;
    const scale = w / span;
    drawMap(this.cv.getContext("2d"), w, h, { cx: d.me.x, cz: d.me.z + .1 * h / scale, scale }, { ...d, dpr, edge: true, round: true, labels: false, paper: false, reduceMotion: document.documentElement.classList.contains("lh-reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches });
  }
}

// ── Full map: drag to move, wheel / +/- to zoom, C to centre ──
// opts.onPick(x, z, pin | null): a click (not a drag) on the map; opts.onClear(): a right-click
export class MapView {
  constructor() { this.cv = null; this.view = null; this.data = null; this.timer = null; this.drag = null; this.opts = {}; }
  attach(canvas, data, opts = {}) {
    this.detach();
    this.cv = canvas; this.data = data; this.opts = opts;
    const d = data();
    // Opens centred on you, at the zoom you left it at
    this.view = { cx: d.me ? d.me.x : 0, cz: d.me ? d.me.z : 0, scale: this.view ? this.view.scale : 0.1 };
    // One finger (or the mouse) drags; two fingers pinch to zoom
    const fingers = this.fingers = new Map();
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener("pointerdown", this._down = (e) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      if (fingers.size === 2) { this.drag = null; this.pinch = spread(); return; }
      if (fingers.size === 1) this.drag = { x: e.clientX, y: e.clientY, cx: this.view.cx, cz: this.view.cz };
    });
    canvas.addEventListener("pointercancel", this._cancel = (e) => { fingers.delete(e.pointerId); this.drag = null; if (fingers.size < 2) this.pinch = 0; });
    canvas.addEventListener("pointermove", this._move = (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && fingers.size === 2) {
        const d = spread();
        if (d > 0 && this.pinch > 0) this.zoom(d / this.pinch);
        this.pinch = d;
        return;
      }
      if (!this.drag) return;
      const s = this.view.scale;       // CSS px per metre, like the pointer
      this.view.cx = this.drag.cx + (e.clientX - this.drag.x) / s; this.view.cz = this.drag.cz + (e.clientY - this.drag.y) / s;
      this.draw();
    });
    canvas.addEventListener("pointerup", this._up = (e) => {
      fingers.delete(e.pointerId);
      if (this.pinch) { if (fingers.size < 2) this.pinch = 0; this.drag = null; return; }
      const dr = this.drag;
      this.drag = null;
      if (!dr || e.button !== 0 || Math.hypot(e.clientX - dr.x, e.clientY - dr.y) > 5 || !this.opts.onPick) return;
      const r = canvas.getBoundingClientRect(), s = this.view.scale;
      const X = e.clientX - r.left, Y = e.clientY - r.top;
      const x = this.view.cx - (X - r.width / 2) / s, z = this.view.cz - (Y - r.height / 2) / s;
      // a click near a story place snaps to it
      const d = this.data();
      let pin = null, best = 16;
      for (const p of d.pins || []) {
        const px = r.width / 2 - (p.x - this.view.cx) * s, py = r.height / 2 - (p.z - this.view.cz) * s, dd = Math.hypot(px - X, py - Y);
        if (dd < best) { best = dd; pin = p; }
      }
      this.opts.onPick(pin ? pin.x : x, pin ? pin.z : z, pin);
      this.draw();
    });
    canvas.addEventListener("contextmenu", this._ctx = (e) => { e.preventDefault(); if (this.opts.onClear) { this.opts.onClear(); this.draw(); } });
    canvas.addEventListener("wheel", this._wheel = (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
    this.timer = setInterval(() => { if (!this.cv || !this.cv.isConnected) this.detach(); else this.draw(); }, 250);
    this.draw();
  }
  detach() {
    clearInterval(this.timer); this.timer = null;
    if (this.cv) {
      this.cv.removeEventListener("pointerdown", this._down); this.cv.removeEventListener("pointermove", this._move);
      this.cv.removeEventListener("pointerup", this._up); this.cv.removeEventListener("wheel", this._wheel);
      this.cv.removeEventListener("contextmenu", this._ctx); this.cv.removeEventListener("pointercancel", this._cancel);
    }
    this.cv = null;
  }
  zoom(f) { if (!this.view) return; this.view.scale = Math.min(0.5, Math.max(0.0015, this.view.scale * f)); this.draw(); }
  centre() { const d = this.data && this.data(); if (d && d.me && this.view) { this.view.cx = d.me.x; this.view.cz = d.me.z; this.draw(); } }
  draw() {
    if (!this.cv) return;
    const dpr = fit(this.cv), d = this.data();
    const more = drawMap(this.cv.getContext("2d"), this.cv.width, this.cv.height, { ...this.view, scale: this.view.scale * dpr }, { ...d, dpr, labels: true, edge: false, tileMs: 10 });
    // Ground still filling in: keep drawing every frame until it's done
    if (more && !this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); });
  }
}
