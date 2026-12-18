// Long Haul – what the tyres leave behind, for every loaded vehicle near the camera:
//  · dust: soft plumes rolling up behind the wheels on sand, dirt and gravel, thicker with speed and wheelspin
//  · spray: sand and dirt grains flung back off a spinning (or fast) tyre, arcing down again
//  · tyre smoke: grey smoke off a locked or spinning tyre on asphalt and concrete
//  · marks: black rubber skid marks on paved ground where a tyre slid, and tyre tracks pressed into sand and dirt
//    (darker where it sank in). Marks fade out after a minute or two; the oldest are reused first.
// World-space effects under worldRoot, anchored near the camera so vertex values stay small (floating origin).
import * as THREE from "three";
import { heightAt } from "./world/terrain.js";

const LOOSE = {
  sand: { dust: [0.93, 0.84, 0.68], grain: [0.5, 0.39, 0.26], track: [0.44, 0.35, 0.24], dust1: 1, spray: 1, life: 110 },
  dirt: { dust: [0.74, 0.62, 0.5], grain: [0.36, 0.28, 0.2], track: [0.3, 0.23, 0.17], dust1: 0.85, spray: 0.6, life: 80 },
  gravel: { dust: [0.8, 0.77, 0.71], grain: [0.4, 0.38, 0.35], track: [0.36, 0.34, 0.31], dust1: 0.5, spray: 0.25, life: 50 },
};
const PAVED = { asphalt: 1, concrete: 1, wood: 0.4 };
const SMOKE = [0.86, 0.86, 0.85], RUBBER = [0.025, 0.024, 0.023];
const NEAR = 160;           // metres: vehicles further from the camera leave nothing
const REANCHOR = 300;

// ── Particles (one pool for every vehicle) ──
const PVERT = `
attribute float size; attribute float alpha; attribute vec3 tint;
uniform float uScale;
varying float vA; varying vec3 vC;
#include <fog_pars_vertex>
void main() {
  vA = alpha; vC = tint;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / max(0.1, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PFRAG = `
uniform float uLight;
varying float vA; varying vec3 vC;
#include <fog_pars_fragment>
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vC * uLight, vA * pow(1.0 - smoothstep(0.0, 0.5, d), 1.5));
  #include <fog_fragment>
}`;

class Particles {
  constructor(n) {
    this.n = n;
    this.pos = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.tint = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3); this.age = new Float32Array(n).fill(1); this.life = new Float32Array(n).fill(1);
    this.grow = new Float32Array(n); this.a0 = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    g.setAttribute("alpha", new THREE.BufferAttribute(this.alpha, 1)); g.setAttribute("tint", new THREE.BufferAttribute(this.tint, 3));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 600 }, uLight: { value: 1 } }]),
      vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false, fog: true,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 4;
    this.next = 0; this.live = 0;
  }
  // p: position relative to the anchor; v: velocity; c: colour; o: { size, grow, life, a0, grav, drag }
  emit(px, py, pz, vx, vy, vz, c, o) {
    const i = this.next, k = i * 3;
    this.next = (i + 1) % this.n;
    this.pos[k] = px; this.pos[k + 1] = py; this.pos[k + 2] = pz;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    const shade = 0.88 + Math.random() * 0.2;
    this.tint[k] = c[0] * shade; this.tint[k + 1] = c[1] * shade; this.tint[k + 2] = c[2] * shade;
    this.size[i] = o.size; this.grow[i] = o.grow; this.life[i] = o.life; this.age[i] = 0; this.a0[i] = o.a0; this.grav[i] = o.grav; this.drag[i] = o.drag;
  }
  shift(dx, dy, dz) { for (let i = 0; i < this.n; i++) { this.pos[i * 3] -= dx; this.pos[i * 3 + 1] -= dy; this.pos[i * 3 + 2] -= dz; } }
  update(dt, wind, floorAt) {
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] >= this.life[i]) { this.alpha[i] = 0; continue; }
      live++;
      const k = i * 3, t = (this.age[i] += dt) / this.life[i], dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k] = wind.x + (this.vel[k] - wind.x) * dr; this.vel[k + 2] = wind.z + (this.vel[k + 2] - wind.z) * dr;
      this.vel[k + 1] = this.vel[k + 1] * dr - this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      // Grains land and stop; dust never sinks below the ground
      if (this.grav[i] > 1) {
        const f = floorAt(this.pos[k], this.pos[k + 2]);
        if (this.pos[k + 1] < f) { this.pos[k + 1] = f; this.age[i] = this.life[i]; }
      }
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = this.a0[i] * Math.min(1, t * 8) * (1 - t) * (1 - t * 0.4);
    }
    this.live = live;
    for (const n of ["position", "size", "alpha", "tint"]) this.geo.attributes[n].needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ── Ground marks: a ring of quads, faded by age in the shader ──
const MVERT = `
attribute vec3 tint; attribute float a0; attribute float birth; attribute float life; attribute float edge;
uniform float uTime;
varying vec3 vC; varying float vA; varying float vE;
#include <fog_pars_vertex>
void main() {
  vC = tint; vE = edge;
  float age = (uTime - birth) / life;
  vA = a0 * (1.0 - smoothstep(0.55, 1.0, age)) * step(age, 1.0) * step(0.0, age);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const MFRAG = `
uniform float uLight;
varying vec3 vC; varying float vA; varying float vE;
#include <fog_pars_fragment>
void main() {
  float a = vA * (1.0 - smoothstep(0.55, 1.0, abs(vE)));      // soft edges across the tread
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC * uLight, a);
  #include <fog_fragment>
}`;

class Marks {
  constructor(n) {
    this.n = n;
    this.pos = new Float32Array(n * 12); this.tint = new Float32Array(n * 12); this.a0 = new Float32Array(n * 4);
    this.birth = new Float32Array(n * 4).fill(-1e9); this.life = new Float32Array(n * 4).fill(1); this.edge = new Float32Array(n * 4);
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
      this.edge.set([-1, 1, -1, 1], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    for (const [name, arr, size] of [["position", this.pos, 3], ["tint", this.tint, 3], ["a0", this.a0, 1], ["birth", this.birth, 1], ["life", this.life, 1], ["edge", this.edge, 1]]) {
      const a = new THREE.BufferAttribute(arr, size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a);
    }
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uLight: { value: 1 } }]),
      vertexShader: MVERT, fragmentShader: MFRAG, transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.next = 0; this.dirty = false;
  }
  // Quad from (a0, a1) [the previous edge] to (b0, b1), all relative to the anchor
  add(a0, a1, b0, b1, c, alpha, birth, life) {
    const i = this.next, k = i * 12;
    this.next = (i + 1) % this.n;
    this.pos.set([...a0, ...a1, ...b0, ...b1], k);
    for (let j = 0; j < 4; j++) { this.tint.set(c, k + j * 3); this.a0[i * 4 + j] = alpha; this.birth[i * 4 + j] = birth; this.life[i * 4 + j] = life; }
    this.dirty = true;
  }
  shift(dx, dy, dz) { for (let i = 0; i < this.n * 4; i++) { this.pos[i * 3] -= dx; this.pos[i * 3 + 1] -= dy; this.pos[i * 3 + 2] -= dz; } this.dirty = true; }
  flush() {
    if (!this.dirty) return;
    for (const n of ["position", "tint", "a0", "birth", "life"]) this.geo.attributes[n].needsUpdate = true;
    this.dirty = false;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

const _w = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();
const WIND = { x: 0.6, z: 0.25 };

export class TyreFx {
  // root: worldRoot. lite: fewer particles and marks (Chromebooks)
  constructor(root, { lite = false } = {}) {
    this.root = root;
    this.group = new THREE.Group(); this.group.name = "tyrefx";
    root.add(this.group);
    this.anchor = null;
    this.time = 0;
    this.build(lite);
  }
  build(lite) {
    if (this.parts) { this.group.remove(this.parts.points, this.marks.mesh); this.parts.dispose(); this.marks.dispose(); }
    this.lite = lite;
    this.parts = new Particles(lite ? 700 : 1800);
    this.marks = new Marks(lite ? 900 : 2600);
    this.group.add(this.marks.mesh, this.parts.points);
    this.tracks = new WeakMap();
  }
  setLite(lite) { if (!!lite !== this.lite) this.build(!!lite); }

  // view: { camera, height (drawing-buffer px), light 0..1, wind? {x, z} }
  update(dt, vehicles, view) {
    this.time += dt;
    const cam = view.camera.position;
    // Anchor near the camera; shift everything when it has moved far (keeps GPU values small)
    if (!this.anchor) { this.anchor = cam.clone(); this.group.position.copy(this.anchor); }
    else if (this.anchor.distanceToSquared(cam) > REANCHOR * REANCHOR) {
      const dx = cam.x - this.anchor.x, dy = cam.y - this.anchor.y, dz = cam.z - this.anchor.z;
      this.parts.shift(dx, dy, dz); this.marks.shift(dx, dy, dz);
      for (const v of vehicles.list) { const tr = this.tracks.get(v); if (tr) for (const t of tr) if (t.last) { t.last[0][0] -= dx; t.last[0][1] -= dy; t.last[0][2] -= dz; t.last[1][0] -= dx; t.last[1][1] -= dy; t.last[1][2] -= dz; } }
      this.anchor.copy(cam); this.group.position.copy(this.anchor);
    }
    const P = this.parts, M = this.marks, A = this.anchor;
    P.mat.uniforms.uScale.value = view.height / (2 * Math.tan(THREE.MathUtils.degToRad(view.camera.fov) / 2));
    P.mat.uniforms.uLight.value = M.mat.uniforms.uLight.value = view.light ?? 1;
    M.mat.uniforms.uTime.value = this.time;
    const thin = this.lite ? 0.5 : 1;

    for (const v of vehicles.list) {
      const rp = v.renderPos || v.pos;
      if (rp.distanceToSquared(cam) > NEAR * NEAR || !v.wheels) continue;
      const d = v.def, speed = Math.abs(v.speed || 0), rq = v.renderQuat || v.quat;
      _f.set(0, 0, 1).applyQuaternion(rq); _f.y = 0; _f.normalize();
      let tr = this.tracks.get(v);
      if (!tr) this.tracks.set(v, tr = v.wheels.map(() => ({ last: null, acc: { dust: 0, spray: 0, smoke: 0 } })));
      const thrust = Math.sign(v.throttle || v.speed || 1) * (v.gear < 0 || v.sel === "R" ? -1 : 1);
      v.wheels.forEach((w, wi) => {
        const t = tr[wi];
        if (!w.contact) { t.last = null; return; }
        _w.set(w.x, 0, w.z).applyQuaternion(rq).add(rp);
        const gx = _w.x, gz = _w.z, gy = heightAt(gx, gz);
        const px = gx - A.x, py = gy - A.y, pz = gz - A.z, spin = w.slip || 0;
        const L = LOOSE[w.surface], paved = PAVED[w.surface] || 0;

        // ── particles ──
        if (L) {
          const sp = Math.min(1, speed / 20);
          t.acc.dust += dt * thin * 34 * L.dust1 * (sp * 1.4 + spin * 1.2 + (w.sink > 0.05 ? 0.2 : 0)) * (w.front ? 0.55 : 1);
          t.acc.spray += dt * thin * 90 * L.spray * (spin + sp * 0.5) * (d.wheels[wi].driven ? 1 : 0.4);
          for (; t.acc.dust >= 1; t.acc.dust--) {
            const r = Math.random;
            P.emit(px + (r() - 0.5) * 0.5, py + 0.15 + r() * 0.2, pz + (r() - 0.5) * 0.5,
              v.vel.x * 0.3 + (r() - 0.5) * 1.1, 0.7 + r() * 1.1, v.vel.z * 0.3 + (r() - 0.5) * 1.1, L.dust,
              { size: (1.0 + r() * 0.9) * (1 + sp * 0.8), grow: 1.8 + r() * 1.2, life: 3 + r() * 3, a0: 0.42 * (0.55 + 0.45 * Math.min(1, sp + spin)), grav: -0.12, drag: 1.1 });
          }
          for (; t.acc.spray >= 1; t.acc.spray--) {
            const r = Math.random, back = (1.5 + 5 * spin + 2 * Math.min(1, speed / 15)) * (0.6 + r() * 0.6);
            P.emit(px + (r() - 0.5) * d.wheelW, py + 0.08, pz + (r() - 0.5) * 0.2,
              v.vel.x - _f.x * back * thrust + (r() - 0.5) * 1.4, 1.2 + r() * 2.4 * (0.4 + spin), v.vel.z - _f.z * back * thrust + (r() - 0.5) * 1.4, L.grain,
              { size: 0.08 + r() * 0.1, grow: 0.03, life: 0.6 + r() * 0.5, a0: 0.95, grav: 9.8, drag: 0.5 });
          }
        } else if (paved && spin > 0.45 && speed > 1.5) {
          t.acc.smoke += dt * thin * 30 * paved * ((spin - 0.45) / 0.55) * Math.min(1, speed / 8);
          for (; t.acc.smoke >= 1; t.acc.smoke--) {
            const r = Math.random;
            P.emit(px + (r() - 0.5) * 0.4, py + 0.12, pz + (r() - 0.5) * 0.4, v.vel.x * 0.2 + (r() - 0.5) * 0.7, 0.4 + r() * 0.6, v.vel.z * 0.2 + (r() - 0.5) * 0.7, SMOKE,
              { size: 0.5 + r() * 0.5, grow: 1.4 + r(), life: 1.8 + r() * 1.4, a0: 0.3, grav: -0.1, drag: 1.5 });
          }
        }

        // ── marks ──
        let mark = null;
        if (paved && spin > 0.4 && speed > 2) mark = { c: RUBBER, a: 0.82 * paved * Math.min(1, 0.45 + (spin - 0.4) * 1.6), life: 150 };
        else if (L && speed > 0.3) mark = { c: L.track, a: Math.min(0.8, 0.3 + 3 * (w.sink || 0) + 0.25 * spin) * (w.surface === "gravel" ? 0.5 : 1), life: L.life };
        if (!mark) { t.last = null; return; }
        const hw = d.wheelW * 0.45;
        // Edge across the tread, perpendicular to the vehicle's heading
        const ex = -_f.z * hw, ez = _f.x * hw;
        const e0 = [px + ex, heightAt(gx + ex, gz + ez) - A.y + 0.025, pz + ez], e1 = [px - ex, heightAt(gx - ex, gz - ez) - A.y + 0.025, pz - ez];
        if (!t.last) { t.last = [e0, e1]; return; }
        const mx = (e0[0] + e1[0]) / 2 - (t.last[0][0] + t.last[1][0]) / 2, mz = (e0[2] + e1[2]) / 2 - (t.last[0][2] + t.last[1][2]) / 2;
        const step = Math.hypot(mx, mz);
        if (step < 0.35) return;
        if (step > 3) { t.last = [e0, e1]; return; }        // a jump (recover, teleport): start a new mark
        M.add(t.last[0], t.last[1], e0, e1, mark.c, mark.a, this.time, mark.life);
        t.last = [e0, e1];
      });
    }
    P.update(dt, view.wind || WIND, (x, z) => heightAt(x + A.x, z + A.z) - A.y);
    M.flush();
  }

  clear() {
    this.build(this.lite);
    this.anchor = null;
  }
  dispose() { this.root.remove(this.group); this.parts.dispose(); this.marks.dispose(); }
}
