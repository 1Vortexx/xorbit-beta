// Convoy: using each other's vehicles (js/convoy-share.js). Two players in one process: A owns a truck, B sees A's
// truck as a ghost built from A's "veh" messages, and every message goes through a fake convoy. Run:
//   node --no-warnings --loader ./tools/three-loader.mjs tests/convoy-share.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { Vehicle } from "../js/vehicles/vehicle.js";
import { Props } from "../js/props.js";
import { makeItem, itemsReady } from "../js/items.js";
import { ws } from "../js/core/worldstate.js";
import { Ghost, vehState } from "../js/convoy.js";
import { makeShare } from "../js/convoy-share.js";

await itemsReady;

// One player's world: vehicles, props, hands and pockets, their convoy end, and the sharing logic
function player(name) {
  const root = new THREE.Group();
  const props = new Props({ root, heightAt: () => 0, listen: false });
  const byId = new Map(), list = [];
  const vehicles = {
    byId, list,
    add(v) { byId.set(v.id, v); list.push(v); root.add(v.mesh); return v; },
    remove(v) { byId.delete(v.id); list.splice(list.indexOf(v), 1); v.mesh.removeFromParent(); },
    spawnRecord(rec) { const v = new Vehicle({ id: rec.id, type: rec.type, seed: rec.seed, paint: rec.paint }).restore(rec); return this.add(v); },
  };
  const hands = { held: null, giveHeld(item) { if (this.held) return false; this.held = item; return true; }, consumeHeld() { const h = this.held; this.held = null; return h; }, dropHeld() { this.held = null; } };
  const pockets = { items: [], add(item) { this.items.push(item); return true; }, removeId(id) { const i = this.items.findIndex((x) => x.id === id); return i < 0 ? null : this.items.splice(i, 1)[0]; } };
  const notes = [];
  const p = { name, root, props, vehicles, hands, pockets, notes, game: { vehicle: null, parked: null, riding: null }, ghost: null };
  p.convoy = {
    members: new Map(),
    nameOf: (id) => id,
    request: (to, op) => bus.push({ to, ev: "op", from: name, data: op }),
    reply: (to, ev, data) => bus.push({ to, ev, from: name, data }),
  };
  p.share = makeShare({
    convoy: p.convoy, vehicles, props, interaction: hands, pockets, game: p.game, Vehicle, ws,
    notify: (text) => notes.push(text), sfx: () => {}, registerTargets: null, playing: () => true,
    seat: (v) => { p.game.vehicle = v; v.seats.driver = "player"; }, myName: () => name, dropAt: (item) => pockets.add(item),
  });
  return p;
}
const bus = [];
const players = {};
// Deliver every queued message (as convoy.js receive() would), then refresh B's ghost from A's latest state
function flush() {
  for (let n = 0; bus.length && n < 50; n++) {
    const m = bus.shift(), to = players[m.to];
    if (m.ev === "op") to.share.op(m.from, m.data);
    else if (m.ev === "give") to.share.give(m.data.item, m.from);
    else if (m.ev === "deny") to.share.deny(m.data, m.from);
    else if (m.ev === "handover") to.share.takeOver(m.data.rec, m.from);
  }
  const A = players.A, B = players.B, truck = A.game.parked || A.game.vehicle;
  if (truck && B.ghost) B.ghost.applyVeh(JSON.parse(JSON.stringify(vehState(truck))));
}
// B's copy of A's parked truck: a ghost car with the proxy installed, as convoy.js does it
function ghostFor(B, truck) {
  const car = new Vehicle({ id: "convoy:A", type: truck.type, seed: truck.seed });
  car.ghost = true; car.vid = truck.id;
  car.rig = { slotsChanged() {}, syncLost() {}, detach() {}, hasPart: () => true };
  const g = Object.create(Ghost.prototype);
  Object.assign(g, { id: "A", car, veh: null, cargoKey: "", cargoMeshes: [], convoy: B.convoy });
  B.convoy.members.set("A", { id: "A", name: "A", ghost: g });
  B.share.proxyVehicle(car, "A");
  B.ghost = g;
  return car;
}
function setup() {
  bus.length = 0;
  const A = players.A = player("A"), B = players.B = player("B");
  const truck = A.vehicles.add(new Vehicle({ id: "starter", type: "pickup", seed: 1978 }).place(0, 0, 0));
  A.game.parked = truck;
  const car = ghostFor(B, truck);
  flush();
  return { A, B, truck, car };
}

test("doors, fuel and repairs done to a friend's truck happen on the owner's truck", () => {
  const { A, truck, car } = setup();
  car.toggleDoor("hood");
  truck.fuel = 10;
  car.fuel = 10;
  const took = car.addFluid("fuel", 20);
  truck.bodyCond = 50; car.bodyCond = 50;
  car.repair(30, "body");
  flush();
  assert.equal(truck.doorTarget.hood, 1, "hood opened on A's truck");
  assert.equal(took, 20); assert.equal(truck.fuel, 30, "fuel poured into A's tank");
  assert.equal(truck.bodyCond, 80, "bodywork patched on A's truck");
  assert(A.notes.some((n) => /patched up/.test(n)));
});

test("loading and taking cargo moves the item between worlds exactly once", () => {
  const { A, B, truck, car } = setup();
  const can = makeItem("jerrycan");
  B.share.load(car, can, [0.2, 0.9, -1.5], 0.3);
  flush();
  assert.equal(truck.cargo.items.length, 1, "A's truck has it");
  assert.equal(A.props.cargoOf(truck).length, 1, "and it's a real prop there");
  assert.notEqual(truck.cargo.items[0].item.id, can.id, "with an id of A's own");
  assert.equal(car.cargo.items.length, 1, "B sees it in the bed");
  // B takes it back out: A lets go of it, B gets it in the hands
  const id = car.cargo.items[0].item.id;
  B.convoy.request("A", { op: "take", vid: car.vid, item: id });
  flush();
  assert.equal(truck.cargo.items.length, 0);
  assert.equal(B.hands.held?.type, "jerrycan");
  // Taking it twice gives nothing more
  B.convoy.request("A", { op: "take", vid: car.vid, item: id });
  flush();
  assert.equal(B.pockets.items.length, 0, "no duplicate");
  assert(B.notes.some((n) => /already gone/.test(n)));
});

test("parts: pulling a wheel off a friend's truck and fitting it back", () => {
  const { B, truck, car } = setup();
  const wheel = car.remove("wheelRL");
  assert.equal(wheel.type, truck.slots.wheelRL.type);
  flush();
  assert.equal(truck.slots.wheelRL, null, "gone from A's truck");
  assert.equal(car.install("wheelRL", wheel), null);
  flush();
  assert.equal(truck.slots.wheelRL?.type, wheel.type, "fitted on A's truck");
  // Two players grabbing the same part: the loser's copy is taken back
  const w2 = car.remove("wheelRR");
  B.hands.held = w2;
  truck.slots.wheelRR = { ...truck.slots.wheelRR, id: "someone-else-swapped-it" };
  flush();
  assert.equal(B.hands.held, null, "refused: the wheel B grabbed is taken back");
});

test("getting in at the wheel hands the whole truck over; the owner can't lend one they're driving", () => {
  let { A, B, truck, car } = setup();
  A.game.vehicle = truck; A.game.parked = null;
  assert.ok(B.share.askForKeys(car));
  flush();
  assert.ok(A.vehicles.byId.has("starter"), "A is driving it: no handover");
  assert(B.notes.some((n) => /driving it/.test(n)));
  ({ A, B, truck, car } = setup());
  truck.cargo.items.push({ item: makeItem("wrench"), lpos: [0, 0.9, -1.4], lyaw: 0 });
  A.props.restoreCargo(truck);
  truck.fuel = 33;
  B.share.askForKeys(car);
  flush();
  assert.ok(!A.vehicles.byId.has("starter"), "gone from A's world");
  assert.ok(!ws.vehicles.has("starter"), "and from A's save");
  assert.equal(A.game.parked, null);
  const mine = B.game.vehicle;
  assert.ok(mine && mine.type === "pickup", "B is at the wheel of it");
  assert.notEqual(mine.id, "starter", "with an id of B's own");
  assert.equal(mine.fuel, 33);
  assert.equal(mine.cargo.items.length, 1, "cargo came along");
  assert.equal(B.props.cargoOf(mine).length, 1);
});
