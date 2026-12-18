import * as THREE from "three";

const random = i => {
  const n = Math.sin(i * 78.231 + 4.72) * 43758.5453;
  return n - Math.floor(n);
};

function leaf(ctx, x, y, angle, length, width, light, vein) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = `rgb(${light},${light},${light * 0.94})`;
  ctx.beginPath();
  ctx.moveTo(-length / 2, 0);
  ctx.bezierCurveTo(-length * 0.3, -width, length * 0.19, -width * 0.84, length / 2, 0);
  ctx.bezierCurveTo(length * 0.13, width * 0.82, -length * 0.33, width * 0.85, -length / 2, 0);
  ctx.fill();
  if (vein) {
    ctx.strokeStyle = "rgba(247,244,207,0.26)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-length * 0.38, 0);
    ctx.quadraticCurveTo(-length * 0.03, -width * 0.15, length * 0.30, 0);
    ctx.stroke();
  }
  ctx.restore();
}

export function foliageTexture(sprig) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const size = sprig ? 128 : 256;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (sprig) {
    ctx.strokeStyle = "#968364";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, 117);
    ctx.quadraticCurveTo(68, 67, 93, 16);
    ctx.stroke();
    for (let i = 0; i < 18; i++) {
      const t = i / 18, side = i % 2 ? 1 : -1, spread = Math.sin(t * Math.PI);
      const x = 29 + t * 64 + side * (12 + spread * 9), y = 112 - t * 96 + side * 6;
      leaf(ctx, x, y, side * 0.55 - 0.38, 17 + spread * 24, 4 + random(i) * 7, 139 + random(i + 51) * 108, true);
    }
  } else {
    ctx.fillStyle = "#95917d";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2700; i++) {
      const x = random(i * 3) * size, y = random(i * 3 + 1) * size, sizeNoise = random(i * 3 + 2);
      const angle = random(i + 2900) * Math.PI, light = 119 + random(i + 5820) * 126;
      for (const dx of x < 14 ? [0, size] : x > size - 14 ? [0, -size] : [0]) {
        for (const dy of y < 14 ? [0, size] : y > size - 14 ? [0, -size] : [0]) {
          leaf(ctx, x + dx, y + dy, angle, 4 + sizeNoise * 15, 1.5 + sizeNoise * 4, light, i % 5 === 0);
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = sprig ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Both meshes use an approximately unit-radius lobe, so a single set of instances drives the canopy and its leaves.
export function canopyGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 3);
  const pos = geometry.attributes.position, normal = geometry.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const bump = Math.sin(12 * x + 4 * y) * Math.sin(10 * y - 6 * z) * Math.cos(11 * z + 2 * x);
    const radius = 0.91 + bump * 0.105 + Math.sin(8 * x + 5 * z) * Math.cos(9 * y) * 0.08;
    pos.setXYZ(i, x * radius, y * radius, z * radius);
    normal.setXYZ(i, x, y, z);
  }
  return geometry;
}

export function sprigGeometry() {
  const positions = [], normals = [], uv = [], indices = [];
  const outward = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3();
  const centre = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < 22; i++) {
    const y = 1 - 2 * (i + 0.5) / 22, angle = i * 2.39996, horizontal = Math.sqrt(1 - y * y);
    outward.set(Math.cos(angle) * horizontal, y, Math.sin(angle) * horizontal);
    centre.copy(outward).multiplyScalar(0.88 + random(i + 70) * 0.11);
    across.set(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(0.23 + random(i + 71) * 0.16);
    up.crossVectors(outward, across).normalize().addScaledVector(outward, 0.5).multiplyScalar(0.25);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      p.copy(centre).addScaledVector(across, 2 * u - 1).addScaledVector(up, 2 * v - 1);
      positions.push(p.x, p.y, p.z);
      normals.push(outward.x, outward.y, outward.z);
      uv.push(u, v);
    }
    const base = i * 4;
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}
