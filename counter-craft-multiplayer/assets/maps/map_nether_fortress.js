// Nether Fortress · G55 multiplayer world module, with original procedural pixel art.
// Place in assets/maps and add this entry to gameConfig.js maps.items:
// { id: "map_nether_fortress", name: "Nether Fortress", load: () => import("./assets/maps/map_nether_fortress.js") }
export const WORLD_SETTINGS = {
  spawn: [-18.5, 1.75, -6.5],
  spawnYaw: -Math.PI * 0.63,
  lighting: {
    hemisphereSky: 0xffe7e1, hemisphereGround: 0xc7a0ae, hemisphereIntensity: 1.95,
    sunColor: 0xffd3ab, sunIntensity: 2.15, sunPosition: [-24, 42, 31]
  }
};

const BANK = 6, OUTER = 22, END = 17;
const BRIDGES = [-9, 9], BRIDGE_HALF = 2.65;
const GALLERY_HALF = 2.5, GALLERY_Y = -1.35, LAVA_Y = -7.8;

function makeMaterials(T) {
  const materials = {};
  let seed = 0x6e37;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const size = 32;
  const chips = Array.from({length: size*size}, random);
  const grain = (x, y) => chips[(y&31)*32 + (x&31)] - 0.5;
  const shade = (rgb, amount) => rgb.map(v => v + amount);
  function tile(name, scale, paint, emissive = false, pixelsPerTile = size) {
    const pixels = new Uint8ClampedArray(pixelsPerTile*pixelsPerTile*4);
    for (let y=0; y<pixelsPerTile; y++) for (let x=0; x<pixelsPerTile; x++) {
      pixels.set([...paint(x,y), 255], (y*pixelsPerTile+x)*4);
    }
    const map = new T.DataTexture(new Uint8Array(pixels.buffer), pixelsPerTile, pixelsPerTile);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace; map.magFilter = T.NearestFilter;
    map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter;
    map.anisotropy = 2; map.needsUpdate = true;
    const mat = emissive ? new T.MeshBasicMaterial({map}) : new T.MeshLambertMaterial({map});
    mat.name = name; mat.userData.tileSize = scale; materials[name] = mat;
  }
  function masonry(name, rgb, scale, course, length) {
    tile(name, scale, (x,y) => {
      const row = Math.floor(y/course), shift = (row%2)*length/2;
      const seamX = (x+shift)%length, seamY = y%course;
      const brick = Math.floor((x+shift)/length) % (32/length);
      const variation = 14*grain(brick+row*5, row+7);
      if (seamX===0 || seamY===0) return shade(rgb, -20+grain(x,y)*7);
      return shade(rgb, variation + (seamY===1 ? 9 : 0) + (seamY===course-1 ? -6 : 0)
        + grain(x>>1,y>>1)*9 + grain(x,y)*6);
    });
  }
  masonry("nether_brick", [102,53,68], 1.85, 8, 16);
  masonry("red_brick", [141,58,67], 1.85, 8, 16);
  masonry("dark_trim", [75,45,57], 1.85, 8, 16);
  masonry("paving", [136,96,102], 2.5, 16, 16);
  masonry("ash_tile", [97,81,94], 2.5, 16, 16);
  tile("basalt", 1.9, (x,y) => shade([83,77,88],
    grain(x>>1,1)*29 + grain(x>>1,y>>2)*14 + grain(x,y)*7));
  tile("rack", 2.7, (x,y) => {
    const patches = grain(x>>2,y>>2)*35 + grain(x>>1,y>>1)*24;
    return shade([117,54,61], patches + grain(x,y)*15);
  });
  tile("soul_sand", 1.6, (x,y) => shade([101,73,63],
    grain(x>>2,y>>2)*36 + grain(x>>1,y>>1)*19 + grain(x,y)*7));
  tile("black_iron", 1.4, (x,y) => shade([57,51,61],
    ((x%16===0 || y%16===0) ? 12 : 0) + grain(x>>1,y>>1)*10));
  tile("wart", 1.15, (x,y) => shade([173,49,62],
    grain(x>>1,y>>1)*27 + (y%8===1 ? 12 : 0)));
  // A seamless, pixel-stepped current with broad orange swirls. The longer
  // repeat on the lava lake keeps the open space from reading as a tiled grid.
  const lavaColors = [[255,198,78],[255,166,50],[250,128,36],[238,97,30],[220,74,33]];
  tile("lava", 14.5, (x,y) => {
    const u=x*Math.PI/32, v=y*Math.PI/32;
    const flow = 0.58*Math.sin(2*u + 1.52*Math.sin(v) + 0.76*Math.cos(2*v))
      + 0.35*Math.cos(3*v - 1.15*Math.sin(u+v))
      + 0.23*Math.sin(4*u-v+Math.cos(3*v)) + 0.15*grain(x>>1,y>>1);
    const band = flow>0.72 ? 0 : flow>0.29 ? 1 : flow>-0.13 ? 2 : flow>-0.61 ? 3 : 4;
    return shade(lavaColors[band],grain(x,y)*5);
  },true,64);
  tile("lavafall", 3.5, (x,y) => {
    const heat = Math.sin((x+Math.round(Math.sin(y*Math.PI/16)*1.2))*Math.PI/8) + grain(x>>1,y>>3)*0.65;
    return lavaColors[heat>0.85 ? 0 : heat>0.24 ? 1 : heat> -0.42 ? 2 : 3];
  },true);
  tile("glowstone", 1.1, (x,y) => {
    const mottling=grain(x>>2,y>>2)+0.55*grain(x>>1,y>>1);
    return mottling>0.22 ? [255,219,142] : mottling>-0.13 ? [255,185,89] : [219,134,61];
  },true);
  for (const [name,color,emissive] of [
    ["brass",0xba844c,false],["ember",0xffaa47,true],["soul",0x64e5de,true],
    ["soul_cloth",0x377578,false],["crimson_cloth",0x923e46,false],["quartz",0xd6b5aa,false]
  ]) {
    const mat = emissive ? new T.MeshBasicMaterial({color}) : new T.MeshLambertMaterial({color});
    mat.name=name; mat.userData.tileSize=1; materials[name]=mat;
  }
  return materials;
}

// Bake visible cuboids by material. UVs stay in world units on long causeways.
function meshBuilder(T, root) {
  const materials=makeMaterials(T), batches=new Map(), cube=new T.BoxGeometry(1,1,1);
  const pos=cube.attributes.position, norm=cube.attributes.normal;
  function box(x,y,z,w,h,d,side,cap=side,shadow=true) {
    if (w<=0 || h<=0 || d<=0) throw new Error("Fortress cuboids require positive dimensions.");
    for (const group of cube.groups) {
      const first=cube.index.getX(group.start);
      const nx=norm.getX(first), ny=norm.getY(first), nz=norm.getZ(first);
      const name=ny>0 ? cap : side, material=materials[name];
      const cast=shadow && !material.isMeshBasicMaterial;
      const key=name+(cast ? "+":"-");
      let batch=batches.get(key);
      if (!batch) {
        batch={material,cast,p:[],n:[],uv:[],index:[]}; batches.set(key,batch);
      }
      const offset=batch.p.length/3, scale=material.userData.tileSize;
      // A BoxGeometry group contains one face with four contiguous vertices.
      const base=group.materialIndex*4;
      for (let i=base; i<base+4; i++) {
        const vx=x+pos.getX(i)*w, vy=y+(pos.getY(i)+0.5)*h, vz=z+pos.getZ(i)*d;
        batch.p.push(vx,vy,vz); batch.n.push(nx,ny,nz);
        batch.uv.push((nx ? vz : vx)/scale, (ny ? -vz : vy)/scale);
      }
      for (let i=group.start; i<group.start+group.count; i++) batch.index.push(offset+cube.index.getX(i)-base);
    }
  }
  function finish() {
    for (const {material,cast,p,n,uv,index} of batches.values()) {
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
      geo.setAttribute("normal",new T.Float32BufferAttribute(n,3));
      geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2)); geo.setIndex(index);
      geo.computeBoundingSphere();
      const mesh=new T.Mesh(geo,material);
      mesh.name="Fortress · "+material.name; mesh.castShadow=cast; mesh.receiveShadow=!material.isMeshBasicMaterial;
      root.add(mesh);
    }
    batches.clear();
  }
  return {box,finish,cube};
}

export function createWorld({THREE:T,scene}) {
  const map=new T.Group(); map.name="Nether Fortress"; scene.add(map);
  scene.background=new T.Color(0x573142); scene.fog=new T.Fog(0x75404a,38,101);
  const {box,finish,cube}=meshBuilder(T,map);
  const hidden=new T.MeshBasicMaterial({visible:false});
  const colliders=[], floorObjects=[], floors=[], obstacles=[];
  function collider(name,parts,ground=false) {
    let mesh;
    if (parts.length===1) {
      const [x,y,z,w,h,d]=parts[0];
      mesh=new T.Mesh(cube,hidden); mesh.position.set(x,y+h/2,z); mesh.scale.set(w,h,d);
    } else {
      const vertices=cube.attributes.position, positions=[], indices=[];
      for (const [x,y,z,w,h,d] of parts) {
        const offset=positions.length/3;
        for (let i=0;i<vertices.count;i++) positions.push(x+vertices.getX(i)*w,y+(vertices.getY(i)+0.5)*h,z+vertices.getZ(i)*d);
        for (const index of cube.index.array) indices.push(offset+index);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(positions,3)); geo.setIndex(indices);
      geo.computeBoundingBox(); geo.computeBoundingSphere(); mesh=new T.Mesh(geo,hidden);
    }
    mesh.name=name; map.add(mesh); colliders.push(mesh);
    if (ground) floorObjects.push(mesh);
    else for (const [x,y,z,w,h,d] of parts) {
      // Only walk-height structure participates in the spawn visibility queries.
      if (y>4.0 || y+h<GALLERY_Y+0.1) continue;
      obstacles.push({left:x-w/2,right:x+w/2,near:z-d/2,far:z+d/2,bottom:y,top:y+h});
    }
  }
  // Keep precise holes in arches, fences and windows. One compound collider per
  // straight section is sufficient for player movement, shot rays and ragdolls.
  function assembly(name,build) {
    const parts=[];
    function piece(x,y,z,w,h,d,side,cap=side) {
      box(x,y,z,w,h,d,side,cap); parts.push([x,y,z,w,h,d]);
    }
    build(piece); collider(name,parts);
  }
  function solid(x,y,z,w,h,d,side,name,cap=side) {
    box(x,y,z,w,h,d,side,cap);
    collider(name,[[x,y,z,w,h,d]]);
  }
  function deck(left,right,near,far,y,surface,name) {
    const x=(left+right)/2,z=(near+far)/2,w=right-left,d=far-near;
    box(x,y-0.62,z,w,0.62,d,"nether_brick",surface);
    collider("G55FLR_"+name,[[x,y-0.62,z,w,0.62,d]],true);
    floors.push({left,right,near,far,y});
  }
  function axis(dir,fixed,along,y,span,h,thickness,mat,cap,put=box) {
    if (dir==="x") put(along,y,fixed,span,h,thickness,mat,cap);
    else put(fixed,y,along,thickness,h,span,mat,cap);
  }
  function bridgeEdge(dir,fixed,start,end,label) {
    const length=end-start, mid=(start+end)/2;
    assembly(label,(put)=>{
      const beam=(along,y,span,h,t,mat,cap=mat)=>axis(dir,fixed,along,y,span,h,t,mat,cap,put);
      beam(mid,0,length,0.83,0.48,"nether_brick","red_brick");
      beam(mid,0.83,length,0.15,0.52,"dark_trim");
      beam(mid,1.27,length,0.23,0.23,"dark_trim");
      beam(mid,2.12,length,0.62,0.29,"dark_trim","red_brick");
      const bays=Math.ceil(length/2.6);
      for(let i=0;i<=bays;i++) {
        const p=start+0.21+(length-0.42)*i/bays;
        beam(p,0.96,0.35,1.84,0.39,"nether_brick");
        beam(p,2.78,0.46,0.17,0.48,"red_brick");
      }
    });
  }
  function battlement(dir,fixed,start,end,label) {
    const len=end-start,mid=(end+start)/2;
    assembly(label,(put)=>{
      const beam=(p,y,w,h,d,mat)=>axis(dir,fixed,p,y,w,h,d,mat,mat,put);
      beam(mid,0,len,2.68,0.78,"nether_brick");
      beam(mid,2.68,len,0.19,0.90,"red_brick");
      const bays=Math.max(1,Math.floor(len/2.35));
      for(let i=0;i<bays;i++) {
        const p=start+(i+0.5)*len/bays;
        beam(p,2.87,1.02,0.77,0.76,"nether_brick");
      }
    });
  }

  function foundations() {
    for (const sign of [-1,1]) {
      const span=(a,b)=>sign<0 ? [-b,-a] : [a,b];
      deck(...span(11,OUTER),-END,END,0,"paving","OuterCourt");
      deck(...span(BANK,11),-END,-GALLERY_HALF,0,"paving","NorthApron");
      deck(...span(BANK,11),GALLERY_HALF,END,0,"paving","SouthApron");
      for(let i=0;i<5;i++) {
        deck(...span(BANK+i,BANK+i+1),-GALLERY_HALF,GALLERY_HALF,
          GALLERY_Y+(i+1)*(-GALLERY_Y/6),"ash_tile","GalleryStair");
      }
      // These brick piers drop into lava well below player space.
      for(const z of [-14,-8,0,8,14]) {
        const x=sign*18.5;
        box(x,LAVA_Y-0.5,z,2.25,-LAVA_Y+0.2,2.5,"nether_brick");
        box(x,-3.1,z,3.1,1.0,3.25,"red_brick");
        box(x,-2.1,z,4.1,1.15,3.9,"nether_brick");
        box(x,-0.95,z,4.8,0.34,4.75,"dark_trim");
        if (z!==0) {
          box(sign*7.25,LAVA_Y-0.4,z,1.9,-LAVA_Y-0.3,1.95,"nether_brick");
          box(sign*7.25,-2.2,z,2.5,1.6,2.85,"dark_trim");
        }
      }
      battlement("z",sign*(OUTER-0.37),-END,END,"Outer court wall");
      for(const endSign of [-1,1]) {
        const [lo,hi]=span(BANK,OUTER);
        battlement("x",endSign*(END-0.37),lo,hi,"Court end wall");
      }
      for(const endSign of [-1,1]) {
        const px=sign*(OUTER-0.61),pz=endSign*(END-0.61),h=sign===endSign?4.6:3.85;
        assembly("Corner buttress",put=>{
          put(px,0,pz,1.53,h,1.53,"nether_brick");
          put(px,h,pz,1.72,0.3,1.72,"red_brick");
          put(px,h+0.3,pz,1.08,0.42,1.08,"dark_trim");
        });
        box(px,LAVA_Y-0.2,pz,1.8,-LAVA_Y-0.3,1.8,"nether_brick");
        box(px,-2.5,pz,2.3,1.9,2.3,"dark_trim");
      }
      // Only openings leading to an actual crossing interrupt the gorge edge.
      for(const [a,b] of [[-END,-9-BRIDGE_HALF],[-9+BRIDGE_HALF,-GALLERY_HALF],
        [GALLERY_HALF,9-BRIDGE_HALF],[9+BRIDGE_HALF,END]]) {
        bridgeEdge("z",sign*(BANK+0.19),a,b,"Gorge fence");
      }
    }
    for(const z of BRIDGES) {
      deck(-BANK,BANK,z-BRIDGE_HALF,z+BRIDGE_HALF,0,"ash_tile","BridgeDeck");
      for(const side of [-1,1]) {
        bridgeEdge("x",z+side*(BRIDGE_HALF-0.19),-BANK,BANK,"Bridge parapet");
        box(0,-0.94,z+side*(BRIDGE_HALF-0.17),12,0.38,0.47,"red_brick");
        for (const sign of [-1,1]) for(let step=0;step<4;step++) {
          const width=1.25+step*0.75;
          box(sign*(BANK-width/2),-4.4+step*0.87,z+side*2.15,
            width,0.88,0.8,"nether_brick");
        }
      }
      for(const x of [-4.45,4.45]) box(x,LAVA_Y-0.3,z,1.65,-4.3-LAVA_Y+0.3,4.9,"nether_brick");
      for(const side of [-1,1]) {
        box(0,0.005,z+side*1.68,11.95,0.009,0.2,"red_brick");
        for(const x of [-4.4,0,4.4]) box(x,0.016,z+side*1.68,0.37,0.008,0.2,"brass");
      }
    }
    deck(-BANK,BANK,-GALLERY_HALF,GALLERY_HALF,GALLERY_Y,"ash_tile","LowerArcade");
  }
  function lowerArcade() {
    for(const sign of [-1,1]) {
      const z=sign*(GALLERY_HALF-0.16);
      assembly("Arcade window wall",put=>{
        put(0,GALLERY_Y,z,12,1.55,0.36,"nether_brick","red_brick");
        put(0,1.05,z,12,1.48,0.36,"nether_brick");
        for(const x of [-5.8,-3.2,0,3.2,5.8]) put(x,0.2,z,0.48,0.85,0.38,"dark_trim");
      });
      for(const bank of [-1,1]) {
        solid(bank*8.1,GALLERY_Y-0.25,sign*(GALLERY_HALF+0.1),4.2,1.67,0.22,
          "dark_trim","Stair retaining wall");
      }
    }
    assembly("Arcade vault",put=>{
      put(0,2.53,0,12.35,0.48,5.3,"nether_brick","red_brick");
      for(const z of [-2.62,2.62]) put(0,2.47,z,12.52,0.35,0.23,"dark_trim");
      for(const x of [-5.8,0,5.8]) put(x,2.28,0,0.4,0.25,4.7,"red_brick");
      put(0,3.01,0,12.05,0.25,3.87,"dark_trim","ash_tile");
      put(0,3.26,0,11.9,0.22,2.45,"nether_brick","ash_tile");
    });
    for(const sign of [-1,1]) {
      const x=sign*2.2,z=sign*1.63;
      solid(x,GALLERY_Y,z,0.8,2.68,1.66,"red_brick","Arcade screen","dark_trim");
      box(x,GALLERY_Y+1.85,z-sign*0.84,0.34,0.15,0.045,"ember");
    }
    for(const x of [-4.2,0,4.2]) {
      box(x,3.48,0,1.55,0.10,0.92,"dark_trim");
      box(x,3.58,0,1.29,0.025,0.66,"glowstone");
      for(const dx of [-0.39,0,0.39]) box(x+dx,3.605,0,0.13,0.08,0.76,"black_iron");
      box(x,2.44,0,0.68,0.09,0.74,"glowstone");
      for(const z of [-1.8,1.8]) box(x,GALLERY_Y+0.003,z,0.76,0.008,0.2,"brass");
    }
  }

  function lantern(x,top,z,kind,size=0.68) {
    const bulb=kind==="soul" ? "soul" : "glowstone";
    box(x,top-0.54,z,0.11,0.54,0.11,"black_iron");
    box(x,top-0.63,z,size+0.14,0.12,size+0.14,"dark_trim");
    box(x,top-0.63-size,z,size,size,size,bulb);
    for(const dx of [-1,1]) for(const dz of [-1,1]) {
      box(x+dx*(size/2-0.035),top-0.63-size,z+dz*(size/2-0.035),
        0.09,size,0.09,"black_iron");
    }
    box(x,top-0.75-size,z,size+0.12,0.12,size+0.12,"dark_trim");
  }
  // The two large gateways stand on opposite banks. Their corbelled
  // openings and lit keystones give each bridge a distinct approach.
  function gate(bank,z,tall) {
    const x=bank*(tall ? 8.75 : 9.15), soul=z>0, height=tall ? 6.85 : 3.45;
    const color=soul ? "soul" : "ember";
    for(const sign of [-1,1]) {
      const pz=z+sign*3.28;
      assembly("Gate pier",put=>{
        put(x,0,pz,2.45,0.58,1.6,"dark_trim");
        put(x,0.58,pz,1.91,height-0.92,1.2,"nether_brick");
        put(x,height-0.34,pz,2.25,0.34,1.52,"red_brick");
        if(tall) {
          put(x,height,pz,1.67,1.36,1.08,"nether_brick");
          put(x,height+1.36,pz,1.93,0.33,1.35,"dark_trim");
          put(x,height+1.69,pz,1.19,0.5,0.95,"red_brick");
        } else {
          put(x,height,pz,1.02,0.48,0.88,"dark_trim");
        }
      });
      for(const facing of [-1,1]) {
        const px=x+facing*0.97;
        box(px,1.08,pz,0.07,1.76,0.52,soul?"soul_cloth":"crimson_cloth");
        box(px+facing*0.045,1.62,pz,0.055,0.70,0.13,color);
        box(px+facing*0.046,1.83,pz,0.056,0.22,0.30,color);
      }
      if(!tall) {
        const y=height+0.48, flame=soul ? "soul" : "ember";
        box(x,y,pz,1.04,0.15,0.96,"black_iron");
        box(x,y+0.15,pz,0.67,0.37,0.63,flame);
        box(x-0.12,y+0.52,pz-0.06,0.28,0.25,0.33,flame);
        box(x+0.13,y+0.52,pz+0.09,0.20,0.41,0.23,flame);
      }
    }
    if(!tall) return;
    // Overhead pieces have their own bounds so spawning can use the open arch.
    assembly("Stepped gateway arch",put=>{
      for(const sign of [-1,1]) {
        put(x,3.65,z+sign*2.66,2.03,0.64,1.12,"red_brick");
        put(x,4.29,z+sign*2.35,2.06,0.65,1.75,"red_brick");
        put(x,4.94,z+sign*1.9,2.04,0.6,2.6,"red_brick");
      }
      put(x,5.54,z,2.04,0.85,6.5,"nether_brick");
      put(x,6.39,z,2.32,0.28,7.03,"dark_trim");
      for(const offset of [-2.05,0,2.05]) put(x,6.67,z+offset,1.82,0.58,0.78,"red_brick");
    });
    for(const facing of [-1,1]) {
      const px=x+facing*1.05;
      box(px,5.67,z,0.14,0.52,0.74,"brass");
      box(px+facing*0.08,5.79,z,0.07,0.28,0.44,color);
    }
    lantern(x,5.54,z,soul?"soul":"amber",0.55);
  }
  function blazeCourt() {
    const x=-16.15,z=0.4;
    // Open watchtower. The iron cage and gilded rods are static decoration.
    for(const dx of [-2.85,2.85]) for(const dz of [-2.8,2.8]) {
      const px=x+dx,pz=z+dz;
      assembly("Blaze tower pier",put=>{
        put(px,0,pz,1.17,0.55,1.17,"dark_trim");
        put(px,0.55,pz,0.86,7.13,0.86,"nether_brick");
        put(px,3.55,pz,1.05,0.27,1.05,"red_brick");
        put(px,7.68,pz,1.32,0.41,1.32,"red_brick");
        put(px,8.09,pz,0.95,1.08,0.95,"nether_brick");
      });
    }
    assembly("Blaze tower crown",put=>{
      for(const s of [-1,1]) {
        put(x,6.3,z+s*2.8,5.7,1.02,0.57,"nether_brick");
        put(x+s*2.85,6.3,z,0.57,1.02,5.6,"nether_brick");
        put(x,7.32,z+s*2.81,6.5,0.38,0.84,"dark_trim");
        put(x+s*2.86,7.32,z,0.84,0.38,5.5,"dark_trim");
        for(const along of [-1.45,0,1.45]) {
          put(x+along,7.7,z+s*2.8,0.72,0.62,0.52,"red_brick");
          put(x+s*2.85,7.7,z+along,0.53,0.62,0.72,"red_brick");
        }
      }
    });
    solid(x,0,z,2.5,0.76,2.5,"dark_trim","Spawner plinth","ash_tile");
    assembly("Blaze cage",put=>{
      put(x,0.76,z,1.85,0.2,1.85,"black_iron");
      put(x,2.7,z,1.85,0.18,1.85,"black_iron");
      for(const side of [-1,1]) for(const t of [-0.82,-0.28,0.28,0.82]) {
        put(x+t,0.96,z+side*0.83,0.08,1.74,0.08,"black_iron");
        if(Math.abs(t)<0.5) put(x+side*0.83,0.96,z+t,0.08,1.74,0.08,"black_iron");
      }
      for(const s of [-1,1]) {
        put(x,1.78,z+s*0.84,1.74,0.09,0.09,"black_iron");
        put(x+s*0.84,1.78,z,0.09,0.09,1.74,"black_iron");
      }
    });
    box(x,1.88,z,0.49,0.39,0.49,"glowstone");
    for(let i=0;i<7;i++) {
      const ang=i*Math.PI*2/7;
      box(x+0.46*Math.cos(ang),1.2+(i%3)*0.16,z+0.46*Math.sin(ang),0.13,0.53,0.13,"ember");
    }
    for(const dz of [-2.8,2.8]) lantern(x,6.3,z+dz,"amber",0.50);
  }
  function wartCourt() {
    for(const sign of [-1,1]) {
      const x=15.65,z=sign*3.45;
      solid(x,0,z,4.15,0.48,2.35,"nether_brick","Wart bed","soul_sand");
      for(const dz of [-1.12,1.12]) box(x,0.48,z+dz,4.18,0.13,0.16,"dark_trim");
      for(let i=0;i<6;i++) for(let j=0;j<3;j++) {
        const px=x-1.65+i*0.64, pz=z-0.67+j*0.64, h=0.31+((i*3+j*7)%5)*0.075;
        box(px,0.49,pz,0.15,h,0.16,"wart");
        box(px-0.03,0.49+h*0.55,pz,0.34,0.21,0.29,"wart","red_brick");
        if((i+j)%2===0) box(px+0.13,0.54,pz+0.13,0.2,0.32,0.18,"wart");
      }
    }
    // A broken arcade marks the garden, with wide exits along the east wall.
    for(const z of [-5.4,0,5.4]) {
      assembly("Cloister column",put=>{
        const h=z===0 ? 2.98 : 4.9;
        put(19.3,0,z,1.22,0.47,1.22,"dark_trim");
        put(19.3,0.47,z,0.9,h-0.47,0.9,"basalt");
        put(19.3,h,z,1.22,0.3,1.22,"red_brick");
      });
    }
    assembly("Broken cloister arch",put=>{
      put(19.3,4.15,-4.58,1.08,0.63,1.62,"red_brick");
      put(19.3,4.78,-4.05,1.24,0.67,2.72,"nether_brick");
      put(19.3,4.78,4.91,1.24,0.55,1.2,"nether_brick");
    });
  }
  function coverScreens() {
    for(const [x,z,dir] of [[-14.2,-9.3,"z"],[14.2,9.3,"z"],[-14.8,12.6,"x"],[14.8,-12.6,"x"]]) {
      const fixed=dir==="x" ? z : x, mid=dir==="x" ? x : z;
      assembly("Courtyard screen",put=>{
        const layer=(along,y,w,h,d,mat)=>axis(dir,fixed,along,y,w,h,d,mat,mat,put);
        layer(mid,0,3.5,2.62,0.73,"nether_brick");
        layer(mid,2.62,3.65,0.24,0.88,"red_brick");
        layer(mid-1.32,2.86,0.78,0.76,0.74,"dark_trim");
        layer(mid+1.32,2.86,0.78,0.76,0.74,"dark_trim");
      });
    }
  }

  function cavern() {
    // The lava is a static textured surface below the level. All distant
    // terrain and lavafalls are batched scenery and own no physics or lights.
    box(0,LAVA_Y-0.15,0,235,0.15,235,"lava","lava",false);
    const views=[[1,0],[0,1],[-1,0],[0,-1]];
    function ridge(dir,along,dist,y,length,h,depth,mat,cap=mat) {
      const [cx,cz]=views[dir];
      box(cx*dist-cz*along,y,cz*dist+cx*along,cz ? length : depth,h,cz ? depth : length,mat,cap,false);
    }
    for(let side=0;side<4;side++) {
      for(let i=0;i<8;i++) {
        const along=-56+i*16, id=(i*7+side*13)%19, dist=54+id%7;
        const length=18+id%5;
        ridge(side,along,dist,LAVA_Y-1,length,8+id%6,15,"rack");
        ridge(side,along-1,dist+4,-1.2,length-2,10+id%9,13,"rack");
        ridge(side,along+2,dist+6,7,length-5,5+id%10,10,"rack");
        if((i+2*side)%5===3 || (side===0 && i===4)) {
          const ledge = LAVA_Y-1+8+id%6, upper = -1.2+10+id%9;
          const outerFace=dist-7.54, upperFace=dist-2.55;
          ridge(side,along,upperFace,ledge,1.6,upper-ledge+0.03,0.24,"lavafall","lava");
          ridge(side,along,(outerFace+upperFace)/2,ledge+0.028,2.05,0.06,upperFace-outerFace+0.15,"lava");
          ridge(side,along,outerFace-0.1,LAVA_Y,1.94,ledge-LAVA_Y+0.09,0.29,"lavafall","lava");
        }
        if((i+side)%3===0) {
          const h=12+id%9;
          ridge(side,along+3,dist,h,7.7,1.6,9,"rack");
          ridge(side,along+3,dist-3.2,h-1.6,2.1,1.8,2.3,"rack");
          ridge(side,along+3.1,dist-3.6,h-2.25,1.1,0.7,1.3,"glowstone");
        }
      }
    }
    for(const [x,z,h] of [[-30,-17,8],[-32,-12,5],[28,-21,7],[31,-24,12],[31,14,6],
      [-29,16,7],[-33,18,11],[-28,20,5],[8,-29,5],[12,-32,7],[13,30,6],[-17,33,7]]) {
      box(x,LAVA_Y-0.3,z,3.2,h,3.3,"basalt","ash_tile",false);
      box(x+0.3,LAVA_Y+h-0.3,z,1.9,1.5,1.82,"basalt","ash_tile",false);
    }
    // Remains of another viaduct on the far skyline, separated by open lava.
    for(const [x,z,h] of [[-14,-30,6],[-7,-30,6],[-1,-30,5],[28,4,4.5],[28,10,4.5]]) {
      box(x,LAVA_Y,z,1.48,h+3.6,1.8,"nether_brick","red_brick",false);
    }
    box(-10.5,1.7,-30,9.6,0.74,2.5,"dark_trim","nether_brick",false);
    box(-13.8,2.44,-30,3,0.6,2.3,"red_brick","red_brick",false);
    box(28,0.25,7,2.15,0.67,8,"nether_brick","red_brick",false);
    for(const [x,z] of [[-24.5,-18.5],[25,12],[28,-19],[-31,13],[-25,22]]) {
      box(x,LAVA_Y-0.1,z,4.8,1.8,4.1,"rack","rack",false);
      for(let i=0;i<5;i++) box(x+(i%3)*0.43-0.4,LAVA_Y+1.69,z+Math.floor(i/3)*0.42,
        0.32,0.05,0.2,"quartz","quartz",false);
    }
  }
  foundations(); lowerArcade();
  gate(-1,-9,true); gate(1,-9,false); gate(1,9,true); gate(-1,9,false);
  blazeCourt(); wartCourt(); coverScreens(); cavern();
  finish(); map.updateMatrixWorld(true);
  const spawn=new T.Vector3(...WORLD_SETTINGS.spawn);
  const world={
    map,colliders,floorObjects,spawn,lighting:WORLD_SETTINGS.lighting,isLoaded:true,
    navigation:spawnNavigation(floors,obstacles),
    resetPlayer(player){player.reset({position:spawn.clone(),yaw:WORLD_SETTINGS.spawnYaw});}
  };
  world.ready=Promise.resolve(world);
  return world;
}

function spawnNavigation(floors,obstacles) {
  function floorAt(x,z) {
    const found=floors.find(f=>x>=f.left && x<f.right && z>=f.near && z<f.far);
    return found?.y;
  }
  const width=46,origin=-23,cellSize=1,walkable=new Uint8Array(width*width);
  const radius=0.55;
  for(let iz=0;iz<width;iz++) for(let ix=0;ix<width;ix++) {
    const x=origin+ix+0.5,z=origin+iz+0.5,y=floorAt(x,z);
    // The safe spawn pool spans both courts through the covered arcade. Open
    // bridge decks are routes for live players, never random starting positions.
    if(y===undefined || (Math.abs(x)<11 && Math.abs(z)>GALLERY_HALF-0.5)) continue;
    if(Math.abs(x)>OUTER-1 || Math.abs(z)>END-1) continue;
    const blocked=obstacles.some(b=>b.bottom<y+1.95 && b.top>y+0.04 &&
      x>b.left-radius && x<b.right+radius && z>b.near-radius && z<b.far+radius);
    if(!blocked) walkable[iz*width+ix]=1;
  }
  function hasLineOfSight(a,b,margin=0.12) {
    const floorA=floorAt(a.x,a.z),floorB=floorAt(b.x,b.z);
    if(floorA===undefined || floorB===undefined) return false;
    // The shared spawner passes feet for grid travel and remote eye positions
    // for exposure tests. Resolve both heights against the local deck.
    const moving=margin>=0.4;
    const ay=moving ? floorA+0.95 : Math.max(a.y,floorA+1.65);
    const by=moving ? floorB+0.95 : Math.max(b.y,floorB+1.65);
    const dx=b.x-a.x,dy=by-ay,dz=b.z-a.z;
    for(const wall of obstacles) {
      let near=0,far=1;
      if(!clip(a.x,dx,wall.left-margin,wall.right+margin)) continue;
      if(!clip(a.z,dz,wall.near-margin,wall.far+margin)) continue;
      if(clip(ay,dy,wall.bottom,wall.top)) return false;
      function clip(start,delta,low,high) {
        if(!delta) return start>low && start<high;
        const t0=(low-start)/delta,t1=(high-start)/delta;
        near=Math.max(near,Math.min(t0,t1)); far=Math.min(far,Math.max(t0,t1));
        return near<far;
      }
    }
    return true;
  }
  return {grid:{width,origin,cellSize,walkable},hasLineOfSight};
}
