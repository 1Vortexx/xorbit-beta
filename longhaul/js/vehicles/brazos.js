// Long Haul – Brazos 150 brightwork and body detail: the trim that makes the starter pickup read as a real late-70s
// truck rather than a painted shell. Chrome window frames with a vent-window post on each door, drip rails over the
// doors, a bright reveal moulding round the windscreen, a chrome-and-black side spear along the crease from the front
// fender to the tail, rear side markers, stake pockets in the bed rails and a body-colour sill under the tailgate.
// Called from models.js buildVisual() for def.type === "pickup" after the shell and kit parts are in the batches.
import { M } from "./materials.js";
import { rbox, tube, sphere, sweepPlan } from "./loft.js";

const CHROME = 0xdadad6, BLACK = 0x0a0a0a;
const lerp = (a, b, t) => a + (b - a) * t;

// sideX(z, y): half width of the lower body side at height y (models.js)
export function brazosTrim(K, sideX) {
  const { b, def, grid, at, S, DB, lamps } = K;
  const PR = grid.R || grid.P, KR = grid.kr || 1;
  const pt = (i, j, side, out = 0.003) => { const p = PR[i][Math.round(j * KR)]; return [(p[0] + out) * side, p[1], p[2]]; };
  const col = (i, j0, j1, side, out) => { const o = []; for (let j = j0 * KR; j <= j1 * KR; j++) { const p = PR[i][j]; o.push([(p[0] + out) * side, p[1], p[2]]); } return o; };
  const row = (j, i0, i1, side, out) => { const o = []; for (let i = i0; i <= i1; i++) o.push(pt(i, j, side, out)); return o; };
  // Catmull-Rom tubes choke on repeated points
  const clean = (pts) => pts.filter((p, k) => !k || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]) > 1e-4);
  const chrome = (batch, pts, r, closed = false) => {
    const c = clean(pts);
    if (c.length > 1) batch.add(tube(c, r, Math.max(8, c.length * 3), 6, closed), M.vcMetal, { c: CHROME });
  };

  for (const side of [1, -1]) {
    const D = side > 0 ? DB.L : DB.R;
    // ── Door window: a bright frame round the glass (sill, head, rear edge, slanted front edge) and the vent post ──
    const i0 = at.Sa2, i1 = at.Sb;
    chrome(D, [...row(6, i0, i1, side, 0.004), ...col(i1, 6, 7, side, 0.004).slice(1),
      ...row(7, i0, i1, side, 0.004).reverse().slice(1), ...col(i0, 6, 7, side, 0.004).reverse().slice(1, -1)], 0.009, true);
    // Vent post: near-upright, from the sill a hand's width behind the door front up to the window head above it
    const nearest = (j, z) => { let k = i0; for (let i = i0; i <= i1; i++) if (Math.abs(PR[i][j * KR][2] - z) < Math.abs(PR[k][j * KR][2] - z)) k = i; return k; };
    const zv = b.zDoorFront - 0.3;
    chrome(D, [pt(nearest(6, zv), 6, side, 0.006), pt(nearest(7, zv - 0.06), 7, side, 0.006)], 0.011);

    // ── Drip rail along the roof edge, windscreen pillar to the cab back ──
    chrome(S, row(8, at.A, at.Sc, side, 0.012), 0.008);

    // ── Side spear: chrome band with a black vinyl insert along the crease, broken at the door shuts ──
    const y = b.creaseY - 0.02, fc = b.fuelCap;
    const band = [[-0.004, -0.021], [0.004, -0.021], [0.008, -0.015], [0.0095, 0], [0.008, 0.015], [0.004, 0.021], [-0.004, 0.021]];
    const insert = [[0, -0.0105], [0.0115, -0.0105], [0.0115, 0.0105], [0, 0.0105]];
    const spear = (batch, z0, z1) => {
      if (z0 - z1 < 0.05) return;
      const n = Math.max(2, Math.ceil((z0 - z1) / 0.08)), path = [];
      for (let k = 0; k <= n; k++) { const z = lerp(z0, z1, k / n); path.push([side * (sideX(z, y) + 0.004), z, side, 0]); }
      batch.add(sweepPlan(band, path), M.vcMetal, { p: [0, y, 0], c: CHROME });
      batch.add(sweepPlan(insert, path), M.vc, { p: [0, y, 0], c: BLACK });
    };
    spear(S, b.zNose - 0.14, b.zDoorFront + 0.008);
    spear(D, b.zDoorFront - 0.008, b.zDoorRear + 0.008);
    spear(S, b.zDoorRear - 0.008, b.zCabBack + 0.004);
    // The bed side, stepping round the fuel filler on the left
    const z2 = b.zBedFront - 0.004, z3 = b.zTail + 0.05;
    if (side > 0 && fc && fc[2] < z2 && fc[2] > z3 && Math.abs(fc[1] - y) < 0.09) { spear(S, z2, fc[2] + 0.1); spear(S, fc[2] - 0.1, z3); }
    else spear(S, z2, z3);

    // ── Red side marker near the tail of the bed ──
    const mz = b.zTail + 0.17, my = b.creaseY + 0.1, mx = sideX(mz, my);
    S.add(rbox(0.016, 0.042, 0.1, 0.006, 1), M.vcMetal, { p: [side * (mx + 0.002), my, mz], c: CHROME });
    S.add(rbox(0.014, 0.03, 0.085, 0.005, 1), lamps.tail, { p: [side * (mx + 0.007), my, mz] });

    // ── Stake pockets in the bed rail tops ──
    const top = b.beltY + 0.015;
    for (const z of [b.zBedFront - 0.12, def.axleR + 0.66, b.zTail + 0.14]) {
      const x = grid.hwAt(z) - 0.083;
      S.add(rbox(0.038, 0.01, 0.075, 0.004, 1), M.vc, { p: [side * x, top + 0.001, z], c: 0x080808 });
    }
  }

  // ── Windscreen reveal moulding: cowl edge, pillars and header in one bright loop ──
  {
    const iC = at.C, iA = at.A, half = (side) => [
      ...col(iC, 9, 15, side, 0.006).reverse(),          // centre of the cowl edge → corner
      ...col(iA, 9, 15, side, 0.006),                    // corner up the pillar edge, header → centre
    ];
    const left = half(1), right = half(-1);
    // left: cowl centre → left corner → header centre; right mirrored back to the cowl centre
    chrome(S, [...left, ...right.reverse()], 0.011, true);
  }

  // ── Body-colour sill under the tailgate, closing the gap down to the bumper ──
  {
    const wallX = K.P[at.B2][8][0], y0 = b.bumperY + 0.085, y1 = b.bedFloorY - 0.004;
    if (y1 > y0 + 0.02) S.add(rbox(wallX * 2 - 0.02, y1 - y0, 0.035, 0.008, 1), K.paint, { p: [0, (y0 + y1) / 2, b.zTail + 0.012] });
  }
}

// ── Cab interior trim: covers the bare body metal you'd otherwise see from the driver's seat ──
// Padded windscreen-pillar trim, kick panels in the footwells, a padded crash roll along the dash and a cowl-side panel.
export function brazosCab(K) {
  const { b, grid, at, S } = K;
  const PR = grid.R || grid.P, KR = grid.kr || 1, hw = b.hw, belt = b.beltY, fy = b.floorY;
  const INT = b.interior, dark = mix(INT, 0x000000, 0.45), DASH = b.dash;
  for (const side of [1, -1]) {
    // Pillar: from the cowl corner up to the header corner, set in from the skin
    const c = PR[at.C][8 * KR], a = PR[at.A][8 * KR];
    const p0 = [side * (c[0] - 0.05), c[1] - 0.01, c[2] - 0.03], p1 = [side * (a[0] - 0.05), a[1] - 0.03, a[2] - 0.03];
    S.add(tube([p0, lerp3(p0, p1, 0.5), p1], 0.034, 10, 8), M.vc, { c: mix(INT, 0x000000, 0.25) });
    // Kick panel: footwell side wall from the floor up to the dash, door front to the cowl
    const z0 = b.zDoorFront - 0.02, z1 = b.zCowl - 0.02, y1 = belt - 0.24;
    S.add(rbox(0.025, y1 - fy, z1 - z0, 0.01, 1), M.vc, { p: [side * (hw - 0.105), (fy + y1) / 2, (z0 + z1) / 2], c: dark });
    // Cowl side: closes the gap between the dash end and the pillar
    S.add(rbox(0.025, 0.28, z1 - z0, 0.01, 1), M.vc, { p: [side * (hw - 0.11), belt - 0.1, (z0 + z1) / 2], c: mix(DASH, 0x000000, 0.2) });
  }
  // Padded crash roll along the front edge of the dash top
  const dw = (hw - 0.1) * 2;
  S.add(tube([[-dw / 2, belt + 0.025, b.dashZ + 0.03], [dw / 2, belt + 0.025, b.dashZ + 0.03]], 0.04, 2, 12), M.vc, { c: mix(DASH, 0xffffff, 0.04) });
  for (const s of [1, -1]) S.add(sphere(0.04, 12, 8), M.vc, { p: [s * dw / 2, belt + 0.025, b.dashZ + 0.03], c: mix(DASH, 0xffffff, 0.04) });
}
const lerp3 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
function mix(a, c, t) {
  const r = (a >> 16) & 255, g = (a >> 8) & 255, bl = a & 255;
  return (Math.round(lerp(r, (c >> 16) & 255, t)) << 16) | (Math.round(lerp(g, (c >> 8) & 255, t)) << 8) | Math.round(lerp(bl, c & 255, t));
}
