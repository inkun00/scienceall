import { experimentLoop, moving } from './experimentLoop.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { fallingBead, waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g6Term2BUnit3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const dt=1/120;
const clamp=THREE.MathUtils.clamp;
const planQuest='career-plan';

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const model=(await new GLTFLoader().loadAsync('/models/g6-career-'+q+'.glb')).scene;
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
    plaque(science.toolLabels[id],home.x,home.z+(q===planQuest ? .145 : .23));
    return {id,i,mesh,home,body,slot:-1};
  });
  const [title,guide,labels]=science.lessons[q];
  const board=bench.createWallBoard(0,1.5,-1.4,2.84,.55);
  let saved,held,candidate,origin,rainTime,rainAmount,garden,boundaryDrag;
  let rainStatus='', rainTile;
  const rainCount=fluidDetail(6,13,24);
  const rain=q==='rain-design'?Array.from({length:Math.max(13,rainCount)},(_,i)=>{
    const mesh=i<13?node('Drop'+i):node('Drop0').clone();
    if(i>=13){mesh.name='ExtraDrop'+i;model.add(mesh);}
    mesh.visible=false;
    return mesh;
  }).slice(0,rainCount):[];
  const drain=q==='rain-design'?waterJet(model,'Runoff'):null;
  const outlet=vec(.68,.28,-.18);
  // Show water advancing along the exposed top of the sloping drain.
  const runoff=drain?Array.from({length:fluidDetail(6,9,16)},(_,i)=>{
    const bead=rain[0].clone();
    bead.name='Rain:Drain'+i;
    model.add(bead);
    return bead;
  }):[];
  let landscape,paved,boundary;
  if(q==='rain-design'){
    const tile=node('Garden');
    landscape=new THREE.Group();
    for(const detail of [...tile.children])if(detail.position.y>.10)landscape.add(detail);
    paved=new THREE.Mesh(new THREE.BoxGeometry(.48,.04,.37),
      new THREE.MeshStandardMaterial({color:0x737783}));
    paved.position.y=.13;
    boundary=new THREE.Mesh(new THREE.SphereGeometry(.074,20,14),
      new THREE.MeshStandardMaterial({color:0xffad28}));
    boundary.name='Boundary';
    tile.add(landscape,paved,boundary);
    bench.preparePart(paved,'Garden',targets,highlights);
    bench.preparePart(boundary,'Boundary',targets,highlights);
  }
  function setArea(value){
    garden=clamp(Math.round(value*100)/100,0,1);
    landscape.scale.x=Math.max(.001,garden);
    landscape.position.x=.24*(garden-1);landscape.visible=garden>0;
    paved.scale.x=Math.max(.001,1-garden);
    paved.position.x=.24*garden;paved.visible=garden<1;
    boundary.position.set(.48*garden-.24,.19,.21);
  }
  let thermometer,reading=guide,last,acc=0;
  const plane=new THREE.Plane(), hit=vec(), offset=vec();
  function move(item,p,dynamic){
    item.mesh.position.copy(p);
    item.body.setBodyType(dynamic?RAPIER.RigidBodyType.Dynamic:RAPIER.RigidBodyType.KinematicPositionBased,true);
    item.body.setTranslation(p,true);
    item.body.setLinvel(vec(),true);
    if(!dynamic) item.body.setNextKinematicTranslation(p);
  }
  function park(item){
    item.slot=-1;
    move(item,item.home,false);
  }
  function reset(value){
    held=boundaryDrag=null;rainTime=-1;rainAmount=30;rainStatus='';
    if(boundary){
      setArea(1);
      for(const m of [...rain,...runoff])m.visible=false;
      node('Runoff').visible=false;
      drain(null);
    }
    thermometer=25;items.forEach(park);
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
    saved=science.record(q,{...saved,entries});options.onChange?.(saved);
  }
  function land(item,i){
    for(const other of items) if(other!==item && other.slot===i){
      if(q===planQuest) log(i,'');
      park(other);
    }
    item.slot=i;
    const p=stations[i].clone();
    p.y+=.10;
    move(item,p,true);
  }
  const settled=item=>item.slot>=0 && Math.abs(item.mesh.position.y-stations[item.slot].y)<.009 && Math.abs(item.body.linvel().y)<.06;
  function startRain(amount=30){
    if(held||boundaryDrag) return;
    const tile=items.find(settled);
    if(!tile){options.onHint?.('먼저 바닥 블록을 시험 구역에 놓으세요.');return;}
    // The trial keeps its original catchment while a block is in the
    // hand or falling back into the same slot after a cancelled drag.
    rainTile={id:tile.id,area:tile.id==='Garden'?garden:0};
    rainTime=0;rainAmount=amount;rainStatus='';
  }
  // The shared controller forwards orbitBy(dx, dy), panBy(dx, dy) and zoomBy(e.deltaY).
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick){
      if(pick.part==='Boundary'){
        boundaryDrag={start:garden,dx:0};return;
      }
      held=items.find(it=>it.id===pick.part);
      origin=candidate=held.slot;
      held.slot=-1;move(held,held.mesh.position,false);
      plane.setFromNormalAndCoplanarPoint(vec(0,1,0),pick.point);
      offset.copy(held.mesh.position).sub(pick.point);
    },
    onItemMove(ray,event,dx){
      if(boundaryDrag){
        boundaryDrag.dx+=dx;setArea(boundaryDrag.start+boundaryDrag.dx/100);return;
      }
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
    onItemUp(cancelled){
      if(boundaryDrag){
        if(cancelled)setArea(boundaryDrag.start);
        else if(garden!==boundaryDrag.start&&items[0].slot===0){
          rainTime=-1;options.onHint?.('넓이가 바뀌었어요. 비를 다시 내려 보세요.');
        }
        boundaryDrag=null;return;
      }
      if(!held) return;
      if(cancelled) candidate=origin;
      if(q==='rain-design') rainTime=science.rainAfterDrop(rainTime,origin,candidate);
      if(q===planQuest && origin>=0 && candidate!==origin) log(origin,'');
      if(candidate>=0 && (q!==planQuest || science.planGroups[candidate].includes(held.id))){
        land(held,candidate);
        options.onHint?.(guide);
      } else {
        if(!cancelled)options.onHint?.(candidate>=0?'블록과 같은 범주의 칸에 놓으세요.':'받침 밖이에요. 도구를 받침에 다시 놓아 보세요.');
        park(held);
      }
      held=null;bench.showHand(null);
    },
  });

  function observe(){
    const landed=items.filter(settled), first=landed[0], slot=first?.slot;
    reading=guide;
    if(q==='heat-survey'){
      thermometer=science.thermometerStep(thermometer,slot,dt);
      const target=science.surfaceTemperature(slot);
      if(first&&Math.abs(thermometer-target)<.05){
        reading='오후 2시 · 표면 온도 '+target+' °C';log(slot,reading);
      }else reading='온도계 '+thermometer.toFixed(1)+' °C · '+(first?'값이 안정될 때까지 기다려요':'표면 접촉 없음');
    } else if(q==='rain-design'){
      const changing=boundaryDrag&&first?.id==='Garden';
      const area=rainTime>=0?rainTile.area:first?.id==='Garden'?garden:0;
      const caption='정원 '+Math.round(100*area)+'% · 포장 '+Math.round(100*(1-area))+'%';
      if(first)reading=caption;
      rainTime=science.advanceRain(rainTime,dt,!held && !changing && !!first);
      const fraction=Math.max(0,rainTime/2), s=science.rainfall(rainTime>=0?rainTile.id:first?.id,rainAmount*fraction,area);
      const paused=!!(held || changing || !first);
      const active=rainTime>=0 && rainTime<2 && !paused;
      const status=rainTime<0?'':rainTime>=2?'done':paused?'paused':'raining';
      if(status!==rainStatus){
        rainStatus=status;
        if(status)options.onHint?.(status==='done'?'비가 그쳤어요. 스며든 양과 흘러간 양을 비교해 보세요.':
          status==='paused'?'강우를 잠시 멈췄어요. 같은 자리에 놓으면 이어서 내려요.':
          rainAmount+' L의 비를 고르게 내리고 있어요.');
      }
      rain.forEach((drop,i)=>{
        // Stagger emissions over a disk and let the last cohort land.
        const cycle=.338, offset=i*cycle/rain.length;
        const elapsed=rainTime-offset;
        drop.visible=active && elapsed>=0 && offset+(Math.floor(elapsed/cycle)+1)*cycle<=2;
        if(!drop.visible)return;
        const r=.158*Math.sqrt((i+.5)/rain.length);
        drop.position.x=r*Math.cos(i*2.4);
        drop.position.z=-.18+r*Math.sin(i*2.4);
        const top=first.mesh.position.y+(first.id==='Garden'?.15:.12);
        fallingBead(drop,.899,top,(elapsed%cycle)/cycle,.012*Math.cbrt(rainAmount/30));
      });
      const water=node('Runoff');water.visible=s.runoff>0;
      water.scale.y=.31*s.runoff/60;water.position.y=.092+water.scale.y/2;
      const streaming=active && s.runoff>0;
      const radius=.012+.012*Math.sqrt(s.runoff/(60*fraction||1));
      runoff.forEach((bead,i)=>{
        bead.visible=streaming;
        if(!streaming)return;
        const t=(rainTime*2.8+i/runoff.length)%1;
        bead.position.set(.26+.42*t,.33-.05*t+.037,-.18);
        bead.scale.set(.032,radius,radius);
      });
      drain(streaming?outlet:null,.092+water.scale.y,rainTime,radius);
      if(rainTime>=0){
        const [total,soil,flow]=science.rainVolumes(fraction*rainAmount,s,rainTime===2);
        reading='강우 '+total+' L · 침투 '+soil+' L · 유출 '+flow+' L';
        const classic=rainAmount===30&&(rainTile.id==='Paving'||area===1);
        if(rainTime===2&&classic && !paused)log(first.i,reading);
        if(!classic)reading=caption+' · '+reading+' · 자유 관찰';
      }
      if(rainTime>=0 && rainTime<2 && paused)
        reading='강우 '+(fraction*rainAmount).toFixed(1)+' L · 잠시 멈춤';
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
      if(choices[0] && choices[1] && !science.proposalComplete([choices[0],choices[1],'Climate']))
        reading='이 기구로 모을 수 있는 증거를 다시 골라 보세요.';
      if(science.proposalComplete(choices)) reading=choices.map(id=>science.toolLabels[id]).join(' · ');
    }
  }
  function step(){
    for(const it of items){
      it.body.resetForces(true);it.body.resetTorques(true);
      if(it.body.isKinematic()) it.body.setNextKinematicTranslation(it.mesh.position);
    }
    world.step();
    for(const it of items) if(it.body.isDynamic()) it.mesh.position.copy(it.body.translation());
    observe();
  }
  function animate(now){
    acc+=Math.min(.075,(now-(last??now))/1000);last=now;
    while(acc>=dt){step();acc-=dt;}
    if(held){
      const p=held.mesh.position;
      bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    options.onLiveReading?.(reading===guide?'':reading);
    const lines=[reading,'관찰 기록 '+saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
  }
  reset(options.initialValue);
  return experimentLoop(bench,animate,()=>held || boundaryDrag || moving(world) ||
    (q==='rain-design' && rainTime>=0 && rainTime<2) ||
    (q==='heat-survey' && Math.abs(thermometer-(science.surfaceTemperature(items.find(settled)?.slot)??25))>.005),
    ()=>{last=undefined;},{
    startRain,
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.42,distanceRatio:.94,targetWorld:{x:0,y:.47,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){unbind();world.free();bench.dispose([model]);},
  });
}
export { mountG6ElecLoop3D, mountG6ElecConductor3D, mountG6ElecSeries3D,
  mountG6ElecMagnet3D, mountG6ElecEfficient3D } from './g6Electricity3dRuntime.js';
export const mountG6CareerHeat3D=(canvas,options)=>mount(canvas,'heat-survey',options);
export const mountG6CareerRain3D=(canvas,options)=>mount(canvas,'rain-design',options);
export const mountG6CareerTools3D=(canvas,options)=>mount(canvas,'job-tools',options);
export const mountG6CareerPlan3D=(canvas,options)=>mount(canvas,'career-plan',options);
