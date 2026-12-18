// Long Haul – people: skin, eyes and brows. The base texture only lends its fine detail (pores, creases, knuckles):
// tone, lips, flush, under-eye shadow, stubble, freckles, moles, scars, bruises and grime are painted per person in
// the bind-pose space of their own face (landmarks from shape.js), so they stay put as the body moves.
import * as THREE from "three";

export const NOISE = /* glsl */`
float ph_h13(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ph_n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ph_h13(i), ph_h13(i + vec3(1,0,0)), f.x), mix(ph_h13(i + vec3(0,1,0)), ph_h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(ph_h13(i + vec3(0,0,1)), ph_h13(i + vec3(1,0,1)), f.x), mix(ph_h13(i + vec3(0,1,1)), ph_h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float ph_fbm(vec3 x){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * ph_n3(x); x *= 2.03; a *= 0.5; } return s; }
// dots: cells of size 1, one dot per cell with probability p, radius r (cell units); returns 0..1 coverage
float ph_dots(vec3 x, float p, float r){ vec3 i = floor(x), f = fract(x); float best = 0.0;
  for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    vec3 c = i + o - 0.5 + 0.0; float h = ph_h13(c + 7.1); if (h > p) continue;
    vec3 cp = c + 0.5 + (vec3(ph_h13(c + 1.3), ph_h13(c + 2.7), ph_h13(c + 4.1)) - 0.5) * 0.6;
    float d = length(x - cp); best = max(best, smoothstep(r, r * 0.55, d)); }
  return best; }
`;

const lin = (hex) => new THREE.Color(hex);   // THREE.Color takes sRGB hex and stores linear

// skin: { tone, lips, blush, flush (redness of nose/ears), freckles: {amount, color, body}, stubble: {amount, color},
//   underEye, moles: [[x,y,z] FU], scars: [{p:[x,y,z] m, r, len, dir}], age (0..1 wrinkle depth), muscleNormal }
export function skinMaterial(base, L, skin) {
  const maps = base.body.maps;
  const mat = new THREE.MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.roughnessMap, roughness: 1, metalness: 0 });
  mat.name = "skin";
  const s = skin || {};
  const U = {
    uTone: { value: lin(s.tone ?? 0xc99a78) }, uLip: { value: lin(s.lips ?? 0xb0605a) }, uBlush: { value: s.blush ?? 0.35 },
    uFlush: { value: s.flush ?? 0.3 }, uUnder: { value: s.underEye ?? 0.25 },
    uFreck: { value: new THREE.Vector3(s.freckles?.amount ?? 0, s.freckles?.body ?? 0, s.freckles?.size ?? 1) }, uFreckCol: { value: lin(s.freckles?.color ?? 0x8a5236) },
    uStub: { value: s.stubble?.amount ?? 0 }, uStubCol: { value: lin(s.stubble?.color ?? 0x2a2018) },
    uE: { value: L.E.clone() }, uU: { value: L.U }, uMouth: { value: new THREE.Vector4(L.mouth.y, L.lipZ, L.cornerX, L.chinBottom.y) },
    uNose: { value: L.nose.clone() }, uEyeX: { value: (L.eyeL.x - L.E.x) },
    uMoles: { value: Array.from({ length: 6 }, (_, i) => new THREE.Vector4(...(s.moles?.[i] || [0, 0, 0]), s.moles?.[i] ? 1 : 0)) },
    uScars: { value: Array.from({ length: 4 }, (_, i) => { const c = s.scars?.[i]; return new THREE.Vector4(...(c ? c.p : [0, 0, 0]), c ? c.r : 0); }) },
    uScarDir: { value: Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(s.scars?.[i]?.dir || [1, 0, 0]), s.scars?.[i]?.len || 0)) },
    uBruise: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uDirt: { value: 0 }, uPale: { value: s.pale ?? 0 }, uAge: { value: s.age ?? 0 },
    uMuscleN: { value: s.muscleNormal ?? 0.35 }, uFaceDetail: { value: s.faceDetail ?? 1 }, uSweat: { value: 0 },
    // painted brows: thickness (FU), arch (FU), length (FU), density 0..1; inner start x, base height
    uBrow: { value: new THREE.Vector4(s.brow?.thick ?? 0.1, s.brow?.arch ?? 0.06, s.brow?.length ?? 0.85, s.brow?.density ?? 0.85) },
    uBrow2: { value: new THREE.Vector4(s.brow?.inner ?? 0.17, s.brow?.y ?? 0.42, s.brow?.tilt ?? 0.0, s.brow?.on === false ? 0 : 1) },
    uBrowCol: { value: lin(s.brow?.color ?? 0x2a1f18) },
  };
  mat.userData.u = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 rest;\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vRest;
uniform vec3 uTone, uLip, uFreck, uFreckCol, uStubCol, uE, uNose; uniform float uBlush, uFlush, uUnder, uStub, uU, uEyeX, uDirt, uPale, uAge, uMuscleN, uFaceDetail, uSweat;
uniform vec4 uMouth, uBrow, uBrow2; uniform vec3 uBrowCol; uniform vec4 uMoles[6]; uniform vec4 uScars[4]; uniform vec4 uScarDir[4]; uniform vec4 uBruise[4];
${NOISE}
float blob(vec3 q, vec3 c, vec3 r){ vec3 d = (q - c) / r; return max(0.0, 1.0 - dot(d, d)); }
float scarK = 0.0;`)
      .replace("#include <map_fragment>", `
  vec3 q = (vRest - uE) / uU;                               // face units
  vec4 tA = texture2D(map, vMapUv), tB = textureLod(map, vMapUv, 5.5);
  float det = clamp(dot(tA.rgb, vec3(0.3, 0.59, 0.11)) / max(0.02, dot(tB.rgb, vec3(0.3, 0.59, 0.11))), 0.55, 1.5);
  vec3 tone = mix(uTone, vec3(dot(uTone, vec3(0.3, 0.59, 0.11))) * vec3(0.95, 0.97, 1.0), uPale);
  float head = smoothstep(-2.6, -2.1, q.y);
  vec3 col = tone * pow(det, 1.35 * mix(1.0, uFaceDetail, head));
  float front = smoothstep(-1.3, -0.6, q.z);
  // warmth: cheeks, nose, ears, lips; cooler under the eyes and along the jaw
  float my = (uMouth.x - uE.y) / uU, cx = uMouth.z / uU, lz = (uMouth.y - uE.z) / uU;
  float cheeks = (blob(q, vec3(0.72, -0.72, 0.25), vec3(0.5, 0.42, 0.7)) + blob(q, vec3(-0.72, -0.72, 0.25), vec3(0.5, 0.42, 0.7)));
  float noseR = blob(q, (uNose - uE) / uU, vec3(0.28, 0.28, 0.35)) + blob(q, vec3(0.0, 0.25, 0.2), vec3(0.6, 0.4, 0.5)) * 0.0;
  float ears = smoothstep(1.1, 1.3, abs(q.x)) * blob(q, vec3(0.0, -0.4, -1.4), vec3(2.0, 0.8, 0.8));
  vec3 red = vec3(0.75, 0.22, 0.18);
  col = mix(col, col * (0.7 + red), clamp(cheeks * uBlush * 0.55 + noseR * uFlush * 0.6 + ears * uFlush * 0.5, 0.0, 0.6) * head);
  float under = blob(vec3(abs(q.x), q.y, q.z), vec3(uEyeX / uU, -0.3, 0.1), vec3(0.42, 0.17, 0.5));
  col *= 1.0 - under * uUnder * 0.45 * head;
  col = mix(col, col * vec3(0.92, 0.85, 0.92), under * uUnder * 0.6 * head);
  // lids: a touch darker and pinker
  float lids = blob(vec3(abs(q.x), q.y, q.z), vec3(uEyeX / uU, 0.17, 0.25), vec3(0.4, 0.13, 0.5));
  col = mix(col, col * vec3(0.85, 0.72, 0.72), lids * 0.5 * head);
  // lips (upper lip narrower at the corners), and the inside of the mouth
  float ex = clamp(q.x / cx, -1.5, 1.5);
  float upT = 0.16 - 0.07 * ex * ex, loT = 0.21 - 0.1 * ex * ex;
  float lipU = smoothstep(0.0, 0.03, q.y - my) * smoothstep(upT, upT - 0.05, q.y - my);
  float lipL = smoothstep(0.0, 0.03, my - q.y) * smoothstep(loT, loT - 0.06, my - q.y);
  float lip = max(lipU, lipL) * smoothstep(1.05, 0.8, abs(ex)) * smoothstep(lz - 0.5, lz - 0.25, q.z) * head;
  col = mix(col, mix(col, uLip, 0.75) * pow(det, 1.1), lip * 0.7);
  float inner = smoothstep(lz - 0.12, lz - 0.2, q.z) * smoothstep(0.12, 0.03, abs(q.y - my)) * smoothstep(1.0, 0.85, abs(ex)) * head;
  col = mix(col, vec3(0.09, 0.03, 0.03), inner);
  // stubble: the beard area below the cheekbones, round the mouth, onto the throat
  float beardTop = -0.62 - 0.25 * smoothstep(0.4, 1.0, abs(q.x));
  float beard = smoothstep(beardTop, beardTop - 0.18, q.y) * smoothstep((uMouth.w - uE.y) / uU - 1.1, (uMouth.w - uE.y) / uU - 0.4, q.y);
  beard *= front * (1.0 - lip) * (1.0 - smoothstep(0.4, 0.15, abs(q.y - my) + 0.0) * smoothstep(0.9, 0.7, abs(ex)) * 0.0);
  beard *= (1.0 - smoothstep(1.2, 1.35, abs(q.x))) * head * step((uMouth.w - uE.y) / uU - 1.0, q.y);
  float spx = length(fwidth(vRest));
  float hairs = ph_dots(vRest * 3400.0, 0.7, 0.36) * smoothstep(0.0009, 0.0002, spx);
  float shadow = ph_fbm(vRest * 180.0) * 0.4 + 0.6;
  col = mix(col, mix(col, uStubCol, 0.55) , beard * uStub * shadow * 0.75);
  col = mix(col, uStubCol, beard * hairs * smoothstep(0.0, 0.35, uStub) * 0.35);
  // freckles: across the nose and cheeks; optionally shoulders and arms
  float fz = blob(q, vec3(0.0, -0.45, 0.4), vec3(1.25, 0.55, 0.8));
  float fb = (1.0 - head) * uFreck.y;
  float fr = ph_dots(vRest * (900.0 / uFreck.z), 0.55, 0.38) * (0.6 + 0.4 * ph_n3(vRest * 300.0));
  col = mix(col, col * uFreckCol / max(0.05, dot(uTone, vec3(0.33))) * 0.55, fr * clamp(fz * uFreck.x * 1.4 * head + fb, 0.0, 0.85));
  // brows: a tapered arch of short hairs angled up and out from the inner end
  if (uBrow2.w > 0.5) {
    float bx = abs(q.x) - uBrow2.x, u = bx / uBrow.z;
    if (u > -0.08 && u < 1.08 && q.z > -0.4) {
      float cy = uBrow2.y + uBrow.y * sin(clamp(u, 0.0, 1.0) * 3.14159 * 0.8) - uBrow2.z * u;
      float th = uBrow.x * (1.0 - 0.55 * smoothstep(0.3, 1.0, u)) * (0.75 + 0.25 * smoothstep(-0.08, 0.1, u));
      float dy = (q.y - cy) / th;
      float shape = smoothstep(1.0, 0.55, abs(dy)) * smoothstep(-0.08, 0.06, u) * smoothstep(1.08, 0.9, u);
      // hairs: short strokes leaning outward, denser at the centre line
      vec2 hs = vec2(bx * 140.0 + q.y * 70.0 * (0.3 + u), q.y * 22.0 - bx * 6.0);
      float hair = smoothstep(0.3, 0.8, ph_n3(vec3(hs, 4.0)) * 0.6 + ph_n3(vec3(hs * 2.3, 9.0)) * 0.4 + 0.3 * (1.0 - abs(dy)));
      float bm = shape * mix(0.45, 1.0, hair) * uBrow.w;
      col = mix(col, uBrowCol, clamp(bm, 0.0, 0.92));
    }
  }
  // moles
  for (int i = 0; i < 6; i++) { if (uMoles[i].w < 0.5) continue; float d = length(q - uMoles[i].xyz); col = mix(col, col * vec3(0.38, 0.27, 0.22), smoothstep(0.045, 0.03, d)); }
  // scars: a raised, paler, pinker line or patch (absolute positions, metres)
  for (int i = 0; i < 4; i++) { if (uScars[i].w <= 0.0) continue;
    vec3 d = vRest - uScars[i].xyz; float along = dot(d, uScarDir[i].xyz); vec3 perp = d - along * uScarDir[i].xyz;
    float k = smoothstep(uScars[i].w, uScars[i].w * 0.4, length(perp)) * smoothstep(uScarDir[i].w * 0.5 + 0.002, uScarDir[i].w * 0.5 - 0.004, abs(along));
    scarK = max(scarK, k); }
  col = mix(col, col * vec3(1.15, 0.95, 0.95) + vec3(0.06, 0.02, 0.02), scarK * 0.75);
  // bruises
  for (int i = 0; i < 4; i++) { if (uBruise[i].w <= 0.0) continue; float d = length(vRest - uBruise[i].xyz) / uBruise[i].w;
    col = mix(col, col * vec3(0.55, 0.42, 0.55), smoothstep(1.0, 0.3, d + ph_n3(vRest * 400.0) * 0.3) * 0.75); }
  // grime from the road
  float g = smoothstep(0.45, 0.8, ph_fbm(vRest * 38.0 + 3.0)) * uDirt;
  col = mix(col, col * vec3(0.62, 0.55, 0.47), g);
  vec4 diffuseColor2 = vec4(col, 1.0);
  diffuseColor *= diffuseColor2;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor * 0.95 - lip * 0.25 - uSweat * 0.3 + scarK * 0.1, 0.25, 1.0);`)
      .replace("#include <normal_fragment_maps>", `
  vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
  float body = 1.0 - smoothstep(-2.6, -2.1, (vRest.y - uE.y) / uU);
  mapN.xy *= normalScale * mix((1.0 + uAge * 0.6) * uFaceDetail, uMuscleN, body) * (1.0 - scarK * 0.5);
  normal = normalize(tbn * mapN);`);
  };
  mat.customProgramCacheKey = () => "ph-skin-1";
  return mat;
}

export function eyeMaterial(base, eye) {
  const mat = new THREE.MeshPhysicalMaterial({ map: base.eyes.maps.map, roughness: eye?.roughness ?? .12,
    clearcoat: eye?.clearcoat ?? 1, clearcoatRoughness: .05 });
  mat.name = "eye";
  const U = { uIris: { value: lin(eye?.iris ?? 0x5a3a22) }, uGlow: { value: 0 }, uGlowCol: { value: lin(0x6fd3c4) }, uSclera: { value: lin(eye?.sclera ?? 0xe9e4da) } };
  mat.userData.u = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uIris, uGlowCol, uSclera; uniform float uGlow;")
      .replace("#include <map_fragment>", `
  vec4 tE = texture2D(map, vMapUv);
  float dI = length(vMapUv - 0.5);
  float iris = smoothstep(0.107, 0.097, dI), pupil = smoothstep(0.042, 0.034, dI);
  float l = dot(tE.rgb, vec3(0.3, 0.59, 0.11));
  vec3 ic = uIris * (0.55 + 1.6 * l) * (0.85 + 0.3 * smoothstep(0.1, 0.05, dI));
  vec3 eyeCol = mix(uSclera * (0.75 + 0.25 * smoothstep(0.3, 0.12, dI)), ic, iris);
  eyeCol = mix(eyeCol, vec3(0.01), pupil);
  eyeCol = mix(eyeCol, tE.rgb, smoothstep(0.85, 1.0, max(tE.r, max(tE.g, tE.b))) * iris);   // keep the catchlight
  diffuseColor.rgb *= eyeCol;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  totalEmissiveRadiance += uGlowCol * uGlow * (iris * (1.0 - pupil) * 3.0 + 0.15);`);
  };
  mat.customProgramCacheKey = () => "ph-eye-1";
  return mat;
}

// Brows (and the pack's hair meshes): the texture's strands, tinted
export function browMaterial(map, color) {
  const mat = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(color ?? 0x2a1f18), roughness: 0.7, alphaTest: 0.45, side: THREE.DoubleSide });
  mat.name = "brow";
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `
  vec4 tH = texture2D(map, vMapUv);
  float lH = dot(tH.rgb, vec3(0.33));
  diffuseColor.rgb *= 0.4 + 1.0 * lH; diffuseColor.a *= tH.a;`);
  };
  mat.customProgramCacheKey = () => "ph-brow-1";
  return mat;
}
