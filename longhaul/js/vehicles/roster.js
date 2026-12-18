// Long Haul – the vehicle catalogue (pure data). defs.js runs every entry through finish().
// Late-1970s / early-1980s working vehicles of the high desert, all fictional makes. Dimensions are metres in MODEL
// coordinates (y from the ground at rest, +z forward, the physics origin – centre of mass – at z = 0).
//
// Chassis: mass kg, comH, axleF/axleR, track, wheelR/wheelW, susp {freqF, freqR (Hz), damp, travel, arb, lever},
//   steerLock, brakeG, brakeBias, cdA, drive "rear"|"front"|"4wd", trans "auto"|"manual", gears/reverse/final, stall
//   (auto: converter stall rpm, manual: launch rpm), convMult (1 = clutch), driveEff, tank/oilCap/coolantCap,
//   engines (fit list, first = factory), wheel (factory wheel; wheels = every size that fits), dual (twin rear tyres),
//   tandem (second rear axle this far behind the first, visual), latG (steering limiter), steerRate.
// body.style: "sedan" (three-box) | "pickup" (cab + bed) | "cab" (cab + rear module) | "wagon" (long roof: wagons,
//   hatchbacks, utilities, vans, buses). See body.js for the shell and models.js / kit.js for everything else.

const clone = (o) => JSON.parse(JSON.stringify(o));
// Deep merge (plain objects only; arrays replace)
function merge(a, b) {
  const out = clone(a);
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) out[k] = merge(out[k], v);
    else out[k] = v;
  }
  return out;
}
export const derive = (base, over) => merge(base, over);

// Shift every height in a body (a lifted 4x4, a taller van)
const Y_KEYS = ["rockerY", "creaseY", "beltY", "hoodYFront", "hoodYRear", "roofY", "floorY", "bedFloorY", "bumperY", "eyeY", "seatY", "deckY", "engineY", "radiatorY", "winTop"];
export function lift(body, dy) {
  const b = clone(body);
  for (const k of Y_KEYS) if (typeof b[k] === "number") b[k] += dy;
  if (b.cargo) { b.cargo.y0 += dy; b.cargo.y1 += dy; }
  if (b.fuelCap) b.fuelCap[1] += dy;
  if (b.batteryPos) b.batteryPos[1] += dy;
  return b;
}

// Window bays down a long side, front → rear, each `len` long with `gap` pillars between
const baysFrom = (z0, n, len, gap, kind = "glass") => Array.from({ length: n }, (_, i) => ({ z0: z0 - i * (len + gap), z1: z0 - i * (len + gap) - len, kind }));

const AUTO3 = { trans: "auto", gears: [2.46, 1.46, 1.0], reverse: 2.18, convMult: 1.9, driveEff: 0.86 };
const MAN4 = { trans: "manual", gears: [6.32, 3.09, 1.69, 1.0], reverse: 6.96, convMult: 1, driveEff: 0.9 };

// ── Cars ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export const SEDAN = {
  type: "sedan", name: "Corvina sedan", make: "Corvina", year: 1984, cls: "car",
  mass: 1380, comH: 0.56,
  axleF: 1.35, axleR: -1.4, track: 1.5, wheelR: 0.31, wheelW: 0.2,
  susp: { freqF: 1.3, freqR: 1.45, damp: 0.36, travel: 0.19, arb: 11000, lever: 0.6 },
  steerLock: 0.62, brakeG: 1.05, brakeBias: 0.66,
  cdA: 0.52, drive: "rear", trans: "auto",
  gears: [2.45, 1.45, 1.0], reverse: 2.1, final: 3.08, stall: 1800, convMult: 1.8, driveEff: 0.87,
  tank: 60, oilCap: 4.2, coolantCap: 9,
  engines: ["engine_i4", "engine_i6", "engine_v6", "engine_bigblock"], wheel: "wheel_14", defaultEngine: "engine_i4",
  rearDoor: "trunk",
  doorHinge: { driver: { open: 1.12 }, passenger: { open: 1.12 }, hood: { open: 0.95 }, trunk: { open: 1.15 } },
  body: {
    style: "sedan", front: { lamps: "quad", grille: "bars" }, face: "corvina", noseRake: 0.09, noseTaper: 0.075, tail: "wide",
    hw: 0.88, rockerY: 0.29, creaseY: 0.69, beltY: 0.93, hoodYFront: 0.86, hoodYRear: 0.935, roofY: 1.4, roofHw: 0.68,
    zNose: 2.2, zHoodRear: 0.98, zCowl: 0.9, zRoofFront: 0.32, zDoorFront: 0.76, zDoorRear: -0.2,
    zDoor2Rear: -1.02, zRoofRear: -1.02, zDeckFront: -1.5, zCabBack: -1.5, zTail: -2.3, deckY: 0.95,
    floorY: 0.38, archR: 0.42, bumperY: 0.47,
    seatX: 0.38, eyeY: 1.13, eyeZ: -0.1, seatY: 0.52, seatZ: -0.28, dashZ: 0.62, wheelDia: 0.38,
    seatRows: [-0.88],
    cargo: { x0: -0.62, x1: 0.62, y0: 0.5, y1: 0.9, z0: -2.2, z1: -1.58 },
    fuelCap: [0.885, 0.78, -1.9], engineZ: 1.42, engineY: 0.55, batteryPos: [0.55, 0.72, 1.85], radiatorZ: 2.0, radiatorY: 0.58,
    interior: 0x3f4a55, dash: 0x23282d, headliner: 0xa9abaa,
  },
};

const WAGON = derive(SEDAN, {
  type: "wagon", name: "Corvina wagon", mass: 1480, comH: 0.58, cdA: 0.58,
  susp: { freqR: 1.55 }, engines: ["engine_i6", "engine_i4", "engine_v6"], defaultEngine: "engine_i6", final: 2.94,
  rearDoor: "liftgate", doorHinge: { trunk: null, liftgate: { open: 1.3 } },
  body: {
    style: "wagon", rear: "liftgate", roofY: 1.43, zTail: -2.42, zRoofRear: -2.26, zDeckFront: -2.35, deckY: 0.95,
    bays: [{ z0: -0.26, z1: -1.02, kind: "door" }, { z0: -1.08, z1: -1.98, kind: "glass" }],
    roofRack: true, seatRows: [-0.88],
    cargo: { x0: -0.66, x1: 0.66, y0: 0.5, y1: 1.2, z0: -2.32, z1: -1.18 },
    fuelCap: [0.885, 0.8, -1.75], interior: 0x6a5338, dash: 0x2e251c, headliner: 0xc2b89f,
  },
});

const TAXI = derive(SEDAN, {
  type: "taxi", name: "Corvina cab", fitsAs: "sedan", engines: ["engine_i6", "engine_i4", "engine_v6"], defaultEngine: "engine_i6", paint: 0xe0a91b,
  body: { taxi: true, interior: 0x2d2f33, dash: 0x1c1d1f },
});

const HATCH = {
  type: "hatch", name: "Kestrel hatchback", make: "Kestrel", year: 1982, cls: "car",
  mass: 905, comH: 0.52,
  axleF: 1.22, axleR: -1.18, track: 1.38, wheelR: 0.285, wheelW: 0.17,
  susp: { freqF: 1.55, freqR: 1.7, damp: 0.38, travel: 0.17, arb: 9000, lever: 0.62 },
  steerLock: 0.66, brakeG: 0.98, brakeBias: 0.7,
  cdA: 0.42, drive: "front", ...MAN4, gears: [3.58, 2.05, 1.32, 0.97], reverse: 3.17, final: 3.84, stall: 1700, driveEff: 0.92,
  tank: 42, oilCap: 3.5, coolantCap: 6, latG: 1.1,
  engines: ["engine_i4s", "engine_i4"], wheel: "wheel_13", defaultEngine: "engine_i4s",
  rearDoor: "liftgate",
  doorHinge: { driver: { open: 1.15 }, passenger: { open: 1.15 }, hood: { open: 0.95 }, liftgate: { open: 1.25 } },
  body: {
    style: "wagon", rear: "liftgate", front: { lamps: "aero", grille: "black" }, face: "kestrel", noseRake: 0.13, bumper: "black",
    hw: 0.81, rockerY: 0.27, creaseY: 0.62, beltY: 0.86, hoodYFront: 0.75, hoodYRear: 0.87, roofY: 1.36, roofHw: 0.64,
    noseTaper: 0.07, noseLen: 0.55, tailTaper: 0.04, side: [0.06, 0.015, 0.004, 0, 0.01, 0.03], hoodCrown: 0.03, roofCrown: 0.025,
    zNose: 1.95, zHoodRear: 0.92, zCowl: 0.85, zRoofFront: 0.25, zDoorFront: 0.72, zDoorRear: -0.45,
    zRoofRear: -1.28, zDeckFront: -1.78, zCabBack: -1.78, zTail: -1.95, deckY: 0.9,
    bays: [{ z0: -0.51, z1: -1.12, kind: "glass" }],
    floorY: 0.34, archR: 0.38, bumperY: 0.42,
    seatX: 0.36, eyeY: 1.1, eyeZ: -0.2, seatY: 0.48, seatZ: -0.36, dashZ: 0.55, wheelDia: 0.37, buckets: true,
    seatRows: [-1.02],
    cargo: { x0: -0.58, x1: 0.58, y0: 0.48, y1: 0.95, z0: -1.88, z1: -1.32 },
    fuelCap: [0.8, 0.74, -1.5], engineZ: 1.4, engineY: 0.44, batteryPos: [-0.5, 0.68, 1.6], radiatorZ: 1.8, radiatorY: 0.52,
    interior: 0x4a4440, dash: 0x1c1c1d, headliner: 0x9c9890,
  },
};

const FULLSIZE = {
  type: "fullsize", name: "Sable Crown", make: "Sable", year: 1979, cls: "car",
  mass: 1860, comH: 0.58,
  axleF: 1.62, axleR: -1.42, track: 1.6, wheelR: 0.345, wheelW: 0.215,
  susp: { freqF: 1.1, freqR: 1.25, damp: 0.3, travel: 0.21, arb: 9000, lever: 0.6 },
  steerLock: 0.6, brakeG: 0.98, brakeBias: 0.64,
  cdA: 0.7, drive: "rear", ...AUTO3, final: 2.47, stall: 1700,
  tank: 76, oilCap: 4.7, coolantCap: 15, latG: 1.0,
  engines: ["engine_v8", "engine_bigblock", "engine_v6"], wheel: "wheel_15", defaultEngine: "engine_v8",
  rearDoor: "trunk",
  doorHinge: { driver: { open: 1.1 }, passenger: { open: 1.1 }, hood: { open: 0.95 }, trunk: { open: 1.15 } },
  body: {
    style: "sedan", front: { lamps: "quad", grille: "egg" }, face: "sable", noseRake: 0, tail: "full",
    hw: 1.0, rockerY: 0.31, creaseY: 0.7, beltY: 0.95, hoodYFront: 0.9, hoodYRear: 0.96, roofY: 1.42, roofHw: 0.74,
    noseTaper: 0.04, tailTaper: 0.03,
    zNose: 2.72, zHoodRear: 0.98, zCowl: 0.9, zRoofFront: 0.3, zDoorFront: 0.75, zDoorRear: -0.3,
    zDoor2Rear: -1.22, zRoofRear: -1.24, zDeckFront: -1.72, zCabBack: -1.72, zTail: -2.82, deckY: 0.98,
    floorY: 0.4, archR: 0.45, bumperY: 0.48,
    seatX: 0.42, eyeY: 1.15, eyeZ: -0.1, seatY: 0.54, seatZ: -0.28, dashZ: 0.62, wheelDia: 0.4,
    seatRows: [-0.95],
    cargo: { x0: -0.72, x1: 0.72, y0: 0.52, y1: 0.93, z0: -2.7, z1: -1.82 },
    fuelCap: [1.0, 0.8, -2.3], engineZ: 1.6, engineY: 0.6, batteryPos: [0.62, 0.78, 2.15], radiatorZ: 2.42, radiatorY: 0.62,
    interior: 0x5c2226, dash: 0x2a1516, headliner: 0xb7a99a,
  },
};

const POLICE = derive(FULLSIZE, {
  type: "police", name: "Sable Crown Interceptor", fitsAs: "fullsize", paint: 0x16181c, kept: true,
  mass: 1900, final: 3.08, brakeG: 1.08, latG: 1.1,
  susp: { freqF: 1.35, freqR: 1.5, damp: 0.4, arb: 16000 },
  engines: ["engine_bigblock", "engine_v8"], defaultEngine: "engine_bigblock",
  body: { police: true, doorPaint: 0xe8e6e0, interior: 0x2b2d30, dash: 0x18191b, headliner: 0x8d8f90 },
});

const ESTATE = derive(FULLSIZE, {
  type: "estate", name: "Sable Country wagon", mass: 2060, comH: 0.62, cdA: 0.8, final: 2.73,
  susp: { freqR: 1.4 }, rearDoor: "liftgate", doorHinge: { trunk: null, liftgate: { open: 1.3 } },
  body: {
    style: "wagon", rear: "liftgate", wood: true, roofY: 1.46, zTail: -2.92, zRoofRear: -2.74, zDeckFront: -2.85, deckY: 0.98,
    bays: [{ z0: -0.36, z1: -1.22, kind: "door" }, { z0: -1.28, z1: -2.42, kind: "glass" }],
    roofRack: true, seatRows: [-0.95, -1.95],
    cargo: { x0: -0.72, x1: 0.72, y0: 0.52, y1: 1.25, z0: -2.82, z1: -2.3 },
    fuelCap: [1.0, 0.82, -2.1], interior: 0x7a5c3a, dash: 0x33261a, headliner: 0xcdbf9f,
  },
});

const COUPE = {
  type: "coupe", name: "Ardent coupe", make: "Ardent", year: 1978, cls: "car",
  mass: 1740, comH: 0.55,
  axleF: 1.72, axleR: -1.22, track: 1.56, wheelR: 0.345, wheelW: 0.215,
  susp: { freqF: 1.2, freqR: 1.35, damp: 0.32, travel: 0.2, arb: 12000, lever: 0.6 },
  steerLock: 0.58, brakeG: 1.0, brakeBias: 0.64,
  cdA: 0.62, drive: "rear", ...AUTO3, final: 2.75, stall: 1900,
  tank: 80, oilCap: 4.7, coolantCap: 15, latG: 1.05,
  engines: ["engine_v8", "engine_bigblock"], wheel: "wheel_15", defaultEngine: "engine_v8",
  rearDoor: "trunk",
  doorHinge: { driver: { open: 1.05 }, passenger: { open: 1.05 }, hood: { open: 0.9 }, trunk: { open: 1.15 } },
  body: {
    style: "sedan", twoDoor: true, front: { lamps: "quad", grille: "waterfall" }, face: "ardent", noseRake: -0.09, tail: "ribbed", vinylRoof: 0x2b2420, ornament: true,
    hw: 0.98, rockerY: 0.3, creaseY: 0.68, beltY: 0.91, hoodYFront: 0.85, hoodYRear: 0.92, roofY: 1.33, roofHw: 0.69,
    noseTaper: 0.04, tailTaper: 0.04, hoodCrown: 0.03,
    zNose: 2.78, zHoodRear: 0.68, zCowl: 0.6, zRoofFront: 0.02, zDoorFront: 0.46, zDoorRear: -0.84,
    zDoor2Rear: -1.22, zRoofRear: -1.4, zDeckFront: -1.74, zCabBack: -1.74, zTail: -2.68, deckY: 0.95,
    floorY: 0.38, archR: 0.45, bumperY: 0.47,
    seatX: 0.42, eyeY: 1.08, eyeZ: -0.38, seatY: 0.5, seatZ: -0.55, dashZ: 0.32, wheelDia: 0.39,
    seatRows: [-1.25],
    cargo: { x0: -0.7, x1: 0.7, y0: 0.5, y1: 0.9, z0: -2.58, z1: -1.84 },
    fuelCap: [0.98, 0.78, -2.2], engineZ: 1.45, engineY: 0.58, batteryPos: [0.62, 0.76, 2.05], radiatorZ: 2.45, radiatorY: 0.6,
    interior: 0x6a5a3c, dash: 0x2d2518, headliner: 0xc9bd9c,
  },
};

// The Meridian: a 1950 two-door in showroom condition with a V12 – one parked car in 500 (see vehicles/index.js).
const MERIDIAN = {
  type: "meridian", name: "Meridian Deluxe", make: "Meridian", year: 1950, pristine: true, cls: "car",
  mass: 1420, comH: 0.55,
  axleF: 1.5, axleR: -1.4, track: 1.5, wheelR: 0.36, wheelW: 0.21,
  susp: { freqF: 1.5, freqR: 1.65, damp: 0.42, travel: 0.2, arb: 16000, lever: 0.6 },
  steerLock: 0.72, brakeG: 1.25, brakeBias: 0.64,
  cdA: 0.6, drive: "rear", trans: "auto",
  gears: [2.9, 1.95, 1.42, 1.1, 0.86], reverse: 2.6, final: 3.3, stall: 2100, convMult: 1.9, driveEff: 0.9,
  tank: 75, oilCap: 8, coolantCap: 16, latG: 1.3,
  engines: ["engine_v12", "engine_bigblock"], wheel: "wheel_15ww", defaultEngine: "engine_v12",
  rearDoor: "trunk",
  doorHinge: { driver: { open: 1.12 }, passenger: { open: 1.12 }, hood: { open: 0.95 }, trunk: { open: 1.15 } },
  body: {
    style: "sedan", classic: true, twoDoor: true, gloss: true, front: { lamps: "classic" }, bumper: "classic",
    hw: 0.92, rockerY: 0.33, creaseY: 0.74, beltY: 1.0, hoodYFront: 0.92, hoodYRear: 1.0, roofY: 1.6, roofHw: 0.66,
    noseTaper: 0.16, noseLen: 0.85, tailTaper: 0.11, side: [0.09, 0.025, 0.006, 0, 0.012, 0.05],
    hoodCrown: 0.07, roofCrown: 0.11, roofCrownX: 0.06, deckDrop: 0.16,
    zNose: 2.45, zHoodRear: 0.95, zCowl: 0.86, zRoofFront: 0.3, zDoorFront: 0.74, zDoorRear: -0.5,
    zDoor2Rear: -1.0, zRoofRear: -1.08, zDeckFront: -1.45, zCabBack: -1.45, zTail: -2.5, deckY: 1.01,
    floorY: 0.4, archR: 0.47, bumperY: 0.46,
    seatX: 0.4, eyeY: 1.2, eyeZ: -0.1, seatY: 0.56, seatZ: -0.28, dashZ: 0.6, wheelDia: 0.44,
    seatRows: [-0.88],
    cargo: { x0: -0.66, x1: 0.66, y0: 0.55, y1: 0.95, z0: -2.38, z1: -1.58 },
    fuelCap: [0.905, 0.82, -2.0], engineZ: 1.5, engineY: 0.6, batteryPos: [0.58, 0.78, 1.95], radiatorZ: 2.15, radiatorY: 0.62,
    interior: 0x6e2a24, dash: 0x2a1614, headliner: 0xcdc3ad,
  },
};

// ── Pickups, utilities ───────────────────────────────────────────────────────────────────────────────────────────
export const PICKUP = {
  type: "pickup", name: "Brazos 150 pickup", make: "Brazos", year: 1978, cls: "truck",
  mass: 1850, comH: 0.78,
  axleF: 1.55, axleR: -1.45, track: 1.66, wheelR: 0.38, wheelW: 0.25,
  // Soft leaf-sprung half-ton: the body leans about 6° per g in a bend and noses down under braking
  susp: { freqF: 1.3, freqR: 1.45, damp: 0.32, travel: 0.27, arb: 5000, lever: 0.7 },
  steerLock: 0.6, brakeG: 1.05, brakeBias: 0.62,
  cdA: 0.78, drive: "rear", trans: "auto",
  gears: [2.52, 1.52, 1.0], reverse: 2.0, final: 3.42, stall: 1900, convMult: 1.7, driveEff: 0.86,
  tank: 75, oilCap: 5.5, coolantCap: 14,
  engines: ["engine_i6", "engine_v8", "engine_bigblock"], wheel: "wheel_16", defaultEngine: "engine_i6",
  rearDoor: "tailgate",
  doorHinge: { driver: { open: 1.15 }, passenger: { open: 1.15 }, hood: { open: 0.95 }, tailgate: { open: 1.5 } },
  body: {
    style: "pickup", front: { lamps: "round", grille: "bars" }, face: "brazos150", mirror: "truck",
    hw: 0.97, rockerY: 0.42, creaseY: 1.0, beltY: 1.27, hoodYFront: 1.17, hoodYRear: 1.27, roofY: 1.87, roofHw: 0.815,
    // Square-shouldered late-70s full-size: a nose only just softened at the corners so the grille runs fender to
    // fender, slab sides with a crisp character line, plain fender cut-outs hugging the tyres, a low-crowned hood / roof
    noseTaper: 0.03, noseLen: 0.45, tailTaper: 0.02, side: [0.055, 0.016, 0.006, 0, 0.01, 0.03], rolledArch: true, creaseHard: true,
    hoodCrown: 0.03, roofCrown: 0.03, roofCrownX: 0.03,
    zNose: 2.38, zHoodRear: 1.03, zCowl: 0.95, zRoofFront: 0.45, zDoorFront: 0.82, zDoorRear: -0.52,
    zRoofRear: -0.6, zCabBack: -0.62, zBedFront: -0.67, zTail: -2.42,
    floorY: 0.56, bedFloorY: 0.78, archR: 0.49, bumperY: 0.6,
    seatX: 0.42, eyeY: 1.5, eyeZ: -0.02, seatY: 0.8, seatZ: -0.2, dashZ: 0.72, wheelDia: 0.42,
    cargo: { x0: -0.8, x1: 0.8, y0: 0.79, y1: 1.7, z0: -2.36, z1: -0.74 },
    fuelCap: [0.975, 1.08, -0.95], engineZ: 1.5, engineY: 0.84, batteryPos: [0.62, 1.0, 1.95], radiatorZ: 2.17, radiatorY: 0.9,
    interior: 0x5b4030, dash: 0x33261d, headliner: 0xb9ad94,
  },
};

const POOP = derive(PICKUP, { type: "poopmobile", name: "The Poopmobile", year: 1969, skin: "poopmobile", fitsAs: "pickup" });

const ESCORT = derive(PICKUP, {
  type: "escort", name: "Brazos 150 escort truck", fitsAs: "pickup", paint: 0xd4d1c6, defaultEngine: "engine_v8",
  body: { escort: true },
});

const CREW = derive(PICKUP, {
  type: "crewcab", name: "Brazos 350 Crew Cab", year: 1983,
  mass: 2420, comH: 0.82, axleR: -2.3, ...MAN4, final: 3.54, stall: 1400, brakeG: 0.95, cdA: 0.92, latG: 0.95,
  susp: { freqF: 1.5, freqR: 1.8, damp: 0.33 },
  tank: 120, engines: ["engine_v8", "engine_bigblock", "engine_i6"], defaultEngine: "engine_v8",
  body: {
    crew: true, front: { lamps: "rect", grille: "bars" }, face: "brazos83", noseRake: 0.04,
    zDoorRear: -0.52, zDoor2Rear: -1.4, zRoofRear: -1.48, zCabBack: -1.5, zBedFront: -1.55, zTail: -3.6,
    seatRows: [-1.12], cargo: { x0: -0.8, x1: 0.8, y0: 0.79, y1: 1.7, z0: -3.54, z1: -1.62 },
    fuelCap: [0.975, 1.08, -1.85], interior: 0x3c4650, dash: 0x22272c, headliner: 0xa8aaa6,
  },
});

const PICKUP4 = derive(PICKUP, {
  type: "pickup4x4", name: "Brazos 150 Ridgeback 4x4", year: 1980,
  mass: 2150, comH: 0.94, wheelR: 0.415, wheelW: 0.3, drive: "4wd", ...MAN4, final: 4.1, stall: 1400, cdA: 0.95,
  susp: { freqF: 1.35, freqR: 1.5, damp: 0.32, travel: 0.3, arb: 7000 }, latG: 0.95, brakeG: 0.95,
  engines: ["engine_v8", "engine_i6", "engine_bigblock"], defaultEngine: "engine_v8", wheel: "wheel_16at",
  body: Object.assign(lift(PICKUP.body, 0.16), { front: { lamps: "rect", grille: "black" }, face: "ridgeback", archR: 0.62, rollBar: true, bullBar: true, mudflaps: true, bumper: "steel" }),
});

const MINI = {
  type: "minitruck", name: "Mesa compact pickup", make: "Mesa", year: 1981, cls: "truck",
  mass: 1210, comH: 0.66,
  axleF: 1.3, axleR: -1.28, track: 1.42, wheelR: 0.31, wheelW: 0.19,
  susp: { freqF: 1.5, freqR: 1.8, damp: 0.36, travel: 0.2, arb: 8000, lever: 0.58 },
  steerLock: 0.64, brakeG: 0.98, brakeBias: 0.64,
  cdA: 0.62, drive: "rear", ...MAN4, gears: [3.59, 2.15, 1.36, 1.0], reverse: 3.66, final: 3.9, stall: 1600,
  tank: 50, oilCap: 4.3, coolantCap: 8,
  engines: ["engine_i4", "engine_i4s"], wheel: "wheel_14", defaultEngine: "engine_i4",
  rearDoor: "tailgate",
  doorHinge: { driver: { open: 1.15 }, passenger: { open: 1.15 }, hood: { open: 0.95 }, tailgate: { open: 1.5 } },
  body: {
    style: "pickup", front: { lamps: "rect", grille: "black" }, face: "mesa", noseRake: 0.07, bumper: "chrome", mirror: "truck",
    hw: 0.82, rockerY: 0.36, creaseY: 0.78, beltY: 1.04, hoodYFront: 0.93, hoodYRear: 1.04, roofY: 1.55, roofHw: 0.68,
    noseTaper: 0.05, noseLen: 0.6, tailTaper: 0.02, side: [0.06, 0.015, 0.004, 0, 0.008, 0.03], creaseHard: true,
    hoodCrown: 0.03, roofCrown: 0.03, roofCrownX: 0.03,
    zNose: 2.1, zHoodRear: 1.0, zCowl: 0.93, zRoofFront: 0.42, zDoorFront: 0.8, zDoorRear: -0.38,
    zRoofRear: -0.46, zCabBack: -0.48, zBedFront: -0.53, zTail: -2.3,
    floorY: 0.47, bedFloorY: 0.66, archR: 0.44, bumperY: 0.5,
    seatX: 0.36, eyeY: 1.3, eyeZ: -0.0, seatY: 0.68, seatZ: -0.15, dashZ: 0.68, wheelDia: 0.38,
    cargo: { x0: -0.66, x1: 0.66, y0: 0.67, y1: 1.4, z0: -2.24, z1: -0.6 },
    fuelCap: [0.83, 0.86, -1.2], engineZ: 1.5, engineY: 0.66, batteryPos: [0.52, 0.82, 1.82], radiatorZ: 1.92, radiatorY: 0.7,
    interior: 0x4b4945, dash: 0x1f1f20, headliner: 0x9c9a93,
  },
};

const SUV = derive(PICKUP, {
  type: "suv", name: "Brazos Cimarron 4x4", year: 1980,
  mass: 2200, comH: 0.88, axleF: 1.55, axleR: -1.08, wheelR: 0.405, wheelW: 0.28, drive: "4wd", ...AUTO3, final: 3.5, stall: 1800,
  cdA: 1.0, latG: 0.95, susp: { freqF: 1.35, freqR: 1.5, travel: 0.28 }, tank: 120,
  engines: ["engine_v8", "engine_i6", "engine_bigblock"], defaultEngine: "engine_v8", wheel: "wheel_16at",
  rearDoor: "liftgate", doorHinge: { tailgate: null, liftgate: { open: 1.3 } },
  body: Object.assign(lift(PICKUP.body, 0.1), {
    style: "wagon", rear: "liftgate", front: { lamps: "rect", grille: "bars" }, face: "cimarron", roofColor: 0xe9e4d6,
    zTail: -2.52, zRoofRear: -2.34, zDeckFront: -2.45, zCabBack: -2.45, deckY: 1.37, archR: 0.6, mudflaps: true, roofRack: true, spare: "inside",
    bays: [{ z0: -0.58, z1: -1.72, kind: "glass" }], seatRows: [-1.15],
    cargo: { x0: -0.8, x1: 0.8, y0: 0.9, y1: 1.75, z0: -2.45, z1: -1.5 },
    fuelCap: [0.975, 1.15, -1.95], interior: 0x6a4a2f, dash: 0x30241a,
  }),
});

const SCOUT = {
  type: "scout", name: "Trailmaster utility", make: "Trailmaster", year: 1976, cls: "truck",
  mass: 1680, comH: 0.86,
  axleF: 1.28, axleR: -1.08, track: 1.5, wheelR: 0.405, wheelW: 0.28,
  susp: { freqF: 1.55, freqR: 1.7, damp: 0.3, travel: 0.28, arb: 6000, lever: 0.5 },
  steerLock: 0.62, brakeG: 0.92, brakeBias: 0.62,
  cdA: 0.95, drive: "4wd", ...MAN4, gears: [4.02, 2.41, 1.41, 1.0], reverse: 4.73, final: 3.73, stall: 1400, latG: 0.9,
  tank: 72, oilCap: 5.5, coolantCap: 12,
  engines: ["engine_i6", "engine_v8"], wheel: "wheel_16at", defaultEngine: "engine_i6",
  rearDoor: "liftgate",
  doorHinge: { driver: { open: 1.2 }, passenger: { open: 1.2 }, hood: { open: 1.0 }, liftgate: { open: 1.3 } },
  body: {
    style: "wagon", rear: "liftgate", front: { lamps: "round", grille: "painted" }, face: "trailmaster", bumper: "steel", mirror: "truck",
    hw: 0.88, rockerY: 0.55, creaseY: 0.98, beltY: 1.2, hoodYFront: 1.13, hoodYRear: 1.2, roofY: 1.86, roofHw: 0.82,
    noseTaper: 0.02, noseLen: 0.4, tailTaper: 0.01, side: [0.02, 0.005, 0, 0, 0.004, 0.012], rolledArch: true, creaseHard: true,
    hoodCrown: 0.02, roofCrown: 0.012, roofCrownX: 0.015,
    zNose: 2.02, zHoodRear: 0.86, zCowl: 0.8, zRoofFront: 0.42, zDoorFront: 0.7, zDoorRear: -0.42,
    zRoofRear: -2.08, zDeckFront: -2.16, zCabBack: -2.16, zTail: -2.22, deckY: 1.2,
    bays: [{ z0: -0.48, z1: -1.52, kind: "glass" }],
    floorY: 0.62, archR: 0.55, bumperY: 0.66, spare: "rear", mudflaps: true,
    seatX: 0.4, eyeY: 1.52, eyeZ: -0.18, seatY: 0.86, seatZ: -0.35, dashZ: 0.58, wheelDia: 0.42, buckets: true,
    seatRows: [-1.2],
    cargo: { x0: -0.72, x1: 0.72, y0: 0.68, y1: 1.6, z0: -2.12, z1: -1.55 },
    fuelCap: [0.885, 1.05, -1.85], engineZ: 1.4, engineY: 0.76, batteryPos: [0.55, 0.88, 1.75], radiatorZ: 1.82, radiatorY: 0.86,
    interior: 0x2d2a27, dash: 0x2b2a28, headliner: 0x8f8b84,
  },
};

// ── Vans ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const VAN = {
  type: "van", name: "Brazos Econo van", make: "Brazos", year: 1980, cls: "van",
  mass: 2080, comH: 0.86,
  axleF: 1.62, axleR: -1.9, track: 1.7, wheelR: 0.38, wheelW: 0.25,
  susp: { freqF: 1.4, freqR: 1.6, damp: 0.33, travel: 0.22, arb: 9000, lever: 0.55 },
  steerLock: 0.62, brakeG: 0.95, brakeBias: 0.62,
  cdA: 1.15, drive: "rear", ...AUTO3, final: 3.5, stall: 1800, latG: 0.85,
  tank: 85, oilCap: 5.5, coolantCap: 15,
  engines: ["engine_i6", "engine_v8", "engine_bigblock"], wheel: "wheel_16", defaultEngine: "engine_i6",
  rearDoor: "rear", rearLabel: "Rear doors", cargoName: "Cargo area",
  doorHinge: { driver: { open: 1.2 }, passenger: { open: 1.2 }, hood: { open: 0.85 }, rear: { open: 1.6 } },
  body: {
    style: "wagon", rear: "barn", front: { lamps: "rect", grille: "bars" }, face: "econo", noseRake: 0.1, mirror: "west",
    hw: 1.0, rockerY: 0.44, creaseY: 0.98, beltY: 1.2, hoodYFront: 1.1, hoodYRear: 1.2, roofY: 2.06, roofHw: 0.93, winTop: 1.72,
    noseTaper: 0.07, noseLen: 0.55, tailTaper: 0.02, side: [0.05, 0.012, 0.004, 0, 0.004, 0.02], creaseHard: true,
    hoodCrown: 0.04, roofCrown: 0.02, roofCrownX: 0.04,
    zNose: 2.42, zHoodRear: 1.78, zCowl: 1.7, zRoofFront: 1.1, zDoorFront: 1.55, zDoorRear: 0.62,
    zRoofRear: -2.6, zDeckFront: -2.64, zCabBack: -2.64, zTail: -2.67, deckY: 1.2,
    bays: [{ z0: 0.56, z1: -0.62, kind: "panel", slider: true }, { z0: -0.68, z1: -2.3, kind: "panel" }],
    floorY: 0.58, archR: 0.52, bumperY: 0.58,
    seatX: 0.48, eyeY: 1.54, eyeZ: 0.95, seatY: 0.86, seatZ: 0.78, dashZ: 1.42, wheelDia: 0.42, wheelTilt: 0.62, buckets: true,
    cargo: { x0: -0.85, x1: 0.85, y0: 0.6, y1: 1.85, z0: -2.55, z1: 0.3 },
    fuelCap: [1.0, 1.0, -1.25], engineZ: 1.95, engineY: 0.72, batteryPos: [-0.6, 0.84, 2.15], radiatorZ: 2.28, radiatorY: 0.8,
    interior: 0x3b3b3c, dash: 0x252526, headliner: 0x9a9894, cargoBay: true,
  },
};

const VANW = derive(VAN, {
  type: "vanwindow", name: "Brazos Club Wagon", fitsAs: "van", mass: 2250, defaultEngine: "engine_v8", cargoName: "Luggage space",
  body: {
    bays: [{ z0: 0.56, z1: -0.62, kind: "glass", slider: true }, ...baysFrom(-0.68, 2, 0.76, 0.06)],
    seatRows: [-0.35, -1.3], cargoBay: false, twoTone: 0xd8d2c2,
    cargo: { x0: -0.85, x1: 0.85, y0: 0.6, y1: 1.5, z0: -2.55, z1: -1.85 },
    interior: 0x5a4632, dash: 0x2a2018, headliner: 0xbcb3a0,
  },
});

const MEDVAN = derive(VAN, {
  type: "medvan", name: "Brazos medical van", fitsAs: "van", paint: 0xe9e7e1, kept: true,
  mass: 2650, comH: 0.98, cdA: 1.4, defaultEngine: "engine_v8", cargoName: "Patient compartment",
  body: {
    roofY: 2.62, wsDrop: 0.5, winTop: 1.72, roofCrown: 0.01, medical: true,
    bays: [{ z0: 0.56, z1: -0.62, kind: "panel", slider: true }, { z0: -0.68, z1: -1.5, kind: "glass" }, { z0: -1.56, z1: -2.3, kind: "panel" }],
    cargo: { x0: -0.85, x1: 0.85, y0: 0.6, y1: 2.3, z0: -2.55, z1: 0.3 },
  },
});

// ── Trucks ───────────────────────────────────────────────────────────────────────────────────────────────────────
// One-ton regular cab on a cab-and-chassis: stake bed / wrecker
const ONE_TON = derive(PICKUP, {
  year: 1979, cls: "truck",
  mass: 2900, comH: 0.86, axleF: 1.55, axleR: -1.78, track: 1.7, wheelR: 0.385, wheelW: 0.21, dual: true,
  ...MAN4, gears: [6.69, 3.34, 1.66, 1.0], reverse: 8.26, final: 4.1, stall: 1300, cdA: 1.25, brakeG: 0.82, latG: 0.85, steerRate: 0.85,
  susp: { freqF: 1.55, freqR: 1.95, damp: 0.32, travel: 0.2, arb: 12000 },
  tank: 120, engines: ["engine_v8", "engine_bigblock", "engine_i6"], defaultEngine: "engine_v8", wheel: "wheel_16d",
  rearDoor: null, doorHinge: { tailgate: null },
  body: { style: "cab", front: { lamps: "rect", grille: "bars" }, face: "brazos83", noseRake: 0.04, bumper: "steel", mirror: "west", zTail: -3.45, zBedFront: undefined },
});
const FLATBED = derive(ONE_TON, {
  type: "flatbed", name: "Brazos 350 stake bed", cargoName: "Stake bed",
  body: {
    module: { type: "stake", z0: -0.78, z1: -3.45, hw: 1.12, floorY: 1.0, rail: 0.72 },
    cargo: { x0: -1.05, x1: 1.05, y0: 1.02, y1: 1.75, z0: -3.4, z1: -0.82 },
    fuelCap: [0.975, 1.08, -0.4],
  },
});
const TOW = derive(ONE_TON, {
  type: "towtruck", name: "Brazos 450 wrecker", mass: 3600, comH: 0.92, final: 4.56, paint: 0xd4d1c6, cargoName: "Wrecker deck",
  engines: ["engine_bigblock", "engine_v8"], defaultEngine: "engine_bigblock",
  body: {
    module: { type: "wrecker", z0: -0.78, z1: -3.45, hw: 1.05, floorY: 0.98 }, beacon: true,
    cargo: { x0: -0.45, x1: 0.45, y0: 1.0, y1: 1.5, z0: -2.0, z1: -0.9 },
    fuelCap: [0.975, 1.08, -0.4],
  },
});

// Medium-duty conventional: box truck / water truck. The hood and fenders are narrower than the cab.
const MEDIUM = {
  make: "Brazos", year: 1981, cls: "heavy",
  mass: 7400, comH: 1.22,
  axleF: 2.78, axleR: -2.62, track: 1.98, wheelR: 0.5, wheelW: 0.26, dual: true,
  susp: { freqF: 1.5, freqR: 1.75, damp: 0.3, travel: 0.17, arb: 40000, lever: 0.5 },
  steerLock: 0.6, brakeG: 0.55, brakeBias: 0.42,
  cdA: 5.2, drive: "rear", trans: "manual", gears: [7.51, 4.2, 2.45, 1.48, 1.0], reverse: 7.6, final: 5.29, stall: 1100, convMult: 1, driveEff: 0.88,
  tank: 210, oilCap: 18, coolantCap: 38, latG: 0.62, steerRate: 0.6,
  engines: ["engine_diesel", "engine_bigblock"], wheel: "wheel_225", defaultEngine: "engine_diesel",
  doorHinge: { driver: { open: 1.2 }, passenger: { open: 1.2 }, hood: { open: 0.9 } },
  body: {
    style: "cab", front: { lamps: "round", grille: "heavy", fenders: true }, bumper: "heavy", mirror: "west",
    hw: 1.0, hoodHw: 0.72, rockerY: 0.82, creaseY: 1.4, beltY: 1.68, hoodYFront: 1.55, hoodYRear: 1.66, roofY: 2.5, roofHw: 0.9,
    noseTaper: 0.06, noseLen: 0.5, tailTaper: 0.0, side: [0.04, 0.01, 0.003, 0, 0.006, 0.02], creaseHard: true,
    hoodCrown: 0.05, roofCrown: 0.03, roofCrownX: 0.05,
    zNose: 3.62, zHoodRear: 1.92, zCowl: 1.84, zBodyFront: 1.86, zRoofFront: 1.36, zDoorFront: 1.7, zDoorRear: 0.78,
    zRoofRear: 0.66, zCabBack: 0.64, zTail: -4.7,
    floorY: 0.98, archR: 0.62, bumperY: 0.74,
    seatX: 0.5, eyeY: 2.0, eyeZ: 1.0, seatY: 1.34, seatZ: 0.86, dashZ: 1.56, wheelDia: 0.5, wheelTilt: 0.72,
    fuelCap: [1.04, 0.95, 1.2], engineZ: 2.75, engineY: 1.0, batteryPos: [0.55, 1.2, 3.05], radiatorZ: 3.32, radiatorY: 1.18,
    interior: 0x3a3d40, dash: 0x23262a, headliner: 0x8d8f8c,
  },
};
const BOX = derive(MEDIUM, {
  type: "boxtruck", name: "Brazos 700 box truck", rearDoor: "rollup", rearLabel: "Roll-up door", cargoName: "Box",
  doorHinge: { rollup: { open: 1 } },
  body: {
    module: { type: "box", z0: 0.5, z1: -4.7, hw: 1.24, floorY: 1.22, top: 3.45 },
    cargo: { x0: -1.15, x1: 1.15, y0: 1.24, y1: 3.3, z0: -4.6, z1: 0.4 },
  },
});
const WATER = derive(MEDIUM, {
  type: "watertruck", name: "Brazos 700 water truck", mass: 10400, comH: 1.36, brakeG: 0.5, rearDoor: null, cargoName: "Catwalk",
  body: {
    module: { type: "tank", z0: 0.46, z1: -4.5, hw: 1.08, floorY: 1.2, top: 2.55 },
    cargo: { x0: -0.35, x1: 0.35, y0: 1.22, y1: 1.6, z0: -4.62, z1: -4.45 },
    zTail: -4.72,
  },
});

const BUS = {
  type: "bus", name: "Westward school bus", make: "Westward", year: 1982, cls: "heavy", paint: 0xe5a014, kept: true,
  mass: 9600, comH: 1.32,
  axleF: 4.0, axleR: -2.05, track: 2.02, wheelR: 0.5, wheelW: 0.26, dual: true,
  susp: { freqF: 1.25, freqR: 1.45, damp: 0.3, travel: 0.17, arb: 50000, lever: 0.5 },
  steerLock: 0.62, brakeG: 0.52, brakeBias: 0.42,
  cdA: 6.2, drive: "rear", trans: "auto", gears: [3.49, 1.86, 1.41, 1.0, 0.75], reverse: 5.03, final: 5.57, stall: 1400, convMult: 1.7, driveEff: 0.84,
  tank: 230, oilCap: 20, coolantCap: 45, latG: 0.55, steerRate: 0.55,
  engines: ["engine_diesel", "engine_bigblock"], wheel: "wheel_225", defaultEngine: "engine_diesel",
  rearDoor: null, cargoName: "Back seats",
  doorHinge: { driver: { open: 1.2 }, passenger: { open: 1.45 }, hood: { open: 0.9 } },
  body: {
    style: "wagon", rear: "bus", front: { lamps: "round", grille: "heavy", fenders: true }, bumper: "heavy", mirror: "west", schoolBus: true,
    hw: 1.22, hoodHw: 0.74, rockerY: 0.66, creaseY: 1.15, beltY: 1.68, hoodYFront: 1.46, hoodYRear: 1.56, roofY: 2.98, roofHw: 1.12, winTop: 2.42,
    noseTaper: 0.06, noseLen: 0.45, tailTaper: 0.05, side: [0.03, 0.008, 0.002, 0, 0.004, 0.012], creaseHard: true,
    hoodCrown: 0.05, roofCrown: 0.02, roofCrownX: 0.12, wsDrop: 0.32, rearDrop: 0.3,
    zNose: 5.05, zHoodRear: 3.86, zCowl: 3.8, zBodyFront: 3.84, zRoofFront: 3.6, zDoorFront: 3.62, zDoorRear: 2.92,
    zRoofRear: -5.55, zDeckFront: -5.6, zCabBack: -5.6, zTail: -5.64, deckY: 1.68,
    bays: [{ z0: 2.86, z1: 2.3, kind: "glass" }, ...baysFrom(2.18, 9, 0.66, 0.1)],
    floorY: 0.92, archR: 0.62, bumperY: 0.7,
    seatX: 0.62, eyeY: 1.98, eyeZ: 2.98, seatY: 1.3, seatZ: 2.82, dashZ: 3.45, wheelDia: 0.52, wheelTilt: 1.05,
    busSeats: true, seatRows: [],
    cargo: { x0: -1.05, x1: 1.05, y0: 0.95, y1: 1.6, z0: -5.45, z1: -4.75 },
    fuelCap: [1.22, 1.0, -0.6], engineZ: 4.5, engineY: 0.92, batteryPos: [-0.55, 1.15, 4.65], radiatorZ: 4.82, radiatorY: 1.12,
    interior: 0x3e5a3c, dash: 0x2a2c2d, headliner: 0xd8d6cc,
  },
};

const SEMI = {
  type: "semi", name: "Cordell 9600 tractor", make: "Cordell", year: 1979, cls: "heavy",
  mass: 8200, comH: 1.22,
  axleF: 2.95, axleR: -2.62, tandem: 1.32, track: 2.04, wheelR: 0.52, wheelW: 0.27, dual: true,
  susp: { freqF: 1.35, freqR: 1.6, damp: 0.3, travel: 0.16, arb: 55000, lever: 0.5 },
  steerLock: 0.58, brakeG: 0.55, brakeBias: 0.35,
  cdA: 5.6, drive: "rear", trans: "manual",
  gears: [12.8, 9.25, 6.76, 4.9, 3.58, 2.61, 1.89, 1.38, 1.0, 0.73], reverse: 12.5, final: 3.7, stall: 900, convMult: 1, driveEff: 0.86,
  tank: 570, oilCap: 38, coolantCap: 60, latG: 0.6, steerRate: 0.55,
  engines: ["engine_diesel_hd"], wheel: "wheel_225", defaultEngine: "engine_diesel_hd",
  rearDoor: null, cargoName: "Deck plate",
  doorHinge: { driver: { open: 1.2 }, passenger: { open: 1.2 }, hood: { open: 1.1 } },
  body: {
    style: "cab", front: { lamps: "rect", grille: "semi", fenders: true }, bumper: "heavy", mirror: "west", stacks: true, visor: true,
    hw: 1.2, hoodHw: 0.78, rockerY: 1.04, creaseY: 1.55, beltY: 1.94, hoodYFront: 1.74, hoodYRear: 1.86, roofY: 2.9, roofHw: 1.06,
    noseTaper: 0.05, noseLen: 0.4, tailTaper: 0, side: [0.03, 0.008, 0.002, 0, 0.004, 0.015], creaseHard: true,
    hoodCrown: 0.06, roofCrown: 0.03, roofCrownX: 0.06,
    zNose: 3.72, zHoodRear: 1.66, zCowl: 1.58, zBodyFront: 1.6, zRoofFront: 1.12, zDoorFront: 1.46, zDoorRear: 0.5,
    zRoofRear: 0.38, zCabBack: 0.36, zTail: -3.85,
    module: { type: "fifth", z0: 0.3, z1: -3.85, hw: 1.2, floorY: 1.15, sleeper: { z0: 0.34, z1: -1.12, top: 3.2 } },
    floorY: 1.18, archR: 0.64, bumperY: 0.84,
    seatX: 0.55, eyeY: 2.26, eyeZ: 0.75, seatY: 1.6, seatZ: 0.62, dashZ: 1.35, wheelDia: 0.52, wheelTilt: 0.9, buckets: true,
    cargo: { x0: -0.55, x1: 0.55, y0: 1.18, y1: 1.6, z0: -1.75, z1: -1.25 },
    fuelCap: [1.28, 1.25, -0.2], engineZ: 2.6, engineY: 1.1, batteryPos: [-0.6, 1.4, 3.2], radiatorZ: 3.42, radiatorY: 1.4,
    interior: 0x6b4630, dash: 0x2b211b, headliner: 0xb59d7c,
  },
};

// Order = the dev menu / gallery order. Ids already in saves never change: pickup, poopmobile, sedan, meridian.
export const ROSTER = [
  SEDAN, WAGON, TAXI, HATCH, FULLSIZE, POLICE, ESTATE, COUPE, MERIDIAN,
  PICKUP, POOP, ESCORT, CREW, PICKUP4, MINI, SUV, SCOUT,
  VAN, VANW, MEDVAN,
  FLATBED, TOW, BOX, WATER, BUS, SEMI,
];
