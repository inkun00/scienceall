import * as T from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {initializePhysics} from '../physics/piston3d.js';
import {lessons,record,labelsFor,accepts,planets,phaseAt,northStars,direction,sightError,validPlan} from '../physics/g4Term2AUnit3d.js';
import {lunarSites,patchSize,underLoupe,altitude} from '../physics/lunarTerrain.js';
import {createMatterWorkshop,bindPointerController,drawBoard} from './matterUnit3dRuntime.js';
import {buildSkyBench} from './nightSkyModels.js';
import {benchStation} from './benchStation.js';
import {moveGrip} from './g4BenchLoop.js';

const dt=1/120,zero={x:0,y:0,z:0},rad=Math.PI/180;
const clamp=T.MathUtils.clamp;
const fixed=RAPIER.RigidBodyType.Fixed,fall=RAPIER.RigidBodyType.Dynamic;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

async function mount(canvas,quest,options={}){
  const surface=quest==='moon-surface',calendar=quest==='moon-calendar',planet=quest==='planet-map',stars=quest==='polaris-route';
  const [model]=await Promise.all([
    new GLTFLoader().loadAsync('/models/g4-sky-'+quest+'.glb').then(g=>g.scene),
    initializePhysics()
  ]);
  const room=await createMatterWorkshop(canvas,new T.Box3(
    new T.Vector3(-1.53,0,-1.42),new T.Vector3(1.53,1.34,.85)),
    {direction:new T.Vector3(.12,7,6.77),minZoom:.044,maxPolar:1.563,station:true,boardY:1.11,minAzimuth:-Math.PI,maxAzimuth:Math.PI});
  room.scene.add(model);
  const n=id=>model.getObjectByName(id);
  let exhibit;
  try{exhibit=await buildSkyBench(room,model,quest);}catch(e){room.dispose([model]);throw e;}
  const {rows,title,guide}=lessons[quest],labels=labelsFor(quest);
  if(planet)delete labels.Compare;
  const board=room.createWallBoard(0,1.12,-1.32,2.72,.59);
  const plaque=(label,x,y,z,width)=>room.createPlaque(label,'#294f60',x,y,z,width,.099,-.66);
  const view=id=>()=>n(id).position.clone();
  const dayInfo=day=>{
    const phase=phaseAt(day);
    return '모형 음력 '+day+'일 · 밝은 면 '+Math.round(phase.illuminated*100)+'% · '+phase.side;
  };
  const rangeNote=id=>{
    const site=lunarSites[id];
    return '폭 '+site.width.toLocaleString('ko-KR')+' km · 높이 '+site.exaggeration+'배 · 금색 '+(site.width/5).toFixed(1)+' km';
  };
  const views={
    'moon-surface':[
      ['확대경',view('Lens'),.144,.13,0],
      ['비의 바다',view('Mare'),.358,.521,.1,()=>rangeNote('Mare')],
      ['티코 충돌구',view('Crater'),.312,.693,-.28,()=>rangeNote('Crater')]],
    'moon-calendar':[
      ['날짜별 달',view('Display'),.278,.843,0],
      ['날짜판',view('DateWheel'),.208,.51,.12],
      ['관찰 계획',view('Plan'),.165,.761,.23,()=>state.entries.Plan??'다음 달 날짜와 시각을 정하고 카드를 놓아요.']],
    'planet-map':[
      ...rows.map(([id,name],i)=>[name,view(id),.122,.882,.056,()=>name+' 모형 · '+(i+1)+'번 궤도 · 크기와 거리는 우주에서 비교해요.']),
      ['지구와 목성',[0,.445,-.586],.201,1.45,0,()=>'같은 축척 · 목성 지름은 지구의 약 11배']],
    'polaris-route':[
      ['북쪽 하늘',[-.371,.14,-.178],.531,.11,0],
      ['국자 끝',[-.612,.164,.121],.235,.302,.17,()=>'첫 칸을 메라크와 두베에 맞춰요.'],
      ['북극성',view('North'),.203,.401,-.033,()=>'약 다섯 간격 더 간 곳 근처예요.']]
  };
  const station=benchStation(room,canvas,views[quest]);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=dt;
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.49,.031,.75).setTranslation(0,.047,0));
  const items=new Map(),zones=new Map(),targets=[],highlights={},falling=new Set();
  let state,held,frame,reading='',day=1,date='',time='',sideDays=[],planDocked=false,angle=-35,strip=0;
  const hint=msg=>options.onHint?.(msg);
  const target=new T.Vector3(),plane=new T.Plane(new T.Vector3(0,1,0)),hit=new T.Vector3(),offset=new T.Vector3();
  function addItem(id,label){
    const mesh=n(id),home=mesh.position.clone();
    const bounds=new T.Box3().setFromObject(mesh,true),bottom=home.y-bounds.min.y;
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(home.x,home.y,home.z)
      .lockRotations().setCcdEnabled(true));
    const r=planet?.082:calendar&&id!=='Plan'?.071:.045;
    const shape=planet?RAPIER.ColliderDesc.ball(r):RAPIER.ColliderDesc.cuboid(r,.015,r).setTranslation(0,.015-bottom,0);
    world.createCollider(shape.setSensor(id==='Lens').setFriction(.71),rb);
    items.set(id,{id,mesh,home,rb,bottom});
    room.preparePart(mesh,id,targets,highlights);
    plaque(label,home.x,.145,.664,planet?.295:.393);
  }
  for(const [id,label,zone,text] of rows){
    addItem(id,label);
    const p=n(zone).position.clone();
    if(surface){p.z=.299;p.y=.108;}
    zones.set(zone,p);
    world.createCollider(RAPIER.ColliderDesc.cuboid(planet?.12:.089,.012,.089).setTranslation(p.x,p.y-.012,p.z));
    if(zone!=='North'&&!surface)plaque(text,p.x,p.y+.071,p.z-(planet?.14:.119),planet?.248:.36);
  }
  if(surface){
    addItem('Lens','확대경');plaque('비의 바다',-.521,.284,-.687,.501);plaque('티코 충돌구',.521,.284,-.687,.536);
  }
  if(calendar){room.preparePart(n('DateWheel'),'DateWheel',targets,highlights);plaque('날짜',-1.205,.239,-.51,.294);}
  if(stars)room.preparePart(n('Rule'),'Rule',targets,highlights);
  if(planet)plaque('지름 약 11배',.72,.34,-.553,.61);

  function move(item,p,type=fixed){
    item.rb.setBodyType(type,true);item.rb.setTranslation(p,true);
    item.rb.setLinvel(zero,true);item.rb.setAngvel(zero,true);
    if(item.rb.isKinematic())item.rb.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
  }
  function landing(item){
    const zone=rows.find(r=>r[0]===item.id)[2],p=zones.get(zone).clone();
    p.y+=item.bottom;return p;
  }
  function refresh(message){
    const count=Object.keys(labels).filter(k=>state.entries[k]).length;
    const lines=[message??'도구를 집고 직접 관찰해요.','관찰 기록 '+count+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));station.dirty();
    const pose={};
    for(const [id,item] of items){
      if(id==='Lens'||falling.has(id))continue;
      if(state.entries[id]||(id==='Plan'&&planDocked))pose[id]=id===held?.id?held.yaw:item.mesh.rotation.y;
    }
    const saved=surface?{lens:held?.id==='Lens'?[...held.start.toArray(),held.yaw]:[...n('Lens').position.toArray(),n('Lens').rotation.y]}:
      calendar?{day:held?.id==='DateWheel'?held.original:day,date,time,planDocked,sideDays}:
      stars?{angle:held?.id==='Rule'?held.original:angle}:{};
    options.onChange?.({...state,sky:{...saved,pose}});
  }
  function enter(id,value){
    const entries={...state.entries};
    if(value)entries[id]=value;else delete entries[id];
    state=record(quest,{entries});refresh(value?labels[id]+' · '+value:'자리에서 꺼냈어요.');
  }
  function calendarChange(value,commit){
    day=clamp(Math.round(value),1,30);
    exhibit.date(day);options.onPlan?.(day,date,time);reading=dayInfo(day);
    if(!commit)return;
    if(day===8||day===23)sideDays=[...new Set([...sideDays,day])];
    if(sideDays.length===2)enter('Sides','음력 8일 오른쪽 · 23일 왼쪽');
    else refresh(reading);
    hint(sideDays.length===2?'8일에는 오른쪽이, 23일에는 왼쪽이 밝아요.':
      '날짜별로 빛을 받는 쪽을 비교해요. '+(sideDays.length?'이제 '+(day===8||sideDays.includes(8)?23:8)+'일을 살펴요.':'8일과 23일은 어떻게 다를까요?'));
  }
  function planChange(){
    options.onPlan?.(day,date,time);
    if(planDocked)enter('Plan',validPlan(date,time)?date+' · '+time:null);
    else refresh('다음 달 관찰 계획을 작성해요.');
    hint(!date||!time?'날짜와 관찰 시각을 모두 정해요.':planDocked?'계획을 저장했어요. 날씨와 달이 뜨는 시각을 확인하세요.':'계획 카드를 다음 달 칸에 놓아요.');
  }
  function aim(value,commit){
    angle=clamp(value,-70,70);exhibit.orient(angle*rad);options.onRule?.(Math.round(angle));
    const gap=sightError(angle*rad);
    const aligned=Math.abs(gap)<=4;
    reading=aligned?'두 별과 정렬 · 두베에서 약 다섯 간격 더 나아가요.':'자와 두 별 방향 차이 '+Math.abs(gap).toFixed(1)+'°';
    if(commit){
      if(aligned)enter('Sight','메라크 → 두베 → 약 다섯 간격');
      else refresh(reading);
      hint(aligned?'두 별을 이었어요. 끝의 금색 고리 가까이에 북극성이 보여요.':'자를 돌려 첫 두 눈금에 메라크와 두베를 맞춰요.');
    }
  }
  function scan(p,commit=false){
    let subject=null;
    for(const [id,site] of Object.entries(lunarSites)){
      const probe=underLoupe(p,n(id).position,site);
      if(!probe.over)continue;
      const h=altitude(site,exhibit.grids[id],probe.u,probe.v);
      const gap=p.y-n(id).position.y-h/site.width*patchSize*site.exaggeration;
      if(gap<.115||gap>.355){
        reading='초점 거리 밖 · 확대경 높이를 바꿔요.';
        exhibit.scan(p,false);return;
      }
      subject=id;
      const elevation=(h>0?'+':'')+h.toFixed(2)+' km';
      reading=site.label+' 주변 · 기준면에서 '+elevation+' · 높이 '+site.exaggeration+'배'+(probe.inside?'':' · 중앙 쪽으로 이동');
      if(commit&&probe.inside){
        enter('Inspect'+id,(id==='Crater'?'둥근 테두리 안의 함몰':'넓고 어두운 평원')+' · '+elevation);
        hint('확대한 표면과 주변을 비교해요. '+site.label+' 지름 약 '+Math.round(site.diameter).toLocaleString('ko-KR')+' km');
      }
      break;
    }
    if(!subject)reading='확대경을 지형 위로 옮겨요. 각 판의 금색 눈금은 폭의 1/5이에요.';
    exhibit.scan(p,!!subject);
  }
  function dock(item){
    move(item,landing(item));
    const [id,label,,text]=rows.find(r=>r[0]===item.id);
    if(id==='Plan'){planDocked=true;planChange();return;}
    enter(id,text);
    hint(label+' → '+text+'에 놓았어요. '+(surface?'핀과 확대경의 순서는 자유예요.':
      calendar&&!state.entries.Sides?'날짜 손잡이로 8일과 23일을 비교해요.':
      planet?'실제 거리와 크기는 우주에서 기록해요.':stars?'방향과 분류를 확인해요.':'다시 잡아 바꿀 수 있어요.'));
  }
  function drop(item){
    const {id}=item,p=item.mesh.position;
    if(id==='Lens'){
      move(item,p);scan(p,true);refresh(reading);return;
    }
    if(id==='Plan')planDocked=false;
    if(state.entries[id])enter(id,null);
    const [zone,center]=[...zones].sort((a,b)=>distance(a[1],p)-distance(b[1],p))[0];
    let near=distance(p,center)<(planet?.154:stars?.154:calendar?.19:.213);
    if(surface)near=Math.abs(center.x-p.x)<.288&&p.z>=-.513&&p.z<.405;
    const tooHigh=p.y>.752;
    if(!near||!accepts(quest,id,zone)||tooHigh){
      item.mesh.rotation.y=0;move(item,item.home);
      hint(tooHigh?'높이를 낮춰 홈에 놓아요.':near?'이 칸과 특징이 달라요. 다른 자리를 비교해요.':'도구를 제자리로 가져왔어요. 받침을 찾아 놓아요.');
      refresh('도구를 다시 놓을 수 있어요.');return;
    }
    const goal=landing(item);goal.y=Math.max(goal.y+.018,p.y);
    move(item,goal,fall);falling.add(id);
  }
  function adjust(dx,dy){
    if(!held)return false;
    if(held.id==='DateWheel'){
      strip=clamp(strip+dx*.18,1,30);calendarChange(strip,false);
    }else if(held.id==='Rule')aim(angle+dx*.59,false);
    else{
      target.y=clamp(target.y-dy*.004,held.id==='Lens'?.138:held.item.bottom+.083,.94);
      held.mesh.rotation.y+=dx*.018;moveGrip(held.item,target);
      if(held.id==='Lens')scan(target);
    }
    return true;
  }
  function finish(cancel){
    if(!held)return;
    const {id,item,start,yaw,original}=held;held=null;room.showHand(null);
    if(id==='Rule')aim(cancel?original:angle,!cancel);
    else if(id==='DateWheel')calendarChange(cancel?original:day,!cancel);
    else if(cancel){
      move(item,start);item.mesh.rotation.y=yaw;if(id==='Lens')scan(start);
    }else{
      move(item,target);drop(item);
    }
    if(cancel)hint('취소했어요. 시작한 위치와 기록을 유지해요.');
    station.dirty();
  }
  const unbind=bindPointerController(canvas,room.cameraRig,targets,{
    onHandMode:options.onHandMode,nearby:true,checkpoint:()=>()=>finish(true),
    onHover(id){room.setHighlights(highlights,id);station.dirty();},
    onItemDown(pick,ray){
      const id=pick.part;
      if(falling.has(id))return {mode:'orbit',cursor:'orbit'};
      const item=items.get(id),mesh=n(id);
      held={id,item,mesh,start:mesh.position.clone(),yaw:mesh.rotation.y,original:id==='Rule'?angle:day};
      strip=day;
      plane.constant=-Math.min(pick.point.y,.20);
      if(ray.ray.intersectPlane(plane,hit))offset.copy(held.start).sub(hit);else offset.set(0,0,0);
      target.copy(held.start);
      if(item){
        target.y=id==='Lens'?.42:.52;
        move(item,target,RAPIER.RigidBodyType.KinematicPositionBased);
        if(id==='Lens')scan(target);
      }
      hint(id==='Lens'?'관찰 지점 위에서 놓으면 고도가 기록돼요.':id==='Rule'?'황금 손잡이를 돌려 두 별 위로 자를 맞춰요.':
        id==='DateWheel'?'좌우로 돌려 날짜를 바꾸고 놓아요.':'잡은 채 휠로 돌리고 Q·E로 높이를 바꿔요.');
    },
    onItemMove(ray,e,dx,dy){
      if(!held)return;
      if(held.id==='DateWheel'){adjust(dx-dy,0);return;}
      if(!ray.ray.intersectPlane(plane,hit))return;
      if(held.id==='Rule'){
        if(distance(hit,held.start)>.06)aim(direction(held.start,hit)/rad,false);
        return;
      }
      target.x=clamp(hit.x+offset.x,-1.388,1.388);
      target.z=clamp(hit.z+offset.z,-.624,.653);
      moveGrip(held.item,target);if(held.id==='Lens')scan(target);
    },
    onItemUp:finish,
    onItemWheel(delta,e){return adjust(e.shiftKey?0:delta/9,e.shiftKey?delta*.175:0);},
    onItemAdjust:adjust,
  });
  const key=e=>{
    if(!held?.item||e.altKey||e.ctrlKey||e.metaKey||!['KeyQ','KeyE'].includes(e.code))return;
    e.preventDefault();adjust(0,e.code==='KeyQ'?-10:10);
  };
  canvas.addEventListener('keydown',key);
  function step(){
    world.step();
    for(const id of falling){
      const item=items.get(id),rb=item.rb,p=landing(item);
      item.mesh.position.copy(rb.translation());
      if(item.mesh.position.y>p.y+.007||Math.abs(rb.linvel().y)>.085)continue;
      falling.delete(id);dock(item);
    }
  }
  function reset(saved){
    held=null;room.showHand(null);falling.clear();state=record(quest,saved);
    const data=saved?.sky??{};
    const plan=state.entries.Plan?.split(' · ');
    planDocked=!!plan||data.planDocked===true;
    date=data.date??plan?.[0]??'';time=data.time??plan?.[1]??'';
    for(const [id,item] of items){
      const docked=!!state.entries[id]||id==='Plan'&&planDocked;
      move(item,docked?landing(item):item.home);
      item.mesh.rotation.y=docked&&Number.isFinite(data.pose?.[id])?data.pose[id]:0;
    }
    if(surface){
      if(Array.isArray(data.lens)&&data.lens.length===4&&data.lens.every(Number.isFinite)){
        const [x,y,z,yaw]=data.lens;
        move(items.get('Lens'),{x,y,z});n('Lens').rotation.y=yaw;
      }
      scan(n('Lens').position);
    }
    if(planet)reading='실험대는 순서 모형 · 우주에서 지름과 거리를 같은 축척으로 비교해요.';
    if(stars)aim(Number.isFinite(data.angle)?data.angle:-35,false);
    if(calendar){
      sideDays=state.entries.Sides?[8,23]:[8,23].filter(d=>Array.isArray(data.sideDays)&&data.sideDays.includes(d));
      calendarChange(Number.isFinite(data.day)?data.day:1,false);
    }
    hint(calendar&&planDocked&&!state.entries.Plan?'카드를 꽂았어요. 빠진 날짜나 시각을 정해요.':
      state.ready?'모든 관찰이 기록됐어요. 근거를 설명해요.':guide);
    room.setHighlights(highlights,null);refresh('관찰 기록이 연결돼요.');
  }
  let previous=0,acc=0;
  const hand=new T.Vector3();
  function draw(now){
    if(held||falling.size){
      acc+=Math.min(.08,(now-previous)/1000);
      while(acc>=dt){step();acc-=dt;}
    }else acc=0;
    previous=now;
    if(held){
      if(held.id==='Rule')n('Handle').getWorldPosition(hand);else hand.copy(held.mesh.position);
      room.showHand({x:hand.x+.054,y:hand.y+.123,z:hand.z+.05,pose:'grab'});
    }
    station.render(reading,Boolean(held||falling.size),0);
    frame=requestAnimationFrame(draw);
  }
  const navigation=station.controls(unbind);
  reset(options.initialValue);frame=requestAnimationFrame(draw);
  return {
    ...navigation,
    action(id,value){
      unbind.cancel();
      if(id==='age'&&calendar)calendarChange(Number(value)+1,true);
      if(id==='date'&&calendar){date=value;planChange();}
      if(id==='time'&&calendar){time=value;planChange();}
      if(id==='angle'&&stars)aim(value,true);
      station.dirty();
    },
    eyeLevel(){navigation.resetCamera();room.cameraRig.setView({azimuth:.04,polar:1.31,distanceRatio:.84,targetWorld:{x:0,y:.275,z:0}});},
    resetApparatus(){navigation.resetCamera();reset();options.onReset?.();},
    dispose(){
      cancelAnimationFrame(frame);canvas.removeEventListener('keydown',key);
      unbind();station.dispose();exhibit.dispose?.();world.free();room.dispose([model]);
    }
  };
}
export const mountG4SkyMoonSurface3D=(canvas,options)=>mount(canvas,'moon-surface',options);
export const mountG4SkyMoonCalendar3D=(canvas,options)=>mount(canvas,'moon-calendar',options);
export const mountG4SkyPlanetMap3D=(canvas,options)=>mount(canvas,'planet-map',options);
export const mountG4SkyPolaris3D=(canvas,options)=>mount(canvas,'polaris-route',options);
