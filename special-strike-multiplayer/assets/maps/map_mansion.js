// Mansion • Villa Aurelia
// An original, self-contained map for the G55 createWorld interface.
// +X east, +Z toward the gate. All paths share y=0 with the engine's spawn grid.
// Registration: { id: "map_mansion", name: "Mansion", load: () => import("./assets/maps/map_mansion.js") }
export const WORLD_SETTINGS = {
  seed: 41027, spawn: [4.1, 1.75, 30.2], spawnYaw: .21,
  lighting: {
    hemisphereSky: 0xd6ebff, hemisphereGround: 0xafc3d6, hemisphereIntensity: 2.25,
    sunColor: 0xfff2d3, sunIntensity: 2.60, sunPosition: [-34, 48, 28]
  }
};

export function createWorld({ THREE, scene }) {
  const map = new THREE.Group();
  map.name = "Mansion • Villa Aurelia";
  const spawn = new THREE.Vector3(...WORLD_SETTINGS.spawn);
  const colliders = [], floorObjects = [], blocks = [];
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  let seed = WORLD_SETTINGS.seed;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const { sin, cos, PI, abs, min, max } = Math;
  const half = PI / 2, tau = PI * 2, sides = [-1, 1], white = 0xffffff;
  const [sunX, sunY, sunZ] = WORLD_SETTINGS.lighting.sunPosition;
  const sx = sunX / sunY, sz = sunZ / sunY;

  // All detail is batched into indexed, spatially culled sections. The surface
  // array keeps world-scale tiling independent of the length of each wall.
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
    g.fillStyle = "#fafafa"; g.fillRect(0,0,256,256);
    for (let i=0; i<480; i++) {
      g.fillStyle = "rgba(100,81,68,.035)";
      g.fillRect(rand()*256,rand()*256,rand()*9+2,rand()*4+1);
    }
  }, 13);
  function masonry(w, h, contrast, stagger, tone) {
    return surface(g => {
      g.fillStyle = "#b0a59b"; g.fillRect(0,0,256,256);
      for (let j=0; j<256/h; j++) for (let i=-1; i<256/w; i++) {
        const l = i*w+(j%2)*stagger*w, t = j*h, c = 252-rand()*contrast;
        g.fillStyle = 'rgb('+c+','+(c-tone)+','+(c-tone*1.7)+')';
        g.fillRect(l+1,t+1,w-1,h-1);
        g.fillStyle = "#ffffff96"; g.fillRect(l+1,t+1,w-1,1);
        g.fillStyle = "#49382a22"; g.fillRect(l,t,w,1);
      }
    },17);
  }
  const ashlar = masonry(64,32,17,.5,4), paver = masonry(64,64,22,0,6);
  const panTile = surface(g => {
    for (let j=0; j<8; j++) for (let i=0; i<16; i++) {
      const x=i*16,y=j*32;
      const grad=g.createLinearGradient(x,y,x+16,y);
      grad.addColorStop(0,"#994f41"); grad.addColorStop(.23,"#d58458");
      grad.addColorStop(.52,rand()>.5?"#f8aa72":"#e7976b"); grad.addColorStop(1,"#ab5944");
      g.fillStyle=grad;g.fillRect(x,y,16,32);
      g.fillStyle="#55262477";g.fillRect(x,y,16,3);
    }
  },13);
  const oak = surface(g => {
    for(let j=0;j<16;j++) {
      const y=j*16;
      g.fillStyle="hsl(30,35%,"+(82+rand()*12)+"%)"; g.fillRect(0,y,256,16);
      for(let k=0;k<30;k++) {
        g.fillStyle=rand()>.5?"#6a412216":"#ffffff4c";
        g.fillRect(rand()*300-75,y+rand()*16,20+100*rand(),1);
      }
      g.fillStyle="#3a231966";g.fillRect(0,y,256,1);g.fillRect(rand()*256,y,1,16);
    }
  },9);
  const hedgeTex = surface(g => {
    g.fillStyle="#8b9c85";g.fillRect(0,0,256,256);
    for(let i=0;i<4300;i++){
      g.fillStyle=["#9fac85","#d3dcac","#849071","#c4c798","#69866a"][i%5];
      g.beginPath();g.ellipse(rand()*256,rand()*256,2+rand()*4,1+rand()*2,rand()*PI,0,tau);g.fill();
    }
  },21);
  const grassTex = surface(g => {
    g.fillStyle="#c7cfaa";g.fillRect(0,0,256,256);
    for(let i=0;i<16500;i++){
      g.fillStyle=rand()>.5?"#5c673635":"#eaffad77";
      g.fillRect(rand()*256,rand()*256,1,1+rand()*5);
    }
  },44);
  const marble = surface(g => {
    for (let i=0;i<4;i++) for (let j=0;j<4;j++) {
      g.fillStyle=(i+j)%2?"#efe6d3":"#516361";g.fillRect(i*64,j*64,64,64);
      g.strokeStyle="#ad9e84";g.lineWidth=1;g.strokeRect(i*64,j*64,64,64);
    }
    for (let i=0;i<55;i++) {
      g.beginPath();let x=rand()*350-100, y=rand()*350-100; g.moveTo(x,y);
      for(let k=0;k<13;k++)g.lineTo(x+=rand()*11-2,y+=rand()*15);
      g.lineWidth=rand()*2;g.strokeStyle="#ffffff28";g.stroke();
    }
  },12);
  function star(g,x,y,r,tips,colour,ratio=.44) {
    g.beginPath();
    for(let j=0;j<=tips*2;j++){
      const a=j*PI/tips, s=r*(j%2?ratio:1);
      g.lineTo(x+s*cos(a),y+s*sin(a));
    }
    g.fillStyle=colour;g.fill();
  }
  const mosaic = surface(g => {
    g.fillStyle="#fff0d5";g.fillRect(0,0,256,256);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const x=128*i,y=128*j;
      star(g,x,y,65,8,"#276974",.64);star(g,x,y,53,8,"#f3cf88",.64);
      star(g,x,y,46,8,"#3b8290",.6); star(g,x,y,27,8,"#fff4d3",.4);
      star(g,x+64,y+64,38,4,"#b86641",.48);star(g,x+64,y+64,26,4,"#f8de9e");
    }
  },9);
  const rugTex = surface(g => {
    for (const [p,c] of [[0,"#c59254"],[3,"#6c2526"],[8,"#213f43"],[22,"#e6b977"],[25,"#932e29"]]) {
      g.fillStyle=c;g.fillRect(p,p,256-p*2,256-p*2);
    }
    for(let i=0;i<15;i++)for(const k of [14,242]) {
      star(g,16+16*i,k,7,6,"#efc680");star(g,k,16+16*i,7,6,"#efc680");
    }
    for(let i=0;i<8;i++)for(let j=0;j<8;j++)star(g,37+i*26,37+j*26,8,6,"#daa452",.3);
    for (const [r,c] of [[96,"#e3ad6a"],[89,"#38585a"],[66,"#f2cc87"],[58,"#762c29"],[40,"#e2b66b"],[33,"#264e53"]])
      star(g,128,128,r,8,c,.68);
  },23);
  const waterTex = surface(g => {
    const grad=g.createLinearGradient(0,0,0,256);
    grad.addColorStop(0,"#71c8c6");grad.addColorStop(.5,"#5abec2");grad.addColorStop(1,"#71c8c6");
    g.fillStyle=grad;g.fillRect(0,0,256,256);
    for(let i=0;i<810;i++){
      const x=rand()*256,y=rand()*256;g.fillStyle=i%2?"#ffffff59":"#18637440";
      g.fillRect(x,y,rand()*14+2,rand()*2+.5);
    }
  },8);
  const painting = surface(g => {
    const sky=g.createLinearGradient(0,0,0,256);
    sky.addColorStop(0,"#5796b7");sky.addColorStop(.57,"#f5d6a4");sky.addColorStop(.58,"#4396a5");sky.addColorStop(1,"#235967");
    g.fillStyle=sky;g.fillRect(0,0,256,256);
    g.fillStyle="#ffe3a2";g.beginPath();g.arc(165,72,28,0,tau);g.fill();
    for(let k=0;k<3;k++) {
      g.beginPath();g.moveTo(0,184);for(let x=0;x<270;x+=6)g.lineTo(x,95+k*22+12*sin(x/21+k*5)+26*sin(x/66+k*.65)+rand()*7);
      g.lineTo(256,154+k*6);g.lineTo(0,154+k*6);g.fillStyle=["#8a9390","#657872","#234b47"][k];g.fill();
    }
    for(let i=0;i<80;i++){
      const x=rand()*99,y=126+x*.35+rand()*20;
      g.fillStyle=i%3?"#eba55e":"#edd6ab";g.fillRect(x,y,10,13);g.fillStyle="#a04e35";g.fillRect(x-1,y,12,3);
    }
    for(let i=0;i<340;i++){g.fillStyle="#fae2ab55";g.fillRect(rand()*256,181+rand()*75,rand()*17,2);}
    g.fillStyle="#fff1cc";g.beginPath();g.moveTo(155,209);g.lineTo(155,156);g.lineTo(130,209);g.fill();
    g.fillStyle="#432b25";g.fillRect(128,211,41,5);
    for(const x of [7,29,236,249]){g.beginPath();g.ellipse(x,169,10,62+rand()*38,0,0,tau);g.fillStyle="#1f3b32";g.fill();}
  },17);
  const valley = surface(g=>{
    const sky=g.createLinearGradient(0,0,0,256);
    sky.addColorStop(0,"#497392");sky.addColorStop(.48,"#f6b47c");sky.addColorStop(1,"#d79c49");
    g.fillStyle=sky;g.fillRect(0,0,256,256);
    g.fillStyle="#fff2bc";g.beginPath();g.arc(94,96,29,0,tau);g.fill();
    for(let k=0;k<6;k++) {
      g.beginPath();g.moveTo(0,256);
      for(let i=-3;i<=260;i+=4)g.lineTo(i,120+k*20+21*sin(i/61+2*k)+rand()*4);
      g.lineTo(256,256);g.fillStyle=["#867888","#546575","#c68449","#5b7959","#db9f4d","#485d3c"][k];g.fill();
    }
    g.fillStyle="#efd3a0";g.fillRect(126,138,54,17);g.fillRect(161,108,12,47);
    g.fillStyle="#9f4f32";g.fillRect(123,135,60,6);g.fillRect(159,104,16,7);
    for(let i=0;i<7;i++){g.fillStyle="#3a3b2a";g.fillRect(130+i*7,144,3,7);}
    for(const x of [192,203,111,16,35,63,239]) {
      g.fillStyle="#183b32";g.beginPath();
      const near=x<70||x>231;g.ellipse(x,near?169:136,near?9:5,near?72:27,.035,0,tau);g.fill();
    }
    for(let i=0;i<170;i++){g.fillStyle=i%3?"#d06537":"#eebb59";g.fillRect(rand()*256,216+rand()*42,2+rand()*4,4);}
  },25);
  const orangeStill = surface(g=>{
    const bg=g.createRadialGradient(106,135,2,110,130,176);
    bg.addColorStop(0,"#7c7354");bg.addColorStop(1,"#112f33");g.fillStyle=bg;g.fillRect(0,0,256,256);
    g.fillStyle="#854a35";g.fillRect(0,188,256,68);
    g.fillStyle="#d49b62";g.fillRect(0,204,256,4);
    g.fillStyle="#e8c68d";g.beginPath();g.ellipse(128,203,97,22,0,0,tau);g.fill();
    for(let j=0;j<17;j++){
      g.fillStyle=j%2?"#40683c":"#72914a";g.beginPath();
      g.ellipse(28+rand()*186,51+rand()*106,11+rand()*8,29,rand()*3,0,tau);g.fill();
    }
    for(const [x,y,r] of [[91,112,31],[166,92,33],[126,141,41],[68,166,33],[180,167,36],[119,181,32]]){
      const grd=g.createRadialGradient(x-r*.45,y-r*.47,1,x,y,r);
      grd.addColorStop(0,"#ffe279");grd.addColorStop(.6,"#eb872d");grd.addColorStop(1,"#9e3b1e");
      g.fillStyle=grd;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
    }
  },24);
  const clockTex = surface(g=>{
    g.fillStyle="#fff4d4";g.fillRect(0,0,256,256);g.translate(128,128);
    for(let i=0;i<60;i++){
      g.rotate(tau/60);g.fillStyle="#2a4542";g.fillRect(-2,97,4,i%5?6:19);
    }
    g.rotate(-1.01);g.fillRect(-6,-77,12,89);g.rotate(2.02);g.fillRect(-4,-95,8,111);
    g.fillStyle="#ad762e";g.beginPath();g.arc(0,0,10,0,tau);g.fill();
  });
  const stucco=paint(0xf0be81,plaster,2), cream=paint(0xffefd1,plaster,2), stone=paint(0xf3ddbb,ashlar,3.7);
  const limestone=paint(0xffefd0,paver,3.2), paving=paint(0xe9d4b0,paver,3.2);
  const darkTile=paint(0x587572,paver,3.2), clay=paint(white,panTile,3.5);
  const walnut=paint(0x805032,oak,2.9), floorWood=paint(0xc68c58,oak,3.2), mahogany=paint(0x593326,oak,2.8);
  const hedgeM=paint(0x416d42,hedgeTex,1.9), grass=paint(0x8fad62,grassTex,2.5);
  const brass=0xd8a254, rail=0x233f3f, teal=0x26605d, sea=0x39837b, pane=0x385665;
  const pool=paint(white,waterTex,2.3), patterned=paint(white,mosaic,1.45);
  const goldGlow=paint(0xffe6a0,-1), light=paint(0xfff4cf,-1);
  const chunks = new Map();
  let contactFaces = null;
  // Local coordinates for mirror wings and oriented facades.
  let ox=0,oz=0,c=1,s=0;
  function frame(x,z,angle,draw) {
    const old=[ox,oz,c,s], ca=cos(angle),sa=sin(angle);
    ox+=c*x+s*z;oz+=c*z-s*x;
    const nc=c*ca-s*sa;s=s*ca+c*sa;c=nc;
    draw();[ox,oz,c,s]=old;
  }
  const at=(x,y,z)=>[ox+c*x+s*z,y,oz+c*z-s*x];
  function batch(x,z) {
    const key=abs(x)>42||abs(z)>42 ? "hills" : Math.floor(x/14)+","+Math.floor(z/14);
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
    }
    const dst=batch((a[0]+d[0])*.5,(a[2]+d[2])*.5), start=dst.p.length/3;
    const color=typeof m==="number"?m:m[0], layer=typeof m==="number"?0:m[1], scale=typeof m==="number"?1:1/m[2];
    const vertical=abs(ny)<.65, xMajor=abs(nx)>abs(nz);
    const red=color>>16,green=(color>>8)&255,blue=color&255;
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
  function collider(x,y,z,w,h,d,label="Masonry",walk=true) {
    const [px,py,pz]=at(x,y,z), W=abs(c)*w+abs(s)*d,D=abs(c)*d+abs(s)*w;
    const mesh=new THREE.Mesh(cube,hidden);mesh.name=label;mesh.position.set(px,py,pz);mesh.scale.set(W,h,D);
    colliders.push(mesh);map.add(mesh);
    if(walk&&y-h/2<1.96&&y+h/2>.1)blocks.push([px-W/2,px+W/2,pz-D/2,pz+D/2,min(y+h/2,3)]);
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
    if(lo.y<1.96&&hi.y>.1)blocks.push([lo.x,hi.x,lo.z,hi.z,min(hi.y,3)]);
  }
  function roundCollider(x,z,bottom,top,radius,label) {
    // Used above standing height or inside an existing navigation blocker.
    const geometry=new THREE.CylinderGeometry(radius,radius,top-bottom,16);
    geometry.computeBoundingBox();
    const mesh=new THREE.Mesh(geometry,hidden);
    mesh.name=label;mesh.position.set(...at(x,(bottom+top)/2,z));
    map.add(mesh);colliders.push(mesh);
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
  function bud(x,y,z,r,h,m,n=7,rz=1) {
    lathe(x,y,z,[[-h,0],[-h*.41,r*.88],[h*.33,r],[h,0]],m,n,rand(),rz);
  }
  function bar(a,b,r,m,n=6) {
    const start=new THREE.Vector3(...at(...a)),end=new THREE.Vector3(...at(...b));
    const k=end.clone().sub(start).normalize();
    const u=new THREE.Vector3().crossVectors(k,abs(k.y)>.95?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0)).normalize();
    const v=new THREE.Vector3().crossVectors(k,u);
    let A,B;
    for(let i=0;i<=n;i++) {
      const angle=i*tau/n, delta=u.clone().multiplyScalar(cos(angle)*r).addScaledVector(v,sin(angle)*r);
      const P=start.clone().add(delta).toArray(),Q=end.clone().add(delta).toArray();
      if(i)face([A,P,Q,B],m);A=P;B=Q;
    }
  }
  // A hipped roof with ridge caps. Tiling runs down the pitch on all four sides.
  function roof(x,z,w,d,y,rise) {
    const a=w/2,b=d/2,dx=max(0,a-b),dz=max(0,b-a);
    const A=at(x-a,y,z-b),B=at(x+a,y,z-b),C=at(x+a,y,z+b),D=at(x-a,y,z+b);
    const U=at(x-dx,y+rise,z-dz),V=at(x+dx,y+rise,z+dz);
    function pitch(p,q,t,u) {
      const along=abs(p[0]-q[0])>abs(p[2]-q[2])?0:2;
      const pts=t===u||!dx&&!dz?[p,q,t]:[p,q,t,u];
      face(pts,clay,pts.map(P=>[P[along]/3.4,(y+rise-P[1])*min(a,b)/rise/3.6]));
    }
    pitch(D,C,V,dx?U:V);pitch(B,A,U,dx?V:U);pitch(A,D,dz?V:U,U);pitch(C,B,dz?U:V,V);
    const l=[x-dx,y+rise,z-dz],r=[x+dx,y+rise,z+dz];
    if(dx||dz)bar(l,r,.122,0xb6623e,8);
    for(const i of sides)for(const j of sides)bar([x+i*a,y,z+j*b],(dx?i:j)<0?l:r,.096,0xd07c50,8);
    box(x,y-.12,z,w,.22,d,cream);box(x,y-.30,z,w-.32,.18,d-.32,stone);
  }

  // Local facade normal faces +Z. A passable opening always has a full-height
  // gap below the arch spring. Window recesses sit on solid masonry.
  function wall(length,height,doors=[],m=stucco,thick=.42) {
    let edge=-length/2;
    const section=(lo,hi)=>{
      if(hi-lo<.01)return;
      const x=(lo+hi)/2,w=hi-lo;
      solid(x,height/2,0,w,height,thick,m);
      box(x,.26,0,w,.52,thick+.095,stone);
      box(x,.552,0,w,.09,thick+.145,cream);
    };
    for(const [x,w,h=3.35] of doors){
      section(edge,x-w/2);edge=x+w/2;
      solid(x,(h+height)/2,0,w,height-h,thick,m,"Lintel");
      for(const dir of sides){
        box(x+dir*(w/2+.081),h/2,0,.198,h,thick+.15,cream);
        box(x+dir*(w/2+.1),h-.11,0,.34,.22,thick+.26,stone);
      }
      box(x,h+.104,0,w+.54,.244,thick+.2,cream);
    }
    section(edge,length/2);
    box(0,height-.15,0,length,.28,thick+.19,cream);
  }
  function arch(x,y,z,r,band,depth,m,n=16,scale=1) {
    const outer=r+band,back=z-depth/2,front=z+depth/2;
    function ring(i,radius,plane) {
      const a=i*PI/n;return at(x+radius*cos(a),y+radius*scale*sin(a),plane);
    }
    for(let i=0;i<n;i++) {
      const j=i+1, A=ring(i,outer,front),B=ring(j,outer,front),C=ring(j,r,front),D=ring(i,r,front);
      const a=ring(i,outer,back),b=ring(j,outer,back),c=ring(j,r,back),d=ring(i,r,back);
      face([A,B,C,D],m);face([d,c,b,a],m);face([A,a,b,B],m);face([C,c,d,D],m);
    }
  }
  function arcade(x,z,r,y,rise,top,depth,m) {
    detailed("Stone arch",()=>archSpan(x,z,r,y,rise,top,depth,m));
  }
  function archSpan(x,z,r,y,rise,top,depth,m) {
    const segments=18;
    function point(i,d,high) {
      const a=PI*i/segments;
      return at(x+r*cos(a),high?top:y+rise*sin(a),z+d);
    }
    for(let i=0;i<segments;i++) {
      const j=i+1, f=depth/2;
      for(const side of sides) {
        const p=[point(j,side*f,false),point(i,side*f,false),point(i,side*f,true),point(j,side*f,true)];
        face(side>0?p:p.reverse(),m);
      }
      face([point(i,f,false),point(j,f,false),point(j,-f,false),point(i,-f,false)],cream);
    }
    arch(x,y,z,r,.19,depth+.16,cream,segments,rise/r);
    box(x,y+rise+.065,z,.31,.36,depth+.24,stone);
  }
  function column(x,z,height,r=.32) {
    const a=r*2.7;
    box(x,.19,z,a,.38,a,stone);
    lathe(x,0,z,[[.38,1.28*r],[.47,1.28*r],[.56,r],[height-.45,.87*r],[height-.36,1.1*r],[height-.23,1.2*r]],cream,12,PI/12);
    box(x,height-.13,z,a,.27,a,cream);
    collider(x,height/2,z,2.2*r,height,2.2*r,"Column");
  }
  function windowBay(x,y,z,w,h,shutters=true) {
    box(x,y,z+.028,w+.26,h+.34,.11,cream);
    box(x,y,z+.09,w+.045,h+.1,.058,rail);
    box(x,y,z+.125,w-.14,h-.1,.025,pane);
    for (let j=0;j<3;j++) {
      const py=y+h*(j-1)/3;
      for(const i of sides)box(x+i*w/4,py,z+.147,w*.43,h*.275,.016,[0x3a5053,0x46626b,0x63828c][j]);
    }
    box(x,y,z+.166,.065,h,.058,cream);
    for(const q of sides)box(x,y+q*h/6,z+.166,w,.065,.058,cream);
    box(x,y-h/2-.12,z+.13,w+.46,.18,.4,cream);
    box(x,y+h/2+.16,z+.09,w+.5,.15,.31,cream);
    if(shutters)for(const q of sides) {
      const dx=x+q*(w*.67+.18);
      box(dx,y,z+.125,w*.33,h+.16,.114,teal);
      for(let k=0;k<10;k++)box(dx,y-h*.42+k*h*.093,z+.207,w*.268,.047,.07,sea);
    }
  }
  function french(x,y,z,w,h) {
    box(x,y,z+.055,w+.23,h+.22,.18,cream);box(x,y,z+.153,w,h,.03,rail);
    for(const d of sides) {
      const u=x+d*w*.25;
      box(u,y,z+.195,w*.48,h-.08,.09,teal);
      box(u,y-h*.32,z+.25,w*.38,h*.24,.04,sea);
      for(let j=0;j<4;j++)box(u,y+h*(-.096+j*.16),z+.25,w*.395,h*.139,.04,j===3?0x688584:0x384f54);
      box(u-d*w*.17,y-.26,z+.31,.055,.45,.1,brass);
    }
    box(x,y+h*.5+.18,z+.134,w+.55,.17,.39,stone);
  }
  function balustrade(x,y,z,length,h=.94) {
    const n=Math.ceil(length/.36);
    box(x,y+.07,z,length,.14,.22,stone);box(x,y+h,z,length+.065,.111,.215,cream);
    for(let i=0;i<n;i++) {
      const dx=x-length/2+(i+.5)*length/n;
      lathe(dx,y,z,[[.14,.08],[.24,.066],[h*.42,.107],[h*.74,.048],[h-.05,.076]],cream,6);
    }
  }
  function lamp(x,y,z) {
    box(x,y+.12,z+.16,.084,.09,.42,rail);
    box(x,y,z+.32,.24,.4,.24,goldGlow);
    for(const a of sides)for(const b of sides)box(x+a*.12,y,z+.32+b*.12,.029,.43,.029,rail);
    box(x,y-.235,z+.32,.32,.07,.32,rail);
    cyl(x,y+.32,z+.32,.257,.21,rail,4,.053);bud(x,y+.475,z+.32,.055,.091,brass);
  }
  function cornice(length,y) {
    box(0,y,0,length,.3,.66,cream);box(0,y+.205,0,length,.11,.78,stone);
  }
  function wing(side) {
    const mid=12*side;
    frame(mid,11,0,()=>{
      wall(10.42,8.72);cornice(10.65,4.36);
      for(const x of [-2.3,2.3]) {
        french(x,1.86,.21,2.08,3.34);
        windowBay(x,6.48,.21,1.8,2.68);
        box(x,4.94,.57,3.25,.21,1.03,stone);
        balustrade(x,5,.992,3.1,.8);
        for(const d of sides)box(x+1.55*d,5.436,.66,.116,.86,.82,cream);
      }
      for(const x of [-4.91,0,4.91]) {
        box(x,4.39,.265,.54,8.78,.21,cream);
        for(let i=0;i<6;i++)box(x,.4+i*.68,.355,.74,.625,.28,stone);
      }
      lamp(0,2.54,.51);
      box(0,8.06,.24,10.4,.15,.24,cream);
      for(const x of [-3.67,0,3.67])box(x,8.4,.34,.25,.42,.42,stone);
    });
    frame(mid,-12,PI,()=>{
      wall(10.42,8.72,[[0,3.2]]);cornice(10.6,4.36);
      for(const x of [-3.24,3.24]){
        windowBay(x,2.15,.21,1.58,2.37,false);lamp(x*.61,2.67,.25);
      }
      for(const x of [-3.3,0,3.3])windowBay(x,6.52,.21,1.48,2.41);
    });
    frame(17*side,-.5,side*half,()=>{
      const entry1=side===1?4.5:6,entry2=side===1?-7:-7.5;
      const openings=[[entry1,3.4],[entry2,3.2]].map(([z,w])=>[-side*(z+.5),w]).sort((a,b)=>a[0]-b[0]);
      wall(23,8.72,openings);cornice(23,4.36);
      for(let j=-2;j<=2;j++)windowBay(j*4.52,6.52,.21,1.85,2.58);
      for(const z of [-10.33,-3.55,.25,9.33]) windowBay(-side*(z+.5),2.18,.21,1.72,2.32,false);
      for(const [q,w] of openings)for(const d of sides)lamp(q+d*(w/2+.32),2.68,.24);
    });
    frame(7*side,-.5,side*half,()=>{
      wall(23,8.72,[-9,-4,2.5].map(z=>[-side*(z+.5),3,3.35]).sort((a,b)=>a[0]-b[0]),cream);
    });
    frame(mid,-2,0,()=>wall(10,4.66,[[side===1?1.5:-1.5,3.1]],cream,.34));
    solid(mid,4.65,-.5,9.95,.24,22.86,cream,"Wing ceiling");
    roof(mid,-.5,11.3,24.15,9.02,2.27);
    for(const d of sides) {
      const px=mid+2*d;
      box(px,10.27,-6.6,1.06,2.87,1.12,stone);box(px,11.68,-6.6,1.33,.18,1.36,cream);
      for(const q of sides)cyl(px+q*.27,12,-6.6,.18,.55,0xb8603b,8,.22);
    }
  }
  function portico() {
    frame(0,6,0,()=>{
      wall(14,8.5,[[0,4.25,3.85]],cream);
      for(const d of sides) {
        french(4.77*d,1.87,.21,1.84,3.27);
        lamp(d*2.75,2.81,.24);
      }
      for(let i=-2;i<=2;i++)windowBay(i*2.77,6.56,.21,1.65,2.65,false);
    });
    for(const x of [-6.72,-2.35,2.35,6.72])column(x,9.42,3.17,.35);
    for(const x of [-4.54,0,4.54])arcade(x,9.42,x===0?2.31:2.17,3.15,1.31,4.75,.58,stucco);
    solid(0,4.77,8.04,14,.38,4.25,stone,"Loggia");
    box(0,5,8.04,14.3,.11,4.4,cream);balustrade(0,5.07,9.96,13.67);
    for(const x of [-6.7,-2.35,2.35,6.7]) {
      box(x,5.58,9.96,.49,1.13,.49,stone);box(x,6.14,9.96,.61,.12,.61,cream);
      bud(x,6.44,9.96,.22,.27,cream,9);
    }
    // Clock belvedere and tiled cap.
    box(0,8.87,4.7,6.6,5.37,5.68,stucco);
    for(const d of sides)box(d*3.05,9.3,7.59,.41,4.54,.25,cream);
    box(0,7.76,7.57,6.94,.27,.41,cream);
    box(0,11.14,7.57,6.94,.23,.41,cream);
    for(const d of sides) {
      box(2.22*d,9.42,7.58,.64,2.26,.21,cream);box(2.22*d,9.42,7.7,.46,2.04,.075,teal);
      for(let i=0;i<11;i++)box(2.22*d,8.54+i*.17,7.76,.44,.047,.07,sea);
    }
    const clock=paint(white,clockTex);
    for(let i=0;i<40;i++){
      const u=tau*i/40,v=tau*(i+1)/40;
      const point=(a,r,d)=>at(r*cos(a),9.47+r*sin(a),7.6+d);
      const tex=a=>[.5+.49*cos(a),.5-.49*sin(a)];
      face([at(0,9.47,7.81),point(u,1.22,.21),point(v,1.22,.21)],clock,[[.5,.5],tex(u),tex(v)]);
      face([point(u,1.24,.22),point(u,1.47,.22),point(v,1.47,.22),point(v,1.24,.22)],cream);
      face([point(u,1.21,.23),point(u,1.28,.23),point(v,1.28,.23),point(v,1.21,.23)],brass);
      face([point(u,1.47,.22),point(u,1.47,-.07),point(v,1.47,-.07),point(v,1.47,.22)],stone);
    }
    roof(0,4.7,7.54,6.53,11.81,2.25);
    cyl(0,14.46,4.7,.052,1.25,rail,8);bud(0,15.1,4.7,.145,.19,brass,10);
    for(const d of sides) {
      bar([0,14.82,4.7],[d*.81,14.82,4.7],.034,rail);
      bar([d*.81,14.82,4.7],[d*.55,14.99,4.7],.037,brass);
    }
  }
  function house() {
    for(const side of sides)wing(side);
    frame(0,-14,PI,()=>{
      wall(14,8.31,[[0,4.1,3.64]]);
      for(const d of sides){windowBay(4.63*d,2.2,.21,2.22,2.36);lamp(2.64*d,2.82,.27);}
      cornice(14,4.36);
      for(let i=-2;i<=2;i++)windowBay(2.72*i,6.39,.21,1.59,2.36,false);
    });
    for(const d of sides)frame(7*d,-13,d*half,()=>wall(2,8.32));
    frame(0,-7,0,()=>wall(14,7.55,[[-3.85,3.55,3.7],[3.85,3.55,3.7]],cream));
    solid(0,7.66,-4,13.99,.24,20,cream,"Great hall ceiling");
    roof(0,-4,15.3,21,8.68,1.87);
    portico();
  }

  // Rooms share the level floor. Decorations sit off the collision faces by
  // just a few centimetres.
  function art(x,y,z,w,h,print=painting) {
    box(x,y,z+.058,w+.31,h+.31,.12,mahogany);box(x,y,z+.129,w+.22,h+.22,.06,brass);
    box(x,y,z+.169,w+.095,h+.095,.036,rail);panel(x,y,z+.194,w,h,paint(white,print));
  }
  function paneling(length,top=4.49,color=0x47675e) {
    const n=Math.ceil(length/1.27),w=length/n;
    box(0,top/2,.024,length,top,.048,paint(color,plaster,2));
    for(let i=0;i<n;i++) {
      const x=-length/2+w*(i+.5);
      box(x,.59,.082,w-.023,1.18,.135,walnut);
      box(x,.6,.155,w-.19,.88,.038,mahogany);
      box(x,.6,.181,w-.29,.77,.034,walnut);
    }
    box(0,1.225,.13,length,.116,.26,mahogany);box(0,1.303,.12,length,.042,.23,brass);
    box(0,top-.16,.081,length,.28,.19,cream);box(0,top-.345,.1,length,.057,.23,brass);
  }
  function carpet(x,z,w,d) {
    flat(x,z,w,d,paint(white,rugTex),.027,true);
  }
  function lampTree(x,z,top,drop,r,pendant=.6) {
    // Keep the low pendant separate from the wider arms. The fine chains
    // would otherwise add thousands of static collision triangles.
    roundCollider(x,z,top-drop-pendant-.215,top,.16,"Chandelier pendant");
    roundCollider(x,z,top-drop-.33,top-drop+.63,r+.14,"Chandelier arms");
    const y=top-drop;
    cyl(x,(top+y)/2,z,.044,drop,brass,8);
    lathe(x,y,z,[[-.57,0],[-.32,.21],[.07,.17],[.28,.34],[.57,.073]],brass,10);
    for(let i=0;i<9;i++) {
      const a=i*tau/9,dx=cos(a)*r,dz=sin(a)*r,px=x+dx,pz=z+dz;
      bar([x,y-.26,z],[px,y,z+dz],.041,brass);
      bar([px,y,pz],[px,y+.29,pz],.04,brass);
      bar([px,y,pz],[x,Math.min(top,y+1.34),z],.013,brass,4);
      cyl(px,y+.275,pz,.145,.08,brass,8,.185);
      bud(px,y+.464,pz,.131,.233,light,8);
      bud(px,y-.175,pz,.056,.157,goldGlow,6);
    }
    bud(x,y-pendant,z,.107,.215,light,8);
  }
  function sofa(x,z,rotation,color) {
    frame(x,z,rotation,()=>detailed("Settee",()=>{
      box(0,.23,0,3.35,.35,1.16,mahogany);
      box(0,.78,-.45,3.42,1.03,.37,color);
      for(const q of sides) {
        box(q*1.57,.65,0,.335,.737,1.27,color);
        box(q*.7,.505,.127,1.4,.285,.888,color);
        box(q*1.03,.871,-.14,.63,.58,.28,0xe3bd84);
      }
      box(0,.35,.59,3.28,.038,.05,brass);
    }));
  }
  function books(length) {
    const n=Math.ceil(length/1.82),width=length/n;
    const palette=[0x984b37,0x6c2d21,0x346263,0x38503f,0x9a7646,0xa65633,0x455876,0x79402b,0xc79954];
    solid(0,1.96,.28,length,3.92,.56,mahogany,"Bookcase");
    box(0,3.96,.37,length+.12,.21,.78,walnut);
    for(let k=0;k<=n;k++)box(k*width-length/2,1.92,.422,.115,3.84,.6,walnut);
    for(let j=0;j<6;j++) {
      const y=.31+j*.58;
      box(0,y,.493,length,.08,.47,walnut);
      for(let k=0;k<n;k++) {
        let l=k*width-length/2+.09, end=l+width-.2;
        while(l<end-.115) {
          const w=min(.092+rand()*.147,end-l),h=.3+rand()*.21;
          const m=palette[Math.floor(rand()*palette.length)];
          panel(l+w/2,y+.04+h/2,.636,w-.009,h,m);
          if(rand()<.6)panel(l+w/2,y+h-.034,.639,w-.027,.019,brass);
          l+=w;
        }
      }
    }
  }
  function billiards(x,z) {
    const felt=0x217569;
    collider(x,.561,z,2.67,1.122,4.613,"Billiard table");
    box(x,.868,z,2.58,.344,4.54,walnut);
    for(const a of sides)for(const b of sides)
      lathe(x+a*.986,0,z+b*1.976,[[0,.211],[.17,.224],[.33,.144],[.5,.245],[.711,.212]],mahogany,8);
    box(x,.765,z,2.61,.049,4.59,brass);
    box(x,1.044,z,2.45,.042,4.38,felt);
    for(const q of sides) {
      box(x+q*1.27,1.087,z,.17,.19,4.63,mahogany);box(x,1.087,z+q*2.245,2.57,.19,.17,mahogany);
      for(const j of [-1,0,1])cyl(x+q*1.15,1.077,z+j*2.12,.1,.027,0x1d2821,8);
    }
    for(let i=0;i<10;i++)bud(x+rand()*1.8-.9,1.136,z+rand()*3.8-1.9,.073,.074,[0xf9e7c3,0xca4632,0xefb522,0x20304b][i%4],8);
    detailed("Billiard lights",()=>{
      for(let j=-1;j<=1;j++){
        const p=z+j*1.24;cyl(x,3.95,p,.024,1.14,brass,6);
        cyl(x,3.27,p,.441,.35,teal,12,.115);cyl(x,3.087,p,.428,.03,light);
      }
    });
  }
  function dinner(x,z) {
    collider(x,.58,z,4.73,1.16,2.03,"Dining table");
    box(x,.942,z,4.54,.202,1.88,walnut);
    for(const a of sides)for(const b of sides)box(x+2.04*a,.49,z+.72*b,.166,.98,.166,mahogany);
    box(x,1.08,z,4.73,.14,2.03,mahogany);box(x,1.16,z,4.78,.025,.6,0xf1d6a3);
    for(const d of sides) {
      for(let i=-1;i<=1;i++) {
        const p=x+i*1.41;
        box(p,.413,z+d*1.17,.78,.73,.63,mahogany);
        box(p,.911,z+d*1.47,.82,1.05,.124,walnut);box(p,1.04,z+d*1.54,.65,.53,.052,0xa04737);
        cyl(p,1.173,z+d*.646,.24,.035,cream,12);cyl(p+.34,1.226,z+d*.57,.068,.148,brass,8);
      }
      collider(x,.413,z+d*1.17,3.68,.73,.63,"Dining seats");
      collider(x,.718,z+d*1.47,3.68,1.436,.124,"Chair backs");
    }
    fruitBowl(x,1.18,z);
  }
  function fruitBowl(x,y,z) {
    cyl(x,y+.09,z,.21,.18,cream,10,.4);
    for(let i=0;i<10;i++) {
      const a=i*2.39;
      bud(x+cos(a)*.24,y+.235+(i%2)*.07,z+sin(a)*.24,.114,.117,i%3?0xe38323:0xcd3b27,6);
    }
  }
  function dresser(x,z,w=3) {
    box(x,.64,z,w,1.28,.81,walnut);
    collider(x,.6875,z,w+.159,1.375,.943,"Sideboard");
    box(x,1.32,z,w+.159,.11,.943,stone);
    for(const q of sides) {
      box(x+q*w*.245,.666,z+.415,w*.416,.939,.067,mahogany);
      bud(x+q*.178,.72,z+.476,.051,.063,brass);
    }
  }
  function interiors() {
    // Grand salon and transverse gallery
    for(const d of sides) {
      for(const z of [-4.86,3.51])column(d*5.22,z,7.54,.342);
      lamp(d*6.12,2.85,-6.79);
      sofa(d*4.12,-.65,-d*half,0x993931);
      frame(d*6.71,-.75,-d*half,()=>{paneling(3.06,5.1,0x42655b);lamp(0,2.93,.17);});
      frame(d*6.71,5.02,-d*half,()=>{paneling(1.768,7.46,0xc99362);lamp(0,2.51,.21);});
      frame(d*4.32,5.71,PI,()=>{paneling(3.62,7.46,0xc99362);art(0,2.95,.09,2.51,1.97,d<0?orangeStill:valley);});
      frame(0,-6.69,0,()=>lamp(d*1.68,2.92,.059));
    }
    frame(0,-6.69,0,()=>{
      paneling(3.92,7.48,0x386862);art(0,3.01,.09,2.64,2.36);dresser(0,.66,3.2);
      for(const q of sides)urn(q*1.09,1.374,.64,.42);
      box(0,5.78,.14,3.48,.14,.22,cream);
    });
    for(let j=-2;j<=2;j++)box(0,7.34,j*2.4-.48,13.76,.32,.26,walnut);
    for(let i=-2;i<=2;i++)box(i*2.53,7.323,-.51,.27,.35,12.55,walnut);
    for(const z of [-6.59,5.59]){box(0,5.27,z,13.67,.23,.42,cream);box(0,5.09,z,13.62,.11,.34,brass);}
    for(const d of sides) {
      box(d*6.58,5.26,-.5,.46,.23,12.61,cream);
      frame(d*6.74,-.5,-d*half,()=>{for(let j=-1;j<=1;j++)windowBay(j*3.73,6.287,0,1.84,1.53,false);});
    }
    lampTree(0,-.52,7.52,2.89,1.53);carpet(0,-.4,5.53,8.42);
    for(const d of sides) {
      frame(d*4.41,-13.69,0,()=>{paneling(4.17,7.44,0xaa6242);art(0,2.97,.1,2.55,1.93,d<0?valley:orangeStill);dresser(0,.61,2.81);});
      lampTree(d*3.83,-10.37,7.54,3.24,.922);
    }
    carpet(0,-10.62,9.15,2.87);
    // West library and east billiard salon
    frame(-12,10.68,PI,()=>{paneling(9.47);art(0,2.645,.095,3.11,2.01,valley);for(const q of sides)booksAt(q*3.296,2.7);});
    function booksAt(x,w) {frame(x,.11,0,()=>books(w));}
    frame(-16.711,1.23,half,()=>books(5.71));
    frame(-7.291,7.64,-half,()=>books(5.75));
    frame(-9.64,-1.688,0,()=>{paneling(4.49);art(0,2.773,.117,2.74,1.85,orangeStill);});
    carpet(-12,4.65,6.56,8.03);sofa(-12.07,6.87,PI,0x49645d);
    sofa(-13.56,2.11,0,0xa25839);lampTree(-12,4.44,4.52,1.002,.907);
    frame(12,10.68,PI,()=>{paneling(9.42,4.47,0x954f39);art(0,2.79,.126,3.15,2.01);
      for(const q of sides){lamp(q*2.36,2.61,.132);dresser(q*3.43,.715,2.06);}});
    frame(7.33,7.62,half,()=>paneling(5.73,4.52,0x954f39));
    frame(9.65,-1.7,0,()=>{paneling(4.33,4.5,0x954f39);art(0,2.69,.084,2.35,1.83,orangeStill);});
    frame(16.68,.51,-half,()=>paneling(4.11,4.5,0x954f39));
    billiards(12.13,4.26);sofa(11.98,8.81,PI,0x385f55);
    // The tiled orangery and the private dining room
    for(const d of sides) {
      frame(d*9.64,-2.311,PI,()=>{paneling(4.33,4.53,d===1?0x346464:0xc78348);art(0,2.73,.12,2.49,1.72,d>0?orangeStill:valley);});
      frame(d*15.13,-11.68,0,()=>{paneling(2.93,4.53,0x346464);lamp(0,2.81,.15);});
    }
    lampTree(12,-7.26,4.524,.75,1,.41);dinner(11.82,-7.48);carpet(11.82,-7.48,7.42,5.1);
    frame(-12.02,-7.44,0,()=>{
      box(0,.51,0,3.26,1.02,2.51,patterned);
      collider(0,.565,0,3.46,1.13,2.69,"Orangery island");
      box(0,1.06,0,3.46,.14,2.69,cream);
      for(const d of sides)urn(d*.94,1.13,0,.61);
      fruitBowl(0,1.14,0);
    });
    for(const x of [-15.1,-8.89])flowerPot(x,-10.74,.62);
  }

  // Gardens and skyline
  function urn(x,y,z,k=1) {
    lathe(x,y,z,[[0,.36*k],[.13*k,.36*k],[.21*k,.23*k],[.36*k,.19*k],[.48*k,.42*k],[.8*k,.51*k],[1.06*k,.34*k],[1.14*k,.42*k],[1.22*k,.42*k],[1.22*k,0]],0xc9784b,10);
    cyl(x,y+.85*k,z,.489*k,.052*k,cream,10);
    for(let i=0;i<10;i++){
      const a=i*2.4,r=.39*k*(i%3?.83:1.07),px=x+r*cos(a),pz=z+r*sin(a);
      bud(px,y+1.28*k,pz,.255*k,.21*k,i%2?0x3d6740:0x71883d,5);
      if(i%3)bud(px,y+(1.43+rand()*.17)*k,pz,.151*k,.171*k,i%2?0xc52b59:0xf06779,5);
    }
  }
  function flowerPot(x,z,k=1){
    urn(x,.01,z,k);collider(x,.612*k,z,.89*k,1.22*k,.89*k,"Terracotta");
  }
  function cypress(x,z,h,solidTree=true) {
    const r=h*.112;
    cyl(x,h*.137,z,r*.27,h*.264,0x694731,7);
    lathe(x,0,z,[[h*.083,.08*r],[h*.133,r*.75],[h*.29,r],[h*.54,r*.93],[h*.75,r*.644],[h*.88,r*.36],[h,0]],paint(0x376447,hedgeTex,1.75),9,rand());
    for(let i=0;i<5;i++) {
      const a=i*2.4;
      bud(x+.52*r*cos(a),h*(.28+.071*i),z+.52*r*sin(a),.52*r,h*.225,i%2?0x316049:0x42714b,5);
    }
    if(solidTree)collider(x,h*.392,z,1.63*r,h*.784,1.63*r,"Cypress");
  }
  function orange(x,z,h=4.67,solidTree=true) {
    const k=h/4.67;
    lathe(x,0,z,[[0,.234*k],[1.32*k,.183*k],[2.82*k,.113*k]],0x725034,8);
    for(let i=0;i<9;i++) {
      const a=i*2.4,r=i<7?1.11*k:.45*k, y=h*(i<7?.676:.84)+rand()*.33;
      const px=x+r*cos(a),pz=z+r*sin(a);
      if(i<5)bar([x,h*.27,z],[px,y,pz],.09*k,0x69472e,5);
      bud(px,y,pz,k*(.88+rand()*.41),k*(.91+rand()*.37),paint([0x4f833b,0x70933e,0x47793e,0x7e9c4b][i%4],hedgeTex,2.7),7);
      if(!solidTree)continue;
      for(let j=0;j<5;j++) {
        const a1=a+rand()*2-.99;
        bud(px+cos(a1)*k*.925,y-(.15+rand()*.63)*k,pz+sin(a1)*k*.925,.103*k,.12*k,j%2?0xe68622:0xffb52d,5);
      }
    }
    if(solidTree)collider(x,h*.311,z,.425*k,h*.622,.425*k,"Citrus");
  }
  function flowering(x,y,z,length,drop=1) {
    for(let i=0;i<length*4;i++) {
      const px=x+rand()*length-length/2,py=y-rand()**2*drop,pz=z+rand()*.27;
      bud(px,py,pz,.32+rand()*.24,.39+rand()*.33,paint(i%2?0x52813e:0x3d6437,hedgeTex,1.5),6);
      for(let j=0;j<3;j++)
        bud(px+rand()*.56-.28,py+.27-rand()*.46,pz+.26,.16+rand()*.13,.16+rand()*.203,[0xcc3064,0xdb4c7f,0xad255d,0xed7194][(i+j)%4],5);
    }
  }
  function bed(x,z,w,d,h=1.31,flowers=false) {
    box(x,.27,z,w,.54,d,stone);box(x,.566,z,w+.14,.117,d+.14,cream);
    box(x,(h+.51)/2,z,w-.134,h-.51,d-.134,hedgeM);
    collider(x,h/2,z,w,h,d,"Boxwood");
    if(flowers) {
      const n=Math.round((w+d)*1.7);
      for(let j=0;j<n;j++){
        const px=x+(rand()-.5)*(w-.27),pz=z+(rand()-.5)*(d-.27);
        bud(px,h+.053+rand()*.132,pz,.178,.166,j%3?0xd94664:0xffe5b9,5);
      }
    }
  }
  function fountain(x,z) {
    // Octagonal basin on a low plinth with two carved bowls.
    const oct=PI/8;
    detailed("Fountain basin",()=>{
      lathe(x,0,z,[[0,3.38],[.15,3.38],[.22,3.16],[.62,3.1],[.71,3.25],[.84,3.25],[.84,2.93],[.56,2.88],[.55,0]],stone,8,oct);
      lathe(x,0,z,[[.27,3.17],[.57,3.14]],patterned,8,oct);
      lathe(x,0,z,[[.733,2.98],[.733,0]],pool,8,oct);
    });
    lathe(x,0,z,[[.72,.77],[.96,.77],[1.09,.51],[1.24,.364],[1.51,.393],[1.78,1.22],[1.97,1.39],[2.05,1.39],[2.05,1.24],[1.91,.87],[1.91,0]],cream,16);
    lathe(x,0,z,[[2,1.265],[2,0]],pool,16);
    lathe(x,0,z,[[1.98,.449],[2.16,.305],[2.42,.184],[2.64,.27],[2.81,.707],[2.95,.786],[3.01,.786],[3.01,0]],stone,12);
    lathe(x,0,z,[[3.02,.729],[3.02,0]],pool,12);bud(x,3.24,z,.18,.324,brass,9);
    // The basin already reserves this footprint. Fill the shallow space below
    // each bowl so a descending player cannot get wedged under its curved lip.
    roundCollider(x,z,.733,2.05,1.39,"Fountain bowl");
    roundCollider(x,z,2.05,3.02,.786,"Upper bowl");
    roundCollider(x,z,3.02,3.564,.18,"Fountain finial");
    for(let i=0;i<12;i++) {
      const a=i*tau/12;
      for(const [origin,width,start,end] of [[1.35,.96,2.04,.745],[.773,.32,3,2.041]]) {
        let prev;
        for(let j=0;j<=6;j++){
          const t=j/6,r=origin+width*t;
          const p=[x+r*cos(a),start+.29*t-(start-end+.29)*t*t,z+r*sin(a)];
          if(prev)bar(prev,p,.024,j%3?0x96dbe2:0xd1f0df,4);
          prev=p;
        }
      }
    }
  }
  function gate(length) {
    const w=length/2;
    for(const d of sides){
      solid(d*(w+3.61)/2,1.71,0,w-3.61,3.42,.51,stone,"Garden wall");
      box(d*(w+3.61)/2,3.44,0,w-3.61,.153,.756,cream);
      for(let j=0;j<4;j++){
        const x=d*(3.66+j*(w-3.66)/4);
        box(x,1.853,0,.744,3.706,.781,stucco);
        box(x,3.75,0,.92,.193,.922,cream);
        if(j===0){bud(x,4.107,0,.245,.34,stone);lamp(x,2.74,.403);}
      }
    }
    solid(0,1.327,0,7.4,2.654,.245,teal,"Garden gate");
    for(let i=-13;i<=13;i++) {
      const x=i*.268,h=.85+.7*(1-(x/3.65)**2);
      box(x,2.64+h/2,0,.061,h,.061,rail);bud(x,2.65+h,0,.057,.133,brass,5);
      box(x,1.298,.147,.036,2.56,.04,sea);
    }
    for(const y of [.26,2.372,2.66,3.195])box(0,y,0,7.1,.1,.36,rail);
    for(const d of sides){box(.056*d,1.35,.154,.104,2.76,.1,rail);bud(.224*d,1.32,.267,.108,.12,brass);}
    collider(0,3.38,0,7.3,1.48,.145,"Gate crest");
  }
  function boundary() {
    // Keep even a jump from a tall planter inside the estate walls.
    for(const d of sides){
      collider(32.18*d,7,2,.4,14,60.5,"Map boundary",false);
      collider(0,7,2+d*30.18,64.5,14,.4,"Map boundary",false);
    }
    frame(0,32,PI,()=>gate(64));
    frame(0,-28,0,()=>gate(64));
    for(const d of sides)frame(d*32,2,-d*half,()=>{
      solid(0,1.637,0,60.46,3.274,.52,stone,"Estate wall");
      box(0,3.314,0,60.46,.17,.74,cream);
      for(let j=-5;j<=5;j++) {
        box(j*5.96,1.743,0,.682,3.486,.749,stucco);
        box(j*5.96,3.5,0,.862,.17,.958,cream);
        if(j%2)lamp(j*5.96,2.43,.42);
      }
    });
    for(const d of sides){
      for(let j=0;j<12;j++){
        const p=-30+j*5.3+rand()*1.5;
        cypress(d*(34.5+rand()*6),p,5+rand()*6,false);
        if(j%2)cypress(p,d*35+1,6+rand()*5,false);
        if(j%3===0)orange(p,d*37+1,7.5+rand()*4,false);
      }
      for(let i=0;i<5;i++)orange(d*(36+rand()*4),-23+i*12,7+rand()*6,false);
    }
    for(let k=0;k<3;k++) {
      const ridges=[],n=92;
      for(let j=0;j<n;j++){
        const a=tau*j/n,r=53+k*19+rand()*8;
        const h=5+5.5*k+sin(3*a+k)*3.5+5*cos(7*a)+rand()*5;
        ridges.push([at(r*cos(a),h,r*sin(a)),at((r-16)*cos(a),-1,(r-16)*sin(a))]);
      }
      for(let j=0;j<n;j++){
        const [a,b]=ridges[j],[c,d]=ridges[(j+1)%n];
        const tint=[0x698273,0x728f90,0x8d9fa6][k];
        face([a,b,c],tint);face([c,b,d],tint);
      }
    }
  }
  function westArcade() {
    // Open colonnade across the west garden, broken by two short solid bays.
    for(const x of [-28.2,-22.4]) {
      frame(x,-1,half,()=>{
        for(let i=-3;i<=3;i++)column(i*4.5,0,3.06,.31);
        for(let i=-3;i<3;i++)arcade(i*4.5+2.25,0,2.25,3.05,1.19,4.51,.42,stucco);
      });
    }
    solid(-25.3,4.57,-1,6.44,.23,27.65,cream,"Colonnade ceiling");
    roof(-25.3,-1,7.53,28.75,4.94,1.43);
    for(const z of [-10,-1,8])lampTree(-25.3,z,4.42,.84,.636);
    for(const [x,z] of [[-22.4,5.75],[-28.2,-7.75]])bed(x,z,1.174,3.72,1.62,true);
    for(const z of [-12.1,-2.88,9.6])flowerPot(-30.16,z,.941);
    frame(-22.4,-1,half,()=>{
      flowering(-9,4.51,.142,4.1,1.57);flowering(6.925,4.52,.224,4.6,1.18);
    });
  }
  function pergola() {
    for(const x of [21.81,28.24]){
      for(const z of [-13,-7,-1,5,11]){
        box(x,.26,z,.833,.52,.833,stone);box(x,3.45,z,.8,.281,.81,cream);
        solid(x,1.767,z,.577,3.534,.577,cream,"Pergola post");
      }
      box(x,3.73,-1,.372,.394,26.15,walnut);
      collider(x,3.73,-1,.372,.394,26.15,"Pergola beam");
    }
    detailed("Pergola rafters",()=>{
      for(let i=-13;i<=13;i++)box(25,3.988,i-1,8.04,.248,.233,walnut);
    });
    for(const z of [-10,2,8]){
      frame(21.81,z,-half,()=>flowering(0,3.823,.1,5.8,1.35));
      frame(28.24,z,half,()=>flowering(0,3.87,.2,5.94,1.04));
    }
    for(const z of [-10,2])bed(21.83,z,1.04,4.56,1.27,true);
    for(const z of [-4,8])bed(28.23,z,1.04,4.58,1.62);
    for(const z of [-12,0,12])cypress(30.21,z,7.48);
    bed(25,-4,1.67,2.63,1);orange(25,-4,4.5);
  }
  function umbrella(x,z,canvas) {
    const n=16;
    cyl(x,1.64,z,.055,3.26,walnut,8);
    detailed("Sunshade",()=>{
      for(let j=0;j<n;j++){
        const a=tau*j/n,b=tau*(j+1)/n;
        const a1=at(x+2.42*cos(a),2.58,z+2.42*sin(a)),b1=at(x+2.42*cos(b),2.58,z+2.42*sin(b));
        const m=j%2?cream:canvas;
        // The canopy underside faces the upward clearance rays.
        face([at(x,3.47,z),a1,b1],m);
        face([a1,b1,at(x+2.42*cos(b),2.39,z+2.42*sin(b)),at(x+2.42*cos(a),2.39,z+2.42*sin(a))],m);
      }
    });
    cyl(x,3.5,z,.109,.19,brass,8);
    detailed("Cafe table",()=>{
      cyl(x,.472,z,1.083,.91,teal,10);cyl(x,.983,z,1.175,.142,cream,12);
    });
    collider(x,2.213,z,.126,2.46,.126,"Parasol");
  }
  function rearCourt() {
    // Raised reflecting pond beside the rear gallery, with a clear cross path.
    const x=7.83,z=-21.342;
    detailed("Reflecting pool",()=>{
      box(x,.346,z,13.71,.692,5.27,patterned);
      flat(x,z,13.58,5.16,pool,.709);
      for(const d of sides){
        box(x+d*6.742,.711,z,.397,.202,5.55,cream);
        box(x,.711,z+d*2.597,13.8,.202,.345,cream);
      }
    });
    for(const x of [-13.6,-7.17])umbrella(x,-20.27,0xb94835);
    for(const x of [-26.61,-18.44,18.46,26.61]){
      bed(x,-22.72,2.8,4.74,1.09,true);cypress(x,-22.72,7+rand()*2.4);
    }
    for(const x of [-21.96,22.86]){bed(x,-16.42,5.41,1.6,1.58);orange(x,-16.42,5.22);}
    for(const d of sides){flowerPot(3.36*d,-14.89,1.162);cypress(d*29.63,-18.92,7.23);}
  }
  function court() {
    fountain(0,20.56);
    for(const d of sides) {
      bed(12*d,14.37,8.66,1.593,1.05,true);
      for(const x of [8.61,15.46])cypress(x*d,14.37,6.8+rand()*.93);
      for(const x of [6.65,18.32,28.67]) {
        bed(x*d,27.82,2.84,4.61,1.23,x!==18.32);
        if(x===6.65) cypress(x*d,27.79,7.47);else orange(x*d,27.73,5.86);
      }
      bed(d*14.61,22.73,7.63,1.81,1.587);
      bed(d*23.34,18.89,2.67,6.117,1.12,true);orange(23.34*d,18.96,5.61);
      bed(d*30.12,20.81,1.686,9.43,1.88);
      for(const z of [17.78,23.83])cypress(d*30.11,z,8.88);
      flowerPot(5.915*d,10.772,1.129);
      frame(12*d,11,0,()=>flowering(1.785*d,4.916,.926,4.284,1.419));
    }
  }
  function ground() {
    // Composited rectangular paving without coplanar overlay meshes.
    const surfaces=[
      [0,2,90,82,grass], [0,21.61,17.4,21.03,paving], [0,17.2,39.5,12.39,paving],
      [0,8.75,14,5.65,limestone], [0,13.41,14.2,4.85,limestone],
      [0,-20.87,42.43,14.55,paving], [0,-14.38,34.64,5.72,paving],
      [-25.3,-1,6.4,28.46,limestone],[25,-1,6.5,26.28,paving],
      [0,-.53,14,13.05,paint(white,marble,3.58)],[0,-10.5,14,7,limestone],
      [-12,-.51,10,23.04,floorWood],[12,-.51,10,23.03,floorWood],[-12,-7,10,10,patterned]
    ];
    for(const d of sides){
      surfaces.push([d*19.7,-1.3,5.54,28.85,paving],[d*25.24,14.91,8.57,7.26,paving],
        [d*24.72,-15.81,9.95,5.935,paving],[d*21.56,5.22,6.79,4.7,paving],
        [d*21.57,-7.32,6.74,4.33,paving],[d*13.63,26.65,13.8,4.75,paving],
        [d*5.87,20.65,.31,22.5,darkTile],[0,20.55+5.73*d,12.02,.31,darkTile]);
    }
    // Split only at material boundaries active in the current X strip.
    const xs=[...new Set(surfaces.flatMap(([x,,w])=>[x-w/2,x+w/2]))].sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i++){
      const x=(xs[i]+xs[i-1])/2, active=surfaces.filter(([X,,W])=>abs(x-X)<W/2);
      const zs=[...new Set(active.flatMap(([,z,,d])=>[z-d/2,z+d/2]))].sort((a,b)=>a-b);
      for(let j=1;j<zs.length;j++){
        const z=(zs[j]+zs[j-1])/2;
        const tile=active.findLast(([,Z,,D])=>abs(z-Z)<D/2);
        if(tile)flat(x,z,xs[i]-xs[i-1],zs[j]-zs[j-1],tile[4],0);
      }
    }
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(94,94),hidden);
    floor.rotation.x=-half;floor.name="G55FLR_Mansion";floorObjects.push(floor);colliders.push(floor);map.add(floor);
  }

  // Bake an orthographic height field along the sun direction once, with no
  // renderer access, render targets, or per-frame shadow passes.
  function sunHeight() {
    const size=1536, pixels=new Uint8Array(size*size), k=size/88;
    function raster(p,a,b,c) {
      const y0=p[a+1],y1=p[b+1],y2=p[c+1];
      if(max(y0,y1,y2)<.065)return;
      const ax=(p[a]-y0*sx+44)*k-.5,az=(p[a+2]-y0*sz+44)*k-.5;
      const bx=(p[b]-y1*sx+44)*k-.5,bz=(p[b+2]-y1*sz+44)*k-.5;
      const cx=(p[c]-y2*sx+44)*k-.5,cz=(p[c+2]-y2*sz+44)*k-.5;
      const left=max(0,Math.ceil(min(ax,bx,cx))),right=min(size-1,Math.floor(max(ax,bx,cx)));
      const top=max(0,Math.ceil(min(az,bz,cz))),bottom=min(size-1,Math.floor(max(az,bz,cz)));
      if(top>bottom||left>right)return;
      const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      if(abs(det)<.00001)return;
      const ux=(cz-az)/det,uz=(ax-cx)/det,vx=(az-bz)/det,vz=(bx-ax)/det;
      for(let z=top;z<=bottom;z++) {
        let u=(left-ax)*ux+(z-az)*uz,v=(left-ax)*vx+(z-az)*vz,t=z*size+left;
        for(let x=left;x<=right;x++,t++,u+=ux,v+=vx) {
          if(u<0||v<0||u+v>1)continue;
          const h=(max(0,y0+u*(y1-y0)+v*(y2-y0))*15+.5)|0;
          if(h>pixels[t])pixels[t]=min(h,255);
        }
      }
    }
    for(const {p,idx} of chunks.values())for(let i=0;i<idx.length;i+=3)raster(p,idx[i]*3,idx[i+1]*3,idx[i+2]*3);
    const tex=new THREE.DataTexture(pixels,size,size,THREE.RedFormat);
    tex.needsUpdate=true;return tex;
  }
  function contactField() {
    const size=768,k=size/72, pixels=new Uint8Array(size*size);
    for(const [l,r,b,t,h] of blocks) {
      const x0=max(0,Math.floor((l+34)*k)),x1=min(size-1,Math.ceil((r+38)*k));
      const z0=max(0,Math.floor((b+34)*k)),z1=min(size-1,Math.ceil((t+38)*k));
      const reach=.47+.39*h;
      for(let i=z0;i<=z1;i++)for(let j=x0;j<=x1;j++) {
        const x=(j+.5)/k-36,z=(i+.5)/k-36;
        const dx=max(l-x,x-r,0),dz=max(b-z,z-t,0);
        const shade=max(0,1-Math.sqrt(dx*dx+dz*dz)/reach);
        const index=i*size+j;pixels[index]=max(pixels[index],Math.round(252*shade*shade));
      }
    }
    const tex=new THREE.DataTexture(pixels,size,size,THREE.RedFormat);
    tex.magFilter=tex.minFilter=THREE.LinearFilter;tex.needsUpdate=true;return tex;
  }
  function bake() {
    const pixels=new Uint8Array(layers.length*256*256*4);
    layers.forEach((layer,i)=>pixels.set(layer,i*256*256*4));
    const tiles=new THREE.DataArrayTexture(pixels,256,256,layers.length);
    tiles.magFilter=THREE.NearestFilter;tiles.minFilter=THREE.NearestMipmapLinearFilter;
    tiles.wrapS=tiles.wrapT=THREE.RepeatWrapping;tiles.generateMipmaps=true;tiles.needsUpdate=true;
    const heights=sunHeight(),contact=contactField();
    // Static and animated surfaces sample the same sunlight, room boundaries
    // and lamp falloff. The height texture stays owned by the map material.
    const lightField=`
        uniform sampler2D heights;
        uniform vec3 sun;
        float sunlit(vec3 p) {
          vec2 uv=(p.xz-p.y*sun.xz)/88.+.5;
          if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))return 1.;
          vec2 q=uv*vec2(textureSize(heights,0))-.5;
          ivec2 k=ivec2(floor(q));
          vec4 d=vec4(texelFetch(heights,k,0).r,texelFetch(heights,k+ivec2(1,0),0).r,
                      texelFetch(heights,k+ivec2(0,1),0).r,texelFetch(heights,k+ivec2(1,1),0).r);
          vec4 lit=step(d,vec4((p.y+.079)/17.0));
          vec2 f=fract(q);
          return mix(mix(lit.x,lit.y,f.x),mix(lit.z,lit.w,f.x),f.y);
        }
        vec2 lampResponse(vec3 p,vec3 n,vec2 lamp) {
          vec2 d=(vec2(abs(p.x),p.z)-lamp)/3.65;
          vec3 inward=normalize(vec3(lamp.x*sign(p.x),3.62,lamp.y)-p+vec3(.0001));
          return vec2(1./(1.+dot(d,d)),dot(n,inward)*.116);
        }
        vec2 lampPair(vec3 p,vec3 n,float x,vec2 centers,float divider) {
          float t=smoothstep(divider-.6,divider+.6,p.z);
          vec2 response=vec2(0.);
          if(t<1.)response+=(1.-t)*lampResponse(p,n,vec2(x,centers.x));
          if(t>0.)response+=t*lampResponse(p,n,vec2(x,centers.y));
          return response;
        }
        vec3 skyFill(vec3 n) {
          return vec3(.678,.747,.813)+vec3(.067,.068,.071)*n.y;
        }
        vec3 mansionAmbient(vec3 p,vec3 n,vec3 ambient,bool moving) {
          float indoor=(1.-smoothstep(6.76,7.35,abs(p.x)))*(1.-smoothstep(9.92,10.7,abs(p.z+4.)));
          float wing=smoothstep(6.65,7.25,abs(p.x))*(1.-smoothstep(16.7,17.25,abs(p.x)))*
                     (1.-smoothstep(11.27,11.9,abs(p.z+.5)));
          float room=min(1.,indoor+wing)*(1.-smoothstep(4.5+indoor*2.94,5.02+indoor*2.94,p.y));
          if(room<=0.)return ambient;
          const vec2 hallLamps=vec2(-11.,-.5),wingLamps=vec2(-7.2,4.6);
          vec2 light=vec2(0.);
          if(moving) {
            // Blend light contributions across doorways without moving the lamps.
            float side=smoothstep(6.4,7.6,abs(p.x));
            if(side<1.)light+=(1.-side)*lampPair(p,n,0.,hallLamps,-7.);
            if(side>0.)light+=side*lampPair(p,n,12.,wingLamps,-2.);
          } else {
            vec2 lamp=wing>.55?vec2(12.,p.z<-2.?wingLamps.x:wingLamps.y)
                               :vec2(0.,p.z<-7.?hallLamps.x:hallLamps.y);
            light=lampResponse(p,n,lamp);
          }
          ambient=mix(ambient,vec3(.64,.592,.537)+vec3(.341,.304,.229)*light.x,room);
          float edge=1.-smoothstep(.0,.67,min(abs(abs(p.x)-6.8),abs(p.z+6.8)));
          ambient+=room*(vec3(.92,.83,.66)*light.y-vec3(.058)*edge);
          return ambient;
        }`;
    const material=new THREE.ShaderMaterial({
      name:"Aurelia masonry and foliage",side:THREE.DoubleSide,lights:true,
      uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
        tiles:{value:tiles},heights:{value:heights},contact:{value:contact},
        sun:{value:new THREE.Vector3(sx,1,sz)}, haze:{value:scene.fog.color}},
      vertexShader:`
        attribute vec3 tint;
        attribute vec3 surface;
        varying vec3 vTint,vPos,vNormal,vTile;
        varying vec3 vLightPosition,vLightNormal;
        void main() {
          vTint=tint; vTile=surface; vNormal=normal; vPos=position;
          vLightPosition=(modelViewMatrix*vec4(position,1.)).xyz;
          vLightNormal=normalMatrix*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        precision highp sampler2DArray;
        #include <common>
        #include <lights_pars_begin>
        uniform sampler2DArray tiles;
        uniform sampler2D contact;
        uniform vec3 haze;
        ${lightField}
        varying vec3 vTint,vPos,vNormal,vTile;
        varying vec3 vLightPosition,vLightNormal;

        // Sun and ambient are already baked. Three.js supplies local lights in
        // view space. Skip inactive lights in the engine's persistent pool.
        vec3 localIrradiance(vec3 normalVS) {
          vec3 sum=vec3(0.);
          IncidentLight light;
          #pragma unroll_loop_start
          for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
            if (max3(pointLights[i].color)>0.) {
              getPointLightInfo(pointLights[i],vLightPosition,light);
              sum+=light.color*saturate(dot(normalVS,light.direction));
            }
          }
          #pragma unroll_loop_end
          #pragma unroll_loop_start
          for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
            if (max3(spotLights[i].color)>0.) {
              getSpotLightInfo(spotLights[i],vLightPosition,light);
              sum+=light.color*saturate(dot(normalVS,light.direction));
            }
          }
          #pragma unroll_loop_end
          return sum;
        }
        void main() {
          vec3 n=gl_FrontFacing?vNormal:-vNormal;
          vec3 p=vPos;
          vec3 texel=texture(tiles,vec3(vTile.xy,max(vTile.z,0.))).rgb;
          vec3 base=vTint*texel;
          float sunAmount=sunlit(p+.062*n)*max(dot(n,normalize(sun)),0.);
          float groundAO=texture2D(contact,p.xz/72.+.5).r;
          float falloff=1.-smoothstep(.0,1.38,max(0.,p.y));
          float ao=1.-groundAO*falloff*(.25+.24*max(0.,n.y));
          vec3 ambient=mansionAmbient(p,n,skyFill(n),false);
          vec3 lit=ambient+vec3(.461,.388,.279)*sunAmount;
          vec3 rgb=base*lit*ao;
          if(vTile.z<-.5)rgb=base*1.14;
          float dist=length(cameraPosition-p);
          float mist=smoothstep(20.,125.,dist);
          vec3 linearColor=pow(max(rgb,vec3(0.)),vec3(2.2));
          if(vTile.z>=0.) {
            vec3 direct=localIrradiance(gl_FrontFacing?vLightNormal:-vLightNormal);
            if(max3(direct)>0.)linearColor+=BRDF_Lambert(pow(base,vec3(2.2)))*direct;
          }
          gl_FragColor=vec4(mix(linearColor,haze,mist*.94),1.);
          #include <colorspace_fragment>
        }`
    });
    // The engine's map manager finds textures on material properties when
    // switching rounds. Keep references there as well as in the uniforms.
    Object.assign(material,{tiles,heights,contact});
    for(const [key,part] of chunks) {
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(part.p,3));
      geometry.setAttribute("normal",new THREE.Float32BufferAttribute(part.n,3));
      geometry.setAttribute("surface",new THREE.Float32BufferAttribute(part.uv,3));
      geometry.setAttribute("tint",new THREE.Uint8BufferAttribute(part.rgb,3,true));
      geometry.setIndex(part.idx);geometry.computeBoundingBox();geometry.computeBoundingSphere();
      const mesh=new THREE.Mesh(geometry,material);mesh.name="Villa "+key;map.add(mesh);
    }
    chunks.clear();layers.length=0;

    // vViewPosition already includes skinning. Reconstruct the surface in
    // world space for either camera, including limbs crossing a doorway.
    return function modelShader(shader) {
      shader.uniforms.heights=material.uniforms.heights;
      shader.uniforms.sun=material.uniforms.sun;
      shader.fragmentShader=shader.fragmentShader
        .replace("#include <lights_pars_begin>",`
          #include <lights_pars_begin>
          ${lightField}
          #if NUM_DIR_LIGHTS > 0
            void mansionSun(DirectionalLight source,out IncidentLight result,float visibility) {
              getDirectionalLightInfo(source,result);
              result.color*=visibility;
            }
          #endif`)
        .replace("#include <lights_fragment_begin>",`
          vec3 worldPoint=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
          vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
          float sunlight=sunlit(worldPoint+.062*worldNormal);
          #define getDirectionalLightInfo(L,I) mansionSun(L,I,sunlight)
          #include <lights_fragment_begin>
          #undef getDirectionalLightInfo
          // Convert the map's display-space fill ratio to linear irradiance.
          // Direct point and spot contributions stay in the standard shader.
          vec3 outside=skyFill(worldNormal);
          irradiance*=pow(mansionAmbient(worldPoint,worldNormal,outside,true)/outside,vec3(2.2));`);
    };
  }
  function sky() {
    scene.background=new THREE.Color(0xf7e7c8);scene.fog=new THREE.Fog(0xd9e3db,25,116);
    const geo=new THREE.SphereGeometry(210,48,28);
    const material=new THREE.ShaderMaterial({
      side:THREE.BackSide,depthWrite:false,uniforms:{sun:{value:new THREE.Vector3(sx,1,sz).normalize()}},
      vertexShader:`
        varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);
        }`,
      fragmentShader:`
        varying vec3 ray;
        uniform vec3 sun;
        float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          vec3 d=normalize(ray);
          float y=max(.0,d.y),s=max(.0,dot(d,sun));
          vec3 color=mix(vec3(.84,.895,.859),vec3(.145,.461,.787),smoothstep(-.06,.62,y));
          color=mix(color,vec3(.059,.252,.584),smoothstep(.39,1.,y));
          vec2 p=d.xz/max(y,.043)*1.47;
          float f=noise(p)*.52+noise(p*2.24)*.26+noise(p*4.2)*.145+noise(p*8.6)*.075;
          float cl=smoothstep(.525,.712,f)*smoothstep(.05,.28,y)*.73;
          color=mix(color,vec3(1.,.982,.913),cl)+vec3(1.,.76,.48)*(.27*pow(s,24.)+.62*pow(s,740.)+2.*smoothstep(.9997,.99986,s));
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`
    });
    const dome=new THREE.Mesh(geo,material);
    dome.name="Summer sky";dome.renderOrder=1000;scene.add(dome);
  }

  function navigation() {
    const width=64,cellSize=1,origin=-32;
    // One shared origin for both axes. The first four rows are outside the
    // north boundary. Clear only cells with enough room for a standing actor.
    const walkable=new Uint8Array(width*width);
    function inside(x,z,m) {return abs(x)<31.74-m && z>-27.74+m && z<31.74-m;}
    function hasLineOfSight(a,b,margin=.12) {
      if(!inside(a.x,a.z,margin)||!inside(b.x,b.z,margin))return false;
      const dx=b.x-a.x,dz=b.z-a.z;
      const left=min(a.x,b.x)-margin,right=max(a.x,b.x)+margin;
      const near=min(a.z,b.z)-margin,far=max(a.z,b.z)+margin;
      for(let i=0;i<blocks.length;i++) {
        const box=blocks[i];
        if(box[0]>=right||box[1]<=left||box[2]>=far||box[3]<=near)continue;
        // Non-overlapping bounding boxes were rejected above. Any remaining
        // axis-aligned segment intersects, including all grid neighbor tests.
        if(!dx||!dz)return false;
        const u=(box[0]-margin-a.x)/dx,v=(box[1]+margin-a.x)/dx;
        const r=(box[2]-margin-a.z)/dz,t=(box[3]+margin-a.z)/dz;
        if(max(0,min(u,v),min(r,t))<min(1,max(u,v),max(r,t)))return false;
      }
      return true;
    }
    for(let i=0;i<walkable.length;i++){
      const p={x:origin+(i%width+.5)*cellSize,z:origin+(Math.floor(i/width)+.5)*cellSize};
      walkable[i]=hasLineOfSight(p,p,.56)?1:0;
    }
    return {grid:{width,cellSize,origin,walkable},hasLineOfSight};
  }

  sky();ground();house();interiors();court();westArcade();pergola();rearCourt();boundary();
  const modelShader=bake();
  scene.add(map);map.updateMatrixWorld(true);
  const world={
    map,spawn,colliders,floorObjects,navigation:navigation(),lighting:{...WORLD_SETTINGS.lighting,modelShader},isLoaded:true,
    resetPlayer(player){player.reset({position:spawn.clone(),yaw:WORLD_SETTINGS.spawnYaw});}
  };
  world.ready=Promise.resolve(world);
  return world;
}

