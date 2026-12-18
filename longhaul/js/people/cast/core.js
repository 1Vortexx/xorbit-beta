// Long Haul – the core five (see the cast bible). Each era is a full definition; teen looks derive from the adult.
// build: proportions (1 = base). face: features −1..1. skin: see skin.js. Colours are sRGB hex.

export const CAL = {
  id: "cal", name: "Callum Reed", sex: "m", age: 26,
  build: { height: 1.80, shoulders: 0.86, chest: 0.82, chestDepth: 0.8, waist: 0.88, belly: 0.86, hips: 0.94, arms: 0.68, forearms: 0.76,
    thighs: 0.8, calves: 0.85, neck: 0.8, hands: 0.88, head: 1.03, armLen: 1.03, soft: 1, traps: 0.72 },
  face: { faceLength: 0.45, faceWidth: -0.12, noseBump: 0.7, noseLength: 0.25, noseWidth: -0.2, eyeHood: 0.55, lipUpper: -0.45, lipLower: -0.1,
    jawLine: 0.35, cheekbones: 0.25, chinOut: 0.1, browRidge: 0.2 },
  skin: { tone: 0xc99a78, lips: 0xae6c60, blush: 0.25, flush: 0.25, underEye: 0.65, stubble: { amount: 0.55, color: 0x2b1e16 }, muscleNormal: 0.25,
    brow: { thick: 0.11, arch: 0.03, length: 0.85, density: 0.85, y: 0.4, tilt: 0.04, color: 0x33251c },
    scars: [{ p: [0.065, 1.02, 0.11], r: 0.006, len: 0.006, dir: [1, 0, 0] }, { p: [0.08, 1.0, 0.105], r: 0.0018, len: 0.05, dir: [0.3, -1, 0] }] },
  eyes: { iris: 0x6b7a5e },
  brows: { thin: 0.62, color: 0x33251c },
  hairColor: 0x3b2c22,
};

export const GREVYN = {
  id: "grevyn", name: "Grevyn", sex: "f", age: 26,
  build: { height: 1.72, shoulders: 0.88, chest: 0.84, chestDepth: 0.8, waist: 0.84, belly: 0.8, hips: 0.88, arms: 0.68, forearms: 0.74,
    thighs: 0.76, calves: 0.78, neck: 0.84, hands: 0.9, head: 1.0, legLen: 1.03, soft: 1, bust: 0.75 },
  face: { cheekbones: 0.75, chinWidth: -0.45, chinLength: 0.1, hollow: 0.35, eyeSize: 0.35, lipUpper: 0.45, lipLower: 0.45, noseWidth: 0.35,
    noseBridge: -0.25, faceWidth: -0.15, mouthWidth: 0.15, browHeight: 0.1 },
  skin: { tone: 0x8a5a3c, lips: 0x6f3a33, blush: 0.15, flush: 0.1, underEye: 0.75, pale: 0.25, muscleNormal: 0.2,
    brow: { thick: 0.075, arch: 0.09, length: 0.88, density: 0.8, y: 0.45, color: 0x16100c } },
  eyes: { iris: 0x3a2416 },
  brows: { thin: 0.55, color: 0x1c1410, raise: 0.03 },
  hairColor: 0x1f1814,
};

// ---------------------------------------------------------------- wardrobe by era
import * as W from "./wardrobe.js";
CAL.outfits = {
  road: () => [
    W.henley({ color: 0x8c8f8c, layer: 0, hemY: 0.980, sleeve: .87, sway: .2 }),
    W.trousers({ color: 0x2e3442, color2: 0x8b97ad, layer: 1, waist: .09, matchTorso: true, belt: false }),
    W.boots({ color: 0x5a3a24, layer: 2 }),
    W.jacket({ color: 0x5d6047, hemY: 0.89, sleeve: .96, open: .06, hang: .55, matchTorso: true, layerGap: .008,
      keepLining: true, flare: .025, skirtClear: .014, follow: .48, sway: .5, decals: [
      { kind: "patchMark", part: 1, u: 0, v: 0.2, w: 0.032, h: 0.07, color: 0x9a8a5e },
      { kind: "pocket", u: 0.42, v: 1.36, w: 0.05, h: 0.055 }, { kind: "pocket", u: -0.42, v: 1.36, w: 0.05, h: 0.055 },
      { kind: "pocket", u: 0.64, v: 1.03, w: 0.07, h: 0.07 }, { kind: "pocket", u: -0.64, v: 1.03, w: 0.07, h: 0.07 },
    ] }),
    W.gloves({ color: 0x3a2a1e }),
  ],
};
GREVYN.outfits = {
  rescued: () => [
    W.knitTop({ id: "knit", color: 0x6e3f2e, neck: "crew", sleeve: .86, hemY: 0.962, layer: 0, loose: .82, hang: .4 }),
    W.trousers({ id: "cargo", type: "canvas", color: 0x5a5a44, color2: 0x5a5a44, stitch: 0x8a8768, layer: 1, waist: .081, matchTorso: true, baggy: 0.012, legHang: 1, legFlare: 0.12, fade: 0.2, belt: false,
      decals: [{ kind: "pocket", u: 2.62, v: 0.86, w: 0.06, h: 0.065 }, { kind: "pocket", u: -2.62, v: 0.86, w: 0.06, h: 0.065 }] }),
    W.boots({ color: 0x3e3026, layer: 2, height: 0.16 }),
    W.jacket({ id: "fieldjacket", color: 0x2c3a52, stitch: 0x55657e, hemY: 0.875, sleeve: .965, open: 0.057, thick: 0.006,
      hang: .57, matchTorso: true, layerGap: .009, keepLining: true, flare: .025, skirtClear: .014, follow: .48, sway: .5, decals: [
      { kind: "pocket", u: 0.45, v: 1.3, w: 0.055, h: 0.06 }, { kind: "pocket", u: -0.45, v: 1.3, w: 0.055, h: 0.06 },
      { kind: "pocket", u: 0.7, v: 1.0, w: 0.075, h: 0.075 }, { kind: "pocket", u: -0.7, v: 1.0, w: 0.075, h: 0.075 },
      { kind: "tape", u: 0.45, v: 1.39, w: 0.04, h: 0.01, color: 0x9a9480 }] }),
  ],
  captive: () => [
    W.tee({ id: "tunic", color: 0xc9c3b6, sleeve: 0.34, neck: "scoop", hemY: 0.7, loose: 1.8, hang: .85, type: "cotton", layer: 2, flare: 0.13, follow: 0.5, skirtClear: 0.027 }),
    W.trousers({ id: "scrubs", type: "cotton", color: 0xb3ab9c, color2: 0xb3ab9c, stitch: 0x9c9384, baggy: 0.022, legHang: 1, legFlare: 0.25, fade: 0.05, dirt: 0.12, belt: false, decals: [] }),
    W.sneakers({ id: "slipons", color: 0x6e675d, trim: ["soles"], height: 0.025, dirt: 0.1 }),
  ],
};

// ---------------------------------------------------------------- hair
import { hairCap, clumps } from "../hair.js";
import { addLongCoils } from "../hair-dynamics.js";
const CAL_HAIR = { hairline: { front: 1.12, temple: 0.78, side: -0.2, nape: -1.55 }, thick: { top: 0.024, side: 0.007, back: 0.012, front: 0.014 },
  texture: "wavy", color: 0x3b2c22, color2: 0x5e4836, flow: { back: 0.55, down: 0.55, forward: 0.7 } };
CAL.hair = (p) => {
  hairCap(p, CAL_HAIR);
  // grown-out top, pushed back with the fingers and falling forward again; short at the sides
  clumps(p, { style: CAL_HAIR, hairline: CAL_HAIR.hairline, count: 340, length: [0.055, 0.09], width: 0.02, flat: 0.3, lift: 0.3, gravity: 0.45, rootLift: 0.004,
    flow: { back: 0.75, down: 0.3, forward: 0.55 }, region: (q) => (q[1] > 1.05 ? 1 : 0), lengthAt: (q) => (q[1] > 1.2 ? (q[2] > -0.1 ? 0.8 : 1) : 0.45), seed: 11 });
};
// A soft coily crown with loose, shoulder-blade-length coils behind it.
const GREVYN_HAIR = { hairline: { front: 1.12, temple: 0.86, side: -0.05, ear: 0.1, nape: -1.4 }, thick: { top: .037, side: .024, back: .032, front: .014 },
  texture: "coily", color: 0x1a130f, color2: 0x33271f, freq: 0.8, drape: 14, flow: { back: 0.2, down: 0.2 },
  shape: (q, t) => t * (1 + 0.25 * Math.max(0, Math.min(1, (q[1] - 0.9) / 1.2))), soft: 0.012 };
GREVYN.hair = (p) => {
  const cap = hairCap(p, GREVYN_HAIR);
  // springy tufts over the surface so the outline is soft and uneven, not a helmet
  clumps(p, { style: GREVYN_HAIR, hairline: GREVYN_HAIR.hairline, count: 650, length: [0.009, 0.017], width: 0.013, flat: 0.85, lift: 1.4, gravity: 0.03,
    cap, sink: 0.005, edge: 0.006, segs: 4, flow: { back: 0.3, down: 0.1 }, region: (q) => (q[1] > 0.55 ? 1 : 0.5), lengthAt: (q) => 0.8 + 0.4 * Math.max(0, (q[1] - 0.5) / 1.5), seed: 23 });
  p.hairMotion = addLongCoils(p, cap, GREVYN_HAIR);
};

// ---------------------------------------------------------------- how they stand about (motion.js idle brain)
CAL.motion = {
  relaxedStand: true, hold: "none", posture: { stance: 0, relaxHands: .2 },
  idle: { prefs: { base: 2.6, shift: 1.5, glance: .9, pockets: 0, fold: 0, hips: 0 }, balance: -.22, stamina: 80, breathRate: 1.5, leanHold: "relaxed" },
};
GREVYN.motion = {
  relaxedStand: true, hold: "none", posture: { stance: 0, relaxHands: .2 },
  idle: { prefs: { base: 2.4, shift: 1.2, glance: 1.35, pockets: 0, fold: 0, hips: 0 }, balance: .27, stamina: 70, breathRate: 1.75, leanHold: "relaxed" },
};
