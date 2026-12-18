// Long Haul – the parts of a procedural vehicle that vary by model: front ends (grilles, lamps), bumpers, the long-roof
// rear ends (liftgate, barn doors, bus back), the rear modules of cab-and-chassis trucks (box, stake bed, tank,
// wrecker, fifth wheel and sleeper), heavy-truck fenders and the dress-up extras (roof racks, light bars, liveries).
// Everything is built into the batches of models.js; K is its build context:
//   { def, b, grid, P, at, S, DB {L,R}, HB, RB, paint, paintDoor, lamps, trimMat, TRIM, skin, hw, belt, zN, nhw,
//     lampPos [], flashers [] (materials the rig blinks), rear (filled by rear builders: { origin, kind, groups }) }
import * as THREE from "three";
import { M, textMaterial, paintMaterial } from "./materials.js";
import { Batch, box, rbox, cyl, sphere, torus, tube, extrudeX, capXY, roundedRect, seamStrip, lathe } from "./loft.js";
import { stationOutline } from "./body.js";
import { FACES, faceFrame } from "./faces.js";

export const CHROME = 0xdadad6, BLACK = 0x111111, DARK = 0x1d1a18, STEEL = 0x8f8f8a, RUSTY = 0x4a3324;
const lerp = (a, b, t) => a + (b - a) * t;

// ── Front ends ──────────────────────────────────────────────────────────────────────────────────────────────────
// front.lamps: quad (four rectangular sealed beams) | round | rect (one big rectangular lamp a side) | aero (flush
// composite lamps wrapping the corners); front.grille: bars | egg | waterfall | black | painted | heavy | semi.
export function frontEnd(K) {
  const { b, S, lamps, zN, nhw, hw, trimMat, TRIM, skin, lampPos } = K;
  if (b.face && FACES[b.face]) return FACES[b.face](K, faceFrame(K));
  const f = b.front || {}, L = f.lamps || "round", G = f.grille || "bars";
  const heavy = G === "heavy" || G === "semi";
  const fr = (w, h, x, y, mat = trimMat, c = TRIM) => S.add(rbox(w, h, 0.04, 0.008, 1), mat, { p: [x, y, zN + 0.025], c });
  if (heavy) return heavyFront(K, L, G);
  const car = L === "quad" || L === "aero";
  const gy = lerp(b.creaseY, b.hoodYFront, L === "aero" ? 0.55 : 0.42);
  const gh = L === "aero" ? (b.hoodYFront - b.creaseY) * 0.7 + 0.06 : (b.hoodYFront - b.creaseY) * (car ? 0.95 : 1.0) + 0.12;
  const gw = L === "quad" ? Math.min(hw * 2 - 0.16, nhw * 2 - 0.06) : nhw * 2 - (L === "aero" ? 0.06 : 0.1);
  const lampW = { quad: 0.34, round: 0.3, rect: 0.34, aero: 0.4 }[L] || 0.3, gx = gw / 2 - lampW;
  // Opening and surround
  const black = G === "black", painted = G === "painted";
  S.add(box(gw - 0.03, gh - 0.03, 0.02), M.vc, { p: [0, gy, zN + 0.006], c: 0x080808 });
  const sm = black ? M.vc : painted ? K.paint : trimMat, sc = black ? 0x141414 : painted ? 0xffffff : TRIM;
  fr(gw, 0.028, 0, gy + gh / 2, sm, sc); fr(gw, 0.028, 0, gy - gh / 2, sm, sc); fr(0.028, gh, gw / 2, gy, sm, sc); fr(0.028, gh, -gw / 2, gy, sm, sc);
  fr(0.024, gh, gx, gy, sm, sc); fr(0.024, gh, -gx, gy, sm, sc);
  // Grille between the lamps
  const gi = gx * 2 - 0.03;
  if (G === "bars") {
    const nb = L === "quad" ? 7 : 4;
    for (let i = 1; i <= nb; i++) S.add(box(gi, L === "quad" ? 0.01 : 0.014, 0.02), trimMat, { p: [0, gy - gh / 2 + (i / (nb + 1)) * gh, zN + 0.02], c: L === "quad" ? 0x9c9c98 : TRIM });
    for (let i = 1; i < 12; i++) S.add(box(0.007, gh - 0.04, 0.014), trimMat, { p: [-gx + (i / 12) * gx * 2, gy, zN + 0.016], c: skin ? TRIM : 0x8c8c88 });
  } else if (G === "egg") {
    for (let i = 1; i < 5; i++) S.add(box(gi, 0.012, 0.03), trimMat, { p: [0, gy - gh / 2 + (i / 5) * gh, zN + 0.02], c: CHROME });
    for (let i = 1; i < 10; i++) S.add(box(0.012, gh - 0.03, 0.03), trimMat, { p: [-gx + (i / 10) * gx * 2, gy, zN + 0.02], c: CHROME });
  } else if (G === "waterfall") {
    // Tall chrome centre grille standing up into the hood line, fine vertical bars
    const wh = gh + 0.08, wy = gy + 0.04, ww = gi * 0.55;
    S.add(rbox(ww + 0.05, wh + 0.04, 0.05, 0.015, 2), trimMat, { p: [0, wy, zN + 0.03], c: CHROME });
    S.add(box(ww, wh, 0.02), M.vc, { p: [0, wy, zN + 0.05], c: 0x080808 });
    for (let i = 0; i < 16; i++) S.add(box(0.009, wh - 0.02, 0.02), trimMat, { p: [-ww / 2 + ((i + 0.5) / 16) * ww, wy, zN + 0.062], c: CHROME });
    for (const s of [1, -1]) for (let i = 1; i < 4; i++) S.add(box((gi - ww) / 2 - 0.02, 0.01, 0.015), trimMat, { p: [s * (ww / 2 + (gi - ww) / 4), gy - gh / 2 + (i / 4) * gh, zN + 0.02], c: 0x9c9c98 });
  } else if (black) {
    for (let i = 1; i <= 4; i++) S.add(rbox(gi, 0.022, 0.03, 0.006, 1), M.vc, { p: [0, gy - gh / 2 + (i / 5) * gh, zN + 0.02], c: 0x171717 });
  } else if (painted) {
    S.add(box(gi, gh - 0.04, 0.012), K.paint, { p: [0, gy, zN + 0.012] });
    for (let i = 0; i < 5; i++) S.add(rbox(gi - 0.08, 0.03, 0.02, 0.012, 1), M.vc, { p: [0, gy - gh / 2 + ((i + 0.7) / 5.4) * gh, zN + 0.02], c: 0x060606 });
  }
  if (!black && !painted) S.add(rbox(0.16, 0.05, 0.02, 0.008, 1), M.vcMetal, { p: [0, gy, zN + 0.034], c: 0xb9b9b4 });
  else badge(K, S, b.make, 0, gy + gh / 2 - 0.03, zN + 0.05, 0.22, black ? "#d8d8d4" : "#202020");
  for (const s of [1, -1]) {
    const lx = s * (gx + lampW / 2 - 0.005);
    if (L === "quad") {
      for (const dx of [-0.075, 0.075]) {        // quad rectangular sealed beams
        S.add(rbox(0.135, 0.095, 0.03, 0.012), lamps.head, { p: [lx + dx, gy + 0.03, zN + 0.026] });
        reflector(S, lx + dx, gy + 0.03, zN + 0.004, 0.06, 0.04);
        S.add(rbox(0.15, 0.11, 0.02, 0.012), M.vcMetal, { p: [lx + dx, gy + 0.03, zN + 0.008], c: 0x6f6f6c });
      }
      S.add(rbox(0.28, 0.045, 0.03, 0.01), lamps.amber, { p: [lx, gy - gh / 2 + 0.05, zN + 0.02] });
      lampPos.push([lx, gy + 0.03, zN + 0.06]);
    } else if (L === "rect") {
      const ly = gy + 0.02;
      S.add(rbox(0.22, 0.155, 0.03, 0.015), lamps.head, { p: [lx, ly, zN + 0.028] });
      reflector(S, lx, ly, zN + 0.004, 0.1, 0.065);
      S.add(rbox(0.25, 0.18, 0.02, 0.02), trimMat, { p: [lx, ly, zN + 0.014], c: black ? 0x1a1a1a : CHROME });
      S.add(rbox(0.22, 0.045, 0.03, 0.01), lamps.amber, { p: [lx, gy - gh / 2 + 0.045, zN + 0.02] });
      lampPos.push([lx, ly, zN + 0.07]);
    } else if (L === "aero") {
      // Flush composite lamp with the indicator wrapping round the corner
      S.add(rbox(lampW - 0.04, gh - 0.02, 0.03, 0.014), lamps.head, { p: [lx - s * 0.03, gy, zN + 0.024] });
      reflector(S, lx - s * 0.03, gy, zN + 0.002, (lampW - 0.06) / 2, (gh - 0.04) / 2);
      S.add(rbox(0.05, gh - 0.02, 0.1, 0.014), lamps.amber, { p: [s * (gx + lampW - 0.02), gy, zN - 0.03] });
      lampPos.push([lx, gy, zN + 0.06]);
    } else {
      const ly = gy + 0.035;
      S.add(cyl(0.1, 0.1, 0.03, 20, "z"), lamps.head, { p: [lx, ly, zN + 0.03] });
      reflector(S, lx, ly, zN + 0.006, 0.09, 0.09);
      S.add(torus(0.103, 0.012, 20, 6, "z"), M.vcMetal, { p: [lx, ly, zN + 0.036], c: painted ? 0x9a9a96 : CHROME });
      S.add(rbox(0.2, 0.05, 0.03, 0.01), lamps.amber, { p: [lx, gy - gh / 2 + 0.055, zN + 0.02] });
      lampPos.push([lx, ly, zN + 0.07]);
    }
  }
}

// Conventional truck / bus nose: a tall grille filling the front of the narrow hood, lamps out on the fenders
function heavyFront(K, L, G) {
  const { b, def, S, lamps, zN, nhw, trimMat, lampPos } = K;
  const gw = nhw * 2 - 0.1, top = b.hoodYFront - 0.05, bot = b.bumperY + 0.14, gh = top - bot, gy = (top + bot) / 2;
  const semi = G === "semi", bus = !!b.schoolBus;
  const shell = semi ? CHROME : bus ? 0x161616 : 0xb9b9b4;
  S.add(box(gw - 0.03, gh - 0.03, 0.02), M.vc, { p: [0, gy, zN + 0.006], c: 0x070707 });
  S.add(rbox(gw + 0.04, gh + 0.04, 0.05, 0.03, 2), semi || !bus ? M.vcMetal : M.vc, { p: [0, gy, zN - 0.004], c: shell });
  S.add(box(gw - 0.06, gh - 0.06, 0.02), M.vc, { p: [0, gy, zN + 0.025], c: 0x070707 });
  if (semi) for (let i = 1; i < 14; i++) S.add(box(gw - 0.08, 0.012, 0.03), trimMat, { p: [0, bot + 0.03 + (i / 14) * (gh - 0.06), zN + 0.03], c: CHROME });
  else for (let i = 1; i < 18; i++) S.add(box(0.012, gh - 0.08, 0.03), bus ? M.vc : trimMat, { p: [-gw / 2 + 0.03 + (i / 18) * (gw - 0.06), gy, zN + 0.03], c: bus ? 0x2a2a2a : CHROME });
  badge(K, S, b.make, 0, top + 0.06, zN - 0.02, 0.36, semi ? "#d8d8d4" : "#1a1a1a");
  // Headlamps on the fender fronts (outboard of the hood, over the front wheels)
  const fx = def.track / 2, fz = def.axleF + def.wheelR * 0.95, fy = def.wheelR + 0.2;
  for (const s of [1, -1]) {
    const lx = s * fx, ly = fy + 0.06;
    if (L === "rect") {
      S.add(rbox(0.22, 0.16, 0.04, 0.015), lamps.head, { p: [lx, ly, fz + 0.045] });
      reflector(S, lx, ly, fz + 0.02, 0.1, 0.07);
      S.add(rbox(0.26, 0.2, 0.03, 0.02), M.vcMetal, { p: [lx, ly, fz + 0.02], c: CHROME });
    } else {
      S.add(cyl(0.11, 0.11, 0.04, 20, "z"), lamps.head, { p: [lx, ly, fz + 0.05] });
      reflector(S, lx, ly, fz + 0.025, 0.1, 0.1);
      S.add(cyl(0.13, 0.12, 0.08, 20, "z"), M.vcMetal, { p: [lx, ly, fz], c: bus ? 0x1a1a1a : CHROME });
    }
    S.add(rbox(0.12, 0.06, 0.03, 0.01), lamps.amber, { p: [lx - s * 0.02, ly - 0.16, fz + 0.02] });
    lampPos.push([lx, ly, fz + 0.1]);
  }
}

// Parabolic headlamp reflector (a polished dish with the bulb at its centre) seen through the clear lens: rx × ry
// half-size, its rim at z facing +z
function reflector(S, x, y, z, rx, ry) {
  const r = Math.max(rx, ry), dish = new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  dish.rotateX(-Math.PI / 2); dish.translate(0, 0, -r * Math.cos(Math.PI * 0.42));
  S.add(dish, M.vcMetal, { p: [x, y, z], s: [rx / r, ry / r, 0.55], c: 0xeeeeea });
  S.add(sphere(Math.min(rx, ry) * 0.18, 10, 8), M.vc, { p: [x, y, z - r * 0.12], c: 0xfffaf0 });
}

// Model name in raised letters (painted or on a flat plate)
export function badge(K, batch, text, x, y, z, w, color = "#d8d8d4", ry = 0) {
  if (!text) return;
  const m = textMaterial(text.toUpperCase().split("").join(" "), { color, font: "bold 64px sans-serif", w: 512, h: 96 });
  batch.add(new THREE.PlaneGeometry(w, w * 96 / 512), m, { p: [x, y, z], r: [0, ry, 0] });
}

// ── Bumpers ─────────────────────────────────────────────────────────────────────────────────────────────────────
// b.bumper: chrome (default) | black (rubber-faced) | steel (painted channel) | heavy (truck / bus) | classic
export function bumper(K, z, dir, w) {
  const { b, S, skin } = K;
  const kind = b.bumper || "chrome";
  if (kind === "black") {
    const prof = [[0, -0.07], [0.045 * dir, -0.075], [0.075 * dir, -0.045], [0.082 * dir, 0], [0.075 * dir, 0.045], [0.045 * dir, 0.075], [0, 0.07]];
    S.add(extrudeX(dir > 0 ? prof : prof.slice().reverse(), w - 0.06, 0.025), M.vc, { p: [0, b.bumperY, z - dir * 0.02], c: 0x1a1a1a });
    S.add(box(w - 0.14, 0.022, 0.01), M.vcMetal, { p: [0, b.bumperY + 0.01, z + dir * 0.062], c: 0x8a8a86 });
    for (const s of [1, -1]) S.add(rbox(0.09, 0.13, 0.16, 0.04), M.vc, { p: [s * (w / 2 - 0.07), b.bumperY, z - dir * 0.07], c: 0x1a1a1a });
    return;
  }
  if (kind === "steel" || kind === "heavy") {
    const deep = kind === "heavy", h = deep ? 0.3 : 0.2, c = b.schoolBus ? 0x111111 : deep && b.stacks ? CHROME : 0x2b2b2a;
    const mat = c === CHROME ? M.vcMetal : M.vcRough;
    S.add(rbox(w, h, 0.12, 0.02, 1), mat, { p: [0, b.bumperY, z - dir * 0.02], c });
    S.add(box(w - 0.04, h - 0.06, 0.02), mat, { p: [0, b.bumperY, z + dir * 0.045], c: c === CHROME ? 0xc8c8c4 : 0x232322 });
    for (const s of [1, -1]) {
      S.add(box(0.1, 0.1, 0.4), M.vcRough, { p: [s * 0.45, b.bumperY, z - dir * 0.25], c: DARK });
      if (!deep) S.add(rbox(0.1, 0.04, 0.03, 0.01), M.vcMetal, { p: [s * (w / 2 - 0.22), b.bumperY + h / 2 + 0.02, z], c: 0xb0b0aa });  // tow hooks
    }
    return;
  }
  // chrome (late-70s blade with rubber guards on the cars)
  const car = K.def.cls === "car";
  const prof = [[0, -0.085], [0.05 * dir, -0.095], [0.085 * dir, -0.055], [0.09 * dir, 0], [0.085 * dir, 0.055], [0.05 * dir, 0.095], [0, 0.085]];
  const bm = skin ? skin.bumper : M.vcMetal, bc = skin ? 0xffffff : CHROME;
  S.add(extrudeX(dir > 0 ? prof : prof.slice().reverse(), w, 0.012), bm, { p: [0, b.bumperY, z], c: bc });
  for (const s of [1, -1]) {
    S.add(rbox(0.05, 0.19, 0.16, 0.02), bm, { p: [s * (w / 2 - 0.005), b.bumperY, z - dir * 0.03], c: bc });
    S.add(box(0.05, 0.07, 0.3), M.vcRough, { p: [s * 0.46, b.bumperY - 0.02, z - dir * 0.14], c: DARK });
    if (car) S.add(rbox(0.07, 0.13, 0.05, 0.015), M.vc, { p: [s * 0.3, b.bumperY, z + dir * 0.085], c: BLACK });
  }
  if (car) S.add(box(w - 0.06, 0.035, 0.012), M.vc, { p: [0, b.bumperY, z + dir * 0.092], c: BLACK });
}

// ── Long-roof rear ends ─────────────────────────────────────────────────────────────────────────────────────────
// Returns { origin, group builder info } through K.rear; tail lamps, plate and the cargo tub go into S.
export function rearWagon(K) {
  const { b, def, grid, P, at, S, RB, lamps, paint } = K;
  const zT = b.zTail;
  if (b.rear === "liftgate") {
    // Lift gate: rear glass + the panel under it, hinged at the roof
    const zR = P[at.D2][0][2];
    RB.add(capXY(stationOutline(grid, at.D2), zR, -1), paint);
    const ry = grid.roofY(b.zRoofRear) - 0.03, gy = (b.deckY + b.rockerY) / 2;
    RB.add(rbox(0.16, 0.035, 0.03, 0.01), M.vcMetal, { p: [0, b.deckY - 0.08, zR - 0.012], c: CHROME });
    badge(K, RB, b.make, 0.25, b.deckY - 0.16, zR - 0.006, 0.36, def.cls === "car" ? "#d8d8d4" : "#d8d8d4", Math.PI);
    if (b.wood) RB.add(new THREE.PlaneGeometry(grid.hwAt(zR) * 2 - 0.5, b.deckY - b.creaseY + 0.02), M.wood, { p: [0, (b.deckY + b.creaseY) / 2 - 0.04, zR - 0.004], r: [0, Math.PI, 0] });
    if (b.spare === "rear") spareTyre(RB, def, 0, gy + 0.18, zR - 0.17);
    // Tail lamps: tall ones in the corners on cars, small boxes low on the utilities
    const tx = grid.hwAt(zR) - 0.07;
    for (const s of [1, -1]) {
      if (def.cls === "car") {
        S.add(rbox(0.1, b.deckY - b.creaseY + 0.12, 0.04, 0.012), lamps.tail, { p: [s * tx, (b.deckY + b.creaseY) / 2 - 0.05, zR - 0.004] });
        S.add(rbox(0.1, 0.06, 0.04, 0.012), M.vc, { p: [s * tx, b.creaseY - 0.07, zR - 0.004], c: 0xd9d6cc });
      } else {
        S.add(rbox(0.12, 0.22, 0.04, 0.012), lamps.tail, { p: [s * tx, b.creaseY - 0.02, zR - 0.004] });
      }
    }
    K.rear = { origin: [0, ry, b.zRoofRear - 0.07], kind: "liftgate" };
    cargoTub(K, b.cargo.z1 + 0.04);
    return;
  }
  if (b.rear === "barn") return barnDoors(K);
  return busRear(K);
}

// Floor and walls behind the rear seat of a wagon / hatch / utility
function cargoTub(K, zFront) {
  const { b, S } = K;
  const tf = b.cargo.y0 - 0.02, tz0 = b.zTail + 0.06, tx = b.hw - 0.12;
  S.add(box(tx * 2, 0.02, zFront - tz0), M.vcRough, { p: [0, tf, (tz0 + zFront) / 2], c: 0x2c2a27 });
  for (const s of [1, -1]) S.add(box(0.02, b.beltY - tf - 0.02, zFront - tz0), M.vc, { p: [s * tx, (b.beltY + tf) / 2, (tz0 + zFront) / 2], c: b.interior });
}

function barnDoors(K) {
  const { b, def, grid, at, S, lamps, paint } = K;
  const zT = b.zTail, st = grid.P[at.A2];
  // Left half of the rear silhouette (rows from the rocker up and over to the centre line)
  const half = [];
  for (let j = 0; j < st.length; j++) half.push([st[j][0], st[j][1]]);
  const yTop = half[half.length - 1][1], yBot = half[0][1];
  const doors = [];
  for (const s of [1, -1]) {
    const D = new Batch(), hx = s * (b.hw - 0.05);
    // Door skin: the half outline pulled 2 cm in from the centre gap, with a window opening on window vans
    const poly = half.map(([x, y]) => [Math.max(0.012, x - 0.015), y]).concat([[0.012, yBot]]);
    const glass = !b.cargoBayRear && !b.medical ? null : null;
    const win = b.medical ? null : [[0.07, b.beltY + 0.07], [b.roofHw - 0.1, b.beltY + 0.07], [b.roofHw - 0.1, b.winTop - 0.02], [0.07, b.winTop - 0.02]];
    D.add(capXY(poly.map(([x, y]) => [x * s, y]), zT - 0.004, -1, win ? [win.map(([x, y]) => [x * s, y])] : []), paint);
    if (win) D.add(new THREE.PlaneGeometry(b.roofHw - 0.15, b.winTop - b.beltY - 0.07), M.glassSide, { p: [s * (b.roofHw / 2 - 0.015), (b.winTop + b.beltY) / 2, zT + 0.002] });
    D.add(capXY(poly.map(([x, y]) => [x * s, y]), zT + 0.03, 1, []), M.vcRough, { c: 0x34322f });       // inner skin
    D.add(rbox(0.03, 0.12, 0.03, 0.01), M.vcMetal, { p: [s * 0.08, b.creaseY + 0.12, zT - 0.02], c: CHROME });
    for (const y of [b.rockerY + 0.25, b.winTop - 0.25]) D.add(rbox(0.06, 0.1, 0.04, 0.01), M.vcRough, { p: [s * (b.hw - 0.09), y, zT - 0.012], c: 0x1a1a1a });   // hinges
    if (b.medical) redCross(D, s * b.roofHw * 0.5, (b.beltY + b.winTop) / 2 + 0.05, zT - 0.008, 0.36, Math.PI);
    doors.push({ batch: D, hinge: [hx, 0, zT], side: s });
  }
  // Tail lamps up the corner pillars, step bumper, plate
  for (const s of [1, -1]) {
    S.add(rbox(0.09, 0.36, 0.04, 0.012), lamps.tail, { p: [s * (b.hw - 0.045), b.creaseY + 0.02, zT - 0.008] });
    S.add(rbox(0.09, 0.09, 0.04, 0.012), M.vc, { p: [s * (b.hw - 0.045), b.creaseY - 0.23, zT - 0.008], c: 0xd9d6cc });
  }
  K.rear = { kind: "barn", doors };
  if (b.cargoBay || b.medical) {
    // Bare cargo floor and ribbed walls behind the front seats
    const z0 = zT + 0.06, z1 = b.seatZ - 0.45, tx = b.hw - 0.08, fy = b.floorY + 0.02;
    S.add(box(tx * 2, 0.025, z1 - z0), b.medical ? M.vc : M.planks, { p: [0, fy, (z0 + z1) / 2], c: 0x6b6862 });
    for (const s of [1, -1]) {
      S.add(box(0.02, b.roofY - fy - 0.12, z1 - z0), M.vcRough, { p: [s * tx, (b.roofY + fy) / 2 - 0.06, (z0 + z1) / 2], c: b.medical ? 0xd6d6d0 : 0x6f6d68 });
      for (let z = z0 + 0.4; z < z1; z += 0.55) S.add(box(0.04, b.roofY - fy - 0.2, 0.05), M.vcRough, { p: [s * (tx - 0.03), (b.roofY + fy) / 2 - 0.08, z], c: 0x55534f });
    }
    if (b.medical) {
      S.add(rbox(0.6, 0.12, 1.9, 0.04), M.vc, { p: [0.25, fy + 0.55, (z0 + z1) / 2], c: 0xe9e7e1 });       // stretcher
      S.add(box(0.55, 0.45, 0.04), M.vcRough, { p: [0.25, fy + 0.28, (z0 + z1) / 2], c: 0x8a8a86 });
      S.add(rbox(0.45, 0.4, 0.9, 0.03), M.vc, { p: [-(tx - 0.25), fy + 0.2, (z0 + z1) / 2 + 0.3], c: 0x2f4f6a });   // bench
      S.add(rbox(0.3, 0.5, 1.4, 0.02), M.vc, { p: [-(tx - 0.16), fy + 1.15, (z0 + z1) / 2], c: 0xcfcfca });      // cabinets
    }
  }
}

function busRear(K) {
  const { b, grid, at, S, lamps, paint, flashers } = K;
  const zT = b.zTail, st = grid.P[at.A2];
  const half = st.map((p) => [p[0], p[1]]);
  const outline = half.concat(half.slice().reverse().filter(([x]) => x > 1e-6).map(([x, y]) => [-x, y]));
  const wy0 = b.beltY + 0.06, wy1 = b.winTop - 0.02, ww = 0.62;
  const wins = [-1, 1].map((s) => roundedRect(s * (0.38 + ww / 2), (wy0 + wy1) / 2, ww, wy1 - wy0, 0.05));
  wins.push(roundedRect(0, (wy0 + wy1) / 2 + 0.05, 0.44, wy1 - wy0 - 0.1, 0.04));       // emergency door window
  S.add(capXY(outline, zT, -1, wins), paint);
  for (const w of wins) S.add(capXY(w, zT + 0.01, -1), M.glassSide);
  // Emergency door outline and handle
  const dpts = roundedRect(0, (b.rockerY + 0.2 + b.winTop + 0.05) / 2, 0.58, b.winTop + 0.05 - b.rockerY - 0.2, 0.03);
  S.add(seamStrip(dpts.concat([dpts[0]]).map(([x, y]) => [x, y, zT - 0.002]), dpts.concat([dpts[0]]).map(() => [0, 0, -1]), 0.012), M.vc, { c: 0x0a0a0a });
  S.add(rbox(0.2, 0.03, 0.04, 0.012), M.vcMetal, { p: [0, b.beltY - 0.1, zT - 0.02], c: CHROME });
  textPlate(S, "EMERGENCY DOOR", 0, b.winTop + 0.12, zT - 0.006, 0.58, "#111", Math.PI);
  textPlate(S, "SCHOOL BUS", 0, grid.roofY(zT) - 0.17, zT - 0.006, 1.2, "#111", Math.PI);
  // Round tail lamps, then the red / amber flashers up top
  for (const s of [1, -1]) {
    for (const [dy, m] of [[0, lamps.tail], [-0.24, lamps.amber]]) {
      S.add(cyl(0.09, 0.09, 0.03, 18, "z"), m, { p: [s * (b.hw - 0.22), b.creaseY + 0.05 + dy, zT - 0.012] });
      S.add(torus(0.095, 0.012, 18, 6, "z"), M.vc, { p: [s * (b.hw - 0.22), b.creaseY + 0.05 + dy, zT - 0.014], c: 0x111111 });
    }
    flasherPair(K, S, s, grid.roofY(zT) - 0.18, zT - 0.02, Math.PI);
  }
  K.rear = { kind: "none" };
}

// ── Cab-and-chassis rear modules ────────────────────────────────────────────────────────────────────────────────
export function rearModule(K) {
  const { b, def, S, lamps, paint } = K;
  const m = b.module, z0 = m.z0, z1 = m.z1, fy = m.floorY, rail = fy - 0.18;
  // Frame rails, crossmembers, rear sill with lamps, plate, mud flaps
  for (const s of [1, -1]) S.add(box(0.08, 0.22, z0 - z1 + 0.2), M.vcRough, { p: [s * 0.44, rail, (z0 + z1) / 2 - 0.1], c: 0x141312 });
  for (let z = z0 - 0.3; z > z1; z -= 0.9) S.add(box(0.82, 0.08, 0.08), M.vcRough, { p: [0, rail, z], c: 0x141312 });
  const rearLamps = (y, z) => {
    for (const s of [1, -1]) {
      S.add(rbox(0.16, 0.1, 0.04, 0.012), lamps.tail, { p: [s * (m.hw - 0.2), y, z] });
      S.add(rbox(0.07, 0.07, 0.04, 0.012), M.vc, { p: [s * (m.hw - 0.34), y, z], c: 0xd9d6cc });
    }
  };
  for (const s of [1, -1]) {
    const mz = def.axleR - (def.tandem || 0) / 2 - def.wheelR - 0.15;
    S.add(box(0.5, 0.5, 0.015), M.vc, { p: [s * (def.track / 2 + 0.08), def.wheelR - 0.05, mz], c: 0x0d0d0d });
    S.add(box(0.5, 0.04, 0.03), M.vcMetal, { p: [s * (def.track / 2 + 0.08), def.wheelR - 0.27, mz - 0.01], c: CHROME });
  }
  if (m.type === "box") return boxBody(K, rearLamps);
  if (m.type === "stake") return stakeBed(K, rearLamps);
  if (m.type === "tank") return tankBody(K, rearLamps);
  if (m.type === "wrecker") return wrecker(K, rearLamps);
  return fifthWheel(K, rearLamps);
}

function iccBar(K, z, w) {
  const { S, b } = K;
  const y = b.module.floorY - 0.55;
  S.add(box(w, 0.1, 0.1), M.vcRough, { p: [0, y, z], c: 0x1a1a1a });
  for (const s of [1, -1]) S.add(box(0.06, b.module.floorY - y - 0.1, 0.06), M.vcRough, { p: [s * 0.44, (b.module.floorY + y) / 2 - 0.05, z + 0.05], c: 0x1a1a1a });
}

function boxBody(K, rearLamps) {
  const { b, S, lamps, paint } = K;
  const m = b.module, z0 = m.z0, z1 = m.z1, fy = m.floorY, top = m.top, hw = m.hw, h = top - fy, L = z0 - z1, zc = (z0 + z1) / 2;
  S.add(box(hw * 2, 0.12, L), M.vcRough, { p: [0, fy - 0.06, zc], c: 0x2a2826 });                        // floor / sub-frame
  for (let z = z0 - 0.2; z > z1; z -= 0.4) S.add(box(hw * 2, 0.08, 0.06), M.vcRough, { p: [0, fy - 0.16, z], c: 0x161514 });   // cross sills
  for (const s of [1, -1]) {
    S.add(box(0.025, h, L), M.alu, { p: [s * (hw - 0.0125), fy + h / 2, zc] });
    S.add(box(0.04, 0.08, L + 0.02), M.vcMetal, { p: [s * hw, fy + 0.04, zc], c: 0xb8b8b4 });              // bottom rail
    S.add(box(0.04, 0.06, L + 0.02), M.vcMetal, { p: [s * hw, top - 0.03, zc], c: 0xb8b8b4 });             // top rail
    S.add(box(0.012, 0.32, L - 0.1), paint, { p: [s * (hw + 0.004), fy + 0.36, zc] });                     // paint band
    for (const zz of [z0, z1]) S.add(box(0.07, h, 0.07), M.vcMetal, { p: [s * (hw - 0.02), fy + h / 2, zz], c: 0xb8b8b4 });   // corner posts
    for (let k = 0; k < 3; k++) S.add(rbox(0.03, 0.05, 0.08, 0.01), k < 1 ? lamps.marker : lamps.tail, { p: [s * (hw + 0.012), fy + 0.12, lerp(z0 - 0.15, z1 + 0.15, k / 2)] });
  }
  S.add(box(hw * 2, h, 0.025), M.alu, { p: [0, fy + h / 2, z0] });                                         // front wall
  S.add(box(hw * 2, 0.02, L), M.vc, { p: [0, top - 0.01, zc], c: 0xd8d8d2 });                                // roof
  for (let k = 0; k < 5; k++) S.add(rbox(0.06, 0.04, 0.03, 0.01), lamps.marker, { p: [lerp(-hw + 0.2, hw - 0.2, k / 4), top - 0.02, z0 + 0.02] });   // clearance lamps
  // Rear frame: header, sill, posts; inner walls so the open box reads from behind
  S.add(box(hw * 2, 0.16, 0.08), M.vcMetal, { p: [0, top - 0.08, z1], c: 0xb8b8b4 });
  S.add(box(hw * 2, 0.12, 0.1), M.vcRough, { p: [0, fy - 0.06, z1], c: 0x1a1a1a });
  for (const s of [1, -1]) S.add(box(0.012, h, L), M.vcRough, { p: [s * (hw - 0.032), fy + h / 2, zc], c: 0x7a6a52 });
  S.add(box(hw * 2 - 0.08, 0.012, L), M.planks, { p: [0, fy + 0.006, zc] });
  rearLamps(fy - 0.2, z1 - 0.06);
  iccBar(K, z1 - 0.1, hw * 2 - 0.2);
  // Roll-up door: slats in a group pivoted at the top of the opening (the rig rolls it up into the box)
  const D = new Batch(), dh = h - 0.18, dw = hw * 2 - 0.12;
  for (let y = 0; y < dh; y += 0.11) D.add(box(dw, 0.1, 0.02), M.alu, { p: [0, -(y + 0.055), 0] });
  D.add(box(0.5, 0.03, 0.04), M.vcRough, { p: [0, -dh + 0.04, -0.02], c: 0x1a1a1a });
  K.rear = { kind: "rollup", batch: D, origin: [0, top - 0.16, z1 - 0.035], height: dh };
}

function stakeBed(K, rearLamps) {
  const { b, S, paint } = K;
  const m = b.module, z0 = m.z0, z1 = m.z1, fy = m.floorY, hw = m.hw, L = z0 - z1, zc = (z0 + z1) / 2, rh = m.rail;
  S.add(box(hw * 2, 0.09, L), M.planks, { p: [0, fy - 0.045, zc] });
  for (const s of [1, -1]) S.add(box(0.06, 0.14, L), M.vcRough, { p: [s * (hw - 0.03), fy - 0.07, zc], c: 0x1a1a1a });
  S.add(box(hw * 2, 0.14, 0.06), M.vcRough, { p: [0, fy - 0.07, z1 + 0.03], c: 0x1a1a1a });
  // Headboard with a mesh guard over the cab window
  S.add(box(hw * 2, rh + 0.35, 0.05), M.vcRough, { p: [0, fy + (rh + 0.35) / 2, z0 - 0.03], c: 0x2a2a28 });
  for (let x = -hw + 0.1; x < hw; x += 0.12) S.add(box(0.012, 0.3, 0.012), M.vcRough, { p: [x, fy + rh + 0.2, z0 - 0.01], c: 0x111111 });
  // Stakes in their pockets and three board rails a side
  const stake = (x, z) => S.add(box(0.055, rh, 0.075), M.planks, { p: [x, fy + rh / 2, z] });
  for (const s of [1, -1]) {
    for (let z = z0 - 0.35; z > z1; z -= 0.7) { stake(s * (hw - 0.035), z); S.add(box(0.075, 0.12, 0.1), M.vcRough, { p: [s * (hw - 0.03), fy - 0.06, z], c: 0x1a1a1a }); }
    stake(s * (hw - 0.035), z1 + 0.05);
    for (const y of [0.18, 0.42, 0.66]) S.add(box(0.03, 0.12, L - 0.08), M.planks, { p: [s * (hw - 0.075), fy + y, zc] });
  }
  rearLamps(fy - 0.2, z1 - 0.02);
  iccBar(K, z1 - 0.06, hw * 2 - 0.3);
  K.rear = { kind: "none" };
}

function tankBody(K, rearLamps) {
  const { b, def, S, paint } = K;
  const m = b.module, z0 = m.z0, z1 = m.z1, fy = m.floorY, hw = m.hw, L = z0 - z1, zc = (z0 + z1) / 2;
  const r = (m.top - fy) / 2, cy = fy + r;
  // Elliptical tank: a lathe along z, squashed a little, with dished heads
  const prof = [[0.001, -L / 2 - 0.12], [r * 0.55, -L / 2 - 0.1], [r * 0.9, -L / 2 - 0.04], [r, -L / 2 + 0.04], [r, L / 2 - 0.04], [r * 0.9, L / 2 + 0.04], [r * 0.55, L / 2 + 0.1], [0.001, L / 2 + 0.12]];
  const g = lathe(prof, 28); g.rotateX(Math.PI / 2);
  S.add(g, M.alu, { p: [0, cy, zc], s: [hw / r, 1, 1] });
  for (const s of [-1, 1]) for (const k of [0.2, 0.5, 0.8]) S.add(torus(r * 1.002, 0.012, 28, 5, "z"), M.vcMetal, { p: [0, cy, lerp(z0, z1, k)], s: [hw / r, 1, 1], c: 0x9a9a96 });
  for (const zz of [z0 - 0.4, zc, z1 + 0.5]) {                                                         // saddles
    for (const s of [1, -1]) S.add(box(0.16, r * 0.8, 0.12), M.vcRough, { p: [s * (hw * 0.6), fy + r * 0.3, zz], c: 0x141414 });
  }
  // Manway, catwalk with rails, rear ladder, spray bar and pump
  S.add(cyl(0.24, 0.26, 0.12, 18), M.vcMetal, { p: [0, cy + r + 0.03, zc + 0.6], c: 0xb0b0aa });
  S.add(box(0.5, 0.03, L - 0.6), M.vcMetal, { p: [0, cy + r + 0.005, zc - 0.2], c: 0x8a8a86 });
  for (const s of [1, -1]) {
    S.add(tube([[s * 0.24, cy + r, z1 + 0.15], [s * 0.24, cy + r + 0.42, z1 + 0.15], [s * 0.24, cy + r + 0.42, z0 - 0.5], [s * 0.24, cy + r, z0 - 0.5]], 0.014, 16, 5), M.vcMetal, { c: 0xc6c6c0 });
    S.add(tube([[s * 0.2, fy - 0.3, z1 - 0.12], [s * 0.2, cy + r + 0.4, z1 - 0.12]], 0.014, 4, 5), M.vcMetal, { c: 0xc6c6c0 });
  }
  for (let y = fy - 0.2; y < cy + r; y += 0.3) S.add(cyl(0.012, 0.012, 0.4, 6, "x"), M.vcMetal, { p: [0, y, z1 - 0.12], c: 0xc6c6c0 });
  S.add(cyl(0.035, 0.035, hw * 2 - 0.2, 8, "x"), M.vcRough, { p: [0, fy - 0.45, z1 - 0.06], c: 0x2a2a28 });
  for (let k = 0; k < 7; k++) S.add(cyl(0.018, 0.024, 0.06, 6, "z"), M.vcMetal, { p: [lerp(-hw + 0.2, hw - 0.2, k / 6), fy - 0.45, z1 - 0.1], c: 0xa8a8a2 });
  S.add(rbox(0.36, 0.28, 0.3, 0.03), M.vc, { p: [-(hw - 0.3), fy - 0.2, z0 - 0.4], c: 0x9c2d22 });
  for (const s of [1, -1]) textPlate(S, "WATER", s * (hw + 0.002), cy + 0.05, zc, 1.3, "#1d2a36", s > 0 ? Math.PI / 2 : -Math.PI / 2);
  rearLamps(fy - 0.15, z1 - 0.02);
  iccBar(K, z1 - 0.04, hw * 2 - 0.2);
  K.rear = { kind: "none" };
}

function wrecker(K, rearLamps) {
  const { b, S, paint, lamps } = K;
  const m = b.module, z0 = m.z0, z1 = m.z1, fy = m.floorY, hw = m.hw, L = z0 - z1, zc = (z0 + z1) / 2;
  const bh = 0.62, bw = 0.42;
  // Tool boxes down both sides with seams and latches, a diamond-plate deck between them
  for (const s of [1, -1]) {
    S.add(rbox(bw, bh, L - 0.3, 0.02), paint, { p: [s * (hw - bw / 2), fy + bh / 2 - 0.1, zc + 0.15] });
    for (const zz of [zc + 0.6, zc - 0.3]) {
      S.add(seamStrip([[s * (hw + 0.001), fy - 0.05, zz + 0.4], [s * (hw + 0.001), fy + 0.45, zz + 0.4], [s * (hw + 0.001), fy + 0.45, zz - 0.4], [s * (hw + 0.001), fy - 0.05, zz - 0.4], [s * (hw + 0.001), fy - 0.05, zz + 0.4]], Array(5).fill([s, 0, 0]), 0.01), M.vc, { c: 0x0a0a0a });
      S.add(rbox(0.02, 0.04, 0.1, 0.008, 1), M.vcMetal, { p: [s * (hw + 0.008), fy + 0.35, zz], c: CHROME });
    }
  }
  S.add(box(hw * 2 - bw * 2, 0.03, L - 0.3), M.vcMetal, { p: [0, fy - 0.08, zc + 0.15], c: 0x8a8a86 });
  // Boom: A-frame from behind the cab to over the tail, winch drums at its foot, cable down to the hook
  const yB = fy + 0.3, yT = fy + 1.75, zf = z0 - 0.5, zt = z1 + 0.35;
  for (const s of [1, -1]) S.add(tube([[s * 0.3, yB, zf], [s * 0.12, yT - 0.15, zt + 0.25]], 0.05, 6, 8), M.vcRough, { c: 0x1c1c1c });
  S.add(tube([[0, yB + 0.2, zf + 0.1], [0, yT, zt]], 0.06, 6, 8), M.vcRough, { c: 0x1c1c1c });
  S.add(box(0.12, 0.12, 0.3), M.vcRough, { p: [0, yT, zt - 0.05], c: 0x1c1c1c });
  S.add(cyl(0.1, 0.1, 0.06, 14, "x"), M.vcMetal, { p: [0, yT - 0.02, zt - 0.2], c: 0x8a8a86 });
  for (const s of [1, -1]) S.add(cyl(0.12, 0.12, 0.24, 14, "x"), M.vcRough, { p: [s * 0.15, yB + 0.05, zf + 0.25], c: 0x9c2d22 });
  S.add(tube([[0.12, yB + 0.15, zf + 0.25], [0, yT + 0.05, zt - 0.2]], 0.008, 6, 4), M.vcMetal, { c: 0x6a6a66 });
  S.add(tube([[0, yT - 0.1, zt - 0.2], [0, fy + 0.4, zt - 0.22]], 0.008, 4, 4), M.vcMetal, { c: 0x6a6a66 });
  S.add(torus(0.07, 0.018, 14, 6, "x"), M.vcMetal, { p: [0, fy + 0.32, zt - 0.22], c: 0x8a8a86 });
  // Under-lift: arm and cross bar folded under the tail, yellow wheel cradles
  S.add(box(0.18, 0.14, 0.8), M.vcRough, { p: [0, fy - 0.5, z1 + 0.1], c: 0x1a1a1a });
  S.add(box(1.5, 0.1, 0.14), M.vc, { p: [0, fy - 0.5, z1 - 0.32], c: 0xd8a51c });
  rearLamps(fy + 0.2, z1 + 0.02);
  K.rear = { kind: "none" };
}

function fifthWheel(K, rearLamps) {
  const { b, def, S, paint, lamps, flashers } = K;
  const m = b.module, z0 = m.z0, z1 = m.z1, fy = m.floorY, hw = b.hw;
  // Sleeper box behind the cab
  const sl = m.sleeper;
  if (sl) {
    const L = sl.z0 - sl.z1, zc = (sl.z0 + sl.z1) / 2, h = sl.top - (b.rockerY + 0.05);
    S.add(rbox(hw * 2 - 0.04, h, L, 0.05, 2), paint, { p: [0, b.rockerY + 0.05 + h / 2, zc] });
    for (const s of [1, -1]) {
      S.add(rbox(0.02, 0.3, 0.5, 0.04), M.glassSide, { p: [s * (hw - 0.012), sl.top - 0.55, zc + 0.1] });
      S.add(rbox(0.02, 0.6, 0.55, 0.01), M.vc, { p: [s * (hw - 0.012), b.rockerY + 0.55, zc - 0.25], c: 0x111111 });      // storage door
      S.add(box(0.01, 0.05, L - 0.1), M.vcMetal, { p: [s * (hw - 0.012), b.beltY - 0.1, zc], c: CHROME });
    }
    for (let k = 0; k < 3; k++) S.add(rbox(0.05, 0.04, 0.04, 0.01), lamps.marker, { p: [lerp(-0.3, 0.3, k / 2), sl.top + 0.01, sl.z0 - 0.06] });
  }
  // Deck plate, the fifth wheel over the tandem, air and electric lines in coils
  const zfw = def.axleR + 0.2;
  S.add(box(1.05, 0.03, (sl ? sl.z1 : b.zCabBack) - (zfw + 0.9)), M.vcMetal, { p: [0, fy - 0.03, ((sl ? sl.z1 : b.zCabBack) + zfw + 0.9) / 2], c: 0x9a9a96 });
  S.add(cyl(0.48, 0.48, 0.08, 24), M.vcRough, { p: [0, fy + 0.04, zfw], c: 0x151515 });
  S.add(box(0.12, 0.09, 0.42), M.vc, { p: [0, fy + 0.05, zfw - 0.3], c: 0x050505 });
  S.add(box(0.9, 0.18, 0.5), M.vcRough, { p: [0, fy - 0.08, zfw], c: 0x1a1a1a });
  const lz = (sl ? sl.z1 : b.zCabBack) - 0.06;
  // Air and electric lines (red, blue, black) sagging from the back of the cab to a hanger on the frame
  for (const [x, c] of [[-0.14, 0x9c1c14], [0, 0x1c3c8c], [0.14, 0x111111]]) {
    S.add(tube([[x, fy + 1.2, lz], [x * 1.4, fy + 0.55, lz - 0.35], [x * 1.6, fy + 0.5, lz - 0.6], [x * 1.2, fy + 0.85, lz - 0.85]], 0.012, 16, 5), M.vc, { c });
  }
  S.add(box(0.5, 0.06, 0.06), M.vcRough, { p: [0, fy + 0.85, lz - 0.85], c: 0x1a1a1a });
  S.add(box(0.05, 0.85, 0.05), M.vcRough, { p: [0, fy + 0.42, lz - 0.85], c: 0x1a1a1a });
  // Quarter fenders over the tandem and the rear frame end
  for (const s of [1, -1]) {
    const fz = def.axleR;
    const g = new THREE.CylinderGeometry(def.wheelR + 0.08, def.wheelR + 0.08, 0.62, 18, 1, true, 0, Math.PI * 0.42);
    g.rotateZ(Math.PI / 2);
    S.add(g, M.vcMetal, { p: [s * (def.track / 2 + 0.06), def.wheelR + 0.02, fz + (def.tandem || 0) / 2 + 0.02], r: [0, 0, 0], c: CHROME });
  }
  rearLamps(fy - 0.12, z1 + 0.02);
  // Chrome fuel tanks under the doors, battery box, steps
  for (const s of [1, -1]) {
    const tz0 = b.zDoorFront - 0.05, tz1 = b.zDoorRear - 0.1, tr = 0.3;
    S.add(cyl(tr, tr, tz0 - tz1, 22, "z"), M.vcMetal, { p: [s * (hw - tr - 0.02), b.rockerY - 0.36, (tz0 + tz1) / 2], c: CHROME });
    for (const zz of [tz0 - 0.1, tz1 + 0.1]) S.add(torus(tr + 0.004, 0.012, 22, 5, "z"), M.vcRough, { p: [s * (hw - tr - 0.02), b.rockerY - 0.36, zz], c: 0x111111 });
    S.add(rbox(0.36, 0.04, 0.5, 0.01), M.vcMetal, { p: [s * (hw - 0.2), b.rockerY - 0.7, (tz0 + tz1) / 2], c: 0x9a9a96 });
  }
  K.rear = { kind: "none" };
}

// ── Heavy-truck / bus front fenders: shells over the front wheels standing out from the narrow hood ──────────────
export function frontFenders(K) {
  const { b, def, S, paint } = K;
  const R = def.wheelR + 0.1, x0 = (b.hoodHw ?? b.hw) - 0.04, x1 = def.track / 2 + def.wheelW / 2 + 0.06, w = x1 - x0;
  const mat = b.schoolBus ? M.vc : paint, c = b.schoolBus ? 0x121212 : undefined;
  // Arc from a little below horizontal at the front, over the top, to just past horizontal at the back
  const A0 = -0.35, A1 = Math.PI + 0.12;
  for (const s of [1, -1]) {
    const xc = s * (x0 + w / 2), az = def.axleF, yc = def.wheelR + 0.02;
    // Cylinder: vertex (r·sinθ, h, r·cosθ); rotated so y = r·cosθ, z = −r·sinθ, i.e. angle φ from the front is θ + π/2
    const g = new THREE.CylinderGeometry(R, R, w, 26, 1, true, A0 - Math.PI / 2, A1 - A0);
    g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2);
    S.add(g, mat, { p: [xc, yc, az], c });
    // Side faces: the outer lip (a band down the tyre's shoulder) and a narrower inner one against the hood
    for (const [x, r0] of [[s * x1, R - 0.15], [s * x0, R - 0.08]]) {
      const lip = new THREE.RingGeometry(r0, R, 26, 1, A0, A1 - A0);
      lip.rotateY(-Math.PI / 2);
      S.add(lip, mat, { p: [x, yc, az], c });
    }
    const edge = []; for (let k = 0; k <= 20; k++) { const a = A0 + (k / 20) * (A1 - A0); edge.push([s * (x1 + 0.006), yc + Math.sin(a) * R, az + Math.cos(a) * R]); }
    S.add(tube(edge, 0.017, 30, 5), mat, { c });
    // Step from the back of the fender to the cab, and the dark fender liner against the hood side
    const back = az - R;
    S.add(box(w, 0.03, Math.max(0.05, back - (b.zDoorFront + 0.05))), mat, { p: [xc, yc + Math.sin(A1) * R, (back + b.zDoorFront + 0.05) / 2], c });
    S.add(box(0.03, R * 0.9, R * 2), M.vcRough, { p: [s * x0, yc + R * 0.3, az], c: 0x151312 });
    if (b.schoolBus) {                              // crossover mirror on a stalk
      S.add(tube([[xc, yc + R, az + R * 0.6], [xc + s * 0.1, yc + R + 0.4, az + R * 0.8]], 0.012, 4, 5), M.vc, { c: 0x111111 });
      S.add(sphere(0.12, 14, 10), M.vc, { p: [xc + s * 0.1, yc + R + 0.48, az + R * 0.8], s: [1, 1, 0.55], c: 0x111111 });
    }
  }
}

// ── Extras ──────────────────────────────────────────────────────────────────────────────────────────────────────
export function extras(K) {
  const { b, def, grid, S, DB, HB, lamps, paint, flashers } = K;
  const roofAt = (z) => grid.roofY(z);
  const midRoof = (b.zRoofFront + b.zRoofRear) / 2;
  if (b.roofRack) {
    const z0 = b.zRoofFront - 0.25, z1 = b.zRoofRear + 0.15, x = b.roofHw - 0.08;
    for (const s of [1, -1]) S.add(tube([[s * x, roofAt(z0) - 0.01, z0], [s * x, roofAt(z0) + 0.05, z0 - 0.1], [s * x, roofAt(z1) + 0.05, z1 + 0.1], [s * x, roofAt(z1) - 0.01, z1]], 0.014, 16, 6), M.vcMetal, { c: def.cls === "car" ? CHROME : 0x1a1a1a });
    for (let k = 1; k <= 3; k++) { const z = lerp(z0, z1, k / 4); S.add(box(x * 2, 0.02, 0.04), M.vc, { p: [0, roofAt(z) + 0.055, z], c: 0x1a1a1a }); }
  }
  if (b.taxi) {
    const z = midRoof - 0.1, y = roofAt(z) + 0.05;
    S.add(rbox(0.62, 0.05, 0.28, 0.01), M.vc, { p: [0, y, z], c: 0x111111 });
    const sm = textMaterial("TAXI", { color: "#111", bg: "#f2d75a", font: "bold 80px sans-serif", w: 256, h: 96, emissive: true });
    for (const s of [1, -1]) S.add(new THREE.PlaneGeometry(0.56, 0.2), sm, { p: [0, y + 0.13, z + s * 0.1], r: [-s * 0.12, s > 0 ? 0 : Math.PI, 0] });
    S.add(rbox(0.6, 0.05, 0.2, 0.01), M.vc, { p: [0, y + 0.25, z], c: 0xf2d75a });
    flashers.push({ mat: sm, kind: "sign" });
    for (const s of [1, -1]) doorText(K, s, "CITY CAB", "#111");
  }
  if (b.police) {
    // Light bar, A-pillar spotlight, push bar, door lettering
    const z = b.zRoofFront - 0.35, y = roofAt(z) + 0.04;
    S.add(rbox(1.2, 0.06, 0.26, 0.02), M.vc, { p: [0, y, z], c: 0x151515 });
    for (const s of [1, -1]) {
      const mat = s > 0 ? lamps.red : lamps.blue;
      S.add(rbox(0.5, 0.12, 0.22, 0.05), mat, { p: [s * 0.32, y + 0.08, z] });
      flashers.push({ mat, kind: s > 0 ? "red" : "blue" });
    }
    S.add(rbox(0.16, 0.1, 0.18, 0.02), M.vcMetal, { p: [0, y + 0.07, z], c: CHROME });
    S.add(cyl(0.065, 0.06, 0.12, 14, "z"), M.vcMetal, { p: [b.hw - 0.02, b.beltY + 0.2, b.zCowl - 0.25], c: CHROME });
    const zf = b.zNose + 0.17;
    for (const s of [1, -1]) S.add(tube([[s * 0.42, b.bumperY - 0.05, b.zNose + 0.1], [s * 0.42, b.bumperY + 0.3, zf], [s * 0.42, b.hoodYFront - 0.06, zf - 0.04]], 0.025, 8, 6), M.vc, { c: 0x121212 });
    S.add(box(0.95, 0.06, 0.05), M.vc, { p: [0, b.bumperY + 0.3, zf], c: 0x121212 });
    for (const s of [1, -1]) doorText(K, s, "POLICE", "#141414");
  }
  if (b.escort) {
    // Amber bar and an OVERSIZE LOAD sign on a roof frame
    const z = b.zRoofFront - 0.45, y = roofAt(z) + 0.04;
    S.add(rbox(1.1, 0.05, 0.24, 0.02), M.vc, { p: [0, y, z], c: 0x151515 });
    S.add(rbox(1.0, 0.11, 0.2, 0.05), lamps.beacon, { p: [0, y + 0.08, z] });
    flashers.push({ mat: lamps.beacon, kind: "amber" });
    const sz = b.zRoofRear + 0.1, sy = roofAt(sz) + 0.4;
    for (const s of [1, -1]) S.add(box(0.03, 0.42, 0.03), M.vc, { p: [s * 0.7, sy - 0.2, sz], c: 0x111111 });
    const sm = textMaterial("OVERSIZE LOAD", { color: "#111", bg: "#f2c418", font: "bold 64px sans-serif", w: 768, h: 128 });
    for (const s of [1, -1]) S.add(new THREE.PlaneGeometry(1.5, 0.27), sm, { p: [0, sy + 0.12, sz + s * 0.012], r: [0, s > 0 ? 0 : Math.PI, 0] });
  }
  if (b.beacon) {
    const z = b.zRoofFront - 0.35, y = roofAt(z) + 0.04;
    S.add(rbox(1.2, 0.06, 0.26, 0.02), M.vc, { p: [0, y, z], c: 0x151515 });
    for (const s of [1, -1]) { S.add(cyl(0.09, 0.1, 0.16, 14), lamps.beacon, { p: [s * 0.42, y + 0.1, z] }); S.add(rbox(0.32, 0.1, 0.18, 0.04), M.vc, { p: [s * 0.1, y + 0.07, z], c: 0xd8d8d2 }); }
    flashers.push({ mat: lamps.beacon, kind: "amber" });
  }
  if (b.medical) {
    // Red belt stripe, MEDICAL lettering, red crosses, beacons on the high roof corners
    const zf = b.zBodyFront ?? b.zCowl, z1 = b.zTail;
    for (const s of [1, -1]) {
      S.add(box(0.008, 0.16, b.zDoorRear - z1 - 0.06), M.vc, { p: [s * (b.hw + 0.002), b.beltY - 0.12, (b.zDoorRear + z1) / 2], c: 0xb0201a });
      (s > 0 ? DB.L : DB.R).add(box(0.008, 0.16, b.zDoorFront - b.zDoorRear - 0.04), M.vc, { p: [s * (b.hw + 0.004), b.beltY - 0.12, (b.zDoorFront + b.zDoorRear) / 2], c: 0xb0201a });
      textPlate(S, "MEDICAL", s * (b.hw + 0.004), b.roofY - 0.35, -1.0, 1.4, "#b0201a", s > 0 ? Math.PI / 2 : -Math.PI / 2);
      redCross(S, s * (b.hw + 0.004), b.beltY + 0.25, -2.0, 0.5, s > 0 ? Math.PI / 2 : -Math.PI / 2);
      for (const zz of [b.zRoofFront - 0.12, z1 + 0.1]) {
        const mat = zz > 0 ? lamps.red : lamps.beacon;
        S.add(rbox(0.12, 0.1, 0.1, 0.02), mat, { p: [s * (b.roofHw - 0.08), b.roofY + 0.02, zz] });
      }
    }
    redCross(S, 0, b.roofY + 0.003, -1.0, 0.8, 0, true);
    flashers.push({ mat: lamps.red, kind: "red" }, { mat: lamps.beacon, kind: "amber" });
    textPlate(S, "MEDICAL", 0, b.roofY - 0.25, (b.zRoofFront + 0.06), 0.9, "#b0201a", 0, -0.42);
  }
  if (b.schoolBus) busDress(K);
  if (b.rollBar) {
    const z = b.zBedFront - 0.12, y0 = b.beltY;
    S.add(tube([[b.hw - 0.12, y0, z], [b.hw - 0.12, y0 + 0.42, z], [-(b.hw - 0.12), y0 + 0.42, z], [-(b.hw - 0.12), y0, z]], 0.035, 20, 8), M.vc, { c: 0x161616 });
    for (let k = 0; k < 4; k++) {
      const x = lerp(-0.55, 0.55, k / 3);
      S.add(cyl(0.075, 0.075, 0.08, 16, "z"), M.vc, { p: [x, y0 + 0.5, z + 0.02], c: 0x111111 });
      S.add(cyl(0.065, 0.065, 0.01, 16, "z"), lamps.head, { p: [x, y0 + 0.5, z + 0.065] });
    }
  }
  if (b.bullBar) {
    const z = b.zNose + 0.26, y0 = b.bumperY - 0.05, y1 = b.hoodYFront + 0.02;
    for (const s of [1, -1]) S.add(tube([[s * 0.5, y0, z - 0.12], [s * 0.5, y1 - 0.08, z], [s * 0.38, y1, z - 0.04]], 0.03, 10, 8), M.vc, { c: 0x161616 });
    S.add(cyl(0.03, 0.03, 0.78, 8, "x"), M.vc, { p: [0, y1, z - 0.04], c: 0x161616 });
    S.add(cyl(0.03, 0.03, 1.0, 8, "x"), M.vc, { p: [0, (y0 + y1) / 2, z], c: 0x161616 });
  }
  if (b.mudflaps && b.style !== "cab") {
    for (const s of [1, -1]) S.add(box(0.3, 0.32, 0.012), M.vc, { p: [s * (b.hw - 0.2), b.rockerY + 0.04, def.axleR - b.archR - 0.08], c: 0x0d0d0d });
  }
  if (b.stacks) {
    // Twin chrome stacks behind the cab, air cleaners on the cowl, a sun visor and cab clearance lamps
    const zs = b.zCabBack - 0.12;
    for (const s of [1, -1]) {
      S.add(cyl(0.065, 0.065, 2.4, 14), M.vcMetal, { p: [s * (b.hw + 0.02), b.rockerY + 1.3, zs], c: CHROME });
      S.add(cyl(0.085, 0.085, 0.9, 14), M.vcMetal, { p: [s * (b.hw + 0.02), b.rockerY + 0.95, zs], c: 0xb8b8b4 });
      S.add(cyl(0.2, 0.2, 0.6, 18), M.vcMetal, { p: [s * (b.hw - 0.05), b.hoodYRear + 0.15, b.zCowl + 0.15], c: CHROME });
    }
  }
  if (b.visor) {
    const z = b.zRoofFront + 0.12, y = roofAt(b.zRoofFront) - 0.05;
    S.add(box(b.roofHw * 2 + 0.06, 0.02, 0.34), paint, { p: [0, y, z], r: [0.12, 0, 0] });
    for (let k = 0; k < 5; k++) S.add(rbox(0.06, 0.045, 0.04, 0.01), lamps.marker, { p: [lerp(-0.6, 0.6, k / 4), y + 0.04, z + 0.12] });
  }
  if (def.cls === "heavy" || b.mirror === "west") cabMarkers(K);
}

function cabMarkers(K) {
  const { b, grid, S, lamps } = K;
  if (b.visor || b.schoolBus) return;
  const z = b.zRoofFront - 0.02, y = grid.roofY(z) + 0.01;
  const n = b.style === "wagon" && b.medical ? 0 : 5;
  for (let k = 0; k < n; k++) S.add(rbox(0.06, 0.04, 0.05, 0.01), lamps.marker, { p: [lerp(-0.55, 0.55, k / 4) * (b.roofHw / 0.9), y, z] });
}

function busDress(K) {
  const { b, def, grid, S, DB, lamps, flashers } = K;
  const zf = b.zBodyFront, z1 = b.zTail;
  // Black rub rails down both sides and lettering band over the windscreen
  for (const s of [1, -1]) for (const y of [b.beltY - 0.06, b.creaseY, b.rockerY + 0.18]) {
    S.add(box(0.014, 0.07, zf - z1 - 0.1), M.vc, { p: [s * (b.hw + 0.006), y, (zf + z1) / 2], c: 0x0d0d0d });
  }
  const zw = b.zRoofFront + 0.05, yb = grid.roofY(zw) - 0.18;
  textPlate(S, "SCHOOL BUS", 0, yb, zw + 0.03, 1.3, "#111", 0);
  for (const s of [1, -1]) flasherPair(K, S, s, yb, zw + 0.02, 0);
  // Stop arm folded against the side under the driver's window
  S.add(cyl(0.22, 0.22, 0.02, 8, "x"), M.vc, { p: [b.hw + 0.03, b.beltY - 0.2, b.zDoorRear - 0.5], r: [Math.PI / 8, 0, 0], c: 0xb01a14 });
  S.add(new THREE.PlaneGeometry(0.3, 0.1), textMaterial("STOP", { color: "#fff", font: "bold 80px sans-serif", w: 256, h: 96 }), { p: [b.hw + 0.042, b.beltY - 0.2, b.zDoorRear - 0.5], r: [0, Math.PI / 2, 0] });
  // Crossing arm on the front bumper, roof hatches
  S.add(box(0.05, 0.05, 0.5), M.vc, { p: [-(b.hw - 0.4), b.bumperY + 0.05, b.zNose + 0.25], c: 0xd8a51c });
  for (const z of [0.5, -3]) S.add(rbox(0.6, 0.05, 0.6, 0.02), M.vc, { p: [0, grid.roofY(z) + 0.02, z], c: 0xd8d6cc });
  S.add(new THREE.PlaneGeometry(0.3, 0.14), textMaterial("12", { color: "#111", font: "bold 90px sans-serif", w: 192, h: 96 }), { p: [0, b.hoodYFront - 0.18, b.zNose + 0.03] });
}

// Pair of flashers (amber inboard, red outboard) on a black backing plate, side s, facing ry
function flasherPair(K, S, s, y, z, ry) {
  const { b, lamps, flashers } = K;
  const dz = ry ? -1 : 1;
  for (const [dx, mat] of [[0.62, lamps.beacon], [0.98, lamps.red]]) {
    const x = s * Math.min(dx, b.roofHw - 0.12);
    S.add(cyl(0.11, 0.11, 0.03, 16, "z"), M.vc, { p: [x, y, z], c: 0x111111 });
    S.add(cyl(0.085, 0.085, 0.035, 16, "z"), mat, { p: [x, y, z + dz * 0.012] });
  }
  if (!flashers.some((f) => f.kind === "busred")) flashers.push({ mat: lamps.red, kind: "busred" });
}

function doorText(K, s, text, color) {
  const { b, DB } = K;
  const zm = (b.zDoorFront + b.zDoorRear) / 2 - 0.05, y = (b.creaseY + b.beltY) / 2 - 0.04;
  textPlate(s > 0 ? DB.L : DB.R, text, s * (b.hw + 0.008), y, zm, 0.72, color, s > 0 ? Math.PI / 2 : -Math.PI / 2);
}

export function textPlate(batch, text, x, y, z, w, color, ry = 0, rx = 0) {
  const m = textMaterial(text, { color, font: "bold 76px sans-serif", w: 768, h: 112 });
  batch.add(new THREE.PlaneGeometry(w, w * 112 / 768), m, { p: [x, y, z], r: [rx, ry, 0] });
}

function redCross(batch, x, y, z, size, ry, flat = false) {
  const t = size * 0.32;
  if (flat) {
    batch.add(box(size, 0.004, t), M.vc, { p: [x, y, z], c: 0xb0201a });
    batch.add(box(t, 0.004, size), M.vc, { p: [x, y, z], c: 0xb0201a });
    return;
  }
  const o = { r: [0, ry, 0], c: 0xb0201a };
  batch.add(box(size, t, 0.004), M.vc, { p: [x, y, z], ...o });
  batch.add(box(t, size, 0.004), M.vc, { p: [x, y, z], ...o });
}

export function spareTyre(batch, def, x, y, z) {
  const R = Math.min(def.wheelR, 0.4), w = 0.24;
  const g = lathe([[R * 0.55, -w / 2], [R - 0.04, -w / 2], [R, -w / 3], [R, w / 3], [R - 0.04, w / 2], [R * 0.55, w / 2]], 26);
  g.rotateX(Math.PI / 2);
  batch.add(g, M.tyre, { p: [x, y, z] });
  batch.add(cyl(R * 0.62, R * 0.62, 0.02, 22, "z"), M.vc, { p: [x, y, z - w / 2], c: 0x1a1a1a });
  batch.add(cyl(R * 0.3, R * 0.3, 0.022, 16, "z"), M.vcMetal, { p: [x, y, z - w / 2 - 0.004], c: 0x9a9a96 });
}
