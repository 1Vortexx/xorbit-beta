// Long Haul – vehicles entry point: prepare() and the Vehicles manager (spawning, streaming, persistence, lights).
import * as THREE from "three";
import { on, emit } from "../core/bus.js";
import { ws } from "../core/worldstate.js";
import { Vehicle } from "./vehicle.js";
import { VEHICLES, PAINTS, WHEEL_SLOTS } from "./defs.js";
import { ground, setGround, mulberry } from "./ground.js";
import { makeComponent } from "./components.js";
import { prepareMaterials, paintMaterial, loadSkins, materialsReady, disposeMaterials } from "./materials.js";
import { buildVisual } from "./models.js";
import { registerTargets, unregisterTargets } from "./interact.js";
import { stepDebris, clearDebris } from "./debris.js";

export { Vehicle } from "./vehicle.js";
export { VEHICLES, VEHICLE_TYPES, PAINTS } from "./defs.js";
export { COMPONENT_ITEMS, ENGINES, FLUID_ITEMS, fits, fitProblem, makeComponent } from "./components.js";
export { setGround, resetGround } from "./ground.js";
export { TUNING } from "./powertrain.js";
export { pourInto } from "./interact.js";

const LOAD_R = 260, UNLOAD_R = 340;
const tick = () => new Promise((r) => setTimeout(r, 0));

// Build textures/materials in slices and point the physics at the real terrain. report(pct 0..1, label)
export async function prepare(report = () => {}) {
  report(0, "Vehicles: terrain");
  let terrain = null;
  try { terrain = await import("../world/terrain.js"); } catch (e) { try { terrain = await import("../world.js"); } catch (e2) { terrain = null; } }
  if (terrain && terrain.heightAt) {
    setGround({
      heightAt: terrain.heightAt, normalAt: terrain.normalAt, surfaceAt: terrain.surfaceAt, onRoad: terrain.onRoad,
      roadX: terrain.roadX, roadY: terrain.roadY, roadDir: terrain.roadDir,
    });
  }
  await tick();
  report(0.3, "Vehicles: materials");
  prepareMaterials();
  await tick();
  report(0.6, "Vehicles: paint");
  paintMaterial(STARTER_PAINT, 0.6);
  loadSkins().catch(error => window.longHaulLoadWarning?.("Vehicle skins could not load. Using plain paint.", error));
  await tick();
  report(1, "Vehicles ready");
}

const STARTER_PAINT = 0x4f8f8c;
const POOP_PAINT = 0xa5382a;         // plain-paint fallback if the Poopmobile photo skin fails to load
const POOP_CHANCE = 1 / 1000;        // the starter is The Poopmobile instead of the Brazos
// Free roam starts you in a random vehicle (startJourney in main.js): anything but the heavies (box truck, water truck,
// school bus, semi) and the rare ones that should stay a surprise (the Meridian is a find, the Poopmobile its own roll).
export const STARTER_POOL = Object.keys(VEHICLES).filter(t => VEHICLES[t].cls !== "heavy" && !["meridian", "poopmobile"].includes(t));
// The same journey seed always gives the same vehicle (a typed seed included)
export function freeRoamStarter(seed) {
  return STARTER_POOL[(mulberry((seed ^ 0x57a27e5) >>> 0)() * STARTER_POOL.length) | 0];
}
export const MERIDIAN_CHANCE = 1 / 500;   // a parked car is the Meridian instead (decided by its seed, same for everyone)
const MERIDIAN_PAINT = 0x0b0c0e;

// What turns up where. World spawns ask for a "sedan" (some car), a "pickup" (some working vehicle) or "heavy"; the
// spawn's seed picks the model from the pool, so every player (and every convoy member) sees the same one.
// [type, weight]
export const POOLS = {
  sedan: [["sedan", 30], ["wagon", 14], ["hatch", 16], ["fullsize", 14], ["coupe", 8], ["estate", 8]],
  pickup: [["pickup", 26], ["crewcab", 9], ["minitruck", 14], ["pickup4x4", 9], ["suv", 9], ["scout", 8], ["van", 10], ["vanwindow", 5], ["flatbed", 6], ["towtruck", 2]],
  heavy: [["boxtruck", 4], ["semi", 4], ["watertruck", 2], ["flatbed", 2], ["bus", 1]],
  // Parked at a house: anything that fits a driveway
  driveway: [["sedan", 18], ["wagon", 10], ["hatch", 9], ["fullsize", 9], ["coupe", 4], ["estate", 6], ["pickup", 12], ["minitruck", 6], ["suv", 5], ["scout", 3], ["van", 4], ["vanwindow", 3]],
  // Circling the town streets (the corners are tight: nothing longer than a short-bed pickup)
  townCar: [["sedan", 5], ["wagon", 2], ["hatch", 3]],
  townTruck: [["pickup", 4], ["minitruck", 3], ["scout", 1]],
  // Moving traffic on the highway: mostly cars and pickups, now and then a truck, a van or the bus
  traffic: [["sedan", 14], ["wagon", 6], ["hatch", 7], ["fullsize", 7], ["coupe", 3], ["estate", 3], ["taxi", 1], ["pickup", 9], ["minitruck", 5],
    ["crewcab", 3], ["suv", 4], ["scout", 2], ["van", 4], ["vanwindow", 2], ["boxtruck", 3], ["semi", 4], ["watertruck", 1], ["flatbed", 2], ["bus", 1], ["escort", 1]],
};
export function pickFrom(pool, u) {
  const list = POOLS[pool] || [[pool, 1]];
  let total = 0; for (const [, w] of list) total += w;
  let x = u * total;
  for (const [t, w] of list) { if ((x -= w) < 0) return t; }
  return list[list.length - 1][0];
}
// What a parked vehicle with this seed turns out to be: the Meridian one time in 500, otherwise a model from its pool
export function parkedType(type, seed) {
  if (!POOLS[type] || type === "traffic") return type;
  if ((type === "sedan" || type === "pickup") && mulberry((seed ^ 0x4d455249) >>> 0)() < MERIDIAN_CHANCE) return "meridian";
  return pickFrom(type, mulberry((seed ^ 0x504f4f4c) >>> 0)());
}
// Showroom condition: every part new, all fluids full, nothing missing
export function pristineVehicle(v) {
  const d = v.def, s = v.slots;
  v.paint = MERIDIAN_PAINT; v.wearLook = 0;
  for (const k of ["engine", "battery", "radiator", ...WHEEL_SLOTS]) {
    s[k] = makeComponent(k === "engine" ? d.defaultEngine : k.startsWith("wheel") ? d.wheel : k);
  }
  v.bodyCond = 100; v.fuel = d.tank; v.oil = d.oilCap; v.coolant = d.coolantCap;
  v.odometer = 41 * 1609.344;
  v.defects = [];
  return v;
}

// Deterministic state of a recoverable vehicle from its spawn seed: worn parts and 1–3 defects that the player can
// fix with parts and fluids the game provides.
export function seedVehicle(v, seed) {
  const R = mulberry(seed >>> 0), d = v.def;
  v.paint = PAINTS[(R() * PAINTS.length) | 0][1];
  if (d.paint !== undefined) v.paint = d.paint;              // liveried vehicles keep their colours
  v.wearLook = (d.kept ? 0.1 : 0.35) + (d.kept ? 0.4 : 0.65) * R();
  const s = v.slots;
  s.engine.cond = 25 + R() * 50; s.battery.cond = 35 + R() * 45; s.battery.charge = R() * 70; s.radiator.cond = 30 + R() * 55;
  for (const k of WHEEL_SLOTS) s[k].cond = 20 + R() * 55;
  v.bodyCond = 40 + R() * 45;
  v.fuel = d.tank * (0.03 + 0.2 * R()); v.oil = d.oilCap * (0.3 + 0.55 * R()); v.coolant = d.coolantCap * (0.25 + 0.65 * R());
  v.odometer = (80000 + R() * 220000) * 1000;
  const defects = [];
  const roll = (p, name, fn) => { if (R() < p) { defects.push(name); fn(); } };
  roll(0.3, "no battery", () => { s.battery = null; });
  roll(0.25, "dead battery", () => { if (s.battery) s.battery.charge = R() * 4; });
  roll(0.45, "flat tyre", () => { s[WHEEL_SLOTS[(R() * 4) | 0]].flat = true; });
  roll(0.25, "missing wheel", () => { s[WHEEL_SLOTS[(R() * 4) | 0]] = null; });
  roll(0.12, "no engine", () => { s.engine = null; });
  roll(0.35, "empty tank", () => { v.fuel = 0; });
  roll(0.3, "low oil", () => { v.oil = d.oilCap * 0.08; });
  roll(0.12, "no radiator", () => { s.radiator = null; v.coolant = 0; });
  roll(0.2, "no coolant", () => { v.coolant = 0; });
  if (!defects.length) { defects.push("dead battery"); if (s.battery) s.battery.charge = 2; }
  v.defects = defects;
  return v;
}

export class Vehicles {
  constructor({ root, getColliders } = {}) {
    this.root = root;
    this.getColliders = getColliders || null;
    this.list = [];
    this.byId = new Map();
    this.chunks = new Map();
    this._tick = 0; this._scan = true; this._focus = [];
    this._off = [
      on("chunk:load", (c) => { if (c) { this.chunks.set(c.k, c); this._scan = true; } }),
      on("chunk:unload", (c) => { if (c) this.chunks.delete(c.k); }),
    ];
    // Two headlight spots shared by whichever lit vehicle matters most (constant light count = no shader rebuilds)
    this.spots = [];
    if (root) {
      this.lightHome = new THREE.Group(); this.lightHome.name = "vehicleLights"; root.add(this.lightHome);
      for (let i = 0; i < 2; i++) {
        const s = new THREE.SpotLight(0xfff0d2, 0, 85, 0.52, 0.6, 1.5);
        s.castShadow = false;
        this.lightHome.add(s, s.target);
        this.spots.push(s);
      }
      this._litOn = null;
    }
  }

  get(id) { return this.byId.get(id) || null; }

  ensure(id) {
    const rec = ws.vehicles.get(id);
    return this.get(id) || (rec && VEHICLES[rec.type] ? this._fromRecord(rec) : null);
  }

  _add(v, visual = true) {
    v.getColliders = this.getColliders;
    if (visual && this.root && typeof document !== "undefined") {
      v.rig = buildVisual(v);
      registerTargets(v, v.rig);
    }
    if (this.root) this.root.add(v.mesh);
    v.update(0);
    this.list.push(v); this.byId.set(v.id, v);
    emit("vehicle:load", v);
    return v;
  }
  _fromRecord(rec) {
    const v = new Vehicle({ id: rec.id, type: rec.type, seed: rec.seed, paint: rec.paint, wearLook: rec.wearLook });
    v.restore(rec);
    // A pre-canyon save may contain a parked vehicle below the newly raised road.
    if (v.pos.y < ground.heightAt(v.pos.x, v.pos.z) - 0.5) v.recover();
    v._spawn = null; v.dirty = true;
    return this._add(v);
  }
  _fromSeed(spawn) {
    const type = parkedType(VEHICLES[spawn.type] || POOLS[spawn.type] ? spawn.type : "sedan", spawn.seed >>> 0);
    const v = new Vehicle({ id: spawn.id, type, seed: spawn.seed });
    if (v.def.pristine) pristineVehicle(v); else seedVehicle(v, spawn.seed);
    v.place(spawn.pos[0], spawn.pos[2], spawn.yaw || 0);
    v._spawn = { pos: [v.pos.x, v.pos.y, v.pos.z] };
    v.dirty = false;
    return this._add(v);
  }

  // Worn but usable pickup, id "starter" – one journey seed in a thousand gets The Poopmobile instead. Uses the saved
  // record when there is one.
  // type: the vehicle to start in (default the Brazos pickup; free roam passes freeRoamStarter(seed))
  spawnStarter(spawn = { x: 0, z: 0, yaw: 0 }, seed = 0, type = "pickup") {
    const old = this.get("starter");
    if (old) return old;
    const rec = ws.vehicles.get("starter");
    if (rec) return this._fromRecord(rec);
    const poop = mulberry((seed ^ 0x5eed9) >>> 0)() < POOP_CHANCE;
    if (!VEHICLES[type]) type = "pickup";
    // The Brazos keeps its teal; another vehicle wears its livery (taxi, police …) or a period colour picked by the seed
    const paint = poop ? POOP_PAINT : type === "pickup" ? STARTER_PAINT
      : VEHICLES[type].paint ?? PAINTS[(mulberry((seed ^ 0x9a1e7) >>> 0)() * PAINTS.length) | 0][1];
    const v = new Vehicle({ id: "starter", type: poop ? "poopmobile" : type, seed: poop ? 1969 : type === "pickup" ? 1978 : seed, paint, wearLook: 0.6 });
    const s = v.slots, d = v.def;
    s.engine.cond = 62; s.battery.cond = 68; s.battery.charge = 82; s.radiator.cond = 64;
    s.wheelFL.cond = 58; s.wheelFR.cond = 63; s.wheelRL.cond = 55; s.wheelRR.cond = 60;
    v.bodyCond = 70; v.fuel = d.tank * 0.5; v.oil = d.oilCap * 0.72; v.coolant = d.coolantCap * 0.85;
    v.odometer = 187345 * 1000;
    v.place(spawn.x, spawn.z, spawn.yaw || 0);
    v._spawn = null; v.dirty = true;
    return this._add(v);
  }
  // Extra (dev / debug / shops): add any vehicle. opts: { id, type, seed, x, z, yaw, pristine }
  spawn(opts) {
    const t = VEHICLES[opts.type] ? opts.type : "pickup";
    const v = new Vehicle({ id: opts.id || ws.newId("V"), type: t, seed: opts.seed || 1, paint: opts.paint ?? VEHICLES[t].paint, wearLook: opts.wearLook ?? (VEHICLES[t].kept ? 0.15 : undefined) });
    if (v.def.pristine) pristineVehicle(v);
    else if (opts.seed && !opts.pristine) seedVehicle(v, opts.seed);
    if (opts.paint !== undefined) v.paint = opts.paint;
    if (opts.wearLook !== undefined) v.wearLook = opts.wearLook;
    v.place(opts.x || 0, opts.z || 0, opts.yaw || 0);
    v._spawn = null; v.dirty = true;
    return this._add(v);
  }

  differs(v) {
    if (v.dirty || !v._spawn || v.cargo.items.length) return true;
    const s = v._spawn.pos;
    return Math.abs(v.pos.x - s[0]) + Math.abs(v.pos.z - s[2]) > 0.75;
  }
  _remove(v, save = true) {
    if (save && !v.transient && this.differs(v)) ws.vehicles.set(v.id, v.serialize());
    if (this._litOn === v) this._park();
    emit("vehicle:unload", v);
    unregisterTargets(v);
    if (v.rig) { v.rig.dispose(); v.rig = null; }
    if (v.mesh.parent) v.mesh.parent.remove(v.mesh);
    this.list.splice(this.list.indexOf(v), 1); this.byId.delete(v.id);
  }
  remove(v, save = true) { if (this.byId.get(v.id) === v) this._remove(v, save); }
  // A whole vehicle from a record (a convoy friend handed it over): added here, loaded and drawn
  spawnRecord(rec) { if (!rec || !VEHICLES[rec.type] || this.byId.has(rec.id)) return null; return this._fromRecord(rec); }

  // Load / unload around the focus points (player, driven vehicle). Cheap: the full scan runs a few times a second.
  sync(focusPoints = []) {
    this._focus = focusPoints;
    if (!this._scan && ++this._tick % 20) return;
    this._scan = false;
    const near = (x, z, R) => { for (const f of focusPoints) { const dx = f.x - x, dz = f.z - z; if (dx * dx + dz * dz < R * R) return true; } return false; };
    for (const v of [...this.list]) if (!v.pinned && !v.occupied && !near(v.pos.x, v.pos.z, UNLOAD_R)) this._remove(v, true);
    for (const c of this.chunks.values()) {
      for (const s of c.vehicleSpawns || []) {
        if (this.byId.has(s.id) || ws.vehicles.has(s.id) || !near(s.pos[0], s.pos[2], LOAD_R)) continue;
        this._fromSeed(s);
      }
    }
    for (const [id, rec] of ws.vehicles) {
      if (this.byId.has(id) || !rec || !Array.isArray(rec.pos) || !VEHICLES[rec.type] || !(rec.pinned || near(rec.pos[0], rec.pos[2], LOAD_R))) continue;
      this._fromRecord(rec);
    }
  }

  // Fixed step: full physics for the driven and moving vehicles; parked ones sleep. A vehicle that is not the
  // player's gets its own `ai` input (an NPC at the wheel) through exactly the same Vehicle.step path.
  // extra: vehicles that are collided with but not simulated here (convoy members' trucks, js/convoy.js)
  step(dt, driven, input, env, extra = null) {
    const many = extra && extra.length ? [...this.list, ...extra] : this.list.length > 1 ? this.list : null;
    for (const v of this.list) v.step(dt, v === driven ? (input || { throttle: 0, steer: 0 }) : v.ai, env, many);
  }

  // Per frame: mesh sync, door / gauge / wheel animation, headlight rig.
  // alpha: fraction of a physics step since the last one (render interpolation, see Vehicle.update)
  update(dt, env, alpha = 1) {
    let best = null, bd = Infinity;
    const f = this._focus[0];
    for (const v of this.list) {
      v.update(dt, env, null, alpha);
      if (!v.rig || !v.rig.lit) continue;
      const d = v.occupied ? -1 : f ? (v.pos.x - f.x) ** 2 + (v.pos.z - f.z) ** 2 : 0;
      if (d < bd && d < 150 * 150) { bd = d; best = v; }
    }
    if (best !== this._litOn) {
      if (best) {
        this.spots.forEach((s, i) => {
          const p = best.rig.lampPos[i];
          best.rig.root.add(s, s.target);
          s.position.set(p[0], p[1], p[2]);
          s.target.position.set(p[0] * 1.5, p[1] - 1.0, p[2] + 24);
        });
        this._litOn = best;
      } else this._park();
    }
    // A headlamp knocked out in a crash (breakage.js) throws no light (+x is the vehicle's left)
    if (this._litOn) {
      const v = this._litOn;
      this.spots.forEach((s, i) => { const p = v.rig.lampPos[i]; s.intensity = p && v.lost[p[0] > 0 ? "headL" : "headR"] ? 0 : 420; });
    }
    stepDebris(dt, f);
  }
  _park() {
    for (const s of this.spots) { this.lightHome.add(s, s.target); s.intensity = 0; s.position.set(0, -50, 0); s.target.position.set(0, -51, 1); }
    this._litOn = null;
  }

  // Nearest loaded vehicle to (x, z) within maxDist, optionally only parked ones (fuel pumps)
  nearest(x, z, maxDist = Infinity, parkedOnly = false) {
    let best = null, bd = maxDist * maxDist;
    for (const v of this.list) {
      if (parkedOnly && Math.abs(v.speed) > 0.5) continue;
      const d = (v.pos.x - x) ** 2 + (v.pos.z - z) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // Write every loaded, modified vehicle to ws.vehicles (call before saving)
  flush() { for (const v of this.list) if (!v.transient && this.differs(v)) ws.vehicles.set(v.id, v.serialize()); }

  // Drop every loaded vehicle without saving (new game / load game: call, then ws.restore(), then sync again)
  clear() { for (const v of [...this.list]) this._remove(v, false); this._scan = true; clearDebris(); }

  dispose() {
    this.clear();
    for (const off of this._off) off();
    for (const s of this.spots) { s.parent?.remove(s.target); s.parent?.remove(s); s.dispose(); }
    if (this.lightHome?.parent) this.lightHome.parent.remove(this.lightHome);
    this.spots = [];
  }
}
