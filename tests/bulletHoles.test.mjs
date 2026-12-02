import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "../engine/vendor/three.module.js";
import { createBulletHoles } from "../engine/bulletHoles.js";

test("bullet holes follow the visible map finish, fade independently and clear on map change", t => {
  // Only the procedural texture needs a canvas. Placement uses the real Three.js meshes.
  const context = {
    createRadialGradient: () => ({ addColorStop() {} }),
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { delete globalThis.document; });

  const scene = new THREE.Scene(), map = new THREE.Group();
  const face = new THREE.PlaneGeometry(2, 2);
  const finish = new THREE.InstancedMesh(face, new THREE.MeshBasicMaterial(), 1);
  finish.position.set(1, 2, 3);
  finish.scale.set(2, 1, 3);
  const instance = new THREE.Matrix4().makeRotationY(0.6);
  finish.setMatrixAt(0, instance);
  map.add(finish);
  const proxy = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ visible: false }));
  const front = new THREE.Vector3(0, 0, 1);
  map.updateMatrixWorld(true);
  const matrix = new THREE.Matrix4().multiplyMatrices(finish.matrixWorld, instance);
  const normal = front.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix));
  proxy.quaternion.setFromUnitVectors(front, normal);
  proxy.position.copy(finish.position).addScaledVector(normal, 0.08);
  map.add(proxy);
  map.updateMatrixWorld(true);

  const decals = createBulletHoles({ THREE, scene }), holes = scene.getObjectByName("Bullet holes");
  t.after(() => decals.dispose());
  decals.setMap(map);
  const impact = { point: proxy.position.toArray(), normal: normal.toArray() };
  decals.spawn(impact);
  assert.equal(holes.count, 1);
  holes.getMatrixAt(0, matrix);
  const expected = finish.position.clone().addScaledVector(normal, 0.006);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(expected) < 1e-6);
  assert.ok(front.clone().transformDirection(matrix).dot(normal) > 0.999999);

  decals.update(15);
  decals.spawn(impact);
  decals.update(1.5);
  assert.equal(holes.geometry.attributes.color.getW(0), 0.5);
  assert.equal(holes.geometry.attributes.color.getW(1), 1);
  decals.setMap(new THREE.Group());
  decals.spawn(impact);
  assert.equal(holes.count, 0);
  assert.equal(holes.visible, false);
});
