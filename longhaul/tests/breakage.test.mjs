// Crash breakage: parts knocked off and a radiator knocked loose. Run:
//   node --no-warnings --loader ./tools/three-loader.mjs tests/breakage.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { Vehicle } from "../js/vehicles/vehicle.js";
import { breakParts, PART_RULES, PART_KEYS } from "../js/vehicles/breakage.js";
import { conditionStep, warnings } from "../js/vehicles/powertrain.js";

const ENV = { ambient: 30, wet: 0, sand: 0, wear: 1, night: false };
const mk = (type = "pickup", seed = 7) => new Vehicle({ id: "t", type, seed }).place(0, 0, 0);
const nose = (v) => v.def.zFront;           // a point on the front, centred
const tail = (v) => v.def.zRear;

test("light taps never knock anything off", () => {
  const v = mk();
  for (let i = 0; i < 200; i++) breakParts(v, 3, 0, nose(v));
  assert.deepEqual(v.lost, {});
  assert.equal(v.radLoose, false);
});

test("a hard front hit takes the front parts, never the rear ones or the mirrors", () => {
  let front = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const v = mk("sedan", seed);
    for (let i = 0; i < 4; i++) breakParts(v, 30, 0, nose(v));
    if (v.lost.bumperF || v.lost.headL || v.lost.headR) front++;
    for (const k of ["bumperR", "tailL", "tailR", "mirrorL", "mirrorR"]) assert(!v.lost[k], `${k} lost in a front crash`);
  }
  assert(front > 50, `front parts came off in ${front} of 60 heavy repeated front crashes`);
});

test("a corner hit favours the lamp on that side; the rear and the sides hit their own parts", () => {
  let left = 0, right = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const v = mk("sedan", seed);
    breakParts(v, 18, v.def.halfW, nose(v));          // +x is the left
    if (v.lost.headL) left++;
    if (v.lost.headR) right++;
  }
  assert(left > right * 2, `left lamp ${left}, right lamp ${right}`);
  const r = mk("sedan", 3);
  for (let i = 0; i < 6; i++) breakParts(r, 30, 0, tail(r));
  assert(r.lost.bumperR || r.lost.tailL || r.lost.tailR, "rear crash takes rear parts");
  assert(!r.lost.bumperF && !r.lost.headL && !r.lost.headR);
  const s = mk("sedan", 4);
  for (let i = 0; i < 6; i++) breakParts(s, 14, -s.def.halfW, s.def.body.zDoorFront);
  assert(s.lost.mirrorR && !s.lost.mirrorL, "a side swipe on the right takes the right mirror");
});

test("damage adds up: several medium hits can do what one cannot", () => {
  const r = PART_RULES.bumperF;
  const v = mk("sedan", 11);
  breakParts(v, r.min + 1, 0, nose(v));
  assert(!v.lost.bumperF, "one blow under the threshold");
  assert(v.partDmg.bumperF > 0);
  for (let i = 0; i < 12 && !v.lost.bumperF; i++) breakParts(v, r.min + 1, 0, nose(v));
  assert(v.lost.bumperF, "repeated blows tore it off");
});

test("a battered radiator can come off its mounts and drain the coolant, engine off or not", () => {
  let loose = null;
  for (let seed = 1; seed <= 40 && !loose; seed++) {
    const v = mk("pickup", seed);
    v.slots.radiator.cond = 30;
    breakParts(v, 35, 0, nose(v));
    if (v.radLoose) loose = v;
  }
  assert(loose, "a 35-severity front hit on a worn radiator knocked it loose at least once in 40 tries");
  const v = loose;
  v.coolant = v.def.coolantCap;
  assert(warnings(v).some((w) => w.id === "coolant" && /loose/.test(w.text)));
  assert.match(v.inspect().find((r) => r.slot === "radiator").note, /mounts/);
  for (let i = 0; i < 60 * 30; i++) conditionStep(v, 1 / 30, ENV);    // a minute, engine off
  assert(v.coolant < v.def.coolantCap * 0.4, `coolant left ${v.coolant.toFixed(2)} of ${v.def.coolantCap}`);
  for (let i = 0; i < 60 * 30; i++) conditionStep(v, 1 / 30, ENV);
  assert.equal(v.coolant, 0);
  // Taking it out and refitting it puts it back on its mounts
  const rad = v.remove("radiator");
  assert.equal(v.radLoose, false);
  assert.equal(v.install("radiator", rad), null);
  assert.equal(v.radLoose, false);
  v.addFluid("coolant", 50);
  const before = v.coolant;
  for (let i = 0; i < 30 * 30; i++) conditionStep(v, 1 / 30, ENV);
  assert(v.coolant > before - 0.2, "no more leaking once refitted");
});

test("a front hit on an undamaged radiator doesn't knock it loose", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const v = mk("pickup", seed);
    v.slots.radiator.cond = 100;
    breakParts(v, 20, 0, nose(v));                    // breakParts runs after the impact lowered cond; still above 60
    assert.equal(v.radLoose, false);
  }
});

test("lost parts and the loose radiator are saved, shown, and a body repair refits the parts", () => {
  const v = mk("sedan", 5);
  v.lost = { bumperF: true, headL: true }; v.partDmg = { bumperF: 60, headL: 30 }; v.radLoose = true;
  const rec = JSON.parse(JSON.stringify(v.serialize()));
  assert.deepEqual(rec.lost.sort(), ["bumperF", "headL"]);
  const w = new Vehicle({ id: "t", type: "sedan", seed: 5 }).restore(rec);
  assert.deepEqual(w.lost, { bumperF: true, headL: true });
  assert.equal(w.partDmg.bumperF, 60);
  assert.equal(w.radLoose, true);
  assert.match(w.inspect().find((r) => r.slot === "body").note, /missing front bumper, left headlight/);
  // Junk in a save is ignored
  const x = new Vehicle({ id: "t", type: "sedan", seed: 5 }).restore({ ...rec, lost: ["roof", "headR"], partDmg: { headR: "x", bumperR: 12 } });
  assert.deepEqual(x.lost, { headR: true });
  assert.deepEqual(x.partDmg, { bumperR: 12 });
  w.repair(40, "body");
  assert.deepEqual(w.lost, {});
  assert.deepEqual(w.partDmg, {});
  assert.equal(w.serialize().lost, undefined);
});

test("every breakable part has a rule, and every vehicle type takes the rules without errors", () => {
  assert.equal(PART_KEYS.length, 8);
  for (const type of ["sedan", "hatch", "coupe", "pickup", "van", "suv", "semi", "bus", "boxtruck", "meridian"]) {
    const v = mk(type, 9);
    for (const [lx, lz] of [[0, nose(v)], [0, tail(v)], [v.def.halfW, 0], [-v.def.halfW, v.def.body.zDoorFront]]) breakParts(v, 45, lx, lz);
    assert(Object.keys(v.lost).every((k) => PART_KEYS.includes(k)), type);
  }
});
