import { Vehicle } from "../../js/vehicles/vehicle.js";
import { buildVisual } from "../../js/vehicles/models.js";

// Translate the production vehicle assets and rig into Babylon meshes. The source
// rig supplies geometry, materials and poses without creating a Three.js renderer.
export function createVehicleArt(B, scene, sunShadows) {
  const materials = new Map();
  const textures = new Map();
  const copyColor = (target, source) => target.set(source.r, source.g, source.b);

  function texture(source, alpha = false) {
    if (!source?.image?.width) return null;
    const key = source.uuid + (alpha ? ":alpha" : "");
    if (textures.has(key)) return textures.get(key);
    const image = source.image;
    const result = new B.DynamicTexture(source.name || "Vehicle surface", { width: image.width, height: image.height }, scene, true);
    result.getContext().drawImage(image, 0, 0);
    result.hasAlpha = alpha;
    result.gammaSpace = source.colorSpace === "srgb";
    result.wrapU = source.wrapS === 1001 ? B.Texture.CLAMP_ADDRESSMODE : B.Texture.WRAP_ADDRESSMODE;
    result.wrapV = source.wrapT === 1001 ? B.Texture.CLAMP_ADDRESSMODE : B.Texture.WRAP_ADDRESSMODE;
    result.uScale = source.repeat.x;
    result.vScale = source.repeat.y;
    result.uOffset = source.offset.x;
    result.vOffset = source.offset.y;
    result.anisotropicFilteringLevel = Math.min(8, source.anisotropy);
    result.update(source.flipY);
    textures.set(key, result);
    return result;
  }

  function material(source) {
    if (materials.has(source)) return materials.get(source);
    const mat = new B.PBRMaterial(source.name || "Vehicle material", scene);
    mat.maxSimultaneousLights = 8;
    copyColor(mat.albedoColor, source.color);
    mat.roughness = source.roughness ?? 0.82;
    mat.metallic = Math.min(0.84, source.metalness ?? 0);
    mat.albedoTexture = texture(source.map, source.transparent || source.alphaTest > 0);
    mat.bumpTexture = texture(source.normalMap);
    if (source.roughnessMap) {
      mat.metallicTexture = texture(source.roughnessMap);
      mat.useRoughnessFromMetallicTextureAlpha = false;
      mat.useRoughnessFromMetallicTextureGreen = true;
      mat.useMetallnessFromMetallicTextureBlue = false;
    }
    if (source.emissiveMap) mat.emissiveTexture = texture(source.emissiveMap);
    if (source.isMeshBasicMaterial) mat.unlit = true;
    mat.backFaceCulling = source.side !== 2;
    mat.alpha = source.opacity;
    mat.useAlphaFromAlbedoTexture = source.transparent && Boolean(mat.albedoTexture);
    if (source.transparent) mat.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
    else if (source.alphaTest > 0) {
      mat.transparencyMode = B.Material.MATERIAL_ALPHATEST;
      mat.alphaCutOff = source.alphaTest;
    }
    if (source.polygonOffset) mat.zOffset = source.polygonOffsetFactor;
    copyEmission(mat, source);
    materials.set(source, mat);
    return mat;
  }

  function copyEmission(mat, source) {
    if (!source.emissive) return;
    copyColor(mat.emissiveColor, source.emissive);
    mat.emissiveIntensity = source.emissiveIntensity;
  }

  function transferGeometry(source, target, vertexColors) {
    const { position, normal, uv, color } = source.attributes;
    const count = source.index?.count ?? position.count;
    const indices = new Uint32Array(count);
    for (let i = 0; i < count; i += 3) {
      indices[i] = source.index?.getX(i) ?? i;
      indices[i + 1] = source.index?.getX(i + 2) ?? (i + 2);
      indices[i + 2] = source.index?.getX(i + 1) ?? (i + 1);
    }
    const data = new B.VertexData();
    data.positions = position.array;
    data.indices = indices;
    if (normal) data.normals = normal.array;
    if (uv) data.uvs = uv.array;
    if (color && vertexColors) {
      data.colors = new Float32Array(color.count * 4);
      for (let i = 0; i < color.count; i++) data.colors.set([color.getX(i), color.getY(i), color.getZ(i), 1], i * 4);
    }
    data.applyToMesh(target, true);
  }

  function bind(truck, moving) {
    const rig = buildVisual(truck);
    truck.rig = moving ? rig : null;
    const nodes = [];
    function convert(source, parent) {
      if (!source.visible || source.name === "contactShadow") return;
      const visibleMesh = source.isMesh && source.material?.visible && source.geometry?.attributes.position;
      if (source.isMesh && !visibleMesh) return;
      const node = visibleMesh ? new B.Mesh(source.name || "Vehicle panel", scene) : new B.TransformNode(source.name, scene);
      node.parent = parent;
      node.rotationQuaternion = new B.Quaternion();
      if (visibleMesh) {
        transferGeometry(source.geometry, node, source.material.vertexColors);
        node.material = material(source.material);
        node.isPickable = false;
        node.receiveShadows = source.receiveShadow;
        if (source.castShadow) sunShadows.addShadowCaster(node, false);
      }
      const entry = { source, node, geometry: source.geometry, version: source.geometry?.attributes.position.version };
      nodes.push(entry);
      for (const child of source.children) convert(child, node);
    }
    convert(truck.mesh, null);
    function sync() {
      for (const entry of nodes) {
        const { source, node } = entry;
        node.position.set(source.position.x, source.position.y, source.position.z);
        node.scaling.set(source.scale.x, source.scale.y, source.scale.z);
        node.rotationQuaternion.set(source.quaternion.x, source.quaternion.y, source.quaternion.z, source.quaternion.w);
        if (!source.isMesh) continue;
        const geometry = source.geometry;
        const version = geometry.attributes.position.version;
        if (moving && (geometry !== entry.geometry || version !== entry.version)) {
          transferGeometry(geometry, node, source.material.vertexColors);
          entry.geometry = geometry;
          entry.version = version;
        }
        if (moving) copyEmission(node.material, source.material);
      }
    }
    truck.update(0);
    sync();
    if (!moving) for (const { node } of nodes) node.freezeWorldMatrix();
    return { sync, mounts: rig.lampPos, root: nodes[0].node };
  }

  function parked(entries) {
    for (const { x, z, type, paint, yaw } of entries) {
      const truck = new Vehicle({ type, paint, wearLook: 0.57, seed: Math.round(z) });
      truck.place(x, z, yaw);
      bind(truck, false);
    }
  }
  return { bind, parked };
}
