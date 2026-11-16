import * as THREE from "./vendor/three.module.js";

const cache = new WeakMap();

// A skinned vertex is a weighted blend of bone-transformed points. Enclosing
// every influencing bone's points also encloses that blend, in any animation
// or ragdoll pose. Build the bind-pose envelopes once per shared geometry.
function envelopes(mesh) {
  const { geometry, skeleton, bindMatrix } = mesh;
  const entries = cache.get(geometry) || [];
  const cached = entries.find(entry => entry.inverses === skeleton.boneInverses && entry.bind.equals(bindMatrix));
  if (cached) return cached.bounds;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const boxes = [], vertex = new THREE.Vector3(), point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(bindMatrix);
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) <= 0) continue;
      const bone = skinIndex.getComponent(i, j);
      point.copy(vertex).applyMatrix4(skeleton.boneInverses[bone]);
      (boxes[bone] ||= new THREE.Box3()).expandByPoint(point);
    }
  }
  const bounds = [];
  boxes.forEach((box, bone) => bounds.push({ bone, sphere: box.getBoundingSphere(new THREE.Sphere()) }));
  entries.push({ inverses: skeleton.boneInverses, bind: bindMatrix.clone(), bounds });
  cache.set(geometry, entries);
  return bounds;
}

export function createSkinnedBounds(root) {
  const meshes = [];
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    mesh.boundingSphere ||= new THREE.Sphere();
    meshes.push({ mesh, bounds: envelopes(mesh) });
  });
  const box = new THREE.Box3(), sphere = new THREE.Sphere(), extent = new THREE.Vector3();
  // Caller updates world matrices first. This visits influencing bones, never
  // all skinned vertices, and supplies bounds for both camera and shadow culling.
  return {
    update() {
      for (const { mesh, bounds } of meshes) {
        box.makeEmpty();
        for (const bound of bounds) {
          sphere.copy(bound.sphere).applyMatrix4(mesh.skeleton.bones[bound.bone].matrixWorld);
          extent.setScalar(sphere.radius);
          box.expandByPoint(extent.add(sphere.center));
          extent.setScalar(-sphere.radius);
          box.expandByPoint(extent.add(sphere.center));
        }
        box.getBoundingSphere(mesh.boundingSphere);
        mesh.boundingSphere.applyMatrix4(mesh.bindMatrixInverse);
        mesh.boundingSphere.radius += Math.max(.0001, mesh.boundingSphere.radius * .00001);
      }
    }
  };
}
