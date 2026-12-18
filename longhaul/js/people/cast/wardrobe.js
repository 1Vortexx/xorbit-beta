// Long Haul – the wardrobe: garment makers shared by the cast and the NPC kit. Each returns a garment spec for
// garments.addGarment. Positions for decals: torso u = angle round the body (0 front, ±π back; + = the person's left),
// v = height (m); limbs (part 1 left arm, 2 right arm, 3 left leg, 4 right leg) u = angle round the limb, v = t (0 → 1).
import { SEAMS } from "../garments.js";

// cloth spans the chest (tops) and the front of the pelvis (trousers) instead of following every hollow
const CHEST = (F) => ({ from: F.sh[0].y - 0.36, to: F.sh[0].y - 0.02, k: 1, smooth: 5 });
const SEAT = (F) => ({ from: F.hip[0].y - 0.13, to: F.hip[0].y + 0.14, k: 1, smooth: 4 });
// trousers: the slices round the hips, then the front of the crotch where the tops of the thighs meet
const FLY = (F) => ({ from: F.hip[0].y - 0.15, to: F.hip[0].y + 0.04, k: 1, smooth: 3, front: true,
  select: (f) => f.part === 0 || ((f.part === 3 || f.part === 4) && f.t < 0.14) });
// the front of the crotch: fabric bridges where the legs meet instead of tracing the groin
const CROTCH = (f) => f.z < f.F.spineZ ? 0 : f.part === 3 || f.part === 4 ? Math.max(0, 1 - f.t / 0.16) : f.part === 0 && f.y < f.F.hip[0].y + 0.03 ? 1 : 0;
const torsoLoose = (k = 1) => (f) => (f.part === 0 ? 0.008 * k + Math.max(0, 1.12 - f.y) * 0.05 * k : f.part === 1 || f.part === 2 ? 0.006 * k + Math.max(0, f.t - 0.6) * 0.02 * k : 0.004 * k);

export function tee(o = {}) {
  return { id: o.id || "tee", kind: "top", layer: o.layer ?? 1, sleeve: o.sleeve ?? 0.36, neck: o.neck || "crew", vDepth: o.vDepth, hemY: o.hemY, flare: o.flare ?? 0.1, follow: o.follow, skirtClear: o.skirtClear, thick: 0.0025, loose: torsoLoose(o.loose ?? 0.6), bridge: o.bridge ?? CHEST, relax: 3, drape: o.drape ?? 12, hang: o.hang ?? 0.35, weightSmooth: 2, sway: o.sway ?? 0.4,
    fabric: { type: o.type || "cotton", color: o.color ?? 0xe8e4da, stitchColor: o.stitch ?? o.color, hem: 0.014, fade: 0.1 }, decals: o.decals || [],
    seams: [SEAMS.side, SEAMS.armhole], dirt: o.dirt ?? 0.08 };
}
export function henley(o = {}) {
  const t = tee({ ...o, id: o.id || "henley", sleeve: o.sleeve ?? 0.97, type: "cotton", flare: o.flare ?? 0.0 });
  t.skirtClear = 0.004;
  t.decals = [{ kind: "buttons", u: 0, v: o.placketY ?? 1.43, w: 0.011, h: 0.065, color: o.button ?? 0x9a8f7e }, ...(o.decals || [])];
  t.loose = torsoLoose(0.9);
  return t;
}
export function knitTop(o = {}) {    // cardigan / sweater / turtleneck
  return { id: o.id || "knit", kind: "top", layer: o.layer ?? 2, sleeve: o.sleeve ?? 1.04, neck: o.neck || "crew", hemY: o.hemY, open: o.open, thick: 0.005, loose: torsoLoose(o.loose ?? 1.2), bridge: o.bridge ?? CHEST, relax: 4, drape: 16, hang: o.hang ?? 0.6, weightSmooth: 3, looseTorso: true,
    fabric: { type: o.type || "knit", color: o.color ?? 0x7a4b63, scale: 1, hem: 0.03, hemStitch: 0, fade: 0.05 }, decals: o.decals || [], seams: [SEAMS.armhole], dirt: o.dirt ?? 0.06 };
}
export function jacket(o = {}) {
  return { id: o.id || "jacket", kind: "top", layer: 3, flare: o.flare ?? .08, follow: o.follow ?? .35, skirtClear: o.skirtClear ?? .024, sleeve: o.sleeve ?? 1.0, neck: o.neck || "low", hemY: o.hemY, open: o.open ?? 0.075, thick: o.thick ?? 0.005,
    loose: (f) => (f.part === 0 ? 0.017 + Math.max(0, 1.2 - f.y) * 0.06 + (Math.abs(f.th) > 2.2 ? 0.006 : 0) : f.part === 1 || f.part === 2 ? 0.012 + Math.max(0, f.t - 0.5) * 0.022 : 0.012),
    relax: o.relax ?? 4, drape: 22, hang: o.hang ?? 0.8, rim: o.stitchedEdges ? .008 : .006, looseTorso: true, weightSmooth: 6, bridge: o.bridge ?? CHEST,
    matchTorso: o.matchTorso, layerGap: o.layerGap, keepLining: o.keepLining, sway: o.sway ?? 1, trim: o.trim ?? ["collar", "snaps"],
    fabric: { type: o.type || "canvas", color: o.color ?? 0x5d6047, color2: o.color2, stitchColor: o.stitch ?? 0x9a8a5e, hem: o.stitchedEdges ? .023 : .018,
      stitchedEdges: o.stitchedEdges, fade: 0.25, seamDepth: 0.7, stitch: o.stitchedEdges ? .48 : .7 },
    decals: o.decals || [], seams: [SEAMS.side, SEAMS.armhole, SEAMS.yoke(0.11), SEAMS.centreBack], dirt: o.dirt ?? 0.18, wear: o.wear ?? 0.25 };
}
export function vest(o = {}) {
  return { id: o.id || "vest", kind: "top", layer: 3, sleeve: 0, neck: "v", hemY: o.hemY, open: o.open ?? 0.02, thick: 0.007,
    loose: (f) => 0.015 + Math.max(0, 1.2 - f.y) * 0.03, relax: 4, drape: 18, hang: 0.6, rim: 0.007, looseTorso: true, weightSmooth: 5,
    fabric: { type: o.type || "canvas", color: o.color ?? 0x2c3d5e, stitchColor: o.stitch ?? 0x6a7a96, hem: 0.016, fade: 0.2, stitch: 0.8 },
    decals: o.decals || [], seams: [SEAMS.side, SEAMS.centreBack], dirt: o.dirt ?? 0.15, wear: o.wear ?? 0.2 };
}
// five-pocket jeans: back patch pockets, front pocket mouths, coin pocket, rivets
const JEANS_DECALS = [
  { kind: "pocket", u: 2.62, v: 0.86, w: 0.068, h: 0.075 }, { kind: "pocket", u: -2.62, v: 0.86, w: 0.068, h: 0.075 },
  { kind: "pocket", u: 0.95, v: 0.93, w: 0.055, h: 0.045, rot: 0.6 }, { kind: "pocket", u: -0.95, v: 0.93, w: 0.055, h: 0.045, rot: -0.6 },
  { kind: "pocket", u: 0.62, v: 0.95, w: 0.022, h: 0.022 },
  { kind: "buttons", u: 0.0, v: 0.86, w: 0.012, h: 0.055, color: 0x9a8a6a },
];
export function trousers(o = {}) {
  return { id: o.id || "trousers", kind: "bottoms", layer: o.layer ?? 0, leg: o.leg ?? 1.0, waist: o.waist ?? 0.07, thick: 0.004,
    loose: (f) => (f.part === 0 ? 0.007 : 0.009 + (o.baggy ?? 0) * (1 - Math.abs(f.t - 0.5))), relax: o.relax ?? 3, drape: 14, weightSmooth: 3, bridge: o.bridge ?? SEAT, bridge2: o.bridge2 ?? FLY, extraSmooth: o.extraSmooth ?? CROTCH, extraIters: 16,
    legHang: o.legHang ?? 0.9, legFlare: o.legFlare ?? 0.1, matchTorso: o.matchTorso, trim: o.belt === false ? [] : ["belt"],
    fabric: { type: o.type || "denim", color: o.color ?? 0x2e3442, color2: o.color2 ?? 0x8b97ad, stitchColor: o.stitch ?? 0xb48a3a, hem: 0.018, fade: o.fade ?? 0.35, stitch: 0.8 },
    decals: o.decals ?? (o.type && o.type !== "denim" ? [] : JEANS_DECALS), seams: [SEAMS.outseam, SEAMS.inseam, SEAMS.centreFront, SEAMS.centreBack], dirt: o.dirt ?? 0.2, wear: o.wear ?? 0.2 };
}
export function boots(o = {}) {
  return { id: o.id || "boots", kind: "shoes", layer: o.layer ?? 1, height: o.height ?? 0.14, thick: 0.007, loose: (f) => (f.part >= 8 ? 0.008 + Math.max(0, 0.06 - f.y) * 0.1 : 0.013), relax: 3, drape: 3, rim: 0.007,
    last: { sole: 0.016, heel: 0.014 }, trim: ["soles", "laces"], decals: o.decals ?? [],
    fabric: { type: o.type || "leather", color: o.color ?? 0x5a3a24, stitchColor: o.stitch ?? 0xc9a46a, hem: 0.01, fade: 0.3, stitch: 0.9 },
    seams: [], dirt: o.dirt ?? 0.16, wear: o.wear ?? 0.3 };
}
export function sneakers(o = {}) {
  return { ...boots({ ...o, height: o.height ?? 0.04 }), id: o.id || "sneakers", trim: o.trim ?? ["soles", "laces"], fabric: { type: o.type || "canvas", color: o.color ?? 0x8a8f94, stitchColor: 0xeeeeee, hem: 0.008 } };
}
export function gloves(o = {}) {
  return { id: o.id || "gloves", kind: "gloves", layer: 0, fingerless: o.fingerless ?? true, thick: 0.002, loose: 0.0015, relax: 1, drape: 0,
    fabric: { type: "leather", color: o.color ?? 0x2b211b, hem: 0.006 }, dirt: 0.2, hideBody: true };
}
