import { clone } from "./vendor/SkeletonUtils.js";
import { applyCharacterBodygroups, attachCharacterWeapon, createCharacterAnimator } from "./characterLoader.js";
import { normalizeAppearance } from "./bodygroups.js";
import { updateSourceProceduralBones } from "./SourceProcedural.js";
import { createPreviewScene, visibleModelBounds } from "./previewScene.js";

// Preview instances share the loaded player and world-weapon assets with the match.
export function createCharacterPreview({ THREE, container, schema, models, movement, worldWeapons, defaultWeaponSlot }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.5));
  renderer.domElement.setAttribute("aria-hidden", "true"); container.appendChild(renderer.domElement);
  const scene = createPreviewScene(THREE, "Character customization preview"); scene.background = new THREE.Color(0x10202d);
  const camera = new THREE.PerspectiveCamera(36, 1, .01, 100);
  const pivot = new THREE.Group(); scene.add(pivot);
  let model, animator, selected, heldWeapon, weaponSlot = defaultWeaponSlot, frontYaw = 0;
  const target = new THREE.Vector3(), bounds = new THREE.Box3(), size = new THREE.Vector3(), point = new THREE.Vector3();
  let active = false, frame = null, previous = 0, width = 0, height = 0, drag = null;

  function removeClone(root) {
    if (!root) return;
    const skeletons = new Set(); root.traverse(o => { if (o.isSkinnedMesh) skeletons.add(o.skeleton); });
    skeletons.forEach(skeleton => skeleton.dispose()); root.removeFromParent();
  }
  function disposeModel() {
    animator?.dispose(); removeClone(model);
    model = animator = heldWeapon = null;
  }
  function selectModel(entry) {
    finishDrag(); disposeModel(); selected = entry;
    const { template, asset } = entry;
    model = clone(template.scene); model.scale.setScalar(.0254); pivot.add(model);
    const idle = [asset.previewAnimation, "idle_all_01", "idle_unarmed", "idle_neutral", "idle", `idle_${asset.playerAnimation?.defaultHoldType || "ar2"}`].flat().filter(Boolean);
    const previewAsset = { ...asset, playerAnimation: {
      ...asset.playerAnimation, sets: { ...asset.playerAnimation?.sets, all: { idle, ...asset.playerAnimation?.sets?.all } }
    } };
    animator = createCharacterAnimator(model, template.animationSampler, previewAsset, movement);
    // Source's +X forward becomes +Z in the loader, towards the preview camera.
    frontYaw = Number.isFinite(asset.previewYaw) ? asset.previewYaw : 0;
    pivot.rotation.y = frontYaw; updateSourceProceduralBones(model);
  }

  function visibleBounds() {
    // updateWorldMatrix bypasses SkinnedMesh's bind-inverse update. Use the same
    // update as the renderer, then measure the current pose, never cached boxes.
    scene.updateMatrixWorld(true); visibleModelBounds(model, bounds, point);
    if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-.5, 0, -.5), new THREE.Vector3(.5, 1.9, .5));
    return bounds;
  }
  function fit() {
    visibleBounds().getSize(size); bounds.getCenter(target);
    const halfFov = Math.tan(camera.fov * Math.PI / 360);
    const distance = Math.max(size.y / 2, size.x / (2 * camera.aspect), .001) / halfFov * 1.12 + size.z / 2;
    camera.position.set(target.x, target.y, target.z + distance);
    camera.near = Math.max(.0001, (distance - size.z / 2) * .1);
    camera.far = distance + size.z / 2 + Math.max(1, size.length());
    camera.lookAt(target); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }
  function resize() {
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, container.clientWidth || rect.width || 320), h = Math.max(1, container.clientHeight || rect.height || 360);
    if (w !== width || h !== height) {
      width = w; height = h; renderer.setSize(width, height); camera.aspect = width / height;
    }
    fit();
  }
  function setAppearance(value, slot = weaponSlot) {
    const appearance = normalizeAppearance(schema, value);
    const entry = models.find(entry => entry.schema.model === appearance.model) || models[0];
    const modelChanged = selected !== entry;
    if (modelChanged) selectModel(entry);
    applyCharacterBodygroups(model, appearance.bodygroups, { prune: false });
    if (modelChanged || slot !== weaponSlot) {
      // The attachment helper gives each held weapon its own socket and cloned skeleton.
      removeClone(heldWeapon?.parent);
      const template = worldWeapons?.get(slot)?.template;
      heldWeapon = attachCharacterWeapon(model, template, entry.asset, clone);
      animator.setHoldType(heldWeapon ? template.holdType : "normal");
      animator.snap(); updateSourceProceduralBones(model);
      weaponSlot = slot;
    }
    fit();
  }
  function render(now) {
    if (!active) return;
    frame = requestAnimationFrame(render);
    if (document.hidden) { previous = now; return; }
    animator.update(Math.min(.05, Math.max(0, (now - previous) / 1000))); previous = now;
    updateSourceProceduralBones(model); fit(); renderer.render(scene, camera);
  }
  function start({ resetView = true } = {}) {
    if (active) return;
    if (!model) setAppearance(null);
    if (resetView) pivot.rotation.y = frontYaw;
    active = true; previous = performance.now(); resize(); frame = requestAnimationFrame(render);
  }
  function stop() {
    active = false; cancelAnimationFrame(frame); frame = null;
    finishDrag();
  }
  function finishDrag() {
    const id = drag?.id; drag = null;
    container.classList.remove("is-rotating");
    if (id != null && container.hasPointerCapture?.(id)) container.releasePointerCapture(id);
  }
  function down(event) {
    if (!active || event.button !== 0 || drag) return;
    event.preventDefault();
    drag = { id: event.pointerId, x: event.clientX };
    container.setPointerCapture?.(event.pointerId); container.classList.add("is-rotating");
  }
  function move(event) {
    if (!drag || drag.id !== event.pointerId) return;
    pivot.rotation.y += (event.clientX - drag.x) * .012; drag.x = event.clientX; fit();
  }
  function up(event) { if (drag && drag.id === event.pointerId) finishDrag(); }
  container.addEventListener("pointerdown", down); container.addEventListener("pointermove", move);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) container.addEventListener(type, up);
  const onResize = () => { if (active) resize(); };
  window.addEventListener("resize", onResize);
  const observer = globalThis.ResizeObserver ? new globalThis.ResizeObserver(onResize) : null;
  observer?.observe(container);
  return { setAppearance, start, stop,
    dispose() {
      stop(); observer?.disconnect(); window.removeEventListener("resize", onResize);
      container.removeEventListener("pointerdown", down); container.removeEventListener("pointermove", move);
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) container.removeEventListener(type, up);
      disposeModel();
      // Geometry, materials and textures belong to the shared character pool.
      renderer.dispose(); renderer.domElement.remove(); pivot.removeFromParent();
    }
  };
}
