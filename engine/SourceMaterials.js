import * as THREE from "./vendor/three.module.js";

// Inspect the full decoded image once: downsampling can miss small cutouts
// or invent partial alpha along otherwise binary edges.
function detectAlphaMode(image) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;
  try {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Cannot inspect texture alpha: 2D canvas is unavailable.");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let mode = "opaque";
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 255) continue;
      if (pixels[i] !== 0) return "blend";
      mode = "cutout";
    }
    return mode;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// All Source models share one texture per resolved URL, including loads in
// progress. Materials and their lighting settings stay model-specific.
const textures = new Map();

async function loadTexture(url, manager) {
  const response = await fetch(url);
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status} loading ${url}`);
  const blobURL = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: "image/webp" }));
  let map;
  try { map = await new THREE.TextureLoader(manager).loadAsync(blobURL); }
  finally { URL.revokeObjectURL(blobURL); }
  try { map.userData.sourceAlphaMode = detectAlphaMode(map.image); }
  catch (error) { map.dispose(); throw error; }
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.name = url;
  return map;
}

function sharedTexture(path, manager) {
  const url = new URL(manager.resolveURL(path), document.baseURI).href;
  const cached = textures.get(url);
  if (cached) return cached.promise;

  const entry = { promise: loadTexture(url, manager), map: null };
  textures.set(url, entry);
  // A failed lookup must not block a fallback path or a later retry.
  const forget = () => {
    if (textures.get(url) === entry) textures.delete(url);
  };
  entry.promise.then(map => {
    if (!map) return forget();
    // The game may have shut down during the download.
    if (textures.get(url) !== entry) return map.dispose();
    entry.map = map;
    map.addEventListener("dispose", forget);
  }, forget);
  return entry.promise;
}

// Model switches and map changes keep the pool. Only the last game using
// this engine instance releases the textures.
let activeGames = 0;
export function retainSourceTextures() {
  activeGames++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--activeGames > 0) return;
    for (const { map } of textures.values()) map?.dispose();
    textures.clear();
  };
}

// This game supplies loose WebP textures beside each MDL.
export async function loadSourceMaterials(metadata, options = {}, manager = THREE.DefaultLoadingManager, usedMaterials = null) {
  const root = (options.textureRoot || "./").replace(/\/?$/, "/");

  return Promise.all(metadata.materialNames.map(async (name, index) => {
    const material = new THREE.MeshPhysicalMaterial({ name, color: 0x858585, roughness: 0.65, metalness: 0 });
    if (usedMaterials && !usedMaterials.has(index)) return material;
    try {
      const path = String(name).replaceAll("\\", "/").replace(/^\/+/, "").replace(/^materials\//i, "");
      if (!path || path.split("/").some(part => !part || part === ".." || part === ".") || /[:?#]/.test(path)) {
        throw new Error(`Invalid Source material path: ${name}`);
      }
      for (const stem of new Set([path.split("/").pop(), path])) {
        const map = await sharedTexture(`${root}${stem}.webp`, manager);
        if (!map) continue;
        material.color.set(0xffffff); material.side = THREE.DoubleSide;
        material.specularIntensity = 0.1; material.map = map;
        const alphaMode = map.userData.sourceAlphaMode;
        material.transparent = alphaMode === "blend";
        material.alphaTest = alphaMode === "cutout" ? 0.5 : 0;
        material.depthWrite = alphaMode !== "blend";
        material.userData.sourceMaterial = { mode: "automatic", baseTexture: map.name, alphaMode };
        return material;
      }
      throw new Error(`No WebP texture for ${name} in ${root}`);
    } catch (error) {
      if (options.strictMaterials) { material.dispose(); throw new Error(`Source material "${name}": ${error.message}`); }
      console.warn(`Source material "${name}" uses a plain fallback: ${error.message}`);
    }
    return material;
  }));
}
