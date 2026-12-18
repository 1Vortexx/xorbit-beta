import * as THREE from "three";
import { CHUNK, hash01, roadDir, roadX } from "./base.js";
import { heightAt } from "./terrain.js";
import { freeRoamTown, landscapeSurface, pulloutWidth, riverAt, summitPullout, TOWN_STREETS_X, TOWN_STREETS_Z } from "./freeroam-layout.js";
import { Batch, lin, toGeometry } from "./geo.js";
import { M } from "./tex.js";
import { canopyGeometry } from "./foliage.js";

const trunks = new THREE.CylinderGeometry(.13, .24, 3.8, 8).translate(0, 1.9, 0);
const canopy = canopyGeometry();
const crop = new THREE.PlaneGeometry(.69, .54).translate(0, .27, 0);
const fieldPoint = {};
const c = Object.fromEntries(Object.entries({
  cream: 0xe5cfaa, adobe: 0xc59776, sage: 0xaab3a0, trim: 0xe7dfcb, roof: 0x786352,
  roofGray: 0x696f71, glass: 0x566d70, concrete: 0xbeb3a5, fence: 0xc8bda8, stripe: 0xe7d399,
  door: 0x704d3a, asphalt: 0x7b746c, lawn: 0xaebc78, lamp: 0xeddbb1,
}).map(([id, color]) => [id, lin(color)]));

const flowTime = { value: 0 };
let waterMaterial;
export function animateRiver(now) { flowTime.value = (now * 0.001) % 3600; }

function water() {
  if (waterMaterial) return waterMaterial;
  waterMaterial = new THREE.MeshStandardMaterial({ name: "Free Roam river", color: 0x4e7768,
    metalness: 0.33, roughness: 0.24, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  waterMaterial.onBeforeCompile = shader => {
    shader.uniforms.riverTime = flowTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 riverUv;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nriverUv = uv;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float riverTime;\nvarying vec2 riverUv;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float edge = 1.0 - smoothstep(0.16, 0.82, abs(riverUv.x * 2.0 - 1.0));
        float broad = sin(riverUv.y * 8.0 - riverTime * 0.92 + riverUv.x * 11.0);
        float wave = sin(riverUv.y * 29.0 - riverTime * 1.7 + broad * 2.3 + riverUv.x * 14.0);
        float small = sin(riverUv.y * 49.0 - riverTime * 2.4 + riverUv.x * 43.0 + wave * 0.95);
        float ripples = small * 0.05 + wave * 0.08 + broad * 0.08;
        diffuseColor.rgb = mix(vec3(0.17, 0.21, 0.13), diffuseColor.rgb, edge) * (0.96 + ripples);
        diffuseColor.a = 0.82 + edge * 0.14;
      `)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        normal = normalize(normal + vec3(ripples * 0.20, 0.0, (wave * 0.66 + small * 0.27) * 0.039));
      `);
  };
  return waterMaterial;
}

function addMesh(chunk, geometry, material, name, shadow = false) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true;
  chunk.owned.push(geometry); chunk.group.add(mesh);
  return mesh;
}

function riverMesh(chunk) {
  const P = [], U = [], I = [], pos = chunk.group.position;
  let prev = -1;
  for (let z = chunk.z0; z <= chunk.z0 + CHUNK; z += 5) {
    const r = riverAt(z);
    if (!r || r.half < 0.5) { prev = -1; continue; }
    const j = P.length / 3;
    for (const u of [-1, -0.48, 0, 0.48, 1]) {
      P.push(r.x - pos.x + u * r.half, r.y + 0.018, z - pos.z);
      U.push(u * 0.5 + 0.5, (z % 6000) / 12);
    }
    if (prev >= 0) for (let i = 0; i < 4; i++) I.push(prev + i, j + i, prev + i + 1, prev + i + 1, j + i, j + i + 1);
    prev = j;
  }
  if (!I.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  addMesh(chunk, g, water(), "Flowing river").renderOrder = 2;
}

function fieldRows(chunk, lite) {
  const plants = [], gp = chunk.group.position, m = new THREE.Matrix4(), tint = new THREE.Color();
  const step = lite ? 12 : 6;
  for (let z = chunk.z0 + 1; z < chunk.z0 + CHUNK; z += step) {
    const r = riverAt(z);
    if (!r) continue;
    for (let off = 42; off < 144; off += lite ? 9 : 5.1) {
      const shift = hash01(z * 29 + off * 123 | 0, 370);
      const x = r.x + (off + shift * .45) * r.side, pz = z + shift * 2.6;
      if (landscapeSurface(x, pz, fieldPoint).field < .65) continue;
      plants.push([x, pz, shift]);
    }
  }
  if (!plants.length) return;
  const rows = new THREE.InstancedMesh(crop, M.grass, plants.length * 2);
  plants.forEach(([x, z, seed], i) => {
    const y = heightAt(x, z), s = .85 + seed * .5;
    tint.setRGB(.63 + seed * .17, .81 + seed * .15, .36 + seed * .23);
    for (let side = 0; side < 2; side++) {
      m.makeRotationY(seed + side * Math.PI / 2);
      m.scale(new THREE.Vector3(s, s, s)); m.setPosition(x - gp.x, y, z - gp.z);
      rows.setMatrixAt(i * 2 + side, m);
      rows.setColorAt(i * 2 + side, tint);
    }
  });
  rows.name = "Valley field rows"; rows.receiveShadow = true; rows.computeBoundingSphere();
  chunk.group.add(rows); chunk.instanced.push(rows);
}

function townMesh(chunk, town, lite) {
  const { position } = chunk.group, { x, y, z } = town;
  const inside = z => z >= chunk.z0 && z < chunk.z0 + CHUNK;
  const batches = new Map();
  const batch = m => { if (!batches.has(m)) batches.set(m, new Batch()); return batches.get(m); };
  const box = (m, wx, wz, w, h, d, bottom, color, yaw = 0) => batch(m).box(wx - position.x, bottom, wz - position.z, w, h, d, yaw, color);
  const curb = (x1, z1, x2, z2, width, mat, color, lift) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.ceil(len / 3), nx = (z2 - z1) / len * width / 2, nz = -(x2 - x1) / len * width / 2;
    const points = [];
    for (let i = 0; i <= n; i++) {
      const px = x1 + (x2 - x1) * i / n, pz = z1 + (z2 - z1) * i / n;
      const pt = s => [px + s * nx - position.x, heightAt(px + s * nx, pz + s * nz) + lift, pz + s * nz - position.z];
      points.push([pt(-1), pt(1)]);
    }
    for (let i = 1; i < points.length; i++) {
      const pz = (z1 + (z2 - z1) * (i - 0.5) / n);
      if (inside(pz)) batch(mat).quad(points[i - 1][0], points[i][0], points[i][1], points[i - 1][1], color);
    }
  };
  for (const lx of TOWN_STREETS_X) {
    curb(x + lx, z - 108.5, x + lx, z + 108.5, 9, M.townRoad, c.asphalt, .079);
    for (const side of [-1, 1]) for (const [a, b] of [[-99, -5], [5, 99]]) {
      curb(x + lx + 5.5 * side, z + a, x + lx + 5.5 * side, z + b, 1.9, M.sidewalk, c.concrete, .112);
    }
  }
  for (const lz of TOWN_STREETS_Z) {
    curb(x - 92.5, z + lz, x + 92.5, z + lz, 9, M.townRoad, c.asphalt, .092);
    for (const side of [-1, 1]) for (const [a, b] of [[-83,-5],[5,83]]) {
      curb(x + a, z + lz + 5.5 * side, x + b, z + lz + 5.5 * side, 1.9, M.sidewalk, c.concrete, .114);
    }
  }
  curb(town.junction - town.side * 4, z, x - town.side * 88, z, 9, M.townRoad, c.asphalt, .10);
  if (inside(z)) {
    for (let i = 10; i < Math.abs(x - town.junction) - 94; i += 13) {
      const wx = town.junction + town.side * i;
      curb(wx - 1.8, z, wx + 1.8, z, .17, M.concrete, c.stripe, .112);
    }
    const wx = town.junction + town.side * 10, wz = z - 8, sy = heightAt(wx, wz);
    const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 192;
    const paint = canvas.getContext("2d");
    paint.fillStyle = "#3b5751"; paint.fillRect(0, 0, 512, 192);
    paint.strokeStyle = "#d3c9a5"; paint.lineWidth = 5; paint.strokeRect(9, 9, 494, 174);
    paint.fillStyle = "#f2e5bc"; paint.textAlign = "center"; paint.font = "bold 48px sans-serif";
    paint.fillText(town.name.toUpperCase(), 256, 90, 455);
    paint.font = "bold 40px sans-serif"; paint.fillText(town.side < 0 ? "TURN RIGHT" : "TURN LEFT", 256, 147);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.MeshStandardMaterial({ map, roughness: .7 });
    chunk.owned.push(sign, map);
    box(M.roadHardware, wx, wz, .093, 2.05, .093, sy, c.trim);
    box(M.roadHardware, wx + .6, wz, .093, 2.05, .093, sy, c.trim);
    const plate = addMesh(chunk, new THREE.PlaneGeometry(1.9, .71), sign, "Town turnoff");
    plate.position.set(wx + .3 - position.x, sy + 2.0, wz - position.z - .051); plate.rotation.y = Math.PI;
  }

  const trees = [];
  for (const row of [-72, -32, 32, 72]) for (const column of [-62, -29, 29, 62]) {
    const wx = x + column, wz = z + row;
    if (!inside(wz)) continue;
    const n = hash01(town.z | 0, row * 91 + column), front = Math.abs(row) > 50 ? Math.sign(row) : -Math.sign(row);
    const w = 13 + n * 3, d = 13 + (1 - n) * 3, h = 2.9 + n * .55;
    const wall = [c.cream, c.adobe, c.sage][Math.min(2, Math.floor(n * 3))];
    const roof = n > .55 ? c.roofGray : c.roof, face = wz + front * (d / 2 + .02);
    box(M.plaster, wx, wz, w, h, d, y, wall);
    batch(M.roof).gable(wx - position.x, y + h, wz - position.z, w + 1, 1.0 + .66 * n, d + 1.0, 0, roof, wall);
    box(M.wood, wx - 2, face, 1.1, 2.13, .09, y, c.door);
    box(M.concrete, wx - 2, face + front * .55, 2.2, .15, 1.6, y, c.concrete);
    for (const dx of [-4.5, 2.3, 4.5]) {
      box(M.roadHardware, wx + dx, face + front * .036, 1.55, .95, .09, y + 1.16, c.trim);
      box(M.smooth, wx + dx, face + front * .09, 1.33, .76, .04, y + 1.27, c.glass);
      box(M.roadHardware, wx + dx, face + front * .12, .046, .78, .05, y + 1.25, c.trim);
    }
    const reach = Math.abs(row) > 50 ? 104 - Math.abs(row) - 5.5 : Math.abs(row) - 5.5;
    const frontDepth = reach - d / 2, lawn = wz + front * (reach + d / 2) * .5;
    const drivewaySide = column > 0 ? 1 : -1;
    const drivewayX = wx + (n > .31 ? 3.67 : drivewaySide * 9.4);
    box(M.fieldGrass, wx, lawn, w + 8, .04, frontDepth + .1, y, c.lawn);
    box(M.sidewalk, wx - 2, lawn, 1.23, .053, frontDepth + .15, y + .03, c.concrete);
    box(M.sidewalk, drivewayX, lawn, 3.5, .08, frontDepth + .15, y, c.concrete);
    if (n > .31) {
      const garageX = drivewayX;
      box(M.roof, garageX, face + front * .16, 4.45, 2.21, .22, y, c.trim);
      box(M.roadHardware, garageX, face + front * .29, 4.52, .15, .14, y + 2.21, roof);
      for (const dy of [0.56, 1.11, 1.66]) box(M.smooth, garageX, face + front * .28, 4.42, .025, .027, y + dy, c.roofGray);
    } else {
      const porchX = wx - 2.0, porchZ = face + front * 1.12;
      box(M.wood, porchX, porchZ, 3.75, .14, 2.27, y + 2.36, roof);
      for (const dx of [-1.66, 1.66]) box(M.wood, porchX + dx, porchZ + front * .82, .13, 2.36, .13, y, c.fence);
    }
    for (const s of [-1, 1]) {
      const px = wx + s * (w / 2 + 2.25), pz = wz + front * 11.4;
      box(M.poleTimber, px, pz, .10, 1.01, .10, y, c.fence);
      if (!lite) box(M.poleTimber, px + s * .75, pz, 1.5, .65, .10, y + .12, c.fence);
    }
    trees.push([wx + 5, lawn, .66 + n * .2], [wx - 4.9, wz - front * 9.4, .68 + n * .27]);
    chunk.colliders.push({ kind: "box", x: wx, z: wz, hx: w / 2, hz: d / 2, yaw: 0, y0: y, y1: y + h + .1, soundMaterial: "concrete" });
  }
  // A small civic square and bus shelter distinguish the centre from the residential blocks.
  if (inside(z + 22)) {
    box(M.sidewalk, x + 9, z + 23, 13, .10, 24, y, c.concrete);
    box(M.roadHardware, x + 8, z + 21, 2.6, .15, 4.7, y + 2.55, c.roofGray);
    for (const dz of [-1.95, 1.95]) box(M.roadHardware, x + 8.8, z + 21 + dz, .11, 2.55, .11, y, c.roofGray);
    box(M.poleTimber, x + 9.25, z + 21, .47, .10, 3.1, y + .49, c.door);
  }
  for (const lx of [-88, 0, 88]) for (const lz of [-90, -47, 47, 90]) {
    if (!inside(z + lz)) continue;
    const wx = x + lx + 6.8, wz = z + lz;
    box(M.roadHardware, wx, wz, .17, 5.2, .17, y, c.roofGray);
    box(M.roadHardware, wx - .64, wz, 1.4, .11, .12, y + 5.02, c.roofGray);
    box(M.smooth, wx - 1.3, wz, .49, .14, .27, y + 4.98, c.lamp);
  }
  for (const [mat, data] of batches) addMesh(chunk, toGeometry(THREE, data), mat, town.name, !lite && mat !== M.sidewalk && mat !== M.townRoad && mat !== M.fieldGrass);
  if (trees.length) {
    const m = new THREE.Matrix4(), color = new THREE.Color(0x748147);
    for (const [geo, mat, lift, scale] of [[trunks, M.poleTimber, 0, 1], [canopy, M.canopy, 4.2, 2.6]]) {
      const grove = new THREE.InstancedMesh(geo, mat, trees.length);
      trees.forEach(([tx, tz, s], i) => {
        m.makeScale(scale * s, scale * s, scale * s);
        m.setPosition(tx - position.x, y + lift * s, tz - position.z);
        grove.setMatrixAt(i, m); grove.setColorAt(i, color);
      });
      grove.computeBoundingSphere(); grove.castShadow = !lite; grove.receiveShadow = true; grove.name = town.name + " street trees";
      chunk.group.add(grove); chunk.instanced.push(grove);
    }
  }
}

export function buildFreeRoamScenery(chunk, lite) {
  riverMesh(chunk);
  fieldRows(chunk, lite);
  const town = freeRoamTown(chunk.z0 + CHUNK / 2) ?? freeRoamTown(chunk.z0) ?? freeRoamTown(chunk.z0 + CHUNK);
  if (town) townMesh(chunk, town, lite);
  const pad = new Batch(), gp = chunk.group.position;
  let prev;
  for (let z = chunk.z0; z <= chunk.z0 + CHUNK; z += 4) {
    const pass = summitPullout(z), width = pass ? pulloutWidth(pass, z) : 0;
    if (width < 0.2) { prev = null; continue; }
    const d = roadDir(z);
    const point = o => {
      const x = roadX(z) + d.z * o * pass.side, pz = z - d.x * o * pass.side;
      return [x - gp.x, heightAt(x, pz) + 0.035, pz - gp.z];
    };
    const ends = [point(6.7), point(6 + width)];
    if (pass.side < 0) ends.reverse();
    if (prev) pad.quad(prev[0], ends[0], ends[1], prev[1], lin(0xaaa398));
    prev = ends;
  }
  if (pad.count) addMesh(chunk, toGeometry(THREE, pad), M.patch.gravel, "Summit gravel pullout");
}
