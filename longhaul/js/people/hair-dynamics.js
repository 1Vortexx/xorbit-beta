// Rooted coils with damped secondary motion. Solve a few guide points per lock
// in world space, then bend the visible strands along their simulated guides.
import * as THREE from "three";
import { hairMaterial } from "./hair.js";

const SEGMENTS = 22, SIDES = 7, JOINTS = 6;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;

export function addLongCoils(person, cap, style) {
  const { L, headSpace, bindWorld, bones } = person;
  const centerZ = L.E.z - L.U * 1.13;
  const scalp = cap.geometry.attributes.position;
  const roots = [];
  for (let i = 0; i < scalp.count; i++) {
    const x = scalp.getX(i), y = scalp.getY(i), z = scalp.getZ(i);
    if (z > centerZ + .011 || y < L.E.y - .065) continue;
    roots.push({ p: new THREE.Vector3(x, y, z), angle: Math.atan2(x, centerZ - z) });
  }

  const position = [], edges = [], indices = [], locks = [];
  let seed = 441;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  const along = new THREE.Vector3(), radial = new THREE.Vector3(), tangent = new THREE.Vector3();
  // Roots sit at three scalp heights so the locks have depth behind the head.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 16; i++) {
      const angle = mix(-1.52, 1.52, (i + (row % 2) * .4) / 15.4);
      const y = L.E.y + L.U * (1.52 - row * .64) + (random() - .5) * .024;
      let root, best = Infinity;
      for (const candidate of roots) {
        const distance = Math.abs(candidate.angle - angle) * .072 + Math.abs(candidate.p.y - y);
        if (distance < best) { best = distance; root = candidate.p; }
      }
      if (!root) continue;
      const a = root.clone();
      a.z += .009; // bury each attachment just inside the scalp shell
      const edge = Math.abs(Math.sin(angle));
      const slant = (random() - .5) * .039;
      const length = .39 + (random() - .48) * .13 - row * .023 - edge * .025;
      const tipX = Math.sin(angle) * (.133 + row * .014) + slant;
      const tipZ = -.232 + edge * .038 + (random() - .5) * .033;
      const curl = .006 + random() * .005;
      const phase = random() * Math.PI * 2;
      const width = .0115 + random() * .007;
      const center = u => {
        const f = Math.sin(u * 1.75), n = Math.min(1, u * 5);
        return new THREE.Vector3(
          mix(a.x, tipX, f) + n * curl * Math.sin(phase + u * 30) + slant * Math.sin(u * 3),
          a.y - length * u + n * curl * .32 * Math.sin(phase + u * 31),
          mix(a.z, tipZ, f) + n * curl * .75 * Math.cos(phase + u * 30),
        );
      };
      const nodes = Array.from({length: JOINTS}, (_, j) => ({
        rest: center(j / (JOINTS - 1)), world: new THREE.Vector3(),
        velocity: new THREE.Vector3(), target: new THREE.Vector3(), offset: new THREE.Vector3(),
      }));
      const start = position.length / 3;
      locks.push({ nodes, start });
      for (let j = 0; j <= SEGMENTS; j++) {
        const u = j / SEGMENTS, c = center(u);
        tangent.copy(center(Math.min(1, u + .01))).sub(center(Math.max(0, u - .01))).normalize();
        radial.set(0, 0, 1).cross(tangent).normalize();
        along.crossVectors(tangent, radial);
        const radius = width * (.78 + .22 * Math.sin(Math.PI * u)) * (1 - u ** 5 * .93);
        for (let k = 0; k < SIDES; k++) {
          const phi = k / SIDES * 2 * Math.PI;
          const s = Math.cos(phi) * radius, t = Math.sin(phi) * radius * .87;
          position.push(c.x + radial.x * s + along.x * t, c.y + radial.y * s + along.y * t, c.z + radial.z * s + along.z * t);
          edges.push(0, 0, 0, 1);
        }
      }
      for (let j = 0; j < SEGMENTS; j++) for (let k = 0; k < SIDES; k++) {
        const v = start + j * SIDES + k, next = start + j * SIDES + (k + 1) % SIDES;
        indices.push(v, next, v + SIDES, next, next + SIDES, v + SIDES);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.Float32BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", attribute);
  geometry.setAttribute("rest", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("gp", new THREE.Float32BufferAttribute(edges, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, hairMaterial({ ...style, soft: .0001, flow: { back: .25, down: 1 } }, L));
  mesh.name = "hair:long-coils";
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  headSpace.add(mesh);

  const shoulder = new THREE.Vector3().setFromMatrixPosition(bindWorld.upperarm_l);
  const backLimit = restBack(person, shoulder);
  const restSpine = bindWorld.spine_03.clone().invert();
  const torso = new THREE.Matrix4(), torsoInv = new THREE.Matrix4(), headInv = new THREE.Matrix4();
  const local = new THREE.Vector3(), force = new THREE.Vector3(), air = new THREE.Vector3(), offset = new THREE.Vector3();
  const lastRoot = new THREE.Vector3(), root = new THREE.Vector3(), facing = new THREE.Quaternion();
  let initialized = false;
  return {
    mesh,
    update(dt, state) {
      if (dt <= 0) return;
      root.setFromMatrixPosition(headSpace.matrixWorld);
      const snap = !initialized || root.distanceToSquared(lastRoot) > .6 ** 2;
      initialized = true;
      lastRoot.copy(root);
      headInv.copy(headSpace.matrixWorld).invert();
      torso.multiplyMatrices(bones.spine_03.matrixWorld, restSpine);
      torsoInv.copy(torso).invert();
      air.set(0, 0, -.21 * Math.min(5, state?.speed || 0));
      person.group.getWorldQuaternion(facing);
      air.applyQuaternion(facing);
      const elapsed = Math.min(dt, .075), steps = Math.ceil(elapsed * 120), step = elapsed / steps;
      const drag = Math.exp(-step * 10);
      for (const { nodes, start } of locks) {
        for (let j = 0; j < JOINTS; j++) {
          const node = nodes[j], u = j / (JOINTS - 1);
          node.target.copy(node.rest).applyMatrix4(headSpace.matrixWorld);
          if (snap || j === 0) {
            node.world.copy(node.target);
            node.velocity.set(0, 0, 0);
          }
          if (j > 0) {
            for (let k = 0; k < steps; k++) {
              force.copy(node.target).sub(node.world).multiplyScalar(mix(118, 58, u));
              force.addScaledVector(air, u);
              force.y -= .35 * u;
              node.velocity.addScaledVector(force, step).multiplyScalar(drag);
              node.world.addScaledVector(node.velocity, step);
              const lag = force.copy(node.world).sub(node.target);
              if (lag.lengthSq() > .16 ** 2) node.world.copy(node.target).add(lag.setLength(.16));

              // Move into the torso's animated frame to keep the hanging
              // lengths behind the jacket, even when the shoulders turn.
              local.copy(node.world).applyMatrix4(torsoInv);
              if (local.y < shoulder.y + .045 && Math.abs(local.x) < shoulder.x + .095) {
                const back = backLimit(local.y);
                if (local.z > back) {
                  local.z = back;
                  node.world.copy(local).applyMatrix4(torso);
                  node.velocity.multiplyScalar(.68);
                }
              }
            }
          }
          node.offset.copy(node.world).applyMatrix4(headInv).sub(node.rest);
        }
        for (let j = 0; j <= SEGMENTS; j++) {
          const f = (j / SEGMENTS) * (JOINTS - 1), n = Math.min(JOINTS - 2, Math.floor(f));
          offset.copy(nodes[n].offset).lerp(nodes[n + 1].offset, f - n);
          for (let k = 0; k < SIDES; k++) {
            const i = start + j * SIDES + k, off = i * 3;
            attribute.setXYZ(i, position[off] + offset.x, position[off + 1] + offset.y, position[off + 2] + offset.z);
          }
        }
      }
      attribute.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

function restBack(person, shoulder) {
  const top = person.garments?.filter(mesh => mesh.userData.shell?.spec.kind === "top").at(-1);
  const points = (top || person.body).geometry.attributes.position;
  const bins = new Float32Array(17).fill(-.09), bottom = shoulder.y - .52;
  const binAt = y => clamp((y - bottom) * 30, 0, bins.length - 1);
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i), x = points.getX(i);
    if (y < bottom || y > shoulder.y + .05 || Math.abs(x) > .16) continue;
    const b = Math.round(binAt(y));
    bins[b] = Math.min(bins[b], points.getZ(i));
  }
  const back = bins.map((z, i) => Math.min(z, bins[i - 1] ?? z, bins[i + 1] ?? z) - .023);
  return y => {
    const f = binAt(y), i = Math.floor(f);
    return mix(back[i], back[Math.min(i + 1, back.length - 1)], f - i);
  };
}
