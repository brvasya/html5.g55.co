import { onLanguageChange, weaponName } from "./i18n.js";
import { clone } from "./vendor/SkeletonUtils.js";
import { createPreviewScene, visibleModelBounds } from "./previewScene.js";

// The weapon cards share one canvas and a fixed view of each world model.
export function createWeaponMenu({ THREE, grid, slots, worldWeapons, onSelect }) {
  const scene = createPreviewScene(THREE, "Menu weapon previews");
  const camera = new THREE.OrthographicCamera();
  const size = new THREE.Vector3(), bounds = new THREE.Box3(), canvasSize = new THREE.Vector2();
  const cards = new Map(), listeners = new AbortController();
  let renderer, visible = false, frame = 0;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.domElement.setAttribute("aria-hidden", "true");
    grid.append(renderer.domElement);
  } catch (error) { console.warn("Weapon previews unavailable.", error); }

  for (const { id, asset } of slots) {
    const button = document.createElement("button"), view = document.createElement("span");
    button.type = "button"; button.value = id; button.className = "mp-weapon-choice";
    const caption = document.createElement("span"); caption.className = "mp-weapon-caption";
    const card = { id, button, view, caption, asset };
    if (renderer) {
      view.className = "mp-weapon-view"; view.setAttribute("aria-hidden", "true");
      button.append(view);
      // Turn only the preview copy. Measuring the posed vertices gives an exact
      // fit for diagonal silhouettes without moving the lights on every card.
      card.model = new THREE.Group();
      card.model.add(clone(worldWeapons.get(id).template.scene));
      card.model.updateMatrixWorld(true);
      visibleModelBounds(card.model, bounds, size).getSize(size);
      const yaw = (size.z > size.x ? Math.PI / 2 : 0) - .43;
      card.model.rotation.set(.265, yaw, .295, "ZXY");
      card.model.updateMatrixWorld(true);
      visibleModelBounds(card.model, bounds, size);
      card.size = bounds.getSize(new THREE.Vector3());
      bounds.getCenter(card.model.position).negate();
      card.distance = Math.max(card.size.length(), .001) * 2;
    }
    button.append(caption); grid.append(button); cards.set(id, card);
  }

  function draw() {
    frame = 0;
    const area = grid.getBoundingClientRect();
    if (!visible || document.hidden || !area.width || !area.height) return;
    renderer.getSize(canvasSize);
    if (canvasSize.x !== area.width || canvasSize.y !== area.height) {
      // Supersample small thumbnails, tapering back to 1x on wide grids.
      renderer.setDrawingBufferSize(area.width, area.height, THREE.MathUtils.clamp(1600 / area.width, 1, 2));
    }
    renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
    for (const card of cards.values()) {
      const rect = card.view.getBoundingClientRect(), w = rect.width, h = rect.height;
      if (!w || !h || !card.size.lengthSq()) continue;
      camera.position.z = card.distance;
      const aspect = w / h, half = Math.max(card.size.y / .81, card.size.x / (aspect * .87), .0001) / 2;
      camera.top = half; camera.bottom = -half; camera.right = half * aspect; camera.left = -camera.right;
      camera.near = card.distance * .05; camera.far = card.distance * 2; camera.updateProjectionMatrix();
      const x = rect.left - area.left, y = area.bottom - rect.bottom;
      renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
      scene.add(card.model); renderer.render(scene, camera); scene.remove(card.model);
    }
  }
  function requestDraw() {
    if (renderer && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function mark(slot) {
    for (const card of cards.values()) card.button.setAttribute("aria-pressed", String(card.id === slot));
  }
  function refreshLabels() {
    for (const card of cards.values()) card.caption.textContent = weaponName(card.asset.name, card.id);
    requestDraw();
  }
  const unsubscribe = onLanguageChange(refreshLabels);
  refreshLabels();
  const events = { signal: listeners.signal };
  grid.addEventListener("click", e => {
    const card = cards.get(Number(e.target.closest("button")?.value));
    if (card) { mark(card.id); onSelect(card.id); }
  }, events);
  document.addEventListener("visibilitychange", requestDraw, events);
  window.addEventListener("resize", requestDraw, events);
  renderer?.domElement.addEventListener("webglcontextrestored", requestDraw, events);
  const observer = window.ResizeObserver && new ResizeObserver(requestDraw); observer?.observe(grid);

  return {
    setVisible(value, slot) {
      visible = value;
      if (visible) { mark(slot); requestDraw(); }
      else { cancelAnimationFrame(frame); frame = 0; }
    },
    dispose() {
      unsubscribe(); cancelAnimationFrame(frame); listeners.abort(); observer?.disconnect();
      const skeletons = new Set();
      for (const card of cards.values()) card.model?.traverse(o => { if (o.isSkinnedMesh) skeletons.add(o.skeleton); });
      skeletons.forEach(skeleton => skeleton.dispose());
      renderer?.dispose(); grid.replaceChildren();
    }
  };
}
