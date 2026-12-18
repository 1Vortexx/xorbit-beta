// Westhaven High, 2085–86. The school looks use the same rig as the road cast.
import * as THREE from "three";
import { CAL, GREVYN } from "./core.js";
import * as W from "./wardrobe.js";
import { braid, bun, clumps, hairCap, lengths } from "../hair.js";

const idle = (balance, breathRate, glance = 1) => ({
  relaxedStand: true, hold: "none", posture: { stance: 0, relaxHands: .23 },
  idle: { balance, breathRate, prefs: { base: 3, shift: 1.25, glance, pockets: 0, fold: 0, hips: 0 } },
});

function schoolLook(def, { shirt, pants, shoes, jacket, knit = false, henley = false, denim = false,
  sleeve = .42, badge = false, hemDrop = .065, shoeHeight = .085, baggy = .021 }) {
  const hem = def.build.height * .54 - .012;
  const top = knit ? W.knitTop : henley ? W.henley : W.tee;
  const face = { ...def.face };
  face.eyeSize = (face.eyeSize ?? 0) * .5 - .12;
  face.hollow = (face.hollow ?? 0) * .4;
  face.cheekbones = (face.cheekbones ?? 0) * .75;
  const y = def.build.height;
  const chest = y * .74;
  const badgePatch = { kind: "tape", u: .44, v: chest, w: .052, h: .019, color: 0xd8cdb9 };
  const brow = def.skin?.brow;
  const skin = { faceDetail: .52, ...def.skin, brow: { ...brow,
    arch: Math.max(.09, brow?.arch ?? 0), thick: (brow?.thick ?? .09) * .81, density: (brow?.density ?? .85) * .86 } };
  return { ...def, face, skin, eyes: { sclera: 0xd6cfc3, roughness: .24, clearcoat: .52, recess: .0014, ...def.eyes },
    performance: { restLids: .16, restMouth: .4, restJaw: .19, gazeRate: .9, talkJaw: .76, browTalk: .28, closedTeeth: true, ...def.performance },
    expressionWeight: def.expressionWeight ?? .38,
    outfits: { school: () => [
    top({ color: shirt, layer: 0, hemY: hem, sleeve, placketY: y * .78, loose: knit ? 1.35 : .94,
      hang: knit ? .56 : .36, dirt: .02, decals: badge && !jacket ? [badgePatch] : [] }),
    W.trousers({ color: pants, type: denim ? "denim" : "canvas", layer: 1, waist: .112, matchTorso: true,
      baggy, legHang: 1, legFlare: .13, belt: false, dirt: .04, fade: denim ? .14 : .06, stitch: pants }),
    W.sneakers({ color: shoes, layer: 2, height: shoeHeight, dirt: .05 }),
    ...(jacket ? [W.jacket({ hemY: hem - hemDrop, matchTorso: true, keepLining: true, layerGap: .012,
      sleeve: .95, open: .066, flare: .02, skirtClear: .02, follow: .55, sway: .38, dirt: .04,
      decals: [...(badge ? [badgePatch] : []), { kind: "pocket", u: .49, v: chest - .09, w: .053, h: .06 },
        { kind: "pocket", u: -.49, v: chest - .09, w: .053, h: .06 }], ...jacket })] : []),
  ] } };
}

function crop(style, seed, length = [.014, .032]) {
  const cut = { hairline: { front: 1.16, temple: .82, side: -.22, ear: .14, nape: -1.45 },
    thick: { top: .018, side: .007, front: .009, back: .01 }, flow: { back: .85, down: .16 }, ...style };
  return p => {
    const cap = hairCap(p, cut);
    clumps(p, { style: cut, hairline: cut.hairline, cap, count: 230, length, width: .011, flat: .45,
      lift: .48, sink: .003, region: ([, y]) => y > 1.18 ? 1 : 0, flow: cut.flow, seed });
  };
}

function tied(style, high = false) {
  const cut = { hairline: { front: 1.1, temple: .75, side: -.23, ear: .15, nape: -1.45 },
    thick: { top: .018, side: .012, front: .009, back: .012 }, flow: { back: .9, down: .08 }, ...style };
  return p => {
    hairCap(p, cut);
    if (high) {
      bun(p, { at: [0, 1.38, -2.48], r: [.057, .048, .051], style: cut });
      return;
    }
    const { E, U } = p.L;
    braid(p, { points: [[0, .5, -2.5], [.45, -.32, -2.84], [1.25, -1.65, -2.45], [1.34, -3.55, -2.15]]
      .map(([x, y, z]) => [E.x + x * U, E.y + y * U, E.z + z * U]), radius: .019, style: cut });
  };
}

function glasses(p, color, rounded = true) {
  const { E, U, earX } = p.L, z = E.z + .66 * U;
  const material = new THREE.MeshStandardMaterial({ color, roughness: .57, metalness: .32 });
  const frame = new THREE.Group();
  frame.name = "glasses";
  p.headSpace.add(frame);
  const tube = (points, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)), closed);
    frame.add(new THREE.Mesh(new THREE.TubeGeometry(curve, closed ? 32 : 9, rounded ? .0018 : .0025, 5, closed), material));
  };
  for (const side of [-1, 1]) {
    const x = E.x + side * U * .51;
    const rim = Array.from({ length: 20 }, (_, i) => {
      const a = i * Math.PI / 10, c = Math.cos(a), s = Math.sin(a);
      const profile = v => Math.sign(v) * Math.abs(v) ** (rounded ? 1 : .55);
      return [x + profile(c) * U * .395, E.y + profile(s) * U * .286, z - U * .04 * side * c];
    });
    tube(rim, true);
    tube([[x + side * U * .39, E.y + .05 * U, z], [side * U * 1.02, E.y + .062 * U, E.z - .22 * U],
      [side * earX * .87, E.y - .21 * U, E.z - 1.42 * U]]);
  }
  tube([[E.x - .12 * U, E.y + .035 * U, z], [E.x, E.y + .14 * U, z + .1 * U], [E.x + .12 * U, E.y + .035 * U, z]]);
}

const BOB = { color: 0x231a18, color2: 0x513c33, texture: "straight", flow: { back: .25, down: .95 },
  hairline: { front: .84, temple: .51, side: -.13, ear: .05, nape: -1.57 },
  thick: { top: .022, side: .012, back: .016, front: .012 }, soft: .007 };

const CAL_SCHOOL = schoolLook({
  ...CAL, age: 15,
  build: { ...CAL.build, height: 1.68, shoulders: .8, chest: .73, arms: .64, neck: .74, neckLen: .93, head: 1.1 },
  face: { ...CAL.face, faceLength: -.42, jawWidth: -.22, jawLine: -.31, chinLength: -.28, chinOut: -.13,
    cheekbones: -.03, cheeks: .39, noseLength: -.14, noseBump: .14, eyeHood: .04, eyeSize: .44,
    browRidge: -.32, lipUpper: -.1, mouthCorners: .22 },
  skin: { ...CAL.skin, scars: [], stubble: undefined, faceDetail: .25, muscleNormal: .14, underEye: .03,
    brow: { ...CAL.skin.brow, thick: .095, density: .67 } },
  performance: { restLids: .025, restMouth: .19, restJaw: .17, blinkRate: .98, browTalk: .8, reactions: .75 },
  motion: { ...CAL.motion, idle: { ...CAL.motion.idle, balance: -.14 } },
}, { shirt: 0xd6c6a7, pants: 0x424e5d, shoes: 0x534b3f, denim: true, henley: true,
  jacket: { color: 0x65715b, type: "canvas", stitch: 0xb8a57d, stitchedEdges: true } });

const GREVYN_SCHOOL = schoolLook({
  ...GREVYN, age: 15,
  build: { ...GREVYN.build, height: 1.63, shoulders: .82, bust: .57, neck: .78, neckLen: .92, head: 1.075 },
  face: { ...GREVYN.face, faceLength: -.37, jawLine: -.21, chinWidth: -.19, chinLength: -.32, chinOut: -.09,
    cheeks: .46, cheekbones: .13, hollow: -.03, noseLength: -.13, eyeSize: .63, browRidge: -.22, mouthCorners: .31 },
  skin: { ...GREVYN.skin, faceDetail: .29, muscleNormal: .13, underEye: .04, pale: 0, blush: .27 },
  performance: { restLids: .055, restMouth: .2, restJaw: .16, blinkRate: 1.07, browTalk: .95, reactions: 1 },
  motion: { ...GREVYN.motion, idle: { ...GREVYN.motion.idle, balance: .17 } },
}, { shirt: 0x6f8574, pants: 0x3f4b59, shoes: 0x51473f, denim: true,
  jacket: { color: 0x4d657c, type: "denim", stitch: 0xc3ab80, stitchedEdges: true }, sleeve: .34 });

const TAYLA = schoolLook({
  id: "tay", name: "Tayla", sex: "f", age: 15,
  build: { height: 1.61, shoulders: .81, arms: .66, waist: .91, hips: .95, neck: .79, neckLen: .91, head: 1.08, bust: .56, soft: .95 },
  face: { faceLength: -.5, faceWidth: .42, cheekbones: .03, cheeks: .49, jawLine: -.21, chinWidth: .29, chinLength: -.27,
    eyeSize: .58, eyeHood: -.18, noseLength: -.24, noseWidth: .32, noseTip: .34, lipLower: .24, mouthWidth: .02, mouthCorners: .24 },
  skin: { tone: 0xc98e68, lips: 0xa66053, blush: .33, faceDetail: .28, muscleNormal: .15, underEye: .04,
    freckles: { amount: .24, color: 0x925d46 }, brow: { color: 0x44261b, arch: .18, thick: .081 } },
  eyes: { iris: 0x665538 }, brows: { color: 0x44261b, thin: .64 },
  hair: tied({ color: 0x4a291d, color2: 0x8c512f, texture: "wavy" }),
  performance: { restLids: .045, restMouth: .13, restJaw: .15, talkRate: .93, talkJaw: .72, browTalk: .62, reactions: .8 },
  motion: idle(-.3, 1.64, .55), expression: "warm", expressionWeight: .24,
}, { shirt: 0xb89862, pants: 0x535367, shoes: 0x594538, knit: true, denim: true, sleeve: .95, baggy: .027 });

const TAYJAY = schoolLook({
  id: "tayj", name: "TayJay", sex: "f", age: 15,
  build: { height: 1.66, shoulders: .83, arms: .64, thighs: .8, waist: .86, hips: .85, neck: .76, neckLen: .93, head: 1.072, bust: .53, soft: 1 },
  face: { faceLength: -.29, faceWidth: -.38, cheekbones: .22, cheeks: .26, jawLine: -.33, chinLength: -.31, chinWidth: -.26,
    eyeSize: .38, eyeTilt: .38, eyeHood: .06, noseWidth: -.24, noseBridge: -.21, noseTip: -.12, lipUpper: -.15, mouthWidth: -.18 },
  skin: { tone: 0xb88664, lips: 0x97554e, faceDetail: .3, muscleNormal: .15, underEye: .04,
    brow: { color: 0x251a17, arch: .09, tilt: -.035, thick: .073 } },
  eyes: { iris: 0x483f31 }, brows: { color: 0x251a17, thin: .68 },
  hair: p => {
    hairCap(p, BOB);
    lengths(p, { from: 1.07, to: Math.PI * 2 - 1.07, drop: .068, spread: -.008, bulge: .09, wave: .3, style: BOB });
    glasses(p, 0x49403c, false);
  },
  performance: { restLids: .056, restMouth: .14, restJaw: .16, talkRate: .98, talkJaw: .67, browTalk: .51, reactions: .58 },
  motion: idle(.22, 1.74, 1.6),
}, { shirt: 0xb8bebb, pants: 0x454d4e, shoes: 0x3a4242, jacket: { color: 0x526f76, type: "canvas", stitch: 0x7c9699 } });

const RIPED = schoolLook({
  id: "riped", name: "Riped", sex: "m", age: 15,
  build: { height: 1.72, shoulders: .88, chest: .76, waist: .86, arms: .69, neck: .78, neckLen: .93, head: 1.083, soft: 1 },
  face: { faceLength: -.35, faceWidth: .15, jawWidth: .17, jawLine: -.23, chinWidth: .23, chinLength: -.34, chinOut: -.09,
    cheekbones: -.04, cheeks: .38, noseLength: -.12, noseWidth: .19, noseTip: .22, eyeSize: .39, eyeHood: -.07,
    mouthWidth: .35, mouthCorners: .13, browRidge: -.23 },
  skin: { tone: 0xcfaa84, lips: 0xab7066, flush: .24, faceDetail: .27, muscleNormal: .16, underEye: .05,
    brow: { color: 0x634836, density: .74, arch: .13, thick: .091 } },
  eyes: { iris: 0x6b777b }, brows: { color: 0x634836, thin: .75 },
  hair: crop({ color: 0x74543c, color2: 0xa77d52, texture: "wavy", flow: { forward: .5, back: .6 } }, 61, [.032, .067]),
  performance: { restLids: .035, restMouth: .12, restJaw: .16, talkRate: 1.12, talkJaw: .84, browTalk: .94, reactions: .88 },
  motion: idle(.38, 1.85, 1.2),
}, { shirt: 0x986254, pants: 0x424453, shoes: 0x644d3e, henley: true, denim: true, sleeve: .94, baggy: .025 });

const ORIN_HAIR = crop({ color: 0x696663, color2: 0xa6a29d, texture: "straight",
  hairline: { front: 1.68, temple: 1.3, side: -.24, nape: -1.53 } }, 77);
const ORIN = schoolLook({
  id: "orin", name: "Orin Bell", sex: "m", age: 51,
  build: { height: 1.78, shoulders: .95, waist: .97, belly: 1.04, arms: .76, neck: .92, soft: .95 },
  face: { faceLength: .29, noseBump: .36, noseLength: .23, chinWidth: .18, eyeHood: .49, browRidge: .13, cheeks: .16 },
  skin: { tone: 0xd0a17f, lips: 0xa77668, age: .34, underEye: .2, brow: { color: 0x655750, density: .72 } },
  eyes: { iris: 0x71755e }, brows: { color: 0x655750 },
  hair: p => {
    ORIN_HAIR(p);
    glasses(p, 0x7d7061);
  },
  motion: idle(-.17, 1.4, .62), expression: "warm", expressionWeight: .25,
}, { shirt: 0xc8b79c, pants: 0x51494b, shoes: 0x493b32, shoeHeight: .095,
  jacket: { color: 0x786956, type: "wool", trim: ["collar"], stitch: 0x9a8570 }, hemDrop: .087 });

const ORTEGA = schoolLook({
  id: "ortega", name: "Ms. Ortega", sex: "f", age: 46,
  build: { height: 1.65, shoulders: .93, waist: .99, hips: .98, arms: .76, soft: .92 },
  face: { faceWidth: .22, cheekbones: .27, eyeHood: .32, mouthWidth: .12, cheeks: .24, noseWidth: .13, mouthCorners: .18 },
  skin: { tone: 0xb27b59, lips: 0x985c52, age: .25, blush: .19, brow: { color: 0x382521, density: .74 } },
  eyes: { iris: 0x4a2c21 }, brows: { color: 0x382521, thin: .63 },
  hair: tied({ color: 0x382925, color2: 0x68564e, texture: "straight" }, true),
  motion: idle(.19, 1.52, .75), expression: "warm",
}, { shirt: 0xb4a1a6, pants: 0x4a4650, shoes: 0x51433e, sleeve: .4, badge: true,
  jacket: { color: 0x785d70, type: "knit", trim: [], neck: "v", stitch: 0x8b7386 }, hemDrop: .074 });

const PHAM = schoolLook({
  id: "pham", name: "Mr. Pham", sex: "m", age: 38,
  build: { height: 1.71, shoulders: .89, waist: .91, arms: .72, soft: .95 },
  face: { faceWidth: -.12, eyeHood: .54, chinWidth: -.08, noseWidth: .12, cheekbones: .24, cheeks: .18, mouthCorners: .08 },
  skin: { tone: 0xc49b75, lips: 0x9e6659, age: .19, brow: { color: 0x322520 } },
  eyes: { iris: 0x392a21 }, hair: crop({ color: 0x241b19, color2: 0x524340, texture: "straight" }, 31),
  motion: idle(-.18, 1.6, .8),
}, { shirt: 0x79959a, pants: 0x504944, shoes: 0x504538, knit: true, sleeve: .95, badge: true, baggy: .025 });

const ADEYEMI = schoolLook({
  id: "adeyemi", name: "Principal Adeyemi", sex: "m", age: 57,
  build: { height: 1.84, shoulders: .99, chest: .96, waist: 1.035, belly: 1.1, soft: .95 },
  face: { faceWidth: .22, noseWidth: .37, lipLower: .3, mouthWidth: .16, eyeHood: .32, jawLine: .18, cheeks: .21 },
  skin: { tone: 0x7b503a, lips: 0x70483a, age: .38, stubble: { amount: .29, color: 0x504742 }, brow: { color: 0x463932 } },
  eyes: { iris: 0x3d2a1c }, hair: crop({ color: 0x5a514a, color2: 0x918579, texture: "coily",
    thick: { top: .008, side: .004, back: .006, front: .005 } }, 54, [.004, .011]),
  motion: idle(.11, 1.37, .45),
}, { shirt: 0xd1c0a4, pants: 0x494743, shoes: 0x3a352e, henley: true, shoeHeight: .098,
  jacket: { color: 0x515b56, type: "wool", stitch: 0x666d65 }, hemDrop: .092 });

const KOWALSKI = schoolLook({
  id: "kowalski", name: "Ms. Kowalski", sex: "f", age: 33,
  build: { height: 1.7, shoulders: .9, waist: .89, hips: .93, arms: .71, soft: .9 },
  face: { noseLength: .18, eyeSize: .05, chinLength: .16, hollow: .1, eyeHood: .3, cheeks: .21, mouthCorners: .13 },
  skin: { tone: 0xe1bc9f, lips: 0xb97568, blush: .3, brow: { color: 0x765039 } },
  eyes: { iris: 0x6b796d }, brows: { color: 0x765039, thin: .7 },
  hair: tied({ color: 0x85513b, color2: 0xb9815c, texture: "wavy" }, true),
  motion: idle(-.2, 1.75, 1.3),
}, { shirt: 0x639388, pants: 0x525959, shoes: 0x50473c, hemDrop: .145,
  jacket: { color: 0xcfc7b8, type: "cotton", stitch: 0xa59e8f, open: .073 } });

const REYES = schoolLook({
  id: "reyes", name: "Mr. Reyes", sex: "m", age: 44,
  build: { height: 1.74, shoulders: .88, chest: .84, belly: 1.02, arms: .76, soft: 1 },
  face: { faceLength: .15, noseBump: .17, chinOut: .15, mouthWidth: .15, cheekbones: .22, cheeks: .2, mouthCorners: .16 },
  skin: { tone: 0xa77553, lips: 0x93564e, age: .24, stubble: { amount: .25, color: 0x382921 }, brow: { color: 0x392d25 } },
  eyes: { iris: 0x443128 }, hair: crop({ color: 0x352924, color2: 0x695a50, texture: "wavy" }, 108, [.025, .044]),
  motion: idle(.28, 1.46, .76),
}, { shirt: 0x916860, pants: 0x555248, shoes: 0x55473b, knit: true, sleeve: .94, baggy: .029 });

export const P01_CAST = {
  CAL: CAL_SCHOOL, GREVYN: GREVYN_SCHOOL, TAY: TAYLA, TAYJ: TAYJAY, RIPED, ORIN,
  receptionist: ORTEGA, secretary: PHAM, principal: ADEYEMI, lab: KOWALSKI, lounge: REYES,
};
