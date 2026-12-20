import {exhibitMesh,loadToolModel} from './toolModel.js';
import {benchStation} from './benchStation.js';
import {flank,ejecta,safetyEvent,groundAcceleration,underTap,refillCan} from '../physics/g4Term1BUnit3d.js';
import {createFieldPainter} from './g4Optics.js';
import {optics,objectives,opticalField,featureInField,samples as specimens} from '../physics/microscope.js';
import { streamFlow, streamGrains, streamSurface } from './g4StreamSurface.js';
import { dressExhibit } from './g4ExhibitDetails.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { lessons,record,pieces,stations,matches,samples,bedHeight,grainAcceleration,
  streamJet,inFocus,fitsSlide,fitsSlot,sedimentStage,lavaStep,shake,chronicles,capturePhase,readingAt,sceneFrame } from '../physics/g4Term1BUnit3d.js';
import { createMatterWorkshop,bindPointerController,drawBoard } from './matterUnit3dRuntime.js';

const dt=1/120, zero={x:0,y:0,z:0};
const dynamic=RAPIER.RigidBodyType.Dynamic, fixed=RAPIER.RigidBodyType.Fixed;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=THREE.MathUtils.clamp;

// A display frame may have no 1/120 s physics tick. Show the latest grip
// immediately, and let Rapier compute its kinematic velocity on the next tick.
export function trackHeldTool({mesh,body},target){
  body.setNextKinematicTranslation(target);
  mesh.position.copy(target);
}

function setupRiver(lab){
  const can=lab.tool('Can',{height:.88,half:[.134,.12,.13]});
  const tank=lab.node('Reservoir'),water=lab.node('TapStream');
  let filling=false;
  lab.pick('Tap');
  lab.plaque('급수',1.274,.151,.652,.31);
  lab.plaque('상류',-1.03,.66,-.58);
  lab.plaque('하류',1.05,.29,-.56);
  const readout=lab.plaque('물 100%',-.788,.146,.605,.69);
  const angle=-Math.atan(.25);
  lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.92/Math.cos(angle),.045,.31)
    .setTranslation(-.32,bedHeight(-.32)-.045,-.16)
    .setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)}).setFriction(.16));
  for(const z of [-.47,.15])lab.world.createCollider(
    RAPIER.ColliderDesc.cuboid(1.29,.32,.01).setTranslation(0,.39,z));
  const grains=streamGrains().map(seed=>{
    const item=lab.particleBody(new THREE.Object3D(),seed.start,seed.radius);
    item.body.lockRotations(true,true);
    item.body.collider(0).setFriction(seed.coarse?.134:.055);
    item.body.collider(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    item.body.collider(0).setMass(.002*(seed.radius/.016)**3);
    return {...item,...seed};
  });
  const view=streamSurface(lab.node('Channel'),grains);
  const stages={erosion:'상류의 흙이 물에 깎여요',transport:'모래가 물길을 따라 이동해요',deposit:'완만한 하류에 모래가 쌓여요'};
  let remaining=1,tip=0,inflow=0,source=-1,side=-.16,elapsed=0;
  let last='',nextDraw=0,nextSave=0,pending=false,previous,baseline=0,peak=0;
  const movedCount=()=>grains.reduce((n,g)=>n+Number(g.body.translation().x>g.start.x+.035),0);
  function snapshot(){
    const bed=grains.map(g=>{
      const {x,y,z}=g.body.translation();
      return [x,y,z].map(v=>Math.round(v*10000)/10000);
    });
    const {x,z}=can.mesh.position;
    const parked=lab.holding('Can') && previous ? previous.can : [x,z];
    return {remaining,bed,can:parked,source,side,baseline,peak,filling};
  }
  function saveRiver(){
    lab.inspect(snapshot());nextSave=lab.time()+.4;
  }
  function display(rate){
    const line='물 '+Math.round(remaining*100)+'% · 유량 '+Math.round(rate*100)+'%';
    if(last!==line){readout.update(line,'#285260');last=line;}
    tank.position.y=-.10+.152*remaining;tank.visible=remaining>0;
    // Water stays level as the can tilts. Clip the remaining disc to the mouth.
    tank.rotation.z=-tip;
    tank.position.x=Math.sin(tip)*tank.position.y;
    tank.scale.x=Math.max(.51,Math.cos(tip));
    let moved=0,deposit=0,fine=0,coarse=0;
    for(const g of grains){
      const p=g.body.translation();
      if(p.x-g.start.x<=.035)continue;
      moved++;
      if(g.coarse)coarse++;else fine++;
      if(sedimentStage(p.x,g.body.linvel().x)==='deposit'&&p.y<.17)deposit++;
    }
    lab.read?.((filling?'급수 중 · ':'모형 · ')+line+' · 이동 '+moved+'개 (고운 모래 '+fine+', 굵은 모래 '+coarse+') · 하류 퇴적 '+deposit+'개 · 이번 이동 '+Math.max(0,moved-baseline)+'개 · 최대 유량 '+Math.round(peak*100)+'%');
  }
  function restore(saved){
    inflow=elapsed=tip=nextDraw=nextSave=0;pending=false;
    baseline=Number.isInteger(saved?.baseline)?clamp(saved.baseline,0,grains.length):0;
    peak=Number.isFinite(saved?.peak)?clamp(saved.peak,0,1):0;
    remaining=Number.isFinite(saved?.remaining)?clamp(saved.remaining,0,1):1;
    source=Number.isFinite(saved?.source)?clamp(saved.source,-1.27,1.32):-1;
    side=Number.isFinite(saved?.side)?clamp(saved.side,-.445,.13):-.16;
    if(Array.isArray(saved?.can)&&saved.can.length===2&&saved.can.every(Number.isFinite))
      lab.put('Can',{x:clamp(saved.can[0],-1.23,1.23),y:.20,z:clamp(saved.can[1],.29,.60)});
    for(const [i,g] of grains.entries()){
      const xyz=saved?.bed?.[i];
      const valid=Array.isArray(xyz)&&xyz.length===3&&xyz.every(Number.isFinite)&&
        Math.abs(xyz[0])<1.49&&xyz[1]>.07&&xyz[1]<.82&&Math.abs(xyz[2])<.75;
      lab.move(g,valid?{x:xyz[0],y:xyz[1],z:xyz[2]}:g.start,fixed);
    }
    filling=!!saved?.filling&&underTap(can.mesh.position)&&remaining<1;
    water.visible=filling;lab.node('TapHandle').rotation.z=filling?Math.PI/3:0;
    can.mesh.rotation.z=0;
    view.update(null,0,0,source,side,0,lab.time());
    display(0);
  }
  function observe(stage){
    if(lab.seen(stage))return;
    saveRiver();
    lab.mark(stage,stages[stage]);
  }
  return {
    awake:()=>pending||filling,
    down(id){
      if(id==='Tap')return;
      const parked=can.mesh.position;
      previous={...snapshot(),can:[parked.x,parked.z],marks:Object.keys(stages).filter(lab.seen)};
      filling=false;water.visible=false;lab.node('TapHandle').rotation.z=0;
    },
    adjust(delta){
      tip=clamp(tip+delta,0,1.08);
      can.mesh.rotation.z=tip;
    },
    release(id){
      if(id==='Tap'){
        if(!underTap(can.mesh.position))lab.hint('오른쪽 금색 고리에 물뿌리개를 내려놓고 파란 손잡이를 누르세요.');
        else if(remaining===1)lab.hint('물뿌리개가 가득 찼어요.');
        else{
          filling=!filling;water.visible=filling;
          lab.node('TapHandle').rotation.z=filling?Math.PI/3:0;
          lab.hint(filling?'물을 받고 있어요. 손잡이를 다시 누르면 멈춰요.':'수도를 잠갔어요. 다시 물을 부어 보세요.');
          display(0);saveRiver();
        }
        return;
      }
      can.mesh.rotation.z=tip=0;
      const p=can.mesh.position;
      if(p.z>.29&&p.x<1.105)lab.put('Can',{x:p.x,y:.20,z:p.z});else lab.home('Can');
      previous=null;
      saveRiver();display(0);
      lab.hint(underTap(can.mesh.position)?'파란 손잡이를 눌러 물을 받아요.':
        remaining?'기울기를 바꾸고 고운 모래와 굵은 모래가 움직인 수를 비교해요.':'물이 다 떨어졌어요. 오른쪽 수도 아래에서 채울 수 있어요.');
    },
    cancel(){
      if(!previous)return;
      restore(previous);
      for(const stage of Object.keys(stages))if(!previous.marks.includes(stage))lab.unmark(stage);
      previous=null;saveRiver();
    },
    step(){
      if(filling){
        remaining=refillCan(remaining,dt);
        const bottom=can.mesh.position.y-.10+.152*remaining;
        water.position.y=(bottom+.538)/2;
        water.scale.y=.538-bottom;water.scale.x=1+.08*Math.cos(lab.time()*21);
        if(remaining>=1){
          filling=false;water.visible=false;lab.node('TapHandle').rotation.z=0;
          lab.hint('급수 완료 · 같은 물길에서 물을 더 부어 봐요.');
        }
        if(!filling||lab.time()>=nextDraw){display(0);if(!pending)nextDraw=lab.time()+.1;}
        if(!filling||lab.time()>=nextSave)saveRiver();
      }
      const jet=streamJet(can.mesh.position,tip);
      const rate=remaining>0&&lab.holding('Can')?Math.min(jet.flow,remaining*12/dt):0;
      if(!rate && !pending)return;
      if(rate && previous && !previous.poured){
        previous.poured=true;baseline=movedCount();peak=0;
      }
      peak=Math.max(peak,rate);
      remaining=Math.max(0,remaining-rate*dt/12);
      if(remaining<1e-8)remaining=0;
      const target=jet.hits||jet.channel?rate:0;
      if(target){
        if(!inflow){source=jet.x;side=jet.z;}
        source+=(jet.x-source)*dt*10;
        side+=(jet.z-side)*dt*10;
      }
      inflow+=(target-inflow)*dt*(target?8:10);
      if(inflow<.006&&!target)inflow=0;
      elapsed=inflow?elapsed+dt:0;
      if(rate)lab.hint(jet.hits?'상류에 물이 닿았어요. 기울기를 바꿔 두 크기의 모래를 비교해요.':
        jet.channel?'중간부터 물이 흘러요. 상류의 모래에는 어떤 변화가 있나요?':'물이 수로 밖으로 떨어져요. 주둥이를 모래 위로 옮겨요.');
      let active=false;
      for(const g of grains){
        const p=g.body.translation();
        const flow=streamFlow(p,source,side,inflow,elapsed);
        if(!g.body.isDynamic()){
          if(flow.strength<g.threshold || p.x>.77)continue;
          g.body.setBodyType(dynamic,true);
        }
        const v=g.body.linvel();
        // Size classes are enlarged tracers. The local drag competes with
        // gravity and friction. Coarser grains lose momentum first on the fan.
        const brake=p.x>.57?(g.coarse?3.5:.8):0;
        const a=grainAcceleration(p.x,v.x)*flow.strength-(1-flow.strength)*7*v.x-brake*v.x;
        const lateral=clamp((flow.z+g.offset*flow.width-p.z)*15,-3,3)*flow.strength-5*v.z;
        const m=g.body.mass();
        g.body.addForce({x:m*a,y:0,z:m*lateral},true);
        const stage=sedimentStage(p.x,v.x);
        const grounded=p.y<bedHeight(p.x)+g.radius+.015&&Math.abs(v.y)<.065;
        if(p.x>g.start.x+.035&&(stage!=='deposit'||grounded))observe(stage);
        if(grounded && (!inflow||stage==='deposit'||(flow.strength<.09 && Math.abs(v.x)<.12))){
          lab.move(g,p,fixed);
        }else active=true;
      }
      pending=!!(rate||inflow||active);
      if(!pending || lab.time()>=nextDraw){
        nextDraw=lab.time()+1/30;
        view.update(jet,rate,inflow,source,side,elapsed,lab.time());
        display(rate);
      }
      if(!pending||lab.time()>=nextSave)saveRiver();
    },
    reset(saved){previous=null;restore(saved);},
    dispose(){view.dispose();}
  };
}

function setupPond(lab){
  const ids=['Algae','Ciliate'], stage=lab.node('Stage').position;
  for(const id of ids){
    const item=lab.tool(id,{height:.44});
    lab.plaque(id==='Algae'?'프레파라트 가':'프레파라트 나',item.home.x,.145,.56);
  }
  const surface=document.createElement('canvas');
  surface.width=960;surface.height=492;
  const paint=createFieldPainter(),ctx=surface.getContext('2d');
  const texture=new THREE.CanvasTexture(surface);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(.92,.47),new THREE.MeshBasicMaterial({map:texture}));
  lab.node('Screen').parent.add(panel);panel.position.set(-.87,.55,-.333);
  const turret=lab.node('Turret'),lamp=lab.node('Lamp'),dial=lab.node('Dial');
  for(const id of ['Dial','Lamp','Turret'])lab.pick(id);
  lab.plaque('초점',.417,.156,.028,.29);lab.plaque('조명',.84,.156,.028,.29);
  let slide,frame=-1,config=optics(),notify,lastVisible,preview=null;
  function placeGlass(){
    lab.node(slide).rotation.y=0;
    lab.put(slide,{x:stage.x,y:stage.y+.027,z:stage.z});
  }
  function tune(delta={}){
    config=optics({...config,...delta});
    const {x,y,objective,light,focus}=config;
    // Mechanical stage in specimen units (the 75 mm slide spans .39 m on
    // this teaching model). Exaggerate vertical focus travel for visibility.
    stage.set(-x*.39/75000,.34+.013*(focus-.5),-.19-y*.39/75000);
    lab.node('StageClips').position.copy(stage);
    lab.node('Illuminator').material.color.setHex(0xfff9d7).multiplyScalar(light*1.42);
    lab.node('StageLamp').material.color.setHex(0xf8f3cb).multiplyScalar(light);
    if(slide)placeGlass();
    dial.rotation.y=2.2-focus*4.4;
    turret.rotation.y=-objectives.indexOf(objective)*Math.PI*2/3;
    lamp.rotation.y=2.2-light*4.4;
    lab.setDial(focus);
    if(!preview)lab.inspect({slide,...config});
    draw();
  }
  function draw(motion=false){
    const now=performance.now()/1000,field=opticalField(slide,config,now);
    paint(ctx,surface.width,surface.height,field,now);
    texture.needsUpdate=true;
    if(motion&&lastVisible===field.visible)return;
    lastVisible=field.visible;
    notify?.(field);
    const status=!slide?'검은 재물대에 프레파라트를 놓아요.':
      field.light<=.08?'은색 조명 손잡이를 돌려 밝게 해요.':
      !field.visible?'접안렌즈에서 재물대를 옮기거나 중앙으로 돌려요.':
      field.sharp?specimens[slide].name+' · 선명해요.':'금색 손잡이를 돌리거나 접안렌즈에서 미동으로 맞춰요.';
    lab.read(field.magnification+'× · 시야 '+field.width+' µm · 조명 '+Math.round(field.light*100)+'% · 초점 '+
      (field.focus*100).toFixed(1)+' · '+status);
    if(!preview&&!lab.handBusy()){
      if(field.sharp)lab.mark(slide,field.magnification+'× · '+featureInField(slide,field.objective),true);
      lab.hint(field.sharp?status+(ids.every(lab.seen)?' 두 생물의 모양과 움직임을 비교해요.':' 다음 유리판을 올리면 앞 표본은 제자리로 돌아가요.'):status);
    }
  }
  return {
    connectScope(cb){notify=cb;notify?.(opticalField(slide,config,performance.now()/1000));},
    setScope:tune,
    down(id){
      if(id===slide){slide=null;draw();}
      if(!ids.includes(id))preview={id,config,turn:0};
    },
    cancel(id,saved){
      if(ids.includes(id))slide=saved.slide??null;
      const before=preview?.config??optics(saved);
      preview=null;tune(before);
    },
    release(id){
      if(preview){
        const click=id==='Turret'&&Math.abs(preview.turn)<.14;
        preview=null;tune(click?{objective:objectives[(objectives.indexOf(config.objective)+1)%3]}:{});
        return;
      }
      const obj=lab.node(id);
      if(!fitsSlide(obj.position,stage,obj.rotation.y)){
        lab.home(id);tune();
        lab.hint('유리판을 가로로 맞추고 검은 재물대 중앙에 낮게 놓아요.');return;
      }
      if(slide && slide!==id)lab.home(slide);
      slide=id;tune();
    },
    action(id,value){if(id==='focus')tune({focus:value});},
    adjust(delta){
      if(!preview)return;
      preview.turn+=delta;
      if(preview.id==='Turret'){
        const i=objectives.indexOf(preview.config.objective)+Math.round(preview.turn/1.5);
        tune({objective:objectives[(i%3+3)%3]});
      }else if(preview.id==='Lamp')tune({light:config.light+delta/4.4});
      else tune({focus:config.focus+delta/4.4});
    },
    awake:()=>slide==='Ciliate'&&config.light>.08,
    step(){
      const f=Math.floor(lab.time()*15);
      if(slide==='Ciliate'&&config.light>.08&&frame!==f){frame=f;draw(true);}
    },
    reset(saved){
      preview=null;slide=ids.includes(saved?.slide)?saved.slide:null;tune(optics(saved));
    },
    dispose(){panel.removeFromParent();panel.geometry.dispose();panel.material.dispose();texture.dispose();}
  };
}

function setupSorting(lab,quest){
  const rocks=quest==='rock-samples', fungi=quest==='fungi-cabinet', volcano=quest==='volcano-model';
  const ids=Object.keys(pieces[quest]), zones=Object.keys(stations[quest]);
  const inspected=new Set(), falling=new Set(), waiting=new Set();
  let burst=null,strength=0,examined=null;
  const chronicle=chronicles[quest];
  let time=.5,captures={},dry=false,fishFrame=0;
  if(chronicle){
    lab.pick('Dial');lab.plaque('시점',-1.218,.148,.6,.29);
  }
  function compareHint(){
    if(captures.early===undefined&&captures.late===undefined)return '시점 다이얼을 0~20%와 80~100%에 한 번씩 놓아요. 순서는 자유예요.';
    if(captures.early===undefined)return '끝부분을 기록했어요. 다이얼을 0~20%에 놓아 처음과 비교해요.';
    if(captures.late===undefined)return '처음 부분을 기록했어요. 다이얼을 80~100%에 놓아 끝과 비교해요.';
    return '두 시점이 기록됐어요. '+(ids.every(lab.seen)?'수치를 비교하고 차이가 난 이유를 설명해요.':'나머지 전시 칸도 살펴봐요.');
  }
  function setTime(next,capture=false,temporary=false){
    time=Math.round(sceneFrame(next).t*100)/100;
    lab.setDial(time);
    lab.living.apply(time,dry);
    if(fungi&&examined==='BreadMold')magnifier.show(examined,true);
    if(capture)captures=capturePhase(captures,time);
    if(!temporary){
      lab.inspect({time,captures,dry});
      if(capture){
        if(captures.early!==undefined&&captures.late!==undefined){
          lab.mark('compare',readingAt(quest,captures.early)+' → '+readingAt(quest,captures.late),true);
        }
        lab.hint(compareHint());
      }
    }
    const pair=['early','late'].map(key=>captures[key]===undefined?'–':readingAt(quest,captures[key]));
    lab.read('모형 시점 '+Math.round(time*100)+'% · '+chronicle.subject+' '+readingAt(quest,time)+
      (temporary?' · 놓으면 기록해요.':' · 처음 '+pair[0]+' / 끝 '+pair[1]));
  }
  const quake=quest==='ground-alert';
  let plate,book,pressure=0,observed=false,wind=0,burstAge=0,peak=0;
  let preview=null,sinceMotion=0,lastBook=0,trace;
  let stream,wallClock=0,lava=lavaStep(null,0,0),nextLavaSave=0;
  if(volcano){
    lab.pick('Wind');lab.plaque('바람',-1.20,.132,.46,.31);
  }
  function setWind(value) {
    wind=clamp(value,-1,1);
    lab.node('Wind').rotation.y=-wind*2.2;
    const vane=lab.node('Vane');
    vane.rotation.y=wind<0?Math.PI:0;
    vane.rotation.z=-1.35+1.29*Math.abs(wind);
    lab.inspect({wind});
  }
  if(volcano||quake){
    lab.pick('Dial');lab.plaque(volcano?'분출 세기':'흔들림',1.18,.132,.46,.43);
  }
  function tune(value){
    const next=clamp(value,0,1);
    if(volcano){
      if(next>.12 && pressure<=.12){burst=lab.time();burstAge=0;}
      stream.visible=next>.12||lava.runout>0;
      if(next<=.12){burst=null;plume.forEach(m=>m.visible=false);}
      pressure=next;
    }else {
      sinceMotion=0;strength=next;
    }
    lab.node('Dial').rotation.y=2.2-next*4.4;
    lab.setDial(next);lab.inspect({level:next,observed,...(volcano?{lava}:null)});
    if(volcano||quake)lab.read((volcano?'분출 세기 ':'흔들림 강도 ')+Math.round(next*100)+'%');
    if(volcano)updateWind();
    if(!preview)lab.hint(quake?quakeHint():(next>0&&next<=.12?'세기를 더 높이면 분출해요.':'분출 세기 '+Math.round(next*100)+'%'));
  }
  function quakeHint() {
    if(strength>0){
      if(!lab.seen('Cover')&&!waiting.has('Cover'))return '흔들리는 동안 책상 아래에서 머리를 보호해요. 보호 표지를 놓아 보세요.';
      if(!lab.seen('Leave'))return '지금은 흔들리고 있어요. 진동을 0%로 멈춰요. 흔들림이 멎은 뒤에 대피해요.';
    }
    if(lab.seen('vibration')&&!lab.seen('Leave'))return '흔들림이 멎었어요. 안내에 따라 대피하는 표지를 살펴봐요.';
    if(waiting.size)return '표지를 놓았어요. 진동을 켜 흔들릴 때와 멎은 뒤를 비교해요.';
    return '책을 옮기거나 금색 다이얼로 교실을 흔들었다가 멈춰 보세요.';
  }
  if(quest==='ground-alert'){
    plate=lab.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.283,-.26));
    for(const x of [-.17,.12])lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.11,.013,.065)
      .setFriction(.45).setTranslation(x,-.013,0),plate);
    lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.315,.025,.17).setTranslation(0,-.148,-.02),plate);
    lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.315,.15,.017).setTranslation(0,.017,-.17),plate);
    book=lab.tool('Book',{height:.54,half:[.055,.013,.036],dynamic:true});
    book.body.collider(0).setFriction(.42);
    trace=lab.node('Trace').geometry.attributes.position;
  }
  if(fungi){
    lab.tool('Dry',{height:.35});
    lab.plaque('건조',1.229,.172,-.061,.25);
  }
  function destination(id){
    const zone=pieces[quest][id][1], p=lab.node(zone).position;
    // Side sockets keep the standing specimen pins in reach and outside
    // the line of sight to the swimming animal, even at the return turn.
    if(quest==='microbe-impacts')return {x:p.x+.236,y:.112,z:p.z+.178};
    const peers=ids.filter(k=>matches(quest,k,zone));
    return {x:p.x+(peers.indexOf(id)-(peers.length-1)/2)*.28,y:rocks?.184:.15,z:p.z+(volcano||quake?.246:.136)};
  }
  for(const zone of zones){
    const p=lab.node(zone).position;
    const labelY=quest==='science-exhibit'?.59:quake&&zone==='Desk'?.56:.405;
    const ash=volcano&&zone==='Ash';
    lab.plaque(stations[quest][zone],ash?-.48:p.x,ash?.69:labelY,p.z-.29,ash?.50:.72);
    if(rocks)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.35,.012,.24).setTranslation(p.x,.094,p.z));
  }
  for(const id of ids){
    const item=lab.tool(id,{height:.48,half:rocks?[.125,.07,.09]:[.09,.035,.07]});
    if(volcano||quake)item.body.collider(0).setCollisionGroups(0);
    lab.plaque(fungi && id==='Damp'?'습도 90% · 22°C':pieces[quest][id][0],item.home.x,.14,.60,ids.length>4?.38:.568);
  }
  // Render a separate optical view of the specimen into the lens aperture.
  let magnifier;
  if(rocks||fungi){
    const lens=lab.tool('Lens',{height:.39}).mesh;
    lab.items.get('Lens').body.collider(0).setCollisionGroups(0);
    const view=new THREE.Scene();
    view.background=new THREE.Color(0xdce9e5);
    const camera=new THREE.OrthographicCamera(-.105,.105,.105,-.105,.01,2);
    const light=new THREE.DirectionalLight(0xfff9eb,2.2);light.position.set(-1,2,2);
    view.add(light,new THREE.HemisphereLight(0xffffff,0x7293b2,1.55));
    const target=new THREE.WebGLRenderTarget(512,512);
    const face=new THREE.Mesh(new THREE.CircleGeometry(.144,64),new THREE.MeshBasicMaterial({map:target.texture,toneMapped:false}));
    face.rotation.x=-Math.PI/2;face.position.y=.011;
    lens.add(face);face.visible=false;
    let copy,subject,lastView;
    magnifier={
      show(id,refresh=false){
        face.visible=!!id;
        if(subject!==id||refresh){
          if(copy)view.remove(copy);
          subject=id;lastView=null;
          if(!id){copy=null;return;}
          copy=lab.node(id).clone();copy.position.set(0,0,0);
          view.add(copy);
        }
        if(!id)return;
        // Sweep the lens to scan the surface. For the mushroom look up at
        // the gills and use the real specimen mesh, lit from underneath.
        const sample=lab.node(id);
        const d=lens.position.clone().sub(sample.position);
        if(lastView&&lastView.distanceToSquared(d)<.000001&&
          copy.rotation.y===sample.rotation.y)return;
        lastView=d;copy.rotation.copy(sample.rotation);
        const cap=id==='Cap',offset=cap?.27:.57;
        const x=d.x*offset,z=d.z*offset;
        camera.position.set(x+.028,cap?-.59:.56,z+(cap?.193:.23));
        camera.lookAt(x,cap?.067:.026,z);
        camera.zoom=(cap?.81:1.16)*(.75+d.y);
        camera.updateProjectionMatrix();
        light.position.set(-1,cap?-2:2,1.45);
        const previous=lab.renderer.getRenderTarget();
        lab.renderer.setRenderTarget(target);lab.renderer.render(view,camera);
        lab.renderer.setRenderTarget(previous);
      },
      dispose:()=>target.dispose()
    };
  }
  function inspect(){
    const lens=lab.node('Lens').position;
    const id=ids.find(k=>k!=='Damp' && !lab.holding(k) && inFocus(lens,lab.node(k).position));
    if(id||examined)magnifier.show(id);
    if(examined===id && (!id||inspected.has(id)||lab.holding('Lens')))return;
    examined=id;
    if(!id){if(lab.holding('Lens'))lab.hint('렌즈 중심을 표본 위에 맞추고 높이를 조절해요.');return;}
    if(lab.holding('Lens')){
      if(rocks)lab.hint('표본 '+id+'의 표면이 보여요. 놓으면 기록해요.');
      else lab.hint((id==='Cap'?'갓 뒷면의 주름':'빵 표면의 균사')+'가 보여요. 놓으면 기록해요.');
      return;
    }
    inspected.add(id);
    const traits=samples[id];
    lab.read('최근 관찰 · '+(rocks?'표본 '+id+' · '+(traits[0]<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+traits[1]+' mm':id==='Cap'?'갓 아랫면 확대 · 대에서 가장자리로 주름이 뻗어 있어요.':'빵 표면에 솜털처럼 얽힌 균사가 보여요.'));
    lab.inspect({inspected:[...inspected],examined:id});
    if(waiting.has(id))settle(id);
    lab.hint(rocks?(traits[0]<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+traits[1]+' mm':
      id==='Cap'?'렌즈를 조금 옮겨 긴 주름 사이에 짧은 주름이 있는지 살펴봐요.':'빵 표면에 솜털 같은 균사가 퍼져 있어요.');
  }
  if(quest==='microbe-impacts'){
    lab.plaque('우유 · 발효유 · 변질 예',.92,.24,-.077,.67);
  }
  const plume=volcano?lab.particles(84):[];
  function updateWind() {
    const arrow=wind<0?'←':wind>0?'→':'없음';
    lab.read('모형 · 분출 '+Math.round(pressure*100)+'% · 바람 '+arrow+(wind?' '+Math.round(Math.abs(wind*100))+'%':'')+
      (pressure>.12?' · 붉은 용암, 회색 재, 흰 기체 흐름':lava.runout>0?(lava.heat?' · 용암이 식어요':' · 굳은 용암 흔적'):' · 분출 대기'));
  }
  if(volcano){

    const gas=new THREE.MeshPhysicalMaterial({color:'#edf6fc',transparent:true,opacity:.31,depthWrite:false});
    const ash=new THREE.MeshStandardMaterial({color:'#433c37',flatShading:true});
    const fragments=new THREE.IcosahedronGeometry(1,0);
    plume.forEach((m,i)=>{
      m.material=i%3?ash:gas;
      if(i%3)m.geometry=fragments;
    });
    const geo=new THREE.PlaneGeometry(1,1,8,56);
    const colors=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    geo.setAttribute('color',colors);
    stream=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
    stream.name='LavaFlow';stream.visible=false;stream.frustumCulled=false;
    lab.node('Magma').parent.add(stream);
  }
  function drawLava(){
    const {feed:age,runout,heat}=lava;
    stream.visible=runout>0;
    const p=stream.geometry.attributes.position,c=stream.geometry.attributes.color;
    if(lab.time()>=wallClock||!heat) {
      wallClock=lab.time()+1/34;
      for(let j=0;j<=56;j++){
        const t=runout*j/56,base=.55+.17*Math.sin(t*7)+.071*Math.sin(t*19);
        for(let i=0;i<=8;i++){
          const u=i/4-1,axis=base+u*(.23-.122*t)*(.88+.12*Math.cos(j*.49));
          const v=flank(t,axis),n=j*9+i;
          const ridge=.005+.012*(1-u*u)*(.82+.18*Math.cos(j-age*12));
          p.setXYZ(n,v.x+ridge*Math.cos(axis),v.y+.009,v.z+ridge*Math.sin(axis));
          const hot=(1-u*u)*(.81+.19*Math.sin(i*2+j*.96-age*8))*(1-.34*t);
          const cooled=.03+.018*Math.sin(j*8+i*13)+.01*Math.sin(7*i);
          c.setXYZ(n,cooled+heat*(.14+1.37*hot),cooled+heat*(.013+.56*hot**3),cooled+heat*(.003+.024*hot));
        }
      }
      p.needsUpdate=c.needsUpdate=true;
    }
  }
  function animateBurst(){
    if(burst!==null)burstAge+=dt*pressure;
    lava=lavaStep(lava,pressure,dt);
    drawLava();
    if(lab.time()>=nextLavaSave||lava.heat===0){
      nextLavaSave=lab.time()+.35;lab.inspect({lava});
    }
    if(burst===null){
      if(!preview)updateWind();
      return;
    }
    if(burstAge>.32&&!observed&&!lab.holding('Dial')){
      observed=true;lab.inspect({observed});
      for(const id of [...waiting])if(!lab.holding(id))settle(id);
      lab.hint('흘러내리는 용암과 솟아오르는 재·기체를 보세요.');
    }
    plume.forEach((m,i)=>{
      const ash=i%3!==0,a=i*2.4,t=((lab.time()-burst)*.84+i/84)%1;
      const v=ejecta(t,pressure,.55*wind,ash,a);
      m.visible=i/84<=lava.volume&&v.y>.60-1.15*Math.max(0,Math.hypot(v.x,(v.z+.32)/.83)-.066);
      if(!m.visible)return;
      m.position.copy(v);
      m.scale.setScalar(ash?.006+.002*(i%4):.016+.048*t);
      if(ash)m.rotation.set(a+t*4,3*t,8*t);
    });
    if(!preview)updateWind();
  }
  function settle(id){
    const zone=pieces[quest][id][1];
    lab.put(id,destination(id));
    if(((rocks || fungi) && id!=='Damp' && !inspected.has(id)) || (volcano && !observed) || (quake&&!safetyEvent(id,strength,lab.seen('vibration')))){
      waiting.add(id);lab.inspect({waiting:[...waiting]});
      lab.hint(volcano?'표지를 놓았어요. 분출을 관찰하면 기록돼요.':
        quake?(id==='Cover'?'보호 표지를 놓았어요. 교실이 흔들리면 기록돼요.':'대피 표지를 놓았어요. 진동이 멎은 뒤 기록돼요.'):
        '표본을 놓았어요. 이 자리에서 돋보기로 살펴보면 기록돼요.');
      return;
    }
    if(waiting.delete(id))lab.inspect({waiting:[...waiting]});
    const evidence={
      Decay:'낙엽을 작은 물질로 분해해요',Ferment:'세균이 우유를 발효시켜요',Wash:'씻어서 손의 세균을 줄여요',
      Milk:'세균이 우유의 성질을 바꿔요',Plankton:'작은 생물이 물고기의 먹이가 돼요',Yeast:'효모가 만든 기체로 반죽이 부풀어요',
      Breakdown:'작은 생물이 오염 물질을 분해해요',Tank:'오염 물질을 줄여 물을 정화해요',
      Study:'씻기 전후의 차이를 관찰해요',Soap:'물과 비누로 오염을 씻어 내요',Loaf:'반죽 속 기체가 빵에 구멍을 남겨요',
      Bubbles:'기체가 반죽 안에 갇혀요',Dust:'작은 고체 알갱이가 흩어져요',Melt:'지표의 용암이 비탈을 따라 흘러요',
      Steam:'기체가 위로 퍼져요',Cap:'갓과 대가 보여요',BreadMold:'실처럼 얽힌 균사가 보여요',
    };
    const fact=rocks?(samples[id][0]<.4?'어두움':'밝음')+' · '+samples[id][1]+' mm':evidence[id]||pieces[quest][id][0];
    lab.mark(id,id==='Leave'?fact:stations[quest][zone]+' · '+fact);
    lab.hint(chronicle&&ids.every(lab.seen)&&!lab.seen('compare')?compareHint():quake&&strength>0&&!lab.seen('Leave')?quakeHint():
      pieces[quest][id][0]+' → '+stations[quest][zone]+' 칸에 놓았어요. 다시 집어 옮길 수 있어요.');
  }
  return {
    awake:()=>Boolean(lab.living?.swim||falling.size||volcano&&(burst!==null||lava.heat>0)||quake&&(strength||!book.body.isSleeping()||sinceMotion<2)),
    canGrab(id){return !falling.has(id);},
    action(id,value){
      if((volcano&&id==='pressure')||(quake&&id==='strength'))tune(value);
      if(chronicle&&id==='time')setTime(value,true);
    },
    down(id){
      if(chronicle&&id==='Dial')preview={id,level:time,start:time};
      else if(id==='Dial'||id==='Wind')preview={id,level:id==='Wind'?wind:volcano?pressure:strength};
    },
    adjust(delta){
      if(!preview)return;
      const side=preview.id==='Wind';
      preview.level=clamp(preview.level+delta/(side?2.2:4.4),side?-1:0,1);
      if(chronicle){setTime(preview.level,false,true);return;}
      lab.node(preview.id).rotation.y=(side?0:2.2)-preview.level*(side?2.2:4.4);
      if(!side)lab.setDial(preview.level);
      lab.read((side?'바람 '+(preview.level<0?'← ':'→ '):volcano?'분출 세기 ':'흔들림 강도 ')+
        Math.round(Math.abs(preview.level)*100)+'% · 놓으면 적용해요.');
    },
    cancel(id,saved){
      if(chronicle&&preview){
        const start=preview.start;preview=null;setTime(start);return;
      }
      if(preview){
        preview=null;
        lab.node('Dial').rotation.y=2.2-(volcano?pressure:strength)*4.4;
        lab.setDial(volcano?pressure:strength);
        if(volcano){setWind(wind);updateWind();}
        if(quake){sinceMotion=0;wallClock=0;}
      }
    },
    release(id){
      if(id==='Dial'||id==='Wind'){
        const value=preview.level;preview=null;
        if(chronicle){setTime(value,true);return;}
        if(id==='Wind'){setWind(value);lab.hint('바람을 바꿨어요. 화산재와 흰 기체 흐름을 비교해요.');}
        else tune(value);
        if(volcano)updateWind();
        return;
      }
      if(id==='Book'){
        lab.hint('책이 닿은 자리를 살펴보고 진동을 바꿔요.');
        sinceMotion=0;lastBook=0;return;
      }
      if(id==='Lens'){
        const p=lab.node(id).position;lab.put(id,p);
        lab.inspect({lens:[p.x,p.y,p.z,lab.node(id).rotation.y]});inspect();return;
      }
      if(id==='Dry'){
        dry=fitsSlot(lab.node(id).position,lab.node('Forest').position);
        if(dry){
          lab.unmark('Damp');lab.home('Damp');lab.put(id,destination('Damp'));
        }else lab.home(id);
        setTime(time);
        lab.hint(dry?'건조한 환경 기록이에요. 이 숲에서 관찰한 버섯은 습한 환경에서 더 많이 보였어요.':'카드를 숲에 놓고 두 환경을 비교해요.');return;
      }
      if(!ids.includes(id))return;
      const p=lab.node(id).position;
      const returning=lab.seen(id);
      if(waiting.delete(id))lab.inspect({waiting:[...waiting]});
      lab.unmark(id);
      const zone=zones.find(k=>fitsSlot(p,lab.node(k).position));
      if(!matches(quest,id,zone)){lab.home(id);lab.hint(returning&&!zone?'표본을 꺼냈어요. 다른 칸에 다시 놓을 수 있어요.':zone?pieces[quest][id][0]+' 표지는 '+stations[quest][zone]+' 칸과 맞지 않아요. 다른 칸의 특징을 비교해요.':'칸의 중앙에서 높이를 낮추고 놓아요.');return;}
      if(id==='Damp'){dry=false;lab.home('Dry');setTime(time);}
      if(rocks){
        lab.move(lab.items.get(id),{...destination(id),y:p.y},dynamic);falling.add(id);
      }else settle(id);
    },
    step(){
      if(rocks||fungi)inspect();
      for(const id of falling){
        const body=lab.items.get(id).body;
        if(body.translation().y<.19 && Math.abs(body.linvel().y)<.08){
          falling.delete(id);settle(id);
        }
      }
      if(volcano && (burst!==null||lava.heat>0))animateBurst();
      if(quest==='ground-alert'){
        const x=shake(lab.time(),strength);
        lab.node('Classroom').position.x=x;
        if(strength||sinceMotion<.1)plate.setNextKinematicTranslation({x,y:.283,z:-.26});
        sinceMotion+=dt;
        if(strength>0&&Math.abs(x)>.008*strength&&!lab.holding('Dial')){
          lab.mark('vibration','진동대의 좌우 움직임을 관찰했어요.');
        }
        for(const id of [...waiting]){
          if(!lab.holding(id)&&!lab.holding('Dial')&&safetyEvent(id,strength,lab.seen('vibration')))settle(id);
        }
        peak=Math.max(peak,Math.abs(groundAcceleration(lab.time(),strength)));
        if(lab.time()>=wallClock&&(strength||sinceMotion<2||!book.body.isSleeping())){
          for(let i=0;i<96;i++)trace.setXYZ(i,(i/95-.5)*.444,trace.getY(i+1)||0,0);
          trace.setY(95,x*1.39);trace.needsUpdate=true;
          wallClock=lab.time()+1/48;
          const onTable=book.mesh.position.y>.264&&book.mesh.position.y<.33;
          if(!preview)lab.read('모형 · 흔들림 세기 '+Math.round(strength*100)+'% · 책은 '+
            (lab.holding('Book')?'이동 중':onTable?'책상 위':book.mesh.position.y>.2?'낙하 중':'아래쪽'));
          if(lab.time()>lastBook&&!lab.holding('Book')){
            const p=book.mesh.position;
            lab.inspect({book:[p.x,p.y,p.z,book.mesh.rotation.y],peak});
            lastBook=lab.time()+.48;
          }
        }
      }
      if(lab.living?.swim&&lab.time()>=fishFrame){
        fishFrame=lab.time()+1/32;lab.living.swim(lab.time());
      }
    },
    reset(saved){
      preview=null;wallClock=0;lastBook=0;sinceMotion=0;peak=Number.isFinite(saved?.peak)?saved.peak:0;
      if(plate){
        const home={x:0,y:.283,z:-.26};
        plate.setTranslation(home,true);plate.setNextKinematicTranslation(home);
        lab.home(book.id);lab.node('Classroom').position.x=0;
        trace.array.fill(0);trace.needsUpdate=true;
        const b=saved?.book;
        if(Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)){
          lab.move(book,{x:b[0],y:b[1],z:b[2]},dynamic);book.mesh.rotation.y=b[3];
        }
      }
      burst=null;strength=0;falling.clear();inspected.clear();waiting.clear();examined=null;
      plume.forEach(m=>m.visible=false);
      magnifier?.show(null);
      if(rocks||fungi)lab.read('돋보기를 표본 위에 놓아 관찰해요.');
      if(chronicle){
        captures={};fishFrame=0;
        const {early,late}=saved?.captures??{};
        if(Number.isFinite(early)&&early>=0&&early<=.2)captures.early=early;
        if(Number.isFinite(late)&&late>=.8&&late<=1)captures.late=late;
        dry=fungi&&saved?.dry===true&&!lab.seen('Damp');
        if(dry)lab.put('Dry',destination('Damp'));
        setTime(saved?.time);lab.living.swim?.(0);
        lab.hint(compareHint());
      }
      if(volcano||quake){
        pressure=0;observed=saved?.observed===true||ids.some(lab.seen);
        if(volcano) {
          burstAge=0;nextLavaSave=0;
          const prev=saved?.lava;
          const valid=prev&&[prev.feed,prev.mobility,prev.heat].every(n=>Number.isFinite(n)&&n>=0&&n<=40)&&prev.heat<=1;
          lava=lavaStep(valid?prev:null,0,0);
        }
        tune(Number(saved?.level)||0);
        if(volcano){setWind(Number(saved?.wind)||0);drawLava();updateWind();}
      }
      for(const id of ids){
        if(Array.isArray(saved?.inspected)&&saved.inspected.includes(id))inspected.add(id);
        lab.node(id).scale.setScalar(1);
        if(lab.seen(id)){inspected.add(id);lab.put(id,destination(id));}
        else if(Array.isArray(saved?.waiting)&&saved.waiting.includes(id)){
          waiting.add(id);lab.put(id,destination(id));
        }
      }
      if((rocks||fungi)&&Array.isArray(saved?.lens)&&saved.lens.length===4&&saved.lens.every(Number.isFinite)){
        const [x,y,z,angle]=saved.lens;lab.put('Lens',{x,y,z});lab.node('Lens').rotation.y=angle;
        inspect();
      }
      if(rocks&&saved?.examined&&samples[saved.examined]){
        const [light,mm]=samples[saved.examined];
        lab.read('최근 관찰 · 표본 '+saved.examined+' · '+(light<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+mm+' mm');
      }
      if(quake)lab.hint(quakeHint());
      else if(waiting.size)lab.hint(volcano?'표지를 놓았어요. 금색 다이얼로 분출을 일으켜요.':'보관함 안의 표본 위에 렌즈를 놓아 관찰해요.');
    },
    dispose(){magnifier?.dispose();plume.forEach(m=>m.material.dispose());}
  };
}
async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const prefix=['river-trail','volcano-model','rock-samples','ground-alert'].includes(quest)?'land':'bio';
  const loader=new GLTFLoader();
  const [{scene:model},basalt,granite]=await Promise.all([
    loader.loadAsync('/models/g4-'+prefix+'-'+quest+'.glb'),
    quest==='rock-samples' ? loadToolModel(loader,'/models/basalt.glb') : null,
    quest==='rock-samples' ? loadToolModel(loader,'/models/granite.glb') : null,
  ]);
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(new THREE.Vector3(-1.55,0,-1.42),
    new THREE.Vector3(1.55,1.35,.88)),{direction:new THREE.Vector3(.5,5.9,7.2),maxPolar:1.565,station:true,boardY:1.08,minZoom:.069,minAzimuth:-Math.PI,maxAzimuth:Math.PI});
  const living=dressExhibit(model,quest,bench.ownedTex,{
    watering:quest==='river-trail'?await exhibitMesh(bench,'watering-can'):null,
    basalt:basalt?.getObjectByName('Basalt')?.geometry,
    granite:granite?.getObjectByName('Granite')?.geometry,
  });
  bench.scene.add(model);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  const box=RAPIER.ColliderDesc.cuboid;
  world.createCollider(box(1.5,.031,.75).setTranslation(0,.047,0));
  for(const side of [-1,1]) {
    world.createCollider(box(.025,.3,.76).setTranslation(side*1.49,.30,0));
    world.createCollider(box(1.49,.3,.025).setTranslation(0,.30,side*.75));
  }
  const items=new Map(), bodies=[], targets=[], highlights={};
  const board=bench.createWallBoard(0,1.08,-1.4,2.55,.58);
  const node=id=>model.getObjectByName(id);
  const [title,guide,labels]=lessons[quest];
  let state=record(quest,options.initialValue), held=null, ticks=0, frame;
  let snapshot={},lastHint='',reading='';
  const follow=(id,y=0)=>()=>node(id).position.clone().add(new THREE.Vector3(0,y,0));
  const playhead=()=>sceneFrame(living?.frame?.t??snapshot.time);
  const lastSample=id=>snapshot.inspected?.includes(id)||state.entries[id];
  const views={
    'fungi-cabinet':[
      ['돋보기',follow('Lens'),.176,.128,0,()=>{
        const active=['Cap','BreadMold'].find(id=>inFocus(node('Lens').position,node(id).position));
        return !active?'표본 위에 맞추고 높이를 조절해요.':active==='Cap'?'버섯 · 갓 아래로 주름이 뻗어요.':'빵 표면 · 얽힌 실 모양 균사';
      }],
      ['갓과 대',follow('Cap',.044),.148,1.495,.61,()=>lastSample('Cap')?'갓 뒷면은 돋보기를 대서 봐요.':'돋보기를 대고 관찰해요.'],
      ['빵 표면',follow('BreadMold',.025),.139,.653,.45,()=>lastSample('BreadMold')?'모형 · 균사가 덮은 넓이 '+readingAt(quest,playhead().t):'돋보기를 대고 관찰해요.'],
      ['숲',[-.92,.261,-.319],.266,1.18,.49,()=>snapshot.dry?'건조한 환경 기록':state.entries.Damp?'습한 환경 기록':'습한 숲에 맞는 카드를 놓아요.']
    ],
    'pond-slide':[
      ['대물렌즈',[0,.466,-.23],.194,1.39,.53,()=>snapshot.objective+'× · 빨강 4×, 노랑 10×, 파랑 40×'],
      ['재물대',[0,.358,-.19],.197,1.23,-.66,()=>snapshot.slide?'표본 '+(snapshot.slide==='Algae'?'가':'나')+' · '+Math.round(snapshot.x)+', '+Math.round(snapshot.y)+' µm':'표본을 놓아요.'],
      ['초점과 조명',[.628,.195,-.197],.303,.615,.057],
      ['관찰 화면',[-.87,.55,-.359],.332,1.5,0]
    ],
    'bacteria-cards':[
      ['발효 식품',[-.92,.258,-.328],.253,1.25,-.17,()=>'요구르트와 김치 · 위쪽은 세균 모양을 크게 만든 모형'],
      ['낙엽',[0,.171,-.316],.277,.514,.27,()=>'모형 · 남은 낙엽 '+readingAt(quest,playhead().t)],
      ['세면대',[.919,.229,-.327],.208,.836,-.41,()=>'손 모형에 남은 물감 '+playhead().marks+'점']
    ],
    'microbe-impacts':[
      ['빵집',[-.92,.234,-.304],.242,.974,-.25,()=>'반죽 '+readingAt(quest,playhead().t)+' · 기체가 늘면 부풀어요.'],
      ['작은 바다',[-.023,.242,-.318],.221,1.223,-.144,()=>'초록색 작은 생물 → 작은 동물 → 물고기'],
      ['유제품',[.92,.238,-.331],.259,1.26,-.39,()=>'발효에 쓰는 세균과 음식물을 상하게 하는 세균도 있어요.']
    ],
    'science-exhibit':[
      ['빵 부스',[-.92,.223,-.229],.31,1.104,.35,()=>'반죽 부피 '+readingAt('microbe-impacts',playhead().t)],
      ['물 정화',[0,.223,-.229],.31,1.104,.35,()=>'모형 · 남은 유기물 '+readingAt(quest,playhead().t)],
      ['위생 연구',[.92,.223,-.229],.31,1.104,.35,()=>'손에 남은 물감 모형 '+playhead().marks+'점']
    ],
    'river-trail':[['상류 모래',[-1,.502,-.16],.301,.76,.21],['운반',[0,.242,-.159],.42,.53,.16],['하류 퇴적',[.935,.124,-.157],.351,.72,-.33],['급수대',[1.04,.34,.434],.315,1.09,.14]],
    'volcano-model':[['분화구',[0,.63,-.32],.312,1.01,.48],['비탈',[.175,.356,-.228],.275,1.29,1.06],['바람 자루',[-.476,.425,-.443],.245,1.08,-.29]],
    'rock-samples':[['돋보기',follow('Lens'),.162,.162,0,()=>{
      const active=Object.keys(samples).find(id=>inFocus(node('Lens').position,node(id).position));
      return active?'표본 '+active+' · '+rockReading(active):'렌즈를 표본 위에 맞춰요.';
    }],...['A','B','C','D'].map(id=>['표본 '+id,follow(id),.148,.816,id==='A'||id==='B'?-.43:.43,()=>rockReading(id)])],
    'ground-alert':[['책상과 책',[0,.245,-.256],.285,1.04,.21],['진동 기록',[-.928,.494,-.38],.245,1.51],['놓인 책',follow('Book'),.143,.79,.51]],
  };
  function rockReading(id) {
    if(!snapshot.inspected?.includes(id)&&!state.entries[id])return '돋보기로 먼저 관찰해요.';
    const [light,mm]=samples[id];
    return (light<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+mm+' mm';
  }
  const station=benchStation(bench,canvas,views[quest]);
  const bindings=new AbortController();
  const read=text=>{
    if(reading===text)return;
    reading=text;
  };
  function hint(text){if(lastHint!==text){lastHint=text;options.onHint?.(text);}}
  function publish() {
    const keys=Object.keys(state.entries);
    const last=snapshot.history?.findLast(id=>keys.includes(id))??keys.at(-1);
    const lines=[last?labels[last]+' · '+state.entries[last]:'도구를 손으로 움직여 보세요.',
      '관찰 기록 '+keys.length+' / '+Object.keys(labels).length];
    if(held)lines[1]='관찰 중 · 손을 놓으면 기록해요.';
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    station?.dirty();
    if(!held)options.onChange?.({...state,apparatus:snapshot});
  }
  function mark(key,value,update=false) {
    if(state.entries[key]&&(!update||state.entries[key]===value))return;
    snapshot={...snapshot,history:[...(snapshot.history||[]).filter(id=>id!==key),key]};
    state=record(quest,{entries:{...state.entries,[key]:value}});
    publish();
  }
  function unmark(id){
    if(!state.entries[id])return;
    const entries={...state.entries};delete entries[id];
    state=record(quest,{entries});publish();
  }
  function inspect(patch){snapshot={...snapshot,...patch};publish();}
  function pick(id) {bench.preparePart(node(id),id,targets,highlights);}
  function body(id,hx,hy,hz,isDynamic=true) {
    const mesh=node(id), home=mesh.position.clone();
    const desc=isDynamic?RAPIER.RigidBodyDesc.dynamic():RAPIER.RigidBodyDesc.fixed();
    const rb=world.createRigidBody(desc.setTranslation(home.x,home.y,home.z).lockRotations()
      .setLinearDamping(2.7).setCcdEnabled(true));
    world.createCollider(box(hx,hy,hz).setMass(.08).setFriction(.07),rb);
    const item={id,body:rb,mesh,home,isDynamic};
    items.set(id,item);bodies.push(item);return item;
  }
  function move(item,p,type) {
    item.body.setBodyType(type,true);item.body.setTranslation(p,true);item.body.setLinvel(zero,true);
    if(item.body.isKinematic())item.body.setNextKinematicTranslation(p);
    if(item.id==='Book'&&!item.body.isKinematic())item.body.setRotation(item.mesh.quaternion,true);
    item.mesh.position.copy(p);
  }
  function tool(id,{height,dynamic:free=false,half=[.08,.035,.06]}={}) {
    const item=body(id,...half,free);
    item.height=height??item.home.y;
    pick(id);
    return item;
  }
  function home(id) {
    const item=items.get(id);
    item.mesh.rotation.set(0,0,0);move(item,item.home,item.isDynamic?dynamic:fixed);
  }
  function put(id,p){move(items.get(id),p,fixed);}
  const geo=new THREE.SphereGeometry(1,12,8);
  const mat=new THREE.MeshStandardMaterial({color:0x73d9ee,transparent:true,opacity:.68});
  function particles(n) {
    return Array.from({length:n},()=>{
      const mesh=new THREE.Mesh(geo,mat);
      mesh.scale.setScalar(.016);mesh.visible=false;model.add(mesh);return mesh;
    });
  }
  function particleBody(mesh,p,radius) {
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
    world.createCollider(RAPIER.ColliderDesc.ball(radius).setMass(.002),rb);
    const item={mesh,body:rb};
    bodies.push(item);return item;
  }
  const plaque=(text,x,y,z,w=.52)=>bench.createPlaque(text,'#285260',x,y,z,w,.105,-.52);
  const lab={living,handBusy:()=>Boolean(held),renderer:bench.renderer,read,node,tool,pick,body,move,world,items,put,home,mark,plaque,hint,particles,particleBody,
    holding:id=>id===held?.id,unmark,inspect,setDial:value=>options.onDial?.(value),
    seen:key=>Boolean(state.entries[key]),time:()=>ticks*dt};
  const sim=quest==='river-trail'?setupRiver(lab):quest==='pond-slide'?setupPond(lab):setupSorting(lab,quest);
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), hitPoint=new THREE.Vector3();
  const target=new THREE.Vector3(), start=new THREE.Vector3(), offset=new THREE.Vector3();
  const isWheel=id=>['Dial','Wind','Lamp','Turret'].includes(id);
  function adjust(turn,lift){
    if(!held)return false;
    if(isWheel(held.id))sim.adjust(turn);
    else if(held.item){
      target.y=clamp(target.y+lift,held.id==='Can'?.76:held.item.home.y,.99);
      if(held.id==='Can')sim.adjust(turn);
      else held.item.mesh.rotation.y+=turn;
      trackHeldTool(held.item,target);
    }
    return true;
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    checkpoint:()=>()=>finish(true),
    onHandMode:options.onHandMode,onHover:id=>{bench.setHighlights(highlights,id);station?.dirty();},
    onItemDown(hit,ray) {
      if(sim.canGrab?.(hit.part)===false)return;
      const item=items.get(hit.part);
      held={id:hit.part,item,saved:{...snapshot},rotation:item?.mesh.rotation.clone()};
      if(isWheel(hit.part))hint(living?'0~20%와 80~100%에 한 번씩 놓아요. 순서는 자유예요.':'좌우로 끌어 손잡이를 돌려요.');
      if(hit.part==='Lens')hint('렌즈 중심을 표본 위에 맞추고 놓아 보세요.');
      start.copy(item?.mesh.position??hit.point);
      target.copy(start);
      plane.constant=-hit.point.y;
      if(ray.ray.intersectPlane(plane,hitPoint))offset.copy(start).sub(hitPoint);else offset.set(0,0,0);
      sim.down?.(held.id);
      if(item) {
        target.y=item.height;
        move(item,target,RAPIER.RigidBodyType.KinematicPositionBased);
      }
    },
    onItemWheel(delta,e){return adjust(e.shiftKey?0:delta*.002,e.shiftKey?-delta*.0007:0);},
    onItemAdjust(dx,dy){adjust(dx*.018,-dy*.004);},
    onItemMove(ray,e,dx,dy) {
      if(isWheel(held?.id)){adjust((dx-dy)*.027,0);return;}
      if(!held?.item || !ray.ray.intersectPlane(plane,hitPoint))return;
      target.x=clamp(hitPoint.x+offset.x,-1.23,1.23);
      target.z=clamp(hitPoint.z+offset.z,-.53,.60);
      trackHeldTool(held.item,target);
    },
    onItemUp:finish
  });
  function finish(cancelled){
      if(!held)return;
      const {id,item,rotation,saved}=held;
      held=null;bench.showHand(null);
      if(item)move(item,cancelled?start:target,item.isDynamic?dynamic:fixed);
      if(cancelled){
        if(item)item.mesh.rotation.copy(rotation);
        sim.cancel?.(id,saved);hint('조작을 취소해 원래 위치로 되돌렸어요.');
        publish();
        return;
      }
      sim.release?.(id);
      publish();
  }
  canvas.addEventListener('keydown',e=>{
    if(!held?.item||e.altKey||e.metaKey||e.ctrlKey)return;
    if(['KeyQ','KeyE'].includes(e.code)){
      e.preventDefault();adjust(0,e.code==='KeyQ'?.04:-.04);
    }
    if(held.id==='Can'&&['KeyA','KeyD'].includes(e.code)){
      e.preventDefault();adjust(e.code==='KeyD'?.11:-.11,0);
    }
  },{signal:bindings.signal});
  function reset(saved) {
    held=null;bench.showHand(null);
    state=record(quest,saved);ticks=0;
    for(const item of items.values()){
      home(item.id);item.mesh.rotation.set(0,0,0);
      item.body.setRotation(item.mesh.quaternion,true);
    }
    snapshot={...saved?.apparatus,history:Array.isArray(saved?.apparatus?.history)?saved.apparatus.history:[]};
    sim.reset?.(snapshot);
    if(state.ready)hint('관찰을 마쳤어요. 기록을 비교해 결론을 설명해요.');
    if((!saved||!saved.apparatus&&!Object.keys(state.entries).length))hint(guide);
    publish();
  }
  function step() {
    ticks++;
    for(const {body:rb} of bodies){rb.resetForces(true);rb.resetTorques(true);}
    sim.step?.();
    if(prefix==='bio'&&!held)return;
    world.step();
    for(const {mesh,body:rb} of bodies)mesh.position.copy(rb.translation());
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    if(held||sim.awake?.())while(acc>=dt){step();acc-=dt;}
    else acc=0;
    if(held){
      // Fixed dials rotate in place. A movable tool owns its visible grip.
      const p=held.item?.mesh.position ?? node(held.id).position;
      bench.showHand({x:p.x+.05,y:p.y+.12,z:p.z+.06,pose:'grab'});
    }
    station.render((held?.id==='Can'?'관찰 중 · 놓으면 기록 · ':'')+reading,Boolean(held),sim.awake?.()?Math.floor(now/32):0,120);
    frame=requestAnimationFrame(animate);
  }
  const navigation=station?.controls(unbind)??{resetCamera:bench.cameraRig.reset};
  canvas.addEventListener('studio-view',e=>{
    if(e.detail.mode!=='track')navigation.resetCamera();
  },{signal:bindings.signal,capture:true});
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    connectScope:cb=>sim.connectScope?.(cb),setScope:delta=>{unbind.cancel();sim.setScope?.(delta);station.dirty();},
    ...navigation,
    action:(id,value)=>{unbind.cancel();sim.action?.(id,value);station?.dirty();},
    eyeLevel(){navigation.resetCamera();bench.cameraRig.setView({azimuth:.08,polar:quest==='river-trail'?1.04:1.36,distanceRatio:.78,targetWorld:{x:0,y:.34,z:0}});},
    resetApparatus(){navigation.resetCamera();reset();options.onReset?.();hint(guide);canvas.dispatchEvent(new Event('studio-reset'));},
    dispose(){cancelAnimationFrame(frame);bindings.abort();station?.dispose();unbind();sim.dispose?.();world.free();geo.dispose();mat.dispose();bench.dispose([model]);}
  };
}

export const mountG4LandRiver3D=(canvas,options)=>mount(canvas,'river-trail',options);
export const mountG4LandVolcano3D=(canvas,options)=>mount(canvas,'volcano-model',options);
export const mountG4LandRocks3D=(canvas,options)=>mount(canvas,'rock-samples',options);
export const mountG4LandAlert3D=(canvas,options)=>mount(canvas,'ground-alert',options);
export const mountG4BioFungi3D=(canvas,options)=>mount(canvas,'fungi-cabinet',options);
export const mountG4BioPond3D=(canvas,options)=>mount(canvas,'pond-slide',options);
export const mountG4BioBacteria3D=(canvas,options)=>mount(canvas,'bacteria-cards',options);
export const mountG4BioImpacts3D=(canvas,options)=>mount(canvas,'microbe-impacts',options);
export const mountG4BioExhibit3D=(canvas,options)=>mount(canvas,'science-exhibit',options);
