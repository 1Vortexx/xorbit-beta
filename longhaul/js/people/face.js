// Long Haul – people: the face rig. The base head has no face bones, so its acting is morph targets built here from
// the person's own landmarks (jaw, lips, lids, brows, cheeks), plus eyes that turn, teeth and a mouth to see into.
// FaceRig.update drives it: blinks, glances and saccades, look-at, talking (from a speech level), expressions.
import * as THREE from "three";

export const MORPHS = ["jawOpen", "wide", "round", "press", "lowerLipIn", "smileL", "smileR", "frown", "sneerL", "sneerR",
  "blinkL", "blinkR", "squintL", "squintR", "browUpL", "browUpR", "browDown", "browInner", "cheekSuck"];
const MI = Object.fromEntries(MORPHS.map((m, i) => [m, i]));

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function kernel(q, c, r) {
  const t = ((q[0] - c[0]) / r[0]) ** 2 + ((q[1] - c[1]) / r[1]) ** 2 + ((q[2] - c[2]) / r[2]) ** 2;
  return t >= 1 ? 0 : (1 - t) ** 2;
}

// Deltas (metres) for every morph at one bind-pose point p. Returns a flat array [morph*3 + axis].
export function morphDeltas(L, p, out) {
  out.fill(0);
  const U = L.U, q = [(p.x - L.E.x) / U, (p.y - L.E.y) / U, (p.z - L.E.z) / U];
  const my = (L.mouth.y - L.E.y) / U, lz = (L.lipZ - L.E.z) / U, cx = L.cornerX / U, cz = lz - 0.35;
  const ny = (L.nose.y - L.E.y) / U, nz = (L.nose.z - L.E.z) / U, ex = (L.eyeL.x - L.E.x) / U;
  const set = (name, dx, dy, dz) => { const i = MI[name] * 3; out[i] += dx * U; out[i + 1] += dy * U; out[i + 2] += dz * U; };
  const field = (name, c, r, d, mirror) => {
    const w1 = kernel(q, c, r); if (w1) set(name, d[0] * w1, d[1] * w1, d[2] * w1);
    if (mirror) { const w2 = kernel(q, [-c[0], c[1], c[2]], r); if (w2) set(name, -d[0] * w2, d[1] * w2, d[2] * w2); }
  };
  const side = (name, c, r, d) => field(name, c, r, d, false);
  // jaw: everything below the lip line, in front of the ears and above the throat, swings about the jaw pivot
  {
    const chinB = (L.chinBottom.y - L.E.y) / U, jawX = L.jawX / U;
    const w = ss(my + 0.035, my - 0.035, q[1]) * ss(-1.7, -0.95, q[2]) * ss(jawX + 0.25, jawX - 0.35, Math.abs(q[0])) * ss(chinB - 1.1, chinB - 0.15, q[1]);
    if (w > 0) {
      const a = 0.3 * w, py = (L.jawPivot.y - L.E.y) / U, pz = (L.jawPivot.z - L.E.z) / U;
      const y = q[1] - py, z = q[2] - pz, c = Math.cos(a), s = Math.sin(a);
      set("jawOpen", 0, (y * c - z * s) - y, (y * s + z * c) - z);
    }
  }
  // lips
  field("wide", [cx, my, cz], [0.42, 0.38, 0.55], [0.11, 0.015, -0.045], true);
  side("wide", [0, my + 0.08, lz], [0.6, 0.12, 0.3], [0, -0.015, -0.01]);
  field("round", [cx, my, cz], [0.45, 0.4, 0.55], [-0.17, 0, 0.07], true);
  side("round", [0, my, lz], [0.62, 0.38, 0.45], [0, 0, 0.09]);
  side("press", [0, my + 0.1, lz], [0.62, 0.14, 0.35], [0, -0.035, -0.025]);
  side("press", [0, my - 0.12, lz], [0.62, 0.16, 0.35], [0, 0.04, -0.03]);
  side("lowerLipIn", [0, my - 0.12, lz], [0.6, 0.17, 0.35], [0, 0.05, -0.08]);
  for (const [nm, sx] of [["smileL", 1], ["smileR", -1]]) {
    side(nm, [cx * sx, my, cz], [0.42, 0.42, 0.55], [0.06 * sx, 0.13, -0.05]);
    side(nm, [0.62 * sx, -0.62, 0.15], [0.45, 0.4, 0.55], [0.015 * sx, 0.07, 0.035]);
    side(nm, [ex * sx, -0.22, 0.2], [0.35, 0.12, 0.4], [0, 0.03, 0]);
  }
  field("frown", [cx, my, cz], [0.4, 0.42, 0.55], [0.02, -0.12, 0], true);
  side("frown", [0, my - 0.65, lz - 0.2], [0.5, 0.35, 0.5], [0, 0.04, 0.025]);
  for (const [nm, sx] of [["sneerL", 1], ["sneerR", -1]]) {
    side(nm, [0.24 * sx, ny + 0.05, nz - 0.25], [0.28, 0.32, 0.4], [0.01 * sx, 0.07, 0.01]);
    side(nm, [0.3 * sx, my + 0.12, lz - 0.05], [0.3, 0.17, 0.35], [0, 0.05, 0.01]);
  }
  side("cheekSuck", [0.75, my + 0.1, -0.3], [0.4, 0.5, 0.6], [-0.08, 0, 0]);
  side("cheekSuck", [-0.75, my + 0.1, -0.3], [0.4, 0.5, 0.6], [0.08, 0, 0]);
  // lids: rotate about each eyeball's centre (upper lid down over the eye, lower lid up a little)
  for (const [blink, squint, eye] of [["blinkL", "squintL", L.eyeL], ["blinkR", "squintR", L.eyeR]]) {
    const R = L.eyeRadius / U, d = [q[0] - (eye.x - L.E.x) / U, q[1] - (eye.y - L.E.y) / U, q[2] - (eye.z - L.E.z) / U];
    const r = Math.hypot(d[0], d[1], d[2]);
    const fwd = ss(-0.2 * R, 0.5 * R, d[2]);
    const up = ss(2.35 * R, 1.2 * R, r) * ss(-0.35 * R, 0.25 * R, d[1]) * fwd;
    const lo = ss(2.0 * R, 1.15 * R, r) * ss(0.15 * R, -0.35 * R, d[1]) * fwd;
    const rot = (name, a) => { const c = Math.cos(a), s = Math.sin(a); set(name, 0, (d[1] * c - d[2] * s) - d[1], (d[1] * s + d[2] * c) - d[2]); };
    if (up > 0) rot(blink, 0.68 * up);
    if (lo > 0) { rot(blink, -0.2 * lo); rot(squint, -0.34 * lo); }
    const cheek = kernel(d, [0, -1.9 * R, 0.6 * R], [1.6 * R, 0.9 * R, 1.5 * R]);
    if (cheek) set(squint, 0, 0.05 * cheek, 0.02 * cheek);
  }
  // brows
  side("browUpL", [ex, 0.5, 0.15], [0.62, 0.42, 0.7], [0, 0.12, 0.01]);
  side("browUpR", [-ex, 0.5, 0.15], [0.62, 0.42, 0.7], [0, 0.12, 0.01]);
  field("browDown", [0.3, 0.42, 0.25], [0.38, 0.32, 0.5], [-0.06, -0.1, 0.035], true);
  field("browDown", [0.85, 0.45, 0.0], [0.35, 0.3, 0.5], [0, -0.04, 0], true);
  field("browInner", [0.24, 0.45, 0.25], [0.3, 0.3, 0.45], [0.01, 0.11, 0], true);
  return out;
}

// Morph attributes for a geometry whose bind-pose positions are pos
export function addMorphs(geo, L, pos) {
  const n = pos.length / 3, arrs = MORPHS.map(() => new Float32Array(n * 3)), tmp = new Float32Array(MORPHS.length * 3), p = new THREE.Vector3();
  const U = L.U, cy = L.E.y, lim = 3.6 * U;
  for (let i = 0; i < n; i++) {
    p.fromArray(pos, i * 3);
    if (Math.abs(p.y - cy) > lim || Math.abs(p.x) > 2.2 * U) continue;
    morphDeltas(L, p, tmp);
    for (let m = 0; m < MORPHS.length; m++) { const a = arrs[m]; a[i * 3] = tmp[m * 3]; a[i * 3 + 1] = tmp[m * 3 + 1]; a[i * 3 + 2] = tmp[m * 3 + 2]; }
  }
  geo.morphAttributes.position = arrs.map((a) => new THREE.BufferAttribute(a, 3));
  geo.morphTargetsRelative = true;
}

// Cut the closed lip fold open so a mouth can show: drop triangles lying entirely in the deep fold between the lips
export function openMouth(index, pos, L) {
  const U = L.U, keep = [];
  const deep = (i) => pos[i * 3 + 2] < L.lipZ - 0.2 * U && Math.abs(pos[i * 3 + 1] - L.mouth.y) < 0.09 * U && Math.abs(pos[i * 3]) < L.cornerX * 0.8 && pos[i * 3 + 2] > L.mouth.z - 0.25 * U;
  for (let t = 0; t < index.length; t += 3) {
    if (deep(index[t]) && deep(index[t + 1]) && deep(index[t + 2])) continue;
    keep.push(index[t], index[t + 1], index[t + 2]);
  }
  return Uint32Array.from(keep);
}

// Teeth, tongue and the mouth cavity, in the head's bind-pose space; the lower set hangs from a jaw pivot
export function buildMouth(L, colors = {}) {
  const U = L.U, my = L.mouth.y, front = L.mouth.z - 0.004, cx = L.cornerX * 0.6;
  const toothMat = new THREE.MeshStandardMaterial({ color: colors.teeth ?? 0xe6dccb, roughness: 0.35, vertexColors: true });
  const make = (upper) => {
    const geos = [];
    const R = cx * 1.05, n = 12;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n * 2 - 1, a = u * 1.25;
      const w = (Math.abs(u) < 0.2 ? 0.0078 : Math.abs(u) < 0.4 ? 0.0062 : 0.0055) * (upper ? 1 : 0.82) * (U / 0.068);
      const h = (Math.abs(u) < 0.2 ? 0.0095 : 0.0078) * (upper ? 1 : 0.85) * (U / 0.068);
      const g = new THREE.BoxGeometry(w, h, 0.0055, 1, 2, 1);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {           // rounded edges, thinner at the biting edge
        const y = p.getY(k) / h + 0.5, edge = upper ? 1 - y : y;
        p.setZ(k, p.getZ(k) * (0.55 + 0.45 * edge)); p.setX(k, p.getX(k) * (0.88 + 0.12 * Math.min(1, edge * 2)));
      }
      g.rotateY(-a);
      g.translate(Math.sin(a) * R, upper ? my + h * 0.5 - 0.0004 : my - h * 0.5 - 0.0008, front - R * 0.32 * (1 - Math.cos(a)) * 2.4 - (upper ? 0.002 : 0.0035));
      const shade = 1 - Math.min(0.75, Math.abs(u) * 0.8);
      const c = new Float32Array(p.count * 3).fill(shade); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      geos.push(g);
    }
    return geos;
  };
  const merge = (geos) => {
    let n = 0; for (const g of geos) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    let o = 0;
    for (const g of geos) {
      const gi = g.toNonIndexed ? g : g;
      pos.set(gi.attributes.position.array, o * 3); nor.set(gi.attributes.normal.array, o * 3); col.set(gi.attributes.color.array, o * 3);
      for (const k of gi.index.array) idx.push(k + o);
      o += gi.attributes.position.count;
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute("position", new THREE.BufferAttribute(pos, 3)); m.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); m.setAttribute("color", new THREE.BufferAttribute(col, 3));
    m.setIndex(idx); m.computeVertexNormals();
    return m;
  };
  const upper = new THREE.Mesh(merge(make(true)), toothMat);
  const lowerGroup = new THREE.Group();
  const lower = new THREE.Mesh(merge(make(false)), toothMat);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: colors.tongue ?? 0x8e3f3f, roughness: 0.45 }));
  tongue.scale.set(cx * 0.82, 0.0045, 0.022 * (U / 0.068)); tongue.position.set(0, my - 0.0075, front - 0.02);
  // the cavity: a dark bag behind the lips, seen from inside
  const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshStandardMaterial({ color: 0x1a0807, roughness: 0.9, side: THREE.BackSide }));
  bag.scale.set(cx * 1.15, 0.022 * (U / 0.068), 0.032 * (U / 0.068)); bag.position.set(0, my - 0.004, front - 0.026);
  const pivot = L.jawPivot.clone();
  lowerGroup.position.copy(pivot);
  for (const m of [lower, tongue]) { m.position.sub(pivot); lowerGroup.add(m); }
  for (const m of [upper, lower, tongue, bag]) { m.castShadow = false; m.frustumCulled = false; }
  return { upper, lowerGroup, bag, pivot };
}

// ---------------------------------------------------------------- driving the face
// Expressions as morph weights (merged over a neutral face)
export const EXPRESSIONS = {
  neutral: {},
  smile: { smileL: 0.75, smileR: 0.75, squintL: 0.25, squintR: 0.25 },
  grin: { smileL: 1, smileR: 1, wide: 0.3, squintL: 0.4, squintR: 0.4, jawOpen: 0.1 },
  smirk: { smileL: 0.65, smileR: 0.05, sneerL: 0.15, browUpL: 0.15 },
  warm: { smileL: 0.4, smileR: 0.4, browInner: 0.15 },
  angry: { browDown: 0.9, press: 0.4, sneerL: 0.2, sneerR: 0.2, squintL: 0.3, squintR: 0.3 },
  flat: { browDown: 0.25, press: 0.35 },             // Tay's quiet anger
  sad: { browInner: 0.8, frown: 0.5, blinkL: 0.15, blinkR: 0.15 },
  worried: { browInner: 0.7, browUpL: 0.2, browUpR: 0.2, press: 0.2 },
  anxious: { browInner: 0.55, press: 0.3, frown: 0.15 },
  fear: { browUpL: 0.8, browUpR: 0.8, browInner: 0.6, wide: 0.35, jawOpen: 0.15 },
  pain: { browDown: 0.6, browInner: 0.5, squintL: 0.7, squintR: 0.7, wide: 0.4, frown: 0.2 },
  tired: { blinkL: 0.28, blinkR: 0.28, browInner: 0.2, frown: 0.1 },
  sceptical: { browUpL: 0.55, browDown: 0.15, press: 0.15, smileR: 0.08 },   // TayJ's one brow
  cold: { press: 0.2, blinkL: 0.12, blinkR: 0.12, browDown: 0.12 },
  blank: { smileL: 0.18, smileR: 0.18 },                                         // conditioned: fixed half-smile
  surprise: { browUpL: 0.9, browUpR: 0.9, jawOpen: 0.25, round: 0.2 },
};

export class FaceRig {
  // meshes: morph-carrying meshes (body, brows); eyes: [pivotL, pivotR]; jaw: lower-teeth group
  constructor(meshes, eyes, jaw, seed = 1, style = {}, mouth = null) {
    this.meshes = meshes; this.eyes = eyes; this.jaw = jaw; this.mouth = mouth;
    this.w = new Float32Array(MORPHS.length);
    this.expr = new Float32Array(MORPHS.length); this.exprTarget = new Float32Array(MORPHS.length);
    let s = seed >>> 0; this.R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.style = { blinkRate: 1, gazeRate: 1, talkRate: 1, talkJaw: 1, browTalk: 0.5, restLids: 0, restMouth: 0, restJaw: 0, ...style };
    this.blinkT = 1 + this.R() * 3; this.blink = 0; this.blinkPhase = -1;
    this.gaze = new THREE.Vector2(); this.gazeOff = new THREE.Vector2(); this.sacT = 0.5;
    this.talk = 0; this.syl = 0; this.sylT = 0; this.vowel = 0; this.emph = 0;
    this.reactionClock = 0; this.reaction = 0;
    this.setExpression("neutral");
  }
  setExpression(name, k = 1) {
    this.exprTarget.fill(0);
    const e = EXPRESSIONS[name] || {};
    for (const [m, v] of Object.entries(e)) this.exprTarget[MI[m]] = v * k;
    this.exprName = name;
  }
  // A timed expression over the usual resting face. The delay is in seconds.
  playExpression(name, seconds, strength = 0.65, delay = 0) {
    const pose = EXPRESSIONS[name];
    this.expressionCue = pose && seconds > delay
      ? { pose, elapsed: -delay, duration: seconds - delay, strength }
      : null;
  }
  // s: { talk: 0..1 speech level or true, look: {yaw, pitch} (eye-space, radians, relative to the head), blinkRate, alert }
  update(dt, s = {}) {
    const R = this.R, w = this.w;
    const cue = this.expressionCue;
    let mix = 0;
    if (cue) {
      cue.elapsed += dt;
      mix = cue.strength * ss(0, 0.18, cue.elapsed) * ss(0, 0.46, cue.duration - cue.elapsed);
      if (cue.elapsed >= cue.duration) this.expressionCue = null;
    }
    const expressionEase = 1 - Math.exp(-6 * dt);
    for (let i = 0; i < w.length; i++) {
      const base = this.exprTarget[i];
      const target = mix > 0 ? THREE.MathUtils.lerp(base, cue.pose[MORPHS[i]] ?? 0, mix) : base;
      this.expr[i] += (target - this.expr[i]) * expressionEase;
      w[i] = this.expr[i];
    }
    // blinks: a quick close, a slower open; sometimes doubled
    const rate = (s.blinkRate ?? 1) * this.style.blinkRate;
    if (this.blinkPhase < 0 && (this.blinkT -= dt * rate) <= 0) { this.blinkPhase = 0; this.blinkT = 1.6 + R() * 4.2 + (R() < 0.15 ? -1.3 : 0); }
    if (this.blinkPhase >= 0) {
      this.blinkPhase += dt;
      const t = this.blinkPhase, c = 0.07, o = 0.16;
      this.blink = t < c ? t / c : t < c + o ? 1 - (t - c) / o : 0;
      if (t >= c + o) this.blinkPhase = -1;
    }
    // gaze: where they look, plus small saccades; the upper lid follows the eye down
    if ((this.sacT -= dt * this.style.gazeRate) <= 0) {
      this.sacT = 0.4 + R() * 1.8;
      const r = s.talk ? 0.05 : 0.09;
      this.gazeOff.set((R() - 0.5) * r * 2, (R() - 0.5) * r);
    }
    const look = s.look || { yaw: 0, pitch: 0 };
    const ty = Math.max(-0.6, Math.min(0.6, look.yaw + this.gazeOff.x)), tp = Math.max(-0.4, Math.min(0.35, look.pitch + this.gazeOff.y));
    const k = 1 - Math.exp(-22 * dt);
    this.gaze.x += (ty - this.gaze.x) * k; this.gaze.y += (tp - this.gaze.y) * k;
    for (const e of this.eyes) e.rotation.set(-this.gaze.y, this.gaze.x, 0, "YXZ");
    const lidFollow = this.style.restLids + Math.max(0, -this.gaze.y) * 0.55;
    w[MI.blinkL] = Math.min(1, w[MI.blinkL] + this.blink + lidFollow); w[MI.blinkR] = Math.min(1, w[MI.blinkR] + this.blink + lidFollow);
    // talking: syllables of jaw and lip shape at a speaking rate; a real level (0..1) scales the jaw
    const level = s.talk === true ? 0.7 : (s.talk || 0);
    this.talk += (level - this.talk) * (1 - Math.exp(-14 * dt));
    if (this.talk > 0.02) {
      this.sylT -= dt * this.style.talkRate;
      if (this.sylT <= 0) { this.sylT = 0.09 + R() * 0.14; this.syl = 0.35 + R() * 0.65; this.vowel = Math.floor(R() * 5); if (R() < 0.12) this.emph = 1; if (R() < 0.18) this.syl = 0; }
      this.open = (this.open || 0) + (this.syl * this.talk - (this.open || 0)) * (1 - Math.exp(-28 * dt));
      const o = this.open * this.style.talkJaw;
      w[MI.jawOpen] += o * 0.55;
      if (this.vowel === 0) w[MI.wide] += o * 0.5; else if (this.vowel === 1) w[MI.round] += o * 0.6;
      else if (this.vowel === 2) w[MI.press] += (1 - this.syl) * this.talk * 0.5; else if (this.vowel === 3) w[MI.lowerLipIn] += o * 0.35;
      this.emph *= Math.exp(-3 * dt);
      w[MI.browUpL] += this.emph * 0.35 * this.style.browTalk; w[MI.browUpR] += this.emph * 0.3 * this.style.browTalk;
    } else this.open = 0;
    const rest = 1 - Math.min(1, this.talk * 4);
    if (this.style.reactions) {
      // Ease into a brief eyebrow raise and mouth-corner change while listening.
      // Use the held gaze offset to vary the reaction, without coupling it to every blink or syllable.
      const attentive = s.look && (this.exprName === "neutral" || this.exprName === "warm");
      this.reactionClock += dt;
      const pulse = ss(0.42, 0.83, this.sacT) * ss(1.67, 1.24, this.sacT);
      const target = attentive ? pulse * rest * (this.gazeOff.x >= 0 ? 1 : -1) : 0;
      this.reaction += (target - this.reaction) * (1 - Math.exp(-5 * dt));
      const weight = this.style.reactions;
      const left = Math.max(0, this.reaction), right = Math.max(0, -this.reaction);
      const accent = this.emph * this.talk * weight;
      const bias = 0.5 + 0.25 * Math.sin(this.reactionClock * 1.8);
      w[MI.browUpL] += .29 * left * weight + .28 * accent * bias;
      w[MI.browUpR] += .29 * right * weight + .28 * accent * (1 - bias);
      w[MI.smileL] += .16 * left * weight;
      w[MI.smileR] += .16 * right * weight;
    }
    w[MI.press] += this.style.restMouth * rest;
    w[MI.jawOpen] -= this.style.restJaw * rest;
    for (const m of this.meshes) { const inf = m.morphTargetInfluences; for (let i = 0; i < w.length; i++) inf[i] = Math.min(1.2, w[i]); }
    if (this.jaw) this.jaw.rotation.x = 0.3 * Math.min(1.2, w[MI.jawOpen]);
    // teeth sit back behind closed lips and come forward as the mouth opens (the lip seam is cut open)
    if (this.mouth) {
      const o = THREE.MathUtils.clamp(w[MI.jawOpen] / 0.15 + w[MI.wide] * 0.5, 0, 1);
      const recess = this.style.closedTeeth ? .014 : .007;
      this.mouth.upper.position.z = -recess * (1 - o);
      this.jaw.position.z = this.mouth.pivot.z - recess * (1 - o);
      if (this.style.closedTeeth) {
        const visible = w[MI.jawOpen] > .075;
        this.mouth.upper.visible = visible;
        this.jaw.visible = visible;
      }
    }
  }
}
