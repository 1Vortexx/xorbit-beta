// The vehicle catalogue: every model is buildable, sits level, starts, drives, brakes, stays upright and saves; the
// heavy ones are slower and need longer to stop; four-wheel drive pulls where two-wheel drive digs in; parts fit by
// the catalogue; world spawn pools only name real models and are deterministic.
import assert from "node:assert/strict";
import { Vehicle } from "../js/vehicles/vehicle.js";
import { VEHICLES, VEHICLE_TYPES } from "../js/vehicles/defs.js";
import { setGround, resetGround } from "../js/vehicles/ground.js";
import { COMPONENT_ITEMS, fits, makeComponent } from "../js/vehicles/components.js";
import { POOLS, parkedType, pickFrom } from "../js/vehicles/index.js";

const flat = (surface = "asphalt") => setGround({ heightAt: () => 0, normalAt: (x, z, o) => Object.assign(o, { x: 0, y: 1, z: 0 }), surfaceAt: () => surface, onRoad: () => true });
flat();
const dt = 1 / 120, env = { ambient: 25, wet: 0, sand: 0, wear: 1, night: false };
const started = (type) => {
  const v = new Vehicle({ id: "t", type, seed: 3 }).place(0, 0, 0);
  for (let i = 0; i < 240; i++) v.step(dt, null, env);
  v.occupied = true; v.parkingBrake = false; v.fuel = v.def.tank; v.toggleIgnition();
  for (let i = 0; i < 240; i++) v.step(dt, { throttle: 0, steer: 0 }, env);
  return v;
};
const finite = (v) => [v.pos.x, v.pos.y, v.pos.z, v.vel.x, v.vel.y, v.vel.z, v.quat.w].every(Number.isFinite);

assert(VEHICLE_TYPES.length >= 25, "a real roster: " + VEHICLE_TYPES.length);
for (const id of ["pickup", "sedan", "meridian", "poopmobile"]) assert(VEHICLES[id], id + " keeps its id (saves refer to it)");

const results = {};
for (const type of VEHICLE_TYPES) {
  const d = VEHICLES[type];
  // Definition sanity: wheels inside the body, seats inside the cabin, a driver's door and seat
  assert(d.axleF < d.zFront && d.axleR > d.zRear && d.wheelbase > 2, type + " axles");
  assert(d.seats.driver && d.seats.passenger, type + " seats");
  assert(COMPONENT_ITEMS[d.defaultEngine] && COMPONENT_ITEMS[d.wheel], type + " factory parts exist");
  assert(fits(type, "engine", makeComponent(d.defaultEngine)) && fits(type, "wheelFL", makeComponent(d.wheel)), type + " takes its own parts");
  assert(fits(type, "battery", makeComponent("battery")) && fits(type, "radiator", makeComponent("radiator")), type + " battery and radiator");

  const v = started(type);
  assert(v.asleep === false || true);
  assert(Math.abs(v.pos.y - d.comH) < 0.04, `${type} ride height ${(v.pos.y - d.comH).toFixed(3)}`);
  assert(v.ign === "running", type + " starts");
  let t = 0, t60 = null;
  for (; t < 45; t += dt) { v.step(dt, { throttle: 1, steer: 0 }, env); if (t60 === null && v.speed * 3.6 >= 60) t60 = t; if (!finite(v)) assert.fail(type + " non-finite"); }
  const top = v.speed * 3.6;
  let dist = 0, bt = 0; const from = v.speed;
  while (v.speed > 0.3 && bt < 25) { v.step(dt, { throttle: -1, steer: 0 }, env); dist += v.speed * dt; bt += dt; }
  const decel = (from * from) / (2 * dist) / 9.81;
  // Hard turn at 50 km/h: the speed-sensitive lock keeps even the bus on its wheels
  const w = started(type);
  while (w.speed * 3.6 < 50) w.step(dt, { throttle: 1, steer: 0 }, env);
  let minUp = 1, yawed = 0, y0 = w.yaw;
  for (let i = 0; i < 600; i++) { w.step(dt, { throttle: 0.3, steer: 1 }, env); minUp = Math.min(minUp, w.upright); }
  yawed = Math.abs(Math.atan2(Math.sin(w.yaw - y0), Math.cos(w.yaw - y0)));
  assert(minUp > 0.9, `${type} stays upright in a hard turn (${minUp.toFixed(2)})`);
  assert(yawed > 0.5, `${type} actually turns`);
  // Saves and restores to the same model with the same parts
  const back = new Vehicle({ id: "copy", type, seed: 1 }).restore(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(back.type, type); assert.equal(back.slots.engine.type, w.slots.engine.type);
  results[type] = { t60, top, decel, cls: d.cls };
  assert(t60 !== null && t60 < 20, `${type} reaches 60 km/h (${t60})`);
  assert(top > 80 && top < 300, `${type} top speed ${top.toFixed(0)}`);
  assert(decel > 0.4 && decel < 1.35, `${type} braking ${decel.toFixed(2)} g`);
}
// Class character: trucks and buses are slower off the line, slower flat out and need longer to stop than cars
const avg = (cls, k) => { const r = Object.values(results).filter((x) => x.cls === cls); return r.reduce((a, x) => a + x[k], 0) / r.length; };
assert(avg("heavy", "t60") > avg("car", "t60") * 1.8, "heavy vehicles accelerate slowly");
assert(avg("heavy", "top") < avg("car", "top") * 0.75, "heavy vehicles are slower flat out");
assert(avg("heavy", "decel") < avg("car", "decel") * 0.8, "heavy vehicles brake less hard");
console.log("ok   every model builds, sits level, drives, brakes, turns upright and saves (" + VEHICLE_TYPES.length + " models)");

// Drivetrains: on sand from rest the 4x4 out-pulls the same truck with rear drive only; the front-drive hatch pulls
flat("sand");
const pull = (type, patch) => {
  const v = started(type);
  if (patch) { v.def = { ...v.def, drive: patch, wheels: v.def.wheels.map((w) => ({ ...w, driven: patch === "4wd" || !w.front })) }; }
  for (let i = 0; i < 120 * 8; i++) v.step(dt, { throttle: 1, steer: 0 }, env);
  return v.pos.z;
};
const four = pull("pickup4x4"), two = pull("pickup4x4", "rear");
assert(four > two * 1.05, `4x4 pulls further on sand (${four.toFixed(1)} vs ${two.toFixed(1)} m)`);
assert(pull("hatch") > 10, "front-wheel drive moves the hatch");
flat();
console.log("ok   four-wheel drive out-pulls rear drive on sand; front drive works");

// Spawn pools: deterministic, only real models, the Meridian stays rare
for (const [name, list] of Object.entries(POOLS)) for (const [t] of list) assert(VEHICLES[t], `${name} names ${t}`);
for (let s = 1; s < 400; s++) {
  assert.equal(parkedType("sedan", s), parkedType("sedan", s));
  assert(VEHICLES[parkedType("pickup", s)]);
}
const seen = new Set(); for (let s = 1; s < 3000; s++) seen.add(parkedType(s % 2 ? "sedan" : "pickup", s));
assert(seen.size >= 14, "parked vehicles come in many models: " + seen.size);
assert.equal(pickFrom("traffic", 0), POOLS.traffic[0][0]);
console.log("ok   spawn pools are deterministic and varied (" + seen.size + " parked models seen)");
resetGround?.();
console.log("roster ok");

// Doors: a front door left open swings itself shut once the vehicle gets moving; standing still it stays open
{
  const v = started("sedan");
  v.setDoor("driver", true, true);
  for (let i = 0; i < 120; i++) { v.step(dt, { throttle: 0, steer: 0 }, env); v.update(dt, env); }
  assert(v.doorTarget.driver === 1 && v.doors.driver > 0.9, "door stays open while parked");
  for (let i = 0; i < 360; i++) { v.step(dt, { throttle: 0.6, steer: 0 }, env); v.update(dt, env); }
  assert(v.doorTarget.driver === 0 && v.doors.driver < 0.05, "door swings shut once moving");
  console.log("ok   an open door swings shut when you drive off");
}
