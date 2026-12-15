const DURATION = .07;
const STRIDE = 8; // Start XYZ, end XYZ, normalized age and brightness.

export function createBulletTracers({ THREE, scene, renderer }) {
  const pending = [], start = new THREE.Vector3(), resolution = new THREE.Vector2();
  function geometryFor(capacity) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([0,-1,0, 1,-1,0, 0,1,0, 1,1,0], 3));
    geometry.setIndex([0,1,2, 2,1,3]);
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * STRIDE), STRIDE);
    data.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("tracerStart", new THREE.InterleavedBufferAttribute(data, 3, 0));
    geometry.setAttribute("tracerEnd", new THREE.InterleavedBufferAttribute(data, 3, 3));
    geometry.setAttribute("ageAndBrightness", new THREE.InterleavedBufferAttribute(data, 2, 6));
    geometry.instanceCount = 0;
    return geometry;
  }

  const material = new THREE.ShaderMaterial({
    uniforms: { resolution: { value: resolution } },
    transparent: true, premultipliedAlpha: true, depthTest: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec3 tracerStart, tracerEnd;
      attribute vec2 ageAndBrightness;
      uniform vec2 resolution;
      varying vec3 streak;
      varying vec2 style;

      // Fraction along a projected segment where it leaves the viewport.
      float exitAt(vec2 p, vec2 d) {
        vec2 edge = (1.0 - sign(d) * p) / max(abs(d), vec2(1e-7));
        return min(1.0, min(edge.x, edge.y));
      }
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vec4 a = projectionMatrix * viewMatrix * vec4(tracerStart, 1.0);
        vec4 b = projectionMatrix * viewMatrix * vec4(tracerEnd, 1.0);
        // Clip before dividing by w so shots crossing the camera cannot flip.
        float da = a.z + a.w, db = b.z + b.w;
        if (da < 0.0 && db < 0.0) return;
        if (da < 0.0) a = mix(a, b, da / (da - db));
        else if (db < 0.0) b = mix(b, a, db / (db - da));

        vec3 from = a.xyz / a.w, to = b.xyz / b.w, delta = to - from;
        float first = 1.0 - exitAt(to.xy, -delta.xy), last = exitAt(from.xy, delta.xy);
        vec2 axis = delta.xy * resolution * 0.5;
        float pixels = length(axis), visible = pixels * (last - first);
        if (visible < 0.01) return;

        // Retain projected depth, but size the glow and retract the tail in pixels.
        float span = min(visible, 260.0) * (1.0 - 0.94 * ageAndBrightness.x);
        float back = (1.0 - position.x) * span, side = position.y * 6.0;
        vec2 normal = vec2(-axis.y, axis.x) / pixels;
        vec3 p = from + delta * (last - back / pixels);
        p.xy += normal * side * 2.0 / resolution;
        gl_Position = vec4(p, 1.0);
        streak = vec3(position.x, side, back);
        style = ageAndBrightness;
      }`,
    fragmentShader: `
      varying vec3 streak;
      varying vec2 style;
      void main() {
        float age = style.x, d = abs(streak.y);
        float ramp = smoothstep(0.0, 0.92, streak.x);
        float fade = style.y * (1.0 - age) * (1.0 + 0.2 * age);
        float profile = (0.05 + 0.95 * ramp) * smoothstep(0.0, 0.25, streak.x);
        float radius = (0.25 + 0.72 * ramp) * (1.0 - 0.38 * age);
        float core = (1.0 - smoothstep(radius - 0.52, radius + 0.52, d)) * profile;
        float glow = exp(-0.22 * d * d);
        float tip = glow * (1.0 - smoothstep(0.0, 0.85, streak.z));
        vec3 color = mix(vec3(1.0, 0.54, 0.14), vec3(1.0, 0.94, 0.73), ramp);
        vec3 light = color * core * 0.94 + vec3(1.0, 0.46, 0.075) * glow * profile * 0.48;
        gl_FragColor = fade * vec4(light + vec3(0.5, 0.4, 0.26) * tip, core * 0.77 + glow * profile * 0.12);
      }`
  });
  const mesh = new THREE.Mesh(geometryFor(64), material);
  mesh.name = "Bullet tracers";
  mesh.visible = mesh.frustumCulled = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  function update(delta, actors) {
    let count = mesh.geometry.instanceCount;
    if (!count && !pending.length) return;
    let data = mesh.geometry.attributes.tracerStart.data;
    // Compact expired instances in place before adding this frame's shots.
    for (let i = count - 1; i >= 0; i--) {
      const offset = i * STRIDE;
      data.array[offset + 6] += delta / DURATION;
      if (data.array[offset + 6] >= 1) {
        count--;
        if (i !== count) data.array.copyWithin(offset, count * STRIDE, (count + 1) * STRIDE);
      }
    }
    for (const shot of pending) {
      const ends = shot.tracerEnds;
      if (count + ends.length > data.count) {
        const old = mesh.geometry;
        mesh.geometry = geometryFor(Math.max(data.count * 2, count + ends.length));
        mesh.geometry.attributes.tracerStart.data.array.set(data.array);
        data = mesh.geometry.attributes.tracerStart.data;
        old.dispose();
      }
      // Sample the animated muzzle just once, then leave the streak in world space.
      start.fromArray(shot.origin);
      actors.getMuzzlePosition(shot, start);
      const brightness = 1 / Math.sqrt(ends.length);
      for (const end of ends) {
        const offset = count++ * STRIDE;
        start.toArray(data.array, offset);
        data.array.set(end, offset + 3);
        data.array[offset + 6] = 0;
        data.array[offset + 7] = brightness;
      }
    }
    pending.length = 0;
    mesh.geometry.instanceCount = count;
    mesh.visible = count > 0;
    if (!count) return;
    renderer.getDrawingBufferSize(resolution);
    data.clearUpdateRanges(); data.addUpdateRange(0, count * STRIDE);
    data.needsUpdate = true;
  }

  function clear() {
    pending.length = mesh.geometry.instanceCount = 0;
    mesh.visible = false;
  }
  return {
    showShot(shot) { if (shot.tracerEnds.length) pending.push(shot); },
    update, clear,
    dispose() {
      clear(); mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose();
    }
  };
}
