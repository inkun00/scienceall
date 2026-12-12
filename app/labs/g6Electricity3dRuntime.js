import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip } from './gripSweep.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g6Term2BUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, bindSafePointerController, createResourceBag,
  syncMeshFromBody, STEP } from './labPhysicsBench3d.js';

const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const floorY = .078;
const bounds = {xMin:-1.46,xMax:1.46,zMin:-1.10,zMax:1.10};
const upright = {x:0,y:0,z:0,w:1};

export async function createElectricityApparatus(q, options={}) {
  const physics = await createPhysicsBenchWorld({gravity:-9.81, floorY, bounds});
  const items = {}, stations = [], posts = [];
  let core;
  const parallelPosts=[];
  const parallelX=-.85, parallelZ=.32;
  function part(id, home, size, center, extra={}) {
    const shape = RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2)
      .setTranslation(center.x,center.y,center.z);
    items[id] = {...physics.addDynamicBody({...home,shape,mass:.05,lockRotations:true,
      restitution:0,...extra}),home,marginX:size.x/2,marginZ:size.z/2+Math.abs(center.z)};
  }
  function station(x,y,z,radius) {
    stations.push(physics.addStaticCylinder(x,y-.015,z,radius,.03));
  }
  const leads = q==='closed-loop';
  if (leads || q==='series' || q==='conductor') {
    physics.addStaticBox(-.85,.183,-.47,.285,.103,.125);
    physics.addStaticCylinder(.65,.14,-.47,.19,.12);
    physics.addStaticCylinder(.65,.255,-.47,.095,.13);
    if (leads) {
      station(.32,.27,-.15,.13);
      station(.98,.15,-.15,.13);
      for (const [i,id] of s.toolsByQuest[q].entries()) {
        part(id,v(-.48+i*.8,.085,.6),v(.10,.09,.23),v(0,.046,.04));
        items[id].jaw=physics.world.createCollider(RAPIER.ColliderDesc.cuboid(.05,.025,.034)
          .setTranslation(0,.025,-.109).setMass(.005),items[id].body);
      }
    } else {
      station(0,.15,0,.23);
      for (const x of [-.21,.21]) posts.push(physics.addStaticBox(x,.143,0,.03,.05,.08));
      if(q==='series') for(const sign of [-1,1])
        parallelPosts.push(physics.addStaticBox(parallelX+sign*.21,.143,parallelZ,.03,.05,.08));
      const ids = s.toolsByQuest[q];
      ids.forEach((id,i)=>{
        const cell=id==='Cell';
        part(id,v((i-(ids.length-1)/2)*.72,.084,.61),
          cell?v(.57,.24,.25):v(.46,.09,.15),v(0,cell ? .12 : .045,0));
      });
    }
  } else if (q==='electromagnet') {
    core=physics.addStaticCylinder(0,.59,-.17,.068,.44);
    physics.addStaticCylinder(0,.465,-.61,.06,.77);
    [-.16,0,.36].forEach((x,i)=>part('Iron'+i,v(x,.08,.025+i*.035),v(.095,.07,.095),
      v(0,.035,0),{mass:[.012,.016,.022][i],lockRotations:false,linearDamping:2.5,angularDamping:2.2,friction:.42}));
  } else if (q==='efficient') {
    for (const x of [-.86,0,.86]) station(x,.12,.02,.15);
    part('Meter',v(0,.08,.58),v(.16,.22,.085),v(0,.11,0));
    items.Meter.probe=physics.world.createCollider(RAPIER.ColliderDesc.cuboid(.024,.024,.08)
      .setTranslation(0,.025,-.11).setMass(.005),items.Meter.body);
    part('Plug',v(1.21,.12,-.32),v(.14,.08,.10),v());
  } else {
    physics.dispose();
    throw new RangeError('Unknown electricity quest '+q);
  }

  let state,target,plugTarget,origin,trialStart,trialPeak,stableKey,stableSince;
  const falling=new Set();
  const pos=id=>items[id].body.translation();
  const touches=(id,solid)=>physics.hasContact(items[id].collider,solid);
  function release(cancelled=false) {
    if (cancelled && state?.held) {
      const {body}=items[state.held];
      body.setTranslation(origin.p,true);
      body.setRotation(origin.rotation,true);
      body.setLinvel(v(),true);
      body.setAngvel(v(),true);
      state.polarity=origin.polarity;
      state.plugged=origin.plugged;
    }
    if(!cancelled && q==='conductor' && ['Copper','Graphite'].includes(state?.held)){
      // A narrow placement guide aligns adjoining ends before the physical drop.
      // The circuit still reads actual contacts after collision and settling.
      const id=state.held,other=id==='Copper'?'Graphite':'Copper';
      const p=pos(id),base=pos(other),sign=Math.sign(p.x-base.x),plastic=pos("Plastic");
      if(p.y>base.y+.07 && p.y<.55 && Math.abs(p.z-base.z)<.12 &&
        (Math.abs(plastic.x-p.x)>.5||Math.abs(plastic.z-p.z)>.16) &&
        Math.abs(Math.abs(p.x-base.x)-.46)<.04 &&
        posts.some(post=>touches(other,post))){
        items[id].body.setTranslation(v(base.x+sign*.4605,Math.max(.20,base.y+.04),p.z),true);
        items[id].body.setLinvel(v(),true);
      }
    }
    if (state?.held) physics.pullBodyToward(items[state.held].body,null);
    if (state) state.held=null;
    target=null;
  }
  function reset(initial) {
    release();
    trialStart=stableKey=null;
    plugTarget=null;
    falling.clear();
    for (const {body,home} of Object.values(items)) {
      physics.pullBodyToward(body,null);
      body.setTranslation(home,true);
      body.setRotation(upright,true);
      body.setLinvel(v(),true);
      body.setAngvel(v(),true);
    }
    state={saved:s.record(q,initial),message:s.lessons[q][1],held:null,time:0,
      voltage:0,current:0,lampPower:0,shorted:false,temperature:24,polarity:1,
      power:false,drive:1,turns:30,attached:[],compassAngle:0,plugged:true,slot:-1,watts:0,energyWh:0};
    options.onChange?.(state.saved);
  }
  function log(i,message) {
    if (state.saved.entries[i]===message) return;
    const entries=state.saved.entries.slice();
    entries[i]=message;
    state.saved=s.record(q,{...state.saved,entries});
    options.onChange?.(state.saved);
  }
  // Show live contact immediately, record only sustained, released contact.
  function sample(i,message) {
    if (state.held) return;
    const key=i+message;
    if (stableKey!==key) stableSince=state.time;
    stableKey=key;
    if (state.time-stableSince>=.2) log(i,message);
  }
  function grab(id) {
    if (!items[id]) return;
    release();
    if (id==='Plug') plugTarget=null;
    trialStart=stableKey=null;
    falling.clear();
    origin={p:pos(id),rotation:items[id].body.rotation(),polarity:state.polarity,plugged:state.plugged};
    state.held=id;
    target=v().copy(pos(id));
  }
  function move(p) {
    if (!state.held) return;
    const {marginX,marginZ}=items[state.held];
    target=v(THREE.MathUtils.clamp(p.x,bounds.xMin+marginX,bounds.xMax-marginX),
      THREE.MathUtils.clamp(p.y,floorY,1.35),
      THREE.MathUtils.clamp(p.z,bounds.zMin+marginZ,bounds.zMax-marginZ));
    if(options.directGrip)sweepGrip(physics,items[state.held].body,target);
  }
  function flipCell() {
    if (!items.Cell) return;
    state.polarity*=-1;
    items.Cell.body.setRotation(state.polarity===1?upright:{x:0,y:1,z:0,w:0},true);
  }
  function togglePower() {
    state.power=!state.power;
    falling.clear();
    trialPeak=0;
    trialStart=state.power && state.drive===1 && !state.held && Object.entries(items).every(([id,item])=>
      v().copy(pos(id)).distanceTo(item.home)<.01 && Math.abs(item.body.rotation().w)>.999 &&
      v().copy(item.body.linvel()).length()<.05) ? state.time : null;
    if (!state.power && !state.held) state.attached.forEach(id=>falling.add(id));
  }
  function togglePlug() {
    if (!items.Plug) return;
    if (state.held==='Plug') release();
    const unplug=plugTarget ? plugTarget.x<1.28 : state.plugged;
    plugTarget=v(unplug?1.36:1.21,.12,-.32);
    if(plugTarget.distanceTo(pos('Plug'))>.22) plugTarget.y=.55;
  }
  function lamp(voltage,current) {
    Object.assign(state,{voltage,current,lampPower:current*voltage});
  }
  function loop(dt) {
    // Query the closest points. A resting cylinder's cached manifold may contain
    // only distant points even when the flat contact faces overlap.
    const metal=(a,b)=>!!a.contactCollider(b,.001);
    const [red,black]=[items.Red.jaw,items.Black.jaw];
    const [a,b]=[red,black].map(jaw=>stations.findIndex(pad=>metal(jaw,pad)));
    state.shorted=(a===b && a>=0) || metal(red,black);
    const closed=!state.shorted && s.loopClosed(a,b);
    state.temperature+=((state.shorted?75:24)-state.temperature)*(1-Math.exp(-dt/(state.shorted?5:9)));
    lamp(closed?1.5:0,closed?1.5/18:state.shorted?3:0);
    if (state.shorted) {
      stableKey=null;
      state.message='단락(합선) 경고! 집게를 떼세요 · 전구 꺼짐 · 모형 전지 '+state.temperature.toFixed(1)+' °C';
    } else if (closed) {
      state.message='서로 다른 단자 · 83.3 mA · 전구 켜짐';sample(1,state.message);
    } else if (a>=0 || b>=0) {
      state.message='한 끝만 연결 · 전구 꺼짐';sample(0,state.message);
    } else {stableKey=null;state.message='금속 끝이 단자에 닿지 않음 · 전구 꺼짐';}
  }
  function cellPadTouches(post,i) {
    const p=pos('Cell'), contact=post.translation();
    return !!items.Cell.collider.contactCollider(post,.0015) &&
      Math.abs(p.x+(i?1:-1)*.21-contact.x)<.08 && Math.abs(p.z-contact.z)<.16 &&
      Math.abs(p.y-.193)<.005;
  }
  function slotCircuit() {
    const bridges=[],contacts={};
    let single=false;
    for (const id of s.toolsByQuest[q]) {
      const [left,right]=contacts[id]=posts.map((post,i)=>{
        if(id==='Cell') return cellPadTouches(post,i);
        if(!items[id].collider.contactCollider(post,.0015))return false;
        return true;
      });
      if (left && right) bridges.push(id);
      else if (left || right) single=true;
    }
    lamp(0,0);
    if (bridges.length!==1) stableKey=null;
    if(q==='conductor'){
      const joint=!!items.Copper.collider.contactCollider(items.Graphite.collider,.0015);
      const amps=s.sampleNetwork(contacts.Copper,contacts.Graphite,joint);
      const joined=joint&&contacts.Copper.some(Boolean)&&contacts.Graphite.some(Boolean);
      if(bridges.length || amps){
        lamp(18*amps,amps);
        const names=joined?['Copper','Graphite']:bridges;
        state.message=names.map(name=>s.toolLabels[name]).join(' + ')+' · '+(amps*1000).toFixed(1)+' mA · '+(amps?'전구 켜짐':'전구 꺼짐');
        if(bridges.length===1&&!joined)sample(s.toolsByQuest[q].indexOf(bridges[0]),state.message);
        else {stableKey=null;state.message+=' · 비교할 때는 하나씩 놓으세요';}
        return;
      }
    }
    if (parallelPosts.length && parallelPosts.every(cellPadTouches)) {
      // A keyed parallel holder isolates a reversed second source.
      const loadClosed=bridges.includes('Bridge');
      const matched=state.polarity===1;
      const current=loadClosed?1.5/18:0;
      lamp(loadClosed?1.5:0,current);
      stableKey=null;
      state.message=(matched?'병렬 연결':'역극성 보호 · 두 번째 전지 분리')+
        (loadClosed?' · '+state.voltage.toFixed(1)+' V · 전구 '+(1000*current).toFixed(1)+' mA · '+state.lampPower.toFixed(3)+' W':' · 열린 회로 · 전구 0 mA')+
        (matched && loadClosed?' · 전지당 '+(1000*current/2).toFixed(1)+' mA':'');
      return;
    }
    if (!bridges.length) {
      state.message='접점에 닿지 않음 · 0 mA · 전구 꺼짐';
      if(items.Cell&&posts.some(post=>touches('Cell',post)))state.message='전지 받침의 아래 접점을 슬롯 중앙에 맞춰요 · 0 mA';
      if (single) state.message='한쪽 접점만 닿아 회로가 열려 있어요';
      return;
    }
    const id=bridges[0];
    if (bridges.length>1) {
      state.message='도선과 전지를 하나씩 연결하세요';
    } else if (id==='Cell' && state.polarity<0) {
      stableKey=null;
      state.message='극이 반대로 연결됨 (0.0 V) · 전지를 뒤집어 보세요';
    } else {
      const {voltage,current,power}=s.seriesCircuit(id);
      lamp(voltage,current);
      state.message=voltage.toFixed(1)+' V · '+(1000*current).toFixed(1)+' mA · '+power.toFixed(3)+' W · '+
        (id==='Cell'?'4배 전력 · 더 밝음':'기준 밝기');
      sample(id==='Cell'?1:0,state.message);
    }
  }
  function attract() {
    if (!state.power) return;
    for (const [id,{body}] of Object.entries(items)) {
      if (state.held===id) continue;
      const p=body.translation();
      // Pull radially toward the cylindrical core's lower pole wall so dynamic pieces wrap around it in 3D.
      const radial=Math.hypot(p.x,p.z+.17);
      const scale=radial>1e-4 ? Math.max(0,radial-.112)/radial : 0;
      const delta=v(-p.x*scale,.48-(p.y+.035),-(p.z+.17)*scale);
      const r=delta.length();
      if (r>.0001) body.addForce(delta.multiplyScalar(Math.min(.75,s.magneticForce(true,state.turns*state.drive,r))/r),true);
    }
  }
  function magnet(dt) {
    const names=Object.keys(items);
    const attached=new Set(names.filter(id=>touches(id,core)));
    let grew=true;
    while (grew) {
      grew=false;
      for (const id of names) if (!attached.has(id) && [...attached].some(other=>touches(id,items[other].collider))) {
        attached.add(id);
        grew=true;
      }
    }
    state.attached=[...attached];
    const count=state.attached.length;
    state.message=(state.power?'전원 켜짐':'전원 꺼짐')+' · '+state.turns+'회 · 전류 설정 '+Math.round(100*state.drive)+'% · 붙은 철 '+count+'개';
    if (state.power && trialStart===null) state.message+=' · 자유 관찰';
    if (Number.isFinite(trialStart)) {
      trialPeak=Math.max(trialPeak,count);
      if (state.time-trialStart>=2-1e-8) {
        log(state.turns===30?0:1,'처음 위치 · 2초 동안 최대 '+trialPeak+'개 붙음');
        trialStart=Infinity;
      }
    }
    for (const id of falling) if (touches(id,physics.floor)) {
      log(2,'철 조각이 바닥에 떨어짐');
      falling.delete(id);
    }
    // North is -Z. At higher current the coil dominates the local earth field.
    const bearing=Math.atan2(.36,.62);
    const coil=state.power?state.polarity*state.turns*.5*state.drive:0;
    const angle=Math.atan2(coil*Math.sin(bearing),1+coil*Math.cos(bearing));
    const error=angle-state.compassAngle;
    state.compassAngle+=Math.atan2(Math.sin(error),Math.cos(error))*(1-Math.exp(-5*dt));
  }
  function efficiency(dt) {
    const distance=v().copy(pos('Plug')).distanceTo(items.Plug.home);
    if (distance>.07) state.plugged=false;
    else if (distance<=.05) state.plugged=true;
    if (plugTarget?.y>.12 && plugTarget.distanceTo(pos('Plug'))<.03) plugTarget.y=.12;
    if (plugTarget && plugTarget.distanceTo(pos('Plug'))<.003) {
      physics.pullBodyToward(items.Plug.body,null);
      plugTarget=null;
    }
    const slot=stations.findIndex(pad=>!!items.Meter.probe.contactCollider(pad,.0015));
    state.slot=slot;
    state.watts=slot<0?0:s.devicePower(slot,state.plugged);
    state.energyWh+=state.watts*dt/3600;
    if (slot<0) {stableKey=null;state.message="탐침 접촉 없음 · 누적 "+state.energyWh.toFixed(3)+" Wh";return;}
    const reading=state.watts+' W · '+(slot<2?'같은 밝기의 조명':state.plugged?'TV 대기 중':'플러그 뽑힘');
    sample(slot===2 && !state.plugged?3:slot,reading);
    state.message=reading+' · 누적 '+state.energyWh.toFixed(3)+' Wh';
  }
  let accumulator=0;
  function step(dt=STEP) {
    if (!Number.isFinite(dt) || dt<=0) return;
    accumulator=Math.min(8*STEP,accumulator+dt);
    while (accumulator+1e-12>=STEP) {
      physics.stepFixed(STEP,()=>{
        if (state.held) physics.pullBodyToward(items[state.held].body,target);
        if (plugTarget) physics.pullBodyToward(items.Plug.body,plugTarget);
        if (core) attract();
      });
      state.time+=STEP;
      state.message=s.lessons[q][1];
      if (leads) loop(STEP);
      else if (posts.length) slotCircuit();
      else if (core) magnet(STEP);
      else efficiency(STEP);
      accumulator=Math.max(0,accumulator-STEP);
    }
  }
  reset(options.initialValue);
  return {physics,items,stations,posts,parallelPosts,core,step,
    busy:()=>plugTarget || Number.isFinite(trialStart) || state.power || state.watts>0 ||
      Math.abs(state.temperature-24)>.02 || falling.size>0,grab,move,release,flipCell,togglePower,togglePlug,
    restoreIron(){
      const {saved,turns}=state;
      reset(saved);state.turns=turns;
    },
    setDrive(value){
      if(!Number.isFinite(value))return;
      trialStart=null;
      state.drive=THREE.MathUtils.clamp(value,0,1);
    },
    toggleTurns(){trialStart=null;state.turns=state.turns===30?60:30;},
    flipPolarity(){trialStart=null;state.polarity*=-1;},
    reset(initial){accumulator=0;reset(initial);},
    get state(){return state;},dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g6-elec-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.55,0,-1.48),v(1.55,1.84,1.15)),
    {direction:v(.25,4.8,6.8),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const lab=await createElectricityApparatus(q,{...options,directGrip:true});
  const bag=createResourceBag(), effects=new THREE.Group();
  bench.scene.add(effects);
  // preparePart clones highlight materials. Own both the GLB originals and the
  // final materials, including those isolated for live emission changes.
  function trackModelResources() {
    model.traverse(object=>{
      if (!object.isMesh) return;
      bag.track(object.geometry);
      for (const material of [].concat(object.material)) bag.track(material);
    });
  }
  trackModelResources();
  const targets=[],highlights={},meshes={};
  const node=id=>model.getObjectByName(id);
  const plaque=(label,x,z,w=.54)=>bench.createPlaque(label,'#245363',x,.104,z,w,.10,-1.13);
  bench.preparePart(model,null,targets,highlights);
  for (const [id,{home}] of Object.entries(lab.items)) {
    meshes[id]=node(id);
    bench.preparePart(meshes[id],id,targets,highlights);
    if (s.toolLabels[id] && !id.startsWith('Iron')) plaque(s.toolLabels[id],home.x,home.z+.23);
  }
  s.stationLabels[q].forEach((label,i)=>{
    const p=node('Station'+i).position;
    plaque(label,p.x,p.z+.25);
  });
  if (lab.core) for (const [id,label] of [['Power','전원'],['Turns','감은 수']]) {
    bench.preparePart(node(id),id,targets,highlights);
    plaque(label,node(id).position.x,node(id).position.z+.2,.38);
  }
  const [title,guide,labels]=s.lessons[q];
  const board=bench.createWallBoard(0,1.5,-1.4,2.84,.55);
  const standard=color=>new THREE.MeshStandardMaterial({color});
  function mesh(geometry,material,parent=effects) {
    const m=new THREE.Mesh(bag.track(geometry),bag.track(material));
    parent.add(m);
    return m;
  }
  function isolate(id) {
    const m=node(id);
    if (m) m.material=m.material.clone();
    return m?.material;
  }
  const bulb=isolate('Bulb');
  // Holder minus is wired to the left post. GLB Cell plus points right.
  const seriesOrientation=new THREE.Quaternion().setFromAxisAngle(v(0,1,0),Math.PI);
  if(meshes.Cell)for(const sign of [-1,1]){
    const pad=mesh(new THREE.BoxGeometry(.10,.006,.16),standard(0xe0ad4e),meshes.Cell);
    pad.position.set(sign*.21,.002,0);
  }
  for(const [i,post] of lab.parallelPosts.entries()) {
    const p=post.translation();
    const pad=mesh(new THREE.BoxGeometry(.06,.10,.16),standard(i?0x374652:0xbc4a39));
    pad.position.copy(p);
    plaque(i?'−':'+',p.x,p.z+.14,.12);
    // Lead colours follow the fixed holder terminals across the two rows.
    const start=v(i?-1.12:-.58,.20,-.47),end=v(p.x,.13,p.z);
    const lead=mesh(new THREE.CylinderGeometry(.012,.012,start.distanceTo(end),8),standard(i?0x292929:0xb83d30));
    lead.position.lerpVectors(start,end,.5);
    lead.quaternion.setFromUnitVectors(v(0,1,0),end.sub(start).normalize());
  }
  if(lab.parallelPosts.length) {
    const left=lab.parallelPosts[0].translation();
    plaque('병렬 접점',left.x+.21,left.z+.27,.55);
  }
  const wires=[];
  function wire(anchor,id,offset,color) {
    const rod=new THREE.CylinderGeometry(.012,.012,1,8);
    const material=standard(color);
    const segments=Array.from({length:9},()=>mesh(rod,material));
    const points=Array.from({length:10},()=>v());
    const end=v(),direction=v(),up=v(0,1,0);
    wires.push(()=>{
      end.copy(meshes[id].position).add(offset);
      const sag=.2+.14*anchor.distanceTo(end);
      for (let i=0;i<points.length;i++) {
        const t=i/9,p=points[i].lerpVectors(anchor,end,t);
        p.y=Math.max(floorY+.014,p.y-sag*(1-Math.cosh(2*t-1)/Math.cosh(1)));
        p.z+=.11*Math.sin(Math.PI*t);
      }
      segments.forEach((m,i)=>{
        m.position.lerpVectors(points[i],points[i+1],.5);
        direction.subVectors(points[i+1],points[i]);
        m.scale.y=direction.length()+.005;
        m.quaternion.setFromUnitVectors(up,direction.normalize());
      });
    });
  }
  if (q==='closed-loop') {
    wire(v(-.58,.19,-.47),'Red',v(0,.05,.145),0xb83d30);
    wire(v(-1.12,.19,-.47),'Black',v(0,.05,.145),0x292929);
    for (const id of ['Red','Black']) {
      const tip=mesh(new THREE.BoxGeometry(.10,.05,.068),standard(0xc4c8cc),meshes[id]);
      tip.position.set(0,.025,-.109);
      tip.userData.part=id;targets.push(tip);
    }
  }
  function instrument(x,z,radius,compass) {
    const group=new THREE.Group();
    effects.add(group);
    group.position.set(x,floorY,z);
    mesh(new THREE.CylinderGeometry(radius,radius,.025,40),standard(0x33434a),group).position.y=.013;
    mesh(new THREE.CylinderGeometry(radius*.93,radius*.93,.008,40),standard(0xf1eedc),group).position.y=.029;
    const sweep=compass?Math.PI*2:Math.PI*.8;
    for (let i=0;i<(compass?12:11);i++) {
      const angle=compass?i*sweep/12:(i/10-.5)*sweep;
      const mark=mesh(new THREE.BoxGeometry(.006,.006,.025),standard(0x273639),group);
      mark.position.set(radius*.76*Math.sin(angle),.035,-radius*.76*Math.cos(angle));
      mark.rotation.y=-angle;
    }
    const needle=new THREE.Group();
    group.add(needle);
    for (const sign of (compass?[-1,1]:[1])) {
      const pointer=mesh(new THREE.ConeGeometry(.014,radius*.75,4),standard(sign===1?0xd74739:0x344976),needle);
      pointer.rotation.x=-sign*Math.PI/2;
      pointer.position.set(0,.043,-sign*radius*.375);
    }
    return needle;
  }
  const ammeter=q==='conductor'?instrument(.77,.42,.19,false):null;
  if (ammeter) plaque('0–80 mA',.77,.71);
  const compass=lab.core?instrument(-.36,.45,.14,true):null;
  if (compass) compass.name='CompassNeedle';
  if (compass) plaque('나침반 · N',-.36,.66);
  let screen,standby;
  if (q==='efficient') {
    wire(v(.99,.15,-.4),'Plug',v(-.065,0,0),0x302d2b);
    screen=isolate('Detail23');
    standby=mesh(new THREE.SphereGeometry(.013,10,8),new THREE.MeshBasicMaterial());
    standby.position.set(1.11,.221,-.349);
    const led=isolate('Light0'),incandescent=isolate('Light1');
    led.emissive.setHex(0xbadfff);
    incandescent.emissive.setHex(0xffa34d);
    const warmth=new THREE.PointLight(0xff9d42,.38,.85);
    warmth.position.set(0,.46,-.38);
    effects.add(warmth);
    bag.track(warmth);
  }
  trackModelResources();
  const dropSurfaces=lab.stations.map((_,i)=>node('Station'+i));
  if (lab.posts.length) dropSurfaces.push(node('Detail24'),node('Detail25'));
  const plane=new THREE.Plane(),offset=v(),hit=v(),up=v(0,1,0);
  let drag=null,previous;
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point}) {
      canvas.dataset.pickedItem=part;
      if (part==='Power' || part==='Turns') {drag={switch:part,dx:0,travel:0};return;}
      lab.grab(part);
      const origin=lab.items[part].body.translation();
      plane.setFromNormalAndCoplanarPoint(up,point);
      offset.copy(origin).sub(point);
      drag={target:v().copy(origin),height:Math.max(origin.y,.37)};
    },
    onItemMove(ray,event,dx,dy) {
      if(drag?.switch){drag.dx+=dx;drag.travel+=Math.hypot(dx,dy);return;}
      if (!drag || drag.switch || !ray.ray.intersectPlane(plane,hit)) return;
      const [surface]=ray.intersectObjects(dropSurfaces,true);
      drag.target.copy(surface?.point??hit).add(offset);
      drag.target.y=drag.height;
      lab.move(drag.target);
    },
    onTilt(direction,event) {
      if (!drag || drag.switch) return;
      if (lab.state.held==='Cell' && (event.code==='KeyQ' || event.code==='KeyE')) {
        if (!event.repeat) lab.flipCell();
        return;
      }
      drag.height=THREE.MathUtils.clamp(drag.height-direction*.06,floorY,1.35);
      drag.target.y=drag.height;
      lab.move(drag.target);
    },
    onItemUp(cancelled){
      delete canvas.dataset.pickedItem;
      if(!cancelled && drag?.switch==='Power'){
        if(drag.travel<5)lab.togglePower();
        else if(Math.abs(drag.dx)>=3)lab.setDrive(Math.round(lab.state.drive*100+drag.dx)/100);
      }
      if(!cancelled && drag?.switch==='Turns') {
        if(drag.travel<5) lab.toggleTurns();
        else if(Math.abs(drag.dx)>=12) lab.flipPolarity();
      }
      drag=null;lab.release(cancelled);bench.showHand(null);
    },
  });
  const keys=new AbortController();
  window.addEventListener('keydown',e=>{
    if (lab.state.held==='Cell' && e.code==='KeyR' && !e.repeat) {e.preventDefault();e.stopPropagation();lab.flipCell();}
  },{signal:keys.signal,capture:true});
  function animate(now) {
    const dt=(now-(previous??now))/1000;
    previous=now;
    lab.step(dt);
    const state=lab.state;
    for (const [id,m] of Object.entries(meshes)) syncMeshFromBody(m,lab.items[id].body);
    if(meshes.Cell)meshes.Cell.quaternion.multiply(seriesOrientation);
    for (const update of wires) update();
    if (bulb) {
      bulb.emissive.setHex(0xffa12d);
      bulb.emissiveIntensity=state.lampPower*8;
      bulb.color.setHex(state.lampPower>0?0xffdb94:0x889399);
    }
    if (ammeter) {
      const angle=.8*Math.PI*(.5-Math.min(1,state.current/.08));
      ammeter.rotation.y+=(angle-ammeter.rotation.y)*(1-Math.exp(-12*dt));
    }
    if (compass) {
      compass.rotation.y=-state.compassAngle;
      node('Power').position.y=state.power ? .164 : .19;
      node('Turns').rotation.z=state.turns===60 ? .20 : -.20;
      node('ExtraWinding').visible=state.turns===60;
    }
    if (screen) {
      screen.emissive.setHex(state.plugged?0x142e42:0);
      screen.color.setHex(state.plugged?0x233640:0x101518);
      standby.material.color.setHex(state.plugged?0xff5741:0x361e1d);
    }
    if (state.held) {
      const p=meshes[state.held].position;
      bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    options.onLiveReading?.(state.message===guide?'':state.message);
    const lines=[state.message,'관찰 기록 '+state.saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);

  }
  return experimentLoop(bench,animate,()=>drag || moving(lab.physics.world) || lab.busy(),
    ()=>{previous=undefined;},{
    restoreIron:lab.restoreIron,togglePower:lab.togglePower,toggleTurns:lab.toggleTurns,flipCell:lab.flipCell,
    flipPolarity:lab.flipPolarity,togglePlug:lab.togglePlug,
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.42,distanceRatio:.94,targetWorld:{x:0,y:.47,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){delete canvas.dataset.pickedItem;drag=null;lab.reset();bench.showHand(null);bench.setHighlights(highlights,null);options.onHint?.(guide);},
    dispose(){
      keys.abort();unbind();effects.removeFromParent();
      model.removeFromParent();bag.dispose();lab.dispose();bench.dispose();
    },
  });
}

export const mountG6ElecLoop3D=(canvas,options)=>mount(canvas,'closed-loop',options);
export const mountG6ElecConductor3D=(canvas,options)=>mount(canvas,'conductor',options);
export const mountG6ElecSeries3D=(canvas,options)=>mount(canvas,'series',options);
export const mountG6ElecMagnet3D=(canvas,options)=>mount(canvas,'electromagnet',options);
export const mountG6ElecEfficient3D=(canvas,options)=>mount(canvas,'efficient',options);
