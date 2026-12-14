import {moving} from './experimentLoop.js';
import { sweepGrip } from './gripSweep.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import * as readings from '../physics/electricalReadings.js';
import * as s from '../physics/g6Term2BUnit3d.js';
import {createPhysicsBenchWorld,STEP} from './labPhysicsBench3d.js';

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
    physics.addStaticCylinder(.65,.399,-.47,.108,.185);
    physics.addStaticCylinder(-.245,.178,-.67,.16,.2);
    physics.addStaticBox(.18,.174,-.692,.213,.096,.174);
    physics.addStaticBox(.992,.182,-.84,.197,.104,.071);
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
    physics.addStaticCylinder(0,.65,-.17,.147,.30);
    physics.addStaticBox(0,.84,-.391,.058,.036,.28);
    physics.addStaticBox(-.892,.179,-.587,.329,.10,.236);
    physics.addStaticBox(.591,.265,-.525,.238,.187,.074);
    physics.addStaticCylinder(-.36,.123,.45,.21,.09);
    [-.16,0,.36].forEach((x,i)=>part('Iron'+i,v(x,.08,.025+i*.035),v(.095,.07,.095),
      v(0,.035,0),{mass:[.012,.016,.022][i],lockRotations:false,linearDamping:2.5,angularDamping:2.2,friction:.42}));
  } else if (q==='efficient') {
    for (const x of [-.86,0,.86]) station(x,.12,.02,.15);
    for (const x of [-.86,0]){
      physics.addStaticCylinder(x,.144,-.525,.184,.13);
      physics.addStaticCylinder(x,.392,-.525,.137,.36);
    }
    physics.addStaticBox(.86,.349,-.53,.333,.218,.048);
    physics.addStaticBox(.86,.108,-.53,.215,.03,.13);
    part('Meter',v(0,.08,.58),v(.16,.22,.085),v(0,.11,0));
    items.Meter.tips=[-.047,.047].map(x=>physics.world.createCollider(RAPIER.ColliderDesc.cuboid(.013,.025,.025)
      .setTranslation(x,.025,-.11).setMass(.0025),items.Meter.body));
    items.Meter.probe=items.Meter.tips[0];
    part('Plug',v(1.21,.12,-.32),v(.14,.08,.10),v());
  } else {
    physics.dispose();
    throw new RangeError('Unknown electricity quest '+q);
  }

  let state,target,plugTarget,origin,trialStart,trialPeak,trialLayout,trialRotations,stableKey,stableSince;
  let unlocked,dirtyAt,lastSave,accumulator=0;
  const clamp=THREE.MathUtils.clamp;
  const falling=new Map();
  const pos=id=>items[id].body.translation();
  const touches=(id,solid)=>physics.hasContact(items[id].collider,solid);
  const ids=Object.keys(items);
  const controls=['selected','load','polarity','turns','drive','power','index','hours','energyWh','temperature','plugged','compassAngle'];
  function poses(){
    return Object.fromEntries(ids.map(id=>{
      const {body}=items[id];
      return [id,{p:{...pos(id)},r:{...body.rotation()},v:{...body.linvel()},w:{...body.angvel()}}];
    }));
  }
  function restore(positions){
    for(const [id,{body,home}] of Object.entries(items)){
      const pose=positions?.[id],p=pose?.p,r=pose?.r;
      const valid=p&&readings.bounded(p.x,-1.46,1.46)&&readings.bounded(p.z,-1.1,1.1)&&readings.bounded(p.y,.032,1.4);
      const rot=valid&&r&&[r.x,r.y,r.z,r.w].every(Number.isFinite)&&Math.abs(1-Math.hypot(r.x,r.y,r.z,r.w))<.001;
      const velocity=u=>valid&&u&&[u.x,u.y,u.z].every(x=>readings.bounded(x,-32,32))?u:v();
      physics.pullBodyToward(body,null);
      body.setTranslation(valid?p:home,true);
      body.setRotation(id==='Cell'&&state.polarity<0?{x:0,y:1,z:0,w:0}:core&&rot?r:upright,true);
      body.setLinvel(velocity(pose?.v),true);
      body.setAngvel(velocity(pose?.w),true);
    }
    physics.world.propagateModifiedBodyPositionsToColliders();
  }
  function persist(){
    if(state.held||state.adjusting)return;
    const setup={q,positions:poses(),...Object.fromEntries(controls.map(key=>[key,state[key]]))};
    if(plugTarget)setup.plugTarget={...plugTarget};
    lastSave=state.time;
    options.onChange?.({...state.saved,setup});
  }
  function changed(){
    if(state.held||state.adjusting)return;
    stableKey=null;unlocked=true;
    if(options.directGrip){dirtyAt=state.time;persist();}
  }
  function checkpoint(){
    origin={state:{...state},positions:poses(),stableKey,stableSince,unlocked,dirtyAt,lastSave,
      plugTarget:plugTarget?.clone(),trialStart,trialPeak,trialLayout,trialRotations,falling:[...falling]};
  }
  function rollback(){
    if(!origin)return;
    ({state,stableKey,stableSince,unlocked,dirtyAt,lastSave,plugTarget,trialStart,trialPeak,trialLayout,trialRotations}=origin);
    falling.clear();
    for(const [id,y] of origin.falling)falling.set(id,y);
    restore(origin.positions);
    target=origin=null;
  }
  function release(cancelled=false) {
    if(!state?.held)return;
    if(cancelled){rollback();return;}
    if(q==='conductor' && ['Copper','Graphite'].includes(state?.held)){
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
    physics.pullBodyToward(items[state.held].body,null);
    state.held=null;
    target=origin=null;
    changed();
  }
  function reset(initial) {
    target=origin=trialStart=stableKey=plugTarget=dirtyAt=null;
    trialPeak=lastSave=accumulator=0;
    falling.clear();
    const setup=initial?.revision===readings.circuitRevision&&initial.setup?.q===q?initial.setup:null;
    unlocked=!setup;
    state={saved:s.record(q,initial),message:s.lessons[q][1],held:null,adjusting:false,pending:[],time:0,
      selected:ids[0],load:0,red:-1,black:-1,contacts:{},parallel:false,joint:false,terminals:0,
      voltage:0,current:0,lampPower:0,shorted:false,temperature:24,polarity:1,index:1,hours:4,
      power:false,drive:1,turns:30,elapsed:0,attached:[],compassAngle:0,plugged:true,slot:-1,watts:0,energyWh:0};
    if(setup){
      for(const [key,a,b,whole] of [['load',0,36,true],['drive',0,1],['index',0,3,true],['hours',1,24,true],
        ['energyWh',0,1e8],['temperature',24,75],['compassAngle',-7,7]]){
        const val=setup[key];
        if(readings.bounded(val,a,b)&&(!whole||Number.isInteger(val)))state[key]=val;
      }
      if(ids.includes(setup.selected))state.selected=setup.selected;
      if(setup.polarity===-1)state.polarity=-1;
      if(setup.turns===60)state.turns=60;
      state.power=!!core&&setup.power===true;
      state.plugged=setup.plugged!==false;
      const end=setup.plugTarget;
      if(items.Plug&&end&&[1.21,1.36].includes(end.x))plugTarget=v(end.x,end.y>.12?.72:.12,-.32);
    }
    restore(setup?.positions);
    persist();
  }
  function log(i,reading) {
    const label=readings.evidenceText(q,i,reading);
    if(!label||state.held)return;
    if(state.adjusting){
      // A trial can end while the pointer is resting on the dial. The result
      // belongs to that instant, even if the dial moves later in the gesture.
      if(core)state.pending=state.pending.concat(reading);
      return;
    }
    const notes=state.saved.notes.slice();
    if(notes[i]&&JSON.stringify(notes[i])===JSON.stringify(reading))return;
    notes[i]=reading;
    state.saved=s.record(q,{...state.saved,notes});
    persist();
  }
  // Live contact is visible during a gesture. Only the released, stationary
  // arrangement can contribute evidence. A reloaded setup is not a new trial.
  function sample(i,message) {
    if(!unlocked||state.held||state.adjusting||plugTarget||moving(physics.world)){
      stableKey=null;return;
    }
    const key=i+message;
    if (stableKey!==key) stableSince=state.time;
    stableKey=key;
    if(state.time-stableSince>=.2-1e-9){
      log(i,readings.observation(q,i,state,.2));unlocked=false;
    }
  }
  function grab(id) {
    if(!items[id]||state.adjusting)return;
    release();
    checkpoint();
    if (id==='Plug') plugTarget=null;
    trialStart=stableKey=null;
    falling.clear();
    state.selected=state.held=id;
    target=v().copy(pos(id));
  }
  function move(p) {
    if(!p||![p.x,p.y,p.z].every(Number.isFinite))return;
    if (!state.held) return;
    const {marginX,marginZ}=items[state.held];
    target=v(THREE.MathUtils.clamp(p.x,bounds.xMin+marginX,bounds.xMax-marginX),
      clamp(p.y,state.held==='Plug'?.118:floorY,1.35),
      THREE.MathUtils.clamp(p.z,bounds.zMin+marginZ,bounds.zMax-marginZ));
    if(options.directGrip)sweepGrip(physics,items[state.held].body,target);
  }
  function flipCell() {
    if (!items.Cell) return;
    state.polarity*=-1;
    items.Cell.body.setRotation(state.polarity===1?upright:{x:0,y:1,z:0,w:0},true);
    changed();
  }
  function togglePower() {
    if(!core)return;
    state.power=!state.power;
    falling.clear();
    trialPeak=state.elapsed=0;
    const rested=ids.every(id=>{
      const {body,home}=items[id],p=pos(id);
      return (touches(id,physics.floor)||v().copy(p).distanceTo(home)<.01)&&p.y<.16&&
        v().copy(body.linvel()).length()<.05&&v().copy(body.angvel()).length()<.17;
    });
    trialLayout=ids.map(id=>[pos(id).x,pos(id).z]);
    trialRotations=ids.map(id=>({...items[id].body.rotation()}));
    trialStart=state.power&&state.drive>0&&!state.held&&rested&&readings.validLayout(trialLayout)?state.time:null;
    if(!state.power&&!state.held)for(const id of state.attached){
      if(pos(id).y>=.25)falling.set(id,pos(id).y);
    }
    changed();
  }
  function togglePlug() {
    if (!items.Plug) return;
    if (state.held==='Plug') release();
    const unplug=plugTarget ? plugTarget.x<1.28 : state.plugged;
    plugTarget=v(unplug?1.36:1.21,.12,-.32);
    if(plugTarget.distanceTo(pos('Plug'))>.22)plugTarget.y=.72;
    changed();
  }
  function lamp(voltage,current) {
    Object.assign(state,{voltage,current,lampPower:voltage?18*current**2:0});
  }
  function loop(dt) {
    // Query the closest points. A resting cylinder's cached manifold may contain
    // only distant points even when the flat contact faces overlap.
    const metal=(a,b)=>!!a.contactCollider(b,.001);
    const [red,black]=[items.Red.jaw,items.Black.jaw];
    const [a,b]=[red,black].map(jaw=>stations.findIndex(pad=>metal(jaw,pad)));
    state.shorted=(a===b && a>=0) || metal(red,black);
    const closed=!state.shorted && s.loopClosed(a,b);
    state.red=a;state.black=b;
    // Teaching lamp model: a fixed hot resistance. A low resistance fault
    // bypasses the lamp and heats a separate lumped thermal mass.
    const amps=closed?1.5/(18+state.load):state.shorted?1.5/(.5+state.load):0;
    const targetTemp=24+(state.shorted?51*(amps/3)**2:0);
    state.temperature+=(targetTemp-state.temperature)*(-Math.expm1(-dt/(state.shorted?5:9)));
    lamp(closed?1.5:0,amps);
    if (state.shorted) {
      stableKey=null;
      state.message='단락(합선) 경고! 집게를 떼세요 · 전구 꺼짐 · 모형 전지 '+state.temperature.toFixed(1)+' °C';
    } else if (closed) {
      state.message='서로 다른 단자 · '+readings.mA(amps)+' · 전구 켜짐';sample(1,state.message);
    } else if (a>=0 || b>=0) {
      state.message='한 끝만 연결 · 전구 꺼짐';sample(0,state.message);
    } else {stableKey=null;state.message='금속 끝이 단자에 닿지 않음 · 전구 꺼짐';}
  }
  function cellPadTouches(post,i) {
    const p=pos('Cell'), contact=post.translation();
    return !!items.Cell.collider.contactCollider(post,.0015) &&
      Math.abs(p.x+(i?1:-1)*.21-contact.x)<.08 && Math.abs(p.z-contact.z)<.125 &&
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
    state.contacts=contacts;state.parallel=false;state.joint=bridges.length>1;
    lamp(0,0);
    if (bridges.length!==1) stableKey=null;
    if(q==='conductor'){
      const joint=!!items.Copper.collider.contactCollider(items.Graphite.collider,.0015);
      const amps=s.sampleNetwork(contacts.Copper,contacts.Graphite,joint,state.load);
      const joined=joint&&contacts.Copper.some(Boolean)&&contacts.Graphite.some(Boolean);
      state.joint||=joined;
      if(bridges.length || amps){
        lamp(amps?1.5:0,amps);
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
      state.parallel=true;
      const current=loadClosed?1.5/(18+state.load):0;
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
      const {voltage}=s.seriesCircuit(id);
      const {current,power}=readings.seriesLamp(voltage,state.load);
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
    const names=ids.filter(id=>id!==state.held);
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
      state.elapsed=Math.min(2,state.time-trialStart);
      trialPeak=Math.max(trialPeak,count);
      if (state.time-trialStart>=2-1e-8) {
        const i=state.turns===30?0:1;
        log(i,{q,i,seconds:2,turns:state.turns,drive:Math.round(state.drive*100),
          layout:trialLayout,rotations:trialRotations,sign:state.polarity,count:trialPeak});
        state.elapsed=2;
        trialStart=Infinity;
      }
    }
    for (const [id,from] of falling) if(!state.power&&touches(id,physics.floor)){
      log(2,{q,i:2,piece:id,off:true,from,to:pos(id).y,floor:true});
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
    // Both metal shoes must land on the corresponding isolated half-discs.
    let slot=-1;
    state.terminals=0;
    stations.forEach((pad,i)=>{
      const n=items.Meter.tips.filter((tip,j)=>!!tip.contactCollider(pad,.0015)&&
        (tip.translation().x-pad.translation().x)*(j?1:-1)>.004).length;
      if(n===2)slot=i;
      state.terminals=Math.max(n,state.terminals);
    });
    state.slot=slot;
    state.watts=slot<0?0:readings.powerOf(slot,state.plugged,state.index);
    state.energyWh+=state.watts*dt/3600;
    if (slot<0) {
      stableKey=null;state.message=(state.terminals?'한쪽 탐침만 닿음':'탐침 접촉 없음')+' · 누적 '+state.energyWh.toFixed(4)+' Wh';
      return;
    }
    const reading=state.watts+' W · '+(slot<2?'같은 밝기의 조명':state.plugged?'TV 대기 중':'플러그 뽑힘');
    sample(slot===2 && !state.plugged?3:slot,reading);
    state.message=reading+' · 누적 '+state.energyWh.toFixed(4)+' Wh';
  }
  function step(dt=STEP) {
    if (!Number.isFinite(dt) || dt<=0) return;
    accumulator=Math.min(8*STEP,accumulator+dt);
    while (accumulator+1e-12>=STEP) {
      physics.stepFixed(STEP,()=>{
        if (state.held) physics.pullBodyToward(items[state.held].body,target);
        if(plugTarget){
          const here=pos('Plug');
          const end=plugTarget.y>.12&&here.y<.64?v(here.x,.72,here.z):plugTarget;
          physics.pullBodyToward(items.Plug.body,end);
        }
        if (core) attract();
      });
      state.time+=STEP;
      state.message=s.lessons[q][1];
      if (leads) loop(STEP);
      else if (posts.length) slotCircuit();
      else if (core) magnet(STEP);
      else efficiency(STEP);
      if(options.directGrip&&!state.held&&!state.adjusting){
        if(dirtyAt!=null&&state.time-dirtyAt>.25&&!plugTarget&&!moving(physics.world)){
          dirtyAt=null;persist();
        }else if((state.watts||state.power||Math.abs(state.temperature-24)>.02)&&state.time-lastSave>1)persist();
      }
      accumulator=Math.max(0,accumulator-STEP);
    }
  }
  function configure(key,value){
    if(!Number.isFinite(value))return;
    if(key==='load'&&readings.hasRheostat(q))state.load=clamp(Math.round(value),0,readings.upper);
    else if(key==='drive'&&core){
      const next=clamp(Math.round(value),0,100)/100;
      if(state.drive===next)return;
      trialStart=null;state.elapsed=0;
      state.drive=next;
    }else if(key==='index'&&items.Meter)state.index=clamp(Math.round(value),0,3);
    else if(key==='hours'&&items.Meter)state.hours=clamp(Math.round(value),1,24);
    else return;
    if(key==='hours')persist();else changed();
  }
  function restoreIron(row){
    if(!core)return;
    const {saved,turns,selected}=state;
    reset(saved);
    state.selected=selected;state.turns=turns;
    if(row&&readings.validLayout(row.layout)){
      state.drive=row.drive/100;
      state.polarity=row.sign;
      restore(Object.fromEntries(ids.map((id,i)=>{
        const [x,z]=row.layout[i];
        return [id,{p:{x,z,y:.08},r:row.rotations?.[i]}];
      })));
    }
    persist();
  }
  reset(options.initialValue);
  return {physics,items,stations,posts,parallelPosts,core,step,configure,reset,persist,
    busy:()=>!!(plugTarget||Number.isFinite(trialStart)||state.power||state.watts>0||
      Math.abs(state.temperature-24-(state.shorted?51*(state.current/3)**2:0))>.02||falling.size||dirtyAt!=null||state.held||state.adjusting||
      stableKey&&unlocked||moving(physics.world)||core&&Math.abs(state.compassAngle)>.001),
    grab,move,release,flipCell,togglePower,togglePlug,restoreIron,
    beginAdjust(){
      if(state.adjusting||state.held)return false;
      checkpoint();state.adjusting=true;return true;
    },
    endAdjust(cancelled=false){
      if(!state.adjusting)return;
      if(cancelled){rollback();return;}
      const updated=['load','index','drive'].some(k=>state[k]!==origin.state[k]);
      const rows=state.pending;
      state.adjusting=false;origin=null;state.pending=[];
      for(const row of rows)log(row.i,row);
      if(updated)changed();else persist();
    },
    select(id){if(items[id]&&!state.held){state.selected=id;persist();}},
    setDrive(value){configure('drive',value*100);},
    toggleTurns(){trialStart=null;state.elapsed=0;state.turns=state.turns===30?60:30;changed();},
    flipPolarity(){trialStart=null;state.elapsed=0;state.polarity*=-1;changed();},
    clear(){
      falling.clear();trialStart=stableKey=null;state.elapsed=0;unlocked=false;
      state.saved=s.record(q,null);persist();
    },
    observe:changed,
    get state(){return state;},get target(){return target;},get trial(){return Number.isFinite(trialStart);},
    dispose:physics.dispose};
}

async function mount(canvas,q,options){
  const {mountCircuit}=await import('./g6CircuitRuntime.js');
  return mountCircuit(canvas,q,options,createElectricityApparatus);
}

export const mountG6ElecLoop3D=(canvas,options)=>mount(canvas,'closed-loop',options);
export const mountG6ElecConductor3D=(canvas,options)=>mount(canvas,'conductor',options);
export const mountG6ElecSeries3D=(canvas,options)=>mount(canvas,'series',options);
export const mountG6ElecMagnet3D=(canvas,options)=>mount(canvas,'electromagnet',options);
export const mountG6ElecEfficient3D=(canvas,options)=>mount(canvas,'efficient',options);
