import { installEnvironment } from "./environment.js";

// The cooling canal runs north/south. Two independent crossings join the
// turbine hall in the west to the pump house and service yard in the east.
const deck = 4.5, sides = [-1, 1], quarter = Math.PI / 2;
export const WORLD_SETTINGS = {
  seed: 51733, spawn: [-4.5, 1.75, 16.5], spawnYaw: -.25,
  sky: {
    name: "Isotope • Coastal sky", top: 0x1755a2, mid: 0x56aaef, horizon: 0xffedcf,
    fogColor: 0xc5dfeb, fogNear: 25, fogFar: 112,
    cover: .52, stretch: 1.08, glow: .61, disc: .94
  },
  lighting: {
    hemisphereSky: 0xd3ebff, hemisphereGround: 0xdad2c5, hemisphereIntensity: 2.06,
    sunColor: 0xfff0d4, sunIntensity: 3.04, sunPosition: [27, 49, 31]
  },
  rooms: [
    { bounds: [-17, 0, 18, 32, 11], color: 0xe1efff, intensity: 1.31, feather: 1.25,
      lamps: [-12.5, -4, 4, 12.5].flatMap(z => [[-22, z], [-12, z]]), radius: 5.6, glow: .84 },
    { bounds: [22, 0, 8, 20, 8.6], color: 0xffedd3, intensity: 1.45, feather: 1.1,
      lamps: [[22, -7], [22, 0], [22, 7]], radius: 4.4, glow: .65 },
    { bounds: [13, 0, 10, 10, 4.1], color: 0xc4e6ff, intensity: 1.49,
      lamps: [[11, 0], [16, 0]], radius: 3.4, glow: .82 },
    { bounds: [0, 0, 16, 6, 4.1], color: 0xd6ecff, intensity: 1.54,
      lamps: [[-5, 0], [0, 0], [5, 0]], radius: 3.9, glow: .6 }
  ]
};

const white = 0xffffff, ivory = 0xf3f2e8, steel = 0x81969f, navy = 0x193449;
const ink = 0x142531, silver = 0xc9d6da, teal = 0x008e9e, blue = 0x17618a;
const orange = 0xfb5a21, yellow = 0xffb422, red = 0xc83527;

// Generate repeatable finishes locally. All signs share one sheet, including
// the orange three-orbit station emblem and the two colour-coded destinations.
function finishes(THREE) {
  let seed = WORLD_SETTINGS.seed;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const material = options => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .81, ...options });
  const plain = material({});
  function texture(draw, size = 256) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");
    draw(g);
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    return material({ map });
  }
  function grain(g, base, count, stretch = 1) {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < count; i++) {
      g.fillStyle = i % 2 ? "#162a3626" : "#ffffff42";
      g.fillRect(random()*256, random()*256, 1 + random()*1.8, 1 + random()*stretch);
    }
  }
  const concrete = texture(g => {
    grain(g, "#f5f3ee", 5800, 3);
    for (let y = 0; y < 256; y += 128) {
      g.fillStyle = "#adaca8"; g.fillRect(0, y, 256, 1.5); g.fillRect(0, y, 1.5, 128);
      g.fillStyle = "#ffffff"; g.fillRect(0, y + 2, 256, 1); g.fillRect(2, y, 1, 128);
      for (const x of [16, 112, 144, 240]) for (const dy of [16, 112]) {
        g.fillStyle = "#949895"; g.fillRect(x, y + dy, 3, 3);
        g.fillStyle = "#fff"; g.fillRect(x, y + dy + 3, 3, 1);
      }
    }
  });
  const pavement = texture(g => {
    grain(g, "#e4e3df", 14500);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = "#2c39450a";
      g.fillRect(random()*256, random()*256, random()*48, random()*15);
    }
    g.fillStyle = "#71777c"; g.fillRect(0, 0, 1.5, 256); g.fillRect(0, 0, 256, 1.5);
  });
  const sheet = texture(g => {
    grain(g, "#f3f4f5", 1450, 21);
    for (let x = 0; x < 256; x += 16) {
      g.fillStyle = "#a1abb4"; g.fillRect(x, 0, 2, 256);
      g.fillStyle = "#cbd3da"; g.fillRect(x+2, 0, 3, 256);
      g.fillStyle = "#fff"; g.fillRect(x+5, 0, 2, 256);
      g.fillStyle = "#78858c"; g.fillRect(x+2, 12, 2, 2); g.fillRect(x+2, 244, 2, 2);
    }
  });
  const grate = texture(g => {
    grain(g, "#475664", 1700);
    for (let i = 0; i < 256; i += 16) {
      g.fillStyle = "#98a7ad"; g.fillRect(0, i, 256, 3); g.fillRect(i, 0, 5, 256);
      g.fillStyle = "#e4eaee"; g.fillRect(i, 0, 2, 256);
    }
  });
  const caution = texture(g => {
    g.fillStyle = "#ffb514"; g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#182431";
    for (let y = 0; y < 256; y++) for (let x = -256; x < 256; x += 64) g.fillRect(x + y, y, 32, 1);
  });
  const water = texture(g => {
    // Periodic ripples meet at the tile boundaries. Write one image instead
    // of issuing a separate canvas paint command for each sample.
    const pixels = g.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const u = x*Math.PI/128, v = y*Math.PI/128;
      const a = Math.sin(7*u + 3*Math.sin(5*v)) + Math.sin(13*v + 2*Math.sin(4*u + v));
      const b = Math.sin(4*u + 9*v + 1.6*Math.sin(7*v)) + Math.cos(3*u - 18*v);
      const glint = Math.max(0, 1 - Math.abs(a + .65*b)*4.3), i = (y*256+x)*4;
      pixels.data[i] = 29 - 7*b + glint*74;
      pixels.data[i+1] = 154 - 13*b + glint*52;
      pixels.data[i+2] = 177 - 10*b + glint*40;
      pixels.data[i+3] = 255;
    }
    g.putImageData(pixels, 0, 0);
  });
  const signs = texture(g => {
    const entries = [
      ["ISOTOPE", "#152f48"], ["01   TURBINE HALL", "#c94819"], ["02   PUMP HOUSE", "#006e85"],
      ["COOLING CANAL", "#152f48"], ["↑   SKYBRIDGE", "#152f48"], ["03   DISPATCH", "#33495a"],
      ["T - 01", "#173747"], ["T - 02", "#173747"], ["SERVICE", "#ad3b1e"], ["INTAKE", "#035771"],
      ["01", "#d94a19"], ["02", "#007c91"], ["LIFT  •  20 T", "#29343d"], ["HIGH VOLTAGE", "#9d3416"]
    ];
    g.textAlign = "center"; g.textBaseline = "middle";
    entries.forEach(([label, bg], i) => {
      const x = i%2*512, y = Math.floor(i/2)*128, number = label.length === 2;
      g.fillStyle = bg; g.fillRect(x, y, 512, 128);
      g.fillStyle = i === 0 ? "#ff6b26" : "#fff";
      if (!number) g.fillRect(x+8, y+10, 6, 108);
      if (!i) {
        g.strokeStyle = "#ff702f"; g.lineWidth = 6;
        for (let j = 0; j < 3; j++) {
          g.beginPath(); g.ellipse(88, 64, 52, 19, j*Math.PI/3, 0, Math.PI*2); g.stroke();
        }
        g.beginPath(); g.arc(88, 64, 9, 0, 2*Math.PI); g.fill();
      }
      g.font = "900 " + (number ? 120 : i ? 81 : 87) + "px Arial, sans-serif";
      g.fillStyle = "#fff";
      g.fillText(label, x + (i ? 256 : 323), y + 69, i ? 453 : 330);
    });
  }, 1024);
  return {
    plain, concrete, pavement, sheet, grate, caution, water, signs,
    glass: material({ transparent: true, opacity: .36, depthWrite: false, side: THREE.DoubleSide, roughness: .19 }),
    lamp: material({ emissive: 0xdaf8ff, emissiveIntensity: 1.18 })
  };
}

export function createWorld({ THREE, scene }) {
  const map = new THREE.Group();
  map.name = "Isotope • Generating Station";
  const spawn = new THREE.Vector3(...WORLD_SETTINGS.spawn);
  const colliders = [], floorObjects = [], stairs = [];
  const mat = finishes(THREE);
  const clad = color => [color, mat.sheet, 4];
  const concrete = [0xced1cb, mat.concrete, 4], asphalt = [0x89939c, mat.pavement, 4];
  const floor = [0xb4c0c2, mat.pavement, 3], grate = [0xc3d4df, mat.grate, 1.65];
  const hazard = [white, mat.caution, 2.2], glass = [0x4bd8f6, mat.glass], light = [white, mat.lamp];
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const cube = new THREE.BoxGeometry(), panel = new THREE.PlaneGeometry();
  const cylinders = new Map(), batches = new Map();
  const tint = new THREE.Color(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3(), up = new THREE.Vector3(0, 1, 0);
  const rotation = new THREE.Quaternion(), scale = new THREE.Vector3();

  // Merge static scenery by finish. Only the invisible collision meshes keep
  // individual object transforms. Repeated surfaces use world-space metres.
  function draw(shape, transform, finish, signIndex) {
    const [color, material, span] = typeof finish === "number" ? [finish, mat.plain] : finish;
    if (!batches.has(material)) batches.set(material, { xyz: [], normals: [], rgb: [], uv: [], indices: [] });
    const batch = batches.get(material), offset = batch.xyz.length / 3;
    const { position, normal, uv } = shape.attributes;
    tint.setHex(color);
    normalMatrix.getNormalMatrix(transform);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(transform);
      n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      batch.xyz.push(p.x, p.y, p.z); batch.normals.push(n.x, n.y, n.z);
      batch.rgb.push(Math.round(tint.r*65535), Math.round(tint.g*65535), Math.round(tint.b*65535));
      if (signIndex !== undefined) {
        // Square number boards use the centre of the wide sign cell.
        const inset = signIndex === 10 || signIndex === 11 ? 169 : 3;
        const u = (signIndex % 2 * 512 + inset + uv.getX(i)*(512-2*inset)) / 1024;
        const v = 1 - (Math.floor(signIndex/2)*128 + 3 + (1 - uv.getY(i))*122) / 1024;
        batch.uv.push(u, v);
      } else if (span) {
        const horizontal = Math.abs(n.y) > .65;
        batch.uv.push((!horizontal && Math.abs(n.x) > Math.abs(n.z) ? p.z : p.x) / span,
          (horizontal ? -p.z : p.y) / span);
      }
    }
    for (const index of shape.index.array) batch.indices.push(offset + index);
  }
  function flush() {
    for (const [material, b] of batches) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(b.xyz, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(b.normals, 3));
      geometry.setAttribute("color", new THREE.Uint16BufferAttribute(b.rgb, 3, true));
      if (b.uv.length) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geometry.setIndex(b.indices);
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = "Isotope " + Object.keys(mat).find(key => mat[key] === material);
      map.add(mesh);
    }
    batches.clear();
  }
  function collision(shape, transform, name) {
    const mesh = new THREE.Mesh(shape, hidden);
    mesh.name = name;
    transform.decompose(mesh.position, mesh.quaternion, mesh.scale);
    map.add(mesh); colliders.push(mesh);
    return mesh;
  }
  function box(x, y, z, w, h, d, finish, name) {
    matrix.makeScale(w, h, d).setPosition(x, y, z);
    draw(cube, matrix, finish);
    if (name) return collision(cube, matrix, name);
  }
  // For pieces sharing one footprint, preserve openings in the collision
  // mesh without creating a separate physics body for every trim or post.
  function assembly(name, parts) {
    const xyz = [], indices = [];
    for (const [x, y, z, w, h, d, finish] of parts) {
      matrix.makeScale(w, h, d).setPosition(x, y, z);
      draw(cube, matrix, finish);
      const offset = xyz.length/3;
      for (let i = 0; i < cube.attributes.position.count; i++) {
        p.fromBufferAttribute(cube.attributes.position, i).applyMatrix4(matrix);
        xyz.push(p.x, p.y, p.z);
      }
      for (const index of cube.index.array) indices.push(offset+index);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    shape.setIndex(indices);
    collision(shape, matrix.identity(), name);
  }
  // Travel goes from the high-Z end to the low-Z end for a positive run.
  // Both the stairs and submerged ramps have flat bottoms and sloping tops.
  function slope(x, z, width, run, bottom, start, end, finish, name) {
    // Static physics treats BoxGeometry as a solid cuboid regardless of
    // vertex edits. Use triangles so ragdolls see the same incline as players.
    const shape = new THREE.BufferGeometry().copy(cube);
    shape.scale(width, 1, Math.abs(run));
    const vertices = shape.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const top = vertices.getZ(i)*run > 0 ? start : end;
      vertices.setY(i, vertices.getY(i) > 0 ? top : bottom);
    }
    shape.computeVertexNormals();
    matrix.makeTranslation(x, 0, z);
    if (finish) draw(shape, matrix, finish);
    return collision(shape, matrix, name);
  }
  function pipe(a, b, radius, finish, segments = 10, name) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const length = axis.length();
    if (!cylinders.has(segments)) cylinders.set(segments, new THREE.CylinderGeometry(1, 1, 1, segments));
    const cylinder = cylinders.get(segments);
    const mid = new THREE.Vector3(...a).addScaledVector(axis, .5);
    matrix.compose(mid, rotation.setFromUnitVectors(up, axis.normalize()), scale.set(radius, length, radius));
    draw(cylinder, matrix, finish);
    if (name) return collision(cylinder, matrix, name);
  }
  function sign(id, x, y, z, w, h, angle = 0) {
    matrix.makeRotationY(angle).scale(scale.set(w, h, 1)).setPosition(x, y, z);
    draw(panel, matrix, [white, mat.signs], id);
  }
  function pane(x, y, z, w, h, name, roof = false) {
    matrix.makeRotationX(roof ? -quarter : 0).scale(scale.set(w, h, 1)).setPosition(x, y, z);
    draw(panel, matrix, glass);
    matrix.makeScale(w, roof ? .04 : h, roof ? h : .04).setPosition(x, y, z);
    collision(cube, matrix, name);
  }
  function fixture(x, y, z) {
    box(x, y, z, 1.98, .14, .55, navy, "Light housing");
    box(x, y-.084, z, 1.85, .032, .45, light);
  }

  function ground() {
    // Centre a separate ramp panel on each navigation cell. This keeps the
    // high end of the ramp out of the low end's standing-clearance bounds.
    function canalRamp(z, direction) {
      const edges = [0, .5, 1.5, 2.5, 3];
      for (let i = 1; i < edges.length; i++) {
        const a = edges[i-1], b = edges[i];
        floorObjects.push(slope(0, z-direction*(a+b)/2, 6, direction*(b-a),
          -.52, -.22*a/3, -.22*b/3, grate, "Canal ramp"));
      }
    }
    const slab = (x, z, w, d, y, finish, label) =>
      floorObjects.push(box(x, y-.15, z, w, .3, d, finish, label));
    for (const side of sides) {
      slab(14.5*side, 0, 23, 44, 0, asphalt, "Service road");
      slab(0, 17.75*side, 6, 8.5, 0, asphalt, "Canal exit");
      slab(0, 8*side, 6, 5, -.22, concrete, "Canal bed");
      canalRamp(13.5*side, side);
      canalRamp(2.5*side, -side);
      box(0, -.09, 7.75*side, 5.64, .03, 10.5, [white, mat.water, 4.8]);
      box(0, .011, 13.65*side, 6, .022, .14, yellow);
      for (const bank of sides) {
        const x = 2.89*bank;
        box(x, .22, 7.75*side, .22, .88, 10.5, concrete, "Canal wall");
        box(x, .46, 7.75*side, .24, .14, 10.46, hazard);
        assembly("Canal handrail", [
          [x, .69, 7.75*side, .26, .06, 10.5, navy],
          [x, .98, 7.75*side, .085, .09, 10.5, yellow],
          ...Array.from({ length: 6 }, (_, i) => [x, .83, (2.58 + 2.07*i)*side, .09, .28, .09, yellow])
        ]);
        box(3.34*bank, .007, 7.75*side, .105, .014, 10.5, ivory);
        // The broken line follows the open route around both ends of the canal.
        for (let i = 0; i < 5; i++) box((4.7+1.9*i)*bank, .009, side*17.55, 1.04, .018, .12, yellow);
      }
    }
    slab(0, 0, 6, 5, 0, grate, "Lower crossing");
    for (const side of sides) {
      box(0, .008, 2.37*side, 6, .016, .25, hazard);
      box(4.7*side, .012, 0, 3.4, .024, 4.4, floor);
      box(side*26.35, 2.9, 0, .7, 5.8, 44, concrete, "Perimeter");
      box(0, 2.9, side*22.35, 53.4, 5.8, .7, concrete, "Perimeter");
      box(0, 5.82, side*22.35, 53.6, .19, .92, navy, "Perimeter cap");
      box(side*26.35, 5.82, 0, .92, .19, 43.78, navy, "Perimeter cap");
      for (let i = -24; i <= 24; i += 6) box(i, 2.9, side*22, .35, 5.8, .28, silver, "Perimeter pier");
      for (let i = -18; i <= 18; i += 6) {
        if (Math.abs(i) > (side < 0 ? 16 : 10)) box(side*26, 2.9, i, .28, 5.8, .35, silver, "Perimeter pier");
      }
    }
  }

  // The visible treads straddle the ramp. Its top, both side walls and the
  // centreline bot waypoints use exactly the same incline in both directions.
  function stair(side) {
    const x = -14*side, at = t => side*(14-9*t);
    const path = [new THREE.Vector3(x+.5, 0, side*14.5)];
    // Begin and end the rise at the actual foot and crest. The first and
    // last half-metre to the landing cells are horizontal.
    for (let i = 0; i <= 9; i++) path.push(new THREE.Vector3(x+.5, deck*i/9, at(i/9)));
    path.push(new THREE.Vector3(x+.5, deck, side*4.5));
    stairs.push(path);
    for (let i = 0; i < 18; i++) {
      const t = (i+.5)/18, y = deck*t;
      box(x, y/2, at(t), 3.66, y, .5, i%2 ? steel : 0x94a4aa);
      box(x, y-.026, at(t)+side*.216, 3.65, .062, .079, yellow);
    }
    slope(x, at(.5), 3.66, 9*side, -.02, 0, deck, null, "Stair flight");
    // Close the small last riser on the underside of the landing.
    box(x, (deck-.4)/2, 4.99*side, 3.66, deck-.4, .02, navy, "Stair back");
    for (const edge of sides) {
      const dx = 1.91*edge;
      slope(x+dx, at(.5), .18, 9*side, -.02, .86, deck+.86, clad(blue), "Stair wall");
      const point = (t, h) => [x+dx, deck*t+h, at(t)];
      pipe(point(0, .93), point(1, .93), .088, yellow, 8, "Stair rail");
      pipe(point(0, .64), point(1, .64), .105, navy, 6);
    }
  }

  function cabinet(x, y, z, w, h, d, color = teal) {
    box(x, y+(h-.1)/2, z, w, h-.1, d, clad(color), "Switchgear");
    for (const side of sides) {
      box(x, y+h/2, z+side*(d/2+.012), w-.16, h-.18, .025, color);
      for (let j = 0; j < 5; j++) box(x, y+h-.26-j*.084, z+side*(d/2+.03), w*.7, .045, .035, ink);
      box(x-w*.31, y+h*.38, z+side*(d/2+.04), .08, .24, .055, silver);
      box(x+side*(w/2+.01), y+.19, z, .025, .18, d-.09, navy);
    }
    box(x, y+h-.05, z, w+.06, .1, d+.06, silver, "Switchgear cap");
    box(x, y+.075, z, w+.04, .15, d+.04, ink);
  }

  function bridge() {
    const slab = (x, w, d, name) =>
      floorObjects.push(box(x, deck-.2, 0, w, .4, d, floor, name));
    function parapet(name, x, z, w, d, h, finish, alongZ = false) {
      assembly(name, [
        [x, deck+h/2, z, w, h, d, finish],
        [x, deck+h+.0425, z, alongZ ? w+.03 : w, .085, alongZ ? d : d+.04, yellow]
      ]);
    }
    slab(-12, 8, 10, "Turbine gallery");
    slab(0, 16, 6, "Glass bridge");
    slab(13, 10, 10, "Pump gallery");
    // Shallow steel kick plates, glass balustrades and an open viewing slot
    // under the glazed canopy. Every translucent barrier has a collision plane.
    for (const side of sides) {
      const z = 2.9*side;
      box(0, deck-.205, z, 16, .43, .26, navy);
      box(0, deck+.11, z, 16, .22, .14, teal, "Bridge sill");
      pane(0, deck+.65, z, 16, .86, "Bridge glazing");
      box(0, deck+1.14, z, 16, .12, .14, yellow, "Bridge rail");
      box(0, 8.18, z, 16, .33, .32, ivory, "Bridge fascia");
      box(0, 8.33, z, 15.96, .13, .36, teal);
      box(0, 4.18, z+side*.14, 15.8, .11, .06, orange);
      sign(0, 0, 3.99, side*3.21, 5.15, 1.14, side > 0 ? 0 : Math.PI);
      box(0, 3.99, side*3.1, 5.21, 1.2, .18, navy, "Bridge sign");
      box(0, deck+.008, 2.24*side, 16, .016, .13, yellow);
      // Short opaque end panels give each gallery a sheltered corner.
      for (const end of sides) {
        box(7.02*end, deck+1.93, z, 1.94, 3.86, .24, clad(teal), "Bridge screen");
        box(6.12*end, deck+1.82, z, .16, 3.64, .28, ivory);
      }
      stair(side);
      const west = side === 1;
      const end = west ? -12 : 13;
      // Leave the full four-metre stair throat open at each landing.
      parapet("Gallery wall", end, -4.88*side, west ? 8 : 10, .24, 1.1, clad(blue));
      parapet("Landing wall", -10*side, 4.88*side, 4, .24, 1.1, clad(blue));
      if (!west) parapet("Landing wall", 17, -4.88, 2, .24, 1.1, clad(blue));
      parapet("Pump overlook", 8.12, side*3.87, .24, 1.74, 1.1, navy, true);
      cabinet(-12.7*side, deck, -3.67*side, 2.7, 1.46, 1.81, west ? orange : teal);
    }
    parapet("Turbine overlook", -15.88, .12, .24, 9.76, 1.06, navy, true);
    pane(0, 8.28, 0, 16, 5.8, "Glass roof", true);
    for (let i = -2; i <= 2; i++) {
      const x = i*3.98;
      box(x, 8.13, 0, .19, .25, 6, navy, "Roof rib");
      for (const side of sides) {
        box(x, 6.29, 2.9*side, .2, 3.58, .21, navy, "Bridge frame");
        box(x, 6.29, 3.012*side, .12, 3.58, .03, silver);
      }
    }
    for (const [x, z] of WORLD_SETTINGS.rooms[3].lamps) fixture(x, 4.02, z);
  }


  // Axial generators with bolted end bells. The large round casings use
  // cylinder collision so the space over the shoulders stays open.
  function turbine(side) {
    const x = -20.6, z = 6.5*side, y = 2.24;
    box(x, .39, z, 4.85, .78, 7.8, concrete, "Turbine foundation");
    box(x, .82, z, 4.94, .14, 7.9, navy, "Turbine base");
    box(x, 1.13, z, 3.5, .5, 6.86, steel, "Generator mount");
    const drum = (offset, length, radius, color, label) =>
      pipe([x, y, z+(offset-length/2)*side], [x, y, z+(offset+length/2)*side], radius, color, 24, label);
    drum(0, 6.9, 1.51, teal, "Generator casing");
    drum(.98, 2.26, 1.63, ivory, "Generator jacket");
    for (const q of [-3.29, -1.82, -.3, 2.24, 3.27]) {
      drum(q, .24, 1.69, navy, "Generator flange");
      drum(q, .11, 1.713, silver);
    }
    for (const end of sides) {
      drum(3.515*end, .15, 1.35, steel, "End bell");
      drum(3.61*end, .08, 1.08, ink, "Shaft collar");
      drum(3.68*end, .13, .78, orange, "Shaft cap");
      drum(3.77*end, .07, .52, navy);
      drum(3.81*end, .04, .3, silver);
      for (let j = 0; j < 12; j++) {
        const a = j*Math.PI/6, bx = x+1.21*Math.cos(a), by = y+1.21*Math.sin(a);
        pipe([bx, by, z+3.59*end], [bx, by, z+3.66*end], .066, ivory, 6);
      }
      box(x+2.44*end, .42, z, .048, .27, 7.65, hazard);
      pipe([x+1.85*end, 1, z-3], [x+1.85*end, 1, z+3], .12, orange, 8, "Generator pipe");
    }
    box(x+1.67, 2.18, z, .23, .96, 2.74, navy, "Generator panel");
    sign(side > 0 ? 6 : 7, x+1.8, 2.18, z, 2.7, .87, quarter);
  }

  function hall() {
    box(-25.9, 5.65, 0, .22, 11.3, 31.2, clad(silver), "Turbine hall wall");
    box(-25.75, 1.55, 0, .12, 3.1, 31.2, clad(blue), "Wall lining");
    box(-25.66, 3.19, 0, .06, .18, 31.2, yellow, "Wall trim");
    box(-17, .004, 0, 17.6, .008, 31.9, floor);
    box(-17, .013, 0, .15, .01, 31.2, yellow);
    box(-24.34, .013, 0, .15, .01, 31.2, yellow);
    for (const side of sides) {
      turbine(side);
      const z = 15.8*side;
      box(-23, 5.5, z, 6, 11, .4, clad(ivory), "Hall end");
      box(-9, 5.5, z, 2, 11, .4, clad(ivory), "Hall end");
      box(-15, 7.9, z, 10, 6.2, .4, clad(ivory), "Hall lintel");
      box(-17, 8.82, z, 18.16, 3.04, .46, clad(blue));
      // Keep the outside of each post clear of the lane along the facade.
      const postZ = 15.73*side;
      for (const dx of [-20.16, -9.84]) {
        assembly("Hall door post", [
          [dx, 2.4, postZ, .3, 4.8, .56, navy],
          [dx, .83, postZ, .34, 1.66, .575, hazard]
        ]);
      }
      box(-15, 4.97, z, 10.6, .35, .56, orange);
      sign(1, -15, 6.13, side*16.02, 7.5, 1.65, side > 0 ? 0 : Math.PI);
      sign(0, -17, 8.82, side*15.55, 8.2, 2, side < 0 ? 0 : Math.PI);
      sign(10, -23, 3.4, side*16.02, 3.5, 3.5, side > 0 ? 0 : Math.PI);
      // The canal facade has ground doors on both sides of the main crossing.
      for (const [dz, depth] of [[5.25, 4.5], [13.55, 4.1]]) {
        assembly("Hall pier", [
          [-8.2, 4.25, dz*side, .43, 8.5, depth, clad(ivory)],
          [-8.2, 1.15, dz*side, .46, 2.3, depth-.06, clad(blue)],
          [-8.2, 2.36, dz*side, .48, .12, depth-.06, orange]
        ]);
        sign(10, -7.967, 5.63, dz*side, 3.03, 3.03, quarter);
      }
      box(-8.2, 6.35, 9.5*side, .4, 4.3, 4, clad(silver), "Side lintel");
      box(-8.2, 4.34, 9.5*side, .57, .27, 4.5, orange, "Side door trim");
      for (const dz of [7.5, 11.5]) box(-8.2, 2.1, side*dz, .52, 4.2, .16, navy, "Door jamb");
      sign(1, -7.978, 5.22, 9.5*side, 3.8, .89, quarter);
      box(-15, .014, 15.36*side, 10, .012, .37, hazard);
      box(-8.45, .014, 9.5*side, .7, .012, 4, grate);
      assembly("Gallery column", [
        [-15.7, 2.05, side*4.71, .56, 4.1, .56, navy],
        [-15.7, .68, side*4.71, .6, 1.36, .6, hazard]
      ]);
      for (const x of [-24, -10]) box(x, 8.3, side*7.8, .52, .63, 15.6, orange, "Crane runway");
      // The roof has a true glazed strip between two opaque sections.
      box(-17+side*5.83, 11.19, 0, 6.56, .38, 32.32, clad(steel), "Hall roof");
      box(-17+side*2.56, 11.25, 0, .18, .46, 32.45, navy, "Skylight trim");
    }
    pane(-17, 11.19, 0, 5.1, 32, "Hall skylight", true);
    box(-8.2, 9.75, 0, .4, 2.5, 32, clad(blue), "Hall clerestory");
    for (let z = -14; z <= 14; z += 4) {
      box(-7.99, 9.75, z, .07, 1.53, 3.76, navy);
      for (let i = -1; i <= 1; i++) box(-7.94, 9.78, z+i*1.2, .045, 1.34, 1.1, 0x6dacc1);
    }
    for (let z = -15; z <= 15; z += 5) {
      box(-17, 10.44, z, 17.8, .36, .24, navy, "Roof beam");
      box(-17, 10.93, z, 17.8, .15, .28, silver);
      box(-25.51, 5.5, z, .34, 11, .36, navy, "Hall column");
      for (const side of sides) pipe([-17+side*8.5, 8.58, z], [-17+side*6, 10.52, z], .16, steel, 6);
    }
    // Travelling gantry, motor carriage and suspended lifting block.
    for (const side of sides) {
      box(-17, 8.93, side*.78, 15, .88, .46, yellow, "Crane girder");
      box(-17, 8.48, side*.78, 15.18, .13, .6, navy, "Crane flange");
      sign(12, -17, 8.94, side*1.02, 3.38, .64, side > 0 ? 0 : Math.PI);
    }
    box(-20.5, 8.23, 0, 2.18, .55, 2.6, orange, "Crane carriage");
    for (const side of sides) pipe([-20.5+side*.43, 8.2, 0], [-20.5+side*.28, 6.28, 0], .048, ink, 6);
    box(-20.5, 6.13, 0, 1.16, .56, .56, hazard, "Lifting block");
    box(-25.28, 6.55, 0, .17, 2.88, 11.92, navy, "Hall sign");
    sign(1, -25.18, 6.55, 0, 11.8, 2.76, quarter);
    sign(4, -8.435, 3.2, 13.72, 3.74, .96, -quarter);
    for (const [x, z] of WORLD_SETTINGS.rooms[0].lamps) {
      pipe([x, 9.68, z], [x, 11, z], .038, steel, 6);
      fixture(x, 9.65, z);
    }
  }


  function pumpHouse() {
    box(22, 8.8, 0, 8.4, .4, 20.4, clad(steel), "Intake roof");
    box(25.91, 4.3, 0, .18, 8.6, 19.2, clad(teal), "Intake lining");
    box(22, .004, 0, 7.6, .008, 19.98, floor);
    box(18.2, 6.3, 0, .4, 4.6, 6, clad(ivory), "Intake lintel");
    sign(2, 17.97, 6.84, 0, 5.6, 1.31, -quarter);
    sign(9, 25.8, 3.38, 0, 4.4, 1.15, -quarter);
    for (const side of sides) {
      box(18.2, 4.3, side*6.3, .4, 8.6, 6.6, clad(teal), "Intake wall");
      box(18.2, 1.24, side*6.3, .46, 2.48, 6.54, concrete, "Intake wall lining");
      box(18.2, 2.57, side*6.3, .5, .16, 6.54, yellow);
      sign(11, 17.98, 6.37, 7.3*side, 3.55, 3.55, -quarter);
      box(19, 4.3, side*9.8, 2, 8.6, .4, clad(teal), "Intake end");
      box(25, 4.3, side*9.8, 2, 8.6, .4, clad(teal), "Intake end");
      box(22, 6.5, side*9.8, 4, 4.2, .4, clad(teal), "Intake door");
      box(22, 4.59, side*9.8, 4.43, .32, .56, hazard);
      sign(2, 22, 6.5, 10.025*side, 6.76, 1.56, side > 0 ? 0 : Math.PI);
      box(22, .013, side*9.33, 4.2, .016, .52, grate);
      assembly("Pump column", [
        [8.4, 2.05, side*4.6, .8, 4.1, .8, navy],
        [8.4, .61, side*4.6, .84, 1.22, .84, hazard]
      ]);
      // Horizontal intake trunks, ribs and vertical returns along the rear wall.
      const y = 1.91+side*.67;
      pipe([25.25, y, -9.6], [25.25, y, 9.6], .45, side > 0 ? silver : orange, 12, "Intake pipe");
      for (let z = -8; z <= 8; z += 4) pipe([25.25, y, z-.08], [25.25, y, z+.08], .53, navy, 10, "Intake collar");
      const x = 20, z = 4.87*side;
      box(x, .34, z, 2.38, .68, 2.65, concrete, "Pump base");
      pipe([x, .68, z], [x, 3.12, z], 1.02, teal, 16, "Pump");
      pipe([x, 3.12, z], [x, 8.62, z], .51, silver, 12, "Pump riser");
      for (const h of [1, 2.94]) pipe([x, h-.1, z], [x, h+.1, z], 1.087, yellow, 16, "Pump collar");
      // Two service cabinets divide the lower room without closing the crossing.
      cabinet(side > 0 ? 14.9 : 11.24, 0, 3.08*side, 2.41, 2.47, 1.7, side > 0 ? blue : orange);
      box(13, 4.28, 5.02*side, 9.88, .34, .08, navy);
    }
    sign(4, 17.939, 3.59, -7.28, 4.1, 1.05, -quarter);
    for (const [x, z] of WORLD_SETTINGS.rooms[1].lamps) {
      pipe([x, 6.92, z], [x, 8.6, z], .045, steel);
      fixture(x, 6.92, z);
    }
    for (const [x, z] of WORLD_SETTINGS.rooms[2].lamps) fixture(x, 4, z);
  }

  function freight(x, z, color) {
    box(x, 1.39, z, 6.1, 2.42, 2.7, clad(color), "Freight container");
    for (const h of [.09, 2.69]) box(x, h, z, 6.16, .18, 2.78, color, "Container rim");
    for (const side of sides) {
      box(x, 1.39, z+side*1.365, 1.75, .82, .035, ivory, "Container placard");
      sign(0, x, 1.39, z+side*1.39, 1.69, .76, side > 0 ? 0 : Math.PI);
      box(x+side*3.076, 1.39, z, .063, 2.37, 2.39, color, "Container doors");
      for (const k of [-1, -.21, .21, 1]) box(x+side*3.111, 1.39, z+k, .06, 2.46, .045, silver);
    }
  }

  function yard() {
    // Offset loading bays and equipment leave a loop around the end doors.
    freight(-6.4, -18.55, blue);
    freight(15.3, 16.14, orange);
    freight(5.75, -15.44, orange);
    freight(-20.7, 18.55, teal);
    cabinet(-13.3, 0, -18.29, 3.22, 1.48, 2.14, teal);
    cabinet(7.4, 0, 10.92, 3.66, 1.89, 2.12, blue);
    cabinet(22.83, 0, -15.36, 3.58, 2.38, 2.08, teal);
    cabinet(2.9, 0, 18.82, 2.22, 1.41, 1.75, teal);
    for (const side of sides) {
      const x = side > 0 ? -8 : 14;
      for (const d of [-1, 1]) {
        const px = x + d*3.18;
        assembly("Loading bay", [
          [px, 2.14, 21.87*side, .32, 4.28, .36, navy],
          [px, .76, 21.64*side, .25, 1.52, .16, hazard]
        ]);
        box(px, 4.77, 21.82*side, .81, .21, .49, ink);
        box(px, 4.75, 21.55*side, .63, .12, .065, light);
      }
      box(x, 2.07, 21.88*side, 6.1, 4.14, .23, steel, "Loading door");
      for (let i = 1; i <= 15; i++) box(x, i*.26, 21.747*side, 6.08, .039, .045, navy);
      box(x, 4.29, 21.79*side, 6.75, .31, .52, orange, "Loading lintel");
      box(x, 5.02, 21.91*side, 4.39, 1.08, .17, navy, "Dispatch sign");
      sign(5, x, 5.02, 21.81*side, 4.27, 1, side > 0 ? Math.PI : 0);
      box(0, 3.28, 21.91*side, 5.55, 1.35, .17, navy, "Canal sign");
      sign(3, 0, 3.28, 21.81*side, 5.47, 1.27, side > 0 ? Math.PI : 0);
      // Yellow pipe rack above the service road. No low pipe crosses a doorway.
      for (const dz of [-.54, .54]) {
        const z = 12.2*side+dz;
        pipe([18.9, 5.12, z], [27, 5.12, z], .32, dz > 0 ? orange : silver, 12, "Service pipe");
        pipe([18.9, 4.99, z], [18.9, 5.42, z], .34, navy);
        pipe([18.9, 0, z], [18.9, 5.13, z], .32, dz > 0 ? orange : silver, 12, "Pipe return");
        for (const i of [20.2, 24]) pipe([i-.08, 5.12, z], [i+.08, 5.12, z], .392, navy);
      }
      box(18.9, .43, 12.2*side, 1.14, .86, 2.19, concrete, "Pipe footing");
      for (const x of [20.2, 24]) box(x, 4.7, 12.2*side, .15, .17, 2.12, yellow);
    }
    // Low transformer enclosure in the open service yard.
    box(11.6, .34, 8.34, 4.12, .68, 2.76, concrete, "Transformer plinth");
    const transformer = [[11.6, 1.71, 8.34, 3.7, 2.06, 2.35, steel]];
    for (const side of sides) {
      for (let i = 0; i < 12; i++) transformer.push([9.99+i*.29, 1.75, 8.34+side*1.19, .085, 1.62, .13, navy]);
      transformer.push([11.6, 1.8, 8.34+side*1.24, 2.18, .6, .05, navy]);
      sign(13, 11.6, 1.8, 8.34+side*1.27, 2.14, .56, side > 0 ? 0 : Math.PI);
    }
    assembly("Transformer", transformer);
    for (const x of [10.45, 11.6, 12.75]) {
      pipe([x, 2.74, 8.34], [x, 3.56, 8.34], .14, navy, 10, "Insulator");
      for (let j = 0; j < 4; j++) pipe([x, 2.92+j*.15, 8.34], [x, 2.99+j*.15, 8.34], .225, 0xb47449);
    }
  }


  function skyline() {
    // The four towers, flues and distant plant buildings sit beyond the wall.
    function tower(x, z, h, r) {
      const ring = t => r*Math.sqrt(.34+1.32*(t-.72)**2);
      const profile = [];
      for (let i = 0; i <= 24; i++) profile.push(new THREE.Vector2(ring(i/24), 2+h*i/24));
      const shell = new THREE.LatheGeometry(profile, 36);
      draw(shell, matrix.makeTranslation(x, 0, z), [0xe0dcd3, mat.concrete, 6]);
      for (const [t, height, color] of [[0, .66, steel], [.88, .042*h, orange], [.96, .34, orange], [1, .6, silver]]) {
        const y = 2+h*t;
        pipe([x, y-height/2, z], [x, y+height/2, z], ring(t)+.16, color, 36);
      }
      for (let j = 0; j < 24; j++) {
        const a = j*Math.PI/12;
        pipe([x+1.05*r*Math.cos(a), 0, z+1.05*r*Math.sin(a)],
          [x+ring(0)*Math.cos(a+.12), 2, z+ring(0)*Math.sin(a+.12)], .26, steel, 6);
      }
    }
    tower(-8, -44, 35, 11.7);
    tower(10, -56, 29.6, 10.8);
    tower(38, 24, 33, 10.6);
    tower(-23, 43, 31, 12.1);
    for (const [x, z, height] of [[-33, -19, 26], [22, -34, 28], [27, -34, 23], [6, 35, 30]]) {
      pipe([x, 0, z], [x, height, z], 1.33, ivory, 16);
      for (let j = 0; j < 3; j++) {
        const y = height-j*4.2;
        pipe([x, y-1.98, z], [x, y+.03, z], 1.35, red, 16);
        pipe([x, y-2.18, z], [x, y-1.98, z], 1.58, navy, 16);
      }
    }
    for (const side of sides) {
      for (const [x, h] of [[-20, 10.7], [-11, 7.44], [9, 8.65], [19, 12.55]]) {
        const z = side*27.24;
        box(x, h/2, z, 9, h, 8.4, clad(x === 9 ? teal : silver));
        box(x, h, z, 9.93, .36, 8.69, navy);
        box(x, h+.74, z, 5.6, 1.48, 3.8, clad(steel));
        for (let i = -2; i <= 2; i++) {
          box(x+1.7*i, h-1.39, side*23, 1.57, 1.42, .15, navy);
          box(x+1.7*i, h-1.34, side*22.89, 1.41, 1.19, .08, 0x5e91ab);
        }
      }
      for (let z = -18; z <= 18; z += 12) {
        const x = side*31.14, h = 9.17+Math.cos(z+side)*2;
        box(x, h/2, z, 9, h, 11.85, clad(z === 6 ? blue : ivory));
        box(x, h, z, 9.33, .35, 12.1, steel);
        box(x, h-2, z, 9.1, .59, 11.89, teal);
        for (const dz of [-2.5, 2.5]) pipe([x, h, z+dz], [x, h+2.38, z+dz], 1.48, silver, 14);
      }
      const x = 23*side, z = -23*side;
      pipe([x, 0, z], [x, 16, z], .19, navy, 8);
      box(x, 15.35, z, 4.55, 1.72, .32, navy);
      for (let j = 0; j < 5; j++) for (const y of [14.95, 15.76])
        box(x-1.68+j*.84, y, z+side*.19, .69, .66, .12, ivory);
    }
  }

  ground();
  bridge();
  hall();
  pumpHouse();
  yard();
  skyline();
  flush();
  scene.add(map);
  map.updateMatrixWorld(true);
  const lighting = installEnvironment(THREE, scene, map, WORLD_SETTINGS, colliders);
  const world = {
    map, spawn, colliders, floorObjects, lighting, isLoaded: true,
    navigation: navigation(THREE, colliders, stairs),
    resetPlayer(player) { player.reset({ position: spawn.clone(), yaw: WORLD_SETTINGS.spawnYaw }); }
  };
  world.ready = Promise.resolve(world);
  return world;
}

// Take each layer's standing clearance from the actual collision objects.
// The deck never blocks the canal, and equipment below it never blocks the bridge.
function navigation(THREE, colliders, stairs) {
  const width = 52, origin = -26;
  const boxes = colliders.map(mesh => new THREE.Box3().setFromObject(mesh));
  const obstacles = [0, deck].map(y => boxes.filter(b => b.min.y < y+1.96 && b.max.y > y+.05));
  function inside(p, margin, upper) {
    if (!upper) return Math.abs(p.x) <= 26-margin && Math.abs(p.z) <= 22-margin;
    const onBridge = Math.abs(p.x) < 8+margin;
    return p.x >= -16+margin && p.x <= 18-margin && Math.abs(p.z) <= (onBridge ? 3 : 5)-margin;
  }
  function hasLineOfSight(a, b, margin = .12) {
    const upper = a.y >= deck-.01;
    if (upper !== (b.y >= deck-.01) || !inside(a, margin, upper) || !inside(b, margin, upper)) return false;
    const dx = b.x-a.x, dz = b.z-a.z;
    const left = Math.min(a.x,b.x)-margin, right = Math.max(a.x,b.x)+margin;
    const near = Math.min(a.z,b.z)-margin, far = Math.max(a.z,b.z)+margin;
    for (const { min, max } of obstacles[Number(upper)]) {
      if (min.x >= right || max.x <= left || min.z >= far || max.z <= near) continue;
      if (!dx || !dz) return false;
      const x1 = (min.x-margin-a.x)/dx, x2 = (max.x+margin-a.x)/dx;
      const z1 = (min.z-margin-a.z)/dz, z2 = (max.z+margin-a.z)/dz;
      if (Math.max(0, Math.min(x1,x2), Math.min(z1,z2)) < Math.min(1, Math.max(x1,x2), Math.max(z1,z2))) return false;
    }
    return true;
  }
  function mask(y) {
    const cells = new Uint8Array(width*width);
    for (let i = 0; i < cells.length; i++) {
      const p = { x: origin+i%width+.5, y, z: origin+Math.floor(i/width)+.5 };
      if (hasLineOfSight(p, p, .48)) cells[i] = 1;
    }
    return cells;
  }
  return {
    grid: { width, origin, cellSize: 1, walkable: mask(0), upperFloors: [{ y: deck, walkable: mask(deck) }], stairs },
    hasLineOfSight
  };
}
