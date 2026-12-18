import { Vehicle } from "../../js/vehicles/vehicle.js";
import { setGround } from "../../js/vehicles/ground.js";
import { createRenderer } from "./renderer.js";
import { heightAt, roadDir, roadX, roadY, ROUTE, surfaceAt, TOWN } from "./layout.js";

const $ = id => document.getElementById(id);
const keys = new Set();
const driving = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "Space"]);
const STEP = 1 / 120;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const cameras = ["chase", "cab", "hood"];
const cameraLabels = ["Chase view", "Cab view", "Hood view"];

async function boot() {
  const B = globalThis.BABYLON;
  if (!B) throw new Error("The local Babylon.js package did not load.");
  const view = createRenderer(B, $("view"));
  if (view.engine.webGLVersion < 2) throw new Error("This prototype requires WebGL2.");
  setGround({ heightAt, roadDir, roadX, roadY, surfaceAt });
  const truck = new Vehicle({ type: "pickup", seed: 42, getColliders: view.collidersNear });
  truck.occupied = true;
  truck.toggleIgnition();
  view.bindTruck(truck);

  const weatherButtons = [...document.querySelectorAll("[data-weather]")];
  let spawn = "approach", camera = 0, cruise = false, headlights = false;
  let accumulator = 0, reportAt = 0;
  const env = { ambient: 27, wet: 0, sand: 0, wear: 0, night: false };

  function setCruise(value) {
    cruise = value;
    $("cruise").setAttribute("aria-pressed", String(value));
  }

  function setLights(value) {
    headlights = truck.setLights(value);
    $("lights").setAttribute("aria-pressed", String(headlights));
  }

  function reset(place = spawn) {
    spawn = place;
    setCruise(false);
    keys.clear();
    const z = place === "fuel" ? TOWN.fuelZ - 1 : place === "street" ? 242 : 52;
    if (place === "fuel") truck.place(TOWN.fuelX + 10.8, z, 0);
    else truck.placeOnRoad(z);
    view.snap();
    $("status").textContent = place === "fuel" ? "Mesa Fuel · press E or select Refuel"
      : place === "street" ? "Main street · turn into Mesa Fuel to refuel" : "Town approach · follow the highway to Main Street";
  }

  function setWeather(name) {
    const sceneWeather = view.setWeather(name);
    env.wet = sceneWeather.wet ? 1 : 0;
    env.night = sceneWeather.wet;
    env.ambient = sceneWeather.wet ? 17 : 27;
    setLights(sceneWeather.wet);
    for (const button of weatherButtons) button.setAttribute("aria-pressed", String(button.dataset.weather === name));
  }

  function readInput() {
    if (!cruise) return {
      throttle: Number(keys.has("KeyW")) - Number(keys.has("KeyS")),
      steer: Number(keys.has("KeyA")) - Number(keys.has("KeyD")),
      handbrake: keys.has("Space"),
    };
    const ahead = truck.pos.z + 19;
    const target = Math.atan2(roadX(ahead) - 2 - truck.pos.x, 19);
    const forward = Math.atan2(2 * (truck.quat.y * truck.quat.w + truck.quat.x * truck.quat.z),
      1 - 2 * (truck.quat.x ** 2 + truck.quat.y ** 2));
    const delta = target - forward;
    const targetSpeed = truck.pos.z >= TOWN.start - 25 && truck.pos.z <= TOWN.end ? 10 : 14;
    return { throttle: clamp((targetSpeed - truck.speed) * 0.19, -0.38, 0.74),
      steer: clamp(Math.atan2(Math.sin(delta), Math.cos(delta)) * 1.9, -1, 1) };
  }

  function atPump() {
    return Math.hypot(truck.pos.x + 13.3, truck.pos.z - TOWN.fuelZ) < 7.4 && Math.abs(truck.speed) < 1;
  }

  for (const button of weatherButtons) button.onclick = () => setWeather(button.dataset.weather);
  $("approach").onclick = () => reset("approach");
  $("street").onclick = () => reset("street");
  $("fuel").onclick = () => reset("fuel");
  $("cruise").onclick = () => setCruise(!cruise);
  $("camera").onclick = () => {
    camera = (camera + 1) % cameras.length;
    view.snap();
    $("camera").textContent = cameraLabels[(camera + 1) % cameras.length];
  };
  $("lights").onclick = () => setLights(!headlights);
  $("atmosphere").onclick = () => {
    const toggle = $("atmosphere");
    const enabled = toggle.getAttribute("aria-pressed") !== "true";
    view.setAtmosphere(enabled);
    toggle.setAttribute("aria-pressed", String(enabled));
  };
  $("refuel").onclick = () => {
    if (atPump()) {
      truck.addFluid("fuel", truck.def.tank);
      $("status").textContent = "Refueled at Mesa Fuel";
    }
  };
  addEventListener("keydown", event => {
    if (!driving.has(event.code)) {
      if (event.repeat) return;
      if (event.code === "KeyR") reset();
      if (event.code === "KeyH") $("controls").hidden = !$("controls").hidden;
      if (event.code === "KeyE" && atPump()) $("refuel").click();
      return;
    }
    if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    keys.add(event.code);
    setCruise(false);
  });
  addEventListener("keyup", event => keys.delete(event.code));
  addEventListener("blur", () => keys.clear());
  addEventListener("resize", () => view.engine.resize());

  setWeather("golden");
  reset();
  await view.scene.whenReadyAsync();
  for (const button of document.querySelectorAll("button")) button.disabled = false;

  view.engine.runRenderLoop(() => {
    const dt = Math.min(0.09, view.engine.getDeltaTime() / 1000);
    accumulator += dt;
    const control = readInput();
    while (accumulator >= STEP) {
      truck.step(STEP, control, env);
      accumulator -= STEP;
    }
    if (truck.pos.z > ROUTE.end - 12 || truck.pos.z < ROUTE.start + 12 || Math.abs(truck.pos.x) > 178) {
      reset();
      $("status").textContent = "Route boundary · returned to your starting point";
    }
    view.render(truck, dt, cameras[camera], headlights);
    const now = performance.now();
    if (now > reportAt) {
      reportAt = now + 300;
      $("refuel").hidden = !atPump();
      const speed = Math.round(Math.abs(truck.speed) * 3.6);
      const distance = Math.max(0, TOWN.start - truck.pos.z);
      const place = distance ? `${Math.round(distance)} m to town` : truck.pos.z < TOWN.end ? "Main street" : "Mesa pass";
      $("trip").textContent = `${speed} km/h · ${place} · ${Math.round(truck.fuel)} L · Babylon.js ${B.Engine.Version} · ${Math.round(view.engine.getFps())} fps`;
    }
  });
}

boot().catch(error => {
  $("status").textContent = `Could not open the prototype. ${error.message}`;
  console.error(error);
});
