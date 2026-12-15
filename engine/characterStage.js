// Menu-only studio. The preview shares its character materials with the game.
export function createCharacterStage(THREE, pivot) {
  const scene = new THREE.Scene();
  scene.name = "Character preview";
  const fill = new THREE.HemisphereLight(0xe3f2ff, 0x8f9cbb, 1.85);
  const key = new THREE.DirectionalLight(0xffedda, 3.45);
  key.position.set(3, 4, 5);
  const rim = new THREE.DirectionalLight(0x80caff, 6);
  rim.position.set(-3, 2, -3);
  scene.add(fill, key, rim, pivot);

  // A single translucent floor under the boots. Paint it only when the pose
  // changes, then rotate it together with the character without a shadow pass.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false
  }));
  floor.rotation.x = -Math.PI / 2;
  pivot.add(floor);

  function falloff(x, y, rx, ry, color, rotation = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rotation); ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color); g.addColorStop(1, "transparent");
    ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function place(model, height, team) {
    const warm = team === "Red";
    rim.color.setHex(warm ? 0xff9874 : 0x78caff);
    const span = height * 1.54;
    floor.scale.setScalar(span);
    ctx.setTransform(1, 0, 0, 1, 256, 256);
    ctx.clearRect(-256, -256, 512, 512);
    falloff(0, 0, 256, 256, warm ? "#ffa17b60" : "#89ceff68");
    const ring = warm ? "#ffb18d" : "#9cdcff";
    ctx.lineWidth = 2; ctx.strokeStyle = ring + "75";
    ctx.beginPath(); ctx.arc(0, 0, 151, 0, 2 * Math.PI); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = ring + "bc";
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath(); ctx.arc(0, 0, 159, a - .16, a + .16); ctx.stroke();
    }
    falloff(0, 0, 134, 134, "#020812c2");
    const foot = new THREE.Vector3(), toe = new THREE.Vector3();
    for (const side of ["L", "R"]) {
      const ankle = model.getObjectByName("ValveBipedBip01_" + side + "_Foot");
      const tip = model.getObjectByName("ValveBipedBip01_" + side + "_Toe0");
      if (!ankle || !tip) continue;
      pivot.worldToLocal(ankle.getWorldPosition(foot));
      pivot.worldToLocal(tip.getWorldPosition(toe));
      const angle = Math.atan2(toe.z - foot.z, toe.x - foot.x);
      foot.lerp(toe, .42).multiplyScalar(512 / span);
      falloff(foot.x, foot.z, 68, 34, "#02060cff", angle);
      falloff(foot.x, foot.z, 46, 18, "#00040aff", angle);
    }
    map.needsUpdate = true;
  }

  return { scene, place, dispose() {
    floor.removeFromParent(); floor.geometry.dispose(); floor.material.dispose(); map.dispose();
  } };
}
