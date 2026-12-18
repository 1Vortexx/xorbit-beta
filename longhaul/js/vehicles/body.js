// Long Haul – body shell generator. Builds the station/row grid of a vehicle body from its definition and lofts it
// into named panels (body, hood, doors, glass, bed, trunk …). MODEL coordinates: y from the ground at rest.
// Rows (16 per station, left half): 0–5 lower body side (rocker tuck → shoulder), 6–15 depend on the section:
//   hood / deck: fender top (6,7) then the lid surface to the centre line
//   cab:        6 window sill, 7 window top, 8 drip rail, 9 roof edge, 10–15 roof
//   cowl:       6,7 fender top, 8 pillar foot, 9–15 windshield base
//   bed:        6,7 rail top, 8–10 inner wall, 11–15 floor
import { loft, refineRows } from "./loft.js";

// Rows of smoothed surface per control interval (the shell is a spline surface through the control rows)
const SMOOTH = 3;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const K8 = [1, 0.88, 0.74, 0.58, 0.42, 0.27, 0.13, 0];      // lid rows 8..15 (fraction of half width)
const KG = [1, 0.84, 0.67, 0.5, 0.33, 0.16, 0];            // glass rows 9..15
const KR = [0.8, 0.62, 0.45, 0.3, 0.15, 0];                // roof rows 10..15
export const ROWS = 16;

export function makeGrid(def) {
  const b = def.body, sedan = b.style === "sedan", longRoof = b.style === "wagon", truckCab = b.style === "pickup" || b.style === "cab";
  const brazos = def.type === "pickup";
  const ease = (t) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
  // Optional shape knobs (body.*): noseTaper / noseLen round the front corners in plan, tailTaper the rear ones,
  // side = x insets of the six lower-body rows, deckDrop = trunk lid falling to the tail, flare = arch lip (rolledArch: plain fender cut-outs instead), hoodCrown / roofCrown / roofCrownX = panel crown.
  const hw0 = b.hw, taperN = b.noseTaper ?? (sedan ? 0.055 : 0.035), taperT = b.tailTaper ?? (sedan ? 0.045 : 0.02);
  const nl = b.noseLen ?? 0.7, side = b.side || [0.07, 0.012, 0.004, 0, 0.008, 0.035], flare = b.flare ?? 0.02;
  // hoodHw / zBodyFront: a hood (and its fenders) narrower than the body behind it – buses and conventional trucks,
  // where the body's front wall stands up round the back of the hood
  const hoodHw = b.hoodHw ?? hw0, zBF = b.zBodyFront ?? Infinity;
  const hwAt = (z) => {
    const tn = clamp((z - (b.zNose - nl)) / nl, 0, 1), tt = clamp(((b.zTail + 0.6) - z) / 0.6, 0, 1);
    const base = z >= zBF ? hoodHw : z > zBF - 0.06 ? lerp(hw0, hoodHw, (z - (zBF - 0.06)) / 0.06) : hw0;
    // Plan bow: the sides are never dead flat; they curve in a little towards both ends
    const mid = (b.zNose + b.zTail) / 2, half = (b.zNose - b.zTail) / 2, u = (z - mid) / half;
    const sculpt = brazos ? 0.012 * tt * tt : 0;
    return base - taperN * Math.pow(tn, 2.4) - taperT * tt * tt - (b.planBow ?? 0.014) * u * u - sculpt;
  };
  const archTop = (z) => {
    let a = -1;
    for (const az of [def.axleF, def.axleR]) {
      const dz = z - az;
      if (Math.abs(dz) < b.archR) {
        const opening = brazos ? b.archR * Math.sqrt(1 - Math.pow(Math.abs(dz / b.archR), 2.4))
          : Math.sqrt(b.archR * b.archR - dz * dz);
        a = Math.max(a, def.wheelR + 0.02 + opening);
      }
    }
    return a;
  };
  const dropAt = (z) => !b.deckDrop ? 0 : b.deckDrop * Math.pow(clamp((b.zDeckFront - z) / (b.zDeckFront - b.zTail), 0, 1), 1.6);
  const lower = (z, inset = 0) => {
    const hw = hwAt(z) - inset, dd = dropAt(z);         // the sides follow a falling trunk lid down
    const ys = [b.rockerY - 0.03, b.rockerY + 0.04, lerp(b.rockerY, b.creaseY, 0.52), b.creaseY - dd * 0.3, lerp(b.creaseY, b.beltY, 0.6) - dd * 0.75, b.beltY - dd];
    const xs = side.map((d) => hw - d);
    if (brazos && z > b.zHoodRear - 0.01) {
      // Ahead of the cowl the hood falls below the beltline: bring the fender shoulder down with it, so the side
      // panels stop flush with the hood instead of standing up past it in two fins at the nose
      const top = hoodY(z) + 0.012 - inset * 0.6;
      ys[5] = Math.min(ys[5], top - 0.004);
      ys[4] = Math.min(ys[4], lerp(ys[3], ys[5], 0.6));
    }
    if (brazos) {
      // Slab sides: the rocker turns under, the panel stands nearly upright, a crisp character line sits just proud
      // at the crease (row 3) and the shoulder above it leans in a touch to the belt and bed rails.
      xs[0] -= 0.03;
      xs[1] -= 0.016;
      xs[2] -= 0.006;
      xs[3] += 0.008;
      xs[4] -= 0.006;
      xs[5] -= 0.014;
    }
    const a = Math.min(archTop(z), b.creaseY - 0.035);
    if (a > ys[0] && b.rolledArch) {
      // Fender cut-out: the side panel runs flat down to the opening and its edge rolls in under itself (row 0 is the
      // hem, tucked inside the opening), no flare
      const y0 = ys.slice(), x0 = xs.slice();
      const prof = (y) => { let k = 0; while (k < 4 && y > y0[k + 1]) k++; return lerp(x0[k], x0[k + 1], clamp((y - y0[k]) / (y0[k + 1] - y0[k]), 0, 1)); };
      const y2 = lerp(a, y0[3], brazos ? 0.68 : 0.5);
      ys[0] = a + 0.025; xs[0] = prof(a) - 0.05;
      ys[1] = a; xs[1] = prof(a);
      ys[2] = y2; xs[2] = prof(y2);
      if (brazos) {
        const roll = 0.008 * ease((a - y0[0]) / 0.18);
        xs[1] += roll;
        xs[2] += roll * 0.36;
      }
    } else if (a > ys[0]) {
      const y0 = ys[0];
      for (let j = 0; j < 3; j++) {
        const t = (ys[j] - y0) / (ys[3] - y0);
        ys[j] = a + t * (ys[3] - a);
        xs[j] = hw - 0.004 + flare * (1 - t) - (j === 0 ? 0.012 : 0);      // flared lip around the opening
      }
    }
    return xs.map((x, j) => [x, ys[j], z]);
  };
  const hoodY = (z) => lerp(b.hoodYFront, b.hoodYRear, Math.pow(clamp((b.zNose - z) / (b.zNose - b.zHoodRear), 0, 1), 0.65));
  const lid = (z, y, crown, seam, inset = 0) => {
    const hw = hwAt(z) - inset, out = [[hw - 0.05, y + 0.012 - inset * 0.6, z], [hw - seam + 0.02, y + 0.022 - inset * 0.6, z]];
    for (const k of K8) out.push([k * (hw - seam), y + 0.024 + crown * (1 - k * k) - inset * 0.6, z]);
    return out;
  };
  const hood = (z, inset) => {
    const rows = lid(z, hoodY(z), b.hoodCrown ?? 0.035, 0.18, inset);
    return rows;
  };
  // deckDrop: the trunk lid curves down this far by the tail (0: flat)
  const deck = (z, inset) => lid(z, b.deckY - dropAt(z), 0.022 + (b.deckDrop ? 0.03 : 0), 0.16, inset);
  // Glass base line across the body (front cowl: dir +1 bulges forward, rear cowl: −1)
  const cowl = (z, y, dir) => {
    const hw = hwAt(z), out = [[hw - 0.05, y + 0.012, z], [hw - 0.062, y + 0.02, z], [hw - 0.078, y + 0.03, z]];
    for (const k of KG) out.push([k * (hw - 0.135), y + 0.036, z + dir * 0.055 * (1 - k * k)]);
    return out;
  };
  const roofY = (z) => b.roofY - (b.roofCrown ?? 0.03) * Math.pow((z - (b.zRoofFront + b.zRoofRear) / 2) / ((b.zRoofFront - b.zRoofRear) / 2 + 0.2), 2);
  const roofWidth = (z) => brazos ? b.roofHw - 0.012 - 0.012 * Math.pow(clamp(Math.abs(z + 0.09) / 0.60, 0, 1), 2) : b.roofHw;
  const cabBackZ = (y) => b.zCabBack + (brazos ? Math.max(0, y - b.beltY) * 0.24 : 0);
  // Top edge of the glass + pillar (rows 8..15), dir as above
  const header = (cw, z, dir) => {
    const rw = roofWidth(z), ry = roofY(z), drop = dir > 0 ? (b.wsDrop || 0) : (b.rearDrop || 0), out = [cw[0], cw[1], [rw + 0.02, ry - 0.075, z + dir * 0.02]];
    for (const k of KG) out.push([k * (rw - 0.045), ry - 0.032 - drop + 0.02 * (1 - k * k), z + dir * 0.035 * (1 - k * k)]);
    return out;
  };
  // winTop: window head height on long, tall sides (vans, buses) – painted band above it up to the drip rail
  const cab = (zSill, zTop) => {
    const ry = roofY(zTop), rw = roofWidth(zTop), wt = b.winTop != null ? Math.min(b.winTop, ry - 0.11) : ry - 0.11;
    const out = [[hwAt(zSill) - (brazos ? 0.065 : 0.05), b.beltY + 0.03, zSill],
      [rw + 0.035, wt, zTop], [rw + 0.02, ry - 0.075, zTop],
      [rw - (brazos ? 0.045 : 0.05), ry - 0.02, zTop]];
    for (const k of KR) out.push([k * (rw - (brazos ? 0.045 : 0.05)), ry - 0.02 + (b.roofCrownX ?? 0.024) * (1 - k * k), zTop]);
    return out;
  };
  const bed = (z, inset = 0) => {
    const hw = hwAt(z) - inset, top = b.beltY + 0.015, fl = b.bedFloorY;
    const dz = Math.abs(z - def.axleR), t = dz < 0.56 ? Math.sqrt(1 - (dz / 0.56) * (dz / 0.56)) : 0, t3 = Math.min(1, t * 3);
    const tubY = fl + 0.25 * t, tubX = 0.27 * t3, wall = hw - 0.115;
    return [
      [hw - (brazos ? 0.059 : 0.045), top - (brazos ? 0.008 : 0), z], [hw - 0.105, top, z], [wall, top - 0.025, z],
      [wall, lerp(lerp(top, fl, 0.5), tubY + 0.012, t3), z],
      [wall - tubX * 0.12, lerp(fl + 0.012, tubY, t3), z],
      [wall - 0.012 - tubX, lerp(fl, tubY - 0.03 * t3, t3), z],
      [wall - 0.03 - tubX * 1.04, fl, z],
      [(wall - 0.03 - tubX) * 0.66, fl, z], [(wall - 0.03 - tubX) * 0.33, fl, z], [0, fl, z],
    ];
  };

  // ── Key stations, nose → tail ──
  const keys = [];
  const key = (name, zl, up, seg, o = {}) => keys.push({ name, zl, up, seg, fill: !!o.fill, inset: o.inset || 0 });
  key("N0", b.zNose + 0.02, hood(b.zNose + 0.02, 0.03), "nose", { inset: 0.03 });
  key("N1", b.zNose - 0.03, hood(b.zNose - 0.03), "hood", { fill: true });
  key("H", b.zHoodRear, hood(b.zHoodRear), "cowl");
  const cw = cowl(b.zCowl, b.hoodYRear, 1);
  key("C", b.zCowl, cw, "wsh");
  key("A", b.zCowl, header(cw, b.zRoofFront, 1), "apil");
  key("Sa", b.zDoorFront, cab(b.zDoorFront, b.zRoofFront - 0.06), "dframeF");
  key("Sa2", b.zDoorFront, cab(b.zDoorFront - 0.05, b.zRoofFront - 0.11), "door", { fill: true });
  key("Sb", b.zDoorRear + 0.045, cab(b.zDoorRear + 0.045, b.zDoorRear + 0.045), "dframeR");
  key("Sb2", b.zDoorRear, cab(b.zDoorRear, b.zDoorRear), "bpil");
  // A rear side door (sedan, crew-cab pickup) or any window bay of a long roof: frame, glass band, frame, pillar
  const bay = (tag, z0, z1, kind) => {
    const door = kind === "door";
    key("F" + tag, z0, cab(z0, z0), door ? "d2frameF" : "qframe");
    key("G" + tag, z0 - 0.045, cab(z0 - 0.045, z0 - 0.045), kind === "panel" ? "panel" : door ? "door2" : "qglass", { fill: true });
    key("R" + tag, z1 + 0.045, cab(z1 + 0.045, z1 + 0.045), door ? "d2frameR" : "qframe");
    key("E" + tag, z1, cab(z1, z1), "cpil", { fill: true });
  };
  const rearEnd = () => {
    const rc = cowl(b.zDeckFront, b.deckY - 0.012, -1);
    key("A2", b.zDeckFront, header(rc, b.zRoofRear - 0.07, -1), "rwin");
    key("C2", b.zDeckFront, rc, "rcowl");
    if (b.zDeckFront - 0.07 > b.zTail + 0.1) key("D0", b.zDeckFront - 0.07, deck(b.zDeckFront - 0.07), "deck", { fill: true });
    key("D1", b.zTail + 0.03, deck(b.zTail + 0.03), "tail");
    key("D2", b.zTail, deck(b.zTail, 0.025), null, { inset: 0.025 });
  };
  if (truckCab) {
    if (b.crew) bay("d", b.zDoorRear - 0.06, b.zDoor2Rear, "door");
    const back = cab(b.zCabBack, b.zCabBack);
    if (brazos) for (const p of back) p[2] = cabBackZ(p[1]);
    key("Sc", b.zCabBack, back, null);
    if (b.style === "pickup") {
      key("B0", b.zBedFront, bed(b.zBedFront), "bed", { fill: true });
      key("B1", b.zTail + 0.03, bed(b.zTail + 0.03), "tail");
      key("B2", b.zTail, bed(b.zTail, 0.012), null, { inset: 0.012 });
    }
  } else if (sedan) {
    bay("d", b.zDoorRear - 0.06, b.zDoor2Rear, "door");
    rearEnd();
  } else {
    // Long roof: window / door / blank bays down the side, then the D pillar and the rear opening
    (b.bays || []).forEach((w, k) => bay(k, w.z0, w.z1, w.kind));
    rearEnd();
  }
  // Legacy station names (models.js and the seams use them)
  for (const [a, c] of [["Sd", "Fd"], ["Sd2", "Gd"], ["Se", "Rd"], ["Se2", "Ed"]]) keys.forEach((k) => { if (k.name === c) k.alias = a; });

  // ── Expand: fill long intervals, keep arch edges crisp ──
  const breaks = [];
  for (const az of [def.axleF, def.axleR]) breaks.push(az + b.archR + 0.004, az + b.archR - 0.002, az - b.archR + 0.002, az - b.archR - 0.004);
  const P = [], segs = [], at = {};
  for (let k = 0; k < keys.length; k++) {
    const a = keys[k], n = keys[k + 1];
    at[a.name] = P.length;
    if (a.alias) at[a.alias] = P.length;
    P.push(lower(a.zl, a.inset).concat(a.up));
    if (!n) break;
    if (a.fill) {
      const zs = [];
      const inArch = (z) => [def.axleF, def.axleR].some((az) => Math.abs(z - az) < b.archR + 0.01);
      let z = a.zl;
      while (true) {
        const step = inArch(z - 0.05) || inArch(z) ? (brazos ? 0.038 : 0.06) : 0.11;
        z -= step;
        if (z <= n.zl + 0.03) break;
        zs.push(z);
      }
      for (const bz of breaks) if (bz < a.zl - 0.004 && bz > n.zl + 0.004) zs.push(bz);
      zs.sort((p, q) => q - p);
      let last = a.zl;
      for (const zz of zs) {
        if (last - zz < 0.0035) continue;
        last = zz;
        const t = (a.zl - zz) / (a.zl - n.zl);
        // Regular sections are re-evaluated at z; slanted ones are interpolated between their key stations
        let up;
        if (a.seg === "hood") up = hood(zz);
        else if (a.seg === "bed") up = bed(zz);
        else if (a.seg === "deck") up = deck(zz);
        else up = a.up.map((p, j) => [lerp(p[0], n.up[j][0], t), lerp(p[1], n.up[j][1], t), lerp(p[2], n.up[j][2], t)]);
        if (a.seg === "door" || a.seg === "door2" || a.seg === "panel") { const c = cab(zz, lerp(a.up[1][2], n.up[1][2], t)); up = c; up[0][2] = lerp(a.up[0][2], n.up[0][2], t); }
        segs.push(a.seg); P.push(lower(zz).concat(up));
      }
    }
    segs.push(a.seg);
  }
  // Nose rake: the front leans back towards the top (or forward, a shark nose, when negative), fading out over the
  // front half-metre so the hood and fenders flow into it
  const rake = b.noseRake || 0;
  if (rake) {
    const Hh = b.hoodYFront - b.bumperY, L = 0.6;
    for (const st of P) for (const p of st) {
      const w = clamp((p[2] - (b.zNose - L)) / L, 0, 1);
      if (w > 0) p[2] -= rake * clamp((p[1] - b.bumperY) / Hh, 0, 1) * w * w * (3 - 2 * w);
    }
  }
  return { P, segs, at, hwAt, hoodY, roofY, lower, cabBackZ };
}

// Which panel each cell belongs to. Returns the part() callback for loft().
function partFn(def, grid) {
  const b = def.body, sedan = b.style === "sedan", longRoof = b.style === "wagon", segs = grid.segs;
  const barn = longRoof && b.rear !== "liftgate";      // the rear face is built separately (barn doors / bus back)
  // Simulated-wood side panels (station wagons): rows 2–4 from the front door back to the tail
  const woody = (i, j) => b.wood && j >= 2 && j <= 4 && grid.P[i][0][2] < b.zDoorFront + 0.01 && grid.P[i][0][2] > b.zTail + 0.06;
  const base = partBase(b, sedan, longRoof, barn, segs);
  return (i, j, side) => {
    const name = base(i, j, side);
    if (!woody(i, j)) return name;
    if (name === "body" || name === "rdoor") return "wood";
    if (name === "doorL" || name === "doorR") return "doorWood" + name.slice(4);
    return name;
  };
}
function partBase(b, sedan, longRoof, barn, segs) {
  return (i, j, side) => {
    const s = segs[i], L = side > 0 ? "L" : "R";
    switch (s) {
      case "nose": case "hood": return j <= 6 ? "body" : j === 7 ? "seam" : "hood";
      case "cowl": return j <= 6 ? "body" : "cowl";
      case "wsh": return j <= 8 ? "body" : "windshield";
      case "apil": return j >= 8 ? "roof" : "body";
      case "dframeF": case "dframeR": return j === 0 ? "body" : j <= 6 ? "door" + L : "roof";
      case "door": return j === 0 ? "body" : j <= 5 ? "door" + L : j === 6 ? "doorGlass" + L : "roof";
      case "bpil": return j >= 7 ? "roof" : "body";
      case "d2frameF": case "d2frameR": return j >= 7 ? "roof" : j >= 1 && j <= 5 ? "rdoor" : "body";
      case "door2": return j === 6 ? "glassFixed" : j >= 7 ? "roof" : j >= 1 ? "rdoor" : "body";
      case "qframe": return j >= 7 ? "roof" : "body";
      case "qglass": return j === 6 ? "glassFixed" : j >= 7 ? "roof" : "body";
      case "panel": return j >= 7 ? "roof" : "body";
      case "cpil": return j >= 8 ? "roof" : "body";
      case "rwin": if (barn && j >= 6) return null; return j <= 8 ? "body" : "rearGlass";
      case "rcowl": if (barn && j >= 6) return null; if (longRoof) return j <= 6 ? "body" : "trunk"; return j <= 6 ? "body" : "cowl";
      case "deck": case "tail": if (barn && j >= 6) return null; if (sedan || longRoof) return j <= 6 ? "body" : j === 7 && sedan ? "seam" : "trunk"; return j <= 6 ? "body" : "bedInner";
      case "bed": return j <= 6 ? "body" : "bedInner";
      default: return null;
    }
  };
}

// Loft the whole shell. Returns { grid, panels: Map name → {pos, nor, uv} }
export function buildShell(def) {
  const grid = makeGrid(def), b = def.body, at = grid.at;
  const span = (i, i0, i1) => (i - i0) / Math.max(1, i1 - i0);
  const hardRows = new Set(b.creaseHard ? [0, 3, 7, 8] : [0, 7, 8]);
  const panels = loft(grid.P, {
    refine: SMOOTH,
    part: partFn(def, grid),
    // Only the real breaks stay sharp (rocker tuck, panel gaps, glass edges); the shoulder rolls over smoothly
    hardRows,
    hardStations: new Set([at.N1, at.C, at.A, at.Sa2, at.Sb, at.Sc ?? -1, at.B0 ?? -1, at.B1 ?? -1, at.A2 ?? -1, at.C2 ?? -1, at.D0 ?? -1, at.D1 ?? -1,
      ...Object.keys(at).filter((k) => /^[GR]/.test(k)).map((k) => at[k])]),
    zRange: [def.zFront, def.zRear], vScale: 3.2,
    inner: (name) => {
      if (name === "doorL" || name === "doorR") return { name: name.replace("door", "doorCard"), offset: 0.07 };
      if (name === "hood") return { name: "hoodInner", offset: 0.028 };
      if (name === "trunk") return { name: "trunkInner", offset: 0.028 };
      if (name === "roof") return { name: "headliner", offset: 0.028 };
      return null;
    },
    uv: (name, i, j) => {
      if (name === "windshield") return [(j - 9) / 6, i === at.C ? 0 : 1];
      if (name === "rearGlass") return [(j - 9) / 6, i === at.C2 ? 0 : 1];
      const band = Math.max(0, Math.min(1, j - 6));
      if (name === "doorGlassL" || name === "doorGlassR") return [span(i, at.Sa2, at.Sb), band];
      if (name === "glassFixed") { let i0 = 0, i1 = 1; for (const k in at) if (k[0] === "G" && at[k] <= i) { i0 = at[k]; i1 = at["R" + k.slice(1)]; } return [span(i, i0, i1), band]; }
      return null;
    },
  });
  grid.R = refineRows(grid.P, SMOOTH, hardRows);
  grid.kr = SMOOTH;
  return { grid, panels };
}

// Closed outline (both sides) of a station's rows j0..j1 for end caps: [[x, y], …] (follows the smoothed surface)
export function stationOutline(grid, i, j0 = 0, j1 = ROWS - 1, closeBottom = true) {
  const st = grid.R ? grid.R[i] : grid.P[i], k = grid.R ? grid.kr : 1, pts = [];
  for (let j = j0 * k; j <= j1 * k; j++) pts.push([st[j][0], st[j][1]]);
  const out = pts.slice();
  for (let k = pts.length - 1; k >= 0; k--) if (pts[k][0] > 1e-6) out.push([-pts[k][0], pts[k][1]]);
  return out;
}
// One-sided ring (e.g. a bed side's end): rows j0..j1 on the given side
export function ringOutline(grid, i, j0, j1, side) {
  const st = grid.R ? grid.R[i] : grid.P[i], k = grid.R ? grid.kr : 1, pts = [];
  for (let j = j0 * k; j <= j1 * k; j++) pts.push([st[j][0] * side, st[j][1]]);
  return pts;
}
