// Long Haul – vehicle components: item definitions (merged into ITEMS by items.js), engine specs and
// compatibility rules. The meshes live in partmeshes.js (same mesh loose in the world and installed).
import { makePartMesh } from "./partmeshes.js";
import { VEHICLES } from "./defs.js";

// Engine specs. torque: [rpm, Nm] full-throttle curve. heat: °C/s added at idle / full load. oilUse: L per hour at
// cruise when healthy. fuel: L/h at idle and brake-specific consumption (L per kWh).
export const ENGINES = {
  engine_i6: {
    label: "4.9 L inline six", idle: 650, redline: 4200, inertia: 0.28,
    torque: [[400, 180], [650, 255], [1200, 310], [2000, 340], [2800, 322], [3400, 275], [4000, 205], [4400, 120], [4800, 0]],
    heat: [0.34, 1.55], oilUse: 0.05, fuelIdle: 1.3, bsfc: 0.36,
  },
  engine_v8: {
    label: "5.8 L V8", idle: 700, redline: 4800, inertia: 0.3, cyl: 8,
    torque: [[400, 220], [700, 300], [1500, 380], [2400, 405], [3200, 385], [4000, 325], [4600, 245], [5000, 150], [5400, 0]],
    heat: [0.4, 1.8], oilUse: 0.06, fuelIdle: 1.8, bsfc: 0.4,
  },
  engine_bigblock: {
    label: "7.5 L big-block V8", idle: 750, redline: 5200, inertia: 0.34, cyl: 8,
    torque: [[400, 250], [800, 350], [1600, 430], [2600, 465], [3600, 450], [4400, 400], [5000, 300], [5400, 160], [5800, 0]],
    heat: [0.45, 2.0], oilUse: 0.07, fuelIdle: 2.2, bsfc: 0.42,
  },
  // The Meridian's hand-built V12: smooth, eager to rev and much stronger than anything else on the road. cyl: firing
  // order for the engine sound (audio.js; six when absent)
  engine_v12: {
    label: "6.0 L V12", idle: 700, redline: 7200, inertia: 0.22, cyl: 12,
    torque: [[400, 260], [700, 360], [1500, 470], [2500, 545], [3500, 590], [4500, 600], [5500, 575], [6500, 520], [7200, 440], [7600, 0]],
    heat: [0.32, 1.5], oilUse: 0.03, fuelIdle: 2.0, bsfc: 0.38,
  },
  engine_i4: {
    label: "2.3 L inline four", idle: 800, redline: 5400, inertia: 0.16, cyl: 4,
    torque: [[500, 90], [800, 122], [1500, 150], [2600, 170], [3600, 166], [4600, 146], [5200, 120], [5600, 80], [6000, 0]],
    heat: [0.26, 1.25], oilUse: 0.035, fuelIdle: 0.9, bsfc: 0.33,
  },
  // Small four for the Kestrel and anything else that will take it
  engine_i4s: {
    label: "1.6 L inline four", idle: 850, redline: 6000, inertia: 0.12, cyl: 4,
    torque: [[500, 62], [900, 92], [1800, 112], [3000, 126], [4000, 124], [5000, 112], [5800, 92], [6300, 60], [6600, 0]],
    heat: [0.24, 1.15], oilUse: 0.03, fuelIdle: 0.7, bsfc: 0.32,
  },
  engine_v6: {
    label: "3.8 L V6", idle: 700, redline: 4800, inertia: 0.22, cyl: 6,
    torque: [[450, 160], [700, 215], [1500, 265], [2400, 285], [3200, 272], [4000, 235], [4600, 180], [5000, 110], [5400, 0]],
    heat: [0.3, 1.4], oilUse: 0.04, fuelIdle: 1.1, bsfc: 0.35,
  },
  // Medium-duty diesel (box truck, water truck, school bus): slow, heavy, governed, enormous low-down pull
  engine_diesel: {
    label: "7.8 L diesel six", idle: 650, redline: 2800, inertia: 0.9, cyl: 6, diesel: true,
    torque: [[400, 360], [650, 520], [1000, 640], [1500, 720], [2000, 700], [2400, 640], [2700, 560], [2900, 200], [3000, 0]],
    heat: [0.32, 1.35], oilUse: 0.08, fuelIdle: 1.8, bsfc: 0.25,
  },
  // Heavy-duty highway diesel (the Cordell tractor)
  engine_diesel_hd: {
    label: "14 L diesel six", idle: 600, redline: 2100, inertia: 2.2, cyl: 6, diesel: true,
    torque: [[350, 900], [600, 1300], [1000, 1750], [1300, 1900], [1600, 1820], [1800, 1680], [2000, 1450], [2150, 400], [2250, 0]],
    heat: [0.3, 1.25], oilUse: 0.12, fuelIdle: 2.6, bsfc: 0.22,
  },
};

export function torqueAt(spec, rpm) {
  const c = spec.torque;
  if (rpm <= c[0][0]) return c[0][1] * Math.max(0, rpm / c[0][0]);
  for (let i = 1; i < c.length; i++) {
    if (rpm <= c[i][0]) { const t = (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t; }
  }
  return 0;
}

const mesh = (type) => (item) => makePartMesh(type, item);

// `fits` lists are filled in below from the vehicle catalogue (each vehicle names the engines and wheels it takes)
const part = (o) => ({ kind: "part", pocket: false, fits: [], ...o });
export const COMPONENT_ITEMS = {
  engine_i4s: part({ name: "1.6 L four-cylinder engine", icon: "⚙", mass: 105, size: [0.52, 0.6, 0.6], price: 340, slot: "engine", makeMesh: mesh("engine_i4s") }),
  engine_i4: part({ name: "Four-cylinder engine", icon: "⚙", mass: 140, size: [0.56, 0.66, 0.7], price: 420, slot: "engine", makeMesh: mesh("engine_i4") }),
  engine_v6: part({ name: "V6 engine", icon: "⚙", mass: 175, size: [0.66, 0.68, 0.72], price: 560, slot: "engine", makeMesh: mesh("engine_v6") }),
  engine_i6: part({ name: "Inline-six engine", icon: "⚙", mass: 210, size: [0.62, 0.74, 0.98], price: 620, slot: "engine", makeMesh: mesh("engine_i6") }),
  engine_v8: part({ name: "V8 engine", icon: "⚙", mass: 250, size: [0.74, 0.74, 0.86], price: 950, slot: "engine", makeMesh: mesh("engine_v8") }),
  // Roadblock crews' pursuit cars run this so they can run the player down; strip one from a wreck to keep it.
  engine_bigblock: part({ name: "Big-block V8", icon: "⚙", mass: 290, size: [0.78, 0.76, 0.9], price: 1600, slot: "engine", makeMesh: mesh("engine_bigblock") }),
  engine_v12: part({ name: "V12 engine", icon: "⚙", mass: 230, size: [0.72, 0.7, 1.0], price: 6500, slot: "engine", makeMesh: mesh("engine_v12") }),
  engine_diesel: part({ name: "Diesel six (7.8 L)", icon: "⚙", mass: 640, size: [0.78, 1.0, 1.3], price: 3800, slot: "engine", makeMesh: mesh("engine_diesel") }),
  engine_diesel_hd: part({ name: "Diesel six (14 L)", icon: "⚙", mass: 1180, size: [0.92, 1.18, 1.6], price: 9500, slot: "engine", makeMesh: mesh("engine_diesel_hd") }),
  battery: part({ name: "Battery", icon: "🔋", mass: 17, size: [0.19, 0.22, 0.28], price: 85, slot: "battery", makeMesh: mesh("battery") }),
  radiator: part({ name: "Radiator", icon: "♨", mass: 11, size: [0.68, 0.5, 0.12], price: 140, slot: "radiator", makeMesh: mesh("radiator") }),
  // Wheels. grip multiplies the tyre's friction, loose its friction on dirt / gravel / sand, peak its slip angle
  wheel_13: part({ name: "13\" small car wheel", icon: "⭕", mass: 14, size: [0.57, 0.18, 0.57], price: 60, slot: "wheel", radius: 0.285, width: 0.17, peak: 0.95, makeMesh: mesh("wheel_13") }),
  wheel_14: part({ name: "14\" car wheel", icon: "⭕", mass: 18, size: [0.62, 0.21, 0.62], price: 75, slot: "wheel", radius: 0.31, width: 0.2, makeMesh: mesh("wheel_14") }),
  wheel_15: part({ name: "15\" car wheel", icon: "⭕", mass: 21, size: [0.69, 0.22, 0.69], price: 90, slot: "wheel", radius: 0.345, width: 0.215, makeMesh: mesh("wheel_15") }),
  wheel_15ww: part({ name: "15\" whitewall wheel", icon: "⭕", mass: 21, size: [0.72, 0.21, 0.72], price: 320, slot: "wheel", radius: 0.36, width: 0.21, grip: 1.15, makeMesh: mesh("wheel_15ww") }),
  wheel_16: part({ name: "16\" truck wheel", icon: "⭕", mass: 29, size: [0.76, 0.26, 0.76], price: 110, slot: "wheel", radius: 0.38, width: 0.25, makeMesh: mesh("wheel_16") }),
  wheel_16d: part({ name: "16\" dually wheel", icon: "⭕", mass: 31, size: [0.77, 0.22, 0.77], price: 130, slot: "wheel", radius: 0.385, width: 0.21, grip: 0.98, makeMesh: mesh("wheel_16d") }),
  wheel_16at: part({ name: "16\" all-terrain wheel", icon: "⭕", mass: 36, size: [0.83, 0.3, 0.83], price: 180, slot: "wheel", radius: 0.415, width: 0.3, grip: 0.95, loose: 1.22, peak: 1.15, makeMesh: mesh("wheel_16at") }),
  wheel_225: part({ name: "22.5\" heavy truck wheel", icon: "⭕", mass: 95, size: [1.04, 0.27, 1.04], price: 420, slot: "wheel", radius: 0.52, width: 0.27, grip: 0.9, peak: 1.2, makeMesh: mesh("wheel_225") }),
};
for (const [type, d] of Object.entries(VEHICLES)) {
  if (d.fitsAs) continue;
  for (const id of d.engines) COMPONENT_ITEMS[id]?.fits.push(type);
  for (const id of new Set([d.wheel, ...(d.wheels || [])])) COMPONENT_ITEMS[id]?.fits.push(type);
  COMPONENT_ITEMS.battery.fits.push(type); COMPONENT_ITEMS.radiator.fits.push(type);
}

// Containers the vehicle targets accept: item type → what it pours and its capacity when the instance has no qty
export const FLUID_ITEMS = {
  fuelcan: { fluid: "fuel", cap: 10 }, jerrycan: { fluid: "fuel", cap: 20 },
  oil: { fluid: "oil", cap: 1 }, oiljug: { fluid: "oil", cap: 4 },
  coolant: { fluid: "coolant", cap: 4 }, water: { fluid: "water", cap: 0.5 }, waterjug: { fluid: "water", cap: 4 },
};

const slotKind = (slot) => (slot.startsWith("wheel") ? "wheel" : slot);

// null when `item` may be installed in `slot` of a vehicle of `vehicleType`, otherwise the reason it cannot
export function fitProblem(vehicleType, slot, item) {
  const def = item && COMPONENT_ITEMS[item.type];
  if (!def) return "That is not a vehicle part";
  if (def.slot !== slotKind(slot)) return `${def.name} does not go there`;
  if (!def.fits.includes(VEHICLES[vehicleType]?.fitsAs || vehicleType)) return `${def.name} does not fit the ${VEHICLES[vehicleType]?.name || vehicleType}`;
  return null;
}
export const fits = (vehicleType, slot, item) => fitProblem(vehicleType, slot, item) === null;

let uid = 1;
// Fresh component instance. Engines/radiators/wheels carry cond 0..100; batteries also carry charge 0..100;
// wheels carry flat.
export function makeComponent(type, cond = 100, extra = {}) {
  const it = { id: extra.id || "C" + (uid++).toString(36), type, cond };
  if (type === "battery") it.charge = extra.charge ?? 100;
  if (COMPONENT_ITEMS[type]?.slot === "wheel") it.flat = !!extra.flat;
  return it;
}

export function partNote(item) {
  if (!item) return "missing";
  const def = COMPONENT_ITEMS[item.type];
  const c = item.cond ?? 100;
  if (def.slot === "wheel") return item.flat ? "flat" : c < 25 ? "bald" : c < 55 ? "worn" : "good tread";
  if (def.slot === "battery") {
    const ch = Math.min(item.charge ?? 100, c);
    return ch < 8 ? "dead" : ch < 30 ? `weak (${Math.round(ch)}%)` : `charge ${Math.round(ch)}%`;
  }
  if (def.slot === "radiator") return c < 20 ? "leaking badly" : c < 50 ? "seeping" : "sound";
  return c <= 0 ? "seized" : c < 25 ? "knocking" : c < 55 ? "tired" : "healthy";
}
