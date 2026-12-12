import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = 2 * Math.PI;
const vec = (x,y,z) => new THREE.Vector3(x,y,z);
const material = (color, roughness=.62) => new THREE.MeshStandardMaterial({color, roughness, side: THREE.DoubleSide});

function mesh(parent, geometry, mat, x=0,y=0,z=0) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(x,y,z);
  parent.add(m);
  return m;
}

// Batch repeated fine structures in local coordinates so they move with the original joints.
function batch(parent, geometries, color) {
  const merged = mergeGeometries(geometries);
  geometries.forEach(g => g.dispose());
  return mesh(parent, merged, material(color));
}
function strand(points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => vec(...p)));
  return new THREE.TubeGeometry(curve, 10, radius, 5);
}
function petal(length,width,angle,tilt,base) {
  return new THREE.SphereGeometry(1,12,6).scale(length/2,.008,width)
    .translate(length/2,0,0).rotateZ(tilt).rotateY(angle).translate(...base);
}

// Domed, tapered blades, with species-specific teeth and side veins that follow the surface.
function blade(parent, length, width, teeth, depth, color, orientation, base) {
  const vertices=[],indices=[],veins=[];
  const n = teeth ? teeth*4 : 48;
  const surface = (t, u) => {
    const tooth = teeth && t > .08 && t < .94 ? depth * ((t*teeth)%1) : 0;
    const w = width * Math.sin(Math.PI*t)**.76 * (1.24-.57*t) * (1-tooth);
    return [w*u, .018*Math.sin(t*Math.PI) - Math.abs(w*u)*.12, -length*t];
  };
  const transform = g => g.rotateY(orientation).translate(...base);
  for (let i=0;i<=n;i++) for(let k=0;k<9;k++) {
    vertices.push(...surface(i/n,k/4-1));
    const j=i*9+k;
    if (i && k) indices.push(j-10,j-9,j,j-10,j,j-1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const leaf = mesh(parent,transform(geometry),material(color,.44));
  veins.push(transform(strand([[0,0,length*.16],surface(.25,0),surface(.5,0),surface(.75,0),surface(.98,0)],.003)));
  for(let i=1;i<=7;i++) for(const s of [-1,1]) {
    const t=i*.10;
    veins.push(transform(strand([surface(t,0),surface(t+.05,s*.48),surface(t+.12,s*.9)],.0014)));
  }
  batch(parent,veins,'#acc767');
  return leaf;
}

export function detailLeaves(root) {
  for(const [id,len,w,n,d,color] of [
    ['A',.42,.14,0,0,'#39813c'], ['B',.44,.12,12,.21,'#6f9c33'],
    ['C',.38,.135,24,.075,'#185d38'], ['D',.45,.138,17,.15,'#518b28'],
  ]) {
    const node=root.getObjectByName('Leaf'+id);
    node.children.forEach(c=>{ c.visible=false; });
    blade(node,len,w,n,d,color,0,[0,0,len/2]);
  }
  const lens = root.getObjectByName('MagLens');
  lens.material.opacity=.22;
  for(const z of [.14,.34]) mesh(root.getObjectByName('MagnifierTool'),
    new THREE.TorusGeometry(.028,.005,8,24),material('#e0ae50',.28),0,0,z);
}

export function detailField(root) {
  const trunk = root.getObjectByName('PineStemPivot');
  const herb = root.getObjectByName('DandelionModel');
  for(const child of [...trunk.children,...herb.children]) {
    if (/PineCrown|DandLeaf/.test(child.name)) child.visible=false;
  }
  const branches=[], needles=[[],[]];
  for(let i=0;i<34;i++) {
    const a=i*2.4, y=.48+i*.021, r=.35-i*.008;
    branches.push(strand([[0,y,0],[r*.6,y+.02,0],[r,y+.085,0]],.012).rotateY(a));
    for(let j=0;j<23;j++) {
      const t=.24+.76*j/23;
      needles[j%2].push(new THREE.ConeGeometry(.022,.19,5)
        .rotateZ(-.8).rotateX(Math.sin(j*2.4)*1.2).translate(t*r+.035,y+.04+.08*t*t,0).rotateY(a));
    }
  }
  batch(trunk,branches,'#6a452e');
  needles.forEach((set,i)=>batch(trunk,set,i?'#346f38':'#165031'));
  for(let i=0;i<9;i++) blade(herb,.29,.05,5,.58,'#59862f',i*tau/9,[0,.018+i*.002,0]);
  const flower=root.getObjectByName('DandSeg3');
  flower.getObjectByName('DandBloom').scale.multiplyScalar(.62);
  batch(flower,Array.from({length:55},(_,i)=>petal(.137-i*.001,.012,2.4*i,.16+i*.018,[0,.22,0])),'#ffbf09');
  const roots=[];
  for(const x of [-.55,.75]) for(let j=0;j<13;j++){
    const r=(j-6)*(x<0?.058:.027), h=.115+(j%4)*.045;
    roots.push(strand([[x,.54,.401],[x+r*.3,.39,.418],[x+r,h+.08,.45],[x+r*1.1,h,.455]],j===6?.018:.006));
  }
  batch(root,roots,'#c6995e');
  const fan=root.getObjectByName('WindBlowerTool');
  const guard=[];
  for(const radius of [.065,.125,.19]) guard.push(new THREE.TorusGeometry(radius,.006,6,32).rotateY(Math.PI/2).translate(.13,.12,0));
  for(let i=0;i<8;i++) guard.push(new THREE.CylinderGeometry(.004,.004,.2,6).translate(0,.1,0).rotateX(i*tau/8).translate(.13,.12,0));
  batch(fan,guard,'#334746');
  const button=mesh(fan,new THREE.CylinderGeometry(.061,.072,.052,20),material('#ce4023'),0,.337,0);
  button.name='FanPower';
  return button;
}

export function detailPond(root) {
  const lily=root.getObjectByName('WaterLilyModel');
  lily.children.forEach(c=>{if(/Petal|Disc/.test(c.name))c.visible=false;});
  mesh(lily,new THREE.CylinderGeometry(.22,.216,.024,64,1,false,.18,tau-.36),material('#32793e',.35),0,.06,0);
  batch(lily,Array.from({length:24},(_,i)=>petal(.135-i*.002,.032,i*2.4,.25+i*.036,[0,.082,0])),'#f49eb2');
  mesh(lily,new THREE.SphereGeometry(.037,16,8),material('#eeb431'),0,.128,0);
  const hy=root.getObjectByName('WaterHyacinthModel');
  const roots=[];
  for(let j=0;j<24;j++){
    const x=.0038*(j-12), z=.035*Math.cos(j*2.4);
    roots.push(strand([[x*.5,0,z],[x*1.5,-.08,z],[x*1.8,-.145+(j%4)*.011,z]],.003));
  }
  batch(hy,roots,'#433045');
  for(let i=0;i<5;i++){
    const leaf=hy.getObjectByName('HyLeaf_'+i);
    leaf.scale.y*=1.9;
    leaf.position.y+=.025;
    hy.getObjectByName('AirSac_'+i).scale.y*=1.55;
  }
  batch(hy,Array.from({length:25},(_,i)=>petal(.074,.023,i*2.4,.44,[0,.102+i*.005,0])),'#8f59c5');
  const val=root.getObjectByName('VallisneriaModel');
  const ribbons=[];
  for(let i=0;i<9;i++){
    const g=new THREE.PlaneGeometry(.028,.55,1,22);
    const p=g.attributes.position;
    for(let k=0;k<p.count;k++) {
      const t=p.getY(k)/.55+.5;
      p.setXYZ(k,p.getX(k)+(i-4)*.05*t+.025*Math.sin(t*8+i)*t,.55*t-.14,.04*Math.cos(t*5+i));
    }
    g.computeVertexNormals();
    ribbons.push(g);
  }
  val.children.forEach(c=>{if(c.name.startsWith('ValRibbon'))c.visible=false;});
  batch(val,ribbons,'#248040');
  const cattail=root.getObjectByName('CattailModel');
  batch(cattail,Array.from({length:6},(_,i)=>strand([[0,-.14,0],[(i-2.5)*.025,.3,.015],[(i-2.5)*.062,.52+.05*Math.cos(i),.025]],.008)),'#59832a');
}

export function detailDesert(root) {
  const cactus=root.getObjectByName('CactusPot');
  const ribs=[],spines=[];
  for(let j=0;j<12;j++){
    const a=j*tau/12;
    ribs.push(strand([[.128,.35,0],[.129,.82,0],[.128,.99,0],[.088,1.073,0],[.01,1.11,0]],.017).rotateY(a));
    for(let i=0;i<7;i++) for(const tilt of [-.95,-1.58,-2.15]) spines.push(
      new THREE.ConeGeometry(.004,.046,5).translate(0,.023,0).rotateZ(tilt)
        .translate(.143,.406+.091*i,0).rotateY(a));
  }
  batch(cactus,ribs,'#387438');
  batch(cactus,spines,'#f5d596');
  for(const name of ['CactusPot','BroadLeafPot']) {
    const pot=root.getObjectByName(name);
    mesh(pot,new THREE.TorusGeometry(.25,.024,10,48).rotateX(Math.PI/2),material('#ad5333'),0,.32,0);
    const sand=Array.from({length:96},(_,i)=>new THREE.IcosahedronGeometry(.008+(i%4)*.003)
      .translate(.022*Math.sqrt(i),.345,0).rotateY(i*2.4));
    batch(pot,sand,'#b08955');
  }
  for(let i=0;i<6;i++){
    const pivot=root.getObjectByName('BroadLeafPivot_'+i);
    pivot.getObjectByName('BroadBlade_'+i).visible=false;
    blade(pivot,.34,.106,0,0,'#44872d',-Math.PI/2,[.11,.06,0]);
  }
  for(const id of ['LeftScale','RightScale']){
    const scale=root.getObjectByName(id);
    const marks=Array.from({length:11},(_,i)=>new THREE.BoxGeometry(i%5?.065:.126,.007,.009).translate(.64,.04+i*.06,.096));
    batch(scale,marks,'#264839');
  }
}

export function detailFastener(root) {
  const bench = root.getObjectByName('FastenerBench');
  const rail = material('#728184', .35);
  rail.metalness = .55;
  for(const z of [-.245,.245]) {
    mesh(bench,new THREE.BoxGeometry(2.95,.035,.042),rail,0,.305,z);
    for(const x of [-1.42,1.42]) mesh(bench,new THREE.BoxGeometry(.05,.20,.046),rail,x,.20,z);
    mesh(root.getObjectByName('FabricSled'),new THREE.BoxGeometry(.15,.025,.085),rail,0,-.015,z);
  }
  for(const x of [-.75,.64]) {
    mesh(bench,new THREE.BoxGeometry(1.13,.04,.445),material('#674833'),x,.02,.78);
  }
  for (const count of [5,15]){
    const strip=root.getObjectByName('Hooks'+count+'Strip');
    const hooks=[];
    strip.children.forEach(c=>{
      if(!c.name.includes('_Curl_'))return;
      c.visible=false;
      const {x,y,z}=c.position;
      hooks.push(strand([[x-.018,y-.008,z],[x-.018,y+.014,z],[x+.009,y+.024,z],[x+.026,y+.006,z],[x+.023,y-.014,z]],.007));
    });
    batch(strip,hooks,'#753f21');
  }
  const cloth=root.getObjectByName('FabricSled'), loops=[];
  for(let j=0;j<24;j++) for(let i=0;i<8;i++) loops.push(
    new THREE.TorusGeometry(.022,.004,5,12,Math.PI).rotateZ(Math.PI).rotateY(Math.PI/2)
      .translate(-.49+j*.042,-.027,-.175+i*.05));
  batch(cloth,loops,'#235459');
  const stitches=Array.from({length:48},(_,i)=>new THREE.BoxGeometry(.015,.004,.41).translate(-.5+i*.021,.031,0));
  batch(cloth,stitches,'#519296');
  const grip=root.getObjectByName('PullHandle');
  batch(grip,Array.from({length:9},(_,i)=>new THREE.TorusGeometry(.044,.005,6,20).translate(.12,0,-.12+i*.03)),'#a42514');
  grip.getObjectByName('HandleGrip').material.color.set('#d52c1a');
}
