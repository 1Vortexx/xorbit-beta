import { n2, smooth } from "../../js/world/base.js";

export const TOWN = { start: 188, end: 485, fuelX: -20, fuelZ: 267 };
export const ROUTE = { start: -326, end: 820, left: -520, right: 520 };

export function roadX(z) {
  const before = 24 * (1 - smooth(-210, 165, z)) + 13 * Math.sin((z + 155) * 0.017) * (1 - smooth(-140, 162, z));
  return before + 21 * smooth(470, 670, z) - 44 * smooth(660, 820, z);
}

export function roadDir(z) {
  const slope = (roadX(z + 1) - roadX(z - 1)) * 0.5;
  const length = Math.hypot(slope, 1);
  return { x: slope / length, z: 1 / length };
}

export function roadY(z) {
  return 2.1 + 3.5 * (1 - smooth(-230, 105, z)) + 3.4 * smooth(470, 770, z)
    - 0.65 * Math.exp(-(((z + 5) / 64) ** 2));
}

export function washX(z) {
  return -33 + 12 * Math.sin(z * 0.019);
}

function mesa(x, z, cx, cz, width, depth, height) {
  const dx = (x - cx) / width;
  const dz = (z - cz) / depth;
  const angle = Math.atan2(dz, dx);
  const ribs = Math.cos(angle * 7 + cz) * 0.037 + Math.cos(angle * 13 + cx) * 0.018;
  const footprint = Math.hypot(dx, dz) + ribs + 0.11 * n2(x / 43, z / 53, 901) + 0.017 * n2(x / 12, z / 14, 811);
  const apron = 1 - smooth(0.70, 1.28, footprint);
  const lower = 1 - smooth(0.77, 0.86, footprint);
  const main = 1 - smooth(0.62, 0.73, footprint);
  const cap = 1 - smooth(0.43, 0.60, footprint);
  return height * (apron * 0.23 + lower * 0.18 + main * 0.48 + cap * 0.11);
}

export const RIDGES = [
  [-181, 64, 103, 195, 50], [-266, 412, 136, 163, 86],
  [155, 335, 73, 122, 54], [244, 490, 147, 153, 90],
  [-93, 652, 53, 70, 27], [43, 774, 116, 53, 47],
  [-390, 272, 143, 194, 83], [379, 110, 163, 191, 110],
  [-362, 763, 173, 156, 92], [395, 775, 176, 157, 117],
];

export function heightAt(x, z) {
  const off = Math.abs(x - roadX(z));
  const grade = roadY(z);
  if (off <= 6.5) return grade;
  const town = smooth(151, 190, z) * (1 - smooth(470, 510, z)) * (1 - smooth(43, 64, off));
  const ridge = RIDGES.reduce((h, p) => Math.max(h, mesa(x, z, ...p)), 0);
  const channel = Math.abs(x - washX(z));
  const wash = (1 - smooth(2.5, 9.7, channel)) * (1 - smooth(139, 178, z)) * 3.2;
  const relief = 2.25 * n2(x / 42, z / 55, 124) + 0.61 * n2(x / 15, z / 15, 743)
    + 0.24 * n2(x / 5, z / 6, 10) + ridge - wash;
  return grade + relief * (1 - town) * smooth(6.5, 23, off);
}

export function surfaceAt(x, z) {
  const off = Math.abs(x - roadX(z));
  if (off <= 4.15 || (off < 42 && z > 352 && z < 360)) return "asphalt";
  if (off <= 6.5) return "gravel";
  return off < 42 && z > 190 && z < 475 ? "concrete" : "dirt";
}

export const STORES = [
  { name: "MESA FUEL", side: -1, z: 257, w: 18, depth: 8, style: "fuel" },
  { name: "RED MESA DINER", side: 1, z: 250, w: 17, depth: 11, style: "diner" },
  { name: "GENERAL STORE", side: 1, z: 282, w: 15, depth: 9, style: "store" },
  { name: "TIRES & REPAIR", side: -1, z: 306, w: 18, depth: 12, style: "shop" },
  { name: "JUNCTION MOTEL", side: 1, z: 322, w: 25, depth: 10, style: "motel" },
  { name: "POST OFFICE", side: -1, z: 384, w: 11, depth: 8, style: "post" },
  { name: "HARDWARE", side: 1, z: 393, w: 20, depth: 11, style: "store" },
  { name: "MESA AUTO", side: -1, z: 425, w: 18, depth: 9, style: "shop" },
  { name: "ROOMS", side: 1, z: 434, w: 19, depth: 9, style: "motel" },
];
