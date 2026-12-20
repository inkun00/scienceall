import { exhibitMesh } from './toolModel.js';
import { captureGrip } from './surfaceGrip.js';
import { solutionLevel, drainExcess } from '../physics/g5SolutionVolume.js';
import { liveInstrument } from './benchTools.js';
import { mountSolutionKit } from './g5SolutionKit.js';
import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip, rememberPose } from './gripSweep.js';
import { waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mountHeaterPhysics, turnDial, dialPlane, dialTemperature, dialGrip, mountDialDisplay } from './g5SolutionHeater.js';
import * as s from '../physics/g5Term1BUnit3d.js';
import { beadDensity, beadHeight, beadAtRest, initialWater,
  brineReading, validBrineBaseline, validDilution } from '../physics/g5BrineEvidence.js';
import { stirSample, sameStirSample, validScaleReading, soluteSampleStatus, validSoluteReading } from '../physics/g5StirEvidence.js';
import { solutionsVersion, plateTransfer, airLoss, validTemperature,
  temperatureDifference, validFloat } from '../physics/g5SolutionsEvidence.js';
import { createMatterWorkshop } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, createDwellTracker, bindSafePointerController,
  syncMeshFromBody, createResourceBag, STEP } from './labPhysicsBench3d.js';

const floorY = .078, floatRadius=.047;
const bounds = {xMin:-1.46,xMax:1.46,zMin:-.73,zMax:.73};
const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const up = v(0,1,0), rad = Math.PI/180;
const cup = id => id==='Salt' || id==='Sugar';
const kinds = ['salt','sugar'];
const inventory = water => ({water,salt:0,sugar:0,dissolved:{salt:0,sugar:0},stirred:0,mixed:{salt:0,sugar:0}});
const remaining = (b,k) => b[k]-b.dissolved[k];
const residue = b => remaining(b,'salt')+remaining(b,'sugar');
const validPoint = p => p && [p.x,p.y,p.z].every(Number.isFinite);
const warning = '비커가 넘쳤어요. 시료를 새로 준비하세요.';
const sourceCapacity=160, barrelCapacity=40;
// Snap the endpoints to absorb Rapier's single-precision position error.
const chamberVolume=x=>x<=.7801?0:x>=1.1999?barrelCapacity:(x-.78)*barrelCapacity/.42;

export async function createSolutionsApparatus(q,options={}) {
  const paired=q==='solute-type' || q==='compare';
  const platform=q==='temperature' || q==='dissolve';
  const physics=await createPhysicsBenchWorld({gravity:-9.81,floorY,bounds});
  const {world}=physics, items={}, vessels=[];
  const centers=paired?[-.65,.65]:[0];
  const scaleDwell=createDwellTracker(), floatDwells=centers.map(()=>createDwellTracker(.45));
  const temperatureDwell=createDwellTracker(.5);
  let support,state,target,lastVolume,lastPublished,publishTime,serial;
  function body(id,home,shape,params={}) {
    const item=physics.addDynamicBody({x:home.x,y:home.y,z:home.z,shape,mass:.12,...params});
    items[id]={...item,home,tilt:0};
    return items[id];
  }
  const cylinder=(h,r)=>RAPIER.ColliderDesc.cylinder(h/2,r);
  if (q==='temperature') {
    const heater=mountHeaterPhysics(world);
    support=heater.support;
    items.Heat=heater.knob;
  } else if (platform) {
    physics.addStaticBox(0,.138,-.17,.45,.06,.425);
    support=physics.addStaticBox(0,.193,-.2,.32,.01,.32);
  }
  centers.forEach((x,i)=>{
    const home=v(x,platform ? .203 : .085,-.2);
    if (q==='concentration') {
      vessels.push({...physics.addHollowVessel(x,home.y,home.z,.285,.51,.02,20),home});
      return;
    }
    // The paired beakers have a thin silicone base, and can trade places.
    const h=platform?.02:.027;
    const item=body('Beaker'+i,home,cylinder(h,.285).setTranslation(0,.02-h/2,0),
      {mass:paired?.95:.45,lockRotations:true,linearDamping:paired?11:1.6});
    const walls=[];
    for (let j=0;j<20;j++) {
      const a=j*Math.PI/10;
      walls.push(world.createCollider(RAPIER.ColliderDesc.cuboid(.285*Math.tan(Math.PI/20),.245,.01)
        .setTranslation(.275*Math.sin(a),.265,.275*Math.cos(a))
        .setRotation({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)}).setMass(.006),item.body));
    }
    vessels.push({home,body:item.body,floor:item.collider,walls});
  });
  if (q!=='compare') {
    for (const id of paired?['Salt','Sugar']:[q==='concentration'?'Salt':'Sugar']) {
      body(id,v(paired?(id==='Salt'?-.90:.90):-.94,.08,.43),cylinder(.21,.154).setTranslation(0,.105,0));
    }
  }
  if (q==='dissolve' || q==='solute-type') {
    const a=Math.atan2(.41,.05);
    body('Rod',v(paired?0:.90,.10,.48),cylinder(.413,.022).setTranslation(0,.025,-.015)
      .setRotation({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)}),{mass:.04});
  }
  if (q==='compare') body('Float',v(0,.30,.43),cylinder(s.floatHeight,floatRadius),{mass:Math.PI*floatRadius**2*s.floatHeight*s.floatDensity,lockRotations:false});
  if (q==='concentration') {
    world.createCollider(cylinder(.51,.279).setTranslation(-.95,.34,-.395));
    // The fixed barrel ends at .708, clear of the thumb at full stroke.
    physics.addStaticBox(.457,.09,.27,.24,.012,.0825);
    world.createCollider(cylinder(.48,.083).setTranslation(.468,.20,.27)
      .setRotation({x:0,y:0,z:-Math.SQRT1_2,w:Math.SQRT1_2}));
    body('Bead',v(-.08,.36,-.2),cylinder(beadHeight,.034),
      {mass:Math.PI*.034**2*beadHeight*beadDensity,linearDamping:0,lockRotations:true});
    body('Piston',v(1.20,.20,.27),RAPIER.ColliderDesc.cuboid(.025,.108,.108),{lockRotations:true});
  }
  if (items.Piston) items.Piston.body.setEnabledTranslations(true,false,false,true);
  const base=i=>vessels[i].body?.translation()??vessels[i].home;
  const inside=(p,margin=0)=>vessels.findIndex((_,i)=>Math.hypot(p.x-base(i).x,p.z-base(i).z)<.265-margin);
  const level=i=>base(i).y+(q==='compare'?.405:solutionLevel(q,state.beakers[i],state.waterTemp));
  const fullCup=q==='temperature'?68:q==='solute-type'?50:q==='dissolve'?24:60;
  const pouring=()=>state.particles.length>0 || (cup(state.held) && state.cups[state.held]>0 &&
    Math.abs(items[state.held].tilt)>38*rad);
  function complete(){
    if(state.overflow+state.overflowSalt+state.overflowSugar>0){
      state.saved.comparisonStatus='overflow';
      state.saved.observations.fill(null);state.saved.entries.fill('');
      return false;
    }
    return state.saved.comparisonStatus==='ready' && state.saved.entries.every(Boolean);
  }

  function checkFill(i){
    const out=drainExcess(q,state.beakers[i],state.waterTemp);
    if(!out)return;
    state.overflow+=out.water;state.overflowSalt+=out.salt;state.overflowSugar+=out.sugar;
    state.runoff[i]+=out.water+out.salt+out.sugar;
    state.runoffTime[i]=.27;
  }

  function updateTemperature(dt) {
    const b=state.beakers[0], {observations,entries}=state.saved;
    const sample={water:b.water,sugar:b.sugar,temp:state.waterTemp,dissolved:b.dissolved.sugar};
    const i=Number(sample.temp>50);
    const target=i?80:20;
    state.saved.plateContact=state.onHotplate;
    const settledPlate=state.onHotplate && Math.abs(state.setpoint-target)<.01 &&
      Math.abs(state.hotplateTemp-target)<.03;
    const steady=dt>0 && !pouring() && state.held!=='Beaker0' &&
      (settledPlate || (!i && !state.onHotplate)) && validTemperature(sample,b,i);
    if (temperatureDwell.update(steady,dt).settled) observations[i]=sample;
    observations.forEach((o,j)=>{
      if (!validTemperature(o,b,j)) {observations[j]=null;entries[j]='';return;}
      entries[j]=o.temp.toFixed(1)+' °C · 남은 설탕 '+(o.sugar-o.dissolved).toFixed(1)+' g';
    });
    state.saved.comparisonStatus=pouring()?'pouring':temperatureDifference(observations)?'ready':
      b.sugar<s.capacity('sugar',b.water,20)+1 || observations.every(Boolean)?'dose':
      observations[0]?'heat':observations[1]?'cool':'settling';
  }

  function updateFloatRecords() {
    const {observations,entries}=state.saved;
    observations.forEach((o,i)=>{
      if (!validFloat(o,state.beakers[i],i)) {observations[i]=null;entries[i]='';return;}
      entries[i]=(o.depth*100).toFixed(1)+' cm 잠김';
    });
    state.saved.comparisonStatus=observations.every(Boolean)?'ready':'float';
  }

  // A new packet invalidates stirring in just the vessel it entered.
  function checkStirSample(b) {
    if (sameStirSample(b,b.stirSample)) return;
    b.stirSample=stirSample(b);
    b.stirred=b.mixed.salt=b.mixed.sugar=0;
  }

  // Count horizontal tip travel only while the hand moves the rod in the water.
  // The tip lags the pointer, so let it catch up to each requested stroke. A
  // straight dip or a dropped rod has no stroke, even if collisions deflect it.
  let stroke=null;
  function rodMotion(dt) {
    const rod=items.Rod.body, tip=v(0,0,-.21).applyQuaternion(rod.rotation()).add(rod.translation());
    const i=inside(tip,.02), prev=stroke;
    stroke=null;
    if (state.held!=='Rod' || i<0 || inside(target)!==i || tip.y>=level(i) || tip.y<=base(i).y) return;
    const b=state.beakers[i];
    stroke={b,tip,target,pending:0,speed:0};
    if (prev?.b!==b) return;
    const requested=prev.pending+Math.hypot(target.x-prev.target.x,target.z-prev.target.z);
    const distance=Math.min(requested,Math.hypot(tip.x-prev.tip.x,tip.z-prev.tip.z));
    stroke.pending=requested-distance;
    stroke.speed=distance/dt;
  }

  function updateDissolve() {
    const b=state.beakers[0], {entries,observations:readings}=state.saved;
    for (let i=0;i<3;i++) {
      if (!validScaleReading(b,readings[i],i)) readings[i]=null;
    }
    if (!readings[1]) readings[2]=null;
    const pending=pouring();
    if (!pending && state.onScale && b.salt===0) {
      const i=b.sugar===0?0:!readings[1]?1:2;
      if (!readings[i] && (i!==1 || b.stirred===0)) {
        const reading={water:b.water,sugar:b.sugar,mass:state.scaleGrams,residue:remaining(b,'sugar')};
        if (validScaleReading(b,reading,i)) readings[i]=reading;
      }
    }
    entries[0]=readings[0]?'물 '+readings[0].mass+' g':'';
    entries[1]=readings[1]?readings[1].mass.toFixed(1)+' g':'';
    entries[2]=readings[2]?readings[2].mass.toFixed(1)+' g · 알갱이 없음':'';
    let status;
    if (pending) status='pouring';
    else if (b.salt>0) status='mixed';
    else if (state.scaleBlocked) status='obstructed';
    else if (!readings[0]) status=b.sugar>0?'baseline':'scale';
    else if (b.sugar<10) status='dose';
    else if (readings[2]) status='ready';
    else if (!state.onScale) status='scale';
    else status=readings[1]?'stir':'before';
    state.saved.comparisonStatus=status;
  }

  function updateSoluteComparison() {
    const {entries,observations}=state.saved;
    let status=soluteSampleStatus(state.beakers);
    if (status==='ready' && pouring()) status='pouring';
    kinds.forEach((k,i)=>{
      const b=state.beakers.find(b=>b[k]>0);
      const reading=status==='ready'?{...b.stirSample,residue:remaining(b,k)}:null;
      observations[i]=reading && validSoluteReading(b,k,reading,state.waterTemp)?reading:null;
    });
    if (status==='ready' && !observations.every(Boolean)) status='stir';
    observations.forEach((reading,i)=>{
      entries[i]=status==='ready'?'남은 양 '+reading.residue.toFixed(1)+' g':'';
    });
    state.saved.comparisonStatus=status;
  }
  function publish(force=false) {
    const b=state.beakers[0];
    Object.assign(state.saved,{water:b.water,temp:state.waterTemp,dose:b.salt+b.sugar,
      saltDose:state.beakers.reduce((n,b)=>n+b.salt,0),sugarDose:state.beakers.reduce((n,b)=>n+b.sugar,0),
      solutionsVersion,ready:complete()});
    if (!options.onChange) return;
    const poses={};
    for (const [id,{body}] of Object.entries(items)) poses[id]={...body.translation(),rotation:{...body.rotation()}};
    const snapshot={...state.saved,entries:[...state.saved.entries],observations:state.saved.observations.map(o=>o&&{...o}),
      poses,cups:{...state.cups},
      beakers:state.beakers.map(b=>({...b,stirSample:b.stirSample&&{...b.stirSample},dissolved:{...b.dissolved},mixed:{...b.mixed}})),setpoint:state.setpoint,
      hotplateTemp:state.hotplateTemp,spilledGrams:state.spilledGrams,overflow:state.overflow,injected:state.injected,
      ...(items.Piston && {sourceWater:state.sourceWater,barrelWater:state.barrelWater}),
      overflowSalt:state.overflowSalt,overflowSugar:state.overflowSugar,runoff:[...state.runoff],spills:state.spills.map(p=>({...p})),particles:state.particles.map(p=>({...p}))};
    const signature=JSON.stringify(snapshot,(_,x)=>typeof x==='number'?Math.round(x*1000)/1000:x);
    if (force || signature!==lastPublished) options.onChange(snapshot);
    lastPublished=signature;
  }
  function reset(saved) {
    if (saved?.quest!==q) saved=null;
    const log=s.record(q,saved);
    const proven=saved?.solutionsVersion===solutionsVersion && saved.beakers?.length===centers.length;
    log.entries.fill('');
    log.observations=log.entries.map((_,i)=>proven && saved.observations?.[i]?{...saved.observations[i]}:null);
    const beakers=centers.map((_,i)=>{
      const prior=saved?.beakers?.[i];
      if (prior) return {...prior,dissolved:{...prior.dissolved},stirred:proven?prior.stirred:0,
        stirSample:proven && prior.stirSample?{...prior.stirSample}:null,
        mixed:{salt:0,sugar:0,...(proven && prior.mixed)}};
      const b=inventory(q==='temperature'?20:log.water);
      const k=q==='concentration' || q==='compare'?'salt':paired?kinds[i]:'sugar';
      if (q==='compare') {
        const pct=[2,24][i];
        b[k]=b.dissolved[k]=b.water*pct/(100-pct);
      } else {
        b[k]=paired?log[k+'Dose']:log.dose;
        b.dissolved[k]=Math.min(b[k],s.capacity(k,b.water,log.temp))*(paired?log[k+'Stir']:q==='dissolve'?log.stirred:1);
      }
      return b;
    });
    state={saved:log,beakers,cups:{},held:null,waterTemp:log.temp,hotplateTemp:saved?.hotplateTemp??log.temp,
      setpoint:saved?.setpoint??log.temp,onHotplate:false,onScale:false,scaleGrams:0,spilledGrams:saved?.spilledGrams??0,
      overflowSalt:saved?.overflowSalt??0,overflowSugar:saved?.overflowSugar??0,
      runoff:centers.map((_,i)=>saved?.runoff?.[i]??(i?0:(saved?.overflow??0)+(saved?.overflowSalt??0))),
      runoffTime:centers.map(()=>0),stirSpeed:centers.map(()=>0),scaleBlocked:false,
      overflow:saved?.overflow??0,injected:saved?.injected??0,particles:(saved?.particles??[]).map(p=>({...p})),
      spills:(saved?.spills??[]).map(p=>({...p})),stream:0,depth:0};
    for (const [id,item] of Object.entries(items)) {
      physics.pullBodyToward(item.body,null);
      if (id==='Heat') {
        // Older sessions stored the position of a slider. Restore from its setting.
        setHeat(state.setpoint);
        continue;
      }
      const p=saved?.poses?.[id];
      item.body.setTranslation(validPoint(p)?p:item.home,true);
      item.body.setRotation(p?.rotation??{x:0,y:0,z:0,w:1},true);
      item.body.setLinvel(v(),true); item.body.setAngvel(v(),true); item.tilt=0;
      if (cup(id)) state.cups[id]=saved?.cups?.[id]??Math.max(0,fullCup-beakers.reduce((n,b)=>n+b[id.toLowerCase()],0));
    }
    if (items.Piston) restoreSyringe(saved);
    target=null; rollback=null;passengers=[];stroke=null; publishTime=0; serial=0;
    temperatureDwell.reset();
    scaleDwell.reset(); floatDwells.forEach(d=>d.reset());
    world.propagateModifiedBodyPositionsToColliders();
    if (items.Rod) state.beakers.forEach(checkStirSample);
    if (q==='solute-type') updateSoluteComparison();
    if (q==='temperature') updateTemperature(0);
    if (q==='compare') updateFloatRecords();
    if (q==='dissolve') updateDissolve();
    if (q==='concentration') updateConcentration(0);
    publish(true);
  }
  let rollback,passengers=[];
  function release(cancelled=false) {
    const saveStroke=state.held;
    if (state.held) physics.pullBodyToward(items[state.held].body,null);
    if(cancelled)rollback?.();
    rollback=null;passengers=[];
    state.held=null; target=null; stroke=null;
    if (saveStroke) publish(true);
  }
  function grab(id) {
    if (!items[id] || id==='Bead') return false;
    release();
    const restore=rememberPose(items[id].body), {tilt}=items[id], temp=state.setpoint;
    // Keep a mobile float and its vessel together through fast pointer
    // sweeps, leaving the force solver to settle the final relative pose.
    if(id.startsWith('Beaker') && items.Float){
      const i=Number(id.at(-1)),p=items.Float.body.translation();
      if(inside(p,.04)===i && p.y-.21<level(i) && p.y>base(i).y)passengers=[items.Float.body];
    }
    const restoreContents=passengers.map(rememberPose);
    rollback=()=>{
      if(id==='Heat')setHeat(temp);
      // Liquid already delivered by a plunger stays in its receiver.
      else if(id!=='Piston'){restore();for(const reset of restoreContents)reset();items[id].tilt=tilt;}
    };
    state.held=id; target=v().copy(items[id].body.translation());
    if(cup(id))items[id].tilt=0;
    return true;
  }
  function move(p) {
    if (state.held==='Heat' && validPoint(p)) {
      setHeat(dialTemperature(p));
      return;
    }
    if (state.held && validPoint(p)) {
      target=physics.clampToBounds(p,.035);
      if(state.held.startsWith('Beaker')){
        target.x=s.clamp(target.x,bounds.xMin+.31,bounds.xMax-.30);
        target.z=s.clamp(target.z,bounds.zMin+.30,bounds.zMax-.30);
      }
      // A moving vessel and a tool can close the gap in a single
      // physics tick. Sweep their shapes even for non-pointer controls.
      if((options.directGrip || paired) && state.held!=='Piston')
        sweepGrip(physics,items[state.held].body,target,passengers);
    }
  }
  function setTilt(id,angle) {
    if (cup(id) && items[id] && Number.isFinite(angle)) items[id].tilt=s.clamp(angle,-1.65,1.65);
  }
  function setHeat(temp) {
    if (!items.Heat || !Number.isFinite(temp)) return;
    state.setpoint=s.clamp(temp,20,80);
    turnDial(items.Heat.body,state.setpoint);
  }
  // Apply angular velocity while held so contact can oppose the requested tilt.
  function driveTools() {
    const id=state.held;
    if (items.Piston) {
      const x=s.clamp(id==='Piston'?target.x:items.Piston.body.translation().x,.78,1.20);
      physics.pullBodyToward(items.Piston.body,v(x,.20,.27));
    }
    if (!id || id==='Heat' || id==='Piston') return;
    const item=items[id];
    physics.pullBodyToward(item.body,target);
    if (!cup(id) && id!=='Rod') return;
    const axis=cup(id)?v(0,0,1):v(1,0,0);
    const desired=new THREE.Quaternion().setFromAxisAngle(axis,cup(id)?-item.tilt:-Math.PI/2);
    const error=desired.multiply(new THREE.Quaternion().copy(item.body.rotation()).invert());
    item.body.setAngvel(v(error.x,error.y,error.z).multiplyScalar((error.w<0?-1:1)*18).clampLength(0,7),true);
  }
  // Follow each packet from the moving lip through the rim to the liquid or the tray.
  function grains(dt) {
    const id=state.held;
    if (cup(id) && state.cups[id]>0) {
      const rb=items[id].body,rotation=rb.rotation(),axis=v(0,1,0).applyQuaternion(rotation);
      const angle=Math.acos(s.clamp(axis.y,-1,1));
      if (angle>38*rad) {
        const grams=Math.min(state.cups[id],28*Math.sin(angle-38*rad)*dt);
        const lip=v(Math.sign(axis.x||1)*.15,.21,0).applyQuaternion(rotation).add(rb.translation());
        const vessel=inside(lip);
        const entered=vessel>=0 && lip.y>=base(vessel).y && lip.y<=base(vessel).y+.51?vessel:-1;
        state.cups[id]-=grams;
        state.particles.push({x:lip.x,y:lip.y,z:lip.z+.018*Math.sin(++serial*2.4),
          entered,vx:.06*axis.x,vy:0,kind:id.toLowerCase(),grams});
      }
    }
    for (let j=state.particles.length-1;j>=0;j--) {
      const p=state.particles[j],oldY=p.y;
      p.y+=p.vy*dt-4.905*dt*dt; p.vy-=9.81*dt; p.x+=p.vx*dt;
      const i=inside(p);
      if (i>=0 && oldY>=base(i).y+.51 && p.y<=base(i).y+.51) p.entered=i;
      if (i>=0 && p.entered===i && p.y<=level(i)) state.beakers[i][p.kind]+=p.grams;
      else if (p.y<=floorY) {
        state.spilledGrams+=p.grams;
        if (state.spills.length>=300) state.spills.shift();
        state.spills.push({x:p.x,y:floorY+.009,z:p.z});
      } else continue;
      state.particles.splice(j,1);
    }
  }
  function restoreSyringe(saved) {
    lastVolume=chamberVolume(items.Piston.body.translation().x);
    // Legacy sessions assumed a full water column at every piston position.
    // Keep their delivered water, even if it exceeded today's finite supply.
    const left=Math.max(0,sourceCapacity+barrelCapacity-state.injected);
    state.barrelWater=saved?.barrelWater??Math.min(lastVolume,left);
    state.sourceWater=saved?.sourceWater??s.clamp(left-state.barrelWater,0,sourceCapacity);
  }
  function syringe(dt) {
    const volume=chamberVolume(items.Piston.body.translation().x);
    const change=volume-lastVolume;
    lastVolume=volume;
    // Inlet and outlet check valves isolate the two beakers. Ignore tube
    // dead volume and keep water at the tip, with any air behind it.
    const draw=Math.min(state.sourceWater,Math.max(0,change));
    const dose=Math.min(state.barrelWater,Math.max(0,-change));
    state.sourceWater-=draw;
    state.barrelWater+=draw-dose;
    state.injected+=dose; state.stream=Math.max(dose>.001 ? .18 : 0,state.stream-dt);
    const b=state.beakers[0];
    b.water+=dose;
    if(dose)checkFill(0);
    return dose;
  }
  const beadDwell=createDwellTracker(.4);
  function updateConcentration(dt) {
    const b=state.beakers[0], {observations,entries}=state.saved;
    const bead=items.Bead, p=bead.body.translation(), height=p.y-base(0).y;
    const equilibrium=Math.min(b.salt,s.capacity('salt',b.water));
    if (dt && Math.abs(equilibrium-b.dissolved.salt)<.005) b.dissolved.salt=equilibrium;
    const percent=s.concentration(b.water,b.dissolved.salt);
    const initial=initialWater(b.water), spilled=state.overflow>0 || state.overflowSalt>0;
    if (!dt) beadDwell.reset();
    if (spilled || !validBrineBaseline(observations[0],b)) observations.fill(null);

    let status;
    if (spilled) status='overflow';
    else if (Math.abs(b.water-100-state.injected)>1e-6 || (!initial && !observations[0])) status='restart';
    else if (pouring()) status='pouring';
    else if (b.salt<=.1) status='dose';
    else if (b.salt>equilibrium) status='saturated';
    else if (inside(p,.03)!==0 || bead.collider.contactCollider(items.Salt.collider,.002)) status='bead';
    else if (b.dissolved.salt!==b.salt || state.stream>0 ||
        v().copy(bead.body.linvel()).length()>.003 || !beadAtRest(b.water,percent,height)) status='settling';

    const settled=beadDwell.update(!status,dt).settled;
    if (status) {
      if (initial) observations[0]=null;
      observations[1]=null;
    } else {
      const reading={water:b.water,salt:b.salt,dissolved:b.dissolved.salt,percent,height};
      if (settled && initial && !observations[0]) observations[0]=reading;
      if (!validDilution(observations[0],observations[1],b)) {
        observations[1]=settled && validDilution(observations[0],reading,b)?reading:null;
      }
      status=observations[1]?'ready':observations[0] && (initial || settled)?'dilute':'settling';
    }
    state.saved.comparisonStatus=status;
    observations.forEach((o,i)=>{entries[i]=o?brineReading(o):'';});
  }
  function chemistry(dt) {
    const b=state.beakers[0];
    if (platform) {
      const supported=physics.isSupportedOn(items.Beaker0,support);
      // Tared readings are valid only for the supported vessel. A rod
      // displaces water and a tool pressing on the pan alters the load.
      state.scaleBlocked=false;
      if(q==='dissolve' && supported){
        const rb=items.Rod.body;
        const tip=v(0,0,-.21).applyQuaternion(rb.rotation()).add(rb.translation());
        state.scaleBlocked=inside(tip)===0 && tip.y<=level(0) ||
          ['Sugar','Rod'].some(id=>[support,vessels[0].floor,...vessels[0].walls].some(c=>
            physics.hasContact(items[id].collider,c)));
      }
      const settled=scaleDwell.update(supported && state.held!=='Beaker0' && !state.scaleBlocked,dt).settled;
      state.onScale=q==='dissolve' && settled;
      state.scaleGrams=state.onScale?b.water+b.sugar:0;
      state.onHotplate=q==='temperature' && supported;
    }
    if (q==='temperature') {
      state.hotplateTemp+=(state.setpoint-state.hotplateTemp)*(1-Math.exp(-.8*dt));
      const contact=state.onHotplate ? plateTransfer : 0, air=state.onHotplate ? airLoss : .13;
      state.waterTemp+=dt*(contact*(state.hotplateTemp-state.waterTemp)-air*(state.waterTemp-20));
    }
    if (q==='concentration') syringe(dt);
    const rod=items.Rod?.body;
    if (rod) rodMotion(dt);
    state.beakers.forEach((b,i)=>{
      if (rod) checkStirSample(b);
      const speed=stroke?.b===b?stroke.speed:0;
      state.stirSpeed[i]=Math.min(3,speed);
      if (b.salt+b.sugar>0) b.stirred+=speed*dt;
      for (const k of kinds) {
        if (b[k]>0) b.mixed[k]+=speed*dt;
        const equilibrium=Math.min(b[k],s.capacity(k,b.water,state.waterTemp));
        const rate=rod?1.8*(.08+1.8*speed):1.4;
        b.dissolved[k]+=(equilibrium-b.dissolved[k])*(1-Math.exp(-rate*dt));
      }
      checkFill(i);
    });
    if (q==='solute-type') updateSoluteComparison();
    if (q==='dissolve') updateDissolve();
    if (q==='temperature') updateTemperature(dt);
    if (q==='concentration') updateConcentration(dt);
  }
  function flotation(dt) {
    const compare=q==='compare', rb=items[compare?'Float':'Bead'].body;
    const p=rb.translation(),i=inside(p,.03),vel=rb.linvel();
    const height=compare?s.floatHeight:beadHeight,mass=rb.mass();
    const depth=i>=0?s.clamp(level(i)-p.y+height/2,0,height):0;
    state.depth=depth;
    if (depth>0 && p.y>base(i).y) {
      const b=state.beakers[i],rho=s.brineDensity(s.concentration(b.water,b.dissolved.salt));
      const force=compare?s.buoyancy(s.surface+p.y-level(i),rho,mass):mass*9.81*rho*depth/(beadDensity*height);
      // Quadratic drag lets a nearly neutral bead rise slowly. Damp its
      // oscillations more strongly once it reaches the surface.
      const drag=compare?5:depth<height?12:20*Math.abs(vel.y);
      rb.addForce(v(-3*mass*vel.x,force-drag*mass*vel.y,-3*mass*vel.z),true);
      if (compare) {
        const axis=v(0,1,0).applyQuaternion(rb.rotation());
        rb.addTorque(axis.cross(up).multiplyScalar(force*.055).addScaledVector(rb.angvel(),-mass*.045),true);
      }
    }
    if (compare) {
      const sample={beaker:i,depth};
      // Contact manifolds may linger after the float bounces off the bottom.
      // Check clearance using the cylinder's extent at its current tilt.
      const axis=v(0,1,0).applyQuaternion(rb.rotation()), tilt=Math.hypot(axis.x,axis.z);
      const steady=i>=0 && !state.held && v().copy(vessels[i].body.linvel()).length()<.005 && rb.isDynamic() && validFloat(sample,state.beakers[i],i) &&
        v().copy(vel).length()<.002 && v().copy(rb.angvel()).length()<.02 &&
        axis.y>.9999 && inside(p,floatRadius+tilt*height/2+.002)===i &&
        p.y-height/2-tilt*floatRadius>base(i).y+.022;
      floatDwells.forEach((d,j)=>{
        if (d.update(i===j && steady,dt).settled && !state.saved.observations[j]) {
          state.saved.beaker=j; state.saved.observations[j]=sample;
        }
      });
      updateFloatRecords();
    }
  }
  function step(dt=STEP) {
    const wasReady=state.saved.ready;
    physics.stepFixed(dt,seconds=>{
      for(let i=0;i<state.runoffTime.length;i++)state.runoffTime[i]=Math.max(0,state.runoffTime[i]-seconds);
      driveTools(); grains(seconds);
      if (q!=='compare') chemistry(seconds);
      if (items.Bead || items.Float) flotation(seconds);
      state.saved.ready=complete();
      publishTime+=seconds;
    });
    // stepFixed calls chemistry before moving the bodies. Account for the
    // final movement so saved volumes and rendered poses match mid-stroke.
    if (items.Piston && syringe(0)>0) {
      updateConcentration(0);
      state.saved.ready=complete();
    }
    if (publishTime>=.3 || state.saved.ready!==wasReady) {publishTime=0; publish();}
    return state;
  }
  function replaceSample(i){
    if(q!=='solute-type' || ![0,1].includes(i) || state.held || state.particles.length)return false;
    state.beakers[i]=inventory(100);
    checkStirSample(state.beakers[i]);
    state.runoff[i]=state.runoffTime[i]=0;
    if(!state.runoff.some(Boolean)){
      state.overflow=state.overflowSalt=state.overflowSugar=0;
    }
    updateSoluteComparison();
    publish(true);
    return true;
  }
  function refill() {
    for (const id of Object.keys(state.cups)) state.cups[id]=fullCup;
    publish(true);
  }
  function rinseBeaker() {
    if (q!=='concentration') return;
    release();
    for (const {body,home} of [items.Piston,items.Bead]) {
      body.setTranslation(home,true); body.setLinvel(v(),true);
    }
    world.propagateModifiedBodyPositionsToColliders();
    state.beakers[0]=inventory(100); state.overflow=0; state.overflowSalt=0; state.overflowSugar=0;
    state.runoff.fill(0);state.runoffTime.fill(0); state.injected=0; state.stream=0;
    restoreSyringe();
    state.particles.length=0; state.saved={...s.record(q),observations:[null,null]};
    state.spilledGrams=0; state.spills.length=0; updateConcentration(0); refill();
  }
  reset(options.initialValue);
  function busy(){
    if(state.particles.length || state.stream>0 || state.held || state.runoffTime.some(v=>v>0))return true;
    if(q==='concentration' && state.saved.comparisonStatus==='settling')return true;
    if(q==='dissolve' && !state.onScale && !state.scaleBlocked && physics.isSupportedOn(items.Beaker0,support))return true;
    if(q==='compare' && state.depth>0){
      const rb=items.Float.body, i=inside(rb.translation(),floatRadius+.002);
      if(i>=0 && !state.saved.observations[i] && rb.translation().y>base(i).y+.22 &&
        v(0,1,0).applyQuaternion(rb.rotation()).y>.98)return true;
    }
    if(q==='temperature' && (Math.abs(state.setpoint-state.hotplateTemp)>.005 ||
      Math.abs((state.onHotplate ? plateTransfer*(state.hotplateTemp-state.waterTemp)-airLoss*(state.waterTemp-20)
        : .13*(20-state.waterTemp)))>.001))return true;
    return q!=='compare' && state.beakers.some(b=>kinds.some(k=>
      Math.abs(b.dissolved[k]-Math.min(b[k],s.capacity(k,b.water,state.waterTemp)))>.0001));
  }
  return {physics,items,vessels,base,level,inside,busy,get state(){return state;},step,grab,move,release,setTilt,setHeat,
    refill,rinseBeaker,replaceSample,reset,fullCup,dispose:physics.dispose};
}

// The fixed tubing and its outlet anchor are part of the model.
function createDelivery(node,mesh,effects,bag) {
  const start=node('ZeroVolume').position.x, source=node('SourceWater');
  const water=node('SyringeWater'), outlet=node('HoseOutlet').position;
  const fullLength=water.scale.y;
  const wet={transparent:true,depthWrite:false,roughness:.16,opacity:.66};
  const jet=waterJet(effects,'Hose',bag), spill=waterJet(effects,'Overflow',bag);
  const puddle=mesh(new THREE.CylinderGeometry(1,1,.004,40),0x66bdd4,wet);
  puddle.position.set(-.31,floorY+.004,-.20);
  return (state,level,now)=>{
    source.visible=state.sourceWater>.0001;
    source.scale.y=state.sourceWater/sourceCapacity;
    const length=fullLength*state.barrelWater/barrelCapacity;
    water.visible=length>.0001;
    water.scale.y=length;
    water.position.x=start+length/2;

    // Once the thumb stops, the last of the jet falls to the rising surface.
    const fraction=state.stream/.18;
    const head=level+(outlet.y-level)*(1-(1-fraction)**2);
    jet(fraction>0?v(outlet.x,head,outlet.z):null,level,now/1000,.013*Math.sqrt(fraction));
    const overflowing=state.runoffTime[0]>0;
    spill(overflowing?v(-.327,.593,-.20):null,floorY+.007,now/1000,.019*Math.sqrt(state.runoffTime[0]/.27));
    puddle.visible=state.overflow>0;
    const r=Math.min(.45,.114+Math.sqrt(state.overflow)*.048);
    puddle.scale.set(r,1,r*.8);
  };
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g5-sol-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.31,.06,-.86),v(1.31,1.20,.75)),
    {direction:v(.12,3.4,6.5),fov:27,padding:1.04,minZoom:.124,minPolar:.001,maxPolar:1.57,
      minAzimuth:-Math.PI,maxAzimuth:Math.PI,station:true});
  const lab=await createSolutionsApparatus(q,{...options,directGrip:true});
  const bag=createResourceBag(),effects=new THREE.Group(),nodes=new Map(),targets=[],highlights={};
  bench.scene.add(model,effects);
  model.traverse(o=>{
    nodes.set(o.name,o);
    if (o.isMesh) {
      bag.track(o.geometry);
      for (const mat of [].concat(o.material)) bag.track(mat);
    }
  });
  const node=id=>nodes.get(id);
  // Keep the calibrated pan, dial, display and their pick targets independent.
  if(q==='dissolve'||q==='temperature'){
    const scale=q==='dissolve';
    const shell=await exhibitMesh(bench,scale?'lab-balance':'hot-plate');
    if(shell){
      node(scale?'BalanceHousing':'Hotplate').visible=false;
      shell.position.set(0,.078,scale?-.17:-.135);
      (scale?node('Balance'):model).add(shell);
      bag.track(shell.geometry);
      bag.track(shell.material);
    }
  }
  function printOn(parent,geometry,color='#ffffff',aspect=2,font='"Malgun Gothic", sans-serif') {
    const paper=document.createElement('canvas');
    paper.width=Math.round(128*aspect); paper.height=128;
    const ctx=paper.getContext('2d'),map=bag.track(new THREE.CanvasTexture(paper));
    map.colorSpace=THREE.SRGBColorSpace;
    const ink=bag.track(new THREE.MeshBasicMaterial({map,alphaTest:.24,toneMapped:false}));
    const label=new THREE.Mesh(bag.track(geometry),ink);
    parent.add(label);
    return {mesh:label,update(text){
      ctx.clearRect(0,0,paper.width,128);
      ctx.fillStyle=color; ctx.font='bold 106px '+font;
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(text,paper.width/2,66,paper.width-12);
      map.needsUpdate=true;
    }};
  }
  function mesh(geometry,color,params={}) {
    const material=bag.track(new THREE.MeshStandardMaterial({color,...params}));
    const part=new THREE.Mesh(bag.track(geometry),material);
    effects.add(part); return part;
  }
  const readout=liveInstrument(canvas);
  const kit=mountSolutionKit({q,node,bench,lab,bag,effects});
  const dialDisplay=q==='temperature' && mountDialDisplay(node('HeatDisplay'),bag);
  if (dialDisplay) bench.preparePart(node('HeatScale'),'Heat',targets,highlights);
  bench.preparePart(model,null,targets,highlights);
  for (const id of Object.keys(lab.items)) {
    if (id!=='Bead') bench.preparePart(node(id),id,targets,highlights);
  }
  for (const mats of Object.values(highlights)) mats.forEach(m=>bag.track(m));
  const deliver=lab.items.Piston && createDelivery(node,mesh,effects,bag);
  if (deliver) {
    const thumb=mesh(new THREE.BoxGeometry(.19,.22,.22),0,{visible:false});
    thumb.userData.part='Piston';
    node('Piston').add(thumb);
    targets.push(thumb);
  }
  const grainGeometry=bag.track(new THREE.IcosahedronGeometry(.012));
  const grainMaterial=bag.track(new THREE.MeshStandardMaterial({color:0xfff4ce}));
  const crystals=new THREE.InstancedMesh(grainGeometry,grainMaterial,420);
  crystals.frustumCulled=false; effects.add(crystals); bag.track(crystals);
  const matrix=new THREE.Matrix4();
  const board=bench.createWallBoard(0,.80,-.91,2.48,.42);
  if (q==='compare') {
    for (let cm=10; cm<=40; cm+=5) {
      const label=printOn(node('Float'),
        new THREE.CylinderGeometry(.043,.043,.023,16,1,true,-.092,1.20),'#172f43',1.92);
      label.mesh.name='FloatValue'+cm;
      label.mesh.position.y=node('Mark'+cm).position.y;
      label.update(String(cm));
    }
  }
  for (const id of Object.keys(lab.items).filter(cup)) {
    const name=printOn(node(id),new THREE.CylinderGeometry(.153,.153,.079,20,1,true,-.55,1.10));
    name.mesh.position.y=.103;
    name.update(id==='Salt'?'소금':'설탕');
  }
  const scale=q==='dissolve' && printOn(node('BalanceFace'),
    new THREE.PlaneGeometry(.39,.088),'#112c30',4.43,'monospace');
  if (scale) scale.mesh.position.z=.009;
  let view=0,assist=true,examine=null;
  const free=(part)=>part!=='Heat' && part!=='Piston';
  function shiftHeight(dy){
    if(!drag || !free(drag.part))return;
    drag.manualHeight=true;
    drag.goal.y=s.clamp(drag.goal.y-dy*.004,.10,1.38);
    lab.move(drag.goal);
  }
  function twist(delta){
    if(!drag || !cup(drag.part))return;
    drag.manualTilt=true;
    lab.setTilt(drag.part,lab.items[drag.part].tilt+delta);
  }
  let scaleText='',lastReading='',drag=null,previous;
  const plane=new THREE.Plane(),hit=v();
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    // Accept a fingertip just beside a thin tool, only if it missed every
    // visible target. Keep the tolerance in screen pixels as the camera zooms.
    pickMiss(ray,e) {
      const part=lab.items.Rod?'Rod':lab.items.Float?'Float':null;
      if (!part || e.pointerType!=='touch') return;
      const axis=node(part==='Rod'?'RodAxis':'Float');
      const a=axis.localToWorld(v(0,-.20,0)), b=axis.localToWorld(v(0,.20,0));
      const point=v(), toolPoint=v();
      ray.ray.distanceSqToSegment(a,b,point,toolPoint);
      const delta=toolPoint.project(bench.camera).sub(point.clone().project(bench.camera));
      const rect=canvas.getBoundingClientRect();
      if (Math.hypot(delta.x*rect.width/2,delta.y*rect.height/2)<=12)
        return {part,point};
    },
    onItemDown({part,point},ray) {
      // The cylinder wall is transparent. Reach the rod or hydrometer
      // through it instead of dragging the whole sample accidentally.
      if(part.startsWith('Beaker')){
        const hit=ray.intersectObjects(targets,false).find(h=>{
          const id=h.object.userData.part;
          return (id==='Rod' || id==='Float') && lab.inside(node(id).position)===Number(part.at(-1));
        });
        if(hit){part=hit.object.userData.part;point=hit.point;captureGrip(canvas,{point,hit});}
      }
      if (!lab.grab(part)) return {mode:'orbit',cursor:'orbit'};
      options.onHint?.('');
      examine=null;
      const origin=v().copy(lab.items[part].body.translation());
      plane.setFromNormalAndCoplanarPoint(up,point);
      drag={part,offset:origin.clone().sub(point),goal:origin.clone(),manualTilt:!assist,manualHeight:false};
      if (!['Piston','Heat'].includes(part)) {
        drag.goal.y=part.startsWith('Beaker') ? .42 : .98;
        lab.move(drag.goal);
      }
    },
    onItemMove(ray,e,dx,dy) {
      if (!drag) return;
      const {part,goal}=drag;
      if (part==='Heat') {
        if (ray.ray.intersectPlane(dialPlane,hit)) lab.move(hit);
        return;
      }
      if(e.altKey && free(part))return shiftHeight(dy);
      if(e.shiftKey && cup(part))return twist(dx*.013);
      else if (ray.ray.intersectPlane(plane,hit)) {
        goal.x=hit.x+drag.offset.x; goal.z=hit.z+drag.offset.z;
        const i=lab.inside(goal,.08);
        if (cup(part) && !drag.manualTilt) {
          const tilt=i>=0?(goal.x>lab.base(i).x?-1.35:1.35):0;
          lab.setTilt(part,tilt);
        }
      }
      lab.move(goal);
    },
    onItemAdjust(dx,dy){
      if(!drag)return;
      if(Math.abs(dy)>0)shiftHeight(dy);
      if(Math.abs(dx)>0)twist(dx*.017);
    },
    onTilt(sign,e) {
      if(!drag)return;
      if(cup(drag.part) && !(e.type==='keydown' && e.shiftKey))twist(sign*8*rad);
      else shiftHeight(-sign*8);
    },
    onItemUp(cancelled){
      const part=drag?.part;
      drag=null;
      lab.release(cancelled);bench.showHand(null);bench.setHighlights(highlights,null);
      if(cancelled)options.onHint?.(part==='Piston'?'주사기를 멈췄어요. 이미 옮긴 물은 남아요.':
        '기구를 잡기 전으로 되돌렸어요. 이미 부었거나 섞인 재료는 그대로예요.');
    },
  });
  function render(now) {
    if (drag?.part==='Rod' && !drag.manualHeight) {
      const i=lab.inside(drag.goal,.08), p=lab.items.Rod.body.translation();
      // The rod starts horizontal. Its middle can be over a beaker
      // before the tip clears the rim. Finish turning it before dipping.
      const tip=v(0,0,-1).applyQuaternion(lab.items.Rod.body.rotation());
      drag.goal.y=i>=0 && lab.inside(p,.08)===i && tip.y<-.995?lab.level(i)+.10:.98;
      lab.move(drag.goal);
    }
    const dt=Math.min(.1,(now-(previous??now))/1000);
    const state=lab.step(dt);previous=now;
    for (const [id,item] of Object.entries(lab.items))
      syncMeshFromBody(node(id),item.body);
    const b=state.beakers[0],pct=s.concentration(b.water,b.dissolved.salt);
    for (const [id,amount] of Object.entries(state.cups)) {
      const fill=node(id+'Fill');
      fill.visible=amount>.01;
      fill.scale.y=.14*amount/lab.fullCup;
      fill.position.y=.016+fill.scale.y/2;
    }
    let count=0;
    for (const list of [state.spills,state.particles]) for (const p of list) {
      if (count<420) crystals.setMatrixAt(count++,matrix.makeTranslation(p.x,p.y,p.z));
    }
    crystals.count=count; crystals.instanceMatrix.needsUpdate=true;
    kit.render(state,now,dt);
    let reading;
    if (scale) {
      const mass=state.scaleBlocked?'—':state.scaleGrams.toFixed(1)+' g';
      if (mass!==scaleText) {scale.update(mass);scaleText=mass;}
      reading=(state.scaleBlocked?'저울 · 도구를 치우세요':'저울 '+mass)+' · 남은 설탕 '+residue(b).toFixed(1)+' g';
    } else if (q==='solute-type') {
      reading=state.beakers.map((b,i)=>(i?'B':'A')+' 남은 양 '+residue(b).toFixed(1)+' g').join(' · ');
    } else if (q==='temperature') {
      dialDisplay(state.setpoint);
      const mercury=node('Mercury');
      mercury.scale.y=.28+.005*(state.waterTemp-20); mercury.position.y=.08+mercury.scale.y/2;
      reading='가열판 '+state.hotplateTemp.toFixed(0)+' °C · 물 '+state.waterTemp.toFixed(1)+' °C · 남은 설탕 '+residue(b).toFixed(1)+' g';
    } else if (deliver) {
      deliver(state,lab.level(0),now);
      reading='소금 '+b.salt.toFixed(1)+' g · 물 '+b.water.toFixed(1)+' mL · '+pct.toFixed(1)+' %';
     } else {
      const location=state.depth>0?lab.inside(lab.items.Float.body.translation(),.03):-1;
      const label=i=>(i?'24':'2')+' %';
      reading=location>=0?label(location)+' 비커 · 현재 약 '+(100*state.depth).toFixed(1)+' cm 잠김':'빨대 비중계를 비커에 넣으세요';
      if(examine!=null && examine!==location){
        const logged=state.saved.entries[examine];
        reading=label(examine)+' 비커 · '+(logged?'기록 '+logged:'관찰 전')+
          (location>=0?' · 현재 비중계는 '+label(location):' · 비중계는 밖에 있어요');
      }
    }
    const onBoard=reading;
    if (drag && free(drag.part)){
      const tool=lab.items[drag.part];
      const axis=up.clone().applyQuaternion(tool.body.rotation());
      const angle=cup(drag.part)?' · 기울기 '+Math.round(Math.atan2(axis.x,axis.y)/rad)+'° · 컵 '+state.cups[drag.part].toFixed(1)+' g':'';
      const height=Math.max(0,(node(drag.part).position.y-floorY)*100);
      reading='높이 '+height.toFixed(1)+' cm'+angle+' · '+reading;
    }
    if (reading!==lastReading) {
      lastReading=reading;
      readout(reading);
    }
    const lines=[onBoard];
    if (deliver) lines.push('급수 비커 '+state.sourceWater.toFixed(1)+' mL · 주사기 '+state.barrelWater.toFixed(1)+' mL');
    if (state.overflow>0) lines.push(warning);
    if (q==='temperature' && state.saved.comparisonStatus==='dose' && b.sugar>0 && !state.particles.length && !state.held)
      lines.push('설탕을 더 붓고 두 수온에서 다시 관찰하세요');
    if (state.saved.comparisonStatus==='bead') lines.push('컵을 옮긴 뒤 구슬을 관찰하세요');
    if (state.spilledGrams>.001) lines.push('쟁반에 흘린 양 '+state.spilledGrams.toFixed(1)+' g');
    if (lines.length===1) lines.push('관찰 기록 '+state.saved.entries.filter(Boolean).length+' / '+state.saved.entries.length);
    // Use the board for live readings. The lesson title is already above the canvas.
    board(lines.join('|'),(ctx,w,h)=>{
      ctx.fillStyle='#f5fafb'; ctx.fillRect(0,0,w,h);
      ctx.textAlign='center'; ctx.textBaseline='middle';
      const row=(h-24)/lines.length;
      lines.forEach((line,i)=>{
        ctx.font='bold '+Math.round(row*(i ? .66 : .80))+'px sans-serif';
        ctx.fillStyle=i?'#246575':'#102531';
        ctx.fillText(line,w/2,12+row*(i+.5),w-34);
      });
    });
    if (drag?.part==='Heat') bench.showHand(dialGrip(state.setpoint));
    else if (drag) {
      const p=node(drag.part).position;
      bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);
  }
  const act=fn=>(...args)=>{
    unbind.cancel();options.onHint?.('');
    return fn(...args);
  };
  return experimentLoop(bench,render,()=>drag || kit.busy() || moving(lab.physics.world) || lab.busy(),
    ()=>{previous=undefined;},{setHeat:act(lab.setHeat),rinseBeaker:act(lab.rinseBeaker),refill:act(lab.refill),
    setAssist(value){assist=value;options.onHint?.('');},
    replaceSample:act(i=>{
      if(!lab.replaceSample(i))options.onHint?.('알갱이가 떨어지는 중이에요. 모두 닿으면 시료를 바꿔요.');
    }),
    closeView(){
      const b=lab.base(0), d=lab.base(lab.vessels.length-1);
      const focus=p=>[.05,.26,1.2,p.x,p.y+.22,p.z];
      const views={
        dissolve:()=>[focus(b),[.02,.228,.67,0,.14,.18],[-.22,.302,.23,b.x,lab.level(0),b.z]],
        'solute-type':()=>[focus(b),focus(d),[.02,.74,.07,(b.x+d.x)/2,.25,(b.z+d.z)/2]],
        temperature:()=>[[.012,.20,1.44,b.x+.208,b.y+.49,b.z],[-.12,.255,.504,0,.16,.279],focus(b)],
        concentration:()=>[focus(b),[.014,.315,.21,.65,.19,.28],[-.22,.37,1.09,-.83,.31,-.35]],
        compare:()=>[[0,.24,1.56,b.x,lab.level(0),b.z],[0,.24,1.56,d.x,lab.level(1),d.z],
          [.09,.188,1.26,...node('Float').position]]
      }[q]();
      examine=q==='compare' && view%3<2?view%3:null;
      const [azimuth,distanceRatio,polar,x,y,z]=views[view++%3];
      bench.cameraRig.setView({azimuth,distanceRatio,polar,targetWorld:{x,y,z}});
    },
    eyeLevel(){examine=null;bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.39,z:0}});},
    resetCamera(){view=0;examine=null;bench.cameraRig.reset();},
    resetApparatus(){unbind.cancel();drag=null;examine=null;view=0;lab.reset();bench.showHand(null);bench.setHighlights(highlights,null);options.onHint?.('');},
    dispose(){unbind();effects.removeFromParent();model.removeFromParent();bag.dispose();lab.dispose();bench.dispose();},
  });
}
export const mountG5SolDissolve3D=(canvas,options)=>mount(canvas,'dissolve',options);
export const mountG5SolType3D=(canvas,options)=>mount(canvas,'solute-type',options);
export const mountG5SolTemp3D=(canvas,options)=>mount(canvas,'temperature',options);
export const mountG5SolConc3D=(canvas,options)=>mount(canvas,'concentration',options);
export const mountG5SolCompare3D=(canvas,options)=>mount(canvas,'compare',options);
