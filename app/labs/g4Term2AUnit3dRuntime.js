import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { lessons, record, labelsFor, accepts, planets, lunarFeature, moonPhase,
  extendPointers, diameterRatio, protectionScore } from '../physics/g4Term2AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const dt=1/120;
const fixed=RAPIER.RigidBodyType.Fixed, dynamic=RAPIER.RigidBodyType.Dynamic;
const zero={x:0,y:0,z:0};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const family=quest.startsWith('pond-')?'eco':'sky';
  const model=(await new GLTFLoader().loadAsync('/models/g4-'+family+'-'+quest+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(
    new THREE.Vector3(-1.55,0,-1.42),new THREE.Vector3(1.55,1.35,.88)),
    {direction:new THREE.Vector3(.45,6.5,6.7),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const node=id=>model.getObjectByName(id);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  const box=RAPIER.ColliderDesc.cuboid;
  world.createCollider(box(1.49,.031,.75).setTranslation(0,.047,0));
  const {rows,title,guide}=lessons[quest], labels=labelsFor(quest);
  const items=new Map(), zones=new Map(), targets=[], highlights={}, falling=new Map();
  const board=bench.createWallBoard(0,1.05,-1.40,2.65,.58);
  const hint=message=>options.onHint?.(message);
  const plaque=(label,x,y,z,width)=>bench.createPlaque(label,'#294f60',x,y,z,width,.092,-.68);
  let state=record(quest,options.initialValue), held=null, frame, age=0, date='', time='';
  for(const [, ,id,label] of rows) {
    if(zones.has(id)) continue;
    const p=node(id).position.clone();
    if(id==='North') {
      const north=extendPointers(node('Dipper5').position,node('Dipper6').position);
      p.set(north.x,p.y,north.z);
    }
    zones.set(id,p);
    const bin=id==='Abiotic'||id==='Biotic';
    const narrow=id.startsWith('Orbit')||id.startsWith('Link');
    const width=bin?.70:narrow?.14:.30;
    world.createCollider(box(width/2,.016,narrow?.065:.105).setTranslation(p.x,p.y-.016,p.z));
    if(bin) for(const side of [-1,1]) {
      world.createCollider(box(.012,.045,.19).setTranslation(p.x+side*.34,p.y+.036,p.z));
    }
    if(id!=='North' && quest!=='moon-surface') {
      plaque(label,p.x,p.y+.08,p.z-(narrow?.085:.14),narrow?.17:.34);
    }
  }
  function addItem(id,label) {
    const mesh=node(id), home=mesh.position.clone();
    const bounds=new THREE.Box3().setFromObject(mesh);
    const half=bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
    const offset=bounds.getCenter(new THREE.Vector3()).sub(home);
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(home.x,home.y,home.z)
      .lockRotations().setCcdEnabled(true));
    const shape=planets.includes(id)?RAPIER.ColliderDesc.ball(half.y):
      box(half.x,half.y,half.z).setTranslation(offset.x,offset.y,offset.z);
    world.createCollider(shape.setSensor(id==='Lens').setFriction(.75).setRestitution(0),rb);
    items.set(id,{id,mesh,home,rb,bottom:home.y-bounds.min.y});
    bench.preparePart(mesh,id,targets,highlights);
    plaque(label,home.x,.148,.65,rows.length>6?.28:.38);
  }
  for(const [id,label] of rows) addItem(id,label);
  if(quest==='moon-surface') addItem('Lens','확대경');
  if(quest==='planet-map') plaque('지름 비교대',1.04,.19,-.52,.56);
  if(quest==='pond-food-web') plaque('나방',-.36,.18,-.67,.22);
  const water=node('Pool');
  if(quest==='pond-protection') water.material=water.material.clone();
  const branch=node('Branch');
  branch?.traverse(m=>{if(m.isMesh) m.material=m.material.clone();});
  function visuals() {
    if(quest==='pond-protection') {
      const progress=protectionScore(state.entries)/3;
      water.material.color.setRGB(.30-.25*progress,.28+.23*progress,.12+.56*progress);
      node('Litter').visible=!state.entries.Bin;
      node('BankReeds').scale.y=state.entries.Deck?1.55:.30;
    }
    if(branch) {
      for(const id of ['Arrow0','Arrow1','Arrow2']) for(const mat of highlights[id]) {
        if(state.ready) {mat.emissive.setHex(0xffaa33);mat.emissiveIntensity=.8;}
      }
      branch.traverse(m=>{if(m.isMesh){m.material.emissive.setHex(0xffbb44);m.material.emissiveIntensity=state.ready?.75:0;}});
    }
    if(quest==='planet-map') node('Comparison').visible=Boolean(state.entries.Earth && state.entries.Jupiter);
  }
  function publish(message) {
    const lines=[message,'관찰 기록 '+Object.keys(state.entries).length+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    visuals();
    options.onChange?.(state);
  }
  function mark(id,value) {
    if(state.entries[id]) return;
    state=record(quest,{entries:{...state.entries,[id]:value}});
    publish(labels[id]+' · '+value);
  }
  function move(item,p,type) {
    item.rb.setBodyType(type,true);
    item.rb.setTranslation(p,true);
    item.rb.setLinvel(zero,true);
    if(item.rb.isKinematic()) item.rb.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
  }
  function landing(id) {
    const zone=rows.find(row=>row[0]===id)[2], p=zones.get(zone).clone();
    const peers=rows.filter(row=>row[2]===zone);
    p.x+=(peers.findIndex(row=>row[0]===id)-(peers.length-1)/2)*.26;
    p.y+=items.get(id).bottom;
    return p;
  }
  function closest(p) {
    return [...zones].sort((a,b)=>distance(a[1],p)-distance(b[1],p))[0];
  }
  function release(item,p) {
    const {id}=item, [zone,center]=closest(p);
    if(id==='Lens') {
      const near=distance(p,center)<.31;
      move(item,near?{x:center.x,y:.37,z:center.z}:item.home,fixed);
      if(near) {
        const feature=lunarFeature({rim:zone==='Crater',darkPlain:zone==='Mare'});
        node(feature).scale.setScalar(1.18);
        mark('Inspect'+feature,feature==='Mare'?'주변보다 어둡고 평평해요':'둥근 테두리 안이 움푹해요');
      }
      return;
    }
    const radius=quest==='planet-map'?.13:quest==='pond-components'?.34:.24;
    if(distance(p,center)>radius || !accepts(quest,id,zone,state.entries) || (id==='Plan' && !(date && time))) {
      move(item,item.home,fixed);
      hint(id==='Plan'?'관찰 날짜와 시간을 정하고 다음 달 칸에 놓아요.':guide);
      return;
    }
    const drop=landing(id);
    drop.y=Math.max(drop.y+.20,p.y);
    move(item,drop,dynamic);
    falling.set(id,id==='Plan'?date+' · '+time:rows.find(row=>row[0]===id)[3]);
  }
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), hit=new THREE.Vector3();
  const offset=new THREE.Vector3(), target=new THREE.Vector3();
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id=>{bench.setHighlights(highlights,id);visuals();},
    onItemDown(pick,ray) {
      if(state.entries[pick.part] || falling.has(pick.part)) return {mode:'orbit',cursor:'orbit'};
      held=items.get(pick.part);
      held.startPosition=held.mesh.position.clone();
      plane.constant=-pick.point.y;
      ray.ray.intersectPlane(plane,hit);
      offset.copy(held.mesh.position).sub(hit);
      target.copy(held.mesh.position);target.y=.52;
      move(held,target,RAPIER.RigidBodyType.KinematicPositionBased);
    },
    onItemMove(ray) {
      if(!held || !ray.ray.intersectPlane(plane,hit)) return;
      target.x=THREE.MathUtils.clamp(hit.x+offset.x,-1.42,1.42);
      target.z=THREE.MathUtils.clamp(hit.z+offset.z,-.70,.69);
    },
    onItemUp(cancelled) {
      if(held) {
        if(cancelled) {
          const p=held.startPosition;
          move(held,p,fixed);
        } else release(held,target);
      }
      held=null;bench.showHand(null);
    }
  });
  function step() {
    for(const {rb} of items.values()) {rb.resetForces(true);rb.resetTorques(true);}
    if(held) held.rb.setNextKinematicTranslation(target);
    world.step();
    for(const item of items.values()) item.mesh.position.copy(item.rb.translation());
    for(const [id,observation] of falling) {
      const item=items.get(id), p=landing(id);
      if(item.mesh.position.y>p.y+.008 || Math.abs(item.rb.linvel().y)>.10) continue;
      falling.delete(id);
      move(item,p,fixed);
      mark(id,observation);
    }
  }
  function setAge(value) {
    age=value;
    const phase=moonPhase(age);
    node('DisplayRotor').rotation.z=phase.angle;
    hint('음력 '+(Math.floor(age)+1)+'일 · 밝게 보이는 면 약 '+Math.round(phase.illuminated*100)+'%');
  }
  function reset(saved) {
    held=null;falling.clear();bench.showHand(null);
    state=record(quest,saved);
    date='';time='';
    for(const item of items.values()) move(item,state.entries[item.id]?landing(item.id):item.home,fixed);
    if(quest==='moon-surface') for(const zone of zones.keys()) node(zone).scale.setScalar(state.entries['Inspect'+zone]?1.18:1);
    if(quest==='moon-calendar') setAge(0);
    bench.setHighlights(highlights,null);
    publish(state.ready?'모든 관찰을 기록했어요.':'표본을 집어 관찰을 시작해요.');
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){step();acc-=dt;}
    if(held) bench.showHand({x:target.x+.05,y:target.y+.13,z:target.z+.06,pose:'grab'});
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);
  frame=requestAnimationFrame(animate);
  return {
    action(id,value) {
      if(id==='age') setAge(Number(value));
      if(id==='date') date=value;
      if(id==='time') time=value;
      if(id==='compare') {
        if(state.entries.Earth && state.entries.Jupiter) mark('Compare','목성의 지름은 지구의 약 '+Math.round(diameterRatio)+'배');
        else hint('먼저 지구와 목성을 궤도에 놓아요.');
      }
    },
    resetCamera:bench.cameraRig.reset,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.31,z:0}});},
    resetApparatus(){reset();options.onReset?.();hint(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model]);}
  };
}

export const mountG4SkyMoonSurface3D=(canvas,options)=>mount(canvas,'moon-surface',options);
export const mountG4SkyMoonCalendar3D=(canvas,options)=>mount(canvas,'moon-calendar',options);
export const mountG4SkyPlanetMap3D=(canvas,options)=>mount(canvas,'planet-map',options);
export const mountG4SkyPolaris3D=(canvas,options)=>mount(canvas,'polaris-route',options);
export const mountG4EcoComponents3D=(canvas,options)=>mount(canvas,'pond-components',options);
export const mountG4EcoRoles3D=(canvas,options)=>mount(canvas,'pond-roles',options);
export const mountG4EcoFoodWeb3D=(canvas,options)=>mount(canvas,'pond-food-web',options);
export const mountG4EcoProtection3D=(canvas,options)=>mount(canvas,'pond-protection',options);
