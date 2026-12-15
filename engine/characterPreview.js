import { clone } from "./vendor/SkeletonUtils.js";
import { attachCharacterWeapon, createCharacterAnimator } from "./characterLoader.js";
import { updateSourceProceduralBones } from "./SourceProcedural.js";
import { visibleModelBounds } from "./previewScene.js";
import { createCharacterStage } from "./characterStage.js";

const previewPose = { pitch: 0 };
const elevation = .115;

// Preview instances share the loaded player and world-weapon assets with the match.
export function createCharacterPreview({ THREE, container, models, movement, worldWeapons, defaultWeaponSlot }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.5));
  renderer.domElement.setAttribute("aria-hidden", "true"); container.appendChild(renderer.domElement);
  const pivot = new THREE.Group(), stage = createCharacterStage(THREE, pivot);
  const camera = new THREE.OrthographicCamera();
  camera.rotation.x = -elevation;
  const body = new THREE.Box3(), gear = new THREE.Box3(), bounds = new THREE.Box3(), scratch = new THREE.Box3();
  const center = new THREE.Vector3(), point = new THREE.Vector3();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let model, animator, selected, heldWeapon, weaponSlot = defaultWeaponSlot, frontYaw = 0;
  let active = false, frame = null, previous = 0, width = 0, height = 0, drag = null;
  let turn = 0, targetTurn = 0, needsFit = true;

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
    frontYaw = Number.isFinite(asset.previewYaw) ? asset.previewYaw : .67;
  }

  // Measure the skinned vertices only on a model or equipment change. Dragging
  // rotates two cached boxes, keeping the camera steady until gear needs room.
  function measure() {
    pivot.rotation.y = 0;
    model.position.set(0, 0, 0);
    pivot.updateMatrixWorld(true);
    visibleModelBounds(model, body, point, heldWeapon);
    if (body.isEmpty()) body.set(new THREE.Vector3(-.5, 0, -.5), new THREE.Vector3(.5, 1.9, .5));
    gear.makeEmpty();
    if (heldWeapon) visibleModelBounds(heldWeapon, gear, point);
    body.getCenter(center); center.y = body.min.y;
    model.position.copy(center).negate();
    body.translate(model.position); gear.translate(model.position);
    stage.place(model, body.max.y, container.dataset.team);
    needsFit = true;
  }

  function fit() {
    pivot.rotation.y = frontYaw + turn;
    pivot.updateMatrix();
    bounds.copy(body).applyMatrix4(pivot.matrix);
    if (!gear.isEmpty()) bounds.union(scratch.copy(gear).applyMatrix4(pivot.matrix));
    const aspect = width / height, h = body.max.y;
    const full = Math.max(h / .84, (bounds.max.x - bounds.min.x) / (aspect * .90));
    const margin = full * aspect * .45;
    const x = THREE.MathUtils.clamp(0, bounds.max.x - margin, bounds.min.x + margin);
    const half = full / 2;
    const focus = .47 * h;
    camera.position.set(x, focus + 3 * h * Math.sin(elevation), 3 * h * Math.cos(elevation));
    camera.left = -half * aspect; camera.right = -camera.left;
    camera.top = half; camera.bottom = -half;
    camera.far = 6 * h;
    camera.updateProjectionMatrix();
    needsFit = false;
  }
  function resize() {
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, container.clientWidth || rect.width || 320), h = Math.max(1, container.clientHeight || rect.height || 360);
    if (w !== width || h !== height) {
      width = w; height = h; renderer.setSize(width, height, false); needsFit = true;
    }
  }
  function setModel(index, slot = weaponSlot) {
    const entry = models[index];
    const modelChanged = selected !== entry;
    if (modelChanged) selectModel(entry);
    if (modelChanged || slot !== weaponSlot) {
      // The attachment helper gives each held weapon its own socket and cloned skeleton.
      removeClone(heldWeapon?.parent);
      const template = worldWeapons?.get(slot)?.template;
      heldWeapon = attachCharacterWeapon(model, template, entry.asset, clone);
      animator.setHoldType(heldWeapon ? template.holdType : "normal");
      animator.snap(previewPose); updateSourceProceduralBones(model);
      weaponSlot = slot;
      measure();
    }
  }
  function render(now) {
    if (!active) return;
    frame = requestAnimationFrame(render);
    if (document.hidden) { previous = now; return; }
    const dt = Math.min(.05, Math.max(0, (now - previous) / 1000)); previous = now;
    if (turn !== targetTurn) {
      const step = reducedMotion.matches ? 1 : 1 - Math.exp(-16 * dt);
      turn = drag || Math.abs(turn - targetTurn) < .001 ? targetTurn : THREE.MathUtils.lerp(turn, targetTurn, step);
      needsFit = true;
    }
    if (needsFit) fit();
    animator.update(dt, previewPose); updateSourceProceduralBones(model);
    renderer.render(stage.scene, camera);
  }
  function start() {
    if (active) return;
    if (!model) setModel(0);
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
    targetTurn = turn;
    drag = { id: event.pointerId, x: event.clientX };
    container.setPointerCapture?.(event.pointerId); container.classList.add("is-rotating");
  }
  function move(event) {
    if (!drag || drag.id !== event.pointerId) return;
    targetTurn += (event.clientX - drag.x) * Math.PI * 2 / width;
    drag.x = event.clientX;
  }
  function up(event) { if (drag && drag.id === event.pointerId) finishDrag(); }
  function reset() {
    finishDrag();
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    targetTurn = 0;
  }
  function keydown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    targetTurn += (event.key === "ArrowLeft" ? -1 : 1) * Math.PI / 8;
  }
  container.addEventListener("keydown", keydown);
  container.addEventListener("pointerdown", down); container.addEventListener("pointermove", move);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) container.addEventListener(type, up);
  const onResize = () => { if (active) resize(); };
  window.addEventListener("resize", onResize);
  const observer = globalThis.ResizeObserver ? new globalThis.ResizeObserver(onResize) : null;
  observer?.observe(container);
  return { setModel, start, stop, reset,
    dispose() {
      stop(); observer?.disconnect(); window.removeEventListener("resize", onResize);
      container.removeEventListener("keydown", keydown);
      container.removeEventListener("pointerdown", down); container.removeEventListener("pointermove", move);
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) container.removeEventListener(type, up);
      disposeModel(); stage.dispose();
      // Geometry, materials and textures belong to the shared character pool.
      renderer.dispose(); renderer.domElement.remove(); pivot.removeFromParent();
    }
  };
}
