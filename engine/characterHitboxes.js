import * as THREE from "./vendor/three.module.js";

// Source hitgroups follow the ValveBiped skeleton, including on models exported
// without MDL boxes. Unknown parts take ordinary body damage.
function hitgroupForBone(name) {
  const part = name.toLowerCase().replace(/^(?:valvebiped\.)?bip01_/, "");
  if (/^head\d*$/.test(part)) return 1;
  if (/^spine\d*$/.test(part)) return 2;
  if (part === "pelvis") return 3;
  if (/^[lr]_(upperarm|forearm|hand|finger)/.test(part)) return part[0] === "l" ? 4 : 5;
  if (/^[lr]_(thigh|calf|foot|toe)/.test(part)) return part[0] === "l" ? 6 : 7;
  return 0;
}

// Build once per model. A compound solid can have several convex pieces on
// the same bone. Each piece gets its own surface, interior sample and hit ID.
export function buildHitboxDefinitions(physics) {
  const definitions = [];
  for (const solid of physics.solids) {
    const hitgroup = hitgroupForBone(solid.name);
    for (const { vertices, indices } of solid.hulls) {
      const points = [], center = new THREE.Vector3(), faces = [];
      for (let i = 0; i < vertices.length; i += 3) {
        const vertex = new THREE.Vector3().fromArray(vertices, i);
        points.push(vertex);
        center.add(vertex);
      }
      center.divideScalar(points.length);
      for (let i = 0; i < indices.length; i += 3) {
        const triangle = new THREE.Triangle(points[indices[i]], points[indices[i + 1]], points[indices[i + 2]]);
        const plane = triangle.getPlane(new THREE.Plane());
        if (!plane.normal.lengthSq()) continue;
        if (plane.distanceToPoint(center) > 0) plane.negate();
        faces.push({ triangle, plane });
      }
      if (faces.length < 4) throw new Error(`Invalid convex PHY hull on ${solid.name}`);
      definitions.push({ index: definitions.length, boneName: solid.boneName, hitgroup,
        bounds: new THREE.Box3().setFromPoints(points), faces, center });
    }
  }
  if (!definitions.length) throw new Error("Player model requires convex PHY hulls.");
  return definitions;
}

// The box only rejects obvious misses. Clip the ray against every outward
// face plane in bone space. Starting inside the convex volume gives entry 0.
function intersectHull(ray, hull, point) {
  if (!ray.intersectsBox(hull.bounds)) return false;
  let enter = 0, exit = Infinity;
  for (const { plane } of hull.faces) {
    const side = plane.distanceToPoint(ray.origin), rate = plane.normal.dot(ray.direction);
    if (rate < -1e-12) enter = Math.max(enter, -side / rate);
    else if (rate > 1e-12) exit = Math.min(exit, -side / rate);
    else if (side > 0) return false;
    if (enter > exit) return false;
  }
  ray.at(enter, point);
  return true;
}

export function createCharacterHitboxes(model, definitions) {
  const hulls = definitions.map(definition => {
    const bone = model.getObjectByName(definition.boneName);
    if (!bone?.isBone) throw new Error(`Missing PHY hitbox bone: ${definition.boneName}`);
    return { definition, bone, inverse: new THREE.Matrix4() };
  });
  const localRay = new THREE.Ray(), point = new THREE.Vector3();
  const origin = new THREE.Vector3(), candidate = new THREE.Vector3();
  return {
    update() {
      model.updateWorldMatrix(true, true);
      for (const hull of hulls) hull.inverse.copy(hull.bone.matrixWorld).invert();
    },
    trace(ray, maxDistance = Infinity) {
      let hit = null, nearest = maxDistance;
      for (const { definition, bone, inverse } of hulls) {
        localRay.copy(ray).applyMatrix4(inverse);
        if (!intersectHull(localRay, definition, point)) continue;
        point.applyMatrix4(bone.matrixWorld);
        const distance = point.distanceTo(ray.origin);
        if (distance < nearest) {
          nearest = distance;
          hit = { distance, point: point.toArray(), hitgroup: definition.hitgroup,
            headshot: definition.hitgroup === 1, hitbox: definition.index, bone: bone.userData.sourceBoneIndex };
        }
      }
      return hit;
    },
    // Sample the closest exposed surface and the interior of each piece for
    // splash visibility. Inside the hull the closest point is the origin.
    samples(from) {
      return hulls.flatMap(({ definition, bone, inverse }) => {
        origin.fromArray(from).applyMatrix4(inverse);
        point.copy(origin);
        let best = Infinity;
        for (const { triangle, plane } of definition.faces) {
          if (plane.distanceToPoint(origin) <= 0) continue;
          triangle.closestPointToPoint(origin, candidate);
          const distanceSq = candidate.distanceToSquared(origin);
          if (distanceSq < best) { best = distanceSq; point.copy(candidate); }
        }
        const nearest = point.applyMatrix4(bone.matrixWorld).toArray();
        return [nearest, point.copy(definition.center).applyMatrix4(bone.matrixWorld).toArray()];
      });
    }
  };
}
