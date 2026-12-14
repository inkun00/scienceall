import * as THREE from 'three';
import { detail } from '../physics/fluidQuality.js';
import { graduatedHeight, volumes } from '../physics/g5SolutionVolume.js';
import { waterJet } from './waterFlow3d.js';
import { finishTray,fit,collar } from './g5FieldKit.js';

const steel=0xb5c2c2, rubber=0x1a2c37;
const box=(parent,x,y,z,w,h,d,c=steel)=>fit(parent,new THREE.BoxGeometry(w,h,d),c,x,y,z,.36);
const paint=(bench,w,h,draw)=>{
  const paper=document.createElement('canvas');
  paper.width=w;paper.height=h;
  draw(paper.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(paper);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;bench.ownedTex.push(map);
  return map;
};
function label(parent,map,geometry,x,y,z){
  const tag=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  tag.renderOrder=7;
  tag.position.set(x,y,z);
  parent.add(tag);
  return tag;
}
function strip(q,g,w,h){
  const max=q==='temperature'?100:q==='concentration'?175:196;
  const step=max===100?5:10;
  g.textAlign='right';g.textBaseline='middle';g.font='bold 46px sans-serif';
  g.shadowColor='#faffff';g.shadowBlur=3;g.fillStyle='#152f43';g.strokeStyle='#152f43';
  for(let ml=step;ml<max-3;ml+=step){
    const y=(1-graduatedHeight(q,ml)/.51)*h,large=ml%(2*step)===0;
    g.lineWidth=large?8:4;g.beginPath();g.moveTo(w,y);g.lineTo(w-(large?131:62),y);g.stroke();
    if(large)g.fillText(String(ml),w-145,y);
  }
  g.font='bold 36px sans-serif';g.fillText('mL',w-151,h-34);
}

// A closed ring of glass wicks the water up at its edge. Internal modes
// are driven by the actual rod travel, a falling dose or the syringe. They
// decorate the surface only. All concentration and buoyancy use mean level.
function waterFace(parent,node,i){
  const count=detail(24,36,54), bands=detail(5,9,16);
  node('Surface'+i).visible=false;
  const geo=new THREE.RingGeometry(0,.264,count,bands);
  geo.rotateX(-Math.PI/2);
  const water=fit(parent,geo,0x9bd6dd,0,.27,0,.04);
  water.name='Meniscus'+i;
  Object.assign(water.material,{side:THREE.DoubleSide,opacity:.32,transparent:true,
    depthWrite:false,roughness:.15});
  water.renderOrder=3;
  const lip=collar(parent,.264,.27,0xa9edf1,.0026);
  lip.material.transparent=true;lip.material.opacity=.84;lip.material.depthWrite=false;
  lip.renderOrder=4;
  const p=geo.attributes.position;
  const wave=Array.from({length:p.count},(_,j)=>{
    const x=p.getX(j),z=p.getZ(j),r=Math.hypot(x,z)/.264;
    return [r,Math.atan2(x,z),.005*Math.pow(r,14)];
  });
  let settled=false;
  return (y,t,a,phase)=>{
    water.position.y=y;lip.position.y=y+.005;
    if(!a && settled)return;
    settled=!a;
    for(let j=0;j<p.count;j++){
      const [r,theta,edge]=wave[j];
      const ripple=Math.cos(13*r-17*t)*.46*Math.sqrt(r)+.48*r*Math.sin(theta*2-phase);
      p.setY(j,edge+a*(ripple+.85*(r*r-.5)));
    }
    p.needsUpdate=true;
    geo.computeVertexNormals();
  };
}

function sampleBed(root,bag){
  const n=detail(80,164,290);
  const grains=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({
    color:0xffffff,roughness:.56,metalness:.045
  }),n);
  grains.raycast=()=>{};grains.frustumCulled=false;grains.name='SolutionCrystals';bag.track(grains);root.add(grains);
  const dot=new THREE.Object3D(),p=new THREE.Color();
  // Independent samples for angle, radius, crystal facet and depth.
  // A stable seed keeps the same deposit when returning to this view.
  let seedValue=0x509847e2;
  const random=()=>((seedValue=(Math.imul(1664525,seedValue)+1013904223)>>>0)/4294967296);
  const seed=Array.from({length:n},()=>({
    r:Math.sqrt(random())*(.65+.35*random()),theta:2*Math.PI*random(),
    spin:random(),k:random()
  }));
  let last='';
  return (b,volume,y,a,phase)=>{
    const salt=Math.max(0,b.salt-b.dissolved.salt), sugar=Math.max(0,b.sugar-b.dissolved.sugar);
    const mass=salt+sugar;
    const size=Math.min(1,mass/30),count=mass<.045?0:Math.ceil(Math.sqrt(size)*n);
    const key=count+'-'+Math.round(y*1000)+'-'+Math.round(salt*10)+'-'+Math.round(sugar*10);
    if(!a && last===key)return;
    last=a?'':key;
    grains.count=count;
    if(!count)return;
    const bed=Math.max(0,Math.min(y-.04,.007+Math.sqrt(volume.solid)*.017));
    const scale=Math.min(.033,.019*Math.cbrt((mass/count)/.18));
    for(let j=0;j<count;j++){
      const {r,theta,spin,k}=seed[j],saltCrystal=k<salt/mass;
      const f=theta+phase*(1.1-.33*r),radius=r*(.146+.069*size);
      const loft=Math.max(0,a)*(.04+.95*k)*(.6+.4*Math.sin(f+spin*12));
      const h=Math.min(y-.025,.022+scale*.6+bed*spin*(1-r*r)+loft);
      dot.position.set(radius*Math.cos(f),h,radius*Math.sin(f));
      dot.rotation.set(theta,f*1.6,k*5);
      dot.scale.set(scale*(saltCrystal?1:1.6),scale*(.62+k*.4),scale*(saltCrystal?1:.78));
      dot.updateMatrix();grains.setMatrixAt(j,dot.matrix);
      p.setHex(saltCrystal?0xd5ebf5:0xffefca).multiplyScalar(.75+.3*spin);
      grains.setColorAt(j,p);
    }
    grains.instanceMatrix.needsUpdate=true;
    if(grains.instanceColor)grains.instanceColor.needsUpdate=true;
  };
}

function balance(node){
  const balance=node('Balance');
  for(const s of [-1,1]){
    for(const z of [-.5,.154])fit(balance,new THREE.CylinderGeometry(.041,.049,.019,18),rubber,s*.386,.086,z);
    for(let j=0;j<7;j++)box(balance,.449*s,.131,-.484+j*.052,.004,.043,.021,0x425662);
  }
  collar(balance,.336,.199,steel,.005).position.z=-.20;
}
function thermometer(node,bench){
  const t=node('Thermometer');
  box(t,0,.532,-.023,.103,.401,.009,0xe8dfc4);
  // The clamp is behind the paper scale. Both the column and the
  // 50–54 °C interval remain readable from the front.
  node('Detail126').position.z=-.046;
  node('Detail127').position.z=-.046;
  box(t,0,.523,-.034,.043,.036,.018,rubber);
  box(t,.084,.523,-.046,.034,.021,.021,rubber);
  for(let j=112;j<=124;j++)node('Detail'+j).visible=false;
  const map=paint(bench,304,1056,(g,w,h)=>{
    g.fillStyle='#fff5d9';g.fillRect(0,0,w,h);g.fillStyle='#192c39';
    g.font='bold 52px sans-serif';g.textBaseline='middle';
    for(let c=20;c<=90;c+=2){
      const y=(.733-(.36+(c-20)*.005))/.402*h;
      g.fillRect(175,y,c%10?46:119,c%10?3:6);
      if(c%10===0)g.fillText(String(c),5,y);
    }
  });
  label(t,map,new THREE.PlaneGeometry(.103,.402),0,.532,-.017);
  for(const sx of [-1,1])for(const z of [-.5,.296])
    fit(node('Hotplate').parent,new THREE.CylinderGeometry(.038,.045,.026,18),rubber,sx*.38,.09,z);
}
function floatTicks(node){
  const marks=node('Float');
  for(let cm=1;cm<=41;cm++){
    if(cm>=10 && cm%5===0){
      const mark=node('Mark'+cm);
      mark.visible=false;
      const tick=fit(marks,new THREE.CylinderGeometry(.043,.043,.0036,12,1,true,-1.19,1.036),
        0xa83211,0,mark.position.y,0,0);
      tick.name='FloatTick'+cm;
      tick.material.side=THREE.DoubleSide;
      continue;
    }
    const tick=fit(marks,new THREE.CylinderGeometry(.0428,.0428,.0018,9,1,true,-1.06,cm%5?.56:1.3),0x333535,0,cm*.01-.21,0,0);
    tick.material.side=THREE.DoubleSide;
  }
  for(const y of [-.179])collar(marks,.042,y,0xf78651,.0028);
}
function endCap(parent,y,radius){
  const m=fit(parent,new THREE.SphereGeometry(radius,18,10),0x91b7c3,0,y,0,.13);
  m.scale.y=.56;m.material.transparent=true;m.material.opacity=.65;m.material.depthWrite=false;
}

export function mountSolutionKit({q,bench,node,lab,bag,effects}){
  finishTray(bench,node('Tray'),effects);
  const setups=lab.state.beakers.map((_,i)=>{
    const id='Beaker'+i, vessel=node(id);
    const wall=node(id+'Wall'),liquid=node('Liquid'+i);
    wall.material=wall.material.clone();
    Object.assign(wall.material,{metalness:.08,roughness:.17,opacity:.165,transparent:true,depthWrite:false});
    liquid.material=liquid.material.clone();
    Object.assign(liquid.material,{roughness:.19,opacity:.34,transparent:true,depthWrite:false});
    liquid.renderOrder=1;
    const mark=node(id+'Graduations');
    if(q!=='compare'){
      mark.visible=false;
      label(vessel,paint(bench,312,1160,(...args)=>strip(q,...args)),
        new THREE.CylinderGeometry(.281,.281,.51,28,1,true,-.68,.53),0,.255,0);
      if(q==='solute-type'){
        label(vessel,paint(bench,180,180,(g,w,h)=>{
          g.fillStyle=i?'#a4552c':'#1b5368';g.beginPath();g.arc(w/2,h/2,87,0,2*Math.PI);g.fill();
          g.fillStyle='white';g.font='bold 120px sans-serif';g.textAlign='center';g.fillText(i?'B':'A',90,130);
        }),new THREE.CylinderGeometry(.281,.281,.086,18,1,true,.27,.31),0,.35,0);
      }
    }else{
      const pct=i?'24 %':'2 %';
      label(vessel,paint(bench,320,150,(g,w,h)=>{
        g.fillStyle=i?'#734911':'#185467';g.fillRect(0,0,w,h);g.fillStyle='#ffffff';
        g.textAlign='center';g.textBaseline='middle';g.font='bold 84px sans-serif';g.fillText(pct,w/2,h/2);
      }),new THREE.CylinderGeometry(.281,.281,.085,20,1,true,.42,.68),0,.26,0);
    }
    if(q==='compare' || q==='solute-type')collar(vessel,.274,-.002,rubber,.005);
    const face=waterFace(vessel,node,i);
    const bed=q!=='compare' && sampleBed(vessel,bag);
    for(let j=0;j<30;j++){const grain=node('Grain'+i+'_'+j);if(grain)grain.visible=false;}
    const runoff=bed && q!=='concentration'?waterJet(effects,'BeakerRunoff'+i,bag):null;
    const pool=runoff && fit(effects,new THREE.CylinderGeometry(1,1,.003,36),0x68b0cd,0,.082,0,0);
    if(pool){Object.assign(pool.material,{opacity:.44,transparent:true,depthWrite:false});pool.visible=false;}
    return {id,vessel,liquid,face,bed,runoff,pool,amplitude:0,phase:0,previous:null};
  });
  if(q==='dissolve')balance(node);
  if(q==='temperature')thermometer(node,bench);
  if(q==='compare')floatTicks(node);
  if(node('RodAxis')){
    for(const y of [-.201,.201])endCap(node('RodAxis'),y,.022);
    collar(node('RodAxis'),.022,.158,0x506983,.0024);
  }
  if(node('Piston')){
    for(const x of [.184,.668]){
      const ring=collar(effects,.085,.20,steel,.003);
      ring.rotation.z=Math.PI/2;ring.rotation.x=0;ring.rotation.y=Math.PI/2;ring.position.set(x,.20,.27);
    }
    collar(node('Bead'),.033,.036,rubber,.003);
  }
  for(const root of [effects,node('Tray').parent])root.traverse(m=>{
    if(m.isMesh){bag.track(m.geometry);for(const mat of [].concat(m.material))bag.track(mat);}
  });
  return {
    busy:()=>setups.some(x=>x.amplitude>.0001),
    render(state,now,dt){
      for(const [i,kit] of setups.entries()){
        const {liquid,vessel,face,bed,runoff,pool}=kit;
        const y=lab.level(i)-lab.base(i).y,b=state.beakers[i];
        const incoming=state.particles.some(p=>p.entered===i && p.y-lab.level(i)<.08);
        const velocity=kit.previous?kit.previous.distanceTo(vessel.position):0;
        (kit.previous??=new THREE.Vector3()).copy(vessel.position);
        const impulse=Math.min(.014,.007*state.stirSpeed[i]+(incoming?.004:0)+state.stream*.048+velocity*.18);
        kit.amplitude=Math.max(impulse,kit.amplitude*Math.exp(-4*dt));
        if(kit.amplitude<.0001)kit.amplitude=0;
        const a=Math.min(kit.amplitude,Math.max(0,.5-y));
        kit.phase+=dt*(a*219+state.stirSpeed[i]*2);
        liquid.scale.y=y-.02;liquid.position.y=.02+liquid.scale.y/2;
        node('Surface'+i).position.y=y;
        face(y,now/1000,a,kit.phase);
        if(bed)bed(b,volumes(b,state.waterTemp),y,Math.min((y-.06)*.8,a*15),kit.phase);
        if(runoff){
          const origin=new THREE.Vector3(-.325,.505,0).add(vessel.position);
          if(state.runoffTime[i]>0)pool.position.set(origin.x,.082,origin.z);
          pool.visible=state.runoff[i]>0;
          pool.scale.setScalar(Math.min(.38,.06+Math.sqrt(state.runoff[i])*.034));
          runoff(state.runoffTime[i]>0?origin:null,.084,now/1000,.011);
        }
      }
    }
  };
}
