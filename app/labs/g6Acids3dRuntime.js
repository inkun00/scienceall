import { liveInstrument } from './benchTools.js';
import { assembleChemistryKit } from './g6ChemistryKit.js';
import { dress } from './wildlife.js';
import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip, rememberPose } from './gripSweep.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g6Term1AUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { bindSafePointerController, createPhysicsBenchWorld, createResourceBag,
  STEP, syncMeshFromBody } from './labPhysicsBench3d.js';

const floorY = .078;
const cupZ = -.2;
const sides = [-.68, .68];
const indicators=s.pipetteAgent;
const point = (x, y, z) => ({x, y, z});
const zero = point(0, 0, 0);
const upright = {x:0, y:0, z:0, w:1};
const box = (x, y, z) => RAPIER.ColliderDesc.cuboid(x, y, z);
const cylinder = (radius, height, bottom=0) =>
  RAPIER.ColliderDesc.cylinder(height/2, radius).setTranslation(0, bottom+height/2, 0);
const overflowWarning = '비커가 넘쳤어요 · 기록 중지 · 비커를 헹구세요';
const neutralWater = '#aedfe8';
const liquidColor = (name, pH) => {
  if (name === 'BTB') return s.indicator(pH);
  if (name === indicators[1]) return pH < 8.2 ? {name:'무색', color:neutralWater} :
    {name:'연분홍색', color:'#f3b6d2'};
  if (pH < 5) return {name:'분홍색', color:'#e96288'};
  if (pH > 8) return {name:'청록색', color:'#539eaa'};
  return {name:'보라색', color:'#9062a8'};
};

export async function createAcidsApparatus(q, options={}) {
  const lake = q === 'acidification';
  const daily = q === 'daily-use';
  const centers = q === 'indicator' ? [-.9,0,.9] : q === 'mixing' ? [0] : sides;
  const radius = lake ? .42 : .26;
  const physics = await createPhysicsBenchWorld({gravity:-9.81, floorY,
    bounds:{xMin:-1.49, xMax:1.49, zMin:-.75, zMax:.75}});
  const vessels = daily ? [] : centers.map(x =>
    physics.addHollowVessel(x,.08,cupZ,radius,lake ? .21 : .40,.018,12));
  const items = {},lids=[];
  function tool(id, home, shape, config={}) {
    items[id] = {...physics.addDynamicBody({...home,shape,mass:.12,lockRotations:true,
      linearDamping:.5,...config}),home};
  }
  function attach(id, shape) {
    physics.world.createCollider(shape.setMass(.012),items[id].body);
  }
  switch (q) {
    case 'indicator':
      tool('Dropper',point(0,.1,.49),cylinder(.025,.30));
      attach('Dropper',cylinder(.07,.16,.28));
      for(const x of s.indicatorBottles)physics.addStaticCylinder(x,.203,.468,.106,.25);
      physics.addHollowVessel(s.rinseCenter[0],floorY,s.rinseCenter[1],.153,.201,.013,16);
      break;
    case 'carbonate':
      sides.forEach((x,i)=>tool('Chalk'+i,point(x,.16,.48),box(.05,.0375,.042),
        {mass:.002,restitution:.16,lockRotations:false}));
      for(const x of sides)lids.push(physics.addStaticCylinder(x,.488,cupZ,.263,.023));
      break;
    case 'mixing':
      [-.83,.83].forEach((x,i)=>{
        tool('Piston'+i,point(x,.68,cupZ),cylinder(.063,.032,-.186),
          {lockAxisX:true,lockAxisZ:true,linearDamping:9});
        // End stops act on the internal plunger, leaving the handle accessible.
        physics.addStaticCylinder(x,.43-.186-.01,cupZ,.07,.02);
        physics.addStaticCylinder(x,.68-.154+.01,cupZ,.07,.02);
      });
      break;
    case 'daily-use':
      sides.forEach((x,i)=>{
        physics.addStaticBox(x,.12,cupZ,.42,.04,.295);
        tool('Cleaner'+i,point(x,.085,.51),cylinder(.10,.22),{lockRotations:false});
        items['Cleaner'+i].body.setEnabledRotations(false,false,true,true);
        attach('Cleaner'+i,box(.07,.02,.025).setTranslation(.03,.28,0));
      });
      break;
    case 'acidification':
      tool('Probe',point(.93,.1,.5),cylinder(.022,.26));
      tool('Limestone',point(...s.limestoneHome),box(.084,.037,.064));
      physics.addStaticCylinder(s.acidValve[0],.148,s.acidValve[2],.129,.14);
      attach('Probe',box(.07,.08,.032).setTranslation(0,.32,0));
      tool('Inlet',point(0,.1,.48),cylinder(.05,.14,.17));
      attach('Inlet',cylinder(.05,.29).setTranslation(-.13,.165,0));
      attach('Inlet',box(.065,.05,.05).setTranslation(-.065,.31,0));
      break;
    default:
      physics.dispose();
      throw new RangeError('Unknown acids quest '+q);
  }

  let state, target, dwell, lastCup, sprayTime, readings, squeezing, squeezeTime, bubbleTime, response;
  function zone(p) {
    return centers.findIndex(x => daily ?
      Math.abs(p.x-x)<.42 && Math.abs(p.z-cupZ)<.295 :
      Math.hypot(p.x-x,p.z-cupZ)<radius*.89);
  }
  const pos = id => items[id].body.translation();
  function publish() {
    const extra = q==='indicator' ? {indicatorName:state.indicatorName} :
      q==='carbonate' ? {capped:state.capped} : {};
    options.onChange?.({...state.saved,...extra,...(lake?{flow:state.inletActive}:{}),...((daily||q==='indicator')?{auto:state.auto}:{})});
  }
  function log(index, value) {
    if (state.saved.entries[index]===value) return;
    const entries = state.saved.entries.slice();
    entries[index]=value;
    state.saved=s.record(q,{...state.saved,entries});
    publish();
  }
  let rollback;
  function release(cancelled=false) {
    if(cancelled)rollback?.();
    rollback=null;
    if (state?.held) physics.pullBodyToward(items[state.held].body,null);
    if (state) state.held=null;
    target=null;
    dwell=0;
    squeezing=false;
  }
  function reset(initial) {
    release();
    state?.drops.forEach(d=>physics.world.removeRigidBody(d.body));
    for (const [id,{body,collider,home}] of Object.entries(items)) {
      body.setEnabled(true);
      body.setTranslation(home,true);
      body.setRotation(upright,true);
      body.setLinvel(zero,true);
      body.setAngvel(zero,true);
      if (id.startsWith('Chalk')) {
        collider.setHalfExtents(point(.05,.0375,.042));
        collider.setMass(.002);
      }
    }
    state = {saved:s.record(q,initial), held:null, time:0, drops:[], spills:0, puddles:[],
      indicatorName:indicators.includes(initial?.indicatorName)?initial.indicatorName:'BTB',
      contaminated:false,tipPH:null,colors:centers.map(()=>null),shades:centers.map(()=>''),counts:centers.map(()=>0),
      auto:initial?.auto!==false,remaining:s.dropCount,dispensed:0,inRinse:false,spread:[],pulse:[0,0],
      agentId:0,brushLoad:[0,0],
      capped:Boolean(initial?.capped), chalk:[s.carbonate(0),s.carbonate(0)], acidSeconds:[0,0],
      submerged:[-1,-1], bubbles:[], escapedCO2:0, retainedCO2:0, dissolved:0, masses:[150,150],handForce:[0,0],edge:false,slipUntil:0,
      acidMl:0, baseMl:0, temperature:22, pH:null, overflow:false, streams:[0,0],arrived:[0,0],pending:[],spillMl:0,
      stains:[1,1],residue:[s.stainCells(),s.stainCells()], coating:[null,null], smear:[false,false], cleaning:[false,false],
      exposure:[0,0], effectiveExposure:[0,0], buffer:[0,0], lakes:[s.lake(0),s.lake(0)],
      fishPhase:[0,1],inletActive:false,valve:null,rate:1,inletLake:-1,probeLake:-1,reading:null,
      doseLake:-1,probeHours:0,neutralized:[0,0],
      message:lake?'유입관을 옮겨 원하는 호수에 산성수를 넣으세요':s.lessons[q][1]};
    for(const lid of lids)lid.setEnabled(state.capped);
    physics.world.propagateModifiedBodyPositionsToColliders();
    response={lake:-1,ph:null};
    lastCup=-1;
    sprayTime=0;
    squeezing=false;
    squeezeTime=0;
    bubbleTime=[0,0];
    readings=[null,null];
    publish();
  }
  function grab(id) {
    if (!items[id]?.body.isEnabled()) return;
    release();
    const restore=rememberPose(items[id].body), inletActive=state.inletActive,oldRate=state.rate;
    rollback=()=>{
      restore();
      if(id==='Inlet'){state.inletActive=inletActive;state.rate=oldRate;publish();}
    };
    state.held=id;
    target={...pos(id)};
    if(id==='Inlet'&&state.valve===null){state.inletActive=true;publish();}
  }
  function move(p) {
    if (!state.held||![p?.x,p?.y,p?.z].every(Number.isFinite)) return;
    target=physics.clampToBounds(p,.055);
    target.y=s.clamp(p.y,floorY,1.35);
    if (state.held.startsWith('Piston')) {
      const {home}=items[state.held];
      target.set(home.x,s.clamp(p.y,.43,.68),home.z);
    }else if(options.directGrip){
      const id=state.held, body=items[id].body;
      const from=body.translation();
      sweepGrip(physics,body,target);
      if(id.startsWith('Cleaner')) {
        // Count the actual horizontal contact path even if several pointer
        // events arrive between two Rapier steps. Lifts happen before travel.
        const to=body.translation(), height=Math.max(from.y,to.y);
        const dx=to.x-from.x,dz=to.z-from.z;
        const n=Math.ceil(Math.hypot(dx,dz)/.01);
        for(let j=0;j<n;j++){
          const u=(j+.5)/n,p=point(from.x+dx*u,height,from.z+dz*u);
          const i=zone(p);
          if(i>=0)wipe(id,i,p,dx/n,dz/n);
        }
      }
    }
  }
  function spill(p) {
    state.spills++;
    const nearby=state.puddles.find(d=>Math.hypot(d.x-p.x,d.z-p.z)<.14);
    if (nearby) nearby.amount=Math.min(12,nearby.amount+1);
    else {
      if (state.puddles.length===24) state.puddles.shift();
      state.puddles.push({x:p.x,z:p.z,amount:1});
    }
  }
  function spawnDrop(source, p, velocity=zero) {
    if (state.drops.length>=48) return;
    const shape=RAPIER.ColliderDesc.ball(.012).setCollisionGroups(0x00020001);
    const {body}=physics.addDynamicBody({...p,shape,mass:s.dropMl/1000,linearDamping:0,restitution:0});
    body.setLinvel(velocity,true);
    state.drops.push({body,source,indicator:state.indicatorName,agentId:state.agentId,tipPH:state.tipPH,age:0});
    return true;
  }
  // Drops contact the bench and glass without getting trapped inside the emitter.
  for (const {body} of Object.values(items)) {
    for (let i=0;i<body.numColliders();i++) body.collider(i).setCollisionGroups(0x0001fffd);
  }
  function squeezeDropper() {
    if (q!=='indicator') return;
    const p=pos('Dropper');
    dwell=0;
    if(!state.remaining){state.message='지시약이 비었어요. 같은 병을 눌러 다시 채우세요.';return;}
    if(spawnDrop('indicator',point(p.x,Math.max(p.y-.015,floorY+.012),p.z))){
      state.remaining--;state.dispensed++;state.pulse[0]=.15;
    }
  }
  function setSqueezing(active) {
    if (active && !squeezing) { squeezeDropper(); squeezeTime=.22; }
    squeezing=active;
  }
  function selectIndicator(i) {
    if(!indicators[i])return;
    const change=indicators[i]!==state.indicatorName;
    state.indicatorName=indicators[i];
    if(change){
      state.colors.fill(null);state.shades.fill('');state.counts.fill(0);state.spread=[];
      state.agentId++;
    }
    dwell=0;
    state.remaining=s.dropCount;
    state.dispensed=0;
    state.message=change?'새 표본에 '+state.indicatorName+' 지시약을 떨어뜨리세요':'스포이트를 1.00 mL까지 채웠어요.';
    publish();
  }
  function cycleIndicator(){selectIndicator((indicators.indexOf(state.indicatorName)+1)%indicators.length);}
  function toggleAuto(){
    state.auto=!state.auto;dwell=sprayTime=0;
    state.message=state.auto?'자동 분주 켜짐':'수동 분주 · 잡고 둘째 손가락을 오른쪽으로 밀거나 스페이스를 누르세요.';
    publish();
  }
  function rinseDropper() {
    const p=pos('Dropper');
    if(zone(p)>=0&&p.y<.372){state.message='용액에서 꺼내서 헹구세요.';return;}
    state.contaminated=false;
    state.tipPH=null;
    state.message='스포이트를 헹궜어요';
  }
  function indicatorStep(dt) {
    const p=pos('Dropper'), i=zone(p);
    if (i>=0 && p.y<.372) {
      state.contaminated=true;
      state.tipPH=s.samples[i];
    }
    if (state.contaminated) state.message='스포이트 끝이 오염됐어요 · 꺼내서 헹구세요';
    const v=items.Dropper.body.linvel();
    const steady=state.held==='Dropper' && i>=0 && i===lastCup && p.y>=.48 &&
      Math.hypot(v.x,v.y,v.z)<.06;
    dwell=steady ? dwell+dt : 0;
    lastCup=i;
    if (squeezing) {
      squeezeTime-=dt;
      if (squeezeTime<=0) { squeezeDropper(); squeezeTime=.22; }
    } else if (state.auto&&dwell>.55) squeezeDropper();
    const inRinse=Math.hypot(p.x-s.rinseCenter[0],p.z-s.rinseCenter[1])<.117&&p.y<.226;
    if(inRinse&&!state.inRinse)rinseDropper();
    state.inRinse=inRinse;
  }
  function spray() {
    const id=state.held;
    if (!id?.startsWith('Cleaner')) return;
    const p=pos(id);
    const i=Number(id.at(-1));
    if(state.brushLoad[i]>=s.brushCapacity){
      state.message='세정액이 없어요. 기록을 두고 새로 시작하세요.';return;
    }
    state.pulse[i]=.16;
    state.brushLoad[i]++;
    const nozzle=new THREE.Vector3(.058,.017,.026).applyQuaternion(items[id].body.rotation()).add(p);
    spawnDrop(id,nozzle,point(.04,-.39,0));
  }
  function dropsStep(dt) {
    for (let k=state.drops.length-1;k>=0;k--) {
      const drop=state.drops[k], p=drop.body.translation(), i=zone(p);
      drop.age+=dt;
      if(drop.source==='indicator'&&drop.agentId!==state.agentId){
        // A replacement set of samples cannot receive a drop from the old set.
      }else if (drop.source==='indicator' && drop.indicator===state.indicatorName && i>=0 && p.y<=.372) {
        // A dirty tip carries a small fraction of the previous sample into the test drop.
        let pH=s.samples[i];
        if (drop.tipPH!==null) {
          const excess=p=>10**(-p)-10**(p-14);
          const charge=.98*excess(pH)+.02*excess(drop.tipPH);
          const magnitude=-Math.log10((Math.abs(charge)+Math.hypot(charge,2e-7))/2);
          pH=charge>=0?magnitude:14-magnitude;
        }
        const result=liquidColor(drop.indicator,pH);
        state.colors[i]=result.color;
        state.shades[i]=result.name+(drop.tipPH===null?'':' · 오염');
        state.spread.push({i,time:state.time,color:result.color,x:p.x,z:p.z});
        if (drop.tipPH===null) {
          log(i,(drop.indicator==='BTB'?'':drop.indicator+' · ')+result.name);
          state.message=s.lessons[q][2][i]+' · '+(++state.counts[i])+'방울 · '+result.name;
        }
      } else if (daily && i>=0 && p.y<=.175) {
        const agent=drop.source==='Cleaner0'?'vinegar':'detergent';
        state.coating[i]=agent;
        state.smear[i]=i===1 && !s.cleans(agent,'oil');
        if(i===0 && agent==='detergent')state.message='이 모형에서는 주방 세제로 단단한 물때가 잘 없어지지 않아요.';
        if (state.smear[i]) state.message='얼룩이 반응하지 않고 번졌어요';
      } else if (p.y<=floorY+.015) {
        spill(p);
        if (q==='indicator') state.message='컵 밖에 떨어졌어요 · 끝을 용액 위로 옮기세요';
      }
      else if (drop.age<3) continue;
      physics.world.removeRigidBody(drop.body);
      state.drops.splice(k,1);
    }
  }
  function toggleCap() {
    if(!state.capped&&Object.entries(items).some(([id,{body}])=>{
      const p=pos(id);
      return body.isEnabled()&&Math.abs(p.y-.488)<.09&&sides.some(x=>Math.hypot(p.x-x,p.z-cupZ)<.34);
    })){
      state.message='입구에 조각이 걸렸어요. 조각을 옮기고 덮으세요.';
      return;
    }
    state.capped=!state.capped;
    for(const lid of lids)lid.setEnabled(state.capped);
    physics.world.propagateModifiedBodyPositionsToColliders();
    if (!state.capped) {
      state.escapedCO2+=state.retainedCO2;
      state.retainedCO2=0;
    }
    publish();
  }
  // Rapier can predict a collision before any load is transferred.
  // Require an upward impulse during the current step.
  // A second piece transmits load only through
  // a neighbour that is itself supported by the same pan.
  function bears(j,base){
    const {body,collider}=items['Chalk'+j];
    // While pushing against a stop the solver may assign an upward
    // correction velocity even as the two bodies stay pressed together.
    if(!body.isEnabled() || !base.isEnabled())return false;
    return physics.hasContact(base,collider,(m,flipped)=>{
      if((flipped?-1:1)*m.normal().y<.02)return false;
      for(let k=0;k<m.numContacts();k++)if(m.contactImpulse(k)>1e-12)return true;
      return false;
    });
  }
  function transmittedBy(base){
    const direct=[bears(0,base),bears(1,base)];
    return direct.map((own,j)=>own||direct[1-j]&&bears(j,items['Chalk'+(1-j)].collider));
  }
  function carbonateStep(dt) {
    // Terminal rise speed comes from buoyancy opposed by velocity-dependent drag.
    for (let k=state.bubbles.length-1;k>=0;k--) {
      const b=state.bubbles[k];
      b.vy+=(1.6-5*b.vy)*dt;
      b.y+=b.vy*dt;
      const phase=b.phase+state.time*8;
      b.x+=b.vy*.143*Math.cos(phase)*dt;
      b.z+=b.vy*.132*Math.sin(phase)*dt;
      if (b.y>=.372) state.bubbles.splice(k,1);
    }
    for (let j=0;j<2;j++) {
      const {id,body,collider,p,fraction,i}=immersion(j);
      state.submerged[j]=i;
      if (i<0) continue;
      const v=body.linvel(), mass=body.mass()*fraction;
      body.addForce(point(-3*mass*v.x,mass*(3.6-3*v.y),-3*mass*v.z),true);
      let result=state.chalk[j];
      if (i===0) {
        state.acidSeconds[j]+=dt*fraction;
        const next=s.carbonate(state.acidSeconds[j]);
        const gas=next.co2Grams-result.co2Grams;
        bubbleTime[j]+=dt;
        if (gas>0 && bubbleTime[j]>=.10 && state.bubbles.length<32) {
          bubbleTime[j]=0;
          const phase=state.acidSeconds[j]*23.7+4*j;
          state.bubbles.push({phase,scale:.802+.172*Math.sin(phase*3.31),x:p.x+.044*Math.sin(phase)*result.radius,
            y:p.y+.025*result.radius,z:p.z+.035*Math.cos(phase)*result.radius,vy:.025});
        }
        state.dissolved+=result.grams-next.grams;
        if (state.capped) state.retainedCO2+=gas;
        else state.escapedCO2+=gas;
        result=state.chalk[j]=next;
        const r=Math.max(.015,result.radius);
        collider.setHalfExtents(point(.05*r,.0375*r,.042*r));
        collider.setMass(Math.max(.000001,result.grams/1000));
        if (result.radius===0) {
          if (state.held===id) release();
          body.setEnabled(false);
        }
      }
      if (!s.chemistryEntry(q,i,state.saved.entries[i]) && (i===1 ? fraction>.99 && state.acidSeconds[j]===0 : state.acidSeconds[j]>.7))
        log(i,result.grams.toFixed(1)+' g · '+(i?'기포 없음':'CO₂ 발생'));
    }
  }

  // Read load paths after the solver has applied impulses for this step.
  // The contacts used for that solve can already be separated slightly by
  // the correction. A second distance cut would erase a real reaction.
  function weigh() {
    const lastPressure=state.handForce.some(Boolean);
    const supported=[0,0];
    state.handForce.fill(0);
    function load(i,j,grams){
      if(state.held==='Chalk'+j && target && items[state.held].body.isEnabled()){
        const force=s.gripForce(pos(state.held).y,target.y);
        state.handForce[i]=force;
        supported[i]+=1000*force/s.gravity;
      }
      supported[i]+=grams;
    }
    const onFloor=vessels.map(cup=>transmittedBy(cup.floor));
    if(state.capped)lids.forEach((base,i)=>{
      transmittedBy(base).forEach((loaded,j)=>{
        if(loaded)load(i,j,state.chalk[j].grams);
      });
    });
    for(let j=0;j<2;j++){
      const {i,fraction}=immersion(j);
      state.submerged[j]=i;
      if(i<0)continue;
      if(onFloor[i][j])load(i,j,state.chalk[j].grams);
      else supported[i]+=s.apparentLoad(state.chalk[j].grams,fraction,false);
    }
    state.masses=[150+supported[0]+state.dissolved-state.escapedCO2,150+supported[1]];
    state.message=(state.capped?'풍선에 모인 기체 '+state.retainedCO2.toFixed(2):
      '빠져나간 기체 '+state.escapedCO2.toFixed(2))+' g';
    if (state.submerged.every(i=>i<0) && state.chalk.some(c=>c.grams>0))
      state.message+=state.capped?' · 덮개를 열어야 조각을 넣을 수 있어요.':' · 조각을 용액에 담그세요';
    if (!state.saved.entries[1] && state.submerged.some((i,j)=>i===1 && state.acidSeconds[j]>0))
      state.message='이미 작아진 조각이에요 · 물에는 새 조각을 넣으세요';
    const pressing=state.handForce.findIndex(n=>n>0);
    const a=pos('Chalk0'),b=pos('Chalk1');
    const overEdge=Math.abs(a.y-b.y)>.043 && (Math.abs(a.x-b.x)>.046 || Math.abs(a.z-b.z)>.039);
    const stacked=(state.submerged[0]>=0 && state.submerged[0]===state.submerged[1]) ||
      (state.capped && zone(a)>=0 && zone(a)===zone(b) && Math.min(a.y,b.y)>.49);
    if(pressing>=0 && stacked && overEdge)state.edge=true;
    if(lastPressure && state.edge && pressing<0 && state.held && target.y+.01<pos(state.held).y)
      state.slipUntil=state.time+.82;
    if(pressing<0 || !stacked || !overEdge)state.edge=false;
    if(pressing<0 && state.time<state.slipUntil)state.message='조각이 미끄러져요. 멈춘 뒤 다시 읽으세요.';
    if(pressing>=0)state.message=(pressing?'물':'식초')+' · 가상 손의 추가 힘 '+
      state.handForce[pressing].toFixed(3)+' N · 힘을 빼면 저울값이 돌아와요.';
  }

  function immersion(j){
    const id='Chalk'+j, {body,collider}=items[id], p=body.translation();
    const {x,y,z,w}=body.rotation(),half=collider.halfExtents();
    const depth=half.x*Math.abs(2*(x*y+z*w))+half.y*Math.abs(1-2*(x*x+z*z))+half.z*Math.abs(2*(y*z-x*w));
    const fraction=s.immersed(p.y,depth);
    const i=body.isEnabled() && fraction>0 ? zone(p) : -1;
    return {id,body,collider,p,fraction,i};
  }
  function rinseBeaker() {
    release();
    for (const i of [0,1]) {
      const {body,home}=items['Piston'+i];
      body.setTranslation(home,true);
      body.setLinvel(zero,true);
    }
    Object.assign(state,{acidMl:0,baseMl:0,pH:null,temperature:22,overflow:false,arrived:[0,0],pending:[],spillMl:0,
      streams:[0,0],spills:0,puddles:[],message:'비커를 헹궜어요'});
  }
  function mixingStep(dt) {
    const before=Math.min(...state.arrived);
    const oldVolume=state.arrived[0]+state.arrived[1];
    for (let i=0;i<2;i++) {
      const id='Piston'+i, body=items[id].body;
      // The syringe seal supports a released plunger against its weight.
      if (state.held!==id) body.addForce(point(0,body.mass()*9.81,0),true);
      const mark=Math.round(s.clamp((.68-pos(id).y)*100,0,25));
      const key=i?'baseMl':'acidMl';
      const dose=Math.max(0,mark-state[key]);
      state[key]+=dose;
      if(dose){
        const height=.355*Math.min(40,oldVolume)/40;
        const flight=Math.sqrt(2*(.54-.102-height)/9.81);
        state.pending.push({i,dose,time:0,flight});
      }
      state.streams[i]=dose ? .09 : Math.max(0,state.streams[i]-dt);
    }
    for(let k=state.pending.length-1;k>=0;k--){
      const batch=state.pending[k];batch.time+=dt;
      if(batch.time<batch.flight)continue;
      state.arrived[batch.i]+=batch.dose;
      state.pending.splice(k,1);
      state.streams[batch.i]=.16;
    }
    const [acidMl,baseMl]=state.arrived;
    state.spillMl=s.usedVolume(acidMl,baseMl).spill;
    const reacted=Math.min(acidMl,baseMl)-before;
    if (state.overflow || acidMl+baseMl>40) {
      if (!state.overflow) spill(point(.28,floorY,.04));
      state.overflow=true;
      state.pH=null;
      state.temperature=null;
      state.message=overflowWarning+' · 넘친 양 '+state.spillMl+' mL';
      return;
    }
    state.pH=s.mixingPH(acidMl,baseMl);
    if (state.pH===null) return;
    // Internal energy estimate only: 0.01 M, ~56 kJ/mol, 4.18 J/(mL K).
    const heat=(state.temperature-22)*oldVolume*4.18*Math.exp(-dt/65)+.56*reacted;
    state.temperature=22+heat/(4.18*(acidMl+baseMl));
    const band=s.indicator(state.pH), observation=s.mixingVolumes(acidMl,baseMl);
    state.message=observation+' · '+band.name;
    // Skip transient colors that disappear between rendered frames.
    if (!state.pending.length && Math.max(...state.streams)<.10) log(band.index,observation);
  }

  function dailyStep(dt) {
    state.cleaning.fill(false);
    const id=state.held;
    if (!id) return;
    const {body}=items[id], p=body.translation(), i=zone(p);
    const rot=body.rotation(), tilt=2*Math.atan2(rot.z,rot.w);
    body.setAngvel(point(0,0,8*((i<0?0:-.16)-tilt)),true);
    if (i<0) return;
    sprayTime-=dt;
    if (state.auto && sprayTime<=0) { spray(); sprayTime=.26; }
    const v=body.linvel();
    if(Math.hypot(v.x,v.z)>=.035)wipe(id,i,p,v.x*dt,v.z*dt);
  }
  function wipe(id,i,p,dx,dz){
    const agent=id==='Cleaner0'?'vinegar':'detergent';
    if (state.coating[i]!==agent || !s.cleans(agent,i?'oil':'scale')) return;
    const distance=s.wipeSpeed(p.x-sides[i],p.z-cupZ,p.y,1,dx,dz);
    if (!distance) {
      if (state.stains[i]) state.message='제거 '+Math.round((1-state.stains[i])*100)+'% · 솔을 얼룩에 대고 문지르세요';
      return;
    }
    const after=s.scrub(state.residue[i],p.x-sides[i],p.z-cupZ,distance);
    if(after===state.stains[i]){
      if(after>0)state.message='남아 있는 얼룩까지 솔을 옮겨요.';
      return;
    }
    state.stains[i]=after;
    state.cleaning[i]=true;
    state.message=s.lessons[q][2][i]+' 제거 '+(after?Math.min(99,Math.round((1-after)*100)):100)+'%';
    if (!state.stains[i]) log(i,(i?'주방 세제':'식초')+'로 제거');
  }

  function toggleValve(){
    state.inletActive=!state.inletActive;
    state.valve=state.inletActive;
    publish();
  }
  function adjustFlow(delta){
    if(!Number.isFinite(delta))return;
    state.rate=s.clamp(Math.round((state.rate+delta)*100)/100,.1,2);
  }
  function addLimestone(index) {
    const i=index===0||index===1?index:state.probeLake>=0 && state.effectiveExposure[state.probeLake]>0 ? state.probeLake :
      state.inletLake>=0 ? state.inletLake : Number(state.effectiveExposure[1]>state.effectiveExposure[0]);
    state.buffer[i]+=Math.max(12,state.effectiveExposure[i]*1.5);
    state.message=(i?'오른쪽':'왼쪽')+' 호수에 석회석을 넣었어요';
  }
  function lakeStep(dt) {
    const chip=pos('Limestone');
    const lakeOfChip=chip.y<.207?zone(chip):-1;
    if(lakeOfChip>=0&&!state.held&&state.doseLake<0){
      state.doseLake=lakeOfChip;addLimestone(lakeOfChip);
      items.Limestone.body.setEnabled(false);
    }
    const p=pos('Inlet');
    state.inletLake=state.inletActive ? zone(p) : -1;
    if (state.inletActive && state.inletLake<0) {
      sprayTime-=dt;
      if (sprayTime<=0) {spill(p);sprayTime=.35;}
    }
    const probe=pos('Probe');
    state.probeLake=probe.y<.233 ? zone(probe) : -1;
    if(state.probeLake!==response.lake)response={lake:state.probeLake,ph:null};
    state.reading=null;
    for (let i=0;i<2;i++) {
      const incoming=state.inletLake===i ? dt*state.rate : 0;
      state.exposure[i]+=incoming;
      const acid=state.effectiveExposure[i]+incoming;
      const neutralized=Math.min(acid,state.buffer[i],dt*4);
      state.buffer[i]-=neutralized;
      state.neutralized[i]+=neutralized;
      state.effectiveExposure[i]=acid-neutralized;
      const equilibrium=s.lake(state.effectiveExposure[i]);
      const result=state.lakes[i], approach=-Math.expm1(-dt/.6);
      result.pH+=(equilibrium.pH-result.pH)*approach;
      result.activity+=(equilibrium.activity-result.activity)*approach;
      state.fishPhase[i]+=dt*(.15+1.35*result.activity);
      if (state.probeLake===i) {
        const sampleTime=response.ph===null?0:response.time+dt;
        response.time=sampleTime;
        response.ph=response.ph===null?result.pH:response.ph+(result.pH-response.ph)*-Math.expm1(-dt/.12);
        const ready=sampleTime>.28;
        const activity=s.clamp((response.ph-4)/3,0,1);
        state.reading={lake:i,pH:response.ph,activity,ready};
        const reading='pH '+response.ph.toFixed(2)+' · 모형 활력 '+Math.round(activity*100);
        state.message=(i?'오른쪽':'왼쪽')+' · '+(ready?s.chemistryObservation(reading):'탐침을 잠깐 그대로 두세요');
        if(ready&&state.exposure[i]===0){
          readings[i]=reading;log(0,reading);
        }else if(ready&&state.exposure[i]>=1&&response.ph<6.5&&result.pH<6.5&&
            !s.chemistryEntry(q,1,state.saved.entries[1])){
          // Use the probe signal for both shown and stored estimates.
          log(1,reading);
        }
      }
      // If the first sampled lake becomes the test lake, sample its partner for comparison.
      if (incoming && readings[i]) {
        readings[i]=null;
        log(0,readings[1-i]??'');
      }
    }
    if (!state.reading) state.message=state.inletActive && state.inletLake<0 ?
      '산성수가 실험판에 흘렀어요' : '탐침으로 호수 물의 성질을 확인하세요';
  }
  const chemistry={indicator:indicatorStep,carbonate:carbonateStep,mixing:mixingStep,
    'daily-use':dailyStep,acidification:lakeStep}[q];
  function step(dt=STEP) {
    const advanced=physics.stepFixed(dt,h=>{
      state.time+=h;
      if (state.held) {
        const body=items[state.held].body, p=body.translation();
        const clearance=daily?.19:lake?.32:q==='indicator'||q==='carbonate'?.56:0;
        // Raise the tool before crossing the rim. Lower manual targets still hit it.
        physics.pullBodyToward(body,clearance && target.y>clearance && p.y<clearance
          ? point(p.x,target.y,p.z) : target);
      }
      dropsStep(h);
      for(let i=0;i<2;i++)state.pulse[i]=Math.max(0,state.pulse[i]-h);
      while(state.spread.length && state.time-state.spread[0].time>1.5)state.spread.shift();
      chemistry(h);
    });
    if(advanced&&q==='carbonate')weigh();
  }
  reset(options.initialValue);
  return {physics,items,vessels,centers,grab,move,release,reset,step,squeezeDropper,setSqueezing,cycleIndicator,
    rinseDropper,selectIndicator,toggleAuto,toggleCap,rinseBeaker,spray,addLimestone,toggleValve,adjustFlow,get state(){return state;},dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g6-acid-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(
    new THREE.Vector3(-1.55,0,-1.4),new THREE.Vector3(1.55,1.36,.88)),
    {direction:new THREE.Vector3(.48,5,6.5),station:true,padding:1,minZoom:.123,maxPolar:1.565});
  const lab=await createAcidsApparatus(q,{...options,directGrip:true});
  const bag=createResourceBag(), effects=new THREE.Group();
  bench.scene.add(model,effects);
  const node=id=>model.getObjectByName(id);
  const targets=[], highlights={}, tools={};
  // Capture loader materials before highlighting or tinting replaces shared instances.
  function ownModelResources() {
    model.traverse(n=>{
      if (n.geometry) bag.track(n.geometry);
      for (const mat of [].concat(n.material??[])) bag.track(mat);
    });
  }
  ownModelResources();
  const actions=[];
  const decorate=await assembleChemistryKit(bench,model,node,q,action=>actions.push(action));
  ownModelResources();
  bench.preparePart(model,null,targets,highlights);
  for (const id of Object.keys(lab.items)) {
    tools[id]=node(id);
    bench.preparePart(tools[id],id,targets,highlights);
  }
  for(const action of actions)bench.preparePart(action,action.name,targets,highlights);
  // Remove spent tools from the picking list even though they stay in the
  // scene for a future reset.
  const picks=[...targets];
  let present;
  function visibleTargets(){
    const next=Object.keys(tools).map(id=>tools[id].visible?'1':'0').join('');
    if(next===present)return;
    present=next;
    targets.splice(0,targets.length,...picks.filter(m=>tools[m.userData.part]?.visible!==false));
  }
  function material(color,opacity=1) {
    return bag.track(new THREE.MeshStandardMaterial({color,roughness:.35,
      transparent:opacity<1,opacity,depthWrite:opacity===1}));
  }
  function shape(geometry,mat,x,y,z) {
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.position.set(x,y,z);
    effects.add(mesh);
    return mesh;
  }
  const sphere=bag.track(new THREE.SphereGeometry(1,fluidDetail(8,16,24),fluidDetail(6,12,18)));
  const water=material('#53afc9',.68), gas=material('#ddfaff',.76);
  function bead(mat,x,y,z,rx,ry,rz) {
    const m=shape(sphere,mat,x,y,z);
    m.scale.set(rx,ry,rz);
    return m;
  }
  function pool(count,mat,r) {
    return Array.from({length:count},()=>{
      const mesh=bead(mat,0,0,0,r,r,r);
      mesh.visible=false;
      return mesh;
    });
  }
  const [lessonTitle,,labels]=s.lessons[q];
  const board=bench.createWallBoard(0,1.08,-1.30,2.83,.62);
  const plaque=(text,x,z,w=.56)=>bench.createPlaque(text,'#245363',x,.108,z,w,.095,-.96);
  const names=q==='acidification'?['왼쪽 호수','오른쪽 호수']:q==='mixing'?['산성 용액','BTB','염기성 용액']:labels;
  names.forEach((name,i)=>plaque(name,(i-(names.length-1)/2)*(names.length===3?.9:1.36),
    q==='acidification'?.32:q==='carbonate'?.315:q==='mixing'?.21:.15));
  if (q==='daily-use') sides.forEach((x,i)=>plaque(i?'모형 주방 세제':'식초',x,.69));
  const liquids=lab.centers.map((_,i)=>node('Liquid'+i)).filter(Boolean);
  ownModelResources();
  const drops=pool(q==='indicator'||q==='daily-use'?48:0,water,.014);
  const puddles=pool(24,water,.04);
  const balloons=[], streams=[], patches=[], fish=[], fins=[];
  // Thin-film appearance of the air/water interface. Draw after the water,
  // keeping depth tests against the chalk, pan and other opaque instruments.
  const airGlass=q==='carbonate'?bag.track(new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 n;
      void main(){
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      void main(){
        vec3 v=normalize(n);
        float light=1.-smoothstep(.12,.47,distance(v.xy,vec2(-.32,.39)));
        float rim=1.-smoothstep(.53,.88,v.z);
        float internal=smoothstep(.48,.86,-v.y);
        vec3 c=mix(vec3(.55,.86,.95),vec3(.009,.062,.088),rim);
        gl_FragColor=vec4(mix(c,vec3(1.),max(light,.79*internal)),.40+.59*max(rim,light));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })):gas;
  const bubbles=pool(q==='carbonate'||q==='daily-use'?32:0,airGlass,.012);
  for(const b of bubbles)b.renderOrder=4;
  let inletStream, overflowJet;
  if (q==='carbonate') {
    const rubber=material('#e084a6',.63);
    sides.forEach(x=>{
      balloons.push(bead(rubber,x,.52,cupZ,.23,.06,.23));
    });
  } else if (q==='mixing') {
    [-.83,.83].forEach((x,i)=>{
      const outlet=point(x*.16,.54,cupZ);
      streams.push({outlet,draw:waterJet(effects,'Syringe'+i,bag)});
      if(!i)overflowJet=waterJet(effects,'MixOverflow',bag);
    });
  } else if (q==='daily-use') {
    sides.forEach((x,i)=>{
      patches.push(bead(material(i?'#bda05d':'#79b8d1',.22),x,.173,cupZ,.25,.004,.12));
    });
  } else if (q==='acidification') {
    inletStream=waterJet(effects,'Inlet',bag);
    fish.push(node('Fish0'),node('Fish1'));
    fins.push(...fish.map(f=>dress(f,'fish')));
  }

  const plane=new THREE.Plane(), offset=new THREE.Vector3(), hit=new THREE.Vector3();
  const up=new THREE.Vector3(0,1,0);
  let drag=null,previous,view=0;
  const press=id=>{
    if(id==='Valve')lab.toggleValve();
    else if(id==='CapLever')lab.toggleCap();
    else if(id.startsWith('Agent'))lab.selectIndicator(Number(id.at(-1)));
  };
  function byHeight(delta){
    if(!drag?.id)return;
    const piston=drag.id.startsWith('Piston');
    drag.manual=true;drag.moved=true;
    drag.target.y=s.clamp(drag.target.y+delta,piston?.43:floorY,piston?.68:1.35);
    lab.move(drag.target);
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point:p},ray,e) {
      canvas.dataset.pickedItem=part;
      if(!lab.items[part]){drag={action:part,x:e.clientX,y:e.clientY};return;}
      lab.grab(part);
      const home=lab.items[part].body.translation();
      offset.copy(home).sub(p);
      plane.setFromNormalAndCoplanarPoint(up,p);
      drag={id:part,x:e.clientX,y:e.clientY,origin:home,target:{...home},moved:false,manual:false,
        start:performance.now(),touch:e.pointerType==='touch',stroke:0};
    },
    onItemMove(ray,e,dx,dy) {
      if (!drag) return;
      const distance=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
      if(drag.action){drag.moved||=distance>7;return;}
      if (!drag.moved && distance<(drag.id.startsWith('Piston')?.4:3)) return;
      if (!drag.moved) drag.vertical=drag.touch && performance.now()-drag.start>=650;
      drag.moved=true;
      if (drag.id.startsWith('Piston') || drag.vertical || e.altKey) {
        byHeight(-2*dy/Math.max(1,canvas.clientHeight));
      } else {
        if (!ray.ray.intersectPlane(plane,hit)) return;
        hit.add(offset);
        drag.target.x=hit.x;
        drag.target.z=hit.z;
        if (!drag.manual) drag.target.y=q==='daily-use'?.22:q==='acidification'?.40:.63;
        lab.move(drag.target);
      }
    },
    onItemAdjust(dx,dy){
      if(!drag?.id)return;
      if(Math.abs(dy)>Math.abs(dx)){
        byHeight(-dy/(drag.id.startsWith('Piston')?310:156));
        return;
      }
      if(drag.id==='Inlet'){lab.adjustFlow(dx/125);drag.moved=true;return;}
      if(drag.id!=='Dropper' && !drag.id.startsWith('Cleaner'))return;
      drag.stroke=Math.max(0,drag.stroke+dx);
      while(drag.stroke>=22){
        drag.stroke-=22;drag.moved=true;
        if(drag.id==='Dropper')lab.squeezeDropper();else lab.spray();
      }
    },
    onTilt(direction,e) {
      if(!drag?.id)return;
      const sign=e?.type==='wheel'?-direction:direction;
      byHeight(sign*(drag.id.startsWith('Piston')?.01:.08));
    },
    onItemUp(cancelled,e) {
      delete canvas.dataset.pickedItem;
      if(!cancelled && !drag?.moved){
        if(drag?.action && e && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<=7)press(drag.action);
        if(drag?.id==='Dropper')lab.squeezeDropper();
        if(drag?.id?.startsWith('Cleaner')&&!lab.state.auto)lab.spray();
      }
      drag=null;
      lab.release(cancelled);
      bench.showHand(null);
      bench.setHighlights(highlights,null);
    }
  });
  const keys=new AbortController(),listeners={signal:keys.signal};
  canvas.addEventListener('keydown',e=>{
    if(!drag?.id)return;
    if (e.code==='Space' && (drag.id==='Dropper'||drag.id.startsWith('Cleaner'))) {
      e.preventDefault();
      if(e.repeat)return;
      drag.moved=true;
      if(drag.id==='Dropper')lab.setSqueezing(true);else lab.spray();
    }
    if(drag.id==='Inlet'&&['ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault();lab.adjustFlow(e.code==='ArrowLeft'?-.1:.1);
    }
  },listeners);
  window.addEventListener('keyup',e=>{
    if (e.code==='Space') lab.setSqueezing(false);
  },listeners);
  canvas.addEventListener('blur',()=>lab.setSqueezing(false),listeners);
  window.addEventListener('blur',()=>lab.setSqueezing(false),listeners);

  const tint=new THREE.Color(), lakeTint=new THREE.Color('#54b9cd');
  function renderChemistry(state) {
    drops.forEach((mesh,i)=>{
      const d=state.drops[i];
      mesh.visible=Boolean(d);
      if (d) {
        mesh.position.copy(d.body.translation());
        const stretch=1+Math.min(.3,Math.abs(d.body.linvel().y)*.08);
        const width=.014/Math.sqrt(stretch);
        mesh.scale.set(width,.014*stretch,width);
      }
    });
    puddles.forEach((mesh,i)=>{
      const p=state.puddles[i];
      mesh.visible=Boolean(p);
      if (!p) return;
      const r=.075+.022*Math.sqrt(p.amount);
      mesh.position.set(p.x,floorY+.004,p.z);
      mesh.scale.set(r,.005,r*.72);
    });
    if (q==='indicator') {
      liquids.forEach((m,i)=>m.material.color.lerp(tint.set(state.colors[i]??neutralWater),.16));
    } else if (q==='carbonate') {
      sides.forEach((_,i)=>{
        const chalk=tools['Chalk'+i];
        chalk.visible=state.chalk[i].radius>0;
        chalk.scale.setScalar(Math.max(.001,state.chalk[i].radius));
        const volume=i?0:s.gasMl(state.retainedCO2);
        // The flask's 150 mL sample sets the linear scale. A relaxed
        // balloon retains a folded envelope even when the gas volume is 0.
        const size=Math.cbrt(.75*volume*.239**2*.272/150);
        const balloon=balloons[i];
        balloon.visible=state.capped;
        balloon.scale.set(Math.max(.101,size*.953),.034+size*1.1,Math.max(.101,size*.953));
        balloon.position.y=.536+balloon.scale.y*.97;
      });
      bubbles.forEach((b,k)=>{
        const bubble=state.bubbles[k];
        b.visible=Boolean(bubble);
        if (bubble) {
          b.position.copy(bubble);
          const r=(.013+.027*bubble.vy)*bubble.scale;
          b.scale.set(r,r*.91,r);
        }
      });
    } else if (q==='mixing') {
      const liquid=liquids[0], h=.355*s.usedVolume(...state.arrived).cup/40;
      const meniscus=node('Meniscus0');meniscus.visible=h>0;meniscus.position.y=.022+h;
      liquid.visible=h>0;
      if(state.pH===null)liquid.material.color.set('#92999e');
      else {
        const f=s.transition(state.pH,7.1),mid=s.transition(7,7.1);
        liquid.material.color.set('#45ae6a').lerp(tint.set(f>mid?'#287cdb':'#f4ce35'),
          f>mid?(f-mid)/(1-mid):(mid-f)/mid);
      }
      streams.forEach(({draw,outlet},i)=>{
        const jet=state.pending.filter(batch=>batch.i===i);
        if(!jet.length){draw(null,0,state.time);return;}
        const lead=jet[0].time,trail=Math.max(0,jet.at(-1).time-.072);
        const y=Math.max(.102+h,outlet.y-4.905*lead*lead);
        const top=outlet.y-4.905*trail*trail;
        draw(top>y?point(outlet.x,top,outlet.z):null,y,state.time,
          .012*Math.sqrt(Math.min(2,jet.length)),i?0x67bef5:0xefb86a);
      });
      const spilling=state.overflow && state.streams.some(t=>t>0);
      overflowJet(spilling?point(.222,.479,cupZ+.16):null,floorY+.006,state.time,.013,liquid.material.color);
    } else if (q==='daily-use') {
      patches.forEach((_,i)=>{
        patches[i].visible=Boolean(state.coating[i]) && state.stains[i]>0;
        patches[i].scale.x=state.smear[i]?.34:.21;
      });
      bubbles.forEach((b,k)=>{
        const i=k%2, rise=(state.time*(i?.6:1.8)+k/16.5)%1;
        b.visible=state.cleaning[i];
        b.position.set(sides[i]+.16*Math.sin(k),.17+rise*(i?.035:.10),cupZ+.09*Math.cos(k*2));
        b.scale.setScalar((i?.020:.011)*(1-rise*.6));
      });
    } else {
      fish.forEach((f,i)=>{
        const {activity}=state.lakes[i], t=state.fishPhase[i];
        fins[i](t);
        const x=sides[i]+.17*Math.sin(t),z=cupZ+.09*Math.sin(2*t);
        f.position.set(x,.172+.004*Math.cos(2*t),z);
        for(const [tool,limit] of [[tools.Probe,.132],[tools.Inlet,.155]]){
          const p=tool.position;
          if(p.y>.259)continue;
          const dx=f.position.x-p.x,dz=f.position.z-p.z,r=Math.hypot(dx,dz);
          if(r>=limit)continue;
          const a=Math.atan2(dz,dx);
          f.position.x=p.x+limit*Math.cos(a);
          f.position.z=p.z+limit*Math.sin(a);
        }
        const dx=f.position.x-sides[i],dz=f.position.z-cupZ,r=Math.hypot(dx,dz);
        if(r>.267){f.position.x=sides[i]+dx*.267/r;f.position.z=cupZ+dz*.267/r;}
        f.rotation.y=-Math.atan2(.18*Math.cos(2*t),.17*Math.cos(t));
        f.rotation.z=(1-activity)*.105+.016*Math.sin(t*3);
        liquids[i].material.color.set('#a99b59').lerp(lakeTint,activity);
      });
      const p=tools.Inlet.position, bottom=state.inletLake<0?floorY:.233;
      const top=p.y+.17;
      inletStream(state.inletActive?point(p.x,top,p.z):null,bottom,state.time,.019*Math.sqrt(state.rate),0x9fbd65);
    }
  }
  const readout=liveInstrument(canvas);
  let lastReading, nextReading=0,lastHint;
  function measurement(a) {
    switch(q){
      case 'indicator':{
        const left=s.dropVolume(a.remaining).toFixed(2)+' mL';
        const title=a.indicatorName+' · '+left+' · '+(a.contaminated?'팁 오염':a.auto?'자동':'수동');
        return [title,labels.map((l,i)=>l+' '+a.counts[i]+'방울').join(' · ')];
      }
      case 'carbonate':
        return ['저울 전체 · 식초 '+a.masses[0].toFixed(2)+' g · 물 '+a.masses[1].toFixed(2)+' g',
          a.handForce.some(Boolean)?'누르는 힘 포함 · 모형 '+Math.max(...a.handForce).toFixed(3)+' N':
          '모인 기체 '+a.retainedCO2.toFixed(2)+' g · 유출 '+a.escapedCO2.toFixed(2)+' g'];
      case 'mixing':{
        const total=s.usedVolume(...a.arrived);
        const level='비커 '+total.cup+' / 40 mL';
        return ['산성 '+a.acidMl+' mL · 염기성 '+a.baseMl+' mL',
          level+(a.overflow?' · 넘친 양 '+total.spill+' mL':a.pH===null?'':' · '+s.indicator(a.pH).name+' · '+a.temperature.toFixed(2)+' °C')];
      }
      case 'daily-use':
        return [labels.map((l,i)=>l+' '+(a.stains[i]?Math.min(99,Math.round((1-a.stains[i])*100)):100)+'%').join(' · '),
          (a.auto?'자동':'수동')+' · 식초 '+a.brushLoad[0]+'회 · 세제 '+a.brushLoad[1]+'회'];
      default:
        return [(a.inletActive?'유입 '+Math.round(a.rate*100)+'%':'밸브 닫힘')+' · '+(a.reading?.ready?(a.probeLake?'오른쪽':'왼쪽')+' · '+s.lakeObservation(a.reading.pH):'탐침을 담가요'),
          '유입량 환산 · 왼쪽 '+a.exposure[0].toFixed(1)+' h · 오른쪽 '+a.exposure[1].toFixed(1)+' h'];
    }
  }
  function focused(a,index){
    if(q==='indicator'){
      if(index===0)return '스포이트 · '+s.dropVolume(a.remaining).toFixed(2)+' mL · '+(a.contaminated?'팁 오염':a.indicatorName);
      if(index===1)return '선택한 병 · '+a.indicatorName;
      return '식초 · '+a.indicatorName+' · '+(a.shades[1]||'관찰 전');
    }
    if(q==='carbonate'){
      if(index===2)return '식초 · '+(a.capped?'풍선에 모인 ':'덮개 열림 · 유출 ')+
        '기체 '+(a.capped?a.retainedCO2:a.escapedCO2).toFixed(2)+' g';
      return labels[index]+' · '+a.masses[index].toFixed(2)+' g · '+
        (!index&&a.bubbles.length?'기포 발생':a.submerged.includes(index)?'기포 없음':'조각 없음');
    }
    if(q==='mixing'){
      if(index===1)return 'BTB 비커 · '+s.usedVolume(...a.arrived).cup+' mL · '+
        (a.overflow?'넘침':a.pH===null?'비어 있음':s.indicator(a.pH).name);
      const dose=index?a.baseMl:a.acidMl;
      return (index?'염기성':'산성')+' · 누적 '+dose+' mL · 남은 양 '+(25-dose)+' mL';
    }
    if(q==='daily-use'){
      if(index===2)return '세제 솔 · 누적 '+a.brushLoad[1]+'회 · 남은 양 '+
        s.dropVolume(s.brushCapacity-a.brushLoad[1]).toFixed(2)+' mL';
      const left=a.stains[index];
      return labels[index]+' · '+(left?Math.min(99,Math.round((1-left)*100)):100)+'% 제거'+(a.smear[index]?' · 번짐':'');
    }
    const side=i=>i?'오른쪽':'왼쪽';
    if(index===2&&a.probeLake<0)return '탐침 · 물 밖';
    const i=index===2?a.probeLake:index;
    const reading=i!==a.probeLake?'탐침 없음':a.reading?.ready?s.lakeObservation(a.reading.pH):'측정 중';
    return (index===2?'탐침 · ':'')+side(i)+' 호수 · '+reading+(a.inletLake===i?' · 유입 중':'');
  }
  let lastFrame=0,fullRateUntil=0;
  const frameOrigin=new THREE.Vector3(),frameRotation=new THREE.Quaternion();
  function animate(now) {
    lab.step(Math.max(0,(now-(previous??now))/1000));
    previous=now;
    for (const [id,m] of Object.entries(tools)) syncMeshFromBody(m,lab.items[id].body);
    const state=lab.state;
    // When only the fish are moving, limit GPU work to 30 fps.
    // Never throttle the pointer, a camera change or a moving instrument.
    const camera=bench.camera;
    if(q==='acidification'){
      if(drag || moving(lab.physics.world) || !frameOrigin.equals(camera.position) ||
          !frameRotation.equals(camera.quaternion))fullRateUntil=now+180;
      if(now>fullRateUntil && !state.inletActive && state.probeLake<0 && now-lastFrame<32)return;
    }
    lastFrame=now;frameOrigin.copy(camera.position);frameRotation.copy(camera.quaternion);
    renderChemistry(state);
    decorate(state);visibleTargets();
    if (state.held) {
      const p=tools[state.held].position;
      bench.showHand({x:p.x+.06,y:p.y+.12,z:p.z+.05,pose:'grab',
        ...(/^(Chalk[01]|Limestone)$/.test(state.held) ? {handScale:.24,pitch:-.54} : {})});
    }
    const [primary,detail]=measurement(state);
    const focus=!drag&&view?focused(state,(view-1)%3):'';
    const report=q==='indicator'&&state.message.includes('방울 · ')?'직전 분주 · '+state.message:state.message;
    const live=(focus?[focus,'전체 · '+primary,detail]:[primary,detail,report]).join(' · ');
    readout(focus||primary);
    if ((now>=nextReading || !drag && !active()) && live!==lastReading) {
      lastReading=live;
      options.onLiveReading?.(live);
      nextReading=now+68;
    }
    const more=state.edge?'위 조각이 가장자리로 밀렸어요. 누르는 힘을 줄이거나 중심을 맞추세요.':
      state.time<state.slipUntil?'조각이 미끄러져요. 멈춘 뒤 저울을 다시 읽으세요.':
      state.handForce.some(Boolean)?'손의 힘이 저울에 더해져요. 손을 떼고 질량을 비교하세요.':
      q==='daily-use'&&state.brushLoad.some(n=>n>=s.brushCapacity)?'세정액이 없어요. 기록을 두고 새로 시작하세요.':
      q==='indicator'&&state.contaminated?'스포이트를 꺼내 오른쪽 헹굼 물에 담가요. 오염된 방울은 비교에서 빠져요.':
      q==='mixing'&&state.overflow?'비커를 헹구면 넘치기 전 기록을 두고 다시 시작해요.':
      q==='carbonate'&&state.capped&&state.submerged.every(i=>i<0)?'가운데 덮개 스위치를 눌러 열고 조각을 넣어 보세요.':
      q==='indicator'&&!state.remaining?'같은 병을 눌러 1 mL를 다시 채우세요.':
      q==='acidification'&&state.exposure.every(Boolean)?'두 호수가 모두 유입됐어요. 비교용 물이 필요하면 기록을 두고 새로 시작하세요.':
      q==='indicator'&&state.saved.entries.every(Boolean)&&!state.saved.ready?s.indicatorRetry(state.saved.entries):
      state.saved.ready?'관찰을 마쳤어요. 다른 조건도 비교하거나 퀘스트 답을 확인하세요.':s.lessons[q][1];
    if(more!==lastHint){lastHint=more;options.onHint?.(more);}
    const lines=[primary,detail,q==='mixing'?(state.saved.ready?'한쪽 양을 고정한 색 변화 확인':'한쪽 양을 고정하고 색 변화 관찰'):'유효 관찰 '+state.saved.entries.filter((e,i)=>s.chemistryEntry(q,i,e)).length+' / '+labels.length+
      (state.spills?' · 흘림 '+state.spills+'회':'')];
    const title=q==='indicator'?'세 용액과 '+state.indicatorName+' 지시약':lessonTitle;
    board([title,...lines].join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
  }
  function closeView(){
    const at=(id,h,r=.26)=>{
      const p=tools[id].position;
      return [p.x,p.y+h,p.z,r,1.159];
    };
    const views=q==='indicator'?[at('Dropper',.21,.25),[-.815,.184,.472,.359,.943],[0,.267,-.171,.291,1.148]]:
      q==='carbonate'?[[-.68,.298,-.121,.371,.869],[.68,.263,-.104,.378,.911],[-.68,.66,-.18,.52,1.315]]:
      q==='mixing'?[[-.825,.426,-.153,.325,1.246],[0,.34,-.136,.37,1.178],[.83,.423,-.142,.327,1.239]]:
      q==='daily-use'?[[-.68,.177,-.175,.342,.645],[.68,.177,-.175,.342,.667],at('Cleaner1',.128,.234)]:
      [[-.68,.208,-.204,.371,.926],[.68,.208,-.204,.371,.937],at('Probe',.315,.231)];
    lastFrame=nextReading=0;
    const [x,y,z,distanceRatio,polar]=views[view++%3];
    bench.cameraRig.setView({azimuth:.139,polar,distanceRatio,targetWorld:{x,y,z}});
  }
  function active(){
    const a=lab.state;
    return drag || moving(lab.physics.world) || a.drops.length || a.bubbles.length ||
      q==='acidification' || a.spread.length || a.submerged.includes(0) || a.pending.length ||
      a.streams.some(t=>t>0) || a.cleaning.some(Boolean) || a.temperature>22.04;
  }
  function reset(keep=false){
    unbind.cancel();
    delete canvas.dataset.pickedItem;
    drag=null;view=0;previous=lastReading=lastHint=undefined;nextReading=0;
    const a=lab.state;
    lab.reset(keep?{...a.saved,indicatorName:a.indicatorName,auto:a.auto}:undefined);
    bench.showHand(null);bench.setHighlights(highlights,null);bench.cameraRig.reset();
  }
  const command=fn=>()=>{unbind.cancel();fn();};
  return experimentLoop(bench,animate,active,()=>{previous=undefined;},{
    cycleIndicator:command(lab.cycleIndicator),squeezeDropper:lab.squeezeDropper,rinseDropper:lab.rinseDropper,
    toggleCap:command(lab.toggleCap),rinseBeaker:command(lab.rinseBeaker),addLimestone:command(lab.addLimestone),
    toggleValve:command(lab.toggleValve),toggleAuto:lab.toggleAuto,adjustFlow:lab.adjustFlow,
    closeView:command(closeView),
    eyeLevel:command(()=>{view=0;bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});}),
    resetCamera:command(()=>{view=0;bench.cameraRig.reset();}),
    newTrial:()=>reset(true),resetApparatus:()=>reset(),
    dispose(){keys.abort();unbind();effects.removeFromParent();
      bag.dispose();lab.dispose();bench.dispose();},
  });
}

export const mountG6AcidIndicator3D=(canvas,options)=>mount(canvas,'indicator',options);
export const mountG6AcidCarbonate3D=(canvas,options)=>mount(canvas,'carbonate',options);
export const mountG6AcidMixing3D=(canvas,options)=>mount(canvas,'mixing',options);
export const mountG6AcidDailyUse3D=(canvas,options)=>mount(canvas,'daily-use',options);
export const mountG6AcidLake3D=(canvas,options)=>mount(canvas,'acidification',options);
