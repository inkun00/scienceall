import { liveInstrument } from './benchTools.js';
import { createClimateField } from './g4ClimateField.js';
import { heatTemperatures } from '../physics/g4Heat.js';
import { planAccepts } from '../physics/g4Plan.js';
import { createBenchLoop, moveGrip, showGrip } from './g4BenchLoop.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { advanceClimateProbe, climateAction, climateHint, basinReadings, climateProbeReady, lessons, observation, record, PROBE_ALIGNMENT_RADIUS, PROBE_SAMPLE_SECONDS } from '../physics/g4Term2BUnit3d.js';
import { gasSample, gasReading, gasSettled, stepGas } from '../physics/g4Gas.js';
import { stepHeat } from '../physics/g4Heat.js';
import { incheonDecades } from '../content/incheonClimate.js';
import { coastalLevel, canHeatCoast, LAND_LIMIT, TIME_ACCELERATION } from '../physics/g4CoastalBasin3d.js';
import { createCoastalApparatus } from './g4CoastalApparatus3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const timestep=1/120;
const {Fixed,Dynamic,KinematicPositionBased}=RAPIER.RigidBodyType;
const zero={x:0,y:0,z:0};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function drawClimateChart(ctx,w,h,state) {
  ctx.fillStyle='#f8fbf9'; ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#266573'; ctx.lineWidth=8; ctx.strokeRect(8,8,w-16,h-16);
  ctx.fillStyle='#11252a'; ctx.font='bold 27px "Malgun Gothic", sans-serif';
  ctx.fillText('인천 관측소 · 10년 평균 기온 (°C)',30,42);
  const left=86, bottom=178, top=66, max=14, height=bottom-top;
  ctx.font='bold 18px "Malgun Gothic", sans-serif';
  for(const tick of [0,7,14]) {
    const y=bottom-height*tick/max;
    ctx.fillStyle='#264b53'; ctx.textAlign='right'; ctx.fillText(tick,left-10,y+6);
    ctx.strokeStyle='#a9c5cc'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(left,y); ctx.lineTo(w-25,y); ctx.stroke();
  }
  ctx.textAlign='center';
  incheonDecades.forEach(({id,years,mean},i)=>{
    const x=left+110+i*206;
    ctx.fillStyle='#264b53'; ctx.fillText(years,x,206);
    if(!state.entries[id]) {
      ctx.fillText('카드를 놓으세요',x,153);
      return;
    }
    const barHeight=height*mean/max;
    ctx.fillStyle=['#6da8bd','#deaa63','#7ba895'][i];
    ctx.fillRect(x-50,bottom-barHeight,100,barHeight);
    ctx.fillStyle='#11252a'; ctx.fillText(mean.toFixed(1),x,bottom-barHeight+24);
  });
  ctx.textAlign='start';
}

async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const lesson=lessons[quest];
  const model=(await new GLTFLoader().loadAsync('/models/g4-climate-'+lesson.model+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(
    new THREE.Vector3(-1.55,0,-1.42),new THREE.Vector3(1.55,1.35,.88)),
    {direction:new THREE.Vector3(.21,6.9,6.4),station:true,boardY:1.04,padding:1.03,minZoom:.26,maxPolar:1.565});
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
  const board=bench.createWallBoard(0,1.05,-1.40,3.64,.82);
  const bins=Object.keys(lesson.zones).length===2;
  const probeTipZ=-.205;
  const portHeight=.33;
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
    } else if(id!=='Probe')bench.addGrabHitbox(mesh,.306,.099,.196,id,targets);
    else { bench.addGrabHitbox(mesh,.175,.107,.257,id,targets);targets.at(-1).position.z=-.046; }
    plaque(label,home.x,.14,home.z+.16,id==='Probe'?.31:.55);
  }
  const field=await createClimateField(bench,model,quest,targets,highlights);
  for (const [id,label] of lesson.rows) {
    addItem(id,label);
    if (quest==='human-activities') {
      const p=node('Site'+id).position;
      const port = new THREE.Mesh(new THREE.CylinderGeometry(.102,.102,.022,20),
        new THREE.MeshStandardMaterial({color:0x287daa,emissive:0x1c7099,emissiveIntensity:.45}));
      port.name='ClimateProbePort'+id;
      port.position.set(p.x,portHeight,p.z+.19);
      bench.scene.add(port);
      bench.owned.push(port);
      sites.set(id,port.position);
      bench.preparePart(port,'Dock'+id,targets,highlights);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.017,.025,portHeight-p.y,12),
        new THREE.MeshStandardMaterial({color:0x597986}));
      stem.position.set(port.position.x,(portHeight+p.y)/2,port.position.z);
      bench.scene.add(stem);
      bench.owned.push(stem);
      const name=bench.createPlaque(({Car:'자동차',Forest:'숲',Plant:'발전소'})[id],
        '#244556',p.x+.286,portHeight+.013,p.z+.185,.333,.112,-.86);
      name.mesh.name='SiteLabel'+id;
    }
  }
  if (sites.size) addItem('Probe','CO₂ 탐침');
  let state,held=null,coastalDrag=false,publishElapsed=0;
  let probeSample=null,probeAlignedSince=0,pointerValid=true,lastLiveReading='';
  let pickPort=null,viewIndex=0;
  const readout=liveInstrument(canvas);
  const zoneOf=(item,s=state)=>s.entries[item.id]??s.pending[item.id];
  const restoreItem=item=>place(item,zoneOf(item)?landing(item.id,zoneOf(item)):item.home,Fixed);
  function liveReading(text) {
    if(text===lastLiveReading) return;
    lastLiveReading=text;
    readout(text);
  }
  const setCoastal=coastalState=>{
    state=record(quest,{...state,coastal:coastalState});
    publish(lesson.guide);
  };
  const coastal=quest==='rising-sea'?createCoastalApparatus(bench,model,targets,highlights,
    ()=>state.coastal,setCoastal,message=>options.onHint?.(message)):null;
  let previousStatus,gauge;
  function publish(message) {
    loop.invalidate();
    const status=climateHint(quest,state);
    if(previousStatus!==status){
      previousStatus=status;
      options.onHint?.(status);
    }
    const temp=state.heat && heatTemperatures(state.heat);
    if(coastal)gauge=basinReadings(state.coastal);
    const lines=coastal?[
      (state.coastal.lamp?'전등 '+state.coastal.watts+' W':'전등 꺼짐')+' · 모형 시간 '+TIME_ACCELERATION+'배',
      '더해진 물 '+gauge.volume+' mL · 모형 수위 '+gauge.depth+' cm',
      '침수 기록 '+Object.keys(state.entries).length+' / '+lesson.rows.length
    ]:temp?[
      '모형 '+state.heat.minutes.toFixed(1)+'분 · 오른쪽 그늘 '+state.heat.shade+'%',
      '왼쪽 '+temp.left.toFixed(1)+' °C    오른쪽 '+temp.right.toFixed(1)+' °C',
      '지붕 온도 기록 '+state.heat.records.length+'회'
    ]:state.plan?[observation(quest,state),'주민의 말과 해결할 일을 연결해요.']:
      [message,observation(quest,state) || '기록 '+Object.keys(state.entries).length+' / '+lesson.rows.length];
    if(quest==='climate-records')
      board(JSON.stringify(state.entries),(ctx,w,h)=>drawClimateChart(ctx,w,h,state));
    else board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,lesson.title,lines));
    options.onChange?.(state);
  }
  function place(item,p,type) {
    // Keyboard/tap docking can start a timed sample without a pointer event.
    loop.invalidate();
    item.rb.setBodyType(type,true);
    item.rb.setTranslation(p,true);
    item.rb.setLinvel(zero,true);
    if (type===KinematicPositionBased) item.rb.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
    item.mesh.updateMatrixWorld(true);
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
  const probeTip=new THREE.Vector3();
  function probeSite() {
    probeTip.set(target.x,portHeight,target.z+probeTipZ);
    const found=nearest(sites,probeTip);
    return found && distance(found[1],probeTip)<=PROBE_ALIGNMENT_RADIUS ? found[0] : null;
  }
  function updateProbeSample(now) {
    const site=pointerValid ? probeSite() : null;
    if (!site || probeSample?.site!==site) probeAlignedSince=now;
    probeSample=advanceClimateProbe(null,site,(now-probeAlignedSince)/1000);
  }
  const hint=message=>options.onHint?.(message);
  function feedback(id,zone) {
    const expected=lesson.rows.find(row=>row[0]===id);
    if(state.plan&&!planAccepts(id,state.entries))return '동전이 부족해요. 놓인 카드를 앞으로 꺼내면 돌려받아요.';
    if(expected && zone && zone!==expected[2])return '이곳에 맞는지 다시 살펴보세요. '+({
      'climate-records':'하루의 기록과 10년 평균은 기간이 달라요.',
      'human-activities':'주변의 농도와 그곳에서 직접 내보내는 양을 구분해요.',
      'rising-sea':'수위가 올라갈수록 낮은 곳부터 물에 잠겨요.',
      'climate-impacts':'연못, 밭, 지붕에서 어떤 변화가 일어날까요?',
      'climate-plan':'배출을 줄이는 일과 지금의 더위에 대비하는 일을 구분해요.'
    })[quest];
    return '받침에 놓거나 앞쪽으로 꺼내요. 놓기 어려우면 시점을 바꿔 보세요.';
  }
  function release(cancelled,e) {
    loop.invalidate();
    if(e){
      const r=canvas.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelled=true;
    }
    if(field.finish(cancelled,state,act,hint))return;
    if(pickPort){
      const port=pickPort;pickPort=null;
      if(!cancelled&&e&&Math.hypot(e.clientX-port.x,e.clientY-port.y)<12)act({type:'probe',id:port.id});
      return;
    }
    if(coastalDrag) {coastalDrag=false;coastal.onUp(cancelled);return;}
    bench.showHand(null);
    if (!held) return;
    const item=held,id=item.id;
    held=null;
    if(id==='Probe') updateProbeSample(performance.now());
    const sample=probeSample;
    if(id==='Probe') {probeSample=null;liveReading('');}
    if (cancelled || !pointerValid) {
      restoreItem(item);
      return;
    }
    if (id==='Probe') {
      const site=probeSite();
      place(item,item.home,Fixed);
      if (!site || sample?.site!==site || !climateProbeReady(sample)) {
        options.onHint?.('탐침 끝을 파란 지점에 맞춘 채 표시가 찰 때까지 기다려 보세요.');
        return;
      }
      state=record(quest,gasSample(state,site));
      const reading=gasReading(state,site);
      publish(reading);
      options.onHint?.(state.ready?climateHint(quest,state):reading+(site==='Car'&&!gasSettled(state.gas)?' · 비교하려면 값이 일정해진 뒤 다시 재세요.':' · 기록했어요.'));
      return;
    }
    const [zone,p]=nearest(zones,target);
    if(zoneOf(item) && target.z>.279) {
      state=climateAction(quest,state,{type:'place',id,zone:''});
      restoreItem(item);
      publish('앞으로 꺼냈어요.');hint('앞으로 꺼냈어요. '+climateHint(quest,state));
      return;
    }
    const aligns=Math.abs(target.x-p.x)<=(bins?.58:.36) && Math.abs(target.z-p.z)<=.233;
    if (!aligns || zoneOf(item)===zone || climateAction(quest,state,{type:'place',id,zone})===state) {
      restoreItem(item);
      hint(aligns && zoneOf(item)===zone?'앞으로 끌어 꺼낼 수 있어요.':feedback(id,aligns?zone:null));
      return;
    }
    const drop=landing(id,zone);
    drop.y+=.27;
    place(item,drop,Dynamic);
    falling.set(id,{zone,elapsed:0});
  }
  const finalRay=new THREE.Raycaster(), ndc=new THREE.Vector2();
  function moveHeld(ray) {
    if (!held) return;
    pointerValid=Boolean(ray.ray.intersectPlane(plane,hit));
    if(!pointerValid) {
      probeSample=null;
      return;
    }
    target.x=THREE.MathUtils.clamp(hit.x+offset.x,-1.42,1.42);
    target.z=THREE.MathUtils.clamp(hit.z+offset.z,-.70,.69);
    if (held.id==='Probe') {
      const site=probeSite();
      target.y=site ? portHeight+.003 : .41;
      updateProbeSample(performance.now());
    }
    moveGrip(held,target);
  }
  let heldPointer=null;
  function act(action) {
    if(held?.id==='Probe' && heldPointer===null)release(true);
    if (held || falling.size || coastal?.busy() || field.busy()) {
      options.onHint?.('도구를 내려놓은 뒤 다시 눌러 보세요.');
      return;
    }
    if (action.type==='probe' && sites.has(action.id)) {
      // Dock the same probe for tap/keyboard users. Keep the tip check and dwell.
      held=items.get('Probe');
      heldPointer=null;
      pointerValid=true;
      probeSample=null;
      target.copy(sites.get(action.id));
      target.z-=probeTipZ;
      target.y+=.003;
      place(held,target,KinematicPositionBased);
      options.onHint?.('탐침을 대고 있어요. 값이 일정해지면 기록해요.');
      return;
    }
    const next=climateAction(quest,state,action);
    if(next===state) {
      hint(action.type==='heat-record'?'30분까지 비교한 뒤 새 조건의 온도를 기록해요.':feedback(action.id,action.zone));
      return;
    }
    for(const item of items.values()) {
      const zone=zoneOf(item,next);
      if(zone!==zoneOf(item)) place(item,zone?landing(item.id,zone):item.home,Fixed);
    }
    state=next;
    const message=state.pending[action.id]?'예상으로 보관했어요. 실제로 확인하면 기록돼요.':
      climateHint(quest,state);
    publish(message);
    options.onHint?.(message);
  }
  function finalPointer(e) {
    if(coastalDrag) {coastal.finalPointer(e,canvas);return;}
    if(field.busy())return;
    if(!held || heldPointer!==e.pointerId) return;
    const rect=canvas.getBoundingClientRect();
    ndc.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
    finalRay.setFromCamera(ndc,bench.camera);
    moveHeld(finalRay);
  }
  canvas.addEventListener('pointerup',finalPointer,true);
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    nearby:true,checkpoint:()=>()=>release(true),
    onHandMode:options.onHandMode,
    onHover:id=>{bench.setHighlights(highlights,id);loop.invalidate();},
    onItemDown(pick,_ray,e) {
      loop.invalidate();
      if(held && heldPointer===null) release(true);
      if (field.start(pick.part,_ray,state))return;
      if (pick.part.startsWith('Dock')){
        pickPort={id:pick.part.slice(4),x:e.clientX,y:e.clientY};return;
      }
      if (coastal?.handles(pick.part)) {
        const result=coastal.onDown(pick,e.pointerId);
        coastalDrag=result?.mode!=='orbit';
        return result;
      }
      if (!items.has(pick.part) || falling.has(pick.part)) return {mode:'orbit',cursor:'orbit'};
      held=items.get(pick.part);
      heldPointer=e.pointerId;
      pointerValid=true;
      probeSample=null;
      plane.constant=-pick.point.y;
      offset.copy(held.mesh.position).sub(pick.point);
      target.copy(held.mesh.position);
      target.y=held.id==='Probe'?.41:.66;
      place(held,target,KinematicPositionBased);
    },
    onItemMove(ray) {
      loop.invalidate();
      if(field.busy()){field.move(ray);return;}
      if (coastalDrag) {coastal.onMove(ray);return;}
      moveHeld(ray);
    },
    onItemUp:release
  });
  function step() {
    if(state.gas || state.heat) {
      const next=state.gas?stepGas(state,timestep):stepHeat(state,timestep);
      if(next!==state) {
        state=next;
        publishElapsed+=timestep;
        if(publishElapsed>=.24 || (state.gas?gasSettled(state.gas):!state.heat.running)) {
          publishElapsed=0;
          publish(lesson.guide);
        }
      }
    }
    if(coastal) {
      const before=state.coastal, after=coastal.step(timestep);
      if(after!==before) {
        const level=coastalLevel(after);
        state={...state,coastal:after,level};
        publishElapsed+=timestep;
        if(publishElapsed>=.24 || after.ice.some((block,i)=>block.at!==before.ice[i].at)) {publishElapsed=0;state=record(quest,state);publish(lesson.guide);}
      } else if(publishElapsed>0) {publishElapsed=0;state=record(quest,state);publish(lesson.guide);}
    }
    if(held?.id==='Probe') {
      updateProbeSample(performance.now());
      if(climateProbeReady(probeSample) && heldPointer===null && gasSettled(state.gas)) release(false);
      else if(climateProbeReady(probeSample)) liveReading(gasReading(state,probeSample.site)+
        (gasSettled(state.gas)?' · 놓아 기록하세요.':' · 값이 바뀌고 있어요.'));
      else if(probeSample) liveReading('모형값 확인 중 '+Math.min(90,10*Math.floor(10*probeSample.elapsed/PROBE_SAMPLE_SECONDS))+'%');
      else liveReading('탐침 끝을 파란 지점에 맞추세요.');
    }
    if(!held && !falling.size)return;
    for (const {rb} of items.values()) {
      rb.resetForces(true);
      rb.resetTorques(true);
    }
    world.step();
    for (const item of items.values()) item.mesh.position.copy(item.rb.translation());
    for (const [id,drop] of falling) {
      const {zone}=drop;
      const item=items.get(id),p=landing(id,zone), speed=item.rb.linvel();
      drop.elapsed+=timestep;
      if (distance(item.mesh.position,p)<.055 &&
          Math.abs(item.mesh.position.y-p.y)<.012 && Math.hypot(speed.x,speed.y,speed.z)<.10) {
        falling.delete(id);
        const next=climateAction(quest,state,{type:'place',id,zone});
        if(next===state) {
          restoreItem(item);
          hint(feedback(id,zone));
          continue;
        }
        state=next;
        place(item,p,Fixed);
        const message=state.ready||state.coastal||state.pending[id]?climateHint(quest,state):lesson.zones[zone]+'에 놓았어요.';
        publish(message);
        hint(message);
      } else if(item.mesh.position.y<-.2 || drop.elapsed>1.3) {
        falling.delete(id);
        place(item,item.home,Fixed);
        options.onHint?.('카드가 자리에 안착하지 않았어요. 다시 놓아 보세요.');
      }
    }
  }
  function reset(saved) {
    previousStatus=undefined;
    unbind.cancel();field.reset();pickPort=null;
    coastalDrag=false;
    coastal?.reset();
    publishElapsed=0;
    held=null;
    heldPointer=null;
    probeSample=null;
    liveReading('');
    falling.clear();
    bench.showHand(null);
    state=record(quest,saved);
    for (const item of items.values())
      restoreItem(item);
    bench.setHighlights(highlights,null);
    publish(climateHint(quest,state));
  }
  function active(){
    if(held || falling.size || state.heat?.running || (state.gas && !gasSettled(state.gas)))return true;
    if(!coastal)return false;
    const {ice,runoffGrams}=state.coastal;
    return coastal.busy() || publishElapsed>0 || runoffGrams>0 ||
      ice.some(block=>canHeatCoast(state.coastal,block));
  }
  const loop=createBenchLoop(bench,timestep,step,active,now=>{
    coastal?.render(now);
    const message=field.update(state,probeSample,held?.id);
    if(coastal)liveReading('수조 '+gauge.depth+' · 컵 '+coastal.cupLevel().toFixed(1)+' cm · '+
      (state.coastal.seaGrams+state.coastal.runoffGrams>=LAND_LIMIT-1e-9?'육지 가열 종료':(state.coastal.lamp?state.coastal.watts:0)+' W'));
    else if(message)liveReading(message);
    showGrip(bench,held);
  });
  reset(options.initialValue);
  return {
    act,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.31,z:0}});},
    closeView(){
      const views={
        'climate-records':[[-.974,.328,-.703,.322,1.16],[.312,.232,-.802,.603,1.14],[0,1.018,-1.36,.842,1.4]],
        'human-activities':[[-.764,.156,-.804,.502,.62],[.659,.213,-.713,.488,1.07],[-.24,.159,.188,.673,.55]],
        'rising-sea':[[-.963,.492,-.463,.38,1.18],[1.143,.314,.435,.32,1.32],[0,.276,-.172,.807,1.328]],
        'climate-impacts':[[.126,.305,-.74,.463,.866],[.597,.278,-.577,.419,.75],[0,.218,-.23,.848,.716]],
        'climate-plan':[[-.75,.196,-.717,.485,.89],[.792,.245,-.77,.413,1.13],[0,.138,.128,.895,.58]]
      }[quest];
      const [x,y,z,distanceRatio,polar]=views[viewIndex++%views.length];
      bench.cameraRig.setView({azimuth:0,polar,distanceRatio,targetWorld:{x,y,z}});
    },
    resetCamera(){viewIndex=0;bench.cameraRig.reset();},
    resetApparatus(){reset();options.onHint?.(lesson.guide);},
    dispose(){loop.dispose();canvas.removeEventListener('pointerup',finalPointer,true);unbind();world.free();bench.dispose([model]);}
  };
}

export const mountG4ClimateRecords3D=(canvas,options)=>mount(canvas,'climate-records',options);
export const mountG4ClimateActivities3D=(canvas,options)=>mount(canvas,'human-activities',options);
export const mountG4ClimateSea3D=(canvas,options)=>mount(canvas,'rising-sea',options);
export const mountG4ClimateImpacts3D=(canvas,options)=>mount(canvas,'climate-impacts',options);
export const mountG4ClimatePlan3D=(canvas,options)=>mount(canvas,'climate-plan',options);
