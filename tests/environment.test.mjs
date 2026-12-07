import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { installEnvironment } from "../special-strike-multiplayer/assets/maps/environment.js";

test("ground occlusion follows low collision footprints and only binds to scenery", () => {
  const scene = new THREE.Scene(), root = new THREE.Group();
  scene.add(root);
  const material = new THREE.MeshStandardMaterial();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(96, 0.08, 96), material);
  root.add(floor);
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  function block(x, y, height) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, height, 2), hidden);
    mesh.position.set(x, y, 0);
    root.add(mesh);
    return mesh;
  }
  const low = block(-6, 0.5, 1), tall = block(6, 2, 4), lintel = block(0, 3, 1);
  root.updateMatrixWorld(true);
  const settings = {
    seed: 1, rooms: [],
    sky: { top: 0x4488cc, mid: 0x99ccff, horizon: 0xffffff, fogColor: 0xffffff,
      fogNear: 20, fogFar: 100, cover: 0.5, stretch: 1, glow: 1, disc: 1 },
    lighting: { sunPosition: [1, 2, 1], sunColor: 0xffffff, hemisphereSky: 0xffffff,
      hemisphereGround: 0xffffff, hemisphereIntensity: 1 }
  };
  const lighting = installEnvironment(THREE, scene, root, settings, [floor, low, tall, lintel]);
  const { data, width } = material.groundAO.image;
  const sample = x => data[width * (width / 2) + Math.floor((x / 96 + 0.5) * width)];
  assert.equal(sample(0), 0, "the floor and overhead lintel leave the opening clear");
  assert.ok(sample(-6) > sample(-4.6) && sample(-4.6) > 0, "soft edge outside the footprint");
  assert.equal(sample(-4), 0);
  assert.ok(sample(4) > 0, "a tall wall casts a wider contact shadow");
  assert.equal(sample(3), 0);

  const shader = () => ({ uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader });
  const scenery = shader(), actor = shader();
  material.onBeforeCompile(scenery);
  lighting.modelShader(actor);
  assert.equal(scenery.uniforms.groundAO.value, material.groundAO);
  assert.equal(actor.uniforms.groundAO, undefined);
  assert.equal(scenery.uniforms.sunHeights.value, actor.uniforms.sunHeights.value);
  assert.equal(scenery.uniforms.roomFill.value, actor.uniforms.roomFill.value);
});
