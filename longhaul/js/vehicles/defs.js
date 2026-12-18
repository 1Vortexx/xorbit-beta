// Long Haul – vehicle definitions (pure data, importable in Node).
// Local frame: +z forward, +x left, +y up. The physics origin is the centre of mass, `comH` metres above the
// ground at rest. Everything under `body` is in MODEL coordinates (y measured from the ground at rest); the model
// group is shifted down by comH. All other vectors here are vehicle-local (origin = centre of mass).

export const GRAVITY = 9.81;
// Fuel burn is scaled up from real-world figures so a tank lasts a game-sized stretch of road, not 600 km.
export const FUEL_SCALE = 3;

import { ROSTER } from "./roster.js";

export const WHEEL_SLOTS = ["wheelFL", "wheelFR", "wheelRL", "wheelRR"];
export const SLOTS = ["engine", "battery", "radiator", ...WHEEL_SLOTS];
export const SLOT_LABEL = {
  engine: "Engine", battery: "Battery", radiator: "Radiator",
  wheelFL: "Front left wheel", wheelFR: "Front right wheel", wheelRL: "Rear left wheel", wheelRR: "Rear right wheel",
};

function finish(d) {
  const b = d.body;
  for (const k of Object.keys(d.doorHinge || {})) if (!d.doorHinge[k]) delete d.doorHinge[k];
  // Lock at the road wheels: a fifth more than the roster's figures (real ones), so a car can turn round on the
  // two-lane highway in one go and hairpins don't need a three-point turn
  d.steerLock = Math.min(0.8, d.steerLock * 1.2);
  d.latG ??= 1.15; d.steerRate ??= 1; d.drive ??= "rear"; d.trans ??= "auto"; d.dual ??= false; d.tandem ??= 0;
  d.cargoName ??= b.style === "pickup" ? "Truck bed" : b.style === "sedan" ? "Trunk" : "Cargo area";
  d.rearLabel ??= { trunk: "Trunk lid", tailgate: "Tailgate", liftgate: "Liftgate", rear: "Rear doors", rollup: "Roll-up door" }[d.rearDoor] || null;
  if (b.style === "wagon" || b.style === "sedan") b.zCabBack = b.zDeckFront;
  d.halfW = Math.max(b.hw, b.module?.hw || 0, b.module?.sleeper ? b.hw : 0) + 0.01;
  d.zFront = b.zNose + 0.14; d.zRear = b.zTail - 0.14;
  const modTop = b.module ? Math.max(b.module.top || b.module.floorY + 0.4, b.module.sleeper?.top || 0) : 0;
  d.height = Math.max(b.roofY, modTop);
  d.wheelbase = d.axleF - d.axleR;
  // Box-ish inertia about the centre of mass: [pitch (x), yaw (y), roll (z)]
  const L = d.zFront - d.zRear, W = d.halfW * 2, H = d.height - b.rockerY;
  d.inertia = [d.mass * (L * L + H * H) / 12 * 0.9, d.mass * (L * L + W * W) / 12 * 0.95, d.mass * (W * W + H * H) / 12 * 1.25];
  // Static axle loads → springs sized from the ride frequency so the body sits level
  const wf = (-d.axleR) / d.wheelbase, wr = d.axleF / d.wheelbase;
  d.cornerMass = [d.mass * wf / 2, d.mass * wf / 2, d.mass * wr / 2, d.mass * wr / 2];
  d.spring = d.cornerMass.map((m, i) => m * Math.pow(2 * Math.PI * (i < 2 ? d.susp.freqF : d.susp.freqR), 2));
  d.damper = d.cornerMass.map((m, i) => 2 * d.susp.damp * Math.sqrt(d.spring[i] * m));
  d.sag = d.cornerMass.map((m, i) => (m * GRAVITY) / d.spring[i]);
  const drives = (front) => d.drive === "4wd" || (d.drive === "front") === front;
  d.wheels = [
    { x: d.track / 2, z: d.axleF, front: true, driven: drives(true) },
    { x: -d.track / 2, z: d.axleF, front: true, driven: drives(true) },
    { x: d.track / 2, z: d.axleR, front: false, driven: drives(false) },
    { x: -d.track / 2, z: d.axleR, front: false, driven: drives(false) },
  ];
  const y = (my) => my - d.comH;
  d.seatEye = [b.seatX, y(b.eyeY), b.eyeZ];
  d.seats = {
    driver: { pos: [b.seatX, y(b.seatY), b.seatZ], door: "driver" },
    passenger: { pos: [-b.seatX, y(b.seatY), b.seatZ], door: "passenger" },
  };
  // Rear rows: rearL / rearR, then row3L / row3R …; a bus seats its riders on the pairs of benches down the aisle
  const rows = b.busSeats ? busRows(b).map((z) => ({ z, x: b.hw - 0.5 })) : (b.seatRows || []).map((z) => ({ z, x: b.seatX }));
  rows.forEach((r, i) => {
    const n = i === 0 ? ["rearL", "rearR"] : [`row${i + 2}L`, `row${i + 2}R`];
    const door = b.style === "wagon" && !b.bays?.some((w) => w.kind === "door") ? "passenger" : null;
    d.seats[n[0]] = { pos: [r.x, y(b.seatY), r.z], door: door || "driver" };
    d.seats[n[1]] = { pos: [-r.x, y(b.seatY), r.z], door: "passenger" };
  });
  d.exits = [[d.halfW + 0.75, b.eyeZ - 0.1], [-(d.halfW + 0.75), b.eyeZ - 0.1], [0, d.zRear - 1.0], [0, d.zFront + 1.0]];
  // Rollover / belly contact points (long bodies get more along their length)
  const lo = y(b.rockerY + 0.02), hi = y(d.height);
  d.hull = [
    [d.halfW, lo, d.zFront], [-d.halfW, lo, d.zFront], [d.halfW, lo, d.zRear], [-d.halfW, lo, d.zRear],
    [b.roofHw, y(b.roofY), b.zRoofFront], [-b.roofHw, y(b.roofY), b.zRoofFront], [b.roofHw, hi, b.style === "cab" && b.module ? b.module.z1 + 0.2 : b.zRoofRear], [-b.roofHw, hi, b.style === "cab" && b.module ? b.module.z1 + 0.2 : b.zRoofRear],
    [d.halfW, y(b.beltY), d.axleF + 0.5], [-d.halfW, y(b.beltY), d.axleF + 0.5], [d.halfW, y(b.beltY), d.axleR - 0.5], [-d.halfW, y(b.beltY), d.axleR - 0.5],
  ];
  if (L > 6) for (const z of [d.axleF - d.wheelbase / 3, d.axleR + d.wheelbase / 3]) d.hull.push([d.halfW, lo, z], [-d.halfW, lo, z], [b.roofHw, hi, z], [-b.roofHw, hi, z]);
  d.cargoZone = { min: [b.cargo.x0, y(b.cargo.y0), b.cargo.z0], max: [b.cargo.x1, y(b.cargo.y1), b.cargo.z1] };
  // Collision boxes for other vehicles, the player and props: [z0, z1, top] (model heights)
  const m = b.module;
  d.colBoxes = b.style === "wagon" ? [[d.zRear, d.zFront, b.roofY]]
    : b.style === "cab" ? [[b.zCabBack, d.zFront, b.roofY], [d.zRear, b.zCabBack, m ? Math.max(m.top || m.floorY + 0.3, m.sleeper?.top || 0) : b.beltY]]
    : [[b.zCabBack, d.zFront, b.roofY], [d.zRear, b.zCabBack, b.style === "pickup" ? b.beltY : b.deckY]];
  return d;
}

// Bench pairs down a bus aisle, front → back (z of each row)
export function busRows(b) {
  const out = [];
  for (let z = b.zDoorRear - 0.75; z > b.zTail + 0.55; z -= 0.82) out.push(z);
  return out;
}

export const VEHICLES = {};
for (const spec of ROSTER) VEHICLES[spec.type] = finish(JSON.parse(JSON.stringify(spec)));

export const VEHICLE_TYPES = Object.keys(VEHICLES);

// Paint palette for seeded vehicles: sun-bleached period colours [name, hex]
export const PAINTS = [
  ["faded teal", 0x4f8f8c], ["oxide red", 0x8e3b2c], ["desert tan", 0xb49a6c], ["sky blue", 0x6f93ad],
  ["cream", 0xcfc5a3], ["avocado", 0x7c8450], ["mustard", 0xba8f2f], ["chalk white", 0xd4d1c6], ["rust brown", 0x70482f],
];
