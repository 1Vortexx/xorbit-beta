// Convoy: what friends see of each other's vehicles and hands. Run:
//   node --no-warnings --loader ./tools/three-loader.mjs tests/convoy-sync.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { Vehicle } from "../js/vehicles/vehicle.js";
import { makeItem } from "../js/items.js";
import { Convoy, Ghost, vehState } from "../js/convoy.js";

const mk = (type = "pickup", seed = 7, id = "V1") => new Vehicle({ id, type, seed }).place(0, 0, 0);
// A friend's copy of a truck: a ghost with a stand-in rig that records what it was asked to do
function ghostOf(v) {
  const calls = { detach: [], slots: 0, sync: 0 };
  v.ghost = true; v.vid = "V1";
  v.rig = { slotsChanged: () => calls.slots++, syncLost: () => calls.sync++, detach: (k) => calls.detach.push(k), hasPart: () => true };
  const g = Object.create(Ghost.prototype);
  Object.assign(g, { car: v, veh: null, cargoKey: "", cargoMeshes: [] });
  return { g, calls };
}

test("a vehicle's parts, damage, doors and cargo reach a friend's copy of it", () => {
  const mine = mk();
  mine.slots.wheelRL.flat = true; mine.slots.wheelFR = null;
  mine.slots.engine.cond = 41;
  mine.addDent(0.3, 0.2, mine.def.zFront, 0, 0, -1, 30);
  mine.lost = { bumperF: true, headL: true }; mine.radLoose = true; mine.coolant = 4;
  mine.doorTarget.hood = 1;
  mine.cargo.items.push({ item: makeItem("jerrycan"), lpos: [0.2, 0.9, -1.4], lyaw: 0.5 });
  const st = JSON.parse(JSON.stringify(vehState(mine)));
  const theirs = mk("pickup", 7, "convoy:x"), { g, calls } = ghostOf(theirs);
  g.applyVeh(st, true);
  assert.equal(theirs.slots.wheelFR, null);
  assert.equal(theirs.slots.wheelRL.flat, true);
  assert.equal(theirs.slots.engine.cond, 41);
  assert.equal(theirs.dents.length, mine.dents.length);
  assert.ok(theirs.dentsReset);
  assert.deepEqual(theirs.lost, { bumperF: true, headL: true });
  assert.deepEqual(calls.detach, [], "nothing falls off a truck that was just drawn");
  assert.equal(theirs.radLoose, true); assert.ok(theirs.coolant > 0);
  assert.equal(theirs.doorTarget.hood, 1); assert.equal(theirs.doors.hood, 1);
  assert.equal(g.cargoMeshes.length, 1);
  assert.ok(calls.slots >= 1);
});

test("parts knocked off later fall off on the friend's screen too; a repair puts them back", () => {
  const mine = mk(), theirs = mk("pickup", 7, "convoy:x"), { g, calls } = ghostOf(theirs);
  g.applyVeh(JSON.parse(JSON.stringify(vehState(mine))), true);
  mine.lost.mirrorL = true;
  g.applyVeh(JSON.parse(JSON.stringify(vehState(mine))));
  assert.deepEqual(calls.detach, ["mirrorL"]);
  assert.equal(theirs.lost.mirrorL, true);
  mine.repair(40, "body");
  g.applyVeh(JSON.parse(JSON.stringify(vehState(mine))));
  assert.deepEqual(theirs.lost, {});
});

test("a state for a different vehicle of theirs isn't applied to this one", () => {
  const mine = mk("sedan", 3, "V9"), theirs = mk("pickup", 7, "convoy:x"), { g } = ghostOf(theirs);
  mine.lost = { bumperR: true };
  g.applyVeh(JSON.parse(JSON.stringify(vehState(mine))), true);
  assert.deepEqual(theirs.lost, {});
});

test("st carries the live details: brakes, engine, reverse, wheel spin; on foot the held item", () => {
  const c = Object.create(Convoy.prototype);
  c.me = { id: "me", name: "me" }; c.voice = { on: false };
  const car = mk();
  car.brake = 0.5; car.ign = "running"; car.sel = "R"; car.gear = -1; car.temp = 97;
  car.wheels.forEach((w, i) => { w.contact = true; w.slip = i * 0.21; });
  const o = c.pack({ seed: 1, m: "car", p: car.pos, q: car.quat, v: car.vel, sp: 3, vt: car.type, pa: car.paint, vs: car.seed, w: 0.5, st: 0, l: true, fs: [], car });
  assert.equal(o.bk, 1); assert.equal(o.rn, 1); assert.equal(o.rv, 1); assert.equal(o.tp, 97); assert.equal(o.vi, "V1");
  assert.deepEqual(o.ws, [0, 0.2, 0.4, 0.6]);
  const f = c.pack({ seed: 1, m: "foot", p: car.pos, v: car.vel, sp: 0, yaw: 1, hd: { item: makeItem("wrench"), o: [0.1, 1.2, 0.5], q: [0, 0, 0, 1] } });
  assert.equal(f.hd.it.type, "wrench"); assert.deepEqual(f.hd.o, [0.1, 1.2, 0.5]);
  assert.ok(JSON.stringify(o).length < 900, "st stays small");
});

test("friends hear each other's engines and horns: revs, load and throttle travel, the horn sounds from their truck", async () => {
  const { on } = await import("../js/core/bus.js");
  const c = Object.create(Convoy.prototype);
  c.me = { id: "me", name: "me" }; c.voice = { on: false };
  const car = mk();
  car.ign = "running"; car.rpm = 2347; car.load = 0.61; car.throttle = 0.8;
  const o = JSON.parse(JSON.stringify(c.pack({ seed: 1, m: "car", p: car.pos, q: car.quat, v: car.vel, sp: 9, vt: car.type, pa: car.paint, vs: car.seed, w: 0.5, st: 0, l: false, fs: [], car, hn: true })));
  assert.equal(o.rp, 2350); assert.equal(o.ld, 0.61); assert.equal(o.th, 0.8); assert.equal(o.hn, 1);
  const theirs = mk("pickup", 7, "convoy:x"), { g } = ghostOf(theirs);
  const sounds = [], off = on("sfx", (e) => sounds.push(e.name));
  try { g.live(theirs, o, 1 / 30); } finally { off(); }
  assert.equal(theirs.rpm, 2350); assert.equal(theirs.throttle, 0.8); assert.equal(theirs.load, 0.61); assert.equal(theirs.ign, "running");
  assert.ok(sounds.includes("npc_horn"), "their horn plays here");
  const t = theirs.telemetry(false);
  assert.equal(t.ignition, "running"); assert.ok(t.rpm > 2000, "the audio reads their revs");
});
