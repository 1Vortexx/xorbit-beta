import { origin } from "../core/origin.js";
import { surfaceMap } from "../surfaces.js";
import * as THREE from "three";

const deck = { value: new THREE.Vector4() }, wind = { value: new THREE.Vector2() };
const sunlight = { value: new THREE.Vector3() }, clouds = { value: null };
export function setLandscapeClouds(sky, weather) {
  const pass = weather.cloudPass;
  deck.value.set(pass?.cloudBase ?? 0, pass?.cloudTop ?? 0, pass?.z ?? 0, weather.mountainCloud * (0.65 + weather.p.cloud * 0.35));
  wind.value.set((sky.t * 4.1 % 7400) / 7400, (sky.t * 1.8 % 7400) / 7400);
  sunlight.value.copy(sky.sunDir);
  clouds.value = sky.uniforms.uCloudField.value;
}

const terrainVaryings = `
varying vec3 vLandMix, vLandPosition, vLandNormal;
`;

const rockFunctions = `
float landHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float landNoise(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
  return mix(mix(landHash(i), landHash(i + vec2(1.0, 0.0)), f.x),
    mix(landHash(i + vec2(0.0, 1.0)), landHash(i + vec2(1.0)), f.x), f.y);
}
// Cliff faces: u runs along the face, y up it (metres). Sandstone layers of varied colour, each with a shadow under
// its overhang and a lit lip on top; dark desert-varnish streaks hanging down; joint cracks; rain-carved flutes.
// px: metres per pixel, to fade the fine detail out before it shimmers. groove / ledge feed the normal.
vec3 cliffTint(float id) {
  float h = landHash(vec2(id, 7.31));
  vec3 cream = vec3(1.18, 1.05, 0.86), salmon = vec3(1.10, 0.84, 0.66), rust = vec3(0.93, 0.62, 0.45), umber = vec3(0.80, 0.66, 0.55);
  return h < 0.3 ? mix(cream, salmon, h / 0.3) : h < 0.68 ? mix(salmon, rust, (h - 0.3) / 0.38) : mix(rust, umber, (h - 0.68) / 0.32);
}
vec3 cliffFace(float u, float y, float px, out float groove, out float ledge) {
  float warp = (landNoise(vec2(u / 70.0, 0.3)) - 0.5) * 9.0 + (landNoise(vec2(u / 19.0, 1.7)) - 0.5) * 2.4;
  float band = (y + warp) / 3.4, id = floor(band), f = fract(band);
  vec3 tone = cliffTint(id) * mix(0.92, 1.06, landHash(vec2(floor(band * 3.7), 2.1)));
  float under = smoothstep(0.0, 0.26, f), lip = smoothstep(0.86, 1.0, f);
  float sharp = 1.0 - smoothstep(0.25, 1.2, px);
  tone *= mix(mix(0.86, 0.66, sharp), 1.0, under) * (1.0 + 0.12 * lip);
  ledge = (lip * 0.9 - (1.0 - under) * 0.45) * sharp;
  float s = landNoise(vec2(u / 2.1, y / 38.0)) * landNoise(vec2(u / 6.5 + 4.0, y / 21.0));
  float varnish = smoothstep(0.2, 0.5, s) * (0.5 + 0.5 * landNoise(vec2(u / 31.0, y / 27.0)));
  tone = mix(tone, tone * vec3(0.40, 0.34, 0.31), varnish * 0.78);
  float uj = u + (landNoise(vec2(u / 8.0, y / 5.0)) - 0.5) * 2.6, cell = uj / 5.3;
  float dj = (0.5 - abs(fract(cell) - 0.5)) * 5.3;
  float crack = (1.0 - smoothstep(0.035, 0.1 + px, dj)) * step(0.42, landHash(vec2(floor(cell + 0.5), floor((y + warp) / 4.3))));
  tone *= 1.0 - crack * 0.6 * (1.0 - smoothstep(0.06, 0.3, px));
  float fl = (u / 1.25 + landNoise(vec2(u / 4.0, y / 9.0)) * 1.8) * 6.2832;
  float flutes = (0.45 + 0.55 * landNoise(vec2(u / 13.0, y / 11.0))) * (1.0 - smoothstep(0.05, 0.3, px));
  groove = cos(fl) * flutes;
  tone *= 1.0 + 0.08 * sin(fl) * flutes;
  return tone;
}
vec3 projectedRock(sampler2D tiles, vec2 xUv, vec2 yUv, vec2 zUv, vec3 w) {
  return texture2D(tiles, xUv).rgb * w.x
    + texture2D(tiles, yUv).rgb * w.y
    + texture2D(tiles, zUv).rgb * w.z;
}
`;

// Triplanar rock coordinates are in world metres. Cliff faces use a vertical
// projection, while the top projection takes over on ridges and ledges.
export function applyLandscapeMaterial(material, grass, distant = false) {
  material.name = distant ? "Free Roam distant rock and soil" : "Free Roam cliff, soil and grass";
  material.customProgramCacheKey = () => distant ? "landscape-far-v4" : "landscape-near-v4";
  material.onBeforeCompile = shader => {
    shader.uniforms.landOrigin = { value: origin };
    shader.uniforms.landGrass = { value: grass };
    shader.uniforms.landSoil = { value: distant ? null : surfaceMap("dg", "c") };
    shader.uniforms.cliffColor = { value: surfaceMap("cliff", "c") };
    shader.uniforms.cliffNormal = { value: surfaceMap("cliff", "n") };
    shader.uniforms.cliffArm = { value: surfaceMap("cliff", "arm") };
    shader.uniforms.landCloudDeck = deck;
    shader.uniforms.landCloudWind = wind;
    shader.uniforms.landSunDirection = sunlight;
    shader.uniforms.landClouds = clouds;
    shader.vertexShader = shader.vertexShader.replace("#include <common>",
      "#include <common>\nattribute vec3 land;\nuniform vec3 landOrigin;\n" + terrainVaryings)
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        vLandMix = land;
        vLandPosition = (modelMatrix * vec4(position, 1.0)).xyz + landOrigin;
        vLandNormal = mat3(modelMatrix) * normal;
      `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>",
      "#include <common>\nuniform sampler2D landGrass, landSoil, cliffColor, cliffNormal, cliffArm, landClouds;\nuniform vec4 landCloudDeck;\nuniform vec2 landCloudWind;\nuniform vec3 landSunDirection;\n" + terrainVaryings + rockFunctions)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec3 metres = vLandPosition;
        vec3 surface = normalize(vLandNormal);
        float rock = vLandMix.z;
        float cloudShadow = 1.0;
        if (landCloudDeck.w > 0.005 && metres.y < landCloudDeck.y && landSunDirection.y > 0.015) {
          float altitude = max(0.0, (landCloudDeck.x + landCloudDeck.y) * 0.5 - metres.y);
          vec2 projectedCloud = metres.xz + landSunDirection.xz * min(2700.0, altitude / max(0.10, landSunDirection.y));
          float coverage = texture2D(landClouds, projectedCloud / 7400.0 + landCloudWind).r;
          float edge = (1.0 - smoothstep(3600.0, 6550.0, abs(projectedCloud.y - landCloudDeck.z)))
            * (1.0 - smoothstep(landCloudDeck.x, landCloudDeck.y, metres.y));
          cloudShadow -= smoothstep(0.39, 0.66, coverage) * edge * landCloudDeck.w * 0.48;
        }
        vec3 rockBlend = pow(abs(surface), vec3(4.0));
        rockBlend /= max(0.001, rockBlend.x + rockBlend.y + rockBlend.z);
        vec3 direction = mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), surface));
        vec3 p = metres / ${distant ? "16.0" : "10.5"};
        vec2 ux = vec2(-p.z * direction.x, p.y), uy = vec2(p.x, -p.z * direction.y);
        vec2 uz = vec2(p.x * direction.z, p.y);
        vec3 arm = vec3(1.0);
        float cliffSteep = 0.0, cliffGroove = 0.0, cliffLedge = 0.0;
        vec3 cliffColour = vec3(0.0);
        ${distant ? "" : `
          if (rock < 0.985) {
            vec3 sand = texture2D(landSoil, metres.xz / 4.8).rgb;
            float dust = landNoise(metres.xz / 42.0) * 0.22 + landNoise(metres.xz / 13.0) * 0.13;
            diffuseColor.rgb *= mix(vec3(1.0), 0.59 + sand * 1.34, 0.38 + dust);
          }
        `}
        if (rock > 0.002) {
          vec3 stone = projectedRock(cliffColor, ux, uy, uz, rockBlend);
          float broad = landNoise(metres.xz / 94.0);
          float change = landNoise(vec2(metres.x + metres.z * 0.71, metres.y) / 28.0);
          float weathering = mix(0.84, 1.24, broad) * mix(0.82, 1.19, change);
          float bedding = metres.y + metres.x * 0.048 - metres.z * 0.052 + (broad - 0.5) * 11.0;
          float sediment = smoothstep(-0.22, 0.38, sin(bedding * 0.18) + 0.32 * sin(bedding * 0.52));
          stone *= mix(vec3(0.79, 0.76, 0.77), vec3(1.14, 1.04, 0.91), sediment * (1.0 - surface.y * 0.45));
          float runoff = smoothstep(0.33, 0.58, landNoise(vec2(metres.x + metres.z * 0.73, metres.y * 0.16) / 11.0));
          weathering *= mix(0.82, 1.06, runoff);
          float luma = dot(stone, vec3(0.2126, 0.7152, 0.0722));
          stone = mix(stone, luma * vec3(1.20, 1.03, 0.78), 0.19);
          cliffSteep = rock * smoothstep(0.3, 0.72, 1.0 - surface.y);
          if (cliffSteep > 0.01) {
            float px = length(fwidth(metres));
            float wx = rockBlend.x / max(0.001, rockBlend.x + rockBlend.z), gx, lx, gz, lz;
            vec3 tx = cliffFace(-metres.z * direction.x, metres.y, px, gx, lx);
            vec3 tz = cliffFace(metres.x * direction.z, metres.y, px, gz, lz);
            cliffGroove = mix(gz, gx, wx); cliffLedge = mix(lz, lx, wx);
            stone = mix(stone, (0.4 * stone + 0.6 * vec3(luma)) * mix(tz, tx, wx) * 1.32, cliffSteep);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, stone * weathering + vec3(0.042, 0.031, 0.021), rock);
          cliffColour = (stone * weathering + vec3(0.042, 0.031, 0.021)) * cloudShadow;
          ${distant ? "" : "arm = projectedRock(cliffArm, ux, uy, uz, rockBlend);"}
        }
        ${distant ? "" : `
          if (vLandMix.x > 0.002) {
            vec3 grassTile = texture2D(landGrass, metres.xz / 3.2).rgb;
            float furrow = 0.85 + 0.15 * cos(metres.z * 6.0);
            diffuseColor.rgb *= mix(vec3(1.0), 0.49 + grassTile * furrow * 2.15, vLandMix.x);
          }
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.67, 0.60), vLandMix.y);
        `}
        diffuseColor.rgb *= cloudShadow;
      `);
    // The ground's vertex tint (applied after the map) would muddy the rock layers: cliff faces keep their own colour
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        if (cliffSteep > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, cliffColour, cliffSteep * 0.8);
      `);
    if (!distant) shader.fragmentShader = shader.fragmentShader
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, mix(0.58, 0.98, arm.g), rock);
      `)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if (rock > 0.002) {
          vec2 nx = texture2D(cliffNormal, ux).rg * 2.0 - 1.0;
          vec2 ny = texture2D(cliffNormal, uy).rg * 2.0 - 1.0;
          vec2 nz = texture2D(cliffNormal, uz).rg * 2.0 - 1.0;
          vec3 detail = vec3(0.0, nx.y, -nx.x * direction.x) * rockBlend.x
            + vec3(ny.x, 0.0, -ny.y * direction.y) * rockBlend.y
            + vec3(nz.x * direction.z, nz.y, 0.0) * rockBlend.z;
          vec3 stoneNormal = normalize(surface + 1.2 * (detail - surface * dot(surface, detail)));
          if (cliffSteep > 0.01) {
            vec3 along = normalize(vec3(-surface.z, 0.0, surface.x) + vec3(1e-4, 0.0, 0.0));
            stoneNormal = normalize(stoneNormal + cliffSteep * (along * cliffGroove * 0.42 + vec3(0.0, 1.0, 0.0) * cliffLedge * 0.6));
          }
          normal = normalize(mix(normal, mat3(viewMatrix) * stoneNormal, rock));
        }
      `)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= mix(1.0, arm.r, rock * 0.81);
        // Sheer faces see little of the sky but plenty of light bounced off the canyon floor and the far wall
        reflectedLight.indirectDiffuse *= 1.0 + 0.55 * cliffSteep;
      `);
  };
  return material;
}
