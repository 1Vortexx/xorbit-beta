// Long Haul – highway traffic for the open road (journeys and Free Roam; the story has its own, campaign/v2/traffic.js).
// Now and then a car, a pickup or a truck comes along the highway with a real driver in the seat: it keeps to its lane,
// cruises at about 20 over the posted limit (in the player's own units), slows for bends, keeps its distance, waits
// behind anything slow or stopped and goes round it when the other lane is clear. Cars appear well out of sight ahead
// or behind and are cleared away once far off. They are never saved.
// Everything is driven through the ordinary vehicle physics (v.ai = { throttle, steer, handbrake }).
import { roadX, roadDir } from "./world/terrain.js";
import { pickFrom } from "./vehicles/index.js";
import { VEHICLES, PAINTS, GRAVITY } from "./vehicles/defs.js";

export const SPEED_LIMIT = 90 / 3.6;          // the highway's posted limit (the SPEED LIMIT 90 boards), m/s
const OVER = { km: 20 / 3.6, mi: 20 * 0.44704 };
const LANE = 2.0;                             // lane centre from the road centre line
const NEAR = 380, SPAWN_MIN = 520, SPAWN_MAX = 820, FAR = 1050;
const LAT_A = 3.4;                            // m/s² a driver is happy to corner at

const hash01 = (n) => { let h = Math.imul((n | 0) ^ 0x9e3779b9, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; return (h >>> 0) / 4294967296; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Lane centre at z for a car travelling dir (+1 = towards +z); pass: in the other lane, overtaking
export function laneAt(z, dir, pass = false) {
  const d = roadDir(z), side = pass ? dir : -dir;      // right-hand traffic: a car's own lane is on its right
  return { x: roadX(z) + side * LANE * d.z, z: z - side * LANE * d.x };
}
// How fast a driver takes the road ahead: the tightest bend in the next stretch at a comfortable sideways pull
export function bendSpeed(z, dir, speed) {
  let worst = 0;
  const reach = Math.max(60, speed * 4.5);
  for (let s = 10; s <= reach; s += 15) {
    const z0 = z + dir * s, a = roadDir(z0), b = roadDir(z0 + dir * 12);
    const turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / 12;     // rad per metre
    // A bend further off only needs the car slowed by then: allow for braking to it at ~3 m/s²
    const vb = Math.sqrt(LAT_A / Math.max(turn, 1e-5)), reachable = Math.sqrt(vb * vb + 2 * 3 * Math.max(0, s - 20));
    worst = Math.max(worst, 1 / reachable);
  }
  return worst ? 1 / worst : Infinity;
}

// The driving itself: steer for a point on the lane ahead, hold the wanted speed, keep clear of what's in front
export function driveControl(v, e, obstacles) {
  const speed = Math.max(0, v.speed || 0), dir = e.dir;
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
  // Nearest thing ahead in the lane being driven
  let gap = Infinity, leadSpeed = 0, lead = null;
  for (const o of obstacles) {
    if (o === v || !o.pos) continue;
    const x = o.pos.x - v.pos.x, z = o.pos.z - v.pos.z, along = x * fx + z * fz;
    if (along <= 0 || along > 260) continue;
    const lane = laneAt(o.pos.z, dir, e.pass), off = Math.hypot(o.pos.x - lane.x, o.pos.z - lane.z);
    if (off > 2.3) continue;
    const half = o.def ? (o.def.zFront - o.def.zRear) / 2 : 0.5;
    const g = along - half - v.def.zFront;
    if (g < gap) { gap = g; lead = o; leadSpeed = o.vel ? Math.max(0, o.vel.x * fx + o.vel.z * fz) : 0; }
  }
  let want = Math.min(e.cruise, bendSpeed(v.pos.z, dir, speed));
  const safe = 8 + speed * 1.3;
  if (gap < safe * 2.5) want = Math.min(want, leadSpeed + (gap - safe) * 0.35);
  want = Math.max(0, want);
  const emergency = gap < 4 + speed * 0.55;
  const err = want - speed;
  let throttle = emergency ? -1 : clamp(err * 0.3 + 0.12, -1, 1);
  if (err < -0.5 && throttle > -0.05) throttle = -0.15;
  // Follow the lane: the bend's own steering angle (feed-forward), plus the heading error to the lane and a gentle pull
  // back onto its centre line (a Stanley controller), within the lock the tyres can use at this speed
  const wb = v.def.wheelbase || 2.8, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const z0 = v.pos.z, step = dir * Math.max(4, speed * 0.35);
  const p0 = laneAt(z0, dir, e.pass), p1 = laneAt(z0 + step, dir, e.pass), p2 = laneAt(z0 + 2 * step, dir, e.pass);
  const hA = Math.atan2(p1.x - p0.x, p1.z - p0.z), hB = Math.atan2(p2.x - p1.x, p2.z - p1.z);
  const seg = Math.max(1, (Math.hypot(p1.x - p0.x, p1.z - p0.z) + Math.hypot(p2.x - p1.x, p2.z - p1.z)) / 2);
  const ff = Math.atan(wb * wrap(hB - hA) / seg);
  const heading = wrap(hA - v.yaw);
  const cross = (p0.x - v.pos.x) * Math.cos(hA) - (p0.z - v.pos.z) * Math.sin(hA);   // + : the lane is to the turning side
  const pull = clamp(Math.atan(0.9 * cross / (speed + 3)), -0.05 - 1 / (1 + speed), 0.05 + 1 / (1 + speed));
  const delta = ff + heading + pull;
  const maxSteer = Math.min(v.def.steerLock, Math.atan((wb * GRAVITY * v.def.latG) / Math.max(1, speed * speed)) + 0.075);
  return { ai: { throttle, steer: clamp(delta / Math.max(0.03, maxSteer), -1, 1), handbrake: speed < 0.3 && want < 0.3 },
    blocked: gap < 70 && leadSpeed < e.cruise - 4 ? lead : null, gap };
}

// ctx: { vehicles, npcs, player() → { pos, vehicle }, units() → "km"|"mi", active() → bool, lite() → bool, blocked?(z) }
export class Traffic {
  constructor(ctx) { this.ctx = ctx; this.cars = []; this.clock = 0; this.serial = 0; this.wait = 6; }

  update(dt) {
    const c = this.ctx;
    if (!c.active()) { if (this.cars.length) this.clear(); return; }
    const p = c.player().pos;
    this.clock += dt;
    // A car every so often: a sparse road, busier near towns of the past (not modelled) – just a gentle random rhythm
    const max = c.lite() ? 3 : 5;
    if (this.clock > this.wait && this.cars.length < max) { this.clock = 0; this.wait = 7 + 18 * Math.random(); this.spawn(p); }
    const over = OVER[c.units()] || OVER.km;
    const all = c.vehicles.list, me = c.player();
    const obstacles = [...all, ...(me.vehicle ? [] : [{ pos: p }]), ...(c.obstacles?.() || [])];
    for (const e of [...this.cars]) {
      const v = e.v;
      if (!c.vehicles.byId.has(v.id)) { this.drop(e, false); continue; }
      const dist = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
      if (dist > FAR) { this.drop(e); continue; }
      // Wrecked, rolled or out of fuel: it stays where it is (hazards on) until the player is well away
      if (v.upright < 0.5 || v.bodyCond < 15 || v.disabledReason?.()) {
        v.ai = { throttle: Math.abs(v.speed) > 0.5 ? -1 : 0, steer: 0, handbrake: true };
        e.dead = true;
        if (dist > 450) this.drop(e);
        continue;
      }
      if (!e.n.seat || e.n.state === "enter") { v.ai = { throttle: 0, steer: 0, handbrake: true }; continue; }
      e.cruise = SPEED_LIMIT + over + e.temper;
      const r = driveControl(v, e, obstacles);
      v.ai = r.ai;
      // Overtaking: stuck behind something slow (or stopped) for a few seconds, the other lane clear and straight
      if (!e.pass && r.blocked) {
        e.stuck = (e.stuck || 0) + dt;
        if (e.stuck > 3.5 && this.clearAhead(v, e, obstacles)) { e.pass = true; e.passing = r.blocked; e.stuck = 0; }
      } else if (!r.blocked) e.stuck = 0;
      if (e.pass) {
        const o = e.passing, behind = !o || ((o.pos.x - v.pos.x) * Math.sin(v.yaw) + (o.pos.z - v.pos.z) * Math.cos(v.yaw)) < -14;
        if (behind || !this.clearAhead(v, e, obstacles, 90)) { e.pass = false; e.passing = null; }
      }
    }
  }

  // Nothing coming the other way in the oncoming lane for a good stretch, and no sharp bend
  clearAhead(v, e, obstacles, reach = 320) {
    if (bendSpeed(v.pos.z, e.dir, 25) < 24) return false;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    for (const o of obstacles) {
      if (o === v || o === e.passing || !o.pos) continue;
      const x = o.pos.x - v.pos.x, z = o.pos.z - v.pos.z, along = x * fx + z * fz;
      if (along < -10 || along > reach) continue;
      const lane = laneAt(o.pos.z, e.dir, true);
      if (Math.hypot(o.pos.x - lane.x, o.pos.z - lane.z) < 2.6) return false;
    }
    return true;
  }

  spawn(p) {
    const c = this.ctx, n = ++this.serial, u = Math.random();
    const dir = u < 0.5 ? 1 : -1;
    // Coming towards the player from ahead in the far lane, or catching up from behind in the near lane
    const ahead = Math.random() < 0.6 ? 1 : -1;
    const z = p.z + ahead * (SPAWN_MIN + Math.random() * (SPAWN_MAX - SPAWN_MIN));
    if (c.blocked?.(z)) return null;
    const at = laneAt(z, dir);
    if (Math.hypot(p.x - at.x, p.z - at.z) < NEAR) return null;
    if (c.vehicles.list.some((o) => Math.hypot(o.pos.x - at.x, o.pos.z - at.z) < 60)) return null;
    const seed = (Date.now() & 0xffff) * 31 + n * 7919, type = pickFrom("traffic", hash01(seed));
    const def = VEHICLES[type];
    const d = roadDir(z), yaw = Math.atan2(d.x * dir, d.z * dir);
    const v = c.vehicles.spawn({ id: "traffic:" + seed, type, seed, x: at.x, z: at.z, yaw, pristine: true,
      paint: def?.paint ?? PAINTS[Math.floor(hash01(seed * 31 + 7) * PAINTS.length)][1], wearLook: def?.kept ? 0.1 : 0.2 + 0.4 * hash01(seed + 3) });
    v.transient = true; v.parkingBrake = false; v.gearMode = "auto";
    const driver = c.npcs.spawn({ id: v.id + ":driver", name: "Driver", role: "walker", seed: seed + 11, x: at.x + 3, z: at.z, age: 22 + Math.floor(hash01(seed + 5) * 50) });
    if (!driver.enterVehicle(v, "driver")) { c.npcs.remove(driver); c.vehicles.remove(v, false); return null; }
    driver.attach(v);
    // Already rolling when it comes into view: engine running, at cruising speed
    v.ign = "running";
    const temper = (hash01(seed + 9) - 0.5) * 3;      // some a little quicker, some a little slower
    const start = Math.min(SPEED_LIMIT + (OVER[c.units()] || OVER.km) + temper, bendSpeed(z, dir, 30));
    v.vel.set(Math.sin(yaw) * start, 0, Math.cos(yaw) * start);
    const e = { v, n: driver, dir, temper, cruise: start, pass: false };
    this.cars.push(e);
    return e;
  }

  drop(e, remove = true) {
    const c = this.ctx;
    c.npcs.remove(e.n);
    if (remove) c.vehicles.remove(e.v, false);
    this.cars = this.cars.filter((x) => x !== e);
  }
  clear() { for (const e of [...this.cars]) this.drop(e); }
  // A vehicle and its seated driver joining the traffic from the roadside (a breakdown fixed): drives off in dir
  adopt(v, driver, dir) {
    v.transient = true; v.parkingBrake = false; v.gearMode = "auto";
    const e = { v, n: driver, dir, temper: (Math.random() - 0.5) * 2, cruise: SPEED_LIMIT, pass: false };
    this.cars.push(e);
    return e;
  }
}
