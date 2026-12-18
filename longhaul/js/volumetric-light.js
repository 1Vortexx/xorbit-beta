import * as THREE from "three";
import { origin } from "./core/origin.js";

const VERTEX = `
varying vec2 uvScreen;
void main() {
  uvScreen = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const SCATTER = `
#include <packing>
varying vec2 uvScreen;
uniform sampler2D sceneDepth, sunDepth, leftDepth, rightDepth;
uniform mat4 clipToWorld, sunMatrix, leftMatrix, rightMatrix;
uniform vec3 eye, sunDir, sunColor, lampColor;
uniform vec3 leftPos, rightPos, leftDir, rightDir;
uniform vec2 lampCone;
uniform float groundY, density, sunPower, lampPower;
uniform sampler2D cloudField;
uniform vec4 cloudSlab;
uniform vec2 cloudDrift;
uniform vec3 worldOffset;
uniform float cloudCover, cloudQuality;

float visibility(sampler2D map, mat4 shadowMatrix, vec3 point, float bias) {
  vec4 clip = shadowMatrix * vec4(point, 1.0);
  if (clip.w <= 0.0) return 0.0;
  vec3 uvz = clip.xyz / clip.w;
  if (any(lessThan(uvz, vec3(0.0))) || any(greaterThan(uvz, vec3(1.0)))) return 0.0;
  return step(uvz.z - bias, unpackRGBAToDepth(texture2D(map, uvz.xy)));
}

float phase(float cosine, float anisotropy) {
  float d = 1.0 + anisotropy * anisotropy - 2.0 * anisotropy * cosine;
  return (1.0 - anisotropy * anisotropy) / (d * sqrt(d));
}

vec3 beam(sampler2D map, mat4 shadowMatrix, vec3 point, vec3 ray, vec3 source, vec3 axis) {
  vec3 toPoint = point - source;
  float radius = length(toPoint);
  if (radius < 0.15 || radius > 76.0) return vec3(0.0);
  vec3 fromLamp = toPoint / radius;
  float cone = smoothstep(lampCone.x, lampCone.y, dot(axis, fromLamp));
  if (cone <= 0.0) return vec3(0.0);
  float falloff = (1.0 - smoothstep(42.0, 76.0, radius)) / (1.0 + radius * radius * 0.09);
  return lampColor * cone * falloff * phase(dot(ray, -fromLamp), 0.28)
    * visibility(map, shadowMatrix, point, 0.00055);
}

float cloudDensityAt(vec3 p) {
  float layer = (p.y - cloudSlab.x) / (cloudSlab.y - cloudSlab.x);
  float edge = smoothstep(0.0, 0.24, layer) * (1.0 - smoothstep(0.73, 1.0, layer));
  vec2 uv = (p.xz + worldOffset.xz) / 7400.0 + cloudDrift + vec2(layer * 0.06, -layer * 0.044);
  float broad = texture2D(cloudField, uv).r;
  float erosion = texture2D(cloudField, uv * 3.7 + vec2(0.27, 0.42)).r - 0.5;
  float envelope = 1.0 - smoothstep(3700.0, 6650.0, abs(p.z + worldOffset.z - cloudSlab.z));
  return edge * envelope * smoothstep(0.0, 0.25, broad + erosion * 0.32 - mix(0.40, 0.23, cloudCover));
}

vec4 mountainCloud(vec3 ray, float limit, float jitter) {
  if (cloudSlab.w < 0.002) return vec4(0.0);
  float dy = abs(ray.y) < 0.0001 ? (ray.y < 0.0 ? -0.0001 : 0.0001) : ray.y;
  float a = (cloudSlab.x - eye.y) / dy, b = (cloudSlab.y - eye.y) / dy;
  float entry = max(0.0, min(a, b)), exit = min(limit, max(a, b));
  if (exit <= entry) return vec4(0.0);
  float steps = cloudQuality > 0.5 ? 14.0 : 8.0;
  float span = (exit - entry) / steps;
  float forwardGlow = pow(max(0.0, dot(ray, sunDir)), 5.0);
  float day = smoothstep(-0.12, 0.07, sunDir.y);
  vec3 cloudShade = mix(vec3(0.023, 0.036, 0.066), vec3(0.25, 0.34, 0.48), day);
  vec3 glow = sunColor * day * (0.52 + 0.70 * forwardGlow);
  float transmission = 1.0;
  vec3 scatter = vec3(0.0);
  for (int i = 0; i < 14; i++) {
    if (float(i) >= steps || transmission < 0.018) break;
    vec3 point = eye + ray * (entry + (float(i) + mix(0.25, 0.75, jitter)) * span);
    float d = cloudDensityAt(point);
    if (d < 0.005) continue;
    float sunward = cloudDensityAt(point + sunDir * 49.0);
    float lift = smoothstep(cloudSlab.x, cloudSlab.y, point.y);
    float rim = clamp(0.24 + (d - sunward) * 1.3 + 0.58 * lift, 0.12, 1.0);
    float absorb = 1.0 - exp(-d * span * 0.029 * cloudSlab.w);
    scatter += transmission * absorb * (cloudShade + glow * rim);
    transmission *= 1.0 - absorb;
  }
  return vec4(scatter, 1.0 - transmission);
}

void main() {
  float depth = texture2D(sceneDepth, uvScreen).r;
  vec4 end = clipToWorld * vec4(uvScreen * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 toEnd = end.xyz / end.w - eye;
  float rayLength = length(toEnd);
  vec3 ray = toEnd / max(rayLength, 0.001);
  float limit = min(rayLength, 108.0);
  const int STEPS = 24;
  // Concentrate steps at the cab and headlights while still sampling distant sun shafts.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 scatter = vec3(0.0);
  float transmission = 1.0;
  float sunPhase = phase(dot(ray, sunDir), 0.64);
  for (int i = 0; i < STEPS; i++) {
    if (sunPower <= 0.0 && lampPower <= 0.0) break;
    float a = float(i) / float(STEPS);
    float b = (float(i) + 1.0) / float(STEPS);
    float distanceAlong = mix(a * a, b * b, mix(0.18, 0.82, jitter)) * limit;
    vec3 point = eye + ray * distanceAlong;
    float air = density * exp(-max(0.0, point.y - groundY) * 0.12);
    float absorb = 1.0 - exp(-air * (b * b - a * a) * limit);
    vec3 lighting = vec3(0.0);
    if (sunPower > 0.0) {
      lighting += sunColor * (sunPower * sunPhase * visibility(sunDepth, sunMatrix, point, 0.0008));
    }
    if (lampPower > 0.0) {
      lighting += lampPower * (
        beam(leftDepth, leftMatrix, point, ray, leftPos, leftDir) +
        beam(rightDepth, rightMatrix, point, ray, rightPos, rightDir));
    }
    scatter += transmission * absorb * lighting * (1.0 - smoothstep(78.0, 108.0, distanceAlong));
    transmission *= 1.0 - absorb;
  }
  vec4 cloud = mountainCloud(ray, rayLength, jitter);
  gl_FragColor = vec4(scatter + cloud.rgb, cloud.a);
}`;

const COMPOSITE = `
#include <packing>
varying vec2 uvScreen;
uniform sampler2D sceneColor, sceneDepth, scatteredLight;
uniform vec2 volumeSize, cameraClip;
uniform float volumeDepth;

float distanceAt(vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(sceneDepth, uv).r, cameraClip.x, cameraClip.y);
}

void main() {
  float distanceHere = distanceAt(uvScreen);
  vec2 pixel = uvScreen * volumeSize - 0.5;
  vec2 base = floor(pixel);
  vec2 blend = fract(pixel);
  vec4 scatter = vec4(0.0);
  float weight = 0.0;
  // Reject neighbouring low-resolution samples across depth edges, including the cab and roof.
  for (int y = 0; y < 2; y++) {
    for (int x = 0; x < 2; x++) {
      vec2 corner = vec2(float(x), float(y));
      vec2 uv = (base + corner + 0.5) / volumeSize;
      vec2 f = 1.0 - abs(blend - corner);
      float delta = abs(min(distanceHere, volumeDepth) - min(distanceAt(uv), volumeDepth));
      float w = f.x * f.y * exp(-delta / max(0.16, distanceHere * 0.045));
      scatter += texture2D(scatteredLight, uv) * w;
      weight += w;
    }
  }
  scatter /= max(0.2, weight);
  gl_FragColor = vec4(texture2D(sceneColor, uvScreen).rgb * (1.0 - scatter.a) + scatter.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function pass(fragmentShader, values, toneMapped = false) {
  const uniforms = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));
  return new THREE.ShaderMaterial({
    uniforms, fragmentShader, vertexShader: VERTEX, toneMapped, depthTest: false, depthWrite: false,
  });
}

// Scene depth clips the ray to opaque geometry, while
// the renderer's own packed shadow maps determine which samples each lamp can reach.
export class VolumetricLight {
  constructor(renderer) {
    this.renderer = renderer;
    this.supported = renderer.extensions.has("EXT_color_buffer_float");
    this.active = false;
    if (!this.supported) return;

    this.size = new THREE.Vector2();
    const gl = renderer.getContext();
    const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    this.color = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
      samples: samples.includes(2) ? 2 : 0,
    });
    this.volume = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.volumePass = pass(SCATTER, {
      sceneDepth: this.color.depthTexture, sunDepth: null, leftDepth: null, rightDepth: null,
      clipToWorld: new THREE.Matrix4(), sunMatrix: new THREE.Matrix4(),
      leftMatrix: new THREE.Matrix4(), rightMatrix: new THREE.Matrix4(),
      eye: new THREE.Vector3(), sunDir: new THREE.Vector3(), sunColor: new THREE.Color(), lampColor: new THREE.Color(),
      leftPos: new THREE.Vector3(), rightPos: new THREE.Vector3(), leftDir: new THREE.Vector3(), rightDir: new THREE.Vector3(),
      lampCone: new THREE.Vector2(), groundY: 0, density: 0, sunPower: 0, lampPower: 0,
      cloudField: null, cloudSlab: new THREE.Vector4(), cloudDrift: new THREE.Vector2(), worldOffset: origin,
      cloudCover: 0, cloudQuality: 1,
    });
    this.composite = pass(COMPOSITE, {
      sceneColor: this.color.texture, sceneDepth: this.color.depthTexture, scatteredLight: this.volume.texture,
      volumeSize: new THREE.Vector2(), cameraClip: new THREE.Vector2(), volumeDepth: 108,
    }, true);
    this.screen = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.composite);
    this.quad.frustumCulled = false;
    this.screen.add(this.quad);
    this.camera = new THREE.Camera();
    this.target = new THREE.Vector3();
  }

  render(scene, camera, sky, weather, spots, enabled) {
    const renderer = this.renderer;
    const canRender = enabled && this.supported && renderer.shadowMap.enabled;
    const elevation = sky.sunDir.y;
    const sunset = THREE.MathUtils.smoothstep(elevation, 0.012, 0.035)
      * (1 - THREE.MathUtils.smoothstep(elevation, 0.14, 0.29));
    const sunPower = canRender && sky.sun.castShadow ? sky.sun.intensity * 0.092 * sunset : 0;
    const mist = 1 - weather.p.fog;
    const lamps = canRender && mist > 0.05 && spots.length === 2 && spots.every(spot => spot.intensity > 0);
    const mountains = this.supported && weather.mountainCloud > 0.004;
    this.active = Boolean(sunPower > 0.001 || lamps || mountains);
    for (const spot of spots) spot.castShadow = lamps;
    if (!this.active) return renderer.render(scene, camera);

    renderer.getDrawingBufferSize(this.size);
    const width = Math.max(1, this.size.x);
    const height = Math.max(1, this.size.y);
    const divisor = mountains && !enabled ? 5 : mountains ? 4 : 3;
    const vw = Math.ceil(width / divisor);
    const vh = Math.ceil(height / divisor);
    this.color.setSize(width, height);
    this.volume.setSize(vw, vh);

    // Keep diagnostics for the whole frame, including the shadow and fullscreen passes.
    const autoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();
    try {
      renderer.setRenderTarget(this.color);
      renderer.render(scene, camera);
      this.renderVolume(camera, sky, weather, spots, lamps, sunPower, mist, vw, vh, enabled);
    } finally {
      renderer.setRenderTarget(null);
      renderer.info.autoReset = autoReset;
    }
  }

  renderVolume(camera, sky, weather, spots, lamps, sunPower, mist, vw, vh, highQuality) {
    const renderer = this.renderer;
    const u = this.volumePass.uniforms;
    u.clipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.eye.value.setFromMatrixPosition(camera.matrixWorld);
    u.groundY.value = sky.sun.target.getWorldPosition(this.target).y;
    u.sunDir.value.copy(sky.sunDir);
    u.sunColor.value.copy(sky.sun.color);
    u.sunPower.value = sky.sun.shadow.map ? sunPower : 0;
    u.sunDepth.value = sky.sun.shadow.map?.texture ?? null;
    u.sunMatrix.value.copy(sky.sun.shadow.matrix);
    u.density.value = 0.004 + mist * 0.048 + weather.p.sand * 0.032;
    const pass = weather.cloudPass;
    u.cloudField.value = sky.uniforms.uCloudField.value;
    u.cloudSlab.value.set(pass?.cloudBase ?? 0, pass?.cloudTop ?? 1, pass?.z ?? 0, weather.mountainCloud);
    u.cloudDrift.value.set((sky.t * 4.1 % 7400) / 7400, (sky.t * 1.8 % 7400) / 7400);
    u.cloudCover.value = weather.p.cloud;
    u.cloudQuality.value = highQuality ? 1 : 0;
    const shadowsReady = lamps && spots.every(spot => spot.shadow.map);
    u.lampPower.value = shadowsReady ? 0.72 : 0;
    if (shadowsReady) {
      u.lampColor.value.copy(spots[0].color);
      u.lampCone.value.set(Math.cos(spots[0].angle), Math.cos(spots[0].angle * (1 - spots[0].penumbra)));
      spots.forEach((spot, i) => {
        const side = i === 0 ? "left" : "right";
        const position = spot.getWorldPosition(u[side + "Pos"].value);
        spot.target.getWorldPosition(u[side + "Dir"].value).sub(position).normalize();
        u[side + "Depth"].value = spot.shadow.map.texture;
        u[side + "Matrix"].value.copy(spot.shadow.matrix);
      });
    }
    renderer.setRenderTarget(this.volume);
    this.quad.material = this.volumePass;
    renderer.render(this.screen, this.camera);
    renderer.setRenderTarget(null);
    this.quad.material = this.composite;
    this.composite.uniforms.volumeSize.value.set(vw, vh);
    this.composite.uniforms.cameraClip.value.set(camera.near, camera.far);
    this.composite.uniforms.volumeDepth.value = weather.mountainCloud > 0.004 ? camera.far : 108;
    renderer.render(this.screen, this.camera);
  }
}
