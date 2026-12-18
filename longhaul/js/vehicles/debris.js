// Long Haul – crash debris: parts knocked off a vehicle (breakage.js) fall, tumble, settle on the ground and stay a
// while; a radiator knocked off its mounts drips coolant and leaves a puddle. Visual only: nothing here is saved, and
// pieces are tidied away after a few minutes, when there are too many, or when the player is far away.
import * as THREE from "three";
import { ground } from "./ground.js";

const MAX_PIECES = 40, PIECE_LIFE = 600, FAR = 450;
const MAX_DROPS = 96, MAX_PUDDLES = 12, PUDDLE_LIFE = 900;
const pieces = [], puddles = [];
const _box = new THREE.Box3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();

// obj: an Object3D already placed in world space under `parent`. vel: world velocity (m/s), spin: angular velocity
// (rad/s), own: materials made for this piece (disposed with it)
export function addPiece(parent, obj, vel, spin, own = []) {
  if (!parent) return;
  parent.add(obj);
  pieces.push({ obj, vel: vel.clone(), spin: spin.clone(), own, age: 0, rest: false, bounces: 0 });
  while (pieces.length > MAX_PIECES) dropPiece(0);
}

function dropPiece(i) {
  const p = pieces[i];
  p.obj.parent?.remove(p.obj);
  p.obj.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  for (const m of p.own) m.dispose();
  pieces.splice(i, 1);
}

// ── Coolant: drips falling from a loose radiator, and a puddle where the vehicle stands ──
let drops = null, dropMesh = null, dropN = 0;
const dropMat = () => new THREE.MeshStandardMaterial({ color: 0x5fd04a, emissive: 0x1d4a14, roughness: 0.15, transparent: true, opacity: 0.85 });
let puddleMat = null;

function ensureDrops(parent) {
  if (dropMesh) { if (dropMesh.parent !== parent) parent.add(dropMesh); return; }
  dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 4), dropMat(), MAX_DROPS);
  dropMesh.name = "coolantDrops"; dropMesh.frustumCulled = false; dropMesh.count = 0;
  drops = Array.from({ length: MAX_DROPS }, () => ({ x: 0, y: -99, z: 0, vy: 0, live: false }));
  parent.add(dropMesh);
}

// One drop of coolant at world (x, y, z)
export function drip(parent, x, y, z) {
  if (!parent) return;
  ensureDrops(parent);
  const d = drops[dropN++ % MAX_DROPS];
  d.x = x + (Math.random() - 0.5) * 0.25; d.y = y; d.z = z + (Math.random() - 0.5) * 0.08; d.vy = -0.4; d.live = true;
}

// Grow the coolant puddle under a vehicle at world (x, z) by `litres` (a new puddle when it has moved on)
export function puddle(parent, owner, x, z, litres) {
  if (!parent || litres <= 0) return;
  let p = puddles.find((q) => q.owner === owner && (q.x - x) ** 2 + (q.z - z) ** 2 < 0.36);
  if (!p) {
    if (!puddleMat) puddleMat = new THREE.MeshStandardMaterial({ color: 0x3f9a34, roughness: 0.05, metalness: 0.1, transparent: true,
      opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMat);
    mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 3; mesh.name = "coolantPuddle";
    mesh.position.set(x, ground.heightAt(x, z) + 0.02, z);
    mesh.scale.setScalar(0.05);
    parent.add(mesh);
    p = { owner, x, z, mesh, litres: 0, age: 0 };
    puddles.push(p);
    while (puddles.length > MAX_PUDDLES) removePuddle(0);
  }
  p.litres += litres; p.age = 0;
  p.mesh.scale.setScalar(Math.min(1.1, 0.12 + Math.sqrt(p.litres) * 0.42));
}
function removePuddle(i) { const p = puddles[i]; p.mesh.parent?.remove(p.mesh); p.mesh.geometry.dispose(); puddles.splice(i, 1); }

// Per frame. focus: { x, z } of the player (pieces far from it are removed)
export function stepDebris(dt, focus) {
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i], o = p.obj;
    p.age += dt;
    if (p.age > PIECE_LIFE || (focus && (o.position.x - focus.x) ** 2 + (o.position.z - focus.z) ** 2 > FAR * FAR)) { dropPiece(i); continue; }
    if (p.rest) continue;
    const h = Math.min(dt, 1 / 30);
    p.vel.y -= 9.81 * h;
    o.position.addScaledVector(p.vel, h);
    const w = p.spin.length();
    if (w > 1e-4) { _q.setFromAxisAngle(_v.copy(p.spin).divideScalar(w), w * h); o.quaternion.premultiply(_q); }
    // Ground contact: lift the piece so its lowest point sits on the terrain, then bounce and scrub speed
    o.updateMatrixWorld(true);
    _box.setFromObject(o);
    const cx = (_box.min.x + _box.max.x) / 2, cz = (_box.min.z + _box.max.z) / 2, gy = ground.heightAt(cx, cz);
    if (_box.min.y < gy) {
      o.position.y += gy - _box.min.y;
      if (p.vel.y < 0) p.vel.y = -p.vel.y * 0.28;
      p.vel.x *= 0.55; p.vel.z *= 0.55; p.spin.multiplyScalar(0.5);
      p.bounces++;
      if ((p.vel.lengthSq() < 0.25 && p.bounces > 1) || p.bounces > 12) { p.rest = true; p.vel.set(0, 0, 0); }
    }
  }
  if (dropMesh) {
    let n = 0;
    for (const d of drops) {
      if (!d.live) continue;
      d.vy -= 9.81 * dt; d.y += d.vy * dt;
      if (d.y < ground.heightAt(d.x, d.z)) { d.live = false; continue; }
      _m.makeTranslation(d.x, d.y, d.z);
      dropMesh.setMatrixAt(n++, _m);
    }
    dropMesh.count = n;
    dropMesh.instanceMatrix.needsUpdate = true;
  }
  for (let i = puddles.length - 1; i >= 0; i--) {
    const p = puddles[i];
    p.age += dt;
    if (p.age > PUDDLE_LIFE || (focus && (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2 > FAR * FAR)) removePuddle(i);
  }
}

// New journey / leaving the game: everything goes
export function clearDebris() {
  while (pieces.length) dropPiece(0);
  while (puddles.length) removePuddle(0);
  if (dropMesh) { dropMesh.parent?.remove(dropMesh); dropMesh.geometry.dispose(); dropMesh.material.dispose(); dropMesh = null; drops = null; }
}
