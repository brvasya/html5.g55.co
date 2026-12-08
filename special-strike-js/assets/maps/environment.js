// The ground-level maps span 96 m. Project opaque scenery onto a plane
// perpendicular to the vertical axis, sheared along the map's sun direction.
// The margin keeps the outer lanes in bounds even on elevated surfaces.
const SUN_SPAN = 128, SUN_SIZE = 1536, HEIGHT_UNITS = 512;
const ROOM_SPAN = 100, ROOM_SIZE = 400;
const AO_SPAN = 96, AO_SIZE = 1024;

function bakeSun(THREE, root, sun) {
  const depth = new Uint16Array(SUN_SIZE * SUN_SIZE);
  const scale = SUN_SIZE / SUN_SPAN, center = (SUN_SIZE - 1) / 2;
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), p = new THREE.Vector3();
  let vertices = new Float32Array(0);

  function triangle(a, b, c) {
    const ay = vertices[a+1], by = vertices[b+1], cy = vertices[c+1];
    if (Math.max(ay, by, cy) < 0.05) return;
    const ax = vertices[a], az = vertices[a+2], bx = vertices[b], bz = vertices[b+2];
    const cx = vertices[c], cz = vertices[c+2];
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx)));
    const right = Math.min(SUN_SIZE-1, Math.floor(Math.max(ax, bx, cx)));
    const top = Math.max(0, Math.ceil(Math.min(az, bz, cz)));
    const bottom = Math.min(SUN_SIZE-1, Math.floor(Math.max(az, bz, cz)));
    if (left > right || top > bottom) return;
    const det = (bx-ax)*(cz-az) - (bz-az)*(cx-ax);
    if (Math.abs(det) < 1e-6) return;
    const ux = (cz-az)/det, uz = (ax-cx)/det, vx = (az-bz)/det, vz = (bx-ax)/det;
    for (let z = top; z <= bottom; z++) {
      let u = (left-ax)*ux + (z-az)*uz, v = (left-ax)*vx + (z-az)*vz;
      for (let x = left, i = z*SUN_SIZE+left; x <= right; x++, i++, u += ux, v += vx) {
        if (u < -1e-6 || v < -1e-6 || u+v > 1.000001) continue;
        const h = Math.round((ay + u*(by-ay) + v*(cy-ay)) * HEIGHT_UNITS);
        if (h > depth[i]) depth[i] = Math.min(65535, h);
      }
    }
  }

  root.traverseVisible(mesh => {
    if (!mesh.isMesh || !mesh.material.visible || !mesh.material.isMeshStandardMaterial ||
        mesh.material.transparent || mesh.material.alphaTest > 0) return;
    const { attributes: { position }, index } = mesh.geometry;
    if (vertices.length < position.count*3) vertices = new Float32Array(position.count*3);
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    for (let j = 0; j < count; j++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(j, instance);
        matrix.multiplyMatrices(mesh.matrixWorld, instance);
      } else matrix.copy(mesh.matrixWorld);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(matrix);
        vertices[i*3] = (p.x - p.y*sun.x)*scale + center;
        vertices[i*3+1] = p.y;
        vertices[i*3+2] = (p.z - p.y*sun.z)*scale + center;
      }
      if (index) {
        const ids = index.array;
        for (let i = 0; i < ids.length; i += 3) triangle(ids[i]*3, ids[i+1]*3, ids[i+2]*3);
      } else {
        for (let i = 0; i < position.count*3; i += 9) triangle(i, i+3, i+6);
      }
    }
  });
  const map = new THREE.DataTexture(depth, SUN_SIZE, SUN_SIZE, THREE.RedIntegerFormat, THREE.UnsignedShortType);
  map.name = "Baked sunlight heights";
  map.needsUpdate = true;
  return map;
}

// Bake ground contact from individual collision footprints. Render batches
// can span entire rooms, including open doors and the ground between props.
function bakeGroundAO(THREE, colliders) {
  const pixels = new Uint8Array(AO_SIZE * AO_SIZE);
  const bounds = new THREE.Box3(), scale = AO_SIZE / AO_SPAN;
  // Keep the outer texels clear so clamping cannot smear shadows onto distant scenery.
  const start = v => Math.max(1, Math.floor(v * scale + AO_SIZE / 2));
  const end = v => Math.min(AO_SIZE - 2, Math.ceil(v * scale + AO_SIZE / 2));
  for (const collider of colliders) {
    const { min, max } = bounds.setFromObject(collider);
    // Ignore ground slabs and overhead geometry such as roofs and lintels.
    if (max.y <= 0.1 || min.y >= 1.96) continue;
    const reach = 0.47 + 0.39 * Math.min(max.y, 3);
    const x0 = start(min.x - reach), x1 = end(max.x + reach);
    const z0 = start(min.z - reach), z1 = end(max.z + reach);
    for (let j = z0; j <= z1; j++) {
      const z = (j + 0.5) / scale - AO_SPAN / 2;
      const dz = Math.max(0, min.z - z, z - max.z);
      for (let i = x0; i <= x1; i++) {
        const x = (i + 0.5) / scale - AO_SPAN / 2;
        const dx = Math.max(0, min.x - x, x - max.x);
        const shade = Math.max(0, 1 - Math.sqrt(dx*dx + dz*dz) / reach);
        const k = j * AO_SIZE + i;
        // Overlapping pieces of one object must not pile up extra darkness.
        pixels[k] = Math.max(pixels[k], Math.round(252 * shade * shade));
      }
    }
  }
  const map = new THREE.DataTexture(pixels, AO_SIZE, AO_SIZE, THREE.RedFormat);
  map.name = "Baked ground occlusion";
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// RGB stores a multiplier for the outdoor hemisphere, alpha the ceiling height.
// Bake smooth edges and fixture pools once, keeping fragment cost independent
// of the number of rooms. More specific rooms may overlay larger ones.
function bakeRooms(THREE, lighting, rooms) {
  const pixels = new Uint8Array(ROOM_SIZE * ROOM_SIZE * 4);
  const outside = new THREE.Color(lighting.hemisphereSky).lerp(new THREE.Color(lighting.hemisphereGround), 0.5)
    .multiplyScalar(lighting.hemisphereIntensity);
  const scale = ROOM_SIZE / ROOM_SPAN;
  for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i+1] = pixels[i+2] = 64;
  for (const { bounds, color, intensity, feather = 0.85, lamps = [], radius = 4, glow = 0.28 } of rooms) {
    const [x, z, width, depth, ceiling] = bounds;
    const target = new THREE.Color(color).multiplyScalar(intensity);
    const gain = [target.r/outside.r, target.g/outside.g, target.b/outside.b];
    const rx = width/2, rz = depth/2;
    const start = v => Math.max(0, Math.floor((v-feather)*scale + ROOM_SIZE/2));
    const end = v => Math.min(ROOM_SIZE, Math.ceil((v+feather)*scale + ROOM_SIZE/2));
    const x0 = start(x-rx), x1 = end(x+rx), z0 = start(z-rz), z1 = end(z+rz);
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
      const px = (i+0.5)/scale - ROOM_SPAN/2, pz = (j+0.5)/scale - ROOM_SPAN/2;
      const edge = Math.min(rx - Math.abs(px-x), rz - Math.abs(pz-z));
      const mix = THREE.MathUtils.smoothstep(edge, -feather, feather);
      if (!mix) continue;
      let pool = 0;
      for (const [lx, lz] of lamps) {
        const d2 = (px-lx)**2 + (pz-lz)**2;
        pool = Math.max(pool, Math.max(0, 1 - d2/(radius*radius))**2);
      }
      const k = (j*ROOM_SIZE + i)*4;
      for (let c = 0; c < 3; c++) {
        const level = 64 * gain[c] * (1 + glow*pool);
        pixels[k+c] = Math.min(255, Math.round(THREE.MathUtils.lerp(pixels[k+c], level, mix)));
      }
      pixels[k+3] = Math.max(pixels[k+3], Math.round(ceiling*10));
    }
  }
  const map = new THREE.DataTexture(pixels, ROOM_SIZE, ROOM_SIZE);
  map.name = "Indoor fill and ceiling height";
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// One shader for instanced scenery, animated characters and first-person
// meshes. The inverse camera rotation recovers each fragment after skinning.
function lightingShader(heights, rooms, sun) {
  const uniforms = { sunHeights: { value: heights }, roomFill: { value: rooms }, sunSlope: { value: sun } };
  return function modelShader(shader) {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_pars_begin>", `
        #include <lights_pars_begin>
        uniform highp usampler2D sunHeights;
        uniform sampler2D roomFill;
        uniform vec3 sunSlope;
        #ifdef MAP_GROUND_AO
          uniform sampler2D groundAO;
        #endif
        float sunVisibility(vec3 p) {
          vec2 uv = (p.xz - p.y*sunSlope.xz) / ${SUN_SPAN}.0 + 0.5;
          ivec2 size = textureSize(sunHeights, 0);
          vec2 q = uv * vec2(size) - 0.5;
          ivec2 k = ivec2(floor(q));
          if (any(lessThan(k, ivec2(0))) || any(greaterThanEqual(k+1, size))) return 1.0;
          vec4 h = vec4(texelFetch(sunHeights,k,0).r, texelFetch(sunHeights,k+ivec2(1,0),0).r,
                        texelFetch(sunHeights,k+ivec2(0,1),0).r, texelFetch(sunHeights,k+ivec2(1,1),0).r);
          vec4 visible = step(h, vec4((p.y+0.045)*${HEIGHT_UNITS}.0));
          vec2 f = fract(q);
          return mix(mix(visible.x,visible.y,f.x),mix(visible.z,visible.w,f.x),f.y);
        }
        #if NUM_DIR_LIGHTS > 0
          void mapSun(DirectionalLight source, out IncidentLight result, float visibility) {
            getDirectionalLightInfo(source, result);
            result.color *= visibility;
          }
        #endif`)
      .replace("#include <lights_fragment_begin>", `
        vec3 mapPoint = cameraPosition - (vec4(vViewPosition,0.0)*viewMatrix).xyz;
        vec3 mapNormal = inverseTransformDirection(normal, viewMatrix);
        float contactLight = 1.0;
        #ifdef MAP_GROUND_AO
          if (mapPoint.y < 1.38) {
            float shade = textureLod(groundAO, mapPoint.xz / ${AO_SPAN}.0 + 0.5, 0.0).r;
            float fade = 1.0 - smoothstep(0.0, 1.38, mapPoint.y);
            // Convert the original display-space falloff to linear light.
            contactLight = pow(1.0 - shade * fade * (0.25 + 0.24 * max(mapNormal.y, 0.0)), 2.2);
          }
        #endif
        float visibility = contactLight * sunVisibility(mapPoint + 0.09*mapNormal);
        #define getDirectionalLightInfo(L,I) mapSun(L,I,visibility)
        #include <lights_fragment_begin>
        #undef getDirectionalLightInfo
        vec4 room = texture(roomFill, mapPoint.xz / ${ROOM_SPAN}.0 + 0.5);
        float ceiling = room.a * 25.5;
        float indoor = 1.0 - smoothstep(ceiling-0.35,ceiling+0.15,mapPoint.y);
        irradiance *= contactLight * mix(vec3(1.0),room.rgb*(255.0/64.0),indoor);`);
  };
}

// A periodic noise tile gives the cloud layers continuous detail around all
// six faces. Sample it with mipmaps so fine wisps fade near the horizon.
function cloudTexture(THREE, seed) {
  const size = 256, data = new Float32Array(size*size);
  const blend = (a, b, t) => a + (b-a)*t;
  const smooth = x => x*x*(3-2*x);
  let weight = 0.5;
  for (let n = 4; n <= 128; n *= 2) {
    const grid = new Float32Array(n*n);
    for (let i = 0; i < grid.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid[i] = seed / 4294967296;
    }
    for (let y = 0; y < size; y++) {
      const v = y*n/size, j = Math.floor(v), a = j*n, b = ((j+1)%n)*n, fy = smooth(v-j);
      for (let x = 0; x < size; x++) {
        const u = x*n/size, i = Math.floor(u), k = (i+1)%n, fx = smooth(u-i);
        data[y*size+x] += weight * blend(blend(grid[a+i],grid[a+k],fx), blend(grid[b+i],grid[b+k],fx), fy);
      }
    }
    weight *= 0.5;
  }
  const map = new THREE.DataTexture(Uint8Array.from(data, x => Math.round(x*255)), size, size, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function createSkybox(THREE, scene, { sky, lighting, seed }) {
  scene.background = new THREE.Color(sky.fogColor);
  scene.fog = new THREE.Fog(sky.fogColor, sky.fogNear, sky.fogFar);
  const clouds = cloudTexture(THREE, seed);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      clouds: { value: clouds }, zenith: { value: new THREE.Color(sky.top) },
      middle: { value: new THREE.Color(sky.mid) }, horizon: { value: new THREE.Color(sky.horizon) },
      haze: { value: scene.fog.color }, sunColor: { value: new THREE.Color(lighting.sunColor) },
      sunDir: { value: new THREE.Vector3(...lighting.sunPosition).normalize() },
      weather: { value: new THREE.Vector4(sky.cover, sky.stretch, sky.glow, sky.disc) }
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      uniform sampler2D clouds;
      uniform vec3 zenith, middle, horizon, haze, sunColor, sunDir;
      uniform vec4 weather;
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        float h = max(d.y,0.0), alignment = max(0.0,dot(d,sunDir));
        vec3 sky = mix(horizon,middle,smoothstep(-0.06,0.46,h));
        sky = mix(sky,zenith,smoothstep(0.28,1.0,h));
        vec2 uv = d.xz * vec2(0.25,0.25*weather.y)/(h+0.14);
        float base = texture2D(clouds,uv).r;
        float detail = texture2D(clouds,uv.yx*2.73+0.37).r;
        float density = 0.78*base + 0.22*detail + weather.x - 0.5;
        float cloud = smoothstep(0.43,0.63,density)*smoothstep(0.01,0.23,h);
        float edge = texture2D(clouds,uv+sunDir.xz*0.055).r;
        float silver = clamp(0.56 + (base-edge)*2.7 + 0.22*h,0.0,1.0);
        vec3 mist = mix(middle*0.76,vec3(1.0,0.995,0.97),silver);
        sky = mix(sky,mist,cloud*0.94);
        float halo = 0.30*pow(alignment,12.0)+0.65*pow(alignment,260.0);
        float disc = smoothstep(0.99976,0.99991,alignment);
        sky += sunColor*(halo*weather.z+disc*weather.w*1.8)*(1.0-0.58*cloud);
        gl_FragColor = vec4(mix(haze,sky,smoothstep(-0.12,0.065,d.y)),1.0);
        #include <colorspace_fragment>
      }`
  });
  material.clouds = clouds;
  const skybox = new THREE.Mesh(new THREE.BoxGeometry(2,2,2), material);
  skybox.name = sky.name;
  skybox.frustumCulled = false;
  skybox.renderOrder = 1000;
  scene.add(skybox);
}

export function installEnvironment(THREE, scene, root, settings, colliders = []) {
  const { lighting, rooms } = settings;
  const sun = new THREE.Vector3(...lighting.sunPosition);
  sun.divideScalar(sun.y);
  const heights = bakeSun(THREE, root, sun), fill = bakeRooms(THREE, lighting, rooms);
  const groundAO = bakeGroundAO(THREE, colliders);
  const modelShader = lightingShader(heights, fill, sun);
  const materials = new Set(), fixtures = [];
  root.traverseVisible(mesh => {
    if (mesh.isPointLight) fixtures.push(mesh);
    if (!mesh.isMesh) return;
    for (const m of [].concat(mesh.material)) if (m.visible && m.isMeshStandardMaterial) materials.add(m);
  });
  for (const material of materials) {
    // Preserve map-specific UV shaders and distinguish them in the program cache.
    const prepare = material.onBeforeCompile, key = material.customProgramCacheKey();
    // Only scenery receives contact shading. Models keep the same sun and room lighting.
    material.defines.MAP_GROUND_AO = 1;
    material.onBeforeCompile = function (shader, renderer) {
      prepare.call(this, shader, renderer);
      modelShader(shader);
      shader.uniforms.groundAO = { value: groundAO };
    };
    material.customProgramCacheKey = () => key + "/baked-sun-ground-ao-v1";
    // Map manager disposes shared texture properties once when switching maps.
    material.sunHeights = heights;
    material.roomFill = fill;
    material.groundAO = groundAO;
  }
  createSkybox(THREE, scene, settings);
  return { ...lighting, modelShader, fixtures };
}
