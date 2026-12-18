// Long Haul – people: clothes. A garment is a shell grown off the body over the region it covers, skinned with the
// body's own weights (so it moves exactly with it), relaxed so it drapes instead of hugging every muscle, given a
// thick turned hem, and painted by one fabric shader: weave, seams, pockets, patches, prints, dirt, damage, all
// placed in the garment's own surface coordinates (around-angle, height / distance along a limb, distance to the hem).
import * as THREE from "three";
import { NOISE } from "./skin.js";

// ---------------------------------------------------------------- body frame
// Per body vertex: part (0 torso, 1 armL, 2 armR, 3 legL, 4 legR, 5 head, 6 handL, 7 handR, 8 footL, 9 footR),
// t (0 at the shoulder/hip → 1 at the wrist/ankle), theta (around the part's axis; 0 = front), y.
export function bodyFrame(p) {
  if (p._frame) return p._frame;
  const base = p.base, m = base.body, pos = p.bodyPos, n = m.count, bi = base.boneIndex;
  const bw = (name) => p.bindWorld[name] ? new THREE.Vector3().setFromMatrixPosition(p.bindWorld[name]) : null;
  const sets = {};
  const groups = { armL: ["clavicle_l", "upperarm_l", "lowerarm_l"], armR: ["clavicle_r", "upperarm_r", "lowerarm_r"], legL: ["thigh_l", "calf_l"], legR: ["thigh_r", "calf_r"],
    head: ["Head", "neck_01"], handL: ["hand_l"], handR: ["hand_r"], footL: ["foot_l", "ball_l", "ball_leaf_l"], footR: ["foot_r", "ball_r", "ball_leaf_r"] };
  for (const b of base.bones) {
    if (/_l$/.test(b.name) && /(index|middle|ring|pinky|thumb)/.test(b.name)) (sets.handL ||= new Set()).add(bi.get(b.name));
    if (/_r$/.test(b.name) && /(index|middle|ring|pinky|thumb)/.test(b.name)) (sets.handR ||= new Set()).add(bi.get(b.name));
  }
  for (const [g, names] of Object.entries(groups)) for (const nm of names) (sets[g] ||= new Set()).add(bi.get(nm));
  const order = ["torso", "armL", "armR", "legL", "legR", "head", "handL", "handR", "footL", "footR"];
  const part = new Uint8Array(n), t = new Float32Array(n), theta = new Float32Array(n);
  const sh = [bw("upperarm_l"), bw("upperarm_r")], wr = [bw("hand_l"), bw("hand_r")];
  const hip = [bw("thigh_l"), bw("thigh_r")], ank = [bw("foot_l"), bw("foot_r")];
  const spineZ = bw("spine_02").z;
  for (let i = 0; i < n; i++) {
    const s = {};
    for (let k = 0; k < 4; k++) { const j = m.skinIndex[i * 4 + k], w = m.skinWeight[i * 4 + k]; for (const g in sets) if (sets[g].has(j)) s[g] = (s[g] || 0) + w; }
    let best = "torso", bv = 0.5;
    for (const g in s) if (s[g] > bv) { bv = s[g]; best = g; }
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const pi = order.indexOf(best); part[i] = pi;
    if (best === "armL" || best === "armR" || best === "handL" || best === "handR") {
      const k = best.endsWith("L") ? 0 : 1, a = sh[k], b = wr[k];
      const dx = b.x - a.x; t[i] = (x - a.x) / dx;
      theta[i] = Math.atan2(z - a.z, (y - a.y));       // 0 = top of the arm in the T-pose
      if (best === "armL" || best === "armR") t[i] = Math.max(-0.4, t[i]);
      // collarbone skin inside the shoulder joint is chest, not arm
      if ((best === "armL" || best === "armR") && t[i] < -0.06) { part[i] = 0; t[i] = 0; theta[i] = Math.atan2(x, z - spineZ); }
    } else if (best === "legL" || best === "legR" || best === "footL" || best === "footR") {
      const k = best.endsWith("L") ? 0 : 1;
      t[i] = (hip[k].y - y) / (hip[k].y - ank[k].y);
      theta[i] = Math.atan2(x - hip[k].x, z - hip[k].z);   // 0 = outside... measured from +x
    } else {
      t[i] = 0;
      theta[i] = Math.atan2(x, z - spineZ);               // 0 = front centre, ±π = back centre
    }
  }
  return (p._frame = { part, t, theta, order, sh, wr, hip, ank, spineZ, pos, n });
}
const PART = { torso: 0, armL: 1, armR: 2, legL: 3, legR: 4, head: 5, handL: 6, handR: 7, footL: 8, footR: 9 };

// 2D convex hull (monotone chain), counter-clockwise, of [x, z] points
function convexHull2(pts) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of s) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = s.length - 1; i >= 0; i--) { const q = s[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  lo.pop(); hi.pop(); return lo.concat(hi);
}
// distance from the origin along unit direction (dx, dz) to where it leaves the hull (origin assumed inside)
function rayHull(hull, dx, dz) {
  let best = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], ex = b[0] - a[0], ez = b[1] - a[1];
    const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const t = (a[0] * ez - a[1] * ex) / den, u = (a[0] * dz - a[1] * dx) / den;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, t);
  }
  return best;
}

// ---------------------------------------------------------------- coverage presets
// Each returns cover(i) → a signed value in metres: > 0 inside the garment, < 0 outside, 0 on the cut line.
// Triangles are clipped exactly along the zero line, so necklines, cuffs and hems are clean curves.
const OUT = -0.05;
export function coverFn(p, spec) {
  const F = bodyFrame(p), P = F.pos;
  const neckBase = new THREE.Vector3().setFromMatrixPosition(p.bindWorld.neck_01);
  const neckY = neckBase.y + 0.005, shoulderY = F.sh[0].y;
  const pelvisY = new THREE.Vector3().setFromMatrixPosition(p.bindWorld.pelvis).y;
  const waistY = pelvisY + (spec.waist ?? 0.07);
  const hemY = spec.hemY ?? pelvisY - 0.12;
  const armLen = Math.abs(F.wr[0].x - F.sh[0].x), legLen = F.hip[0].y - F.ank[0].y;
  const kind = spec.kind;
  const min = Math.min;
  return (i) => {
    const part = F.part[i], t = F.t[i], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], th = F.theta[i];
    const front = z > F.spineZ - 0.045;   // (the hollow at the base of the throat sits almost level with the spine)
    if (kind === "top") {
      const rise = Math.max(0, Math.abs(x) - 0.06) * 1.6 + Math.max(0, neckBase.z - 0.02 - z) * 0.6;   // the neckline climbs over the shoulders
      let ny = neckY + rise;
      if (spec.neck === "v") ny -= (spec.vDepth ?? 0.1) * Math.max(0, 1 - Math.abs(x) / 0.11) * (front ? 1 : 0);
      if (spec.neck === "scoop") ny -= (spec.vDepth ?? 0.05) * Math.max(0, 1 - (x / 0.12) ** 2) * (front ? 1 : 0);
      if (spec.neck === "low") ny -= 0.012 + 0.025 * Math.max(0, 1 - Math.abs(x) / 0.1) * (front ? 1 : 0);
      if (spec.neck === "turtle") ny = neckY + 0.085;
      if (spec.neck === "strapless") ny = shoulderY - 0.13 + 0.03 * Math.cos(th * 2);
      const cutY = spec.skirtFrom ?? (hemY < F.hip[0].y - 0.02 ? F.hip[0].y - 0.025 : -9);
      let v = min(ny - y, y - Math.max(hemY, cutY));
      // The lumbar curve can sit ahead of the spine reference plane. Only
      // forward-facing skin should get the jacket's front opening.
      if (spec.open && front && p.bodyNormals[i * 3 + 2] > -.05 && y < (spec.openTop ?? 9)) {
        v = min(v, Math.abs(x) - spec.open);
      }
      if (part === 0 || part === 5) return part === 5 && spec.neck !== "turtle" ? min(v, 0.02) : v;
      if (part === 1 || part === 2) {
        if (spec.neck === "strapless" || spec.sleeve === 0) return min((-0.02 - t) * armLen, shoulderY - 0.015 - y, y - hemY);
        return ((spec.sleeve ?? 1) - t) * armLen;
      }
      if (part === 6 || part === 7) return (spec.sleeve ?? 1) > 1 ? (spec.sleeve - t) * armLen : OUT;
      if (part === 3 || part === 4) return y - Math.max(hemY, cutY);
      return OUT;
    }
    if (kind === "bottoms") {
      if (part === 0) return waistY - y;
      if (part === 3 || part === 4) return ((spec.leg ?? 1) - t) * legLen;
      if (part === 8 || part === 9) return (spec.leg ?? 1) > 1 ? ((spec.leg ?? 1) - t) * legLen : OUT;
      return OUT;
    }
    if (kind === "shoes") {
      if (part === 8 || part === 9) return 0.05;
      if (part === 3 || part === 4) return (t - (1 - (spec.height ?? 0.08))) * legLen;
      return OUT;
    }
    if (kind === "gloves") {
      if (part === 6 || part === 7) {
        if (!spec.fingerless) return 0.05;
        return 0.075 - Math.abs(x - (x > 0 ? F.wr[0].x : F.wr[1].x));
      }
      if (part === 1 || part === 2) return (t - 0.94) * armLen;
      return OUT;
    }
    if (kind === "custom") return spec.cover(i, { part, t, x, y, z, th, F, neckY, shoulderY, pelvisY, waistY, hemY, armLen, legLen });
    return OUT;
  };
}

// ---------------------------------------------------------------- fabric shader
const FABRIC = { cotton: 0, denim: 1, canvas: 2, knit: 3, flannel: 4, leather: 5, nylon: 6, corduroy: 7, wool: 8, rubber: 9, suede: 10, rib: 11 };
const DECAL = { pocket: 1, patchMark: 2, cross: 3, insignia: 4, stripe: 5, tape: 6, zip: 7, buttons: 8, print: 9, stain: 10, laces: 11, piping: 12 };

const sa0 = Math.sin;
// half-width of a boot last at s (0 heel → 1 toe)
export function lastHalfW(W0, s) {
  const tip = s > 0.8 ? Math.sqrt(Math.max(0.05, 1 - ((s - 0.8) / 0.2) ** 2)) : 1, back = s < 0.08 ? Math.sqrt(Math.max(0.2, 1 - ((0.08 - s) / 0.08) ** 2)) : 1;
  return W0 * (0.72 + 0.28 * Math.sin(Math.min(1, s / 0.72) * Math.PI / 2)) * tip * back;
}

export function fabricMaterial(spec) {
  const fab = spec.fabric || {};
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: spec.double ? THREE.DoubleSide : THREE.FrontSide });
  mat.name = "fabric:" + (spec.id || "");
  const decals = (spec.decals || []).slice(0, 10);
  const U = {
    uType: { value: FABRIC[fab.type || "cotton"] }, uCol: { value: new THREE.Color(fab.color ?? 0x777777) }, uCol2: { value: new THREE.Color(fab.color2 ?? fab.color ?? 0x555555) },
    uCol3: { value: new THREE.Color(fab.color3 ?? 0x222222) }, uScale: { value: fab.scale ?? 1 }, uRough: { value: fab.rough ?? 0.9 }, uSheen: { value: fab.sheen ?? 0 },
    uSeam: { value: new THREE.Vector4(fab.stitch ?? 0.5, fab.seamDepth ?? 0.5, fab.hem ?? 0.012, fab.hemStitch ?? 1) }, uStitchCol: { value: new THREE.Color(fab.stitchColor ?? fab.color2 ?? 0x999999) },
    uStitchedEdges: { value: fab.stitchedEdges ? 1 : 0 },
    uFade: { value: fab.fade ?? 0.15 }, uDirt: { value: spec.dirt ?? 0.1 }, uWear: { value: spec.wear ?? 0.1 }, uBlood: { value: 0 },
    uDA: { value: Array.from({ length: 10 }, (_, i) => new THREE.Vector4(...(decals[i] ? [decals[i].u, decals[i].v, decals[i].w, decals[i].h] : [0, 0, 0, 0]))) },
    uDB: { value: Array.from({ length: 10 }, (_, i) => new THREE.Vector4(decals[i] ? DECAL[decals[i].kind] : 0, decals[i]?.part ?? 0, decals[i]?.rot ?? 0, decals[i]?.k ?? 1)) },
    uDC: { value: Array.from({ length: 10 }, (_, i) => new THREE.Color(decals[i]?.color ?? 0x000000)) },
    uRidge: { value: fab.ridge ?? 0 },
    uSway: { value: new THREE.Vector3() }, uSwayP: { value: new THREE.Vector4(spec.swayFrom ?? 0.95, spec.sway ?? 0, 0, 0) },
    uBend: { value: new THREE.Vector4() },
  };
  mat.userData.u = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 rest; attribute vec4 gp; attribute vec4 seam; varying vec3 vRest; varying vec4 vGp; varying vec4 vSeam; varying vec3 vRestN;\nuniform vec3 uSway; uniform vec4 uSwayP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest; vGp = gp; vSeam = seam; vRestN = normal;")
      .replace("#include <skinning_vertex>", "#include <skinning_vertex>\n  transformed += uSway * smoothstep(uSwayP.x, uSwayP.x - 0.35, rest.y) * uSwayP.y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform vec4 uBend;
varying vec3 vRest; varying vec4 vGp; varying vec4 vSeam; varying vec3 vRestN;
uniform int uType; uniform vec3 uCol, uCol2, uCol3, uStitchCol; uniform float uScale, uRough, uSheen, uFade, uDirt, uWear, uBlood, uRidge;
uniform vec4 uSeam; uniform float uStitchedEdges; uniform vec4 uDA[10]; uniform vec4 uDB[10]; uniform vec3 uDC[10];
${NOISE}
float fabH = 0.0; float fabR = 0.9; vec3 fabC = vec3(1.0);
// triplanar 2D coordinates from the rest position and normal
vec2 tri(vec3 p, vec3 n){ vec3 a = abs(n); return a.x > a.y && a.x > a.z ? p.zy : (a.y > a.z ? p.xz : p.xy); }
float lineAA(float d, float w){ float f = fwidth(d) + 1e-5; return 1.0 - smoothstep(w - f, w + f, abs(d)); }
float dashes(float s, float period){ return step(0.45, fract(s / period)); }
// decal-space coordinates for a decal on part p (0 torso: u=angle, v=height m; 1/2 arms, 3/4 legs: u=angle, v=t)
vec2 dsp(int part){ return vec2(vGp.x, vGp.y); }
`)
      .replace("#include <map_fragment>", `
  vec3 n0 = normalize(vRestN);
  vec2 uv = tri(vRest, n0) * uScale;
  float s = vGp.x * (vGp.z < 0.5 ? 0.16 : 0.05), hgt = vGp.y;     // arc length around the part and height (torso) / t (limbs)
  vec3 base = uCol; float h = 0.0; float rough = uRough;
  float px = max(1e-5, length(fwidth(vRest)));            // metres per pixel
  #define VIS(period) smoothstep(0.55, 0.18, px / (period))
  float grain = mix(0.5, ph_n3(vRest * 900.0 * uScale), VIS(0.0011 / uScale));
  if (uType == 1) {               // denim: 3/1 twill, indigo warp over white weft, faded on the high points
    float k = VIS(0.0026 / uScale);
    float tw = fract((uv.x + uv.y) * 380.0); h = mix(0.5, smoothstep(0.2, 0.5, tw) * smoothstep(1.0, 0.7, tw), k);
    base = mix(uCol2, uCol, 0.78 + 0.22 * h);
    base *= 0.9 + 0.2 * ph_n3(vec3(uv * 55.0, 1.0) * vec3(1.0, 6.0, 1.0));
    h *= 0.6;
  } else if (uType == 2) {        // canvas / duck: coarse plain weave with slubs
    float k = VIS(0.007 / uScale);
    float a = sin(uv.x * 900.0), b = sin(uv.y * 900.0 + 1.3); h = 0.5 + 0.12 * (a + b) * k;
    base *= 0.92 + 0.12 * ph_n3(vec3(uv * vec2(40.0, 4.0), 2.0)) + 0.05 * (h - 0.5);
  } else if (uType == 3 || uType == 11) {  // knit / rib: vertical columns of chevrons
    float per = uType == 11 ? 0.0045 : 0.003, k = VIS(per);
    float col = fract(s * (uType == 11 ? 220.0 : 330.0));
    float row = fract(hgt * 420.0 * (vGp.z < 0.5 ? 1.0 : 6.0) + abs(col - 0.5));
    float hh = (uType == 11 ? smoothstep(0.0, 0.5, col) * smoothstep(1.0, 0.5, col) : 0.6 * smoothstep(0.0, 0.5, row) * smoothstep(1.0, 0.5, row) + 0.4 * smoothstep(0.1, 0.5, col) * smoothstep(0.9, 0.5, col));
    h = mix(0.5, hh, k);
    base *= 0.82 + 0.25 * h + 0.06 * ph_n3(vRest * 120.0); rough = max(rough, 0.95);
  } else if (uType == 4) {        // flannel: a two-colour plaid, brushed
    vec2 pl = vec2(s, hgt) * 9.0 * uScale;
    vec2 fp = fwidth(pl) + 1e-4;
    float bx = smoothstep(0.5 - fp.x, 0.5 + fp.x, fract(pl.x)), by = smoothstep(0.5 - fp.y, 0.5 + fp.y, fract(pl.y));
    float fx = smoothstep(0.86 - fp.x * 2.0, 0.86 + fp.x * 2.0, fract(pl.x * 2.0 + 0.07)), fy = smoothstep(0.86 - fp.y * 2.0, 0.86 + fp.y * 2.0, fract(pl.y * 2.0 + 0.07));
    base = mix(uCol, uCol2, (bx + by) * 0.5);
    base = mix(base, uCol3, max(fx, fy) * 0.7);
    base *= 0.92 + 0.12 * ph_fbm(vRest * 160.0);
    h = 0.5 + 0.3 * (ph_n3(vRest * 1200.0) - 0.5) * VIS(0.0009);
  } else if (uType == 5 || uType == 10) {  // leather / suede: pebbled, creased, with soft sheen
    float f = uType == 5 ? 700.0 : 1400.0, k = VIS(1.4 / f);
    h = mix(0.5, ph_fbm(vRest * f), k) + 0.25 * (ph_n3(vRest * 90.0) - 0.5);
    base *= 0.85 + 0.3 * h; rough = uType == 5 ? 0.5 + 0.25 * h : 0.95;
  } else if (uType == 6) {        // nylon / satin flight jacket: fine ripstop, glossy
    float k = VIS(0.011);
    float rs = max(lineAA(fract(uv.x * 90.0) - 0.5, 0.03), lineAA(fract(uv.y * 90.0) - 0.5, 0.03)) * k;
    h = 0.5 + rs * 0.3; base *= 0.95 + 0.05 * rs; rough = 0.42;
  } else if (uType == 7) {        // corduroy: soft vertical wales
    float k = VIS(0.006);
    float w = fract(s * 160.0); h = mix(0.5, smoothstep(0.0, 0.5, w) * smoothstep(1.0, 0.5, w), k);
    base *= 0.75 + 0.36 * h; rough = 0.97;
  } else if (uType == 8) {        // wool: felted, heathered
    h = mix(0.5, ph_fbm(vRest * 1800.0), VIS(0.0008)); base *= 0.85 + 0.25 * h + 0.06 * (ph_n3(vRest * 240.0) - 0.5);
  } else if (uType == 9) {        // rubber soles / gum
    h = 0.5 + (ph_n3(vRest * 400.0) - 0.5) * 0.3 * VIS(0.0025); rough = 0.8;
  } else {                        // cotton jersey
    h = 0.5 + 0.2 * sin(uv.x * 1600.0) * sin(uv.y * 1600.0) * VIS(0.004);
    base *= 0.94 + 0.08 * ph_n3(vRest * 140.0);
  }
  base *= 0.96 + 0.08 * grain;
  // fold creases: long soft wrinkles round the elbows, knees, waist and armpits
  float crease = 0.0;
  if (vGp.z > 0.5 && vGp.z < 4.5) {
    int li = int(vGp.z + 0.5) - 1; float bend = li == 0 ? uBend.x : li == 1 ? uBend.y : li == 2 ? uBend.z : uBend.w;
    float joint = smoothstep(0.22, 0.0, abs(vGp.y - 0.52));
    // compression folds: rings round the inside of the joint, sharper and deeper the more it bends
    float inside = smoothstep(-0.2, 1.0, cos(vGp.x - (li < 2 ? 3.14159 : 0.0)));
    float rings = 0.5 + 0.5 * sin(vGp.y * 140.0 + ph_n3(vec3(vGp.x * 2.0, vGp.y * 9.0, 3.0)) * 5.0);
    crease = joint * (0.35 * ph_n3(vec3(vGp.x * 3.0, vGp.y * 40.0, 1.0)) + bend * (0.4 + 0.9 * inside) * rings);
    h += joint * bend * rings * 0.9 * VIS(0.02);
  }
  else { crease = smoothstep(0.08, 0.0, abs(vGp.y - 1.02)) * ph_n3(vec3(vGp.x * 2.5, vGp.y * 50.0, 3.0)) * 0.7; }
  base *= 1.0 - crease * 0.16;
  // seams: four scalar fields, a line where each crosses zero; double stitching beside it
  float sd = 1.0;
  for (int k = 0; k < 4; k++) { float d = vSeam[k]; if (d > 50.0) continue;
    float l = lineAA(d, 0.0012); h -= l * uSeam.y * 1.4; base *= 1.0 - l * 0.35;
    float st = lineAA(abs(d) - 0.0045, 0.00045) * dashes(vRest.x + vRest.y + vRest.z, 0.004) * VIS(0.004);
    base = mix(base, uStitchCol, st * uSeam.x); h += st * 0.3; sd = min(sd, abs(d)); }
  // Hems, cuffs and plackets are covered by the same distance-to-edge field.
  float hem = vGp.w;
  if (uStitchedEdges > 0.5) {
    float band = 1.0 - smoothstep(uSeam.z - 0.002, uSeam.z + 0.002, hem);
    float crease = lineAA(hem - uSeam.z, 0.001);
    float roll = lineAA(hem - 0.0025, 0.0025);
    base *= 1.0 - band * 0.24 - crease * 0.14;
    base += uCol * roll * 0.17;
    h += band * 0.44 + roll * 0.45 - crease * 0.65;
    float period = 0.006;
    float along = vGp.z > 0.5 ? s : dot(vRest, vec3(0.78, 0.94, 0.58));
    float phase = fract(along / period + 0.5) - 0.5;
    float dash = mix(0.55, lineAA(phase, 0.32), VIS(period));
    float nextDash = mix(0.55, lineAA(fract(phase + 0.35) - 0.5, 0.32), VIS(period));
    float rows = lineAA(hem - 0.0065, 0.0012) * dash + lineAA(hem - 0.016, 0.0013) * nextDash;
    base = mix(base, uStitchCol, clamp(rows * 0.82, 0.0, 1.0));
    h += rows * 0.31;
  } else if (hem < uSeam.z * 1.6) {
    float band = smoothstep(uSeam.z, uSeam.z * 0.85, hem);
    h += band * 0.35 - lineAA(hem - uSeam.z, 0.0007) * 0.8;
    float st = lineAA(hem - uSeam.z * 0.62, 0.00045) * dashes(vRest.x + vRest.y * 1.3 + vRest.z, 0.0042) * uSeam.w * VIS(0.004);
    base = mix(base, uStitchCol, st * uSeam.x);
    if (uType == 11 || uType == 3) base *= 1.0;
  }
  // decals
  for (int k = 0; k < 10; k++) {
    int kind = int(uDB[k].x); if (kind == 0) continue;
    bool torsoD = uDB[k].y < 0.5; if (torsoD != (vGp.z < 0.5)) continue;
    if (!torsoD && abs(uDB[k].y - vGp.z) > 0.5) continue;
    vec2 c = uDA[k].xy, hs = uDA[k].zw; vec2 d = vec2(vGp.x - c.x, vGp.y - c.y);
    if (torsoD) d.x *= 0.16; else d.x *= 0.05;      // angle → metres (approx.)
    float ca = cos(uDB[k].z), sa = sin(uDB[k].z); d = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);
    vec2 a = abs(d) / hs; if (max(a.x, a.y) > 1.35) continue;
    vec3 dc = uDC[k]; float kk = uDB[k].w;
    float box = 1.0 - smoothstep(0.96, 1.0, max(a.x, a.y));
    float edge = lineAA(max(a.x, a.y) - 1.0, 0.05);
    if (kind == 1) {          // pocket: an outline seam, stitched, with a flap shadow at the top
      h += box * 0.25 - edge * 0.9; base *= 1.0 - edge * 0.25;
      float flap = smoothstep(0.55, 0.5, d.y / hs.y) * smoothstep(0.62, 0.58, d.y / hs.y);
      h -= flap * 0.8; base *= 1.0 - flap * 0.25;
      float st = lineAA(max(a.x, a.y) - 0.88, 0.015) * dashes(d.x + d.y, 0.004);
      base = mix(base, uStitchCol, st * uSeam.x * box);
    } else if (kind == 2) {   // patch mark: the cloth under a torn-off patch, darker and less faded, with stitch holes
      base = mix(base, base * 0.78, box);
      float holes = lineAA(max(a.x, a.y) - 0.93, 0.02) * dashes(d.x * 1.3 + d.y, 0.004);
      base *= 1.0 - holes * 0.5; h -= holes * 0.5;
      float thread = lineAA(max(a.x, a.y) - 0.93, 0.01) * step(0.82, ph_n3(vec3(d * 900.0, 3.0)));
      base = mix(base, dc, thread * 0.8);
    } else if (kind == 3) {   // hand-painted red cross on a pale disc
      float disc = smoothstep(1.0, 0.94, length(a));
      float cr = max(step(abs(d.x) / hs.x, 0.22) * step(abs(d.y) / hs.y, 0.66), step(abs(d.y) / hs.y, 0.22) * step(abs(d.x) / hs.x, 0.66));
      float brush = 0.85 + 0.25 * ph_n3(vec3(d * 300.0, 5.0));
      base = mix(base, vec3(0.78, 0.74, 0.66), disc * 0.9);
      base = mix(base, dc * brush, cr * smoothstep(0.35, 0.6, ph_n3(vec3(d * 900.0, 9.0)) + 0.5));
    } else if (kind == 4) {   // regime insignia: a sunburst G
      float r = length(a); float ang = atan(d.y, d.x);
      float rays = step(0.5, fract(ang * 12.0 / 6.2832)) * smoothstep(1.0, 0.95, r) * step(0.55, r);
      float ring = smoothstep(0.52, 0.48, r) * smoothstep(0.3, 0.34, r);
      float gap = step(-0.2, d.y / hs.y) * step(0.0, d.x / hs.x) * step(abs(d.y / hs.y), 0.5) * step(r, 0.53);
      float bar = step(abs(d.y / hs.y), 0.06) * step(0.0, d.x / hs.x) * step(d.x / hs.x, 0.42);
      float g = max(ring * (1.0 - gap * step(0.06, d.y / hs.y)), bar);
      base = mix(base, dc, max(rays * 0.85, g)); h += max(rays, g) * 0.3;
    } else if (kind == 5) {   // stripe band
      base = mix(base, dc, box * kk);
    } else if (kind == 6) {   // name tape: a strip with a stitched edge and blocky marks
      base = mix(base, dc, box);
      float marks = step(0.55, ph_n3(vec3(floor(d.x / hs.x * 6.0), 1.0, 2.0))) * step(abs(d.y / hs.y), 0.45) * step(abs(d.x / hs.x), 0.8);
      base = mix(base, uCol3, marks * box * 0.8); h += edge * 0.4;
    } else if (kind == 7) {   // zip: teeth down a line, with a tape either side
      float tape = step(a.x, 1.0) * step(a.y, 1.0);
      float teeth = step(a.x, 0.35) * step(0.5, fract(d.y * 400.0));
      base = mix(base, mix(dc * 0.6, dc, teeth), tape); h += teeth * 0.6 * tape; rough = mix(rough, 0.35, teeth * tape);
    } else if (kind == 8) {   // buttons down a placket
      float cell = fract(d.y / (hs.y * 0.25)) - 0.5; float btn = smoothstep(0.6, 0.5, length(vec2(d.x / hs.x * 2.0, cell * 2.6)));
      float plk = step(a.x, 1.0) * step(a.y, 1.0);
      h -= lineAA(d.x / hs.x - 1.0, 0.04) * plk; h += btn * 0.8 * plk; base = mix(base, dc, btn * plk);
    } else if (kind == 10) {  // stain (blood, oil)
      float st = smoothstep(0.55, 0.45, length(a) + 0.4 * ph_fbm(vec3(d * 120.0, 4.0)));
      base = mix(base, dc, st * kk);
    } else if (kind == 11) {  // laces: crossing diagonals over a tongue
      float zig = lineAA(fract(d.y / hs.y * 3.0 + abs(d.x / hs.x) * 0.5) - 0.5, 0.08) * box;
      base = mix(base * 0.85 * box + base * (1.0 - box), dc, zig); h += zig;
    } else if (kind == 12) {  // piping: a coloured line
      base = mix(base, dc, lineAA(d.y / hs.y, 0.4) * step(a.x, 1.0));
    }
  }
  // fade on the high points and sun-bleach on the shoulders, grime toward the hems and knees, wear (scuffs, frays)
  base = mix(base, base * 1.18 + 0.03, uFade * smoothstep(0.3, 1.0, h) * 0.6);
  float low = vGp.z < 0.5 ? smoothstep(0.55, 0.0, vRest.y) : (vGp.z > 2.5 ? smoothstep(0.3, 1.0, vGp.y) + smoothstep(0.08, 0.0, abs(vGp.y - 0.55)) : smoothstep(0.75, 1.0, vGp.y));
  float dirt = clamp(uDirt * (0.35 + 1.2 * low) * smoothstep(0.35, 0.75, ph_fbm(vRest * 26.0) + 0.25 * low), 0.0, 0.9);
  // road dust: pale and dry, settling in the low places; a little dark grime where hands and knees rub
  vec3 dust = vec3(0.56, 0.48, 0.38) * (0.85 + 0.3 * ph_n3(vRest * 300.0));
  base = mix(base, dust, dirt * 0.42);
  base *= 1.0 - 0.18 * uDirt * smoothstep(0.7, 0.9, ph_fbm(vRest * 45.0 + 9.0)) * low;
  float scuff = uWear * smoothstep(0.62, 0.8, ph_fbm(vRest * 60.0)) * (0.4 + low);
  base = mix(base, base * 1.25 + 0.04, scuff * 0.5);
  fabH = h; fabR = rough;
  diffuseColor.rgb *= base;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = fabR;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  {   // bump from the fabric height (three's perturbNormalArb), 0.45 mm of relief
    vec3 sp = -vViewPosition, dpx = dFdx(sp), dpy = dFdy(sp);
    vec2 dH = vec2(dFdx(fabH), dFdy(fabH)) * 0.00045;
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
    normal = normalize(abs(det) * normal - grad);
  }`);
  };
  mat.customProgramCacheKey = () => "ph-fabric-1";
  return mat;
}

// ---------------------------------------------------------------- building a shell
// spec: { id, kind, ...coverage, thick (m), loose (m or fn(f) → m), relax (iterations), fabric, decals, seams: [fn(f) → signed m]×≤4, hideBody }
export function addGarment(p, spec) {
  const F = bodyFrame(p), base = p.base, m = base.body, P = F.pos, BN = p.bodyNormals, n = m.count, W = m.weld;
  const cover = coverFn(p, spec);
  const cv = new Float32Array(n); for (let i = 0; i < n; i++) cv[i] = cover(i);
  // ---- clip the body's triangles to the covered region. A shell vertex is a body vertex, or a point on a body edge.
  const V = [];                // { a, b, t, key }
  const keyIdx = new Map();
  const vert = (a, b, t) => {
    let key;
    if (b < 0 || t <= 0) { key = "v" + W[a]; b = -1; t = 0; }
    else { const wa = W[a], wb = W[b]; key = wa < wb ? "e" + wa + "_" + wb : "e" + wb + "_" + wa; if (wa > wb) { const s = a; a = b; b = s; t = 1 - t; } }
    // vertices at the same welded place share an id (for relaxing), but keep their own index per UV island
    const k2 = key + "|" + a;
    if (keyIdx.has(k2)) return keyIdx.get(k2);
    const id = V.length; V.push({ a, b, t, key }); keyIdx.set(k2, id); return id;
  };
  const I = m.index, tris = [];
  for (let tt = 0; tt < I.length; tt += 3) {
    const ids = [I[tt], I[tt + 1], I[tt + 2]], c = ids.map((i) => cv[i]);
    if (c[0] <= 0 && c[1] <= 0 && c[2] <= 0) continue;
    if (c[0] > 0 && c[1] > 0 && c[2] > 0) { tris.push(vert(ids[0], -1, 0), vert(ids[1], -1, 0), vert(ids[2], -1, 0)); continue; }
    const poly = [];
    for (let e = 0; e < 3; e++) {
      const i0 = ids[e], i1 = ids[(e + 1) % 3], c0 = c[e], c1 = c[(e + 1) % 3];
      if (c0 > 0) poly.push(vert(i0, -1, 0));
      if ((c0 > 0) !== (c1 > 0)) poly.push(vert(i0, i1, c0 / (c0 - c1)));
    }
    for (let k = 1; k + 1 < poly.length; k++) tris.push(poly[0], poly[k], poly[k + 1]);
  }
  if (!tris.length) return null;
  const N = V.length;
  // per-vertex data
  const vp = new Float32Array(N * 3), vn = new Float32Array(N * 3), fr = [];
  const lerpAng = (a, b, t) => { let d = b - a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
  for (let k = 0; k < N; k++) {
    const { a, b, t } = V[k];
    for (let c = 0; c < 3; c++) {
      vp[k * 3 + c] = b < 0 ? P[a * 3 + c] : P[a * 3 + c] * (1 - t) + P[b * 3 + c] * t;
      vn[k * 3 + c] = b < 0 ? BN[a * 3 + c] : BN[a * 3 + c] * (1 - t) + BN[b * 3 + c] * t;
    }
    const l = Math.hypot(vn[k * 3], vn[k * 3 + 1], vn[k * 3 + 2]) || 1; vn[k * 3] /= l; vn[k * 3 + 1] /= l; vn[k * 3 + 2] /= l;
    const src = b >= 0 && t > 0.5 ? b : a;
    fr.push({ part: F.part[src], t: b < 0 ? F.t[a] : F.t[a] * (1 - t) + F.t[b] * t, th: b < 0 ? F.theta[a] : lerpAng(F.theta[a], F.theta[b], t),
      x: vp[k * 3], y: vp[k * 3 + 1], z: vp[k * 3 + 2], F, p });
  }
  // welded ids and neighbours
  const wKey = new Map(), wIdx = new Int32Array(N);
  for (let k = 0; k < N; k++) { const key = V[k].key; if (!wKey.has(key)) wKey.set(key, wKey.size); wIdx[k] = wKey.get(key); }
  const nW = wKey.size, rep = new Int32Array(nW).fill(-1);
  for (let k = 0; k < N; k++) if (rep[wIdx[k]] < 0) rep[wIdx[k]] = k;
  const nbS = Array.from({ length: nW }, () => new Set()), edgeUse = new Map();
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = wIdx[tris[t + e]], b = wIdx[tris[t + (e + 1) % 3]];
    if (a === b) continue;
    nbS[a].add(b); nbS[b].add(a);
    const key = a < b ? a * 4194304 + b : b * 4194304 + a;
    const prev = edgeUse.get(key);
    edgeUse.set(key, prev === undefined ? [tris[t + e], tris[t + (e + 1) % 3]] : null);
  }
  const snb = nbS.map((s) => Int32Array.from(s));
  const boundary = new Uint8Array(nW), cut = new Uint8Array(nW);
  const cutY = spec.kind === "top" && (spec.hemY ?? -1) < F.hip[0].y - 0.02 ? (spec.skirtFrom ?? F.hip[0].y - 0.025) : null;
  for (const [key, v] of edgeUse) if (v) { boundary[wIdx[v[0]]] = 1; boundary[wIdx[v[1]]] = 1; }
  // ---- grow the shell: offset along the body normal, then drape (Laplacian bridges hollows; a floor keeps it off the body)
  const wp = new Float32Array(nW * 3), wn = new Float32Array(nW * 3), base0 = new Float32Array(nW * 3), floor = new Float32Array(nW);
  const thick = spec.thick ?? 0.004;
  for (let w = 0; w < nW; w++) {
    const k = rep[w], f0 = fr[k];
    const pit = f0.part === 0 ? Math.max(0, 1 - Math.abs(Math.abs(f0.x) - Math.abs(F.sh[0].x) + 0.03) / 0.07) * Math.max(0, 1 - Math.abs(f0.y - (F.sh[0].y - 0.12)) / 0.12)
      : (f0.part === 1 || f0.part === 2) ? Math.max(0, 1 - f0.t / 0.25) : 0;
    const off = thick + (spec.layer ?? 1) * 0.0035 + pit * 0.006 * (spec.layer ?? 1) + (typeof spec.loose === "function" ? spec.loose(f0) : (spec.loose ?? 0));
    floor[w] = thick * 0.9 + (spec.layer ?? 1) * 0.0035 + (spec.floorLoose ? off - thick : 0);
    for (let c = 0; c < 3; c++) { wn[w * 3 + c] = vn[k * 3 + c]; base0[w * 3 + c] = vp[k * 3 + c]; wp[w * 3 + c] = vp[k * 3 + c] + vn[k * 3 + c] * off; }
  }
  // never inside a lower layer: each garment records its offset per body place; a higher layer keeps a gap above it
  p.layerOff ||= new Map();
  const myLayer = spec.layer ?? 1, under = new Float32Array(nW);
  for (let w = 0; w < nW; w++) {
    const bwId = W[V[rep[w]].a]; let u = 0;
    for (const [lay, offs] of p.layerOff) if (lay < myLayer && offs.has(bwId)) u = Math.max(u, offs.get(bwId));
    under[w] = u;
    if (u > 0) {
      floor[w] = Math.max(floor[w], u + (spec.layerGap ?? 0.004) + thick * 0.5);
      const cur = (wp[w * 3] - base0[w * 3]) * wn[w * 3] + (wp[w * 3 + 1] - base0[w * 3 + 1]) * wn[w * 3 + 1] + (wp[w * 3 + 2] - base0[w * 3 + 2]) * wn[w * 3 + 2];
      if (cur < floor[w]) for (let c = 0; c < 3; c++) wp[w * 3 + c] += wn[w * 3 + c] * (floor[w] - cur);
    }
  }
  const tmp = new Float32Array(nW * 3);
  const keepOff = () => {
    for (let w = 0; w < nW; w++) {
      const dx = wp[w * 3] - base0[w * 3], dy = wp[w * 3 + 1] - base0[w * 3 + 1], dz = wp[w * 3 + 2] - base0[w * 3 + 2];
      const d = dx * wn[w * 3] + dy * wn[w * 3 + 1] + dz * wn[w * 3 + 2];
      if (d < floor[w]) { const k = floor[w] - d; wp[w * 3] += wn[w * 3] * k; wp[w * 3 + 1] += wn[w * 3 + 1] * k; wp[w * 3 + 2] += wn[w * 3 + 2] * k; }
    }
  };
  const smooth = (lam, bw) => {
    for (let w = 0; w < nW; w++) {
      const L = snb[w]; let x = 0, y = 0, z = 0;
      for (const o of L) { x += wp[o * 3]; y += wp[o * 3 + 1]; z += wp[o * 3 + 2]; }
      const f = L.length ? lam * (boundary[w] ? bw : 1) : 0, inv = 1 / Math.max(1, L.length);
      tmp[w * 3] = wp[w * 3] + f * (x * inv - wp[w * 3]); tmp[w * 3 + 1] = wp[w * 3 + 1] + f * (y * inv - wp[w * 3 + 1]); tmp[w * 3 + 2] = wp[w * 3 + 2] + f * (z * inv - wp[w * 3 + 2]);
    }
    wp.set(tmp);
  };
  const drape = spec.drape ?? 10;
  for (let it = 0; it < drape; it++) { smooth(0.6, 0.5); keepOff(); }      // shrink-wrap: bridges the hollows, rides the high points
  // hang: below the chest a top falls straight from its widest point instead of following the waist in
  if (spec.hang) {
    const bins = 48, env = new Float32Array(bins), cz = F.spineZ, top = F.sh[0].y - 0.05;
    const ang = (w) => Math.atan2(wp[w * 3], wp[w * 3 + 2] - cz), bin = (a) => Math.min(bins - 1, Math.floor((a + Math.PI) / (2 * Math.PI) * bins));
    let chestY = 0, best = 0;
    for (let w = 0; w < nW; w++) { const f = fr[rep[w]]; if (f.part !== 0 || wp[w * 3 + 1] > top || wp[w * 3 + 1] < top - 0.3) continue; const r = Math.hypot(wp[w * 3], wp[w * 3 + 2] - cz); if (r > best) { best = r; chestY = wp[w * 3 + 1]; } }
    for (let w = 0; w < nW; w++) { const f = fr[rep[w]]; if (f.part !== 0 || wp[w * 3 + 1] > top || wp[w * 3 + 1] < chestY - 0.06) continue; const b = bin(ang(w)); env[b] = Math.max(env[b], Math.hypot(wp[w * 3], wp[w * 3 + 2] - cz)); }
    for (let k = 0; k < 3; k++) { const e2 = env.slice(); for (let b = 0; b < bins; b++) env[b] = Math.max(e2[b], (e2[(b + 1) % bins] + e2[(b + bins - 1) % bins]) / 2); }
    for (let w = 0; w < nW; w++) {
      const f = fr[rep[w]], y = wp[w * 3 + 1];
      if (f.part !== 0 || y >= chestY) continue;
      const k = spec.hang * Math.min(1, (chestY - y) / 0.12), a = ang(w), r = Math.hypot(wp[w * 3], wp[w * 3 + 2] - cz), R = env[bin(a)] * (1 - 0.04 * (chestY - y) / 0.3);
      if (R > r) { const s = 1 + (R / r - 1) * k; wp[w * 3] *= s; wp[w * 3 + 2] = cz + (wp[w * 3 + 2] - cz) * s; }
    }
    for (let it = 0; it < 3; it++) smooth(0.5, 0.3);
  }
  // straight legs: below the thigh a trouser leg falls as a tube, at least as wide as it is round the knee
  if (spec.legHang) {
    for (const [legPart, k] of [[3, 0], [4, 1]]) {
      const hip = F.hip[k], ank = F.ank[k];
      const axisAt = (y) => { const t = (hip.y - y) / (hip.y - ank.y); return [hip.x + (ank.x - hip.x) * t, hip.z + (ank.z - hip.z) * t]; };
      const bins = 32, env = new Float32Array(bins);
      const ang = (w) => { const [ax, az] = axisAt(wp[w * 3 + 1]); return Math.atan2(wp[w * 3] - ax, wp[w * 3 + 2] - az); };
      const rad = (w) => { const [ax, az] = axisAt(wp[w * 3 + 1]); return Math.hypot(wp[w * 3] - ax, wp[w * 3 + 2] - az); };
      const bin = (a) => Math.min(bins - 1, Math.floor((a + Math.PI) / (2 * Math.PI) * bins));
      for (let w = 0; w < nW; w++) { const f = fr[rep[w]]; if (f.part !== legPart || f.t < 0.45 || f.t > 0.58) continue; const b = bin(ang(w)); env[b] = Math.max(env[b], rad(w)); }
      let mean = 0, nz = 0; for (const e of env) if (e > 0) { mean += e; nz++; } mean /= Math.max(1, nz);
      for (let b = 0; b < bins; b++) env[b] = Math.max(env[b], mean * 0.92);
      for (let w = 0; w < nW; w++) {
        const f = fr[rep[w]]; if (f.part !== legPart || f.t < 0.5) continue;
        const R = env[bin(ang(w))] * (1 - 0.1 * (f.t - 0.5)) * (1 + (spec.legFlare ?? 0) * (f.t - 0.5)), r = rad(w);
        const k2 = spec.legHang * Math.min(1, (f.t - 0.5) / 0.15);
        if (R > r) { const [ax, az] = axisAt(wp[w * 3 + 1]); const s = 1 + (R / r - 1) * k2; wp[w * 3] = ax + (wp[w * 3] - ax) * s; wp[w * 3 + 2] = az + (wp[w * 3 + 2] - az) * s; }
      }
    }
    for (let it = 0; it < 2; it++) smooth(0.4, 0.3);
  }
  // bridge: cloth spans hollows across the body instead of dipping into them. Each thin horizontal slice of the
  // torso is pushed out to its convex hull (no cleavage, no under-bust fold, no groin lines), with the body's small
  // relief smoothed away in between. spec.bridge = { from, to (m, absolute height), k (0..1), smooth }
  for (const BR of [spec.bridge, spec.bridge2]) if (BR) {
    const B0 = typeof BR === "function" ? BR(F) : BR, cz = F.spineZ, k = B0.k ?? 1;
    const pick = B0.select || ((f) => f.part === 0);
    const sel = []; for (let w = 0; w < nW; w++) { const f = fr[rep[w]], y = wp[w * 3 + 1]; if (pick(f) && y >= B0.from && y <= B0.to && (!B0.front || wp[w * 3 + 2] > cz)) sel.push(w); }
    const fade = (y) => Math.min(1, (y - B0.from) / 0.03, (B0.to - y) / 0.03);
    const pass = () => {
      const bins = new Map(), H = 0.012;
      for (const w of sel) { const b = Math.floor(wp[w * 3 + 1] / H); (bins.get(b) || bins.set(b, []).get(b)).push(w); }
      for (const [b, ws] of bins) {
        const pts = [...ws, ...(bins.get(b + 1) || []), ...(bins.get(b - 1) || [])].map((w) => [wp[w * 3], wp[w * 3 + 2] - cz]);
        if (B0.front) pts.push([0, -0.01]);       // front-only slices: close the hull behind the centre
        const hull = convexHull2(pts); if (hull.length < 3) continue;
        for (const w of ws) {
          const x = wp[w * 3], z = wp[w * 3 + 2] - cz, r = Math.hypot(x, z); if (r < 1e-4) continue;
          const R = rayHull(hull, x / r, z / r); if (!(R > r)) continue;
          const s = 1 + (R / r - 1) * k * Math.max(0, fade(wp[w * 3 + 1]));
          wp[w * 3] = x * s; wp[w * 3 + 2] = cz + z * s;
        }
      }
    };
    const inSel = new Uint8Array(nW); for (const w of sel) inSel[w] = 1;
    for (let round = 0; round < 3; round++) {
      pass();
      for (let it = 0; it < (B0.smooth ?? 4); it++) {
        for (const w of sel) { const L = snb[w]; let x = 0, y = 0, z = 0; for (const o of L) { x += wp[o * 3]; y += wp[o * 3 + 1]; z += wp[o * 3 + 2]; } const n2 = Math.max(1, L.length); tmp[w * 3] = wp[w * 3] * 0.5 + x / n2 * 0.5; tmp[w * 3 + 1] = wp[w * 3 + 1] * 0.5 + y / n2 * 0.5; tmp[w * 3 + 2] = wp[w * 3 + 2] * 0.5 + z / n2 * 0.5; }
        for (const w of sel) { wp[w * 3] = tmp[w * 3]; wp[w * 3 + 1] = tmp[w * 3 + 1]; wp[w * 3 + 2] = tmp[w * 3 + 2]; }
        keepOff();
      }
    }
    pass();
    for (let it = 0; it < 2; it++) smooth(0.3, 0.2);
    keepOff();
  }
  if (spec.extraSmooth) {
    const ew = new Float32Array(nW); for (let w = 0; w < nW; w++) ew[w] = spec.extraSmooth(fr[rep[w]]);
    for (let it = 0; it < (spec.extraIters ?? 12); it++) {
      for (let w = 0; w < nW; w++) {
        if (!ew[w]) { tmp[w * 3] = wp[w * 3]; tmp[w * 3 + 1] = wp[w * 3 + 1]; tmp[w * 3 + 2] = wp[w * 3 + 2]; continue; }
        const L = snb[w]; let x = 0, y = 0, z = 0; for (const o of L) { x += wp[o * 3]; y += wp[o * 3 + 1]; z += wp[o * 3 + 2]; }
        const f = 0.6 * ew[w] / Math.max(1, L.length), k = 0.6 * ew[w];
        tmp[w * 3] = wp[w * 3] * (1 - k) + x * f; tmp[w * 3 + 1] = wp[w * 3 + 1] * (1 - k) + y * f; tmp[w * 3 + 2] = wp[w * 3 + 2] * (1 - k) + z * f;
      }
      wp.set(tmp); keepOff();
    }
  }
  // a shoemaker's last: the foot part of a boot is rebuilt as a boot form (narrow heel, wide ball, low rounded toe,
  // high instep), sitting on top of the sole, instead of following the toes
  if (spec.last) {
    const L0 = spec.last;
    for (const part of [8, 9]) {
      const bb = new THREE.Box3(), pts = [];
      for (let i = 0; i < n; i++) if (F.part[i] === part) bb.expandByPoint(new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
      const zH = bb.min.z - 0.008, zT = bb.max.z + (L0.toe ?? 0.018), cx = (bb.min.x + bb.max.x) / 2, W0 = (bb.max.x - bb.min.x) / 2 + (L0.wide ?? 0.012);
      const sole = L0.sole ?? 0.016, heel = L0.heel ?? 0.014;
      (p._lasts ||= []).push({ part, cx, zH, zT, W0, sole, heel });
      for (let w = 0; w < nW; w++) {
        const f = fr[rep[w]]; if (f.part !== part) continue;
        const x = wp[w * 3], y = wp[w * 3 + 1], z = wp[w * 3 + 2];
        const s = Math.max(0, Math.min(1, (z - zH) / (zT - zH)));
        const halfW = lastHalfW(W0, s);
        const bottom = sole + (s < 0.3 ? heel : s < 0.36 ? heel * (0.36 - s) / 0.06 : 0);
        const top = s < 0.55 ? bb.max.y + 0.02 : bottom + (0.07 + (bb.max.y - 0.07) * Math.max(0, 1 - (s - 0.55) / 0.45) ** 1.5) * (s > 0.85 ? Math.sqrt(Math.max(0.1, 1 - ((s - 0.85) / 0.15) ** 2)) : 1);
        const cy = (bottom + Math.min(top, 0.11)) / 2, hy = Math.max(0.01, (Math.min(top, 0.11) - bottom) / 2);
        // project onto a rounded-box (superellipse) cross-section about the foot's axis
        const dx = x - cx, dy = y - cy; const a = Math.atan2(dy / hy, dx / halfW);
        const e = sa0(a) < 0 ? 6 : 2.4, ca = Math.cos(a), sa = Math.sin(a);
        const r = 1 / Math.pow(Math.pow(Math.abs(ca), e) + Math.pow(Math.abs(sa), e), 1 / e);
        let nx = cx + halfW * r * ca, ny = cy + hy * r * sa;
        if (y > 0.11) { nx = x; ny = y; }                                      // the shaft above the ankle stays as grown
        const k = y > 0.09 ? Math.max(0, 1 - (y - 0.09) / 0.02) : 1;
        wp[w * 3] = x + (nx - x) * k; wp[w * 3 + 1] = Math.max(bottom, y + (ny - y) * k);
        if (s > 0.97) wp[w * 3 + 2] = Math.min(z, zT);
      }
    }
    for (let it = 0; it < 2; it++) smooth(0.35, 0.2);
  }
  for (let it = 0; it < (spec.relax ?? 4); it++) { if (spec.last) { smooth(0.3, 0.2); continue; } smooth(0.5, 0.35); smooth(-0.52, 0.35); keepOff(); }
  {
    const offs = p.layerOff.get(myLayer) || new Map();
    for (let w = 0; w < nW; w++) {
      const d = (wp[w * 3] - base0[w * 3]) * wn[w * 3] + (wp[w * 3 + 1] - base0[w * 3 + 1]) * wn[w * 3 + 1] + (wp[w * 3 + 2] - base0[w * 3 + 2]) * wn[w * 3 + 2];
      const bwId = W[V[rep[w]].a]; offs.set(bwId, Math.max(offs.get(bwId) || 0, d + thick));
    }
    p.layerOff.set(myLayer, offs);
  }
  // distance to the hem (breadth-first over the shell, metres)
  const hemD = new Float32Array(nW).fill(1e3), queue = [];
  if (cutY !== null) for (let w = 0; w < nW; w++) if (boundary[w] && vp[rep[w] * 3 + 1] - cutY < 0.03 && vp[rep[w] * 3 + 1] - cutY > -0.005) cut[w] = 1;
  for (let w = 0; w < nW; w++) if (boundary[w] && !cut[w]) { hemD[w] = 0; queue.push(w); }
  for (let qi = 0; qi < queue.length; qi++) {
    const w = queue[qi];
    for (const o of snb[w]) {
      const d = hemD[w] + Math.hypot(wp[o * 3] - wp[w * 3], wp[o * 3 + 1] - wp[w * 3 + 1], wp[o * 3 + 2] - wp[w * 3 + 2]);
      if (d < hemD[o] && d < 0.08) { hemD[o] = d; queue.push(o); }
    }
  }
  // ---- assemble: the shell, plus a turned-in rim along every boundary edge so hems have thickness
  const rimTh = spec.rim ?? Math.max(0.004, thick * 1.2), stitchedEdges = spec.fabric?.stitchedEdges;
  const pos = [], nor = [], skI = [], skW = [], rest = [], gp = [], seam = [], idx = [];
  const seamFns = spec.seams || [];
  // skin weights per welded shell vertex, then smoothed over the shell (loose cloth bends as one piece instead of
  // pinching at each joint). Torso panels of loose tops let go of the arm chain away from the armhole.
  const boneOf = base.bones.map((b) => b.name);
  const armChain = (j) => /^(upperarm|lowerarm|hand)_/.test(boneOf[j]);
  let wm = new Array(nW);
  for (let w = 0; w < nW; w++) {
    const { a, b, t } = V[rep[w]], acc = new Map();
    for (const [v, f] of b < 0 ? [[a, 1]] : [[a, 1 - t], [b, t]]) for (let c = 0; c < 4; c++) { const j = m.skinIndex[v * 4 + c], wt = m.skinWeight[v * 4 + c] * f; if (wt > 0) acc.set(j, (acc.get(j) || 0) + wt); }
    const f = fr[rep[w]];
    if (spec.kind === "top" && (f.part === 3 || f.part === 4)) {
      const pel = base.boneIndex.get("pelvis"); let moved = 0;
      for (const [j, wt] of acc) if (/^(thigh|calf)_/.test(boneOf[j])) { acc.set(j, wt * 0.7); moved += wt * 0.3; }
      acc.set(pel, (acc.get(pel) || 0) + moved);
    }
    if (spec.looseTorso && f.part === 0) {
      const ax = Math.abs(f.x) - Math.abs(F.sh[0].x) + 0.06;            // > 0 near the armhole
      const keep = Math.max(0, Math.min(1, ax / 0.06));
      for (const [j, wt] of acc) if (armChain(j)) { acc.set(j, wt * keep); }
    }
    wm[w] = acc;
  }
  for (let it = 0; it < (spec.weightSmooth ?? 2); it++) {
    const nx = new Array(nW);
    for (let w = 0; w < nW; w++) {
      const acc = new Map(); const self = 0.5, L = snb[w], o = L.length ? (1 - self) / L.length : 0;
      for (const [j, wt] of wm[w]) acc.set(j, (acc.get(j) || 0) + wt * (L.length ? self : 1));
      for (const nb of L) for (const [j, wt] of wm[nb]) acc.set(j, (acc.get(j) || 0) + wt * o);
      nx[w] = acc;
    }
    wm = nx;
  }
  const wTop = wm.map((acc) => {
    const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4), s = top.reduce((q, e) => q + e[1], 0) || 1;
    while (top.length < 4) top.push([0, 0]);
    return [top.map((e) => e[0]), top.map((e) => e[1] / s)];
  });
  // Shared weights keep overlapping shells together after bending. Fitted
  // outerwear can share the torso weights as well as the sleeve and hip weights.
  p.layerW ||= new Map();
  for (let w = 0; w < nW; w++) {
    const f = fr[rep[w]], bwId = W[V[rep[w]].a];
    if (!spec.matchTorso && f.part === 0 && f.y > F.hip[0].y + 0.04) continue;
    let best = null, bl = -1;
    for (const [lay, ws] of p.layerW) if (lay < myLayer && lay > bl && ws.has(bwId)) { best = ws.get(bwId); bl = lay; }
    if (best) wTop[w] = best;
  }
  { const ws = p.layerW.get(myLayer) || new Map(); for (let w = 0; w < nW; w++) ws.set(W[V[rep[w]].a], wTop[w]); p.layerW.set(myLayer, ws); }
  const sk = (k) => wTop[wIdx[k]];
  const pushV = (k, inward) => {
    const w = wIdx[k], out = pos.length / 3, s = inward ? -rimTh : 0;
    pos.push(wp[w * 3] + wn[w * 3] * s, wp[w * 3 + 1] + wn[w * 3 + 1] * s, wp[w * 3 + 2] + wn[w * 3 + 2] * s);
    nor.push(0, 0, 0);
    const [si, sw] = sk(k); skI.push(...si); skW.push(...sw);
    rest.push(vp[k * 3], vp[k * 3 + 1], vp[k * 3 + 2]);
    const f = fr[k], limb = f.part === 0 || f.part === 5 ? 0 : f.part;
    gp.push(f.th, limb ? f.t : f.y, limb, inward ? 0 : hemD[w]);
    for (let c = 0; c < 4; c++) seam.push(seamFns[c] ? seamFns[c](f) : 99);
    return out;
  };
  const vmap = new Int32Array(N);
  for (let k = 0; k < N; k++) vmap[k] = pushV(k, false);
  for (let t = 0; t < tris.length; t += 3) idx.push(vmap[tris[t]], vmap[tris[t + 1]], vmap[tris[t + 2]]);
  const inner = new Map();
  for (const v of edgeUse.values()) {
    if (!v) continue;
    const [ka, kb] = v, wa = wIdx[ka], wb = wIdx[kb];
    if (cut[wa] && cut[wb]) continue;
    if (!inner.has(wa)) inner.set(wa, pushV(ka, true));
    if (!inner.has(wb)) inner.set(wb, pushV(kb, true));
    const A = vmap[ka], B = vmap[kb], A2 = inner.get(wa), B2 = inner.get(wb);
    idx.push(B, A, A2, B, A2, B2);
  }
  if (cutY !== null) {
    // the hip line in order: cut points sorted by angle round the spine (the hips are star-shaped about it);
    // a wide gap in angle is the open front of a jacket
    const czA = F.spineZ, cl = [];
    for (let w = 0; w < nW; w++) if (cut[w]) cl.push([Math.atan2(wp[w * 3], wp[w * 3 + 2] - czA), w]);
    cl.sort((x, y) => x[0] - y[0]);
    const chains = [];
    if (cl.length > 3) {
      let gi = -1, gmax = 0;
      for (let i = 0; i < cl.length; i++) { const d = ((cl[(i + 1) % cl.length][0] - cl[i][0]) + 2 * Math.PI) % (2 * Math.PI); if (d > gmax) { gmax = d; gi = i; } }
      const open = gmax > 0.3, start = open ? (gi + 1) % cl.length : 0, path = [];
      for (let i = 0; i < cl.length; i++) path.push(cl[(start + i) % cl.length][1]);
      chains.push({ path, closed: !open });
    }
    for (const { path: best, closed } of chains) {
    const loop = best, M = loop.length, K = spec.skirtRings ?? 8, cz = F.spineZ;
    const hemY = spec.hemY, drop = Math.max(0.02, cutY - hemY), flare = spec.flare ?? 0.12;
    if (M > 3) {
      // a smooth, convex-ish ring radius round the hips
      const ang = loop.map((w) => Math.atan2(wp[w * 3], wp[w * 3 + 2] - cz)), rad = loop.map((w) => Math.hypot(wp[w * 3], wp[w * 3 + 2] - cz));
      let rs = rad.slice();
      for (let it = 0; it < 6; it++) rs = rs.map((r, i) => (!closed && (i === 0 || i === M - 1)) ? r : Math.max(r, (rs[(i + 1) % M] + rs[(i + M - 1) % M]) / 2));
      const pel = base.boneIndex.get("pelvis"), thighL = base.boneIndex.get("thigh_l"), thighR = base.boneIndex.get("thigh_r");
      const ringIdx = [];
      for (let k = 0; k <= K; k++) {
        const t = k / K, row = [];
        for (let j = 0; j < M; j++) {
          const w = loop[j];
          if (k === 0) {
            const v = vmap[rep[w]];
            if (stitchedEdges && !closed && (j === 0 || j === M - 1)) gp[v * 4 + 3] = 0;
            row.push(v);
            continue;
          }
          const e = t * t * (3 - 2 * t);
          const y = stitchedEdges ? THREE.MathUtils.lerp(wp[w * 3 + 1], hemY, t) : wp[w * 3 + 1] - drop * t;
          const r = (rad[j] + (rs[j] - rad[j]) * e) * (1 + flare * t * t) + (spec.skirtClear ?? 0.014) * e;
          const x = Math.sin(ang[j]) * r, z = cz + Math.cos(ang[j]) * r;
          pos.push(x, y, z); nor.push(0, 0, 0); rest.push(x, y, z);
          // hang from the pelvis, following the thigh on that side a little more toward the hem
          // weights ease from the cloth's own (at the hip line) to a hang: pelvis, plus the thigh on that side
          const side = Math.max(0, Math.min(1, Math.abs(x) / 0.06)) * (spec.follow ?? 0.4);
          const tb = x > 0 ? thighL : thighR, acc = new Map(), eb = t * t * (3 - 2 * t);
          const [bi, bw] = wTop[w];
          for (let c = 0; c < 4; c++) if (bw[c] > 0) acc.set(bi[c], (acc.get(bi[c]) || 0) + bw[c] * (1 - eb));
          acc.set(pel, (acc.get(pel) || 0) + (1 - side) * eb); acc.set(tb, (acc.get(tb) || 0) + side * eb);
          const top = [...acc].sort((a2, b2) => b2[1] - a2[1]).slice(0, 4), s = top.reduce((q, e) => q + e[1], 0) || 1;
          while (top.length < 4) top.push([0, 0]);
          skI.push(...top.map((e) => e[0])); skW.push(...top.map((e) => e[1] / s));
          const end = Math.max(0, y - (stitchedEdges ? hemY : cutY - drop));
          const front = stitchedEdges && !closed ? r * Math.min((ang[j] - ang[0] + 2 * Math.PI) % (2 * Math.PI),
            (ang[M - 1] - ang[j] + 2 * Math.PI) % (2 * Math.PI)) : Infinity;
          gp.push(ang[j], y, 0, Math.min(end, front));
          const fk = { part: 0, t: 0, th: ang[j], x, y, z, F, p };
          for (let c = 0; c < 4; c++) seam.push(seamFns[c] ? seamFns[c](fk) : 99);
          row.push(pos.length / 3 - 1);
        }
        ringIdx.push(row);
      }
      // orientation: match the shell's winding (outward normals) by testing the first quad against the outward direction
      const quad = (a, b, c, d) => idx.push(a, c, b, b, c, d);
      const A = ringIdx[0][0], B2 = ringIdx[0][1 % M], C = ringIdx[1][0];
      const pa = new THREE.Vector3(pos[A * 3], pos[A * 3 + 1], pos[A * 3 + 2]), pb = new THREE.Vector3(pos[B2 * 3], pos[B2 * 3 + 1], pos[B2 * 3 + 2]), pc = new THREE.Vector3(pos[C * 3], pos[C * 3 + 1], pos[C * 3 + 2]);
      const nrm = pc.clone().sub(pa).cross(pb.clone().sub(pa)), out = new THREE.Vector3(pa.x, 0, pa.z - cz);
      const flip = nrm.dot(out) < 0;
      const J = closed ? M : M - 1;
      for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) {
        const a = ringIdx[k][j], b = ringIdx[k][(j + 1) % M], c = ringIdx[k + 1][j], d = ringIdx[k + 1][(j + 1) % M];
        if (flip) idx.push(a, b, c, b, d, c); else quad(a, b, c, d);
      }
      // a turned hem at the bottom
      const last = ringIdx[K];
      const turnIn = v => {
        const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], r = Math.hypot(x, z - cz) || 1, k2 = (r - rimTh) / r;
        pos.push(x * k2, y, cz + (z - cz) * k2); nor.push(0, 0, 0); rest.push(x, y, z);
        skI.push(...skI.slice(v * 4, v * 4 + 4)); skW.push(...skW.slice(v * 4, v * 4 + 4)); gp.push(gp[v * 4], y, 0, 0); seam.push(99, 99, 99, 99);
        return pos.length / 3 - 1;
      };
      const hemRow = last.map(turnIn);
      for (let j = 0; j < J; j++) {
        const a = last[j], b = last[(j + 1) % M], c = hemRow[j], d = hemRow[(j + 1) % M];
        if (flip !== !!stitchedEdges) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      if (stitchedEdges && !closed) {
        // Continue the turned-in facing down both sides of the jacket opening.
        for (const j of [0, M - 1]) {
          const edge = ringIdx.map(row => row[j]);
          const facing = edge.map((v, k) => k === K ? hemRow[j] : turnIn(v));
          for (let k = 0; k < K; k++) {
            const a = edge[k], b = edge[k + 1], c = facing[k], d = facing[k + 1];
            if ((j === 0) !== flip) idx.push(b, a, c, b, c, d); else idx.push(a, b, c, b, d, c);
          }
        }
      }
    }
    }
  }
  // body vertices well inside (pure, not on or next to the shell's edge) get hidden under it
  const welded = new Map();
  for (let k = 0; k < N; k++) if (V[k].b < 0) welded.set(W[V[k].a], wIdx[k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skI, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skW, 4));
  g.setAttribute("rest", new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute("gp", new THREE.Float32BufferAttribute(gp, 4));
  g.setAttribute("seam", new THREE.Float32BufferAttribute(seam, 4));
  g.setIndex(idx);
  smoothNormals(g);
  const mat = spec.material ? spec.material(spec) : fabricMaterial(spec);
  const lay = spec.layer ?? 1;
  mat.polygonOffset = true; mat.polygonOffsetFactor = -0.5 * lay; mat.polygonOffsetUnits = -2 * lay;
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.name = "garment:" + (spec.id || spec.kind);
  // which body place each shell vertex sits over (for hiding layers underneath), and what this garment covers inside
  const bodyAt = new Int32Array(pos.length / 3).fill(-1);
  { let o = 0; for (let k = 0; k < N; k++) bodyAt[o++] = W[V[k].a]; for (const [wa] of inner) bodyAt[o++] = W[V[rep[wa]].a]; }
  if (p._lasts) { mesh.userData.lasts = p._lasts; p._lasts = null; }
  mesh.userData.layer = lay; mesh.userData.bodyAt = bodyAt; mesh.userData.fullIndex = idx.slice();
  mesh.userData.noHide = !!spec.keepLining;
  // edge loops (ordered welded ids along each hem/neckline/front edge) and the shell's welded data, for trim (details.js)
  {
    const adj = new Map();
    for (const v of edgeUse.values()) if (v) { const a = wIdx[v[0]], b = wIdx[v[1]]; (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
    const seen = new Set(), loops = [];
    for (const s of adj.keys()) {
      if (seen.has(s)) continue;
      // start from an end if the chain is open
      let start = s; const comp = []; const st = [s]; const cs = new Set([s]);
      while (st.length) { const x = st.pop(); comp.push(x); for (const y of adj.get(x)) if (!cs.has(y)) { cs.add(y); st.push(y); } }
      const ends = comp.filter((x) => adj.get(x).length === 1); if (ends.length) start = ends[0];
      const path = [start]; seen.add(start); let prev = -1, cur = start;
      for (;;) { const nx = (adj.get(cur) || []).find((y) => y !== prev && !seen.has(y)); if (nx === undefined) break; path.push(nx); seen.add(nx); prev = cur; cur = nx; }
      for (const x of comp) seen.add(x);
      loops.push({ ids: path, closed: !ends.length });
    }
    mesh.userData.loops = loops;
    mesh.userData.shell = { wp, wn, wTop, rest: (w) => [vp[rep[w] * 3], vp[rep[w] * 3 + 1], vp[rep[w] * 3 + 2]], frame: (w) => fr[rep[w]], spec, nW, hemD };
  }
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  p.group.add(mesh); mesh.bind(p.skeleton, new THREE.Matrix4());
  // hide body triangles well inside the garment (one ring in from its edge)
  if (spec.hideBody !== false) {
    const inside = new Uint8Array(m.nWeld);
    for (const [bw, sw] of welded) if (!boundary[sw] && !snb[sw].some((o) => boundary[o])) inside[bw] = 1;
    p.hidden ||= new Uint8Array(m.nWeld);
    for (let w = 0; w < m.nWeld; w++) if (inside[w]) p.hidden[w] = 1;
    mesh.userData.inside = inside;
    hideBody(p);
  } else {
    const inside = new Uint8Array(m.nWeld);
    for (const [bw, sw] of welded) if (!boundary[sw] && !snb[sw].some((o) => boundary[o])) inside[bw] = 1;
    mesh.userData.inside = inside;
  }
  (p.garments ||= []).push(mesh);
  if (spec.kind === "top") {        // how far the cloth stands off the side of the chest and the inside of the arm
    let side = 0; for (let w = 0; w < nW; w++) { const f = fr[rep[w]]; if ((f.part === 0 && Math.abs(Math.abs(f.th) - 1.57) < 0.4 && f.y > F.sh[0].y - 0.35) || ((f.part === 1 || f.part === 2) && f.t < 0.6)) { const d = (wp[w * 3] - base0[w * 3]) * wn[w * 3] + (wp[w * 3 + 1] - base0[w * 3 + 1]) * wn[w * 3 + 1] + (wp[w * 3 + 2] - base0[w * 3 + 2]) * wn[w * 3 + 2]; side = Math.max(side, d); } }
    p.armBulk = Math.max(p.armBulk || 0, side);
  }
  hideLayers(p);
  return mesh;
}

function smoothNormals(g) {
  // average normals of vertices sharing a position (the rim and the shell meet without a hard crease)
  g.computeVertexNormals();
  const P = g.attributes.position, Nn = g.attributes.normal, map = new Map();
  for (let i = 0; i < P.count; i++) {
    const k = Math.round(P.getX(i) * 1e4) + "," + Math.round(P.getY(i) * 1e4) + "," + Math.round(P.getZ(i) * 1e4);
    (map.get(k) || map.set(k, []).get(k)).push(i);
  }
  for (const list of map.values()) {
    if (list.length < 2) continue;
    let x = 0, y = 0, z = 0; for (const i of list) { x += Nn.getX(i); y += Nn.getY(i); z += Nn.getZ(i); }
    const l = Math.hypot(x, y, z) || 1; for (const i of list) Nn.setXYZ(i, x / l, y / l, z / l);
  }
}

// A garment's triangles that lie wholly under a higher layer's interior are dropped (no inner shirt poking through
// a jacket when the body bends). The open front of a jacket isn't interior, so the shirt shows there.
export function hideLayers(p) {
  const G = p.garments || [];
  for (const g of G) {
    const ud = g.userData, full = ud.fullIndex, B = ud.bodyAt, keep = [];
    const over = G.filter((o) => o !== g && o.userData.layer > ud.layer && o.userData.inside && !o.userData.noHide);
    if (!over.length || ud.keepAll) { if (g.geometry.index.count !== full.length) g.geometry.setIndex(full); continue; }
    for (let t = 0; t < full.length; t += 3) {
      const a = B[full[t]], b = B[full[t + 1]], c = B[full[t + 2]];
      if (a < 0 || b < 0 || c < 0) { keep.push(full[t], full[t + 1], full[t + 2]); continue; }
      if (over.some((o) => o.userData.inside[a] && o.userData.inside[b] && o.userData.inside[c])) continue;
      keep.push(full[t], full[t + 1], full[t + 2]);
    }
    g.geometry.setIndex(keep);
  }
}

export function hideBody(p) {
  const m = p.base.body, I = p.body.geometry.index.array, W = m.weld, H = p.hidden, keep = [];
  const full = p._fullIndex || (p._fullIndex = I.slice());
  for (let t = 0; t < full.length; t += 3) {
    if (H[W[full[t]]] && H[W[full[t + 1]]] && H[W[full[t + 2]]]) continue;
    keep.push(full[t], full[t + 1], full[t + 2]);
  }
  p.body.geometry.setIndex(keep);
}

// Seam helpers (signed distance-ish in metres) for common cuts
export const SEAMS = {
  side: (f) => (f.part === 0 ? (Math.abs(f.th) - 1.62) * 0.15 : 99),              // side seams of a top / trousers
  shoulder: (f) => (f.part === 0 && f.y > f.F.sh[0].y - 0.08 ? (f.z - f.F.spineZ + 0.01) : 99),
  armhole: (f) => (f.part === 1 || f.part === 2 ? (f.t - 0.02) * 0.6 : (f.part === 0 ? 99 : 99)),
  sleeveSeam: (f) => (f.part === 1 || f.part === 2 ? (Math.abs(Math.abs(f.th) - Math.PI) - 0.0) * 0.04 - 0.0 : 99),
  outseam: (f) => (f.part === 3 || f.part === 4 ? (Math.abs(f.th - (f.part === 3 ? Math.PI / 2 : -Math.PI / 2))) * 0.08 - 0.0 : 99),
  inseam: (f) => (f.part === 3 || f.part === 4 ? (Math.abs(f.th - (f.part === 3 ? -Math.PI / 2 : Math.PI / 2))) * 0.08 : 99),
  centreBack: (f) => (f.part === 0 ? (Math.PI - Math.abs(f.th)) * 0.15 : 99),
  centreFront: (f) => (f.part === 0 ? f.th * 0.15 : 99),
  waistband: (y) => (f) => (f.part === 0 ? f.y - y : 99),
  yoke: (dy) => (f) => (f.part === 0 && Math.abs(f.th) > 1.7 ? f.y - (f.F.sh[0].y - dy) : 99),
};

// Put an outfit on: innermost layers first, so each one knows what lies beneath it
export function dress(p, list) {
  const order = list.map((s, i) => [s, i]).sort((a, b) => (a[0].layer ?? 1) - (b[0].layer ?? 1) || a[1] - b[1]);
  return order.map(([s]) => addGarment(p, s));
}
