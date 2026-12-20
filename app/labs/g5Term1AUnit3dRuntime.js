import {exhibitMesh, loadToolModel, mountToolModel} from './toolModel.js';
import { liveInstrument } from './benchTools.js';
import { finishTray,prepareStone } from './g5FieldKit.js';
import { experimentLoop, moving } from './experimentLoop.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp, lessons, record, strataHint } from '../physics/g5Term1AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';
import { createObservations } from './g5StrataObservations.js';
import { createTank } from './g5StrataTank.js';
import { capacity, sandDensities, speedOptions } from '../physics/g5Sediment.js';

import { createGeology } from './g5StrataGeology.js';
import { createPhysicsBenchWorld } from './labPhysicsBench3d.js';

const toolsByQuest={
  deposition:['Cup0','Cup1','Cup2'], layers:[],
  grains:[], mold:['Shell','Cover'], clues:['Brush'],
};
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);

async function mount(canvas,quest,options={}) {
  const loader=new GLTFLoader();
  const [{scene:model},brush]=await Promise.all([
    loader.loadAsync('/models/g5-strata-'+quest+'.glb'),
    quest==='clues' ? loadToolModel(loader,'/models/fossil-brush.glb') : null,
  ]);
  const tank=quest==='deposition';
  const bounds=tank ? new THREE.Box3(vec(-1.30,0,-.77),vec(1.30,.96,.83))
    : new THREE.Box3(vec(-1.56,0,-1.40),vec(1.56,1.34,.87));
  const bench=await createMatterWorkshop(canvas,bounds,
    {direction:tank?vec(0,6,6.7):vec(.65,5,6.7),minZoom:.13,maxPolar:1.565,station:true,boardY:1.07});
  const effects=new THREE.Group();
  bench.scene.add(model,effects);
  const node=id=>model.getObjectByName(id) ?? effects.getObjectByName(id);
  const targets=[],highlights={},homes={};
  function register(id) {
    homes[id]=node(id).position.clone();
    bench.preparePart(node(id),id,targets,highlights);
  }
  finishTray(bench,node('Tray'),effects);
  if(quest==='clues'){
    node('Brush').position.set(1.35,.13,.054);
    mountToolModel(bench,node('Brush'),brush);
  }
  toolsByQuest[quest].forEach(register);
  const [title,guide]=lessons[quest];
  const board=tank ? null : bench.createWallBoard(0,1.07,-1.33,3.34,.72);
  // The short material names need to fill their labels even on a phone.
  // Keep the workshop's ownership and disposal of the mesh and texture.
  function plaque(label,x,y,z,width) {
    const bg='#173348', height=.16;
    const {mesh}=bench.createPlaque(label,bg,x,y,z,width,height,-1.04);
    const tex=mesh.material.map, canvas=tex.image;
    canvas.width=Math.round(128*width/height);
    canvas.height=128;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=bg;
    ctx.fillRect(0,0,canvas.width,128);
    ctx.fillStyle='#ffffff';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='bold 102px "Malgun Gothic", sans-serif';
    ctx.fillText(label,canvas.width/2,64,canvas.width-18);
    tex.needsUpdate=true;
    return mesh;
  }
  const move=(id,p)=>node(id).position.copy(p);
  const home=id=>move(id,homes[id]);
  const geology=quest==='layers' || quest==='grains';
  const physics=tank ? null : await createPhysicsBenchWorld({
    bounds:{xMin:-1.52,xMax:1.52,zMin:-1.05,zMax:.80},
  });
  const createActivity=tank ? createTank : geology ? createGeology : createObservations;
  const stone=tank?null:await prepareStone(bench);
  const readout=liveInstrument(canvas);
  const specimens=quest==='grains' ? await Promise.all(
    ['mudstone','sandstone','conglomerate','limestone'].map(id=>exhibitMesh(bench,id))
  ) : [];
  const activity=createActivity(
    {quest,specimens,stone,node,move,home,vec,plaque,options,bench,effects,targets,highlights,physics,register});

  let state,held=null,lastStep,lastSave,dirty=false,undo,turn=0,viewIndex=0;
  const maxHeight=quest==='layers'?1.18:.96;
  const target=vec(),hit=vec(),offset=vec(),plane=new THREE.Plane();
  function refresh(message) {
    if (tank) canvas.toggleAttribute('data-strata-cup-held', Boolean(held && held!=='Hand'));
    const reading=activity.view(state,held);
    const lines=[message || reading,'기록 '+state.entries.filter(Boolean).length+' / '+state.entries.length];
    board?.(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    readout(reading);
  }
  function publish(message) {
    state=record(quest,state);
    dirty=false;
    lastSave=performance.now();
    refresh(message);
    if(message || !held) options.onHint?.(message || strataHint(quest,state));
    // Runtime changes between frames must never mutate React's saved snapshot.
    options.onChange?.(structuredClone(state));
  }

  // Integrate at input boundaries too, so movement or a change of speed
  // cannot retroactively redirect a pour or accelerate previous frames.
  function tick() {
    const now=performance.now(),dt=(now-lastStep)/1000;
    lastStep=now;
    if (!document.hidden) {
      physics?.stepFixed(dt);
      if (activity.step?.(state,dt)) dirty=true;
    }
  }
  function drag(ray) {
    if (!held || !ray.ray.intersectPlane(plane,hit)) return;
    tick();
    hit.add(offset);
    const old=target.clone();
    target.set(clamp(hit.x,-1.36,1.36),clamp(hit.y,.08,maxHeight),clamp(hit.z,-.66,.68));
    activity.drag(state,held,target,old);
    refresh();
  }
  function release(cancelled,e) {
    if(e){
      const r=canvas.getBoundingClientRect();
      cancelled ||= e.clientX<r.left || e.clientY<r.top || e.clientX>r.right || e.clientY>r.bottom;
    }
    if (!held) return;
    tick();
    let message=activity.release(state,held,target,cancelled);
    if(cancelled){
      if(undo){
        if(tank)activity.resume(undo.value,(performance.now()-undo.time)/1000);
        state=undo.value;
        activity.reset(state);
      }
      message='이번 동작을 취소했어요. 다른 기록은 유지돼요.';
    }
    undo=null;
    held=null;
    bench.showHand(null);
    if(!cancelled && quest==='mold' && (state.stage===3 || state.ready))message=undefined;
    publish(message);
  }
  function changeHeight(direction) {
    if (!held || held==='Hand') return;
    tick();
    const old=target.clone();
    target.y=clamp(target.y+direction*.04,.08,maxHeight);
    if(activity.limitHeight)target.y=activity.limitHeight(held,target);
    if (activity.height) activity.height(state,held,target.y-old.y,target);
    else activity.drag(state,held,target,old);
    offset.y+=target.y-old.y;
    refresh();
  }
  function heightKey(e) {
    if (!held || !['KeyQ','KeyE'].includes(e.code)) return;
    e.preventDefault();
    changeHeight(e.code==='KeyE'?1:-1);
  }
  function heightWheel(e) {
    if (!held || !e.shiftKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    changeHeight(-Math.sign(e.deltaY));
  }
  window.addEventListener('keydown',heightKey);
  canvas.addEventListener('wheel',heightWheel,{capture:true,passive:false});
  const handlers={
    nearby:true,checkpoint:()=>()=>release(true),
    onItemAdjust(dx,dy){
      if(!held)return;
      if(Math.abs(dy)>0)changeHeight(-dy*.115);
      turn+=dx;
      const steps=Math.trunc(turn/12);
      for(let i=0;i<Math.abs(steps);i++) handlers.onItemWheel(Math.sign(steps)*100);
      turn-=steps*12;
    },
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick) {
      tick();
      if (dirty) publish();
      const id=pick.part;
      turn=0;
      // Hold one transaction for pours, swirls and contact tools. Keep unrelated
      // running timers (settling and curing) independent of a cancelled grip.
      undo=(tank || quest==='mold' && state.stage!==3 || quest==='clues' || id.startsWith('Rock'))?
        {value:structuredClone(state),time:performance.now()}:null;
      const mode=activity.start(state,id,pick);
      if (mode==='locked') return {mode:'locked',cursor:'idle'};
      held=id;
      target.copy(node(id).position);
      const normal=vec(0,1,0);
      if (mode==='vertical') {
        bench.camera.getWorldDirection(normal);
        normal.y=0;
        normal.normalize();
      }
      plane.setFromNormalAndCoplanarPoint(normal,pick.point);
      offset.copy(target).sub(pick.point);
      refresh();
    },
    onItemMove:drag,onItemUp:release,
    onItemWheel(delta) {
      tick();
      if (!activity.wheel?.(held,delta)) return false;
      refresh();
      return true;
    },
  };
  let unbind;
  function bind() {
    unbind?.();
    unbind=bindPointerController(canvas,bench.cameraRig,targets,handlers);
    options.onHandMode?.('idle');
    bench.setHighlights(highlights,null);
  }
  function interrupt() {
    release(true);
    if (dirty) publish();
    bind();
  }
  function visibilityChanged() {
    if (document.hidden) interrupt();
    lastStep=performance.now();
  }
  window.addEventListener('blur',interrupt);
  document.addEventListener('visibilitychange',visibilityChanged);
  function reset(saved) {
    held=undo=null;
    viewIndex=0;
    bind();
    lastStep=performance.now();
    state=record(quest,saved);
    for (const id of Object.keys(homes)) {home(id);node(id).rotation.set(0,0,0);}
    activity.reset(state);
    bench.showHand(null);
    publish();
  }
  function animate() {
    const wasSinking=state.sinking?.length;
    tick();
    // Surface gestures are provisional until release. Cancel restores the bed.
    if (dirty && held) {
      refresh();
      dirty=false;
    } else if (dirty) {
      if (lastStep-lastSave>=250 || (wasSinking && !state.sinking.length)
          || (state.ready && !state.pressBefore)) publish();
      else refresh();
    }
    if (held && held!=='Hand') {
      const p=node(held).position;
      bench.showHand({x:p.x+.06,y:p.y+.09,z:p.z+.06,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);

  }
  reset(options.initialValue);
  return experimentLoop(bench,animate,()=>held || dirty || state.stage===3 || state.sinking?.length ||
    activity.busy?.() || (physics && moving(physics.world)),
    ()=>{lastStep=performance.now();},{
    infer(i,answer) {if (!held && activity.infer) publish(activity.infer(state,i,answer));},
    setSandDensity(density) {
      if (!tank || held || state.remaining[1]!==capacity || !sandDensities.includes(density)) return;
      state.sandDensity=density;
      publish();
    },
    setSpeed(speed) {
      if (!tank || held || !speedOptions.includes(speed)) return;
      tick();
      state.speed=speed;
      publish();
    },
    eyeLevel(){bench.cameraRig.setView(tank
      ? {azimuth:0,polar:1.13,distanceRatio:.56,targetWorld:{x:0,y:.23,z:-.22}}
      : {azimuth:.12,polar:1.47,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    overhead(){bench.cameraRig.setView({azimuth:0,polar:.24,distanceRatio:.49,targetWorld:{x:0,y:.24,z:-.22}});},
    closeView(){
      const views={
        deposition:[[0,.35,-.22,.55,1.29],[0,.19,-.22,.52,.265],[0,.18,.45,.806,.98]],
        layers:[[0,.51,.14,.697,1.47],[-.76,.39,.22,.36,1.26],[.79,.49,.22,.375,1.25]],
        grains:[[-.75,.23,-.23,.49,.54],[.715,.23,-.23,.49,.54],[0,.205,.36,.58,.84]],
        mold:[[0,.25,-.217,.198,.41],[.88,.219,-.217,.192,.58],[.44,.253,-.217,.528,1.044]],
        clues:[[-.89,.25,-.195,.283,.31],[0,.25,-.195,.283,.31],[.89,.25,-.195,.283,.31]]
      }[quest];
      const [x,y,z,distanceRatio,polar]=views[viewIndex++%views.length];
      bench.cameraRig.setView({azimuth:0,polar,distanceRatio,targetWorld:{x,y,z}});
    },
    resetCamera(){viewIndex=0;bench.cameraRig.reset();},
    resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){
      if (tank) canvas.removeAttribute('data-strata-cup-held');

      unbind();
      window.removeEventListener('blur',interrupt);
      document.removeEventListener('visibilitychange',visibilityChanged);
      window.removeEventListener('keydown',heightKey);
      canvas.removeEventListener('wheel',heightWheel,true);
      activity.dispose?.();
      physics?.dispose();
      bench.dispose([model,effects]);
    },
  });
}
export const mountG5StrataDeposition3D=(canvas,options)=>mount(canvas,'deposition',options);
export const mountG5StrataLayers3D=(canvas,options)=>mount(canvas,'layers',options);
export const mountG5StrataGrains3D=(canvas,options)=>mount(canvas,'grains',options);
export const mountG5StrataMold3D=(canvas,options)=>mount(canvas,'mold',options);
export const mountG5StrataClues3D=(canvas,options)=>mount(canvas,'clues',options);
export { mountG5LightVisibility3D, mountG5LightStraight3D, mountG5LightReflection3D,
  mountG5LightRefraction3D, mountG5LightLens3D } from './g5Light3dRuntime.js';
