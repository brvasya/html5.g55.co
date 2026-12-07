import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { resolveGameConfig } from "../engine/config.js";
import { createPlayer } from "../engine/player.js";
import { createPlayerSpawns } from "../engine/spawnPoints.js";
import { GAME_CONFIG } from "../special-strike-multiplayer/gameConfig.js";

// Only canvas painting needs a browser. Use the registered map loader and the
// real floor geometry, collision meshes, light bake and player controller.
const config = resolveGameConfig(GAME_CONFIG);
const entry = config.maps.items.find(item => item.id === "map_isotope");
const { createWorld } = await entry.load();
function buildWorld() {
  const context = {
    fillRect() {}, fillText() {}, beginPath() {}, ellipse() {}, arc() {}, stroke() {}, fill() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w*h*4) }), putImageData() {}
  };
  const previous = globalThis.document;
  try {
    globalThis.document = { createElement: () => ({ getContext: () => context }) };
    return createWorld({ THREE, scene: new THREE.Scene() });
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}
const world = buildWorld();
const { grid, hasLineOfSight } = world.navigation;
const { playerHeight } = config.player;
const arena = createPlayerSpawns({ THREE, ...world, playerHeight });
const scenery = world.map.children.filter(m => m.material?.isMeshStandardMaterial);
const close = (a, b) => Math.abs(a-b) < .001;

test("Isotope batches contain finite, correctly wound triangles", () => {
  assert.ok(scenery.length > 0);
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), normal = a.clone(), expected = a.clone();
  for (const { geometry, name } of scenery) {
    const { position, normal: normals } = geometry.attributes;
    for (const attribute of Object.values(geometry.attributes)) {
      assert.equal(attribute.count, position.count, name);
      assert.ok(attribute.array.every(Number.isFinite), name);
    }
    const ids = geometry.index.array;
    for (let i = 0; i < ids.length; i += 3) {
      a.fromBufferAttribute(position, ids[i]);
      b.fromBufferAttribute(position, ids[i+1]);
      c.fromBufferAttribute(position, ids[i+2]);
      THREE.Triangle.getNormal(a, b, c, normal);
      expected.fromBufferAttribute(normals, ids[i]);
      assert.ok(normal.dot(expected) > 0, name + " triangle " + i/3);
    }
  }
});

test("every marked floor cell can be reached from the default spawn", () => {
  const start = world.spawn.toArray();
  for (const { y, walkable } of [{ y: 0, walkable: grid.walkable }, ...grid.upperFloors]) {
    assert.ok(walkable.some(Boolean));
    for (let i = 0; i < walkable.length; i++) {
      if (!walkable[i]) continue;
      const x = grid.origin + (i%grid.width+.5)*grid.cellSize;
      const z = grid.origin + (Math.floor(i/grid.width)+.5)*grid.cellSize;
      const goal = [x, y+playerHeight, z];
      const end = arena.route(start, goal).at(-1);
      // The route planner snaps disconnected requests to another cell. Check
      // the actual endpoint, allowing for the shallow bed of the canal.
      assert.ok(close(x, end[0]) && close(z, end[2]) && Math.abs(goal[1]-end[1]) <= .23, goal.join(","));
    }
  }
});

test("both bridge crossings are continuous, with no direct route through the floor", () => {
  const y = grid.upperFloors[0].y;
  const under = new THREE.Vector3(.5, 0, .5);
  assert.equal(hasLineOfSight(under, under.clone().setY(y)), false);
  for (const h of [playerHeight, playerHeight+y]) {
    const path = arena.route([-11.5, h, .5], [12.5, h, .5]);
    assert.equal(path.length, 25);
    assert.ok(path.every(([x, eye, z], i) => close(x, i-11.5) && close(eye, h) && close(z, .5)));
  }
});

test("both stairways work in both directions for bots and a running player", () => {
  assert.equal(grid.stairs.length, 2);
  const player = createPlayer({ THREE, camera: new THREE.PerspectiveCamera(),
    config: config.player, colliders: world.colliders });
  for (const flight of grid.stairs) {
    const eyes = flight.map(p => [p.x, p.y+playerHeight, p.z]);
    for (const path of [eyes, eyes.slice().reverse()]) {
      const start = path[0], end = path.at(-1), route = arena.route(start, end);
      assert.equal(route.length, path.length);
      const direction = Math.sign(end[2]-start[2]);
      player.reset({ position: new THREE.Vector3(...start), yaw: direction > 0 ? Math.PI : 0 });
      player.setTouchMove(0, -1);
      for (const [i, waypoint] of path.entries()) {
        assert.ok(route[i].every((v, j) => close(v, waypoint[j])));
        const ray = new THREE.Raycaster(new THREE.Vector3(...waypoint), new THREE.Vector3(0,-1,0));
        assert.ok(close(ray.intersectObjects(world.colliders, false)[0].distance, playerHeight));
      }
      for (let i = 0; i < 180 && (end[2]-player.getPose().p[2])*direction > 0; i++) {
        player.update(1/60, true);
        assert.ok(player.getMotion().grounded);
      }
      const [x, y, z] = player.getPose().p;
      assert.ok(close(x, end[0]) && close(y, end[1]) && Math.abs(end[2]-z) < .15);
    }
  }
});

test("stair and canal routes stay on the floor between waypoints", () => {
  const canal = arena.route([.5, playerHeight, -14.5], [.5, playerHeight, 14.5]);
  assert.equal(canal.length, 30);
  const routes = grid.stairs.map(flight => flight.map(p => [p.x, p.y+playerHeight, p.z]));
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
  for (const route of [...routes, canal]) {
    for (let i = 1; i < route.length; i++) {
      const a = new THREE.Vector3(...route[i-1]), b = new THREE.Vector3(...route[i]);
      for (const t of [.1, .25, .5, .75, .9]) {
        ray.ray.origin.lerpVectors(a, b, t);
        const hit = ray.intersectObjects(world.colliders, false)[0];
        assert.ok(hit && close(hit.distance, playerHeight), ray.ray.origin.toArray().join(","));
      }
    }
  }
  // Static physics substitutes a cuboid for BoxGeometry, even when its
  // vertices were moved to make an incline.
  for (const name of ["Stair flight", "Stair wall", "Canal ramp"]) {
    const slopes = world.colliders.filter(mesh => mesh.name === name);
    assert.ok(slopes.length && slopes.every(mesh => mesh.geometry.type !== "BoxGeometry"), name);
  }
});

test("players and bots can pass both sides of the north and southwest containers", () => {
  const player = createPlayer({ THREE, camera: new THREE.PerspectiveCamera(),
    config: config.player, colliders: world.colliders });
  const lanes = [
    [-24.5, -15.5, 20.5], [-24.5, -15.5, 16.5],
    [-11.5, -1.5, -20.5], [-11.5, -1.5, -16.5]
  ];
  for (const [from, to, lane] of lanes.flatMap(([a, b, z]) => [[a, b, z], [b, a, z]])) {
    const start = [from, playerHeight, lane], end = [to, playerHeight, lane];
    const direction = Math.sign(to-from);
    const route = arena.route(start, end);
    assert.equal(route.length, Math.abs(to-from)+1);
    assert.ok(route.every(([x, y, z], i) =>
      close(x, from+i*direction) && close(y, playerHeight) && close(z, start[2])));
    player.reset({ position: new THREE.Vector3(...start), yaw: -direction*Math.PI/2 });
    player.setTouchMove(0, -1);
    for (let i = 0; i < 180 && (to-player.getPose().p[0])*direction > 0; i++) {
      player.update(1/60, true);
      assert.ok(player.getMotion().grounded);
    }
    const [x, y, z] = player.getPose().p;
    assert.ok(Math.abs(x-to) < .15 && close(y, playerHeight) && close(z, start[2]));
  }
});

test("rail caps, posts and equipment block only their visible surfaces", () => {
  for (const [origin, direction, name] of [
    [[10.5, 6.7, -4.88], [0,-1,0], "Landing wall"],
    [[-15.9, 7, .6], [0,-1,0], "Turbine overlook"],
    [[-19, 1.75, 15.55], [-1,0,0], "Hall door post"],
    [[-12.08, 1.75, 21], [0,0,1], "Perimeter pier"],
    [[0, .84, 2.58], [1,0,0], "Canal handrail"],
    [[24, 1.75, -4], [1,0,0], "Intake collar"],
    [[9.99, 1.95, 11], [0,0,-1], "Transformer"]
  ]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction));
    const hit = ray.intersectObjects(world.colliders, false)[0];
    const visible = ray.intersectObjects(scenery, false)[0];
    assert.equal(hit?.object.name, name);
    assert.ok(close(hit.distance, visible.distance), name);
  }
  const opening = new THREE.Raycaster(new THREE.Vector3(0,.84,3.6), new THREE.Vector3(1,0,0), 0, 4);
  assert.equal(opening.intersectObjects(world.colliders, false).length, 0);
});

test("canal exits, overhead glazing and crane clearance follow the scenery", () => {
  for (const [origin, direction, name] of [
    [[0, 1.75, 0], [0,-1,0], "Lower crossing"],
    [[1, 6.25, 0], [0,-1,0], "Glass bridge"],
    [[1, 6.25, 0], [0,1,0], "Glass roof"],
    [[1, 5.13, 0], [0,0,1], "Bridge glazing"],
    [[-17.5, 1.75, 7.5], [0,1,0], "Hall skylight"],
    [[-12.5, 6.25, .5], [0,1,0], "Crane flange"],
    [[-20.5, 1.75, .5], [0,1,0], "Crane carriage"],
    [[-9.5, 1.75, -16.5], [0,0,-1], "Container doors"]
  ]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction));
    const hit = ray.intersectObjects(world.colliders, false)[0];
    assert.equal(hit?.object.name, name);
    const visible = ray.intersectObjects(scenery, false)[0];
    assert.ok(Math.abs(hit.distance - visible.distance) < .05, name);
  }
  const player = createPlayer({ THREE, camera: new THREE.PerspectiveCamera(),
    config: config.player, colliders: world.colliders });
  for (const sign of [-1, 1]) {
    player.reset({ position: new THREE.Vector3(.5, playerHeight, sign*14), yaw: sign > 0 ? 0 : Math.PI });
    player.setTouchMove(0, -1);
    let low = Infinity;
    for (let frame = 0; frame < 218; frame++) {
      player.update(1/60, true);
      low = Math.min(low, player.getPose().p[1]);
      assert.ok(player.getMotion().grounded);
    }
    const [, y, z] = player.getPose().p;
    assert.ok(close(low, playerHeight-.22) && close(y, playerHeight) && z*sign < -14);
  }
});

test("indoor light fades across the doorway and fixed lamps are baked", () => {
  assert.deepEqual(world.lighting.fixtures, []);
  const material = scenery[0].material;
  assert.ok(material.groundAO.isTexture && material.sunHeights.isTexture);
  const { data, width } = material.roomFill.image;
  const sample = x => data[4*(Math.floor(width/2+9.5*width/100)*width + Math.floor(width/2+x*width/100))];
  const levels = Array.from({ length: 13 }, (_, i) => sample(-9.5+i*.25));
  assert.ok(new Set(levels).size >= 5);
  assert.ok(levels.slice(1).every((v, i) => Math.abs(v-levels[i]) < 10));
  assert.equal(levels.at(-1), 64);
});

test("jumps below the bridge lamps, glass canopy and crane respect head clearance", () => {
  const player = createPlayer({ THREE, camera: new THREE.PerspectiveCamera(),
    config: config.player, colliders: world.colliders });
  for (const [x, y, z, ceiling] of [[0, 0, 0, 3.93], [1, 4.5, .5, 8.26], [-10, 4.5, 1.5, 7.985]]) {
    const eye = y+playerHeight;
    player.reset({ position: new THREE.Vector3(x, eye, z) });
    player.queueJump();
    let peak = eye;
    for (let frame = 0; frame < 75; frame++) {
      player.update(1/60, true);
      peak = Math.max(peak, player.getPose().p[1]);
    }
    assert.ok(peak > eye+1.45 && peak+.19 <= ceiling, "head intersects overhead geometry");
    assert.ok(player.getMotion().grounded && close(player.getPose().p[1], eye));
  }
});

test("freight roofs, cabinet lids, bridge edges and hall corners have one exposed face", () => {
  for (const [point, direction] of [
    [[-6.1, 4.2, -18.75], [0,-1,0]], [[15.65, 4.2, 15.93], [0,-1,0]],
    [[5.93, 4.2, -15.25], [0,-1,0]], [[-20.45, 4.2, 18.22], [0,-1,0]],
    [[7.31, 3.22, 10.87], [0,-1,0]], [[.16, 1.75, 2.94], [0,1,0]],
    [[-4.8, 4.27, 3.75], [-1,0,0]], [[-25.88, 4.4, -18.2], [0,0,1]],
    [[18.16, 1.69, .7], [0,0,1]]
  ]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(...point), new THREE.Vector3(...direction));
    const hits = ray.intersectObjects(scenery, false);
    assert.ok(hits.length);
    assert.equal(hits.filter(hit => close(hit.distance, hits[0].distance)).length, 1, point.join(","));
  }
});
