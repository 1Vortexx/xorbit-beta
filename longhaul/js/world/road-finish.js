import * as THREE from "three";
import { origin } from "../core/origin.js";
import { surfaceMap } from "../surfaces.js";

export const roadWetness = { value: 0 };

// 400 m is divisible by both texture repeats and by the floating-origin snap interval.
// Keep UVs small on long runs, with the same projection on adjoining segments and chunks.
const projection = `
  vec4 roadPoint = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    roadPoint = instanceMatrix * roadPoint;
  #endif
  vRoadPoint = (modelMatrix * roadPoint).xz + mod(roadOrigin.xz, 400.0);
`;

export function applyRoadProjection(shader, repeat) {
  shader.uniforms.roadOrigin = { value: origin };
  const mapUv = repeat ? `
    #ifdef USE_MAP
      vMapUv = vRoadPoint / ${repeat.toFixed(2)};
    #endif
    #ifdef USE_NORMALMAP
      vNormalMapUv = vRoadPoint / ${repeat.toFixed(2)};
    #endif
    #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = vRoadPoint / ${repeat.toFixed(2)};
    #endif
  ` : "";
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nuniform vec3 roadOrigin;\nvarying vec2 vRoadPoint;")
    .replace("#include <uv_vertex>", "#include <uv_vertex>\n" + projection + mapUv);
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vRoadPoint;");
}

export function townAsphalt(wear) {
  const asphalt = new THREE.MeshStandardMaterial({
    name: "Authored streets / worn asphalt",
    map: surfaceMap("asphalt", "c"), normalMap: surfaceMap("asphalt", "n"), roughnessMap: surfaceMap("asphalt", "r"),
    normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.88,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  asphalt.userData.shared = true;
  asphalt.onBeforeCompile = shader => {
    applyRoadProjection(shader, 5);
    shader.uniforms.asphaltWear = { value: wear };
    shader.uniforms.roadWetness = roadWetness;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nuniform sampler2D asphaltWear;\nuniform float roadWetness;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float wear = texture2D(asphaltWear, vRoadPoint / 40.0).r;
        diffuseColor.rgb *= (0.63 + wear * 0.69) * (1.0 - 0.27 * roadWetness);
      `)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.68, 0.98, roughnessFactor);
        roughnessFactor = mix(roughnessFactor, mix(0.24, 0.42, wear), roadWetness);
      `);
  };
  return asphalt;
}
