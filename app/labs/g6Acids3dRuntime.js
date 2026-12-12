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
const indicators = ['BTB', '페놀프탈레인', '붉은 양배추'];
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
  const items = {};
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
      break;
    case 'carbonate':
      sides.forEach((x,i)=>tool('Chalk'+i,point(x,.16,.48),box(.05,.0375,.042),
        {mass:.002,restitution:.16,lockRotations:false}));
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
      tool('Probe',point(.89,.1,.5),cylinder(.022,.26));
      attach('Probe',box(.07,.08,.032).setTranslation(0,.32,0));
      tool('Inlet',point(0,.1,.48),cylinder(.05,.14,.17));
      attach('Inlet',cylinder(.05,.29).setTranslation(-.13,.165,0));
      attach('Inlet',box(.065,.05,.05).setTranslation(-.065,.31,0));
      break;
    default:
      physics.dispose();
      throw new RangeError('Unknown acids quest '+q);
  }

  let state, target, dwell, lastCup, sprayTime, readings, squeezing, squeezeTime, bubbleTime;
  function zone(p) {
    return centers.findIndex(x => daily ?
      Math.abs(p.x-x)<.42 && Math.abs(p.z-cupZ)<.295 :
      Math.hypot(p.x-x,p.z-cupZ)<radius*.89);
  }
  const pos = id => items[id].body.translation();
  function publish() {
    const extra = q==='indicator' ? {indicatorName:state.indicatorName} :
      q==='carbonate' ? {capped:state.capped} : {};
    options.onChange?.({...state.saved,...extra});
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
      contaminated:false, tipPH:null, colors:centers.map(()=>null), counts:centers.map(()=>0),
      capped:Boolean(initial?.capped), chalk:[s.carbonate(0),s.carbonate(0)], acidSeconds:[0,0],
      submerged:[-1,-1], bubbles:[], escapedCO2:0, retainedCO2:0, dissolved:0, masses:[150,150],
      acidMl:0, baseMl:0, temperature:22, pH:null, overflow:false, streams:[0,0],
      stains:[1,1], coating:[null,null], smear:[false,false], cleaning:[false,false],
      exposure:[0,0], effectiveExposure:[0,0], buffer:[0,0], lakes:[s.lake(0),s.lake(0)],
      fishPhase:[0,1], inletActive:false, inletLake:-1, probeLake:-1, reading:null,
      message:lake?'유입관을 옮겨 원하는 호수에 산성수를 넣으세요':s.lessons[q][1]};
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
    const restore=rememberPose(items[id].body), inletActive=state.inletActive;
    rollback=()=>{
      if(!id.startsWith('Piston'))restore();
      if(id==='Inlet')state.inletActive=inletActive;
    };
    state.held=id;
    target={...pos(id)};
    if (id==='Inlet') state.inletActive=true;
  }
  function move(p) {
    if (!state.held) return;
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
    const {body}=physics.addDynamicBody({...p,shape,mass:.0001,linearDamping:0,restitution:0});
    body.setLinvel(velocity,true);
    state.drops.push({body,source,indicator:state.indicatorName,tipPH:state.tipPH,age:0});
  }
  // Drops contact the bench and glass without getting trapped inside the emitter.
  for (const {body} of Object.values(items)) {
    for (let i=0;i<body.numColliders();i++) body.collider(i).setCollisionGroups(0x0001fffd);
  }
  function squeezeDropper() {
    if (q!=='indicator') return;
    const p=pos('Dropper');
    spawnDrop('indicator',point(p.x,Math.max(p.y-.015,floorY+.012),p.z));
    dwell=0;
  }
  function setSqueezing(active) {
    if (active && !squeezing) { squeezeDropper(); squeezeTime=.22; }
    squeezing=active;
  }
  function cycleIndicator() {
    state.indicatorName=indicators[(indicators.indexOf(state.indicatorName)+1)%indicators.length];
    state.colors.fill(null);state.counts.fill(0);
    state.message='새 표본에 '+state.indicatorName+'을 떨어뜨리세요';
    publish();
  }
  function rinseDropper() {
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
    } else if (dwell>.55) squeezeDropper();
  }
  function spray() {
    const id=state.held;
    if (!id?.startsWith('Cleaner')) return;
    const p=pos(id);
    if (zone(p)<0) return;
    const nozzle=new THREE.Vector3(.09,.28,0).applyQuaternion(items[id].body.rotation()).add(p);
    spawnDrop(id,nozzle,point(.06,-1.4,0));
  }
  function dropsStep(dt) {
    for (let k=state.drops.length-1;k>=0;k--) {
      const drop=state.drops[k], p=drop.body.translation(), i=zone(p);
      drop.age+=dt;
      if (drop.source==='indicator' && drop.indicator===state.indicatorName && i>=0 && p.y<=.372) {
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
        if (drop.tipPH===null) {
          log(i,(drop.indicator==='BTB'?'':drop.indicator+' · ')+result.name);
          state.message=s.lessons[q][2][i]+' · '+(++state.counts[i])+'방울 · '+result.name;
        }
      } else if (daily && i>=0 && p.y<=.175) {
        const agent=drop.source==='Cleaner0'?'vinegar':'detergent';
        state.coating[i]=agent;
        state.smear[i]=!s.cleans(agent,i?'oil':'scale');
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
    state.capped=!state.capped;
    if (!state.capped) {
      state.escapedCO2+=state.retainedCO2;
      state.retainedCO2=0;
    }
    publish();
  }
  function carbonateStep(dt) {
    // Terminal rise speed comes from buoyancy opposed by velocity-dependent drag.
    for (let k=state.bubbles.length-1;k>=0;k--) {
      const b=state.bubbles[k];
      b.vy+=(1.6-5*b.vy)*dt;
      b.y+=b.vy*dt;
      if (b.y>=.372) state.bubbles.splice(k,1);
    }
    const supported=[0,0];
    for (let j=0;j<2;j++) {
      const id='Chalk'+j, {body,collider}=items[id], p=body.translation();
      const {x,y,z,w}=body.rotation(),half=collider.halfExtents();
      const depth=half.x*Math.abs(2*(x*y+z*w))+half.y*Math.abs(1-2*(x*x+z*z))+half.z*Math.abs(2*(y*z-x*w));
      const fraction=s.immersed(p.y,depth);
      const i=body.isEnabled() && fraction>0 ? zone(p) : -1;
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
          const phase=state.acidSeconds[j]*51;
          state.bubbles.push({x:p.x+.035*Math.sin(phase)*result.radius,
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
      supported[i]+=result.grams;
      if (!state.saved.entries[i] && (i===1 ? fraction>.99 && state.acidSeconds[j]===0 : state.acidSeconds[j]>.7))
        log(i,result.grams.toFixed(1)+' g · '+(i?'기포 없음':'CO₂ 발생'));
    }
    state.masses=[150+supported[0]+state.dissolved-state.escapedCO2,150+supported[1]];
    state.message=(state.capped?'풍선에 모인 CO₂ '+state.retainedCO2.toFixed(2):
      '빠져나간 CO₂ '+state.escapedCO2.toFixed(2))+' g';
    if (state.submerged.every(i=>i<0) && state.chalk.some(c=>c.grams>0))
      state.message+=' · 조각을 용액에 담그세요';
    if (!state.saved.entries[1] && state.submerged.some((i,j)=>i===1 && state.acidSeconds[j]>0))
      state.message='이미 작아진 조각이에요 · 물에는 새 조각을 넣으세요';
  }

  function rinseBeaker() {
    release();
    for (const i of [0,1]) {
      const {body,home}=items['Piston'+i];
      body.setTranslation(home,true);
      body.setLinvel(zero,true);
    }
    Object.assign(state,{acidMl:0,baseMl:0,pH:null,temperature:22,overflow:false,
      streams:[0,0],spills:0,puddles:[],message:'비커를 헹궜어요'});
  }
  function mixingStep(dt) {
    const before=Math.min(state.acidMl,state.baseMl);
    const oldVolume=state.acidMl+state.baseMl;
    for (let i=0;i<2;i++) {
      const id='Piston'+i, body=items[id].body;
      // The syringe seal supports a released plunger against its weight.
      if (state.held!==id) body.addForce(point(0,body.mass()*9.81,0),true);
      const mark=Math.round(s.clamp((.68-pos(id).y)*100,0,25));
      const key=i?'baseMl':'acidMl';
      const dose=Math.max(0,mark-state[key]);
      state[key]+=dose;
      state.streams[i]=dose ? .25 : Math.max(0,state.streams[i]-dt);
    }
    const {acidMl,baseMl}=state;
    const reacted=Math.min(acidMl,baseMl)-before;
    if (state.overflow || acidMl+baseMl>40) {
      if (!state.overflow) spill(point(.28,floorY,.04));
      state.overflow=true;
      state.pH=null;
      state.temperature=null;
      state.message=overflowWarning;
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
    if (Math.max(...state.streams)<.10) log(band.index,observation);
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
    if (sprayTime<=0) { spray(); sprayTime=.14; }
    const v=body.linvel();
    if(Math.hypot(v.x,v.z)>=.035)wipe(id,i,p,v.x*dt,v.z*dt);
  }
  function wipe(id,i,p,dx,dz){
    const agent=id==='Cleaner0'?'vinegar':'detergent';
    if (state.coating[i]!==agent || !s.cleans(agent,i?'oil':'scale')) return;
    const distance=s.wipeSpeed(p.x-sides[i],p.z-cupZ,p.y,state.stains[i],dx,dz);
    if (!distance) {
      if (state.stains[i]) state.message='제거 '+Math.round((1-state.stains[i])*100)+'% · 병 밑 패드를 얼룩에 대고 문지르세요';
      return;
    }
    state.stains[i]=Math.max(0,state.stains[i]-distance*.95);
    state.cleaning[i]=true;
    state.message=s.lessons[q][2][i]+' 제거 '+Math.round((1-state.stains[i])*100)+'%';
    if (!state.stains[i]) log(i,(i?'주방 세제':'식초')+'로 제거');
  }

  function addLimestone() {
    const i=state.probeLake>=0 && state.effectiveExposure[state.probeLake]>0 ? state.probeLake :
      state.inletLake>=0 ? state.inletLake : Number(state.effectiveExposure[1]>state.effectiveExposure[0]);
    state.buffer[i]+=Math.max(12,state.effectiveExposure[i]*1.5);
    state.message=(i?'오른쪽':'왼쪽')+' 호수에 석회석을 넣었어요';
  }
  function lakeStep(dt) {
    const p=pos('Inlet');
    state.inletLake=state.inletActive ? zone(p) : -1;
    if (state.inletActive && state.inletLake<0) {
      sprayTime-=dt;
      if (sprayTime<=0) {spill(p);sprayTime=.35;}
    }
    const probe=pos('Probe');
    state.probeLake=probe.y<.233 ? zone(probe) : -1;
    state.reading=null;
    for (let i=0;i<2;i++) {
      const incoming=state.inletLake===i ? dt : 0;
      state.exposure[i]+=incoming;
      const acid=state.effectiveExposure[i]+incoming;
      const neutralized=Math.min(acid,state.buffer[i],dt*4);
      state.buffer[i]-=neutralized;
      state.effectiveExposure[i]=acid-neutralized;
      const equilibrium=s.lake(state.effectiveExposure[i]);
      const result=state.lakes[i], approach=-Math.expm1(-dt/.6);
      result.pH+=(equilibrium.pH-result.pH)*approach;
      result.activity+=(equilibrium.activity-result.activity)*approach;
      state.fishPhase[i]+=dt*(.15+1.35*result.activity);
      if (state.probeLake===i) {
        state.reading={lake:i,...result};
        const reading='pH '+result.pH.toFixed(2)+' · 모형 활력 '+Math.round(result.activity*100);
        state.message=(i?'오른쪽':'왼쪽')+' · '+reading;
        if (state.exposure[i]===0) {
          readings[i]=reading;
          log(0,reading);
        } else if (state.exposure[i]>=1 && result.pH<6.5 && !state.saved.entries[1]) log(1,reading);
      }
      // If the first sampled lake becomes the test lake, sample its partner for comparison.
      if (incoming && readings[i]) {
        readings[i]=null;
        log(0,readings[1-i]??'');
      }
    }
    if (!state.reading) state.message=state.inletActive && state.inletLake<0 ?
      '산성수가 실험판에 흘렀어요' : '탐침을 호수에 담가 pH를 측정하세요';
  }
  const chemistry={indicator:indicatorStep,carbonate:carbonateStep,mixing:mixingStep,
    'daily-use':dailyStep,acidification:lakeStep}[q];
  function step(dt=STEP) {
    physics.stepFixed(dt,h=>{
      state.time+=h;
      if (state.held) {
        const body=items[state.held].body, p=body.translation();
        const clearance=daily?.19:lake?.32:q==='indicator'||q==='carbonate'?.56:0;
        // Raise the tool before crossing the rim. Lower manual targets still hit it.
        physics.pullBodyToward(body,clearance && target.y>clearance && p.y<clearance
          ? point(p.x,target.y,p.z) : target);
      }
      dropsStep(h);
      chemistry(h);
    });
  }
  reset(options.initialValue);
  return {physics,items,vessels,centers,grab,move,release,reset,step,squeezeDropper,setSqueezing,cycleIndicator,
    rinseDropper,toggleCap,rinseBeaker,spray,addLimestone,get state(){return state;},dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g6-acid-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(
    new THREE.Vector3(-1.55,0,-1.4),new THREE.Vector3(1.55,1.36,.88)),
    {direction:new THREE.Vector3(.48,5,6.5),minZoom:.35,maxPolar:1.565});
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
  bench.preparePart(model,null,targets,highlights);
  for (const id of Object.keys(lab.items)) {
    tools[id]=node(id);
    bench.preparePart(tools[id],id,targets,highlights);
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
  const cube=bag.track(new THREE.BoxGeometry(1,1,1));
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
  function rod(a,b,width,mat) {
    const start=new THREE.Vector3(a.x,a.y,a.z), end=new THREE.Vector3(b.x,b.y,b.z);
    const mesh=shape(bag.track(new THREE.CylinderGeometry(width,width,1,12)),mat,0,0,0);
    mesh.position.copy(start).lerp(end,.5);
    mesh.scale.y=start.distanceTo(end);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.sub(start).normalize());
    return mesh;
  }
  const [lessonTitle,,labels]=s.lessons[q];
  const board=bench.createWallBoard(0,1.08,-1.30,2.83,.62);
  const plaque=(text,x,z,w=.56)=>bench.createPlaque(text,'#245363',x,.108,z,w,.095,-.96);
  const names=q==='acidification'?['왼쪽 호수','오른쪽 호수']:q==='mixing'?['산성 용액','BTB','염기성 용액']:labels;
  names.forEach((name,i)=>plaque(name,(i-(names.length-1)/2)*(names.length===3?.9:1.36),
    q==='acidification'?.32:q==='carbonate'?.29:.15));
  if (q==='daily-use') sides.forEach((x,i)=>plaque(i?'모형 주방 세제':'식초',x,.69));
  const liquids=lab.centers.map((_,i)=>node('Liquid'+i)).filter(Boolean);
  for (const m of liquids) m.material=m.material.clone();
  ownModelResources();
  const drops=pool(q==='indicator'||q==='daily-use'?48:0,water,.014);
  const puddles=pool(24,water,.04);
  const balloons=[], lcds=[], lastMass=[], streams=[], patches=[], stains=[], fish=[], fins=[], pads=[];
  const bubbles=pool(q==='carbonate'||q==='daily-use'?32:0,gas,.012);
  let inletStream, overflowJet;
  if (q==='carbonate') {
    const rubber=material('#e084a6',.48), steel=material('#587279');
    sides.forEach((x,i)=>{
      shape(cube,steel,x,.083,cupZ+.045).scale.set(.63,.012,.73);
      lcds.push(bench.createPlaque('150.0 g','#213b42',x,.101,.11,.42,.11,-1.15));
      balloons.push(bead(rubber,x,.52,cupZ,.23,.06,.23));
    });
  } else if (q==='mixing') {
    const tube=material('#b6d3da',.7);
    [-.83,.83].forEach((x,i)=>{
      const outlet=point(x*.16,.54,cupZ);
      rod(point(x,.40,cupZ),outlet,.019,tube);
      streams.push({outlet,draw:waterJet(effects,'Syringe'+i,bag)});
      if(!i)overflowJet=waterJet(effects,'MixOverflow',bag);
    });
  } else if (q==='daily-use') {
    sides.forEach((x,i)=>{
      patches.push(bead(material(i?'#bda05d':'#79b8d1',.48),x,.169,cupZ,.25,.006,.12));
      stains.push(node('Stain'+i));
      pads.push(shape(bag.track(new THREE.CylinderGeometry(.09,.09,1,24)),material('#d89f57'),x,0,cupZ));
    });
  } else if (q==='acidification') {
    inletStream=waterJet(effects,'Inlet',bag);
    fish.push(node('Fish0'),node('Fish1'));
    fins.push(...fish.map(f=>dress(f,'fish')));
  }

  const plane=new THREE.Plane(), offset=new THREE.Vector3(), hit=new THREE.Vector3();
  const up=new THREE.Vector3(0,1,0);
  let drag=null, previous;
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point:p},ray,e) {
      canvas.focus({preventScroll:true});
      lab.grab(part);
      canvas.dataset.pickedItem=part;
      const home=lab.items[part].body.translation();
      offset.copy(home).sub(p);
      plane.setFromNormalAndCoplanarPoint(up,p);
      drag={id:part,x:e.clientX,y:e.clientY,origin:home,target:{...home},moved:false,manual:false,
        start:performance.now(),touch:e.pointerType==='touch'};
      if (q==='indicator' && e.shiftKey) lab.setSqueezing(true);
    },
    onItemMove(ray,e) {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<(drag.id.startsWith('Piston')?.4:3)) return;
      if (!drag.moved) drag.vertical=drag.touch && performance.now()-drag.start>=650;
      drag.moved=true;
      if (drag.id.startsWith('Piston') || drag.vertical) {
        drag.target.y=drag.origin.y+2*(drag.y-e.clientY)/Math.max(1,canvas.clientHeight);
      } else {
        if (!ray.ray.intersectPlane(plane,hit)) return;
        hit.add(offset);
        drag.target.x=hit.x;
        drag.target.z=hit.z;
        if (!drag.manual) drag.target.y=q==='daily-use'?.22:q==='acidification'?.40:.63;
      }
      lab.move(drag.target);
    },
    onTilt(direction) {
      if (!drag || drag.id.startsWith('Piston')) return;
      drag.manual=true;
      drag.target.y=s.clamp(drag.target.y+direction*.08,floorY,1.35);
      lab.move(drag.target);
    },
    onItemUp(cancelled) {
      delete canvas.dataset.pickedItem;
      if (!cancelled && drag?.id==='Dropper' && !drag.moved) lab.squeezeDropper();
      drag=null;
      lab.release(cancelled);
      bench.showHand(null);
    }
  });
  const keys=new AbortController();
  if (q==='indicator') {
    const listeners={signal:keys.signal};
    canvas.addEventListener('keydown',e=>{
      if (e.code==='Space' || e.key==='Shift') {
        e.preventDefault();
        lab.setSqueezing(true);
      }
    },listeners);
    window.addEventListener('keyup',e=>{
      if (e.code==='Space' || e.key==='Shift') lab.setSqueezing(false);
    },listeners);
    canvas.addEventListener('blur',()=>lab.setSqueezing(false),listeners);
    window.addEventListener('blur',()=>lab.setSqueezing(false),listeners);
  }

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
        const size=i?0:Math.cbrt(state.retainedCO2);
        const balloon=balloons[i];
        balloon.visible=state.capped;
        balloon.scale.set(.235+size*.04,.045+size*.15,.235+size*.04);
        balloon.position.y=.48+balloon.scale.y*.90;
        const value=state.masses[i].toFixed(1)+' g';
        if (lastMass[i]!==value) lcds[i].update(value,'#213b42');
        lastMass[i]=value;
      });
      bubbles.forEach((b,k)=>{
        const bubble=state.bubbles[k];
        b.visible=Boolean(bubble);
        if (bubble) {
          b.position.copy(bubble);
          b.scale.setScalar(.007+.018*bubble.vy);
        }
      });
    } else if (q==='mixing') {
      const liquid=liquids[0], h=.355*Math.min(40,state.acidMl+state.baseMl)/40;
      liquid.visible=h>0;
      liquid.material.color.set(state.pH===null?'#92999e':s.indicator(state.pH).color);
      liquid.scale.y=h;
      liquid.position.y=.022+h/2;
      streams.forEach(({draw,outlet},i)=>{
        const remaining=state.streams[i]/.25;
        const y=outlet.y-(outlet.y-.102-h)*(1-remaining)**2;
        draw(remaining>0?point(outlet.x,y,outlet.z):null,.102+h,state.time,
          .014*Math.sqrt(remaining),i?0x67bef5:0xefb86a);
      });
      const spilling=state.overflow && state.streams.some(t=>t>0);
      overflowJet(spilling?point(.222,.479,cupZ+.16):null,floorY+.006,state.time,.013,liquid.material.color);
    } else if (q==='daily-use') {
      stains.forEach((stain,i)=>{
        const p=tools['Cleaner'+i].position;
        const bottom=Math.max(p.y-.071, sides.some(x=>Math.abs(x-p.x)<.42 && Math.abs(p.z-cupZ)<.295)?.16:floorY);
        pads[i].scale.y=Math.max(.006,p.y+.02-bottom);
        pads[i].position.set(p.x,bottom+pads[i].scale.y/2,p.z);
        stain.scale.setScalar(Math.sqrt(state.stains[i]));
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
        f.position.set(sides[i]+.17*Math.sin(t),.207+.014*Math.cos(2*t),cupZ+.09*Math.sin(2*t));
        f.rotation.y=-Math.atan2(.18*Math.cos(2*t),.17*Math.cos(t));
        f.rotation.z=(1-activity)*.58;
        liquids[i].material.color.set('#a99b59').lerp(lakeTint,activity);
      });
      const p=tools.Inlet.position, bottom=state.inletLake<0?floorY:.233;
      const top=p.y+.17;
      inletStream(state.inletActive?point(p.x,top,p.z):null,bottom,state.time,.019,0x9fbd65);
    }
  }
  let lastReading, nextReading=0;
  function animate(now) {
    lab.step(Math.max(0,(now-(previous??now))/1000));
    previous=now;
    for (const [id,m] of Object.entries(tools)) syncMeshFromBody(m,lab.items[id].body);
    const state=lab.state;
    renderChemistry(state);
    if (state.held) {
      const p=tools[state.held].position;
      bench.showHand({x:p.x+.06,y:p.y+.12,z:p.z+.05,pose:'grab'});
    }
    if (now>=nextReading && state.message!==lastReading) {
      lastReading=state.message;
      options.onLiveReading?.(lastReading===s.lessons[q][1]?'관찰 전':lastReading);
      nextReading=now+100;
    }
    const lines=[state.message,'관찰 기록 '+state.saved.entries.filter(Boolean).length+' / '+labels.length+
      (state.spills || q==='indicator'?' · 실험판에 흘린 횟수 '+state.spills:'')+
      (q==='mixing'?' · 비커 40 mL':'')];
    const title=q==='indicator'?'세 용액과 '+state.indicatorName+' 지시약':lessonTitle;
    board([title,...lines].join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);

  }
  return experimentLoop(bench,animate,()=>drag || moving(lab.physics.world) || lab.state.drops.length || lab.state.bubbles.length || lab.state.inletActive ||
    lab.state.submerged.some(i=>i>=0) || lab.state.streams.some(t=>t>0) ||
    lab.state.cleaning.some(Boolean) || lab.state.temperature>22.04,
    ()=>{previous=undefined;},{
    cycleIndicator:lab.cycleIndicator,squeezeDropper:lab.squeezeDropper,rinseDropper:lab.rinseDropper,
    toggleCap:lab.toggleCap,rinseBeaker:lab.rinseBeaker,addLimestone:lab.addLimestone,
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){delete canvas.dataset.pickedItem;drag=null;lab.reset();bench.showHand(null);bench.setHighlights(highlights,null);},
    dispose(){keys.abort();unbind();effects.removeFromParent();
      bag.dispose();lab.dispose();bench.dispose();},
  });
}

export const mountG6AcidIndicator3D=(canvas,options)=>mount(canvas,'indicator',options);
export const mountG6AcidCarbonate3D=(canvas,options)=>mount(canvas,'carbonate',options);
export const mountG6AcidMixing3D=(canvas,options)=>mount(canvas,'mixing',options);
export const mountG6AcidDailyUse3D=(canvas,options)=>mount(canvas,'daily-use',options);
export const mountG6AcidLake3D=(canvas,options)=>mount(canvas,'acidification',options);
