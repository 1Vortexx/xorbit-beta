import * as THREE from "three";
import { CameraRig } from "../js/camera.js";
import { rebase, worldRoot } from "../js/core/origin.js";
import { Sky } from "../js/sky.js";
import { Weather } from "../js/weather.js";
import { VolumetricLight } from "../js/volumetric-light.js";
import { settingsFor } from "../js/perf.js";
import { Vehicles, prepare as prepareVehicles } from "../js/vehicles/index.js";
import { World, prepare as prepareWorld } from "../js/world/index.js";
import { nextSiteAfter, siteToWorld } from "../js/world/sites.js";
import { roadDir, roadX, setSeed } from "../js/world/terrain.js";

const $ = (id) => document.getElementById(id);
const presetButtons = [...document.querySelectorAll("[data-preset]")];
const presets = {
  sun: { time: 0.271, type: "hazy", visibility: 3300, wetness: 0, lights: false },
  fog: { time: 0.88, type: "hazy", visibility: 415, wetness: 0, lights: true },
  rain: { time: 0.75, type: "rain", visibility: 2400, wetness: 1, lights: true },
};
const STEP = 1 / 120;
const drivingKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "Space"]);
const scan = (frames, fraction) => {
  const sorted = frames.slice().sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1];
};

async function run() {
  const params = new URLSearchParams(location.search);
  const lite = params.get("quality") === "lite";
  const quality = settingsFor(lite);
  const renderer = new THREE.WebGLRenderer({ canvas: $("game"), antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  scene.add(worldRoot);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 4800);
  worldRoot.add(camera);
  const rig = new CameraRig(camera);
  const sky = new Sky(worldRoot, scene);
  const weather = new Weather(worldRoot, scene);
  const volume = new VolumetricLight(renderer);
  const world = new World({ root: worldRoot });
  sky.setQuality(quality);
  weather.setQuality(quality);
  world.setOptions(quality);
  const vehicles = new Vehicles({
    root: worldRoot,
    getColliders: (x, z, range) => world.collidersNear(x, z, range),
  });
  const resize = () => {
    const canvas = renderer.domElement;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener("resize", resize);

  const seed = 42;
  setSeed(seed);
  await prepareWorld((_, label) => { $("status").textContent = label; });
  await prepareVehicles((_, label) => { $("status").textContent = label; });
  const station = nextSiteAfter(200, "station");
  const truck = vehicles.spawnStarter(undefined, seed);
  truck.occupied = true;
  truck.toggleIgnition();
  const keys = new Set();
  const look = { yaw: 0, pitch: 0 };
  const focus = [truck.pos];
  const forward = new THREE.Vector3();
  const routeStart = new THREE.Vector3();
  const frames = [];
  let selected, inCab = false, cruise = false, volumeEnabled = true, wetEnabled = true;
  let last, accumulator = 0, lastReport = 0;

  function select(name) {
    selected = name;
    const p = presets[name];
    setCruise(false);
    keys.clear();
    weather.baseFar = p.visibility;
    weather.restore({ current: p.type, target: p.type, blend: 1, hoursLeft: 6, wetness: p.wetness });
    sky.time = p.time;
    if (name === "sun") {
      const start = siteToWorld(station, -3, 24);
      const goal = siteToWorld(station, -3, 7);
      truck.place(start.x, start.z, Math.atan2(goal.x - start.x, goal.z - start.z));
    } else truck.placeOnRoad(station.zRoad - (name === "fog" ? 100 : 180));
    truck.setLights(p.lights);
    routeStart.copy(truck.pos);
    world.update(focus, true);
    rig.snap();
    frames.length = 0;
    $("metrics").textContent = "";
    for (const button of presetButtons) button.setAttribute("aria-pressed", String(button.dataset.preset === name));
    $("lights").setAttribute("aria-pressed", String(truck.lights));
    $("status").textContent = name === "sun" ? `Sunrise at ${station.name}`
      : name === "fog" ? "Fog on the highway" : "Wet highway after dusk";
  }

  function setCruise(on) {
    cruise = on;
    $("cruise").setAttribute("aria-pressed", String(on));
  }

  function input() {
    if (cruise && selected !== "sun") {
      forward.set(0, 0, 1).applyQuaternion(truck.quat);
      const ahead = truck.pos.z + 18;
      const desired = Math.atan2(roadX(ahead) - roadDir(ahead).z * 2 - truck.pos.x, 18);
      const turn = desired - Math.atan2(forward.x, forward.z);
      return {
        throttle: THREE.MathUtils.clamp((11 - truck.speed) * 0.18, -0.2, 0.65),
        steer: THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.8, -1, 1),
      };
    }
    return {
      throttle: cruise ? 0.35 : Number(keys.has("KeyW")) - Number(keys.has("KeyS")),
      steer: Number(keys.has("KeyA")) - Number(keys.has("KeyD")),
      handbrake: keys.has("Space"),
    };
  }

  for (const button of presetButtons) button.onclick = () => select(button.dataset.preset);
  $("volume").onclick = () => {
    volumeEnabled = !volumeEnabled;
    $("volume").setAttribute("aria-pressed", String(volumeEnabled));
    frames.length = 0;
  };
  $("wet").onclick = () => {
    wetEnabled = !wetEnabled;
    $("wet").setAttribute("aria-pressed", String(wetEnabled));
  };
  $("lights").onclick = () => $("lights").setAttribute("aria-pressed", String(truck.setLights()));
  $("camera").onclick = () => {
    inCab = !inCab;
    rig.snap();
    $("camera").textContent = inCab ? "Chase view" : "Cab view";
  };
  $("cruise").onclick = () => setCruise(!cruise);
  addEventListener("keydown", (event) => {
    if (!drivingKeys.has(event.code)) {
      if (event.code === "KeyR" && !event.repeat) select(selected);
      return;
    }
    if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    keys.add(event.code);
    if (cruise) setCruise(false);
  });
  addEventListener("keyup", (event) => keys.delete(event.code));
  addEventListener("blur", () => keys.clear());

  const requested = params.get("scene");
  select(Object.hasOwn(presets, requested) ? requested : "sun");
  for (const button of document.querySelectorAll("button")) button.disabled = false;
  $("volume").disabled = lite || !volume.supported;
  $("volume").setAttribute("aria-pressed", String(!lite && volume.supported));

  function frame(now) {
    const elapsed = (now - (last ?? now)) / 1000;
    last = now;
    const dt = Math.min(elapsed, 0.1);
    const env = { ambient: weather.ambient(sky.time), wet: weather.wet, sand: weather.p.sand, wear: 0, night: sky.night };
    accumulator += dt;
    const drive = input();
    while (accumulator >= STEP) {
      vehicles.step(STEP, truck, drive, env);
      accumulator -= STEP;
    }
    // Stop assisted motion before the sun demo reaches the station canopy.
    if (cruise && selected === "sun" && Math.hypot(truck.pos.x - station.x, truck.pos.z - station.z) < 17) {
      setCruise(false);
    }
    world.update(focus, false);
    vehicles.sync(focus);
    vehicles.update(dt, env);
    if (inCab) rig.cab(dt, truck, look, 0.35);
    else rig.chase(dt, truck, look, 1);
    rebase(truck.pos);
    weather.update(dt, 0, camera, sky);
    sky.update(0, camera, truck.pos);
    world.setWet(wetEnabled ? weather.wet : 0);
    volume.render(scene, camera, sky, weather, vehicles.spots, !lite && volumeEnabled);
    if (elapsed && !document.hidden) frames.push(elapsed * 1000);
    if (frames.length > 160) frames.shift();
    if (now - lastReport >= 500 && frames.length) {
      lastReport = now;
      const mode = lite ? "Lite" : !volume.supported ? "HDR target unavailable" : volume.active ? "volumetrics on" : "volumetrics off";
      const distance = Math.hypot(truck.pos.x - routeStart.x, truck.pos.z - routeStart.z);
      $("metrics").textContent = `Three.js r${THREE.REVISION} · ${mode} · ${Math.abs(truck.speed * 3.6).toFixed(0)} km/h`
        + ` · ${Math.round(distance)} m from start · frame p50 ${scan(frames, 0.5).toFixed(1)} ms`
        + ` · p95 ${scan(frames, 0.95).toFixed(1)} ms · n ${frames.length}`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

run().catch((error) => {
  $("status").textContent = `Prototype could not start. ${error.message}`;
  console.error(error);
});
