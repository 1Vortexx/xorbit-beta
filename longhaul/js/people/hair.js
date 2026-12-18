// Long Haul – people: hair. A cap is grown over the scalp like a garment (garments.addGarment), clipped exactly to a
// hairline drawn in face units, with a thickness profile (volume on top, close at the sides, a fringe forward), and
// painted by a strand shader whose flow follows the style (swept back, parted, falling). Lengths that leave the
// head (bobs, long hair, coils), buns, braids and beards are pieces added on top, rigid to the head.
import * as THREE from "three";
import { addGarment } from "./garments.js";
import { NOISE } from "./skin.js";

const TEX = { straight: 0, wavy: 1, curly: 2, coily: 3, buzz: 4, locs: 5 };
// flow: { back, down, part (FU x of the parting), partK, forward (fringe), swirl }
export function hairMaterial(o, L) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: o.rough ?? 0.5, sheen: 0.6, sheenRoughness: 0.45,
    sheenColor: new THREE.Color(o.sheen ?? o.color2 ?? o.color).multiplyScalar(0.6), alphaTest: 0.5, side: THREE.DoubleSide });
  mat.name = "hair";
  const fl = o.flow || {};
  const U = {
    uHC: { value: new THREE.Color(o.color ?? 0x2b211a) }, uHC2: { value: new THREE.Color(o.color2 ?? o.color ?? 0x3b2c22) }, uGrey: { value: o.grey ?? 0 },
    uTex: { value: TEX[o.texture || "straight"] }, uFreq: { value: o.freq ?? 1 },
    uFlow: { value: new THREE.Vector4(fl.back ?? 1, fl.down ?? 0.4, fl.part ?? 9, fl.partK ?? 0) }, uFlow2: { value: new THREE.Vector4(fl.forward ?? 0, fl.swirl ?? 0, fl.lift ?? 0, 0) },
    uE: { value: L.E.clone() }, uU: { value: L.U }, uSoft: { value: o.soft ?? 0.006 }, uStreak: { value: new THREE.Vector4(...(o.streak || [0, 0, 0, 0])) },
    uDirt: { value: 0 },
  };
  mat.userData.u = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 rest; attribute vec4 gp; varying vec3 vRest; varying vec4 vGp; varying vec3 vRestN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest; vGp = gp; vRestN = normal;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vRest; varying vec4 vGp; varying vec3 vRestN;
uniform vec3 uHC, uHC2, uE; uniform float uGrey, uFreq, uU, uSoft, uDirt; uniform int uTex; uniform vec4 uFlow, uFlow2, uStreak;
${NOISE}
float hairH = 0.5;`)
      .replace("#include <map_fragment>", `
  vec3 q = (vRest - uE) / uU, n = normalize(vRestN);
  // the style's flow: back from the hairline, down the sides, away from a parting, forward into a fringe
  vec3 d = vec3(0.0, -uFlow.y, -uFlow.x);
  d += vec3(sign(q.x - uFlow.z), 0.0, 0.0) * uFlow.w * smoothstep(0.6, 1.5, q.y) * smoothstep(1.6, 0.2, abs(q.x - uFlow.z));
  d += vec3(0.0, -0.6, 1.0) * uFlow2.x * smoothstep(0.2, 1.0, q.z + 0.6) * smoothstep(0.6, 1.3, q.y);
  d += vec3(-q.z, 0.0, q.x) * uFlow2.y * 0.3;
  vec3 T = normalize(d - n * dot(d, n) + vec3(1e-4));
  vec3 B = normalize(cross(n, T));
  float px = max(1e-5, length(fwidth(vRest)));
  float across = dot(vRest, B), along = dot(vRest, T);
  float f = 2600.0 * uFreq;
  if (uTex == 1) across += sin(along * 90.0) * 0.004;                       // waves
  if (uTex == 2) across += sin(along * 260.0 + ph_n3(vRest * 80.0) * 6.0) * 0.003;   // curls
  float strand = ph_n3(vec3(across * f, along * f * 0.035, 0.0));
  float clump = ph_n3(vec3(across * 160.0, along * 9.0, 2.0));
  float vis = smoothstep(0.6, 0.15, px * f * 0.5);
  float h = mix(0.5, strand, vis) * 0.55 + clump * 0.45;
  if (uTex == 3) {                                                          // coils: tight springy bumps
    float c = ph_dots(vRest * 520.0 * uFreq, 1.0, 0.75); float c2 = ph_dots(vRest * 520.0 * uFreq + 0.5, 1.0, 0.7);
    h = 0.35 + 0.45 * max(c, c2) + 0.2 * ph_n3(vRest * 2400.0) * smoothstep(0.0006, 0.0002, px);
  }
  if (uTex == 4) h = 0.5 + 0.4 * (ph_n3(vRest * 5200.0) - 0.5) * smoothstep(0.0005, 0.0002, px);   // buzzed: fine stipple
  if (uTex == 5) { float r = fract(across * 95.0); h = smoothstep(0.0, 0.5, r) * smoothstep(1.0, 0.5, r) * (0.8 + 0.2 * sin(along * 600.0)); }
  vec3 col = mix(uHC * 0.55, uHC2 * 1.1, h);
  col = mix(col, vec3(0.75, 0.73, 0.7) * (0.6 + 0.6 * h), uGrey * smoothstep(0.2, 0.8, ph_n3(vec3(across * f * 0.5, along * 40.0, 7.0)) * 0.6 + uGrey * 0.6));
  // a streak (Sable's silver): centre in FU (x, y), radius
  if (uStreak.z > 0.0) col = mix(col, vec3(0.72, 0.72, 0.7) * (0.6 + 0.6 * h), smoothstep(uStreak.z, uStreak.z * 0.6, length(q.xy - uStreak.xy)) * uStreak.w);
  col *= 1.0 - uDirt * 0.3 * ph_fbm(vRest * 40.0);
  // a soft hairline: thin out into the skin over the last few millimetres
  float edge = smoothstep(0.0, uSoft, vGp.w);
  float a = edge > 0.999 ? 1.0 : step(0.5, edge * (0.55 + 0.9 * ph_n3(vec3(across * f, along * f * 0.05, 3.0))));

  hairH = h;
  diffuseColor.rgb *= col; diffuseColor.a = a;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  {
    vec3 sp = -vViewPosition, dpx = dFdx(sp), dpy = dFdy(sp);
    vec2 dH = vec2(dFdx(hairH), dFdy(hairH)) * 0.0008;
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
  }`);
  };
  mat.customProgramCacheKey = () => "ph-hair-1";
  return mat;
}

// Hairline height (FU) around the head. h: { front, temple, side (sideburn), ear (above the ear), nape, recede }
function hairlineAt(q, h) {
  const phi = Math.atan2(Math.abs(q.x), q.z + 0.9);          // 0 = front, π = back (about a centre behind the eyes)
  const pts = [[0, h.front ?? 1.08], [0.75, h.temple ?? 0.82], [1.25, h.side ?? -0.1], [1.75, h.ear ?? 0.05], [2.4, (h.nape ?? -1.4) + 0.4], [Math.PI, h.nape ?? -1.4]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, ya] = pts[i], [b, yb] = pts[i + 1];
    if (phi <= b) { const t = (phi - a) / (b - a), s = t * t * (3 - 2 * t); return ya + (yb - ya) * s + (h.recede || 0) * Math.max(0, 1 - Math.abs(phi - 0.7) / 0.5); }
  }
  return h.nape ?? -1.4;
}

// The cap. style: { hairline, thick: { top, side, back, front }, fringe (m forward), texture, color, color2, flow, grey, patches: [[x,y,z,r] FU] }
export function hairCap(p, style) {
  const L = p.L, U = L.U, hl = style.hairline || {}, th = style.thick || {};
  const earL = new THREE.Vector3(L.earX, L.E.y - 0.45 * U, L.E.z - 1.35 * U);
  const fq = (f) => [(f.x - L.E.x) / U, (f.y - L.E.y) / U, (f.z - L.E.z) / U];
  const spec = {
    id: "hair", kind: "custom", layer: 0, rim: 0.0004, drape: style.drape ?? 6, relax: 3, hideBody: false,
    cover: (i, f) => {
      if (f.part !== 5) return -0.05;
      const q = fq(f);
      if (q[1] < -3) return -0.05;
      let v = (q[1] - hairlineAt({ x: q[0], z: q[2] }, hl)) * U;
      const de = Math.hypot(Math.abs(f.x) - earL.x, f.y - earL.y, f.z - earL.z);
      v = Math.min(v, de - 0.032);                                  // keep the ears clear
      for (const pt of style.patches || []) v = Math.min(v, Math.hypot(q[0] - pt[0], q[1] - pt[1], q[2] - pt[2]) * U - pt[3] * U);
      return v;
    },
    loose: (f) => style._thickAt(fq(f)),
    thick: 0.0015,
    material: () => hairMaterial(style, L),
  };
  style._thickAt = (q) => {
      const up = Math.max(0, Math.min(1, (q[1] - 0.3) / 1.6)), back = Math.max(0, Math.min(1, -(q[2] + 0.6) / 1.4));
      const side = Math.max(0, Math.min(1, Math.abs(q[0]) / 1.2));
      let t = (th.side ?? 0.006) * (1 - up) + (th.top ?? 0.015) * up;
      t += ((th.back ?? t) - t) * back * (1 - up);
      t += (th.front ?? 0) * Math.max(0, Math.min(1, (q[2] + 0.2) / 0.8)) * up;
      t *= 0.35 + 0.65 * Math.min(1, Math.max(0, (q[1] - hairlineAt({ x: q[0], z: q[2] }, hl)) / 0.35));   // taper into the hairline
      if (style.shape) t = style.shape(q, t, side);
      return t;
  };
  return addGarment(p, spec);
}

// A rigid hair piece in the head's bind space (buns, braids, lengths), using the same strand shader
function headPiece(p, geo, style, name) {
  const g = geo;
  const P = g.attributes.position, n = P.count;
  if (!g.attributes.rest) g.setAttribute("rest", new THREE.BufferAttribute(Float32Array.from(P.array), 3));
  if (!g.attributes.gp) { const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a[i * 4 + 3] = 1; g.setAttribute("gp", new THREE.BufferAttribute(a, 4)); }
  const m = new THREE.Mesh(g, hairMaterial({ ...style, soft: 0.0001 }, p.L));
  m.name = "hair:" + name; m.castShadow = true; m.frustumCulled = false;
  p.headSpace.add(m);
  return m;
}

// Bun: a squashed, lumpy sphere at a point (FU relative to the eyes), radii in metres
export function bun(p, o) {
  const L = p.L, U = L.U, g = new THREE.SphereGeometry(1, 28, 20), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x);
    const lump = 1 + 0.12 * Math.sin(a * 3 + y * 4) + 0.05 * Math.sin(a * 7);
    P.setXYZ(i, x * o.r[0] * lump, y * o.r[1], z * o.r[2] * lump);
  }
  g.computeVertexNormals();
  g.translate(L.E.x + o.at[0] * U, L.E.y + o.at[1] * U, L.E.z + o.at[2] * U);
  return headPiece(p, g, { ...o.style, flow: { back: 0, down: 0, swirl: 1 } }, "bun");
}

// A braid: three twisted lobes along a curve of points (bind space, metres), tapering to a tie
export function braid(p, o) {
  const curve = new THREE.CatmullRomCurve3(o.points.map((v) => new THREE.Vector3(...v)));
  const segs = 90, radial = 10, pos = [], idx = [], r0 = o.radius ?? 0.022;
  for (let s = 0; s <= segs; s++) {
    const u = s / segs, c = curve.getPointAt(u), T = curve.getTangentAt(u);
    const Nn = new THREE.Vector3(0, 0, 1).cross(T).normalize(), Bb = new THREE.Vector3().crossVectors(T, Nn);
    const taper = (u > 0.92 ? 0.45 : 1) * (1 - 0.35 * u) * (u < 0.05 ? 0.8 + u * 4 : 1);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const lobe = 1 + 0.28 * Math.abs(Math.sin(a * 1.5 + u * 60));          // three plaited lobes
      const r = r0 * taper * lobe;
      pos.push(c.x + (Nn.x * Math.cos(a) + Bb.x * Math.sin(a)) * r, c.y + (Nn.y * Math.cos(a) + Bb.y * Math.sin(a)) * r, c.z + (Nn.z * Math.cos(a) + Bb.z * Math.sin(a)) * r);
    }
  }
  for (let s = 0; s < segs; s++) for (let k = 0; k < radial; k++) { const a = s * (radial + 1) + k, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return headPiece(p, g, { ...o.style, flow: { back: 0, down: 1 } }, "braid");
}

// Lengths: a hanging curtain round the back and sides from the cap's lower edge to a given drop (bob, long hair,
// a coily mass). o: { drop (m below the ears), spread (m out at the ends), from/to (angles), bulge, front (fringe drop) }
export function lengths(p, o) {
  const L = p.L, U = L.U, cz = L.E.z - 1.0 * U, cy = L.E.y + 0.3 * U;
  const head = (x, y, z) => {             // head radius in a horizontal direction, from the body's head vertices
    return null;
  };
  const rings = 26, cols = 64, pos = [], idx = [];
  const a0 = o.from ?? -2.2, a1 = o.to ?? 2.2;            // angle range round the head (0 = front)
  const rx = L.earX + (o.thick ?? 0.02), rzF = 1.25 * U, rzB = (L.E.z - L.back) * 0.55 + (o.thick ?? 0.02);
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = cy - v * (0.3 * U + 0.6 * U + (o.drop ?? 0.1));
    for (let c = 0; c <= cols; c++) {
      const a = a0 + (a1 - a0) * (c / cols);
      const front = Math.cos(a) > 0;
      const bul = 1 + (o.bulge ?? 0.15) * Math.sin(v * Math.PI) + (o.spread ?? 0) * v * v / 0.1;
      const x = Math.sin(a) * rx * bul, z = cz + Math.cos(a) * (front ? rzF : rzB) * bul;
      pos.push(x, y + (o.wave ?? 0) * Math.sin(a * 9 + v * 6) * 0.01, z);
    }
  }
  for (let r = 0; r < rings; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return headPiece(p, g, o.style, "lengths");
}

// Clumps: tapered ribbons rooted on the scalp that follow the style's flow, lift off the head and fall a little,
// so the silhouette breaks up and a fringe can come forward. o: { count, length: [min, max] m, width, lift, gravity,
// region(q) → 0..1 density, lengthAt(q) → scale, flow, seed }
export function clumps(p, o) {
  const L = p.L, U = L.U, base = p.base, m = base.body, P = p.bodyPos, BN = p.bodyNormals, hl = o.hairline || {};
  let s = (o.seed ?? 7) >>> 0; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const head = base.boneIndex.get("Head"), cands = [];
  if (o.cap) {
    // root on the finished cap's own surface, away from the hairline
    const S = o.cap.userData.shell;
    for (let w = 0; w < S.nW; w++) {
      if (S.hemD[w] < (o.edge ?? 0.012)) continue;
      const pw = [S.wp[w * 3], S.wp[w * 3 + 1], S.wp[w * 3 + 2]], q = [(pw[0] - L.E.x) / U, (pw[1] - L.E.y) / U, (pw[2] - L.E.z) / U];
      const dens = o.region ? o.region(q, 1) : 1;
      if (dens > 0) cands.push([w, q, dens, pw, [S.wn[w * 3], S.wn[w * 3 + 1], S.wn[w * 3 + 2]]]);
    }
  } else
  for (let i = 0; i < m.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (m.skinIndex[i * 4 + k] === head) w += m.skinWeight[i * 4 + k];
    if (w < 0.8) continue;
    const q = [(P[i * 3] - L.E.x) / U, (P[i * 3 + 1] - L.E.y) / U, (P[i * 3 + 2] - L.E.z) / U];
    const above = q[1] - hairlineAt({ x: q[0], z: q[2] }, hl);
    if (above < 0.12) continue;
    const dens = o.region ? o.region(q, above) : 1;
    if (dens > 0) cands.push([i, q, dens, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [BN[i * 3], BN[i * 3 + 1], BN[i * 3 + 2]]]);
  }
  const fl = o.flow || {}, ctr = new THREE.Vector3(0, L.E.y + 0.6 * U, L.E.z - 1.25 * U);
  const pos = [], gp = [], idx = [];
  const n = new THREE.Vector3(), d = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tmp = new THREE.Vector3();
  for (let k = 0; k < (o.count ?? 200); k++) {
    let pick = null;
    for (let tries = 0; tries < 8 && !pick; tries++) { const cnd = cands[Math.floor(R() * cands.length)]; if (cnd && R() < cnd[2]) pick = cnd; }
    if (!pick) continue;
    const [i, q, , rootP, rootN] = pick;
    n.fromArray(rootN);
    // flow direction, as in the shader
    d.set(0, -(fl.down ?? 0.4), -(fl.back ?? 1));
    if (fl.partK) d.x += Math.sign(q[0] - (fl.part ?? 9)) * fl.partK * Math.min(1, Math.max(0, (q[1] - 0.6) / 0.9));
    if (fl.forward) d.add(tmp.set(0, -0.6, 1).multiplyScalar(fl.forward * Math.min(1, Math.max(0, (q[2] + 0.6) / 0.8)) * Math.min(1, Math.max(0, (q[1] - 0.6) / 0.7))));
    d.addScaledVector(n, -d.dot(n)).normalize();
    d.x += (R() - 0.5) * 0.25; d.z += (R() - 0.5) * 0.15; d.addScaledVector(n, -d.dot(n)).normalize();
    const len = (o.length[0] + R() * (o.length[1] - o.length[0])) * (o.lengthAt ? o.lengthAt(q) : 1);
    const w0 = (o.width ?? 0.016) * (0.7 + R() * 0.6);
    c.fromArray(rootP).addScaledVector(n, o.cap ? -(o.sink ?? 0.004) * (0.5 + R()) : (o.rootLift ?? 0.006) + R() * 0.004);
    const radius0 = c.distanceTo(ctr);
    const segs = o.segs ?? 8, rad = o.rad ?? 7, start = pos.length / 3;
    let lift = (o.lift ?? 0.25) * (0.6 + R() * 0.8);
    const flat = o.flat ?? 0.32, twist0 = (R() - 0.5) * 0.6;
    for (let sg = 0; sg <= segs; sg++) {
      const u = sg / segs;
      b.crossVectors(n, d).normalize();
      const w = w0 * (1 - 0.82 * Math.pow(u, 1.3)) * (sg === segs ? 0.15 : 1);
      const tw = twist0 * u;
      for (let k = 0; k < rad; k++) {
        const a = (k / rad) * Math.PI * 2 + tw;
        const ca = Math.cos(a), sa = Math.sin(a);
        tmp.copy(c).addScaledVector(b, ca * w * 0.5).addScaledVector(n, sa * w * 0.5 * flat + w * 0.5 * flat);
        pos.push(tmp.x, tmp.y, tmp.z);
        gp.push(0, 0, 0, sg === segs ? 0 : 1);
      }
      const step = len / segs;
      tmp.copy(d).addScaledVector(n, lift).add(new THREE.Vector3(0, -(o.gravity ?? 0.35) * u, 0)).normalize();
      c.addScaledVector(tmp, step);
      lift *= 0.55;
      const r = c.distanceTo(ctr);
      if (r < radius0 * 0.985) c.sub(ctr).setLength(radius0 * 0.985).add(ctr);
      n.copy(c).sub(ctr).normalize();
      d.copy(tmp).addScaledVector(n, -tmp.dot(n)).normalize();
    }
    for (let sg = 0; sg < segs; sg++) for (let k = 0; k < rad; k++) {
      const a = start + sg * rad + k, a2 = start + sg * rad + (k + 1) % rad;
      idx.push(a, a2, a + rad, a2, a2 + rad, a + rad);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("rest", new THREE.Float32BufferAttribute(pos.slice(), 3));
  g.setAttribute("gp", new THREE.Float32BufferAttribute(gp, 4));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = hairMaterial({ ...o.style, soft: 0.0001, color: new THREE.Color(o.style.color).multiplyScalar(0.9).getHex() }, L);
  const mesh = new THREE.Mesh(g, mat); mesh.name = "hair:clumps"; mesh.castShadow = true; mesh.frustumCulled = false;
  p.headSpace.add(mesh);
  return mesh;
}
