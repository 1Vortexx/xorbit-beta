// Long Haul – highway guardrail: galvanised W-beam panels on posts with spacer blocks, following the road's own rise
// and fall (each panel tilts from one post line to the next, so a run climbs a grade smoothly), lapped at the joints
// like the real thing, and turned down into the ground at both ends of a run. A hard enough hit tears a panel loose:
// its collider stops holding, the panel and its posts fly off as debris (vehicles/debris.js) and stay down for the
// rest of the session.
// Data comes from scatter.js (sc.rails: [a, b, side] per 4 m panel, a/b = { x, y, z, yaw } on the rail line at road
// height; side = which side of the road, +1 left); the panel's collider carries `rail` = its index.
import * as THREE from "three";
import { heightAt } from "./terrain.js";
import { addPiece } from "../vehicles/debris.js";
import { sfx } from "../core/bus.js";

const BEAM_Y = 0.58;          // panel centre above the road
const BLOCK = 0.2;            // post face → panel back (spacer block depth)
const LAP = 0.32;             // panels overlap at each splice
const TERMINAL = 4.2;         // turned-down end length
const BREAK_J = 62000;        // joules of crash energy (across the rail) that tear a panel loose
const broken = new Set();     // "chunk:index" of panels torn off this session

let G = null, MAT = null;
// One metre of W-beam along +z: the two-crested profile, 0.31 m tall, facing −x (the traffic side when placed)
function beamGeometry() {
  const prof = [[0, -0.155], [-0.03, -0.13], [-0.075, -0.085], [-0.08, -0.055], [-0.03, -0.012], [-0.03, 0.012],
    [-0.08, 0.055], [-0.075, 0.085], [-0.03, 0.13], [0, 0.155]];
  const pos = [], nrm = [], idx = [];
  for (const z of [-0.5, 0.5]) for (let i = 0; i < prof.length; i++) {
    const [x, y] = prof[i], a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    pos.push(x, y, z); nrm.push(-ty / l, tx / l, 0);
  }
  const n = prof.length;
  for (let i = 0; i < n - 1; i++) idx.push(i, i + 1, n + i + 1, i, n + i + 1, n + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}
function shared() {
  if (G) return;
  G = { beam: beamGeometry(), post: new THREE.BoxGeometry(0.1, 1, 0.15).translate(0, 0.5, 0), block: new THREE.BoxGeometry(0.15, 0.22, 0.14) };
  MAT = {
    beam: new THREE.MeshStandardMaterial({ name: "Galvanised guardrail", color: 0xb3b8bb, metalness: 0.55, roughness: 0.4, side: THREE.DoubleSide }),
    post: new THREE.MeshStandardMaterial({ name: "Guardrail post", color: 0x80868a, metalness: 0.45, roughness: 0.55 }),
    block: new THREE.MeshStandardMaterial({ name: "Guardrail block", color: 0x5d5a55, roughness: 0.85 }),
  };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
// A panel from point a to point b (world, rail centre line), pushed toward the road by `toward` (unit, horizontal)
function panelMatrix(a, b, ya, yb, toward, lap, out) {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), dy = yb - ya;
  _e.set(-Math.atan2(dy, len), Math.atan2(dx, dz), 0);
  _q.setFromEuler(_e);
  _p.set((a.x + b.x) / 2 + toward.x * (BLOCK + 0.05 + lap), (ya + yb) / 2, (a.z + b.z) / 2 + toward.z * (BLOCK + 0.05 + lap));
  _s.set(1, 1, Math.hypot(len, dy) + LAP);
  return out.compose(_p, _q, _s);
}

// Draw the rails of one chunk (sc from scatter) into chunk.group; gp = chunk.group.position
export function buildRails(sc, chunk, X, Z) {
  const rails = sc.rails;
  if (!rails.length) return;
  shared();
  const gp = chunk.group.position;
  // Runs: panels that join end to end
  const runs = [];
  for (let i = 0; i < rails.length; i++) {
    const prev = rails[i - 1], [a] = rails[i];
    if (prev && Math.hypot(prev[1].x - a.x, prev[1].z - a.z) < 0.5 && prev[2] === rails[i][2]) runs[runs.length - 1].push(i);
    else runs.push([i]);
  }
  const nBeams = rails.length + runs.length * 2, nPosts = rails.length * 2 + runs.length * 3;
  const beams = new THREE.InstancedMesh(G.beam, MAT.beam, nBeams);
  const posts = new THREE.InstancedMesh(G.post, MAT.post, nPosts);
  const blocks = new THREE.InstancedMesh(G.block, MAT.block, nPosts);
  for (const im of [beams, posts, blocks]) { im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; }
  beams.name = "Guardrail panels"; posts.name = "Guardrail posts"; blocks.name = "Guardrail blocks";
  let nb = 0, np = 0;
  const pieces = rails.map(() => ({ beam: -1, posts: [] }));
  const toward = (seg) => { const s = seg[2] || 1, y = seg[0].yaw; return { x: -s * Math.cos(y), z: s * Math.sin(y) }; };
  const local = (m) => { m.elements[12] -= gp.x; m.elements[14] -= gp.z; return m; };
  const post = (x, z, yRail, yaw, tw, owner) => {
    const g = heightAt(x, z) - 0.45, h = yRail + BEAM_Y + 0.16 - g;
    _q.setFromAxisAngle(_p.set(0, 1, 0), yaw);
    posts.setMatrixAt(np, local(_m.compose(_p.set(x, g, z), _q, _s.set(1, h, 1))));
    blocks.setMatrixAt(np, local(_m.compose(_p.set(x + tw.x * (BLOCK / 2 + 0.05), yRail + BEAM_Y, z + tw.z * (BLOCK / 2 + 0.05)), _q, _s.set(1, 1, 1))));
    if (owner) owner.posts.push(np);
    np++;
  };
  for (const run of runs) {
    run.forEach((i, k) => {
      const [a, b] = rails[i], tw = toward(rails[i]);
      // Lapped splice: every other panel sits a few millimetres proud of its neighbour, as one laps over the next
      beams.setMatrixAt(nb, local(panelMatrix(a, b, a.y + BEAM_Y, b.y + BEAM_Y, tw, (k & 1) * 0.008, _m)));
      pieces[i].beam = nb++;
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      post(a.x, a.z, a.y, a.yaw, tw, pieces[i]);
      post(mx, mz, (a.y + b.y) / 2, a.yaw, tw, pieces[i]);
    });
    // Turned-down terminals: the panel bends down into the ground ahead of the first post and after the last
    const first = rails[run[0]], last = rails[run[run.length - 1]];
    for (const [seg, end, dir] of [[first, first[0], -1], [last, last[1], 1]]) {
      const tw = toward(seg), d = { x: Math.sin(end.yaw), z: Math.cos(end.yaw) };
      const flare = 0.35;            // a flared end: angled away from the traffic
      const foot = { x: end.x + d.x * dir * TERMINAL - tw.x * flare, z: end.z + d.z * dir * TERMINAL - tw.z * flare };
      const yFoot = heightAt(foot.x, foot.z) - 0.05;
      const [p0, p1, y0, y1] = dir < 0 ? [foot, end, yFoot, end.y + BEAM_Y] : [end, foot, end.y + BEAM_Y, yFoot];
      beams.setMatrixAt(nb++, local(panelMatrix(p0, p1, y0, y1, tw, 0, _m)));
      if (dir > 0) post(end.x, end.z, end.y, end.yaw, tw, null);
    }
  }
  beams.count = nb; posts.count = np; blocks.count = np;
  for (const im of [beams, posts, blocks]) { im.instanceMatrix.needsUpdate = true; chunk.group.add(im); chunk.instanced.push(im); }

  // Breakaway: each panel's collider tears it off when the crash across it carries enough energy
  const key = (i) => chunk.k + ":" + i;
  const knockOff = (i, v) => {
    const pc = pieces[i];
    if (!pc || pc.gone) return;
    pc.gone = true; broken.add(key(i));
    const root = chunk.group.parent;
    const fly = (im, at, geo, mat, kick) => {
      im.getMatrixAt(at, _m);
      im.setMatrixAt(at, HIDE); im.instanceMatrix.needsUpdate = true;
      if (!root || !v) return;
      const mesh = new THREE.Mesh(geo.clone(), mat);
      _m.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.position.add(gp); mesh.castShadow = true;
      const vel = new THREE.Vector3(v.vel.x * 0.75, 1.2 + Math.random() * kick, v.vel.z * 0.75);
      const spin = new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
      addPiece(root, mesh, vel, spin);
    };
    fly(beams, pc.beam, G.beam, MAT.beam, 2.5);
    for (const p of pc.posts) { fly(posts, p, G.post, MAT.post, 1.5); blocks.setMatrixAt(p, HIDE); }
    blocks.instanceMatrix.needsUpdate = true;
    for (const c of chunk.colliders) if (c.rail === i) c.solid = false;
  };
  for (const c of chunk.colliders) {
    if (c.rail === undefined) continue;
    const i = c.rail;
    c.id = "rail:" + key(i);
    if (broken.has(key(i))) { knockOff(i, null); continue; }
    c.hit = (v, speed) => {
      if (c.solid === false) return 0;
      const energy = 0.5 * v.def.mass * speed * speed;
      if (energy < BREAK_J) {
        if (speed > 2) sfx(speed > 6 ? "metal_crunch" : "metal_scrape", { pos: v.pos, vol: Math.min(1, speed / 10) });
        return 1;
      }
      knockOff(i, v);
      // A really big hit takes the neighbouring panels with it
      if (energy > BREAK_J * 3) { knockOff(i - 1, v); knockOff(i + 1, v); }
      sfx("metal_crunch", { pos: v.pos, vol: 1 });
      return Math.max(0.15, Math.min(0.6, BREAK_J * 2.2 / energy));
    };
  }
}
// New journey: everything is standing again
export function resetRails() { broken.clear(); }
