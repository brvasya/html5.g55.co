function createMistTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 55; i++) {
    const angle = random() * Math.PI * 2, radius = random() * 35;
    const x = 64 + Math.cos(angle) * radius, y = 64 + Math.sin(angle) * radius;
    const size = 4 + random() * 22;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, "rgba(255,255,255,0.23)");
    gradient.addColorStop(0.4, "rgba(255,255,255,0.1)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createImpactParticles({ THREE, scene }) {
  const root = new THREE.Group();
  root.name = "Impact particles";
  scene.add(root);
  const transform = new THREE.Object3D(), tint = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3(0, 0, 1);
  const outward = new THREE.Vector3(), tangent = new THREE.Vector3(), bitangent = new THREE.Vector3();
  const drops = createBatch("Blood droplets", new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x970b12, roughness: 0.28 }), 256);
  drops.mesh.receiveShadow = true;
  drops.mesh.setColorAt(0, tint);
  drops.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const chips = createBatch("Surface debris", new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xd8c18a }), 160);
  const mistTexture = createMistTexture(THREE);
  const mist = Array.from({ length: 36 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0x8d0a12, map: mistTexture, transparent: true, depthWrite: false
    }));
    sprite.name = "Blood mist";
    sprite.visible = false;
    root.add(sprite);
    return { sprite, velocity: new THREE.Vector3() };
  });
  let nextPuff = 0;

  function createBatch(name, geometry, material, capacity) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    root.add(mesh);
    const particles = Array.from({ length: capacity }, () => ({
      position: new THREE.Vector3(), velocity: new THREE.Vector3()
    }));
    let nextReplacement = 0;
    function acquire() {
      if (mesh.count < capacity) {
        const particle = particles[mesh.count];
        mesh.count++;
        return particle;
      }
      const particle = particles[nextReplacement];
      nextReplacement = (nextReplacement + 1) % capacity;
      return particle;
    }
    return { mesh, particles, acquire };
  }

  function spawnBlood({ point, direction, damage = 34, headshot = false, pellets = 1 }) {
    const strength = THREE.MathUtils.clamp(Math.sqrt(Math.max(1, damage) / 34), 0.65, 1.5);
    const amount = strength * (headshot ? 1.2 : 1) * (pellets > 1 ? 0.55 : 1);
    outward.fromArray(direction).negate().normalize();
    tangent.crossVectors(Math.abs(outward.y) < 0.95 ? up : forward, outward).normalize();
    bitangent.crossVectors(outward, tangent);
    const count = Math.round(28 * amount);
    for (let i = 0; i < count; i++) {
      const drop = drops.acquire(), angle = Math.random() * Math.PI * 2;
      const spread = Math.sqrt(Math.random()) * (i < count * 0.65 ? 0.45 : 1.1);
      drop.position.fromArray(point).addScaledVector(outward, 0.045)
        .addScaledVector(tangent, (Math.random() - 0.5) * 0.035)
        .addScaledVector(bitangent, (Math.random() - 0.5) * 0.035);
      drop.velocity.copy(outward).addScaledVector(tangent, Math.cos(angle) * spread)
        .addScaledVector(bitangent, Math.sin(angle) * spread)
        .normalize().multiplyScalar((1.1 + Math.random() * 3.8) * strength);
      drop.velocity.y += 0.3 + Math.random() * 0.55;
      drop.size = (0.0035 + Math.random() ** 2 * 0.011) * Math.sqrt(strength);
      drop.drag = 0.35 + (0.016 - drop.size) * 65;
      drop.life = 0.38 + Math.random() * 0.25;
      drop.shade = 0.62 + Math.random() * 0.38;
    }
    for (let i = 0; i < Math.ceil(5 * amount); i++) {
      const puff = mist[nextPuff];
      nextPuff = (nextPuff + 1) % mist.length;
      puff.sprite.position.fromArray(point).addScaledVector(outward, 0.065)
        .addScaledVector(tangent, (Math.random() - 0.5) * 0.075)
        .addScaledVector(bitangent, (Math.random() - 0.5) * 0.075);
      puff.velocity.copy(outward).multiplyScalar((0.35 + Math.random() * 1.5) * strength)
        .addScaledVector(tangent, (Math.random() - 0.5) * 1.3)
        .addScaledVector(bitangent, (Math.random() - 0.5) * 1.3);
      puff.life = puff.maxLife = 0.2 + Math.random() * 0.26;
      puff.size = (0.12 + Math.random() * 0.14) * Math.sqrt(amount);
      puff.alpha = 0.22 + Math.random() * 0.16;
      puff.sprite.scale.setScalar(puff.size);
      puff.sprite.material.opacity = puff.alpha;
      puff.sprite.material.rotation = Math.random() * Math.PI * 2;
      puff.sprite.visible = true;
    }
  }

  function spawnSurface({ point, normal }) {
    outward.fromArray(normal);
    for (let i = 0; i < 10; i++) {
      const chip = chips.acquire();
      chip.position.fromArray(point).addScaledVector(outward, 0.025);
      chip.velocity.set(outward.x + (Math.random() - 0.5) * 0.65,
        outward.y + (Math.random() - 0.25) * 0.65, outward.z + (Math.random() - 0.5) * 0.65)
        .normalize().multiplyScalar(0.8 + Math.random() * 1.7);
      chip.pitch = Math.random() * Math.PI;
      chip.yaw = Math.random() * Math.PI;
      chip.roll = Math.random() * Math.PI;
      chip.spin = 5 + Math.random() * 12;
      chip.life = 0.45;
    }
  }

  function moveDrop(drop, delta, index) {
    drop.velocity.multiplyScalar(Math.exp(-drop.drag * delta));
    drop.velocity.y -= 9.81 * delta;
    drop.position.addScaledVector(drop.velocity, delta);
    transform.quaternion.setFromUnitVectors(up, outward.copy(drop.velocity).normalize());
    const size = drop.size * Math.min(1, drop.life / 0.18);
    transform.scale.set(size, size * (1 + Math.min(3, drop.velocity.length() * 0.45)), size);
    drops.mesh.setColorAt(index, tint.setScalar(drop.shade));
  }

  function moveChip(chip, delta) {
    chip.velocity.y -= 3.2 * delta;
    chip.position.addScaledVector(chip.velocity, delta);
    chip.pitch += chip.spin * delta;
    chip.roll += chip.spin * 0.7 * delta;
    transform.rotation.set(chip.pitch, chip.yaw, chip.roll);
    transform.scale.setScalar(0.026 * Math.min(1, chip.life / 0.18));
  }

  function updateBatch({ mesh, particles }, delta, move) {
    if (!mesh.count) return;
    // Keep live instances contiguous and upload their transforms once per frame.
    for (let i = 0; i < mesh.count;) {
      const particle = particles[i];
      particle.life -= delta;
      if (particle.life <= 0) {
        mesh.count--;
        particles[i] = particles[mesh.count];
        particles[mesh.count] = particle;
        continue;
      }
      move(particle, delta, i);
      transform.position.copy(particle.position);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      i++;
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function update(delta) {
    updateBatch(drops, delta, moveDrop);
    updateBatch(chips, delta, moveChip);
    for (const puff of mist) {
      if (!puff.sprite.visible) continue;
      puff.life -= delta;
      if (puff.life <= 0) { puff.sprite.visible = false; continue; }
      const age = 1 - puff.life / puff.maxLife;
      puff.velocity.multiplyScalar(Math.exp(-5 * delta));
      puff.sprite.position.addScaledVector(puff.velocity, delta);
      puff.sprite.position.y -= 0.12 * delta;
      puff.sprite.material.rotation += 0.25 * delta / puff.maxLife;
      puff.sprite.scale.setScalar(puff.size * (1 + age * 2.4));
      puff.sprite.material.opacity = puff.alpha * (1 - age) ** 1.6;
    }
  }

  function clear() {
    drops.mesh.count = chips.mesh.count = 0;
    drops.mesh.visible = chips.mesh.visible = false;
    for (const puff of mist) puff.sprite.visible = false;
  }

  function dispose() {
    root.removeFromParent();
    for (const { mesh } of [drops, chips]) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const puff of mist) puff.sprite.material.dispose();
    mistTexture.dispose();
  }

  function showImpact(impact) {
    if (impact.type === "blood") spawnBlood(impact);
    else if (impact.type === "surface") spawnSurface(impact);
  }

  return { showImpact, update, clear, dispose };
}
