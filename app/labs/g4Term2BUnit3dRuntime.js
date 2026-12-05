import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { accepts, flux, lessons, observation, record } from '../physics/g4Term2BUnit3d.js';
import { coastalLevel, TIME_ACCELERATION } from '../physics/g4CoastalBasin3d.js';
import { createCoastalApparatus } from './g4CoastalApparatus3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const timestep=1/120;
const {Fixed,Dynamic,KinematicPositionBased}=RAPIER.RigidBodyType;
const zero={x:0,y:0,z:0};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const lesson=lessons[quest];
  const model=(await new GLTFLoader().loadAsync('/models/g4-climate-'+lesson.model+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(
    new THREE.Vector3(-1.55,0,-1.42),new THREE.Vector3(1.55,1.35,.88)),
    {direction:new THREE.Vector3(.45,6.5,6.7),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const node=id=>model.getObjectByName(id);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=timestep;
  function support(x,y,z,width,height,depth) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(width/2,height/2,depth/2).setTranslation(x,y,z));
  }
  support(0,.047,0,2.98,.062,1.50);
  const zones=new Map(),sites=new Map(),items=new Map(),targets=[],highlights={},falling=new Map();
  const plaque=(label,x,y,z,width)=>bench.createPlaque(label,'#294f60',x,y,z,width,.092,-.68);
  const board=bench.createWallBoard(0,1.05,-1.40,2.72,.58);
  const bins=Object.keys(lesson.zones).length===2;
  for (const [id,label] of Object.entries(lesson.zones)) {
    const p=node(id).position;
    zones.set(id,p);
    support(p.x,p.y-.015,p.z,bins?1.16:.72,.03,bins?.32:.40);
    if (bins) {
      for (const side of [-1,1]) support(p.x+side*.57,p.y+.035,p.z,.02,.07,.32);
      support(p.x,p.y+.035,p.z-.15,1.16,.07,.02);
    }
    plaque(label,p.x,p.y+.052,p.z+.18,bins?.64:.46);
  }
  function addItem(id,label) {
    const mesh=node(id),home=mesh.position.clone(),bounds=new THREE.Box3().setFromObject(mesh);
    const half=bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
    const offset=bounds.getCenter(new THREE.Vector3()).sub(home);
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(home.x,home.y,home.z)
      .lockRotations().setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(half.x,half.y,half.z)
      .setTranslation(offset.x,offset.y,offset.z).setFriction(.8),rb);
    items.set(id,{id,mesh,home,rb,bottom:home.y-bounds.min.y});
    bench.preparePart(mesh,id,targets,highlights);
    if(quest==='rising-sea') {
      bench.addGrabHitbox(mesh,.22,.23,.15,id,targets);
      targets.at(-1).position.set(.035,.14,0);
    }
    plaque(label,home.x,.14,home.z+.16,id==='Probe'?.31:.55);
  }
  for (const [id,label] of lesson.rows) {
    addItem(id,label);
    if (quest==='human-activities') {
      const p=node('Site'+id).position;
      sites.set(id,p);
      plaque(label,p.x,.16,p.z+.14,.42);
    }
  }
  if (sites.size) addItem('Probe','CO₂ 탐침');
  let state,held=null,coastalDrag=false,frame,publishElapsed=0;
  const setCoastal=coastalState=>{
    state={...state,coastal:coastalState,level:coastalLevel(coastalState)};
    publish(lesson.guide);
  };
  const coastal=quest==='rising-sea'?createCoastalApparatus(bench,model,targets,highlights,
    ()=>state.coastal,setCoastal,message=>options.onHint?.(message)):null;
  function publish(message) {
    const lines=coastal?[
      (state.coastal.lamp?'전등 켜짐':'전등 꺼짐')+' · 모형 시간 '+TIME_ACCELERATION+'배',
      '더해진 물 '+state.coastal.seaGrams.toFixed(1)+' mL · 모형 수위 '+(Math.floor((state.level+1e-9)*10)/10).toFixed(1)+' cm',
      '침수 기록 '+Object.keys(state.entries).length+' / '+lesson.rows.length
    ]:[message,observation(quest,state) || '기록 '+Object.keys(state.entries).length+' / '+lesson.rows.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,lesson.title,lines));
    options.onChange?.(state);
  }
  function place(item,p,type) {
    item.rb.setBodyType(type,true);
    item.rb.setTranslation(p,true);
    item.rb.setLinvel(zero,true);
    if (type===KinematicPositionBased) item.rb.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
  }
  function landing(id,zone) {
    const p=zones.get(zone).clone(), peers=lesson.rows.filter(row=>row[2]===zone);
    p.x+=(peers.findIndex(row=>row[0]===id)-(peers.length-1)/2)*.34;
    p.y+=items.get(id).bottom;
    return p;
  }
  function nearest(map,p) {
    return [...map].sort((a,b)=>distance(a[1],p)-distance(b[1],p))[0];
  }
  const target=new THREE.Vector3(),hit=new THREE.Vector3(),offset=new THREE.Vector3();
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0));
  function release(cancelled) {
    if(coastalDrag) {coastalDrag=false;coastal.onUp(cancelled);return;}
    bench.showHand(null);
    if (!held) return;
    const item=held,id=item.id;
    held=null;
    if (cancelled) {
      place(item,item.home,Fixed);
      return;
    }
    if (id==='Probe') {
      const [site,p]=nearest(sites,target);
      place(item,item.home,Fixed);
      if (distance(target,p)>.30) {options.onHint?.(lesson.guide);return;}
      state=record(quest,{...state,measured:{...state.measured,[site]:true}});
      const reading=lesson.rows.find(row=>row[0]===site)[1]+' · CO₂ '+(flux[site]>0?'배출 +':'흡수 ')+flux[site]+' 모형 단위';
      publish(reading);
      options.onHint?.(reading);
      return;
    }
    const [zone,p]=nearest(zones,target);
    if (Math.abs(target.x-p.x)>(bins?.58:.36) || Math.abs(target.z-p.z)>.22 || !accepts(quest,id,zone,state)) {
      place(item,item.home,Fixed);
      options.onHint?.(lesson.guide);
      return;
    }
    const drop=landing(id,zone);
    drop.y+=.27;
    place(item,drop,Dynamic);
    falling.set(id,zone);
  }
  const finalPointer=e=>coastal?.finalPointer(e,canvas);
  if(coastal) canvas.addEventListener('pointerup',finalPointer,true);
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick,_ray,e) {
      if (coastal?.handles(pick.part)) {
        const result=coastal.onDown(pick,e.pointerId);
        coastalDrag=result?.mode!=='orbit';
        return result;
      }
      if (state.entries[pick.part] || falling.has(pick.part)) return {mode:'orbit',cursor:'orbit'};
      held=items.get(pick.part);
      plane.constant=-pick.point.y;
      offset.copy(held.mesh.position).sub(pick.point);
      target.copy(held.mesh.position);
      target.y=.66;
      place(held,target,KinematicPositionBased);
    },
    onItemMove(ray) {
      if (coastalDrag) {coastal.onMove(ray);return;}
      if (!ray.ray.intersectPlane(plane,hit)) return;
      if (!held) return;
      target.x=THREE.MathUtils.clamp(hit.x+offset.x,-1.42,1.42);
      target.z=THREE.MathUtils.clamp(hit.z+offset.z,-.70,.69);
    },
    onItemUp:release
  });
  function step() {
    if(coastal) {
      const before=state.coastal, after=coastal.step(timestep);
      if(after!==before) {
        state={...state,coastal:after,level:coastalLevel(after)};
        publishElapsed+=timestep;
        if(publishElapsed>=.24) {publishElapsed=0;publish(lesson.guide);}
      } else if(publishElapsed>0) {publishElapsed=0;publish(lesson.guide);}
    }
    for (const {rb} of items.values()) {
      rb.resetForces(true);
      rb.resetTorques(true);
    }
    if (held) held.rb.setNextKinematicTranslation(target);
    world.step();
    for (const item of items.values()) item.mesh.position.copy(item.rb.translation());
    for (const [id,zone] of falling) {
      const item=items.get(id),p=landing(id,zone);
      if (Math.abs(item.mesh.position.y-p.y)>.008 || Math.abs(item.rb.linvel().y)>.10) continue;
      falling.delete(id);
      place(item,p,Fixed);
      state=record(quest,{...state,entries:{...state.entries,[id]:zone}});
      publish(lesson.zones[zone]+'에 놓았어요.');
    }
  }
  function reset(saved) {
    coastalDrag=false;
    coastal?.reset();
    publishElapsed=0;
    held=null;
    falling.clear();
    bench.showHand(null);
    state=record(quest,saved);
    for (const item of items.values())
      place(item,state.entries[item.id]?landing(item.id,state.entries[item.id]):item.home,Fixed);
    bench.setHighlights(highlights,null);
    publish(state.ready?'조사 기록 완성':'마을 조사를 시작해요.');
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);
    previous=now;
    while (acc>=timestep) {step();acc-=timestep;}
    coastal?.render(now);
    if (held) bench.showHand({x:target.x+.05,y:target.y+.13,z:target.z+.06,pose:'grab'});
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);
  frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.31,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){reset();options.onHint?.(lesson.guide);},
    dispose(){cancelAnimationFrame(frame);canvas.removeEventListener('pointerup',finalPointer,true);unbind();world.free();bench.dispose([model]);}
  };
}

export const mountG4ClimateRecords3D=(canvas,options)=>mount(canvas,'climate-records',options);
export const mountG4ClimateActivities3D=(canvas,options)=>mount(canvas,'human-activities',options);
export const mountG4ClimateSea3D=(canvas,options)=>mount(canvas,'rising-sea',options);
export const mountG4ClimateImpacts3D=(canvas,options)=>mount(canvas,'climate-impacts',options);
export const mountG4ClimatePlan3D=(canvas,options)=>mount(canvas,'climate-plan',options);
