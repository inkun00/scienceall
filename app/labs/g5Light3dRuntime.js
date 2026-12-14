import { liveInstrument } from './benchTools.js';
import { makeOpticalKit } from './g5OpticalKit.js';
import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip } from './gripSweep.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g5Term1AUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, bindSafePointerController, syncMeshFromBody,
  createResourceBag, STEP } from './labPhysicsBench3d.js';

const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const floorY = .078;
const railX=(id,x)=>id==='Screen'?s.clamp(x,.086,1.229):s.clamp(x,-1.195,-.235);
const lensScreen = {hx:.021,hy:.265,hz:.27,y:.425};
const underside=id=>id.startsWith('Gate')?.23:id==='Screen'?.275:id==='Mirror'?.185:id==='Target'?.11:.089;
const supportRadius=.026;
const adjustable=q=>q==='straight' || q==='visibility' || q==='reflection';
const minHeight=id=>floorY+(id==='Block'?.242:Math.max(.11,underside(id)+.006));
const bounds = {xMin:-1.46,xMax:1.46,zMin:-.73,zMax:.73};
const rad = Math.PI/180;
const up = v(0,1,0);
// A fixed observer keeps the experiment independent of the inspection camera.
const eye = v(.29,.40,.79);
const quat = (yaw,pitch=0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,pitch,'YXZ'));
const box = (hx,hy,hz,x=0,y=0,z=0) => RAPIER.ColliderDesc.cuboid(hx,hy,hz).setTranslation(x,y,z);
const angle = cosine => Math.acos(THREE.MathUtils.clamp(cosine,-1,1))/rad;

// All distances are metres. Optical surfaces use the same colliders as solid contact.
function cast(origin,dir,surfaces) {
  const ray = new RAPIER.Ray(origin,dir);
  let nearest;
  for (const [id,collider] of surfaces) {
    const hit = collider.castRayAndGetNormal(ray,10,false);
    if (!hit || hit.timeOfImpact < .00001 || hit.timeOfImpact >= (nearest?.distance ?? Infinity)) continue;
    nearest = {id,distance:hit.timeOfImpact,normal:v().copy(hit.normal),
      point:origin.clone().addScaledVector(dir,hit.timeOfImpact)};
  }
  return nearest;
}

const volume = new THREE.Box3(v(bounds.xMin,floorY,bounds.zMin),v(bounds.xMax,1.4,bounds.zMax));
// Detail41 (the fill) meets the idealized front interface at z=0.
const tankVolume = new THREE.Box3(v(-.725,.125,-.63),v(.725,.335,0));
function boundary(origin,dir,region=volume) {
  // Starting on the interface must select the far wall of the transmitted medium.
  const start=origin.clone().addScaledVector(dir,.00001);
  return new THREE.Ray(start,dir).intersectBox(region,v()) ?? origin.clone();
}

export async function createLightApparatus(q,options={}) {
  if (!['visibility','straight','reflection','refraction','lens'].includes(q)) throw new RangeError('Unknown light quest '+q);
  const physics=await createPhysicsBenchWorld({gravity:-9.81,floorY,bounds});
  const items={}, walls=[], gateSlabs=[];
  let sample;
  function part(id,home,shapes,{yaw=0,directional=false,stand=false,lockX=false}={}) {
    const result=physics.addDynamicBody({...home,shape:shapes[0],mass:.15,lockAxisX:lockX,
      lockRotations:!directional,restitution:0,linearDamping:4});
    const {body,collider}=result;
    if (directional && q!=='straight') body.setEnabledRotations(false,true,false,true);
    const surfaces=[collider,...shapes.slice(1).map(shape=>physics.world.createCollider(shape.setMass(.01),body))];
    const foot=stand && physics.world.createCollider(RAPIER.ColliderDesc.ball(.027)
      .setTranslation(0,floorY+.027-home.y,0).setMass(.005).setFriction(0),body);
    items[id]={...result,home,surfaces,foot,directional,initialYaw:yaw};
    return items[id];
  }
  function lamp(id,home,yaw=0) {
    const axis=new THREE.Quaternion().setFromAxisAngle(v(0,0,1),Math.PI/2);
    const barrel=(x,radius,length)=>RAPIER.ColliderDesc.cylinder(length/2,radius)
      .setTranslation(x,0,0).setRotation(axis);
    return part(id,home,[barrel(0,.089,.24),barrel(.12,.105,.045),barrel(.146,.081,.009)],
      {yaw,directional:true,stand:true});
  }
  function wall(id,x,y,z,hx,hy,hz) {
    walls.push([id,physics.addStaticBox(x,y,z,hx,hy,hz)]);
  }
  if (q==='visibility') {
    lamp('Lamp',v(-1.10,.32,.38));
    part('Block',v(-.10,.33,-.40),[box(.025,.24,.175)]);
    wall('Back',.78,.32,-.55,.49,.24,.02);
    wall('Right',1.27,.32,-.18,.02,.24,.38);
    wall('BoxFloor',.78,.10,-.18,.5,.02,.39);
    // The GLB stone is a 9-sided, 5-band surface of revolution.
    const vertices=[];
    for (let j=0;j<=5;j++) for (let i=0;i<9;i++) {
      const r=Math.sin(j*Math.PI/5), a=i*2*Math.PI/9;
      vertices.push(.15*r*Math.cos(a),-.16*Math.cos(j*Math.PI/5),.13*r*Math.sin(a));
    }
    sample=physics.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(vertices)).setTranslation(.86,.32,0));
  } else if (q==='straight') {
    lamp('Lamp',v(-1.23,.48,0));
    [.35,.59,.39].forEach((y,i)=>{
      const id='Gate'+i,shapes=[];
      for (const sign of [-1,1]) shapes.push(box(.0215,.095,.235,0,sign*.135,0),box(.0215,.04,.097,0,0,sign*.138));
      const gate=part(id,v((i-1)*.60,y,0),shapes,{stand:true,lockX:true});
      gate.surfaces.forEach(c=>gateSlabs.push([id,c]));
    });
    part('Screen',v(1.24,.48,0),[box(.02,.275,.28)],{stand:true});
  } else if (q==='reflection' || q==='refraction') {
    lamp('Laser',v(-.23,.30,.54),Math.atan2(.54,.23));
    if (q==='reflection') {
      part('Mirror',v(0,.30,-.017),[box(.475,.185,.017),box(.485,.19,.006,0,0,-.023)],{directional:true,stand:true});
      part('Target',v(.55,.30,.56),[box(.085,.11,.0135)],{stand:true});
    } else {
      wall('TankBottom',0,.10,-.32,.74,.02,.32);
      for (const sign of [-1,1]) {
        wall('TankSide',sign*.74,.24,-.32,.006,.12,.32);
        wall('TankEnd',0,.24,-.32+sign*.32,.74,.12,.006);
      }
    }
  } else {
    for (const z of [-.24,.24]) wall('Rail',0,.13,z,1.30,.03,.02);
    for (const x of [-1.28,1.28]) wall('Stop',x,.16,0,.03,.08,.29);
    wall('Stand',0,.129,0,.03,.051,.03);
    const vertices=[];
    for (let j=0;j<=16;j++) for (let i=0;i<28;i++) {
      const r=Math.sin(j*Math.PI/16),a=i*2*Math.PI/28;
      vertices.push(.065*r*Math.cos(a),-.24*Math.cos(j*Math.PI/16),.24*r*Math.sin(a));
    }
    physics.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(vertices)).setTranslation(0,.42,0));
    part('Emitter',v(-1.16,.42,0),[box(.12,.089,.089),box(.02,.20,.20,.15),box(.055,.015,.255,0,-.245)]);
    part('Screen',v(.36,lensScreen.y,0),[box(lensScreen.hx,lensScreen.hy,lensScreen.hz)]);
    for (const item of Object.values(items)) item.body.setEnabledTranslations(true,false,false,true);
  }

  let state,target,transfer=[],pending;
  const pos=id=>v().copy(items[id].body.translation());
  const rotation=id=>new THREE.Quaternion().copy(items[id].body.rotation());
  const emitter=id=>{
    const dir=v(1).applyQuaternion(rotation(id)).normalize();
    return {dir,origin:pos(id).addScaledVector(dir,.1505)};
  };
  function trace() {
    const rays=[],spots=[];
    const result={rays,spots,sampleIntensity:0,observation:null};
    const segment=(kind,from,to,intensity=1)=>rays.push({kind,from,to,intensity});
    const spot=(hit,intensity=1,radius=.026)=>spots.push({...hit,intensity,radius});
    function finish(message,entry,text=message) {
      result.message=message;
      if (entry!=null) result.observation={index:entry,text};
      return result;
    }
    if(!state.powered){
      result.off=true;
      return finish('광원 꺼짐 · 기구를 배치하고 광원을 켜 보세요.');
    }
    if (q==='visibility') {
      const {origin,dir}=emitter('Lamp');
      const behind=cast(origin,dir,[['Sample',sample],...walls]);
      const panel=[['Block',items.Block.collider]];
      const block=cast(origin,dir,panel);
      const intercepted=block && block.distance<(behind?.distance??Infinity);
      // A lit facet can scatter light only into its outward hemisphere. Trace
      // the unobstructed path first, so a panel across a miss earns no credit.
      const towardEye=behind && eye.clone().sub(behind.point).normalize();
      const facesEye=behind?.id==='Sample' && towardEye.dot(behind.normal)>1e-5;
      const obstacle=facesEye && cast(behind.point,towardEye,
        [...walls,...items.Lamp.surfaces.map(c=>['Lamp',c])]);
      const hidden=obstacle && obstacle.distance<behind.point.distanceTo(eye);
      result.eye=eye.clone();
      result.eyeIntensity=0;
      let start=origin,intensity=1;
      if (intercepted) {
        segment('incident',origin,block.point);
        spot(block);
        if (!state.translucent) return facesEye && !hidden
          ? finish('가림판이 표본으로 가는 빛을 막아요',1)
          : finish('판을 치우고 눈 쪽 표본 면에 빛을 맞추세요');
        start=block.point;
        intensity=.38;
      }
      segment('incident',start,behind?.point??boundary(start,dir),intensity);
      if (behind) spot(behind,intensity);
      if (behind?.id!=='Sample') return finish('빛이 빗나감');
      result.sampleIntensity=intensity*Math.max(0,-dir.dot(behind.normal));
      if (!facesEye) return finish('빛이 닿은 면이 눈 쪽을 향하지 않아요');
      const stop=hidden?obstacle.point:eye;
      const inView=cast(behind.point,towardEye,panel);
      const crossesPanel=inView && inView.distance<behind.point.distanceTo(stop);
      start=behind.point;
      intensity=result.sampleIntensity;
      if (crossesPanel) {
        segment('scattered',start,inView.point,intensity);
        spot(inView,intensity);
        if (!state.translucent) return finish('가림판이 눈으로 가는 반사광을 막아요',hidden?null:1);
        intensity*=.38;
        start=inView.point;
      }
      segment('scattered',start,stop.clone(),intensity);
      if (hidden) {
        spot(obstacle,intensity);
        return finish('표본과 눈 사이가 가려졌어요');
      }
      result.eyeIntensity=intensity;
      return intercepted || crossesPanel
        ? finish('반투명판을 거쳐 눈에 빛이 약하게 닿아요')
        : finish('표본에서 반사된 빛이 눈에 닿아 보여요',0);
    }
    if (q==='straight') {
      const {origin,dir}=emitter('Lamp');
      let hit=cast(origin,dir,[...gateSlabs,['Screen',items.Screen.collider]]);
      // The telescoping supports move with the frames and can intercept a low ray.
      for (const id of ['Gate0','Gate1','Gate2','Screen']) {
        const center=pos(id),height=center.y-underside(id)-floorY;
        if (height<=0) continue;
        center.y=floorY+height/2;
        const pole=new RAPIER.Cylinder(height/2,supportRadius);
        const touch=pole.castRayAndGetNormal(new RAPIER.Ray(origin,dir),center,quat(0),10,false);
        if (touch && touch.timeOfImpact<(hit?.distance??Infinity)) {
          hit={id:'Support',distance:touch.timeOfImpact,normal:v().copy(touch.normal),
            point:origin.clone().addScaledVector(dir,touch.timeOfImpact)};
        }
      }
      segment('incident',origin,hit?.point??boundary(origin,dir));
      result.gates=[0,1,2].map(i=>{
        const p=pos('Gate'+i);
        return [-.0215,.0215].every(dx=>{
          const t=(p.x+dx-origin.x)/dir.x;
          return t>0 && t<(hit?.distance??Infinity) &&
            Math.abs(origin.y+t*dir.y-p.y)<.04 && Math.abs(origin.z+t*dir.z-p.z)<.041;
        });
      });
      if (hit) spot(hit,1,.009);
      if (hit?.id==='Support') return finish('빛이 받침대에서 멈췄어요');
      if (hit?.id.startsWith('Gate')) return finish((Number(hit.id.at(-1))+1)+'번 구멍판에서 멈췄어요');
      const skipped=result.gates.indexOf(false);
      if (!hit) return finish(skipped<0?'세 구멍은 통과했어요. 스크린을 옮겨 보세요':'빛이 스크린을 빗나갔어요');
      if (Math.abs(hit.normal.x)<.99) return finish('빛이 스크린 옆면에 닿았어요');
      if (skipped>=0) return finish('스크린에 닿았지만 '+(skipped+1)+'번 구멍을 지나지 않았어요');
      return finish('세 구멍을 지나 스크린에 닿았어요',0);
    }
    if (q==='reflection') {
      const {origin,dir}=emitter('Laser');
      const targetSurface=[['Target',items.Target.collider]];
      const hit=cast(origin,dir,[['Mirror',items.Mirror.collider],['Backing',items.Mirror.surfaces[1]],...targetSurface]);
      const end=hit?.point??boundary(origin,dir);
      segment('incident',origin,end);
      const normal=v(0,0,1).applyQuaternion(rotation('Mirror')).normalize();
      if (hit?.id!=='Mirror' || hit.normal.dot(normal)<.999 || dir.dot(normal)>=0) {
        spot(hit??{id:'Boundary',point:end,normal:dir.clone().negate()});
        if (hit?.id==='Target') return finish('반사되기 전에 빛받이에 닿았어요');
        return finish((state.diffuse?'마분지':'거울')+' 앞면에 빛을 비추세요');
      }
      result.normal={point:end,dir:normal};
      result.incidence=angle(-dir.dot(normal));
      const reflected=dir.clone().reflect(normal);
      if (!state.diffuse) result.reflection=angle(reflected.dot(normal));
      const outgoing=state.diffuse?Array.from({length:7},(_,i)=>normal.clone().applyAxisAngle(up,(i-3)*65*rad/3)):[reflected];
      const receivers=[...targetSurface,...items.Laser.surfaces.map(c=>['Laser',c])];
      outgoing.forEach(d=>{
        const next=cast(end,d,receivers),point=next?.point??boundary(end,d);
        const intensity=state.diffuse?1/7:1;
        segment(state.diffuse?'diffuse':'reflected',end,point,intensity);
        spot(next??{id:'Boundary',point,normal:d.clone().negate()},intensity);
      });
      if (state.diffuse) return finish('난반사 · 빛이 여러 방향으로 퍼져요');
      const receiver=spots[0],onTarget=receiver.id==='Target' && Math.abs(receiver.normal.z)>.999;
      const arrival=onTarget?'빛받이에 닿음':receiver.id==='Target'?'빛받이 옆면':
        receiver.id==='Laser'?'광원에 막힘':'빛받이 빗나감';
      return finish('입사각 '+result.incidence.toFixed(1)+'° = 반사각 '+result.reflection.toFixed(1)+'° · '+arrival,onTarget?0:null);
    }
    if (q==='refraction') {
      const {origin,dir}=emitter('Laser'), inside=state.underwater;
      dir.normalize();
      const n=s.media[state.medium].n,n1=inside?n:1,n2=inside?1:n;
      const path=s.lightPath(state.medium,inside)+' · ';
      const normal=v(0,0,inside?-1:1),cosI=-dir.dot(normal);
      if (transfer.length) return finish(path+'광원을 옮기고 있어요');
      const t=-origin.z/dir.z,hit=origin.clone().addScaledVector(dir,t).setZ(0);
      const valid=cosI>0 && t>0 && (inside?tankVolume:volume).containsPoint(origin) &&
        tankVolume.containsPoint(hit) && Math.abs(hit.x)<tankVolume.max.x;
      if (!valid) {
        const edge=new THREE.Ray(origin,dir).intersectBox(tankVolume,v());
        segment('incident',origin,edge??boundary(origin,dir));
        return finish(path+'수조 앞면을 향해 빛을 비추세요');
      }
      segment('incident',origin,hit);
      result.normal={point:hit,dir:normal};
      const ratio=n1/n2,k=1-ratio*ratio*(1-cosI*cosI);
      const reflected=dir.clone().reflect(normal);
      result.incidence=angle(cosI);
      result.criticalAngle=n1>n2?Math.asin(n2/n1)/rad:null;
      // A float32 body orientation can straddle the critical angle by a few ulps.
      const critical=n1>n2 && Math.abs(k)<5e-7;
      result.tir=!critical && k<0;
      const cosT=n1===n2?cosI:critical?0:Math.sqrt(Math.max(0,k));
      const power=n1===n2?0:cosT===0?1:.5*(((n1*cosI-n2*cosT)/(n1*cosI+n2*cosT))**2+
        ((n1*cosT-n2*cosI)/(n1*cosT+n2*cosI))**2);
      result.reflectance=power;
      if (power>0) {
        const end=boundary(hit,reflected,inside?tankVolume:volume);
        const source=cast(hit,reflected,items.Laser.surfaces.map(c=>['Laser',c]));
        if (source && source.distance<hit.distanceTo(end)) end.copy(source.point);
        segment('reflected',hit,end,power);
      }
      if (result.tir) return finish(path+'입사각 '+result.incidence.toFixed(1)+'° · 전반사 발생! (임계각 '+result.criticalAngle.toFixed(1)+'° 초과)');
      const transmitted=dir.clone().multiplyScalar(ratio).addScaledVector(normal,ratio*cosI-cosT).normalize();
      segment('transmitted',hit,boundary(hit,transmitted,inside?volume:tankVolume),1-power);
      result.refraction=angle(cosT);
      const trial={medium:state.medium,underwater:inside,incidence:result.incidence,refraction:result.refraction};
      result.trial=trial;
      const note=critical?' · 임계각':n1===n2?' · 꺾이지 않아요':'';
      return finish(path+s.angleReading(trial)+note,s.waterTrialSlot(trial));
    }

    // The collimated beam stays coaxial and fits inside the lens at every rail position.
    const f=state.concave?-s.focalLength:s.focalLength, source=pos('Emitter'),screen=pos('Screen');
    const axisY=.42,aperture=.17;
    result.distance=screen.x-lensScreen.hx;
    const surfaces=[['Screen',items.Screen.collider],...walls];
    for (let i=0;i<13;i++) {
      const a=i*2*Math.PI/12,r=i===12?0:aperture;
      const start=source.clone().add(v(.17,r*Math.cos(a),r*Math.sin(a)));
      const lens=v(0,start.y,start.z);
      segment('incident',start,lens);
      const dir=v(1,-(lens.y-axisY)/f,-lens.z/f).normalize();
      const hit=cast(lens,dir,surfaces);
      segment('refracted',lens,hit?.point??boundary(lens,dir));
    }
    // The 13 lines sample a continuous beam. Even if every rim ray misses,
    // the interior still lights the paper. Clip the projected disk to its face.
    const center=v(result.distance,axisY,0);
    result.spotRadius=aperture*Math.abs(1-result.distance/f);
    result.irradiance=1/Math.max(.01,result.spotRadius)**2;
    const dy=Math.abs(screen.y-axisY)-lensScreen.hy,dz=Math.abs(screen.z)-lensScreen.hz;
    result.clipped=Math.max(dy,dz)+result.spotRadius>0;
    result.focused=!result.clipped && !state.concave && result.spotRadius<=.006;
    if (Math.hypot(Math.max(0,dy),Math.max(0,dz))>result.spotRadius) return finish('빛이 받이판을 벗어났어요');
    spot({id:'Screen',point:center,normal:v(-1)},Math.min(1,result.irradiance/10000),result.spotRadius);
    const mode=state.concave?(result.clipped?'오목 · 판 밖까지 퍼짐':'오목 · 퍼짐'):
      result.focused?'볼록 · 초점 부근':result.distance<f?'볼록 · 모임':'볼록 · 다시 퍼짐';
    return finish(mode+' · 거리 '+(100*result.distance).toFixed(1)+' cm · 반지름 '+(100*result.spotRadius).toFixed(1)+' cm',
      result.focused?0:null);
  }
  function publish(index,text,measured=false) {
    const entries=[...state.saved.entries];
    if (index!=null) entries[index]=text;
    const poses={};
    for (const [id,item] of Object.entries(items)) {
      const {x,y,z}=id==='Laser' && transfer.length?transfer.at(-1):item.body.translation();
      poses[id]={x,y,z,yaw:item.yaw,pitch:item.pitch,extension:item.extension};
    }
    const legacy=q==='visibility'?{lamp:poses.Lamp.z,block:poses.Block.z}:
      q==='straight'?{heights:[0,1,2].map(i=>poses['Gate'+i].y)}:
      q==='lens'?{distance:poses.Screen.x-.021}:{x:poses.Laser.x};
    const {translucent,diffuse,medium,underwater,concave}=state;
    if (q==='refraction') {
      legacy.trials=[...state.saved.trials];
      legacy.rereadWater=state.saved.rereadWater;
      if (index!=null) legacy.trials[index]=state.optics.trial;
    }
    const {powered}=state;
    let recent=state.saved.recent;
    if(measured && powered && !transfer.length){
      const reading=s.opticalReading(q,state.optics);
      recent=[reading,...recent].slice(0,4);
    }
    state.saved={...s.record(q,{...legacy,entries,recent,powered}),poses,translucent,diffuse,medium,underwater,concave};
    options.onChange?.(state.saved);
  }
  function observe() {
    state.optics=trace();
    state.message=state.optics.message;
  }
  function commit() {
    const obs=state.optics.observation;
    publish(obs?.index,obs?.text,true);
  }
  // A quick flick can end before the first physics tick. Finish the pull
  // against the real colliders, then read the resting beam, never its sweep.
  function finishPending() {
    while (pending) step(STEP);
  }
  function release(save=true) {
    if (!state?.held) return;
    if (!save) return reset(state.saved,true);
    pending={id:state.held,ticks:0};
    state.held=null;
  }
  function adjustFoot(item) {
    if (!item.foot) return;
    const com=item.body.localCom();
    const local=v(0,.027-item.extension,0).applyQuaternion(new THREE.Quaternion().copy(item.body.rotation()).invert());
    item.foot.setTranslationWrtParent(local.add(v(com.x,0,com.z)));
  }
  function reset(saved,rollback=false) {
    target=pending=null;
    transfer=[];
    state={saved:s.record(q,saved),powered:saved?.powered!==false,held:null,translucent:saved?.translucent===true,
      diffuse:saved?.diffuse===true,concave:saved?.concave===true,underwater:q==='refraction' && saved?.underwater===true,
      medium:[0,1,2].includes(saved?.medium)?saved.medium:0};
    for (const [id,item] of Object.entries(items)) {
      const home=item.home.clone(),p=saved?.poses?.[id];
      if (saved) {
        if (q==='straight' && id.startsWith('Gate')) home.y=state.saved.heights[Number(id.at(-1))];
        if (q==='visibility') home.z=id==='Lamp'?state.saved.lamp:state.saved.block;
        if (id==='Laser') home.x=state.saved.x;
        if (q==='lens' && id==='Screen' && Number.isFinite(saved.distance)) home.x=saved.distance+.021;
      }
      if (p && [p.x,p.y,p.z].every(Number.isFinite)) home.copy(p);
      // The aperture stands have a fixed rail station, including after reload.
      if (q==='straight' && id.startsWith('Gate')) home.x=item.home.x;
      if (q==='lens') {
        // Older saves could leave either carriage off the rail or beyond the lens.
        home.set(railX(id,home.x),item.home.y,0);
      }
      item.yaw=item.directional && Number.isFinite(p?.yaw)?p.yaw:item.initialYaw;
      item.pitch=item.directional && Number.isFinite(p?.pitch)?p.pitch:0;
      item.extension=Number.isFinite(p?.extension)?p.extension:home.y-(state.underwater ? .12:floorY);
      physics.pullBodyToward(item.body,null);
      item.body.setTranslation(home,true);
      item.body.setRotation(quat(item.yaw,item.pitch),true);
      item.body.setLinvel(v(),true);
      item.body.setAngvel(v(),true);
      adjustFoot(item);
    }
    physics.world.propagateModifiedBodyPositionsToColliders();
    observe();
    if (rollback) state.saved=saved;
    else publish();
  }
  function grab(id) {
    if (!items[id] || transfer.length) return false;
    release(false);
    finishPending();
    state.held=id;
    target=pos(id);
    return true;
  }
  function move(point) {
    if (!state.held || ![point.x,point.y,point.z].every(Number.isFinite)) return;
    target=physics.clampToBounds(point,.03);
    const id=state.held;
    if (q==='straight' && id.startsWith('Gate')) target.x=items[id].home.x;
    if (q==='straight' || options.directGrip && adjustable(q)) target.y=s.clamp(target.y,minHeight(id),.94);
    if (q==='refraction') {
      target.z=state.underwater?s.clamp(target.z,-.63,-.005):Math.max(.005,target.z);
      if (state.underwater) target.x=s.clamp(target.x,-.735,.735);
    }
    if (q==='lens') { target.x=railX(id,target.x); target.y=items[id].home.y; target.z=0; }
    if(options.directGrip) {
      // Clear the bench rail with the barrel during a lateral transfer.
      // The support still collides with the rail and the solver seats it again.
      const grip=target.clone();
      if(id==='Laser' && !state.underwater && Math.max(grip.z,pos(id).z)>bounds.zMax-.20)
        grip.y=Math.max(grip.y,floorY+.14+.105+.006);
      sweepGrip(physics,items[id].body,grip);
    }
  }
  // Yaw is about world +Y. Pitch raises the local +X nozzle.
  function aim(id,yaw,pitch=0) {
    const item=items[id];
    if (!item?.directional || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
    if (!state.held && !transfer.length) pending={id,ticks:0};
    item.yaw=yaw;
    item.pitch=q==='straight'?s.clamp(pitch,-Math.PI/3,Math.PI/3):0;
  }
  function rotate(id,deltaYaw,deltaPitch=0) {
    if (items[id]) aim(id,items[id].yaw+deltaYaw,items[id].pitch+deltaPitch);
  }
  function flipSide() {
    if (q!=='refraction' || transfer.length) return;
    release(false);
    finishPending();
    const p=pos('Laser'),inside=!state.underwater;
    const z=(inside?-1:1)*s.clamp(Math.abs(p.z),.22,.43),x=s.clamp(p.x,-.54,.54);
    // Lift over the glass, cross, then lower the instrument onto its foot.
    transfer=[v(p.x,.72,p.z),v(x,.72,z),v(x,.30,z)];
    state.underwater=inside;
    items.Laser.extension=.30-(inside ? .12:floorY);
    aim('Laser',-items.Laser.yaw);
    observe();
    publish();
  }
  function changeMode(key) {
    release(false);
    finishPending();
    if (key==='medium') state.medium=(state.medium+1)%s.media.length;
    else state[key]=!state[key];
    observe();
    if (key==='medium') publish(undefined,undefined,true);
    else commit();
  }
  function step(dt=STEP) {
    physics.stepFixed(dt,()=>{
      if (pending) {
        const {id,freeObservation}=pending, body=items[id].body;
        pending.ticks++;
        if (target && (pos(id).distanceTo(target)<.001 || pending.ticks>=60 ||
            (pending.ticks>=6 && v().copy(body.linvel()).length()<.002))) {
          // The last fraction of a millimetre is visible on the optical
          // bench. Seat the carriage on its mark only within the clear rail.
          if(q==='lens' && pos(id).distanceTo(target)<.001)body.setTranslation(target,true);
          physics.pullBodyToward(body,null);
          body.setLinvel(v(),true);
          target=null;
          pending.ticks=0;
        }
        if (!target && pending.ticks>=6) {
          const still=Object.values(items).every(({body})=>
            v().copy(body.linvel()).length()<.01 && v().copy(body.angvel()).length()<.001);
          if (still || pending.ticks>=100) {
            pending=null;
            if (still && q==='refraction') {
              // Finish the last few thousandths of a degree of a free turn.
              // A lamp blocked by a wall must keep its actual orientation.
              const goal=quat(items[id].yaw);
              if (rotation(id).normalize().angleTo(goal)<.005*rad) {
                body.setRotation(goal,true);
                physics.world.propagateModifiedBodyPositionsToColliders();
              }
            }
            observe();
            if (still && !freeObservation) commit();
            else publish(undefined,undefined,still);
          }
        }
      }
      for (const [id,item] of Object.entries(items)) {
        if (item.directional) {
          const error=quat(item.yaw,item.pitch).multiply(rotation(id).invert());
          if (error.w<0) error.set(-error.x,-error.y,-error.z,-error.w);
          item.body.setAngvel(v(error.x,error.y,error.z).multiplyScalar(26).clampLength(0,5),true);
        }
        if ((state.held??pending?.id)===id && target) {
          if (q==='straight' || options.directGrip && item.foot && adjustable(q)) item.extension=Math.max(.10,Math.min(pos(id).y,target.y)-floorY);
          physics.pullBodyToward(item.body,target);
        }
        adjustFoot(item);
      }
      if (transfer.length) {
        const goal=transfer[0];
        physics.pullBodyToward(items.Laser.body,goal);
        if (pos('Laser').distanceTo(goal)<.006) {
          transfer.shift();
          if (!transfer.length) {
            // The fixture may still be falling into place. Log the final ray
            // once it rests, separately from a pupil's two water trials.
            physics.pullBodyToward(items.Laser.body,null);
            pending={id:'Laser',ticks:0,freeObservation:true};
          }
        }
      }
    });
    observe();
    return state.optics;
  }
  reset(options.initialValue);
  return {physics,items,busy:()=>pending || transfer.length,get state(){return state;},step,trace,grab,move,release,aim,rotate,reset,
    togglePower:()=>changeMode('powered'),toggleBlocker:()=>changeMode('translucent'),toggleSurface:()=>changeMode('diffuse'),
    cycleMedium:()=>changeMode('medium'),toggleSide:flipSide,toggleLens:()=>changeMode('concave'),
    dispose:physics.dispose};
}

// Build only this station's presets. Every close-up follows its own
// instrument after it moves and faces the receiving side of the surface.
export function opticalViews(q,meshes,light,point=v(0,.30,0)){
  const source=meshes[light].position;
  return {
    visibility:()=>[[0,.28,.54,...source],[.38,.36,.83,.845,.305,-.015],[2.24,.217,1.25,...eye]],
    straight:()=>[[-.67,.45,1.04,-.55,meshes.Gate0.position.y,0],[-.68,.56,1.13,.22,.46,0],
      [-1.15,.37,1.24,...meshes.Screen.position]],
    reflection:()=>[[0,.46,.056,...point],[-2.78,.218,1.08,...meshes.Target.position],[.38,.285,.59,...source]],
    refraction:()=>[[0,.475,.055,...point],[.436,.493,1.21,.10,.277,-.23],[.158,.316,.58,...source]],
    lens:()=>[[-.73,.345,1.09,0,.42,0],[-1.05,.334,1.29,meshes.Screen.position.x,.42,0],
      [0,.524,.30,.60,.207,.174]]
  }[q]();
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g5-light-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.5,0,-.74),v(1.5,.88,.74)),
    {direction:v(q==='reflection' ? .65 : -2.2,5,6.7),padding:1.04,minPolar:.001,minZoom:.132,maxPolar:1.57,
      minAzimuth:-Math.PI,maxAzimuth:Math.PI,station:true,boardY:1.03});
  bench.scene.add(model);
  const lab=await createLightApparatus(q,{...options,directGrip:true});
  const bag=createResourceBag(),effects=new THREE.Group();
  bench.scene.add(effects);
  const node=id=>model.getObjectByName(id),targets=[],highlights={},meshes={},supports={};
  function trackModelResources() {
    model.traverse(mesh=>{
      if (!mesh.isMesh) return;
      bag.track(mesh.geometry);
      for (const material of [].concat(mesh.material)) bag.track(material);
    });
  }
  trackModelResources();
  // The movable gates now have individual telescoping supports.
  if (q==='straight') for (const id of ['Detail10','Detail16','Detail22']) node(id).visible=false;
  if (q==='lens') node('Emitter').attach(node('Detail7'));
  if (q==='reflection') node('Mirror').attach(node('Detail37'));
  if (q==='reflection' || q==='refraction') {
    // The fixed protractor marks cannot measure angles at a moving hit point.
    for (let i=1;i<=35;i++) node('Detail'+i).visible=false;
  }
  const readout=liveInstrument(canvas);
  const kit=await makeOpticalKit({q,node,bench,effects,eye,bag,lab});
  const supportGeo=bag.track(new THREE.CylinderGeometry(1,1,1,12));
  const supportMat=bag.track(new THREE.MeshStandardMaterial({color:0x626e74,metalness:.3,roughness:.55}));
  for (const [id,item] of Object.entries(lab.items)) {
    meshes[id]=node(id);
    bench.preparePart(meshes[id],id,targets,highlights);
    if (item.foot) {
      supports[id]=new THREE.Mesh(supportGeo,supportMat);
      effects.add(supports[id]);
    }
  }
  kit.switch.traverse(m=>{if(m.isMesh)m.userData.part='Power';});
  let concaveGlass;
  if (q==='lens') {
    const post=node('Detail9');
    post.position.y=.129;
    post.scale.y*=.102/.18;
    const shoe=new THREE.Mesh(bag.track(new THREE.BoxGeometry(.11,.03,.51)),supportMat);
    shoe.position.y=-.245;
    const stem=new THREE.Mesh(supportGeo,supportMat);
    stem.scale.set(supportRadius,.141,supportRadius);
    stem.position.y=-.1595;
    meshes.Emitter.add(shoe,stem);
    const stops=bag.track(new THREE.BoxGeometry(.06,.16,.58));
    for (const x of [-1.28,1.28]) {
      const stop=new THREE.Mesh(stops,supportMat);
      stop.position.set(x,.16,0);
      effects.add(stop);
    }
    // Revolve the two inward-curving faces around the optical axis.
    const profile=[];
    for (const sign of [-1,1]) for (let i=0;i<=16;i++) {
      const r=(sign<0?i:16-i)/16;
      profile.push(new THREE.Vector2(.24*r,sign*(.012+.028*r*r)));
    }
    const glass=bag.track(node('Detail8').material.clone());
    glass.side=THREE.DoubleSide;
    concaveGlass=new THREE.Mesh(bag.track(new THREE.LatheGeometry(profile,48)),glass);
    concaveGlass.rotation.z=-Math.PI/2;
    concaveGlass.position.copy(node('Detail8').position);
    effects.add(concaveGlass);
  }
  const [title,guide,labels]=s.lessons[q];
  const board=bench.createWallBoard(0,1.03,-1.33,3.2,.69);
  function pool(geometry,count) {
    bag.track(geometry);
    return Array.from({length:count},()=>{
      const material=bag.track(new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide}));
      const mesh=new THREE.Mesh(geometry,material);
      effects.add(mesh);
      return mesh;
    });
  }
  const beams=pool(new THREE.CylinderGeometry(1,1,1,8),q==='lens'?26:q==='reflection'?8:q==='visibility'?4:3);
  const patches=pool(new THREE.CircleGeometry(1,64),q==='lens'?1:q==='reflection'?7:q==='visibility'?4:2);
  if (q==='lens') {
    bench.renderer.localClippingEnabled=true;
    const {y,hy,hz}=lensScreen;
    patches[0].material.clippingPlanes=[
      new THREE.Plane(v(0,1,0),hy-y), new THREE.Plane(v(0,-1,0),hy+y),
      new THREE.Plane(v(0,0,1),hz), new THREE.Plane(v(0,0,-1),hz),
    ];
  }
  const arrows=['visibility','reflection','refraction'].includes(q)?pool(new THREE.ConeGeometry(.02,.064,12),beams.length):[];
  const arcs=['reflection','refraction'].includes(q)?[0,1].map(()=>{
    const geometry=bag.track(new THREE.BufferGeometry());
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(75),3));
    const arc=new THREE.Line(geometry,bag.track(new THREE.LineBasicMaterial({color:0xffdb53})));
    arc.frustumCulled=false;
    effects.add(arc);
    return arc;
  }):[];
  const normalGeometry=bag.track(new THREE.BufferGeometry().setFromPoints([v(0,0,-.26),v(0,0,.26)]));
  const normal=new THREE.Line(normalGeometry,bag.track(new THREE.LineDashedMaterial({
    color:0xffdb53,dashSize:.032,gapSize:.018})));
  normal.computeLineDistances();
  effects.add(normal);
  const faceAxis=v(0,0,1);
  // A small halo keeps the concentrated light visible at the focal plane.
  const scorch=new THREE.Mesh(bag.track(new THREE.PlaneGeometry(.055,.055)),bag.track(new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p; void main(){float r=length(p);gl_FragColor=vec4(1.,.32,.035,.75*(1.-smoothstep(.06,.5,r)));}',
  })));
  effects.add(scorch);
  const sample=q==='visibility'?node('Sample'):null;
  const litFacet=sample && new THREE.PointLight(0xffd575,0,.14);
  if (litFacet) effects.add(litFacet);
  const liquid=q==='refraction'?node('Detail41'):null;
  if (liquid) {
    tankVolume.getCenter(liquid.position);
    tankVolume.getSize(liquid.scale);
  }
  const mirror=meshes.Mirror?.material;
  const mirrorOpacity=mirror?.opacity;
  // These GLB materials are shared by other model nodes.
  for (const mesh of [sample,liquid].filter(Boolean)) mesh.material=mesh.material.clone();
  trackModelResources();
  function renderOptics(o) {
    kit.view(o,meshes,supports);
    if (concaveGlass) {
      concaveGlass.visible=lab.state.concave;
      node('Detail8').visible=!lab.state.concave;
    }
    beams.forEach((mesh,i)=>{
      const ray=o.rays[i];
      mesh.visible=Boolean(ray);
      const arrow=arrows[i];
      if (arrow) arrow.visible=false;
      if (!ray) return;
      const d=ray.to.clone().sub(ray.from),length=d.length();
      mesh.position.lerpVectors(ray.from,ray.to,.5);
      // Avoid a dotted subpixel ray on phones. Only the centerline is traced.
      const radius=q==='lens' ? .0045 : .006;
      mesh.scale.set(radius,length,radius);
      if (length) mesh.quaternion.setFromUnitVectors(up,d.divideScalar(length));
      mesh.material.color.setHex(ray.kind==='scattered'?0x46eddf:q==='visibility'?0xffbd25:ray.kind==='transmitted'?0xff9d48:0xff482f);
      mesh.material.opacity=Math.sqrt(ray.intensity);
      if (arrow && length>.16) {
        arrow.visible=true;
        arrow.position.lerpVectors(ray.from,ray.to,.64);
        arrow.quaternion.copy(mesh.quaternion);
        arrow.material.color.copy(mesh.material.color);
        arrow.material.opacity=mesh.material.opacity;
      }
    });
    patches.forEach((mesh,i)=>{
      const p=o.spots[i];
      mesh.visible=Boolean(p && p.id!=='Boundary');
      if (!p) return;
      mesh.position.copy(p.point).addScaledVector(p.normal,.002);
      mesh.quaternion.setFromUnitVectors(faceAxis,p.normal);
      mesh.scale.setScalar(Math.max(.006,p.radius));
      mesh.material.color.setHex(o.focused?0xfff5bc:0xffce55);
      mesh.material.opacity=q==='lens' ? .25+.75*Math.pow(p.intensity,.25) : Math.max(.12,Math.sqrt(p.intensity));
    });
    scorch.visible=Boolean(o.focused);
    if (o.focused) {
      scorch.position.copy(patches[0].position).addScaledVector(o.spots[0].normal,.0005);
      scorch.quaternion.copy(patches[0].quaternion);
    }
    normal.visible=Boolean(o.normal);
    if (o.normal) {
      normal.position.copy(o.normal.point);
      normal.quaternion.setFromUnitVectors(faceAxis,o.normal.dir);
    }
    arcs.forEach((arc,i)=>{
      arc.visible=q==='refraction'?(i===0?o.incidence:o.refraction)>0.1:o.reflection>0.1;
      if (!arc.visible) return;
      const {point}=o.normal;
      const dir=q==='refraction' && i===1?o.normal.dir.clone().negate():o.normal.dir;
      const outgoing=q==='refraction'?o.rays.at(-1):o.rays[1];
      const endpoints=[o.rays[0].from,outgoing.to];
      const radius=Math.min(.18,...endpoints.map(p=>p.distanceTo(point)*.8));
      const edge=endpoints[i].clone().sub(point).normalize();
      const points=arc.geometry.attributes.position,p=v();
      for (let j=0;j<points.count;j++) {
        p.lerpVectors(dir,edge,j/(points.count-1)).setLength(radius).add(point);
        points.setXYZ(j,p.x,p.y,p.z);
      }
      points.needsUpdate=true;
    });
    if (sample) {
      // Illuminate the local facet, without making the whole stone emissive.
      sample.material.color.setHex(0xb88050);
      sample.material.emissiveIntensity=0;
      litFacet.intensity=.18*o.sampleIntensity;
      const onStone=o.spots.find(p=>p.id==='Sample');
      if (onStone) litFacet.position.copy(onStone.point).addScaledVector(onStone.normal,.05);
      const block=meshes.Block.material;
      block.transparent=lab.state.translucent;
      block.opacity=lab.state.translucent ? .62 : 1;
      block.depthWrite=!lab.state.translucent;
    }
    if (liquid) {
      liquid.material.color.setHex([0x74bada,0xa797d8,0xf4f7fc][lab.state.medium]);
      liquid.material.transparent=true;
      liquid.material.opacity=[.22,.34,.045][lab.state.medium];
      liquid.material.depthWrite=false;
    }
    if (mirror) {
      mirror.color.setHex(lab.state.diffuse?0xa78560:0xb8dce4);
      mirror.roughness=lab.state.diffuse ? .98 : .12;
      mirror.opacity=lab.state.diffuse?1:mirrorOpacity;
    }
  }
  let drag=null,previous,reading,mode='move',showMode,viewIndex=0,restored,complete;
  const names={visibility:'물체와 가림판을 비교했어요. 빛이 눈까지 닿는 경로를 설명해요.',
    straight:'세 구멍을 지난 빛이 스크린에 닿았어요. 판을 움직여 다시 비교할 수 있어요.',
    reflection:'반사점을 맞췄어요. 법선 양쪽의 입사각과 반사각을 비교하세요.',
    refraction:'두 각도를 기록했어요. 물속에서 꺾인 각도를 비교하세요.',
    lens:'볼록 렌즈의 초점을 기록했어요. 받이판을 더 멀리 움직여 빛의 퍼짐도 살펴보세요.'};
  function guideForState(){
    const {saved,powered}=lab.state;
    if(!powered)return '광원이 꺼져 있어요. 기구를 옮기고 광원 위 스위치를 눌러 켜세요.';
    if(q==='refraction' && (lab.state.medium!==0 || lab.state.underwater))
      return '자유 관찰 중이에요. 최근 관찰에 빛길을 남겨요. 목표를 기록할 때는 공기에서 물로 비추세요.';
    if(saved.ready && !lab.state.optics.observation && q!=='visibility'){
      const now=lab.state.optics.message;
      return '목표 기록은 보관했어요. 지금은 '+now;
    }
    if(saved.ready)return names[q];
    if(q==='visibility'){
      if(saved.entries[1])return '빛을 막은 기록이 있어요. 가림판을 옆으로 옮겨 반사광이 눈까지 닿게 해요.';
      if(saved.entries[0])return '눈까지 닿았어요. 불투명판으로 빛이 가는 길을 가려 보세요.';
    }
    if(q==='refraction'){
      if(saved.entries[1])return '큰 입사각을 기록했어요. 공기에서 물로 10~30°로도 비춰요.';
      if(saved.entries[0])return '작은 입사각을 기록했어요. 공기에서 물로 40~65°로도 비춰요.';
    }
    return guide;
  }
  const modeHints={
    move:guide,
    turn:'광원'+(q==='reflection'?'이나 거울':'')+'을 잡고 좌우로 끌어 돌려요. 다른 기구는 끌어 옮길 수 있어요.',
    height:'기구를 위아래로 끌어 높이만 바꿔요.',
    pitch:'손전등을 위아래로 끌어 빛길을 기울여요. 구멍판과 스크린은 끌어 옮길 수 있어요.',
  };
  function setDragMode(next,notify=showMode) {
    mode=next;
    showMode=notify;
    notify?.(mode);
    options.onHint?.(mode==='move'?guideForState():modeHints[mode]);
  }
  const plane=new THREE.Plane(),hit=v();
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id==='Power'?kit.source:id),
    // Edge-on plates can be only a few pixels wide. Prefer every real hit,
    // then allow touch near the closest projected center, even in a hole.
    pickMiss(ray,e) {
      if (e.pointerType!=='touch') return;
      const r=canvas.getBoundingClientRect();
      let nearest,distance=18;
      for (const [part,mesh] of Object.entries(meshes)) {
        const p=mesh.position.clone().project(bench.camera);
        const d=Math.hypot(r.left+(1+p.x)*r.width/2-e.clientX,r.top+(1-p.y)*r.height/2-e.clientY);
        if (d<distance && Math.abs(p.z)<=1) {
          nearest={part,point:ray.ray.closestPointToPoint(mesh.position,v())};
          distance=d;
        }
      }
      return nearest;
    },
    onItemDown({part,point},ray) {
      const toggle=part==='Power';
      if(toggle)part=kit.source;
      if (!lab.grab(part)) return {mode:'orbit',cursor:'orbit'};
      options.onHint?.(mode==='move'?guideForState():modeHints[mode]);
      const origin=v().copy(lab.items[part].body.translation());
      // Looking edge-on along a gate plane makes ray/plane dragging singular.
      // From above move depth only, and from the side move height only.
      const gate=part.startsWith('Gate');
      const d=ray.ray.direction;
      const axis=!gate?'table':Math.abs(d.y)>.91?'depth':Math.abs(d.x)<.16?'height':'gate';
      plane.setFromNormalAndCoplanarPoint(axis==='gate'?v(1):up,point);
      drag={part,mode,axis,offset:origin.clone().sub(point),target:origin,toggle,travel:0};
    },
    onItemMove(ray,e,dx,dy) {
      if (!drag) return;
      drag.travel+=Math.hypot(dx,dy);
      if(drag.toggle && drag.travel<4)return;
      drag.toggle=false;
      if (adjustable(q) && (e.altKey || drag.mode==='height' || drag.axis==='height' && drag.mode==='move'))
        drag.target.y=s.clamp(drag.target.y-dy*.003,minHeight(drag.part),.94);
      else if (drag.mode==='turn' && lab.items[drag.part].directional) return lab.rotate(drag.part,-dx*.25*rad);
      else if (drag.mode==='pitch' && drag.part==='Lamp') return lab.rotate('Lamp',0,-dy*.10*rad);
      else if (ray.ray.intersectPlane(plane,hit)) {
        const height=drag.target.y;
        drag.target.copy(hit).add(drag.offset);
        if (drag.axis!=='gate') drag.target.y=height;
      }
      lab.move(drag.target);
    },
    onItemAdjust(dx,dy){
      if(!drag)return;
      drag.toggle=false;
      if(lab.items[drag.part].directional)lab.rotate(drag.part,-dx*.25*rad);
      if(q==='lens'){
        drag.target.x+=dx*.001;
        lab.move(drag.target);
      }else if(adjustable(q)){
        drag.target.y=s.clamp(drag.target.y-dy*.003,minHeight(drag.part),.94);
        lab.move(drag.target);
      }
    },
    onTilt(sign,e) {
      if (!drag) return;
      drag.toggle=false;
      if(q==='lens'){
        drag.target.x+=sign*.005;
        lab.move(drag.target);
        return;
      }
      const pitch=q==='straight' && e.shiftKey && e.type==='keydown';
      lab.rotate(drag.part,pitch?0:sign*4*rad,pitch?sign*2*rad:0);
    },
    onItemUp(cancelled){
      const toggle=drag?.toggle;
      drag=null;
      lab.release(!cancelled && !toggle);
      if(!cancelled && toggle)lab.togglePower();
      bench.showHand(null);
      bench.setHighlights(highlights,null);
      if(cancelled)options.onHint?.('이번 조작을 취소했어요. '+guideForState());
    },
  });
  function animate(now) {
    const o=lab.step((now-(previous??now))/1000);
    previous=now;
    for (const [id,mesh] of Object.entries(meshes)) {
      const item=lab.items[id];
      syncMeshFromBody(mesh,item.body);
      if (supports[id]) {
        const bottom=underside(id);
        const h=Math.max(.001,(adjustable(q)?mesh.position.y-floorY:item.extension)-bottom);
        supports[id].position.copy(mesh.position);
        supports[id].position.y-=bottom+h/2;
        supports[id].scale.set(supportRadius,h,supportRadius);
      }
    }
    renderOptics(o);
    const held=lab.state.held;
    const height=adjustable(q) && held ? '높이 '+((meshes[held].position.y-floorY)*100).toFixed(1)+' cm · ' : '';
    const live=height+s.opticalReading(q,o)+(held && o.observation?' · 놓으면 기록해요':'');
    if (reading!==live) readout(reading=live);
    // Position, material or direction can change with identical mission progress.
    // A cancelled gesture keeps the previous snapshot and its cancellation hint.
    const status=lab.state.saved;
    if(!restored || status!==complete){
      options.onHint?.(guideForState());
      restored=true;complete=status;
    }
    if (lab.state.held) {
      const p=meshes[lab.state.held].position;
      bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    const lines=[o.message,'관찰 기록 '+lab.state.saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);

  }
  return experimentLoop(bench,animate,()=>drag || moving(lab.physics.world) || lab.busy(),
    ()=>{previous=undefined;},{
    setDragMode,
    ...Object.fromEntries(['togglePower','toggleBlocker','toggleSurface','cycleMedium','toggleSide','toggleLens']
      .map(name=>[name,()=>{unbind.cancel();lab[name]();}])),
    eyeLevel(){bench.cameraRig.setView({azimuth:q==='reflection' ? .35 : -.45,polar:1.47,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    overhead(){
      bench.cameraRig.reset();
      const {aspect,fov}=bench.camera;
      const distance=.30+Math.max(1.6/aspect,1.04)/Math.tan(fov*rad/2);
      bench.cameraRig.setView({azimuth:0,polar:.001,distance,targetWorld:{x:0,y:.30,z:-.18}});
    },
    closeView(){
      const views=opticalViews(q,meshes,kit.source,lab.state.optics.normal?.point);
      const [azimuth,distanceRatio,polar,x,y,z]=views[viewIndex++%views.length];
      bench.cameraRig.setView({azimuth,distanceRatio,polar,targetWorld:{x,y,z}});
    },
    resetCamera(){viewIndex=0;bench.cameraRig.reset();},
    resetApparatus(){unbind.cancel();viewIndex=0;restored=false;drag=null;lab.reset();bench.showHand(null);bench.setHighlights(highlights,null);setDragMode('move');},
    dispose(){unbind();effects.removeFromParent();model.removeFromParent();bag.dispose();lab.dispose();bench.dispose();},
  });
}
export const mountG5LightVisibility3D=(canvas,options)=>mount(canvas,'visibility',options);
export const mountG5LightStraight3D=(canvas,options)=>mount(canvas,'straight',options);
export const mountG5LightReflection3D=(canvas,options)=>mount(canvas,'reflection',options);
export const mountG5LightRefraction3D=(canvas,options)=>mount(canvas,'refraction',options);
export const mountG5LightLens3D=(canvas,options)=>mount(canvas,'lens',options);
