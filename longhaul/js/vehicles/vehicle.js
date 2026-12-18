// Long Haul – Vehicle: rigid body on a raycast suspension, tyres, drivetrain glue, damage, persistence.
// Pure simulation (THREE math only, no DOM): the visual rig is attached by index.js, so this runs in Node.
import * as THREE from "three";
import { resolveCircle } from "../core/collide.js";
import { notify, sfx } from "../core/bus.js";
import { VEHICLES, GRAVITY, WHEEL_SLOTS, SLOTS, SLOT_LABEL } from "./defs.js";
import { ground, SURFACES, bumpNoise, mulberry } from "./ground.js";
import { COMPONENT_ITEMS, ENGINES, fitProblem, makeComponent, partNote } from "./components.js";
import { breakParts, refitParts, missingList, PART_KEYS } from "./breakage.js";
import {
  powertrainStep, conditionStep, applyImpact, beginCrank, stopEngine, warnings, batteryCharge, missingWheels,
  startProblem, driveProblem, TUNING, OVERHEAT, impactAt,
} from "./powertrain.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth01 = (t) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
const Y = new THREE.Vector3(0, 1, 0);
const DRUM_R = 0.13, FLAT_DROP = 0.07;
// Soft sand: every tyre sits in it a little deeper the longer the vehicle stays on sand (settle, up to SETTLE × wheel
// radius after SOAK seconds), and digs itself a hole when it spins (dig, up to DIG_MAX × wheel radius). Both drag at
// the tyre; a deep enough hole is more than a rear-drive truck can climb out of. Rolling freely climbs out of the rut,
// rocking between drive and reverse packs it, and Recover (dig out) clears it.
const SETTLE = 0.14, SOAK = 90, DIG_MAX = 0.55, SETTLE_DRAG = 0.6, DIG_DRAG = 1.6;
const NO_INPUT = { throttle: 0, steer: 0, handbrake: false, shiftUp: false, shiftDown: false };
const DEFAULT_ENV = { ambient: 30, wet: 0, sand: 0, wear: 1, night: false };

// Scratch (no allocation in the physics loop)
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const r = new THREE.Vector3(), mp = new THREE.Vector3(), n = new THREE.Vector3(), vp = new THREE.Vector3();
const fdir = new THREE.Vector3(), sdir = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
const force = new THREE.Vector3(), torque = new THREE.Vector3(), tire = new THREE.Vector3(), rApply = new THREE.Vector3();
const STEER_SLIP = 0.075;        // rad of extra front angle allowed at speed (about the tyres' peak slip, see ground.js)
const qInv = new THREE.Quaternion(), dq = new THREE.Quaternion(), qSteer = new THREE.Quaternion();
const m4 = new THREE.Matrix4(), pt = { x: 0, z: 0 }, hit = {};
const qc = new THREE.Quaternion(), tq = new THREE.Vector3();
const MAX_DENTS = 24, SCRAPE_EVERY = 0.07;      // dents kept per vehicle; seconds between scrape-spark bursts

export class Vehicle {
  // opts: { id, type, seed, getColliders(x, z, r) }
  constructor(opts = {}) {
    this.id = opts.id || "veh";
    this.type = opts.type || "pickup";
    this.def = VEHICLES[this.type];
    if (!this.def) throw new Error("Unknown vehicle type " + this.type);
    this.seed = opts.seed >>> 0 || 1;
    this.rand = mulberry(this.seed ^ 0x9e3779b9);
    this.getColliders = opts.getColliders || null;
    this.paint = opts.paint ?? 0x4f8f8c;
    this.wearLook = opts.wearLook ?? 0.5;    // 0 tidy .. 1 rust bucket (visual only)

    this.pos = new THREE.Vector3(0, this.def.comH, 0);
    this.quat = new THREE.Quaternion();
    // Render pose: the physics runs at a fixed step, frames don't line up with it, so the mesh and the cameras are
    // drawn between the last two steps (update(…, alpha)) instead of snapping to the latest one – no judder
    this.renderPos = this.pos.clone(); this.renderQuat = new THREE.Quaternion();
    this._prevPos = this.pos.clone(); this._prevQuat = new THREE.Quaternion(); this._hasPrev = false;
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.speed = 0;
    this.steer = 0;            // front wheel angle (rad, + = left)
    this.time = 0;
    this.mesh = new THREE.Group();
    this.mesh.name = "vehicle:" + this.id;
    this.rig = null;

    const d = this.def;
    this.slots = {
      engine: makeComponent(d.defaultEngine), battery: makeComponent("battery"), radiator: makeComponent("radiator"),
      wheelFL: makeComponent(d.wheel), wheelFR: makeComponent(d.wheel), wheelRL: makeComponent(d.wheel), wheelRR: makeComponent(d.wheel),
    };
    this.fuel = d.tank * 0.5; this.oil = d.oilCap; this.coolant = d.coolantCap; this.waterFrac = 0;
    this.temp = 30; this.bodyCond = 100; this.odometer = 0;
    this.doors = { driver: 0, passenger: 0, hood: 0, ...(d.rearDoor ? { [d.rearDoor]: 0 } : {}) };
    this.doorTarget = { driver: 0, passenger: 0, hood: 0, ...(d.rearDoor ? { [d.rearDoor]: 0 } : {}) };
    this.cargo = { zone: d.cargoZone, items: [] };
    this.occupied = false;
    this.seats = Object.fromEntries(Object.keys(d.seats).map(k => [k, null]));
    this.ai = null;                  // input object written by an NPC driver (js/pursuit); used when not player-driven
    this.pinned = false;             // never unloaded by Vehicles.sync while true; saved, so it streams back in after a reload
    this._contacts = new Map();      // breakable-collider contact episodes: key → { response, time }
    this._rolledT = 0;               // seconds spent on its side / roof
    this.impactSum = 0;              // total crash severity ever taken (monotonic, never reset: for NPC drivers)
    this.dents = [];                 // visible crash damage: [{ p: [x,y,z], n: [x,y,z] inward, r, depth }] vehicle-local, saved
    this.dentQ = [];                 // new dents / spark bursts for the visual rig to apply (models.js)
    this.dentsReset = false;         // set by repair(): the rig rebuilds the body from the undamaged shape
    this.lost = {};                  // parts knocked off in crashes (breakage.js): { bumperF: true, headL: true, … }, saved
    this.partDmg = {};               // crash damage each breakable part has collected so far, saved
    this.radLoose = false;           // radiator knocked off its mounts: leaks coolant until it is taken out and refitted
    this._scrapeT = 0;
    this.lastEnv = DEFAULT_ENV;

    // Drivetrain
    this.ign = "off"; this.crankT = 0; this._crankCool = 0;
    this.rpm = 0; this.redline = 4200; this.gear = 1; this.sel = "D"; this.gearMode = "auto"; this.shiftT = 0;
    this.throttle = 0; this.brake = 0; this.load = 0; this.slip = 0; this.engineTorque = 0;
    this.oilPressure = 0; this.charging = false; this.overheating = false;
    this.parkingBrake = false; this.lights = false; this.hornOn = false;
    this.driveRadius = d.wheelR;

    // Chassis state
    this.wheels = d.wheels.map((w, i) => ({ x: w.x, z: w.z, front: w.front, comp: d.sag[i], contact: false, spin: 0, slip: 0, surface: "asphalt", load: 0, dig: 0, sink: 0 }));
    this.sandSoak = 0; this.bogT = 0; this.bogged = false; this._rockDir = 0;
    this.grounded = 0; this.upright = 1; this.surface = "asphalt";
    this.impact = 0;                 // crash severity since the last telemetry() call
    this.asleep = false; this._still = 0; this._wasDriven = false;
    this.camMotion = { x: 0, y: 0, z: 0, roll: 0 };
    this._acc = new THREE.Vector3(); this._velPrev = new THREE.Vector3();
    this._col = []; this._colT = 0; this._colAt = new THREE.Vector3(1e9, 0, 1e9);
    this._pourT = 0;
    this.dirty = false; this.others = null;
    this._spawn = null;
  }

  // ── Small API ───────────────────────────────────────────────────────────────────────────
  say(text, level = "info", key = "veh") { if (text && ((this.occupied && !this.ai) || this._announce)) notify(text, { level, key: "veh:" + key, icon: "🚗" }); this.lastMessage = text; }
  modified() { this.dirty = true; }
  wake() { this.asleep = false; this._still = 0; }
  get engineSpec() { const e = this.slots.engine; return e ? ENGINES[e.type] : null; }
  get running() { return this.ign === "running"; }

  toggleIgnition() {
    this.modified();
    if (this.ign === "running" || this.ign === "cranking") { stopEngine(this, "off"); return this.ign; }
    beginCrank(this);
    return this.ign;
  }
  setLights(mode) {
    const on = mode === undefined ? !this.lights : !!mode && mode !== "off";
    if (on && this.ign !== "running" && batteryCharge(this) <= 0.5) { this.lights = false; this.say("The lights stay dark. The battery is dead.", "warn", "lights"); return false; }
    if (this.lights !== on) sfx("switch", { pos: this.pos });
    this.lights = on; this.modified();
    return on;
  }
  toggleParkingBrake() { sfx("parking_brake"); this.parkingBrake = !this.parkingBrake; this.wake(); this.modified(); return this.parkingBrake; }
  setGearMode(mode) {
    this.gearMode = mode === "manual" ? "manual" : "auto";
    if (this.gearMode === "manual") { if (this.sel === "R") this.gear = -1; }
    else this.sel = this.gear < 0 ? "R" : "D";
    return this.gearMode;
  }
  horn(on) { this.hornOn = !!on && (this.ign === "running" || batteryCharge(this) > 1); return this.hornOn; }

  setDoor(name, open, quiet) {
    if (!(name in this.doors)) return;
    const t = open ? 1 : 0;
    if (this.doorTarget[name] === t) return;
    this.doorTarget[name] = t; this.modified();
    if (!quiet) sfx(name === "hood" ? (t ? "hood_open" : "hood_close") : (t ? "door_open" : "door_close"), { pos: this.pos });
  }
  toggleDoor(name) { this.setDoor(name, !(this.doorTarget[name] > 0.5)); }

  // ── Components ──────────────────────────────────────────────────────────────────────────
  canInstall(slot, item) { return this.slots[slot] ? "Something is already fitted there" : fitProblem(this.type, slot, item); }
  install(slot, item) {
    const why = this.canInstall(slot, item);
    if (why) return why;
    this.slots[slot] = item;
    if (slot === "engine") { this.rpm = 0; }
    if (slot === "radiator") this.radLoose = false;           // refitted: back on its mounts
    this.wake(); this.modified(); this.rig?.slotsChanged();
    return null;
  }
  remove(slot) {
    const item = this.slots[slot];
    if (!item) return null;
    this.slots[slot] = null;
    if (slot === "engine" || slot === "battery") { if (this.ign !== "off" && (slot === "engine" || this.ign !== "running")) stopEngine(this, "off"); }
    if (slot === "radiator") { this.coolant = 0; this.radLoose = false; }
    this.wake(); this.modified(); this.rig?.slotsChanged();
    return item;
  }
  // Add up to `litres` of a fluid ("fuel" | "oil" | "coolant" | "water"); returns the litres actually taken.
  addFluid(fluid, litres) {
    const d = this.def;
    let took = 0;
    if (fluid === "fuel") { took = clamp(litres, 0, d.tank - this.fuel); this.fuel += took; }
    else if (fluid === "oil") { took = clamp(litres, 0, d.oilCap - this.oil); this.oil += took; }
    else if (fluid === "coolant" || fluid === "water") {
      if (!this.slots.radiator) return 0;
      took = clamp(litres, 0, d.coolantCap - this.coolant);
      const water = this.waterFrac * this.coolant + (fluid === "water" ? took : 0);
      this.coolant += took;
      this.waterFrac = this.coolant > 0 ? water / this.coolant : 0;
    }
    if (took > 0) this.modified();
    return took;
  }
  // Repair kit: restores body and engine condition
  repair(amount = 40, what = "both") {
    if (what !== "engine") {
      // Dents shrink by the share of the missing body condition this repair restores
      const f = clamp(amount / Math.max(1, 100 - this.bodyCond), 0, 1);
      if (this.dents.length && f > 0) {
        this.dents = this.dents.map((dn) => ({ ...dn, depth: dn.depth * (1 - f) })).filter((dn) => dn.depth > 0.008);
        this.dentsReset = true;
      }
      this.bodyCond = Math.min(100, this.bodyCond + amount);
      refitParts(this);                                       // knocked-off bumpers, lamps and mirrors go back on
    }
    const e = this.slots.engine;
    if (e && what !== "body") e.cond = Math.min(100, e.cond + amount);
    this.modified();
  }

  // ── Placement ───────────────────────────────────────────────────────────────────────────
  // Rest the vehicle on the terrain at (x, z) facing yaw, tilted to match the ground under the wheels.
  place(x, z, yaw = 0) {
    const d = this.def, s = Math.sin(yaw), c = Math.cos(yaw);
    const h = (lx, lz) => ground.heightAt(x + lx * c + lz * s, z - lx * s + lz * c);
    const t = d.track / 2;
    const hf = (h(t, d.axleF) + h(-t, d.axleF)) / 2, hr = (h(t, d.axleR) + h(-t, d.axleR)) / 2;
    const hl = (h(t, d.axleF) + h(t, d.axleR)) / 2, hrt = (h(-t, d.axleF) + h(-t, d.axleR)) / 2;
    const pitch = (hf - hr) / d.wheelbase, roll = (hl - hrt) / d.track;
    // Basis: forward rises with pitch, left rises with roll
    v1.set(s, pitch, c).normalize();                 // forward
    v2.set(c, roll, -s).normalize();                 // left
    v3.crossVectors(v1, v2).normalize();             // up = fwd × left
    v2.crossVectors(v3, v1).normalize();
    m4.makeBasis(v2, v3, v1);
    this.quat.setFromRotationMatrix(m4).normalize();
    const h0 = hr + pitch * (0 - d.axleR);
    this.pos.set(x, h0 + d.comH * v3.y + 0.01, z);
    this._hasPrev = false;
    this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.steer = 0; this.speed = 0;
    for (let i = 0; i < 4; i++) { const w = this.wheels[i]; w.comp = d.sag[i]; w.dig = 0; w.sink = 0; }
    this.sandSoak = 0; this.bogT = 0; this.bogged = false;
    this.wake();
    return this;
  }
  // Put the vehicle on the road at (or near) z, in the right-hand lane, pointing down the road
  placeOnRoad(z) {
    const dir = ground.roadDir(z);
    return this.place(ground.roadX(z) - dir.z * 2, z + dir.x * 2, Math.atan2(dir.x, dir.z));
  }
  // Un-stick: set the vehicle back on its wheels where it is
  recover() {
    fwd.set(0, 0, 1).applyQuaternion(this.quat);
    let yaw = Math.atan2(fwd.x, fwd.z);
    if (!isFinite(yaw)) yaw = 0;
    if (!isFinite(this.pos.x) || !isFinite(this.pos.z)) { const s = this._spawn; this.pos.set(s ? s.pos[0] : 0, 0, s ? s.pos[2] : 0); }
    this.place(this.pos.x, this.pos.z, yaw);
    this.pos.y += 0.15;
    return this;
  }

  // ── Queries ─────────────────────────────────────────────────────────────────────────────
  seatFree(name) { return this.seats[name] === null; }
  seatOf(who) { return who ? Object.keys(this.seats).find(k => this.seats[k] === who) || null : null; }
  claimSeat(name, who) {
    if (!who || !(name in this.def.seats)) return false;
    if (this.seats[name] === who) return true;
    if (!this.seatFree(name) || this.seatOf(who)) return false;
    this.seats[name] = who;
    if (name === "driver") this.occupied = true;
    this.modified(); return true;
  }
  releaseSeat(name) {
    if (!(name in this.def.seats)) return;
    this.seats[name] = null;
    if (name === "driver") this.occupied = false;
    this.modified();
  }
  seatPos(name, out = new THREE.Vector3()) {
    const p = this.def.seats[name].pos;
    return this.localToWorld(...p, out);
  }
  doorSpot(name) {
    const p = this.def.seats[name].pos;
    const pos = this.localToWorld(Math.sign(p[0]) * (this.def.halfW + 0.85), 0, p[2]);
    return { x: pos.x, z: pos.z };
  }
  // Physical inability to drive (null = it can). Uses the same condition model as the player's warnings.
  disabledReason() {
    const e = this.slots.engine;
    if (!e || e.cond <= 0) return "engine";
    let flat = 0;
    for (const k of WHEEL_SLOTS) { const w = this.slots[k]; if (!w) return "wheels"; if (w.flat) flat++; }
    if (flat >= 2) return "wheels";
    if (this._rolledT > 2) return "rolled";
    if (this.fuel <= 0.02) return "fuel";
    if (this.ign !== "running" && this.ign !== "cranking" && batteryCharge(this) < 8) return "battery";
    return null;
  }
  seatEye(out = new THREE.Vector3()) {
    const e = this.def.seatEye;
    return out.set(e[0], e[1], e[2]).applyQuaternion(this.quat).add(this.pos);
  }
  // The driver's eye on the drawn (interpolated) body – for the cab camera, so it moves with the mesh
  renderEye(out = new THREE.Vector3()) {
    const e = this.def.seatEye;
    return out.set(e[0], e[1], e[2]).applyQuaternion(this.renderQuat).add(this.renderPos);
  }
  localToWorld(lx, ly, lz, out = new THREE.Vector3()) { return out.set(lx, ly, lz).applyQuaternion(this.quat).add(this.pos); }
  exitSpots() {
    return this.def.exits.map(([x, z]) => { v1.set(x, 0, z).applyQuaternion(this.quat); return { x: this.pos.x + v1.x, z: this.pos.z + v1.z }; });
  }
  get yaw() { v1.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(v1.x, v1.z); }
  colliders() {
    const d = this.def, b = d.body, yaw = this.yaw, s = Math.sin(yaw), c = Math.cos(yaw);
    const base = this.pos.y - d.comH;
    const box = (z0, z1, top) => {
      const zc = (z0 + z1) / 2;
      return { kind: "box", x: this.pos.x + s * zc, z: this.pos.z + c * zc, hx: d.halfW, hz: (z1 - z0) / 2, yaw, y0: base + 0.15, y1: base + top, vehicle: this };
    };
    return d.colBoxes.map(([z0, z1, top]) => box(z0, z1, top));
  }
  inspect() {
    const d = this.def, out = [];
    for (const slot of SLOTS) {
      const item = this.slots[slot];
      const loose = slot === "radiator" && item && this.radLoose ? "knocked off its mounts and leaking: take it out and refit it" : null;
      out.push({ slot, label: SLOT_LABEL[slot], item, cond: item ? Math.round(item.cond ?? 100) : 0, note: item ? `${COMPONENT_ITEMS[item.type].name}: ${loose || partNote(item)}` : "missing" });
    }
    const gone = missingList(this);
    out.push({ slot: "body", label: "Body", item: null, cond: Math.round(this.bodyCond), note: (this.bodyCond < 35 ? "leaking fuel" : this.bodyCond < 70 ? "dented" : "straight") + (gone ? ` · missing ${gone}` : "") });
    out.push({ slot: "fuel", label: "Fuel", item: null, cond: Math.round((this.fuel / d.tank) * 100), note: `${this.fuel.toFixed(1)} / ${d.tank} L` });
    out.push({ slot: "oil", label: "Engine oil", item: null, cond: Math.round((this.oil / d.oilCap) * 100), note: `${this.oil.toFixed(1)} / ${d.oilCap} L` });
    out.push({ slot: "coolant", label: "Coolant", item: null, cond: Math.round((this.coolant / d.coolantCap) * 100), note: `${this.coolant.toFixed(1)} / ${d.coolantCap} L${this.waterFrac > 0.4 ? " (mostly water)" : ""}` });
    return out;
  }
  gearLabel() {
    if (this.ign !== "running" && this.gearMode === "auto") return this.parkingBrake || !this.occupied ? "P" : "N";
    if (this.gearMode === "auto") return this.parkingBrake && Math.abs(this.speed) < 0.3 && this.throttle < 0.02 ? "P" : this.sel;
    return this.gear < 0 ? "R" : this.gear === 0 ? "N" : String(this.gear);
  }
  drivable() { return !startProblem(this) && !driveProblem(this); }
  telemetry(consumeImpact = true) {
    const d = this.def, s = this.slots;
    const impact = this.impact; if (consumeImpact) this.impact = 0;
    return {
      speed: this.speed, rpm: this.rpm, redline: this.redline, cyl: this.engineSpec?.cyl, diesel: !!this.engineSpec?.diesel,
      engineType: s.engine ? s.engine.type : null, idle: this.engineSpec?.idle ?? 700, shiftT: this.shiftT,
      hoodOpen: this.doors.hood > 0.25, doorOpen: Math.max(this.doors.driver || 0, this.doors.passenger || 0), crankT: this.crankT,
      gear: this.gearLabel(), gearMode: this.gearMode, ignition: this.ign,
      throttle: this.throttle, brake: this.brake, load: this.load, slip: this.slip, surface: this.surface, grounded: this.grounded,
      bogged: this.bogged, sink: Math.max(...this.wheels.map((w) => w.sink)),
      fuel: this.fuel, tank: d.tank, temp: this.temp, overheating: this.temp > OVERHEAT,
      oil: this.oil, oilCap: d.oilCap, oilPressure: this.oilPressure, coolant: this.coolant, coolantCap: d.coolantCap,
      battery: batteryCharge(this), charging: this.charging,
      engineCond: s.engine ? s.engine.cond : 0, bodyCond: this.bodyCond,
      tyres: WHEEL_SLOTS.map((k) => ({ cond: s[k] ? s[k].cond : 0, flat: !!(s[k] && s[k].flat), missing: !s[k] })),
      parkingBrake: this.parkingBrake, lights: this.lights, horn: this.hornOn, odometer: this.odometer,
      warnings: warnings(this), impact, upright: this.upright, steer: this.steer,
    };
  }

  // ── Fixed step ──────────────────────────────────────────────────────────────────────────
  // input = null → parked (brakes held). env see ARCHITECTURE §5.
  step(dt, input, env = DEFAULT_ENV, others = null) {
    this._prevPos.copy(this.pos); this._prevQuat.copy(this.quat); this._hasPrev = true;
    const previousGear = this.gear;
    const driven = !!input;
    if (driven !== this._wasDriven) { this._wasDriven = driven; this.wake(); }
    this.time += dt;
    this.lastEnv = env;
    if (this.upright < 0.35) this._rolledT += dt; else this._rolledT = 0;
    if (this.asleep && !driven) {
      if (this.ign !== "off") {
        if (!this.occupied && this.ign === "on") this.ign = "off";
        powertrainStep(this, dt, 0, env); conditionStep(this, dt, env, 0);
      } else if (this.temp > (env.ambient ?? 30) + 0.5 || this.lights) conditionStep(this, dt, env, 0);
      return;
    }
    const d = this.def, inp = input || NO_INPUT;
    up.copy(Y).applyQuaternion(this.quat);
    fwd.set(0, 0, 1).applyQuaternion(this.quat);
    this.speed = this.vel.dot(fwd);
    this.upright = up.y;
    const speed = this.speed, speedAbs = Math.abs(speed);

    // ── Controls ──
    // Speed-sensitive lock: no more front angle than the tyres can turn into cornering force (latG), and heavy
    // steering boxes (trucks, buses) wind on more slowly
    // The tyres need a few degrees of slip on top of the path's own angle to reach their grip: allow it, or the car
    // runs wide before it ever uses what the tyres have
    const maxSteer = Math.min(d.steerLock, Math.atan((d.wheelbase * GRAVITY * d.latG) / Math.max(1, speed * speed)) + STEER_SLIP);
    const target = clamp(inp.steer, -1, 1) * maxSteer;
    const rate = (Math.abs(target) < Math.abs(this.steer) ? 3.4 : 2.2) * d.steerRate * dt;
    this.steer += clamp(target - this.steer, -rate, rate);

    let gas = 0, brake = 0;
    const thr = clamp(inp.throttle || 0, -1, 1);
    if (driven) {
      if (this.gearMode === "auto") {
        if (thr > 0) { if (this.sel === "R" && speed < -0.5) brake = thr; else { this.sel = "D"; gas = thr; } }
        else if (thr < 0) { if (speed > 0.5) brake = -thr; else { this.sel = "R"; gas = -thr; } }
        else if (speedAbs < 0.6) brake = 1;
      } else {
        if (inp.shiftUp) { if (this.gear < d.gears.length && !(this.gear < 0 && speed < -1.5)) { this.gear++; this.shiftT = 0.25; } }
        if (inp.shiftDown) { if (this.gear > 0 || (this.gear === 0 && speed < 1.5)) { this.gear--; this.shiftT = 0.25; } }
        if (thr > 0) gas = thr; else if (thr < 0) brake = -thr;
        else if (speedAbs < 0.4 && this.gear === 0) brake = 0.3;
      }
      // Forgiving restart: pressing the throttle with a stopped engine turns the key
      if (TUNING.autoStart && gas > 0 && this.ign !== "running" && this.ign !== "cranking" && this._crankCool <= 0) beginCrank(this);
    } else {
      brake = 1;
      if (!this.occupied && this.ign === "on") this.ign = "off";
    }
    // A front door left open swings itself shut once the vehicle is moving
    if (driven && speedAbs > 1.6) for (const dn of ["driver", "passenger"]) if (this.doorTarget[dn] > 0.5) this.setDoor(dn, false);
    this.throttle += clamp(gas - this.throttle, -8 * dt, 5 * dt);
    this.brake += clamp(brake - this.brake, -10 * dt, 8 * dt);
    const hand = !!inp.handbrake || this.parkingBrake || !driven;

    const drive = powertrainStep(this, dt, this.throttle, env);
    if (this.gear !== previousGear && this.occupied) sfx("gear_shift", { pos: this.pos, manual: this.gearMode === "manual", to: this.gear });

    // ── Forces ──
    force.set(0, -GRAVITY * d.mass, 0);
    torque.set(0, 0, 0);
    const mq = d.mass / 4;
    const wasGrounded = this.grounded, vyBefore = this.vel.y;
    this.grounded = 0;
    const wet = env.wet || 0;
    const brakeTotal = d.brakeG * d.mass * GRAVITY * this.brake;
    let slipMax = 0, drivenContacts = 0;
    for (let wi = 0; wi < 4; wi++) if (d.wheels[wi].driven && this.wheels[wi].contact) drivenContacts++;
    const hubY = d.wheelR - d.comH;
    // Rocking a bogged vehicle (drive, then reverse, then drive…) packs the sand at the ends of the ruts
    const driveDir = Math.sign(drive);
    if (driveDir && this._rockDir && driveDir !== this._rockDir) for (const w of this.wheels) if (w.dig > 0.08 * d.wheelR) w.dig *= 0.65;
    if (driveDir) this._rockDir = driveDir;
    const settle = SETTLE * d.wheelR * smooth01(this.sandSoak / SOAK);
    let sandWheels = 0;

    for (let wi = 0; wi < 4; wi++) {
      const w = this.wheels[wi], item = this.slots[WHEEL_SLOTS[wi]], driv = d.wheels[wi].driven;
      const cr = !item ? DRUM_R : item.flat ? d.wheelR - FLAT_DROP : d.wheelR;   // contact radius
      r.set(w.x, hubY - d.sag[wi], w.z).applyQuaternion(this.quat);              // hub at full droop
      mp.copy(this.pos).add(r);
      const surf = ground.surfaceAt(mp.x, mp.z), S = SURFACES[surf] || SURFACES.asphalt, sand = surf === "sand";
      let gh = ground.heightAt(mp.x, mp.z);
      if (S.rough) gh += S.rough * bumpNoise(mp.x * 1.4, mp.z * 1.4);
      w.sink = sand ? settle + w.dig : 0;
      gh -= w.sink;                                       // the tyre sits down in soft sand
      let comp = cr - (mp.y - gh);
      const compPrev = w.comp;
      w.contact = comp > 0 && up.y > 0.2;
      v1.copy(this.angVel).cross(r);
      vp.copy(this.vel).add(v1);
      if (!w.contact) {
        w.comp = Math.max(0, w.comp - 2.5 * dt);
        w.spin += ((driv ? speed * (1 + this.slip) : speed) / d.wheelR) * dt; w.slip = 0; w.load = 0;
        continue;
      }
      this.grounded++;
      w.surface = surf;
      ground.normalAt(mp.x, mp.z, n);
      // Spring + damper, progressive bump stop
      let N = d.spring[wi] * comp - d.damper[wi] * vp.dot(n);
      if (comp > d.susp.travel) N += d.spring[wi] * 5 * (comp - d.susp.travel);
      // Anti-roll bar couples the two wheels of an axle
      const other = this.wheels[wi ^ 1];
      N += d.susp.arb * (w.front ? 1 : 0.45) * (clamp(comp, 0, d.susp.travel) - clamp(other.comp, 0, d.susp.travel));
      N = clamp(N, 0, d.mass * GRAVITY * 2.5);
      w.comp = clamp(comp, 0, d.susp.travel + 0.04);
      w.load = N;
      v2.copy(n).multiplyScalar(N);
      force.add(v2);
      torque.add(v3.copy(r).cross(v2));

      // Tyre frame on the ground plane
      fdir.copy(fwd);
      if (w.front) fdir.applyQuaternion(qSteer.setFromAxisAngle(up, this.steer));
      fdir.addScaledVector(n, -fdir.dot(n)).normalize();
      sdir.copy(n).cross(fdir).normalize();
      const vf = vp.dot(fdir), vs = vp.dot(sdir), vfa = Math.abs(vf);

      // Tyre: tread wear, compound (grip), off-road pattern on loose ground (loose), carcass stiffness (peak slip angle)
      const tdef = item && COMPONENT_ITEMS[item.type], loose = surf === "dirt" || surf === "gravel" || surf === "sand" || surf === "water";
      const tyre = !item ? 0.42 : item.flat ? 0.5 : (0.7 + 0.3 * Math.min(1, item.cond / 60)) * (tdef.grip || 1) * (loose ? tdef.loose || 1 : 1);
      const peak = S.peak * (tdef?.peak || 1);
      const Nstat = d.cornerMass[wi] * GRAVITY;
      let mu = S.mu * tyre * (1 - S.wet * wet) * clamp(1.08 - 0.08 * (N / Nstat), 0.82, 1.08);
      const roll = (!item ? 0.5 : S.roll + (item.flat ? 0.13 : 0) + (env.sand ? 0.004 * env.sand : 0))
        + (sand ? (SETTLE_DRAG * settle + DIG_DRAG * w.dig) / d.wheelR : 0);
      const maxF = mu * N;

      // Lateral: slip-angle curve at speed, static hold (with gravity compensation) at a crawl
      const alpha = Math.abs(Math.atan2(vs, vfa + 0.6));
      const low = clamp(1 - (vfa - 1.5) / 2.5, 0, 1);
      let curve = Math.min(1, alpha / peak + low);
      if (alpha > peak) curve *= 1 - 0.14 * Math.min(1, (alpha - peak) / 0.5);
      const latNeed = mq * (-(vs / dt) * 0.5 + GRAVITY * sdir.y);
      let lat = clamp(latNeed, -maxF * curve, maxF * curve);

      // Longitudinal: drive + passive (brake, rolling resistance) that can only oppose motion
      let lon = 0, B = roll * N;
      if (driv && drive && drivenContacts) lon = drive / drivenContacts;
      B += brakeTotal * (w.front ? d.brakeBias : 1 - d.brakeBias) / 2;
      if (hand && !w.front) B += d.mass * GRAVITY * 0.45;
      if (!item) B += maxF;
      const holdNeed = mq * (-(vf / dt) + GRAVITY * fdir.y) - lon;
      const demand = Math.abs(lon);
      lon += clamp(holdNeed, -B, B);

      const tot = Math.hypot(lat, lon);
      if (tot > maxF && tot > 0) { lat *= maxF / tot; lon *= maxF / tot; }
      w.slip = clamp(Math.max((demand - maxF) / (maxF + 1), (alpha - peak * 1.3) / 0.35 * Math.min(1, vfa / 4), (B > maxF && vfa > 2) ? 1 : 0), 0, 1);
      if (w.slip > slipMax) slipMax = w.slip;
      // Soft sand: a spinning tyre digs down (driven ones far faster, off-road tread less), one that rolls without
      // spinning climbs out of its rut; off the sand the hole is left behind
      if (sand) {
        sandWheels++;
        let rate = (driv ? 0.07 : 0.015) * w.slip * d.wheelR / (tdef?.loose || 1);
        if (vfa > 0.2 && w.slip < 0.2) rate -= 0.06 * d.wheelR;
        w.dig = clamp(w.dig + rate * dt, 0, DIG_MAX * d.wheelR);
      } else w.dig = Math.max(0, w.dig - 0.5 * dt);

      tire.copy(fdir).multiplyScalar(lon).addScaledVector(sdir, lat);
      force.add(tire);
      // Apply tyre forces part-way up towards the centre of mass (anti-dive / anti-roll geometry)
      rApply.copy(r).addScaledVector(n, -cr);
      rApply.addScaledVector(up, -rApply.dot(up) * (1 - d.susp.lever));
      torque.add(v3.copy(rApply).cross(tire));

      const locked = B > maxF && this.brake > 0.9 || (hand && !w.front && (inp.handbrake || this.parkingBrake));
      w.spin += (locked ? 0 : (vf / d.wheelR) * (1 + (driv && demand > maxF ? Math.sign(drive) * Math.sign(vf || 1) * 0.8 * w.slip + (vfa < 2 ? w.slip * 6 / Math.max(vfa, 0.5) : 0) : 0))) * dt;
    }
    this.slip += (slipMax - this.slip) * Math.min(1, dt * 10);
    // Time on sand settles the whole vehicle in; firm ground lets it ride back up
    this.sandSoak = sandWheels >= 2 ? Math.min(SOAK, this.sandSoak + dt * (speedAbs < 8 ? 1 : 0.5)) : Math.max(0, this.sandSoak - 4 * dt);
    { // Bogged: on sand, dug in, trying to go and going nowhere
      let dig = 0, n = 0;
      for (let wi = 0; wi < 4; wi++) if (d.wheels[wi].driven) { dig += this.wheels[wi].dig; n++; }
      const stuck = sandWheels >= 2 && n && dig / n > 0.18 * d.wheelR && speedAbs < 0.6 && Math.abs(this.throttle) > 0.3;
      this.bogT = stuck ? this.bogT + dt : Math.max(0, this.bogT - dt * 0.5);
      const was = this.bogged;
      this.bogged = this.bogT > 1.5;
      if (this.bogged && !was) this.say("You're bogged in the sand. Ease off the throttle and rock it between drive and reverse, or dig it out.", "warn", "sand");
    }
    if (this.grounded) this.surface = this.wheels[this.wheels[2].contact ? 2 : this.wheels[0].contact ? 0 : this.wheels[1].contact ? 1 : 3].surface;

    // Hull contact (belly, on its side / roof)
    let hullHits = 0;
    for (const h of d.hull) {
      r.set(h[0], h[1], h[2]).applyQuaternion(this.quat);
      mp.copy(this.pos).add(r);
      const pen = ground.heightAt(mp.x, mp.z) - mp.y;
      if (pen <= 0) continue;
      hullHits++;
      v1.copy(this.angVel).cross(r);
      vp.copy(this.vel).add(v1);
      if (vp.y < -4) {
        const sev = (-vp.y - 4) * 3 * dt * 60; this.impact += sev; this.impactSum += sev; applyImpact(this, sev, false);
        // Landing on the roof or a side crushes it: the ground pushes the skin in (world up, in the vehicle's frame)
        if (h !== d.hull[0] && h !== d.hull[1] && h !== d.hull[2] && h !== d.hull[3]) {
          v1.copy(Y).applyQuaternion(qc.copy(this.quat).invert());
          this.addDent(h[0], h[1], h[2], v1.x, v1.y, v1.z, sev * 2.5);
        }
      }
      const fN = Math.max(0, d.mass * 55 * Math.min(pen, 0.5) - d.mass * 4.5 * Math.min(0, vp.y));
      const fr = Math.min(d.mass * 1.1, (0.7 * fN) / (Math.hypot(vp.x, vp.z) + 0.3));
      v2.set(-vp.x * fr, fN, -vp.z * fr);
      force.add(v2);
      torque.add(v3.copy(r).cross(v2));
    }

    // Air drag
    force.addScaledVector(this.vel, -d.cdA * this.vel.length());

    // ── Integrate ──
    this.vel.addScaledVector(force, dt / d.mass);
    qInv.copy(this.quat).invert();
    v1.copy(torque).applyQuaternion(qInv);
    v2.copy(this.angVel).applyQuaternion(qInv);
    v2.x += (v1.x / d.inertia[0]) * dt;
    v2.y += (v1.y / d.inertia[1]) * dt;
    v2.z += (v1.z / d.inertia[2]) * dt;
    v2.x *= 1 - 0.9 * dt; v2.y *= 1 - 0.35 * dt; v2.z *= 1 - 0.9 * dt;
    this.angVel.copy(v2.applyQuaternion(this.quat));
    const wl = this.angVel.length(); if (wl > 12) this.angVel.multiplyScalar(12 / wl);
    const vl = this.vel.length(); if (vl > 90) this.vel.multiplyScalar(90 / vl);

    this.pos.addScaledVector(this.vel, dt);
    dq.set(this.angVel.x * dt * 0.5, this.angVel.y * dt * 0.5, this.angVel.z * dt * 0.5, 0).multiply(this.quat);
    this.quat.set(this.quat.x + dq.x, this.quat.y + dq.y, this.quat.z + dq.z, this.quat.w + dq.w).normalize();

    if (!isFinite(this.pos.x + this.pos.y + this.pos.z + this.quat.w + this.vel.x + this.angVel.x)) {
      this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.quat.identity(); this.recover();
    }
    // Never fall through the world
    const floor = ground.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y < floor + 0.1) { this.pos.y = floor + 0.1; if (this.vel.y < 0) this.vel.y = 0; }

    // Hard landing
    if (wasGrounded < 2 && this.grounded >= 2 && vyBefore < -6) { const sev = (-vyBefore - 6) * 4; this.impact += sev; this.impactSum += sev; applyImpact(this, sev, false); }

    // ── Obstacles and other vehicles ──
    this._collide(dt, others);

    // ── Bookkeeping ──
    const sp = this.vel.length(), dist = sp * dt;
    this.odometer += dist;
    if (dist > 0.0005 && driven) this.dirty = true;
    conditionStep(this, dt, env, this.grounded ? dist : 0);

    // Cabin motion: low-passed body acceleration + engine shake
    v1.copy(this.vel).sub(this._velPrev).multiplyScalar(1 / dt);
    this._velPrev.copy(this.vel);
    this._acc.lerp(v1, Math.min(1, dt * 7));
    v2.copy(this._acc).applyQuaternion(qInv);
    const cm = this.camMotion;
    let shake = 0;
    if (this.ign === "running") shake = (0.0009 + 0.0016 * (this.engineSpec.idle / Math.max(this.rpm, 300))) * (1 + (100 - this.slots.engine.cond) / 60);
    else if (this.ign === "cranking") shake = 0.004;
    const ph = this.time * Math.min(38, Math.max(8, this.rpm / 60)) * 6.283;
    cm.x = clamp(-v2.x * 0.0035, -0.04, 0.04) + shake * 0.6 * Math.sin(ph * 0.5);
    cm.y = clamp(-v2.y * 0.004, -0.05, 0.05) + shake * Math.sin(ph);
    cm.z = clamp(-v2.z * 0.005, -0.06, 0.06);
    cm.roll = clamp(v2.x * 0.0022, -0.03, 0.03);

    // Sleep when parked and still
    if (!driven) {
      if (sp < 0.06 && this.angVel.lengthSq() < 0.003 && (this.grounded >= 3 || hullHits >= 2 || this.grounded + hullHits >= 3)) {
        this._still += dt;
        if (this._still > 1.2) { this.asleep = true; this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.speed = 0; this.slip = 0; cm.x = cm.y = cm.z = cm.roll = 0; }
      } else this._still = 0;
    }
  }

  _collide(dt, others) {
    const d = this.def;
    // Refresh the nearby static collider list now and then
    this._colT -= dt;
    if (this.getColliders && (this._colT <= 0 || Math.abs(this.pos.x - this._colAt.x) + Math.abs(this.pos.z - this._colAt.z) > 4)) {
      this._col = [...(this.getColliders(this.pos.x, this.pos.z, 16) || [])];
      this._colT = 0.35; this._colAt.copy(this.pos);
    }
    let list = this._col;
    if (others) {
      for (const o of others) {
        if (o === this || Math.abs(o.pos.x - this.pos.x) + Math.abs(o.pos.z - this.pos.z) > 12) continue;
        if (list === this._col) list = this._col.slice();
        list.push(...o.colliders());
      }
    }
    for (const [key, entry] of this._contacts) if (this.time - entry.time > 0.4) this._contacts.delete(key);
    fwd.set(0, 0, 1).applyQuaternion(this.quat);
    const R = d.halfW, base = this.pos.y - d.comH;
    const y0 = base + 0.3, y1 = base + d.height;
    // Circles of the body's half width down its length (more of them on long vehicles so nothing slips between)
    const nC = Math.max(3, Math.ceil((d.zFront - d.zRear - 2 * R) / (1.4 * R)) + 1), zs = this._zs || (this._zs = Array.from({ length: nC }, (_, k) => d.zFront - R - (k / (nC - 1)) * (d.zFront - d.zRear - 2 * R)));
    for (let ci = 0; ci < zs.length; ci++) {
      const cz = zs[ci];
      pt.x = this.pos.x + fwd.x * cz; pt.z = this.pos.z + fwd.z * cz;
      const px = pt.x, pz = pt.z;
      const c = resolveCircle(pt, R, list, y0, y1, hit);
      if (!c) continue;
      const nx = c.nx, nz = c.nz;
      const rx = fwd.x * cz - nx * R, rz = fwd.z * cz - nz * R;          // contact point relative to the centre of mass
      const vpx = this.vel.x + this.angVel.y * rz, vpz = this.vel.z - this.angVel.y * rx;
      const ov = c.collider.vehicle;
      let ox = 0, oz = 0;
      if (ov) {
        ox = this.pos.x + rx - ov.pos.x; oz = this.pos.z + rz - ov.pos.z;   // same point relative to the other vehicle
        ov.wake();
      }
      let vn = vpx * nx + vpz * nz;
      if (ov) vn -= (ov.vel.x + ov.angVel.y * oz) * nx + (ov.vel.z - ov.angVel.y * ox) * nz;
      // Breakable obstacles: hit() is called once per contact episode (an episode ends 0.4 s after the last touch)
      // and its 0..1 answer scales the impulse and the damage. The owner may clear `solid` inside the call.
      let response = 1, first = true;
      const collider = c.collider;
      if (collider.hit) {
        const key = collider.id ?? collider, previous = this._contacts.get(key);
        if (previous) { response = previous.response; first = false; previous.time = this.time; }
        else if (vn < 0) {
          const f = collider.hit(this, -vn);
          response = clamp(typeof f === "number" && isFinite(f) ? f : 1, 0, 1);
          this._contacts.set(key, { response, time: this.time });
        }
      }
      if (collider.solid !== false) { this.pos.x += pt.x - px; this.pos.z += pt.z - pz; }
      if (vn >= 0 || !response) continue;
      const rxn = rz * nx - rx * nz, oxn = oz * nx - ox * nz;
      const invM = 1 / d.mass + (rxn * rxn) / d.inertia[1] + (ov ? 1 / ov.def.mass + (oxn * oxn) / ov.def.inertia[1] : 0);
      const J = (-1.12 * vn) * response / invM;
      this.vel.x += (nx * J) / d.mass; this.vel.z += (nz * J) / d.mass;
      this.angVel.y += (rxn * J) / d.inertia[1];
      if (ov) {
        ov.vel.x -= (nx * J) / ov.def.mass; ov.vel.z -= (nz * J) / ov.def.mass;
        ov.angVel.y -= (oxn * J) / ov.def.inertia[1];
      }
      // Scraping: friction along the contact, capped by the normal impulse (sliding along a wall bleeds speed)
      const tx = -nz, tz = nx;
      let vt = vpx * tx + vpz * tz;
      if (ov) vt -= (ov.vel.x + ov.angVel.y * oz) * tx + (ov.vel.z - ov.angVel.y * ox) * tz;
      const rxt = rz * tx - rx * tz, oxt = oz * tx - ox * tz;
      const invMt = 1 / d.mass + (rxt * rxt) / d.inertia[1] + (ov ? 1 / ov.def.mass + (oxt * oxt) / ov.def.inertia[1] : 0);
      const Jt = clamp(-vt / invMt, -0.4 * J, 0.4 * J);
      this.vel.x += (tx * Jt) / d.mass; this.vel.z += (tz * Jt) / d.mass; this.angVel.y += (rxt * Jt) / d.inertia[1];
      if (ov) { ov.vel.x -= (tx * Jt) / ov.def.mass; ov.vel.z -= (tz * Jt) / ov.def.mass; ov.angVel.y -= (oxt * Jt) / ov.def.inertia[1]; }
      // Where on the body the blow lands: the overlap of the two height ranges, kept on the panels
      const clo = Math.max(y0, collider.y0 ?? -1e9), chi = Math.min(y1, collider.y1 ?? 1e9);
      const cy = clamp(chi > clo ? (clo + chi) / 2 : (y0 + y1) / 2, base + d.body.rockerY + 0.1, base + d.body.creaseY + 0.06);
      // Pitch and roll: the impulse acts at that height, not through the centre of mass (yaw is handled above)
      const hy = cy - this.pos.y;
      qc.copy(this.quat).invert();
      tq.set(hy * nz * J, 0, -hy * nx * J).applyQuaternion(qc);
      tq.set(tq.x / d.inertia[0], 0, tq.z / d.inertia[2]);
      const tl = tq.length(); if (tl > 2.5) tq.multiplyScalar(2.5 / tl);
      this.angVel.add(tq.applyQuaternion(this.quat));
      // Contact point and inward normal in this vehicle's frame (+x left, +z forward)
      const lx = rx * fwd.z - rz * fwd.x, lz = rx * fwd.x + rz * fwd.z, nlx = nx * fwd.z - nz * fwd.x, nlz = nx * fwd.x + nz * fwd.z;
      if (Math.abs(vt) > 4 && -vn < 2.5 && this.time - this._scrapeT > SCRAPE_EVERY) {
        this._scrapeT = this.time;
        this._queue({ p: [lx, hy, lz], n: [nlx, 0, nlz], r: 0, depth: 0, sparks: Math.min(1, Math.abs(vt) / 15) });
        if (Math.abs(vt) > 8) breakParts(this, Math.min(12, (Math.abs(vt) - 4) * 1.2), lx, lz, true);   // mirrors and lamps snap off
      }
      if (-vn > 2.5 && first) {
        const sev = (-vn - 2.5) * 2.2 * response;
        if (ov) {
          // Both vehicles are damaged where they were struck, the lighter one more (it takes the bigger change of speed)
          const mt = d.mass + ov.def.mass, mine = sev * 1.6 * ov.def.mass / mt, theirs = sev * 1.6 * d.mass / mt;
          this.impact += mine; this.impactSum += mine;
          impactAt(this, mine, rx * fwd.z - rz * fwd.x, rx * fwd.x + rz * fwd.z);
          const oy = ov.yaw, os = Math.sin(oy), oc = Math.cos(oy);
          breakParts(this, mine, lx, lz);
          // A convoy member's truck (ov.ghost) is only drawn here: its own game damages it and sends the result
          if (!ov.ghost) {
            ov.impact += theirs; ov.impactSum += theirs;
            impactAt(ov, theirs, ox * oc - oz * os, ox * os + oz * oc);
            breakParts(ov, theirs, ox * oc - oz * os, ox * os + oz * oc);
          }
          this.addDent(lx, hy, lz, nlx, 0, nlz, mine);
          if (!ov.ghost) ov.addDent(ox * oc - oz * os, cy - ov.pos.y, ox * os + oz * oc, -(nx * oc - nz * os), 0, -(nx * os + nz * oc), theirs);
        } else {
          this.impact += sev; this.impactSum += sev; applyImpact(this, sev, ci === 0);
          breakParts(this, sev, lx, lz);
          this.addDent(lx, hy, lz, nlx, 0, nlz, sev);
        }
      }
    }
  }

  // A visible dent where the body was struck: (lx, ly, lz) vehicle-local point, (nx, ny, nz) inward direction, crash
  // severity as in applyImpact. A blow close to an earlier dent deepens it. The rig applies dentQ to the meshes.
  addDent(lx, ly, lz, nx, ny, nz, sev) {
    if (!(sev >= 3)) return;
    const nl = Math.hypot(nx, ny, nz) || 1;
    const depth = Math.min(0.34, 0.04 + sev * 0.0085), r = Math.min(0.95, 0.34 + sev * 0.013);
    let near = null, best = 0.4;
    for (const dn of this.dents) { const g = Math.hypot(dn.p[0] - lx, dn.p[1] - ly, dn.p[2] - lz); if (g < best) { best = g; near = dn; } }
    if (!near && this.dents.length >= MAX_DENTS) {
      for (const dn of this.dents) { const g = Math.hypot(dn.p[0] - lx, dn.p[1] - ly, dn.p[2] - lz); if (!near || g < best) { best = g; near = dn; } }
    }
    if (near) {
      const was = near.depth;
      near.depth = Math.min(0.4, Math.hypot(was, depth)); near.r = Math.max(near.r, r);
      this._queue({ p: near.p, n: near.n, r: near.r, depth: near.depth - was, sparks: Math.min(1, sev / 30) });
    } else {
      const dn = { p: [lx, ly, lz], n: [nx / nl, ny / nl, nz / nl], r, depth };
      this.dents.push(dn);
      this._queue({ ...dn, sparks: Math.min(1, sev / 30) });
    }
    this.modified();
  }
  _queue(e) { if (this.dentQ.length < 16) this.dentQ.push(e); }

  // ── Per frame ───────────────────────────────────────────────────────────────────────────
  // alpha: how far the frame is between the previous physics step and the latest one (0..1)
  update(dt, env = DEFAULT_ENV, focus = null, alpha = 1) {
    let moving = false;
    for (const k in this.doors) {
      const t = this.doorTarget[k], c = this.doors[k];
      if (c !== t) { const sp = (k === "hood" ? 1.6 : 2.6) * dt; this.doors[k] = c < t ? Math.min(t, c + sp) : Math.max(t, c - sp); moving = true; }
    }
    if (this._pourT > 0) { this._pourT -= dt; if (this._pourT <= 0) sfx("pour_stop", { pos: this.pos }); }
    if (this._hasPrev && alpha < 1 && this._prevPos.distanceToSquared(this.pos) < 25) {
      this.renderPos.lerpVectors(this._prevPos, this.pos, alpha);
      this.renderQuat.slerpQuaternions(this._prevQuat, this.quat, alpha);
    } else { this.renderPos.copy(this.pos); this.renderQuat.copy(this.quat); }
    this.mesh.position.copy(this.renderPos);
    this.mesh.quaternion.copy(this.renderQuat);
    if (this.rig) this.rig.update(dt, env, moving, focus);
  }

  // ── Persistence ─────────────────────────────────────────────────────────────────────────
  serialize() {
    const a = (v) => [v.x, v.y, v.z];
    const slots = {};
    for (const s of SLOTS) slots[s] = this.slots[s] ? { ...this.slots[s] } : null;
    return {
      id: this.id, type: this.type, seed: this.seed, paint: this.paint, wearLook: this.wearLook,
      pos: a(this.pos), quat: [this.quat.x, this.quat.y, this.quat.z, this.quat.w], vel: a(this.vel), angVel: a(this.angVel),
      slots, fuel: this.fuel, oil: this.oil, coolant: this.coolant, waterFrac: this.waterFrac, temp: this.temp,
      bodyCond: this.bodyCond, odometer: this.odometer,
      seats: { ...this.seats }, doors: { ...this.doorTarget }, cargo: this.cargo.items.map((c) => ({ item: c.item, lpos: c.lpos, lyaw: c.lyaw })),
      ign: this.ign === "running" ? "running" : "off", gear: this.gear, sel: this.sel, gearMode: this.gearMode,
      parkingBrake: this.parkingBrake, lights: this.lights, rpm: this.rpm, steer: this.steer, time: this.time,
      pinned: this.pinned || undefined, impactSum: this.impactSum, rolledT: this._rolledT,
      dents: this.dents.length ? this.dents.map((dn) => ({ p: dn.p.slice(), n: dn.n.slice(), r: dn.r, depth: dn.depth })) : undefined,
      lost: PART_KEYS.some((k) => this.lost[k]) ? PART_KEYS.filter((k) => this.lost[k]) : undefined,
      partDmg: Object.keys(this.partDmg).length ? { ...this.partDmg } : undefined,
      radLoose: this.radLoose || undefined,
    };
  }
  restore(rec) {
    if (!rec) return this;
    const d = this.def, num = (v, def, lo = -Infinity, hi = Infinity) => (typeof v === "number" && isFinite(v) ? clamp(v, lo, hi) : def);
    if (Array.isArray(rec.pos)) this.pos.fromArray(rec.pos);
    if (Array.isArray(rec.quat)) { this.quat.fromArray(rec.quat); if (Math.abs(this.quat.lengthSq() - 1) > 1e-9) this.quat.normalize(); }
    this._hasPrev = false;
    this.vel.fromArray(rec.vel || [0, 0, 0]); this.angVel.fromArray(rec.angVel || [0, 0, 0]);
    if (rec.paint !== undefined) this.paint = rec.paint;
    if (rec.wearLook !== undefined) this.wearLook = rec.wearLook;
    if (rec.slots) for (const s of SLOTS) this.slots[s] = rec.slots[s] ? { ...rec.slots[s] } : null;
    this.fuel = num(rec.fuel, this.fuel, 0, d.tank); this.oil = num(rec.oil, this.oil, 0, d.oilCap);
    this.coolant = num(rec.coolant, this.coolant, 0, d.coolantCap); this.waterFrac = num(rec.waterFrac, 0, 0, 1);
    this.temp = num(rec.temp, 30, -40, 400); this.bodyCond = num(rec.bodyCond, 100, 0, 100); this.odometer = num(rec.odometer, 0, 0);
    if (rec.doors) for (const k in this.doors) { const t = rec.doors[k] ? 1 : 0; this.doorTarget[k] = t; this.doors[k] = t; }
    this.cargo.items = Array.isArray(rec.cargo) ? rec.cargo.map((c) => ({ item: c.item, lpos: c.lpos, lyaw: c.lyaw })) : [];
    this.ign = rec.ign === "running" && this.slots.engine ? "running" : "off";
    this.gear = num(rec.gear, 1, -1, d.gears.length) | 0; this.sel = rec.sel === "R" ? "R" : "D";
    this.gearMode = rec.gearMode === "manual" ? "manual" : "auto";
    this.parkingBrake = !!rec.parkingBrake; this.lights = !!rec.lights;
    this.rpm = num(rec.rpm, 0, 0, 9000); this.steer = num(rec.steer, 0, -1, 1); this.time = num(rec.time, 0, 0);
    this._velPrev.copy(this.vel); this._acc.set(0, 0, 0);
    this.speed = this.vel.dot(v1.set(0, 0, 1).applyQuaternion(this.quat));
    this.throttle = 0; this.brake = 0; this.shiftT = 0; this.crankT = 0; this.impact = 0;
    // A seat held for a convoy rider (js/convoy.js) only lasts while they ride: never brought back from a save
    for (const k of Object.keys(this.seats)) this.seats[k] = typeof rec.seats?.[k] === "string" && !rec.seats[k].startsWith("convoy:") ? rec.seats[k] : null;
    this.occupied = !!this.seats.driver;
    this.upright = v1.copy(Y).applyQuaternion(this.quat).y;
    this.pinned = !!rec.pinned; this.impactSum = num(rec.impactSum, 0, 0); this._rolledT = num(rec.rolledT, 0, 0);
    const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === "number" && isFinite(x));
    this.dents = Array.isArray(rec.dents) ? rec.dents.filter((dn) => dn && vec3(dn.p) && vec3(dn.n)).slice(0, MAX_DENTS)
      .map((dn) => ({ p: dn.p.slice(), n: dn.n.slice(), r: num(dn.r, 0.4, 0.1, 0.95), depth: num(dn.depth, 0, 0, 0.4) })) : [];
    this.dentQ = []; this.dentsReset = true;
    this.lost = {};
    if (Array.isArray(rec.lost)) for (const k of rec.lost) if (PART_KEYS.includes(k)) this.lost[k] = true;
    this.partDmg = {};
    if (rec.partDmg && typeof rec.partDmg === "object") for (const k of PART_KEYS) { const x = num(rec.partDmg[k], 0, 0, 500); if (x) this.partDmg[k] = x; }
    this.radLoose = !!rec.radLoose && !!this.slots.radiator;
    this._contacts.clear();
    this.wake(); this.rig?.slotsChanged(); this.rig?.syncLost?.();
    return this;
  }
}

export { missingWheels, startProblem, driveProblem };
