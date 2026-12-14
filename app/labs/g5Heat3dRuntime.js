import { liveInstrument } from './benchTools.js';
import { mountHeatKit } from './g5HeatKit.js';
import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip } from './gripSweep.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g5Term2BUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, createDwellTracker, bindSafePointerController,
  syncMeshFromBody, createResourceBag, STEP } from './labPhysicsBench3d.js';

const floorY = .078;
const bounds = { xMin: -1.46, xMax: 1.46, zMin: -.73, zMax: .73 };
const z = -.24;
const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const box = (x,y,z) => RAPIER.ColliderDesc.cuboid(x,y,z);
const pos = item => item.body.translation();
const temp = t => t.toFixed(1)+' °C';
// Rapier also reports predicted solver contacts across small gaps.
const touches=(a,b)=>a.contactCollider(b,1e-5)?.distance<=1e-5;
const {clamp} = THREE.MathUtils;
const experiments = {thermometer, contact, conduction, 'heat-paths':heatPaths, insulation};
const shieldRailXs=[.39,.91], shieldRailY=.43, shieldRailHalf=[.015,.02,.16];

export async function createHeatApparatus(q, options={}) {
  const build = experiments[q];
  if (!build) throw new RangeError('Unknown heat quest '+q);
  const physics = await createPhysicsBenchWorld({gravity:-9.81, floorY, bounds,
    railHeight:q==='insulation'?.018:.14});
  const items = {};
  const state = {held:null};
  let target, origin, signature, setting;
  function item(id,x,y,z,shape) {
    const part = physics.addDynamicBody({x,y,z,shape,mass:.25,lockRotations:true,restitution:0});
    part.body.setAdditionalSolverIterations(6);
    return items[id] = {...part,home:v(x,y,z)};
  }
  function observe(index,reading) {
    if (state.saved.entries[index]) return;
    const entries = [...state.saved.entries];
    entries[index] = reading;
    state.saved = s.record(q,{...state.saved,entries});
  }
  function publish() {
    const snapshot={...state.saved,entries:[...state.saved.entries]};
    if (q==='heat-paths') Object.assign(snapshot,{radiationProtocol:1,lampPowered:state.lampPowered});
    const next = JSON.stringify(snapshot);
    if (next !== signature) options.onChange?.(snapshot);
    signature = next;
  }
  function warn(message) {
    if (state.warning !== message) options.onHint?.(message);
    state.warning = message;
  }
  const experiment = build({physics,item,state,observe,warn});
  function release(cancelled=false) {
    if (state.held) {
      const {body}=items[state.held];
      physics.pullBodyToward(body,null);
      if (cancelled) {
        if(setting!==undefined)state.power=setting;
        body.setTranslation(origin,true);
        body.setLinvel(v(),true);
        physics.world.propagateModifiedBodyPositionsToColliders();
      }
    }
    state.held = null;
    target = null;
  }
  function grab(id) {
    if (!items[id]) return false;
    release();
    state.held = id;
    target = v().copy(pos(items[id]));
    origin=target.clone();setting=state.power;
    return true;
  }
  function move(p) {
    if (!target || ![p?.x,p?.y,p?.z].every(Number.isFinite)) return;
    target.set(clamp(p.x,bounds.xMin+.06,bounds.xMax-.06),clamp(p.y,floorY,1.4),
      clamp(p.z,bounds.zMin+.05,bounds.zMax-.05));
    if(q==='insulation'&&target.y<.42) {
      // Keep the outer diameter on the visible tray when lowering an
      // accessory. A lifted band can still move right across the edge.
      const radius=state.held==='Wrap'?.279:.251;
      target.x=clamp(target.x,bounds.xMin+radius,bounds.xMax-radius);
      target.z=clamp(target.z,bounds.zMin+radius,bounds.zMax-radius);
    }
    if(options.directGrip)sweepGrip(physics,items[state.held].body,target);
  }
  function adjustPower(delta) {
    if(!['Clamp','Heater'].includes(state.held)||!Number.isFinite(delta))return false;
    state.power=clamp(state.power+delta,0,1);
    if(state.power>.9999)state.power=1;
    if(state.power<.0001)state.power=0;
    return true;
  }
  function reset(saved) {
    release();
    state.saved = s.record(q,saved);
    state.power=1;
    for (const part of Object.values(items)) {
      part.body.setTranslation(part.home,true);
      part.body.setLinvel(v(),true);
    }
    physics.world.propagateModifiedBodyPositionsToColliders();
    warn('');
    experiment.reset();
    publish();
  }
  function step(dt=STEP) {
    // The bench invokes its callback before each Rapier step. Sample the
    // completed contact manifold once per tick, including the final substep.
    let pending=0;
    physics.stepFixed(dt,seconds=>{
      if (pending) experiment.advance(pending);
      if (target) physics.pullBodyToward(items[state.held].body,target,{maxSpeed:2});
      pending=seconds;
    });
    if (pending) experiment.advance(pending);
    publish();
    return state;
  }
  reset(options.initialValue);
  return {items,physics,state,grab,move,release,step,reset,adjustPower,...experiment.controls,
    toggleLamp:experiment.controls?.toggleLamp && (()=>{experiment.controls.toggleLamp();publish();}),
    dispose:physics.dispose};
}

function thermometer({physics,item,state,observe,warn}) {
  const xs = [-.94,0,.94];
  const vessels = xs.map(x=>physics.addHollowVessel(x,.08,z,.24,.40,.018,16));
  const thermo = item('Thermo',0,.085,.50,box(.054,.26,.017).setTranslation(0,.265,0));
  const dwell = xs.map(()=>createDwellTracker(.25));
  return {
    controls:{vessels},
    reset() { state.temperature=22;state.wet=0;state.bottom=state.inWater=false;dwell.forEach(d=>d.reset()); },
    advance(dt) {
      const p = pos(thermo);
      const bulbY = p.y+.036;
      const i = xs.findIndex(x=>Math.hypot(p.x-.02-x,p.z+.025-z)<.222);
      state.wet=i>=0?s.immersion(bulbY):0;
      state.inWater=state.wet===1;
      state.bottom = state.inWater && (bulbY<.135 || physics.hasContact(thermo.collider,vessels[i].floor));
      const partial=state.wet>0&&!state.inWater;
      warn(state.bottom?'구부가 바닥에 닿았어요! 조금 들어 올려 측정하세요':
        partial?'빨간 구부가 아직 물 위에 보여요. 조금만 더 내려요.':'');
      const medium=i<0?22:s.baths[i];
      state.temperature=s.sensorStep(state.temperature,medium,state.wet,state.bottom,dt);
      dwell.forEach((d,j)=>{
        if (d.update(state.inWater && !state.bottom && j===i && Math.abs(state.temperature-medium)<.05,dt).settled)
          observe(j,temp(state.temperature));
      });
      state.reading='온도계 '+temp(state.temperature)+' · '+(state.bottom?'바닥에 닿음':
        partial?'구부 '+Math.max(1,Math.min(99,Math.round(state.wet*100)))+'% 잠김':
        !state.inWater?'구부를 물속에 담그세요':Math.abs(state.temperature-medium)<.05?'눈금이 멈췄어요':'눈금이 변하고 있어요');
    },
  };
}

function contact({physics,item,state,observe}) {
  // Leave room for the solver's resting gap inside the visible side walls.
  const tank = ()=>box(.239,.20,.229).setTranslation(0,.20,0);
  const hot=item('Hot',-.65,.08,z,tank()), cold=item('Other',.65,.08,z,tank());
  item('Spacer',0,.28,.44,box(.03,.20,.25));
  return {
    reset() {
      state.pair=[60,15];
      state.contactSeconds=state.heatJ=state.area=0;state.touching=false;
      observe(0,state.pair.map(temp).join(' / '));
    },
    advance(dt) {
      const a=pos(hot),b=pos(cold);
      state.area=physics.hasContact(hot.collider,cold.collider)?s.commonFace(a,b):0;
      state.touching=state.area>0;
      if (state.touching) {
        const initial=state.pair[0];
        state.pair=s.contact(...state.pair,dt,state.area);
        state.heatJ+=(initial-state.pair[0])*s.heatCapacity;
        state.contactSeconds+=dt;
      }
      state.pair=state.pair.map(t=>s.equilibrate(t,22,.0008,dt));
      state.reading=state.pair.map(temp).join(' / ')+' · '+(state.touching?'접촉':'분리')+
        ' · 총 접촉 '+state.contactSeconds.toFixed(2)+'초';
      state.heatReading='전달한 열 '+(state.heatJ/1000).toFixed(2)+' kJ · 맞닿은 면적 '+
        (state.area*s.fullFace).toFixed(1)+' cm²';
      if (state.touching && state.pair[1]>20) observe(1,state.reading);
      if (state.touching && state.pair[1]>20 && Math.abs(state.pair[0]-state.pair[1])<1.5) observe(2,state.reading);
    },
  };
}

function conduction({physics,item,state,warn}) {
  const rows=[-.42,.07];
  const rods=rows.map(depth=>physics.addStaticBox(0,.27,depth,1.05,.0375,.06));
  const clampTool=item('Clamp',-.64,.11,.52,box(.13,.045,.0475).setTranslation(-.08,.05,0));
  const probe=item('Probe',0,.14,.48,box(.055,.0425,.09));
  for (const side of [-1,1]) physics.world.createCollider(
    box(.075,.024,.0175).setTranslation(.06,.05,side*.07),clampTool.body);
  const tip=physics.world.createCollider(box(.012,.015,.045).setTranslation(0,-.030,-.12),probe.body);
  const beads=[];
  for (const [row,depth] of rows.entries()) for (const cell of [2,5,8,11,14]) {
    beads.push({row,cell,home:v(-.98+.14*cell,.284,depth+.066),drop:null});
  }
  function sample(tool,colliders) {
    const p=pos(tool);
    const row=rods.findIndex(rod=>colliders.some(c=>touches(c,rod)));
    if (row<0) return null;
    return {row,cell:clamp(Math.round((p.x+.98)/.14),0,14)};
  }
  const clampColliders=Array.from({length:clampTool.body.numColliders()},(_,i)=>clampTool.body.collider(i));
  let runs, reading;
  function saveReading() {
    if (!reading) return warn('탐침 끝을 막대에 대고 기록하세요.');
    state.saved=s.record('conduction',{...state.saved,samples:[...state.saved.samples,reading]});
    warn(state.saved.ready?'같은 칸에서 같은 시간 동안 가열한 두 온도를 비교해 보세요.':
      '관찰을 기록했어요. 비교하려면 두 막대에서 칸 번호를 맞추세요. 다시 할 때는 기록을 두고 막대를 식히세요.');
  }
  return {
    controls:{rods,beads,saveReading},
    reset() {
      state.profiles=rows.map(()=>Array(15).fill(22));
      runs=[null,null];
      state.source=state.probe=reading=null;
      for (const b of beads) {
        if (b.drop) physics.world.removeRigidBody(b.drop.body);
        b.drop=null;
      }
    },
    advance(dt) {
      const source=state.power>0?sample(clampTool,clampColliders):null;
      const input=22+58*state.power;
      state.clampTemp=input;
      if (source) {
        const {row,cell}=source;
        if (row!==state.source?.row || cell!==state.source.cell || runs[row]?.input!==input)
          runs[row]={cell,ticks:0,input,fresh:!runs[row] && state.profiles[row].every(t=>t===22),recorded:false};
        runs[row].ticks++;
      }
      state.source=source;
      state.heatedSeconds=runs.map(run=>run?run.ticks*STEP:0);
      // STEP * 18 = 0.30, below the explicit diffusion stability limit of 0.5.
      state.profiles=state.profiles.map((cells,r)=>s.nextRod(cells,r===0,source?.row===r?source.cell:null,input,dt));
      for (const b of beads) {
        if (b.drop || state.profiles[b.row][b.cell]<46) continue;
        b.drop=physics.addDynamicBody({...b.home,shape:RAPIER.ColliderDesc.ball(.014),mass:.002,restitution:.06});
        b.drop.body.setLinvel(v(0,0,.09),true);
      }
      state.probe=sample(probe,[tip]);
      state.probeTemperature=null;
      reading=null;
      const name=row=>row===0?'구리':'나무';
      state.reading=source?name(source.row)+' 집게 '+(source.cell+1)+'번 · 연속 '+
        state.heatedSeconds[source.row].toFixed(2)+'초':'집게 분리';
      state.reading+=' · '+temp(input);
      state.probeReading='탐침 끝을 막대에 대세요';
      if (state.probe) {
        const {row,cell}=state.probe;
        const run=runs[row];
        state.probeTemperature=state.profiles[row][cell];
        state.probeReading=name(row)+' 탐침 '+(cell+1)+'번 · '+temp(state.probeTemperature);
        reading={row,probe:cell,source:run?.cell??null,seconds:state.heatedSeconds[row],
          heating:source?.row===row,fresh:!!run?.fresh,initial:run?.fresh?22:null,
          input:run?.input??null,temperature:state.probeTemperature};
        // Sample inside the fixed-step loop, even if a render spans tick 300.
        // Late observations retain their actual time and cannot qualify.
        if (run && !run.recorded && reading.seconds>=5) {
          saveReading();
          run.recorded=true;
        }
      }
    },
  };
}

function heatPaths({physics,item,state,observe,warn}) {
  const exposureSeconds=4, ambient=22;
  let trial;
  function condition(shade=coverage()) {
    if (shade<=.01) return 1;
    if (!state.glass && shade>=.99) return 2;
    return null;
  }
  function toggleLamp() {
    state.lampPowered=!state.lampPowered;
    const mode=condition();
    trial=state.lampPowered && mode!==null && state.absorberTemperature<=ambient+.1
      ? {mode,seconds:0,measured:false}:null;
  }
  physics.addHollowVessel(-.65,.20,z,.37,.48,.015,20);
  for (const x of [-.91,-.39]) physics.addStaticBox(x,.139,z,.0425,.061,.225);
  physics.addStaticBox(.65,.125,z,.30,.045,.24);
  for (const x of shieldRailXs) {
    physics.addStaticBox(x,shieldRailY,z,...shieldRailHalf);
    physics.addStaticBox(x,.26,z-.15,.015,.165,.013);
  }
  const heater=item('Heater',-.72,.08,.49,RAPIER.ColliderDesc.cylinder(.032,.110).setTranslation(0,.032,0));
  physics.world.createCollider(RAPIER.ColliderDesc.cylinder(.024,.085).setTranslation(0,.072,0),heater.body);
  const shield=item('Shield',.64,.09,.50,box(.28,.024,.19).setTranslation(0,.025,0));
  physics.world.createCollider(box(.075,.0185,.04).setTranslation(.32,.025,0),shield.body);
  const tracers=Array.from({length:24},(_,i)=>({
    azimuth:i*Math.PI*(3-Math.sqrt(5)),radius:0,height:0,position:v(),warmth:0,
  }));
  // Intersect the lamp-to-absorber ray bundle with the shield plane. Its
  // rectangular cross-section gives the continuous shaded area fraction.
  function coverage() {
    const p=pos(shield), fraction=(.80-p.y-.025)/(.80-.125);
    if (fraction<=0 || fraction>=1) return 0;
    const hx=.30*fraction, hz=.24*fraction;
    const width=Math.max(0,Math.min(.65+hx,p.x+.28)-Math.max(.65-hx,p.x-.28));
    const depth=Math.max(0,Math.min(z+hz,p.z+.19)-Math.max(z-hz,p.z-.19));
    return clamp(width*depth/(4*hx*hz),0,1);
  }
  return {
    controls:{tracers,toggleLamp,toggleShieldType() {state.glass=!state.glass;}},
    reset() {
      Object.assign(state,{glass:false,lampPowered:false,absorberTemperature:ambient,convectionSpeed:0,gradient:0,
        lampReading:'열등 꺼짐'});
      trial=null;
      tracers.forEach((p,i)=>{
        p.radius=.5+.42*Math.cos(2*Math.PI*i/24);
        p.height=.5+.38*Math.sin(2*Math.PI*i/24);
      });
    },
    advance(dt) {
      const p=pos(heater);
      state.coupling=s.heaterInput(Math.hypot(p.x+.65,p.z-z),p.y,state.power);
      state.heating=state.coupling>0;
      state.gradient=s.equilibrate(state.gradient,18*state.coupling,1.4,dt);
      // Buoyant velocity scale proportional to the square root of ΔT.
      state.convectionSpeed=s.equilibrate(state.convectionSpeed,1.8*Math.sqrt(state.gradient/18),1.25,dt);
      for (const tracer of tracers) {
        // The stream function sin(πr)sin(πh) gives a rising central plume,
        // sinking outer wall and zero normal velocity at each water boundary.
        // Midpoint advection evaluates the local velocity for each tracer.
        const delta=.5*state.convectionSpeed*dt;
        const r=tracer.radius, h=tracer.height;
        const [dr,dh]=s.circulation(r,h);
        const [u,w]=s.circulation(r+.5*delta*dr,h+.5*delta*dh);
        tracer.radius=clamp(r+delta*u,0,1);
        tracer.height=clamp(h+delta*w,0,1);
        const radius=.30*Math.sqrt(tracer.radius);
        tracer.position.set(-.65+radius*Math.cos(tracer.azimuth),.22+.35*tracer.height,
          z+radius*Math.sin(tracer.azimuth));
        tracer.warmth=(1+Math.cos(Math.PI*tracer.radius))*state.gradient/36;
      }
      state.coverage=coverage();
      state.transmittance=state.glass?.80:.08;
      const effective=1-state.coverage*(1-state.transmittance);
      state.transmitted=effective;
      const target=ambient+(state.lampPowered?38*effective:0);
      const mode=condition(state.coverage);
      if (trial && trial.mode!==mode) trial=null;
      if (trial && !trial.measured) {
        const remaining=Math.max(0,exposureSeconds-trial.seconds);
        const elapsed=Math.min(remaining,dt);
        trial.seconds+=elapsed;
        state.absorberTemperature=s.equilibrate(state.absorberTemperature,target,.55,elapsed);
        if (trial.seconds>=exposureSeconds-1e-9) {
          trial.value=temp(state.absorberTemperature);
          observe(trial.mode,trial.value+' · 모형 4초');
          trial.measured=true;
        }
        state.absorberTemperature=s.equilibrate(state.absorberTemperature,target,.55,dt-elapsed);
      } else state.absorberTemperature=s.equilibrate(state.absorberTemperature,target,.55,dt);
      state.reading='검은 판 '+temp(state.absorberTemperature)+' · 차단 '+Math.round(100*(1-effective))+'%';
      state.lampReading=state.lampPowered
        ? '열등 켜짐'+(trial?.measured?' · 4초 때 '+trial.value:trial?' · 모형 '+(Math.floor(trial.seconds*10+1e-8)/10).toFixed(1)+'초':'')
        : '열등 꺼짐';
      state.heatReading='가열판 '+Math.round(state.power*100)+'% · 수온차 '+state.gradient.toFixed(1)+' °C';
      if (state.heating && state.convectionSpeed>.8) observe(0,'중심에서 상승 · 벽을 따라 하강');
      // The two radiative trials and the water circulation can be observed
      // in any order, including after a reload with cold instruments.
      const [,open,blocked]=state.saved.entries;
      if(open && blocked) {
        if(state.saved.ready) warn('대류와 복사 관찰 완료! 4초 때의 두 온도와 물의 움직임을 비교해 보세요.');
        else warn(state.heating && state.coupling>.4
          ? '복사 기록 완료! 대류가 생길 때까지 수조 속 입자를 살펴보세요.'
          : '복사 기록 완료! 대류를 관찰하려면 가열판을 수조 아래 가운데에 놓고 세기를 높이세요.');
      } else {
        const need=open?'불투명 가림판으로 완전히 가리고':blocked?'가림판을 빼고':'빛길을 열거나 불투명 판으로 가리고';
        if(!state.lampPowered) warn(state.absorberTemperature>ambient+.1
          ? '검은 판이 22 °C 부근까지 식으면 '+need+' 다시 켜세요.'
          : need+' 열등을 켜세요.');
        else if(!trial) warn('열등을 끄고 검은 판을 식힌 뒤 '+need+' 다시 켜세요.');
        else warn(trial.measured
          ? '4초 때 온도를 기록했어요. 열등을 끄고 검은 판을 식힌 뒤 '+need+' 다시 켜세요.'
          : '조건을 그대로 두고 모형에서 4초 동안 온도를 관찰하세요.');
      }
    },
  };
}

function insulation({physics,item,state,observe,warn}) {
  const vessels=[-.65,.65].map(x=>physics.addHollowVessel(x,.08,z,.24,.40,.018,16));
  // A flat bearing surface follows the rim and leaves the cup mouth open.
  const seat=physics.addStaticBox(.65+.224,.47,z,.010,.010,.042);
  physics.addStaticBox(0,.264,-.355,.2275,.185,.173);
  physics.addStaticBox(0,.258,-.153,.21,.136,.029);
  const lid=item('Lid',.59,.094,.45,box(.225,.014,.095));
  const lidFaces=[lid.collider];
  for (let i=1;i<4;i++) lidFaces.push(physics.world.createCollider(box(.225,.014,.095)
    .setRotation({x:0,y:Math.sin(i*Math.PI/8),z:0,w:Math.cos(i*Math.PI/8)}),lid.body));
  // A compound ring can pass around the glass wall and rest on the tray.
  // Leave room for pointer error beyond the cup corners (radius 0.245 m).
  const panelRadius=.265;
  function panel(i) {
    const a=i*Math.PI/8;
    return box(panelRadius*Math.tan(Math.PI/16),.14,.003)
      .setTranslation(panelRadius*Math.sin(a),.14,panelRadius*Math.cos(a))
      .setRotation({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
  }
  const wrap=item('Wrap',-.58,.083,.43,panel(0));
  for (let i=1;i<16;i++) physics.world.createCollider(panel(i),wrap.body);
  const supports=[vessels[0].walls,[seat,...vessels[1].walls]];
  let trialMode;
  function refillHotWater() {
    state.pair=[70,70];
    state.minutes=0;
    state.evaporationG=[0,0];
    state.water=[s.cupVolume,s.cupVolume];
    state.flow=null;
    trialMode=null;
  }
  return {
    controls:{vessels,seat,refillHotWater,pump(){
      // Supply and return use independent check valves at the cup bases.
      // The 5-minute clock starts only after both channels have primed.
      if(state.flow)state.flow.paused=!state.flow.paused;
      else {
        trialMode=undefined;
        state.minutes=0;
        state.flow={drain:state.water.some(n=>n>0),paused:false};
      }
    }},
    reset() {
      refillHotWater();
      state.water=[0,0];
      state.rotor=0;
      trialMode=undefined;
    },
    advance(dt) {
      const p=pos(wrap), cover=pos(lid);
      const pump=state.flow;
      if(pump&&!pump.paused){
        const gain=(pump.drain?-315:145)*dt;
        state.rotor=(state.rotor+gain*.067)%(Math.PI*2);
        state.water=state.water.map(n=>clamp(n+gain,0,s.cupVolume));
        if(pump.drain&&state.water.every(n=>n===0)){
          pump.drain=false;
          state.evaporationG=[0,0];
        }else if(!pump.drain&&state.water.every(n=>n===s.cupVolume))refillHotWater();
      }
      const minutes=trialMode===undefined||pump?0:dt/1.5;
      state.evaporationLoss=[];
      let misplaced=false;
      const modes=[-.65,.65].map((x,i)=>{
        const bandDistance=Math.hypot(p.x-x,p.z-z), lidDistance=Math.hypot(cover.x-x,cover.z-z);
        const wrapped=bandDistance<.028 && p.y<.14;
        const lidded=lidDistance<.028 && Math.abs(cover.y-.494)<.003 && lidFaces.some(collider=>
          supports[i].some(support=>physics.isSupportedOn({body:lid.body,collider},support)));
        if ((!lidded && lidDistance<.46 && Math.abs(cover.y-.494)<.04) ||
            (!wrapped && bandDistance<.24 && p.y<.51)) misplaced=true;
        const evaporation=lidded?0:.043;
        state.evaporationLoss[i]=trialMode===undefined?0:evaporation*(state.pair[i]-22);
        const rate=s.lossPerMinute(wrapped,lidded);
        const prev=state.pair[i];
        state.pair[i]=s.equilibrate(prev,22,rate,minutes);
        // Convert only the evaporation share of the heat loss to a mass.
        // The small change in the heat capacity itself is neglected.
        const lost=s.heatCapacity*(prev-state.pair[i])*evaporation/rate/s.latentEstimate;
        state.evaporationG[i]+=lost;
        state.water[i]=Math.max(0,state.water[i]-lost);
        return Number(wrapped)+2*Number(lidded);
      });
      state.cupModes=modes;
      const mode=modes[1];
      state.wrapped=!!(mode&1);
      state.lidded=!!(mode&2);
      state.heatReading='증발량 '+state.evaporationG.map(n=>n.toFixed(1)+' g').join(' / ');
      if(state.flow){
        const {paused,drain}=state.flow;
        state.reading=(paused?'펌프 일시정지':drain?'두 컵 비우는 중':'70 °C 물을 채우는 중')+
          ' · '+state.water.map(n=>Math.floor(n)+' mL').join(' / ');
        state.heatReading='';
        warn(paused?'펌프를 다시 누르면 이어서 작동해요.':'물을 채우는 동안 조건을 맞춰요. 펌프를 누르면 멈춰요.');
        return;
      }
      if (trialMode===null) trialMode=mode;
      if (trialMode!==undefined && (trialMode!==mode || modes[0] || misplaced)) trialMode=-1;
      warn(modes[0]?'기준 컵은 그대로 두세요. 오른쪽 컵에 끼운 뒤 물을 새로 채우세요.':
        misplaced?'띠나 뚜껑을 컵 가운데에 맞춰 끼우고 물을 새로 채우세요.':
        trialMode===undefined?'두 컵에 뜨거운 물을 새로 채워 비교를 시작하세요.':
        trialMode<0?'조건이 바뀌었어요. 두 컵에 물을 새로 채워 비교하세요.':'');
      state.minutes+=minutes;
      const minutesShown=Math.floor((state.minutes+1e-10)*10)/10;
      state.reading=trialMode===undefined?'급수 대기 · 빈 컵 · 펌프 단추를 눌러요':'모형 '+minutesShown.toFixed(1)+'분 · 기준 '+temp(state.pair[0])+' / 실험 '+temp(state.pair[1]);
      if (state.minutes>=5-1e-10 && trialMode===mode)
        observe(mode,s.lessons.insulation[2][mode]+' · '+state.reading);
    },
  };
}

async function mount(canvas,q,options={}) {
  const asset=q==='heat-paths'?'paths':q;
  const model=(await new GLTFLoader().loadAsync('/models/g5-heat-'+asset+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.55,0,-1.4),v(1.55,1.35,.88)),
    {direction:v(.21,5.2,6.5),minZoom:.139,maxPolar:1.565});
  const lab=await createHeatApparatus(q,{...options,directGrip:true});
  const {items,state}=lab, bag=createResourceBag();
  const targets=[], highlights={}, nodes=new Map();
  model.traverse(obj=>{
    nodes.set(obj.name,obj);
    if (obj.isMesh) {
      bag.track(obj.geometry);
      for (const material of [].concat(obj.material)) bag.track(material);
    }
  });
  const node=id=>nodes.get(id);
  bench.scene.add(model);
  if (q==='contact') {
    const spacer=mesh(new THREE.BoxGeometry(.06,.40,.50),0xede3ba);
    spacer.name='Spacer';
    nodes.set(spacer.name,spacer);
  }
  const readout=liveInstrument(canvas);
  const decorate=mountHeatKit({q,model,bench,node});
  model.traverse(obj=>{
    if(obj.name)nodes.set(obj.name,obj);
    if(obj.isMesh){
      bag.track(obj.geometry);
      for(const m of [].concat(obj.material))bag.track(m);
    }
  });
  if(q==='insulation')bench.preparePart(node('DoseButton'),'DoseButton',targets,highlights);
  for (const id of Object.keys(items)) {
    bench.preparePart(node(id),id,targets,highlights);
    // A hidden, obsolete GLB part must never consume a grab.
    for(let i=targets.length-1;i>=0;i--)if(!targets[i].visible)targets.splice(i,1);
    if(['Thermo','Probe','Heater','Spacer'].includes(id)){
      const grip=new THREE.Group();node(id).add(grip);
      const [w,h,d,y]=({Thermo:[.163,.505,.075,.265],Heater:[.18,.128,.18,.06],
        Probe:[.16,.119,.173,0],Spacer:[.10,.392,.468,0]})[id];
      grip.position.y=y;
      bench.addGrabHitbox(grip,w,h,d,id,targets);
    }
  }
  for (const materials of Object.values(highlights)) materials.forEach(m=>bag.track(m));
  function mesh(geometry,color,params) {
    const m=new THREE.Mesh(bag.track(geometry),bag.track(new THREE.MeshStandardMaterial({color,...params})));
    bench.scene.add(m);
    return m;
  }
  const sphere=bag.track(new THREE.SphereGeometry(1,12,8));
  const wax=lab.beads?.map(()=>mesh(sphere,0xffd447));
  const tracers=lab.tracers?.map((_,i)=>{
    const particle=mesh(sphere,0x439bd4);
    particle.name='WaterTracer'+i;
    return particle;
  });
  const steam=q==='insulation'?Array.from({length:20},()=>
    mesh(sphere,0xe6f4fa,{transparent:true,depthWrite:false})):null;

  const shieldPlate=q==='heat-paths'?node('Detail15'):null;
  let lampButton;
  if (q==='heat-paths') {
    for (const x of shieldRailXs) {
      const rail=mesh(new THREE.BoxGeometry(...shieldRailHalf.map(n=>2*n)),0x637782);
      rail.position.set(x,shieldRailY,z);
      mesh(new THREE.BoxGeometry(.03,.33,.026),0x637782).position.set(x,.26,z-.15);
    }
    const base=mesh(new THREE.BoxGeometry(.26,.04,.20),0x303b46);
    base.position.set(1.25,.10,.31);
    lampButton=mesh(new THREE.BoxGeometry(.18,.056,.135),0x874433);
    lampButton.position.set(1.25,.147,.31);
    lampButton.name=lampButton.userData.part='LampSwitch';
    targets.push(lampButton);
    bench.createPlaque('열등 스위치','#245363',1.22,.082,.46,.31,.087,-1);
  }
  const cool=new THREE.Color(0x439bd4), warm=new THREE.Color(0xf45731);
  const gauges=q==='thermometer'?['Thermo']:q==='contact'?['Gauge0','Gauge1']:[];
  const labels={
    thermometer:[['찬물',-.94],['미지근한 물',0],['따뜻한 물',.94]],
    contact:[['따뜻한 물',-.65],['찬물',.65]],
    conduction:[['구리 · 뒤쪽',-.65],['나무 · 앞쪽',.65]],
    'heat-paths':[['대류 수조',-.65],['복사 흡수판',.65]],
    insulation:[['기준 컵',-.65],['실험 컵',.65]],
  };
  for (const [label,x] of labels[q]) bench.createPlaque(label,'#245363',x,.10,.24,.56,.093,-1);
  const board=bench.createWallBoard(0,1.1,-1.3,2.76,.58);
  const plane=new THREE.Plane(), hit=v(), up=v(0,1,0);
  let carryHeight=.58,drag,previous,view=0;
  function nearReading(){
    const index=(view-1)%3;
    if(q==='conduction'){
      if(index===0)return state.reading;
      if(index===1)return state.probeReading;
      if(index===2&&state.saved.ready)return '같은 칸 · 5초 비교 완료';
      return state.probe?state.probeReading:state.reading;
    }
    if(q==='heat-paths'){
      if(index===0)return state.heatReading;
      if(index===1)return state.reading;
      if(index===2)return (state.glass?'유리판':'불투명 판')+' · 빛길 '+Math.round((state.coverage??0)*100)+
        '% 가림 · 에너지 '+Math.round(100*(1-(state.transmitted??1)))+'% 차단';
      return state.lampPowered||!state.heating?state.reading:state.heatReading;
    }
    if(q==='contact'&&index>=0){
      if(index===2)return state.touching?state.heatReading:'두 통 분리 · 접촉면 없음';
      return (index===0?'따뜻한 물통 ':'찬 물통 ')+temp(state.pair[index])+' · '+(state.touching?'접촉':'분리');
    }
    if(q==='insulation'&&index>0){
      const i=state.cupModes?.findIndex(mode=>mode&(index===1?1:2))??-1;
      const status=i===-1?'분리':(i?'실험 컵':'기준 컵')+(state.water[i]&&!state.flow?' · '+temp(state.pair[i]):'');
      return (index===1?'단열 띠':'뚜껑')+' · '+status;
    }
    return state.reading;
  }
  const powerPart=()=>state.held==='Clamp'||state.held==='Heater';
  function adjust(dx,dy){
    if(!drag?.goal)return;
    if(powerPart()&&Math.abs(dx)>Math.abs(dy))lab.adjustPower(dx*.01);
    else {
      drag.goal.y=clamp(drag.goal.y-dy/150,floorY,1.2);
      lab.move(drag.goal);
    }
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,onItemAdjust:adjust,
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point,hit},_ray,event) {
      const insert=hit.object.name==='InsertKnob'||hit.object.parent?.name==='ScreenInsert';
      if (part==='LampSwitch'||part==='DoseButton'||insert) {
        drag={action:insert?'insert':part,switchStart:{x:event.clientX,y:event.clientY}};
        return;
      }
      lab.grab(part);bench.setHighlights(highlights,part);
      const goal=v().copy(pos(items[part]));
      plane.setFromNormalAndCoplanarPoint(up,point);
      drag={goal,offset:goal.clone().sub(point)};
      goal.y=carryHeight;
      lab.move(goal);
    },
    onItemMove(ray,event,dx,dy) {
      if (drag?.switchStart) {
        const start=drag.switchStart;
        drag.switchMoved ||= Math.hypot(event.clientX-start.x,event.clientY-start.y)>8;
        return;
      }
      if(event.altKey||event.shiftKey){
        adjust(event.shiftKey?dx:0,event.altKey?dy:0);
        return;
      }
      if (!drag || !ray.ray.intersectPlane(plane,hit)) return;
      hit.add(drag.offset);
      drag.goal.x=hit.x;
      drag.goal.z=hit.z;
      lab.move(drag.goal);
    },
    onTilt(direction,event) {
      if(!drag?.goal)return;
      const sign=event.type==='wheel'?-direction:direction;
      if(event.type!=='wheel'&&event.shiftKey&&powerPart())lab.adjustPower(sign*.10);
      else adjust(0,-sign*6);
    },
    onItemUp(cancelled,event) {
      const start=drag?.switchStart;
      if (start && !drag.switchMoved && !cancelled && event &&
          Math.hypot(event.clientX-start.x,event.clientY-start.y)<=8) {
        if(drag.action==='insert')lab.toggleShieldType();
        else if(drag.action==='DoseButton')lab.pump();
        else lab.toggleLamp();
      }
      lab.release(cancelled); drag=null; bench.showHand(null);bench.setHighlights(highlights,null);
    },
  });
  function render(now) {
    lab.step(Math.min(.1,(now-(previous??now))/1000));
    previous=now;
    for (const [id,part] of Object.entries(items)) syncMeshFromBody(node(id),part.body);
    gauges.forEach((id,i)=>{
      const column=node(id+'Column'), height=.006*(state.pair?.[i]??state.temperature);
      column.scale.y=height;
      column.position.y=.052+height/2;
    });
    decorate(state);
    wax?.forEach((m,i)=>{
      const bead=lab.beads[i];
      m.scale.setScalar(.014);
      if (bead.drop) syncMeshFromBody(m,bead.drop.body);
      else m.position.copy(bead.home);
    });
    tracers?.forEach((m,i)=>{
      const tracer=lab.tracers[i];
      m.position.copy(tracer.position);
      m.material.color.copy(cool).lerp(warm,tracer.warmth);
      m.scale.setScalar(.015);
    });
    if (lampButton) {
      lampButton.position.y=state.lampPowered?.129:.147;
      lampButton.material.color.set(state.lampPowered?0xe7773e:0x874433);
    }
    if (shieldPlate) {
      const mat=shieldPlate.material;
      mat.color.set(state.glass?0xadddec:0xaaaaa4);
      mat.transparent=state.glass;
      mat.depthWrite=!state.glass;
      mat.opacity=state.glass?.32:1;
    }
    steam?.forEach((m,i)=>{
      const cup=i%2, loss=state.evaporationLoss?.[cup]??0;
      const f=(now*.00065+i*.371)%1;
      m.visible=loss>.015;
      m.material.opacity=.24*Math.min(1,loss)*Math.sin(Math.PI*f);
      m.position.set((cup?.65:-.65)+.096*Math.sin(2*i+f),.47+.31*f,z+.07*Math.cos(i+f));
      m.scale.set(.019+.016*f,.036+.045*f,.022);
    });
    if (state.held) {
      const p=pos(items[state.held]);
      bench.showHand({x:p.x+.05,y:p.y+.08,z:p.z+.05,pose:'grab'});
    }
    const lines=[state.reading,state.lampReading||state.probeReading].filter(Boolean);
    const details=[...lines,state.heatReading].filter(Boolean);
    const power=powerPart()?' · '+(state.held==='Clamp'?'집게 '+temp(22+58*state.power):'가열 '+Math.round(state.power*100)+'%'):'';
    const handle=drag?.goal?'손 높이 '+Math.round((drag.goal.y-floorY)/(1.2-floorY)*100)+'%'+power:'';
    const follow=nearReading();
    readout(handle?(power?handle:handle+' · '+(follow??'')):follow??s.lessons[q][0]);
    options.onLiveReading?.((q==='insulation'?'':'모형 · ')+details.join(' · '));
    if(state.heatReading&&lines.length<2)lines.push(state.heatReading);
    lines.push(q==='conduction'?(state.saved.ready?'비교 완료':'같은 칸 · 연속 5초에 비교'):
      '관찰 기록 '+state.saved.entries.filter(Boolean).length+' / '+state.saved.entries.length);
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,s.lessons[q][0],lines));
    bench.renderer.render(bench.scene,bench.camera);

  }
  function focus(id,y=0,dist=.28,polar=1.39,az=.02){
    const p=node(id).getWorldPosition(v());
    return [az,dist,polar,p.x,p.y+y,p.z];
  }
  function closeView(){
    const views={
      thermometer:()=>[focus('Thermo',.052+.006*state.temperature,.155,1.56,0),focus('Thermo',.097,.24,1.46),focus('Thermo',.265,.356,1.52)],
      contact:()=>[focus('Gauge0',.29,.255,1.52),focus('Gauge1',.29,.255,1.52),focus('Spacer',0,.42,.91,.86)],
      conduction:()=>[focus('Clamp',.048,.219,.68,.22),focus('Probe',.027,.164,.54),[.36,.67,1.18,0,.25,-.18]],
      'heat-paths':()=>[focus('Tank',.264,.508,1.24),focus('Absorber',.099,.412,1.26),focus('Shield',.035,.341,.93,.31)],
      insulation:()=>[focus('Pump',.215,.319,1.32),focus('Wrap',.132,.372,1.04),focus('Lid',.015,.333,.62)]
    }[q]();
    const [azimuth,distanceRatio,polar,x,y,z]=views[view++%views.length];
    bench.cameraRig.setView({azimuth,distanceRatio,polar,targetWorld:{x,y,z}});
  }
  return experimentLoop(bench,render,()=>drag || moving(lab.physics.world) || state.touching || state.inWater ||
    (q==='thermometer' && Math.abs(state.temperature-22)>.008) ||
    state.source || state.probe || state.heating || state.lampPowered ||
    state.absorberTemperature>22.04 || state.convectionSpeed>.001 || (state.flow&&!state.flow.paused) ||
    (state.minutes>0&&state.pair.some(t=>t>22.04)) ||
    state.profiles?.some(row=>row.some(t=>t>22.05)),
    ()=>{previous=undefined;},{
    eyeLevel() {view=0;bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});},
    closeView,adjust,
    resetCamera(){view=0;bench.cameraRig.reset();},
    resetApparatus() {unbind.cancel();view=0;lab.reset(); bench.cameraRig.reset(); drag=null; bench.showHand(null); bench.setHighlights(highlights,null);},
    restartRods() {unbind.cancel();view=0;lab.reset(state.saved);bench.cameraRig.reset(); drag=null; bench.showHand(null); bench.setHighlights(highlights,null);},
    saveReading:lab.saveReading,
    setCarryHeight(height) {
      carryHeight=height;
      if (drag?.goal) {drag.goal.y=height; lab.move(drag.goal);}
    },
    toggleShieldType:lab.toggleShieldType,toggleLamp:lab.toggleLamp,refillHotWater:lab.pump,
    dispose() { unbind(); lab.dispose(); bag.dispose(); bench.dispose();},
  });
}

export const mountG5HeatThermometer3D=(canvas,options)=>mount(canvas,'thermometer',options);
export const mountG5HeatContact3D=(canvas,options)=>mount(canvas,'contact',options);
export const mountG5HeatConduction3D=(canvas,options)=>mount(canvas,'conduction',options);
export const mountG5HeatPaths3D=(canvas,options)=>mount(canvas,'heat-paths',options);
export const mountG5HeatInsulation3D=(canvas,options)=>mount(canvas,'insulation',options);
