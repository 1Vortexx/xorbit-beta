const NOISE = `
float mesaHash(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * 0.1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}
float mesaNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mesaHash(i), mesaHash(i + vec2(1.0, 0.0)), f.x),
    mix(mesaHash(i + vec2(0.0, 1.0)), mesaHash(i + 1.0), f.x), f.y);
}`;

// World-space material breakup stays stationary across the road and terrain mesh.
export function installSurfaces(B, scene, materials) {
  const stone = new B.Texture(new URL("../../assets/textures/pbr/dg/c.jpg", import.meta.url).href, scene);
  const gravel = new B.Texture(new URL("../../assets/textures/pbr/concrete/c.jpg", import.meta.url).href, scene);
  let rain = 0;

  class TerrainLayers extends B.MaterialPluginBase {
    constructor() { super(materials.ground, "Mesa triplanar terrain", 210, {}, true, true); }
    getClassName() { return "MesaTerrainLayers"; }
    isReadyForSubMesh() { return stone.isReady() && gravel.isReady(); }
    getSamplers(samplers) { samplers.push("mesaStone", "mesaGravel"); }
    bindForSubMesh(uniforms) {
      uniforms.setTexture("mesaStone", stone);
      uniforms.setTexture("mesaGravel", gravel);
    }
    getCustomCode(shader) {
      if (shader !== "fragment") return null;
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: `
          uniform sampler2D mesaStone, mesaGravel;
          ${NOISE}
          vec3 mesaTriplanar(sampler2D tex, vec3 p, vec3 weights) {
            return toLinearSpace(texture2D(tex, p.zy).rgb) * weights.x
              + toLinearSpace(texture2D(tex, p.xz).rgb) * weights.y
              + toLinearSpace(texture2D(tex, p.xy).rgb) * weights.z;
          }`,
        CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
          vec3 slope = abs(normalize(cross(dFdx(vPositionW), dFdy(vPositionW))));
          vec3 weights = pow(slope + 0.001, vec3(5.0));
          weights /= dot(weights, vec3(1.0));
          float cliff = 1.0 - smoothstep(0.53, 0.90, slope.y);
          vec3 stoneColor = mesaTriplanar(mesaStone, vPositionW * 0.21, weights);
          float beds = 0.89 + 0.19 * mesaNoise(vec2(vPositionW.y * 1.36, vPositionW.z * 0.02));
          vec3 cliffColor = stoneColor * beds * mix(vec3(0.96, 0.86, 0.76), vColor.rgb * 2.3, 0.60);
          float coarse = mesaNoise(vPositionW.xz * 0.056) * 0.63 + mesaNoise(vPositionW.xz * 0.18) * 0.37;
          float gravelWeight = smoothstep(0.49, 0.81, coarse) * (1.0 - cliff);
          vec3 pebbles = toLinearSpace(texture2D(mesaGravel, vPositionW.xz * 0.61).rgb);
          surfaceAlbedo *= mix(vec3(0.88 + coarse * 0.30), pebbles * 1.55, gravelWeight * 0.52);
          surfaceAlbedo = mix(surfaceAlbedo, cliffColor, cliff * 0.84);
        `,
      };
    }
  }

  class RoadWeathering extends B.MaterialPluginBase {
    constructor() { super(materials.asphalt, "Mesa pavement wear", 210, {}, true, true); }
    getClassName() { return "MesaRoadWeathering"; }
    getUniforms() {
      return { ubo: [{ name: "mesaRain", size: 1, type: "float" }], fragment: "uniform float mesaRain;" };
    }
    bindForSubMesh(buffer) { buffer.updateFloat("mesaRain", rain); }
    getCustomCode(shader) {
      if (shader !== "fragment") return null;
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: NOISE,
        CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
          float f = mesaNoise(vPositionW.xz * vec2(0.33, 0.085));
          float repairs = smoothstep(0.44, 0.80, f);
          surfaceAlbedo *= mix(1.17, 0.71 - 0.11 * mesaRain, repairs);
        `,
        CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
          vec2 p = vPositionW.xz;
          float pools = smoothstep(0.54, 0.69, mesaNoise(p * vec2(0.61, 0.13)) * 0.8 + mesaNoise(p * 1.26) * 0.2);
          metallicRoughness.g = mix(metallicRoughness.g, mix(0.48, 0.16, pools), mesaRain);
        `,
      };
    }
  }
  class WornPaint extends B.MaterialPluginBase {
    constructor(material) { super(material, "Mesa road paint", 210, {}, true, true); }
    getClassName() { return "MesaWornPaint"; }
    getCustomCode(shader) {
      if (shader !== "fragment") return null;
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: NOISE,
        CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
          vec2 paint = vPositionW.xz;
          float wear = mesaNoise(paint * 18.0) * 0.66 + mesaNoise(paint * vec2(2.7, 0.29)) * 0.34;
          surfaceAlbedo *= mix(1.0, 0.20, smoothstep(0.57, 0.81, wear));
        `,
      };
    }
  }

  new TerrainLayers();
  new RoadWeathering();
  new WornPaint(materials.stripe);
  new WornPaint(materials.edgePaint);
  return wet => { rain = wet ? 1 : 0; };
}
