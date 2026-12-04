import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term1BUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const tools={
  muscles:['Flex','Extend'],
  digestion:['Food'], breathing:['Membrane'], circulation:['Load'], excretion:['Probe'],
};
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const {clamp,lessons}=science;
const kidneySites=[-.77,0,.84];
const up=vec(0,1,0);
async function mount(canvas,q,options={}) {
  await initializePhysics();
  const model=(await new GLTFLoader().loadAsync('/models/g5-body-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.40),vec(1.55,1.32,.87)),
    {direction:vec(.48,5,6.5),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(o=>nodes.set(o.name,o));
  const node=id=>nodes.get(id);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.49,.031,.75).setTranslation(0,.047,0));
  const organs=Array.from({length:4},(_,i)=>(i-1.5)*.67);
  if(q==='digestion') for(const x of organs)
    world.createCollider(RAPIER.ColliderDesc.cylinder(.008,.20).setTranslation(x,.322,-.20));
  const targets=[],highlights={},items={};
  for(const id of tools[q]) {
    const mesh=node(id),home=mesh.position.clone();
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(home.x,home.y,home.z));
    let collider;
    if(id==='Food') collider=RAPIER.ColliderDesc.ball(.078);
    else {
      const bounds=new THREE.Box3().setFromObject(mesh);
      const half=bounds.getSize(vec()).multiplyScalar(.5),offset=bounds.getCenter(vec()).sub(home);
      collider=RAPIER.ColliderDesc.cuboid(half.x,half.y,half.z).setTranslation(offset.x,offset.y,offset.z).setSensor(true);
    }
    const shape=world.createCollider(collider,rb);
    items[id]={mesh,home,rb,shape};
    bench.preparePart(mesh,id,targets,highlights);
  }
  const board=bench.createWallBoard(0,1.03,-1.33,2.6,.50);
  const plaque=(label,x,z,w=.48,y=.12)=>bench.createPlaque(label,'#27545e',x,y,z,w,.10,-1);
  if(q==='digestion') organs.forEach((x,i)=>plaque(lessons[q][2][i],x,.13));
  if(q==='excretion') kidneySites.forEach((x,i)=>plaque(lessons[q][2][i],x,.16));
  if(q==='muscles') {plaque('굽히기',-.85,.67);plaque('펴기',-.35,.67);}
  if(q==='circulation') {
    ['폐','심장','온몸'].forEach((label,i)=>plaque(label,(i-1)*.85,-.55));
    lessons[q][2].forEach((label,i)=>plaque(label,(i-1)*.52,.65,.35));
  }
  const marker=q==='excretion'?new THREE.Mesh(new THREE.TorusGeometry(.13,.012,10,48),
    new THREE.MeshStandardMaterial({color:0xffd859})):null;
  if(marker) {marker.rotation.x=Math.PI/2;model.add(marker);}
  const [title,guide]=lessons[q];
  let state,held=null,flight=null,frame,phase=0,respPhase=0;
  const plane=new THREE.Plane(),hit=vec(),offset=vec();
  let startFlex=0;
  const change=(action,v)=>{state=science.observe(q,state,action,v);};
  const publish=()=>options.onChange?.(state);
  function refresh() {
    let reading='';
    if(q==='muscles') {
      const angle=science.elbowAngle(state.flex);
      node('Forearm').rotation.y=-(180-angle)*Math.PI/180;
      ['Flex','Extend'].forEach((id,i)=>{
        const side=i?-1:1,a=vec(-.76,.30,-.20+side*.11);
        const b=node('Forearm').localToWorld(vec(.18,.02,side*.07));
        const length=.54-.16*(i?1-state.flex:state.flex);
        const end=a.clone().add(vec(length,0,0));
        const band=node(id+'Band');
        band.position.copy(a).lerp(end,.5);band.scale.set(length/2,.033/Math.sqrt(length),.040);
        const tendon=node(id+'Tendon'),dir=b.clone().sub(end);
        tendon.position.copy(end).lerp(b,.5);tendon.scale.set(.024,dir.length(),.024);
        tendon.quaternion.setFromUnitVectors(up,dir.normalize());
      });
      reading='팔꿈치 안쪽 각도 '+angle.toFixed(0)+'°';
    } else if(q==='digestion') {
      const size=state.station<0?1:science.digestion[state.station][1];
      node('Food').scale.setScalar(.078*size);
      items.Food.shape.setRadius(.078*size);
      reading=state.station<0?'입부터 시작하세요':lessons[q][2][state.station]+' · '+science.digestion[state.station][0];
    } else if(q==='breathing') {
      const {chest,lung}=science.breath(state.stroke);
      node('Membrane').position.y=.46-.23*state.stroke;
      const skirt=node('RubberSkirt');skirt.position.y=node('Membrane').position.y;
      skirt.scale.y=Math.max(.005,.46-skirt.position.y);
      for(let i=0;i<2;i++) node('Lung'+i).scale.setScalar(Math.cbrt(lung));
      reading='흉강 부피 '+chest.toFixed(2)+'배 · 풍선 부피 '+lung.toFixed(2)+'배';
    } else if(q==='circulation') {
      node('Load').position.x=(state.load-1)*.52;
      const [heart,lung]=science.rates[state.load];
      reading=lessons[q][2][state.load]+' · 분당 심박 '+heart+'회 · 호흡 '+lung+'회';
    } else {
      marker.visible=state.site>=0;
      if(marker.visible) marker.position.set(kidneySites[state.site],.34,-.22);
      reading=science.renal[state.site]||'탐침 끝을 기관에 대세요';
    }
    const lines=[reading,'관찰 기록 '+state.entries.filter(Boolean).length+' / '+state.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
  }

  function kinematic(id) {
    const {rb,mesh}=items[id];
    rb.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    rb.setTranslation(mesh.position,true);
    rb.setNextKinematicTranslation(mesh.position);
  }
  function launch(id,i) {
    const {mesh,rb}=items[id];
    mesh.position.set(organs[i],.55,-.20);
    rb.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    rb.setTranslation(mesh.position,true);
    rb.setLinvel(vec(),true);rb.setAngvel(vec(),true);
    rb.lockRotations(true,true);
    flight={id,i};
  }
  function drag(ray) {
    if(!held || !ray.ray.intersectPlane(plane,hit)) return;
    hit.add(offset);
    const {mesh,home}=items[held];
    hit.x=clamp(hit.x,-1.34,1.34);hit.z=clamp(hit.z,-.65,.70);
    if(held==='Load') change('exercise',1+hit.x/.52);
    else if(held==='Membrane') change('breathe',(.46-hit.y)/.23);
    else if(held==='Flex'||held==='Extend') {
      const travel=clamp(hit.z-home.z,0,.34);
      mesh.position.z=home.z+travel;
      change('pull',startFlex+(held==='Flex'?1:-1)*travel/.32);
    } else mesh.position.set(hit.x,held==='Probe'?.34:.72,hit.z);
    refresh();
  }
  function release() {
    if(!held) return;
    const id=held,{mesh,home}=items[id],p=mesh.position;
    if(id==='Food') {
      const i=organs.findIndex(x=>Math.hypot(p.x-x,p.z+.20)<.22);
      if(i===state.station+1 && i>=0) launch(id,i);
      else {
        if(state.station<0) p.copy(home);else p.set(organs[state.station],.33+mesh.scale.x,-.20);
        options.onHint?.(state.station<3?'다음 정거장인 '+lessons[q][2][state.station+1]+'에 놓으세요.':guide);
      }
    } else if(id==='Probe') {
      const i=kidneySites.findIndex(x=>Math.hypot(p.x-x,p.z-.12+.22)<.24);
      if(i>=0) change('probe',i);else p.copy(home);
    } else if(!['Load','Membrane'].includes(id)) {
      mesh.rotation.set(0,0,0);p.copy(home);
    } else if(id==='Load') change('exercise',state.load);
    held=null;bench.showHand(null);refresh();publish();
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick) {
      held=pick.part;startFlex=state.flex;
      if(flight?.id===held){flight=null;kinematic(held);}
      offset.copy(node(held).position).sub(pick.point);
      const normal=held==='Membrane'?bench.camera.getWorldDirection(vec()):up.clone();
      if(held==='Membrane'){normal.y=0;normal.normalize();}
      plane.setFromNormalAndCoplanarPoint(normal,pick.point);
    },
    onItemMove:drag,onItemUp:release,
  });
  function reset(saved) {
    flight=null;held=null;state=science.record(q,saved);
    for(const [id,{mesh,home}] of Object.entries(items)) {
      mesh.position.copy(home);mesh.rotation.set(0,0,0);kinematic(id);
    }
    if(q==='digestion' && state.station>=0) node('Food').position.set(organs[state.station],.33+.078*science.digestion[state.station][1],-.20);
    bench.showHand(null);bench.setHighlights(highlights,null);refresh();publish();
  }
  let acc=0,previous;
  function animate(now) {
    const dt=Math.min(.08,(now-(previous??now))/1000);
    previous=now;acc+=dt;
    while(acc>=world.timestep) {
      for(const [id,{rb,mesh}] of Object.entries(items)) {
        rb.resetForces(true);rb.resetTorques(true);
        if(flight?.id!==id) {rb.setNextKinematicTranslation(mesh.position);rb.setNextKinematicRotation(mesh.quaternion);}
      }
      world.step();acc-=world.timestep;
      if(flight) {
        const {id,i}=flight,{mesh,rb}=items[id];mesh.position.copy(rb.translation());
        const equilibrium=.33+mesh.scale.x;
        if(Math.abs(mesh.position.y-equilibrium)<.004 && Math.abs(rb.linvel().y)<.014) {
          change('land',i);flight=null;refresh();
          mesh.position.y=equilibrium;kinematic(id);publish();
        }
      }
    }
    if(q==='circulation') {
      const [heart,lung]=science.rates[state.load];
      phase+=dt*heart/60;respPhase+=dt*lung/60;
      const pulse=1+.14*Math.max(0,Math.sin(phase*2*Math.PI))**3;
      node('Heart').scale.set(.16*pulse,.15*pulse,.13*pulse);
      node('Lungs').scale.setScalar(1+.10*Math.sin(respPhase*2*Math.PI));
      for(let i=0;i<8;i++){
        const t=(phase*.85+i)%8,k=Math.floor(t);
        node('Cell'+i).position.copy(node('Route'+k).position).lerp(node('Route'+((k+1)%8)).position,t-k);
      }
    }
    if(held) {
      const p=node(held).position;bench.showHand({x:p.x+.055,y:p.y+.07,z:p.z+.055,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.39,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model]);},
  };
}
export { mountG5SolDissolve3D, mountG5SolType3D, mountG5SolTemp3D, mountG5SolConc3D,
  mountG5SolCompare3D } from './g5Solutions3dRuntime.js';
export const mountG5BodyMuscles3D=(canvas,options)=>mount(canvas,'muscles',options);
export const mountG5BodyDigestion3D=(canvas,options)=>mount(canvas,'digestion',options);
export const mountG5BodyBreathing3D=(canvas,options)=>mount(canvas,'breathing',options);
export const mountG5BodyCirculation3D=(canvas,options)=>mount(canvas,'circulation',options);
export const mountG5BodyExcretion3D=(canvas,options)=>mount(canvas,'excretion',options);
