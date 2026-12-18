// Long Haul – parts a crash knocks off: bumpers, headlamps, tail lamps and mirrors fall off, and a radiator that takes
// a blow can be knocked off its mounts and leak coolant (powertrain.js conditionStep drains it).
// Each part collects damage from blows near it (vehicle.partDmg, saved); once past its threshold every further blow
// may tear it off, more likely the harder it is. Rolls come from the vehicle's own seeded stream, like the rest of the
// crash damage. The rig (models.js) drops the mesh as debris; a body repair puts everything back.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// t0: damage before it can come off; t1: damage at which the next blow is sure to; min: the smallest blow that counts
export const PART_RULES = {
  bumperF: { t0: 20, t1: 50, min: 12, name: "Front bumper", says: "torn off" },
  bumperR: { t0: 20, t1: 50, min: 12, name: "Rear bumper", says: "torn off" },
  headL:   { t0: 8,  t1: 28, min: 5,  name: "Left headlight", says: "smashed out" },
  headR:   { t0: 8,  t1: 28, min: 5,  name: "Right headlight", says: "smashed out" },
  tailL:   { t0: 8,  t1: 28, min: 5,  name: "Left tail light", says: "smashed out" },
  tailR:   { t0: 8,  t1: 28, min: 5,  name: "Right tail light", says: "smashed out" },
  mirrorL: { t0: 6,  t1: 22, min: 4,  name: "Left mirror", says: "snapped off" },
  mirrorR: { t0: 6,  t1: 22, min: 4,  name: "Right mirror", says: "snapped off" },
};
export const PART_KEYS = Object.keys(PART_RULES);

// How much of a blow at vehicle-local (lx, lz) (+x left, +z forward) reaches each part, 0..1
function shares(v, lx, lz) {
  const d = v.def, hw = d.halfW, out = {};
  const front = lz > d.zFront - 0.5, rear = lz < d.zRear + 0.5;
  const lamp = (x) => clamp(1 - Math.abs(lx - x) / (hw * 1.2), 0.15, 1);     // nearer the struck corner, harder
  if (front) {
    out.bumperF = 1; out.headL = lamp(hw * 0.7); out.headR = lamp(-hw * 0.7);
  } else if (rear) {
    out.bumperR = 1; out.tailL = lamp(hw * 0.7); out.tailR = lamp(-hw * 0.7);
  } else {
    // Side: the mirror on that side near the front doors, and the corner lamp and bumper end near either end
    const side = lx >= 0 ? "L" : "R", zDoor = d.body?.zDoorFront ?? 0;
    if (lz > d.zRear + 1.3) out["mirror" + side] = clamp(1 - Math.abs(lz - zDoor) / 2.5, 0.3, 1);
    if (lz > d.zFront - 1.3) { out["head" + side] = 0.6; out.bumperF = 0.4; }
    if (lz < d.zRear + 1.3) { out["tail" + side] = 0.6; out.bumperR = 0.4; }
  }
  return out;
}

// After a blow of severity `sev` (as in powertrain.js applyImpact) at (lx, lz): may tear parts off and knock the radiator
// loose. Returns the parts lost this time. has(k): whether this vehicle's model has that part (no model: assume it does).
// scrape: sliding along something (vehicle.js) – it can snap off mirrors and lamps but never shears the radiator mounts.
export function breakParts(v, sev, lx, lz, scrape = false) {
  if (!(sev >= 4)) return [];
  const has = (k) => !v.rig || v.rig.hasPart?.(k) !== false;
  const lost = [], s = shares(v, lx, lz);
  for (const [k, w] of Object.entries(s)) {
    const r = PART_RULES[k], hit = sev * w;
    if (!r || v.lost[k] || !has(k) || hit < r.min) continue;
    const dmg = (v.partDmg[k] || 0) + hit;
    v.partDmg[k] = Math.round(dmg * 10) / 10;
    if (v.rand() < clamp((dmg - r.t0) / (r.t1 - r.t0), 0, 1)) { v.lost[k] = true; lost.push(k); }
  }
  // The radiator sits right behind the grille: a front blow that leaves it battered can shear its mounts
  const rad = v.slots.radiator, front = (s.bumperF || 0) >= 0.4;
  if (rad && !scrape && !v.radLoose && front && sev * (s.bumperF || 0) >= 12 && rad.cond < 60) {
    const p = clamp((sev - 12) / 35 + (60 - rad.cond) / 150, 0, 0.9);
    if (v.rand() < p) {
      v.radLoose = true;
      if (v.occupied && !v.ai) v.say("The radiator's been knocked off its mounts: it's leaking coolant", "crit", "radloose");
    }
  }
  if (lost.length) {
    for (const k of lost) v.rig?.detach?.(k, lx, lz);
    if (v.occupied && !v.ai) {
      const names = lost.map((k) => `${PART_RULES[k].name} ${PART_RULES[k].says}`);
      v.say(names.join(" · "), "warn", "parts");
    }
  }
  if (lost.length || v.radLoose) v.modified();
  return lost;
}

// Body repair: everything that came off goes back on
export function refitParts(v) {
  const any = PART_KEYS.some((k) => v.lost[k]);
  v.lost = {}; v.partDmg = {};
  if (any) v.rig?.syncLost?.();
  return any;
}

// For the inspect panel: "front bumper, left headlight" or ""
export function missingList(v) {
  return PART_KEYS.filter((k) => v.lost[k]).map((k) => PART_RULES[k].name.toLowerCase()).join(", ");
}
