import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { createMapWorld } from "../engine/mapManager.js";

function entry(id, setup) {
  return { id, name: id, load: () => ({
    createWorld({ scene }) {
      const map = new THREE.Group();
      scene.add(map);
      return {
        map, isLoaded: true, spawn: new THREE.Vector3(), resetPlayer() {},
        colliders: [], floorObjects: [], navigation: { grid: {}, hasLineOfSight: () => true },
        lighting: setup?.(scene)
      };
    }
  }) };
}

test("a map without lighting starts with the host scene defaults", async () => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x123456);
  scene.fog = new THREE.Fog(0xffffff, 10, 100);
  scene.environmentIntensity = 0.4;
  const custom = entry("custom", scene => {
    scene.background.setHex(0xff0000);
    scene.fog.far = 20;
    scene.environment = new THREE.Texture();
    scene.environmentIntensity = 2;
    scene.backgroundBlurriness = 0.6;
    scene.backgroundIntensity = 3;
    scene.backgroundRotation.y = 1;
    scene.environmentRotation.x = 2;
    return { modelShader() {}, fixtures: [new THREE.PointLight()] };
  });
  const world = createMapWorld({ THREE, scene, maps: { items: [custom, entry("plain")] } });
  await world.ready;
  assert.equal(scene.fog.far, 20);
  assert.equal(typeof world.lighting.modelShader, "function");
  await world.selectMap("plain");
  assert.equal(world.lighting, undefined);
  assert.equal(scene.background.getHex(), 0x123456);
  assert.equal(scene.fog.far, 100);
  assert.equal(scene.environment, null);
  assert.equal(scene.environmentIntensity, 0.4);
  assert.equal(scene.backgroundBlurriness, 0);
  assert.equal(scene.backgroundIntensity, 1);
  assert.equal(scene.backgroundRotation.y, 0);
  assert.equal(scene.environmentRotation.x, 0);
});

test("a failed switch restores the active map and its lighting", async () => {
  const scene = new THREE.Scene();
  const active = entry("active", scene => {
    scene.background = new THREE.Color(0xffcc33);
    scene.fog = new THREE.Fog(0x111111, 1, 12);
    scene.environment = new THREE.Texture();
    scene.environmentRotation.y = 1;
    return { sunIntensity: 2 };
  });
  const broken = entry("broken", scene => {
    scene.background = scene.fog = scene.environment = null;
    scene.environmentRotation.y = 0;
    throw new Error("load failed");
  });
  const world = createMapWorld({ THREE, scene, maps: { items: [active, broken] } });
  await world.ready;
  const { background, fog, environment } = scene;
  await assert.rejects(world.selectMap("broken"), /load failed/);
  assert.equal(world.mapId, "active");
  assert.equal(world.lighting.sunIntensity, 2);
  assert.deepEqual(scene.children, [world.map]);
  assert.equal(scene.background, background);
  assert.equal(scene.fog, fog);
  assert.equal(scene.environment, environment);
  assert.equal(scene.environmentRotation.y, 1);
});
