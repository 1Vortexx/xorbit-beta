// A single skinned draw for a background person. The NPC's existing joints
// still drive its walk, seated activities, facial motion and vehicle poses.
import * as THREE from "three";
import { rng } from "../world/terrain.js";

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 });
const SHIRTS = [0x6f826d, 0x854c45, 0x526d79, 0xa38762, 0x746487, 0x627c82, 0xb59970, 0x6b525a];
const TROUSERS = [0x3e4550, 0x495048, 0x544d43, 0x343a40, 0x695e51];
const SKIN = [0x865238, 0xaf7755, 0xca966e, 0x704733, 0xe1b28a, 0x9b694d, 0xd6a788];
const HAIR = [0x24201f, 0x503827, 0x784b31, 0x423534, 0x947351, 0x302722];
const SHOES = [0x37342f, 0x534334, 0x434a47, 0x564445];

export function dressCrowdRig(rig, seed) {
  const { body, hips, spine, head, arms, elbows, hands, legs, knees, feet, face, role } = rig;
  const random = rng(seed ^ 0x4c484352);
  const pick = list => list[Math.floor(random() * list.length)];
  const uniform = role === "police";
  const shirt = uniform ? 0x354f68 : pick(SHIRTS);
  const pants = uniform ? 0x263546 : pick(TROUSERS);
  const skin = pick(SKIN);
  const hair = new THREE.Color(pick(HAIR)).lerp(new THREE.Color(0xafaaa4),
    THREE.MathUtils.clamp((rig.age - 48) / 43, 0, .82)).getHex();
  const shoes = pick(SHOES);
  const overshirt = !uniform && random() < .42;
  const shortSleeves = !uniform && !overshirt && random() < .58;
  const haircut = uniform ? "cap" : pick(["crop", "coils", "swept", "bob", "tied", "cap"]);
  const frame = .9 + random() * .14;
  const faceWidth = .9 + random() * .17;

  if (rig.age < 17) {
    body.scale.multiplyScalar(.94);
    rig.height = body.scale.y;
    rig.scale = { w: body.scale.x, h: body.scale.y };
  }
  rig.style.stoop *= .6;
  Object.assign(rig.colors, { skin, shirt, pants, hair });

  body.updateWorldMatrix(true, true);
  const bones = [hips, spine, head, ...arms, ...elbows, ...hands, ...legs, ...knees, ...feet, ...face.eyes, face.mouth];
  const ids = new Map(bones.map((bone, index) => [bone, index]));
  const centers = new Map(bones.map(bone => [bone, body.worldToLocal(bone.getWorldPosition(new THREE.Vector3()))]));
  const positions = [], colors = [], indices = [], skinIndex = [], skinWeight = [];
  const color = new THREE.Color();
  const tone = (hex, brightness) => new THREE.Color(hex).multiplyScalar(brightness).getHex();

  const section = (y, rx, rz, tint, bone, z = 0, other = bone, blend = 0, x = 0) =>
    ({ y, rx, rz, tint, bone, z, other, blend, x });

  const vertex = (x, y, z, row, shade = 1) => {
    positions.push(x, y, z);
    color.setHex(row.tint).multiplyScalar(shade);
    colors.push(color.r, color.g, color.b);
    skinIndex.push(ids.get(row.bone), ids.get(row.other), 0, 0);
    skinWeight.push(1 - row.blend, row.blend, 0, 0);
  };

  function loft(anchor, rows, sides, silhouette = null, offsetX = 0) {
    const { x: cx, y, z } = centers.get(anchor), x = cx + offsetX;
    const start = positions.length / 3;
    for (const [r, row] of rows.entries()) {
      for (let i = 0; i < sides; i++) {
        const a = i / sides * Math.PI * 2, facing = Math.cos(a);
        const dy = silhouette ? silhouette(r, facing, Math.sin(a)) : 0;
        vertex(x + row.x + Math.sin(a) * row.rx, y + row.y + dy, z + row.z + facing * row.rz,
          row, .93 + .07 * facing);
      }
    }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < sides; i++) {
      const a = start + r * sides + i, b = start + r * sides + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
    const last = rows.at(-1);
    // Close the ends. A slightly domed cap hides the cut when a cuff bends.
    const bottom = positions.length / 3;
    vertex(x + rows[0].x, y + rows[0].y, z + rows[0].z, rows[0]);
    const top = positions.length / 3;
    vertex(x + last.x, y + last.y, z + last.z, last);
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides, end = start + (rows.length - 1) * sides;
      indices.push(start + i, bottom, start + next, end + i, end + next, top);
    }
  }

  function oval(anchor, x, y, z, rx, ry, rz, tint, sides = 8) {
    loft(anchor, [-.9, -.58, 0, .58, .9].map(h => {
      const r = Math.sqrt(1 - h * h);
      return section(y + h * ry, r * rx, r * rz, tint, anchor, z);
    }), sides, null, x);
  }

  const darkShirt = tone(shirt, .71), lightShirt = tone(shirt, 1.15), darkPants = tone(pants, .77);
  loft(hips, [
    section(-.103, .097 * frame, .058, darkPants, hips), section(-.063, .143 * frame, .084, pants, hips),
    section(-.026, .173 * frame, .104, pants, hips), section(.032, .17 * frame, .112, pants, hips),
    section(.059, .155 * frame, .106, darkPants, hips),
  ], 14);
  loft(spine, [
    section(-.044, .164 * frame, .121, darkShirt, hips, 0),
    section(-.015, .163 * frame, .123, shirt, hips, 0, spine, .46),
    section(.126, .153 * frame, .112, shirt, spine),
    section(.253, .178 * frame, .12, shirt, spine, .009),
    section(.369, .199 * frame, .108, lightShirt, spine, .005),
    section(.424, .19 * frame, .094, shirt, spine),
    section(.452, .091, .067, darkShirt, spine),
    section(.463, .066, .059, darkShirt, spine),
  ], 16);
  loft(spine, [
    section(.449, .064, .056, skin, spine), section(.486, .055, .053, skin, spine),
    section(.525, .057, .05, skin, head),
  ], 12);
  if (overshirt || uniform) {
    oval(spine, .009, .25, .117, .014, .169, .015, darkShirt);
    oval(spine, -.091, .292, .119, .045, .025, .0045, lightShirt);
  }
  if (uniform) oval(spine, -.104, .346, .103, .025, .028, .014, 0xbc9b57);

  const W = x => x * faceWidth;
  loft(head, [
    section(-.121, W(.031), .037, tone(skin, .82), head, .008),
    section(-.104, W(.056), .059, tone(skin, .91), head, .014),
    section(-.067, W(.077), .070, skin, head, .012),
    section(-.019, W(.092), .086, skin, head, .005),
    section(.023, W(.091), .083, skin, head),
    section(.066, W(.088), .082, tone(skin, 1.04), head, -.004),
    section(.106, W(.071), .063, skin, head, -.008),
    section(.126, W(.033), .035, skin, head, -.012),
  ], 20);
  oval(head, 0, -.001, .087, .017, .029, .022, skin, 10);
  const pupil = pick([0x302922, 0x484538, 0x343e44]);
  for (const side of [-1, 1]) {
    oval(head, W(.09) * side, -.006, -.017, .015, .028, .022, skin);
    oval(head, W(.037) * side, .035, .077, .022, .0048, .0085, hair);
    const eyelid = face.eyes[side === -1 ? 0 : 1];
    eyelid.position.set(W(.038) * side, .018, .078);
    centers.set(eyelid, centers.get(head).clone().add(eyelid.position));
    oval(eyelid, 0, 0, 0, .015, .0075, .006, 0xd4c5b6);
    oval(eyelid, 0, -.0005, .005, .007, .0072, .0035, pupil);
  }
  face.mouth.position.set(0, -.067, .083);
  centers.set(face.mouth, centers.get(head).clone().add(face.mouth.position));
  oval(face.mouth, 0, 0, 0, .025, .0035, .005, tone(skin, .65));

  const capColor = haircut === "cap" ? (uniform ? 0x2a4056 : tone(shirt, .72)) : hair;
  loft(head, [
    section(.037, W(.093), .09, capColor, head, -.007),
    section(.08, W(.095), .087, capColor, head, -.006),
    section(.114, W(.083), .075, tone(capColor, 1.07), head, -.009),
    section(.137, W(.052), .05, capColor, head, -.012),
    section(.144, W(.017), .023, capColor, head, -.016),
  ], 18, (ring, front, side) => {
    if (ring === 0) {
      if (haircut === "cap") return .03;
      const nape = haircut === "bob" ? -.117 : -.056;
      return front > .35 ? .021 + (haircut === "swept" ? side * .024 : 0) : nape * (1 - Math.max(0, front));
    }
    return haircut === "swept" ? side * .012 : 0;
  });
  if (haircut === "cap") oval(head, 0, .064, .091, .077, .012, .056, capColor, 12);
  if (haircut === "tied") oval(head, 0, -.023, -.107, .066, .034, .042, hair);
  if (haircut === "coils") {
    for (const [x, z, height] of [[-.035, .014, .132], [.038, .006, .128], [0, -.044, .134]]) {
      oval(head, x, height, z, .046, .032, .046, tone(hair, 1.06));
    }
  }

  for (let i = 0; i < 2; i++) {
    const inward = i === 0 ? 1 : -1;
    const leg = legs[i], knee = knees[i], foot = feet[i];
    loft(leg, [
      section(-.765, .056, .064, darkPants, knee),
      section(-.653, .058, .064, pants, knee),
      section(-.525, .066, .071, pants, knee),
      section(-.448, .073, .078, pants, knee, 0, leg, .22),
      section(-.42, .075, .081, pants, leg, .002, knee, .5),
      section(-.369, .079, .081, pants, leg, 0, knee, .15),
      section(-.215, .083, .089, pants, leg),
      section(-.04, .085, .093, pants, leg, 0, hips, .18),
      section(.017, .074, .078, pants, hips, 0, leg, .38, inward * .018),
    ], 12);
    loft(foot, [
      section(-.097, .065, .119, tone(shoes, .55), foot, .038),
      section(-.077, .068, .123, tone(shoes, .64), foot, .039),
      section(-.068, .066, .12, shoes, foot, .041),
      section(-.042, .063, .114, shoes, foot, .038),
      section(-.02, .06, .087, tone(shoes, 1.17), foot, .018),
      section(.033, .053, .056, shoes, foot),
    ], 12);

    const arm = arms[i], elbow = elbows[i], hand = hands[i];
    const forearm = shortSleeves ? skin : shirt;
    loft(arm, [
      section(-.447, .028, .035, forearm, elbow, .008),
      section(-.402, .035, .046, forearm, elbow, .006),
      section(-.318, .046, .051, forearm, elbow, .005, arm, .1),
      section(-.272, .048, .052, forearm, elbow, .003, arm, .46),
      section(-.217, .048, .051, forearm, arm, 0, elbow, .12),
      section(-.16, .049, .05, shortSleeves ? skin : shirt, arm),
      section(-.151, .055, .057, darkShirt, arm),
      section(-.09, .059, .06, shirt, arm),
      section(-.027, .062, .068, shirt, arm, 0, spine, .12, inward * .012),
      section(.015, .052, .061, lightShirt, arm, 0, spine, .26, inward * .027),
      section(.038, .032, .043, shirt, arm, 0, spine, .46, inward * .046),
      section(.044, .01, .019, shirt, spine, 0, arm, .35, inward * .061),
    ], 12);
    oval(hand, 0, -.032, .009, .035, .058, .027, skin, 10);
    oval(hand, i === 0 ? .026 : -.026, -.02, .019, .015, .026, .014, skin);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeight, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const original = [];
  body.traverse(object => {
    if (object.isMesh && object.parent !== rig.knife) original.push(object);
  });
  for (const mesh of original) mesh.removeFromParent();

  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = "Background character";
  mesh.castShadow = mesh.receiveShadow = true;
  body.add(mesh);
  body.updateWorldMatrix(true, true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.computeBoundingSphere();
  // This bound contains the full arm swing and raised hands as well as bind pose.
  mesh.boundingSphere.radius *= 1.24;
  rig.crowdMesh = mesh;
}

export function disposeCrowdRig(rig) {
  const mesh = rig.crowdMesh;
  if (!mesh) return;
  mesh.skeleton.dispose();
  mesh.geometry.dispose();
  rig.crowdMesh = null;
}
