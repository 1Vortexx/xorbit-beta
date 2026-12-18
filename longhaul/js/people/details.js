// Long Haul – people: garment construction details built along a garment's edges (garments.js exports each shell's
// edge loops): folded collars, belts with loops and a buckle, snaps down a front edge, boot soles with heels.
// Everything is skinned with the weights of the cloth it is sewn to, so it moves with it.
import * as THREE from "three";
import { fabricMaterial, lastHalfW } from "./garments.js";

// one skinned mesh from plain arrays
function skinned(p, data, mat, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(data.pos, 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(data.si, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(data.sw, 4));
  g.setAttribute("rest", new THREE.Float32BufferAttribute(data.rest, 3));
  g.setAttribute("gp", new THREE.Float32BufferAttribute(data.gp, 4));
  g.setAttribute("seam", new THREE.Float32BufferAttribute(data.seam || new Array(data.pos.length / 3 * 4).fill(99), 4));
  g.setIndex(data.idx); g.computeVertexNormals();
  const m = new THREE.SkinnedMesh(g, mat);
  m.name = name; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
  p.group.add(m); m.bind(p.skeleton, new THREE.Matrix4());
  (p.trim ||= []).push(m);
  return m;
}
const newData = () => ({ pos: [], si: [], sw: [], rest: [], gp: [], idx: [] });

// The longest run of a garment's edge loops whose points pass test(frame, pos)
function edgeRun(g, test) {
  const S = g.userData.shell; let best = [];
  for (const lp of g.userData.loops) {
    const ids = lp.ids, ok = ids.map((w) => test(S.frame(w), [S.wp[w * 3], S.wp[w * 3 + 1], S.wp[w * 3 + 2]]));
    // for a closed loop, rotate so a failing point comes first (runs don't wrap)
    let off = 0; if (lp.closed) { const f = ok.indexOf(false); if (f < 0) return { ids, closed: true }; off = f; }
    let run = [];
    for (let k = 0; k < ids.length; k++) { const i = (k + off) % ids.length; if (ok[i]) run.push(ids[i]); else { if (run.length > best.length) best = run; run = []; } }
    if (run.length > best.length) best = run;
  }
  return { ids: best, closed: false };
}
// resample a run of welded ids to even spacing (metres), interpolating position, normal and weights from the nearest
function resample(S, ids, step) {
  const P = ids.map((w) => new THREE.Vector3(S.wp[w * 3], S.wp[w * 3 + 1], S.wp[w * 3 + 2]));
  const out = []; let acc = 0;
  for (let i = 0; i < P.length; i++) {
    if (i === 0 || acc >= step || i === P.length - 1) { out.push(ids[i]); acc = 0; }
    if (i + 1 < P.length) acc += P[i].distanceTo(P[i + 1]);
  }
  return out;
}

// Sweep a closed cross-section along a run. profile: [[u, n], ...] (u along "up", n along the cloth's outward normal),
// shape(t, [u, n]) → [u, n] lets the ends change (collar points). up(frame) → world direction for u.
function sweep(p, g, run, profile, opts, mat, name) {
  const S = g.userData.shell, D = newData(), np = profile.length;
  const ids = resample(S, run.ids, opts.step ?? 0.012);
  const L = ids.length; if (L < 2) return null;
  const n = new THREE.Vector3(), u = new THREE.Vector3(), b = new THREE.Vector3(), tan = new THREE.Vector3();
  for (let i = 0; i < L; i++) {
    const w = ids[i], t = i / (L - 1), f = S.frame(w);
    b.set(S.wp[w * 3], S.wp[w * 3 + 1], S.wp[w * 3 + 2]);
    n.set(S.wn[w * 3], S.wn[w * 3 + 1], S.wn[w * 3 + 2]);
    const a = ids[Math.max(0, i - 1)], c = ids[Math.min(L - 1, i + 1)];
    tan.set(S.wp[c * 3] - S.wp[a * 3], S.wp[c * 3 + 1] - S.wp[a * 3 + 1], S.wp[c * 3 + 2] - S.wp[a * 3 + 2]).normalize();
    u.copy(opts.up ? opts.up(f, n, tan) : new THREE.Vector3(0, 1, 0));
    u.addScaledVector(n, -u.dot(n)).normalize();
    const [si, sw] = S.wTop[w], r = S.rest(w);
    for (let k = 0; k < np; k++) {
      const [pu, pn] = opts.shape ? opts.shape(t, profile[k], k) : profile[k];
      D.pos.push(b.x + u.x * pu + n.x * pn, b.y + u.y * pu + n.y * pn, b.z + u.z * pu + n.z * pn);
      D.si.push(...si); D.sw.push(...sw);
      D.rest.push(r[0] + u.x * pu + n.x * pn, r[1] + u.y * pu + n.y * pn, r[2] + u.z * pu + n.z * pn);
      const limb = f.part === 0 || f.part === 5 ? 0 : f.part;
      D.gp.push(f.th, limb ? f.t : f.y, limb, 1);
    }
  }
  const segs = run.closed ? L : L - 1;
  for (let i = 0; i < segs; i++) for (let k = 0; k < np; k++) {
    const a = i * np + k, a2 = i * np + (k + 1) % np, c = ((i + 1) % L) * np + k, c2 = ((i + 1) % L) * np + (k + 1) % np;
    D.idx.push(a, c, a2, a2, c, c2);
  }
  if (!run.closed) for (const i of [0, L - 1]) for (let k = 1; k + 1 < np; k++) {           // cap the ends
    const o = i * np; if (i === 0) D.idx.push(o, o + k + 1, o + k); else D.idx.push(o, o + k, o + k + 1);
  }
  return skinned(p, D, mat, name);
}

// A rigid little part (snap, buckle, eyelet) placed at a shell point, oriented to its normal, skinned like the cloth
function stamp(D, S, w, geo, offset = 0, upHint = new THREE.Vector3(0, 1, 0), extra = new THREE.Vector3()) {
  const b = new THREE.Vector3(S.wp[w * 3], S.wp[w * 3 + 1], S.wp[w * 3 + 2]), n = new THREE.Vector3(S.wn[w * 3], S.wn[w * 3 + 1], S.wn[w * 3 + 2]);
  const u = upHint.clone().addScaledVector(n, -upHint.dot(n)).normalize(), x = new THREE.Vector3().crossVectors(u, n);
  const M = new THREE.Matrix4().makeBasis(x, u, n).setPosition(b.addScaledVector(n, offset).add(extra));
  const P = geo.attributes.position, o = D.pos.length / 3, v = new THREE.Vector3(), [si, sw] = S.wTop[w], r = S.rest(w), f = S.frame(w);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(M);
    D.pos.push(v.x, v.y, v.z); D.si.push(...si); D.sw.push(...sw); D.rest.push(r[0] + v.x - b.x, r[1] + v.y - b.y, r[2] + v.z - b.z);
    D.gp.push(f.th, f.y, 0, 1);
  }
  for (const k of geo.index.array) D.idx.push(o + k);
}

// ---------------------------------------------------------------- trims
// Folded shirt/jacket collar along a neckline: a stand that rises up the neck and a fall that folds back down over it,
// lengthening into points at the front ends of an open collar.
export function collar(p, g, o = {}) {
  const neckY = new THREE.Vector3().setFromMatrixPosition(p.bindWorld.neck_01).y;
  const run = edgeRun(g, (f, pos) => pos[1] > neckY - (o.reach ?? 0.03) && Math.abs(pos[0]) < 0.13);
  const H = o.stand ?? 0.03, Fl = o.fall ?? 0.042, T = o.thick ?? 0.0035;
  const prof = [[0, 0], [H, 0.001], [H + 0.006, 0.006], [H - Fl * 0.55, 0.014], [H - Fl, 0.018], [H - Fl + 0.002, 0.018 - T],
    [H - Fl * 0.55 + 0.001, 0.014 - T], [H + 0.002, 0.006 - T * 0.3], [H - 0.003, T], [0, T]];
  const mat = fabricMaterial({ ...g.userData.shell.spec, decals: [], id: "collar" });
  return sweep(p, g, run, prof, {
    step: 0.01,
    shape: (t, [u, n], k) => {
      const end = Math.max(0, 1 - Math.min(t, 1 - t) / 0.12);        // the open front ends
      const fall = k >= 3 && k <= 6;
      return [u - (fall ? (o.points ?? 0.02) * end * end : 0), n + (fall ? 0.004 * end : 0)];
    },
  }, mat, "trim:collar");
}

// Belt round a waistband: a leather strap, a buckle at the front and loops sewn to the trousers
export function belt(p, g, o = {}) {
  const run = edgeRun(g, (f, pos) => f.part === 0 && pos[1] > 0.7);
  const W = o.width ?? 0.035, T = o.thick ?? 0.004, drop = o.drop ?? 0.006, gap = 0.0025;
  const prof = [[-drop - W, gap], [-drop, gap], [-drop, gap + T], [-drop - W, gap + T]];
  const leather = fabricMaterial({ id: "belt", fabric: { type: "leather", color: o.color ?? 0x3a2618, hem: 0.004, stitchColor: 0x8a6a48, stitch: 0.6 }, decals: [], dirt: 0.15, wear: 0.35 });
  const strap = sweep(p, g, { ids: run.ids, closed: true }, prof, { step: 0.012 }, leather, "trim:belt");
  // buckle and loops
  const S = g.userData.shell, D = newData(), ids = run.ids;
  const pick = (ang) => ids.reduce((best, w) => (Math.abs(S.frame(w).th - ang) < Math.abs(S.frame(best).th - ang) ? w : best), ids[0]);
  const frame = new THREE.BoxGeometry(0.046, W + 0.008, 0.005), hole = new THREE.BoxGeometry(0.03, W - 0.008, 0.007);
  const metal = new THREE.MeshStandardMaterial({ color: o.buckle ?? 0x9a958c, metalness: 0.85, roughness: 0.35 });
  const front = pick(0);
  const Db = newData(); stamp(Db, S, front, frame, gap + T + 0.002, undefined, new THREE.Vector3(0, -drop - W / 2, 0));
  const buckle = skinned(p, Db, metal, "trim:buckle");
  for (const ang of o.loops ?? [-2.6, -1.55, -0.75, 0.75, 1.55, 2.6, Math.PI]) {
    stamp(D, S, pick(ang), new THREE.BoxGeometry(0.012, W + 0.012, 0.004), gap + T + 0.0015, undefined, new THREE.Vector3(0, -drop - W / 2, 0));
  }
  const loopMat = fabricMaterial({ ...S.spec, decals: [], id: "beltloops" });
  skinned(p, D, loopMat, "trim:beltloops");
  return strap;
}

// Snaps (or buttons) down a front edge: o.side = -1 (the person's right edge) | 1, spacing in metres
export function snaps(p, g, o = {}) {
  const S = g.userData.shell, side = o.side ?? -1, sh = new THREE.Vector3().setFromMatrixPosition(p.bindWorld.neck_01).y;
  const run = edgeRun(g, (f, pos) => f.part === 0 && pos[2] > 0 && Math.sign(pos[0]) === side && Math.abs(pos[0]) < 0.14 && pos[1] < sh - 0.03);
  const ids = resample(S, run.ids, o.spacing ?? 0.08).slice(o.skipTop ?? 0, o.count ? (o.skipTop ?? 0) + o.count : undefined);
  const D = newData(), cap = new THREE.CylinderGeometry(0.0075, 0.0085, 0.0035, 16).rotateX(Math.PI / 2);
  for (const w of ids) stamp(D, S, w, cap, 0.002, undefined, new THREE.Vector3(side * (o.inset ?? 0.014), 0, 0));
  return skinned(p, D, new THREE.MeshStandardMaterial({ color: o.color ?? 0x8f8a7e, metalness: 0.8, roughness: 0.4 }), "trim:snaps");
}

// Boot soles from the boot last's own footprint (garments.js): a rubber sole with a welt round the upper and a raised
// stacked heel, each point skinned like the nearest bit of boot
export function soles(p, g, o = {}) {
  const S = g.userData.shell, D = newData(), lasts = g.userData.lasts || [];
  for (const L of lasts) {
    const near = (x, z) => { let best = -1, bd = 1e9; for (let w = 0; w < S.nW; w++) { if (S.frame(w).part !== L.part) continue; const d = (S.wp[w * 3] - x) ** 2 + (S.wp[w * 3 + 2] - z) ** 2 + S.wp[w * 3 + 1] ** 2 * 0.3; if (d < bd) { bd = d; best = w; } } return best; };
    const ring = [], N = 22, welt = o.welt ?? 0.004;
    // the finished boot's own outline near the ground, per side, in bins along the foot
    const ext = Array.from({ length: N + 1 }, () => [0, 0]); let zf = -1e9, zb = 1e9;
    for (let w = 0; w < S.nW; w++) {
      if (S.frame(w).part !== L.part || S.wp[w * 3 + 1] > L.sole + (L.zH + (L.zT - L.zH) * 0.3 > S.wp[w * 3 + 2] ? L.heel : 0) + (o.reach ?? 0.008)) continue;
      const s = (S.wp[w * 3 + 2] - L.zH) / (L.zT - L.zH), k = Math.round(Math.max(0, Math.min(1, s)) * N), dx = S.wp[w * 3] - L.cx;
      if (dx > 0) ext[k][0] = Math.max(ext[k][0], dx); else ext[k][1] = Math.max(ext[k][1], -dx);
      zf = Math.max(zf, S.wp[w * 3 + 2]); zb = Math.min(zb, S.wp[w * 3 + 2]);
    }
    for (let k = 0; k <= N; k++) for (const sd of [0, 1]) if (!ext[k][sd]) ext[k][sd] = lastHalfW(L.W0, k / N) * 0.8;
    for (let it = 0; it < 2; it++) for (let k = 1; k < N; k++) for (const sd of [0, 1]) ext[k][sd] = Math.max(ext[k][sd], (ext[k - 1][sd] + ext[k + 1][sd]) / 2);
    for (let k = 0; k <= N; k++) { const s = k / N; ring.push([s, 1]); }
    for (let k = N; k >= 0; k--) { const s = k / N; ring.push([s, -1]); }
    const o0 = D.pos.length / 3, M = ring.length;
    for (const [s, side] of ring) {
      const k0 = Math.round(s * N), z0 = zb > -1e8 ? zb : L.zH, z1 = zf > -1e8 ? zf : L.zT, z = z0 + s * (z1 - z0) + (s === 1 ? welt : s === 0 ? -welt * 0.5 : 0), x = L.cx + side * (ext[k0][side > 0 ? 0 : 1] + welt * (s < 0.1 ? 0.4 : 1));
      const top = L.sole + (s < 0.3 ? L.heel : 0) + 0.001;
      const [si, sw] = S.wTop[near(x, z)];
      for (const [y, bev] of [[0, 0.002], [0.003, 0], [top, 0]]) {
        const xx = L.cx + (x - L.cx) * (1 - bev / Math.max(0.01, Math.abs(x - L.cx)));
        D.pos.push(xx, y, z); D.si.push(...si); D.sw.push(...sw); D.rest.push(xx, y, z); D.gp.push(0, y, 0, 1);
      }
    }
    for (let k = 0; k < M; k++) { const a = o0 + k * 3, b = o0 + ((k + 1) % M) * 3; for (const r of [0, 1]) D.idx.push(a + r, a + r + 1, b + r, a + r + 1, b + r + 1, b + r); }
    // bottom and top faces (fans from the centre of the footprint)
    for (const [r, flip] of [[0, true], [2, false]]) {
      const c = D.pos.length / 3, zc = (L.zH + L.zT) / 2, [si, sw] = S.wTop[near(L.cx, zc)];
      D.pos.push(L.cx, r === 0 ? 0 : L.sole, zc); D.si.push(...si); D.sw.push(...sw); D.rest.push(L.cx, 0, zc); D.gp.push(0, 0, 0, 1);
      for (let k = 0; k < M; k++) { const a = o0 + k * 3 + r, b = o0 + ((k + 1) % M) * 3 + r; if (flip) D.idx.push(c, a, b); else D.idx.push(c, b, a); }
    }
    // heel breast: the front face of the heel block
  }
  return skinned(p, D, fabricMaterial({ id: "sole", fabric: { type: "rubber", color: o.color ?? 0x241e1a, hem: 0.002, rough: 0.85 }, decals: [], dirt: 0.12 }), "trim:soles");
}

// Laces: eyelets either side of the instep and a lace criss-crossing between them, tied at the top
export function laces(p, g, o = {}) {
  const S = g.userData.shell, D = newData(), Dm = newData(), lasts = g.userData.lasts || [];
  for (const L of lasts) {
    // the top of the boot along its centre line, from the toe cap back to the shaft
    const rows = o.rows ?? 5, s0 = o.from ?? 0.42, s1 = o.to ?? 0.74, pts = [];
    for (let r = 0; r < rows; r++) {
      const s = s0 + (s1 - s0) * (r / (rows - 1)), z = L.zH + s * (L.zT - L.zH);
      let best = -1, by = -1e9;
      for (let w = 0; w < S.nW; w++) { if (S.frame(w).part !== L.part) continue; if (Math.abs(S.wp[w * 3 + 2] - z) > 0.01 || Math.abs(S.wp[w * 3] - L.cx) > 0.02) continue; if (S.wp[w * 3 + 1] > by) { by = S.wp[w * 3 + 1]; best = w; } }
      if (best >= 0) pts.push(best);
    }
    const gap = o.gap ?? 0.011;
    const eye = new THREE.TorusGeometry(0.0032, 0.0011, 6, 12);
    for (const w of pts) for (const sd of [-1, 1]) stamp(Dm, S, w, eye, 0.0012, new THREE.Vector3(0, 0, 1), new THREE.Vector3(sd * gap, 0, 0));
    for (let r = 0; r + 1 < pts.length; r++) for (const sd of [-1, 1]) {
      const a = pts[r], b = pts[r + 1];
      const A = new THREE.Vector3(S.wp[a * 3] + sd * gap, S.wp[a * 3 + 1] + 0.003, S.wp[a * 3 + 2]), B = new THREE.Vector3(S.wp[b * 3] - sd * gap, S.wp[b * 3 + 1] + 0.003, S.wp[b * 3 + 2]);
      const len = A.distanceTo(B), cyl = new THREE.CylinderGeometry(0.0013, 0.0013, len, 5).rotateZ(Math.PI / 2);
      const dir = B.clone().sub(A).normalize(), mid = A.clone().add(B).multiplyScalar(0.5);
      const M = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)).setPosition(mid);
      const P = cyl.attributes.position, o0 = D.pos.length / 3, v = new THREE.Vector3(), [si, sw] = S.wTop[a];
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); D.pos.push(v.x, v.y, v.z); D.si.push(...si); D.sw.push(...sw); D.rest.push(v.x, v.y, v.z); D.gp.push(0, v.y, 0, 1); }
      for (const k of cyl.index.array) D.idx.push(o0 + k);
    }
  }
  skinned(p, Dm, new THREE.MeshStandardMaterial({ color: 0x8a7d62, metalness: 0.75, roughness: 0.45 }), "trim:eyelets");
  return skinned(p, D, fabricMaterial({ id: "laces", fabric: { type: "cotton", color: o.color ?? 0x2b2219, hem: 0.0001 }, decals: [], dirt: 0.2 }), "trim:laces");
}

// Put an outfit on and finish it: garments innermost-first, then each garment's trim (spec.trim)
import { dress } from "./garments.js";
const TRIM = { collar, belt, snaps, soles, laces };
export function wear(p, list) {
  const meshes = dress(p, list).filter(Boolean);
  for (const g of meshes) for (const t of g.userData.shell.spec.trim || []) {
    const [name, opts] = Array.isArray(t) ? t : [t, {}];
    TRIM[name]?.(p, g, opts);
  }
  // trim takes the garment's sway so collars and hems move together
  for (const m of p.trim || []) if (m.material.userData?.u?.uSwayP) m.material.userData.u.uSwayP.value.y = 0;
  return meshes;
}
