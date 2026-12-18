import * as THREE from "three";

// CC0 surface maps. Keep one texture per file so scenery, props and vehicle parts can share GPU memory.
const base = new URL("../assets/textures/pbr/", import.meta.url);
const maps = new Map();
const materials = new Map();

export function surfaceMap(surface, channel) {
  if (typeof Image === "undefined") return null;
  const key = surface + "/" + channel;
  if (!maps.has(key)) {
    const texture = new THREE.TextureLoader().load(new URL(key + ".jpg", base).href);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    if (channel === "c") texture.colorSpace = THREE.SRGBColorSpace;
    maps.set(key, texture);
  }
  return maps.get(key);
}

const finishes = {
  concrete: { size: [1.5, 1.5], normal: 0.75, rough: 0.92 },
  brick: { size: [2.4, 1.2], normal: 0.84, rough: 0.94 },
  stucco: { size: [2.4, 2.4], normal: 0.72, rough: 0.94 },
  wood: { size: [0.62, 1.7], normal: 0.9, rough: 0.86 },
  metal: { size: [0.75, 1.25], normal: 0.62, rough: 0.8, metalness: 0.28 },
  roofmetal: { size: [1.55, 1.55], normal: 0.77, rough: 0.85, metalness: 0.24 },
  terrazzo: { size: [2.6, 2.6], normal: 0.6, rough: 0.78 },
  gravel: { source: "dg", size: [3, 1.5], normal: 0.8, rough: 0.99 },
  grass: { size: [2.5, 2.5], normal: 0.67, rough: 0.98 },
};

// Box UVs based on actual dimensions. Town batching folds the size into instanceMatrix,
// while an unbatched box already has its dimensions in its vertex positions.
const metricUV = `
  mat4 surfaceMatrix = modelMatrix;
  #ifdef USE_INSTANCING
    surfaceMatrix *= instanceMatrix;
  #endif
  vec3 metres = position * vec3(length(surfaceMatrix[0].xyz), length(surfaceMatrix[1].xyz), length(surfaceMatrix[2].xyz));
  vec3 axis = abs(normal);
  vec2 surfaceUv = axis.y > 0.5 ? vec2(metres.x, -metres.z * sign(normal.y))
    : axis.x > 0.5 ? vec2(-metres.z * sign(normal.x), metres.y)
    : vec2(metres.x * sign(normal.z), metres.y);
  surfaceUv /= surfaceRepeat;
  #ifdef USE_MAP
    vMapUv = surfaceUv;
  #endif
  #ifdef USE_NORMALMAP
    vNormalMapUv = surfaceUv;
  #endif
  #ifdef USE_ROUGHNESSMAP
    vRoughnessMapUv = surfaceUv;
  #endif
`;

export function boxSurface(kind, color = 0xffffff) {
  const key = kind + ":" + color;
  if (materials.has(key)) return materials.get(key);
  const finish = finishes[kind];
  const source = finish.source ?? kind;
  const material = new THREE.MeshStandardMaterial({
    name: "Weathered " + kind,
    color,
    map: surfaceMap(source, "c"),
    normalMap: surfaceMap(source, "n"),
    roughnessMap: surfaceMap(source, "r"),
    normalScale: new THREE.Vector2(finish.normal, finish.normal),
    roughness: finish.rough,
    metalness: finish.metalness ?? 0,
  });
  material.userData.shared = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.surfaceRepeat = { value: new THREE.Vector2(...finish.size) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec2 surfaceRepeat;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\n" + metricUV);
    shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.49, 1.0, roughnessFactor);");
  };
  materials.set(key, material);
  return material;
}
