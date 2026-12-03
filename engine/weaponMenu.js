import { clone } from "./vendor/SkeletonUtils.js";
import { createPreviewScene, visibleModelBounds } from "./previewScene.js";

// All cards share one transparent canvas. The static world poses only need a
// redraw when the menu opens, a card rotates, or the layout changes.
export function createWeaponMenu({ THREE, grid, slots, worldWeapons, onSelect }) {
  const scene = createPreviewScene(THREE, "Menu weapon previews");
  const camera = new THREE.OrthographicCamera();
  const size = new THREE.Vector3(), viewBounds = new THREE.Box3(), canvasSize = new THREE.Vector2();
  const cards = new Map(), listeners = new AbortController();
  let renderer, visible = false, frame = 0, drag = null, draggedButton = null;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.setAttribute("aria-hidden", "true");
    grid.append(renderer.domElement);
  } catch (error) { console.warn("Weapon previews unavailable.", error); }

  for (const { id, asset } of slots) {
    const button = document.createElement("button"), view = document.createElement("span");
    button.type = "button"; button.value = id; button.className = "mp-weapon-choice";
    const caption = document.createElement("span"); caption.className = "mp-weapon-caption";
    caption.textContent = asset.name || `Weapon ${id}`;
    const card = { id, button, view };
    if (renderer) {
      view.className = "mp-weapon-view"; view.title = "Drag to rotate"; view.setAttribute("aria-hidden", "true");
      button.append(view);
      card.model = clone(worldWeapons.get(id).template.scene);
      card.model.updateMatrixWorld(true);
      card.bounds = visibleModelBounds(card.model, new THREE.Box3(), size);
      card.center = card.bounds.getCenter(new THREE.Vector3());
      card.bounds.getSize(size);
      card.distance = Math.max(size.length(), .001) * 2;
      card.yaw = (size.z > size.x ? -Math.PI / 2 : 0) + .12;
    }
    button.append(caption); grid.append(button); cards.set(id, card);
  }

  function draw() {
    frame = 0;
    const area = grid.getBoundingClientRect();
    if (!visible || document.hidden || !area.width || !area.height) return;
    renderer.getSize(canvasSize);
    if (canvasSize.x !== area.width || canvasSize.y !== area.height) renderer.setSize(area.width, area.height, false);
    renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
    for (const card of cards.values()) {
      const rect = card.view.getBoundingClientRect(), w = rect.width, h = rect.height;
      if (!w || !h || card.bounds.isEmpty()) continue;
      camera.position.set(Math.sin(card.yaw), .12, Math.cos(card.yaw)).normalize()
        .multiplyScalar(card.distance).add(card.center);
      camera.lookAt(card.center); camera.updateMatrixWorld(true);
      viewBounds.copy(card.bounds).applyMatrix4(camera.matrixWorldInverse).getSize(size);
      const aspect = w / h, half = Math.max(size.y, size.x / aspect, .0001) * .54;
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
  function finishDrag() {
    if (!drag) return;
    const { card, pointerId, moved } = drag; drag = null;
    draggedButton = moved ? card.button : null;
    card.button.classList.remove("is-rotating");
    if (card.button.hasPointerCapture(pointerId)) card.button.releasePointerCapture(pointerId);
  }
  const events = { signal: listeners.signal };
  grid.addEventListener("click", e => {
    const button = e.target.closest("button"), card = cards.get(Number(button?.value));
    if (card && !(e.detail && button === draggedButton)) { mark(card.id); onSelect(card.id); }
    draggedButton = null;
  }, events);
  grid.addEventListener("pointerdown", e => {
    draggedButton = null;
    if (!renderer || !e.isPrimary || e.button !== 0 || drag || !e.target.closest(".mp-weapon-view")) return;
    const card = cards.get(Number(e.target.closest("button").value));
    drag = { card, pointerId: e.pointerId, x: e.clientX, yaw: card.yaw, moved: false };
    card.button.setPointerCapture(e.pointerId);
  }, events);
  grid.addEventListener("pointermove", e => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 5) return;
    drag.moved = true; drag.card.button.classList.add("is-rotating");
    drag.card.yaw = drag.yaw - dx * .014; requestDraw();
  }, events);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    grid.addEventListener(type, e => { if (drag?.pointerId === e.pointerId) finishDrag(); }, events);
  }
  document.addEventListener("visibilitychange", requestDraw, events);
  window.addEventListener("resize", requestDraw, events);
  renderer?.domElement.addEventListener("webglcontextrestored", requestDraw, events);
  const observer = window.ResizeObserver && new ResizeObserver(requestDraw); observer?.observe(grid);

  return {
    setVisible(value, slot) {
      visible = value;
      if (visible) { mark(slot); requestDraw(); }
      else { finishDrag(); cancelAnimationFrame(frame); frame = 0; }
    },
    dispose() {
      finishDrag(); cancelAnimationFrame(frame); listeners.abort(); observer?.disconnect();
      const skeletons = new Set();
      for (const card of cards.values()) card.model?.traverse(o => { if (o.isSkinnedMesh) skeletons.add(o.skeleton); });
      skeletons.forEach(skeleton => skeleton.dispose());
      renderer?.dispose(); grid.replaceChildren();
    }
  };
}
