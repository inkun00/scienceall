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
function globeSkin(globe,r,ownedTex,land) {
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
  g.strokeStyle='rgba(236,250,255,.24)';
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
  const sphere=put(globe,new THREE.SphereGeometry(r,72,48),0xffffff,0,0,0);
  sphere.material.map=tex;
  // Orient the initial view toward East Asia.
  sphere.rotation.y=-Math.PI*1.17;
  sphere.name='Atlas';
  sphere.userData.surfaceAt=uv=>g.isPointInPath(mask,uv.x*c.width,(1-uv.y)*c.height,'evenodd')?'육지':'바다';
  return sphere;
}

export function detailExhibit(q,model,parts,workshop,land) {
  const node=id=>parts.get(id);
  const movingGroup=(name,x,y,z)=>{
    const group=new THREE.Group();
    group.name=name;
    parts.set(name,group);
    model.add(group);
    group.position.set(x,y,z);
    return group;
  };
  const heaters=[], props=[], foam=[];
  const globe=node('Globe');
  if(globe) {
    const r=q==='area'?.34:.52, {x,z}=globe.position;
    globeSkin(globe,r,workshop.ownedTex,land);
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
      for(let i=0;i<4;i++) {
        const a=i*Math.PI/2+.4;
        const edge=box(node('Rotor'+k),cream,.133*Math.cos(a),.133*Math.sin(a),.018,.012,.051,.005);
        edge.rotation.z=a+.28;
      }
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
      heaters.push(heater);
      for(const r of [.092,.155,.215,.25]) ring(model,steel,x,.136,dishZ,r,.005);
      const dial=disk(model,brass,x+.21,.054,dishZ+.285,.037,.028);
      dial.rotation.x=Math.PI/2;
      box(model,cream,x+.21,.066,dishZ+.303,.009,.022,.007);
      ring(model,0xc8f2fc,x,.558,-.27,.286,.008);
      for(let j=0;j<9;j++) {
        const y=.09+j*.047;
        box(model,cream,x-.097,y,-.024+.037*y,j%2?.032:.064,.006,.006);
      }
      node('Source'+k).material.opacity=.37;
      node('Cup'+k).material.opacity=.21;
      const egg=node('Egg'+k);
      egg.position.set(sign*1.19,.13,-.30);
      egg.material=egg.material.clone();
      egg.material.color.setHex(0xf6be87);
      ring(model,brass,egg.position.x,.052,-.30,.072,.013);
      disk(model,steel,egg.position.x,.021,-.30,.087,.034);
    }
    const pip=node('Dropper');
    const tip=put(pip,new THREE.CylinderGeometry(.024,.008,.071,24),0xd9fbff,0,-.068,0);
    tip.material.transparent=true;
    tip.material.opacity=.75;
    ring(pip,navy,0,.191,0,.046,.006);
    disk(pip,steel,0,.175,0,.041,.026);
    for(let i=0;i<7;i++) box(pip,navy,-.008,i*.019+.015,.026,i%2?.019:.031,.005,.004);
    disk(model,steel,0,.024,.27,.088,.045);
    ring(model,cream,0,.116,.27,.045,.009);
    disk(model,navy,0,.08,.27,.047,.079);
  }
  if(q==='coast') {
    const drone=node('Drone');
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
    for(const k of ['Cliff','Beach','Rocks','Pier']) {
      const pin=node('Pin'+k);
      ring(pin,brass,0,.093,0,.047,.005);
      disk(pin,navy,0,.207,0,.021,.01);
    }
    speckles(node('SiteBeach'),320,random=>{
      const a=random()*2*Math.PI, d=random()*.93;
      return [.39*d*Math.cos(a),.07+.13*Math.sqrt(1-d*d),.38*d*Math.sin(a),.004+random()*.009];
    },0xf3c175);
    for(const k of ['Cliff','Rocks','Pier']) {
      const site=node('Site'+k);
      for(const [i,m] of site.children.entries()) {
        m.material=m.material.clone();
        m.material.color.setHex([0x585b5a,0x817e6f,0x756856,0x948e7f][i%4]);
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
    box(model,steel,1.125,.277,-.81,.042,.552,.044);
    const gauge=movingGroup('Gauge',-1.19,.002,.44);
    for(let i=2;i<=10;i++) {
      const part=node('Detail'+i);
      gauge.add(part);
      part.position.x=0;
      part.position.z=i===2?0:.057;
      part.material=part.material.clone();
      part.material.color.setHex(i===2?navy:cream);
    }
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
    box(boat,cream,-.03,.194,0,.213,.017,.177);
    disk(boat,navy,-.05,.248,0,.007,.105);
    box(boat,coral,-.01,.281,0,.08,.048,.01);
    for(const side of [-1,1]) for(const x of [-.15,.14]) {
      const float=ring(boat,cream,x,.058,side*.112,.036,.01);
      float.rotation.x=0;
    }
    for(let i=0;i<4;i++) {
      const ripple=ring(boat,0xa9f3f9,0,0,0,.18+.025*i,.003);
      ripple.scale.x=1.86;
      foam.push(ripple);
    }
  }
  if(q==='mudflat') {
    speckles(model,490,random=>[2.75*(random()-.5),.05,1.24*(random()-.5),.012*random()+.003],0xb78455);
    for(let i=0;i<4;i++) {
      const path=new THREE.CatmullRomCurve3(Array.from({length:12},(_,j)=>
        new THREE.Vector3(-1.31+i*.566+.042*Math.sin(j*.93),.043,-.56+.086*j)));
      put(model,new THREE.TubeGeometry(path,32,.014,8,false),0x7ea3a3,0,0,0);
    }
    const worm=node('SiteWorm');
    for(let i=0;i<10;i++) for(const side of [-1,1]) {
      const z=.035*Math.sin(i*.5);
      const bristle=box(worm,0xac6244,(i-5)*.018,.019,z+side*.018,.004,.005,.023);
      bristle.rotation.y=side*.36;
    }
    const bird=node('Bird');
    bird.rotation.y=-.73;
    for(const side of [-1,1]) {
      put(bird,new THREE.SphereGeometry(.011,10,8),navy,side*.038,.265,.109);
      const wing=put(bird,new THREE.SphereGeometry(.088,16,12),0x706962,side*.056,.167,-.034);
      wing.scale.set(.35,.58,1.33);
      const crab=node('SiteCrab');
      disk(crab,coral,side*.039,.088,.036,.009,.042);
      disk(crab,navy,side*.039,.11,.036,.014,.016);
      for(let j=0;j<4;j++) {
        const leg=box(crab,coral,side*.133,.022,(j-1.5)*.057,.061,.012,.011);
        leg.rotation.z=-side*.55;
        leg.rotation.y=-side*(j-1.5)*.4;
      }
    }
    for(let i=0;i<7;i++) {
      const rib=ring(node('SiteClam'),0xc4995d,0,.025,-.053+i*.018,.051+.011*Math.sin(i*.56),.002);
      rib.rotation.x=.14;
      rib.scale.y=.44;
    }
    const can=node('Litter0');
    ring(can,steel,0,.50,0,.93,.094);
    disk(can,steel,0,.51,0,.85,.05);
    disk(can,cream,0,.13,0,1.01,.105);
    box(node('Litter1'),cream,0,.02,0,.49,1.04,1.04);
    disk(node('Litter2'),ocean,0,.9,0,.39,.39);
    for(const z of [.055,.505]) box(model,brass,1.03,.296,z,.49,.018,.036);
  }
  return (s,dt,t,level)=>{
    if(q==='mudflat') {
      const crab=node('SiteCrab');
      crab.position.x=-.42+.022*Math.sin(t*2);
      for(let i=0;i<8;i++) {
        const leg=crab.children[2+i+(i>=4?1:0)];
        leg.position.y=.025+.004*Math.sin(t*7+i*Math.PI);
      }
      const worm=node('SiteWorm');
      for(let i=0;i<11;i++) worm.children[i+1].position.z=.035*Math.sin(i*.5)+.008*Math.sin(i*.9-t*3);
      node('Bird').rotation.x=.16+.17*Math.sin(t*1.25);
    }
    for(const [i,heater] of heaters.entries()) {
      heater.material.emissive.setHex(s.heating&&s.progress[samples[i]]<1 ? (s.power===40?0xe34310:0x98320a) : 0);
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
