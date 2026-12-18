import * as THREE from "three";

// Periodic noise baked once. The sky shader samples the same atlas for the broad cloud field and its eroded edges.
export function cloudField() {
  const size = 256, bytes = new Uint8Array(size * size);
  const periods = [8, 16, 32, 64, 128], weights = [0.44, 0.26, 0.15, 0.095, 0.055];
  let seed = 0x47fc4a12;
  const layers = periods.map(period => Float32Array.from({ length: period * period }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }));
  const ease = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let layer = 0; layer < periods.length; layer++) {
        const n = periods[layer], cells = layers[layer], u = x * n / size, v = y * n / size;
        const ix = Math.floor(u), iy = Math.floor(v), nx = (ix + 1) % n, ny = (iy + 1) % n;
        const a = ease(u - ix), b = ease(v - iy);
        const top = cells[iy * n + ix] * (1 - a) + cells[iy * n + nx] * a;
        const bottom = cells[ny * n + ix] * (1 - a) + cells[ny * n + nx] * a;
        sum += (top * (1 - b) + bottom * b) * weights[layer];
      }
      bytes[y * size + x] = Math.round(sum * 255);
    }
  }
  const texture = new THREE.DataTexture(bytes, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
