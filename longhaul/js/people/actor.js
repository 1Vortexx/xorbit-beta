import * as THREE from "three";
import { buildPerson } from "./build.js";
import { wear } from "./details.js";
import { FaceRig } from "./face.js";
import { Motion } from "./motion.js";

// A visual performance attached to an existing character controller. Its
// parent still owns position, collision, dialogue and interaction targets.
export class Actor {
  constructor(def, seed, world) {
    const person = this.person = buildPerson(def);
    wear(person, def.outfits.school());
    def.hair(person);
    this.group = person.group;
    this.world = world;
    this.motion = new Motion(person, { ...def.motion, seed });
    this.face = new FaceRig(person.morphMeshes, person.eyes, person.mouth.lowerGroup, seed + 17, def.performance, person.mouth);
    if (def.expression) this.face.setExpression(def.expression, def.expressionWeight ?? .5);
    this.aim = new THREE.Vector3();
    this.point = new THREE.Vector3();
    this.eyeTarget = new THREE.Vector3();
  }

  // mode: "stand" | "sit" | "drive" (default: sit with a seat, else stand). Seated and driving poses sit on the
  // group's origin (the hip point).
  update(dt, { speed = 0, talk = false, seat = null, focus = null, pointAt = null, atMic = false, mode = null } = {}) {
    this.group.updateWorldMatrix(true, false);
    const lookAt = focus && this.world.localToWorld(this.aim.set(focus.x, focus.y, focus.z));
    const point = pointAt && this.world.localToWorld(this.point.copy(pointAt));
    const m = mode || (seat ? "sit" : "stand");
    this.motion.update(dt, { speed, talk, lookAt, pointAt: point, atMic, mode: m, anchorSeat: !!seat || m !== "stand" });
    let look;
    if (lookAt) {
      const delta = this.person.headSpace.worldToLocal(this.eyeTarget.copy(lookAt)).sub(this.person.L.E);
      const yaw = Math.atan2(delta.x, delta.z), pitch = Math.atan2(delta.y, Math.hypot(delta.x, delta.z));
      look = { yaw: THREE.MathUtils.clamp(yaw * .28, -.22, .22), pitch: THREE.MathUtils.clamp(pitch * .25, -.14, .14) };
    }
    this.face.update(dt, { talk, look });
  }

  dispose() {
    this.group.removeFromParent();
    this.person.skeleton.dispose();
    const resources = new Set();
    this.group.traverse(object => {
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
    });
    for (const resource of resources) resource.dispose();
  }
}
