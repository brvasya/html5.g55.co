# Surface textures for new maps

Use `THREE.CanvasTexture` for all map surfaces. Leave `magFilter`, `minFilter`, `generateMipmaps` and `anisotropy` at their Three.js defaults. Set color space, wrapping, repeat and orientation as needed for the artwork. Keep lighting and cloud data textures in `environment.js`.

# Lighting for new maps

Use the shared `environment.js` helper for every map in this directory. Keep each map's sky, fog, sunlight, room bounds and lamp positions in its own `WORLD_SETTINGS`. Keep map-specific code out of the shared engine.

- Finish building the scenery and colliders, flush batches and update world matrices. Set `world.lighting` to the result of `installEnvironment(THREE, scene, root, WORLD_SETTINGS, colliders)`.
- Use standard lit materials for scenery. The helper bakes sunlight visibility, ground contact occlusion and room lighting at map load. Passing the colliders is essential for ground occlusion.
- Use **zero fixed point lights**. Represent fixtures with visible lamp meshes and bake their illumination through `rooms[].lamps`, `radius` and `glow`.
- Preserve the engine's runtime sun and hemisphere lighting, position-based indoor/outdoor transitions for players and first-person models, and dynamic muzzle flashes, flashlights and explosions.

When checking a new map, verify that `world.lighting.fixtures` is empty, lighting changes smoothly through doorways, jumps under lamps stay readable and dynamic lights still affect the scenery.
