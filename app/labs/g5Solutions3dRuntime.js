import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g5Term1BUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, createDwellTracker, bindSafePointerController,
  syncMeshFromBody, createResourceBag, STEP } from './labPhysicsBench3d.js';

const floorY = .078;
const bounds = {xMin:-1.46,xMax:1.46,zMin:-.73,zMax:.73};
const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const up = v(0,1,0), rad = Math.PI/180;
const cup = id => id==='Salt' || id==='Sugar';
const kinds = ['salt','sugar'];
const inventory = water => ({water,salt:0,sugar:0,dissolved:{salt:0,sugar:0},stirred:0,mixed:{salt:0,sugar:0}});
const remaining = (b,k) => b[k]-b.dissolved[k];
const residue = b => remaining(b,'salt')+remaining(b,'sugar');
const validPoint = p => p && [p.x,p.y,p.z].every(Number.isFinite);
const warning = '비커가 넘쳤어요! 비커 비우기로 초기화하세요';

export async function createSolutionsApparatus(q,options={}) {
  const paired=q==='solute-type' || q==='compare';
  const platform=q==='temperature' || q==='dissolve';
  const physics=await createPhysicsBenchWorld({gravity:-9.81,floorY,bounds});
  const {world}=physics, items={}, vessels=[];
  const centers=paired?[-.65,.65]:[0];
  const scaleDwell=createDwellTracker(), floatDwells=centers.map(()=>createDwellTracker());
  let support,state,target,lastPiston,lastPublished,publishTime,serial;
  function body(id,home,shape,params={}) {
    const item=physics.addDynamicBody({x:home.x,y:home.y,z:home.z,shape,mass:.12,...params});
    items[id]={...item,home,tilt:0};
    return items[id];
  }
  const cylinder=(h,r)=>RAPIER.ColliderDesc.cylinder(h/2,r);
  if (platform) {
    physics.addStaticBox(0,.138,-.17,.45,.06,.425);
    support=physics.addStaticBox(0,.193,-.2,.32,.01,.32);
  }
  centers.forEach((x,i)=>{
    const home=v(x,platform ? .203 : .085,-.2);
    if (!platform) {
      vessels.push({...physics.addHollowVessel(x,home.y,home.z,.285,.51,.02,20),home});
      return;
    }
    const item=body('Beaker'+i,home,cylinder(.02,.285).setTranslation(0,.01,0),{mass:.45,lockRotations:true});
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
  if (q==='compare') body('Float',v(0,.30,.43),cylinder(s.floatHeight,.047),{mass:Math.PI*.047**2*s.floatHeight*s.floatDensity,lockRotations:false});
  if (q==='concentration') {
    body('Bead',v(-.08,.36,-.2),cylinder(.14,.034),{mass:Math.PI*.034**2*.14*1090,lockRotations:true});
    body('Piston',v(1.20,.20,.27),RAPIER.ColliderDesc.cuboid(.025,.108,.108),{lockRotations:true});
  }
  if (q==='temperature') body('Heat',v(-.35,.18,.44),RAPIER.ColliderDesc.cuboid(.065,.045,.07),{lockRotations:true});
  for (const slider of [items.Heat,items.Piston].filter(Boolean)) {
    slider.body.setEnabledTranslations(true,false,false,true);
  }
  const base=i=>vessels[i].body?.translation()??vessels[i].home;
  const inside=(p,margin=0)=>vessels.findIndex((_,i)=>Math.hypot(p.x-base(i).x,p.z-base(i).z)<.265-margin);
  const level=i=>q==='compare'?s.surface:base(i).y+(q==='concentration' ? .27*state.beakers[i].water/100:.27);
  const fullCup=q==='temperature'?68:q==='solute-type'?50:q==='dissolve'?24:60;

  // Keep free pouring, but recompute formal evidence from the two current samples.
  // Stored strings alone do not prove that the trial was fair.
  function updateSoluteComparison() {
    const [left,right]=state.beakers, entries=state.saved.entries;
    const mixed=state.beakers.some(b=>b.salt>0 && b.sugar>0);
    const salt=left.salt>0 ? left : right, sugar=left.sugar>0 ? left : right;
    const distinct=salt!==sugar && salt.salt>0 && sugar.sugar>0;
    let status;
    if (mixed) status='mixed';
    else if (!distinct || Math.min(salt.salt,sugar.sugar)+1e-6<s.soluteComparisonMinimum) status='dose';
    else if (Math.abs(salt.water-sugar.water)>1e-6) status='water';
    else if (Math.abs(salt.salt-sugar.sugar)>s.soluteComparisonTolerance+1e-6) status='unequal';
    else if (state.particles.length || (cup(state.held) && state.cups[state.held]>0 && Math.abs(items[state.held].tilt)>38*rad)) status='pouring';
    else if (![salt,sugar].every((b,i)=>{
      const k=kinds[i], equilibrium=Math.min(b[k],s.capacity(k,b.water,state.waterTemp));
      return b.mixed[k]>.1 && Math.abs(equilibrium-b.dissolved[k])<.045;
    })) status='stir';
    else status='ready';
    state.saved.comparisonStatus=status;
    kinds.forEach((k,i)=>{
      entries[i]=status==='ready' ? '남은 양 '+Math.max(0,remaining([salt,sugar][i],k)).toFixed(1)+' g' : '';
    });
  }
  function publish(force=false) {
    const b=state.beakers[0];
    Object.assign(state.saved,{water:b.water,temp:state.waterTemp,dose:b.salt+b.sugar,
      saltDose:state.beakers.reduce((n,b)=>n+b.salt,0),sugarDose:state.beakers.reduce((n,b)=>n+b.sugar,0),
      ready:state.saved.entries.every(Boolean)});
    if (!options.onChange) return;
    const poses={};
    for (const [id,{body}] of Object.entries(items)) poses[id]={...body.translation(),rotation:{...body.rotation()}};
    const snapshot={...state.saved,entries:[...state.saved.entries],poses,cups:{...state.cups},
      beakers:state.beakers.map(b=>({...b,dissolved:{...b.dissolved},mixed:{...b.mixed}})),setpoint:state.setpoint,
      hotplateTemp:state.hotplateTemp,spilledGrams:state.spilledGrams,overflow:state.overflow,injected:state.injected,
      referenceWater:state.referenceWater,spills:state.spills.map(p=>({...p})),particles:state.particles.map(p=>({...p}))};
    const signature=JSON.stringify(snapshot,(_,x)=>typeof x==='number'?Math.round(x*1000)/1000:x);
    if (force || signature!==lastPublished) options.onChange(snapshot);
    lastPublished=signature;
  }
  function reset(saved) {
    if (saved?.quest!==q) saved=null;
    const log=s.record(q,saved);
    const beakers=centers.map((_,i)=>{
      const prior=saved?.beakers?.[i];
      if (prior) return {...prior,dissolved:{...prior.dissolved},mixed:{salt:0,sugar:0,...prior.mixed}};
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
      referenceWater:saved?.referenceWater??(log.entries[0] && q==='concentration'?100:null),
      overflow:saved?.overflow??0,injected:saved?.injected??0,particles:(saved?.particles??[]).map(p=>({...p})),
      spills:(saved?.spills??[]).map(p=>({...p})),stream:0,depth:0};
    for (const [id,item] of Object.entries(items)) {
      physics.pullBodyToward(item.body,null);
      const p=saved?.poses?.[id];
      item.body.setTranslation(validPoint(p)?p:item.home,true);
      item.body.setRotation(p?.rotation??{x:0,y:0,z:0,w:1},true);
      item.body.setLinvel(v(),true); item.body.setAngvel(v(),true); item.tilt=0;
      if (cup(id)) state.cups[id]=saved?.cups?.[id]??Math.max(0,fullCup-beakers.reduce((n,b)=>n+b[id.toLowerCase()],0));
    }
    lastPiston=items.Piston?.body.translation().x??1.2;
    target=null; publishTime=0; serial=0;
    scaleDwell.reset(); floatDwells.forEach(d=>d.reset());
    world.propagateModifiedBodyPositionsToColliders();
    if (q==='solute-type') updateSoluteComparison();
    publish(true);
  }
  function release() {
    if (state.held) physics.pullBodyToward(items[state.held].body,null);
    state.held=null; target=null;
  }
  function grab(id) {
    if (!items[id] || id==='Bead') return false;
    release(); state.held=id; target=v().copy(items[id].body.translation());
    if (cup(id)) items[id].tilt=0;
    return true;
  }
  function move(p) {
    if (state.held && validPoint(p)) target=physics.clampToBounds(p,.035);
  }
  function setTilt(id,angle) {
    if (cup(id) && items[id] && Number.isFinite(angle)) items[id].tilt=s.clamp(angle,-1.65,1.65);
  }
  function setHeat(temp) {
    if (items.Heat && Number.isFinite(temp)) state.setpoint=s.clamp(temp,20,80);
  }
  // Apply angular velocity while held so contact can oppose the requested tilt.
  function driveTools() {
    const id=state.held;
    if (id==='Heat') setHeat(20+60*(target.x+.35)/.70);
    if (items.Heat) physics.pullBodyToward(items.Heat.body,v(-.35+.70*(state.setpoint-20)/60,.18,.44));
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
  function syringe(dt) {
    const x=s.clamp(items.Piston.body.translation().x,.78,1.2);
    const dose=Math.max(0,lastPiston-x)*40/.42;
    lastPiston=x;
    state.injected+=dose; state.stream=Math.max(dose>.001 ? .18 : 0,state.stream-dt);
    const b=state.beakers[0];
    if (dose>.001 && b.dissolved.salt>.1 && !state.saved.entries[0]) {
      state.referenceWater=b.water;
      state.saved.entries[0]=s.concentration(b.water,b.dissolved.salt).toFixed(1)+' %';
    }
    b.water+=dose;
    if (b.water>175) {state.overflow+=b.water-175; b.water=175;}
  }
  function chemistry(dt) {
    const b=state.beakers[0], entries=state.saved.entries;
    if (platform) {
      const supported=physics.isSupportedOn(items.Beaker0,support);
      const settled=scaleDwell.update(supported,dt).settled;
      state.onScale=q==='dissolve' && settled;
      state.scaleGrams=state.onScale?b.water+b.sugar:0;
      state.onHotplate=q==='temperature' && supported;
    }
    if (q==='temperature') {
      state.hotplateTemp+=(state.setpoint-state.hotplateTemp)*(1-Math.exp(-.8*dt));
      const contact=state.onHotplate ? .65 : 0, air=state.onHotplate ? .012 : .13;
      state.waterTemp+=dt*(contact*(state.hotplateTemp-state.waterTemp)-air*(state.waterTemp-20));
    }
    if (q==='concentration') syringe(dt);
    const rod=items.Rod?.body;
    const tip=rod && v(0,0,-.21).applyQuaternion(rod.rotation()).add(rod.translation());
    state.beakers.forEach((b,i)=>{
      const submerged=tip && inside(tip,.02)===i && tip.y<level(i) && tip.y>base(i).y;
      const speed=submerged?v().copy(rod.linvel()).length():0;
      if (b.salt+b.sugar>0) b.stirred+=speed*dt;
      for (const k of kinds) {
        if (b[k]>0) b.mixed[k]+=speed*dt;
        const equilibrium=Math.min(b[k],s.capacity(k,b.water,state.waterTemp));
        const rate=rod?1.8*(.08+1.8*speed):1.4;
        b.dissolved[k]+=(equilibrium-b.dissolved[k])*(1-Math.exp(-rate*dt));
      }
    });
    if (q==='solute-type') updateSoluteComparison();
    if (q==='dissolve' && state.onScale && b.sugar>=10 && !state.particles.length) {
      entries[1]=state.scaleGrams.toFixed(1)+' g';
      if (b.stirred>.05 && remaining(b,'sugar')<.2) entries[2]=entries[1]+' · 알갱이 없음';
    }
    if (q==='temperature' && b.sugar>0 && !state.particles.length &&
        Math.abs(b.dissolved.sugar-Math.min(b.sugar,s.capacity('sugar',20,state.waterTemp)))<.2) {
      const line='남은 설탕 '+remaining(b,'sugar').toFixed(1)+' g';
      if (state.waterTemp<=25) entries[0]=line;
      if (state.waterTemp>=75) entries[1]=line;
    }
    if (q==='concentration' && b.salt>.1 && !state.particles.length &&
        Math.min(b.salt,s.capacity('salt',b.water))-b.dissolved.salt<.05) {
      const line=s.concentration(b.water,b.dissolved.salt).toFixed(1)+' %';
      if (state.referenceWater===null) state.referenceWater=b.water;
      if (Math.abs(state.referenceWater-b.water)<.1) entries[0]=line;
      else if (b.water>state.referenceWater+1 && parseFloat(line)<parseFloat(entries[0])) entries[1]=line;
    }
  }
  function flotation(dt) {
    const compare=q==='compare', rb=items[compare?'Float':'Bead'].body;
    const p=rb.translation(),i=inside(p,.03),vel=rb.linvel();
    const height=compare?s.floatHeight:.14,mass=rb.mass();
    const depth=i>=0?s.clamp(level(i)-p.y+height/2,0,height):0;
    state.depth=depth;
    if (depth>0 && p.y>base(i).y) {
      const b=state.beakers[i],rho=s.brineDensity(s.concentration(b.water,b.dissolved.salt));
      const force=compare?s.buoyancy(p.y,rho,mass):mass*9.81*rho*depth/(1090*height);
      rb.addForce(v(-3*mass*vel.x,force-5*mass*vel.y,-3*mass*vel.z),true);
      if (compare) {
        const axis=v(0,1,0).applyQuaternion(rb.rotation());
        rb.addTorque(axis.cross(up).multiplyScalar(force*.055).addScaledVector(rb.angvel(),-mass*.045),true);
      }
    }
    if (compare) floatDwells.forEach((d,j)=>{
      if (d.update(i===j && depth>0 && depth<height && !state.held && Math.abs(vel.y)<.015,dt).settled) {
        state.saved.beaker=i; state.saved.entries[i]=(depth*100).toFixed(1)+' cm 잠김';
      }
    });
  }
  function step(dt=STEP) {
    const wasReady=state.saved.ready;
    physics.stepFixed(dt,seconds=>{
      driveTools(); grains(seconds);
      if (q!=='compare') chemistry(seconds);
      if (items.Bead || items.Float) flotation(seconds);
      state.saved.ready=state.saved.entries.every(Boolean);
      publishTime+=seconds;
    });
    if (publishTime>=.3 || (q==='solute-type' && state.saved.ready!==wasReady)) {publishTime=0; publish();}
    return state;
  }
  function refill() {
    for (const id of Object.keys(state.cups)) state.cups[id]=fullCup;
    publish(true);
  }
  function rinseBeaker() {
    if (q!=='concentration') return;
    state.beakers[0]=inventory(100); state.overflow=0; state.injected=0; state.referenceWater=null;
    state.particles.length=0; state.saved=s.record(q); state.spilledGrams=0; state.spills.length=0; refill();
  }
  reset(options.initialValue);
  return {physics,items,vessels,base,level,inside,get state(){return state;},step,grab,move,release,setTilt,setHeat,
    refill,rinseBeaker,reset,fullCup,dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g5-sol-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.55,0,-1.4),v(1.55,1.32,.87)),
    {direction:v(.48,5,6.5),minZoom:.35,maxPolar:1.565});
  const lab=await createSolutionsApparatus(q,options);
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
  function mesh(geometry,color,params={}) {
    const material=bag.track(new THREE.MeshStandardMaterial({color,...params}));
    const part=new THREE.Mesh(bag.track(geometry),material);
    effects.add(part); return part;
  }
  if (q==='temperature') {
    for (const id of ['Detail58','Mercury',...Array.from({length:7},(_,i)=>'Detail'+(60+i))])
      node('Beaker0').attach(node(id));
  }
  for (const id of Object.keys(lab.items)) {
    if (id!=='Bead') bench.preparePart(node(id),id,targets,highlights);
  }
  for (const mats of Object.values(highlights)) mats.forEach(m=>bag.track(m));
  const bead=lab.items.Bead && mesh(new THREE.CylinderGeometry(.034,.034,.14,20),0xf59532);
  let puddle,drops;
  if (bead) {
    // Route the low, horizontal syringe outlet up and over the rim.
    const path=new THREE.CatmullRomCurve3([v(.27,.20,.27),v(.18,.23,.26),v(.09,.64,.16),v(.04,.64,-.10)]);
    mesh(new THREE.TubeGeometry(path,28,.016,8,false),0x83bfca,{transparent:true,opacity:.55});
    drops=Array.from({length:8},()=>mesh(new THREE.SphereGeometry(.014,8,6),0x319fc2));
    puddle=mesh(new THREE.CylinderGeometry(1,1,.004,32),0x66bdd4,{transparent:true,opacity:.65});
    puddle.position.set(.19,floorY+.004,-.11);
  }
  const grainGeometry=bag.track(new THREE.IcosahedronGeometry(.012));
  const grainMaterial=bag.track(new THREE.MeshStandardMaterial({color:0xfff4ce}));
  const crystals=new THREE.InstancedMesh(grainGeometry,grainMaterial,420);
  crystals.frustumCulled=false; effects.add(crystals); bag.track(crystals);
  const matrix=new THREE.Matrix4();
  const [title,guide]=s.lessons[q];
  const board=bench.createWallBoard(0,1.03,-1.33,2.65,.52);
  const scale=q==='dissolve' && bench.createPlaque('0.0 g','#173832',0,.21,.19,.42,.10,-1);
  if (q==='compare') ['묽은 소금물 · 2 %','진한 소금물 · 24 %'].forEach((text,i)=>
    bench.createPlaque(text,'#27545e',lab.base(i).x,.12,.20,.57,.10,-1));
  let scaleText='',drag=null,frame,previous;
  const plane=new THREE.Plane(),hit=v();
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point}) {
      if (!lab.grab(part)) return {mode:'orbit',cursor:'orbit'};
      const origin=v().copy(lab.items[part].body.translation());
      plane.setFromNormalAndCoplanarPoint(up,point);
      drag={part,offset:origin.clone().sub(point),goal:origin.clone(),manualTilt:false,manualHeight:false};
      if (!['Piston','Heat'].includes(part)) {
        drag.goal.y=part==='Beaker0' ? .42 : .98;
        lab.move(drag.goal);
      }
    },
    onItemMove(ray,e,dx,dy) {
      if (!drag) return;
      const {part,goal}=drag;
      if (e.altKey) {drag.manualHeight=true; goal.y=s.clamp(goal.y-dy*.004,.10,1.38);}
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
    onTilt(sign) {
      if (!drag || !cup(drag.part)) return;
      drag.manualTilt=true; lab.setTilt(drag.part,lab.items[drag.part].tilt+sign*8*rad);
    },
    onItemUp(){drag=null;lab.release();bench.showHand(null);},
  });
  function render(now) {
    if (drag?.part==='Rod' && !drag.manualHeight) {
      const i=lab.inside(drag.goal,.08), p=lab.items.Rod.body.translation();
      drag.goal.y=i>=0 && lab.inside(p,.045)===i?lab.level(i)+.10:.98;
      lab.move(drag.goal);
    }
    const state=lab.step((now-(previous??now))/1000); previous=now;
    for (const [id,item] of Object.entries(lab.items))
      syncMeshFromBody(id==='Bead'?bead:node(id),item.body);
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
    state.beakers.forEach((b,i)=>{
      const n=residue(b)<(q==='dissolve' ? .2 : .05)?0:Math.ceil(30*Math.min(1,residue(b)/30));
      for (let j=0;j<30;j++) {
        const grain=node('Grain'+i+'_'+j);
        if (grain) grain.visible=j<n;
      }
    });
    let reading;
    if (scale) {
      const mass=state.scaleGrams.toFixed(1)+' g';
      if (mass!==scaleText) {scale.update(mass,'#173832');scaleText=mass;}
      reading='저울 '+mass+' · 남은 설탕 '+residue(b).toFixed(1)+' g';
    } else if (q==='solute-type') {
      reading=state.beakers.map((b,i)=>(i?'오른쪽':'왼쪽')+' 남은 양 '+residue(b).toFixed(1)+' g').join(' · ');
    } else if (q==='temperature') {
      const mercury=node('Mercury');
      mercury.scale.y=.28+.005*(state.waterTemp-20); mercury.position.y=.08+mercury.scale.y/2;
      reading='가열판 '+state.hotplateTemp.toFixed(0)+' °C · 물 '+state.waterTemp.toFixed(1)+' °C · 남은 설탕 '+residue(b).toFixed(1)+' g';
    } else if (bead) {
      const liquid=node('Liquid0');
      liquid.scale.y=lab.level(0)-lab.base(0).y; liquid.position.y=liquid.scale.y/2;
      puddle.visible=state.overflow>0;
      const r=Math.min(.6,.29+state.overflow*.012); puddle.scale.set(r,1,r*.8);
      drops.forEach((drop,i)=>{
        drop.visible=state.stream>0;
        const phase=(now*.002+i/drops.length)%1;
        drop.position.set(.04,.64-(.64-lab.level(0))*phase*phase,-.10);
      });
      reading='소금 '+b.salt.toFixed(1)+' g · 물 '+b.water.toFixed(1)+' mL · '+pct.toFixed(1)+' %';
    } else reading=state.depth>0?'잠긴 길이 '+(100*state.depth).toFixed(1)+' cm':'부표를 비커에 넣으세요';
    const lines=[reading];
    if (state.overflow>0) lines.push(warning);
    if (state.spilledGrams>.001) lines.push('쟁반에 흘린 양 '+state.spilledGrams.toFixed(1)+' g');
    if (lines.length===1) lines.push('관찰 기록 '+state.saved.entries.filter(Boolean).length+' / '+state.saved.entries.length);
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    if (drag) {
      const p=node(drag.part).position;
      bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera); frame=requestAnimationFrame(render);
  }
  frame=requestAnimationFrame(render);
  return {setHeat:lab.setHeat,rinseBeaker:lab.rinseBeaker,refill:lab.refill,
    eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.39,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){drag=null;lab.reset();bench.showHand(null);bench.setHighlights(highlights,null);options.onHint?.(q==='solute-type'?'비교하려면 소금과 설탕을 서로 다른 비커에 같은 양씩 넣으세요.':q==='concentration'?'소금을 넣고 주사기로 물을 더해 작은 부표의 높이를 비교하세요.':guide);},
    dispose(){cancelAnimationFrame(frame);unbind();effects.removeFromParent();model.removeFromParent();bag.dispose();lab.dispose();bench.dispose();},
  };
}
export const mountG5SolDissolve3D=(canvas,options)=>mount(canvas,'dissolve',options);
export const mountG5SolType3D=(canvas,options)=>mount(canvas,'solute-type',options);
export const mountG5SolTemp3D=(canvas,options)=>mount(canvas,'temperature',options);
export const mountG5SolConc3D=(canvas,options)=>mount(canvas,'concentration',options);
export const mountG5SolCompare3D=(canvas,options)=>mount(canvas,'compare',options);
