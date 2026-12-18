import * as THREE from 'three';
import { Cinematics } from '../../js/campaign/v2/cinematics.js';
import { roadX } from '../../js/world/terrain.js';

const cover = (ctx, w, h, color) => {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
};
const ease = (t) => {
  const p = THREE.MathUtils.clamp(t, 0, 1);
  return p * p * (3 - 2 * p);
};
const alpha = (t, from, until, edge = .35) => ease((t - from) / edge) * ease((until - t) / edge);
const image = async (url) => {
  const img = new Image();
  img.src = new URL(url, import.meta.url);
  await img.decode();
  return img;
};

const TRAILER_DRIVER_SEED = 2096;
const ROAD_OFFSET = 280 - 2.8;

export async function createTrailer({ width, height, fps, shadows }) {
  const h = window.__lh;
  const renderer = h.renderer;
  h.startJourney(null, { campaign: true, campaignV2: true, difficulty: 'easy', hostile: false });
  h.campaign.completeOpening();
  h.campaign.film.hide();
  h.pause();
  const world = h.camera.parent;
  const scene = world.parent;
  const fill = new THREE.DirectionalLight(0xffffff, 0);
  world.add(fill, fill.target);
  const draw = renderer.render.bind(renderer);
  renderer.render = () => {}; // The editing canvas below owns framing and time.
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = shadows;
  h.sky.sun.castShadow = shadows;

  const camera = h.camera;
  const matte = Math.round((height - width / 2.35) / 2);
  const picture = height - matte * 2;
  renderer.setSize(width, picture, false);
  camera.aspect = width / picture;
  camera.updateProjectionMatrix();
  const view = document.createElement('canvas');
  view.width = width;
  view.height = height;
  const ctx = view.getContext('2d', { alpha: false });
  const logo = await image('../../assets/branding/long-haul-logo.png');
  const cinema = new Cinematics(camera);
  const focus = new THREE.Vector3(), anchor = new THREE.Vector3(), shift = new THREE.Vector3();
  const fillOffset = new THREE.Vector3(-5, 7, -4);
  const driverOffset = new THREE.Vector3(-20, 0, -10);
  const c = h.campaign;
  const truck = h.vehicles.ensure('starter');
  truck.pinned = true;
  const env = { ambient: 25, wet: 0, sand: 0, wear: .6, night: false };
  const font = '"Avenir Next Condensed", "Arial Narrow", sans-serif';
  const scale = width / 1280;
  let shot, driver, tick, speakers, speakerBeat;

  function positionTruck(t) {
    const z = shot.drive.z + t * shot.drive.speed;
    const x = roadX(z) + ROAD_OFFSET;
    const yaw = Math.atan2(roadX(z + 4) - roadX(z - 4), 8);
    truck.place(x, z, yaw);
    truck.speed = shot.drive.speed;
    truck.vel.set(Math.sin(yaw) * truck.speed, 0, Math.cos(yaw) * truck.speed);
    for (const wheel of truck.wheels) wheel.spin = (z - shot.drive.z) / truck.def.wheelR;
    truck.update(1 / fps, env, truck.pos);
    return truck.pos;
  }

  function begin(next) {
    shot = next;
    tick = 0;
    if (c.scene) {
      c.scene = null;
      c.calChair = null;
      c.cinema.end();
      c.lighting.end();
    }
    const mission = shot.scene?.slice(0, 3) ?? (shot.setup === 'barrier' || shot.drive ? 'P04' : 'P01');
    c.st.mission = mission;
    c.st.intermission = null;
    c.syncMission(true);
    if (shot.scene) c.startScene(shot.scene);
    c.lighting.end();
    c.film.hide();

    if (shot.drive) {
      anchor.copy(positionTruck(0));
      truck.setLights(false);
      if (!driver) {
        driver = h.npcs.spawn({ id: 'trailer:driver', name: 'Cal', seed: TRAILER_DRIVER_SEED, age: 26, x: truck.pos.x + 2, z: truck.pos.z });
        if (driver.enterVehicle(truck, 'driver')) driver.attach(truck);
      }
      h.player.pos.copy(truck.pos).add(driverOffset);
    } else {
      const site = c.places[shot.site];
      anchor.set(site.x, site.y, site.z);
      if (!shot.scene) h.player.teleport(site.x - 15, site.z - 20, 0);
      if (shot.setup === 'front doors') {
        for (const door of c.world.schoolBuilding.doors.filter(door => door.pair)) door.setOpen(true, true, false);
      }
      if (shot.setup === 'barrier') {
        h.player.teleport(site.x + 8, site.z - 25, 0);
        truck.place(site.x + 4, site.z - 13, -.25);
        truck.setLights(true);
        truck.update(0, env, anchor);
      }
    }
    const absolute = (p) => [anchor.x + p[0], anchor.y + p[1], anchor.z + p[2]];
    cinema.beginTrack([{
      duration: shot.seconds,
      keys: shot.keys.map(([t, position, target, fov]) => ({ t, position: absolute(position), target: absolute(target), fov })),
    }], { entry: .4 });
    cinema.update(0);
    focus.copy(shot.drive ? truck.pos : camera.position);
    h.world.update([focus], true);
    h.vehicles.sync([focus]);
    fill.intensity = shot.fill?.[1] ?? 0;
    if (shot.fill) fill.color.set(shot.fill[0]);
    c.marker.visible = false;
    c.townLife.update(1, false);
    c.crowd.update(1, { school: mission === 'P01' });
    speakers = shot.scene ? c.people.filter(n => n.code !== 'ORIN') : [];
    speakerBeat = -1;
  }

  function typography(t) {
    const w = width, base = height - matte - 56 * scale;
    const caption = shot.captions?.find(card => t >= card.from && t < card.until);
    if (caption) {
      const amount = alpha(t, caption.from, caption.until, .55);
      ctx.save();
      ctx.globalAlpha = amount;
      const wash = ctx.createLinearGradient(0, base - 122 * scale, 0, height - matte);
      wash.addColorStop(0, '#120d0800');
      wash.addColorStop(1, '#120d08ab');
      ctx.fillStyle = wash;
      ctx.fillRect(0, base - 122 * scale, w, height - matte - base + 122 * scale);
      ctx.shadowColor = '#170c06';
      ctx.shadowBlur = 9 * scale;
      ctx.fillStyle = '#ffad42';
      ctx.font = `700 ${18 * scale}px ${font}`;
      ctx.letterSpacing = `${3 * scale}px`;
      ctx.fillText(caption.kicker, 62 * scale, base - 41 * scale);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = '#fff0d4';
      ctx.font = `700 ${39 * scale}px ${font}`;
      ctx.fillText(caption.line, 61 * scale, base + 4 * scale);
      ctx.restore();
    }
    if (shot.endCardAt != null && t >= shot.endCardAt) {
      ctx.save();
      const appear = ease((t - shot.endCardAt) / 1.25);
      ctx.fillStyle = `rgba(16,10,5,${.55 * appear})`;
      ctx.fillRect(0, matte, width, height - matte * 2);
      ctx.globalAlpha = appear;
      const logoW = 580 * scale, logoH = logoW * logo.height / logo.width;
      const center = height * .455;
      ctx.shadowColor = '#150d08';
      ctx.shadowBlur = 14 * scale;
      ctx.drawImage(logo, (w - logoW) / 2, center - logoH / 2, logoW, logoH);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffad42';
      ctx.fillRect(w / 2 - 48 * scale, center + logoH / 2 + 21 * scale, 96 * scale, 2 * scale);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff0d4';
      ctx.font = `700 ${25 * scale}px ${font}`;
      ctx.fillText('DESERT ROAD-TRIP SURVIVAL', w / 2, center + logoH / 2 + 56 * scale);
      ctx.fillStyle = '#f1c38c';
      ctx.font = `600 ${21 * scale}px ${font}`;
      ctx.fillText('xorbit.org/longhaul', w / 2, center + logoH / 2 + 90 * scale);
      ctx.restore();
    }
  }

  function frame(index) {
    const t = index / fps;
    const dt = index === 0 ? 0 : Math.max(0, (index - tick) / fps);
    tick = index;
    cinema.update(dt);
    const progress = t / shot.seconds;
    const hour = Array.isArray(shot.hour) ? THREE.MathUtils.lerp(...shot.hour, ease(progress)) : shot.hour;
    h.sky.time = hour / 24;
    env.night = hour >= 19.4;
    if (shot.drive) {
      truck.setLights(t >= shot.drive.headlightsAt);
      const position = positionTruck(t);
      shift.subVectors(position, anchor);
      camera.position.add(shift);
      h.player.pos.copy(position).add(driverOffset);
      h.world.update([position], false);
      h.vehicles.sync([position]);
      h.vehicles.update(dt, env);
      focus.copy(position);
    } else {
      // Let authored town traffic, pedestrians and the seated rigs move in their own simulation.
      c.townLife.update(dt, false);
      c.crowd.update(dt, { school: shot.site === 'school' });
      for (let remaining = dt; remaining > 1e-8; remaining -= 1 / 120) {
        h.vehicles.step(Math.min(remaining, 1 / 120), null, null, env);
      }
      h.vehicles.update(dt, env);
      focus.copy(camera.position);
    }
    const beat = Math.floor(t / 3.3);
    if (speakers.length && beat !== speakerBeat) {
      speakerBeat = beat;
      const speaker = speakers[beat % speakers.length];
      const listener = speakers.find(person => person !== speaker) || h.player;
      speaker.attendTo?.(listener, 3.3, false);
      speaker.talkFor?.(2.4);
      for (const person of speakers) if (person !== speaker) person.attendTo?.(speaker, 3.3, true);
    }
    h.npcs.update(dt, { playerPos: h.player.pos, viewPos: camera.position, lite: false, night: env.night });
    c.world.update(dt);
    c.actorCull?.update(camera.position, { vehicles: h.vehicles, npcs: h.npcs, driven: shot.drive ? truck : null, lite: false });
    h.sky.update(0, camera, focus);
    h.weather.update(dt, 0, camera, h.sky);
    fill.position.copy(camera.position).add(fillOffset);
    fill.target.position.copy(focus);
    camera.updateMatrixWorld(true);
    draw(scene, camera);
    cover(ctx, width, height, '#090705');
    ctx.drawImage(renderer.domElement, 0, matte, width, picture);
    typography(t);
    const opening = shot.fadeIn ? 1 - ease(t / shot.fadeIn) : 0;
    const closing = shot.fadeOut ? 1 - ease((shot.seconds - t) / shot.fadeOut) : 0;
    const fade = Math.max(opening, closing);
    if (fade > 0) cover(ctx, width, height, `rgba(9,7,5,${fade})`);
    return view.toDataURL('image/jpeg', .93).split(',')[1];
  }

  return { begin, frame };
}
