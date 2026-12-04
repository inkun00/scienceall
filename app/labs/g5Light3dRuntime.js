import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g5Term1AUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, bindSafePointerController, syncMeshFromBody,
  createResourceBag, STEP } from './labPhysicsBench3d.js';

const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const floorY = .078;
const bounds = {xMin:-1.46,xMax:1.46,zMin:-.73,zMax:.73};
const rad = Math.PI/180;
const indices = [1.33,1.50,1];
const up = v(0,1,0);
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
const tankVolume = new THREE.Box3(v(-.74,.10,-.64),v(.74,.36,0));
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
      part('Mirror',v(0,.30,-.017),[box(.475,.185,.017)],{directional:true,stand:true});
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
    wall('Stand',0,.18,0,.03,.09,.03);
    const vertices=[];
    for (let j=0;j<=16;j++) for (let i=0;i<28;i++) {
      const r=Math.sin(j*Math.PI/16),a=i*2*Math.PI/28;
      vertices.push(.065*r*Math.cos(a),-.24*Math.cos(j*Math.PI/16),.24*r*Math.sin(a));
    }
    physics.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(vertices)).setTranslation(0,.42,0));
    part('Emitter',v(-1.16,.42,0),[box(.12,.089,.089),box(.02,.20,.20,.15),box(.055,.015,.255,0,-.245)]);
    part('Screen',v(.36,.42,0),[box(.021,.265,.27)]);
  }

  let state,target,transfer=[],engaged=false;
  const pos=id=>v().copy(items[id].body.translation());
  const rotation=id=>new THREE.Quaternion().copy(items[id].body.rotation());
  const emitter=id=>{
    const dir=v(1).applyQuaternion(rotation(id));
    return {dir,origin:pos(id).addScaledVector(dir,.146)};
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
    if (q==='visibility') {
      const {origin,dir}=emitter('Lamp');
      const behind=cast(origin,dir,[['Sample',sample],...walls]);
      const block=cast(origin,dir,[['Block',items.Block.collider]]);
      const intercepted=block && block.distance<(behind?.distance??Infinity);
      let start=origin,intensity=1;
      if (intercepted) {
        segment('incident',origin,block.point);
        spot(block);
        if (!state.translucent) return finish('가려짐',behind?.id==='Sample'?1:null);
        start=block.point;
        intensity=.38;
      }
      segment('incident',start,behind?.point??boundary(start,dir),intensity);
      if (behind) spot(behind,intensity);
      if (behind?.id!=='Sample') return finish('빛이 빗나감');
      result.sampleIntensity=intensity*Math.max(0,-dir.dot(behind.normal));
      return intercepted?finish('반투명 통과'):finish('보임',0);
    }
    if (q==='straight') {
      const {origin,dir}=emitter('Lamp');
      const hit=cast(origin,dir,[...gateSlabs,['Screen',items.Screen.collider]]);
      segment('incident',origin,hit?.point??boundary(origin,dir));
      if (hit) spot(hit);
      const through=[0,1,2].every(i=>{
        const p=pos('Gate'+i),t=(p.x-origin.x)/dir.x;
        return t>0 && t<(hit?.distance??Infinity) && Math.abs(origin.y+t*dir.y-p.y)<=.042 &&
          Math.abs(origin.z+t*dir.z-p.z)<=.042;
      });
      if (hit?.id==='Screen' && through) return finish('세 구멍을 지나 스크린에 닿았어요',0);
      return finish(hit?.id.startsWith('Gate')?(Number(hit.id.at(-1))+1)+'번 구멍판에서 멈췄어요':'빛이 빗나감');
    }
    if (q==='reflection') {
      const {origin,dir}=emitter('Laser');
      const targetSurface=[['Target',items.Target.collider]];
      const hit=cast(origin,dir,[['Mirror',items.Mirror.collider],...targetSurface]);
      const end=hit?.point??boundary(origin,dir);
      segment('incident',origin,end);
      const normal=v(0,0,1).applyQuaternion(rotation('Mirror'));
      if (hit?.id!=='Mirror' || hit.normal.dot(normal)<.999) {
        spot(hit??{id:'Boundary',point:end,normal:dir.clone().negate()});
        return finish('거울 앞면을 향해 빛을 비추세요');
      }
      result.normal={point:end,dir:normal};
      result.incidence=angle(-dir.dot(normal));
      const reflected=dir.clone().reflect(normal);
      result.reflection=angle(reflected.dot(normal));
      const outgoing=state.diffuse?Array.from({length:7},(_,i)=>normal.clone().applyAxisAngle(up,(i-3)*65*rad/3)):[reflected];
      let onTarget=false;
      outgoing.forEach(d=>{
        const next=cast(end,d,targetSurface),point=next?.point??boundary(end,d);
        const intensity=state.diffuse?1/7:1;
        segment(state.diffuse?'diffuse':'reflected',end,point,intensity);
        spot(next??{id:'Boundary',point,normal:d.clone().negate()},intensity);
        onTarget ||= next?.id==='Target';
      });
      if (state.diffuse) return finish('난반사 · 빛이 여러 방향으로 퍼져요');
      return finish('입사각 '+result.incidence.toFixed(1)+'° = 반사각 '+result.reflection.toFixed(1)+'°',onTarget?0:null);
    }
    if (q==='refraction') {
      const {origin,dir}=emitter('Laser'), inside=state.underwater;
      const n=indices[state.medium],n1=inside?n:1,n2=inside?1:n;
      const normal=v(0,0,inside?-1:1),cosI=-dir.dot(normal);
      const t=-origin.z/dir.z,hit=origin.clone().addScaledVector(dir,t);
      const valid=!transfer.length && cosI>0 && t>0 && Math.abs(hit.x)<=.74 && hit.y>=.12 && hit.y<=.36;
      segment('incident',origin,valid?hit:boundary(origin,dir,inside?tankVolume:volume));
      if (!valid) return finish('수조 앞면을 향해 빛을 비추세요');
      const ratio=n1/n2,k=1-ratio*ratio*(1-cosI*cosI);
      const reflected=dir.clone().reflect(normal);
      result.incidence=angle(cosI);
      result.criticalAngle=n1>n2?Math.asin(n2/n1)/rad:null;
      result.tir=k<0;
      const cosT=n1===n2?cosI:Math.sqrt(Math.max(0,k));
      const power=n1===n2?0:k<0?1:.5*(((n1*cosI-n2*cosT)/(n1*cosI+n2*cosT))**2+
        ((n1*cosT-n2*cosI)/(n1*cosT+n2*cosI))**2);
      result.reflectance=power;
      if (power>0) segment('reflected',hit,boundary(hit,reflected,inside?tankVolume:volume),power);
      if (result.tir) return finish('전반사 발생! (임계각 '+result.criticalAngle.toFixed(1)+'° 초과)');
      const transmitted=dir.clone().multiplyScalar(ratio).addScaledVector(normal,ratio*cosI-cosT).normalize();
      segment('transmitted',hit,boundary(hit,transmitted,inside?volume:tankVolume),1-power);
      result.refraction=angle(cosT);
      const a=result.incidence,entry=inside || n===1?null:a>=10 && a<=30?0:a>=40 && a<=65?1:null;
      return finish('입사각 '+a.toFixed(1)+'° · 굴절각 '+result.refraction.toFixed(1)+'°',entry);
    }

    const f=state.concave?-.84:.84, source=pos('Emitter'),screen=pos('Screen');
    const impacts=[],axisY=.42,aperture=.17;
    result.distance=screen.x-.021;
    for (let i=0;i<13;i++) {
      const a=i*2*Math.PI/12,r=i===12?0:aperture;
      const start=source.clone().add(v(.17,r*Math.cos(a),r*Math.sin(a)));
      const lens=v(0,start.y,start.z);
      if (start.x>=0 || Math.hypot(lens.y-axisY,lens.z)>.24) {
        segment('incident',start,boundary(start,v(1)));
        continue;
      }
      segment('incident',start,lens);
      const dir=v(1,-(lens.y-axisY)/f,-lens.z/f).normalize();
      const hit=cast(lens,dir,[['Screen',items.Screen.collider]]);
      segment('refracted',lens,hit?.point??boundary(lens,dir));
      if (hit && hit.normal.x<-.99) impacts.push(hit.point);
    }
    if (!impacts.length) return finish('빛이 스크린을 벗어났어요');
    const center=lensImageCenter(source,result.distance,f);
    result.spotRadius=aperture*Math.abs(1-result.distance/f);
    result.irradiance=1/Math.max(.01,result.spotRadius)**2;
    result.focused=!state.concave && impacts.length===13 && result.spotRadius<=.009;
    // A partially intercepted beam leaves individual ray footprints at the paper edge.
    if (impacts.length===13) spot({id:'Screen',point:center,normal:v(-1)},Math.min(1,result.irradiance/10000),result.spotRadius);
    else impacts.forEach(point=>spot({id:'Screen',point,normal:v(-1)},.12,.009));
    return finish('거리 '+(100*result.distance).toFixed(1)+' cm · 빛 반지름 '+(100*result.spotRadius).toFixed(1)+' cm',
      result.focused?0:null);
  }

  function lensImageCenter(source,distance,f) {
    const scale=1-distance/f;
    return v(distance,.42+(source.y-.42)*scale,source.z*scale);
  }
  function publish(index,text) {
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
    state.saved={...s.record(q,{...legacy,entries}),poses,translucent,diffuse,medium,underwater,concave};
    options.onChange?.(state.saved);
  }
  function observe() {
    state.optics=trace();
    state.message=state.optics.message;
    const obs=state.optics.observation;
    if (engaged && obs && !state.saved.entries[obs.index]) publish(obs.index,obs.text);
  }
  function release(save=true) {
    if (!state?.held) return;
    physics.pullBodyToward(items[state.held].body,null);
    state.held=null;
    target=null;
    if (save) publish();
  }
  function adjustFoot(item) {
    if (!item.foot) return;
    const com=item.body.localCom();
    const local=v(0,.027-item.extension,0).applyQuaternion(new THREE.Quaternion().copy(item.body.rotation()).invert());
    item.foot.setTranslationWrtParent(local.add(v(com.x,0,com.z)));
  }
  function reset(saved) {
    release(false);
    transfer=[];
    engaged=false;
    state={saved:s.record(q,saved),held:null,translucent:saved?.translucent===true,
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
      item.yaw=Number.isFinite(p?.yaw)?p.yaw:item.initialYaw;
      item.pitch=Number.isFinite(p?.pitch)?p.pitch:0;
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
    publish();
  }
  function grab(id) {
    if (!items[id] || transfer.length) return false;
    release(false);
    engaged=true;
    state.held=id;
    target=pos(id);
    return true;
  }
  function move(point) {
    if (!state.held || ![point.x,point.y,point.z].every(Number.isFinite)) return;
    target=physics.clampToBounds(point,.03);
    const id=state.held;
    if (q==='straight' && id.startsWith('Gate')) target.x=items[id].home.x;
    if (q==='straight') target.y=s.clamp(target.y,id.startsWith('Gate')?floorY+.232:floorY+.11,.94);
    if (q==='refraction') {
      target.z=state.underwater?s.clamp(target.z,-.63,-.005):Math.max(.005,target.z);
      if (state.underwater) target.x=s.clamp(target.x,-.735,.735);
    }
    if (q==='lens') target.y=id==='Screen' ? .425 : .42;
  }
  // Yaw is about world +Y. Pitch raises the local +X nozzle.
  function aim(id,yaw,pitch=0) {
    const item=items[id];
    if (!item?.directional || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
    engaged=true;
    item.yaw=yaw;
    item.pitch=q==='straight'?s.clamp(pitch,-Math.PI/3,Math.PI/3):0;
  }
  function rotate(id,deltaYaw,deltaPitch=0) {
    if (items[id]) aim(id,items[id].yaw+deltaYaw,items[id].pitch+deltaPitch);
  }
  function flipSide() {
    if (q!=='refraction' || transfer.length) return;
    release(false);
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
    engaged=true;
    if (key==='medium') state.medium=(state.medium+1)%indices.length;
    else state[key]=!state[key];
    observe();
    publish();
  }
  function step(dt=STEP) {
    physics.stepFixed(dt,()=>{
      for (const [id,item] of Object.entries(items)) {
        if (item.directional) {
          const error=quat(item.yaw,item.pitch).multiply(rotation(id).invert());
          if (error.w<0) error.set(-error.x,-error.y,-error.z,-error.w);
          item.body.setAngvel(v(error.x,error.y,error.z).multiplyScalar(26).clampLength(0,5),true);
        }
        if (state.held===id && target) {
          if (q==='straight') item.extension=Math.max(.10,Math.min(pos(id).y,target.y)-floorY);
          physics.pullBodyToward(item.body,target);
        }
        adjustFoot(item);
      }
      if (transfer.length) {
        const goal=transfer[0];
        physics.pullBodyToward(items.Laser.body,goal);
        if (pos('Laser').distanceTo(goal)<.006) {
          transfer.shift();
          if (!transfer.length) {physics.pullBodyToward(items.Laser.body,null);publish();}
        }
      }
    });
    observe();
    return state.optics;
  }
  reset(options.initialValue);
  return {physics,items,get state(){return state;},step,trace,grab,move,release,aim,rotate,reset,
    toggleBlocker:()=>changeMode('translucent'),toggleSurface:()=>changeMode('diffuse'),
    cycleMedium:()=>changeMode('medium'),toggleSide:flipSide,toggleLens:()=>changeMode('concave'),
    dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g5-light-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.56,0,-1.4),v(1.56,1.34,.87)),
    {direction:v(q==='reflection' ? .65 : -2.2,5,6.7),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const lab=await createLightApparatus(q,options);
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
  if (q==='lens') node('Emitter').attach(node('Detail7'));
  if (q==='reflection') node('Mirror').attach(node('Detail37'));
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
  let concaveGlass;
  if (q==='lens') {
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
  const board=bench.createWallBoard(0,1.03,-1.33,2.55,.48);
  function pool(geometry,count) {
    bag.track(geometry);
    return Array.from({length:count},()=>{
      const material=bag.track(new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide}));
      const mesh=new THREE.Mesh(geometry,material);
      effects.add(mesh);
      return mesh;
    });
  }
  const beams=pool(new THREE.CylinderGeometry(1,1,1,8),q==='lens'?26:q==='reflection'?8:3);
  const patches=pool(new THREE.CircleGeometry(1,32),q==='lens'?13:q==='reflection'?7:2);
  const normalGeometry=bag.track(new THREE.BufferGeometry().setFromPoints([v(0,0,-.26),v(0,0,.26)]));
  const normal=new THREE.Line(normalGeometry,bag.track(new THREE.LineDashedMaterial({
    color:0x267c88,dashSize:.032,gapSize:.018})));
  normal.computeLineDistances();
  effects.add(normal);
  const faceAxis=v(0,0,1);
  // A feathered amber halo around the pinpoint shows the heated area of the paper.
  const scorch=new THREE.Mesh(bag.track(new THREE.PlaneGeometry(.055,.055)),bag.track(new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p; void main(){float r=length(p);gl_FragColor=vec4(1.,.32,.035,.75*(1.-smoothstep(.06,.5,r)));}',
  })));
  effects.add(scorch);
  const sample=q==='visibility'?node('Sample'):null;
  const liquid=q==='refraction'?node('Detail41'):null;
  const mirror=meshes.Mirror?.material;
  const mirrorOpacity=mirror?.opacity;
  // These GLB materials are shared by other model nodes.
  for (const mesh of [sample,liquid].filter(Boolean)) mesh.material=mesh.material.clone();
  trackModelResources();
  function renderOptics(o) {
    if (concaveGlass) {
      concaveGlass.visible=lab.state.concave;
      node('Detail8').visible=!lab.state.concave;
    }
    beams.forEach((mesh,i)=>{
      const ray=o.rays[i];
      mesh.visible=Boolean(ray);
      if (!ray) return;
      const d=ray.to.clone().sub(ray.from),length=d.length();
      mesh.position.lerpVectors(ray.from,ray.to,.5);
      const radius=q==='lens' ? .0025 : .006;
      mesh.scale.set(radius,length,radius);
      if (length) mesh.quaternion.setFromUnitVectors(up,d.divideScalar(length));
      mesh.material.color.setHex(q==='visibility'?0xffda70:ray.kind==='transmitted'?0xff9d48:0xff482f);
      mesh.material.opacity=Math.sqrt(ray.intensity);
    });
    patches.forEach((mesh,i)=>{
      const p=o.spots[i];
      mesh.visible=Boolean(p);
      if (!p) return;
      mesh.position.copy(p.point).addScaledVector(p.normal,.002);
      mesh.quaternion.setFromUnitVectors(faceAxis,p.normal);
      mesh.scale.setScalar(Math.max(.006,p.radius));
      mesh.material.color.setHex(o.focused?0xff781a:0xffce55);
      mesh.material.opacity=Math.max(.12,Math.sqrt(p.intensity));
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
    if (sample) {
      sample.material.color.setRGB(.045+.91*o.sampleIntensity,.041+.52*o.sampleIntensity,.035+.09*o.sampleIntensity);
      sample.material.emissive.setHex(0xffa431);
      sample.material.emissiveIntensity=.65*o.sampleIntensity;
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
  let drag=null,frame,previous;
  const plane=new THREE.Plane(),hit=v();
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point}) {
      if (!lab.grab(part)) return {mode:'orbit',cursor:'orbit'};
      const origin=v().copy(lab.items[part].body.translation());
      // Gates translate in their YZ plane. Oblique eye-level view also exposes depth.
      const gate=part.startsWith('Gate');
      plane.setFromNormalAndCoplanarPoint(gate?v(1):up,point);
      drag={part,offset:origin.clone().sub(point),target:origin};
      options.onHint?.(q==='straight'?'구멍판은 높이와 깊이를 바꿔요. 손전등은 Q/E로 회전, Shift+Q/E로 기울이고 Alt+드래그로 높이를 조절하세요.':
        '기구를 끌어 옮기세요. 광원과 거울은 잡은 채 Q/E 또는 Shift+휠로 돌릴 수 있어요.');
    },
    onItemMove(ray,e,dx,dy) {
      if (!drag) return;
      if (q==='straight' && e.altKey) drag.target.y-=dy*.003;
      else if (ray.ray.intersectPlane(plane,hit)) {
        const height=drag.target.y;
        drag.target.copy(hit).add(drag.offset);
        if (!drag.part.startsWith('Gate')) drag.target.y=height;
      }
      lab.move(drag.target);
    },
    onTilt(sign,e) {
      if (!drag) return;
      const pitch=q==='straight' && e.shiftKey && e.type==='keydown';
      lab.rotate(drag.part,pitch?0:sign*4*rad,pitch?sign*2*rad:0);
    },
    onItemUp(){drag=null;lab.release();bench.showHand(null);},
  });
  function animate(now) {
    const o=lab.step((now-(previous??now))/1000);
    previous=now;
    for (const [id,mesh] of Object.entries(meshes)) {
      const item=lab.items[id];
      syncMeshFromBody(mesh,item.body);
      if (supports[id]) {
        const underside=id.startsWith('Gate')?.23:id==='Screen'?.275:id==='Mirror'?.185:id==='Target'?.11:.089;
        const h=Math.max(.001,item.extension-underside);
        supports[id].position.copy(mesh.position);
        supports[id].position.y-=underside+h/2;
        supports[id].scale.set(.026,h,.026);
      }
    }
    renderOptics(o);
    if (lab.state.held) {
      const p=meshes[lab.state.held].position;
      bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    const lines=[o.message,'관찰 기록 '+lab.state.saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  frame=requestAnimationFrame(animate);
  return {
    toggleBlocker:lab.toggleBlocker,toggleSurface:lab.toggleSurface,cycleMedium:lab.cycleMedium,
    toggleSide:lab.toggleSide,toggleLens:lab.toggleLens,
    eyeLevel(){bench.cameraRig.setView({azimuth:q==='reflection' ? .35 : -.45,polar:1.47,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){drag=null;lab.reset();bench.showHand(null);bench.setHighlights(highlights,null);options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();effects.removeFromParent();model.removeFromParent();bag.dispose();lab.dispose();bench.dispose();},
  };
}
export const mountG5LightVisibility3D=(canvas,options)=>mount(canvas,'visibility',options);
export const mountG5LightStraight3D=(canvas,options)=>mount(canvas,'straight',options);
export const mountG5LightReflection3D=(canvas,options)=>mount(canvas,'reflection',options);
export const mountG5LightRefraction3D=(canvas,options)=>mount(canvas,'refraction',options);
export const mountG5LightLens3D=(canvas,options)=>mount(canvas,'lens',options);
