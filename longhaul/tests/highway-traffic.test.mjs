// Highway traffic (js/traffic.js) and roadside help (js/roadside.js) on the real road, with real vehicle physics and
// seated NPC drivers. Run:
//   node --no-warnings --loader ./tools/three-loader.mjs tests/highway-traffic.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { Vehicle } from "../js/vehicles/vehicle.js";
import { setGround } from "../js/vehicles/ground.js";
import * as T from "../js/world/terrain.js";
import { Npcs } from "../js/npc/index.js";
import { Traffic, laneAt, SPEED_LIMIT } from "../js/traffic.js";
import { Roadside } from "../js/roadside.js";
import { itemsReady } from "../js/items.js";

await itemsReady;
T.setSeed(1);
setGround({ heightAt: T.heightAt, normalAt: T.normalAt, surfaceAt: T.surfaceAt, onRoad: T.onRoad });
const DT = 1 / 60, ENV = { ambient: 30, wet: 0, sand: 0, wear: 1, night: false };

function world(units = "km") {
  const root = new THREE.Group(), list = [], byId = new Map();
  const vehicles = { list, byId,
    spawn: (o) => { const v = new Vehicle(o).place(o.x, o.z, o.yaw); root.add(v.mesh); list.push(v); byId.set(v.id, v); return v; },
    remove: (v) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); byId.delete(v.id); v.mesh.removeFromParent(); } };
  const npcs = new Npcs({ root, getVehicle: (id) => byId.get(id) || null, getColliders: () => [] });
  const me = { pos: new THREE.Vector3(T.roadX(20000), 0, 20000), vehicle: null, onFoot: true };
  const traffic = new Traffic({ vehicles, npcs, player: () => me, units: () => units, active: () => true, lite: () => false });
  const sounds = [];
  const roadside = new Roadside({ vehicles, npcs, traffic, player: () => me, active: () => true, sfx: (n) => sounds.push(n) });
  const step = (secs, onStep) => {
    for (let t = 0; t < secs; t += DT) {
      npcs.update(DT, { playerPos: me.pos, playerVehicle: null, lite: true, night: false });
      traffic.update(DT); roadside.update(DT);
      for (const v of list) v.step(DT, v.ai, ENV, list);
      onStep?.();
    }
  };
  return { vehicles, npcs, me, traffic, roadside, step, sounds };
}
function spawnCar(w) {
  for (let i = 0; i < 200; i++) { const e = w.traffic.spawn(w.me.pos); if (e) return e; }
  throw Error("no car spawned");
}

test("a car comes along with its driver seated, keeps its lane and cruises at about 20 over the limit", () => {
  const w = world("km"), e = spawnCar(w);
  assert.equal(e.v.seats.driver, e.n.id);
  assert.equal(e.n.mesh.parent, e.v.mesh);
  assert.ok(e.v.transient, "never saved");
  let worstLane = 0, top = 0;
  w.step(40, () => {
    const lane = laneAt(e.v.pos.z, e.dir);
    worstLane = Math.max(worstLane, Math.hypot(e.v.pos.x - lane.x, e.v.pos.z - lane.z));
    top = Math.max(top, e.v.speed);
  });
  assert.ok(worstLane < 1.4, `stayed in its lane (worst ${worstLane.toFixed(2)} m off)`);
  const want = SPEED_LIMIT + 20 / 3.6;
  assert.ok(top > want - 4 && top < want + 3.5, `cruised at ${(top * 3.6).toFixed(0)} km/h (want about ${(want * 3.6).toFixed(0)})`);
  assert.ok(e.v.upright > 0.9);
});

test("in miles the same drivers go 20 mph over instead", () => {
  const w = world("mi"), e = spawnCar(w);
  w.step(2);
  assert.ok(Math.abs(e.cruise - e.temper - (SPEED_LIMIT + 20 * 0.44704)) < 0.01);
});

test("behind something stopped in the lane it slows, keeps clear, and goes round when the other lane is free", () => {
  const w = world(), e = spawnCar(w);
  const z = e.v.pos.z + e.dir * 260, at = laneAt(z, e.dir);
  const stopped = w.vehicles.spawn({ id: "stopped", type: "pickup", seed: 3, x: at.x, z: at.z, yaw: e.v.yaw });
  stopped.parkingBrake = true;
  // The player rides along (well clear of the road) so the car is never cleared away for being far off
  w.me.vehicle = { vel: new THREE.Vector3(), speed: 0 }; w.me.onFoot = false;
  let closest = Infinity, passed = false, wentWide = false;
  w.step(60, () => {
    w.me.pos.set(e.v.pos.x + 40, 0, e.v.pos.z);
    const d = e.v.pos.distanceTo(stopped.pos);
    const fx = Math.sin(e.v.yaw), fz = Math.cos(e.v.yaw), rx = stopped.pos.x - e.v.pos.x, rz = stopped.pos.z - e.v.pos.z;
    const along = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx), ahead = along > 0;
    // Bumper-to-bumper gap while it is still in the stopped truck's lane
    if (ahead && side < 1.6) closest = Math.min(closest, along - e.v.def.zFront + stopped.def.zRear);
    if (e.pass) wentWide = true;
    if (!ahead && d > 20) passed = true;
  });
  assert.ok(closest > 3, `never ran into it (closest ${closest.toFixed(1)} m)`);
  assert.ok(wentWide, "pulled out to overtake");
  assert.ok(passed, "got past it");
  assert.ok(stopped.bodyCond > 99, "untouched");
});

test("roadside help: the helper fetches a part, fixes the broken-down car for real, and both drive off", () => {
  const w = world();
  w.me.vehicle = { vel: new THREE.Vector3(0, 0, 20), speed: 20 };
  w.me.onFoot = false;
  const z = w.me.pos.z + 800, d = T.roadDir(z);
  const at = (dz) => ({ x: T.roadX(z + dz) - 6.1 * d.z, z: z + dz + 6.1 * d.x, yaw: Math.atan2(d.x, d.z) });
  for (const kind of ["battery", "coolant", "tyre"]) {
    const s = (() => { for (let i = 0; i < 40; i++) { const sc = w.roadside.spawn(at(0), at(-10), 1); if (sc.kind === kind) return sc; w.roadside.clear(); } })();
    assert.ok(s, kind);
    const broken = s.broken;
    const fixed = () => kind === "battery" ? broken.slots.battery?.charge > 50 : kind === "coolant" ? broken.coolant > broken.def.coolantCap * 0.9 : !broken.slots.wheelRR.flat;
    assert.ok(!fixed(), `${kind}: broken to begin with`);
    const poses = new Set();
    let t = 0;
    while (t < 150 && !fixed()) { w.step(0.5, () => { if (s.helper.work) poses.add(s.helper.work); }); t += 0.5; }
    assert.ok(fixed(), `${kind}: fixed by the helper (stage ${s.stage} after ${t}s)`);
    assert.ok(poses.has(s.job.pose), `${kind}: worked in the ${s.job.pose} pose (saw ${[...poses]})`);
    assert.ok(poses.has("reach"), `${kind}: took it out of the truck bed`);
    while (t < 260 && w.roadside.scene === s) { w.step(0.5); t += 0.5; }
    assert.equal(w.roadside.scene, null, `${kind}: the scene finished (stage ${s.stage})`);
    assert.ok(w.traffic.cars.some((e) => e.v === broken), `${kind}: the fixed car joined the traffic`);
    w.traffic.clear();
  }
  assert.ok(w.sounds.includes("ratchet"));
});
