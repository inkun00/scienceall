import { createTidalHabitat } from './tidalHabitat.js';
import * as THREE from 'three';
import { samples, sideX, dishZ, gaugeSocket } from '../physics/earthSeaUnit3d.js';

const cream = 0xfff3d5, brass = 0xeeb45b, navy = 0x143d4c, steel = 0x91afb3;
const coral = 0xde5336, leaf = 0x70ab50, ocean = 0x178ebb;
function put(parent, geometry, color, x, y, z, metallic = 0) {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color, roughness:metallic ? .28 : .54, metalness:metallic,
  }));
  parent.add(m);
  m.position.set(x,y,z);
  m.receiveShadow = true;
  return m;
}
const box = (p,c,x,y,z,w,h,d) => put(p,new THREE.BoxGeometry(w,h,d),c,x,y,z);
const disk = (p,c,x,y,z,r,h) => put(p,new THREE.CylinderGeometry(r,r,h,40),c,x,y,z,.23);
function ring(p,c,x,y,z,r,t) {
  const mesh = put(p,new THREE.TorusGeometry(r,t,8,56),c,x,y,z,.32);
  mesh.rotation.x = Math.PI/2;
  return mesh;
}
function speckles(p,count,position,color) {
  const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),new THREE.MeshStandardMaterial(),count);
  const temp = new THREE.Object3D();
  let seed = 387;
  const random = () => (seed = seed * 16807 % 2147483647)/2147483647;
  for(let i=0;i<count;i++) {
    const [x,y,z,r] = position(random);
    temp.position.set(x,y,z);
    temp.scale.set(r,.54*r,r*(.7+random()));
    temp.rotation.y = 6*random();
    temp.updateMatrix();
    grains.setMatrixAt(i,temp.matrix);
    grains.setColorAt(i,new THREE.Color(color).multiplyScalar(.5+.8*random()));
  }
  p.add(grains);
}

// Natural Earth 1:110m land. Draw and sample the same path in texture pixels.
// Longitude and latitude here are geographic coordinates, never area weights.
function globeSkin(globe,r,ownedTex,land,daylight) {
  for(const m of globe.children) if(m.material?.name!=='air') m.visible=false;
  const c=document.createElement('canvas');
  c.width=2048;
  c.height=1024;
  const g=c.getContext('2d');
  const palette=colors=>{
    const gradient=g.createLinearGradient(0,0,0,c.height);
    colors.forEach((v,i)=>gradient.addColorStop(i/(colors.length-1),v));
    return gradient;
  };
  g.fillStyle=palette(['#83cfdb','#17669c','#168bb6','#145689','#aad6df']);
  g.fillRect(0,0,c.width,c.height);
  const mask=new Path2D();
  for(const {geometry} of land.features) {
    const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
    for(const polygon of polygons) for(const ring of polygon) {
      ring.forEach(([lon,lat],i)=>{
        const x=c.width*(lon+180)/360, y=c.height*(90-lat)/180;
        if(i===0) mask.moveTo(x,y);
        else mask.lineTo(x,y);
      });
      mask.closePath();
    }
  }
  g.lineWidth=3.5;
  g.strokeStyle='#7ed7cb';
  g.stroke(mask);
  g.fillStyle=palette(['#f8fcfe','#d7e3d2','#99ad75','#afbe70','#e8c483','#448961',
    '#86ac61','#acca84','#f2f9fc','#fff','#fff']);
  g.fill(mask,'evenodd');
  // Solar System Scope 2k day map. The Natural Earth path remains the
  // coastline used by the marker, including the land/sea boundary.
  if(daylight){
    g.save();g.globalAlpha=.26;g.drawImage(daylight,0,0,c.width,c.height);
    g.clip(mask,'evenodd');
    g.globalAlpha=.96;g.drawImage(daylight,0,0,c.width,c.height);g.restore();
    g.strokeStyle='rgba(175,250,237,.6)';g.lineWidth=1.45;g.stroke(mask);
  }
  g.strokeStyle='rgba(236,250,255,.25)';
  g.lineWidth=1.6;
  g.beginPath();
  for(let i=1;i<24;i++) {
    g.moveTo(i*c.width/24,0);
    g.lineTo(i*c.width/24,c.height);
  }
  for(let i=1;i<12;i++) {
    g.moveTo(0,i*c.height/12);
    g.lineTo(c.width,i*c.height/12);
  }
  g.stroke();
  const tex=new THREE.CanvasTexture(c);
  ownedTex.push(tex);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=6;
  const sphere=put(globe,new THREE.SphereGeometry(r,72,48),0xffffff,0,0,0);
  sphere.material.map=tex;
  // Orient the initial view toward East Asia.
  sphere.rotation.y=-Math.PI*1.17;
  sphere.name='Atlas';
  sphere.userData.surfaceAt=uv=>g.isPointInPath(mask,uv.x*c.width,(1-uv.y)*c.height,'evenodd')?'육지':'바다';
  return sphere;
}

// Use the porcelain and its rolled edge. Neither vapor nor crystallization
// should change the volume picked by a pointer or used by the physics engine.
export function instrumentBounds(mesh) {
  const bowl=mesh.name.startsWith('DishSet') && mesh.getObjectByName('Dish'+mesh.name.slice(7));
  const bounds=new THREE.Box3().setFromObject(bowl || mesh);
  if(bowl)bounds.expandByScalar(.004);
  return bounds;
}

export function detailExhibit(q,model,parts,workshop,land,daylight,stone) {
  const node=id=>parts.get(id);
  const movingGroup=(name,x,y,z)=>{
    const group=new THREE.Group();
    group.name=name;
    parts.set(name,group);
    model.add(group);
    group.position.set(x,y,z);
    return group;
  };
  const heaters=[], props=[], foam=[], simmer=[];
  // The original diorama exports positions and normals only. Project an
  // outcrop onto each face in bench coordinates to keep grain size consistent.
  const surfaces=new Map();
  function grain(m,coverage=.7,scale=1) {
    if(!stone || !m)return;
    if(!surfaces.has(coverage)){
      const c=document.createElement('canvas');
      c.width=c.height=512;
      const g=c.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,512,512);
      g.globalAlpha=coverage;g.drawImage(stone,0,0,512,512);
      const map=new THREE.CanvasTexture(c);
      map.colorSpace=THREE.SRGBColorSpace;
      map.anisotropy=4;map.wrapS=map.wrapT=THREE.MirroredRepeatWrapping;
      workshop.ownedTex.push(map);
      surfaces.set(coverage,map);
    }
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    const p=geo.attributes.position,uv=new Float32Array(p.count*2);
    const triangle=new THREE.Triangle(),n=new THREE.Vector3();
    const corners=[triangle.a,triangle.b,triangle.c];
    for(let i=0;i<p.count;i+=3){
      corners.forEach((v,j)=>v.fromBufferAttribute(p,i+j).multiply(m.scale).add(m.position));
      triangle.getNormal(n);
      const top=Math.abs(n.y)>.72;
      const side=Math.abs(n.x)>Math.abs(n.z);
      for(const [j,v] of corners.entries()){
        uv[(i+j)*2]=(top || !side ? v.x:v.z)*scale+.55;
        uv[(i+j)*2+1]=(top?v.z:v.y)*scale+.12;
      }
    }
    geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    m.geometry=geo;
    m.material=m.material.clone();
    m.material.map=surfaces.get(coverage);
    m.material.roughness=.81;
  }
  function lettering(parent,w,h,x,y,z,draw) {
    const sheet=document.createElement('canvas');
    sheet.width=320;sheet.height=Math.round(320*h/w);
    const g=sheet.getContext('2d');
    g.scale(320/w,320/w);
    g.fillStyle='#173849';
    g.textBaseline='middle';g.textAlign='center';
    const write=(text,x,y,em=.029)=>{
      g.save();g.scale(.001,.001);
      g.font='bold '+Math.round(1000*em)+'px sans-serif';
      g.fillText(text,x*1000,y*1000);g.restore();
    };
    draw(g,write);
    const tex=new THREE.CanvasTexture(sheet);
    tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;workshop.ownedTex.push(tex);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({
      map:tex,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
    face.position.set(x,y,z);face.renderOrder=3;parent.add(face);
    return face;
  }
  const globe=node('Globe');
  if(globe) {
    const r=q==='area'?.34:.52, {x,z}=globe.position;
    globeSkin(globe,r,workshop.ownedTex,land,daylight);
    const mark=movingGroup('AtlasMark',x,r+.10,-.22);
    const sight=put(mark,new THREE.SphereGeometry(.018,16,12),cream,0,0,0);
    sight.material.emissive.setHex(0xdcdcdc);
    put(mark,new THREE.TorusGeometry(.026,.005,6,20),navy,0,0,0);
    ring(model,brass,x,.091,z,r*.56,.012);
    ring(model,steel,x,.018,z,r*.58,.016);
    const meridian=ring(model,brass,x,r+.1,z,r+.043,.011);
    meridian.rotation.set(.12,.54,.02);
  }
  if(q==='surface') {
    for(const [k,x,color] of [['Land',-.87,leaf],['Sea',.87,ocean]]) {
      ring(model,cream,x,.083,-.1,.124,.009);
      ring(model,brass,x,.077,-.1,.31,.008);
      const probe=node('Probe'+k);
      ring(probe,cream,0,.053,0,.066,.007);
      disk(probe,steel,0,.262,0,.026,.023);
      const rotor=node('Rotor'+k);
      for(const old of rotor.children)old.visible=false;
      // Four folded vanes share the spindle. The curled edges catch
      // light at different angles instead of a flat cross silhouette.
      for(let i=0;i<4;i++) {
        const segments=14,v=[],faces=[];
        for(let j=0;j<=segments;j++){
          const u=j/segments, f=Math.sin(Math.PI*u);
          v.push(.008+.128*u,.003+.036*u,.001,
            .009+.162*u-.088*u*u,.002+.132*f-.032*u,.038*f);
          const a=2*j;
          if(j)faces.push(a-2,a-1,a,a,a-1,a+1);
        }
        const geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
        geo.setIndex(faces);geo.computeVertexNormals();
        const vane=put(rotor,geo,i%2?0xffc246:k==='Land'?0xd34030:0x2ebcc5,0,0,.004);
        vane.material.side=THREE.DoubleSide;
        vane.rotation.z=i*Math.PI/2;
      }
      disk(rotor,brass,0,0,.024,.023,.044).rotation.x=Math.PI/2;
      ring(rotor,steel,0,0,.046,.017,.003).rotation.x=0;
      for(let i=0;i<6;i++) {
        const a=i*.55;
        const px=x+.235*Math.cos(a),pz=-.10-.235*Math.sin(a);
        if(k==='Land') {
          disk(model,0x765337,px,.114,pz,.011,.063);
          put(model,new THREE.ConeGeometry(.044,.12+i%3*.032,9),i%2?0x306c46:color,px,.171,pz);
        } else {
          put(model,new THREE.TorusGeometry(.063,.006,6,18,2.4),cream,px,.084,pz).rotation.x=-Math.PI/2;
        }
      }
    }
  }
  if(q==='area') {
    for(const [k,z,c] of [['Land',-.33,leaf],['Sea',.33,ocean]]) {
      box(model,c,1.15,.009,z,.36,.018,.36);
      box(model,navy,1.15,.02,z,.30,.006,.30);
      const stack=node('Block'+k);
      // Ten columns per complete layer. The last layer contains nine or one.
      const count=k==='Land'?29:71;
      for(let i=0;i<count;i++) {
        const row=Math.floor(i/10), column=i%10;
        box(stack,cream,column*.026-.105,.024+row*.049,.131,.0016,.041,.003);
      }
    }
    for(let i=0;i<10;i++){
      const stripe=lettering(model,.08,.08,.28+(i-4.5)*.12,.065,.658,(g,write)=>{
        g.fillStyle='#d0f1f1';write(String(i+1),.04,.04,.043);
      });
      stripe.rotation.x=-Math.PI/2;
    }
    node('Scanner').position.set(-.48,.19,.12);
  }
  if(q==='area'||q==='mudflat') {
    const lens=node(q==='area'?'Scanner':'Loupe');
    ring(lens,navy,0,.008,0,.128,.005);
    for(let i=0;i<6;i++) box(lens,brass,0,.002,.177+.019*i,.069,.056,.006);
  }
  if(q==='salt') {
    for(const [i,k] of samples.entries()) {
      const x=sideX(k), sign=Math.sign(x), offset=18*i;
      const dish=movingGroup('DishSet'+k,sign*1.22,.004,.31);
      const vessel=node('Dish'+k);
      dish.add(vessel);
      vessel.position.set(0,0,0);
      vessel.material=vessel.material.clone();
      vessel.material.roughness=.19;
      vessel.scale.setScalar(1);
      vessel.geometry=new THREE.LatheGeometry(
        [[0,0],[.174,0],[.192,.006],[.207,.026],[.216,.053],[.226,.095],[.214,.095],[.2,.046],[.189,.016],[0,.013]]
          .map(([x,y])=>new THREE.Vector2(x,y)),64);
      const beaker=node('Cup'+k);
      beaker.material=beaker.material.clone();
      beaker.material.roughness=.12;
      beaker.material.depthWrite=false;
      const spout=put(model,new THREE.ConeGeometry(.035,.066,12),0xb5edf7,x+.284,.555,-.27);
      spout.rotation.z=-Math.PI/2;
      spout.scale.x=.24;
      spout.material.transparent=true;
      spout.material.opacity=.55;
      ring(dish,cream,0,.095,0,.221,.009);
      const lip=put(dish,new THREE.ConeGeometry(.039,.078,8),cream,sign*.229,.085,0);
      lip.rotation.z=-sign*Math.PI/2;
      lip.scale.z=1.36;
      lip.scale.x=.35;
      for(const obj of [node('Detail'+(17+offset)),node('Puddle'+k),...(i?[node('Crystals')]:[])]) {
        dish.add(obj);
        obj.position.set(0,obj.position.y-.135,0);
      }
      const porcelain=node('Detail'+(17+offset));
      porcelain.material=porcelain.material.clone();
      porcelain.material.color.setHex(0xb6b6af);
      const water=node('Puddle'+k);
      water.material=water.material.clone();
      water.material.color.setHex(0x48bce7);
      water.material.opacity=.74;
      const base=node('Detail'+(14+offset));
      base.position.z=dishZ;
      base.scale.x=.63;
      const heater=node('Detail'+(15+offset));
      heater.position.z=dishZ;
      heater.material=heater.material.clone();
      heater.material.color.setHex(0x43555f);
      for(const r of [.092,.155,.215,.25]) ring(model,steel,x,.136,dishZ,r,.005);
      const dial=movingGroup('Heat'+k,x+.208,.065,dishZ+.288);
      disk(dial,navy,0,0,0,.058,.03).rotation.x=Math.PI/2;
      disk(dial,brass,0,0,.024,.047,.041).rotation.x=Math.PI/2;
      box(dial,navy,0,.029,.047,.009,.025,.009);
      const led=disk(model,coral,x+.086,.068,dishZ+.285,.014,.014);
      led.rotation.x=Math.PI/2;
      heaters[i]={heater,dial,led};
      lettering(model,.224,.067,x-.085,.068,dishZ+.293,(g,write)=>{
        g.fillStyle='#eee9d1';write('20 / 40 W',.112,.034,.038);
      });
      const steam=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshStandardMaterial({
        transparent:true,opacity:.57,color:0xc9f6ff,roughness:.07,depthWrite:false}),24);
      steam.frustumCulled=false;
      steam.count=0;
      steam.raycast=()=>{};
      dish.add(steam);simmer.push(steam);
      ring(model,0xc8f2fc,x,.558,-.27,.286,.008);
      // Model is calibrated to 240 mL at the initial 0.437 m level.
      const graduations=lettering(model,.146,.552,x+sign*.061,.281,.011,(g,write)=>{
        for(let ml=20;ml<=280;ml+=10){
          const y=.552-.017-.00175*ml,major=ml%40===0;
          g.fillRect(.008,y,major?.057:.028,.0036);
          if(major)write(String(ml),.103,y,.031);
        }
        write('mL',.045,.019,.026);
      });
      graduations.rotation.y=sign*.215;
      node('Source'+k).material.opacity=.37;
      node('Cup'+k).material.opacity=.21;
      const egg=node('Egg'+k);
      egg.position.set(sign*1.19,.13,-.30);
      egg.material=egg.material.clone();
      egg.material.color.setHex(0xf6be87);
      ring(model,brass,egg.position.x,.052,-.30,.072,.013);
      disk(model,steel,egg.position.x,.021,-.30,.087,.034);
    }
    const salt=node('Crystals');
    for(const grain of salt.children)grain.visible=false;
    // Small cubic grains in a drying ring.
    const grains=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
      new THREE.MeshStandardMaterial({color:0xfffdf2,roughness:.29}),230);
    const seed=new THREE.Object3D();
    for(let i=0;i<230;i++){
      const a=i*2.39996,d=.179*Math.sqrt(i/230);
      const size=.008+.008*(1+Math.cos(i*5.22));
      seed.position.set(Math.cos(a)*d,.002+size*.49+Math.pow(d/.185,12)*.005,Math.sin(a)*d);
      seed.rotation.set(i%3*.34,a,.1*Math.sin(i));
      seed.scale.set(size,size*.88,size);
      seed.updateMatrix();grains.setMatrixAt(i,seed.matrix);
      grains.setColorAt(i,new THREE.Color().setHSL(.1,.1,.83+.14*Math.abs(Math.sin(i))));
    }
    grains.castShadow=true;
    salt.add(grains);
    const pip=node('Dropper');
    const tip=put(pip,new THREE.CylinderGeometry(.024,.008,.071,24),0xd9fbff,0,-.068,0);
    tip.material.transparent=true;
    tip.material.opacity=.75;
    ring(pip,navy,0,.191,0,.046,.006);
    disk(pip,steel,0,.175,0,.041,.026);
    lettering(pip,.065,.194,0,.074,.027,(g,write)=>{
      for(let ml=1;ml<=20;ml++) {
        const y=.187-ml*.009;
        g.fillRect(.006,y,ml%5?.014:.024,.0024);
        if(ml%5===0)write(String(ml),.046,y,.021);
      }
    });
    disk(model,steel,0,.024,.27,.088,.045);
    ring(model,cream,0,.116,.27,.045,.009);
    disk(model,navy,0,.08,.27,.047,.079);
  }
  if(q==='coast') {
    const drone=node('Drone');
    if(drone.getObjectByName('SurveyDrone')){
      // Ordered around the airframe so adjacent propellers counter-rotate.
      for(let i=1;i<=4;i++)props.push(drone.getObjectByName('Propeller'+i));
    }else{
      for(const side of [-1,1]) {
        const strut=box(drone,steel,side*.083,-.053,0,.016,.119,.02);
        strut.rotation.z=side*.30;
        box(drone,navy,side*.099,-.108,0,.024,.019,.19);
      }
      for(let i=0;i<5;i++) box(drone,navy,i*.027-.054,.052,0,.009,.006,.074);
      for(const x of [-.14,.14]) for(const z of [-.12,.12]) {
        const blade=drone.children.find(m=>Math.abs(m.position.x-x)<.001&&Math.abs(m.position.z-z)<.001);
        props.push(blade);
        ring(drone,navy,x,.045,z,.106,.006);
        disk(drone,steel,x,.053,z,.025,.035);
      }
      disk(drone,ocean,0,-.064,.104,.039,.043).rotation.x=Math.PI/2;
    }
    for(const k of ['Cliff','Beach','Rocks','Pier']) {
      const pin=node('Pin'+k);
      ring(pin,brass,0,.093,0,.047,.005);
      disk(pin,navy,0,.207,0,.021,.01);
    }
    grain(node('Detail13'),.21,2.65);
    speckles(node('SiteBeach'),320,random=>{
      const a=random()*2*Math.PI, d=random()*.93;
      return [.39*d*Math.cos(a),.07+.13*Math.sqrt(1-d*d),.38*d*Math.sin(a),.004+random()*.009];
    },0xf3c175);
    for(const k of ['Cliff','Rocks','Pier']) {
      const site=node('Site'+k);
      for(const [i,m] of site.children.entries()) {
        m.material=m.material.clone();
        m.material.color.setHex([0xb2b5b9,0xe4dfd7,0xdaceb5,0xd8d6c9][i%4]);
        if(k!=='Pier') {
          // Vary every outcrop, keeping duplicate seam vertices coincident.
          const surface=new THREE.IcosahedronGeometry(1,3),p=surface.attributes.position;
          for(let j=0;j<p.count;j++){
            const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
            const grain=.071*Math.sin(9*x+i*7+8*y)*Math.cos(12*z-5*y)+.036*Math.cos(25*y+4*x+i);
            const ridge=v=>Math.sign(v)*Math.abs(v)**(k==='Cliff'?.56:.89);
            p.setXYZ(j,ridge(x)*(1+grain),ridge(y)*(1+grain*.54),ridge(z)*(1+grain));
          }
          surface.computeVertexNormals();
          m.geometry=surface;
        }
        grain(m,k==='Pier'?.38:.74,k==='Pier'?3.5:1.41);
      }
      if(k==='Cliff') for(let i=0;i<3;i++) {
        const y=.512+i*.046;
        disk(site,0x758f49,(i-1)*.13,y,0,.103,.022);
        box(site,0x5b5044,(i-1)*.13,.29,.216,.014,.34,.024).rotation.z=.10;
      }
      if(k==='Pier') for(let i=0;i<4;i++) {
        const z=i*.12-.169;
        disk(site,steel,0,.249,z,.023,.083);
        disk(site,coral,0,.284,z,.026,.02);
      }
    }
  }
  if(q==='tides') {
    grain(node('Detail17'),.67,2.34);
    const clock=movingGroup('TideClock',1.125,.69,-.81);
    const dial=disk(clock,navy,0,0,0,.239,.037);
    dial.rotation.x=Math.PI/2;
    const face=document.createElement('canvas');
    face.width=face.height=384;
    const ink=face.getContext('2d');
    ink.translate(192,192);
    ink.fillStyle='#fff8e0';
    ink.beginPath();ink.arc(0,0,191,0,Math.PI*2);ink.fill();
    ink.fillStyle='#153948';
    ink.font='bold 39px sans-serif';
    ink.textAlign='center';ink.textBaseline='middle';
    for(let i=0;i<24;i++) {
      const a=i*Math.PI/12;
      if(i%3===0) ink.fillText(i,139*Math.sin(a),-139*Math.cos(a));
      ink.save();ink.rotate(a);ink.fillRect(-3,-185,6,i%3?9:20);ink.restore();
    }
    const tex=new THREE.CanvasTexture(face);
    tex.colorSpace=THREE.SRGBColorSpace;
    workshop.ownedTex.push(tex);
    const front=put(clock,new THREE.CircleGeometry(.218,64),cream,0,0,.021);
    front.material.map=tex;
    const axle=movingGroup('ClockAxis',0,0,0);
    clock.add(axle);
    box(axle,coral,0,.079,.032,.018,.165,.016);
    put(axle,new THREE.SphereGeometry(.021,16,8),brass,0,0,.046);
    box(model,steel,1.125,.343,-.856,.042,.686,.044);
    box(model,navy,1.125,.69,-.833,.08,.06,.032);
    const gauge=movingGroup('Gauge',-1.19,.002,.44);
    for(let i=2;i<=10;i++) {
      const part=node('Detail'+i);
      gauge.add(part);
      part.position.x=0;
      part.position.z=i===2?0:.057;
      part.material=part.material.clone();
      part.material.color.setHex(i===2?navy:cream);
    }
    lettering(gauge,.11,.83,0,.41,.063,(g,write)=>{
      g.fillStyle='#f5e9c9';g.fillRect(0,0,.11,.83);
      g.fillStyle='#18364a';
      for(let cm=0;cm<=80;cm++){
        const y=.825-.01*cm;
        g.fillStyle=cm%10===0?'#761e16':'#143348';
        g.fillRect(.061,y,cm%10===0?.049:cm%5===0?.039:.017,.0028);
        if(cm%10===0)write(String(cm),.03,Math.min(.81,y),.042);
      }
    });
    for(let i=0;i<8;i++) {
      box(gauge,i%2?cream:coral,-.035,i*.10+.05,.053,.026,.094,.005);
      for(let j=1;j<=4;j++) box(gauge,cream,.031,i*.10+.02*j,.053,.031,.006,.006);
    }
    disk(gauge,brass,0,.888,0,.073,.028);
    disk(gauge,steel,0,.018,0,.109,.032);
    const socket=movingGroup('Socket',gaugeSocket.x,.18,gaugeSocket.z);
    ring(socket,0xffcd12,0,.009,0,.14,.025);
    ring(socket,navy,0,0,0,.108,.01);
    node('Water').material.opacity=.54;
    node('Water').material.side=THREE.FrontSide;
    for(let i=0;i<6;i++) {
      const x=-1.22+i*.16,y=.11*(i+1);
      box(model,0x79563a,x,y,.109,.161,.009,.024);
      disk(model,steel,x,y+.069,-.428,.015,.138);
      box(model,navy,x,y+.14,-.428,.205,.021,.02).rotation.z=.60;
    }
    const boat=node('Boat');
    if (!boat.getObjectByName('SurveyBoat')) {
      box(boat,cream,-.03,.194,0,.213,.017,.177);
      disk(boat,navy,-.05,.248,0,.007,.105);
      box(boat,coral,-.01,.281,0,.08,.048,.01);
      for(const side of [-1,1]) for(const x of [-.15,.14]) {
        const float=ring(boat,cream,x,.058,side*.112,.036,.01);
        float.rotation.x=0;
      }
    }
    for(let i=0;i<4;i++) {
      const ripple=ring(boat,0xa9f3f9,0,0,0,.18+.025*i,.003);
      ripple.scale.x=1.86;
      foam.push(ripple);
    }
  }
  if(q==='mudflat') {
    grain(node('Detail1'),.30,2.2);
    speckles(model,490,random=>[2.75*(random()-.5),.05,1.24*(random()-.5),.012*random()+.003],0xb78455);
    for(let i=0;i<4;i++) {
      const path=new THREE.CatmullRomCurve3(Array.from({length:12},(_,j)=>
        new THREE.Vector3(-1.31+i*.566+.042*Math.sin(j*.93),.043,-.56+.086*j)));
      put(model,new THREE.TubeGeometry(path,32,.014,8,false),0x7ea3a3,0,0,0);
    }
    const can=node('Litter0');
    if(can.isMesh){
      ring(can,steel,0,.50,0,.93,.094);
      disk(can,steel,0,.51,0,.85,.05);
      disk(can,cream,0,.13,0,1.01,.105);
    }
    if(node('Litter1').isMesh)box(node('Litter1'),cream,0,.02,0,.49,1.04,1.04);
    if(node('Litter2').isMesh)disk(node('Litter2'),ocean,0,.9,0,.39,.39);
    for(const z of [.055,.505]) box(model,brass,1.03,.296,z,.49,.018,.036);
  }
  const intertidal=q==='mudflat'?createTidalHabitat(node):null;
  const bead=new THREE.Object3D();
  return (s,dt,t,level)=>{
    intertidal?.(t);
    for(const [i,{heater,dial,led}] of heaters.entries()){
      const k=samples[i],on=s.activePlates.includes(k);
      dial.rotation.z=on?(s.power===40?-1.21:-.61):.93;
      led.material.emissive.setHex(on?0xff4b11:0);
      led.material.color.setHex(on?0xff5a32:0x5e4946);
      heater.material.emissive.setHex(on?(s.power===40?0xe34310:0x98320a):0);
      const bubbles=simmer[i];
      bubbles.visible=on&&s.temperatures[k]>96&&s.progress[k]<.995;
      bubbles.count=bubbles.visible?24:0;
      if(bubbles.visible){
        const level=node('Puddle'+k).scale.y;
        for(let j=0;j<bubbles.count;j++){
          const d=.157*Math.sqrt((j+1)/24),a=2.399*j;
          const stage=(t*(s.power===40?4:2)+j*.32)%1;
          bead.position.set(d*Math.cos(a),.016+level*stage,d*Math.sin(a));
          bead.scale.setScalar((.002+.007*stage)*Math.min(1,level/.012));
          bead.updateMatrix();bubbles.setMatrixAt(j,bead.matrix);
        }
        bubbles.instanceMatrix.needsUpdate=true;
      }
    }
    for(const [i,blade] of props.entries()) blade.rotation.y+=(i%2?-1:1)*dt*20;
    if(q==='tides') {
      node('ClockAxis').rotation.z=-s.hour*Math.PI/12;
      node('Socket').position.y=level+.008;
      for(const [i,m] of foam.entries()) {
        m.position.y=level+.014-node('Boat').getWorldPosition(new THREE.Vector3()).y;
        m.visible=Math.abs(m.position.y)<.115;
        m.scale.y=1+.07*Math.sin(t*2+i);
      }
    }
  };
}
