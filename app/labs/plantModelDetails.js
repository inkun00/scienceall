import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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
function strand(points, radius, segments=10) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => vec(...p)));
  return new THREE.TubeGeometry(curve, segments, radius, 5);
}
function petal(length,width,angle,tilt,base) {
  return new THREE.SphereGeometry(1,12,6).scale(length/2,.008,width)
    .translate(length/2,0,0).rotateZ(tilt).rotateY(angle).translate(...base);
}

// Domed, tapered blades, with species-specific teeth and side veins that follow the surface.
// Follow the leaf's narrowing width with UV coordinates so that veins end
// at its actual margin. The reference photos remain separate in the loupe.
function cuticle(id, seed) {
  const cv=document.createElement('canvas');
  cv.width=320;
  cv.height=512;
  const c=cv.getContext('2d');
  let state=seed;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const grad=c.createLinearGradient(0,0,320,0);
  for(const [at,color] of [[0,'#cbc3a3'],[.24,'#d3d6c5'],[.48,'#f2f0d2'],[.53,'#dbe0c0'],[.82,'#dee0cf'],[1,'#c6bb8f']])
    grad.addColorStop(at,color);
  c.fillStyle=grad;
  c.fillRect(0,0,320,512);
  for(let i=0;i<5400;i++) {
    c.fillStyle=i%2?'#223b1c12':'#f3dfa22b';
    const r=i%43===0?13*random():.6+random()*3;
    c.fillRect(random()*320,random()*512,r,r*.71);
  }
  const path=(w,color,x,y,X,Y,cx,cy)=>{
    c.lineWidth=w;
    c.strokeStyle=color;
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo(cx,cy,X,Y);
    c.stroke();
  };
  const count={A:8,B:11,C:7,D:10}[id];
  for(const sign of [-1,1]) for(let i=0;i<count;i++){
    const height=510-(i+.3+random()*.4)*475/count;
    const reach=47+random()*26;
    const y=t=>height-reach*(.54*t+.46*t*t);
    path(3.4,'#29492e32',160,height+1,160+sign*157,y(1)+1,160+sign*73,y(.38));
    path(1.8,'#f8f3bfad',160,height,160+sign*157,y(1),160+sign*73,y(.38));
    for(let k=1;k<13;k++) {
      const f=(k+random()*.3)/14,x=160+sign*f*157;
      const endX=x+sign*(6+random()*18);
      path(.87,'#f0efbb78',x,y(f),endX,y(f)-28-random()*22,x-sign*4,y(f)-14);
      path(.56,'#e8e4a578',x,y(f),endX+sign*5,y(f)+12+random()*8,x+sign*12,y(f)-1);
    }
  }
  const map=new THREE.CanvasTexture(cv);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=2;
  return map;
}

function blade(parent, length, width, teeth, depth, color, orientation, base, sample) {
  const vertices=[],indices=[],veins=[];
  const n = sample ? (teeth || 12)*8 : teeth ? teeth*4 : 48;
  const uv=[];
  const surface = (t, u) => {
    const tooth = teeth && t > .08 && t < .94 ? depth * ((t*teeth)%1) : 0;
    const profile=sample?.id==='A' ? .79+.41*t:sample?.id==='B'?1.08-.28*t:1.24-.57*t;
    const w = width * Math.sin(Math.PI*t)**(sample?.id==='C' ? .58:.76) * profile * (1-tooth);
    const ripple=sample?.id ? .0024*Math.sin(31*t+2*u)*u*u+.0017*Math.cos(16*t+3*u) : 0;
    return [w*u, .018*Math.sin(t*Math.PI) - Math.abs(w*u)*.12+ripple, -length*t];
  };
  const transform = g => g.rotateY(orientation).translate(...base);
  for (let i=0;i<=n;i++) for(let k=0;k<9;k++) {
    vertices.push(...surface(i/n,k/4-1));
    if(sample) uv.push(k/8,i/n);
    const j=i*9+k;
    if (i && k) indices.push(j-10,j-9,j,j-10,j,j-1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mat=material(color,sample?.id==='C' ? .32:.52);
  if(sample){
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    mat.map=cuticle(sample.id,sample.id.charCodeAt(0));
    mat.bumpMap=mat.map;
    mat.bumpScale=.00064;
    sample.owned.push(mat.map);
  }
  const shades=[];
  for(let i=0;i<=n;i++) for(let k=0;k<9;k++) {
    const green=.75+.18*Math.sin(i/n*Math.PI)+.044*Math.sin((i+k*2.9)*7);
    shades.push(green-.055,green+.042,green);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
  mat.vertexColors=true;
  const leaf=mesh(parent,transform(geometry),mat);
  // Trace the central ridge itself, including the smaller undulations of the four specimens.
  const steps = sample ? 48 : 10;
  const midrib = [[0,0,length*.16],[0,.0005,length*.035]];
  for(let i=0;i<=steps;i++) {
    const p = surface(.987*i/steps,0);
    p[1] += sample ? .00058:.00023;
    midrib.push(p);
  }
  veins.push(transform(strand(midrib,.0028,steps+8)));
  if(!sample) for(let i=1;i<=7;i++) for(const s of [-1,1]) {
    const t=i*.10;
    veins.push(transform(strand([surface(t,0),surface(t+.05,s*.48),surface(t+.12,s*.9)],.0014)));
  }
  batch(parent,veins,sample?.id==='B'?'#e2b64c':'#acc767');
  return leaf;
}

export function detailLeaves(root,owned) {
  for(const [id,len,w,n,d,color] of [
    ['A',.42,.14,0,0,'#597c40'], ['B',.44,.12,12,.165,'#d9a62a'],
    ['C',.38,.135,24,.075,'#185d38'], ['D',.45,.138,17,.15,'#518b28'],
  ]) {
    const node=root.getObjectByName('Leaf'+id);
    node.children.forEach(c=>{ c.visible=false; });
    blade(node,len,w,n,d,color,0,[0,0,len/2],{id,owned});
  }
  const loupe=root.getObjectByName('MagnifierTool');
  for(const r of [.178,.208]) mesh(loupe,new THREE.TorusGeometry(r,.0035,8,64)
    .rotateX(Math.PI/2),material('#edc681',.26),0,.022,-.12);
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
  for(let j=1;j<=3;j++){
    mesh(root.getObjectByName('DandSeg'+j),new THREE.SphereGeometry(.021-j*.0015,12,8),material('#568d37'));
  }
  mesh(flower,new THREE.CylinderGeometry(.048,.015,.061,21),material('#4e872f'),0,.205,0);
  batch(flower,Array.from({length:52},(_,i)=>petal(.07-i*.001,.007,2.39*i,.59+i*.016,[0,.237,0])),'#e89805');
  batch(flower,Array.from({length:55},(_,i)=>petal(.137-i*.001,.012,2.4*i,.16+i*.018,[0,.22,0])),'#ffbf09');
  const roots=[];
  for(let j=0;j<13;j++){
    const x=-.55, r=(j-6)*.058, h=.115+(j%4)*.045;
    roots.push(strand([[x,.54,.401],[x+r*.3,.39,.418],[x+r,h+.08,.45],[x+r*1.1,h,.455]],j===6 ? .018:.006));
  }
  batch(root,roots,'#c6995e');
  // Dandelion taproot with narrowing tip and laterals rather than a fibrous fan.
  const tap=[];
  for(let i=0;i<20;i++){
    const x=.75+.018*Math.sin(i*.32), y=.555-.023*i;
    tap.push(new THREE.CylinderGeometry(.028-.00121*i,.027-.00121*i,.029,9).translate(x,y,.434));
    if(i%2===0) for(const s of [-1,1]) {
      tap.push(strand([[x,y,.43],[x+s*.033,y-.028,.449],[x+s*(.072-.002*i),y-.066,.45]],.0038));
    }
  }
  batch(root,tap,'#d1ac74');
  const fan=root.getObjectByName('WindBlowerTool');
  const guard=[];
  for(const radius of [.065,.125,.19]) guard.push(new THREE.TorusGeometry(radius,.006,6,32).rotateY(Math.PI/2).translate(.13,.12,0));
  for(let i=0;i<8;i++) guard.push(new THREE.CylinderGeometry(.004,.004,.2,6).translate(0,.1,0).rotateX(i*tau/8).translate(.13,.12,0));
  const back=guard.map(g=>g.clone().translate(-.232,0,0));
  batch(fan,[...guard,...back],'#334746');
  const hub=mesh(fan,new THREE.CylinderGeometry(.064,.064,.148,24).rotateZ(Math.PI/2),
    material('#293942',.28),-.039,.12,0);
  hub.name='FanMotorHousing';
  const cage=[];
  for(const x of [-.103,.13]){
    cage.push(new THREE.TorusGeometry(.199,.0085,8,48).rotateY(Math.PI/2).translate(x,.12,0));
    for(let i=0;i<4;i++) cage.push(new THREE.CylinderGeometry(.009,.009,.011,8).rotateZ(Math.PI/2)
      .translate(x,.184,0).rotateX(Math.PI*.5*i+Math.PI/4).translate(0,.12,0));
  }
  for(let i=0;i<8;i++) cage.push(new THREE.CylinderGeometry(.005,.005,.233,6)
    .rotateZ(Math.PI/2).translate(.0135,.193,0).rotateX(Math.PI*i/4).translate(0,.12,0));
  batch(fan,cage,'#738884');
  mesh(fan,new RoundedBoxGeometry(.266,.044,.257,2,.009),material('#334847'),0,-.213,0);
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
  const hairs=[];
  // Finely branched suspended roots taper away from the floating rosette.
  for(let j=0;j<32;j++){
    const a=j*2.39996,r=.014+.044*((j*7)%31)/31, h=.108+.064*Math.sin(j*1.92)**2;
    const pos=t=>[(r+.018*t)*Math.cos(a)+.012*t*Math.sin(j+5*t),-.008-h*t,
      (r+.018*t)*Math.sin(a)+.009*t*Math.cos(j+5*t)];
    roots.push(strand([pos(0),pos(.32),pos(.66),pos(1)],.00165));
    for(let k=0;k<10;k++) {
      const [x,y,z]=pos(.23+k*.065);
      const direction=a+.69*(k%2?-1:1);
      const v=vec(Math.cos(direction)*.023,-.019,Math.sin(direction)*.023);
      hairs.push(new THREE.CylinderGeometry(.00038,.0011,v.length(),4)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0,1,0),v.clone().normalize()))
        .translate(x+v.x/2,y+v.y/2,z+v.z/2));
    }
  }
  batch(hy,roots,'#352238');
  batch(hy,hairs,'#583245');
  const stalks=[];
  for(let i=0;i<5;i++){
    const leaf=hy.getObjectByName('HyLeaf_'+i);
    leaf.visible=false;
    const sac=hy.getObjectByName('AirSac_'+i);
    sac.scale.y*=1.46;
    sac.scale.x*=.78;
    sac.material=material('#7caa42',.36);
    const {x,z}=leaf.position;
    const length=Math.hypot(x,z);
    const base=[x*.8,.107,z*.8];
    const stem=strand([[0,.008,0],[x*.55,.048,z*.55],base,[x,.13,z]],.008);
    stalks.push(stem);
    const node=new THREE.Group();
    node.position.set(x,.128,z);
    node.rotation.y=Math.atan2(-x/length,-z/length);
    node.rotation.order='YXZ';
    node.rotation.x=.36+.21*Math.sin(i*7);
    hy.add(node);
    blade(node,.122,.071,0,0,'#3e8b32',0,[0,0,0]);
  }
  hy.getObjectByName('HySpike').visible=false;
  stalks.push(strand([[0,0,0],[0,.123,0],[.018,.288,0]],.007));
  batch(hy,stalks,'#49772d');
  const flowers=[],eyes=[];
  for(let i=0;i<9;i++) {
    const a=i*2.4, y=.148+i*.015;
    for(let k=0;k<6;k++) {
      const p=k*tau/6;
      flowers.push(new THREE.SphereGeometry(1,8,6).scale(.012,.024,.005).rotateZ(p)
        .translate(-.016*Math.sin(p),y+.016*Math.cos(p),.044).rotateY(a));
    }
    eyes.push(new THREE.SphereGeometry(.007,8,6).translate(0,y+.023,.050).rotateY(a));
  }
  batch(hy,flowers,'#b282dc');
  batch(hy,eyes,'#ffe085');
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
  batch(val,ribbons,'#248040').name='RibbonLeaves';
  const tank=root.getObjectByName('PondTank');
  const frame=[];
  for(const x of [-1.99,1.99]) for(const z of [-.585,.585]) {
    frame.push(new THREE.BoxGeometry(.035,1.17,.035).translate(x,.65,z));
  }
  frame.push(new THREE.BoxGeometry(4,.021,.021).translate(0,1.225,-.585));
  mesh(tank,new THREE.BoxGeometry(4,.016,.016),material('#365753'),0,1.225,.585).name='FrontRim';
  batch(tank,frame,'#365753');
  const mud=Array.from({length:95},(_,i)=>new THREE.IcosahedronGeometry(.016+.011*(i%4))
    .scale(1,.46,1.14).translate(1.85*Math.sin(2.395*i),.175,.45*Math.sin(5.16*i)));
  batch(tank,mud,'#7e6244');
  const marks=Array.from({length:46},(_,i)=>new THREE.BoxGeometry(i%5 ? .046:.118,.004,.012)
    .translate(1.87,.18+.02*i,.598));
  batch(tank,marks,'#f2e6bd');
  const cattail=root.getObjectByName('CattailModel');
  batch(cattail,Array.from({length:6},(_,i)=>strand([[0,-.14,0],[(i-2.5)*.025,.3,.015],[(i-2.5)*.062,.52+.05*Math.cos(i),.025]],.008)),'#59832a');
}

function proceduralCactus(cactus) {
  // Young columnar cactus. Areoles grow in rows along ribs.
  cactus.children.forEach(child=>{if(child.name.startsWith('CacArm')) child.visible=false;});
  const ribs=[],spines=[],areoles=[];
  for(let j=0;j<12;j++){
    const a=j*tau/12;
    ribs.push(strand([[.128,.35,0],[.129,.82,0],[.128,.99,0],[.088,1.073,0],[.01,1.11,0]],.017).rotateY(a));
    for(let i=0;i<9;i++){
      const y=.395+.076*i+.013*Math.sin(j*5);
      const x=.143-(i===8 ? .006:0);
      areoles.push(new THREE.SphereGeometry(.012,7,5).scale(.61,1.2,.94).translate(x,y,0).rotateY(a));
      for(let k=0;k<7;k++){
        const len=.031+.013*Math.sin(i+j+k)**2;
        spines.push(new THREE.ConeGeometry(.0022,len,5).translate(0,len*.5,0)
          .rotateZ(k===0?-1.57:-.44).rotateX(k*Math.PI/3)
          .translate(x+.004,y,0).rotateY(a));
      }
    }
  }
  batch(cactus,ribs,'#3d7c44');
  batch(cactus,areoles,'#dbc99c');
  batch(cactus,spines,'#daba76');
}

export function detailDesert(root,ownedTex,column) {
  const cactus=root.getObjectByName('CactusPot');
  if(column) {
    for(const part of cactus.children)if(/^(CacArm|CacStem|CacTop|Spine_)/.test(part.name))part.visible=false;
    column.position.y=.335;
    cactus.add(column);
  } else proceduralCactus(cactus);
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
  return ['LeftScale','RightScale'].map(id=>balance(root,id,ownedTex));
}

// Compact top-loading balance. The LCD reads gross mass, never plant water content.
function balance(root,id,ownedTex) {
  const scale=root.getObjectByName(id);
  scale.getObjectByName(id+'_GlassTube').visible=false;
  const pan=scale.getObjectByName(id+'_Pan');
  pan.material=material('#bcc5c7',.29);
  pan.material.metalness=.34;
  const bezel=material('#192f3b',.48);
  const body=material('#dce3db',.43);
  scale.getObjectByName(id+'_Base').material=body;
  mesh(scale,new RoundedBoxGeometry(.79,.11,.172,2,.026),body,0,.062,.47);
  const panel=new THREE.Group();
  panel.position.set(0,.121,.486);
  panel.rotation.x=-1.18;
  scale.add(panel);
  mesh(panel,new RoundedBoxGeometry(.718,.129,.025,2,.009),bezel);
  const canvas=document.createElement('canvas');
  canvas.width=384;
  canvas.height=96;
  const c=canvas.getContext('2d');
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  ownedTex.push(map);
  const lcd=mesh(panel,new THREE.PlaneGeometry(.376,.094),new THREE.MeshBasicMaterial({map,toneMapped:false}),0,0,.014);
  lcd.name=id+'_LCD';
  for(const pos of [-.297,-.231,.231,.297]) {
    mesh(panel,new THREE.CylinderGeometry(.027,.029,.014,20).rotateX(Math.PI/2),
      material(pos===-.297?'#d49940':'#9db8bd'),pos,0,.018);
  }
  return mass=>{
    c.fillStyle='#cceddc';
    c.fillRect(0,0,384,96);
    c.fillStyle='#0c302d';
    c.textAlign='right';
    c.font='bold 78px monospace';
    c.fillText((mass??0).toFixed(1),310,75);
    c.font='bold 45px sans-serif';
    c.fillText('g',367,69);
    map.needsUpdate=true;
  };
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
  cloth.getObjectByName('FabricPad').position.y+=.035;
  for(let j=0;j<24;j++) for(let i=0;i<9;i++) loops.push(
    new THREE.TorusGeometry(.028,.004,6,15,Math.PI).rotateZ(Math.PI).rotateY(Math.PI/2+.24*Math.sin(i+j))
      .translate(-.491+j*.042,.005,(i-4)*.044));
  batch(cloth,loops,'#12869c').name='ClothLoops';
  const stitches=Array.from({length:48},(_,i)=>new THREE.BoxGeometry(.015,.004,.41).translate(-.5+i*.021,.066,0));
  batch(cloth,stitches,'#519296');
  const grip=root.getObjectByName('PullHandle');
  batch(grip,Array.from({length:9},(_,i)=>new THREE.TorusGeometry(.044,.005,6,20).translate(.12,0,-.12+i*.03)),'#a42514');
  grip.getObjectByName('HandleGrip').material.color.set('#d52c1a');
  const marks=[];
  for(let i=0;i<=16;i++) marks.push(new THREE.BoxGeometry(.006,.003,i%2 ? .043:.093)
    .translate(.55+i/16.4,.327,.311));
  mesh(bench,new THREE.BoxGeometry(1.1,.02,.133),material('#eee4be'),1.035,.315,.312);
  batch(bench,marks,'#27494c');
  return cocklebur(root);
}

// Enlarged mature Xanthium bur. Two terminal beaks and many recurved spines.
function cocklebur(root) {
  mesh(root,new RoundedBoxGeometry(.54,.058,.42,3,.018),material('#85603e'),1.566,.03,.776);
  const bur=new THREE.Group();
  bur.position.set(1.566,.185,.776);
  bur.rotation.set(.38,.18,.77);
  bur.name='Cocklebur';
  root.add(bur);
  const hull=mesh(bur,new THREE.SphereGeometry(.089,32,18),material('#907332'));
  hull.scale.y=1.57;
  const hooks=[[],[]];
  for(let i=0;i<107;i++) {
    const t=(i+.5)/107, y=1.8*t-.9, r=Math.sqrt(1-y*y), a=i*2.39996;
    const x=.087*r, v=y*.14;
    const curve=strand([[x,v,0],[x+.024*r,v+.026*y,0],[x+.045*r,v+.043*y+.003,0],
      [x+.048*r,v+.046*y+.013,.002],[x+.037*r,v+.041*y+.015,.005]],.0035);
    hooks[i%2].push(curve.rotateY(a));
  }
  for(const s of [-1,1]) hooks[1].push(strand([[.02*s,.116,0],[.035*s,.172,0],[.052*s,.191,0],[.063*s,.176,0]],.009));
  hooks.forEach((set,i)=>batch(bur,set,i?'#c7a75a':'#aa8541'));
  bur.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return bur;
}
