// Long Haul – procedural materials and canvas textures for vehicles. Nothing here touches the DOM at import:
// call prepareMaterials() (from vehicles/index.js prepare()) before building any vehicle visual.
import * as THREE from "three";
import { mulberry } from "./ground.js";
import { remap } from "./loft.js";
import { surfaceMap } from "../surfaces.js";

export const M = {};            // shared materials, filled by prepareMaterials()
const paintCache = new Map();
let ready = false;
export const materialsReady = () => ready;

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
function tex(c, { srgb = true, repeat = null, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = aniso;
  return t;
}
const css = (hex, a = 1) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;
function mix(a, b, t) {
  const ch = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
// Soft irregular blotch made of overlapping radial gradients
function blotch(g, R, x, y, r, color, alpha, n = 7) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, d = R() * r * 0.7, rr = r * (0.35 + R() * 0.6);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.6;
    const gr = g.createRadialGradient(px, py, 0, px, py, rr);
    gr.addColorStop(0, css(color, alpha)); gr.addColorStop(0.6, css(color, alpha * 0.55)); gr.addColorStop(1, css(color, 0));
    g.fillStyle = gr; g.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
}
function speckle(g, R, w, h, n, colors, amin, amax, smin = 1, smax = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = css(colors[(R() * colors.length) | 0], amin + R() * (amax - amin));
    const s = smin + R() * (smax - smin);
    g.fillRect(R() * w, R() * h, s, s);
  }
}

// ── Body paint ────────────────────────────────────────────────────────────────────────────────
// UV layout (see loft.js): u runs nose → tail, v runs up the profile from the rocker (0) over the shoulder (~0.3)
// to the centre line of the hood / roof (~0.6+). So low v collects dust and rust, high v is sun-bleached.
function paintTextures(color, wear, seed) {
  const W = 1024, H = 512, R = mulberry(seed);
  const c = canvas(W, H), g = c.getContext("2d");
  const rc = canvas(W, H), rg = rc.getContext("2d");        // roughness (G) / metalness (B)
  const hc = canvas(W / 2, H / 2), hg = hc.getContext("2d"), relief = mulberry(seed ^ 27344);
  const Y = (v) => (1 - v) * H;
  g.fillStyle = css(color); g.fillRect(0, 0, W, H);
  rg.fillStyle = "rgb(0,105,0)"; rg.fillRect(0, 0, W, H);
  hg.scale(0.5, 0.5);
  hg.fillStyle = "#858585"; hg.fillRect(0, 0, W, H);
  // Sun fade on upward-facing panels: chalky, lighter, patchy
  const faded = mix(color, 0xd9d2c4, 0.18 + wear * 0.42);
  const fg = g.createLinearGradient(0, Y(0.27), 0, Y(0.42));
  fg.addColorStop(0, css(faded, 0)); fg.addColorStop(1, css(faded, 0.25 + wear * 0.6));
  g.fillStyle = fg; g.fillRect(0, 0, W, Y(0.27));
  for (let i = 0; i < 26 + wear * 40; i++) {
    const x = R() * W, y = R() * Y(0.3);
    blotch(g, R, x, y, 30 + R() * 90, mix(faded, 0xe6e0d4, R() * 0.6), 0.1 + R() * 0.2 * wear, 5);
    blotch(rg, R, x, y, 40 + R() * 80, 0x00d000, 0.3, 4);
  }
  // Tonal variation everywhere
  for (let i = 0; i < 60; i++) blotch(g, R, R() * W, R() * H, 40 + R() * 120, R() < 0.5 ? mix(color, 0x000000, 0.35) : mix(color, 0xffffff, 0.3), 0.06 + R() * 0.07, 4);
  // Primer / old repair patches
  for (let i = 0; i < wear * 5; i++) {
    const x = R() * W, y = Y(0.03 + R() * 0.25), w = 40 + R() * 110, h = 20 + R() * 50;
    g.fillStyle = css(R() < 0.5 ? 0x8d8f8c : mix(color, 0x777777, 0.5), 0.5); g.fillRect(x, y - h, w, h);
  }
  // Rust: along the rocker, wheel-arch height band, seams, and scattered scabs
  const rust = [0x6a3418, 0x8a4a22, 0x4f260f, 0x9c5a2c];
  const rustAt = (x, y, r, a) => {
    const oxide = rust[(R() * 4) | 0];
    blotch(g, R, x, y, r, oxide, a, 6);
    blotch(g, R, x, y, r * 0.5, 0x3a1c0c, a * 0.8, 3);
    blotch(rg, R, x, y, r, 0x00ff00, 0.9, 4);
    // Small, sharp flakes and pitting over the broad corrosion patches.
    for (let i = 0; i < 18; i++) {
      const angle = relief() * Math.PI * 2, distance = Math.sqrt(relief()) * r;
      const dx = x + Math.cos(angle) * distance, dy = y + Math.sin(angle) * distance * 0.64;
      const size = 0.55 + relief() * (1.25 + r * 0.11);
      g.fillStyle = css(oxide, a * (0.48 + relief() * 0.45));
      hg.fillStyle = relief() < 0.42 ? "#9b9b9b" : "#525252";
      g.fillRect(dx, dy, size, size * 0.62);
      hg.fillRect(dx, dy, size, size * 0.62);
    }
  };
  for (let i = 0; i < 30 + wear * 110; i++) rustAt(R() * W, Y(R() * R() * 0.14), 6 + R() * (10 + 26 * wear), 0.25 + 0.5 * wear);
  for (let i = 0; i < wear * 46; i++) rustAt(R() * W, Y(0.05 + R() * 0.6), 4 + R() * 22 * wear, 0.2 + 0.45 * wear);
  for (let i = 0; i < 8 + wear * 16; i++) {                 // streaks running down from scabs
    const x = R() * W, y = Y(0.1 + R() * 0.18), len = 20 + R() * 70;
    const sg = g.createLinearGradient(0, y, 0, y + len);
    sg.addColorStop(0, css(0x7a4424, 0.35 * (0.4 + wear))); sg.addColorStop(1, css(0x7a4424, 0));
    g.fillStyle = sg; g.fillRect(x, y, 2 + R() * 5, len);
  }
  // Scratches and stone chips
  g.lineWidth = 1;
  for (let i = 0; i < 70 + wear * 120; i++) {
    const x = R() * W, y = R() * H, a = (R() - 0.5) * 0.5, l = 6 + R() * 50;
    g.strokeStyle = css(R() < 0.6 ? 0xd8d4cc : 0x3b2a20, 0.12 + R() * 0.25);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    if (i % 3 === 0) {
      hg.strokeStyle = "rgba(38,38,38,0.27)";
      hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); hg.stroke();
    }
  }
  speckle(g, R, W, H, 2500, [0xe8e2d6, 0x2b211a, 0x7a4424], 0.08, 0.3);
  // Dust: thick along the bottom, thin film and drips higher up
  const dust = 0xb39a74;
  const dg = g.createLinearGradient(0, Y(0), 0, Y(0.3));
  dg.addColorStop(0, css(dust, 0.75)); dg.addColorStop(0.35, css(dust, 0.38)); dg.addColorStop(1, css(dust, 0.06));
  g.fillStyle = dg; g.fillRect(0, Y(0.3), W, H - Y(0.3));
  const dr = rg.createLinearGradient(0, Y(0), 0, Y(0.3));
  dr.addColorStop(0, "rgba(0,245,0,0.9)"); dr.addColorStop(1, "rgba(0,245,0,0)");
  rg.fillStyle = dr; rg.fillRect(0, Y(0.3), W, H - Y(0.3));
  for (let i = 0; i < 70; i++) blotch(g, R, R() * W, Y(R() * 0.75), 30 + R() * 80, dust, 0.05 + R() * 0.09, 4);
  g.fillStyle = css(dust, 0.05 + wear * 0.12); g.fillRect(0, 0, W, Y(0.3));       // settled film on top surfaces
  rg.fillStyle = "rgba(0,200,0,0.35)"; rg.fillRect(0, 0, W, Y(0.3));
  return { map: tex(c, { aniso: 8 }), roughnessMap: tex(rc, { srgb: false }), bumpMap: tex(hc, { srgb: false, aniso: 8 }) };
}

// Showroom lacquer: deep clear-coated paint with no dust or fading (the Meridian)
export function glossPaint(color) {
  const key = color + ":gloss";
  let m = paintCache.get(key);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide, envMapIntensity: 1.4 });
    m.name = "paint";
    paintCache.set(key, m);
  }
  return m;
}

// Per colour / wear level paint material (cached). wear 0..1 is bucketed to 3 looks.
export function paintMaterial(color, wear = 0.5) {
  const lvl = wear < 0.34 ? 0 : wear < 0.67 ? 1 : 2;
  const key = color + ":" + lvl;
  let m = paintCache.get(key);
  if (!m) {
    const t = paintTextures(color, [0.2, 0.55, 0.95][lvl], (color ^ (lvl * 7919)) >>> 0);
    // Enamel under a clear coat: the coat gives the sharp sky reflections; rust and sun-baked patches (rough in the
    // roughness map) lose their gloss, so an old truck still shines where its paint is sound
    m = new THREE.MeshPhysicalMaterial({
      map: t.map, roughnessMap: t.roughnessMap, bumpMap: t.bumpMap, bumpScale: 0.012,
      roughness: 1, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.75,
      clearcoat: [0.45, 0.3, 0.16][lvl], clearcoatRoughness: [0.08, 0.16, 0.3][lvl], clearcoatRoughnessMap: t.roughnessMap,
    });
    m.name = "paint";
    paintCache.set(key, m);
  }
  return m;
}

// ── Glass ─────────────────────────────────────────────────────────────────────────────────────
function glassTexture(kind, seed) {
  const S = 512, R = mulberry(seed), c = canvas(S, S), g = c.getContext("2d");
  g.clearRect(0, 0, S, S);
  g.fillStyle = "rgba(34,44,46,0.3)"; g.fillRect(0, 0, S, S);               // tint: from outside a cab reads dark
  const dust = 0xc4ad85;
  for (let i = 0; i < 60; i++) blotch(g, R, R() * S, R() * S, 30 + R() * 90, dust, 0.012 + R() * 0.02, 4);
  const eg = g.createLinearGradient(0, S, 0, S * 0.7);                        // dust banked along the bottom
  eg.addColorStop(0, css(dust, 0.24)); eg.addColorStop(1, css(dust, 0));
  g.fillStyle = eg; g.fillRect(0, S * 0.7, S, S * 0.3);
  if (kind === "windshield") {
    // Wiper-swept fans are cleaner: cut dust back to the plain tint. The texture covers one half (u 0 = edge … 1 = centre).
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "rgba(0,0,0,0.82)";
    g.beginPath(); g.moveTo(S * 0.62, S * 0.99); g.arc(S * 0.62, S * 0.99, S * 0.86, Math.PI * 1.06, Math.PI * 1.94); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = "rgba(34,44,46,0.12)"; g.fillRect(0, 0, S, S);
    g.strokeStyle = css(dust, 0.18); g.lineWidth = 3;
    g.beginPath(); g.arc(S * 0.62, S * 0.99, S * 0.86, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
    speckle(g, R, S, S, 260, [0xd8c8a6, 0x6a5a40], 0.2, 0.55, 1, 3);         // bug splats / chips
  } else speckle(g, R, S, S, 200, [0xd8c8a6], 0.1, 0.4, 1, 3);
  // Rubber gasket border
  g.strokeStyle = "rgba(14,14,14,1)"; g.lineWidth = kind === "windshield" ? 16 : 22;
  if (kind === "windshield") { g.beginPath(); g.moveTo(0, 0); g.lineTo(S, 0); g.moveTo(0, 0); g.lineTo(0, S); g.moveTo(0, S); g.lineTo(S, S); g.stroke(); }
  else g.strokeRect(0, 0, S, S);
  return tex(c);
}
const glassMat = (map) => new THREE.MeshStandardMaterial({
  map, color: 0xffffff, transparent: true, opacity: 1, roughness: 0.03, metalness: 0.0, envMapIntensity: 2.6,
  side: THREE.DoubleSide, depthWrite: false,
});

// The windscreen after a hard front hit: the same glass with spider-web cracks (shared by every cracked vehicle)
let cracked = null;
export function crackedGlass() {
  if (cracked) return cracked;
  const src = M.glassFront.map.image, S = src.width, c = canvas(S, S), g = c.getContext("2d"), R = mulberry(91);
  g.drawImage(src, 0, 0);
  g.lineCap = "round";
  const star = (cx, cy, rad, spokes) => {
    const ends = [];
    for (let i = 0; i < spokes; i++) {
      let a = (i / spokes) * Math.PI * 2 + R() * 0.4, x = cx, y = cy;
      const len = rad * (0.5 + R() * 0.6);
      g.strokeStyle = `rgba(236,242,240,${0.55 + R() * 0.3})`; g.lineWidth = 1 + R() * 1.4;
      g.beginPath(); g.moveTo(x, y);
      for (let t = 0; t < len; t += 14) { a += (R() - 0.5) * 0.35; x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); }
      g.stroke();
      ends.push(a);
    }
    for (let k = 1; k <= 3; k++) {                       // concentric rings between the spokes
      const rr = rad * k * 0.18;
      g.strokeStyle = "rgba(230,236,234,0.45)"; g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i <= spokes; i++) { const a = (i / spokes) * Math.PI * 2 + (R() - 0.5) * 0.2, q = rr * (0.8 + R() * 0.4); i ? g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q) : g.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
      g.stroke();
    }
    g.fillStyle = "rgba(240,244,242,0.55)"; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
  };
  star(S * 0.72, S * 0.55, S * 0.55, 14);
  star(S * 0.3, S * 0.3, S * 0.3, 9);
  cracked = glassMat(tex(c));
  return cracked;
}

// ── Small textures ────────────────────────────────────────────────────────────────────────────
function tyreTextures(at = false) {
  const W = 1024, H = 256, c = canvas(W, H), g = c.getContext("2d"), b = canvas(W, H), bg = b.getContext("2d");
  const R = mulberry(at ? 78 : 77);
  const rubber = g.createLinearGradient(0, 0, 0, H);
  for (const [offset, value] of [[0, 34], [.14, 45], [.27, 37], [.40, 48], [.5, 52], [.6, 48], [.73, 37], [.86, 45], [1, 34]]) {
    rubber.addColorStop(offset, `rgb(${value},${value - 2},${value - 5})`);
  }
  g.fillStyle = rubber; g.fillRect(0, 0, W, H);
  bg.fillStyle = "#808080"; bg.fillRect(0, 0, W, H);
  const edge = at ? 66 : 74, width = H - edge * 2;
  bg.fillStyle = "#a2a2a2"; bg.fillRect(0, edge, W, width);
  const groove = (points, thickness) => {
    for (const [ctx, shadow, weight] of [[g, "#655948", thickness + 2], [g, "#191816", thickness], [bg, "#454545", thickness]]) {
      ctx.strokeStyle = shadow;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (const point of points.slice(1)) ctx.lineTo(...point);
      ctx.stroke();
    }
  };
  for (const y of [edge + width * .24, H / 2, edge + width * .76]) groove([[0, y], [W, y]], at ? 6 : 3);
  const steps = at ? 32 : 48, spacing = W / steps;
  for (let i = -1; i <= steps; i++) {
    const x = i * spacing;
    for (const side of [-1, 1]) {
      const base = H / 2 + side * width / 2, offset = side < 0 ? 0 : spacing / 2;
      groove([[x + offset, base + side * 7], [x + offset + spacing * .3, base - side * width * .19],
        [x + offset + spacing * .62, H / 2 + side * width * .05]], at ? 6 : 3);
    }
  }
  for (const y of [12, 21, 60, H - 60, H - 21, H - 12]) {
    bg.fillStyle = "#adadad"; bg.fillRect(0, y, W, 1.5);
    g.fillStyle = "#545149"; g.fillRect(0, y, W, 1);
  }
  for (const ctx of [g, bg]) {
    ctx.font = "bold 19px sans-serif"; ctx.textAlign = "center";
    const label = at ? "MESA TRAIL  •  ALL TERRAIN" : "DUSTER  •  LIGHT TRUCK RADIAL";
    ctx.fillStyle = ctx === g ? "#292622" : "#565656";
    for (const x of [W / 4, W * .75]) for (const y of [46, H - 31]) ctx.fillText(label, x, y + 1);
    ctx.fillStyle = ctx === g ? "#706c64" : "#b8b8b8";
    for (const x of [W / 4, W * .75]) for (const y of [46, H - 31]) ctx.fillText(label, x, y);
  }
  for (let i = 0; i < 115; i++) blotch(g, R, R() * W, R() * H, 5 + R() * 35, 0x957d58, 0.06 + R() * 0.16, 3);
  speckle(g, R, W, H, 5800, [0xb3a081, 0x15130f, 0x64645d], 0.10, 0.45, 0.7, 1.8);
  return { map: tex(c, { repeat: [1, 1], aniso: 8 }), bump: tex(b, { srgb: false, repeat: [1, 1], aniso: 8 }) };
}

function bedLiner() {
  const size = 512, c = canvas(size, size), g = c.getContext("2d"), R = mulberry(1968);
  g.fillStyle = "#b0a79a"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 72; i++) {
    const x = R() * size, y = R() * size;
    blotch(g, R, x, y, 5 + R() * 40, R() < .58 ? 0x615c51 : 0x935c34, .12 + R() * .28, 4);
  }
  for (let i = 0; i < 200; i++) {
    const x = R() * size, y = R() * size;
    g.strokeStyle = css(R() > .4 ? 0xd6cbbb : 0x4b3b2d, .12 + R() * .35);
    g.lineWidth = .7 + R() * 1.1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 17, y + 3 + R() * 82); g.stroke();
  }
  speckle(g, R, size, size, 4400, [0x3a3025, 0xdcd0b7, 0x7f532e], .07, .27);
  return tex(c, { repeat: [1, 1], aniso: 8 });
}

function fabricTexture() {
  // 70s "saddle blanket" bench upholstery: vinyl bolsters with a woven striped insert, worn
  const S = 256, c = canvas(S, S), g = c.getContext("2d"), R = mulberry(31);
  g.fillStyle = "#6b4a33"; g.fillRect(0, 0, S, S);
  const cols = ["#8a6a48", "#3d2b20", "#a98b62", "#5b3a2a", "#b7a17a", "#2f2520"];
  for (let x = 0; x < S; x += 8) { g.fillStyle = cols[((x / 8) * 5 + ((x / 8) % 3)) % cols.length | 0]; g.fillRect(x, 0, 8, S); }
  g.globalAlpha = 0.25;
  for (let y = 0; y < S; y += 3) { g.fillStyle = y % 6 ? "#000" : "#fff"; g.fillRect(0, y, S, 1); }
  g.globalAlpha = 1;
  for (let i = 0; i < 26; i++) blotch(g, R, R() * S, R() * S, 20 + R() * 50, R() < 0.5 ? 0x2a1d14 : 0xb9a888, 0.1 + R() * 0.12, 4);
  speckle(g, R, S, S, 900, [0x1a120c, 0xc9b99a], 0.1, 0.3);
  return tex(c, { repeat: [3, 2] });
}

function decalAtlas() {
  // 512×256: plates top-left, tailgate lettering, badges
  const c = canvas(512, 256), g = c.getContext("2d"), R = mulberry(5);
  g.clearRect(0, 0, 512, 256);
  // Licence plate (0,0)-(192,96)
  g.fillStyle = "#d9d2b8"; g.fillRect(2, 2, 188, 92);
  g.strokeStyle = "#2c4a66"; g.lineWidth = 4; g.strokeRect(6, 6, 180, 84);
  g.fillStyle = "#2c4a66"; g.font = "bold 16px sans-serif"; g.textAlign = "center"; g.fillText("DUST  COUNTY", 96, 24);
  g.font = "bold 46px monospace"; g.fillText("LH·1978", 96, 72);
  for (let i = 0; i < 16; i++) blotch(g, R, R() * 192, R() * 96, 8 + R() * 22, R() < 0.5 ? 0x6a3418 : 0x9d8a66, 0.2, 3);
  // Tailgate lettering (0,112)-(512,176): pressed letters
  g.textAlign = "center"; g.font = "bold 56px sans-serif";
  g.fillStyle = "rgba(20,16,12,0.55)"; g.fillText("B R A Z O S", 258, 168);
  g.fillStyle = "rgba(235,228,214,0.85)"; g.fillText("B R A Z O S", 256, 165);
  // Fender badge (200,0)-(392,48)
  g.font = "italic bold 30px serif"; g.fillStyle = "rgba(225,225,220,0.95)"; g.fillText("Corvina", 296, 34);
  g.strokeStyle = "rgba(225,225,220,0.9)"; g.lineWidth = 2; g.beginPath(); g.moveTo(214, 42); g.lineTo(380, 42); g.stroke();
  // "150" badge (400,0)-(512,48)
  g.font = "bold 32px sans-serif"; g.fillText("150", 456, 36);
  // sedan plate variant (200,56)-(392,104) unused strip of dirt
  return tex(c);
}

// Instrument faces. 512×256. Layout (px): speedo centre (132,128) r 104; tach centre (380,128) r 104 for the pickup-style
// twin dial; small fuel (256,62) and temp (256,194) gauges sit between them.
export const GAUGE = {
  w: 512, h: 256,
  speedo: { cx: 122, cy: 132, r: 96, a0: -2.2, a1: 2.2, max: 180 },      // angles from 12 o'clock, clockwise positive
  tach: { cx: 390, cy: 132, r: 96, a0: -2.2, a1: 2.2, max: 6000 },
  fuel: { cx: 256, cy: 84, r: 38, a0: -1.0, a1: 1.0 },
  temp: { cx: 256, cy: 196, r: 38, a0: -1.0, a1: 1.0 },
};
function gaugeTexture() {
  const c = canvas(GAUGE.w, GAUGE.h), g = c.getContext("2d");
  g.fillStyle = "#0b0b0b"; g.fillRect(0, 0, GAUGE.w, GAUGE.h);
  const ink = "#e9e2cf", red = "#d2452c";
  const dial = (d, major, minorPer, label, fmt, redFrom) => {
    g.fillStyle = "#151515"; g.beginPath(); g.arc(d.cx, d.cy, d.r, 0, 6.283); g.fill();
    g.strokeStyle = "#3a3a38"; g.lineWidth = 3; g.beginPath(); g.arc(d.cx, d.cy, d.r, 0, 6.283); g.stroke();
    const n = major * minorPer;
    for (let i = 0; i <= n; i++) {
      const f = i / n, a = d.a0 + (d.a1 - d.a0) * f, s = Math.sin(a), co = -Math.cos(a);
      const big = i % minorPer === 0;
      g.strokeStyle = redFrom !== undefined && f >= redFrom ? red : ink; g.lineWidth = big ? 3 : 1.5;
      g.beginPath(); g.moveTo(d.cx + s * d.r * 0.93, d.cy + co * d.r * 0.93); g.lineTo(d.cx + s * d.r * (big ? 0.78 : 0.85), d.cy + co * d.r * (big ? 0.78 : 0.85)); g.stroke();
      if (big && fmt) {
        g.fillStyle = redFrom !== undefined && f >= redFrom ? red : ink; g.font = `bold ${Math.round(d.r * 0.17)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(fmt(f), d.cx + s * d.r * 0.62, d.cy + co * d.r * 0.62);
      }
    }
    g.fillStyle = "#b9b29f"; g.font = `${Math.round(d.r * 0.14)}px sans-serif`; g.textAlign = "center";
    g.fillText(label, d.cx, d.cy + d.r * 0.42);
  };
  dial(GAUGE.speedo, 9, 4, "km/h", (f) => String(Math.round(f * GAUGE.speedo.max)));
  dial(GAUGE.tach, 6, 5, "RPM ×1000", (f) => String(Math.round(f * 6)), 0.72);
  const small = (d, l0, l1, title) => {
    g.fillStyle = "#151515"; g.beginPath(); g.arc(d.cx, d.cy, d.r, 0, 6.283); g.fill();
    g.strokeStyle = "#3a3a38"; g.lineWidth = 2; g.beginPath(); g.arc(d.cx, d.cy, d.r, 0, 6.283); g.stroke();
    for (let i = 0; i <= 4; i++) {
      const a = d.a0 + (d.a1 - d.a0) * (i / 4), s = Math.sin(a), co = -Math.cos(a);
      g.strokeStyle = (title === "TEMP" && i === 4) || (title === "FUEL" && i === 0) ? red : ink; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(d.cx + s * d.r * 0.9, d.cy + co * d.r * 0.9); g.lineTo(d.cx + s * d.r * 0.7, d.cy + co * d.r * 0.7); g.stroke();
    }
    g.fillStyle = ink; g.font = "bold 11px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(l0, d.cx - d.r * 0.5, d.cy - d.r * 0.08); g.fillText(l1, d.cx + d.r * 0.5, d.cy - d.r * 0.08);
    g.fillStyle = "#b9b29f"; g.font = "9px sans-serif"; g.fillText(title, d.cx, d.cy + d.r * 0.55);
  };
  g.fillStyle = "#b9b29f"; g.font = "bold 8px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  [["OIL", 226], ["BATT", 256], ["TEMP", 286]].forEach(([t, x]) => g.fillText(t, x, 129));
  small(GAUGE.fuel, "E", "F", "FUEL");
  small(GAUGE.temp, "C", "H", "TEMP");
  return tex(c, { aniso: 8 });
}

function finTexture() {
  const c = canvas(64, 64), g = c.getContext("2d");
  g.fillStyle = "#17150f"; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4) { g.fillStyle = "#5c5136"; g.fillRect(0, y, 64, 1); }
  for (let x = 0; x < 64; x += 16) { g.fillStyle = "#3a3324"; g.fillRect(x, 0, 5, 64); }
  return tex(c, { repeat: [10, 10] });
}

function lensTexture() {
  const c = canvas(64, 64), g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 8) { g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(x, 0, 2, 64); g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(x + 4, 0, 1, 64); }
  for (let y = 0; y < 64; y += 16) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, y, 64, 1); }
  return tex(c, { repeat: [2, 2] });
}

function grimeTexture() {
  // Tiling dirt/grain used on vertex-coloured parts so they do not look like flat plastic
  const S = 256, c = canvas(S, S), g = c.getContext("2d"), R = mulberry(911);
  g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) blotch(g, R, R() * S, R() * S, 10 + R() * 50, R() < 0.6 ? 0x777777 : 0xffffff, 0.08 + R() * 0.1, 4);
  speckle(g, R, S, S, 2500, [0x666666, 0xffffff, 0x8a7a66], 0.08, 0.3);
  return tex(c, { repeat: [2, 2] });
}

// ── Photo skins ───────────────────────────────────────────────────────────────────────────────
// Paint made from patches of real photos (textures/<skin>/*.jpg): a two-tone body sheet split where the cab meets the
// bed, plain sheets for the end caps, the photographed tailgate and rust-eaten bumpers. loadSkins() fetches the images
// once (from prepare()); until they arrive, or if they fail, skinMaterials() returns null and the plain paint is used.
export const SKINS = {
  poopmobile: { front: 0xa5382a, rear: 0xdcd9cf, frontTile: "red", rearTile: "white", tailgate: "tailgate", bumper: "bumper" },
};
const skinImg = new Map();       // "skin/file" → HTMLImageElement
const skinCache = new Map();
export async function loadSkins(base = new URL("../../textures/", import.meta.url)) {
  if (typeof Image === "undefined") return;
  const jobs = [];
  for (const [name, s] of Object.entries(SKINS)) {
    for (const f of [s.frontTile, s.rearTile, s.tailgate, s.bumper]) {
      const key = name + "/" + f;
      if (skinImg.has(key)) continue;
      const img = new Image();
      img.src = new URL(key + ".jpg", base).href;
      jobs.push(img.decode().then(() => skinImg.set(key, img), error => {
        window.longHaulLoadWarning?.("A vehicle skin could not load. Using plain paint.", error);
      }));
    }
  }
  await Promise.all(jobs);
}
// Fill a rect with mirrored copies of an image (mirroring hides the tile seams)
function tileMirror(g, img, x0, y0, x1, y1, tw, th) {
  g.save();
  g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  for (let y = y0, r = 0; y < y1; y += th, r++) for (let x = x0, c = 0; x < x1; x += tw, c++) {
    g.save();
    g.translate(x + (c & 1 ? tw : 0), y + (r & 1 ? th : 0));
    g.scale(c & 1 ? -1 : 1, r & 1 ? -1 : 1);
    g.drawImage(img, 0, 0, tw, th);
    g.restore();
  }
  g.restore();
}
function skinBodyTexture(imgF, imgR, uSplit, seed) {
  const W = 1024, H = 512, R = mulberry(seed), X = uSplit * W;
  const c = canvas(W, H), g = c.getContext("2d");
  const rc = canvas(W, H), rg = rc.getContext("2d");
  const Y = (v) => (1 - v) * H;
  rg.fillStyle = "rgb(0,110,0)"; rg.fillRect(0, 0, W, H);
  // 1 texel ≈ 5 mm along the body and 6 mm up the profile; the photo patches cover roughly a metre each
  tileMirror(g, imgF, 0, 0, X, H, 260, 100);
  tileMirror(g, imgR, X, 0, W, H, 180, 94);
  g.fillStyle = css(0x1a1210, 0.8); g.fillRect(X - 1, 0, 2, H);        // shadow line in the cab / bed gap
  // Chipped white bed: dark primer flecks, rust where the paint has gone at the bottom and around the arch
  const rust = [0x6a3418, 0x8a4a22, 0x4f260f, 0x9c5a2c];
  for (let i = 0; i < 160; i++) {
    const x = X + R() * (W - X), y = R() * Y(0.02), w = 2 + R() * 9, h = 1 + R() * 3;
    g.fillStyle = css(R() < 0.7 ? 0x1c1714 : 0x5a3018, 0.55 + R() * 0.4);
    g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 1.2); g.fillRect(-w / 2, -h / 2, w, h); g.restore();
  }
  for (let i = 0; i < 26; i++) {
    const x = X + R() * (W - X), y = Y(R() * R() * 0.12), r = 6 + R() * 22;
    blotch(g, R, x, y, r, rust[(R() * 4) | 0], 0.5, 6);
    blotch(rg, R, x, y, r, 0x00ff00, 0.9, 4);
  }
  // Red cab and front: sun-chalked top surfaces
  const fg = g.createLinearGradient(0, Y(0.27), 0, Y(0.45));
  fg.addColorStop(0, css(0xd8b8a8, 0)); fg.addColorStop(1, css(0xd8b8a8, 0.22));
  g.fillStyle = fg; g.fillRect(0, 0, X, Y(0.27));
  // Dust banked along the bottom of the whole body
  const dust = 0xb39a74;
  const dg = g.createLinearGradient(0, Y(0), 0, Y(0.22));
  dg.addColorStop(0, css(dust, 0.6)); dg.addColorStop(0.4, css(dust, 0.25)); dg.addColorStop(1, css(dust, 0));
  g.fillStyle = dg; g.fillRect(0, Y(0.22), W, H - Y(0.22));
  const dr = rg.createLinearGradient(0, Y(0), 0, Y(0.22));
  dr.addColorStop(0, "rgba(0,245,0,0.9)"); dr.addColorStop(1, "rgba(0,245,0,0)");
  rg.fillStyle = dr; rg.fillRect(0, Y(0.22), W, H - Y(0.22));
  return { map: tex(c, { aniso: 8 }), roughnessMap: tex(rc, { srgb: false }) };
}
function tileTexture(img, repeat) {
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// { body, front, rear, tailgate, bumper } materials for a skinned vehicle def, or null (unknown skin / images missing)
export function skinMaterials(def) {
  const s = SKINS[def.skin];
  if (!s) return null;
  const img = (f) => skinImg.get(def.skin + "/" + f);
  if (![s.frontTile, s.rearTile, s.tailgate, s.bumper].every(img)) return null;
  let m = skinCache.get(def.type);
  if (m) return m;
  const b = def.body, uSplit = (def.zFront - (b.zCabBack + b.zBedFront) / 2) / (def.zFront - def.zRear);
  const t = skinBodyTexture(img(s.frontTile), img(s.rearTile), uSplit, 1969);
  const normalMap = surfaceMap("metal", "n");
  const paint = (o) => new THREE.MeshStandardMaterial({
    name: "paint", normalMap, normalScale: new THREE.Vector2(.42,.42),
    roughness: 0.85, metalness: 0.12, side: THREE.DoubleSide, envMapIntensity: 0.9, ...o,
  });
  m = {
    body: paint({ map: t.map, roughnessMap: t.roughnessMap, roughness: 1 }),
    front: paint({ map: tileTexture(img(s.frontTile), [9, 9]) }),       // cap UVs: 1 unit = 2 m
    rear: paint({ map: tileTexture(img(s.rearTile), [10, 10]) }),
    tailgate: new THREE.MeshStandardMaterial({ map: tileTexture(img(s.tailgate), [1, 1]), normalMap, normalScale: new THREE.Vector2(.51,.51),
      roughness: 0.9, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    bumper: new THREE.MeshStandardMaterial({ vertexColors: true, map: tileTexture(img(s.bumper), [6, 6]), normalMap,
      normalScale: new THREE.Vector2(.72,.72), roughness: 0.8, metalness: 0.25 }),
  };
  skinCache.set(def.type, m);
  return m;
}

export function prepareMaterials() {
  if (ready) return M;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const grime = grimeTexture();
  const steel = surfaceMap("metal", "c"), steelNormal = surfaceMap("metal", "n");
  const rubber = surfaceMap("rubber", "n");
  // Vertex-coloured families: one draw call per family per object, colours come from the geometry
  M.vc = std({ vertexColors: true, roughness: 0.82, map: grime, normalMap: rubber, normalScale: new THREE.Vector2(.27,.27) });
  M.vcMetal = std({ vertexColors: true, roughness: 0.40, metalness: 0.82, envMapIntensity: 1.1,
    map: steel, normalMap: steelNormal, normalScale: new THREE.Vector2(.75,.75) });
  M.chrome = std({ vertexColors: true, roughness: 0.16, metalness: 1.0, envMapIntensity: 1.35,
    map: steel, normalMap: steelNormal, normalScale: new THREE.Vector2(.37,.37) });
  // Anything drawn in bright metal is chrome: route it to the polished material (Batch.add asks this)
  remap.fn = (mat, c) => {
    if (mat !== M.vcMetal) return mat;
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    return r > 190 && g > 190 && b > 185 ? M.chrome : mat;
  };
  M.vcRough = std({ vertexColors: true, roughness: 0.91, metalness: 0.25, map: grime,
    normalMap: steelNormal, normalScale: new THREE.Vector2(.86,.86), side: THREE.DoubleSide });
  M.bed = std({ name: "Scratched pickup bed steel", vertexColors: true, roughness: 0.82, metalness: 0.28,
    map: bedLiner(), normalMap: steelNormal, normalScale: new THREE.Vector2(.8,.8), side: THREE.DoubleSide });
  M.vcGlow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });                    // needles
  const tyre = tyreTextures();
  M.tyre = std({ name: "Road tire / rubber tread and sidewall", map: tyre.map, bumpMap: tyre.bump, bumpScale: 0.055, roughness: 0.91 });
  const tyreAT = tyreTextures(true);
  M.tyreAT = std({ name: "All-terrain tire / rubber tread and sidewall", map: tyreAT.map, bumpMap: tyreAT.bump, bumpScale: 0.077, roughness: 0.94 });
  M.wood = std({ map: woodTexture(), roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });          // vinyl woodgrain
  M.planks = std({ map: plankTexture(), roughness: 0.9, metalness: 0 });                                   // stake-bed deck
  M.alu = std({ map: aluTexture(), roughness: 0.42, metalness: 0.85, envMapIntensity: 0.9, side: THREE.DoubleSide });  // box / tank skin
  M.fabric = std({ map: fabricTexture(), roughness: 0.95, metalness: 0 });
  M.glassSide = glassMat(glassTexture("side", 11));
  M.glassFront = glassMat(glassTexture("windshield", 12));
  M.mirror = std({ color: 0x8c99a6, roughness: 0.04, metalness: 1, envMapIntensity: 0.75 });
  M.decal = std({ map: decalAtlas(), transparent: true, roughness: 0.7, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  M.gaugeFace = gaugeTexture();
  M.fins = std({ map: finTexture(), roughness: 0.8, metalness: 0.5 });
  M.lensTex = lensTexture();
  M.proxy = new THREE.MeshBasicMaterial({ visible: false });      // invisible but still hit by raycasts
  ready = true;
  return M;
}

function woodTexture() {
  // Simulated-wood vinyl of a 1970s station wagon: warm grain running along the body
  const W = 512, H = 128, c = canvas(W, H), g = c.getContext("2d"), R = mulberry(4242);
  g.fillStyle = "#6e4523"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const y = R() * H, a = 0.06 + R() * 0.14, col = R() < 0.5 ? "60,32,14" : "150,98,52";
    g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = 1 + R() * 3;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (R() - 0.5) * 2);
    g.stroke();
  }
  for (let i = 0; i < 14; i++) { const x = R() * W, y = R() * H; g.strokeStyle = "rgba(50,26,10,0.25)"; g.lineWidth = 1.5; for (let k = 1; k < 5; k++) { g.beginPath(); g.ellipse(x, y, k * 9, k * 3, 0, 0, 6.283); g.stroke(); } }
  return tex(c, { repeat: [2, 1] });
}
function plankTexture() {
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext("2d"), R = mulberry(515);
  for (let i = 0; i < 8; i++) {
    const col = mix(0x7a5a3a, 0x4d3826, R() * 0.6);
    g.fillStyle = css(col); g.fillRect(0, i * 32, W, 32);
    g.fillStyle = "rgba(20,12,6,0.7)"; g.fillRect(0, i * 32, W, 2);
    for (let k = 0; k < 12; k++) { g.fillStyle = `rgba(30,18,8,${0.06 + R() * 0.1})`; g.fillRect(0, i * 32 + 3 + R() * 27, W, 1); }
  }
  for (let i = 0; i < 30; i++) blotch(g, R, R() * W, R() * H, 8 + R() * 30, 0x2a1d12, 0.15, 3);
  return tex(c, { repeat: [1, 3] });
}
function aluTexture() {
  // Ribbed aluminium sheet with vertical seams and rivet lines (box bodies, tanks)
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext("2d"), R = mulberry(616);
  g.fillStyle = "#d3d4d0"; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 4) { g.fillStyle = `rgba(0,0,0,${0.02 + R() * 0.03})`; g.fillRect(x, 0, 2, H); }
  g.fillStyle = "rgba(60,60,60,0.5)"; g.fillRect(0, 0, 3, H); g.fillRect(128, 0, 3, H);
  g.fillStyle = "rgba(40,40,40,0.55)"; for (let y = 6; y < H; y += 14) { g.fillRect(6, y, 2, 2); g.fillRect(134, y, 2, 2); }
  for (let i = 0; i < 40; i++) blotch(g, R, R() * W, R() * H, 10 + R() * 40, 0x8a7a5a, 0.06, 3);
  return tex(c, { repeat: [4, 1] });
}

// Flat lettering (livery, badges, signs) on a transparent background: one cached material per text + style.
// o: { color, bg, font, w, h, stroke, align } – w × h canvas pixels
const textCache = new Map();
export function textMaterial(text, o = {}) {
  const key = text + JSON.stringify(o);
  let m = textCache.get(key);
  if (m) return m;
  const W = o.w || 512, H = o.h || 128, c = canvas(W, H), g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, W, H); }
  g.font = o.font || `bold ${Math.round(H * 0.62)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  if (o.stroke) { g.lineWidth = o.strokeW || 6; g.strokeStyle = o.stroke; g.strokeText(text, W / 2, H / 2 + 2); }
  g.fillStyle = o.color || "#111"; g.fillText(text, W / 2, H / 2 + 2);
  m = new THREE.MeshStandardMaterial({ map: tex(c), transparent: !o.bg, roughness: 0.6, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  if (o.emissive) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0; }
  textCache.set(key, m);
  return m;
}

// Per-vehicle lamp and instrument materials (their emissive state differs between vehicles)
export function lampMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    // Clear fluted lens over a chrome reflector (kit.js draws the reflector behind every headlamp)
    head: std({ color: 0xf6f6f2, map: M.lensTex, roughness: 0.04, metalness: 0.0, emissive: 0xfff0cf, emissiveIntensity: 0, envMapIntensity: 2.2, transparent: true, opacity: 0.38, depthWrite: false }),
    tail: std({ color: 0x9c1512, map: M.lensTex, roughness: 0.3, metalness: 0, emissive: 0xff1a10, emissiveIntensity: 0 }),
    amber: std({ color: 0xc8761a, map: M.lensTex, roughness: 0.3, metalness: 0, emissive: 0xff8a1c, emissiveIntensity: 0 }),
    gauges: std({ map: M.gaugeFace, roughness: 0.55, metalness: 0, emissive: 0xffffff, emissiveMap: M.gaugeFace, emissiveIntensity: 0.0 }),
    lampOil: std({ color: 0x2a0d0a, roughness: 0.4, emissive: 0xff2a14, emissiveIntensity: 0 }),
    lampBat: std({ color: 0x2a0d0a, roughness: 0.4, emissive: 0xff2a14, emissiveIntensity: 0 }),
    lampTemp: std({ color: 0x2a1c0a, roughness: 0.4, emissive: 0xffa21c, emissiveIntensity: 0 }),
    // Emergency / warning lights (police bar, ambulance and wrecker beacons, school-bus flashers)
    red: std({ color: 0x8a1010, map: M.lensTex, roughness: 0.25, emissive: 0xff1608, emissiveIntensity: 0.15, transparent: true, opacity: 0.92 }),
    blue: std({ color: 0x10308a, map: M.lensTex, roughness: 0.25, emissive: 0x1848ff, emissiveIntensity: 0.15, transparent: true, opacity: 0.92 }),
    beacon: std({ color: 0xb8650f, map: M.lensTex, roughness: 0.25, emissive: 0xff8a10, emissiveIntensity: 0.15, transparent: true, opacity: 0.92 }),
    marker: std({ color: 0xc8761a, map: M.lensTex, roughness: 0.3, metalness: 0, emissive: 0xff8a1c, emissiveIntensity: 0 }),
  };
}

export function disposeMaterials() {
  for (const m of paintCache.values()) { m.map?.dispose(); m.roughnessMap?.dispose(); m.bumpMap?.dispose(); m.dispose(); }
  paintCache.clear();
  for (const m of skinCache.values()) for (const k of Object.values(m)) { k.map?.dispose(); k.roughnessMap?.dispose(); k.dispose(); }
  skinCache.clear();
  if (cracked) { cracked.map.dispose(); cracked.dispose(); cracked = null; }
  for (const m of textCache.values()) { m.map?.dispose(); m.dispose(); }
  textCache.clear();
}
