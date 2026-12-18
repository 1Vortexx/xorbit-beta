// Extra Free Roam geography occupies the land around the existing highway and site registry.
// Coordinates and dimensions are shared by rendering, surface queries and vehicle physics.
import { baseRoadX, baseRoadY, roadX, roadY, hash01, n2, smooth, seedEpoch, lerp, setMountainRoads,
  mountainRoadRise, highlandPass, highlandWeight, FREEROAM_DISTRICT_LENGTH } from "./base.js";
import { sitesBetween } from "./sites.js";

const DISTRICT_LENGTH = FREEROAM_DISTRICT_LENGTH;
const NAMES = ["Juniper Creek", "Cedar Flats", "Cottonwood", "Red Bluff", "Willow Crossing", "Mesa Verde"];
let enabled = false, epoch = -1;
const districts = new Map();
export function setFreeRoamLandscape(value) { enabled = !!value; setMountainRoads(enabled); }
export function hasFreeRoamLandscape() { return enabled; }

function district(z) {
  if (!enabled) return null;
  if (epoch !== seedEpoch()) { districts.clear(); epoch = seedEpoch(); }
  const id = Math.floor(z / DISTRICT_LENGTH);
  if (!districts.has(id)) {
    const base = id * DISTRICT_LENGTH, shift = (hash01(id, 361) - 0.5) * 180;
    const side = hash01(id, 362) < 0.5 ? -1 : 1;
    const riverStart = base + 1940 + shift, name = NAMES[Math.floor(hash01(id, 363) * NAMES.length)];
    const initial = base + 1280 + shift;
    const nearby = sitesBetween(initial - 220, initial + 260);
    const clear = (at, direction) => nearby.every(s => {
      if (Math.abs(s.zRoad - at) < 26 && s.side === direction) return false;
      if (Math.abs(s.z - at) < 146 && (s.x - roadX(at)) * direction > 59) return false;
      return !s.route || s.side !== direction || s.route.zmax < at - 150 || s.route.zmin > at + 150;
    });
    let town = null;
    for (const shift of [0, 64, -64, 117, -117]) {
      const at = initial + shift;
      const dir = [side, -side].find(direction => clear(at, direction));
      if (dir == null) continue;
      const junction = roadX(at);
      town = { id: "suburb:" + id, name, x: junction + dir * 177, z: at, y: roadY(at), side: dir, junction };
      break;
    }
    const vistaStart = riverStart + 1010;
    const vistaSites = sitesBetween(vistaStart - 70, vistaStart + 455);
    const overlook = [0, 95, 190, 285, 380].map(offset => vistaStart + offset).find(at =>
      vistaSites.every(site => site.side === side || (Math.abs(site.z - at) > 65
        && (!site.route || at < site.route.zmin - 18 || at > site.route.zmax + 18)))) ?? vistaStart;
    districts.set(id, { id, pass: base + 520 + shift * 0.6, side, riverStart, riverEnd: riverStart + 2450, overlook,
      riverY: baseRoadY(riverStart + 1050) - 8, town });
    if (districts.size > 32) districts.delete(districts.keys().next().value);
  }
  return districts.get(id);
}

export function freeRoamTown(z) {
  const town = district(z)?.town;
  return town && Math.abs(z - town.z) < 181 ? town : null;
}

export function isMountainPass(z) {
  const d = district(z);
  const highland = highlandPass(z);
  return !!d && (Math.abs(z - d.pass) < 570 || canyonStrength(d, z) > 0.18 || (highland && highlandWeight(z, highland) > 0.25));
}

export function summitPullout(z) {
  const pass = highlandPass(z);
  return pass && Math.abs(z - pass.z) <= 62 ? pass : null;
}

export function pulloutWidth(pass, z) {
  return (1 - smooth(23, 58, Math.abs(z - pass.z))) * 15;
}

// Broad moisture basins break into groves and clearings on smaller scales.
export function woodland(x, z, y, slope) {
  if (!enabled || slope >= 0.85) return 0;
  const pass = highlandPass(z);
  const lowerSlopes = pass ? highlandWeight(z, pass) * smooth(34, 114, y) * (1 - smooth(265, 382, y)) : 0;
  const r = riverAt(z, ecologyRiver);
  const riparian = r ? (1 - smooth(r.half + 18, r.half + 135, Math.abs(x - r.x))) * smooth(0.8, 8, r.half)
    * (1 - smooth(12, 34, Math.abs(y - r.y))) : 0;
  const moisture = Math.max(lowerSlopes, riparian * 0.9);
  if (moisture < 0.002) return 0;
  const basin = n2(x / 250 + z / 730, z / 340, 471) + 0.36 * n2(x / 72, z / 93, 472);
  return moisture * smooth(-0.24, 0.32, basin) * (1 - smooth(0.37, 0.85, slope));
}
const ecologyRiver = {};

function canyonStrength(d, z) {
  const t = z - d.riverStart;
  return smooth(75, 600, t) * (1 - smooth(1770, 2350, t));
}

// The canyon wall below the road, as the share of the drop reached at `across` metres from the road (0 at the rim,
// 1 on the valley floor): a rim set back from the shoulder, a sheer upper cliff, a narrow bench, a lower cliff and a
// slope of fallen rock at the foot. The rim wanders in and out (buttresses and alcoves) and narrow erosion chutes cut
// back into it. k widens the benches and talus where the valley is wider (the highlands).
function canyonWall(across, z, k = 1) {
  const wander = 3.1 * n2(z / 47, 0.7, 380) + 1.3 * n2(z / 16, 1.3, 381);
  const chute = 4.6 * (1 - smooth(0, 0.3, Math.abs(n2(z / 34, 2.1, 382))));
  const edge = Math.max(9.5, 12.6 + wander - chute);
  const sk = Math.sqrt(k), a = across - edge;
  if (a <= 0) return 0;
  const upper = 4.2 * sk, bench = (5 + 3 * n2(z / 63, 3.3, 383)) * k, lower = 3.4 * sk, talus = 22 * k;
  const dip = 0.5 + 0.06 * n2(z / 89, 4.4, 384);       // how far down the bench sits
  if (a < upper) return dip * smooth(0, upper, a);
  if (a < upper + bench) return dip + 0.07 * smooth(0, bench, a - upper);
  if (a < upper + bench + lower) return dip + 0.07 + (0.84 - dip - 0.07) * smooth(0, lower, a - upper - bench);
  const t = Math.min(1, (a - upper - bench - lower) / talus);
  return 0.84 + 0.16 * (1 - (1 - t) * (1 - t));
}
// The cliffs across the river, rising past the fields: 0 below, 1 on top. A talus apron, then a sheer face whose foot
// wanders with buttresses and is notched by erosion chutes.
function farCliff(fromRiver, z) {
  const foot = 172 + 7 * n2(z / 53, 5.5, 385) + 3 * n2(z / 19, 6.6, 386)
    + 6 * (1 - smooth(0, 0.18, Math.abs(n2(z / 26, 7.7, 387))));
  return 0.14 * smooth(foot - 24, foot, fromRiver) + 0.86 * smooth(foot, foot + 7, fromRiver);
}
// Where the cliffs are (metres from the road, on the river side), so the mesh can sample them densely
export function canyonCliffs(z) {
  const d = district(z), channel = d && riverAt(z, {});
  if (!channel || canyonStrength(d, z) < 0.05) return null;
  const pass = highlandPass(z), k = (50 + (pass ? highlandWeight(z, pass) : 0) * 150) / 50;
  const far = Math.abs(channel.x - roadX(z)) + 172;
  return { side: channel.side, near: [9, 13 + 18 * Math.sqrt(k) + 8 * k], far: [far - 32, far + 22] };
}

export function canyonRailSide(z) {
  const d = district(z);
  return d && canyonStrength(d, z) > 0.5 && roadY(z) - d.riverY > 34 ? -d.side : 0;
}

export function canyonShoulder(z, off) {
  const d = district(z);
  return d && off * -d.side > 0 ? canyonStrength(d, z) : 0;
}

export const TOWN_HALF_X = 119, TOWN_HALF_Z = 137;
export const TOWN_STREETS_X = [-88, 0, 88], TOWN_STREETS_Z = [-104, 0, 104];

export function suburbanSurface(x, z, town) {
  const lx = x - town.x, lz = z - town.z;
  const connector = (x - town.junction) * town.side;
  if (Math.abs(lz) < 4.5 && connector >= -12 && connector <= 89) return "asphalt";
  if (Math.abs(lz) <= 108.5 && TOWN_STREETS_X.some(at => Math.abs(lx - at) < 4.5)) return "asphalt";
  if (Math.abs(lx) <= 92.5 && TOWN_STREETS_Z.some(at => Math.abs(lz - at) < 4.5)) return "asphalt";
  if (Math.abs(lz) <= 108 && TOWN_STREETS_X.some(at => Math.abs(lx - at) < 6.5)) return "concrete";
  if (Math.abs(lx) <= 93 && TOWN_STREETS_Z.some(at => Math.abs(lz - at) < 6.5)) return "concrete";
  return null;
}

export function riverAt(z, out = {}) {
  const d = district(z);
  if (!d || z <= d.riverStart || z >= d.riverEnd) return null;
  const t = z - d.riverStart;
  const span = smooth(0, 145, t) * (1 - smooth(d.riverEnd - d.riverStart - 155, d.riverEnd - d.riverStart, t));
  const s = -d.side;
  const pass = highlandPass(z);
  const mountain = pass ? highlandWeight(z, pass) : 0;
  const meander = 37 * Math.sin(t / 183) + 18 * Math.sin(t / 79);
  out.x = lerp(roadX(z) + s * (151 + meander), baseRoadX(z) + s * (418 + meander), mountain);
  out.half = span * (13 + 4.5 * Math.sin(t / 123));
  out.y = d.riverY - t * 0.002;
  out.depth = span * (1.35 + 0.3 * Math.sin(t / 83));
  out.side = s;
  return out;
}

const river = {};
export function landscapeSurface(x, z, out) {
  out.field = out.bank = out.water = 0;
  const channel = riverAt(z, river);
  if (!channel) return out;
  const distance = Math.abs(x - channel.x);
  out.water = distance < channel.half ? 1 : 0;
  out.bank = 1 - smooth(channel.half + 0.5, channel.half + 31, distance);
  const beside = (x - channel.x) * channel.side;
  const plot = ((z % 176) + 176) % 176;
  const verge = smooth(3, 10, plot) * (1 - smooth(164, 173, plot));
  out.field = smooth(24, 44, beside) * (1 - smooth(137, 166, beside))
    * smooth(0.7, 5, channel.half) * verge;
  return out;
}

export function landscapeHeight(x, z, h, frame) {
  const d = district(z);
  if (!d) return h;
  const off = Math.abs(frame.off), dz = z - d.pass;
  const pass = highlandPass(z);
  const mountain = pass ? highlandWeight(z, pass) : 0;
  if (mountain > 0 && off > 10) {
    const range = smooth(18, 235, off) * (1 - smooth(1600, 3950, off));
    // Aligned ridges are incised by warped drainages, with smaller ribs feeding the talus below.
    const strike = x + z * 0.33;
    const spine = 1 - smooth(0.02, 0.93, Math.abs(n2(strike / 620, z / 1410, 466)));
    const channelNoise = Math.abs(n2((strike + 85 * n2(x / 370, z / 480, 469)) / 325, z / 510, 467));
    const tributary = 1 - smooth(0, 0.5, channelNoise);
    const buttress = 1 - smooth(0, 0.85, Math.abs(n2(strike / 165, z / 285, 468)));
    const terrace = Math.sin((h + x * 0.048 - z * 0.052) / 8.5) * (1 - smooth(440, 950, off));
    h -= mountainRoadRise(z) * smooth(24, 850, off) * 0.82;
    h += mountain * range * (spine ** 2.6 * (308 + 92 * buttress ** 2)
      - tributary ** 3 * 119 + terrace * 8);
    const inward = frame.off * -pass.side;
    const cut = smooth(8, 25, inward) * (1 - smooth(37, 95, inward));
    const bedrock = smooth(-0.28, 0.34, n2(x / 84, z / 128, 490));
    h += mountain * cut * (11 + bedrock * 18);
  }
  if (mountain > 0 && off > 7.5 && off < 14.5) {
    const ditch = smooth(7.5, 9.2, off) * (1 - smooth(10.4, 14.5, off));
    h -= 0.83 * mountain * ditch * smooth(0.4, 2.7, h - roadY(frame.zc) + 1);
  }
  if (off > 410) {
    // Offset ranges give the plains an irregular horizon without raising the playable road corridor.
    const folds = 1 - Math.abs(n2(x / 684 + z / 1430, z / 986, 372));
    const peaks = 1 - Math.abs(n2(x / 435, z / 543 - x / 1640, 373));
    h += smooth(410, 1350, off) * (46 * folds ** 2 + 110 * folds ** 3 * peaks ** 2);
  }
  if (Math.abs(dz) < 570 && off > 34) {
    const flank = frame.off < 0 ? -1 : 1;
    const ribs = n2(off / 225 + flank, (z + off * .64) / 102, 366);
    const wall = 83 + flank * 13 + 27 * Math.sin(dz / 116 + flank) + 34 * ribs;
    const face = smooth(wall - 28, wall + 58, off);
    const ledgeA = smooth(wall - 1, wall + 18, off), ledgeB = smooth(wall + 33, wall + 55, off);
    const crest = 0.61 + 0.65 * (1 - Math.abs(n2(x / 213, z / 245, 364))) ** 2;
    const ridge = smooth(0, 1, 1 - Math.abs(dz) / 570) * (1 + flank * .15);
    const foot = (13 + 13 * ribs) * smooth(34, wall + 21, off) * (1 - smooth(wall + 41, wall + 107, off));
    const gullies = 1 - Math.abs(n2((off + flank * z * .22) / 85, z / 59, 370));
    const fractures = n2(x / 25, z / 41, 369) * 14 + n2(x / 69, z / 88, 365) * 36;
    h += ridge * (foot + crest * (18 * ledgeA + 11 * ledgeB + face * (64 + 42 * smooth(wall + 50, wall + 267, off)))
      + face * (fractures - 24 * gullies ** 4));
  }
  const channel = riverAt(z, river);
  if (channel) {
    const distance = Math.abs(x - channel.x);
    const across = frame.off * channel.side;
    const fromRiver = (x - channel.x) * channel.side;
    const canyon = canyonStrength(d, z);
    if (canyon > 0 && off > 6.5) {
      const wall = 50 + mountain * 150 + 12 * n2(z / 151, 0.2, 376);
      const farBank = 1 - smooth(118, 214, fromRiver);
      const floor = channel.y + 2.6 + n2(x / 125, z / 188, 368) * 2.7;
      const descent = canyonWall(across, z, wall / 50);
      const strata = n2(x / 15 + z / 73, z / 115, 374) * 4 * smooth(0.86, 0.95, descent) * (1 - smooth(0.95, 1, descent));
      h = lerp(h, floor + strata, canyon * descent * farBank);
      // Keep the slope opposite the river high; across the river a second line of cliffs rises behind the fields.
      const rim = 58 + 28 * n2(x / 104, z / 201, 378);
      h += canyon * rim * (smooth(20, 112, -across) * (1 - smooth(150, 340, -across))
        + farCliff(fromRiver, z) * (1 - smooth(215, 360, fromRiver)));
    }
    const bed = channel.y - channel.depth + channel.depth * 1.06 * smooth(channel.half * 0.27, channel.half + 0.9, distance);
    const wetCut = 1 - smooth(channel.half + 0.9, channel.half + 45, distance);
    const field = ((x - channel.x) * channel.side);
    const flat = smooth(26, 48, field) * (1 - smooth(138, 164, field)) * smooth(0.5, 8, channel.half);
    h = lerp(h, channel.y + 1.9 + n2(x / 155, z / 200, 368) * 0.85, flat * 0.86);
    const bankShape = n2(x / 21, z / 24, 371) * 1.1 * smooth(channel.half, channel.half + 14, distance);
    h = lerp(h, bed + bankShape, wetCut * smooth(0, 4, channel.half));
  }
  // Carve the summit's outward view through older ridges while preserving
  // terrain that is already below the valley profile, including riverbeds.
  if (pass && Math.abs(z - pass.z) < 1050) {
    const outward = frame.off * pass.side;
    const summitBasin = (1 - smooth(230, 1050, Math.abs(z - pass.z)))
      * smooth(14, 39, outward) * (1 - smooth(835, 1660, outward));
    if (summitBasin > 0) {
      const ravine = roadY(z) - 208 * smooth(18, 525, outward) ** 0.63
        + n2(x / 188, z / 211, 473) * 18 * smooth(95, 380, outward);
      h = lerp(h, Math.min(h, ravine), summitBasin);
    }
  }
  const town = d.town;
  if (town && Math.abs(z - town.z) < 181 && off > 6.5) {
    const dx = Math.abs(x - town.x), dt = Math.abs(z - town.z), approach = (x - town.junction) * town.side;
    const pad = (1 - smooth(TOWN_HALF_X, TOWN_HALF_X + 45, dx)) * (1 - smooth(TOWN_HALF_Z, TOWN_HALF_Z + 41, dt));
    const road = (1 - smooth(4.5, 19, dt)) * smooth(0, 18, approach) * (1 - smooth(91, 148, approach));
    h = lerp(h, town.y, Math.max(pad, road));
  }
  const pullout = summitPullout(z);
  if (pullout && frame.off * pullout.side > 0) {
    const width = pulloutWidth(pullout, z);
    h = lerp(h, roadY(frame.zc) - 0.08, 1 - smooth(6 + width, 12 + width, off));
  }
  return h;
}

export function landscapePins(z, range) {
  if (!enabled) return [];
  const pins = [];
  for (let z0 = Math.floor((z - range) / DISTRICT_LENGTH) * DISTRICT_LENGTH; z0 <= z + range; z0 += DISTRICT_LENGTH) {
    const d = district(z0), town = d.town;
    if (town && Math.abs(z - town.z) < range) pins.push({ ...town, kind: "home" });
    if (Math.abs(z - d.pass) < range) pins.push({ id: "pass:" + d.id, name: "Mountain pass", kind: "route", x: roadX(d.pass), z: d.pass });
    const overlook = d.overlook;
    if (Math.abs(z - overlook) < range) pins.push({ id: "canyon:" + d.id, name: "Canyon rim", kind: "route", x: roadX(overlook), z: overlook });
    const rz = d.riverStart + 500;
    if (Math.abs(z - rz) < range) pins.push({ id: "river:" + d.id, name: "River valley", kind: "route", x: riverAt(rz).x, z: rz });
    const pass = highlandPass(z0 + DISTRICT_LENGTH / 2);
    if (pass && pass.z >= z0 && pass.z < z0 + DISTRICT_LENGTH && Math.abs(z - pass.z) < range) {
      pins.push({ id: "summit:" + pass.id, name: "Highland summit overlook", kind: "route", x: roadX(pass.z) + pass.side * 13, z: pass.z });
    }
  }
  return pins;
}
