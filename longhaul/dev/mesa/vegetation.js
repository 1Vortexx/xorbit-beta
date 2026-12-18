import { n2, rng, smooth } from "../../js/world/base.js";
import { heightAt, roadX, ROUTE, washX } from "./layout.js";

const PLANTS = {
  sage: { stem: "#62513b", shades: ["#59674e", "#788765", "#9eaa84", "#68795e"], count: 190, leaves: 9 },
  rabbitbrush: { stem: "#6f5738", shades: ["#6b713f", "#88824b", "#a29150", "#c4a252"], count: 145, leaves: 7 },
  cottonwood: { stem: "#474334", shades: ["#334d2c", "#53683a", "#677d3c", "#8a9a53"], count: 210, leaves: 10 },
  grass: { stem: "#806341", shades: ["#8d7546", "#ae915a", "#c4ac77", "#6e704a"], count: 43, leaves: 0 },
};

function plantMaterial(B, scene, kind) {
  const info = PLANTS[kind], random = rng(kind.length * 1357);
  const texture = new B.DynamicTexture(kind + " foliage", 512, scene, true);
  texture.hasAlpha = true;
  texture.anisotropicFilteringLevel = 8;
  const ctx = texture.getContext();
  ctx.lineCap = "round";
  for (let i = 0; i < info.count; i++) {
    const angle = (random() - 0.5) * (kind === "cottonwood" ? Math.PI : 2.43);
    const length = 105 + 132 * random();
    const anchorX = 256 + (random() - 0.5) * (kind === "cottonwood" ? 160 : 48);
    const anchorY = kind === "cottonwood" ? 255 + (random() - 0.5) * 75 : 493 - random() * 34;
    const height = Math.cos(angle) * length * (kind === "grass" ? 1.5 : 1.67);
    const along = 1.75 * Math.sin(angle) * length;
    const endX = anchorX + along, endY = anchorY - height;
    ctx.strokeStyle = kind === "grass" ? info.shades[i % 4] : info.stem;
    ctx.lineWidth = kind === "grass" ? 3 + random() * 3.6 : 0.8 + random() * 1.85;
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.quadraticCurveTo(anchorX + along * 0.31, anchorY - height * 0.78, endX, endY);
    ctx.stroke();
    for (let j = 0; j < info.leaves; j++) {
      const t = 0.40 + 0.59 * random();
      const leafX = anchorX + along * (0.62 * t + 0.38 * t * t) + (random() - 0.5) * 34;
      const leafY = anchorY - height * (1.56 * t - 0.56 * t * t) + (random() - 0.5) * 30;
      ctx.fillStyle = info.shades[(random() * 4) | 0];
      ctx.beginPath();
      ctx.ellipse(leafX, leafY, 4 + random() * (kind === "cottonwood" ? 13 : 9),
        1.6 + random() * (kind === "cottonwood" ? 6.4 : 3.2), angle + (random() - 0.5) * 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Feather the crown edge so a wide card never exposes its rectangular bounds.
  ctx.globalCompositeOperation = "destination-in";
  if (kind === "cottonwood") {
    ctx.save();
    ctx.translate(256, 203);
    ctx.scale(1, 0.84);
    const border = ctx.createRadialGradient(0, 0, 143, 0, 0, 245);
    border.addColorStop(0, "black");
    border.addColorStop(0.71, "rgba(0,0,0,0.83)");
    border.addColorStop(1, "transparent");
    ctx.fillStyle = border;
    ctx.fillRect(-256, -300, 512, 670);
    ctx.restore();
  } else {
    const border = ctx.createLinearGradient(0, 0, 512, 0);
    border.addColorStop(0, "transparent");
    border.addColorStop(0.09, "black");
    border.addColorStop(0.91, "black");
    border.addColorStop(1, "transparent");
    ctx.fillStyle = border;
    ctx.fillRect(0, 0, 512, 512);
  }
  ctx.globalCompositeOperation = "source-over";
  texture.update();
  const mat = new B.PBRMaterial(kind, scene);
  mat.albedoTexture = texture;
  mat.metallic = 0;
  mat.roughness = 0.95;
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;
  mat.transparencyMode = B.Material.MATERIAL_ALPHATEST;
  mat.alphaCutOff = 0.36;
  mat.maxSimultaneousLights = 6;
  return mat;
}

// Crossed leaf cards keep stems, tips and small gaps while using one draw batch per species.
function plantMesh(B, scene, kind, clusters) {
  const positions = [], normals = [], uv = [], indices = [];
  for (const { x, y, z, w, h, yaw } of clusters) {
    for (let k = 0; k < 3; k++) {
      const turn = yaw + k * Math.PI / 3;
      const dx = Math.cos(turn) * w * 0.5, dz = Math.sin(turn) * w * 0.5;
      const a = positions.length / 3;
      positions.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx, y + h, z + dz, x - dx, y + h, z - dz);
      for (let j = 0; j < 4; j++) normals.push(0, 1, 0);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
  }
  const mesh = new B.Mesh(kind + " groups", scene);
  const vertex = new B.VertexData();
  Object.assign(vertex, { positions, normals, uvs: uv, indices });
  vertex.applyToMesh(mesh);
  mesh.material = plantMaterial(B, scene, kind);
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

export function dressVegetation(B, scene, shadows, barkMaterial, colliders) {
  const random = rng(57113);
  const plant = { grass: [], sage: [], rabbitbrush: [], cottonwood: [] };
  const interval = ROUTE.end - ROUTE.start;
  for (let i = 0; i < 5600; i++) {
    const z = ROUTE.start + 24 + random() * (interval - 48);
    const verge = (6.7 + random() ** 2.7 * 124) * (random() < 0.5 ? -1 : 1);
    if (Math.abs(verge) < 46 && z > 219 && z < 475) continue;
    const x = roadX(z) + verge;
    const channel = (1 - smooth(4, 24, Math.abs(x - washX(z)))) * (1 - smooth(145, 177, z));
    const pockets = n2(x / 14, z / 21, 311) * 0.44 + n2(x / 5, z / 4, 91) * 0.15;
    if (random() > 0.35 + channel * 0.25 + pockets) continue;
    const kind = random() < 0.49 ? "grass" : random() < 0.61 ? "sage" : "rabbitbrush";
    const size = 0.29 + random() ** 1.45 * (kind === "grass" ? 0.55 : 1.36);
    plant[kind].push({ x, z, y: heightAt(x, z) - 0.025, w: size * 1.7, h: size, yaw: random() * Math.PI });
  }

  const wood = [];
  const v = (x, y, z) => new B.Vector3(x, y, z);
  function branch(a, b, radius) {
    const delta = b.subtract(a);
    const mesh = B.MeshBuilder.CreateCylinder("Cottonwood branch",
      { height: delta.length(), diameterBottom: radius * 2, diameterTop: radius * 0.77, tessellation: 8 }, scene);
    mesh.position.copyFrom(a).addInPlace(delta.scale(0.5));
    const axis = delta.normalize();
    const rotationAxis = B.Vector3.Cross(B.Axis.Y, axis);
    const angle = Math.acos(B.Scalar.Clamp(axis.y, -1, 1));
    mesh.rotationQuaternion = rotationAxis.lengthSquared() > 0.001
      ? B.Quaternion.RotationAxis(rotationAxis.normalize(), angle) : B.Quaternion.Identity();
    wood.push(mesh);
  }
  const trees = [[-20, 205], [-17, 226], [16, 223], [23, 290], [-21, 367], [16, 377], [-20, 457], [17, 480]];
  for (let i = 0; i < 12; i++) {
    const z = 30 + i * 11 + random() * 5;
    trees.push([washX(z) + (random() < 0.5 ? -1 : 1) * (4 + random() * 4), z]);
  }
  for (const [x, z] of trees) {
    const y = heightAt(x, z), h = 3.9 + random() * 3.1;
    const base = v(x, y - 0.1, z);
    const fork = v(x + 0.36, y + h * 0.40, z + 0.25);
    branch(base, fork, h * 0.043);
    colliders.push({ kind: "circle", x, z, r: h * 0.043, y0: y, y1: y + h * 0.41 });
    for (let i = 0; i < 5; i++) {
      const ang = i * Math.PI * 0.4 + random() * 0.51;
      const tx = x + Math.cos(ang) * h * 0.41, tz = z + Math.sin(ang) * h * 0.36;
      const ty = y + h * (0.68 + random() * 0.17);
      const elbow = v((x + tx) * 0.5, y + h * 0.62, (z + tz) * 0.5);
      const tip = v(tx, ty, tz);
      branch(fork, elbow, h * 0.018);
      branch(elbow, tip, h * 0.010);
      for (let j = 0; j < 7; j++) {
        const scale = h * (0.19 + random() * 0.17);
        plant.cottonwood.push({ x: tx + (random() - 0.5) * 2, y: ty - scale * 0.14 + (random() - 0.5) * 1.45,
          z: tz + (random() - 0.5) * 2, w: scale * 1.75, h: scale, yaw: random() * Math.PI });
      }
    }
  }
  const branches = B.Mesh.MergeMeshes(wood, true, true);
  branches.material = barkMaterial;
  branches.receiveShadows = true;
  branches.freezeWorldMatrix();
  shadows.addShadowCaster(branches, false);
  for (const [kind, clusters] of Object.entries(plant)) {
    const mesh = plantMesh(B, scene, kind, clusters);
    if (kind !== "grass") shadows.addShadowCaster(mesh, false);
  }
}
