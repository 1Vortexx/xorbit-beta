const SCATTER = `
precision highp float;
varying vec2 vUV;
uniform sampler2D worldDepth, sunDepth, leftDepth, rightDepth;
uniform mat4 clipToWorld, sunMatrix, leftMatrix, rightMatrix;
uniform vec3 eye, sunDir, sunColor, lampColor, leftPos, rightPos, leftDir, rightDir;
uniform vec2 sunRange, lampRange;
uniform float groundY, density, sunlight, lamps, depthPacked, sunPacked, lampPacked;
#include<packingFunctions>

float depthAt(sampler2D map, vec2 uv, float packedDepth) {
  vec4 data = texture2D(map, uv);
  return packedDepth > 0.5 ? unpack(data) : data.r;
}

float lit(sampler2D map, mat4 matrix, vec2 range, vec3 p, float packedDepth, float bias) {
  vec4 c = matrix * vec4(p, 1.0);
  if (c.w <= 0.0) return 0.0;
  vec3 ndc = c.xyz / c.w;
  vec2 uv = ndc.xy * 0.5 + 0.5;
  if (max(abs(ndc.x), abs(ndc.y)) >= 1.0 || abs(ndc.z) >= 1.0) return 0.0;
  float d = (c.z + range.x) / range.y;
  return step(d - bias, depthAt(map, uv, packedDepth));
}

float forwardScatter(float cosine, float g) {
  float d = 1.0 + g * g - 2.0 * g * cosine;
  return (1.0 - g * g) / (d * sqrt(d));
}

float beam(sampler2D map, mat4 matrix, vec3 pos, vec3 axis, vec3 p, vec3 ray) {
  vec3 delta = p - pos;
  float r = length(delta);
  if (r < 0.12 || r > 73.0) return 0.0;
  vec3 direction = delta / r;
  float spread = smoothstep(0.884, 0.982, dot(direction, axis));
  // Low beams have a wide horizontal spread and a much tighter upper edge.
  float aim = 1.0 - smoothstep(0.015, 0.12, direction.y - axis.y);
  if (spread * aim < 0.001) return 0.0;
  return spread * aim * (1.0 - smoothstep(38.0, 73.0, r)) / (1.0 + r * r * 0.032)
    * lit(map, matrix, lampRange, p, lampPacked, 0.0012)
    * forwardScatter(dot(-direction, ray), 0.25);
}

void main() {
  float depth = depthAt(worldDepth, vUV, depthPacked);
  vec4 clip = clipToWorld * vec4(vUV * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 delta = clip.xyz / clip.w - eye;
  float distanceToSurface = length(delta);
  vec3 ray = delta / max(distanceToSurface, 0.001);
  float limit = min(distanceToSurface, 132.0);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 scatter = vec3(0.0);
  float transmission = 1.0;
  float sunlightPhase = sunlight * forwardScatter(dot(ray, sunDir), 0.57);
  for (int i = 0; i < 28; i++) {
    float a = float(i) / 28.0;
    float b = (float(i) + 1.0) / 28.0;
    float d = mix(a * a, b * b, 0.22 + 0.56 * jitter) * limit;
    vec3 p = eye + d * ray;
    float drift = 0.78 + 0.14 * sin(p.z * 0.061 + sin(p.x * 0.12)) + 0.08 * cos(p.x * 0.17 - p.z * 0.08);
    float air = density * exp(-max(0.0, p.y - groundY) * 0.085) * drift;
    float absorbed = 1.0 - exp(-air * (b * b - a * a) * limit);
    vec3 source = vec3(0.0);
    if (sunlight > 0.0) source += sunlightPhase * sunColor * lit(sunDepth, sunMatrix, sunRange, p, sunPacked, 0.0015);
    if (lamps > 0.0) source += lamps * lampColor * (beam(leftDepth, leftMatrix, leftPos, leftDir, p, ray)
      + beam(rightDepth, rightMatrix, rightPos, rightDir, p, ray));
    scatter += transmission * absorbed * source * (1.0 - smoothstep(103.0, 132.0, d));
    transmission *= 1.0 - absorbed;
  }
  gl_FragColor = vec4(scatter, 1.0);
}`;

const COMPOSITE = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler, original, worldDepth;
uniform vec2 scatterSize, cameraRange;
uniform float depthPacked;
#include<packingFunctions>
float depthDistance(vec2 uv) {
  vec4 data = texture2D(worldDepth, uv);
  float d = depthPacked > 0.5 ? unpack(data) : data.r;
  return cameraRange.x * cameraRange.y / max(0.0001, cameraRange.y - d * (cameraRange.y - cameraRange.x));
}
void main() {
  vec2 pixel = vUV * scatterSize - 0.5;
  vec2 base = floor(pixel), blend = fract(pixel);
  float here = depthDistance(vUV);
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec2 corner = vec2(float(x), float(y));
    vec2 tap = (base + corner + 0.5) / scatterSize;
    float delta = abs(min(132.0, here) - min(132.0, depthDistance(tap)));
    vec2 w = 1.0 - abs(blend - corner);
    float f = w.x * w.y * exp(-delta / max(0.16, here * 0.035));
    sum += texture2D(textureSampler, tap).rgb * f;
    weight += f;
  }
  vec3 baseColor = texture2D(original, vUV).rgb;
  vec3 scatter = sum / max(0.26, weight);
  // The scene is already tone mapped. Add light in linear display space with highlight headroom.
  vec3 linear = pow(baseColor, vec3(2.2));
  linear += (1.0 - linear) * (1.0 - exp(-scatter));
  gl_FragColor = vec4(pow(max(linear, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
}`;

// Babylon's nonlinear scene depth bounds each ray. The color shadow maps store
// projected depths with the same near/far metric as Babylon's Poisson surface shadows.
export function createAtmosphere(B, scene, camera, sunShadow, headShadows) {
  const engine = scene.getEngine();
  const caps = engine.getCaps();
  const type = caps.textureHalfFloatRender ? B.Constants.TEXTURETYPE_HALF_FLOAT : B.Constants.TEXTURETYPE_UNSIGNED_BYTE;
  const depth = scene.enableDepthRenderer(camera, true, true, B.Texture.NEAREST_SAMPLINGMODE);
  const depthMap = depth.getDepthMap();
  const packed = map => map.getInternalTexture()?.type === B.Constants.TEXTURETYPE_UNSIGNED_BYTE ? 1 : 0;
  const inverse = new B.Matrix();
  const near = new B.Vector2(), far = new B.Vector2();
  const store = B.ShaderStore.ShadersStore;
  store.mesaLightVolumeFragmentShader = SCATTER;
  store.mesaLightCompositeFragmentShader = COMPOSITE;
  const original = new B.PassPostProcess("Scene color for atmosphere", 1, camera);
  original.samples = Math.min(4, caps.maxMSAASamples ?? 1);
  const rays = new B.PostProcess("Shadowed atmosphere", "mesaLightVolume", [
    "clipToWorld", "sunMatrix", "leftMatrix", "rightMatrix", "eye", "sunDir", "sunColor", "lampColor", "leftPos", "rightPos", "leftDir", "rightDir",
    "sunRange", "lampRange", "groundY", "density", "sunlight", "lamps", "depthPacked", "sunPacked", "lampPacked",
  ], ["worldDepth", "sunDepth", "leftDepth", "rightDepth"], 1 / 3, camera, B.Texture.NEAREST_SAMPLINGMODE, engine,
  false, null, type);
  const composite = new B.PostProcess("Depth-aware atmosphere composite", "mesaLightComposite",
    ["scatterSize", "cameraRange", "depthPacked"], ["original", "worldDepth"], 1, camera, B.Texture.NEAREST_SAMPLINGMODE, engine);
  let frame;
  const range = (light, out) => {
    const start = light.getDepthMinZ(camera);
    return out.set(start, start + light.getDepthMaxZ(camera));
  };
  rays.onApply = effect => {
    if (!frame) return;
    scene.getTransformMatrix().invertToRef(inverse);
    effect.setMatrix("clipToWorld", inverse);
    effect.setTexture("worldDepth", depthMap);
    effect.setFloat("depthPacked", packed(depthMap));
    effect.setVector3("eye", camera.globalPosition);
    effect.setVector3("sunDir", frame.direction);
    effect.setColor3("sunColor", frame.sunColor);
    effect.setColor3("lampColor", frame.lampColor);
    effect.setFloat("groundY", frame.groundY);
    effect.setFloat("density", frame.density);
    effect.setFloat("sunlight", frame.sunlight);
    effect.setFloat("lamps", frame.lamps);
    const sunMap = sunShadow.getShadowMap();
    effect.setTexture("sunDepth", sunMap);
    effect.setMatrix("sunMatrix", sunShadow.getTransformMatrix());
    effect.setVector2("sunRange", range(sunShadow.getLight(), near));
    effect.setFloat("sunPacked", packed(sunMap));
    for (let i = 0; i < 2; i++) {
      const shadow = headShadows[i], lamp = shadow.getLight(), side = i === 0 ? "left" : "right";
      const map = shadow.getShadowMap();
      effect.setTexture(side + "Depth", frame.lamps ? map : sunMap);
      if (!frame.lamps) continue;
      effect.setMatrix(side + "Matrix", shadow.getTransformMatrix());
      effect.setVector3(side + "Pos", lamp.position);
      effect.setVector3(side + "Dir", lamp.direction);
      effect.setFloat("lampPacked", packed(map));
    }
    effect.setVector2("lampRange", range(headShadows[0].getLight(), far));
  };
  composite.onApply = effect => {
    effect.setTextureFromPostProcess("original", original);
    effect.setTexture("worldDepth", depthMap);
    effect.setFloat("depthPacked", packed(depthMap));
    effect.setFloat2("scatterSize", rays.width, rays.height);
    effect.setFloat2("cameraRange", camera.minZ, camera.maxZ);
  };
  let active = true;
  return {
    update: value => { frame = value; },
    setEnabled(enabled) {
      if (active === enabled) return;
      active = enabled;
      depth.enabled = enabled;
      for (const pass of [original, rays, composite]) {
        if (enabled) camera.attachPostProcess(pass);
        else camera.detachPostProcess(pass);
      }
    },
  };
}
