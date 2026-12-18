import { buildWorld } from "./world.js";
import { heightAt } from "./layout.js";
import { createVehicleArt } from "./vehicle-art.js";
import { createAtmosphere } from "./atmosphere.js";

const SKY_VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 viewDir;
void main() {
  viewDir = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = `
precision highp float;
varying vec3 viewDir;
uniform vec3 zenith, horizon, sunDir, sunTint;
uniform float cloud, day;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)),hash(i+1.0),f.x), f.y);
}
void main() {
  vec3 d = normalize(viewDir);
  vec3 sky = mix(horizon, zenith, pow(max(d.y, 0.0), 0.48));
  float toward = max(dot(d, sunDir), 0.0);
  vec2 uv = d.xz / (max(d.y, 0.0) + 0.12) * 2.7;
  uv = vec2(uv.x + uv.y * 0.6, uv.y * 1.75);
  float f = noise(uv) * 0.58 + noise(uv * 2.25 + 23.1) * 0.27 + noise(uv * 4.32 + 48.0) * 0.15;
  float cover = smoothstep(0.61 - cloud * 0.28, 0.76, f) * smoothstep(0.03, 0.22, d.y);
  sky = mix(sky, mix(horizon, vec3(0.32, 0.34, 0.37), cloud * 0.8) * (0.65 + 0.29 * pow(toward, 8.0)), cover * 0.86);
  float glint = pow(toward, 29.0) * 0.21 + pow(toward, 240.0) * 0.23 + smoothstep(0.99986, 0.99994, toward);
  sky += sunTint * glint * day * (1.0 - 0.8 * cloud);
  gl_FragColor = vec4(sky, 1.0);
}`;

const PRESETS = {
  golden: { azimuth: [-0.42, 0.145, 0.90], light: "#ffbf82", energy: 3.35,
    hemi: 0.73, fog: "#bb9f8d", zenith: "#5c90b9", sky: "#dda887", density: 0.0010, air: 0.014, beam: 0.081, cloud: 0.16, wet: false },
  clear: { label: "Clear day", azimuth: [-0.61, 0.72, -0.33], light: "#fff2d8", energy: 3.6,
    hemi: 0.85, fog: "#aabbc2", zenith: "#3875a7", sky: "#b8cbd3", density: 0.00080, air: 0.006, beam: 0.030, cloud: 0.06, wet: false },
  rain: { label: "Rain at dusk", azimuth: [-0.30, 0.42, 0.86], light: "#a8b9db", energy: 0.56,
    hemi: 0.35, fog: "#536171", zenith: "#343e59", sky: "#736977", density: 0.0045, air: 0.044, beam: 0, cloud: 0.89, wet: true },
};

export function createRenderer(B, canvas) {
  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, powerPreference: "high-performance" });
  const scene = new B.Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new B.FreeCamera("Driver camera", new B.Vector3(), scene);
  camera.minZ = 0.12;
  camera.maxZ = 1650;
  camera.fov = 0.99;
  camera.inputs.clear();
  const color = hex => B.Color3.FromHexString(hex);
  const linear = hex => color(hex).toLinearSpace();

  const sun = new B.DirectionalLight("Sun", new B.Vector3(1, -1, -1), scene);
  sun.shadowFrustumSize = 315;
  sun.shadowMinZ = 4;
  sun.shadowMaxZ = 330;
  const hemi = new B.HemisphericLight("Sky fill", new B.Vector3(0, 1, 0), scene);
  hemi.diffuse = color("#d6e5f5");
  hemi.groundColor = color("#816647");
  const shadows = new B.ShadowGenerator(2048, sun, true);
  shadows.usePoissonSampling = true;
  shadows.bias = 0.0005;
  shadows.normalBias = 0.035;
  scene.fogMode = B.Scene.FOGMODE_EXP2;

  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure = 1.12;
  scene.imageProcessingConfiguration.contrast = 1.08;

  const sky = B.MeshBuilder.CreateSphere("Atmosphere dome", { diameter: 2600, segments: 36, sideOrientation: B.Mesh.BACKSIDE }, scene);
  const skyMat = new B.ShaderMaterial("Sky gradient and clouds", scene,
    { vertexSource: SKY_VERTEX, fragmentSource: SKY_FRAGMENT },
    { attributes: ["position"], uniforms: ["worldViewProjection", "zenith", "horizon", "sunDir", "sunTint", "cloud", "day"] });
  skyMat.disableDepthWrite = true;
  skyMat.backFaceCulling = false;
  sky.material = skyMat;
  sky.isPickable = false;
  sky.infiniteDistance = true;
  const environment = new B.ReflectionProbe("Sky for paint and wet pavement", 128, scene);
  environment.renderList = [sky];
  environment.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  scene.environmentTexture = environment.cubeTexture;
  scene.environmentIntensity = 0.42;

  const world = buildWorld(B, scene, shadows);
  const vehicleArt = createVehicleArt(B, scene, shadows);
  vehicleArt.parked(world.parkedVehicles);
  const practicals = world.lamps.map((position, index) => {
    const lamp = new B.PointLight("Street light " + index, position, scene);
    lamp.range = 18;
    lamp.diffuse = color("#ffcb84");
    lamp.intensity = 25;
    return lamp;
  });

  const lights = Array.from({ length: 2 }, () => {
    const lamp = new B.SpotLight("Truck headlight", new B.Vector3(), new B.Vector3(0, -0.06, 1), 1.02, 3.1, scene);
    lamp.diffuse = color("#ffdfaa");
    lamp.range = 85;
    lamp.intensity = 110;
    lamp.shadowMinZ = 0.22;
    lamp.shadowMaxZ = 86;
    const shadow = new B.ShadowGenerator(512, lamp, true);
    shadow.usePoissonSampling = true;
    shadow.bias = 0.0008;
    shadow.normalBias = 0.02;
    for (const mesh of shadows.getShadowMap().renderList) shadow.addShadowCaster(mesh, false);
    lamp.setEnabled(false);
    return shadow;
  });
  const atmosphere = createAtmosphere(B, scene, camera, shadows, lights);
  const atmosphereFrame = { direction: null, sunColor: new B.Color3(), lampColor: linear("#ffdda1"),
    groundY: 0, density: 0, sunlight: 0, lamps: 0 };
  const spray = new B.ParticleSystem("Rain streaks", 1400, scene);
  const drop = new B.DynamicTexture("Raindrop", { width: 16, height: 64 }, scene, false);
  const ctx = drop.getContext();
  const trail = ctx.createLinearGradient(0, 0, 0, 64);
  trail.addColorStop(0, "#d9e7ff00");
  trail.addColorStop(0.7, "#d9e7ffa0");
  trail.addColorStop(1, "#d9e7ff00");
  ctx.fillStyle = trail;
  ctx.fillRect(6, 0, 4, 64);
  drop.update();
  spray.particleTexture = drop;
  spray.emitter = new B.Vector3();
  spray.minEmitBox.set(-18, 7, -13);
  spray.maxEmitBox.set(18, 14, 32);
  spray.direction1.set(1.5, -19, 0.5);
  spray.direction2.set(2.5, -15, 1.2);
  spray.minLifeTime = 0.4;
  spray.maxLifeTime = 0.95;
  spray.minSize = 0.23;
  spray.maxSize = 0.46;
  spray.minScaleY = 2.6;
  spray.maxScaleY = 4.1;
  spray.minScaleX = spray.maxScaleX = 0.33;
  spray.emitRate = 1150;
  spray.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
  spray.color1 = new B.Color4(0.77, 0.81, 0.9, 0.34);
  spray.color2 = new B.Color4(0.65, 0.7, 0.82, 0.21);

  const direction = new B.Vector3();
  let weather;
  function setWeather(name) {
    weather = PRESETS[name];
    direction.set(...weather.azimuth).normalize();
    sun.direction.copyFrom(direction).negateInPlace();
    sun.diffuse = color(weather.light);
    atmosphereFrame.sunColor.copyFrom(linear(weather.light));
    atmosphereFrame.density = weather.air;
    atmosphereFrame.sunlight = weather.beam;
    sun.intensity = weather.energy;
    hemi.intensity = weather.hemi;
    scene.fogColor = color(weather.fog);
    scene.fogDensity = weather.density;
    skyMat.setColor3("zenith", color(weather.zenith));
    skyMat.setColor3("horizon", color(weather.sky));
    skyMat.setColor3("sunTint", color(weather.light));
    skyMat.setVector3("sunDir", direction);
    skyMat.setFloat("day", weather.wet ? 0.21 : 1);
    skyMat.setFloat("cloud", weather.cloud);
    environment.cubeTexture.resetRefreshCounter();
    scene.environmentIntensity = weather.wet ? 0.54 : 0.42;
    world.setWet(weather.wet);
    world.materials.asphalt.roughness = weather.wet ? 0.37 : 0.88;
    world.materials.asphalt.baseColor = linear(weather.wet ? "#827d77" : "#b6b7b5");
    world.materials.asphalt.normalTexture.level = weather.wet ? 0.27 : 0.65;
    world.materials.litGlass.emissiveColor = weather.wet ? linear("#ffbe68").scale(0.7) : linear("#531e09").scale(0.2);
    world.materials.bulb.emissiveColor = linear(weather.wet ? "#ffd79c" : "#674f37");
    if (weather.wet) spray.start();
    else { spray.stop(); spray.reset(); }
    return weather;
  }

  const contact = B.MeshBuilder.CreateGround("Pickup ground contact", { width: 3.2, height: 5.7 }, scene);
  const contactTexture = new B.DynamicTexture("Ground contact falloff", { width: 128, height: 128 }, scene, true);
  const contactCanvas = contactTexture.getContext();
  const falloff = contactCanvas.createRadialGradient(64, 64, 14, 64, 64, 63);
  falloff.addColorStop(0, "rgba(14,11,9,0.86)");
  falloff.addColorStop(0.55, "rgba(14,11,9,0.54)");
  falloff.addColorStop(1, "rgba(14,11,9,0)");
  contactCanvas.fillStyle = falloff;
  contactCanvas.fillRect(0, 0, 128, 128);
  contactTexture.hasAlpha = true;
  contactTexture.update();
  const contactMat = new B.StandardMaterial("Pickup contact shadow", scene);
  contactMat.diffuseTexture = contactTexture;
  contactMat.useAlphaFromDiffuseTexture = true;
  contactMat.disableLighting = true;
  contactMat.emissiveColor = B.Color3.White();
  contactMat.disableDepthWrite = true;
  contactMat.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
  contact.material = contactMat;
  contact.isPickable = false;
  const lampPosition = new B.Vector3();
  const lampAxis = new B.Vector3();
  const cameraFocus = new B.Vector3();
  const lookAt = new B.Vector3();
  const cameraGoal = new B.Vector3();
  const snapSun = new B.Vector3();
  let snap = true;

  let truckArt, seatEye;
  function bindTruck(truck) {
    truckArt = vehicleArt.bind(truck, true);
    seatEye = truck.pos.clone();
  }

  function render(truck, dt, view, headlights) {
    const q = truck.quat;
    truck.update(dt, { night: weather.wet, wet: Number(weather.wet) });
    truckArt.sync();
    const body = truckArt.root;
    const groundY = heightAt(truck.pos.x, truck.pos.z);
    contact.position.set(truck.pos.x, groundY + 0.074, truck.pos.z);
    contact.rotation.y = Math.atan2(2 * (q.y * q.w + q.x * q.z), 1 - 2 * (q.x ** 2 + q.y ** 2));
    contactMat.alpha = B.Scalar.Clamp(1 - (truck.pos.y - groundY - truck.def.comH) * 1.6, 0.14, 1);
    body.computeWorldMatrix(true);
    const matrix = body.getWorldMatrix();
    const chase = view === "chase";
    if (view === "cab") {
      truck.seatEye(seatEye);
      cameraGoal.set(seatEye.x, seatEye.y, seatEye.z);
      B.Vector3.TransformNormalFromFloatsToRef(0, -0.034, 1, matrix, lookAt);
      lookAt.scaleInPlace(16).addInPlace(cameraGoal);
    } else {
      B.Vector3.TransformCoordinatesFromFloatsToRef(chase ? 1.12 : 0, chase ? 2.65 : 0.87, chase ? -7.58 : 1.39, matrix, cameraGoal);
      B.Vector3.TransformCoordinatesFromFloatsToRef(0, chase ? 0.94 : 0.42, chase ? 7.8 : 16, matrix, lookAt);
    }
    cameraGoal.y = Math.max(heightAt(cameraGoal.x, cameraGoal.z) + 0.7, cameraGoal.y);
    const a = snap ? 1 : 1 - Math.exp(-dt * (chase ? 5.8 : 18));
    B.Vector3.LerpToRef(camera.position, cameraGoal, a, camera.position);
    B.Vector3.LerpToRef(cameraFocus, lookAt, a, cameraFocus);
    camera.setTarget(cameraFocus);
    snap = false;
    snapSun.set(Math.round(truck.pos.x / 2) * 2, 0, Math.round(truck.pos.z / 2) * 2);
    direction.scaleToRef(155, sun.position);
    sun.position.addInPlace(snapSun);

    for (let i = 0; i < lights.length; i++) {
      const lamp = lights[i].getLight();
      const [x, y, z] = truckArt.mounts[i];
      lamp.setEnabled(headlights);
      B.Vector3.TransformCoordinatesFromFloatsToRef(x, y - truck.def.comH, z + 0.1, matrix, lampPosition);
      B.Vector3.TransformNormalFromFloatsToRef(x * 0.025, -0.059, 1, matrix, lampAxis);
      lamp.position.copyFrom(lampPosition);
      lamp.direction.copyFrom(lampAxis).normalize();
    }
    // Keep the closest fixture and the fuel canopy within the material light budget.
    let nearest = -1, closest = Infinity;
    for (let i = 0; i < practicals.length; i++) {
      const lamp = practicals[i];
      const dist = B.Vector3.DistanceSquared(lamp.position, body.position);
      if (dist < closest) { nearest = i; closest = dist; }
    }
    for (let i = 0; i < practicals.length; i++) {
      practicals[i].setEnabled(weather.wet && closest < 3400 && (i === nearest || i < 2));
    }
    spray.emitter.copyFrom(body.position);
    atmosphereFrame.direction = direction;
    atmosphereFrame.groundY = groundY;
    atmosphereFrame.lamps = headlights ? (weather.wet ? 0.78 : 0.11) : 0;
    atmosphere.update(atmosphereFrame);
    scene.render();
  }

  function collidersNear(x, z, range) {
    return world.colliders.filter(c => Math.abs(c.x - x) < range + (c.hx || c.r) && Math.abs(c.z - z) < range + (c.hz || c.r));
  }

  return { engine, scene, setWeather, bindTruck, render, collidersNear,
    setAtmosphere: atmosphere.setEnabled, snap: () => { snap = true; } };
}
