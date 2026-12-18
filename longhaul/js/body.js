// Long Haul – a player's body, at the wheel or on foot. Used for the local player (seen in chase view, photos and as a
// headless driver from the cab) and for convoy members (js/convoy.js), so nobody drives an empty truck.
// With { cal: true } (free roam and convoys) the player is Cal, the detailed character from The Way Back
// (js/people, P01_CAST.CAL): built once the people assets have loaded, until then (and while crawling or thrown from a
// crash, which only the simple model can do) the simple person model stands in (js/npc/model.js).
// A held item (convoy members: what they carry) hangs where the player holds it, and Cal reaches for it.
import * as THREE from "three";
import { buildPerson, pose, animate, animateFace } from "./npc/model.js";
import { cycleLength } from "./npc/pose.js";
import { hashStr } from "./world/terrain.js";
import { peopleReady } from "./people/assets.js";
import { Actor } from "./people/actor.js";
import { P01_CAST } from "./people/cast/p01.js";
import { buildMesh, ITEMS } from "./items.js";

// Seated with both hands on the wheel, turning it with the steering
function drivePose(rig, steer) {
  pose(rig, "sit", 0, false, "walker");
  const s = Math.max(-1, Math.min(1, steer / 0.6));
  rig.arms[0].rotation.x = -1.12 - s * 0.22; rig.arms[1].rotation.x = -1.12 + s * 0.22;
  rig.arms[0].rotation.z = 0.32; rig.arms[1].rotation.z = -0.32;
}

const WAIST = 0.95, _waist = new THREE.Vector3(), _hand = new THREE.Vector3();

export class Body {
  // root: the world root; name: picks the look, so a player looks the same on every screen
  constructor(root, name, { cal = false } = {}) {
    this.root = root;
    this.rig = buildPerson(hashStr(String(name || "driver")) || 1, "walker", { age: 30 });
    this.mesh = this.rig.mesh;
    this.mesh.name = "body:" + name;
    this.phase = 0;
    this.wantCal = cal; this.cal = null; this.calSeed = (hashStr(String(name || "driver")) % 997) + 3;
    this.calState = null;          // what Cal does this frame (set by update), or null: the simple model shows
    this.hold = null;              // { key, mesh } the item in the hands
    root.add(this.mesh);
  }
  // Cal, once the people assets are in (main.js starts loading them for free roam)
  ensureCal() {
    if (!this.wantCal || this.cal || !peopleReady()) return this.cal;
    try { this.cal = new Actor(P01_CAST.CAL, this.calSeed, this.root); }
    catch (e) { this.wantCal = false; console.error(e); }
    return this.cal;
  }
  // item: an item object or null; o: [x, y, z] in the body's frame (x left, z forward); q: [x, y, z, w] likewise
  setHold(item, o, q) {
    const key = item && ITEMS[item.type] ? item.type + ":" + (item.qty ?? "") + ":" + (item.cond ?? "") : "";
    if ((this.hold?.key || "") !== key) {
      if (this.hold) { this.hold.mesh.removeFromParent(); this.hold.mesh.traverse((c) => c.geometry?.dispose()); }
      this.hold = null;
      if (key) { const mesh = buildMesh(item); mesh.traverse((c) => { if (c.isMesh) c.castShadow = true; }); this.hold = { key, mesh }; this.mesh.add(mesh); }
    }
    if (this.hold) {
      this.hold.mesh.position.fromArray(o || [0, 1.2, 0.45]);
      if (q) this.hold.mesh.quaternion.fromArray(q); else this.hold.mesh.quaternion.identity();
    }
  }
  // s: { vehicle?, seat?, chair?, pos?, yaw?, speed?, steer?, crawl?, thrown? } – in a vehicle seat, on a chair
  // (chair = { x, y, z, yaw, act, turn }: the hip point, as for people, see Npc.sitOn), standing/walking (or
  // crawling) at pos, or thrown from a crash: thrown = { spin, settled } with pos the body's middle
  update(dt, s) {
    this.faceT = (this.faceT || 0) + dt;
    animateFace(this.rig, this.faceT, false);
    const v = s.vehicle;
    this.calState = null;
    if (s.hold !== undefined || v || s.thrown) this.setHold(v || s.thrown ? null : s.hold?.item, s.hold?.o, s.hold?.q);
    if (s.thrown) {
      if (this.mesh.parent !== this.root) this.root.add(this.mesh);
      const t = s.thrown;
      if (t.settled) {
        // Lying still, face down, arms and legs where they fell
        pose(this.rig, "down", 0, false, "walker");
        this.mesh.rotation.set(0, s.yaw || 0, 0);
        this.mesh.position.set(s.pos.x, s.pos.y - 0.16, s.pos.z);
        this.rig.arms[0].rotation.set(-2.2, 0, -0.5); this.rig.arms[1].rotation.set(-2.9, 0, 0.35);
        this.rig.legs[0].rotation.x = 0.15; this.rig.legs[1].rotation.x = -0.25; this.rig.knees[1].rotation.x = 0.6;
        return;
      }
      // Head over heels about the waist, limbs flung out
      pose(this.rig, "idle", 0, false, "walker");
      this.rig.arms[0].rotation.set(-1.1, 0, -1.3); this.rig.arms[1].rotation.set(-1.6, 0, 1.2);
      this.rig.legs[0].rotation.x = 0.5; this.rig.legs[1].rotation.x = -0.4; this.rig.knees[0].rotation.x = 0.7;
      this.mesh.rotation.set(t.spin, s.yaw || 0, 0, "YXZ");
      _waist.set(0, WAIST, 0).applyEuler(this.mesh.rotation);
      this.mesh.position.set(s.pos.x - _waist.x, s.pos.y - _waist.y, s.pos.z - _waist.z);
      return;
    }
    this.mesh.rotation.order = "XYZ";
    if (v) {
      const seat = v.def.seats[s.seat] ? s.seat : "driver";
      if (this.mesh.parent !== v.mesh) v.mesh.add(this.mesh);
      this.mesh.position.fromArray(v.def.seats[seat].pos);
      this.mesh.rotation.set(0, 0, 0);
      if (seat === "driver") drivePose(this.rig, s.steer ?? v.steer ?? 0);
      else pose(this.rig, "sit", 0, false, "walker");
      this.calState = { mode: seat === "driver" ? "drive" : "sit", seat: true };
    } else if (s.chair) {
      const c = s.chair;
      if (this.mesh.parent !== this.root) this.root.add(this.mesh);
      this.mesh.position.set(c.x, c.y, c.z);
      this.mesh.rotation.set(0, c.yaw || 0, 0);
      animate(this.rig, { dt, mode: "sit", chair: true, recline: 0.05, act: c.act, turn: c.turn, talk: !!c.talk });
      this.calState = { mode: "sit", seat: true, talk: !!c.talk };
    } else {
      if (this.mesh.parent !== this.root) this.root.add(this.mesh);
      const speed = s.speed || 0, moving = speed > (s.crawl ? 0.15 : 0.3);
      // the gait is tied to the ground covered (crawling keeps its own beat)
      if (moving) this.phase += s.crawl ? dt * 4 : 2 * Math.PI * speed * dt / cycleLength(speed);
      this.mesh.position.copy(s.pos);
      this.mesh.rotation.set(0, s.yaw || 0, 0);
      if (s.crawl) pose(this.rig, "down", this.phase, moving, "walker");
      else animate(this.rig, { dt, mode: "stand", speed: moving ? speed : 0, phase: this.phase, health: s.health ?? 100 });
      if (s.crawl) for (let i = 0; i < 2; i++) {             // dragging along on the forearms
        const a = moving ? Math.sin(this.phase + i * Math.PI) : 0;
        this.rig.arms[i].rotation.x = -2.6 + a * 0.45;
      }
      else if (this.hold) { this.rig.arms[0].rotation.x = -1.0; this.rig.arms[1].rotation.x = -0.9; }   // carrying it in front
      if (!s.crawl) this.calState = { mode: "stand", speed: moving ? speed : 0 };
    }
    // Cal does the same thing, reaching for whatever is in the hands
    if (this.calState && this.ensureCal()) {
      let pointAt = null;
      if (this.hold && this.calState.mode === "stand") {
        this.mesh.updateMatrixWorld(true);
        pointAt = this.root.worldToLocal(this.hold.mesh.getWorldPosition(_hand));
      }
      this.cal.update(dt, { ...this.calState, pointAt });
    }
  }
  // full | headless (the camera sits in the head) | hidden. actor: a character to show instead of the simple model
  // (The Way Back's own Cal); left out, this body's Cal when it has one and can do what the body is doing
  show(mode, actor) {
    if (actor === undefined) actor = this.calState && this.cal ? this.cal : null;
    if (this.actor !== actor) {
      this.actor?.group.removeFromParent();
      this.actor = actor;
      if (actor) this.mesh.add(actor.group);
    }
    this.mesh.visible = mode !== "hidden";
    this.rig.body.visible = !actor;
    this.rig.head.visible = mode === "full";
    // Cal's head (hair and face ride on the head bone) folds away while the camera sits in it
    const head = actor?.person?.bones?.Head;
    if (head) head.scale.setScalar(mode === "full" ? 1 : 0.001);
  }
  dispose() {
    this.setHold(null);
    if (this.cal) { if (this.actor === this.cal) this.actor = null; this.cal.dispose(); this.cal = null; }
    this.mesh.parent?.remove(this.mesh);
  }
}
