export function createPreviewScene(THREE, name) {
  const scene = new THREE.Scene(); scene.name = name;
  const hemi = new THREE.HemisphereLight(0xdfeeff, 0x778cb0, 1.9);
  const key = new THREE.DirectionalLight(0xfff4ea, 3.3); key.position.set(-3, 4, 4);
  const rim = new THREE.DirectionalLight(0x91cbff, 5.8); rim.position.set(2, 3, -3);
  scene.add(hemi, key, rim);
  return scene;
}

// Call after updateMatrixWorld(true) so skinned meshes use the current pose.
export function visibleModelBounds(model, bounds, point, exclude = null) {
  bounds.makeEmpty();
  function visit(object) {
    if (!object.visible || object === exclude) return;
    if (object.isMesh) {
      for (let i = 0; i < object.geometry.attributes.position.count; i++) {
        object.getVertexPosition(i, point).applyMatrix4(object.matrixWorld);
        bounds.expandByPoint(point);
      }
    }
    for (const child of object.children) visit(child);
  }
  visit(model);
  return bounds;
}
