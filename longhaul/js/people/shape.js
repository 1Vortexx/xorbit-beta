// Long Haul – people: sculpting a base body into one particular person, before anything is skinned.
//  1. Proportions: every bone gets a length and two thicknesses; the bind-pose mesh is skinned once through those
//     scales (so an arm gets thinner about its own bone, and everything beyond it moves with the joint), then the
//     skeleton is rebuilt at the new joint positions with no scale left in it.
//  2. Muscle: the superhero base is sculpted to the bone; Taubin smoothing (shape-preserving) takes the definition off.
//  3. Faces: landmarks are found on the mesh (eyes, nose, mouth, chin, jaw, ears), and a face is a set of soft
//     displacement fields placed relative to them, in units of the distance between the eyes ("FU").
import * as THREE from "three";

// The child that a bone points at (its length runs from here to there)
const AIM = {
  pelvis: "spine_01", spine_01: "spine_02", spine_02: "spine_03", spine_03: "neck_01", neck_01: "Head",
  clavicle_l: "upperarm_l", upperarm_l: "lowerarm_l", lowerarm_l: "hand_l", hand_l: "middle_01_l",
  clavicle_r: "upperarm_r", upperarm_r: "lowerarm_r", lowerarm_r: "hand_r", hand_r: "middle_01_r",
  thigh_l: "calf_l", calf_l: "foot_l", foot_l: "ball_l", thigh_r: "calf_r", calf_r: "foot_r", foot_r: "ball_r",
};
const _m = new THREE.Matrix3();

// build: proportions (1 = the base; see cast definitions). Returns per-bone 3×3 world scale matrices.
function boneScales(base, build) {
  const B = build || {};
  const v = (k, d = 1) => B[k] ?? d;
  const spec = {
    pelvis: { L: 1, w: v("hips"), d: v("hipsDepth", v("hips")) },
    spine_01: { L: v("torsoLen"), w: v("waist"), d: v("belly", v("waist")) },
    spine_02: { L: v("torsoLen"), w: (v("waist") + v("chest")) / 2, d: (v("belly", v("waist")) + v("chestDepth", v("chest"))) / 2 },
    spine_03: { L: v("torsoLen"), w: v("chest"), d: v("chestDepth", v("chest")) },
    neck_01: { L: v("neckLen"), w: v("neck"), d: v("neck") },
    Head: { U: v("head") },
  };
  for (const s of ["l", "r"]) {
    spec["clavicle_" + s] = { L: v("shoulders"), w: v("traps", 1), d: v("traps", 1) };
    spec["upperarm_" + s] = { L: v("armLen"), w: v("arms"), d: v("arms") };
    spec["lowerarm_" + s] = { L: v("armLen"), w: v("forearms", v("arms")), d: v("forearms", v("arms")) };
    spec["hand_" + s] = { U: v("hands") };
    spec["thigh_" + s] = { L: v("legLen"), w: v("thighs"), d: v("thighs") };
    spec["calf_" + s] = { L: v("legLen"), w: v("calves", v("thighs")), d: v("calves", v("thighs")) };
    spec["foot_" + s] = { U: v("feet") };
  }
  const out = base.bones.map(() => new THREE.Matrix3().identity());
  base.bones.forEach((b, i) => {
    const sp = spec[b.name];
    if (!sp) return;
    if (sp.U) { out[i].set(sp.U, 0, 0, 0, sp.U, 0, 0, 0, sp.U); return; }
    const tgt = base.bones[base.boneIndex.get(AIM[b.name])];
    const d = tgt ? tgt.pos.clone().sub(b.pos).normalize() : new THREE.Vector3(0, 1, 0);
    const ref = Math.abs(d.x) > 0.7 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const e1 = ref.sub(d.clone().multiplyScalar(ref.dot(d))).normalize(), e2 = new THREE.Vector3().crossVectors(d, e1);
    const S = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), e = S.elements;
    for (const [ax, k] of [[d, sp.L], [e1, sp.w], [e2, sp.d]]) {
      const a = [ax.x, ax.y, ax.z];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) e[c * 3 + r] += k * a[r] * a[c];
    }
    out[i] = S;
  });
  return out;
}

// Proportions: returns { bonePos: Vector3[] (world), pos arrays for each mesh } in the shaped bind pose
export function shapeBody(base, build, meshes) {
  const S = boneScales(base, build);
  const n = base.bones.length, P = base.bones.map((b) => b.pos), Q = new Array(n);
  for (let i = 0; i < n; i++) {
    const b = base.bones[i];
    if (b.parent < 0) { Q[i] = P[i].clone(); continue; }
    Q[i] = P[i].clone().sub(P[b.parent]).applyMatrix3(S[b.parent]).add(Q[b.parent]);
  }
  const v = new THREE.Vector3(), acc = new THREE.Vector3(), t = new THREE.Vector3();
  const out = meshes.map((m) => {
    const pos = new Float32Array(m.pos.length);
    for (let i = 0; i < m.count; i++) {
      v.fromArray(m.pos, i * 3); acc.set(0, 0, 0);
      let wsum = 0;
      for (let k = 0; k < 4; k++) {
        const w = m.skinWeight[i * 4 + k]; if (w <= 0) continue;
        const j = m.skinIndex[i * 4 + k];
        t.copy(v).sub(P[j]).applyMatrix3(S[j]).add(Q[j]).multiplyScalar(w); acc.add(t); wsum += w;
      }
      (wsum > 0 ? acc.multiplyScalar(1 / wsum) : acc.copy(v)).toArray(pos, i * 3);
    }
    return pos;
  });
  // Height: scale everything about the floor point, then stand the soles on y = 0
  const body = out[0];
  let top = -1e9, bot = 1e9;
  for (let i = 1; i < body.length; i += 3) { top = Math.max(top, body[i]); bot = Math.min(bot, body[i]); }
  const k = build?.height ? build.height / (top - bot) : 1;
  for (const p of out) for (let i = 0; i < p.length; i += 3) { p[i] *= k; p[i + 1] = (p[i + 1] - bot) * k; p[i + 2] *= k; }
  for (const q of Q) { q.x *= k; q.y = (q.y - bot) * k; q.z *= k; }
  return { bonePos: Q, meshPos: out, scale: k };
}

// Welded neighbours of a mesh (for smoothing and normals)
export function neighbours(m) {
  const nb = Array.from({ length: m.nWeld }, () => new Set());
  const I = m.index, W = m.weld;
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = W[I[t + e]], b = W[I[t + (e + 1) % 3]];
    if (a !== b) { nb[a].add(b); nb[b].add(a); }
  }
  return nb.map((s) => Int32Array.from(s));
}

// Take muscle definition off: Taubin smoothing on the welded mesh, masked to the trunk and limbs.
// amount 0..1 (0 = untouched superhero, 1 = soft ordinary body)
export function relaxMuscle(base, m, pos, amount, nb) {
  if (amount <= 0) return;
  const soft = new Set(["pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "upperarm_l", "upperarm_r",
    "lowerarm_l", "lowerarm_r", "thigh_l", "thigh_r", "calf_l", "calf_r", "neck_01"]);
  const softIdx = new Set([...soft].map((s) => base.boneIndex.get(s)));
  const W = m.weld, nW = m.nWeld;
  const wp = new Float32Array(nW * 3), mask = new Float32Array(nW), cnt = new Float32Array(nW);
  for (let i = 0; i < m.count; i++) {
    const w = W[i]; let s = 0;
    for (let k = 0; k < 4; k++) if (softIdx.has(m.skinIndex[i * 4 + k])) s += m.skinWeight[i * 4 + k];
    mask[w] += s; cnt[w]++;
    wp[w * 3] = pos[i * 3]; wp[w * 3 + 1] = pos[i * 3 + 1]; wp[w * 3 + 2] = pos[i * 3 + 2];
  }
  for (let w = 0; w < nW; w++) mask[w] = Math.min(1, mask[w] / cnt[w]) ** 2;
  const tmp = new Float32Array(nW * 3);
  const pass = (lam) => {
    for (let w = 0; w < nW; w++) {
      const N = nb[w]; if (!N.length) { tmp[w * 3] = wp[w * 3]; tmp[w * 3 + 1] = wp[w * 3 + 1]; tmp[w * 3 + 2] = wp[w * 3 + 2]; continue; }
      let x = 0, y = 0, z = 0;
      for (const o of N) { x += wp[o * 3]; y += wp[o * 3 + 1]; z += wp[o * 3 + 2]; }
      const f = lam * mask[w] * amount, inv = 1 / N.length;
      tmp[w * 3] = wp[w * 3] + f * (x * inv - wp[w * 3]);
      tmp[w * 3 + 1] = wp[w * 3 + 1] + f * (y * inv - wp[w * 3 + 1]);
      tmp[w * 3 + 2] = wp[w * 3 + 2] + f * (z * inv - wp[w * 3 + 2]);
    }
    wp.set(tmp);
  };
  for (let it = 0; it < 12; it++) { pass(0.55); pass(-0.58); }
  for (let i = 0; i < m.count; i++) { const w = W[i]; pos[i * 3] = wp[w * 3]; pos[i * 3 + 1] = wp[w * 3 + 1]; pos[i * 3 + 2] = wp[w * 3 + 2]; }
}

// Smooth vertex normals across UV seams
export function weldedNormals(m, pos) {
  const nW = m.nWeld, acc = new Float32Array(nW * 3), I = m.index, W = m.weld;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) {
    a.fromArray(pos, I[t] * 3); b.fromArray(pos, I[t + 1] * 3); c.fromArray(pos, I[t + 2] * 3);
    c.sub(b); b.sub(a); b.cross(c);   // area-weighted face normal
    for (let e = 0; e < 3; e++) { const w = W[I[t + e]]; acc[w * 3] += b.x; acc[w * 3 + 1] += b.y; acc[w * 3 + 2] += b.z; }
  }
  const out = new Float32Array(m.count * 3);
  for (let i = 0; i < m.count; i++) {
    const w = W[i]; a.set(acc[w * 3], acc[w * 3 + 1], acc[w * 3 + 2]).normalize(); a.toArray(out, i * 3);
  }
  return out;
}

// ---------------------------------------------------------------- landmarks
// Found on the shaped body + eyes, all in the character's bind-pose space.
export function findLandmarks(body, pos, eyePos) {
  const L = {};
  // eyes: the two eyeball centres (bounding boxes per side)
  const bb = [new THREE.Box3(), new THREE.Box3()], v = new THREE.Vector3();
  for (let i = 0; i < eyePos.length; i += 3) { v.fromArray(eyePos, i); bb[v.x > 0 ? 1 : 0].expandByPoint(v); }
  L.eyeR = bb[0].getCenter(new THREE.Vector3()); L.eyeL = bb[1].getCenter(new THREE.Vector3());   // R = the person's right (−x)
  L.eyeRadius = (bb[1].max.y - bb[1].min.y) / 2;
  L.E = L.eyeL.clone().add(L.eyeR).multiplyScalar(0.5);
  const U = L.U = L.eyeL.distanceTo(L.eyeR);
  // mid-line samples of the face
  const mid = [];
  for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) < 0.12 * U && pos[i + 1] > L.E.y - 3 * U && pos[i + 1] < L.E.y + 3 * U && pos[i + 2] > L.E.z - 1.0 * U) mid.push([pos[i + 1], pos[i + 2]]);
  const between = (lo, hi) => mid.filter(([y]) => y > lo && y < hi);
  const maxZ = (s) => s.reduce((a, b) => (b[1] > a[1] ? b : a), [0, -1e9]);
  const minZ = (s) => s.reduce((a, b) => (b[1] < a[1] ? b : a), [0, 1e9]);
  const nose = maxZ(between(L.E.y - 1.3 * U, L.E.y - 0.2 * U));
  L.nose = new THREE.Vector3(0, nose[0], nose[1]);
  const mouth = minZ(between(nose[0] - 1.0 * U, nose[0] - 0.25 * U).filter(([, z]) => z > L.E.z - 0.4 * U));
  L.mouth = new THREE.Vector3(0, mouth[0], mouth[1]);
  const up = maxZ(between(mouth[0], mouth[0] + 0.2 * U)), lo = maxZ(between(mouth[0] - 0.25 * U, mouth[0]));
  L.lipUp = new THREE.Vector3(0, up[0], up[1]); L.lipLo = new THREE.Vector3(0, lo[0], lo[1]);
  L.lipZ = Math.max(up[1], lo[1]);
  const chin = maxZ(between(mouth[0] - 0.95 * U, mouth[0] - 0.35 * U));
  L.chin = new THREE.Vector3(0, chin[0], chin[1]);
  // chin bottom: lowest point of the mid-line that is still in front of the eyes' depth
  const under = mid.filter(([y, z]) => y < chin[0] && z > L.E.z - 0.9 * U);
  L.chinBottom = new THREE.Vector3(0, under.length ? Math.min(...under.map((s) => s[0])) : chin[0] - 0.3 * U, L.E.z - 0.3 * U);
  // mouth corners: the deepest-in fold points at mouth height, furthest out
  let cx = 0.3 * U;
  for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - L.mouth.y) < 0.06 * U && pos[i + 2] < L.lipZ - 0.12 * U && pos[i + 2] > L.mouth.z - 0.05 * U && Math.abs(pos[i]) < 0.8 * U) cx = Math.max(cx, Math.abs(pos[i]));
  L.cornerX = cx;
  // head width at the cheekbones and the jaw; ears = widest points near eye height
  let ear = 0, jaw = 0, top = -1e9, back = 1e9;
  for (let i = 0; i < pos.length; i += 3) {
    const x = Math.abs(pos[i]), y = pos[i + 1], z = pos[i + 2];
    if (Math.abs(y - (L.E.y - 0.4 * U)) < 0.3 * U && z < L.E.z && z > L.E.z - 3 * U) ear = Math.max(ear, x);
    if (Math.abs(y - (L.mouth.y - 0.1 * U)) < 0.15 * U && z < L.mouth.z - 0.6 * U && z > L.E.z - 2.2 * U) jaw = Math.max(jaw, x);
    if (Math.abs(pos[i]) < 1.5 * U && y > L.E.y - 4 * U) { top = Math.max(top, y); if (y > L.E.y - 0.5 * U && y < L.E.y + 1.5 * U) back = Math.min(back, z); }
  }
  L.earX = ear; L.jawX = jaw; L.top = top; L.back = back;
  L.ear = new THREE.Vector3(ear, L.E.y - 0.4 * U, L.E.z - 1.4 * U);
  L.jawPivot = new THREE.Vector3(0, L.mouth.y + 0.45 * U, L.E.z - 1.25 * U);
  return L;
}

// ---------------------------------------------------------------- face fields
// A field: centre c and radii r in FU relative to the eye mid-point E, displacement d (FU), mirrored across x.
// Kernel: (1 − t)² for t = Σ(Δ/r)² < 1, so every field is soft and strictly local.
export function evalFields(fields, L, p, out) {
  const U = L.U;
  let dx = 0, dy = 0, dz = 0;
  const lx = (p.x - L.E.x) / U, ly = (p.y - L.E.y) / U, lz = (p.z - L.E.z) / U;
  for (const f of fields) {
    for (let side = 0; side < (f.mirror ? 2 : 1); side++) {
      const sx = side ? -1 : 1;
      const cx = f.c[0] * sx;
      const t = ((lx - cx) / f.r[0]) ** 2 + ((ly - f.c[1]) / f.r[1]) ** 2 + ((lz - f.c[2]) / f.r[2]) ** 2;
      if (t >= 1) continue;
      const w = (1 - t) ** 2 * (f.k ?? 1);
      if (f.scale) {        // scale about the field centre (eye size, nose size...)
        dx += (lx - cx) * f.scale * w; dy += (ly - f.c[1]) * f.scale * w; dz += (lz - f.c[2]) * f.scale * w;
      } else { dx += f.d[0] * sx * w; dy += f.d[1] * w; dz += f.d[2] * w; }
    }
  }
  return out.set(dx * U, dy * U, dz * U);
}

// Landmark positions in FU (relative to E), measured on the mesh
export function fu(L) {
  const r = (v) => [(v.x - L.E.x) / L.U, (v.y - L.E.y) / L.U, (v.z - L.E.z) / L.U];
  return { nose: r(L.nose), mouth: r(L.mouth), chin: r(L.chin), chinB: r(L.chinBottom), lipUp: r(L.lipUp), lipLo: r(L.lipLo),
    corner: [L.cornerX / L.U, r(L.mouth)[1], (L.lipZ - L.E.z) / L.U - 0.35], eye: r(L.eyeL), jawX: L.jawX / L.U, earX: L.earX / L.U, top: (L.top - L.E.y) / L.U };
}

// A face: named features (−1..1, 0 = the base) → fields. See the cast files for each person's values.
export function faceFields(face, L) {
  const F = fu(L), f = [], v = (k) => face[k] || 0;
  const add = (c, r, d, k = 1, mirror = false) => f.push({ c, r, d, k, mirror });
  const scl = (c, r, s, mirror = false) => f.push({ c, r, scale: s, mirror });
  const [, ny, nz] = F.nose, [, my, mz] = F.mouth, [, cy, cz] = F.chin, ex = F.eye[0];
  // overall
  if (v("faceWidth")) add([1.4, -0.4, -0.9], [1.4, 2.0, 2.4], [0.16 * v("faceWidth"), 0, 0], 1, true);
  if (v("faceLength")) add([0, my - 0.3, cz - 0.2], [2.2, 1.4, 2.2], [0, -0.3 * v("faceLength"), 0.03 * v("faceLength")]);
  if (v("cranium")) add([0, 1.9, -1.6], [2.4, 1.8, 2.6], [0, 0.18 * v("cranium"), -0.1 * v("cranium")]);
  if (v("forehead")) add([0, 1.2, 0.0], [1.6, 0.9, 1.0], [0, 0.12 * v("forehead"), 0.05 * v("forehead")]);
  // jaw and chin
  if (v("jawWidth")) add([F.jawX * 0.95, my - 0.25, -1.1], [0.75, 0.9, 1.1], [0.26 * v("jawWidth"), 0, 0], 1, true);
  if (v("jawLine")) add([F.jawX * 0.75, my - 0.5, -0.5], [0.7, 0.45, 0.9], [0.06 * v("jawLine"), -0.08 * v("jawLine"), 0], 1, true);
  if (v("chinLength")) add([0, cy - 0.15, cz], [0.75, 0.6, 0.7], [0, -0.22 * v("chinLength"), 0.04 * v("chinLength")]);
  if (v("chinOut")) add([0, cy, cz], [0.6, 0.5, 0.6], [0, 0, 0.18 * v("chinOut")]);
  if (v("chinWidth")) add([0.3, cy - 0.05, cz - 0.1], [0.4, 0.5, 0.6], [0.14 * v("chinWidth"), 0, 0], 1, true);
  if (v("cleft")) add([0, cy + 0.02, cz + 0.05], [0.09, 0.22, 0.25], [0, 0, -0.06 * v("cleft")]);
  if (v("jowls")) add([0.7, my - 0.45, -0.1], [0.45, 0.4, 0.6], [0.06 * v("jowls"), -0.12 * v("jowls"), 0.02 * v("jowls")], 1, true);
  // cheeks
  if (v("cheekbones")) add([0.95, -0.35, -0.15], [0.45, 0.35, 0.55], [0.13 * v("cheekbones"), 0.02 * v("cheekbones"), 0.1 * v("cheekbones")], 1, true);
  if (v("cheeks")) add([0.7, -0.85, 0.05], [0.55, 0.5, 0.6], [0.14 * v("cheeks"), -0.02 * v("cheeks"), 0.14 * v("cheeks")], 1, true);
  if (v("hollow")) add([0.78, -0.95, -0.2], [0.35, 0.35, 0.5], [-0.1 * v("hollow"), 0, -0.12 * v("hollow")], 1, true);
  // nose
  if (v("noseWidth")) add([0.26, ny - 0.05, nz - 0.25], [0.25, 0.25, 0.35], [0.14 * v("noseWidth"), 0, 0], 1, true);
  if (v("noseLength")) add([0, ny, nz], [0.32, 0.32, 0.35], [0, -0.04 * v("noseLength"), 0.16 * v("noseLength")]);
  if (v("noseTip")) add([0, ny, nz], [0.25, 0.25, 0.3], [0, 0.1 * v("noseTip"), 0]);
  if (v("noseBump")) add([0, ny + 0.38, nz - 0.18], [0.16, 0.18, 0.25], [0, 0, 0.08 * v("noseBump")]);
  if (v("noseBridge")) add([0, ny + 0.55, nz - 0.32], [0.3, 0.45, 0.35], [0, 0, 0.12 * v("noseBridge")]);
  if (v("noseSize")) scl([0, ny + 0.1, nz - 0.25], [0.45, 0.6, 0.5], 0.22 * v("noseSize"));
  if (v("aquiline")) add([0, ny + 0.25, nz - 0.08], [0.18, 0.35, 0.25], [0, 0, 0.09 * v("aquiline")]);
  // mouth
  if (v("mouthWidth")) add([F.corner[0], my, F.corner[2]], [0.3, 0.3, 0.45], [0.12 * v("mouthWidth"), 0, -0.02 * v("mouthWidth")], 1, true);
  if (v("lipUpper")) add([0, F.lipUp[1] + 0.03, F.lipUp[2]], [0.45, 0.14, 0.3], [0, 0.04 * v("lipUpper"), 0.08 * v("lipUpper")]);
  if (v("lipLower")) add([0, F.lipLo[1] - 0.05, F.lipLo[2]], [0.45, 0.16, 0.3], [0, -0.05 * v("lipLower"), 0.09 * v("lipLower")]);
  if (v("mouthCorners")) add([F.corner[0], my, F.corner[2]], [0.18, 0.2, 0.35], [0, 0.05 * v("mouthCorners"), 0], 1, true);
  if (v("philtrum")) add([0, my + 0.35, mz + 0.25], [0.3, 0.25, 0.35], [0, 0.05 * v("philtrum"), 0.03 * v("philtrum")]);
  // eyes and brows
  if (v("eyeSize")) scl([ex, 0, 0.05], [0.42, 0.33, 0.5], 0.22 * v("eyeSize"), true);
  if (v("eyeTilt")) add([ex + 0.32, 0.02, -0.05], [0.26, 0.26, 0.4], [0, 0.07 * v("eyeTilt"), 0], 1, true);
  if (v("eyeHood")) add([ex, 0.28, 0.12], [0.38, 0.17, 0.35], [0, -0.06 * v("eyeHood"), 0.035 * v("eyeHood")], 1, true);
  if (v("monolid")) { add([ex - 0.05, 0.25, 0.15], [0.4, 0.2, 0.32], [0, -0.06 * v("monolid"), 0.05 * v("monolid")], 1, true); add([0.25, 0.1, 0.25], [0.22, 0.3, 0.3], [0, 0, 0.05 * v("monolid")], 1, true); }
  if (v("eyeDepth")) add([ex, 0.05, 0.1], [0.4, 0.35, 0.4], [0, 0, -0.07 * v("eyeDepth")], 1, true);
  if (v("browRidge")) add([ex, 0.48, 0.12], [0.6, 0.25, 0.4], [0, 0, 0.07 * v("browRidge")], 1, true);
  if (v("browHeight")) add([ex, 0.5, 0.1], [0.5, 0.22, 0.45], [0, 0.06 * v("browHeight"), 0], 1, true);
  if (v("browTilt")) add([ex + 0.35, 0.5, 0.0], [0.28, 0.22, 0.45], [0, 0.06 * v("browTilt"), 0], 1, true);
  // ears
  if (v("ears")) scl([F.earX - 0.1, -0.4, -1.4], [0.35, 0.6, 0.55], 0.2 * v("ears"), true);
  if (v("earsOut")) add([F.earX, -0.35, -1.5], [0.35, 0.6, 0.5], [0.12 * v("earsOut"), 0, 0], 1, true);
  return f.filter((x) => x.r);
}

// Apply fields to a position array (in place). region(i) → 0..1 restricts by vertex (e.g. to the head).
export function warp(pos, fields, L, region) {
  if (!fields.length) return;
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0, n = pos.length / 3; i < n; i++) {
    const r = region ? region(i) : 1; if (r <= 0) continue;
    p.fromArray(pos, i * 3); evalFields(fields, L, p, d);
    pos[i * 3] += d.x * r; pos[i * 3 + 1] += d.y * r; pos[i * 3 + 2] += d.z * r;
  }
}

// Body fields in absolute space (bellies, busts), same kernel. f: { c:[x,y,z] m, r:[..] m, d:[..] m, mirror }
export function warpBody(pos, fields) {
  for (let i = 0, n = pos.length / 3; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    for (const f of fields) for (let s = 0; s < (f.mirror ? 2 : 1); s++) {
      const sx = s ? -1 : 1;
      const t = ((x - f.c[0] * sx) / f.r[0]) ** 2 + ((y - f.c[1]) / f.r[1]) ** 2 + ((z - f.c[2]) / f.r[2]) ** 2;
      if (t >= 1) continue;
      const w = (1 - t) ** 2;
      pos[i * 3] += f.d[0] * sx * w; pos[i * 3 + 1] += f.d[1] * w; pos[i * 3 + 2] += f.d[2] * w;
    }
  }
}
_m.identity();
