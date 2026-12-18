// Long Haul – registry of things the player can look at and act on (one raycast system for everything).
// See ARCHITECTURE.md §Interaction for the Target / Action shapes.
const roots = new Set();      // Object3D roots that carry (or contain) targets
const occluders = new Set();  // Object3D roots that only block line of sight (walls, bodies, terrain proxies)

// Make `object` (and its descendants) resolve to `target` when hit.
export function addTarget(object, target) {
  object.userData.target = target;
  roots.add(object);
  return target;
}
export function removeTarget(object) { roots.delete(object); delete object.userData.target; }
export function addOccluder(object) { occluders.add(object); }
export function removeOccluder(object) { occluders.delete(object); }
// Drop everything registered under `ancestor` (call when a chunk, vehicle or prop is disposed)
export function removeAllUnder(ancestor) {
  const under = (o) => { for (let p = o; p; p = p.parent) if (p === ancestor) return true; return false; };
  for (const o of [...roots]) if (under(o)) removeTarget(o);
  for (const o of [...occluders]) if (under(o)) occluders.delete(o);
}

const list = [];
// First thing along the ray within maxDist. Returns { target, object, point (render space), distance } or null
// when nothing is hit or an occluder is in front. `ignore` = Object3D whose subtree is skipped (the held prop).
// A `soft` target (a volume such as a truck bed) only wins when nothing else is hit inside it; an occluder behind
// it still counts as hitting the volume.
// With a cab root, only its interior controls can be used. Solid geometry in that vehicle still blocks the ray.
export function raycastTargets(raycaster, maxDist, ignore = null, cab = null) {
  list.length = 0;
  if (cab) list.push(cab);
  else {
    for (const o of roots) if (o.visible && o.parent && !o.userData.target?.cabOnly) list.push(o);
    for (const o of occluders) if (o.visible && o.parent) list.push(o);
  }
  const far = raycaster.far;
  raycaster.far = maxDist;
  const hits = raycaster.intersectObjects(list, true);
  raycaster.far = far;
  let soft = null, blockedAt = -1;
  for (const h of hits) {
    let target = null, skip = false, hidden = false;
    for (let p = h.object; p; p = p.parent) {
      if (p === ignore) { skip = true; break; }
      if (!p.visible) { hidden = true; break; }
      if (!target && p.userData.target) target = p.userData.target;
    }
    if (skip || hidden || (!cab && target?.cabOnly)) continue;
    if (cab && !target?.cabOnly) {
      if (h.object.material?.visible === false) continue;
      target = null;
    }
    if (blockedAt >= 0) {     // an occluder was hit: only a soft volume just behind it (a ray grazing a bed rail) counts
      return target && target.soft && h.distance - blockedAt < 0.15 ? { target, object: h.object, point: h.point, distance: h.distance } : null;
    }
    if (!target) { if (soft) return soft; blockedAt = h.distance; continue; }  // occluder first
    if (target.soft) { soft = soft || { target, object: h.object, point: h.point, distance: h.distance }; continue; }
    return { target, object: h.object, point: h.point, distance: h.distance };
  }
  return blockedAt >= 0 ? null : soft;
}
