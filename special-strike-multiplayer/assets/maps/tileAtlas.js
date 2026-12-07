// Pack repeating tiles into one canvas so each visible section stays one draw call.
const SIZE = 256, BORDER = 32, STRIDE = SIZE + 2 * BORDER;

export function createTileAtlas(THREE, rand) {
  const tiles = [];
  function surface(draw, grain = 0) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, SIZE, SIZE);
    draw(g);
    const image = g.getImageData(0, 0, SIZE, SIZE);
    const data = image.data;
    if (grain) for (let i = 0; i < data.length; i += 4) {
      const d = (rand() + rand() - 1) * grain;
      data[i] += d; data[i + 1] += d; data[i + 2] += d;
    }
    return tiles.push(image) - 1;
  }
  surface(() => {}); // Tile zero leaves the vertex color unchanged.

  function createMaterial(name) {
    const columns = Math.ceil(Math.sqrt(tiles.length));
    const canvas = document.createElement("canvas");
    canvas.width = columns * STRIDE;
    canvas.height = Math.ceil(tiles.length / columns) * STRIDE;
    const ctx = canvas.getContext("2d");
    // Copy the opposite edges and corners into each tile's border for seamless repeats.
    const strips = [[-SIZE, SIZE - BORDER, BORDER], [0, 0, SIZE], [SIZE, 0, BORDER]];
    tiles.forEach((image, i) => {
      const x = (i % columns) * STRIDE + BORDER, y = Math.floor(i / columns) * STRIDE + BORDER;
      for (const [dx, sx, w] of strips) for (const [dy, sy, h] of strips) {
        ctx.putImageData(image, x + dx, y + dy, sx, sy, w, h);
      }
    });
    tiles.length = 0;

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false; // The authored UVs start at the top of each painting.
    const material = new THREE.MeshStandardMaterial({
      name, map, side: THREE.DoubleSide, vertexColors: true, roughness: 0.94, metalness: 0
    });
    material.customProgramCacheKey = () => `canvas-tiles-${columns}`;
    material.onBeforeCompile = shader => {
      const varyings = "varying vec2 vTilePixel; flat varying vec3 vCell;\n";
      shader.vertexShader = "attribute vec3 surface;\n" + varyings + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float tile = max(surface.z, 0.0);
        vec2 cell = vec2(mod(tile, ${columns}.0), floor(tile / ${columns}.0));
        vCell = vec3(cell * ${STRIDE}.0 + ${BORDER}.0, surface.z);
        vTilePixel = surface.xy * ${SIZE}.0;`);
      shader.fragmentShader = varyings + shader.fragmentShader.replace("#include <map_fragment>", `
        // Derive the mip level before wrapping. Keep the footprint inside the padded cell.
        vec2 atlasSize = vec2(textureSize(map, 0));
        vec2 pixel = vCell.xy + mod(vTilePixel, ${SIZE}.0);
        vec2 dx = clamp(dFdx(vTilePixel), -${BORDER}.0, ${BORDER}.0);
        vec2 dy = clamp(dFdy(vTilePixel), -${BORDER}.0, ${BORDER}.0);
        diffuseColor.rgb *= textureGrad(map, pixel / atlasSize, dx / atlasSize, dy / atlasSize).rgb;`)
        .replace("#include <emissivemap_fragment>", `
          // Negative tile indices mark glowing lamp glass.
          if (vCell.z < 0.0) {
            totalEmissiveRadiance = diffuseColor.rgb * 1.33;
            diffuseColor.rgb = vec3(0.0);
          }`);
    };
    return material;
  }

  return { surface, createMaterial };
}
