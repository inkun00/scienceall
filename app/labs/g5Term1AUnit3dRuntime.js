import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term1AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const toolsByQuest={
  deposition:['Cup0','Cup1','Cup2','Press'], layers:['Ruler'],
  grains:['Lens','Tag0','Tag1','Tag2'], mold:['Shell','Cover'], clues:['Brush'],
  visibility:['Lamp','Block'], straight:['Gate0','Gate1','Gate2'],
  reflection:['Laser'], refraction:['Laser'], lens:['Screen'],
};
const {clamp}=science;
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const specimenAt=(p,spacing,z,radius)=>[0,1,2].findIndex(i=>
  Math.abs(p.x-(i-1)*spacing)<radius && Math.abs(p.z-z)<.24);
const deg=Math.PI/180;

async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const light=['visibility','straight','reflection','refraction','lens'].includes(quest);
  const model=(await new GLTFLoader().loadAsync('/models/g5-'+(light?'light-':'strata-')+quest+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.56,0,-1.40),vec(1.56,1.34,.87)),
    {direction:vec(.65,5,6.7),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const node=id=>model.getObjectByName(id);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.49,.031,.75).setTranslation(0,.047,0));
  const sedimentSurface=quest==='deposition' ? world.createCollider(
    RAPIER.ColliderDesc.cuboid(.615,.018,.285).setTranslation(0,.102,-.22)) : null;
  const targets=[],highlights={},items={},particles=[];
  for (const id of toolsByQuest[quest]) {
    const mesh=node(id),home=mesh.position.clone();
    const bounds=new THREE.Box3().setFromObject(mesh);
    const size=bounds.getSize(vec()).multiplyScalar(.5),off=bounds.getCenter(vec()).sub(home);
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(home.x,home.y,home.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(size.x,size.y,size.z).setTranslation(off.x,off.y,off.z),rb);
    items[id]={mesh,home,rb};
    bench.preparePart(mesh,id,targets,highlights);
  }
  const [title,guide]=science.lessons[quest];
  const board=bench.createWallBoard(0,1.03,-1.33,2.55,.48);
  const effects=new THREE.Group();
  bench.scene.add(effects);
  const beams=[],up=vec(0,1,0);
  const beamCount=quest==='lens'?18:light?2:0;
  for (let i=0;i<beamCount;i++) {
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,10),
      new THREE.MeshBasicMaterial({color:quest==='visibility'?0xffe4a4:0xff673f}));
    effects.add(beam);
    beams.push(beam);
  }
  function segment(i,a,b,r=.009) {
    const mesh=beams[i],dir=b.clone().sub(a);
    mesh.position.copy(a).lerp(b,.5);
    mesh.scale.set(r,dir.length(),r);
    mesh.quaternion.setFromUnitVectors(up,dir.normalize());
    mesh.visible=true;
  }
  const spot=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:0xffca48}));
  effects.add(spot);
  let torch;
  if (quest==='visibility') {
    torch=new THREE.SpotLight(0xffecc3,4,3,.14,.5);
    effects.add(torch,torch.target);
    node('Sample').material=node('Sample').material.clone();
  }
  const plaque=(label,x,y,z,width)=>bench.createPlaque(label,'#325661',x,y,z,width,.09,-.95).mesh;
  const tagLabels=[];
  if (quest==='grains') science.rockNames.forEach((name,i)=>{
    const p=node('Tag'+i).position;
    tagLabels.push(plaque(name,p.x,p.y+.045,p.z,.38));
  });
  if (quest==='deposition') science.sediments.forEach((name,i)=>plaque(name,(i-1)*.75,.13,.66,.35));
  let state,held=null,tilt=0,frame,reading='';
  const target=vec(),hit=vec(),offset=vec(),plane=new THREE.Plane();
  function log(index,text) {state.entries[index]=text;}
  function publish(message) {
    state=science.record(quest,state);
    const lines=[message || reading || title,'기록 '+state.entries.filter(Boolean).length+' / '+state.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    options.onChange?.(state);
  }
  function move(id,p) {
    items[id].mesh.position.copy(p);
    items[id].rb.setNextKinematicTranslation(p);
  }
  function home(id) {move(id,items[id].home);}
  function opticalView() {
    beams.forEach(b=>{b.visible=false;});
    spot.visible=false;
    if (quest==='visibility') {
      move('Lamp',vec(-1.10,.32,state.lamp));
      move('Block',vec(-.10,.33,state.block));
      reading=science.visibility(state.lamp,state.block);
      const end=reading==='가려짐'?-.13:reading==='보임'?.77:1.24;
      segment(0,vec(-.95,.32,state.lamp),vec(end,.32,state.lamp),.018);
      torch.position.set(-.95,.32,state.lamp);
      torch.target.position.set(1,.32,state.lamp);
      torch.intensity=reading==='가려짐'?0:4;
      node('Sample').material.color.setHex(reading==='보임'?0xffb435:0x171916);
    } else if (quest==='straight') {
      state.heights.forEach((y,i)=>move('Gate'+i,vec((i-1)*.60,y,0)));
      const i=science.firstObstruction(state.heights),end=i===-1?1.216:(i-1)*.60-.023;
      segment(0,vec(-1.08,.48,0),vec(end,.48,0));
      spot.visible=i===-1;
      spot.position.set(end,.48,0);
      spot.scale.set(.014,.04,.04);
      reading=i===-1?'스크린에 닿았어요':(i+1)+'번 구멍판에서 멈췄어요';
    } else if (quest==='lens') {
      const x=state.distance;
      move('Screen',vec(x+.021,.42,0));
      for (let i=0;i<9;i++) {
        const a=i*Math.PI/4,r=i===8?0:.17;
        const y=r*Math.cos(a),z=r*Math.sin(a);
        segment(i*2,vec(-1,.42+y,z),vec(0,.42+y,z),.006);
        const factor=1-x/science.focalLength;
        segment(i*2+1,vec(0,.42+y,z),vec(x,.42+y*factor,z*factor),.006);
      }
      const radius=science.spotRadius(x);
      spot.visible=true;
      spot.position.set(x-.005,.42,0);
      spot.scale.set(.008,Math.max(.012,radius),Math.max(.012,radius));
      reading='거리 '+(100*x).toFixed(1)+' cm · 빛 반지름 '+(100*radius).toFixed(1)+' cm';
    } else {
      const a=science.incidentAngle(state.x),reflect=quest==='reflection';
      const b=reflect?science.reflectionAngle(a):science.refractionAngle(a);
      move('Laser',vec(state.x,.30,.54));
      node('Laser').rotation.y=(90-a)*deg;
      const origin=vec(0,.30,0),source=node('Laser').position;
      segment(0,source.clone().lerp(origin,.15/source.length()),origin);
      segment(1,origin,vec((reflect?.56:.60)*Math.tan(b*deg),.30,reflect?.56:-.60));
      if (reflect && Math.abs(science.reflectedX(state.x)-.55)<=.08) {
        spot.visible=true;
        spot.position.set(science.reflectedX(state.x),.30,.545);
        spot.scale.set(.026,.026,.009);
      }
      reading='입사 '+a.toFixed(1)+'° · '+(reflect?'반사 ':'굴절 ')+b.toFixed(1)+'°';
    }
  }
  function strataView() {
    spot.visible=false;
    if (quest==='deposition') {
      let top=.12;
      science.sediments.forEach((_,i)=>{
        const poured=Boolean(state.entries[i]),bed=node('Bed'+i);
        const h=science.layerThickness(i,state.pressure);
        bed.visible=poured;
        bed.scale.y=h;
        bed.position.y=top+h/2;
        if (poured) top+=h;
        node('Fill'+i).visible=!poured;
      });
      sedimentSurface.setTranslation({x:0,y:top-.018,z:-.22});
      const stroke=state.pressure;
      node('Press').rotation.x=-1.23*(1-stroke);
      move('Press',vec(0,.71-stroke*(.71-top-.019),-.51+.29*stroke));
      reading='퇴적층 전체 두께 '+((top-.12)*100).toFixed(1)+' cm';
    } else if (quest==='layers') {
      move('Ruler',vec(.67,state.height,.18));
      reading='지표에서 '+((.76-state.height)*100).toFixed(1)+' cm';
    } else if (quest==='grains') {
      const p=node('Lens').position;
      const index=specimenAt(p,.84,-.25,.32);
      for (let i=0;i<3;i++) {
        node('Rock'+i).scale.setScalar(index===i?1.45:1);
        if (state.entries[i]) move('Tag'+i,vec((i-1)*.84,.15,.045));
        const tag=node('Tag'+i).position;
        tagLabels[i].position.set(tag.x,tag.y+.043,tag.z+.006);
      }
      reading=index<0?'확대경을 표본에 놓으세요':'알갱이 지름 약 '+science.grainSizes[index]+' mm';
    } else if (quest==='mold') {
      node('Imprint').visible=state.stage>=1;
      if (state.stage===1 && held!=='Shell') move('Shell',vec(0,.27,-.12));
      if (state.stage===3) move('Cover',vec(0,.30,-.20));
      reading=['찰흙에 껍데기를 누르세요','껍데기를 들어 자국을 확인하세요','퇴적 덮개를 놓으세요','퇴적물에 덮인 자국'][state.stage];
    } else {
      state.dust.forEach((fraction,i)=>{
        const cover=node('Dust'+i);
        cover.visible=fraction<1;
        cover.scale.x=.67*Math.max(.001,1-fraction);
        cover.position.x=(i-1)*.89+.335*fraction;
      });
      reading='드러난 표본 '+state.dust.filter(v=>v>=1).length+' / 3';
    }
  }
  function refresh() {
    if (light) opticalView(); else strataView();
    const lines=[reading,'기록 '+state.entries.filter(Boolean).length+' / '+state.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
  }
  function makeGrains(i) {
    for (let j=0;j<14;j++) {
      const p=vec(target.x+.04*Math.sin(j*2),target.y+.04+j*.008,target.z+.04*Math.cos(j*2));
      const r=.012+(2-i)*.004;
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z));
      world.createCollider(RAPIER.ColliderDesc.ball(r),rb);
      const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(r,0),new THREE.MeshStandardMaterial({color:[0x686a5b,0xe4bb73,0x865640][i]}));
      mesh.position.copy(p);
      effects.add(mesh);
      particles.push({rb,mesh,age:0});
    }
  }
  function removeParticle(index) {
    const {rb,mesh}=particles.splice(index,1)[0];
    world.removeRigidBody(rb);
    effects.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  function pour() {
    if (!held?.startsWith('Cup')) return;
    const i=Number(held.at(-1));
    if (!science.canPour(state.entries,i,tilt,target.x,target.z)) return;
    makeGrains(i);
    log(i,science.layerThickness(i,0)*100+' cm');
    refresh();
    publish();
  }
  function drag(ray) {
    if (!held || !ray.ray.intersectPlane(plane,hit)) return;
    hit.add(offset);
    const old=target.clone();
    target.set(clamp(hit.x,-1.36,1.36),clamp(hit.y,.08,.96),clamp(hit.z,-.66,.68));
    if (held==='Press') {
      if (state.entries.slice(0,3).every(Boolean)) state.pressure=clamp((.71-target.y)/.34,0,1);
    } else if (held==='Ruler') state.height=clamp(target.y,.16,.76);
    else if (held.startsWith('Gate')) state.heights[Number(held.at(-1))]=clamp(target.y,.32,.66);
    else if (held==='Lamp') state.lamp=target.z;
    else if (held==='Block') state.block=target.z;
    else if (held==='Laser') state.x=clamp(target.x,-1.12,-.04);
    else if (held==='Screen') state.distance=clamp(target.x-.021,.23,1.26);
    else {
      target.y=held.startsWith('Cup')?.78:held==='Lens'?.34:held==='Brush'?.34:.41;
      move(held,target);
      if (held.startsWith('Cup')) {
        tilt=Math.max(tilt,clamp((.04-target.z)*300,0,90));
        node(held).rotation.z=-tilt*deg;
        pour();
      } else if (held==='Brush') {
        const i=specimenAt(target,.89,-.20,.34);
        if (i>=0 && i===specimenAt(old,.89,-.20,.34))
          state.dust[i]=Math.min(1,state.dust[i]+Math.abs(target.x-old.x)/1.05);
      }
    }
    refresh();
  }
  function release() {
    if (!held) return;
    const id=held, i=Number(id.at(-1));
    held=null;
    bench.showHand(null);
    if (light) state=science.recordOptics(quest,state);
    else if (id.startsWith('Cup')) {node(id).rotation.z=0;home(id);}
    else if (id==='Press' && state.pressure>.85) {
      const before=science.stackThickness(3,0),after=science.stackThickness(3,state.pressure);
      log(3,(before*100).toFixed(1)+' cm → '+(after*100).toFixed(1)+' cm');
    } else if (id==='Ruler') {
      const index=science.boundaryAt(state.height);
      if (index>=0) log(index,science.boundaryReading(index));
    } else if (id==='Lens') {
      const index=specimenAt(target,.84,-.25,.32);
      if (index>=0) state.seen[index]=true;
    } else if (id.startsWith('Tag')) {
      if (state.seen[i] && Math.abs(target.x-(i-1)*.84)<.23 && Math.abs(target.z-.045)<.15)
        log(i,science.classifyGrain(science.grainSizes[i])+' · '+science.grainSizes[i]+' mm');
      else {home(id);options.onHint?.('먼저 확대경으로 관찰하고 알맞은 표본 앞 홈에 놓으세요.');}
    } else if (id==='Shell' || id==='Cover') {
      const inside=Math.abs(target.x)<.43 && Math.abs(target.z+.20)<.30;
      const action=id==='Cover' && inside?'덮기':id==='Shell'?(inside?'누르기':'들어 올리기'):'';
      const stage=science.advanceMold(state.stage,action);
      if (stage!==state.stage) {log(state.stage,action+' 완료');state.stage=stage;}
      home(id);
    }
    refresh();
    publish();
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick) {
      const id=pick.part;
      if ((id.startsWith('Tag') || id.startsWith('Cup')) && state.entries[Number(id.at(-1))])
        return {mode:'orbit',cursor:'orbit'};
      held=id;
      tilt=0;
      target.copy(node(id).position);
      const vertical=id==='Ruler' || id==='Press' || id.startsWith('Gate');
      const normal=vertical?bench.camera.getWorldDirection(vec()):up.clone();
      if (vertical) {normal.y=0;normal.normalize();}
      plane.setFromNormalAndCoplanarPoint(normal,pick.point);
      offset.copy(target).sub(pick.point);
    },
    onItemMove:drag,onItemUp:release,
    onItemWheel(delta) {
      if (!held?.startsWith('Cup')) return false;
      tilt=clamp(tilt+Math.sign(delta)*12,0,100);
      node(held).rotation.z=-tilt*deg;
      pour();
      return true;
    },
  });
  function reset(saved) {
    held=null;
    while (particles.length) removeParticle(particles.length-1);
    state=science.record(quest,saved);
    for (const id of Object.keys(items)) {home(id);node(id).rotation.set(0,0,0);}
    bench.showHand(null);
    bench.setHighlights(highlights,null);
    refresh();
    publish();
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);
    previous=now;
    while (acc>=world.timestep) {
      for (const {rb,mesh} of Object.values(items)) {
        rb.resetForces(true);
        rb.resetTorques(true);
        rb.setNextKinematicTranslation(mesh.position);
        rb.setNextKinematicRotation(mesh.quaternion);
      }
      for (const {rb} of particles) {rb.resetForces(true);rb.resetTorques(true);}
      world.step();
      for (let i=particles.length-1;i>=0;i--) {
        const particle=particles[i];
        particle.mesh.position.copy(particle.rb.translation());
        particle.age+=world.timestep;
        if (particle.age>.55 || particle.mesh.position.y<.12) removeParticle(i);
      }
      acc-=world.timestep;
    }
    if (held) {
      const p=node(held).position;
      bench.showHand({x:p.x+.06,y:p.y+.09,z:p.z+.06,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);
  frame=requestAnimationFrame(animate);
  return {
    infer(i,answer) {
      if (state.dust[i]<1) return;
      if (!science.inferEnvironment(i,answer)) {options.onHint?.('화석의 생물이 어디에서 살거나 흔적을 남겼을지 다시 살펴보세요.');return;}
      log(i,answer);
      publish(science.fossils[i]+' · '+answer);
    },
    eyeLevel(){bench.cameraRig.setView({azimuth:.12,polar:1.47,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model,effects]);},
  };
}
export const mountG5StrataDeposition3D=(canvas,options)=>mount(canvas,'deposition',options);
export const mountG5StrataLayers3D=(canvas,options)=>mount(canvas,'layers',options);
export const mountG5StrataGrains3D=(canvas,options)=>mount(canvas,'grains',options);
export const mountG5StrataMold3D=(canvas,options)=>mount(canvas,'mold',options);
export const mountG5StrataClues3D=(canvas,options)=>mount(canvas,'clues',options);
export const mountG5LightVisibility3D=(canvas,options)=>mount(canvas,'visibility',options);
export const mountG5LightStraight3D=(canvas,options)=>mount(canvas,'straight',options);
export const mountG5LightReflection3D=(canvas,options)=>mount(canvas,'reflection',options);
export const mountG5LightRefraction3D=(canvas,options)=>mount(canvas,'refraction',options);
export const mountG5LightLens3D=(canvas,options)=>mount(canvas,'lens',options);
