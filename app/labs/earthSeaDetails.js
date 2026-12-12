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

// Schematic coastlines in longitude/latitude, separate from the equal-area count.
function globeSkin(globe,r,ownedTex) {
  for(const m of globe.children) if(m.material?.name!=='air') m.visible=false;
  const c = document.createElement('canvas');
  c.width=1024;
  c.height=512;
  const g=c.getContext('2d');
  const sea=g.createLinearGradient(0,0,0,512);
  ['#83cfdb','#17669c','#168bb6','#145689','#aad6df'].forEach((v,i)=>sea.addColorStop(i/4,v));
  g.fillStyle=sea;
  g.fillRect(0,0,1024,512);
  g.scale(1024/360,-512/180);
  g.translate(180,-90);
  const continents=[
    [-168,65,-155,71,-122,69,-113,74,-79,72,-89,61,-77,52,-62,60,-52,47,-69,45,-81,30,-81,25,-88,30,-97,26,-93,18,-87,22,-83,10,-77,8,-87,10,-105,19,-115,32,-126,48,-139,60,-161,56,-151,62],
    [-81,8,-72,12,-51,4,-48,-1,-35,-6,-42,-22,-51,-29,-63,-40,-69,-55,-75,-49,-72,-22,-81,-6],
    [-74,78,-46,82,-17,76,-29,69,-45,59,-56,67],
    [-17,16,-10,29,0,36,12,37,24,32,32,31,43,12,51,11,43,0,39,-14,33,-22,27,-34,18,-35,12,-17,9,2,0,5,-10,5],
    [-10,36,-9,44,-1,44,-6,49,9,54,6,58,21,70,34,68,40,64,56,68,80,73,107,77,116,72,148,72,179,67,167,60,155,61,159,52,143,55,138,45,129,42,129,35,125,37,121,31,119,24,108,19,109,11,104,9,101,3,95,16,88,22,78,8,71,21,57,25,52,18,43,13,34,30,28,37,22,39,16,44,13,38,6,44,0,40],
    [113,-22,127,-14,137,-16,142,-11,153,-26,149,-37,135,-33,130,-31,116,-35],
    [47,-14,51,-16,45,-26,43,-21],[131,32,140,42,145,44,141,36],
    [96,5,106,-6,117,-8,103,-3],[109,3,117,7,119,-5,112,-4],[132,-1,151,-7,143,-10],
    [-7,57,0,51,-6,50], [166,-47,178,-36,175,-44],[-180,-74,-98,-71,-65,-65,-56,-74,8,-70,66,-67,122,-65,180,-75,180,-90,-180,-90]
  ];
  const land=g.createLinearGradient(0,-75,0,75);
  ['#b2c998','#82a661','#388865','#e4bc76','#8aab5b','#a5b887'].forEach((v,i)=>land.addColorStop(i/5,v));
  continents.forEach((points,i)=>{
    g.beginPath();
    for(let j=0;j<points.length;j+=2) g.lineTo(points[j],points[j+1]);
    g.closePath();
    g.lineWidth=1.1;
    g.strokeStyle='#91e5d5';
    g.stroke();
    g.fillStyle=i===2||i===continents.length-1?'#eff7ef':land;
    g.fill();
  });
  g.strokeStyle='rgba(236,250,255,.28)';
  g.lineWidth=.30;
  for(let a=-180;a<180;a+=15) g.strokeRect(a,-90,15,180);
  for(let a=-90;a<90;a+=15) g.strokeRect(-180,a,360,15);
  const tex=new THREE.CanvasTexture(c);
  ownedTex.push(tex);
  tex.colorSpace=THREE.SRGBColorSpace;
  const sphere=put(globe,new THREE.SphereGeometry(r,72,48),0xffffff,0,0,0);
  sphere.material.map=tex;
  sphere.rotation.y=-Math.PI*.63;
  sphere.name='Atlas';
  return sphere;
}

export function detailExhibit(q,model,parts,workshop) {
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
    globeSkin(globe,r,workshop.ownedTex);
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
      const h=k==='Land'?.145:.39;
      for(let i=1;i<10;i++) box(stack,cream,i*.026-.13,h/2,.131,.002,h,.002);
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
    disk(pip,steel,0,.175,0,.041,.026);
    for(let i=0;i<7;i++) box(pip,navy,-.008,i*.019+.015,.026,i%2?.019:.031,.005,.004);
    disk(model,steel,0,.024,.27,.088,.045);
    ring(model,cream,0,.116,.27,.045,.009);
    disk(model,navy,0,.08,.27,.047,.079);
  }
  if(q==='coast') {
    const drone=node('Drone');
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
    for(const [i,heater] of heaters.entries()) {
      heater.material.emissive.setHex(s.heating&&s.progress[samples[i]]<1 ? (s.power===40?0xe34310:0x98320a) : 0);
    }
    for(const [i,blade] of props.entries()) blade.rotation.y+=(i%2?-1:1)*dt*20;
    if(q==='tides') {
      node('Socket').position.y=level+.008;
      for(const [i,m] of foam.entries()) {
        m.position.y=level+.014-node('Boat').getWorldPosition(new THREE.Vector3()).y;
        m.visible=Math.abs(m.position.y)<.115;
        m.scale.y=1+.07*Math.sin(t*2+i);
      }
    }
  };
}
