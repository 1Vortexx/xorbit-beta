// Long Haul – people: the CC0 base bodies (Quaternius Universal Base Characters) and animation libraries (Universal
// Animation Library 1 + 2), loaded once and boiled down to plain arrays every character is built from.
// Positions are in the character's own space (metres, +y up, facing +z), in the bind pose (a T-pose).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const ROOT = new URL("../../assets/people/", import.meta.url).href;
export const BASES = {};            // "m" | "f" → base data (see readBase)
export const CLIPS = new Map();     // name → AnimationClip (bone rotations, plus the pelvis position)
export let MANNEQUIN_PELVIS = null; // the animation rig's pelvis rest position (local), to rescale the hip track
export const HAIR = {};             // name → { pos, normal, uv, index } (the pack's hair meshes, rigged to Head)
let ready = null;

// Rest data of one skinned mesh: world-space bind-pose positions and normals, skinning, uvs, triangles; plus a weld map
// (vertex → welded id) so smoothing and normals run across UV seams.
function readMesh(mesh) {
  const g = mesh.geometry, n = g.attributes.position.count;
  const pos = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v); mesh.localToWorld(v); v.toArray(pos, i * 3); }
  const keys = new Map(), weld = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.round(pos[i * 3] * 2e4) + "," + Math.round(pos[i * 3 + 1] * 2e4) + "," + Math.round(pos[i * 3 + 2] * 2e4);
    let w = keys.get(k); if (w === undefined) { w = keys.size; keys.set(k, w); }
    weld[i] = w;
  }
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = si.getComponent(i, k); skinWeight[i * 4 + k] = sw.getComponent(i, k); }
  const m = mesh.material;
  return {
    name: mesh.name, count: n, pos, weld, nWeld: keys.size, skinIndex, skinWeight,
    uv: g.attributes.uv ? new Float32Array(g.attributes.uv.array) : null,
    index: new Uint32Array(g.index.array),
    maps: { map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap || m.metalnessMap },
  };
}

function readBase(gltf, sex) {
  gltf.scene.updateMatrixWorld(true);
  const meshes = [];
  let skeleton;
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh) { meshes.push(o); skeleton = o.skeleton; } });
  const bones = skeleton.bones, index = new Map(bones.map((b, i) => [b.name, i]));
  // World rest transforms; parents within the skeleton (-1 for the root)
  const boneData = bones.map((b) => {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    b.matrixWorld.decompose(p, q, s);
    return { name: b.name, parent: index.has(b.parent?.name) ? index.get(b.parent.name) : -1, pos: p, quat: q, scale: s, world: b.matrixWorld.clone() };
  });
  const body = meshes.find((m) => m.geometry.attributes.position.count > 5000);
  const brows = meshes.find((m) => /brow|Face$/i.test(m.name) && m !== body && !/Eye/.test(m.material.name));
  const eyes = meshes.find((m) => /Eye/.test(m.material.name));
  const data = { sex, bones: boneData, boneIndex: index, body: readMesh(body), brows: readMesh(brows), eyes: readMesh(eyes) };
  data.height = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(data.body.pos, 3)).max.y;
  return data;
}

// Keep each bone's rotation and the pelvis position; drop scale and the rest of the positions so a character's own
// proportions survive any clip.
function cleanClip(clip) {
  clip.tracks = clip.tracks.filter((t) => t.name.endsWith(".quaternion") || t.name === "pelvis.position");
  // the hip track drives a proxy (build.js maps it into each body's proportions; writing the bone itself would compound)
  for (const t of clip.tracks) if (t.name === "pelvis.position") t.name = "hipProxy.position";
  return clip;
}

function readHair(gltf) {
  gltf.scene.updateMatrixWorld(true);
  let mesh; gltf.scene.traverse((o) => { if ((o.isSkinnedMesh || o.isMesh) && !mesh) mesh = o; });
  const g = mesh.geometry, n = g.attributes.position.count, pos = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v); else v.fromBufferAttribute(g.attributes.position, i); mesh.localToWorld(v); v.toArray(pos, i * 3); }
  return { pos, uv: new Float32Array(g.attributes.uv.array), index: new Uint32Array(g.index.array), map: mesh.material.map, normalMap: mesh.material.normalMap };
}

// Load everything once. report(f): progress 0..1.
export function preparePeople(report = () => {}) {
  if (ready) return ready;
  const loader = new GLTFLoader();
  let done = 0; const total = 4;
  const step = (x) => { report(++done / total); return x; };
  ready = (async () => {
    const [m, f, a1, a2] = await Promise.all([
      loader.loadAsync(ROOT + "base/male.gltf").then(step),
      loader.loadAsync(ROOT + "base/female.gltf").then(step),
      loader.loadAsync(ROOT + "anim/ual1.glb").then(step),
      loader.loadAsync(ROOT + "anim/ual2.glb").then(step),
    ]);
    BASES.m = readBase(m, "m");
    BASES.f = readBase(f, "f");
    for (const c of [...a1.animations, ...a2.animations]) if (!CLIPS.has(c.name)) CLIPS.set(c.name, cleanClip(c));
    a1.scene.traverse((o) => { if (o.isBone && o.name === "pelvis" && !MANNEQUIN_PELVIS) MANNEQUIN_PELVIS = o.position.clone(); });
    const hairs = ["Hair_Beard", "Hair_Buns", "Hair_Buzzed", "Hair_Long", "Hair_SimpleParted", "Hair_BuzzedFemale"];
    await Promise.all(hairs.map((h) => loader.loadAsync(ROOT + "hair/" + h + ".gltf").then((g) => { HAIR[h] = readHair(g); }).catch(error => {
      window.longHaulLoadWarning?.("Some character hairstyles could not load.", error);
    })));
    return true;
  })().catch(error => { ready = null; throw error; });
  return ready;
}
export const peopleReady = () => !!BASES.m;
