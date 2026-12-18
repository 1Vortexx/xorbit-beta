// Long Haul – vehicle faces. Each make has its own design language and each model line its own front: grille, lamp
// layout, bezels, emblem and lettering, drawn on the nose (which may be raked back, b.noseRake > 0, or lean forward
// like a shark nose, < 0). Called from kit.js frontEnd() when the body names a face (body.face).
import * as THREE from "three";
import { M, textMaterial } from "./materials.js";
import { box, rbox, cyl, torus, sphere } from "./loft.js";

const CHROME = 0xdadad6, BLACK = 0x0a0a0a, DARKGREY = 0x1c1c1c;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// The nose surface: z at height y (raked), the tilt that lays a flat part on it, and a placer
export function faceFrame(K) {
  const { b } = K, rake = b.noseRake || 0, H = b.hoodYFront - b.bumperY;
  const off = (y) => -rake * clamp((y - b.bumperY) / H, 0, 1);
  const fz = (y) => K.zN + off(y);
  const tilt = -Math.atan(rake / H);
  const put = (geo, mat, x, y, dz, o = {}) => K.S.add(geo, mat, { p: [x, y, fz(y) + dz], r: [tilt + (o.rx || 0), o.ry || 0, o.rz || 0], c: o.c, s: o.s });
  return { off, fz, tilt, put, y0: b.bumperY + 0.1, y1: b.hoodYFront - 0.015, W: K.nhw };
}

// ── Building blocks ──
const frame = (F, x, y, w, h, t, mat, c, dz = 0.022) => {
  F.put(rbox(w, t, 0.035, t / 2.2, 1), mat, x, y + h / 2 - t / 2, dz, { c }); F.put(rbox(w, t, 0.035, t / 2.2, 1), mat, x, y - h / 2 + t / 2, dz, { c });
  F.put(rbox(t, h, 0.035, t / 2.2, 1), mat, x + w / 2 - t / 2, y, dz, { c }); F.put(rbox(t, h, 0.035, t / 2.2, 1), mat, x - w / 2 + t / 2, y, dz, { c });
};
const back = (F, x, y, w, h, c = BLACK) => F.put(box(w, h, 0.02), M.vc, x, y, -0.004, { c });
const slatsH = (F, x, y, w, h, n, t, mat, c, dz = 0.016) => { for (let i = 1; i <= n; i++) F.put(box(w, t, 0.022), mat, x, y - h / 2 + (i / (n + 1)) * h, dz, { c }); };
const slatsV = (F, x, y, w, h, n, t, mat, c, dz = 0.016) => { for (let i = 1; i <= n; i++) F.put(box(t, h, 0.022), mat, x - w / 2 + (i / (n + 1)) * w, y, dz, { c }); };
function reflector(F, x, y, dz, rx, ry) {
  const r = Math.max(rx, ry), dish = new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  dish.rotateX(-Math.PI / 2); dish.translate(0, 0, -r * Math.cos(Math.PI * 0.42));
  F.put(dish, M.vcMetal, x, y, dz, { s: [rx / r, ry / r, 0.55], c: 0xeeeeea });
  F.put(sphere(Math.min(rx, ry) * 0.18, 10, 8), M.vc, x, y, dz - r * 0.1, { c: 0xfffaf0 });
}
function lampRect(K, F, x, y, w, h, bezel = CHROME, bt = 0.018) {
  F.put(rbox(w, h, 0.03, Math.min(w, h) * 0.12, 2), K.lamps.head, x, y, 0.03);
  reflector(F, x, y, 0.008, w / 2 - 0.01, h / 2 - 0.01);
  if (bezel !== null) frame(F, x, y, w + bt * 2, h + bt * 2, bt, bezel === CHROME ? M.vcMetal : M.vc, bezel, 0.03);
  K.lampPos.push([x, y, F.fz(y) + 0.07]);
}
function lampRound(K, F, x, y, r, bezel = "round", bc = CHROME) {
  F.put(cyl(r, r, 0.03, 22, "z"), K.lamps.head, x, y, 0.032);
  reflector(F, x, y, 0.01, r - 0.008, r - 0.008);
  const mat = bc === CHROME ? M.vcMetal : M.vc;
  if (bezel === "round") F.put(torus(r + 0.006, 0.013, 22, 6, "z"), mat, x, y, 0.042, { c: bc });
  else frame(F, x, y, r * 2 + 0.07, r * 2 + 0.07, 0.03, mat, bc, 0.03);
  K.lampPos.push([x, y, F.fz(y) + 0.07]);
}
const amber = (K, F, x, y, w, h, dz = 0.026) => F.put(rbox(w, h, 0.03, Math.min(w, h) * 0.2, 1), K.lamps.amber, x, y, dz);
// Indicator wrapping round the front corner of the fender
const wrap = (K, F, s, y, h, depth = 0.16) => K.S.add(rbox(0.05, h, depth, 0.02, 1), K.lamps.amber, { p: [s * (F.W + 0.004), y, F.fz(y) - depth / 2 + 0.01], r: [F.tilt, 0, 0] });
const letters = (K, F, text, y, w, color, dz = 0.03) => {
  const m = textMaterial(text.split("").join(" "), { color, font: "bold 70px sans-serif", w: 768, h: 96 });
  F.put(new THREE.PlaneGeometry(w, w * 96 / 768), m, 0, y, dz);
};
const emblem = (F, x, y, w, h, c = CHROME, dz = 0.04) => F.put(rbox(w, h, 0.02, Math.min(w, h) * 0.45, 2), M.vcMetal, x, y, dz, { c });

// ── The faces ──
export const FACES = {
  // Corvina (1984 family cars): raked nose, a low slatted grille between flush wide halogens, the indicators wrapping
  // round the corners, a thin bright surround and an oval badge
  corvina(K, F) {
    const yc = F.y0 + (F.y1 - F.y0) * 0.5, h = (F.y1 - F.y0) * 0.6, lw = 0.32, gx = F.W - 0.06 - lw;
    back(F, 0, yc, gx * 2, h * 0.86);
    frame(F, 0, yc, gx * 2 + 0.02, h * 0.86, 0.014, M.vcMetal, CHROME);
    slatsH(F, 0, yc, gx * 2 - 0.04, h * 0.8, 5, 0.016, M.vc, 0x2a2a2a);
    emblem(F, 0, yc, 0.13, 0.06);
    for (const s of [1, -1]) {
      lampRect(K, F, s * (gx + 0.02 + lw / 2), yc + 0.005, lw - 0.03, h * 0.62, CHROME, 0.012);
      wrap(K, F, s, yc + 0.005, h * 0.62);
      amber(K, F, s * (gx + 0.02 + lw / 2), F.y0 + 0.03, lw - 0.06, 0.035);
    }
  },
  // Sable (1979 full-size): an upright square face, a tall narrow chrome egg-crate grille that stands proud, stacked
  // quad headlamps in chrome towers, body-colour panels between and indicators on the corners
  sable(K, F) {
    const yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, gw = 0.6;
    // Heavy chrome surround standing proud of the nose, the egg-crate set back inside it
    frame(F, 0, yc, gw + 0.08, h + 0.02, 0.045, M.vcMetal, CHROME, 0.05);
    F.put(box(gw, h - 0.05, 0.02), M.vc, 0, yc, 0.03, { c: BLACK });
    for (let i = 1; i < 6; i++) F.put(box(gw, 0.012, 0.035), M.vcMetal, 0, yc - (h - 0.05) / 2 + (i / 6) * (h - 0.05), 0.055, { c: CHROME });
    for (let i = 1; i < 7; i++) F.put(box(0.012, h - 0.05, 0.035), M.vcMetal, -gw / 2 + (i / 7) * gw, yc, 0.055, { c: CHROME });
    emblem(F, 0, F.y1 - 0.025, 0.08, 0.05, CHROME, 0.075);
    for (const s of [1, -1]) {
      const lx = s * (F.W - 0.17);
      F.put(rbox(0.24, h, 0.04, 0.012, 1), M.vcMetal, lx, yc, 0.02, { c: CHROME });
      F.put(box(0.21, h - 0.03, 0.02), M.vc, lx, yc, 0.034, { c: BLACK });
      lampRect(K, F, lx, yc + h * 0.22, 0.17, h * 0.36, null);
      lampRect(K, F, lx, yc - h * 0.22, 0.17, h * 0.36, null);
      F.put(box(Math.abs(lx) - gw / 2 - 0.18, 0.02, 0.02), M.vcMetal, s * ((Math.abs(lx) - 0.12 + gw / 2 + 0.04) / 2), yc, 0.02, { c: CHROME });
      wrap(K, F, s, yc, h * 0.8, 0.22);
    }
  },
  // Ardent (1978 personal-luxury coupe): a shark nose leaning forward, a full-width chrome waterfall grille and hidden
  // headlamps behind body-colour doors that flip open when the lights come on
  ardent(K, F) {
    const yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, cw = 0.36, gw = (F.W - 0.05 - cw) * 2;
    back(F, 0, yc, gw, h - 0.02);
    frame(F, 0, yc, gw + 0.03, h, 0.02, M.vcMetal, CHROME);
    for (let i = 0; i < 22; i++) F.put(box(0.01, h - 0.05, 0.026), M.vcMetal, -gw / 2 + ((i + 0.5) / 22) * gw, yc, 0.02, { c: CHROME });
    F.put(rbox(0.06, h + 0.05, 0.06, 0.02, 2), M.vcMetal, 0, yc + 0.01, 0.04, { c: CHROME });
    K.lampCovers = [];
    for (const s of [1, -1]) {
      const lx = s * (gw / 2 + 0.035 + cw / 2);
      lampRect(K, F, lx, yc, cw - 0.06, h * 0.5, null);
      F.put(box(cw, h - 0.01, 0.02), M.vc, lx, yc, -0.01, { c: BLACK });
      // The door: body colour with a bright surround, hinged at its top edge
      const g = new THREE.Group(), hy = yc + h / 2 - 0.01;
      g.position.set(lx, hy, F.fz(hy) + 0.045); g.rotation.x = F.tilt;
      const door = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.015, h - 0.03, 0.025), K.paint); door.position.set(0, -(h - 0.03) / 2, 0); door.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.04, 0.012, 0.03), M.chrome); trim.position.set(0, -(h - 0.03) / 2, 0.006);
      const cc = trim.geometry.attributes.position.count; trim.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(cc * 3).fill(0.85), 3));
      const pivot = new THREE.Group(); pivot.add(door, trim); g.add(pivot);
      K.lampCovers.push({ group: g, pivot, open: 0 });
      amber(K, F, lx, F.y0 - 0.01, cw - 0.1, 0.025);
    }
  },
  // Kestrel (1982 compact): one black band across the face carries the lamps, fine slats and the badge; amber wraps
  kestrel(K, F) {
    const yc = F.y0 + (F.y1 - F.y0) * 0.55, h = Math.min(0.17, (F.y1 - F.y0) * 0.75), w = F.W * 2 - 0.05;
    F.put(rbox(w, h, 0.03, 0.02, 2), M.vc, 0, yc, 0.004, { c: 0x121212 });
    const lw = 0.27, gx = w / 2 - lw - 0.02;
    slatsH(F, 0, yc, gx * 2 - 0.02, h - 0.03, 3, 0.012, M.vc, 0x2c2c2c, 0.022);
    F.put(rbox(0.1, 0.035, 0.012, 0.01, 1), M.vcMetal, 0, yc, 0.03, { c: 0xb8b8b4 });
    for (const s of [1, -1]) {
      lampRect(K, F, s * (gx + 0.01 + lw / 2), yc, lw - 0.02, h - 0.035, 0x161616, 0.01);
      wrap(K, F, s, yc, h - 0.035, 0.12);
    }
  },
  // Brazos 150 (1978 trucks): a full-width two-tier chrome grille – round lamps in square bezels up top, rectangular
  // parking lamps below – split by a heavy crossbar, with BRAZOS spelled across the hood lip
  brazos150(K, F) {
    const tm = K.trimMat, tc = K.TRIM, yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, w = F.W * 2 - 0.08;
    if (K.def.type === "pickup") {
      const grille = w - 0.59, surround = 0xa5a5a0, xLamp = w / 2 - 0.17;
      // The flange sits over the stamped nose. Dark pockets separate the lighting assemblies from the grille.
      F.put(rbox(w, h, 0.046, 0.060, 3), M.vcMetal, 0, yc, 0.009, { c: surround });
      F.put(rbox(grille, h - 0.07, 0.024, 0.043, 3), M.vc, 0, yc, 0.037, { c: 0x161717 });
      slatsH(F, 0, yc, grille - 0.052, h - 0.09, 6, 0.009, M.vcMetal, 0x7d7f79, 0.051);
      F.put(rbox(grille - 0.022, 0.032, 0.041, 0.012, 2), M.vcMetal, 0, yc, 0.055, { c: 0xb5b4a7 });
      emblem(F, 0, yc, 0.107, 0.052, 0x9e8463, 0.081);
      for (const side of [-1, 1]) {
        const x = side * xLamp, y = yc + h * 0.14;
        F.put(rbox(0.274, h - 0.064, 0.032, 0.045, 3), M.vc, x, yc, 0.032, { c: 0x232423 });
        F.put(cyl(0.108, 0.115, 0.029, 24, "z"), M.vcMetal, x, y, 0.051, { c: surround });
        const glass = { ...F, fz: y => F.fz(y) + 0.037, put: (g, m, lx, ly, dz, o) => F.put(g, m, lx, ly, dz + 0.037, o) };
        lampRound(K, glass, x, y, 0.088, "round");
        amber(K, F, x, F.y0 + 0.097, 0.218, 0.059, 0.052);
        wrap(K, F, side, F.y0 + 0.097, 0.055, 0.18);
      }
      letters(K, F, "BRAZOS", F.y1 + 0.029, 0.82, "#dfd3b5", 0.009);
      return;
    }
    back(F, 0, yc, w - 0.04, h - 0.04);
    frame(F, 0, yc, w, h, 0.032, tm, tc);
    F.put(rbox(w, 0.04, 0.045, 0.012, 1), tm, 0, yc, 0.03, { c: tc });                      // crossbar
    const lx = w / 2 - 0.16;
    for (const s of [1, -1]) F.put(rbox(0.03, h - 0.04, 0.035, 0.01, 1), tm, s * (lx - 0.16), yc, 0.026, { c: tc });
    slatsV(F, 0, yc + h / 4, (lx - 0.17) * 2, h / 2 - 0.05, 9, 0.012, tm, tc === CHROME ? 0xa9a9a4 : tc);
    slatsV(F, 0, yc - h / 4, (lx - 0.17) * 2, h / 2 - 0.05, 9, 0.012, tm, tc === CHROME ? 0xa9a9a4 : tc);
    for (const s of [1, -1]) {
      lampRound(K, F, s * lx, yc + h / 4, 0.09, "square", tc);
      amber(K, F, s * lx, yc - h / 4, 0.2, 0.06);
    }
    letters(K, F, "BRAZOS", F.y1 + 0.035, 0.9, K.skin ? "#e8e4d8" : "#d8d8d4", 0.0);
  },
  // Brazos 350 and the one-tons (1983 facelift): rectangular lamps over the parking lamps, a black grille cut into six
  // big blocks by two chrome bars and a centre post, a large oval emblem on the upper bar
  brazos83(K, F) {
    const yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, w = F.W * 2 - 0.08, lw = 0.26, gx = w / 2 - lw - 0.03;
    back(F, 0, yc, w, h - 0.02, DARKGREY);
    frame(F, 0, yc, gx * 2, h - 0.02, 0.022, M.vcMetal, CHROME);
    for (const t of [1 / 3, 2 / 3]) F.put(rbox(gx * 2, 0.03, 0.04, 0.012, 1), M.vcMetal, 0, yc - (h - 0.02) / 2 + t * (h - 0.02), 0.028, { c: CHROME });
    F.put(rbox(0.03, h - 0.03, 0.04, 0.012, 1), M.vcMetal, 0, yc, 0.028, { c: CHROME });
    emblem(F, 0, yc + (h - 0.02) / 6, 0.22, 0.08, 0x2a4a8a, 0.05);
    emblem(F, 0, yc + (h - 0.02) / 6, 0.24, 0.095, CHROME, 0.046);
    for (const s of [1, -1]) {
      const lx = s * (gx + 0.02 + lw / 2);
      lampRect(K, F, lx, yc + h * 0.17, lw - 0.03, h * 0.42, CHROME, 0.016);
      amber(K, F, lx, yc - h * 0.27, lw - 0.06, h * 0.22);
      F.put(rbox(lw, 0.012, 0.03, 0.005, 1), M.vcMetal, lx, yc - h * 0.12, 0.022, { c: CHROME });
    }
  },
  // Brazos Ridgeback (off-road package): blacked-out mesh face with four small round lamps in square cut-outs
  ridgeback(K, F) {
    const yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, w = F.W * 2 - 0.06;
    F.put(rbox(w, h, 0.03, 0.02, 1), M.vc, 0, yc, 0.004, { c: 0x141414 });
    const gx = w / 2 - 0.36;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) F.put(box(gx * 2 / 8 - 0.012, (h - 0.06) / 4 - 0.012, 0.01), M.vc, -gx + (i + 0.5) * (gx * 2 / 8), yc - (h - 0.06) / 2 + (j + 0.5) * (h - 0.06) / 4, 0.016, { c: 0x050505 });
    letters(K, F, "RIDGEBACK", F.y1 - 0.025, 0.42, "#c9c9c4", 0.024);
    for (const s of [1, -1]) for (const dx of [0.08, 0.24]) lampRound(K, F, s * (gx + 0.02 + dx), yc + 0.01, 0.065, "square", 0x1a1a1a);
    for (const s of [1, -1]) amber(K, F, s * (gx + 0.16), F.y0 + 0.02, 0.24, 0.03);
  },
  // Brazos Cimarron (1980 utility): a wide chrome grille of fine horizontal bars running out to rectangular lamps in
  // their own bright bezels, CIMARRON across the top bar
  cimarron(K, F) {
    const yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, w = F.W * 2 - 0.06;
    back(F, 0, yc, w, h - 0.02);
    frame(F, 0, yc, w, h, 0.03, M.vcMetal, CHROME);
    const lw = 0.25, gx = w / 2 - lw - 0.03;
    slatsH(F, 0, yc - 0.02, gx * 2, h - 0.1, 7, 0.01, M.vcMetal, 0xbdbdb8);
    F.put(rbox(w - 0.04, 0.05, 0.035, 0.01, 1), M.vcMetal, 0, F.y1 - 0.04, 0.026, { c: CHROME });
    letters(K, F, "CIMARRON", F.y1 - 0.04, 0.46, "#1a1a1a", 0.047);
    for (const s of [1, -1]) {
      lampRect(K, F, s * (gx + 0.02 + lw / 2), yc - 0.015, lw - 0.03, h * 0.5, CHROME, 0.014);
      wrap(K, F, s, yc - 0.015, h * 0.5);
    }
  },
  // Brazos Econo vans: a short raked nose, rectangular lamps in body-colour pods either side of a narrow grille of two
  // fat chrome bars round a centre badge
  econo(K, F) {
    const yc = F.y0 + (F.y1 - F.y0) * 0.55, h = (F.y1 - F.y0) * 0.62, lw = 0.25, gx = F.W - 0.07 - lw;
    back(F, 0, yc, gx * 2, h);
    for (const t of [0.3, 0.7]) F.put(rbox(gx * 2 - 0.04, h * 0.22, 0.04, 0.02, 2), M.vcMetal, 0, yc - h / 2 + t * h, 0.025, { c: CHROME });
    emblem(F, 0, yc, 0.16, 0.07, CHROME, 0.05);
    for (const s of [1, -1]) {
      const lx = s * (gx + 0.035 + lw / 2);
      lampRect(K, F, lx, yc + 0.01, lw - 0.04, h * 0.7, CHROME, 0.014);
      amber(K, F, lx, F.y0 + 0.02, lw - 0.05, 0.04);
    }
  },
  // Mesa (1981 compact pickup): a black egg-crate grille framing single rectangular lamps, MESA stamped big across
  // the hood lip above it
  mesa(K, F) {
    const yc = F.y0 + (F.y1 - F.y0) * 0.45, h = (F.y1 - F.y0) * 0.72, w = F.W * 2 - 0.08;
    F.put(rbox(w, h, 0.03, 0.015, 1), M.vc, 0, yc, 0.004, { c: 0x161616 });
    const lw = 0.24, gx = w / 2 - lw - 0.02;
    for (let i = 1; i < 10; i++) F.put(box(0.012, h - 0.03, 0.02), M.vc, -gx + (i / 10) * gx * 2, yc, 0.02, { c: 0x2c2c2c });
    for (let j = 1; j < 3; j++) F.put(box(gx * 2, 0.012, 0.02), M.vc, 0, yc - h / 2 + (j / 3) * h, 0.02, { c: 0x2c2c2c });
    for (const s of [1, -1]) { lampRect(K, F, s * (gx + 0.01 + lw / 2), yc, lw - 0.03, h - 0.04, 0x111111, 0.01); wrap(K, F, s, yc, h - 0.04, 0.1); }
    letters(K, F, "MESA", F.y1 + 0.02, 0.6, "#e2ded4", 0.0);
  },
  // Trailmaster (1976 utility): flat body-colour face, round lamps set into it with bright rings, a row of tall
  // vertical slots between them and the name across the top
  trailmaster(K, F) {
    const yc = (F.y0 + F.y1) / 2, h = F.y1 - F.y0, lx = F.W - 0.16;
    for (let i = 0; i < 9; i++) F.put(rbox(0.045, h * 0.62, 0.02, 0.02, 2), M.vc, -(lx - 0.18) + (i / 8) * (lx - 0.18) * 2, yc - 0.01, 0.006, { c: BLACK });
    letters(K, F, "TRAILMASTER", F.y1 - 0.035, 0.55, "#1c1c1c", 0.012);
    for (const s of [1, -1]) {
      lampRound(K, F, s * lx, yc + 0.01, 0.085, "round", 0xc8c8c4);
      amber(K, F, s * lx, F.y0 + 0.02, 0.12, 0.035);
    }
  },
};
