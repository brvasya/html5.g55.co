import { installEnvironment } from "./environment.js";

// Sunwell • A caravan market around a public water pavilion.
// The covered souk is west (-X), the palm garden east, the city gate north (-Z).
export const WORLD_SETTINGS = {
  seed: 71093, spawn: [2.5, 1.75, 16.5], spawnYaw: .15,
  sky: {
    name: "High desert", top: 0x2877b9, mid: 0x65b6ed, horizon: 0xffe7c0,
    fogColor: 0xf3dfc9, fogNear: 22, fogFar: 104,
    cover: .48, stretch: .96, glow: .78, disc: .95
  },
  lighting: {
    hemisphereSky: 0xd7ecff, hemisphereGround: 0xe8c6ae, hemisphereIntensity: 2.12,
    sunColor: 0xfff2d1, sunIntensity: 2.75, sunPosition: [32, 49, 23]
  },
  rooms: [
    { bounds: [-17, 0, 10, 15.8, 4.08], color: 0xffe4bb, intensity: 1.32, feather: 1.25,
      lamps: [[-16, -5], [-16, 0], [-16, 5]], radius: 3.9, glow: .85 },
    { bounds: [0, -15.5, 6, 6, 5.6], color: 0xffebc7, intensity: 1.26,
      lamps: [[0, -15.5]], radius: 3.8, glow: .82 }
  ]
};

export function createWorld({ THREE, scene }) {
  const map = new THREE.Group();
  map.name = "Sunwell • Caravan Market";
  const spawn = new THREE.Vector3(...WORLD_SETTINGS.spawn);
  const colliders = [], floorObjects = [], blocks = [];
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  let seed = WORLD_SETTINGS.seed;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const { sin, cos, PI, abs, min, max } = Math;
  const half = PI / 2, tau = PI * 2, sides = [-1, 1], white = 0xffffff;

  // A single texture array keeps all stone, fabrics, wood and glazed tiles
  // in the same draw call per visible sector. Layer zero is plain white.
  const layers = [];
  function surface(draw, grain = 0) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
    draw(g);
    const data = g.getImageData(0, 0, 256, 256).data;
    if (grain) for (let i = 0; i < data.length; i += 4) {
      const d = (rand() + rand() - 1) * grain;
      data[i] += d; data[i + 1] += d; data[i + 2] += d;
    }
    layers.push(data);
    return layers.length - 1;
  }
  const paint = (color, layer, span = 1) => [color, layer, span];
  surface(() => {});
  const plaster = surface(g => {
    g.fillStyle = "#fbf8f5"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = i % 3 ? "#75412209" : "#fffcf942";
      const x = rand()*256, y = rand()*256;
      g.fillRect(x, y, 1+rand()*17, 1+rand()*6);
      if (i % 19 === 0) g.fillRect(x, y, 2, rand()*32);
    }
  }, 18);
  const sand = surface(g => {
    g.fillStyle = "#faf6ef"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      const x = rand()*256, y = rand()*256, w = rand()**4*4+.4;
      g.fillStyle = "#72472c48"; g.fillRect(x, y, w, .56*w);
      g.fillStyle = "#ffffffb0"; g.fillRect(x, y+.55*w, w, .35*w);
    }
  }, 24);
  function masonry(w, h, shift) {
    return surface(g => {
      g.fillStyle = "#bfae9d"; g.fillRect(0,0,256,256);
      for (let y = 0; y < 256; y += h) {
        for (let x = -((y/h)%2)*shift; x < 256; x += w) {
          const v = 235+rand()*19;
          g.fillStyle = "rgb("+v+","+(v-2)+","+(v-6)+")";
          g.fillRect(x+1, y+1, w-1, h-1);
          g.fillStyle = "#ffffffba"; g.fillRect(x+1, y+1, w-1, 1);
          g.fillStyle = "#88634b26"; g.fillRect(x+1, y+h-2, w-1, 2);
          for (let j=0; j<8; j++) {
            g.fillStyle = "#755b4222"; g.fillRect(x+rand()*w, y+rand()*h, 2, 1);
          }
        }
      }
    }, 16);
  }
  const blocksTex = masonry(64,32,32), flagstones = masonry(32,32,0);
  const boards = surface(g => {
    for (let x = 0; x < 256; x += 32) {
      const shade = 205+rand()*50;
      g.fillStyle = "rgb("+shade+","+shade+","+shade+")"; g.fillRect(x,0,32,256);
      g.fillStyle = "#543622b0"; g.fillRect(x,0,1.5,256);
      g.fillStyle = "#ffffffa2"; g.fillRect(x+2,0,1,256);
      for (let j = 0; j < 44; j++) {
        g.fillStyle = j%2 ? "#835a351f" : "#fff8dc44";
        g.fillRect(x+3+rand()*27, rand()*310-55, rand()*2, rand()*89);
      }
    }
  },13);
  function star(g, x, y, r, color, ratio = .61) {
    g.fillStyle = color; g.beginPath();
    for (let i=0; i<16; i++) {
      const length = i%2 ? r*ratio : r;
      g.lineTo(x+length*cos(PI*i/8),y+length*sin(PI*i/8));
    }
    g.closePath(); g.fill();
  }
  const zellige = surface(g => {
    g.fillStyle = "#105264"; g.fillRect(0,0,256,256);
    for (let x=0; x<=256; x+=64) for (let y=0; y<=256; y+=64) {
      star(g,x,y,31,"#fff3cf"); star(g,x,y,27,"#149599");
      star(g,x,y,16,"#ffd279"); star(g,x,y,11,"#06394e");
      star(g,x+32,y+32,21,"#fbe4ae",.48); star(g,x+32,y+32,15,"#236172",.45);
    }
  }, 11);
  const glazed = surface(g => {
    g.fillStyle = "#274f54"; g.fillRect(0,0,256,256);
    for (let i=0;i<16;i++) for(let j=0;j<16;j++) {
      const v = Math.floor(130+rand()*55);
      g.fillStyle = "rgb(23,"+v+","+(v+3)+")"; g.fillRect(i*16,j*16,15.4,15.4);
      g.fillStyle = "#dcfcf834"; g.fillRect(i*16,j*16,15,2);
    }
  },12);
  const ripple = surface(g => {
    g.fillStyle = "#16afbb"; g.fillRect(0,0,256,256);
    for (let i=0; i<420; i++) {
      const x=rand()*256, y=rand()*256;
      g.strokeStyle = i%3 ? "#b1ffff72" : "#006e9f66"; g.lineWidth = rand()*2+.45;
      g.beginPath(); g.moveTo(x,y); g.lineTo(x+10,y-2); g.lineTo(x+18,y+1); g.stroke();
    }
  }, 12);
  const carpet = surface(g => {
    const rect = (n,col) => { g.fillStyle=col; g.fillRect(n,n,256-2*n,256-2*n); };
    rect(0,"#5d2423"); rect(4,"#eab86d"); rect(7,"#9b3326"); rect(20,"#113f4d");
    rect(24,"#f0c689"); rect(26,"#a83726");
    for (const i of [13,243]) for(let j=13;j<251;j+=16) {
      star(g,i,j,7,"#f0c17a"); star(g,j,i,7,"#f0c17a");
    }
    for (const x of [48,208]) for(const y of [48,208]) {
      star(g,x,y,20,"#ffdb94"); star(g,x,y,14,"#245461");
    }
    star(g,128,128,99,"#e1a857"); star(g,128,128,90,"#123e53");
    star(g,128,128,63,"#edbd78"); star(g,128,128,52,"#b54428");
    star(g,128,128,29,"#f4d89a"); star(g,128,128,18,"#23445a");
    g.fillStyle="#360e181e"; for (let y=0;y<256;y+=3) g.fillRect(0,y,256,1);
  },14);

  const lime = paint(0xffe8c5,plaster,3.4), apricot = paint(0xedb073,plaster,3.4);
  const ochre = paint(0xe19a63,plaster,3.4), rose = paint(0xc97053,plaster,3.4);
  const cream = paint(0xfff1d2,plaster,2.8), clay = paint(0xae573c,plaster,2.5);
  const ashlar = paint(0xe4b183,blocksTex,3.6), stone = paint(0xffdea5,blocksTex,3.4);
  const paving = paint(0xf3d7af,flagstones,4.4), unpaved = paint(0xeac591,sand,3.8);
  const oak = paint(0xad6136,boards,2.0), cedar = paint(0x784128,boards,2.4);
  const indigo = paint(0x22516e,boards,2.2), green = paint(0x197978,boards,2.2);
  const mosaic = paint(white,zellige,1.36), turquoise = paint(white,glazed,2.8);
  const water = paint(white,ripple,2.5), rug = paint(white,carpet);
  const shadow = 0x33232a, brass = 0xf4b754, bronze = 0x734126, glow = paint(0xffda84,-1);
  const ink = 0x153844, red = 0xc6462a, teal = 0x168488, honey = 0xf4a53c;
  const pick = list => list[Math.floor(rand()*list.length)];


  const chunks = new Map(), linearTint = new THREE.Color();
  let contactFaces = null;
  // Local +Z points out from a facade. Solid boxes use quarter turns only.
  let ox=0,oz=0,c=1,s=0;
  function frame(x,z,angle,draw) {
    const old=[ox,oz,c,s], ca=cos(angle),sa=sin(angle);
    ox+=c*x+s*z;oz+=c*z-s*x;
    const nc=c*ca-s*sa;s=s*ca+c*sa;c=nc;
    draw();[ox,oz,c,s]=old;
  }
  const at=(x,y,z)=>[ox+c*x+s*z,y,oz+c*z-s*x];
  function batch(x,z) {
    const key=abs(x)>42||abs(z)>42 ? "skyline" : Math.floor(x/14)+","+Math.floor(z/14);
    let b=chunks.get(key);
    if(!b){b={p:[],n:[],uv:[],rgb:[],idx:[]};chunks.set(key,b);}
    return b;
  }
  function face(points,m,uv=null) {
    const [a,b,d]=points;
    const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],bx=d[0]-a[0],by=d[1]-a[1],bz=d[2]-a[2];
    let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const len=Math.sqrt(nx*nx+ny*ny+nz*nz);
    if(len<1e-8)return;
    nx/=len;ny/=len;nz/=len;
    if(contactFaces) {
      contactFaces.push(...a,...b,...d);
      if(points.length===4)contactFaces.push(...a,...d,...points[3]);
      if (m === null) return; // Collision-only surface, e.g. the continuous stair slope.
    }
    const dst=batch((a[0]+d[0])*.5,(a[2]+d[2])*.5), start=dst.p.length/3;
    const color=typeof m==="number"?m:m[0], layer=typeof m==="number"?0:m[1], scale=typeof m==="number"?1:1/m[2];
    const vertical=abs(ny)<.65, xMajor=abs(nx)>abs(nz);
    // Normalized vertex colors are linear in Three.js. Keep precision in dark tints.
    linearTint.setHex(color);
    const red=Math.round(linearTint.r*65535), green=Math.round(linearTint.g*65535), blue=Math.round(linearTint.b*65535);
    for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i];
      dst.p.push(x,y,z);dst.n.push(nx,ny,nz);
      dst.rgb.push(red,green,blue);
      dst.uv.push(uv?uv[i][0]:(vertical&&xMajor?z:x)*scale,uv?uv[i][1]:(vertical?-y:z)*scale,layer);
    }
    dst.idx.push(start,start+1,start+2);
    if(points.length===4)dst.idx.push(start,start+2,start+3);
  }
  const quadUV=[[0,0],[0,1],[1,1],[1,0]];
  function box(x,y,z,w,h,d,m) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,n=z-d/2,f=z+d/2;
    const A=at(l,b,n),B=at(r,b,n),C=at(r,b,f),D=at(l,b,f);
    const E=at(l,t,n),F=at(r,t,n),G=at(r,t,f),H=at(l,t,f);
    face([E,H,G,F],m);if(b>.003)face([A,B,C,D],m);
    face([D,C,G,H],m);face([B,A,E,F],m);face([A,D,H,E],m);face([C,B,F,G],m);
  }
  function flat(x,z,w,d,m,y=.008,fit=false) {
    face([at(x-w/2,y,z-d/2),at(x-w/2,y,z+d/2),at(x+w/2,y,z+d/2),at(x+w/2,y,z-d/2)],m,fit?quadUV:null);
  }
  function panel(x,y,z,w,h,m) {
    face([at(x-w/2,y+h/2,z),at(x-w/2,y-h/2,z),at(x+w/2,y-h/2,z),at(x+w/2,y+h/2,z)],m,quadUV);
  }
  // Walk blockers and collision proxies are authored together, so route queries
  // see the same wall sections, door gaps and furnishings as the player.
  function collider(x,y,z,w,h,d,label="Masonry") {
    const [px,py,pz]=at(x,y,z), W=abs(c)*w+abs(s)*d,D=abs(c)*d+abs(s)*w;
    const mesh=new THREE.Mesh(cube,hidden);mesh.name=label;mesh.position.set(px,py,pz);mesh.scale.set(W,h,D);
    colliders.push(mesh);map.add(mesh);
    if(y-h/2<1.96&&y+h/2>.1)blocks.push([px-W/2,px+W/2,pz-D/2,pz+D/2]);
    return mesh;
  }
  // Only irregular objects need triangle collision. Capture their visible faces
  // in world coordinates, before batching, so gaps remain open for jumps.
  function detailed(label,draw) {
    const previous=contactFaces, vertices=[];
    contactFaces=vertices;
    try { draw(); } finally { contactFaces=previous; }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,hidden);
    mesh.name=label;map.add(mesh);colliders.push(mesh);
    // Match the standing-clearance AABB used by the engine's spawn grid.
    const {min:lo,max:hi}=geometry.boundingBox;
    if(lo.y<1.96&&hi.y>.1)blocks.push([lo.x,hi.x,lo.z,hi.z]);
  }
  function solid(x,y,z,w,h,d,m,name) {
    box(x,y,z,w,h,d,m);return collider(x,y,z,w,h,d,name);
  }
  function lathe(x,y,z,profile,m,n=12,offset=0,rz=1) {
    let prev;
    for (const [dy,r] of profile) {
      const ring=[];
      for(let i=0;i<n;i++){const a=i*tau/n+offset;ring.push(at(x+r*cos(a),y+dy,z+r*rz*sin(a)));}
      if(prev)for(let j=0;j<n;j++){
        const k=(j+1)%n;
        if(r===0)face([prev[j],ring[j],prev[k]],m);
        else if(prev[j]===prev[k] || (prev[j][0]===prev[k][0] && prev[j][2]===prev[k][2]))face([prev[j],ring[j],ring[k]],m);
        else face([prev[j],ring[j],ring[k],prev[k]],m);
      }
      prev=ring;
    }
  }
  function cyl(x,y,z,r,h,m,n=12,rTop=r) {
    lathe(x,y,z,[[-h/2,0],[-h/2,r],[h/2,rTop],[h/2,0]],m,n);
  }
  function bar(a,b,r,m,n=6,capped=false) {
    const start=new THREE.Vector3(...at(...a)),end=new THREE.Vector3(...at(...b));
    const k=end.clone().sub(start).normalize();
    const u=new THREE.Vector3().crossVectors(k,abs(k.y)>.95?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0)).normalize();
    const v=new THREE.Vector3().crossVectors(k,u);
    let A,B;
    for(let i=0;i<=n;i++) {
      const angle=i*tau/n, delta=u.clone().multiplyScalar(cos(angle)*r).addScaledVector(v,sin(angle)*r);
      const P=start.clone().add(delta).toArray(),Q=end.clone().add(delta).toArray();
      if(i) {
        face([A,P,Q,B],m);
        if(capped) {
          face([start.toArray(),P,A],m);
          face([end.toArray(),B,Q],m);
        }
      }
      A=P;B=Q;
    }
  }


  // Use the same profile for the opening, projecting stone trim and collision.
  function arch(x, z, radius, spring, rise, top, depth, finish, trim=cream) {
    const f = depth/2;
    function curve(i, band, plane) {
      const t = (i-8)/8, a = abs(t)*1.24;
      return at(x+Math.sign(t)*(radius+band)*sin(a)/sin(1.24),
        spring+(rise+band)*(cos(a)-cos(1.24))/(1-cos(1.24)), z+plane);
    }
    detailed("Vault", () => {
      flat(x,z,2*radius,depth,finish,top);
      for (let i=0; i<16; i++) {
        for (const sign of sides) {
          const a=curve(i,0,sign*f), b=curve(i+1,0,sign*f);
          const panel=[a,b,[b[0],top,b[2]],[a[0],top,a[2]]];
          face(sign>0 ? panel : panel.reverse(), finish);
          const plane=sign*(f+.055), m=i%2 ? trim : stone;
          const outer=curve(i,.22,plane), next=curve(i+1,.22,plane);
          const stoneFace=[curve(i,0,plane),curve(i+1,0,plane),next,outer];
          const edge=[outer,next,curve(i+1,.22,sign*f),curve(i,.22,sign*f)];
          face(sign>0 ? stoneFace : stoneFace.reverse(),m);
          face(sign>0 ? edge : edge.reverse(),m);
        }
        const front=f+.055;
        face([curve(i,0,front),curve(i,0,-front),curve(i+1,0,-front),curve(i+1,0,front)],stone);
      }
      box(x,spring+rise+.105,z,.34,.37,depth+.18,trim);
    });
  }

  function dome(x, y, z, r, finish) {
    const profile = [[0,0],[0,r]];
    for (let i=1;i<=9;i++) {
      const angle = half*i/9;
      profile.push([r*.86*sin(angle), r*cos(angle)]);
    }
    lathe(x,y,z,profile,finish,28);
    for (let i=0;i<14;i++) {
      const a=tau*i/14;
      const point = t => [x+cos(a)*r*1.005*cos(t),y+r*.865*sin(t),z+sin(a)*r*1.005*cos(t)];
      for (let j=0; j<7; j++) bar(point(j*half/7),point((j+1)*half/7),.021,brass,4);
    }
    const cap = y+.855*r;
    lathe(x,cap,z,[[0,.17],[.12,.23],[.26,.06],[.45,.14],[.58,.07],[.91,0]],brass,10);
  }
  function lantern(x, z, ceiling) {
    const y = ceiling-.59;
    cyl(x,ceiling-.16,z,.026,.32,bronze,5);
    lathe(x,y,z,[[-.34,0],[-.20,.21],[.18,.21],[.32,0]],brass,8);
    cyl(x,y,z,.223,.34,glow,8);
    for(let i=0; i<8; i++) box(x+.22*cos(i*PI/4),y,z+.22*sin(i*PI/4),.026,.4,.026,bronze);
    collider(x,y,z,.4,.65,.4,"Pendant");
  }

  // All street fronts face local +Z; the doors are inset designs on solid buildings.
  function door(x, w, h, color) {
    const r=w/2, spring=h-r*.86;
    box(x,spring*.5,.045,w,spring,.09,color);
    for (let i=0; i<14; i++) {
      const point=(j,dr,z)=>at(x+(r+dr)*cos(j*PI/14),spring+(.86*r+dr)*sin(j*PI/14),z);
      face([at(x,spring,.092),point(i,0,.092),point(i+1,0,.092)],color);
      face([point(i,0,.14),point(i,.18,.14),point(i+1,.18,.14),point(i+1,0,.14)],i%2?cream:stone);
    }
    for (const sign of sides) {
      box(x+sign*(r+.09),spring*.5,.075,.18,spring,.15,cream);
      box(x+sign*(r+.09),spring,.09,.26,.13,.18,stone);
      for (const y of [.29,spring-.26]) {
        box(x+sign*.52*r,y,.105,r*.84,.075,.05,bronze);
        for(let j=1;j<=4;j++) box(x+sign*j*r*.2,y,.135,.036,.036,.025,brass);
      }
      box(x+sign*.17,1.19,.118,.095,.2,.066,brass);
    }
    box(x,h*.49,.102,.028,h*.98,.042,shadow);
  }
  function windowBay(x,y,color,shutters) {
    box(x,y,.048,1.29,1.72,.106,cream);
    box(x,y,.112,1.10,1.47,.04,ink);
    box(x,y-.88,.134,1.48,.15,.32,stone);
    if (shutters) {
      for(const sign of sides) {
        box(x+sign*.28,y,.164,.50,1.44,.072,color);
        for(const dy of [-.54,.53]) box(x+sign*.28,y+dy,.214,.47,.077,.038,bronze);
      }
    } else {
      for(let i=-2;i<=2;i++) box(x+i*.185,y,.154,.042,1.45,.046,cedar);
      for(const dy of [-.42,0,.42]) box(x,y+dy,.176,1.08,.045,.055,cedar);
    }
  }
  function front(w,h,color,hasDoor=true) {
    if (w<2.4) return;
    const bays=Math.max(1,Math.floor(w/3.3));
    const entry=Math.floor(bays/2);
    for(let i=0;i<bays;i++) {
      const x=w*((i+.5)/bays-.5);
      if(i===entry && hasDoor) door(x,min(2.38,w/bays-.66),3.16,color);
      else if (i%2===0 || !hasDoor) windowBay(x,2.02,color,false);
      if(h>5.65) windowBay(x,h-1.68,color,i%3!==1);
    }
    if (h>6.3 && w>5.5) {
      box(0,h-2.98,.06,w,.16,.16,cream);
      if(rand()<.65 && h>7.54) {
        const x = (entry+.5)*w/bays-w/2;
        panel(x,h-3.36,.182,1.52,1.82,rug);
        box(x,h-2.44,.18,1.76,.076,.07,cedar);
      }
    }
  }
  function house(x,z,w,d,h,finish,color,faces=[0,1,2,3]) {
    solid(x,h/2,z,w,h,d,finish,"House");
    box(x,.34,z,w+.085,.68,d+.085,ashlar);
    box(x,h-.22,z,w+.17,.16,d+.17,cream);
    box(x,h+.075,z,w+.35,.15,d+.35,stone);
    for(const i of faces) {
      const a=i*half, length=i%2?d:w;
      frame(x+sin(a)*w/2,z+cos(a)*d/2,a,()=>front(length,h,color,i%2===0));
    }
    if (h>6 && w>7) {
      const W=w*.52, D=d*.63, px=x+w*.14;
      box(px,h+1.04,z,W,2.08,D,finish);
      box(px,h+2.12,z,W+.24,.19,D+.24,cream);
      for(const dx of [-.26,0,.26]) box(px+dx*W,h+1.1,z+D/2+.02,.42,.88,.06,ink);
    }
  }

  // Curved fronds with split, folded leaflets. Low rows hang toward the ground.
  function palm(x,z,y,h) {
    const trunk = h*.042;
    const profile=[[0,trunk*1.26]];
    for(let i=1; i<=13; i++) {
      const r=trunk*(1-.37*i/13);
      profile.push([i*h/13-.09,r],[i*h/13,r+.05]);
    }
    lathe(x,y,z,profile,cedar,9);
    const scale=h/6.25;
    for (let i=0;i<15;i++) {
      const a = i*2.4, len = (2.42+rand()*.82)*scale, peak = (i/14)*2.15-.83;
      const col=pick([0x407140,0x548238,0x70993d,0x498046,0x537a38,0x7c9c3b]);
      function point(t,side=0,drop=0) {
        const r = len*t*(1-.22*max(0,peak));
        return at(x+cos(a)*r-sin(a)*side,y+h+scale*(2.45*t+(peak-2.45)*t*t)-drop,z+sin(a)*r+cos(a)*side);
      }
      for(let j=0;j<8;j++) {
        const t=j/8, u=t+.125, breadth=scale*(.08+.37*sin(t*PI));
        for(const side of sides) {
          // The tips taper down the outside of the frond.
          face([point(t),point(u),point(u+.085,side*breadth*.45,.17),point(t+.075,side*breadth,.24)],col);
        }
      }
    }
    for(let i=0;i<5;i++) {
      const a=i*tau/5;
      cyl(x+.31*cos(a),y+h-.34,z+.31*sin(a),.14,.44,0xba5931,6,.08);
    }
  }
  function planter(x,z,w,d,h,treeHeight) {
    solid(x,h/2,z,w,h,d,ashlar,"Garden");
    box(x,h-.21,z,w+.035,.2,d+.035,mosaic);
    box(x,h-.039,z,w+.115,.125,d+.115,cream);
    flat(x,z,w-.34,d-.34,0x815132,h+.03);
    palm(x,z,h,treeHeight);
    collider(x,h+treeHeight/2,z,.48,treeHeight,.48,"Palm");
    for(let j=0;j<18;j++) {
      const px=x+(rand()-.5)*(w-.6), pz=z+(rand()-.5)*(d-.6);
      for(let i=0;i<7;i++) {
        const a=i*2.4, r=.21+rand()*.42;
        face([at(px-.08*sin(a),h,pz+.08*cos(a)),at(px+.08*sin(a),h,pz-.08*cos(a)),
          at(px+cos(a)*r,h+.18+rand()*.56,pz+sin(a)*r)],pick([0x4a7242,0x789b36,0x879949]));
      }
    }
  }


  function canopy(x,y,z,w,depth,color) {
    const n=2*Math.floor(w/.78)+1, step=w/n;
    const p = (i,t,drop=0) => at(x-w/2+i*step,y-.62*t-.19*sin(t*PI)-drop,z+t*depth);
    for (let i=0; i<n; i++) {
      const mat = i%2 ? cream : color;
      for(let j=0; j<4; j++) {
        const a=j/4,b=(j+1)/4;
        face([p(i,a),p(i,b),p(i+1,b),p(i+1,a)],mat);
      }
      face([p(i,1),p(i,1,.18),p(i+1,1,.18),p(i+1,1)],mat);
      face([p(i,1,.18),p(i+.5,1,.29),p(i+1,1,.18)],mat);
    }
    // A single strip per bend spans every stripe. Both sides are needed for
    // the upward ceiling check and downward ground rays.
    detailed("Market awning",()=>{
      for(let j=0; j<4; j++) {
        const a=j/4, b=(j+1)/4;
        const strip=[p(0,a),p(0,b),p(n,b),p(n,a)];
        face(strip,null);
        face(strip.reverse(),null);
      }
      box(x,y-.71,z+depth-.035,w,.18,.07,null);
    });
    box(x,y-.643,z+depth-.066,w+.14,.086,.085,cedar);
    for(const side of sides) {
      const xx=x+side*(w/2-.08);
      bar([xx,y-.06,z],[xx,y-.69,z+depth],.062,oak,5);
    }
  }
  function jar(x,y,z,size,finish) {
    const shape=[[0,.19],[.08,.21],[.4,.35],[.59,.31],[.77,.13],[.84,.16],[.89,.16],[.89,.1],[.76,.09]];
    lathe(x,y,z,shape.map(([a,r])=>[a*size,r*size]),finish,10);
    cyl(x,y+.56*size,z,.33*size,.094*size,cream,10,.321*size);
    cyl(x,y+.79*size,z,.1*size,.012,shadow,10);
  }
  // Fruit and ceramics are clustered on their counters, clear of the walking paths.
  function stall(x,z,angle,color,pottery=false) {
    frame(x,z,angle,()=>{
      canopy(0,3.73,0,4.55,2.12,color);
      box(0,.48,1.02,4.16,.96,1.56,oak);
      collider(0,.5025,1.02,4.27,1.005,1.67,"Market counter");
      box(0,.94,1.02,4.27,.13,1.67,cedar);
      box(0,.18,1.82,4.28,.13,.09,cedar);
      for(const side of sides) {
        box(2.01*side,1.575,1.72,.105,3.15,.1,cedar);
        collider(2.01*side,2.035,1.72,.105,2.15,.1,"Canopy support");
      }
      if(pottery) {
        for(let i=0;i<9;i++) {
          const px=(i%5-2)*.77+(i>4?.38:0), pz=i<5?.65:1.39, size=.77+rand()*.44;
          jar(px,1.005,pz,size,pick([clay,green,stone,rose]));
          collider(px,1.005+.42*size,pz,.54*size,.84*size,.54*size,"Pottery");
        }
      } else {
        collider(0,1.165,1.05,3.97,.32,1.26,"Produce bins");
        const colors=[0xf9a421,0xc92f20,0x98b436,0xd76216];
        for(let i=0;i<4;i++) {
          const cx=i-1.5;
          box(cx,1.09,1.05,.97,.17,1.26,oak);
          for(let k=0;k<15;k++) {
            const px=cx+(k%3-1)*.26, pz=.62+Math.floor(k/3)*.22;
            lathe(px,1.23+.07*rand(),pz,[[-.1,.068],[0,.147],[.115,.08],[.13,0]],colors[i],5);
          }
        }
      }
    });
  }
  function chest(x,z,y,w,h,d) {
    // Stop the slats inside the end boards so the lid has one exposed surface.
    collider(x,y+h/2,z,w+.048,h,d+.052,"Shipping crate");
    box(x,y+h/2,z,w,h-.28,d,oak);
    for(const sign of sides) {
      const px=x+sign*(w/2-.065), pz=z+sign*(d/2-.065);
      box(px,y+h/2,z,.115,h-.28,d+.036,cedar);
      box(x,y+h/2,pz,w+.036,h-.28,.115,cedar);
      const py=y+h/2+sign*(h/2-.076);
      box(x,py,z,w+.048,.152,d+.052,0xbd7e45);
      bar([x-w/2+.12,y+.15,pz+.09*sign],[x+w/2-.12,y+h-.15,pz+.09*sign],.074,0xc48a51,4);
    }
  }
  function goods(x,z,angle=0) {
    frame(x,z,angle,()=>{
      chest(0,0,0,2.24,1.26,1.65);
      chest(-.26,-.08,1.26,1.56,1.13,1.28);
      chest(1.88,0,0,1.4,1.03,1.38);
    });
  }

  function cistern() {
    // Tile inlays radiate from the pool. The four sides are distinct from
    // the circular lantern above so the basin is easy to read at eye height.
    flat(0,0,9.2,9.2,mosaic,.021);
    flat(0,0,8.52,8.52,paving,.024);
    frame(0,0,PI/4,()=>{
      flat(0,0,7.25,7.25,mosaic,.027);
      flat(0,0,6.72,6.72,stone,.03);
    });
    box(0,.47,0,5.25,.94,5.25,stone);
    collider(0,.4875,0,5.37,.975,5.37,"Cistern");
    box(0,.49,0,5.29,.46,5.29,mosaic);
    box(0,.88,0,5.37,.17,5.37,cream);
    flat(0,0,4.94,4.94,water,.975);
    for (const a of [0,half,PI,-half]) frame(0,0,a,()=>{
      solid(0,1.03,2.565,4.885,.16,.245,cream,"Pool rim");
      solid(2.565,1.03,2.565,.245,.16,.245,cream,"Pool corner");
      const x=2.24,z=2.24;
      box(x,1.2,z,.52,.46,.52,stone);
      cyl(x,2.355,z,.172,2.14,cream,10,.147);
      for (const y of [1.45,3.25,3.40]) cyl(x,y,z,.248,.107,brass,10);
      collider(x,2.77,z,.36,3.58,.36,"Pavilion column");
      arch(0,z,2.07,3.18,.98,4.55,.35,cream,apricot);
      box(x,3.98,z,.35,1.16,.35,cream);
      // Brass outlets and short arcs of water entering the pool.
      cyl(0,1.67,1.03,.118,.16,brass,8);
      bar([0,1.68,.81],[0,1.68,1.24],.089,brass);
      for(let i=0;i<7;i++){
        const stream=t=>[0,1.68-.716*t*t,1.24+.59*t];
        bar(stream(i/7),stream((i+1)/7),.034,0x97eff1,5);
      }
    });
    detailed("Water pillar",()=>{
      lathe(0,.96,0,[[0,1.08],[.31,.99],[.42,.88],[1.56,.88],[1.71,1.06],[1.86,1.06],[1.92,0]],mosaic,8,PI/8);
      cyl(0,2.87,0,1.09,.14,cream,8);
      lathe(0,2.92,0,[[0,.64],[.14,.57],[.56,.29],[.86,.16],[1,0]],brass,12);
    });
    detailed("Pavilion canopy",()=>{
      box(0,4.58,0,5.14,.28,5.14,stone);
      box(0,4.58,0,5.19,.175,5.19,mosaic);
      box(0,4.79,0,5.38,.154,5.38,cream);
      cyl(0,5.025,0,2.36,.38,turquoise,28);
      cyl(0,5.21,0,2.405,.088,brass,28);
      dome(0,5.24,0,2.32,turquoise);
    });
  }

  const deckY=4.4, stairs=[];
  function staircase(sign) {
    // The slope follows the tread centers. It gives the player a continuous
    // walking surface and the bots use waypoints on the very same incline.
    const x=-20, rise=deckY/20;
    const xyz=(dx,t,dy=0)=>[x+dx,deckY*t+dy,sign*(18-10*t)];
    const flight=[new THREE.Vector3(x-.5,0,sign*18.5)];
    for(let i=0;i<20;i++){
      const y=(i+.5)*rise, z=sign*(17.75-i*.5);
      box(x,y/2,z,3.56,y,.5,stone);
      box(x,y-.024,z+sign*.225,3.5,.07,.064,cream);
      if(i%2===0) flight.push(new THREE.Vector3(...xyz(-.5,(i+1)/20)));
    }
    flight.push(new THREE.Vector3(x-.5,deckY,sign*7.5));
    stairs.push(flight);
    // Stair sides have a continuous sloping parapet. Keep the end landings open.
    detailed("Stair flight",()=>{
      const top=[xyz(-2,0),xyz(-2,1),xyz(2,1),xyz(2,0)];
      face(sign<0?top:top.reverse(),null);
      const back=[xyz(-2,1,-deckY),xyz(2,1,-deckY),xyz(2,1),xyz(-2,1)];
      face(sign<0?back:back.reverse(),null);
    });
    box(x,2.2,sign*8.05,3.59,4.4,.14,ashlar);
    for(const side of sides) {
      const dx=1.85*side;
      detailed("Stair parapet",()=>{
        const a=xyz(dx-.15,0),b=xyz(dx+.15,0),c=xyz(dx+.15,1,-deckY),d=xyz(dx-.15,1,-deckY);
        const A=xyz(dx-.15,0,.94),B=xyz(dx+.15,0,.94),C=xyz(dx+.15,1,.94),D=xyz(dx-.15,1,.94);
        const wall=(corners,m)=>face(sign>0?corners:corners.reverse(),m);
        wall([a,b,B,A],ashlar); wall([c,d,D,C],ashlar);
        wall([d,a,A,D],apricot); wall([b,c,C,B],apricot); wall([A,B,C,D],cream);
      });
      bar(xyz(dx,0,.95),xyz(dx,1,.95),.158,cream,6,true);
    }
  }
  function souk() {
    house(-24.5,0,5,16,9.15,rose,green,[0,2]);
    // The whole west roof is walkable. Only the slab and the ground are floors.
    floorObjects.push(solid(-17,deckY-.16,0,10,.32,16,paving,"Market terrace"));
    flat(-17,0,9.94,15.94,paving,deckY+.006);
    for(const z of [-7.5,-2.5,2.5,7.5]) {
      solid(-12.5,2.04,z,.91,4.08,.91,apricot,"Arcade pier");
      box(-12.5,.37,z,1.02,.74,1.02,ashlar);
      box(-12.5,2.48,z,1.06,.19,1.06,cream);
      box(-12.5,.86,z,.935,.23,.935,mosaic);
    }
    frame(-12.5,0,half,()=>{
      for(const x of [-5,0,5]) arch(x,0,2.05,2.48,1.35,4.09,.91,apricot);
      box(0,4.19,.505,16,.25,.11,mosaic);
      box(0,4.36,.51,16.16,.105,.185,cream);
    });
    for(const sign of sides) {
      staircase(sign);
      solid(-15,deckY+.54,sign*7.8,6,1.08,.4,ashlar,"Terrace end");
      box(-15,deckY+1.1,sign*7.8,6.06,.13,.51,cream);
      solid(-12.22,deckY+.53,sign*5.51,.44,1.06,4.18,apricot,"Parapet");
      box(-12.22,deckY+1.07,sign*5.51,.54,.14,4.24,cream);
      box(-17,4.012,sign*7.77,9.48,.15,.38,cedar);
    }
    solid(-12.22,deckY+.42,0,.44,.84,6.84,stone,"Parapet");
    box(-12.22,deckY+.865,0,.54,.1,6.88,cream);
    for(let j=-3;j<=3;j++) box(-17,4,j*2,9.5,.2,.16,cedar);
    for(const [x,z] of WORLD_SETTINGS.rooms[0].lamps) lantern(x,z,3.91);
    frame(-22,0,half,()=>{
      door(0,2.16,3.4,indigo);
      for(const x of [-6,-3,0,3,6]) windowBay(x,6.68,green,x!==0);
    });
    stall(-22,-4.58,half,red);
    stall(-22,4.58,half,teal,true);
    flat(-17.05,0,4.1,5.8,rug,.027,true);
    flat(-16.85,3.75,3.85,3.43,rug,deckY+.025,true);
    chest(-18.7,-1,deckY,2.44,1.18,1.82);
    chest(-19.02,-1.1,deckY+1.18,1.66,.99,1.35);
    chest(-16.58,-1.14,deckY,1.63,.93,1.45);
  }


  function gate() {
    for (const sign of sides) {
      const x=sign*4.45;
      solid(x,4.4,-15.5,3.1,8.8,6,rose,"Gate tower");
      box(x,.55,-15.5,3.22,1.1,6.13,ashlar);
      box(x,5.87,-15.5,3.23,.34,6.2,mosaic);
      box(x,8.6,-15.5,3.46,.26,6.3,cream);
      for(const side of sides) {
        for (const dx of [-1.17,-.39,.39,1.17]) box(x+dx,9.09,-15.5+side*2.7,.51,.65,.52,rose);
        frame(x,-15.5+side*3,side>0?0:PI,()=>{
          windowBay(0,7.25,green,false);
          panel(0,3.65,.04,1.55,2.86,rug);
          box(0,5.11,.11,1.75,.11,.13,brass);
        });
      }
      box(x,8.86,-15.5,3.18,.18,6.18,stone);
    }
    for(const z of [-18.13,-12.87]) {
      arch(0,z,2.9,2.96,2.32,5.7,.74,ochre);
      box(0,5.73,z,5.91,.27,.86,mosaic);
      box(0,5.94,z,6.1,.14,.96,cream);
    }
    solid(0,5.75,-15.5,5.8,.38,4.6,ashlar,"Gate ceiling");
    lantern(0,-15.5,5.56);
    flat(0,-15.5,5.8,6,paving,.017);
    for(const sign of sides) {
      box(2.85*sign,1.11,-15.5,.11,.43,4.55,mosaic);
      box(2.83*sign,1.38,-15.5,.13,.12,4.55,cream);
    }
  }
  function garden() {
    for (const sign of sides) {
      // The north and south houses are set back different distances.
      const end=sign<0?8.04:9, z=sign*(end+3.13)/2, length=end-3.13;
      solid(10.6,1.43,z,.74,2.86,length,ochre,"Garden wall");
      box(10.6,2.63,z,.81,.26,length,mosaic);
      solid(10.6,2.91,z,.93,.18,length,cream,"Wall coping");
      solid(10.6,2.34,sign*3.13,1.12,4.68,1.03,apricot,"Garden pier");
      box(10.6,.5,sign*3.13,1.19,1,1.11,ashlar);
      box(10.6,4.67,sign*3.13,1.25,.22,1.19,cream);
      cyl(10.6,4.99,sign*3.13,.26,.42,brass,8,.045);
    }
    frame(10.6,0,half,()=>{
      arch(0,0,2.62,2.72,1.58,4.72,.95,apricot);
      solid(0,4.73,0,5.5,.19,1.15,cream,"Garden lintel");
    });
    planter(16.25,-4.92,4.6,3.4,.94,6.42);
    planter(21.33,4.25,5.24,3.48,1.04,7.68);
    planter(24.63,-10.6,4.76,3.08,.95,6.94);
    planter(8.11,6.62,4.15,2.83,.96,5.63);
    planter(-7.9,-7.24,3.42,3.37,1.07,5.84);
    flat(20,0,14,4.14,paving,.016);
    for(const sign of sides) flat(20,2.13*sign,14,.2,mosaic,.02);
    // A recessed tiled drinking fountain closes the garden vista.
    frame(26.98,0,-half,()=>{
      solid(0,2.04,.12,4.28,4.08,.3,cream,"Fountain wall");
      solid(0,2.04,.30,3.81,3.74,.1,mosaic,"Fountain tiles");
      box(0,4.17,.23,4.64,.24,.65,turquoise);
      for(const x of [-1.18,0,1.18]) {
        bar([x,1.63,.33],[x,1.63,.83],.085,brass);
        cyl(x,1.22,.83,.026,.8,0xa7e9f1,5);
      }
      solid(0,.38,.77,4.59,.76,1.45,stone,"Water trough");
      flat(0,.84,4.15,.99,water,.78);
    });
  }

  function streamers(ax,az,bx,bz,y,dip) {
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/.92);
    const pos=t=>[ax+(bx-ax)*t,y-dip*4*t*(1-t),az+(bz-az)*t];
    const colors=[red,teal,cream,honey,0x284c6c];
    for(let i=0;i<n;i++) {
      bar(pos(i/n),pos((i+1)/n),.02,bronze,4);
      const tip=pos((i+.48)/n); tip[1]-=.44+rand()*.28; tip[2]+=.13;
      face([pos((i+.1)/n),tip,pos((i+.85)/n)],colors[i%5]);
    }
  }
  function streets() {
    // Each end of the souk opens onto a cross street, then turns out to
    // the two stair landings. The east garden is offset from the outer alleys.
    house(-12,-15,12,6,7.95,apricot,indigo,[0,2]);
    house(-12,15,12,6,7.82,ochre,green,[0,1,2]);
    house(12,-15.75,12,6.5,6.85,lime,green,[0,1,2]);
    house(8.7,-10.27,6.6,4.46,5.45,ochre,indigo,[0,1,3]);
    house(13,13.15,14,8.3,6.32,rose,indigo);
    house(23.5,-20.5,7,7,7.4,apricot,green,[0,3]);
    house(25.5,20.5,3,7,5.44,apricot,green,[2,3]);
    gate();
    souk();
    garden();
    cistern();

    // Stall backs sit against walls. Awnings and ropes leave the street open.
    stall(-9.36,12,PI,red);
    stall(15.13,-12.5,0,honey,true);
    stall(13.61,9,PI,teal);
    stall(9.24,23.98,PI,red,true);
    stall(-26.98,13.08,half,honey);
    goods(-6.8,4.55,PI);
    goods(5.95,-5.74,0);
    goods(17.7,-.52,half);
    goods(-13.68,21.43,PI);
    goods(9.12,-21.51,0);
    goods(-24.55,-12.39,-half);
    goods(25.88,11.42,half);
    goods(-4.46,-21.95,PI);
    goods(4.15,21.17,PI);
    chest(2.44,-9.64,0,2.15,1.22,1.56);
    chest(-3.58,9.64,0,1.62,1.23,2.15);
    planter(-2.12,21.74,4.22,4.52,1.14,6.81);
    planter(25.5,15.86,3,2.28,1.18,6.1);

    streamers(-6.2,12.4,6.2,10.1,5.92,1.38);
    streamers(-6.2,17.6,6.2,15.9,6.05,1.14);
    streamers(16.2,-12.65,26.98,-7.92,6.29,1.68);
    streamers(-12.1,-7.9,-4.4,-12.66,5.04,.92);
    streamers(19.9,14.86,27,10.44,5.14,.93);
    streamers(-11.4,-18.07,-19.55,-24.08,5.42,1.2);
  }

  function skyline() {
    // Outside the collision perimeter the roof line rises in several layers.
    // This keeps the playable boundary continuous with the neighboring blocks.
    for(let k=0;k<4;k++) {
      const span=k%2?48:54, dist=k%2?27:24;
      frame(0,0,k*half,()=>{
        solid(0,2.78,-dist-.6,span+2.4,5.56,1.2,ashlar,"City wall");
        box(0,5.55,-dist-.6,span+2.4,.22,1.43,cream);
        for(let i=0;i<8;i++) {
          const w=span/8, x=(i-3.5)*w, h=(k===1?8:6)+rand()*4.62;
          const finish=pick([rose,apricot,lime,ochre]);
          box(x,h/2,-dist-3.5,w,h,6.8,finish);
          if(k===1) collider(x,(h+5.56)/2,-dist-3.5,w,h-5.56,6.8,"West rooftops");
          box(x,h,-dist-3.5,w+.28,.24,7,cream);
          frame(x,-dist-.1,0,()=>{
            for(const sign of sides) {
              if(h>7.91) windowBay(w*sign*.238,h-1.43,indigo,i%2===0);
            }
          });
          if(i%3===0) {
            box(x,h+.81,-dist-3.4,w*.61,1.62,4.26,finish);
            box(x,h+1.66,-dist-3.4,w*.64,.16,4.43,cream);
          }
          if(i%4===1) palm(x+1,-dist-1.43,3.67,h*.94);
          if((i+k)%3===1) frame(x,-dist,0,()=>door(0,2.73,3.72,i%2?green:indigo));
          else if((i+k)%3===0) frame(x,-dist,0,()=>{
            for(const side of sides) windowBay(side*1.54,3.22,indigo,false);
          });
          if(i%2===0) box(x-w/2,2.8,-dist,.42,5.6,.32,stone);
          const rearH=9+rand()*6.5;
          box(x,rearH/2,-dist-11,w,rearH,7,pick([apricot,rose,lime]));
        }
      });
    }
    for(const [x,z,h] of [[-14,-27,15.82],[31,6,14.36],[7,30,13.4]]) {
      box(x,h/2,z,3.3,h,3.3,lime);
      for (let i=0;i<4;i++) frame(x,z,i*half,()=>{
        for(const dx of [-.82,0,.82]) {
          box(dx,h-2.33,1.67,.51,2.06,.1,ink);
          box(dx,h-2.33,1.74,.088,2,.11,oak);
        }
      });
      box(x,h-.57,z,3.52,.42,3.52,mosaic);
      box(x,h,z,3.89,.26,3.89,cream);
      cyl(x,h+.47,z,1.43,.74,ochre,16);
      dome(x,h+.82,z,1.47,turquoise);
    }
  }

  function ground() {
    floorObjects.push(solid(0,-.2,0,55,.4,49,unpaved,"Ground"));
    flat(-.7,0,22.5,18.2,paving,.008);
    flat(-17,0,10.03,16,paving,.012);
    flat(0,-10.8,8,3.42,paving,.012);
    flat(0,13.32,8,8.46,paving,.012);
    for (const sign of sides) {
      flat(4.07*sign,13.35,.19,8.53,mosaic,.016);
      flat(-.63,9.04*sign,22.57,.19,mosaic,.016);
    }
  }

  function flushBatches() {
    const pixels = new Uint8Array(layers.length * 256 * 256 * 4);
    layers.forEach((layer, i) => pixels.set(layer, i * 256 * 256 * 4));
    const tiles = new THREE.DataArrayTexture(pixels, 256, 256, layers.length);
    tiles.colorSpace = THREE.SRGBColorSpace;
    tiles.magFilter = THREE.NearestFilter;
    tiles.minFilter = THREE.NearestMipmapLinearFilter;
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
    tiles.generateMipmaps = true;
    tiles.needsUpdate = true;

    // Keep one material across all tiles. The shared environment wraps this
    // texture hook after the geometry has been assembled.
    const material = new THREE.MeshStandardMaterial({
      name: "Sunwell sandstone and tile", side: THREE.DoubleSide,
      vertexColors: true, roughness: 0.94, metalness: 0
    });
    material.tiles = tiles; // Expose the array to the map manager for disposal.
    material.customProgramCacheKey = () => "sunwell-tile-array-v1";
    material.onBeforeCompile = shader => {
      shader.uniforms.sunwellTiles = { value: tiles };
      shader.vertexShader = "attribute vec3 surface; varying vec3 vTile;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vTile = surface;`);
      shader.fragmentShader = "uniform highp sampler2DArray sunwellTiles; varying vec3 vTile;\n" + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
        diffuseColor.rgb *= texture(sunwellTiles, vec3(vTile.xy, max(vTile.z, 0.0))).rgb;`)
        .replace("#include <emissivemap_fragment>", `
          // Negative layers mark the glowing glass in the lamps.
          if (vTile.z < -0.5) {
            totalEmissiveRadiance = diffuseColor.rgb * 1.33;
            diffuseColor.rgb = vec3(0.0);
          }`);
    };
    for (const [key, part] of chunks) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(part.p, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(part.n, 3));
      geometry.setAttribute("surface", new THREE.Float32BufferAttribute(part.uv, 3));
      geometry.setAttribute("color", new THREE.Uint16BufferAttribute(part.rgb, 3, true));
      geometry.setIndex(part.idx);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = "Sunwell " + key;
      map.add(mesh);
    }
    chunks.clear();
    layers.length = 0;
  }


  function navigation() {
    const width=54, cellSize=1, origin=-27;
    // The terrace has its own clearance mask. Its furniture never cuts holes
    // in the souk below, and the arcade piers do not obstruct the upper level.
    const terrace=[];
    for (const mesh of colliders) {
      const { min:lo, max:hi } = new THREE.Box3().setFromObject(mesh);
      if (hi.y>deckY+.1 && lo.y<deckY+1.96) terrace.push([lo.x,hi.x,lo.z,hi.z]);
    }
    function inside(p,m,upper) {
      return upper ? p.x>=-22+m && p.x<=-12-m && abs(p.z)<=8-m
        : abs(p.x)<=27-m && abs(p.z)<=24-m;
    }
    function hasLineOfSight(a,b,margin=.12) {
      // This is a horizontal clearance query. Only the stair links change floors.
      const upper = a.y>=deckY-.01;
      if(upper !== (b.y>=deckY-.01)) return false;
      if(!inside(a,margin,upper) || !inside(b,margin,upper)) return false;
      const dx=b.x-a.x,dz=b.z-a.z;
      const left=min(a.x,b.x)-margin,right=max(a.x,b.x)+margin;
      const near=min(a.z,b.z)-margin,far=max(a.z,b.z)+margin;
      for (const box of upper?terrace:blocks) {
        if(box[0]>=right || box[1]<=left || box[2]>=far || box[3]<=near) continue;
        if(!dx || !dz) return false;
        const u=(box[0]-margin-a.x)/dx,v=(box[1]+margin-a.x)/dx;
        const r=(box[2]-margin-a.z)/dz,t=(box[3]+margin-a.z)/dz;
        if(max(0,min(u,v),min(r,t))<min(1,max(u,v),max(r,t))) return false;
      }
      return true;
    }
    function mask(y) {
      const cells=new Uint8Array(width*width);
      for(let i=0;i<cells.length;i++) {
        const p={x:origin+i%width+.5,y,z:origin+Math.floor(i/width)+.5};
        if(hasLineOfSight(p,p,.48)) cells[i]=1;
      }
      return cells;
    }
    const upperFloors=[{y:deckY,walkable:mask(deckY)}];
    return {grid:{width,cellSize,origin,walkable:mask(0),upperFloors,stairs},hasLineOfSight};
  }

  ground();
  streets();
  skyline();
  flushBatches();
  scene.add(map);
  map.updateMatrixWorld(true);
  const lighting = installEnvironment(THREE, scene, map, WORLD_SETTINGS, colliders);
  const world = {
    map, spawn, colliders, floorObjects, lighting, navigation: navigation(), isLoaded: true,
    resetPlayer(player) { player.reset({position: spawn.clone(), yaw: WORLD_SETTINGS.spawnYaw}); }
  };
  world.ready = Promise.resolve(world);
  return world;
}
