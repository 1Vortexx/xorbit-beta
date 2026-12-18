// Long Haul – people: assembling one person from a definition (see js/people/cast/): shaped body, face, skeleton,
// skin, eyes, brows and mouth. Clothes (garments.js), hair (hair.js) and props (props.js) are added on top.
import * as THREE from "three";
import { BASES, MANNEQUIN_PELVIS } from "./assets.js";
import { shapeBody, relaxMuscle, neighbours, weldedNormals, findLandmarks, faceFields, warp, warpBody } from "./shape.js";
import { addMorphs, openMouth, buildMouth, MORPHS } from "./face.js";
import { skinMaterial, eyeMaterial, browMaterial } from "./skin.js";

const NB = {};   // welded neighbours per base body (shared)

function buildSkeleton(base, Q) {
  const bones = base.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
  const world = base.bones.map((b, i) => new THREE.Matrix4().compose(Q[i], b.quat, b.scale));
  base.bones.forEach((b, i) => {
    const local = b.parent < 0 ? world[i].clone() : world[b.parent].clone().invert().multiply(world[i]);
    local.decompose(bones[i].position, bones[i].quaternion, bones[i].scale);
    if (b.parent >= 0) bones[b.parent].add(bones[i]);
  });
  return { bones, world };
}

function geometry(m, pos, normal, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  if (m.uv) g.setAttribute("uv", new THREE.BufferAttribute(m.uv, 2));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(m.skinIndex, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(m.skinWeight, 4));
  g.setAttribute("rest", new THREE.BufferAttribute(pos.slice(), 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

// How much each vertex belongs to the head (Head bone weight, plus a little of the neck)
function headWeights(base, m) {
  const h = base.boneIndex.get("Head"), n = base.boneIndex.get("neck_01"), out = new Float32Array(m.count);
  for (let i = 0; i < m.count; i++) for (let k = 0; k < 4; k++) {
    const j = m.skinIndex[i * 4 + k], w = m.skinWeight[i * 4 + k];
    if (j === h) out[i] += w; else if (j === n) out[i] += w * 0.6;
  }
  return out;
}

// def: { sex: "m"|"f", build: {...}, face: {...}, skin: {...}, eyes: { iris }, brows: { color, thick } }
export function buildPerson(def) {
  const base = BASES[def.sex || "m"];
  const sh = shapeBody(base, def.build, [base.body, base.brows, base.eyes]);
  const [bp, brp, ep] = sh.meshPos;
  NB[base.sex] ||= neighbours(base.body);
  relaxMuscle(base, base.body, bp, def.build?.soft ?? 0.75, NB[base.sex]);
  if (def.build?.fields) warpBody(bp, def.build.fields);
  if (def.build?.bust !== undefined && def.sex === "f") {     // the base's bust is a superhero's: bring it to the person's
    const k = 1 - def.build.bust, sp = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().compose(sh.bonePos[base.boneIndex.get("spine_03")], new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
    warpBody(bp, [{ c: [0.085, sp.y - 0.03, 0.11], r: [0.09, 0.09, 0.09], d: [0, -0.012 * k, -0.045 * k], mirror: true }]);
  }
  let L = findLandmarks(base.body, bp, ep);
  const ff = faceFields(def.face || {}, L);
  const hw = headWeights(base, base.body);
  warp(bp, ff, L, (i) => Math.min(1, hw[i] * 1.5));
  warp(brp, ff, L); warp(ep, ff, L);
  if (def.brows?.raise) for (let i = 1; i < brp.length; i += 3) brp[i] += def.brows.raise * L.U;
  if (def.brows?.thin) {        // narrower brows: squeeze each one toward its own centre line
    const bins = new Map(), key = (x) => Math.round(x * 400);
    for (let i = 0; i < brp.length; i += 3) { const k = key(brp[i]); const e = bins.get(k) || [0, 0]; e[0] += brp[i + 1]; e[1]++; bins.set(k, e); }
    for (let i = 0; i < brp.length; i += 3) { const e = bins.get(key(brp[i])), my = e[0] / e[1]; brp[i + 1] = my + (brp[i + 1] - my) * def.brows.thin; }
  }
  L = findLandmarks(base.body, bp, ep);

  const group = new THREE.Group();
  group.name = "person:" + (def.id || "?");
  const { bones, world } = buildSkeleton(base, sh.bonePos);
  group.add(bones[0]);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const byName = Object.fromEntries(bones.map((b) => [b.name, b]));
  const restQuat = Object.fromEntries(bones.map((b) => [b.name, b.quaternion.clone()]));

  // body
  const bodyNormals = weldedNormals(base.body, bp);
  const bodyGeo = geometry(base.body, bp, bodyNormals, openMouth(base.body.index, bp, L));
  addMorphs(bodyGeo, L, bp);
  const skin = skinMaterial(base, L, def.skin);
  const body = new THREE.SkinnedMesh(bodyGeo, skin);
  body.name = "body";
  // brows
  const browGeo = geometry(base.brows, brp, weldedNormals(base.brows, brp), base.brows.index);
  addMorphs(browGeo, L, brp);
  const brows = new THREE.SkinnedMesh(browGeo, browMaterial(base.brows.maps.map, def.brows?.color ?? def.hairColor));
  brows.name = "brows";
  if (def.skin?.brow?.on !== false) brows.visible = false;      // brows are painted on the skin (skin.js)
  for (const m of [body, brows]) { group.add(m); m.bind(skeleton, new THREE.Matrix4()); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }

  // head space: children placed in bind-pose coordinates follow the Head bone
  const head = byName.Head, headIdx = base.boneIndex.get("Head");
  const headSpace = new THREE.Group(); headSpace.name = "headSpace";
  headSpace.matrixAutoUpdate = false; headSpace.matrix.copy(world[headIdx]).invert();
  head.add(headSpace);
  // eyes: two rigid eyeballs turning about their centres
  const eyeMat = eyeMaterial(base, def.eyes);
  const eyes = [];
  for (const [sign, c] of [[1, L.eyeL], [-1, L.eyeR]]) {
    const src = base.eyes, keep = [], map = new Map(), P = [], UV = [];
    for (let t = 0; t < src.index.length; t += 3) {
      const a = src.index[t];
      if (Math.sign(ep[a * 3] || 1e-9) !== sign) continue;
      for (let e = 0; e < 3; e++) {
        const v = src.index[t + e];
        if (!map.has(v)) { map.set(v, P.length / 3); P.push(ep[v * 3] - c.x, ep[v * 3 + 1] - c.y, ep[v * 3 + 2] - c.z); UV.push(src.uv[v * 2], src.uv[v * 2 + 1]); }
        keep.push(map.get(v));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(keep); g.computeVertexNormals();
    const pivot = new THREE.Group(); pivot.position.copy(c); pivot.position.z -= def.eyes?.recess ?? 0;
    pivot.name = sign > 0 ? "eyeL" : "eyeR";
    const eye = new THREE.Mesh(g, eyeMat); eye.frustumCulled = false;
    pivot.add(eye); headSpace.add(pivot); eyes.push(pivot);
  }
  const mouth = buildMouth(L, def.mouth);
  headSpace.add(mouth.upper, mouth.lowerGroup, mouth.bag);

  // pelvis: the clips' hip track is in the animation mannequin's proportions
  const pelvis = byName.pelvis, pelvisRest = pelvis.position.clone();
  const hipProxy = new THREE.Object3D(); hipProxy.name = "hipProxy"; group.add(hipProxy);
  if (MANNEQUIN_PELVIS) hipProxy.position.copy(MANNEQUIN_PELVIS);
  const pelvisRatio = MANNEQUIN_PELVIS ? pelvisRest.length() / MANNEQUIN_PELVIS.length() : 1;
  return {
    def, base, group, skeleton, bones: byName, body, brows, eyes, mouth, headSpace, L, skin, eyeMat,
    bindWorld: Object.fromEntries(base.bones.map((b, i) => [b.name, world[i]])), bodyPos: bp, bodyNormals, scale: sh.scale,
    morphMeshes: [body, brows], pelvisRest, hipProxy, restQuat, pelvisRatio, height: def.build?.height ?? base.height,
  };
}

// After the mixer: put the clip's hip motion into this body's proportions
export function fixPelvis(p) {
  if (!MANNEQUIN_PELVIS) return;
  const d = p.bones.pelvis.position.copy(p.hipProxy.position).sub(MANNEQUIN_PELVIS).multiplyScalar(p.pelvisRatio);
  if (p.hipLift !== undefined && d.z > 0) d.z *= p.hipLift;          // root space is z-up: tame a run's airtime
  d.add(p.pelvisRest);
}
export { MORPHS };
