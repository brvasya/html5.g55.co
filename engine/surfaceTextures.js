export function configureSurfaceTexture(THREE, texture) {
  if (!texture?.isTexture || texture.isRenderTargetTexture || texture.isDepthTexture) return;

  // Keep individual texels sharp up close and blend available mip levels at a distance.
  const hasMipmaps = texture.generateMipmaps || texture.mipmaps.length > 1;
  const minFilter = hasMipmaps ? THREE.NearestMipmapLinearFilter : THREE.NearestFilter;
  if (texture.magFilter === THREE.NearestFilter && texture.minFilter === minFilter && texture.anisotropy === 1) return;

  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = minFilter;
  texture.anisotropy = 1;
  texture.needsUpdate = true;
}
