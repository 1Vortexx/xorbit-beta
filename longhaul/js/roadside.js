// Long Haul – roadside help: now and then, on the shoulder ahead, someone has broken down and a passer-by has pulled
// in behind to help. The helper fetches what's needed from their own truck bed and does the job for real on the
// broken-down car: a new battery in, coolant poured into the radiator, or the flat wheel swapped. The owner stands by
// and talks to the player if they walk up. When the job's done they thank each other, get in and drive off into the
// traffic (traffic.js). Never saved; cleared away once the player is far off.
import { roadX, roadDir, heightAt, featureClear } from "./world/terrain.js";
import { sitesBetween } from "./world/sites.js";
import { canyonRailSide, summitPullout, freeRoamTown } from "./world/freeroam-layout.js";
import { pickFrom } from "./vehicles/index.js";
import { VEHICLES, PAINTS } from "./vehicles/defs.js";
import { makeItem, buildMesh, itemsReady } from "./items.js";
import { bendSpeed } from "./traffic.js";

const SHOULDER = 6.1;                    // the parked cars' centre line from the road's centre
const FIRST = 1500, GAP_MIN = 3500, GAP_MAX = 8000, FAR = 1300;
const hash01 = (n) => { let h = Math.imul((n | 0) ^ 0x85ebca6b, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; return (h >>> 0) / 4294967296; };

// What went wrong: what the helper fetches, how it's carried, where and how they work, and what it fixes
const JOBS = {
  battery: { item: "battery", carry: "front", spot: "front", pose: "hood", hood: true, time: 18,
    says: ["Dead as a doornail. Wouldn't even crank.", "This fella had a spare battery in his truck, if you can believe it."],
    break(v) { if (v.slots.battery) { v.slots.battery.charge = 0; v.slots.battery.cond = Math.min(v.slots.battery.cond, 8); } },
    fix(v) { v.slots.battery = null; v.install("battery", makeItem("battery")); } },
  coolant: { item: "coolant", carry: "right", spot: "front", pose: "pour", hood: true, time: 14,
    says: ["She boiled over a few miles back. Gauge went right into the red.", "Waiting for the radiator to cool off before we top it up."],
    break(v) { v.coolant = 0; v.temp = 108; },
    fix(v) { v.temp = Math.min(v.temp, 70); v.addFluid("coolant", v.def.coolantCap); } },
  tyre: { item: "jack", carry: "right", spot: "wheel", pose: "crouch", hood: false, time: 22,
    says: ["Blew a tyre on the rough stretch back there.", "Spare's flat too, wouldn't you know. Lucky he stopped."],
    break(v) { if (v.slots.wheelRR) v.slots.wheelRR.flat = true; },
    fix(v) { if (v.slots.wheelRR) { v.slots.wheelRR.flat = false; v.slots.wheelRR.cond = Math.max(v.slots.wheelRR.cond, 70); } } },
};
const THANKS = [["Thanks a million. I owe you one.", "Don't mention it. Drive safe."], ["You're a lifesaver.", "Happy to help. Take it easy out there."],
  ["Can I at least give you something for it?", "Nah. Pass it on to the next one."]];

// ctx: { vehicles, npcs, traffic, player() → { pos, vehicle, onFoot }, active() → bool, sfx(name, opts) }
export class Roadside {
  constructor(ctx) { this.ctx = ctx; this.scene = null; this.next = FIRST; this.trip = 0; this.last = null; this.serial = 0; }

  update(dt) {
    const c = this.ctx;
    if (!c.active()) { if (this.scene) this.clear(); return; }
    const me = c.player(), p = me.pos;
    if (this.last) this.trip += Math.hypot(p.x - this.last.x, p.z - this.last.z);
    this.last = { x: p.x, z: p.z };
    if (!this.scene && this.trip > this.next && me.vehicle && Math.abs(me.vehicle.speed) > 8) {
      if (this.place(me)) { this.trip = 0; this.next = GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN); }
      else this.next = this.trip + 300;              // nowhere suitable just here: look again a little further on
    }
    const s = this.scene;
    if (!s) return;
    if (Math.hypot(s.at.x - p.x, s.at.z - p.z) > FAR) { this.clear(); return; }
    this.step(s, dt, me);
  }

  // A straight, open stretch of shoulder ahead in the player's direction of travel, on their side
  place(me) {
    const v = me.vehicle, dir = Math.sign(v.vel.z) || 1, p = me.pos;
    for (const ahead of [760, 840, 920]) {
      const z = p.z + dir * ahead;
      if (bendSpeed(z - dir * 40, dir, 25) < 26) continue;
      if (sitesBetween(z - 90, z + 90).length || freeRoamTown(z) || canyonRailSide(z) || summitPullout(z)) continue;
      const spot = (dz) => { const zz = z + dz, d = roadDir(zz), side = -dir; return { x: roadX(zz) + side * SHOULDER * d.z, z: zz - side * SHOULDER * d.x, yaw: Math.atan2(d.x * dir, d.z * dir) }; };
      const broken = spot(0), helper = spot(-dir * 10);
      if (![broken, helper].every((q) => featureClear(q.x, q.z, 3) && Math.abs(heightAt(q.x, q.z) - heightAt(roadX(q.z), q.z)) < 0.6)) continue;
      if (this.ctx.vehicles.list.some((o) => Math.hypot(o.pos.x - broken.x, o.pos.z - broken.z) < 40)) continue;
      this.spawn(broken, helper, dir);
      return true;
    }
    return false;
  }

  spawn(bAt, hAt, dir) {
    const c = this.ctx, seed = (Date.now() & 0xffff) * 17 + ++this.serial * 104729;
    const kind = ["battery", "coolant", "tyre"][Math.floor(hash01(seed) * 3)], job = JOBS[kind];
    const car = (at, pool, id, s) => {
      const type = pickFrom(pool, hash01(s)), def = VEHICLES[type];
      const v = c.vehicles.spawn({ id, type, seed: s, x: at.x, z: at.z, yaw: at.yaw, pristine: true,
        paint: def?.paint ?? PAINTS[Math.floor(hash01(s * 13 + 1) * PAINTS.length)][1], wearLook: 0.25 + 0.5 * hash01(s + 2) });
      v.transient = true; v.parkingBrake = true; v.gearMode = "auto";
      v.pinned = true;                   // spawned far ahead: kept loaded until the scene clears it (transient: never saved)
      return v;
    };
    const broken = car(bAt, "sedan", "roadside:" + seed + ":b", seed + 1);
    const helperCar = car(hAt, "pickup", "roadside:" + seed + ":h", seed + 2);
    job.break(broken);
    if (job.hood) broken.setDoor("hood", true, true);
    const person = (at, s, name) => c.npcs.spawn({ id: "roadside:" + seed + ":" + name, name, role: "walker", seed: s, x: at.x, z: at.z, age: 24 + Math.floor(hash01(s) * 45) });
    // The owner waits by the front corner on the verge side; the helper starts at their own truck's door
    const owner = person(this.verge(broken, broken.def.zFront - 0.4, 1.3), seed + 3, "Stranded driver");
    const helper = person(this.verge(helperCar, 0.4, 1.0), seed + 4, "Good samaritan");
    this.scene = { kind, job, broken, helperCar, owner, helper, dir, at: { x: bAt.x, z: bAt.z }, stage: "fetch", t: 0, said: 0, tool: null, greeted: false };
    helper.walkTo(...this.xz(this.bedSpot(helperCar)));
    owner.lookAt(helper.pos);
    return this.scene;
  }

  // Points around a car: on its verge side (away from the road), at local z
  verge(v, z, out = 0.9) {
    const side = this.vergeSide(v);
    return v.localToWorld(side * (v.def.halfW + out), 0, z);
  }
  vergeSide(v) {
    // local +x is the car's left: which of its sides faces away from the road centre?
    const l = v.localToWorld(1, 0, 0), r = v.localToWorld(-1, 0, 0), cx = roadX(v.pos.z);
    return Math.abs(l.x - cx) > Math.abs(r.x - cx) ? 1 : -1;
  }
  bedSpot(v) { return this.verge(v, v.def.zRear + 0.9, 0.55); }
  workSpot(s) {
    const v = s.broken;
    if (s.job.spot === "wheel") return this.verge(v, v.def.axleR, 0.75);
    return v.localToWorld(0.25, 0, v.def.zFront + 0.55);
  }
  xz(p) { return [p.x, p.z]; }

  step(s, dt, me) {
    const c = this.ctx, h = s.helper, o = s.owner, job = s.job;
    s.t += dt;
    // The owner watches the work, and tells the player what happened when they walk up
    if (!o.seat && o.state !== "down") {
      if (h && !h.seat) o.lookAt(h.pos);
      if (me.onFoot && !s.greeted && Math.hypot(me.pos.x - o.pos.x, me.pos.z - o.pos.z) < 6) {
        s.greeted = true; o.lookAt(me.pos);
        o.say(job.says[0]);
        s.followUp = 5;
      }
      if (s.followUp !== undefined && (s.followUp -= dt) <= 0) { s.followUp = undefined; o.say(job.says[1]); }
    }
    if (!h || h.state === "down" || o.state === "down") return;   // someone got hurt: the scene just stops
    // Walking somewhere: arrived, or (if the way is blocked) put there after a while rather than stuck for ever
    const arrived = () => {
      if (h.arrived && !h.order) { s.walkT = 0; return true; }
      if ((s.walkT = (s.walkT || 0) + dt) > 20 && h.order) { const g = h.order; h.standAt({ x: g.x, z: g.z }); s.walkT = 0; return true; }
      return false;
    };
    switch (s.stage) {
      case "fetch":                                      // to the truck bed, lean in, lift it out
        if (!arrived()) break;
        if (!s.reachT) { h.lookAt(s.helperCar.pos); h.work = "reach"; s.reachT = 2.4; }
        if ((s.reachT -= dt) > 0) break;
        s.reachT = 0;
        h.work = job.carry === "front" ? "carry" : null;
        itemsReady.then(() => { if (this.scene === s) { s.tool = buildMesh(makeItem(job.item)); h.hold(s.tool, job.carry); } });
        h.walkTo(...this.xz(this.workSpot(s)));
        s.stage = "go";
        break;
      case "go":                                         // carry it over to the car
        if (!arrived()) break;
        h.lookAt(job.spot === "wheel" ? s.broken.localToWorld(0, 0, s.broken.def.axleR) : s.broken.pos);
        if (job.carry === "front") h.hold(null);         // set down on the fender to work
        h.work = job.pose; s.stage = "work"; s.t = 0; s.clink = 1.5;
        break;
      case "work":
        if ((s.clink -= dt) <= 0) { s.clink = 1.6 + Math.random() * 2.4; if (job.pose !== "pour") c.sfx("ratchet", { pos: h.pos, vol: 0.6 }); }
        if (s.t < job.time) break;
        job.fix(s.broken);
        if (job.hood) s.broken.setDoor("hood", false);
        h.work = job.carry === "front" ? "carry" : null;
        if (job.carry === "front" && s.tool) h.hold(s.tool, "front");   // the old one goes back in the truck
        h.walkTo(...this.xz(this.bedSpot(s.helperCar)));
        s.stage = "stow";
        break;
      case "stow":
        if (!arrived()) break;
        if (!s.reachT) { h.lookAt(s.helperCar.pos); h.work = "reach"; s.reachT = 1.6; }
        if ((s.reachT -= dt) > 0) break;
        s.reachT = 0; h.work = null; h.hold(null); s.tool = null;
        h.walkTo(...this.xz(this.verge(s.broken, s.broken.def.zRear - 0.9, 1.1)));
        s.stage = "thanks"; s.t = 0;
        break;
      case "thanks": {
        if (!arrived() && s.t < 12) break;
        if (!s.thanked) {
          s.thanked = THANKS[Math.floor(Math.random() * THANKS.length)];
          h.lookAt(o.pos); o.lookAt(h.pos);
          o.say(s.thanked[0]); s.t = 0;
        } else if (s.t > 3.2 && !s.replied) { s.replied = true; h.say(s.thanked[1]); }
        else if (s.t > 7) {
          o.enterVehicle(s.broken, "driver"); h.enterVehicle(s.helperCar, "driver");
          s.stage = "leave"; s.t = 0;
        }
        break;
      }
      case "leave": {                                    // both seated: start up and pull out into the traffic
        const seated = (n) => n.seat && n.state !== "enter";
        if (!(seated(o) && seated(h))) { if (s.t > 20) { this.clear(); } break; }
        for (const [v, n, wait] of [[s.broken, o, 0], [s.helperCar, h, 2.5]]) {
          if (v.ign !== "running" && s.t > wait) { v.ign = "running"; v.parkingBrake = false; }
          if (v.ign === "running" && !v.adopted && s.t > wait + 1.2) { v.adopted = true; c.traffic?.adopt(v, n, s.dir); }
        }
        if (s.broken.adopted && s.helperCar.adopted) this.scene = null;     // the traffic has them now
        break;
      }
    }
  }

  clear() {
    const s = this.scene;
    if (!s) return;
    const c = this.ctx;
    for (const n of [s.owner, s.helper]) if (n) c.npcs.remove(n);
    for (const v of [s.broken, s.helperCar]) if (!v.adopted) c.vehicles.remove(v, false);
    this.scene = null;
  }
}
