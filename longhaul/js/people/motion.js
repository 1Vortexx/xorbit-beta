// Long Haul – people: the animation brain. Clips from the CC0 libraries are blended by state and speed (idle → walk →
// jog → sprint with phases kept in step and playback matched to ground speed), then the person is laid over them:
// posture (Cal's rounded shoulders, Voss's rod-straight back), age, a head that looks at things, and personal
// gestures done with two-bone arm IK (touching a headset, rubbing a scar, hands behind the back).
import * as THREE from "three";
import { CLIPS, MANNEQUIN_PELVIS } from "./assets.js";
import { fixPelvis } from "./build.js";

const STRIDE = new Map();      // clip → ground speed (m/s) for a body with 1 m legs, measured once
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4();

// Per clip, measured once on a reference body: ground speed (per metre of leg) from the planted foot's travel, and how
// far the lowest sole sits off the ground (per metre of leg) so every clip can be pinned to the floor.
const GROUND = new Map();
function soleY(p) {     // lowest heel or toe relative to the ground at this actor
  let lo = 1e9;
  for (const s of ["l", "r"]) {
    p.bones["foot_" + s].getWorldPosition(v1); lo = Math.min(lo, v1.y - p.ankleH);
    p.bones["ball_" + s].getWorldPosition(v1); lo = Math.min(lo, v1.y - p.ballH);
  }
  return lo - p.group.matrixWorld.elements[13];
}
function measure(p, name) {
  if (STRIDE.has(name)) return STRIDE.get(name);
  const clip = CLIPS.get(name); if (!clip) return 1;
  const mixer = new THREE.AnimationMixer(p.group), act = mixer.clipAction(clip); act.play();
  let lo = 1e9, hi = -1e9, ground = 1e9;
  for (let i = 0; i <= 30; i++) {
    mixer.setTime((i / 30) * clip.duration); fixPelvis(p); p.group.updateMatrixWorld(true);
    p.bones.foot_l.getWorldPosition(v1); p.bones.pelvis.getWorldPosition(v2);
    const z = v1.z - v2.z; lo = Math.min(lo, z); hi = Math.max(hi, z);
    ground = Math.min(ground, soleY(p));
  }
  act.stop(); mixer.uncacheRoot(p.group);
  const leg = p.legLength || 0.9;
  STRIDE.set(name, (2 * (hi - lo) / clip.duration) / leg);
  GROUND.set(name, ground / leg);
  return STRIDE.get(name);
}
const measureStride = measure;

// Build a balanced, arms-down idle from this body's bind pose. Keeping it in the
// mixer gives it the same transitions into walking, seated poses and gestures.
function relaxedStand(p, { back = 0.11, chin = 0.06 } = {}) {
  // Rotations are composed down the real hierarchy, so straightening the spine carries the shoulders and arms with it.
  const local = {};
  const bindRot = name => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(p.bindWorld[name]));
  const worldRot = name => {
    const parent = p.bones[name].parent?.name;
    if (!parent || !p.bones[parent]) return bindRot(name);
    return worldRot(parent).multiply(local[name] || p.restQuat[name]);
  };
  const setWorld = (name, q) => { local[name] = worldRot(p.bones[name].parent.name).invert().multiply(q); };
  const tilt = (name, angle) => setWorld(name, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle).multiply(worldRot(name)));
  const fingers = new Map(CLIPS.get("Idle_Loop")?.tracks
    .filter(track => /^(index|middle|ring|pinky|thumb)_0[123]_[lr]\.quaternion$/.test(track.name))
    .map(track => [track.name.split(".")[0], track.createInterpolant().evaluate(.8).slice()]));
  // the base rig stands with its lower back tipped ~14° forward of the pelvis: bring the chest back over the hips,
  // then level the head so the eyes stay on the horizon instead of tipping up
  if (p.bones.spine_01) tilt("spine_01", -back);
  if (p.bones.Head) tilt("Head", back + chin);
  if (p.bones.neck_01) tilt("neck_01", -chin);
  const lower = (name, child, target) => {
    const now = worldRot(name);
    const from = new THREE.Vector3().setFromMatrixPosition(p.bindWorld[child])
      .sub(new THREE.Vector3().setFromMatrixPosition(p.bindWorld[name])).normalize()
      .applyQuaternion(now.clone().multiply(bindRot(name).invert()));
    setWorld(name, new THREE.Quaternion().setFromUnitVectors(from, target.normalize()).multiply(now));
  };
  for (const [side, sign] of [["l", 1], ["r", -1]]) {
    lower("upperarm_" + side, "lowerarm_" + side, new THREE.Vector3(sign * .095, -1, -.027));
    lower("lowerarm_" + side, "hand_" + side, new THREE.Vector3(sign * .02, -1, .17));
  }
  const times = [0, 1];
  const tracks = Object.entries(p.restQuat).map(([name, rest]) => {
    const curl = fingers.get(name);
    const q = (curl ? rest.clone().slerp(new THREE.Quaternion().fromArray(curl), .44) : local[name] || rest).toArray();
    return new THREE.QuaternionKeyframeTrack(name + ".quaternion", times, [...q, ...q]);
  });
  const hip = (MANNEQUIN_PELVIS || p.hipProxy.position).toArray();
  tracks.push(new THREE.VectorKeyframeTrack("hipProxy.position", times, [...hip, ...hip]));
  return new THREE.AnimationClip("Relaxed_Standing", 1, tracks);
}

// A library clip sat up straighter: the lower back turned back about the body's side-to-side axis and the neck drawn
// back over the shoulders, with the head counter-turned so the eyes keep their level.
function uprightClip(p, name, { back = 0.12, neck = 0.2 } = {}) {
  const clip = CLIPS.get(name); if (!clip) return null;
  const bindRot = n => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(p.bindWorld[n]));
  const around = (parent, angle) => { const w = bindRot(parent); return w.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle)).multiply(w); };
  const fix = { "spine_01.quaternion": around("pelvis", -back), "neck_01.quaternion": around("spine_03", -neck), "Head.quaternion": around("neck_01", back + neck) };
  const out = clip.clone(); out.name = name + "_Upright";
  const q = new THREE.Quaternion();
  for (const t of out.tracks) {
    const c = fix[t.name]; if (!c) continue;
    for (let i = 0; i < t.times.length; i++) { q.fromArray(t.values, i * 4).premultiply(c).toArray(t.values, i * 4); }
  }
  return out;
}

// Conversation on top of the relaxed stand. The library's talking loop steps forward, juts the head and holds both
// hands out at chest height, which reads as confrontation. Keep its rhythm in the arms, at a fraction of the size,
// and leave the legs, hips and most of the spine standing quietly.
const TALK_SHARE = [[/^(index|middle|ring|pinky|thumb)_/, .4], [/^hand_/, .42], [/^lowerarm_/, .42], [/^upperarm_/, .34],
  [/^clavicle_/, .25], [/^spine_0[123]$/, .1], [/^neck_01$/, .12], [/^Head$/, .18]];
function relaxedTalk(p, base, clipName = "Idle_Talking_Loop") {
  const talk = typeof clipName === "string" ? CLIPS.get(clipName) : clipName; if (!talk || !base) return null;
  const baseQ = new Map(base.tracks.filter(t => t.name.endsWith(".quaternion")).map(t => [t.name, new THREE.Quaternion().fromArray(t.values, 0)]));
  const tracks = [];
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  for (const t of talk.tracks) {
    if (!t.name.endsWith(".quaternion")) continue;
    const bone = t.name.split(".")[0], share = TALK_SHARE.find(([re]) => re.test(bone))?.[1] ?? 0, rest = baseQ.get(t.name);
    if (!share || !rest) continue;
    const out = new Float32Array(t.values.length);
    for (let i = 0; i < t.times.length; i++) {
      qb.fromArray(t.values, i * 4); qa.copy(rest);
      if (qa.dot(qb) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w);
      qa.slerp(qb, share).toArray(out, i * 4);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(t.name, Array.from(t.times), Array.from(out)));
  }
  const have = new Set(tracks.map(t => t.name));
  for (const t of base.tracks) if (!have.has(t.name)) tracks.push(t.clone());
  return new THREE.AnimationClip("Relaxed_Talking", talk.duration, tracks);
}

function twoBoneIK(upper, lower, hand, target, pole, w) {
  // world positions
  const a = upper.getWorldPosition(new THREE.Vector3()), b = lower.getWorldPosition(new THREE.Vector3()), c = hand.getWorldPosition(new THREE.Vector3());
  const la = a.distanceTo(b), lb = b.distanceTo(c), t = target.clone();
  const dist = Math.min(la + lb - 1e-4, Math.max(Math.abs(la - lb) + 1e-4, a.distanceTo(t)));
  const dir = t.sub(a).normalize();
  // elbow position on the plane of the pole
  const cosA = (la * la + dist * dist - lb * lb) / (2 * la * dist), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const pl = pole.clone().sub(a); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
  const elbow = a.clone().addScaledVector(dir, cosA * la).addScaledVector(pl, sinA * la);
  const wrist = a.clone().addScaledVector(dir, dist);
  aim(upper, b, elbow, w);
  lower.updateMatrixWorld(true); hand.updateMatrixWorld(true);
  aim(lower, hand.getWorldPosition(new THREE.Vector3()), wrist, w);
}
// rotate bone so that its child (currently at childPos) points toward goal, blended by w
function aim(bone, childPos, goal, w) {
  bone.updateMatrixWorld(true);
  const o = bone.getWorldPosition(v1), from = v2.copy(childPos).sub(o).normalize(), to = v3.copy(goal).sub(o).normalize();
  q1.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(q2); q1.multiply(q2);                       // desired world rotation
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  q1.premultiply(parentQ);
  bone.quaternion.slerp(q1, w);
  bone.updateMatrixWorld(true);
}

// Gestures: arm IK targets in the person's head or body space over a short timeline
// side: "l"|"r"|"both". at(t) → { target (local to anchor), anchor: bone name } ; dur seconds
const GESTURES = {
  touchEar: { side: "r", dur: 1.6, anchor: "Head", at: (u) => [-0.1, -0.03, 0.0 + 0.005 * Math.sin(u * 20)], hand: [0.2, 1, 0.1] },   // TayJ's headset
  rubScar: { side: "l", dur: 2.4, anchor: "pelvis", at: (u) => [0.09 + 0.012 * Math.sin(u * 14), 0.12 + 0.01 * Math.cos(u * 14), 0.17], hand: [-1, -0.2, 0.3] },  // Cal
  pushGlasses: { side: "r", dur: 1.0, anchor: "Head", at: () => [0.0, 0.03, 0.12] },
  pencilEar: { side: "r", dur: 1.4, anchor: "Head", at: (u) => [-0.08, 0.06, 0.02] },
  checkWatch: { side: "l", dur: 1.4, anchor: "spine_03", at: () => [0.05, -0.02, 0.28] },
  handsBehind: { side: "both", dur: 0, anchor: "pelvis", at: () => [0.05, 0.06, -0.2], hand: [-1, -0.3, -0.2] },        // Voss
  handsOnHips: { side: "both", dur: 0, anchor: "pelvis", at: () => [0.21, 0.12, 0.0], hand: [-0.4, -0.6, 0.6] },       // Tay
  pockets: { side: "both", dur: 0, anchor: "pelvis", at: () => [0.165, -0.05, 0.1], hand: [0.15, -1, 0.35] },            // Cal
  ribs: { side: "r", dur: 0, anchor: "spine_02", at: () => [0.11, 0.02, 0.1] },
  relaxed: { side: "both", dur: 0, anchor: "pelvis", at: () => [0.215, -0.1, 0.03], hand: [0.05, -1, 0.15], k: 0.75 },                                      // Grevyn's left ribs (held with the right hand)
};

export class Motion {
  // style: { posture: { slouch, shoulders, headFwd, chest }, walkClip, idleClip, talkClip, quirks: [{ gesture, every }], hold }
  constructor(p, style = {}) {
    this.p = p; this.style = style;
    p.group.updateMatrixWorld(true);
    p.legLength = p.bones.pelvis.getWorldPosition(new THREE.Vector3()).y;
    p.ankleH = p.bones.foot_l.getWorldPosition(new THREE.Vector3()).y;      // ankle bone above the sole in the bind pose
    p.ballH = p.bones.ball_l.getWorldPosition(new THREE.Vector3()).y;
    this.rootRest = p.bones.root.position.clone(); this.rootRestQ = p.bones.root.quaternion.clone();
    for (const n of ["Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Idle_Loop", "Idle_Talking_Loop", "Sitting_Idle_Loop", "Sitting_Talking_Loop", "Driving_Loop", "Crouch_Idle_Loop", "Idle_FoldArms_Loop", "Idle_Rail_Loop", "Idle_TalkingPhone_Loop"]) measure(p, n);
    this.mixer = new THREE.AnimationMixer(p.group);
    const relaxed = style.relaxedStand ? relaxedStand(p, style.posture?.upright) : null;
    const st0 = { upright: style.posture?.sitUpright }, sitBase = style.relaxedStand ? uprightClip(p, "Sitting_Idle_Loop", st0.upright) : null;
    const A = (clip) => { const c = typeof clip === "string" ? CLIPS.get(clip) : clip; if (!c) return null; const a = this.mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play(); return a; };
    this.loc = [
      { name: "idle", a: A(relaxed || style.idleClip || "Idle_Loop"), v: 0 },
      // real-world speeds for each gait, scaled by leg length (a 0.95 m leg walks 1.4 m/s, jogs 3.1, sprints 5.8)
      { name: "walk", a: A(style.walkClip || "Walk_Loop"), v: (style.walkSpeed ?? 1.4) * p.legLength / 0.95 },
      { name: "jog", a: A("Jog_Fwd_Loop"), v: 3.1 * p.legLength / 0.95 },
      { name: "sprint", a: A("Sprint_Loop"), v: 5.8 * p.legLength / 0.95 },
    ];
    this.extra = { talk: A(style.talkClip || (relaxed && relaxedTalk(p, relaxed)) || "Idle_Talking_Loop"), sit: A(sitBase || "Sitting_Idle_Loop"), sitTalk: A((sitBase && relaxedTalk(p, sitBase, uprightClip(p, "Sitting_Talking_Loop", st0.upright))) || "Sitting_Talking_Loop"), drive: A("Driving_Loop"),
      crouch: A("Crouch_Idle_Loop"), folded: A("Idle_FoldArms_Loop"), lean: A("Idle_Rail_Loop"), phone: A("Idle_TalkingPhone_Loop"), carry: A("Walk_Carry_Loop") };
    this.clipPose = p.skeleton.bones.map(bone => ({ bone, rotation: bone.quaternion.clone() }));
    this.w = {}; this.phase = 0; this.speed = 0; this.breath = 0;
    this.gesture = null; this.hold = style.hold || "relaxed"; this.holdW = 0;
    // finger bones' bind rotations (a relaxed open hand), to ease clenched clip hands toward
    this.fingerRest = Object.values(p.bones).filter((b) => /^(index|middle|ring|pinky|thumb)_0[123]_/.test(b.name)).map((b) => [b, p.restQuat[b.name]]);
    this.look = new THREE.Euler(); this.lookW = 0;
    this.pointW = 0; this.pointTarget = new THREE.Vector3();
    let s = (style.seed ?? 5) >>> 0; this.R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.quirkT = 3 + this.R() * 4;
    // idle life: what they do standing about, how tired they are, whether they're leaning on something
    this.idle = { t: 0, state: "base", next: 2 + this.R() * 3, fatigue: style.fatigue ?? 0, shift: 0, shiftTarget: 0, fold: 0, lean: 0, leanTarget: 0, glance: 0, glanceT: 0, glanceYaw: 0 };
  }
  // Idle scheduler: picks the next thing to do from the person's habits, biased by fatigue; with a wall to hand and
  // enough fatigue they go and lean on it. s.wall = { side: "left" | "right" | "back" }
  idleBrain(dt, s, idle) {
    const I = this.idle, st = this.style.idle || {}, R = this.R;
    if (!idle) { I.fatigue = Math.max(0, I.fatigue - dt / 25); I.t = 0; I.state = "base"; I.next = 1.5 + R() * 2; I.shiftTarget = 0; I.leanTarget = 0; I.foldTarget = 0; this.hold = this.style.hold || "relaxed"; }
    else {
      I.fatigue = Math.min(1, I.fatigue + dt / (st.stamina ?? 45));
      I.t += dt;
      if (I.t >= I.next) {
        const prefs = { shift: 1.4, fold: 0.8, pockets: 0.8, hips: 0.4, glance: 1.0, base: 0.7, ...(st.prefs || {}) };
        const tired = I.fatigue;
        if (s.wall && tired > 0.3 && I.state !== "lean" && R() < 0.35 + tired * 0.5) { I.state = "lean"; I.next = 14 + R() * 20; }
        else {
          const opts = Object.entries(prefs).map(([k, v]) => [k, v * (k === "shift" || k === "fold" ? 1 + tired * 1.5 : 1) * (k === I.state ? 0.3 : 1)]);
          let r = R() * opts.reduce((a, [, v]) => a + v, 0); let pick = "base";
          for (const [k, v] of opts) { if ((r -= v) <= 0) { pick = k; break; } }
          I.state = pick; I.next = (pick === "glance" ? 1.8 : 5 + R() * 6) * (1 + tired * 0.6);
        }
        I.t = 0;
        I.shiftTarget = I.state === "shift" || I.state === "pockets" || I.state === "fold" || (I.state === "base" && tired > 0.5) ? (R() < 0.5 ? -1 : 1) * (0.6 + 0.4 * tired) : 0;
        I.foldTarget = I.state === "fold" || (I.state === "lean" && R() < 0.6) ? 1 : 0;
        I.leanTarget = I.state === "lean" ? 1 : 0;
        if (I.state === "lean") I.leanSide = s.wall?.side || "left";
        const want = I.state === "pockets" ? "pockets" : I.state === "hips" ? "handsOnHips" : I.state === "lean" && !I.foldTarget ? (st.leanHold || "pockets") : (this.style.hold || "relaxed");
        if (want !== this.hold) { this.hold = want; this.holdW = 0; }
        if (I.state === "glance") { I.glanceYaw = (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.5); I.glanceT = 1.6; }
      }
    }
    if (I.state === "lean" && !s.wall) { I.leanTarget = 0; I.next = 0; }
    const k = 1 - Math.exp(-2.2 * dt);
    I.shift += (I.shiftTarget - I.shift) * k; I.lean += (I.leanTarget - I.lean) * (1 - Math.exp(-1.6 * dt)); I.fold += ((I.foldTarget || 0) - I.fold) * k;
    I.glanceT = Math.max(0, I.glanceT - dt); I.glance += ((I.glanceT > 0 ? I.glanceYaw : 0) - I.glance) * (1 - Math.exp(-4 * dt));
  }
  // force an idle behaviour (dev, cutscenes): "lean" | "shift" | "fold" | "pockets" | "hips" | "base"
  setIdle(state, opts = {}) {
    const I = this.idle; I.state = state; I.t = 0; I.next = opts.hold ?? 30;
    I.shiftTarget = state === "shift" || state === "pockets" ? (opts.side ?? 1) : 0;
    I.foldTarget = state === "fold" || (state === "lean" && opts.fold) ? 1 : 0;
    I.leanTarget = state === "lean" ? 1 : 0; I.leanSide = opts.wall || "left";
    const want = state === "pockets" || (state === "lean" && !opts.fold) ? "pockets" : state === "hips" ? "handsOnHips" : this.style.hold || "relaxed";
    if (want !== this.hold) { this.hold = want; this.holdW = 0; }
    if (opts.fatigue !== undefined) I.fatigue = opts.fatigue;
  }
  leanAngle() { return this.style.idle?.leanAngle ?? 0.16; }
  // how far from the wall (horizontally, from between the feet) to stand so the shoulder (or back) meets it
  leanDistance(side = "left") {
    const p = this.p, sh = p.group.worldToLocal(p.bones.upperarm_l.getWorldPosition(new THREE.Vector3()));
    const a = this.leanAngle(), bulk = (p.armBulk || 0.01) + 0.035;
    if (side === "back") { const back = 0.13 + bulk; return sh.y * Math.sin(a) + back; }
    return sh.y * Math.sin(a) + (Math.abs(sh.x) + bulk) * Math.cos(a);
  }
  play(name, opts = {}) {             // one-shot clip (Yes, Interact, PickUp_Table, Hit_Chest...)
    const c = CLIPS.get(name); if (!c) return;
    const a = this.mixer.clipAction(c); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false;
    a.setEffectiveWeight(opts.weight ?? 1); a.fadeIn(0.2); a.play();
    this.oneShot = a; this.oneShotEnd = c.duration - 0.25;
  }
  gestureStart(name) { if (GESTURES[name]) this.gesture = { g: GESTURES[name], t: 0, name }; }
  // s: { speed (m/s), mode: "stand"|"sit"|"drive"|"crouch"|"lean"|"fold", talk (0..1), lookAt (world Vector3), dt }
  update(dt, s = {}) {
    const p = this.p, st = this.style;
    const mode = s.mode || "stand", speed = mode === "stand" ? Math.max(0, s.speed || 0) : 0;
    this.speed += (speed - this.speed) * (1 - Math.exp(-8 * dt));
    // locomotion weights: piecewise between neighbouring speeds
    const L = this.loc, v = this.speed, w = L.map(() => 0);
    if (v <= 0.05) w[0] = 1;
    else {
      let i = 0; while (i < L.length - 2 && v > L[i + 1].v) i++;
      const t = Math.min(1, (v - L[i].v) / (L[i + 1].v - L[i].v)); w[i] = 1 - t; w[i + 1] = t;
    }
    // modes take over the whole body
    const modeW = { sit: mode === "sit" ? 1 : 0, drive: mode === "drive" ? 1 : 0, crouch: mode === "crouch" ? 1 : 0, lean: mode === "lean" ? 1 : 0, folded: mode === "fold" ? 1 : 0 };
    const talk = (s.talk || 0) > 0.05 ? 1 : 0;
    const isIdle = mode === "stand" && speed < 0.1 && !talk && !this.gesture;
    this.idleBrain(dt, s, isIdle);
    const I = this.idle, foldI = I.fold * (mode === "stand" ? 1 : 0);
    const k = 1 - Math.exp(-6 * dt), sm = (key, target) => (this.w[key] = (this.w[key] ?? 0) + (target - (this.w[key] ?? 0)) * k);
    const free = 1 - Math.min(1, modeW.sit + modeW.drive + modeW.crouch + modeW.lean + modeW.folded);
    // phase-locked cycles: one normalised phase drives walk/jog/sprint
    let native = 0, wsum = 0;
    for (let i = 1; i < L.length; i++) { native += w[i] * L[i].v / L[i].a.getClip().duration; wsum += w[i]; }
    const rate = wsum > 0 ? (v / Math.max(0.1, native / wsum * 1)) : 0;
    if (wsum > 0) this.phase = (this.phase + dt * (v / Math.max(0.2, (L[1].v * w[1] + L[2].v * w[2] + L[3].v * w[3]) / wsum))) % 1;
    for (let i = 0; i < L.length; i++) {
      const a = L[i].a; if (!a) continue;
      const target = w[i] * free * (i === 0 ? (1 - talk * 0.85) * (1 - foldI) : 1);
      a.setEffectiveWeight(sm("loc" + i, target));
      if (i > 0) { a.timeScale = 0; a.time = this.phase * a.getClip().duration; }
    }
    const X = this.extra;
    X.talk?.setEffectiveWeight(sm("talk", w[0] * free * talk * 0.85));
    X.sit?.setEffectiveWeight(sm("sit", modeW.sit * (1 - talk * 0.8)));
    X.sitTalk?.setEffectiveWeight(sm("sitTalk", modeW.sit * talk * 0.8));
    X.drive?.setEffectiveWeight(sm("drive", modeW.drive));
    X.crouch?.setEffectiveWeight(sm("crouch", modeW.crouch));
    X.lean?.setEffectiveWeight(sm("lean", modeW.lean));
    X.folded?.setEffectiveWeight(sm("folded", Math.max(modeW.folded, foldI * w[0] * (1 - talk))));
    if (this.oneShot && this.oneShot.time >= this.oneShotEnd) { this.oneShot.fadeOut(0.25); this.oneShot = null; }
    // The mixer skips unchanged bindings. Restore its last output before sampling
    // so breathing, weight shifts and IK always start from the animation pose.
    for (const { bone, rotation } of this.clipPose) bone.quaternion.copy(rotation);
    this.mixer.update(dt);
    for (const { bone, rotation } of this.clipPose) rotation.copy(bone.quaternion);
    p.hipLift = 1 - 0.55 * (w[3] ?? 0) - 0.3 * (w[2] ?? 0);
    fixPelvis(p);
    // pin to the floor: each clip's measured sole height, blended by weight (flight phases of a run keep their lift)
    let gOff = 0, gWt = 0;
    for (const a of this.mixer._actions) { const wt = a.getEffectiveWeight(); if (wt <= 0) continue; const g = GROUND.get(a.getClip().name); if (g === undefined) continue; gOff += g * wt; gWt += wt; }
    p.bones.root.position.copy(this.rootRest); p.bones.root.quaternion.copy(this.rootRestQ);
    if (gWt > 0) p.bones.root.position.y -= (gOff / gWt) * p.legLength;
    p.group.updateMatrixWorld(true);
    // foot contact: the lowest sole may leave the ground by a few centimetres in a run, never more, and never sinks
    if (mode === "stand" || mode === "crouch" || mode === "lean" || mode === "fold") {
      const sy = soleY(p), air = 0.055 * ((w[2] ?? 0) + (w[3] ?? 0) * 1.3) * free;
      const want = Math.min(Math.max(sy, 0), air);
      p.bones.root.position.y -= sy - want; p.group.updateMatrixWorld(true);
    }
    // ---- the person laid over the clip
    const B = p.bones, post = st.posture || {}, idleish = w[0] * free;
    const gq = p.group.getWorldQuaternion(new THREE.Quaternion());
    const rot = (b, x, y, z) => { if (!b) return; q1.setFromEuler(new THREE.Euler(x, y, z)); b.quaternion.multiply(q1); };
    // posture: bones' local axes differ; spine bones bend about their local z in this rig (see measured rest)
    const slouch = (post.slouch || 0) + (p.def.age > 60 ? (p.def.age - 60) / 60 : 0);
    rot(B.spine_02, 0, 0, slouch * 0.12); rot(B.spine_03, 0, 0, slouch * 0.14 - (post.chest || 0) * 0.1);
    rot(B.neck_01, 0, 0, -(post.headFwd || 0) * 0.15); rot(B.Head, 0, 0, (post.headFwd || 0) * 0.08 - slouch * 0.1);
    // clearance: arms carried a little wider by however much cloth stands between the arm and the chest
    if (p.armBulk && mode !== "drive") {
      const ang = Math.min(0.1, Math.atan2(Math.max(0, p.armBulk - 0.008) * 1.1, 0.3)) * (1 - 0.5 * modeW.sit);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(gq);
      for (const [sd, sg] of [["l", 1], ["r", -1]]) {
        const b = B["upperarm_" + sd]; b.updateMatrixWorld(true);
        const wq = b.getWorldQuaternion(new THREE.Quaternion());
        wq.premultiply(new THREE.Quaternion().setFromAxisAngle(fwd, sg * ang));
        b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq));
      }
      p.group.updateMatrixWorld(true);
    }
    // stance: draw the feet in under the hips when standing about (the library idle stands wide)
    const stance = (post.stance ?? 0.5) * idleish;
    if (stance) { rot(B.thigh_l, 0, 0, stance * 0.13); rot(B.thigh_r, 0, 0, -stance * 0.13); rot(B.foot_l, 0, 0, -stance * 0.1); rot(B.foot_r, 0, 0, stance * 0.1); }
    // hands: ease the library's fists open
    const relax = (post.relaxHands ?? 0.55) * (mode === "drive" ? 0 : 1);
    if (relax) for (const [b, rq] of this.fingerRest) b.quaternion.slerp(rq, relax);
    if (post.shoulders) { rot(B.clavicle_l, 0, post.shoulders * 0.12, 0); rot(B.clavicle_r, 0, -post.shoulders * 0.12, 0); }
    // ---- idle body language: weight on one leg (contrapposto), tiredness, leaning on a wall
    const rotW = (b, axis, ang) => { if (!b || !ang) return; b.updateMatrixWorld(true); const wq = b.getWorldQuaternion(new THREE.Quaternion()); wq.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang)); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq)); b.updateMatrixWorld(true); };
    const FWD = new THREE.Vector3(0, 0, 1).applyQuaternion(gq), RIGHT = new THREE.Vector3(1, 0, 0).applyQuaternion(gq), UP = new THREE.Vector3(0, 1, 0);
    this.breath += dt * (st.idle?.breathRate ?? 1.65);
    if (st.relaxedStand) {
      const breath = Math.sin(this.breath) * idleish;
      rotW(B.spine_02, RIGHT, .007 * breath);
      rotW(B.spine_03, RIGHT, .01 * breath);
      rotW(B.neck_01, RIGHT, -.013 * breath);
    }
    const sh = THREE.MathUtils.clamp((st.idle?.balance ?? 0) + I.shift * (st.relaxedStand ? .55 : 1), -1, 1) * idleish;
    const tiredK = I.fatigue * idleish * (st.relaxedStand ? .35 : 1);
    if (Math.abs(sh) > 0.01) {
      // sh > 0: weight on the left leg, right leg free (bent, foot a touch forward)
      const free = sh > 0 ? "r" : "l", sup = sh > 0 ? "l" : "r", a = Math.abs(sh), sg = Math.sign(sh);
      rotW(B.pelvis, FWD, -sg * 0.07 * a);                 // hip drops on the free side
      rotW(B.spine_01, FWD, sg * 0.04 * a); rotW(B.spine_03, FWD, sg * 0.045 * a);
      rotW(B.neck_01, FWD, sg * 0.02 * a);
      rotW(B["thigh_" + free], RIGHT, -0.16 * a); rotW(B["calf_" + free], RIGHT, 0.32 * a); rotW(B["foot_" + free], RIGHT, -0.12 * a);
      rotW(B["thigh_" + sup], FWD, -sg * 0.05 * a);
      p.bones.root.position.x += sg * 0.035 * a;          // hips over the standing leg
    }
    if (tiredK > 0.02 && !(I.lean > 0.3 && I.leanSide === "back")) {   // tired: rounder back, head lower, shoulders down
      rotW(B.spine_02, RIGHT, 0.07 * tiredK); rotW(B.spine_03, RIGHT, 0.06 * tiredK); rotW(B.Head, RIGHT, 0.08 * tiredK);
    }
    const ln = I.lean * (mode === "stand" ? 1 : 0);
    if (ln > 0.01) {
      const side = I.leanSide || "left", sg = side === "left" ? 1 : side === "right" ? -1 : 0, ang = this.leanAngle() * (sg ? 1 : 1.3);
      // ankles crossed: the outer leg crosses in front of the standing one, toe down
      const outer = sg > 0 ? "r" : "l";
      if (sg) { rotW(B["thigh_" + outer], FWD, sg * 0.2 * ln); rotW(B["thigh_" + outer], RIGHT, -0.08 * ln); rotW(B["calf_" + outer], RIGHT, 0.12 * ln); rotW(B["foot_" + outer], RIGHT, 0.35 * ln); }
      else { rotW(B.thigh_r, FWD, 0.14 * ln); rotW(B.thigh_r, RIGHT, -0.1 * ln); rotW(B.foot_r, RIGHT, 0.3 * ln); }   // back to the wall: ankles crossed, feet out in front
      // the whole body tips onto the wall about the feet
      p.group.updateMatrixWorld(true);
      const pivot = B.foot_l.getWorldPosition(new THREE.Vector3()).add(B.foot_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5); pivot.y = p.group.matrixWorld.elements[13];
      const axis = sg ? FWD.clone().multiplyScalar(-sg) : RIGHT.clone().multiplyScalar(-1);    // tip the top toward the wall
      const q = new THREE.Quaternion().setFromAxisAngle(axis, ang * ln);
      const rb = p.bones.root, rw = rb.getWorldPosition(new THREE.Vector3());
      rw.sub(pivot).applyQuaternion(q).add(pivot);
      rb.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(gq.clone().invert()), ang * ln));
      p.group.worldToLocal(rw); rb.position.copy(rw);
      rotW(B.Head, axis, -ang * ln * 0.6); rotW(B.neck_01, axis, -ang * ln * 0.3);   // head stays nearer upright
      p.group.updateMatrixWorld(true);
      // where the shoulder (or shoulder blades) actually is: the contact point a wall has to meet, in the person's frame
      const bulk = (p.armBulk || 0.01) + 0.04;
      const sp = (sg ? B[sg > 0 ? "upperarm_l" : "upperarm_r"] : B.spine_03).getWorldPosition(new THREE.Vector3());
      p.group.worldToLocal(sp);
      this.contact = sg ? { side, x: sp.x + sg * bulk, y: sp.y } : { side, z: sp.z - (0.12 + bulk), y: sp.y };
    } else this.contact = null;
    if ((Math.abs(sh) > 0.01) && ln < 0.5) { p.group.updateMatrixWorld(true); const sy = soleY(p); p.bones.root.position.y -= sy; p.group.updateMatrixWorld(true); }
    if (s.anchorSeat && (mode === "sit" || mode === "drive")) {
      const hip = p.group.worldToLocal(B.pelvis.getWorldPosition(v1));
      B.root.position.y -= hip.y;
      // At the wheel the hips sit on the seat point too (the driving clip carries them back off it)
      if (mode === "drive") { B.root.position.x -= hip.x; B.root.position.z -= hip.z; }
      p.group.updateMatrixWorld(true);
    }
    if (s.atMic) {
      rotW(B.spine_02, RIGHT, .045);
      rotW(B.spine_03, RIGHT, .052);
    }
    if (Math.abs(I.glance) > 0.01 && !s.lookAt) { rotW(B.neck_01, UP, I.glance * 0.35); rotW(B.Head, UP, I.glance * 0.45); }
    // look at: turn the neck and head toward a world point, within limits
    if (s.lookAt) {
      p.group.updateMatrixWorld(true);
      const hp = B.Head.getWorldPosition(v1), to = v2.copy(s.lookAt).sub(hp);
      const inv = q2.copy(p.group.getWorldQuaternion(new THREE.Quaternion())).invert(); to.applyQuaternion(inv);
      const yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(to.x, to.z))), pitch = Math.max(-0.5, Math.min(0.4, Math.atan2(to.y, Math.hypot(to.x, to.z))));
      this.look.y += (yaw - this.look.y) * (1 - Math.exp(-5 * dt)); this.look.x += (pitch - this.look.x) * (1 - Math.exp(-5 * dt));
      this.lookW += (1 - this.lookW) * (1 - Math.exp(-4 * dt));
    } else this.lookW *= Math.exp(-3 * dt);
    if (this.lookW > 0.01) {
      const yw = this.look.y * this.lookW, pw = this.look.x * this.lookW;
      for (const [b, f] of [[B.spine_03, 0.2], [B.neck_01, 0.35], [B.Head, 0.45]]) {
        b.updateMatrixWorld(true);
        const wq = b.getWorldQuaternion(new THREE.Quaternion());
        const turn = new THREE.Quaternion().setFromAxisAngle(UP, yw * f)
          .multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, -pw * f));
        const want = turn.multiply(wq);
        const parentInv = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        b.quaternion.copy(parentInv.multiply(want));
        b.updateMatrixWorld(true);
      }
    }
    // gestures and holds (IK), only when standing about or sitting
    const canArms = mode !== "drive" && v < 2.5;
    if (!this.gesture && st.quirks?.length && idleish > 0.6 && !talk && (this.quirkT -= dt) <= 0) {
      const qk = st.quirks[Math.floor(this.R() * st.quirks.length)];
      this.gestureStart(qk.gesture); this.quirkT = (qk.every ?? 8) * (0.6 + this.R() * 0.8);
    }
    let gw = 0, G = null;
    if (this.gesture) {
      const g = this.gesture; g.t += dt; G = g.g;
      const u = g.t / G.dur; gw = Math.min(1, g.t / 0.35, Math.max(0, (G.dur - g.t) / 0.35));
      if (g.t >= G.dur) this.gesture = null;
    } else if (this.hold && GESTURES[this.hold]) { G = GESTURES[this.hold]; this.holdW += ((idleish > 0.5 && !talk ? 1 : 0) - this.holdW) * (1 - Math.exp(-4 * dt)); gw = this.holdW * (G.k ?? 1) * (1 - this.idle.fold); }
    if (G && gw > 0.01 && canArms) {
      const anchor = B[G.anchor]; anchor.updateMatrixWorld(true);
      const u = this.gesture ? this.gesture.t / G.dur : 0;
      const loc = G.at(u);
      const sides = G.side === "both" ? ["l", "r"] : [G.side];
      for (const sd of sides) {
        const mirror = sd === "l" ? 1 : -1;
        // the target is given in the person's frame (x = the person's left), relative to the anchor bone's position
        const tgt = new THREE.Vector3(loc[0] * (G.side === "both" ? mirror : 1), loc[1], loc[2]).applyQuaternion(gq).add(anchor.getWorldPosition(new THREE.Vector3()));
        const pole = B["lowerarm_" + sd].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(mirror * 0.3, -0.3, -0.25).applyQuaternion(gq));
        twoBoneIK(B["upperarm_" + sd], B["lowerarm_" + sd], B["hand_" + sd], tgt, pole, gw);
        if (G.hand) {        // point the fingers: hand → middle knuckle along the gesture's hand direction
          const h = B["hand_" + sd], hp = h.getWorldPosition(new THREE.Vector3());
          const dir = new THREE.Vector3(G.hand[0] * (G.side === "both" ? mirror : 1), G.hand[1], G.hand[2]).normalize().applyQuaternion(gq);
          aim(h, B["middle_01_" + sd].getWorldPosition(new THREE.Vector3()), hp.addScaledVector(dir, 0.1), gw);
        }
      }
    }
    if (s.pointAt) this.pointTarget.copy(s.pointAt);
    this.pointW += ((s.pointAt && mode === "stand" ? .92 : 0) - this.pointW) * k;
    if (this.pointW > .01) {
      const shoulder = B.upperarm_r.getWorldPosition(new THREE.Vector3());
      const dir = this.pointTarget.clone().sub(shoulder).normalize();
      const hand = shoulder.clone().addScaledVector(dir, .49);
      const pole = shoulder.clone().addScaledVector(RIGHT, -.23).addScaledVector(UP, -.28);
      twoBoneIK(B.upperarm_r, B.lowerarm_r, B.hand_r, hand, pole, this.pointW);
      aim(B.hand_r, B.index_01_r.getWorldPosition(new THREE.Vector3()), hand.addScaledVector(dir, .1), this.pointW);
    }
    p.group.updateMatrixWorld(true);
    this.cloth(dt, gq);
    p.hairMotion?.update(dt, s);
  }
  // cloth response: hems lag behind the body's acceleration and turns (a damped spring), and sleeves and trouser legs
  // crease as elbows and knees bend
  cloth(dt, facing) {
    const p = this.p, B = p.bones; if (!p.garments || dt <= 0) return;
    const hp = B.pelvis.getWorldPosition(new THREE.Vector3());
    const yaw = new THREE.Euler().setFromQuaternion(facing, "YXZ").y;
    if (!this.cl || hp.distanceToSquared(this.cl.last) > 1) {
      this.cl = { last: hp.clone(), vel: new THREE.Vector3(), off: new THREE.Vector3(), ov: new THREE.Vector3(), yaw };
    }
    const c = this.cl, vel = hp.clone().sub(c.last).divideScalar(dt); c.last.copy(hp);
    const acc = vel.clone().sub(c.vel).divideScalar(dt); c.vel.lerp(vel, 0.5);
    let dyaw = yaw - c.yaw; if (dyaw > Math.PI) dyaw -= 2 * Math.PI; if (dyaw < -Math.PI) dyaw += 2 * Math.PI; c.yaw = yaw;
    // spring: the hem wants to sit at rest; acceleration pushes it back, turning swings it out
    const inv = facing.clone().invert(), aL = acc.clone().applyQuaternion(inv);
    const k = 90, damp = 9;
    c.ov.addScaledVector(c.off, -k * dt).addScaledVector(c.ov, -damp * dt).addScaledVector(aL, -0.012 * dt * 60);
    c.ov.x += -dyaw / Math.max(dt, 1e-3) * 0.02 * dt * 60;
    c.off.addScaledVector(c.ov, dt);
    c.off.clampLength(0, 0.05); c.off.y = Math.max(-0.01, Math.min(0.02, c.off.y));
    // bends: 0 straight → 1 fully bent
    const bend = (a, b, cc) => { const p1 = B[a].getWorldPosition(new THREE.Vector3()), p2 = B[b].getWorldPosition(new THREE.Vector3()), p3 = B[cc].getWorldPosition(new THREE.Vector3()); return Math.max(0, Math.min(1, (1 - p2.clone().sub(p1).normalize().dot(p3.clone().sub(p2).normalize())) / 1.2)); };
    const bv = [bend("upperarm_l", "lowerarm_l", "hand_l"), bend("upperarm_r", "lowerarm_r", "hand_r"), bend("thigh_l", "calf_l", "foot_l"), bend("thigh_r", "calf_r", "foot_r")];
    for (const m of [...p.garments, ...(p.trim || [])]) { const u = m.material.userData?.u; if (!u) continue; u.uSway?.value.copy(c.off); u.uBend?.value.set(...bv); }
  }
}
export { GESTURES, GROUND as GROUND_DBG };
