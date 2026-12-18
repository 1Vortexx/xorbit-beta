// Long Haul – deterministic scenery placement for one chunk. Pure (no THREE): positions, colliders and the line
// work (wires, rails, signs). Quality options never change what this returns; they only change how much is drawn.
import { CHUNK, ROAD_HALF, getSeed, rng, roadX, roadY, roadDir, roadSlope, regionWeights, hash01, highlandPass, smooth } from "./base.js";
import { heightAt, featureClear } from "./terrain.js";
import { sitesBetween } from "./sites.js";
import { canyonRailSide, hasFreeRoamLandscape, isMountainPass, summitPullout, woodland } from "./freeroam-layout.js";

// type → [candidates per chunk, min offset, max offset, density per region (scrub, dunes, flats, rocky), collider radius factor]
export const TYPES = {
  grass:   { n: 260, min: 7.5, max: 260, dens: [1, 0.3, 0.1, 0.5], deco: true },
  bush:    { n: 110, min: 8, max: 320, dens: [1, 0.12, 0.06, 0.5], deco: true },
  pebble:  { n: 70, min: 7.5, max: 260, dens: [0.5, 0.1, 0.2, 1], deco: true },
  boulder: { n: 22, min: 11, max: 420, dens: [0.35, 0.06, 0.05, 1], coll: 0.8 },
  saguaro: { n: 12, min: 12, max: 380, dens: [0.7, 0.05, 0, 0.5], coll: 0.3 },
  pear:    { n: 16, min: 10, max: 300, dens: [0.8, 0.05, 0, 0.4], coll: 0.55 },
  joshua:  { n: 7, min: 13, max: 380, dens: [0.75, 0, 0, 0.15], coll: 0.28 },
  spire:   { n: 5, min: 45, max: 520, dens: [0.03, 0, 0, 1], coll: 0.7 },
};
const curvature = (z) => (roadSlope(z + 6) - roadSlope(z - 6)) / 12;
const _w = [0, 0, 0, 0];

export function scatter(k) {
  const z0 = k * CHUNK, rand = rng((Math.imul(k, 7919) ^ Math.imul(getSeed(), 31337)) >>> 0);
  const inst = {}, colliders = [];
  const mountain = isMountainPass(z0) || isMountainPass(z0 + CHUNK);
  for (const [type, T] of Object.entries(TYPES)) {
    const a = inst[type] = [];
    for (let i = 0; i < T.n; i++) {
      const z = z0 + rand() * CHUNK, side = rand() < 0.5 ? -1 : 1, t = rand(), u = rand(), sc = rand(), yaw = rand() * 6.283, tint = rand();
      const x = roadX(z) + side * (T.min + (T.max - T.min) * Math.pow(t, 1.7));
      const w = regionWeights(x, z, _w);
      if (u > w[0] * T.dens[0] + w[1] * T.dens[1] + w[2] * T.dens[2] + w[3] * T.dens[3]) continue;
      let s;
      if (type === "boulder") s = 0.7 + sc * sc * 2.6; else if (type === "spire") s = 0.8 + sc * 1.6; else if (type === "pebble") s = 0.25 + sc * 0.45; else s = 0.75 + sc * 0.6;
      const r = T.coll ? T.coll * s : 0;
      if (!featureClear(x, z, 1.5 + r)) continue;
      const y = heightAt(x, z);
      if (y > 126 + tint * 47 && highlandPass(z) && (type === "saguaro" || type === "pear" || type === "joshua")) continue;
      if (mountain && Math.abs(x - roadX(z)) > 30 && type !== "boulder" && type !== "pebble"
          && Math.hypot(heightAt(x + 2, z) - y, heightAt(x, z + 2) - y) > 2.2) continue;
      a.push(x, y, z, s, yaw, tint);
      if (r) colliders.push({ kind: "circle", x, z, r });
    }
  }

  if (mountain) {
    inst.scree = [];
    const fragments = rng((Math.imul(k, 617) ^ Math.imul(getSeed(), 19861)) >>> 0);
    for (let i = 0; i < 116; i++) {
      const z = z0 + fragments() * CHUNK, side = fragments() < .5 ? -1 : 1;
      const x = roadX(z) + side * (19 + Math.pow(fragments(), .8) * 121);
      const weight = fragments(), size = .35 + weight ** 3 * 4.4;
      const yaw = fragments() * Math.PI * 2, tint = fragments();
      if (!isMountainPass(z) || !featureClear(x, z, 2 + size)) continue;
      const y = heightAt(x, z);
      const slope = Math.hypot(heightAt(x + 2, z) - y, heightAt(x, z + 2) - y) / 2;
      if (slope > .87 || (slope < .16 && weight < .48)) continue;
      inst.scree.push(x, y, z, size, yaw, tint);
      if (size > 1.25) colliders.push({ kind: "circle", x, z, r: size * .68, y0: y - 1, y1: y + size * .59, soundMaterial: "rock" });
    }
  }

  if (hasFreeRoamLandscape()) {
    const vegetation = rng(hash01(k, 480) * 4294967296);
    const groves = rng(hash01(k, 481) * 4294967296);
    const forest = !!highlandPass(z0 + CHUNK * 0.5);
    const addPlant = (type, x, y, z, scale, yaw, tint) => {
      (inst[type] ||= []).push(x, y, z, scale, yaw, tint);
      if (type === "pine" || type === "juniper" || type === "snag") {
        colliders.push({ kind: "circle", x, z, r: 0.22 * scale, y0: y - 0.25, y1: y + 2.8 * scale, soundMaterial: "wood" });
      }
      if (type === "fallenLog") {
        colliders.push({ kind: "box", x, z, hx: 0.19 * scale, hz: 1.4 * scale, yaw, y0: y - 0.2, y1: y + 0.47 * scale, soundMaterial: "wood" });
      }
    };
    for (let i = 0; i < (forest ? 270 : 125); i++) {
      const z = z0 + vegetation() * CHUNK, side = vegetation() < 0.5 ? -1 : 1;
      const off = 15 + vegetation() ** 1.3 * (forest ? 540 : 385);
      const x = roadX(z) + side * off, roll = vegetation(), typeRoll = vegetation();
      const size = vegetation(), yaw = vegetation() * Math.PI * 2;
      const y = heightAt(x, z);
      const slope = Math.hypot(heightAt(x + 2, z) - y, heightAt(x, z + 2) - y) * 0.5;
      const canopy = woodland(x, z, y, slope);
      const alpine = forest ? smooth(305, 360, y) * (1 - smooth(390, 470, y)) * (1 - smooth(0.28, 0.64, slope)) : 0;
      if (roll > Math.max(canopy, alpine * 0.16) || !featureClear(x, z, 3)) continue;
      const type = typeRoll < 0.19 || canopy < 0.10 ? "wildflowers"
        : typeRoll < 0.25 ? "fallenLog" : typeRoll < 0.30 ? "snag"
        : forest && y > 85 && typeRoll > 0.47 ? "pine" : "juniper";
      const scale = (type === "pine" ? 0.8 : 0.64) + size * (type === "wildflowers" ? 0.6 : 1.04);
      addPlant(type, x, y, z, scale, yaw, size);
      if (canopy > 0.25 && (type === "pine" || type === "juniper") && size > 0.24) {
        const count = Math.floor(5 + canopy * 14);
        for (let j = 0; j < count; j++) {
          const angle = j * 2.39996 + yaw, radius = 5 + Math.sqrt(j + 1) * (4 + groves() * 1.2);
          const gx = x + Math.cos(angle) * radius, gz = z + Math.sin(angle) * radius;
          if (gz < z0 || gz >= z0 + CHUNK || Math.abs(gx - roadX(gz)) < 13 || !featureClear(gx, gz, 2.2)) continue;
          const gy = heightAt(gx, gz);
          if (Math.abs(gy - y) > radius * 0.66 || gy > 359) continue;
          const neighbor = 0.46 + groves() * 0.79;
          addPlant(type, gx, gy, gz, neighbor, angle, groves());
        }
      }
    }
  }

  // Telephone poles every 50 m on the +x side; wires run to the next standing pole.
  const poleAt = (n) => {
    const z = n * 50 + 25, d = roadDir(z), x = roadX(z) + d.z * 11.5, pz = z - d.x * 11.5;
    if (!featureClear(x, pz, 2.5)) return null;
    return { x, y: heightAt(x, pz), z: pz, yaw: Math.atan2(d.x, d.z) };
  };
  const poles = [], wires = [];
  for (let n = Math.floor(z0 / 50); n * 50 + 25 < z0 + CHUNK; n++) {
    if (n * 50 + 25 < z0) continue;
    const p = poleAt(n);
    if (!p) continue;
    poles.push(p);
    colliders.push({ kind: "circle", x: p.x, z: p.z, r: 0.2 });
    for (let m = n + 1; m <= n + 4; m++) { const q = poleAt(m); if (q) { wires.push([p, q]); break; } }
  }

  // Guard rails on the outside of sharp bends (4 m segments)
  const rails = [], markers = [], walls = [];
  for (let z = z0; z < z0 + CHUNK; z += 4) {
    const c = curvature(z + 2);
    const rimSide = canyonRailSide(z + 2);
    const pass = highlandPass(z + 2), pullout = summitPullout(z + 2);
    const side = pullout?.side || rimSide || (c > 0 ? -1 : 1);
    const pt = (zz, edge = ROAD_HALF + 1.7, s = side) => {
      const d = roadDir(zz), o = s * edge;
      const x = roadX(zz) + d.z * o, pz = zz - d.x * o;
      return { x, y: heightAt(x, pz), z: pz, yaw: Math.atan2(d.x, d.z) };
    };
    if (pass && z % 20 === 0 && !pullout) {
      const marker = pt(z, 7.4);
      if (featureClear(marker.x, marker.z, 3)) markers.push(marker);
    }
    if (pass && !pullout) {
      const a = pt(z, 10.4, -pass.side), b = pt(z + 4, 10.4, -pass.side);
      const cut = pt(z + 2, 19, -pass.side);
      if (cut.y - roadY(z + 2) > 2.2 && featureClear(a.x, a.z, 6) && featureClear(b.x, b.z, 6)) {
        walls.push([a, b, Math.min(2.6, cut.y - Math.max(a.y, b.y))]);
      }
    }
    if (!pullout && !rimSide && Math.abs(c) < 0.0021) continue;
    const edge = zz => ROAD_HALF + 1.7 + (pullout ? (1 - smooth(23, 58, Math.abs(zz - pullout.z))) * 13.5 : 0);
    const a = pt(z, edge(z)), b = pt(z + 4, edge(z + 4));
    if (!pullout && (!featureClear(a.x, a.z, 6) || !featureClear(b.x, b.z, 6))) continue;
    // [a, b, side]: guardrail.js draws the panel and gives its collider (`rail` = index) a breakaway hit
    rails.push([a, b, side]);
    colliders.push({ kind: "box", x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hx: 0.12, hz: Math.hypot(b.x - a.x, b.z - a.z) / 2, yaw: Math.atan2(b.x - a.x, b.z - a.z), y0: Math.min(a.y, b.y) - 1, y1: Math.max(a.y, b.y) + 0.85, rail: rails.length - 1, soundMaterial: "metal" });
  }

  // Signs: { key (board atlas cell) | km, x, y, z, yaw (facing), w, h, post }
  const signs = [];
  const roadside = (z, side, off, key, w, h, base = 1.5, extra = {}) => {
    const d = roadDir(z), x = roadX(z) + d.z * side * off, pz = z - d.x * side * off;
    if (!featureClear(x, pz, 2)) return;
    signs.push({ key, x, y: heightAt(x, pz), z: pz, yaw: Math.atan2(d.x, d.z) + Math.PI, w, h, base, ...extra });
    colliders.push({ kind: "circle", x, z: pz, r: 0.12 });
  };
  for (const s of sitesBetween(z0 + 1900, z0 + CHUNK + 2100)) {
    if (s.kind !== "station") continue;
    for (const [dist, key] of [[2000, "fuel2"], [500, "fuel500"]]) { const z = s.zRoad - dist; if (z >= z0 && z < z0 + CHUNK) roadside(z, -1, 7.6, key, 1.5, 1.1); }
  }
  for (const s of sitesBetween(z0 + 300, z0 + CHUNK + 700)) {
    const z = s.zRoad - 450;
    if (z < z0 || z >= z0 + CHUNK) continue;
    if (s.kind === "diner") roadside(z, -1, 7.6, "food", 1.7, 0.85); else if (s.kind === "motel") roadside(z, -1, 7.6, "lodging", 1.7, 0.85);
  }
  for (const s of sitesBetween(z0 - 400, z0 + CHUNK + 400)) {
    if (s.route && s.zRoad >= z0 && s.zRoad < z0 + CHUNK && s.kind !== "wreck") roadside(s.zRoad - 9, s.side, 8.5, "dirt", 0.9, 0.45, 1.0);
  }
  // kilometre boards, speed limit, curve chevrons
  for (let z = Math.ceil(z0 / 1000) * 1000; z < z0 + CHUNK; z += 1000) if (z > 0) roadside(z + 3, -1, 7.2, null, 0.62, 0.34, 1.0, { km: Math.round(z / 1000) });
  if (((k % 25) + 25) % 25 === 3) roadside(z0 + 90, -1, 7.4, "speed", 0.7, 0.84);
  for (let z = z0; z < z0 + CHUNK; z += 40) {
    const c0 = Math.abs(curvature(z)), c1 = curvature(z + 110);
    if (c0 < 0.0014 && Math.abs(c1) > 0.0024) roadside(z, -1, 7.4, c1 > 0 ? "curveL" : "curveR", 1.3, 0.65);
  }
  for (let z = z0 + 25; z < z0 + CHUNK; z += 50) {
    const pass = highlandPass(z);
    if (pass && Math.abs(z - pass.z + 72) < 26) roadside(z, -1, 7.5, "speed35", 0.7, 0.9);
    if (pass && Math.abs(z - pass.z + 2240) < 26) roadside(z, -1, 9.5, "grade", 1.15, 1.1);
  }
  // Billboards
  const billboards = [];
  if (hash01(k, 301) < 0.07) {
    const z = z0 + 40 + hash01(k, 302) * 120, side = hash01(k, 303) < 0.5 ? -1 : 1, off = 20 + hash01(k, 304) * 14, d = roadDir(z);
    const x = roadX(z) + d.z * side * off, pz = z - d.x * side * off;
    if (featureClear(x, pz, 8)) {
      const yaw = Math.atan2(d.x, d.z) + Math.PI + side * 0.35;
      billboards.push({ x, y: heightAt(x, pz), z: pz, yaw, key: "bb" + Math.floor(hash01(k, 305) * 6) });
      for (const e of [-3, 3]) colliders.push({ kind: "circle", x: x + Math.cos(yaw) * e, z: pz - Math.sin(yaw) * e, r: 0.2 });
    }
  }
  // Ranch fence stretches in the scrub (posts + wire), 17 m off the road
  const fence = [];
  const fside = hash01(Math.floor(k / 6), 310) < 0.5 ? -1 : 1;
  if (hash01(Math.floor(k / 6), 311) < 0.45) {
    for (let z = z0; z < z0 + CHUNK; z += 5) {
      const d = roadDir(z), x = roadX(z) + d.z * fside * 17, pz = z - d.x * fside * 17;
      const w = regionWeights(x, pz, _w);
      if (w[0] < 0.6 || !featureClear(x, pz, 3) || hash01(Math.floor(z / 5), 312) < 0.06) { fence.push(null); continue; }
      fence.push({ x, y: heightAt(x, pz), z: pz, lean: (hash01(Math.floor(z / 5), 313) - 0.5) * 0.25 });
    }
    // closing post so the wire reaches the next chunk
    const z = z0 + CHUNK, d = roadDir(z), x = roadX(z) + d.z * fside * 17, pz = z - d.x * fside * 17;
    fence.push(featureClear(x, pz, 3) && regionWeights(x, pz, _w)[0] >= 0.6 ? { x, y: heightAt(x, pz), z: pz, lean: 0, ghost: true } : null);
  }
  return { inst, colliders, poles, wires, rails, markers, walls, signs, billboards, fence };
}
