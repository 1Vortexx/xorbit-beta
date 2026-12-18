// Long Haul – the main menu's backdrop: a slow film of the Brazos at the journey's start site, cars left out in the
// desert and at a roadside pull-off, and two more driving the highway. The camera cuts (with a soft dip to black) between
// gentle dolly shots, low three-quarters, details, a crane, a wide road shot, and tracking, chase and drive-by shots of
// the cars on the move. The light starts in golden hour; stay on the menu and the sun
// goes down, dusk comes on, the cars switch their lamps on and it settles into night.
// Owns the time of day and the camera while the menu is up; main.js calls update() each frame and dispose() on leave.
import * as THREE from "three";
import { roadX, roadDir, heightAt, ROAD_HALF } from "./world/terrain.js";
import { PAINTS } from "./vehicles/defs.js";

// Time of day (fraction of a day; sunset is at 0.75). The sky's sun sits at elevation 0.14 at 0.733 and 0.077 at
// 0.7405 – the warm, low light of golden hour – which is held for a few minutes before the sun goes down.
const GOLD0 = 0.733, GOLD1 = 0.7405, NIGHT = 0.8;
const HOLD = 150, DUSK = 100;          // seconds of golden hour, then seconds from the last of it to night
const CUT = 0.85;                      // dip-to-black half length at each cut (s)
const EASE = 0.55;                     // parked shots move this fraction of their path: slow, unhurried camera work
const RANGE = 330;                     // drivers loop over this many metres either side of the site

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
const paintName = (hex) => (PAINTS.find((p) => p[1] === hex) || [null])[0];
const roadYaw = (z) => { const d = roadDir(z); return Math.atan2(d.x, d.z); };
// Centre of the right-hand lane for travel in `dir` (+1 down the road, −1 back up it)
const laneX = (z, dir) => { const d = roadDir(z); return roadX(z) - dir * d.z * 2; };

// The supporting cast. Parked: distance along the road from the site (dz), how far off the centreline (off), which side
// ("far" = across the road from the site) and how it sits relative to the road (turn, radians). Driving: direction
// along the road (+1 / −1, keeping to the right-hand lane) and speed (m/s).
const CAST = [
  { type: "fullsize", paint: 0xcfc5a3, wear: 0.45, park: { dz: 150, off: 34, side: "far", turn: 0.85 } },          // left out in the desert
  { type: "coupe", paint: 0x8e3b2c, wear: 0.3, park: { dz: -120, off: 6.4, side: "near", turn: Math.PI + 0.12 } }, // at a roadside pull-off
  { type: "sedan", paint: 0x6f93ad, wear: 0.4, drive: { dir: 1, speed: 21 } },
  { type: "pickup4x4", paint: 0x7c8450, wear: 0.35, drive: { dir: -1, speed: 16 } },
];

// Shots in the subject's model frame (x = its left, y up from the ground, z forward). p = camera, t = aim point; each
// moves from `a` to `b` over the shot. `side` mirrors x so the camera sits on the open (road) side of the subject.
const SHOTS = {
  front3q: (d) => ({ fov: 42, a: { p: [2.9, 0.75, d.zFront + 2.7], t: [0, 0.95, d.zFront - 1.6] }, b: { p: [2.2, 0.8, d.zFront + 2.0], t: [0, 0.95, d.zFront - 1.8] } }),
  side: (d) => { const w = Math.max(5.4, (d.zFront - d.zRear) * 1.15); return { fov: 40, a: { p: [w, 1.0, 2.2], t: [0, 0.95, 0.9] }, b: { p: [w, 1.0, -2.2], t: [0, 0.95, -0.9] } }; },
  rearLow: (d) => ({ fov: 44, a: { p: [2.3, 0.45, d.zRear - 3.4], t: [-0.2, 1.0, d.zRear + 1.4] }, b: { p: [1.8, 0.5, d.zRear - 2.5], t: [-0.2, 1.0, d.zRear + 1.4] } }),
  grille: (d) => ({ fov: 28, shift: 0.14, a: { p: [1.6, d.body.hoodYFront + 0.1, d.zFront + 4.6], t: [0.1, (d.body.bumperY + d.body.hoodYFront) / 2, d.zFront - 0.2] }, b: { p: [0.5, d.body.hoodYFront + 0.15, d.zFront + 4.2], t: [0.1, (d.body.bumperY + d.body.hoodYFront) / 2, d.zFront - 0.2] } }),
  wheel: (d) => ({ fov: 34, shift: 0.1, a: { p: [2.9, 0.42, d.axleF + 2.3], t: [d.track / 2, d.wheelR + 0.1, d.axleF - 0.5] }, b: { p: [3.0, 0.45, d.axleF + 1.6], t: [d.track / 2, d.wheelR + 0.15, d.axleF - 0.7] } }),
  crane: (d) => ({ fov: 48, a: { p: [5.5, 1.6, 6.5], t: [0, 0.7, 0] }, b: { p: [7.0, 5.0, 8.5], t: [0, 0.5, -0.5] } }),
  // On the move (the frame rides with the car)
  track: (d) => ({ fov: 40, moving: true, a: { p: [6.2, 1.0, 2.6], t: [0, 0.9, 1.2] }, b: { p: [6.2, 1.05, 0.6], t: [0, 0.9, 0.3] } }),
  chase: (d) => ({ fov: 44, moving: true, a: { p: [1.4, 2.6, d.zRear - 7.5], t: [0, 1.0, d.zFront + 9] }, b: { p: [1.0, 2.3, d.zRear - 6.6], t: [0, 1.0, d.zFront + 9] } }),
  driveby: () => ({ fov: 38, moving: true, driveby: true }),
};
// The film, in order; it loops. subject: index into the cast (0 = the Brazos), or "road" for the wide shot.
// Cast: 0 Brazos, 1 Sable (desert), 2 Ardent (pull-off), 3 Corvina (driving), 4 Ridgeback (driving)
const REEL = [
  { s: 0, shot: "front3q", dur: 13 },
  { s: 3, shot: "track", dur: 12 },
  { s: 1, shot: "front3q", dur: 12 },
  { s: 4, shot: "driveby", dur: 11 },
  { s: 0, shot: "rearLow", dur: 12 },
  { s: 2, shot: "side", dur: 12 },
  { s: "road", dur: 13 },
  { s: 3, shot: "chase", dur: 12 },
  { s: 0, shot: "grille", dur: 11 },
  { s: 4, shot: "track", dur: 12 },
  { s: 1, shot: "wheel", dur: 10 },
  { s: 3, shot: "driveby", dur: 11 },
  { s: 0, shot: "crane", dur: 14 },
];

const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);

export class MenuScene {
  // vehicles: Vehicles; camera; sky: Sky; onShot({ title, sub }) – the caption for the shot on screen
  constructor({ vehicles, camera, sky, onShot }) {
    this.vehicles = vehicles; this.camera = camera; this.sky = sky; this.onShot = onShot || (() => {});
    this.cast = []; this.clock = 0; this.shotT = 0; this.reelIndex = 0; this.fov = 45; this.focus = { x: 0, y: 0, z: 0 };
    this.lit = false; this.phase = "";
    // Full-screen black for the cuts, under the menu overlay (z-index 40) and over the game canvas
    this.cut = document.createElement("div");
    this.cut.className = "lh-menucut";
    Object.assign(this.cut.style, { position: "fixed", inset: "0", background: "#000", opacity: "1", pointerEvents: "none", zIndex: "39" });
    document.body.appendChild(this.cut);
  }

  // site: the journey's start site; starter: the Brazos parked there. Returns the points to load the world around.
  build(site, starter) {
    this.cast = [{ v: starter }];
    this.siteZ = site.z;
    const sideOfSite = Math.sign(site.x - roadX(site.z)) || 1;
    for (const c of CAST) {
      let x, z, yaw;
      if (c.park) {
        z = site.z + c.park.dz;
        const side = c.park.side === "far" ? -sideOfSite : sideOfSite;
        x = roadX(z) + side * c.park.off;
        yaw = roadYaw(z) + c.park.turn;
      } else { z = site.z - c.drive.dir * 120; x = laneX(z, c.drive.dir); yaw = roadYaw(z) + (c.drive.dir < 0 ? Math.PI : 0); }
      const v = this.vehicles.spawn({ id: "menu-" + c.type, type: c.type, pristine: true, paint: c.paint, wearLook: c.wear, x, z, yaw });
      v.transient = true;
      this.cast.push({ v, drive: c.drive ? { ...c.drive, z } : null });
    }
    this.clock = 0; this.reelIndex = 0; this.shotT = 0;
    this._setTime(GOLD0);
    this._startShot();
    // Load the world round every parked car and all along the stretch the drivers use
    const pts = this.cast.filter((c) => !c.drive).map(({ v }) => v.pos.clone());
    for (let dz = -RANGE; dz <= RANGE; dz += 110) pts.push(new THREE.Vector3(roadX(site.z + dz), 0, site.z + dz));
    return pts;
  }

  // Jump the film and the clock forward (testing, and the reduce-motion path never needs it)
  skip(seconds) { this.clock += seconds; }

  update(dt, reduceMotion = false) {
    if (!this.cast.length) return;
    this.clock += dt;
    // ── Light ──
    const c = this.clock;
    const tod = c < HOLD ? lerp(GOLD0, GOLD1, c / HOLD)
      : c < HOLD + DUSK ? lerp(GOLD1, NIGHT, smooth((c - HOLD) / DUSK))
        : NIGHT + Math.min(0.012, (c - HOLD - DUSK) / 20000);
    this._setTime(tod);
    const sunY = this.sky.sunDir ? this.sky.sunDir.y : 0.2;
    const lit = sunY < 0.035;
    if (lit !== this.lit) { this.lit = lit; for (const { v } of this.cast) v.lights = lit; }
    const phase = sunY > 0.05 ? "Golden hour" : sunY > -0.03 ? "Sunset" : sunY > -0.18 ? "Dusk" : "Night";
    if (phase !== this.phase) { this.phase = phase; this._caption(); }
    // ── Traffic: the drivers keep to their lane, looping round the stretch by the site ──
    for (const c of this.cast) if (c.drive) this._drive(c, c.drive.z + c.drive.dir * c.drive.speed * dt);
    // ── Film ──
    const shot = this.shot;
    this.shotT += dt;
    if (this.shotT >= shot.dur) { this.reelIndex = (this.reelIndex + 1) % REEL.length; this.shotT = 0; this._startShot(); }
    const s = this.shot, u = reduceMotion ? 0.5 : this.shotT / s.dur;
    const k = u * 0.75 + smooth(u) * 0.25;            // mostly steady dolly, eased at the ends
    if (s.driveby) {
      // A fixed camera at the roadside; the car comes towards it, passes and drives away, followed by the lens
      const v = this.subject;
      _p.copy(s.at);
      _t.set(v.pos.x, v.pos.y + 0.1, v.pos.z);
      _p.y = Math.max(_p.y, heightAt(_p.x, _p.z) + 0.9);
    } else {
      const A = s.a, B = s.b;
      _p.set(lerp(A.p[0], B.p[0], k), lerp(A.p[1], B.p[1], k), lerp(A.p[2], B.p[2], k));
      _t.set(lerp(A.t[0], B.t[0], k), lerp(A.t[1], B.t[1], k), lerp(A.t[2], B.t[2], k));
      if (s.frame) { s.frame(_p); s.frame(_t); }
    }
    _p.y = Math.max(_p.y, heightAt(_p.x, _p.z) + 0.22);
    // Aim a little left of the subject so it sits in the right part of the frame, clear of the menu
    if (s.shift) {
      _d.subVectors(_t, _p); const dist = _d.length();
      _r.crossVectors(_d, Y).normalize();
      _t.addScaledVector(_r, -dist * s.shift);
      _t.y -= dist * 0.07;                              // and a touch high, clear of the cards along the bottom
    }
    const cam = this.camera;
    cam.position.copy(_p);
    cam.up.set(0, 1, 0);
    cam.quaternion.setFromRotationMatrix(_m.lookAt(_p, _t, cam.up));
    this.fov = s.fov;
    // Dip to black at the cuts (and up from black at the very start)
    const first = this.clock < 1.4 ? 1 - smooth(this.clock / 1.4) : 0;
    const edge = Math.min(this.shotT, s.dur - this.shotT);
    this.cut.style.opacity = String(Math.max(first, reduceMotion ? 0 : 1 - smooth(edge / CUT)));
    this.cut.style.display = "";
    this.sky.update(0, cam, this.focus);
  }

  dispose() {
    this.cut.remove();
    this.cast = [];
  }

  get shot() { return this._shot; }

  _setTime(t) { this.sky.time = t; }

  _startShot() {
    const r = REEL[this.reelIndex];
    if (r.s === "road") { this._shot = this._roadShot(r.dur); this._caption(null); return; }
    const who = this.cast[Math.min(r.s, this.cast.length - 1)], v = who.v, d = v.def, comH = d.comH;
    const spec = SHOTS[r.shot](d);
    // A driving shot starts with its car back up the road, so it crosses the stretch by the site while we watch
    if (who.drive) this._drive(who, this.siteZ - who.drive.dir * (spec.driveby ? 70 : 120));
    if (spec.driveby) {
      // The car reaches the camera about 40 % of the way into the shot, then drives away from it
      const dir = who.drive ? who.drive.dir : 1, zc = v.pos.z + dir * (who.drive ? who.drive.speed : 15) * r.dur * 0.4, out = laneX(zc, dir) - roadX(zc);
      const x = roadX(zc) + Math.sign(out || -dir) * (ROAD_HALF + 1.6);
      this._shot = { ...spec, dur: r.dur, at: new THREE.Vector3(x, heightAt(x, zc) + 1.1, zc) };
      this.focus = { x, y: this._shot.at.y, z: zc };
      this.subject = v;
      this._caption();
      return;
    }
    // Parked subjects: travel only part of the path – a slower, calmer move
    if (!spec.moving) for (const key of ["p", "t"]) spec.b[key] = spec.a[key].map((a, i) => lerp(a, spec.b[key][i], EASE));
    // Put the camera on the subject's open side: the side facing the road centre
    const lx = this._localX(v, roadX(v.pos.z), v.pos.z), side = lx >= 0 ? 1 : -1;
    const frame = (p) => { v.localToWorld(p.x * side, p.y - comH, p.z, p); return p; };
    this._shot = { shift: 0.2, ...spec, dur: r.dur, frame };
    this.focus = { x: v.pos.x, y: v.pos.y, z: v.pos.z };
    this.subject = v;
    this._caption();
  }

  // Wide shot back down the highway past the cars on the shoulder, low over the asphalt, the sun raking across them
  _roadShot(dur) {
    const cars = this.cast.slice(1).filter((c) => !c.drive).map(({ v }) => v.pos);
    const zFar = Math.max(...cars.map((p) => p.z)) + 22, zNear = Math.min(...cars.map((p) => p.z));
    const x0 = roadX(zFar), g = heightAt(x0, zFar), zt = zNear - 10;
    this.focus = { x: roadX((zFar + zNear) / 2), y: g, z: (zFar + zNear) / 2 };
    this.subject = null;
    return { fov: 46, dur, a: { p: [x0 - 1.2, g + 1.1, zFar], t: [roadX(zt) + 1.5, g + 0.6, zt] }, b: { p: [x0 - 0.8, g + 2.6, zFar - 6], t: [roadX(zt) + 1.5, g + 0.4, zt] } };
  }

  // Put a driver at distance z along the road in its lane, wrapping round the stretch by the site; wheels turn
  _drive(c, z) {
    const { dir, speed } = c.drive;
    if (dir > 0 && z > this.siteZ + RANGE) z = this.siteZ - RANGE;
    if (dir < 0 && z < this.siteZ - RANGE) z = this.siteZ + RANGE;
    const v = c.v, step = Math.abs(z - c.drive.z);
    c.drive.z = z;
    v.place(laneX(z, dir), z, roadYaw(z) + (dir < 0 ? Math.PI : 0));
    v.speed = speed;
    if (step < 30) for (const w of v.wheels) w.spin += step / v.def.wheelR;
  }

  _localX(v, x, z) {
    _q.copy(v.quat).invert();
    return _t.set(x - v.pos.x, 0, z - v.pos.z).applyQuaternion(_q).x;
  }

  _caption() {
    const v = this.subject;
    if (!v) { this.onShot({ title: "The open road", sub: this.phase }); return; }
    const d = v.def, paint = paintName(v.paint);
    this.onShot({ title: d.name, sub: [d.year, paint, this.phase].filter(Boolean).join(" · ") });
  }
}
