import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { createContactShadows } from "../engine/contactShadows.js";

function floor(y = 0, width = 20) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 20), new THREE.MeshStandardMaterial());
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

function setup(...surfaces) {
  const scene = new THREE.Scene(), root = new THREE.Group();
  const shadows = createContactShadows({ scene });
  shadows.setMap(new THREE.Group().add(...surfaces));
  const [batch] = scene.children;
  const update = (...roots) => {
    shadows.update(roots);
    return batch.geometry.attributes;
  };
  return { scene, root, shadows, batch, update };
}

function corners(batch) {
  const { attributes, instanceCount } = batch.geometry;
  const points = [];
  for (let i = 0; i < instanceCount; i++) {
    for (const key of ["cornerA", "cornerB", "cornerC"]) {
      points.push(new THREE.Vector3().fromBufferAttribute(attributes[key], i));
    }
  }
  return points;
}

test("visible actors share one batch and shadows expand and fade above the floor", () => {
  const { scene, root, batch, update } = setup(floor());
  const local = new THREE.Group();
  local.visible = false;
  const { shade, axes } = update(root, local);
  assert.equal(scene.children.length, 1);
  assert.ok(batch.geometry.isInstancedBufferGeometry && batch.visible);
  assert.equal(batch.material.depthWrite, false);
  assert.equal(batch.material.depthTest, true);
  assert.equal(batch.material.polygonOffsetFactor, 0, "avoid bleeding through layered flooring");
  const opacity = shade.getZ(0), scale = axes.getX(0);
  assert.ok(opacity > .20 && opacity < .25);
  assert.ok(Math.abs(1 / scale - .52) < 1e-5);
  root.position.set(2, 1, -3);
  update(root, local);
  assert.equal(shade.getX(0), 2);
  assert.equal(shade.getY(0), -3);
  assert.ok(axes.getX(0) < scale && shade.getZ(0) > 0 && shade.getZ(0) < opacity);
  root.position.y = 2.1;
  update(root, local);
  assert.equal(batch.visible, false);
  assert.equal(batch.geometry.instanceCount, 0);
});

test("the highest supporting floor receives the shadow, clipped to its edge", () => {
  const platform = floor(1.5, 2);
  const hidden = floor(1.55);
  hidden.material.visible = false;
  const { root, batch, update } = setup(floor(), platform, hidden, floor(4));
  root.position.set(.9, 1.5, 0);
  update(root);
  const points = corners(batch);
  assert.ok(points.length && points.every(p => p.y === 1.5 && p.x <= 1));
  assert.ok(points.some(p => p.x === 1));
  root.position.y = 0;
  update(root);
  assert.ok(batch.visible && corners(batch).every(p => Math.abs(p.y) < 1e-5));
});

test("adjacent instanced treads and sloped non-indexed surfaces follow their geometry", () => {
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .2, 2), new THREE.MeshStandardMaterial(), 2);
  steps.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-.5, .1, 0));
  steps.setMatrixAt(1, new THREE.Matrix4().makeTranslation(.5, .3, 0));
  steps.position.x = 3;
  const { root, shadows, batch, update } = setup(steps);
  root.position.set(3.1, .4, 0);
  update(root);
  const heights = new Set(corners(batch).map(p => Math.round(p.y * 100)));
  assert.deepEqual(heights, new Set([20, 40]));
  const ramp = floor();
  ramp.geometry = ramp.geometry.toNonIndexed();
  ramp.rotation.x += Math.atan(.25);
  shadows.setMap(ramp);
  assert.equal(batch.visible, false);
  root.position.set(0, 0, 0);
  update(root);
  assert.ok(batch.visible && corners(batch).every(p => Math.abs(p.y + .25*p.z) < 1e-5));
  root.position.x = 11;
  update(root);
  assert.equal(batch.visible, false, "no floating shadow over empty space");
});

test("a corpse follows its skeletal bodies independently of the respawn and dropped props", () => {
  const { root, batch, update } = setup(floor());
  const ordered = [-.8, 0, .8].map(dz => ({ position: new THREE.Vector3(-2, .08, 3+dz) }));
  const prop = { position: new THREE.Vector3(20, 0, 0) };
  root.userData = { isDead: true, ragdoll: { ordered, bodies: [...ordered, prop] } };
  const { shade, axes } = update(root);
  assert.equal(shade.getX(0), -2);
  assert.equal(shade.getY(0), 3);
  assert.ok(Math.abs(axes.getX(0)) < 1e-5 && Math.abs(axes.getY(0)) < 1.2);
  ordered.forEach(body => body.position.x++);
  const respawn = new THREE.Group();
  respawn.position.x = 4;
  update(root, respawn);
  assert.equal(shade.getX(0), -1);
  assert.equal(shade.getX(batch.geometry.instanceCount - 1), 4);
  update(respawn);
  assert.equal(shade.getX(0), 4);
  update();
  assert.equal(batch.visible, false);
});

test("the batch grows for dense surfaces, clears between rounds and releases its resources", () => {
  const { scene, root, batch, update, shadows } = setup(floor());
  const old = batch.geometry;
  let releases = 0;
  const released = () => releases++;
  old.addEventListener("dispose", released);
  const dense = floor();
  dense.geometry = new THREE.PlaneGeometry(2, 2, 32, 32);
  shadows.setMap(dense);
  update(root);
  assert.ok(batch.geometry.instanceCount > 128);
  assert.notEqual(batch.geometry, old);
  assert.equal(releases, 1);
  assert.equal(scene.children.length, 1);
  shadows.clear();
  assert.equal(batch.geometry.instanceCount, 0);
  assert.equal(batch.visible, false);
  shadows.setMap(floor(5));
  update(root);
  assert.equal(batch.visible, false, "cached geometry from the old map is gone");
  batch.material.addEventListener("dispose", released);
  batch.geometry.addEventListener("dispose", released);
  shadows.dispose();
  assert.equal(releases, 3);
  assert.equal(scene.children.length, 0);
});
