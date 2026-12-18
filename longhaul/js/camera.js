// Long Haul – camera rig: cab (default), chase, on foot and the slow menu shot.
// The camera lives under worldRoot, so positions here are absolute world coordinates.
import * as THREE from "three";
import { heightAt } from "./world/terrain.js";

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwd = new THREE.Vector3();
const lookQ = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, "YXZ");
const Y = new THREE.Vector3(0, 1, 0);
const aimM = new THREE.Matrix4();
// Object3D.lookAt takes a scene-space target, but the camera sits under the origin-shifted worldRoot.
// Aim in the camera's own (absolute world) space instead; worldRoot only translates.
function aim(cam, target) { cam.quaternion.setFromRotationMatrix(aimM.lookAt(cam.position, target, cam.up)); }

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.chasePos = new THREE.Vector3();
    this.chaseReady = false;
    this.chaseYaw = 0; this.chaseY = 0;
    this.shakeAmt = 0;
    this.menuAngle = 0.6;
    this.fovKick = 0;
  }

  shake(amount) { this.shakeAmt = Math.min(0.5, this.shakeAmt + amount); }
  snap() { this.chaseReady = false; }

  // motion: 0..1 preference (0 = no bob, sway, shake or speed FOV)
  cab(dt, vehicle, look, motion) {
    const cam = this.camera;
    if (vehicle.renderEye) vehicle.renderEye(tmp); else vehicle.seatEye(tmp);
    const m = vehicle.camMotion;
    if (m && motion > 0) {
      tmp2.set(m.x || 0, m.y || 0, m.z || 0).multiplyScalar(motion).applyQuaternion(vehicle.quat);
      tmp.add(tmp2);
    }
    cam.position.copy(tmp);
    euler.set(look.pitch, look.yaw, (m && m.roll ? m.roll : 0) * motion);
    cam.quaternion.copy(vehicle.renderQuat || vehicle.quat).multiply(lookQ.setFromEuler(euler));
    cam.rotateY(Math.PI); // the camera looks down −z, vehicles face +z
  }

  // zoom: distance multiplier (prefs.chaseZoom, 0.5 close … 2.5 far)
  // The camera sits a fixed distance behind the vehicle and swings round after it in a turn (the heading is smoothed,
  // not the position, so it never drops further back as speed rises); its height is smoothed so suspension and small
  // bumps don't shake the frame. It follows the drawn, interpolated pose.
  chase(dt, vehicle, look, zoom = 1) {
    const cam = this.camera, pos = vehicle.renderPos || vehicle.pos;
    fwd.set(0, 0, 1).applyQuaternion(vehicle.renderQuat || vehicle.quat);
    fwd.y = 0;
    const heading = fwd.lengthSq() > 0.01 ? Math.atan2(fwd.x, fwd.z) : this.chaseYaw;
    // Longer and taller vehicles (vans, trucks, the bus) are framed from further back and higher up
    const d = vehicle.def, size = d ? Math.max(1, Math.min(2.3, (d.zFront - d.zRear) / 5.2, d.height / 1.6)) : 1;
    const speed = Math.abs(vehicle.speed || 0);
    const dist = 7.6 * zoom * size * (1 + Math.min(0.1, speed * 0.0025));
    const height = 2.9 * (0.55 + 0.45 * zoom) * Math.sqrt(size) + Math.max(-1, Math.min(2.5, look.pitch * 3));
    const fresh = !this.chaseReady;
    if (fresh) { this.chaseYaw = heading; this.chaseY = pos.y; this.chaseReady = true; }
    else {
      const dh = Math.atan2(Math.sin(heading - this.chaseYaw), Math.cos(heading - this.chaseYaw));
      // Swing faster when the heading runs away (a spin) so the vehicle never leaves the frame
      this.chaseYaw += dh * (1 - Math.exp(-dt * (3.2 + Math.abs(dh) * 4)));
      this.chaseY += (pos.y - this.chaseY) * (1 - Math.exp(-dt * 7));
    }
    const yaw = this.chaseYaw + look.yaw, sx = Math.sin(yaw), sz = Math.cos(yaw);
    tmp.set(pos.x - sx * dist, this.chaseY + height, pos.z - sz * dist);
    tmp.y = Math.max(tmp.y, heightAt(tmp.x, tmp.z) + 0.9);
    // Never let the camera sink into a dune (eased up rather than popped)
    if (fresh || Math.abs(this.chasePos.y - tmp.y) > 6) this.chasePos.copy(tmp);
    else { this.chasePos.x = tmp.x; this.chasePos.z = tmp.z; this.chasePos.y += (tmp.y - this.chasePos.y) * (1 - Math.exp(-dt * 12)); }
    this.chasePos.y = Math.max(this.chasePos.y, heightAt(this.chasePos.x, this.chasePos.z) + 0.6);
    cam.position.copy(this.chasePos);
    tmp2.set(pos.x + sx * 3.5 * size, this.chaseY + 1.1 * Math.sqrt(size), pos.z + sz * 3.5 * size);
    cam.up.set(0, 1, 0);
    aim(cam, tmp2);
  }

  // Slow arc around a point, framed so the subject sits right of centre (the menu is on the left)
  menu(dt, focus, reduceMotion) {
    const cam = this.camera;
    if (!reduceMotion) this.menuAngle += dt * 0.022;
    const a = 0.75 + Math.sin(this.menuAngle) * 0.45, r = 8.2;
    tmp.set(focus.x + Math.sin(a + focus.yaw) * r, 0, focus.z + Math.cos(a + focus.yaw) * r);
    tmp.y = Math.max(focus.y + 1.55, heightAt(tmp.x, tmp.z) + 1.2);
    cam.position.copy(tmp);
    // Aim left of the subject so it lands on the right-hand side of the frame
    fwd.set(focus.x - tmp.x, 0, focus.z - tmp.z).normalize();
    tmp2.set(focus.x + fwd.z * 2.6, focus.y + 0.9, focus.z - fwd.x * 2.6);
    cam.up.set(0, 1, 0);
    aim(cam, tmp2);
  }

  // After the mode-specific placement: shake and the small speed FOV change
  finish(dt, baseFov, speed, motion) {
    const cam = this.camera;
    if (this.shakeAmt > 0) {
      const s = this.shakeAmt * motion;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8);
    }
    const kick = Math.min(6, Math.max(0, speed - 12) * 0.22) * motion;
    this.fovKick += (kick - this.fovKick) * Math.min(1, dt * 2);
    const fov = baseFov + this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
