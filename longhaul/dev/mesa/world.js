import { n2, rng, smooth } from "../../js/world/base.js";
import { heightAt, roadX, roadY, ROUTE, STORES, TOWN, washX } from "./layout.js";
import { installSurfaces } from "./surface-art.js";
import { dressVegetation } from "./vegetation.js";

export function buildWorld(B, scene, shadows) {
  const color = hex => B.Color3.FromHexString(hex);
  const random = rng(2729);
  const materials = {};
  const colliders = [];
  const lamps = [];
  const batches = new Map();
  const paint = (id, hex, roughness = 0.86, texture, tile = 1) => {
    const mat = new B.PBRMetallicRoughnessMaterial(id, scene);
    mat.baseColor = color(hex).toLinearSpace();
    mat.roughness = roughness;
    mat.metallic = 0;
    mat.maxSimultaneousLights = 8;
    if (texture) {
      const read = name => {
        const image = new B.Texture(new URL(`../../assets/textures/pbr/${texture}/${name}.jpg`, import.meta.url).href, scene);
        image.uScale = image.vScale = tile;
        image.anisotropicFilteringLevel = 8;
        return image;
      };
      mat.baseTexture = read("c");
      mat.normalTexture = read("n");
      mat.normalTexture.level = 0.65;
    }
    materials[id] = mat;
    return mat;
  };
  paint("ground", "#ffead0", 0.96, "dirt");
  paint("asphalt", "#b6b7b5", 0.88, "asphalt");
  paint("concrete", "#c9b7a3", 0.88, "concrete", 2);
  paint("brick", "#a97557", 0.83, "brick", 3);
  paint("adobe", "#cfad89", 0.93, "stucco", 2);
  paint("cream", "#ede0bc", 0.78, "stucco", 2);
  paint("roof", "#9c8074", 0.73, "roofmetal", 3);
  paint("rust", "#84452f", 0.9);
  paint("teal", "#417578", 0.58);
  paint("red", "#9d3c31", 0.54);
  paint("maroon", "#642b30", 0.74);
  paint("dark", "#333332", 0.78);
  paint("metal", "#686b67", 0.5);
  paint("wood", "#88755d", 0.91, "wood");
  paint("white", "#e5d5ad", 0.8);
  paint("edgePaint", "#d7cdab", 0.93);
  paint("stripe", "#dfaa46", 0.94);
  paint("glass", "#34505b", 0.28);
  paint("litGlass", "#b8884d", 0.42);
  paint("bulb", "#dfb16e", 0.48);
  paint("stem", "#a08b74", 0.88, "wood", 2);
  paint("stone", "#bd937a", 0.91, "dg");
  paint("darkStone", "#98684f", 0.96, "dg");
  paint("iron", "#594641", 0.77, "metal", 2);
  paint("limewash", "#f1d3a6", 0.93, "stucco", 2);
  paint("soot", "#52473c", 0.89, "concrete", 2);
  paint("window", "#58747b", 0.14);
  materials.window.alpha = 0.24;
  materials.window.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
  materials.window.metallic = 0.39;
  const setWet = installSurfaces(B, scene, materials);

  function collect(mesh, mat, cast = true) {
    const id = mat + (cast ? "-shadow" : "");
    if (!batches.has(id)) batches.set(id, { meshes: [], mat, cast });
    batches.get(id).meshes.push(mesh);
    return mesh;
  }

  function box(mat, x, y, z, width, height, depth, yaw = 0, cast = true) {
    const mesh = B.MeshBuilder.CreateBox(mat, { width, height, depth }, scene);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    return collect(mesh, mat, cast);
  }

  function cylinder(mat, x, y, z, height, diameter, top = diameter, cast = true) {
    const mesh = B.MeshBuilder.CreateCylinder(mat, { height, diameterTop: top, diameterBottom: diameter, tessellation: 9 }, scene);
    mesh.position.set(x, y, z);
    return collect(mesh, mat, cast);
  }

  function solid(x, y, z, width, height, depth, yaw = 0) {
    colliders.push({ kind: "box", x, z, hx: width / 2, hz: depth / 2, yaw, y0: y, y1: y + height });
  }

  function buildMesh(name, positions, indices, uvs, mat, colors = null) {
    const mesh = new B.Mesh(name, scene);
    const vertex = new B.VertexData();
    const normals = [];
    B.VertexData.ComputeNormals(positions, indices, normals);
    Object.assign(vertex, { positions, indices, normals, uvs });
    if (colors) vertex.colors = colors;
    vertex.applyToMesh(mesh);
    mesh.material = materials[mat];
    mesh.receiveShadows = true;
    return mesh;
  }

  const sand = color("#dac4a6").toLinearSpace();
  const loam = color("#bb9e6f").toLinearSpace();
  const red = color("#c28566").toLinearSpace();
  const band = color("#936854").toLinearSpace();
  const washColor = color("#cdbca6").toLinearSpace();
  const shade = new B.Color3();
  const positions = [], uvs = [], indices = [], colors = [];
  const offsets = [];
  for (let x = 0; x < ROUTE.right; x += x < 45 ? 1.4 : x < 140 ? 3.4 : 6) offsets.push(x);
  const grid = [...offsets.slice(1).reverse().map(x => -x), ...offsets];
  const columns = grid.length - 1, rows = 307;
  for (let row = 0; row <= rows; row++) {
    const z = ROUTE.start + (ROUTE.end - ROUTE.start) * row / rows;
    for (let col = 0; col <= columns; col++) {
      const x = roadX(z) + grid[col];
      const y = heightAt(x, z);
      positions.push(x, y, z);
      uvs.push(x / 5.1, z / 5.1);
      const relief = y - roadY(z);
      const grain = n2(x / 34, z / 42, 208) * 0.5 + 0.5;
      B.Color3.LerpToRef(sand, loam, grain, shade);
      const wash = (1 - smooth(2.4, 8, Math.abs(x - washX(z)))) * (1 - smooth(120, 184, z));
      B.Color3.LerpToRef(shade, washColor, wash * 0.73, shade);
      if (relief > 6) {
        const stratum = Math.sin(relief * 0.81 + n2(x / 50, z / 55, 53) * 1.8) * 0.5 + 0.5;
        const rock = B.Color3.Lerp(red, band, smooth(0.52, 0.83, stratum) * 0.88);
        B.Color3.LerpToRef(shade, rock, smooth(6, 30, relief), shade);
      }
      colors.push(shade.r, shade.g, shade.b, 1);
      if (row && col) {
        const d = row * (columns + 1) + col, a = d - columns - 2;
        indices.push(a, a + 1, d - 1, a + 1, d, d - 1);
      }
    }
  }
  const terrain = buildMesh("Mesa terrain", positions, indices, uvs, "ground", colors);
  shadows.addShadowCaster(terrain, false);

  function ribbon(name, z0, z1, offset, half, lift, mat, transverse = false) {
    const points = [], ix = [], texels = [];
    const count = Math.ceil((z1 - z0) / 2);
    for (let i = 0; i <= count; i++) {
      const along = z0 + (z1 - z0) * i / count;
      for (const edge of [-half, half]) {
        const z = transverse ? offset + edge : along;
        const x = transverse ? along : roadX(z) + offset + edge;
        const side = Math.abs(x - roadX(z));
        // Use the same grade as the tyres. Narrow curves on the shoulder meet the land.
        const y = side <= 6.5 ? roadY(z) : heightAt(x, z);
        points.push(x, y + lift, z);
        texels.push(x / 4, z / 4);
      }
      if (i) {
        const a = i * 2 - 2;
        if (transverse) ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        else ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    collect(buildMesh(name, points, ix, texels, mat), mat, false);
  }

  ribbon("Highway", ROUTE.start, ROUTE.end, 0, 4.25, 0.045, "asphalt");
  ribbon("Cross street", -42, 42, 356, 4, 0.044, "asphalt", true);
  for (const side of [-1, 1]) {
    ribbon("Edge line", ROUTE.start, 351.9, side * 3.86, 0.050, 0.066, "edgePaint");
    ribbon("Edge line", 360.1, ROUTE.end, side * 3.86, 0.050, 0.066, "edgePaint");
    ribbon("Sidewalk", 228, 351.7, side * 6.65, 0.83, 0.15, "concrete");
    ribbon("Sidewalk", 360.3, 470, side * 6.65, 0.83, 0.15, "concrete");
  }
  for (let z = -314; z < 805; z += 11) {
    if (z > 348 && z < 363) continue;
    ribbon("Center line", z, z + 4.6, 0, 0.073, 0.068, "stripe");
  }
  for (let i = -4; i <= 4; i++) box("edgePaint", i * 0.84, roadY(348) + 0.073, 348, 0.38, 0.013, 2.3, 0, false);

  function sign(text, x, y, z, width, height, yaw, ink = "#f2ddb3", ground = "#783b33") {
    const texture = new B.DynamicTexture(text, { width: 1024, height: 256 }, scene, true);
    texture.uScale = -1;
    texture.uOffset = 1;
    const ctx = texture.getContext();
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 18, 980, 220);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 102px sans-serif";
    ctx.fillStyle = ink;
    ctx.fillText(text, 512, 130, 915);
    texture.update();
    const mat = new B.StandardMaterial(text, scene);
    mat.diffuseTexture = texture;
    mat.emissiveTexture = texture;
    mat.emissiveColor = new B.Color3(0.14, 0.14, 0.14);
    mat.specularColor = B.Color3.Black();
    const panel = B.MeshBuilder.CreatePlane(text, { width, height }, scene);
    panel.position.set(x, y, z);
    panel.rotation.y = yaw;
    panel.material = mat;
    panel.freezeWorldMatrix();
  }

  function postSign(text, x, z, width, height, top, ink, ground) {
    const y = heightAt(x, z);
    for (const dx of [-width * 0.32, width * 0.32]) {
      box("wood", x + dx, y + top * 0.5, z + 0.1, 0.18, top, 0.24);
    }
    sign(text, x, y + top, z - 0.06, width, height, 0, ink, ground);
  }

  postSign("RED MESA JUNCTION", roadX(145) + 10, 145, 10, 2.55, 3.8, "#f2d8a7", "#325451");
  postSign("MESA FUEL", -9, 235, 5.9, 2.1, 7.2);
  postSign("DINER", 12, 231, 4.4, 1.6, 5.5, "#f4d38d", "#64352f");
  postSign("MOTEL", 10, 311, 4, 1.9, 6.8, "#fff1b6", "#425454");
  postSign("FOOD  ·  FUEL  ·  ROOMS", roadX(127) - 15, 127, 7.3, 1.38, 2.4, "#ead3a1", "#603a2e");
  for (let z = 30; z < 105; z += 4.8) {
    const x = roadX(z) - 7.4, y = heightAt(x, z);
    const yaw = Math.atan2(roadX(z + 4.8) - roadX(z), 4.8);
    box("wood", x, y + 0.48, z, 0.17, 1.02, 0.21);
    box("metal", x + 0.11, y + 0.62, z + 2.2, 0.09, 0.26, 4.8, yaw);
    solid(x + 0.11, y, z + 2.2, 0.32, 0.82, 4.8, yaw);
  }

  const looks = {
    fuel: ["cream", "teal", 4.1], diner: ["limewash", "red", 4.5], store: ["brick", "metal", 5.6],
    shop: ["adobe", "roof", 4.9], motel: ["adobe", "teal", 3.8], post: ["brick", "white", 4.6],
  };

  function storefront({ name, side, z, w, depth, style }) {
    const [wall, accent, h] = looks[style];
    const x = side * (style === "fuel" ? 24 : 16.4 + depth * 0.33);
    const front = x - side * depth / 2;
    const y = heightAt(x, z);
    const face = (mat, d, yy, zz, t, hh, ww) => box(mat, front - side * d, y + yy, z + zz, t, hh, ww);
    box(wall, x + side * 0.85, y + h / 2, z, depth - 1.7, h, w);
    for (const edge of [-1, 1]) {
      box(wall, x, y + h / 2, z + edge * (w / 2 - 0.13), depth, h, 0.26);
    }
    box("roof", x, y + h, z, depth + 0.75, 0.28, w + 0.75);
    box(accent, x, y + h + 0.28, z, depth + 0.3, 0.32, w + 0.5);
    solid(x, y, z, depth, h, w);
    box("concrete", side * (9 + (Math.abs(front) - 9) * 0.5), y + 0.038, z, Math.max(1.4, Math.abs(front) - 7), 0.08, w + 9, 0, false);
    face("concrete", 0.54, 0.28, 0, 1.5, 0.45, w + 0.7);
    face(accent, 1.07, 2.9, 0, 2.45, 0.2, w + 0.8);
    face("soot", 0.01, 0.54, 0, 0.34, 0.16, w - 0.2);
    face(wall, 0, h * 0.5 + 1.42, 0, 0.26, h - 2.84, w);
    face(wall, 0, 0.36, -w / 4 - 0.38, 0.22, 0.73, w / 2 - 0.76);
    face(wall, 0, 0.36, w / 4 + 0.38, 0.22, 0.73, w / 2 - 0.76);
    const recess = style === "shop" ? 2.05 : 0.78;
    face("dark", -0.55, 1.36, 0, 0.2, 2.26, recess * 2 + 0.18);
    face("metal", 0.07, 2.58, 0, 0.16, 0.095, recess * 2 + 0.22);
    for (const sidePost of [-recess, recess]) face("metal", 0.07, 1.5, sidePost, 0.16, 2.27, 0.087);
    if (style === "shop") {
      for (let slat = 0; slat < 12; slat++) face(slat % 2 ? "iron" : "metal", -0.43, 0.47 + slat * 0.174, 0, 0.11, 0.12, 3.92);
    } else {
      face("wood", -0.39, 0.79, 0, 0.096, 0.84, 1.19);
      face("window", -0.43, 1.67, 0, 0.034, 0.92, 0.96);
      face("metal", -0.32, 1.26, 0.4, 0.085, 0.06, 0.17);
    }
    if (style === "diner") {
      for (let zz = -w / 2 + 0.35; zz < w / 2; zz += 1.24) face("cream", 1.07, 3.016, zz, 2.42, 0.042, 0.62);
      for (const zz of [-4.6, 4.3]) {
        face("wood", 3.45, 0.68, zz, 0.78, 0.12, 1.43);
        face("metal", 3.45, 0.33, zz, 0.16, 0.65, 0.27);
      }
      face("red", 0.3, h + 1.1, -w * 0.25, 0.4, 1.65, 2.3);
    }
    if (style === "motel") {
      const apex = y + h + 1.55, eaves = y + h + 0.23, endA = z - w / 2 - 0.4, endB = z + w / 2 + 0.4;
      const roofA = x - depth / 2 - 0.45, roofB = x + depth / 2 + 0.45;
      collect(buildMesh("Motel pitched roof",
        [roofA, eaves, endA, x, apex, endA, roofB, eaves, endA, roofA, eaves, endB, x, apex, endB, roofB, eaves, endB],
        [0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4, 0, 2, 1, 3, 4, 5],
        [0, 0, 2, 0, 4, 0, 0, 5, 2, 5, 4, 5], "roof"), "roof");
    }
    for (const wing of [-1, 1]) {
      const available = w / 2 - recess;
      const count = Math.max(1, Math.round(available / 2.7));
      const bay = available / count;
      for (let slot = 0; slot < count; slot++) {
        const a = wing * (recess + (slot + 0.5) * bay);
        const width = bay - 0.42;
        face("dark", -0.72, 1.68, a, 0.23, 1.99, width);
        face("litGlass", -0.58, 2.24, a, 0.11, 0.26, width - 0.25);
        face(style === "diner" ? "maroon" : "wood", -0.43, 1.17, a + 0.26, 0.31, 0.69, width * 0.54);
        face("window", 0.02, 1.69, a, 0.035, 1.62, width);
        for (const mullion of [-width / 2, 0, width / 2]) face(accent, 0.12, 1.7, a + mullion, 0.16, 1.78, 0.074);
        face(accent, 0.12, 2.52, a, 0.16, 0.10, width);
        face("white", 0.15, 0.84, a, 0.27, 0.11, width + 0.13);
        face(wall, 0, 1.79, a + wing * (width * 0.5 + 0.17), 0.36, 2.05, 0.43);
      }
    }
    face("dark", 0.2, h - 0.64, 0, 0.4, 0.95, Math.min(10.6, w - 1));
    sign(name, front - side * 0.44, y + h - 0.64, z, Math.min(10.35, w - 1.3), 0.82,
      side * Math.PI / 2, "#efe0b8", style === "diner" ? "#933d36" : "#485b56");
    for (const zz of [-w / 2 - 0.9, w / 2 + 0.9]) {
      cylinder("rust", front - side, y + 0.37, z + zz, 0.73, 0.58);
      box("wood", front - side * 0.8, y + 0.5, z + zz + 0.75, 0.68, 0.85, 0.7);
    }
    for (const [ox, oz, size] of [[-depth * 0.22, -w * 0.26, 1.4], [depth * 0.21, w * 0.31, 0.85]]) {
      box("soot", x + ox, y + h + 0.19, z + oz, size + 0.21, 0.21, size + 0.21);
      box("metal", x + ox, y + h + 0.37, z + oz, size, 0.44, size * 0.83);
      for (let j = 0; j < 5; j++) box("dark", x + ox + 0.11 * (j - 2), y + h + 0.60, z + oz, 0.032, 0.013, size * 0.56);
    }
    box("iron", x + side * (depth / 2 + 0.025), y + 1.4, z + w * 0.20, 0.11, 2.7, 0.13);
    box("metal", x + side * (depth / 2 + 0.16), y + 1.08, z + w * 0.19, 0.33, 0.54, 0.4);
  }

  STORES.forEach(storefront);

  const pumpY = heightAt(TOWN.fuelX, TOWN.fuelZ);
  box("concrete", -13.3, pumpY + 0.04, 267, 12.3, 0.08, 14, 0, false);
  box("cream", -13.3, pumpY + 4.7, 267, 8.8, 0.49, 12.7);
  box("teal", -13.3, pumpY + 5.02, 267, 9.05, 0.28, 13);
  for (const x of [-16.7, -10.5]) for (const z of [262.3, 271.7]) {
    box("cream", x, pumpY + 2.3, z, 0.23, 4.6, 0.23);
    solid(x, pumpY, z, 0.26, 4.6, 0.26);
  }
  for (const z of [264.5, 269.5]) {
    box("concrete", -13.3, pumpY + 0.13, z, 1.45, 0.26, 3.7);
    box("red", -13.3, pumpY + 0.91, z, 0.79, 1.6, 0.91);
    box("cream", -13.3, pumpY + 1.48, z, 0.83, 0.59, 0.95);
    box("dark", -12.86, pumpY + 1.48, z, 0.025, 0.3, 0.54);
    box("metal", -12.84, pumpY + 1.58, z, 0.038, 0.056, 0.48);
    box("dark", -12.84, pumpY + 0.76, z + 0.17, 0.07, 0.31, 0.13);
    box("white", -12.82, pumpY + 1.01, z, 0.034, 0.16, 0.24);
    box("iron", -13.3, pumpY + 0.17, z, 0.91, 0.15, 1.01);
    const hose = B.MeshBuilder.CreateTube("Fuel hose", { radius: 0.021, tessellation: 6,
      path: [[-12.84, 1.13, 0.34], [-12.78, 0.65, 0.49], [-12.76, 0.35, 0.4], [-12.79, 0.39, 0.21], [-12.84, 0.86, 0.18]]
        .map(([hx, hy, hz]) => new B.Vector3(hx, pumpY + hy, z + hz)) }, scene);
    collect(hose, "dark");
    solid(-13.3, pumpY, z, 0.79, 1.7, 0.91);
    box("bulb", -13.3, pumpY + 4.42, z, 2.3, 0.08, 0.5);
    lamps.push(new B.Vector3(-13.3, pumpY + 4.24, z));
  }

  for (const [x, z] of [[-9, 238], [9, 300], [-9, 374], [9, 452]]) {
    const y = heightAt(x, z);
    const over = -Math.sign(x);
    cylinder("metal", x, y + 3.18, z, 6.36, 0.18, 0.1);
    box("metal", x + over * 0.68, y + 6.32, z, 1.5, 0.12, 0.16);
    box("bulb", x + over * 1.41, y + 6.23, z, 0.53, 0.12, 0.32);
    lamps.push(new B.Vector3(x + over * 1.41, y + 6.06, z));
  }

  // Reservoir and steel legs make the town identifiable from outside the valley.
  const tank = { x: -37, z: 391 };
  const ty = heightAt(tank.x, tank.z);
  for (const dx of [-2.1, 2.1]) for (const dz of [-2.1, 2.1]) {
    const leg = box("metal", tank.x + dx, ty + 6, tank.z + dz, 0.24, 12.4, 0.24);
    leg.rotation.x = -dz * 0.017;
    leg.rotation.z = dx * 0.017;
  }
  for (const z of [tank.z - 2, tank.z + 2]) for (const a of [-0.6, 0.6]) {
    box("metal", tank.x, ty + 6, z, 0.14, 10, 0.17).rotation.z = a;
  }
  cylinder("teal", tank.x, ty + 13.8, tank.z, 5, 6.7);
  cylinder("metal", tank.x, ty + 16.45, tank.z, 0.7, 7.05, 0.9);
  sign("RED MESA", tank.x, ty + 14.3, tank.z - 3.43, 4.65, 1.22, 0, "#edd5a2", "#506a68");

  const poles = [];
  for (let z = -250; z < 780; z += 42) {
    const x = roadX(z) + (z > 215 && z < 480 ? 12 : 10);
    const y = heightAt(x, z);
    cylinder("wood", x, y + 3.78, z, 7.56, 0.28, 0.16);
    box("wood", x, y + 7.05, z, 2.42, 0.14, 0.21);
    solid(x, y, z, 0.27, 7.56, 0.27);
    poles.push({ x, y: y + 7.2, z });
  }
  const wires = [];
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1], b = poles[i];
    for (const offset of [-0.91, 0, 0.91]) {
      wires.push(Array.from({ length: 13 }, (_, j) => {
        const t = j / 12;
        return new B.Vector3(a.x + (b.x - a.x) * t + offset,
          a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 1.2, a.z + (b.z - a.z) * t);
      }));
    }
  }
  B.MeshBuilder.CreateLineSystem("Utility wires", { lines: wires }, scene).color = color("#443e32");

  function scatter(mat, name, placements, rock = false) {
    const mesh = B.MeshBuilder.CreateIcoSphere(name, { radius: 1, subdivisions: rock ? 2 : 3, flat: true }, scene);
    const vertices = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i], y = vertices[i + 1], z = vertices[i + 2];
      const shape = 0.86 + n2(x * 1.8 + y, z * 1.9, rock ? 601 : 162) * 0.36;
      vertices[i] *= shape;
      vertices[i + 1] = Math.max(-0.61, y * shape);
      vertices[i + 2] *= shape;
    }
    const normals = [];
    B.VertexData.ComputeNormals(vertices, mesh.getIndices(), normals);
    mesh.setVerticesData(B.VertexBuffer.PositionKind, vertices);
    mesh.setVerticesData(B.VertexBuffer.NormalKind, normals);
    mesh.material = materials[mat];
    mesh.receiveShadows = true;
    const matrix = new Float32Array(placements.length * 16);
    const transform = new B.Matrix();
    for (let i = 0; i < placements.length; i++) {
      const [x, y, z, sx, sy, sz, turn] = placements[i];
      B.Matrix.ComposeToRef(new B.Vector3(sx, sy, sz), B.Quaternion.RotationYawPitchRoll(turn, 0.17, 0.08), new B.Vector3(x, y, z), transform);
      transform.copyToArray(matrix, i * 16);
    }
    mesh.thinInstanceSetBuffer("matrix", matrix, 16, true);
    shadows.addShadowCaster(mesh, false);
  }

  const stones = { stone: [], darkStone: [] };
  for (let i = 0; i < 2100; i++) {
    const z = ROUTE.start + 48 + random() * (ROUTE.end - ROUTE.start - 86);
    const off = (random() < 0.5 ? -1 : 1) * (7.5 + random() ** 2 * 142);
    if (Math.abs(off) < 45 && z > 215 && z < 474) continue;
    const x = roadX(z) + off;
    if (random() * 0.6 > n2(x / 18, z / 23, 336) * 0.45 + 0.34) continue;
    const y = heightAt(x, z);
    const size = 0.13 + random() ** 3.1 * 1.53;
    const key = random() > 0.52 ? "stone" : "darkStone";
    stones[key].push([x, y + size * 0.32, z, size, size * 0.56, size * 0.72, random() * 6.28]);
    if (size > 1.2 && Math.abs(off) < 26) {
      colliders.push({ kind: "circle", x, z, r: size * 0.49, y0: y, y1: y + size });
    }
  }
  for (const [mat, rocks] of Object.entries(stones)) scatter(mat, mat + " clusters", rocks, true);
  dressVegetation(B, scene, shadows, materials.stem, colliders);

  const parkedVehicles = [
    { x: 12.8, z: 241, type: "pickup", paint: 0xb25b34, yaw: -0.16, w: 1.95, d: 4.9, h: 1.8 },
    { x: 15.1, z: 271.5, type: "sedan", paint: 0x835755, yaw: 0.18, w: 1.9, d: 4.8, h: 1.5 },
    { x: -13.2, z: 319.7, type: "towtruck", paint: 0xd0a562, yaw: 0.31, w: 2.1, d: 5.9, h: 2.65 },
    { x: 17.4, z: 380.6, type: "boxtruck", paint: 0xb6b4a1, yaw: -0.24, w: 2.35, d: 7, h: 3.5 },
    { x: 11.1, z: 449, type: "minitruck", paint: 0x61736b, yaw: 0.05, w: 1.7, d: 4.2, h: 1.6 },
    { x: -12.4, z: 415, type: "pickup", paint: 0xc8ad81, yaw: 0.14, w: 1.95, d: 4.9, h: 1.8 },
  ];
  for (const { x, z, w, d, h, yaw } of parkedVehicles) solid(x, heightAt(x, z), z, w, h, d, yaw);

  for (const [name, group] of batches) {
    const mesh = B.Mesh.MergeMeshes(group.meshes, true, true);
    mesh.name = name;
    mesh.material = materials[group.mat];
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    if (group.cast) shadows.addShadowCaster(mesh, false);
  }

  return { materials, lamps, colliders, parkedVehicles, setWet };
}
