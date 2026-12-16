// The world is rendered once. Keep the bloom passes small and combine FXAA,
// highlight roll-off and grading in the one full-resolution output pass.
const vertexShader = `
  varying vec2 uvScreen;
  void main() {
    uvScreen = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const highlights = `
  uniform sampler2D image;
  uniform vec2 pixel;
  varying vec2 uvScreen;

  vec3 bright(vec2 offset) {
    vec3 c = texture2D(image, uvScreen + offset).rgb;
    float peak = max(max(c.r, c.g), c.b);
    float level = mix(dot(c, vec3(0.2126, 0.7152, 0.0722)), peak, 0.5);
    // A soft threshold avoids flicker. Limit the energy of very bright flashes.
    return c * (smoothstep(0.78, BLOOM_WHITE, level) / max(1.0, peak));
  }
  void main() {
    // Four bilinear taps cover a 4 x 4 area without skipping thin fixtures.
    vec2 d = vec2(pixel.x, -pixel.y);
    gl_FragColor = vec4(0.25 * (bright(pixel) + bright(-pixel) + bright(d) + bright(-d)), 1.0);
  }`;

const blur = `
  uniform sampler2D image;
  uniform vec2 stepUV;
  varying vec2 uvScreen;

  vec3 pair(float offset) {
    vec2 d = offset * stepUV;
    return texture2D(image, uvScreen + d).rgb + texture2D(image, uvScreen - d).rgb;
  }
  void main() {
    vec3 c = texture2D(image, uvScreen).rgb * 0.227027;
    gl_FragColor = vec4(c + pair(1.384615) * 0.316216 + pair(3.230769) * 0.070270, 1.0);
  }`;

const finish = `
  uniform sampler2D image;
  uniform sampler2D bloom;
  uniform vec2 pixel;
  varying vec2 uvScreen;

  // Detect and soften edges in approximate perceptual brightness.
  float luma(vec3 c) { return sqrt(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0)); }
  float sampleLuma(vec2 uv) { return luma(texture2D(image, uv).rgb); }

  vec3 fxaa(vec2 uv) {
    vec3 center = texture2D(image, uv).rgb;
    vec2 x = vec2(pixel.x, 0.0), y = vec2(0.0, pixel.y);
    float m = luma(center);
    float n = sampleLuma(uv+y), s = sampleLuma(uv-y);
    float e = sampleLuma(uv+x), w = sampleLuma(uv-x);
    float hi = max(m, max(max(n, s), max(e, w)));
    float lo = min(m, min(min(n, s), min(e, w)));
    float span = hi - lo;
    if (span < max(0.045, hi * 0.135)) return center;

    float nw = sampleLuma(uv-x+y), ne = sampleLuma(uv+x+y);
    float sw = sampleLuma(uv-x-y), se = sampleLuma(uv+x-y);
    float horizontal = abs(nw+sw-2.0*w) + 2.0*abs(n+s-2.0*m) + abs(ne+se-2.0*e);
    float vertical = abs(nw+ne-2.0*n) + 2.0*abs(w+e-2.0*m) + abs(sw+se-2.0*s);
    bool isHorizontal = horizontal >= vertical;
    vec2 along = isHorizontal ? x : y;
    vec2 across = isHorizontal ? y : x;
    float a = isHorizontal ? n : e, b = isHorizontal ? s : w;
    if (abs(b-m) > abs(a-m)) { a = b; across = -across; }

    // Follow the edge in both directions, with a bounded search on long edges.
    vec2 mid = uv + 0.5 * across;
    // The texture sampler interpolates the two sides in linear light.
    float edge = sqrt(0.5 * (m*m + a*a)), threshold = 0.25 * abs(a-m);
    vec2 dist = vec2(1.0), delta = vec2(0.0);
    for (int i = 0; i < 4; ++i) {
      float stride = 1.5 + float(i);
      if (abs(delta.x) < threshold) delta.x = sampleLuma(mid - dist.x*along) - edge;
      if (abs(delta.y) < threshold) delta.y = sampleLuma(mid + dist.y*along) - edge;
      if (abs(delta.x) < threshold) dist.x += stride;
      if (abs(delta.y) < threshold) dist.y += stride;
      if (min(abs(delta.x), abs(delta.y)) >= threshold) break;
    }
    float endDelta = dist.x < dist.y ? delta.x : delta.y;
    float shift = (m-edge)*endDelta < 0.0 ? 0.5 - min(dist.x, dist.y)/(dist.x+dist.y) : 0.0;
    float average = (2.0*(n+s+e+w) + nw+ne+sw+se) / 12.0;
    float subpixel = smoothstep(0.0, span, abs(average - m));
    float weight = max(shift, 0.52 * subpixel * subpixel);
    vec3 neighbor = texture2D(image, uv + across).rgb;
    vec3 blend = mix(sqrt(max(center, 0.0)), sqrt(max(neighbor, 0.0)), weight);
    return blend * blend;
  }

  void main() {
    vec3 c = fxaa(uvScreen) + texture2D(bloom, uvScreen).rgb * 0.16;
    // Compress only the brightest part of the range. Keep midtones consistent
    // between the shaded rooms and the outdoor maps, without adapting exposure.
    vec3 over = max(c - 0.72, 0.0);
    c = min(c, 0.72) + 0.28 * (1.0 - exp(-over / 0.28));
    c = linearToOutputTexel(vec4(c, 1.0)).rgb;
    float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 tint = mix(vec3(-0.013, 0.003, 0.026), vec3(0.016, 0.004, -0.010), smoothstep(0.20, 0.80, light));
    c = mix(vec3(light), c, 1.035) + tint * (4.0 * light * (1.0 - light));
    c += 0.40 * c * (1.0 - c) * (c - 0.47);
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createPostProcessing(THREE, renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const frame = new THREE.WebGLRenderTarget(1, 1, hdr
    ? { type: THREE.HalfFloatType } : { colorSpace: THREE.SRGBColorSpace });
  const glow = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const scratch = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const pixel = { value: new THREE.Vector2(1, 1) }, image = { value: frame.texture };
  const stepUV = { value: new THREE.Vector2() };
  const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false
  });
  const extract = pass(highlights, { image, pixel }, { BLOOM_WHITE: hdr ? 1.31 : 1.09 });
  const soften = pass(blur, { image: { value: glow.texture }, stepUV });
  const output = pass(finish, { image, pixel, bloom: { value: glow.texture } });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const triangle = new THREE.Mesh(geometry, extract);
  triangle.frustumCulled = false;
  const camera = new THREE.Camera();

  function draw(target, material) {
    renderer.setRenderTarget(target);
    triangle.material = material;
    renderer.render(triangle, camera);
  }

  function render(scene, view) {
    const { width, height } = renderer.domElement;
    if (!width || !height) return;
    if (frame.width !== width || frame.height !== height) {
      frame.setSize(width, height);
      glow.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
      scratch.setSize(glow.width, glow.height);
      pixel.value.set(1 / width, 1 / height);
    }
    renderer.setRenderTarget(frame);
    renderer.render(scene, view);
    draw(glow, extract);
    soften.uniforms.image.value = glow.texture;
    stepUV.value.set(1 / glow.width, 0);
    draw(scratch, soften);
    soften.uniforms.image.value = scratch.texture;
    stepUV.value.set(0, 1 / glow.height);
    draw(glow, soften);
    draw(null, output);
  }

  return { render, dispose() {
    for (const resource of [frame, glow, scratch, geometry, extract, soften, output]) resource.dispose();
  } };
}
