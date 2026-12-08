import { installEnvironment } from "./environment.js";

// Gate 10 • The concourse opens north onto the apron. Three cross-aisles
// connect the café, check-in hall and baggage claim on a single level.
const sides = [-1, 1], half = Math.PI / 2, turn = Math.PI;
const white = 0xffffff, porcelain = 0xf5f3e9, silver = 0xc6d2d5, steel = 0x718697;
const ink = 0x162838, navy = 0x1c3853, blue = 0x216491, teal = 0x068f93;
const gold = 0xffbf28, coral = 0xf35b38, black = 0x20252c;
const rows = [-6, 1, 11, 19];
export const WORLD_SETTINGS = {
  seed: 98117, spawn: [.5, 1.75, 19.5], spawnYaw: .04,
  sky: {
    name: "Terminal • Morning departures", top: 0x2061ae, mid: 0x71bbe9, horizon: 0xffeed1,
    fogColor: 0xc6dfed, fogNear: 32, fogFar: 122,
    cover: .48, stretch: 1.2, glow: .66, disc: .95
  },
  lighting: {
    hemisphereSky: 0xdceeff, hemisphereGround: 0xf2dfcd, hemisphereIntensity: 2,
    sunColor: 0xfff2d9, sunIntensity: 2.86, sunPosition: [23, 46, -31]
  },
  rooms: [
    { bounds: [0, 6, 20, 34, 8.5], color: 0xe7f5ff, intensity: 1.78, feather: 1.5,
      lamps: rows.flatMap(z => [[-7.4, z], [7.4, z]]), radius: 5.5, glow: .53 },
    { bounds: [-18, 6, 16, 34, 5.3], color: 0xffedd5, intensity: 1.61, feather: 1.25,
      lamps: rows.flatMap(z => [[-14, z], [-22, z]]), radius: 5.3, glow: .72 },
    { bounds: [18, 6, 16, 34, 5.3], color: 0xdceeff, intensity: 1.71, feather: 1.25,
      lamps: rows.flatMap(z => [[14, z], [22, z]]), radius: 5.3, glow: .72 }
  ]
};

function finishes(THREE) {
  let seed = WORLD_SETTINGS.seed;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const material = options => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, ...options });
  function paint(draw, size = 256) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");
    draw(g);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return material({ map });
  }
  function speckle(g, base, count, stretch = 1) {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < count; i++) {
      g.fillStyle = i % 2 ? "#172e4222" : "#ffffff54";
      g.fillRect(random()*256, random()*256, 1 + random()*1.6, 1 + random()*stretch);
    }
  }
  const tile = paint(g => {
    speckle(g, "#f2f2f0", 5400);
    for (let i = 0; i < 256; i += 64) {
      g.fillStyle = "#aaaeb2"; g.fillRect(i, 0, 1, 256); g.fillRect(0, i, 256, 1);
      g.fillStyle = "#ffffff"; g.fillRect(i+1, 0, 1, 256); g.fillRect(0, i+1, 256, 1);
    }
  });
  const concrete = paint(g => {
    speckle(g, "#dddfe0", 14200);
    g.fillStyle = "#8e9498"; g.fillRect(0, 0, 256, 1.6); g.fillRect(0, 0, 1.6, 256);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = "#4254610a"; g.fillRect(random()*256, random()*256, 3+random()*46, random()*20);
    }
  });
  const oak = paint(g => {
    speckle(g, "#e1a46b", 3200, 45);
    for (let i = 0; i < 256; i += 16) {
      g.fillStyle = "#774835"; g.fillRect(i, 0, 2, 256);
      g.fillStyle = "#ffcf91"; g.fillRect(i+2, 0, 1, 256);
    }
  });
  const slats = paint(g => {
    speckle(g, "#ced6de", 1800, 5);
    for (let y = 0; y < 256; y += 16) {
      g.fillStyle = "#727f89"; g.fillRect(0, y, 256, 3);
      g.fillStyle = "#ffffff"; g.fillRect(0, y+3, 256, 1);
    }
  });
  function polygon(g, color, points) {
    g.fillStyle = color; g.beginPath();
    for (const [x,y] of points) g.lineTo(x,y);
    g.closePath(); g.fill();
  }
  // The signs, flight board and original travel posters share a single sheet.
  const cells = {};
  const graphics = paint(g => {
    g.textBaseline = "middle";
    const text = (str, x, y, size, width, color = "#ffffff", align = "center") => {
      g.fillStyle = color; g.textAlign = align; g.font = "bold " + size + "px Arial, Liberation Sans, sans-serif";
      g.fillText(str, x, y, width);
    };
    const rect = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    function cell(key, x, y, w, h, bg, draw) {
      cells[key] = [(x+3)/1024, 1-(y+h-3)/1024, (w-6)/1024, (h-6)/1024];
      g.save(); g.translate(x, y); g.beginPath(); g.rect(0,0,w,h); g.clip();
      rect(0,0,w,h,bg); draw(); g.restore();
    }
    const dark = "#102337", yellow = "#ffc338", green = "#038684";
    const signs = [
      ["gate","GATE  10"], ["claim","BAGGAGE  CLAIM"], ["check","CHECK-IN"], ["belt1","BELT   01"],
      ["coffee","ALTITUDE   /   COFFEE","#693c2b"], ["shop","SKY  MARKET",green],
      ["service","SERVICE","#ce4e22"], ["lounge","LOUNGE",green],
      ["A","A   /   01"], ["B","B   /   02"], ["apron","APRON  10"], ["belt2","BELT   02"],
      ["info","INFORMATION",green], ["airport","TERMINAL   10"], ["bags","BAG  DROP"], ["boarding","BOARDING",green]
    ];
    signs.forEach(([key, label, bg = dark], i) => cell(key, i%4*256, Math.floor(i/4)*64, 256, 64, bg, () => {
      if (bg === dark) {
        rect(4,4,49,56,yellow);
        if (key === "claim" || key === "bags" || key.startsWith("belt")) {
          rect(12,24,33,21,dark); rect(22,18,13,7,dark); rect(25,20,7,4,yellow);
          rect(16,25,2,19,yellow); rect(39,25,2,19,yellow);
        } else {
          polygon(g,dark,[[27,9],[31,9],[33,25],[49,35],[49,40],[33,35],[32,47],[38,52],[38,55],[29,52],[20,55],[20,52],[26,47],[25,35],[9,40],[9,35],[25,25]]);
        }
      }
      text(label, bg === dark ? 153 : 128, 34, 34, bg === dark ? 183 : 230);
    }));
    cell("flights", 0, 256, 1024, 448, dark, () => {
      rect(0,0,1024,87,yellow); text("DEPARTURES",27,48,56,560,dark,"left");
      text("10:08",991,48,51,174,dark,"right");
      const flights = [
        ["10:25","PORTO","A 01","BOARDING"], ["10:40","OSLO","B 02","ON TIME"],
        ["11:05","SINGAPORE","A 03","ON TIME"], ["11:20","LISBON","B 04","LAST CALL"],
        ["11:35","TOKYO","A 06","ON TIME"], ["11:50","REYKJAVIK","B 07","ON TIME"]
      ];
      flights.forEach((row, i) => {
        const y = 100+i*56;
        rect(14,y,996,52,i%2 ? "#162c43" : "#203c56");
        row.forEach((part, j) => text(part,[29,204,592,749][j],y+29, j===3 ? 31 : 37,
          [153,365,144,241][j], j === 3 ? (i===3 ? "#ff9460" : "#70ead3") : j ? "#fff" : yellow,"left"));
      });
    });
    for (const beach of [true,false]) cell(beach ? "coast" : "peak",beach ? 0 : 256,704,256,320,beach ? "#f6a963" : "#71becc", () => {
      g.fillStyle = "#fff0b1"; g.beginPath(); g.arc(171,141,52,0,turn*2); g.fill();
      if (beach) {
        rect(0,177,256,143,"#0c9ba5");
        for (let i=0; i<28; i++) rect(116+random()*90,178+random()*41,random()*48,2,"#ffdc8c");
        polygon(g,"#ffda9a",[[0,191],[127,245],[256,255],[256,320],[0,320]]);
        polygon(g,dark,[[20,285],[51,169],[86,127],[60,175],[40,287]]);
        for (let i=0; i<7; i++) {
          const angle = i*.78-3.14;
          polygon(g,dark,[[81,133],[82+52*Math.cos(angle-.33),126+42*Math.sin(angle-.33)],
            [79+87*Math.cos(angle),148+66*Math.sin(angle)],[87+38*Math.cos(angle),134+31*Math.sin(angle)]]);
        }
      } else {
        polygon(g,"#285384",[[0,241],[122,87],[256,242],[256,320],[0,320]]);
        polygon(g,"#e6f7f8",[[61,164],[122,87],[190,166],[133,140],[115,169],[105,142]]);
        polygon(g,dark,[[0,177],[130,230],[256,164],[256,320],[0,320]]);
      }
      text(beach ? "COAST" : "ALPINE",128,48,48,210,dark);
      text("N O R T H   A I R",128,292,18,193,beach ? dark : "#fff");
    });
    cell("menu",512,704,512,320,"#223636",() => {
      text("ALTITUDE   COFFEE",256,51,38,422,"#ffe1ad");
      rect(36,85,440,3,"#bd9670");
      ["ESPRESSO","CAPPUCCINO","ICED LATTE","CROISSANT"].forEach((label,i) => {
        text(label,43,122+i*49,26,310,"#fff","left");
        text(["2.50","3.50","4.00","3.00"][i],468,122+i*49,26,90,"#ffd196","right");
      });
    });
  }, 1024);
  graphics.emissiveMap = graphics.map;
  graphics.emissive.setHex(0xffffff); graphics.emissiveIntensity = .38;
  return {
    plain: material(), tile, concrete, oak, slats, graphics, cells,
    glass: material({ transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide, roughness: .27, forceSinglePass: true }),
    light: material({ emissive: 0xfff5e2, emissiveIntensity: 1.12 })
  };
}

export function createWorld({ THREE, scene }) {
  const map = new THREE.Group();
  map.name = "Terminal • Gate 10";
  const spawn = new THREE.Vector3(...WORLD_SETTINGS.spawn);
  const colliders = [], floorObjects = [], mat = finishes(THREE);
  const stone = [0xd4dbda, mat.tile, 4], metal = [0xdce4e8, mat.slats, 2];
  const oak = [white, mat.oak, 2.4], pavement = [0xb9c0c6, mat.concrete, 6];
  const light = [white, mat.light], glass = [0x6ccbea, mat.glass];
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const cube = new THREE.BoxGeometry(), panel = new THREE.PlaneGeometry();
  const cylinders = new Map(), batches = new Map();
  const tint = new THREE.Color(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3(), up = new THREE.Vector3(0, 1, 0);
  const rotation = new THREE.Quaternion(), scale = new THREE.Vector3();

  let placement = null;
  // One static mesh per finish, with independent, simple collision shapes.
  function draw(shape, transform, finish, cell) {
    if (placement) transform.premultiply(placement);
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
      if (cell) {
        batch.uv.push(cell[0]+uv.getX(i)*cell[2], cell[1]+uv.getY(i)*cell[3]);
      } else if (span) {
        const horizontal = Math.abs(n.y) > .65;
        batch.uv.push((!horizontal && Math.abs(n.x) > Math.abs(n.z) ? p.z : p.x) / span,
          (horizontal ? -p.z : p.y) / span);
      }
    }
    if (shape.index) {
      for (const index of shape.index.array) batch.indices.push(offset+index);
    } else {
      for (let i = 0; i < position.count; i++) batch.indices.push(offset+i);
    }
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
      mesh.name = "Terminal " + Object.keys(mat).find(key => mat[key] === material);
      map.add(mesh);
    }
    batches.clear();
  }
  function solid(x, y, z, w, h, d, name) {
    const mesh = new THREE.Mesh(cube, hidden);
    mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
    map.add(mesh); colliders.push(mesh);
    return mesh;
  }
  function box(x, y, z, w, h, d, finish, name) {
    draw(cube, matrix.makeScale(w, h, d).setPosition(x, y, z), finish);
    if (name) return solid(x, y, z, w, h, d, name);
  }
  function tube(a, b, r, finish, segments = 8) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const mid = new THREE.Vector3(...a).addScaledVector(axis, .5);
    if (!cylinders.has(segments)) cylinders.set(segments, new THREE.CylinderGeometry(1,1,1,segments));
    scale.set(r,axis.length(),r);
    matrix.compose(mid, rotation.setFromUnitVectors(up, axis.normalize()), scale);
    draw(cylinders.get(segments), matrix, finish);
  }
  function sign(key, x, y, z, w, h, yaw = 0) {
    matrix.makeRotationY(yaw).scale(scale.set(w,h,1)).setPosition(x,y,z);
    draw(panel, matrix, [white, mat.graphics], mat.cells[key]);
  }
  function hanging(front, back, x, y, z, width, ceiling) {
    const h = width/4;
    box(x,y,z,width+.1,h+.1,.18,ink,"Sign");
    sign(front,x,y,z+.095,width,h);
    sign(back,x,y,z-.095,width,h,turn);
    for (const side of sides) {
      const sx = x + side*width*.39;
      tube([sx,y+h/2,z],[sx,ceiling,z],.028,steel);
    }
  }
  function glazing(x,y,z,w,h,roof = false) {
    matrix.makeRotationX(roof ? -half : 0).scale(scale.set(w,h,1)).setPosition(x,y,z);
    draw(panel, matrix, glass);
    solid(x,y,z,w,roof ? .06 : h,roof ? h : .06,roof ? "Skylight" : "Glazing");
  }
  function poster(x,z,key,side) {
    box(x,1.96,z,.15,2.87,2.32,ink,"Travel poster");
    sign(key,x+side*.08,1.96,z,2.20,2.75,side*half);
  }

  function terminal() {
    floorObjects.push(box(0,-.2,6,52,.4,34,stone,"Concourse"));
    floorObjects.push(box(0,-.2,-17,52,.4,12,pavement,"Apron pavement"));
    box(0,4.25,23.2,52.8,8.5,.4,stone,"Entrance wall");
    for (const s of sides) {
      box(26.2*s,2.65,6,.4,5.3,34,stone,"Terminal wall");
      box(26.01*s,.16,6,.15,.32,34,navy);
      // Upper clerestory follows the full length of the high hall.
      box(s*18,5.47,6,16.4,.34,34.6,porcelain,"Wing roof");
      box(s*10,7.02,6,.23,3,34,steel,"Clerestory");
      box(s*7.7,8.65,6,4.8,.3,34.6,porcelain,"Hall roof");
      for (let i=0; i<9; i++) {
        const bay = 34/9, z = -11+(i+.5)*bay;
        box(s*9.85,6.97,z,.12,2.23,bay-.22,0x79a4ba);
      }
      box(s*9.77,5.85,6,.26,.12,33.94,white);
      for (const [start,end] of [[-11,-9],[-5,4],[8,16],[20,23]]) {
        const x = s*10, z = (start+end)/2, d = end-start;
        box(x,2.65,z,.48,5.3,d,stone,"Concourse partition");
        box(x,.18,z,.54,.36,d-.02,navy);
        box(x,3.97,z,.53,.19,d-.02,s<0 ? teal : gold);
        if (d >= 8) {
          poster(x-s*.31,z>0 ? 10.05 : z,s*z<0 ? "peak" : "coast",-s);
          box(x+s*.26,2.02,z,.07,3.22,d-.4,s<0 ? oak : blue);
        }
      }
      for (const z of [-7,6,18]) {
        box(s*10,4.47,z,.54,1.66,4,navy,"Cross-aisle header");
        sign(s<0 ? (z===6 ? "coffee" : "lounge") : (z===6 ? "claim" : "bags"),s*9.72,4.42,z,3.54,.89,-s*half);
        sign("check",s*10.28,4.42,z,3.54,.89,s*half);
      }
      // Strips in the terrazzo lead from check-in to the boarding doors.
      for (const dx of [-1,1]) box(s*5.5+dx*1.65,.004,6,.085,.008,33.95,navy);
      box(s*5.5,.005,6,.1,.01,33.95,s<0 ? teal : gold);
      for (const z of [-7,6,18]) box(s*11.85,.007,z,9.6,.014,.105,s<0 ? teal : gold);
    }
    glazing(0,8.61,6,10.6,34,true);
    for (const x of [-5.32,-2.66,0,2.66,5.32]) box(x,8.57,6,.11,.2,34.46,steel);
    for (let z=-11; z<=23; z+=2) box(0,8.57,z,10.64,.18,.074,steel);
    // Exposed V braces, open webs and warm timber soffits.
    for (const z of [-10.8,-3,6,15,22.8]) {
      box(0,8.27,z,20,.38,.34,white);
      box(0,7.08,z,19.8,.17,.22,steel);
      for (let x=-10; x<10; x+=2) {
        tube([x,7.1,z],[x+1,8.22,z],.078,silver);
        tube([x+1,8.22,z],[x+2,7.1,z],.078,silver);
      }
      for (const s of sides) {
        tube([s*9.8,4.87,z],[s*6.55,8.25,z],.21,porcelain);
        box(s*18,5.17,z,15.9,.26,.32,steel);
      }
    }
    for (const s of sides) {
      for (let i=0; i<9; i++) box(s*(5.62+i*.46),8.38,6,.17,.21,33.9,oak);
      for (const z of [-3,12,21.5]) {
        box(s*9.53,3.16,z,.6,6.32,.75,silver,"Hall pillar");
        box(s*9.53,.56,z,.65,1.12,.8,navy);
      }
    }
    for (const {lamps,bounds} of WORLD_SETTINGS.rooms) for (const [x,z] of lamps) {
      const y = bounds[4]-.47;
      box(x,y,z,2.76,.13,.48,steel,"Ceiling fixture");
      box(x,y-.08,z,2.6,.04,.39,light);
      for (const s of sides) box(x+s*1.11,y+.25,z,.04,.5,.04,steel);
    }
    // Glazed north face with four unobstructed four-metre doorways.
    for (const [x,w] of [[0,7],[-12.25,9.5],[12.25,9.5],[-23.5,5],[23.5,5]]) {
      box(x,.32,-11,w,.64,.26,navy,"Window sill");
      glazing(x,2.96,-11,w,4.64);
      const bays = Math.ceil(w/2.6);
      for (let j=0; j<=bays; j++) box(x-w/2+w*j/bays,2.94,-11,.105,4.84,.2,silver);
      box(x,3.7,-11,w,.11,.21,silver);
    }
    glazing(0,6.89,-11,20,3.22);
    for (let x=-10; x<=10; x+=2.5) box(x,6.9,-11,.12,3.25,.2,silver);
    box(0,5.27,-11,52.4,.34,.46,navy,"Gate fascia");
    box(0,5.52,-12,52.4,.24,2.34,porcelain,"Apron canopy");
    box(0,5.5,-13.2,52.4,.32,.16,gold);
    for (const x of [-19,-5.5,5.5,19]) {
      box(x,4.46,-11,4,1.46,.35,navy,"Gate lintel");
      sign(Math.abs(x)===19 ? "apron" : "gate",x,4.44,-10.81,3.6,.9);
      sign("airport",x,4.44,-11.19,3.6,.9,turn);
      for (const s of sides) box(x+s*1.98,1.87,-11,.16,3.74,.44,gold,"Door post");
      box(x,.012,-11,3.8,.024,.42,steel);
    }
    for (const x of [-18,-5.5,5.5,18]) {
      box(x,1.74,22.92,5.45,3.48,.18,navy,"Entrance doors");
      for (const s of sides) {
        box(x+s*1.31,1.76,22.8,2.51,3.22,.09,0x53879e);
        box(x+s*1.31,1.28,22.73,2.47,.14,.06,silver);
        box(x+s*.21,1.37,22.65,.065,.83,.12,ink);
      }
      sign("airport",x,4.2,22.985,4,1,turn);
    }
    box(0,1.92,22.87,5.1,3.84,.28,oak,"Entry cladding");
    sign("info",0,2.21,22.715,3.84,.96,turn);
  }

  function suitcase(x, y, z, color, h = .78) {
    box(x,y+h/2,z,.57,h,.41,color,"Luggage");
    for (const dx of [-.19,.19]) {
      box(x+dx,y+h/2,z,.039,h+.012,.422,ink);
      box(x+dx,y+.07,z,.09,.14,.44,black);
    }
    box(x,y+h+.034,z,.22,.07,.065,black);
    box(x+.09,y+h*.75,z+.21,.1,.15,.02,porcelain);
  }
  function seats(x,z,count,side,color) {
    const width = count*.88;
    // Preserve the gap above the seat pans in the collision geometry.
    box(x,.38,z,width,.13,.18,steel);
    solid(x,.28,z,width,.56,.79,"Seat row");
    solid(x,.87,z-side*.32,width,.62,.15,"Seat backs");
    for (const dx of [-1,1]) {
      box(x+dx*(width/2-.44),.2,z,.1,.4,.16,steel);
      box(x+dx*(width/2-.44),.055,z,.16,.11,.74,steel);
    }
    for (let i=0; i<count; i++) {
      const sx = x-width/2+.44+i*.88;
      box(sx,.50,z,.79,.12,.75,color);
      box(sx,.85,z-side*.32,.79,.66,.14,color);
      box(sx,1.1,z-side*.4,.74,.055,.04,silver);
      box(sx-.416,.61,z,.044,.32,.07,steel);
      box(sx-.416,.78,z,.068,.073,.6,silver);
    }
  }
  function planter(x,z) {
    box(x,.36,z,1.36,.72,1.36,porcelain);
    box(x,.73,z,1.41,.11,1.41,steel);
    box(x,.79,z,1.26,.036,1.26,0x523729);
    solid(x,.404,z,1.41,.808,1.41,"Planter");
    solid(x,1.43,z,.18,1.28,.18,"Palm trunk");
    tube([x,.78,z],[x,2.07,z],.093,0x8c653d);
    // Creased, tapering palm fronds share the plain scenery batch.
    for (let i=0; i<16; i++) {
      const a = i*2.4, reach = 1.06-.027*i, y = 1.73+i*.019;
      const dx = Math.cos(a)*reach, dz = Math.sin(a)*reach;
      const tip = y-.56+.086*i, arch = y+.24+.041*i;
      const leaf = new THREE.BufferGeometry();
      leaf.setAttribute("position", new THREE.Float32BufferAttribute([
        0,y,0, dx*.52+dz*.185,arch-.09,dz*.52-dx*.185, dx*.52,arch,dz*.52,
        dx*.52-dz*.185,arch-.09,dz*.52+dx*.185, dx,tip,dz
      ],3));
      leaf.setIndex([0,2,1,0,3,2,1,2,4,2,3,4]);
      leaf.computeVertexNormals();
      draw(leaf, matrix.makeTranslation(x,0,z),[0x306947,0x458952,0x70a640][i%3]);
      leaf.index.array.reverse();
      leaf.computeVertexNormals();
      draw(leaf, matrix,0x366343);
    }
  }
  function monitor(x,y,z) {
    box(x,y+.16,z,.09,.32,.09,ink);
    box(x,y+.43,z,.67,.42,.12,black,"Desk display");
    box(x,y+.43,z-.065,.58,.33,.02,blue);
    for (let i=0; i<3; i++) box(x-.03,y+.52-i*.078,z-.08,.4,.024,.01,silver);
  }
  function hall() {
    // Double-sided timetable on a spine, visible from both ends of the hall.
    box(0,.92,5.7,2.02,1.84,1.15,oak,"Information pillar");
    box(0,3.06,5.7,5.85,2.66,.55,ink,"Departure board");
    box(0,4.45,5.7,5.9,.12,.6,gold,"Departure board trim");
    for (const s of sides) {
      sign("flights",0,3.06,5.7+s*.284,5.68,2.48,s===1 ? 0 : turn);
      box(0,.55,5.7+s*1.04,4.35,1.1,1.04,teal,"Information desk");
      box(0,1.12,5.7+s*1.04,4.51,.12,1.13,porcelain,"Information counter");
      sign("info",0,.61,5.7+s*1.57,2.5,.62,s===1 ? 0 : turn);
      const x = s*5.5;
      box(x,.57,12.7,4.75,1.14,1.12,oak,"Check-in island");
      box(x,1.17,12.7,4.9,.12,1.24,navy,"Check-in counter");
      box(x,.58,13.28,4.53,.53,.06,s<0 ? teal : blue);
      for (const dx of [-1.4,1.4]) monitor(x+dx,1.23,12.6);
      box(x,.69,13.58,1.03,1.38,1.36,steel,"Baggage scale");
      box(x,1.39,13.69,.94,.06,1.16,black,"Scale platform");
      suitcase(x,1.42,13.77,s<0 ? coral : teal,.62);
      hanging(s<0 ? "A" : "B","check",x,4.4,13,3.8,8.58);
      suitcase(x+s*2.8,0,13.17,s<0 ? blue : gold);
      suitcase(x+s*2.8,0,12.54,s<0 ? gold : coral,.97);
      seats(x,-3.1,5,1,blue);
      seats(x,-4.02,5,-1,blue);
      planter(s*8.37,-3.55);
      planter(s*8.84,15.1);
      box(s*8.39,1.13,1.34,1.06,2.26,1.61,navy,"Self check-in");
      for (const side of sides) {
        sign("check",s*8.39,1.97,1.34+side*.81,.97,.24,side>0 ? 0 : turn);
        box(s*8.39,1.42,1.34+side*.815,.83,.59,.03,0x79c6d6);
        box(s*8.39,.92,1.34+side*.82,.51,.095,.04,black);
      }
      box(s*8.39,2.25,1.34,1.1,.1,1.68,gold,"Kiosk top");
    }
    hanging("boarding","check",0,4.24,-7,5.2,8.58);
    // One clock with a face on either side, above the flight board.
    tube([0,5.46,5.51],[0,5.46,5.89],.89,ink,36);
    tube([0,5.46,5.5],[0,5.46,5.9],.79,porcelain,36);
    for (const s of sides) {
      const z = 5.7+s*.215;
      for (let i=0; i<12; i++) {
        const x = Math.sin(i*turn/6), y = Math.cos(i*turn/6);
        tube([x*.61,5.46+y*.61,z],[x*.73,5.46+y*.73,z],.026,navy);
      }
      tube([0,5.46,z],[s*.45,5.84,z],.035,coral);
      tube([0,5.46,z],[-s*.34,5.68,z],.054,ink);
      tube([s*.37,4.47,5.7],[s*.37,4.8,5.7],.053,steel);
    }
  }

  function westWing() {
    // Café back bar, espresso machine, pendant lights and two booths.
    box(-25.15,2.37,6,1.7,4.74,14.3,oak,"Café back bar");
    box(-24.14,1.03,6,.4,2.06,11.85,0x54372b,"Café cabinets");
    sign("menu",-24.28,3.27,6,3.5,2.19,half);
    for (const s of sides) {
      for (const y of [2.44,3.22]) {
        box(-24.05,y,6+s*4,.52,.09,2.9,ink);
        for (let i=-3; i<=3; i++) {
          const z = 6+s*4+i*.36;
          tube([-24.04,y+.043,z],[-24.04,y+.32,z],.11,i%2 ? teal : porcelain);
        }
      }
    }
    box(-21.06,.57,6,1.47,1.14,9.12,oak,"Coffee bar");
    box(-21.06,1.16,6,1.62,.12,9.27,ink,"Bar top");
    box(-21.06,1.52,4.3,.85,.62,1.41,silver,"Espresso machine");
    for (const z of [4,4.6]) {
      box(-20.62,1.54,z,.04,.4,.41,ink);
      tube([-20.48,1.22,z],[-20.48,1.38,z],.09,porcelain);
    }
    box(-21.06,4.48,6,.19,1.3,5.24,0x54372b,"Coffee sign");
    sign("coffee",-20.95,4.48,6,5.12,1.22,half);
    for (const z of [4.5,7.5]) tube([-21.06,5.12,z],[-21.06,5.3,z],.03,black);
    for (const z of [2.36,9.64]) {
      tube([-21.06,3.65,z],[-21.06,5.3,z],.03,black);
      tube([-21.06,3.34,z],[-21.06,3.66,z],.24,0x993f25,12);
      tube([-21.06,3.32,z],[-21.06,3.35,z],.21,light,12);
      solid(-21.06,3.49,z,.44,.34,.44,"Pendant light");
    }
    for (const z of [1,11.4]) {
      box(-15.12,.39,z,2.5,.78,1.11,oak,"Café table");
      box(-15.12,.8,z,2.6,.1,1.21,porcelain,"Tabletop");
      for (const s of sides) seats(-15.12,z+s*1.08,3,-s,teal);
    }
    for (const z of [-4.7,-3.8]) seats(-19,z,6,z<-4 ? -1 : 1,teal);
    planter(-22.63,-4.24); planter(-15.33,-4.24);
    hanging("lounge","coffee",-18,3.66,-.9,4.1,5.3);
    // Small shops on the south concourse share a recessed shutter finish.
    for (const [z,key] of [[-7.27,"shop"],[17.6,"coffee"]]) {
      box(-25.72,2.31,z,.59,4.62,6.5,navy,"Shopfront");
      box(-25.35,1.61,z,.17,3.22,5.86,metal,"Shop shutter");
      sign(key,-25.41,3.91,z,4.46,1.12,half);
      box(-25.13,3.25,z,1.34,.14,6.56,oak,"Shop canopy");
    }
    box(-16.36,1.13,17.43,4.24,2.26,2.02,teal,"Market kiosk");
    box(-16.36,2.33,17.43,4.58,.19,2.32,oak,"Market kiosk roof");
    for (const s of sides) {
      sign("shop",-16.36,1.89,17.43+s*1.02,2.88,.72,s<0 ? turn : 0);
      box(-16.36,.95,17.43+s*1.035,3.98,.91,.06,ink);
      for (let i=-6; i<=6; i++) {
        const h = .49+.08*((i+7)%4);
        box(-16.36+i*.29,.54+h/2,17.43+s*1.08,.235,h,.09,[gold,coral,silver,blue][(i+6)%4]);
      }
    }
    poster(-10.36,12,"coast",-1); poster(-10.36,-.58,"peak",-1);
  }

  function eastWing() {
    // The belts face across the through route to the service shutters.
    for (const [z,side] of [[-1.6,1],[12.16,-1]]) {
      const x = 15.86;
      // One collider for the whole stack, up to the top of the slats.
      solid(x,.425,z,6.76,.85,2.9,"Baggage carousel");
      box(x,.36,z,6.6,.72,2.79,steel);
      box(x,.73,z,6.76,.13,2.9,silver);
      box(x,.809,z,6.57,.05,2.73,black);
      for (let i=-13; i<=13; i++) box(x+i*.24,.84,z,.22,.02,2.65,0x343e49);
      box(x,1,z,4.63,.32,.81,steel,"Belt divider");
      box(x,1.19,z,4.7,.09,.93,gold,"Belt divider cap");
      for (const s of sides) {
        box(x,.45,z+s*1.402,6.36,.115,.03,gold);
        suitcase(x+s*2.78,.85,z+s*side*.41,s>0 ? coral : blue);
        suitcase(x+s*.66,.85,z-s*side*.91,s<0 ? teal : gold,.58);
      }
      hanging(side>0 ? "belt1" : "belt2","claim",x,3.86,z,3.96,5.3);
    }
    for (const z of [-4.4,6.3,16.5]) {
      box(25.74,2.36,z,.54,4.72,6.68,blue,"Service bay");
      box(25.42,1.65,z,.22,3.3,5.99,metal,"Roller door");
      box(25.28,1.09,z,.08,.23,6,gold);
      sign("service",25.45,4,z,3.9,.98,-half);
    }
    for (const z of [-2.56,12.86]) {
      box(21.03,2.65,z,.4,5.3,7.66,stone,"Service corridor");
      box(21.03,1.44,z,.46,.36,7.67,gold);
      box(21.03,.16,z,.46,.32,7.65,navy);
      poster(20.76,z,z<0 ? "coast" : "peak",-1);
    }
    for (const z of [-7.65,4.7,18.5]) {
      box(23.5,.006,z,4.96,.012,.16,gold);
      hanging("service","service",23.45,3.24,z,3.2,5.3);
    }
    box(16.16,1.25,5.62,2.8,2.5,2.1,navy,"Baggage office");
    box(16.16,2.55,5.62,3.18,.18,2.4,gold,"Baggage office roof");
    for (const s of sides) {
      box(16.16,1.53,5.62+s*1.056,2.48,.97,.03,0x5687a2);
      box(16.16,1.53,5.62+s*1.08,.096,1.01,.04,silver);
      sign("bags",16.16,.64,5.62+s*1.066,2.13,.54,s<0 ? turn : 0);
      sign("info",16.16+s*1.41,1.7,5.62,1.84,.46,s*half);
    }
    seats(15.91,18.56,5,-1,blue);
    planter(12.8,18.55);
    suitcase(18.85,0,18.6,coral);
    suitcase(19.55,0,18.6,steel,.63);
  }

  function apron() {
    // High enough to contain a jump from a trailer roof, with a clear view of the runway.
    box(0,.42,-23.2,52,.84,.4,pavement,"Runway barrier");
    glazing(0,2.94,-23,52,4.2);
    for (let x=-26; x<=26; x+=4) box(x,2.94,-23,.11,4.28,.14,steel);
    box(0,5.06,-23,52,.11,.14,steel);
    box(0,.8,-22.97,52,.14,.1,gold);
    box(0,.01,-21.81,52,.02,.14,white);
    box(0,.008,-13.8,52,.016,.2,gold);
    for (let i=-8; i<=8; i++) box(i*3,.007,-18,1.64,.014,.13,porcelain);
    for (const s of sides) {
      box(s*26.2,2.65,-17,.4,5.3,12,metal,"Apron end wall");
      box(s*25.96,2.13,-17,.12,.37,12,gold);
      sign("apron",s*25.98,3.33,-17,4.25,1.06,-s*half);
      for (const x of [5.5,19]) {
        box(x*s,.009,-15.26,.16,.018,8.03,gold);
        for (let i=0; i<6; i++) box(x*s,.011,-11.77-i*.53,2.6,.022,.28,white);
      }
      // Enclosed baggage trailers on opposite sides of the vehicle lane.
      const x = s*12.8, z = -17.44+s*1.42;
      box(x,.45,z,4.7,.24,2.09,ink,"Trailer chassis");
      box(x,1.41,z,4.58,1.73,2.08,metal,"Covered trailer");
      box(x,2.31,z,4.74,.14,2.19,white,"Trailer roof");
      for (const face of sides) {
        box(x,1.27,z+face*1.055,4.54,.26,.04,s<0 ? teal : coral);
        for (const dx of [-1.52,1.52]) {
          tube([x+dx,.35,z+face*.8],[x+dx,.35,z+face*1.09],.35,black,12);
          tube([x+dx,.35,z+face*1.09],[x+dx,.35,z+face*1.11],.19,silver,12);
        }
        for (const dx of [-2.2,2.2]) box(x+dx,1.4,z+face*1.05,.13,1.71,.07,steel);
      }
      // Narrow power cabinets also break up the long glass façade.
      box(s*22.93,.91,-15.86,2.36,1.82,2.16,metal,"Ground power unit");
      box(s*22.93,1.86,-15.86,2.46,.12,2.28,navy,"Power unit lid");
      box(s*22.93,1.31,-15.86,2.39,.26,2.21,gold);
    }
    // Open cart with colour-coded cases and a small electric tractor.
    box(-1.87,.42,-17.43,3.48,.29,1.89,steel,"Luggage cart");
    box(-1.87,2.1,-17.43,3.52,.15,1.93,teal,"Cart roof");
    for (const s of sides) {
      box(-1.87+s*1.66,1.31,-17.43,.13,1.53,1.82,metal,"Cart end");
      for (let i=0; i<4; i++) suitcase(-2.97+i*.72,.57,-17.43+s*.53,[coral,navy,gold,teal][i],.76+.13*(i%3));
      for (const x of [-3.05,-.69,1.62,3.57]) {
        tube([x,.32,-17.43+s*.63],[x,.32,-17.43+s*.97],.32,black,12);
        tube([x,.32,-17.43+s*.97],[x,.32,-17.43+s*1.01],.155,silver,12);
      }
    }
    box(2.56,.65,-17.43,3.29,.8,1.87,gold,"Apron tractor");
    box(2.25,1.55,-17.43,1.8,1.04,1.69,navy,"Tractor cab");
    box(2.25,1.59,-17.43,1.82,.81,1.72,0x6198b6);
    box(2.25,2.12,-17.43,1.98,.16,1.87,gold,"Tractor roof");
    box(4.2,.56,-17.43,.17,.27,1.96,black);
    for (const s of sides) {
      box(4.22,.85,-17.43+s*.66,.07,.18,.31,porcelain);
      for (const x of [1.38,3.12]) box(x,1.59,-17.43+s*.85,.1,.97,.085,ink);
    }
  }

  // Scenery beyond the windbreak never contributes navigation or physics.
  function jet(x,z,yaw,size,livery) {
    placement = new THREE.Matrix4().makeRotationY(yaw).scale(scale.setScalar(size)).setPosition(x,0,z);
    const profile = [[-19.2,.02],[-18.8,.85],[-17.8,1.41],[-16.4,1.86],[-14.1,2.06],
      [10.3,2.06],[13,1.87],[15.5,1.43],[18.7,.63],[20,.21],[20.2,.02]];
    const hull = new THREE.LatheGeometry(profile.map(([x,r]) => new THREE.Vector2(r,x)),32);
    draw(hull,matrix.makeRotationZ(-half).setPosition(0,4,0),white);
    function plate(points,finish,{ height, z = 0, thickness = .19 } = {}) {
      const outline = new THREE.Shape(points.map(([a,b]) => new THREE.Vector2(a,b)));
      const shape = new THREE.ExtrudeGeometry(outline,{depth:thickness,bevelEnabled:false});
      const m = height === undefined ? matrix.makeTranslation(0,0,z-thickness/2) : matrix.makeRotationX(half).setPosition(0,height,0);
      draw(shape,m,finish);
    }
    plate([[10.6,5.5],[16,12.24],[18.84,12.24],[18.58,4.18]],livery);
    plate([[13.44,8.78],[18.8,11.64],[18.8,10.4],[14.07,8.18]],white,{thickness:.22});
    plate([[14.88,7.73],[18.76,9.7],[18.76,9.04],[15.33,7.32]],gold,{thickness:.24});
    for (const s of sides) {
      for (let i=0; i<33; i++) {
        const x = -13.2+i*.72;
        if (i===16 || i===17) continue;
        box(x,4.48,s*2.01,.315,.42,.075,ink);
      }
      box(-1.69,3.79,s*2.047,25.25,.28,.045,livery);
      box(-1.69,3.54,s*2.005,25.25,.078,.049,gold);
      for (const dx of [-14,-1.27,10.82]) {
        box(dx,4.14,s*2.03,.93,1.66,.08,silver);
        box(dx,4.14,s*2.08,.8,1.54,.03,porcelain);
        box(dx,4.52,s*2.109,.26,.33,.045,ink);
      }
      tube([-18.55,4.83,s*.48],[-16.61,5.06,s*1.49],.34,ink,6);
      tube([-16.53,5.04,s*1.52],[-15.66,5.02,s*1.66],.31,ink,6);
      // Swept wings, winglets and tailplanes.
      plate([[-4.6,1.4*s],[4.8,16.8*s],[6.43,16.8*s],[5.4,7.4*s],[5.7,1.4*s]],silver,{height:3.52});
      plate([[4.8,3.42],[6.42,3.42],[6.8,5.23],[6.16,5.23]],livery,{z:16.74*s});
      plate([[13.18,0],[17.99,6.68*s],[19.65,6.68*s],[18,0]],porcelain,{height:5.15});
      const ez = s*6.35;
      box(-1.89,3.13,ez,2.35,1.1,.49,steel);
      tube([-4.36,1.95,ez],[-.39,1.95,ez],1.24,livery,24);
      tube([-4.62,1.95,ez],[-4.34,1.95,ez],1.26,silver,24);
      tube([-4.64,1.95,ez],[-4.61,1.95,ez],1.06,ink,24);
      tube([-4.8,1.95,ez],[-4.64,1.95,ez],.28,steel,12);
      tube([-.39,1.95,ez],[.38,1.95,ez],.81,steel,16);
      for (const [dx,dz,r] of [[-14,.26,.44],[2,3.4,.61],[3.3,3.4,.61]]) {
        tube([dx,r,dz*s],[dx,3.42,dz*s],.12,steel);
        tube([dx,r,dz*s-.22],[dx,r,dz*s+.22],r,black,12);
        tube([dx,r,dz*s-.24],[dx,r,dz*s+.24],r*.45,silver,12);
      }
    }
    placement = null;
  }
  function airfield() {
    box(0,-.35,-69,206,.7,92,pavement);
    for (let i=-9; i<=9; i++) box(i*9,0,-56,5,.024,.38,white);
    for (const x of [-21,-2,18]) box(x,0,-38,.22,.024,29,gold);
    jet(1,-42,.26,1,teal);
    jet(-41,-53,turn-.39,.77,coral);
    // Tapered control tower with a glass observation cabin.
    const tower = (y,h,top,bottom,finish) =>
      draw(new THREE.CylinderGeometry(top,bottom,h,12),matrix.makeTranslation(33,y,-49),finish);
    tower(9.4,18.8,2.17,3.04,porcelain);
    tower(15,.85,2.41,2.45,teal);
    tower(19.87,2.28,5.71,2.17,steel);
    tower(21.23,.49,5.87,5.87,gold);
    tower(22.67,2.42,5.92,5.23,navy);
    tower(24.12,.51,6.34,6.34,silver);
    tower(24.74,.8,3.58,4.76,porcelain);
    for (let i=0; i<12; i++) {
      const a = i*turn/6, dx = Math.sin(a), dz = Math.cos(a);
      tube([33+dx*5.22,21.39,-49+dz*5.22],[33+dx*6,23.94,-49+dz*6],.1,silver);
    }
    for (const dx of [-2,0,2]) tube([33+dx,25,-49],[33+dx,32-Math.abs(dx)*2,-49],.1,coral);
    for (const s of sides) {
      for (let i=0; i<4; i++) {
        const x = s*(37+i*19), z = -29-i*5, h = 7+i%2*4;
        box(x,h/2,z,15,h,11,metal);
        box(x,h,z,15.6,.54,11.5,steel);
        box(x,h-1.42,z,15.14,1.52,11.14,blue);
      }
    }
    for (let i=-7; i<=7; i++) {
      const h = 12 + 6*Math.sin(i*4) + 5*Math.cos(i*1.7);
      draw(new THREE.ConeGeometry(26,h,7),matrix.makeTranslation(i*14,h/2,-82+7*Math.sin(i*3)),0x6895a9);
    }
  }

  terminal();
  hall();
  westWing();
  eastWing();
  apron();
  airfield();
  flush();
  scene.add(map);
  map.updateMatrixWorld(true);
  const lighting = installEnvironment(THREE, scene, map, WORLD_SETTINGS, colliders);
  const world = {
    map, spawn, colliders, floorObjects, lighting, isLoaded: true,
    navigation: navigation(THREE, colliders),
    resetPlayer(player) { player.reset({ position: spawn.clone(), yaw: WORLD_SETTINGS.spawnYaw }); }
  };
  world.ready = Promise.resolve(world);
  return world;
}

// Derive the walkable mask and route clearance from the same solid footprints.
function navigation(THREE, colliders) {
  const width = 52, origin = -26, walkable = new Uint8Array(width*width);
  const obstacles = colliders.map(mesh => new THREE.Box3().setFromObject(mesh))
    .filter(b => b.min.y < 1.96 && b.max.y > .05);
  function hasLineOfSight(a, b, margin = .12) {
    if (Math.max(Math.abs(a.x),Math.abs(b.x)) > 26-margin ||
        Math.max(Math.abs(a.z),Math.abs(b.z)) > 23-margin) return false;
    const dx = b.x-a.x, dz = b.z-a.z;
    const left = Math.min(a.x,b.x)-margin, right = Math.max(a.x,b.x)+margin;
    const near = Math.min(a.z,b.z)-margin, far = Math.max(a.z,b.z)+margin;
    for (const { min, max } of obstacles) {
      if (min.x >= right || max.x <= left || min.z >= far || max.z <= near) continue;
      if (!dx || !dz) return false;
      const x1 = (min.x-margin-a.x)/dx, x2 = (max.x+margin-a.x)/dx;
      const z1 = (min.z-margin-a.z)/dz, z2 = (max.z+margin-a.z)/dz;
      if (Math.max(0, Math.min(x1,x2), Math.min(z1,z2)) < Math.min(1, Math.max(x1,x2), Math.max(z1,z2))) return false;
    }
    return true;
  }
  for (let i=0; i<walkable.length; i++) {
    const p = { x: origin+i%width+.5, z: origin+Math.floor(i/width)+.5 };
    if (hasLineOfSight(p,p,.48)) walkable[i] = 1;
  }
  return { grid: { width, origin, cellSize: 1, walkable }, hasLineOfSight };
}
