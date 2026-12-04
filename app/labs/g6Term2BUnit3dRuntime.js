import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g6Term2BUnit3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const dt=1/120;
const clamp=THREE.MathUtils.clamp;
const magnetQuest='electromagnet', planQuest='career-plan';
const coilContact=i=>vec((i-1)*.072,.30,-.17);

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const prefix=['closed-loop','conductor','series',magnetQuest,'efficient'].includes(q)?'elec':'career';
  const model=(await new GLTFLoader().loadAsync('/models/g6-'+prefix+'-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.48),vec(1.55,1.84,1.15)),
    {direction:vec(.25,4.8,6.8),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const node=id=>model.getObjectByName(id);
  const world=new RAPIER.World(vec(0,-9.81,0));
  world.timestep=dt;
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.48,.032,1.12).setTranslation(0,.046,0));
  const targets=[], highlights={};
  bench.preparePart(model,null,targets,highlights);
  const plaque=(text,x,z,w=.59)=>bench.createPlaque(text,'#245363',x,.104,z,w,.10,-1.13);
  const stations=science.stationLabels[q].map((label,i)=>{
    const p=node('Station'+i).position;
    science.createSupport(RAPIER,world,p);
    plaque(label,p.x,p.z+(q===planQuest ? .21 : .25));
    return p;
  });
  const items=science.toolsByQuest[q].map((id,i)=>{
    const mesh=node(id), home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(...home.toArray()).lockRotations().setCcdEnabled(true));
    science.createFoot(RAPIER,world,body).setMass(.009);
    bench.preparePart(mesh,id,targets,highlights);
    if(q!==magnetQuest) plaque(science.toolLabels[id],home.x,home.z+(q===planQuest ? .145 : .23));
    return {id,i,mesh,home,body,slot:-1,attached:false};
  });
  if(q===magnetQuest) {
    for(const [id,label] of [['Power','전원'],['Turns','감은 수']]){
      const button=node(id);
      bench.preparePart(button,id,targets,highlights);
      plaque(label,button.position.x,button.position.z+.20,.39);
    }
  }
  const wires=[];
  if(q==='closed-loop'){
    for(const item of items){
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,1,12),
        new THREE.MeshStandardMaterial({color:item.i?'#292825':'#bd4437'}));
      model.add(mesh);
      wires.push({mesh,item,anchor:vec(item.i?-1.12:-.58,.19,-.47)});
    }
  }
  const bulb=node('Bulb');
  if(bulb) bulb.material=bulb.material.clone();
  if(q==='efficient') for(const id of ['Light0','Light1']){
    const light=node(id);
    light.material=light.material.clone();
    light.material.emissive.setHex(0xffc660);
  }
  const [title,guide,labels]=science.lessons[q];
  const board=bench.createWallBoard(0,1.5,-1.4,2.84,.55);
  let saved,held,candidate,power,turns,plugged,rainTime,released;
  let reading=guide,frame,last,acc=0;
  const plane=new THREE.Plane(), hit=vec(), offset=vec();
  function move(item,p,dynamic){
    item.mesh.position.copy(p);
    item.body.setBodyType(dynamic?RAPIER.RigidBodyType.Dynamic:RAPIER.RigidBodyType.KinematicPositionBased,true);
    item.body.setTranslation(p,true);
    item.body.setLinvel(vec(),true);
    if(!dynamic) item.body.setNextKinematicTranslation(p);
  }
  function park(item){
    item.slot=-1; item.attached=false;
    move(item,item.home,q===magnetQuest);
  }
  function reset(value){
    held=null; power=false; turns=30; plugged=true; released=[]; rainTime=-1;
    items.forEach(park);
    saved=science.record(q,value);
    if(q===planQuest) saved.entries.forEach((label,i)=>{
      const item=items.find(it=>science.planGroups[i].includes(it.id) && science.toolLabels[it.id]===label);
      if(item){item.slot=i;move(item,stations[i],false);}
    });
    reading=guide;
    bench.showHand(null);bench.setHighlights(highlights,null);
    options.onChange?.(saved);
  }
  function log(i,message){
    if(saved.entries[i]===message) return;
    const entries=[...saved.entries]; entries[i]=message;
    saved=science.record(q,{entries});options.onChange?.(saved);
  }
  function land(item,i){
    if(q!=='closed-loop') for(const other of items) if(other!==item && other.slot===i){
      if(q===planQuest) log(i,'');
      park(other);
    }
    item.slot=i;
    const p=stations[i].clone();
    if(q==='closed-loop') p.x+=item.i ? .065 : -.065;
    p.y+=.10;
    move(item,p,true);
  }
  const settled=item=>item.slot>=0 && Math.abs(item.mesh.position.y-stations[item.slot].y)<.009 && Math.abs(item.body.linvel().y)<.06;
  function togglePower(){
    power=!power;
    if(!power){
      released=items.filter(item=>item.attached);
      for(const item of released){item.attached=false;move(item,item.mesh.position,true);}
    } else released=[];
  }
  function toggleTurns(){turns=turns===30?60:30;}
  function startRain(){
    if(!items.some(settled)){options.onHint?.('먼저 바닥 블록을 시험 구역에 놓으세요.');return;}
    rainTime=0;options.onHint?.('같은 양의 비를 내리고 있어요.');
  }
  // The shared controller forwards orbitBy(dx, dy), panBy(dx, dy) and zoomBy(e.deltaY).
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick){
      if(pick.part==='Power'){togglePower();return;}
      if(pick.part==='Turns'){toggleTurns();return;}
      held=items.find(it=>it.id===pick.part);
      candidate=held.slot;
      if(q===planQuest && held.slot>=0) log(held.slot,'');
      if(q==='rain-design' && held.slot>=0) rainTime=-1;
      released=released.filter(it=>it!==held);
      held.slot=-1;held.attached=false;move(held,held.mesh.position,false);
      plane.setFromNormalAndCoplanarPoint(vec(0,1,0),pick.point);
      offset.copy(held.mesh.position).sub(pick.point);
    },
    onItemMove(ray){
      if(!held || !ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);candidate=-1;
      let closest=.245;
      stations.forEach((p,i)=>{
        const d=Math.min(ray.ray.distanceToPoint(p),Math.hypot(hit.x-p.x,hit.z-p.z));
        if(d<closest){closest=d;candidate=i;}
      });
      if(candidate>=0){
        held.mesh.position.copy(stations[candidate]);held.mesh.position.y+=.12;
      } else held.mesh.position.set(clamp(hit.x,-1.31,1.31),.26,clamp(hit.z,-.91,.91));
    },
    onItemUp(){
      if(!held) return;
      if(q===magnetQuest) move(held,held.mesh.position,true);
      else if(candidate>=0 && (q!==planQuest || science.planGroups[candidate].includes(held.id))){
        if(q==='rain-design') rainTime=-1;
        land(held,candidate);
      } else {
        if(candidate>=0) options.onHint?.('블록과 같은 범주의 칸에 놓으세요.');
        park(held);
      }
      held=null;bench.showHand(null);
    },
  });

  function attract(item){
    if(!power || item===held || item.attached) return;
    const target=coilContact(item.i), delta=target.clone().sub(item.mesh.position);
    const r=delta.length();
    if(r<.05){move(item,target,false);item.attached=true;return;}
    item.body.addForce(delta.multiplyScalar(science.magneticForce(power,turns,r)/r),true);
  }
  function observe(){
    const landed=items.filter(settled), first=landed[0], slot=first?.slot;
    reading=guide;
    let glow=0;
    if(q==='closed-loop' && landed.length===2){
      glow=Number(science.loopClosed(items[0].slot,items[1].slot));
      reading=glow?'닫힌 회로 · 전구 켜짐':'같은 단자 · 전구 꺼짐';log(glow,reading);
    } else if(q==='conductor' && first){
      const current=science.conductorCurrent(first.id);
      glow=current*12;
      reading=(current*1000).toFixed(1)+' mA · '+(current?'전구 켜짐':'전구 꺼짐');log(first.i,reading);
    } else if(q==='series' && first){
      const s=science.seriesCircuit(first.id); glow=s.power*3;
      reading=s.voltage.toFixed(1)+' V · '+(s.current*1000).toFixed(1)+' mA · '+(first.i?'더 밝음':'기준 밝기');log(first.i,reading);
    } else if(q===magnetQuest){
      node('Power').position.y=power ? .164 : .19;
      node('ExtraWinding').visible=turns===60;
      node('Turns').rotation.z=turns===60 ? .20 : -.20;
      const count=items.filter(it=>it.attached).length;
      reading=(power?'전원 켜짐':'전원 꺼짐')+' · '+turns+'회 · 붙은 철 '+count+'개';
      if(count) log(turns===30?0:1,'철 조각 흡착');
      if(released.some(it=>it.mesh.position.y<.09)){log(2,'철 조각이 바닥에 떨어짐');released=[];}
    } else if(q==='efficient'){
      node('Plug').position.x=plugged?1.21:1.34;
      if(first){
        reading=science.devicePower(slot,plugged)+' W · '+(slot<2?'같은 밝기의 조명':plugged?'TV 대기 중':'플러그 뽑힘');
        log(slot===2 && !plugged?3:slot,reading);
      }
    } else if(q==='heat-survey' && first){
      reading='오후 2시 · 표면 온도 '+science.surfaceTemperature(slot)+' °C';log(slot,reading);
    } else if(q==='rain-design'){
      if(first && rainTime>=0) rainTime=Math.min(2,rainTime+dt);
      const fraction=Math.max(0,rainTime/2), s=science.rainfall(first?.id,30*fraction);
      for(let i=0;i<13;i++){
        const drop=node('Drop'+i);
        drop.visible=!!first && rainTime>=0 && rainTime<2;
        drop.position.y=.90-.40*((fraction*7+i/13)%1);
      }
      const water=node('Runoff');water.visible=!!first && fraction>0;
      water.scale.y=.31*s.runoff/30;water.position.y=.092+water.scale.y/2;
      if(first && rainTime>=0){
        reading='강우 '+(fraction*30).toFixed(0)+' L · 침투 '+s.infiltrated.toFixed(1)+' L · 유출 '+s.runoff.toFixed(1)+' L';
        if(rainTime===2) log(first.i,reading);
      }
    } else if(q==='job-tools'){
      const messages=[];
      for(const it of landed){
        const result=science.clue(it.id,it.slot);
        messages.push(result || science.toolLabels[it.id]+'의 조사 위치를 바꿔 보세요.');
        if(result) log(it.i,result);
      }
      if(messages.length) reading=messages.join(' / ');
    } else if(q===planQuest){
      const choices=[];
      for(const it of landed){choices[it.slot]=it.id;log(it.slot,science.toolLabels[it.id]);}
      if(science.proposalComplete(choices)) reading=choices.map(id=>science.toolLabels[id]).join(' · ');
    }
    if(bulb){
      bulb.material.emissive.setHex(glow?0xffa12d:0);
      bulb.material.emissiveIntensity=glow*2;
      bulb.material.color.setHex(glow?0xffdb84:0x889399);
    }
  }
  function step(){
    for(const it of items){
      it.body.resetForces(true);it.body.resetTorques(true);
      if(q===magnetQuest) attract(it);
      if(it.body.isKinematic()) it.body.setNextKinematicTranslation(it.mesh.position);
    }
    world.step();
    for(const it of items) if(it.body.isDynamic()) it.mesh.position.copy(it.body.translation());
    observe();
  }
  function animate(now){
    acc+=Math.min(.075,(now-(last??now))/1000);last=now;
    while(acc>=dt){step();acc-=dt;}
    for(const {mesh,item,anchor} of wires){
      const end=item.mesh.position.clone();end.y+=.045;
      const direction=end.clone().sub(anchor);
      mesh.position.copy(anchor).lerp(end,.5);mesh.scale.y=direction.length();
      mesh.quaternion.setFromUnitVectors(vec(0,1,0),direction.normalize());
    }
    if(held){
      const p=held.mesh.position;
      bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    const lines=[reading,'관찰 기록 '+saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    togglePower,toggleTurns,startRain,togglePlug(){plugged=!plugged;},
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.42,distanceRatio:.94,targetWorld:{x:0,y:.47,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model]);},
  };
}
export const mountG6ElecLoop3D=(canvas,options)=>mount(canvas,'closed-loop',options);
export const mountG6ElecConductor3D=(canvas,options)=>mount(canvas,'conductor',options);
export const mountG6ElecSeries3D=(canvas,options)=>mount(canvas,'series',options);
export const mountG6ElecMagnet3D=(canvas,options)=>mount(canvas,'electromagnet',options);
export const mountG6ElecEfficient3D=(canvas,options)=>mount(canvas,'efficient',options);
export const mountG6CareerHeat3D=(canvas,options)=>mount(canvas,'heat-survey',options);
export const mountG6CareerRain3D=(canvas,options)=>mount(canvas,'rain-design',options);
export const mountG6CareerTools3D=(canvas,options)=>mount(canvas,'job-tools',options);
export const mountG6CareerPlan3D=(canvas,options)=>mount(canvas,'career-plan',options);
