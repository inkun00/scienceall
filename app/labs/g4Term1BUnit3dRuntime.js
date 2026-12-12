import {createFieldPainter} from './g4Optics.js';
import {optics,opticalField,samples as specimens} from '../physics/microscope.js';
import { streamFlow, streamGrains, streamSurface } from './g4StreamSurface.js';
import { dressExhibit } from './g4ExhibitDetails.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { lessons,record,pieces,stations,matches,samples,bedHeight,grainAcceleration,
  streamJet,inFocus,fitsSlide,fitsSlot,sedimentStage,eruption,shake,fungalGrowth } from '../physics/g4Term1BUnit3d.js';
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
  const tank=lab.node('Reservoir');
  lab.plaque('상류',-1.03,.66,-.58);
  lab.plaque('하류',1.05,.29,-.56);
  const readout=lab.plaque('물 100%',.96,.16,.48,.72);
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
    return {remaining,bed,can:parked,source,side,baseline,peak};
  }
  function saveRiver(){
    lab.inspect(snapshot());nextSave=lab.time()+.4;
  }
  function display(rate){
    const line='물 '+Math.round(remaining*100)+'% · 유량 '+Math.round(rate*100)+'%';
    if(last!==line){readout.update(line,'#285260');last=line;}
    tank.position.y=-.10+.152*remaining;tank.visible=remaining>0;
    let moved=0,deposit=0,fine=0,coarse=0;
    for(const g of grains){
      const p=g.body.translation();
      if(p.x-g.start.x<=.035)continue;
      moved++;
      if(g.coarse)coarse++;else fine++;
      if(sedimentStage(p.x,g.body.linvel().x)==='deposit'&&p.y<.17)deposit++;
    }
    lab.read?.('모형 · '+line+' · 제자리 '+(grains.length-moved)+'개 · 이동 '+moved+
      '개 (고운 모래 '+fine+', 굵은 모래 '+coarse+') · 그중 하류 퇴적 '+deposit+'개 · 이번에 새로 이동 '+Math.max(0,moved-baseline)+'개 (최대 유량 '+Math.round(peak*100)+'%)');
  }
  function restore(saved){
    inflow=elapsed=tip=nextDraw=nextSave=0;pending=false;
    baseline=Number.isInteger(saved?.baseline)?clamp(saved.baseline,0,grains.length):0;
    peak=Number.isFinite(saved?.peak)?clamp(saved.peak,0,1):0;
    remaining=Number.isFinite(saved?.remaining)?clamp(saved.remaining,0,1):1;
    source=Number.isFinite(saved?.source)?clamp(saved.source,-1.27,-.78):-1;
    side=Number.isFinite(saved?.side)?clamp(saved.side,-.36,.04):-.16;
    if(Array.isArray(saved?.can)&&saved.can.length===2&&saved.can.every(Number.isFinite))
      lab.put('Can',{x:clamp(saved.can[0],-1.23,1.23),y:.20,z:clamp(saved.can[1],.29,.60)});
    for(const [i,g] of grains.entries()){
      const xyz=saved?.bed?.[i];
      const valid=Array.isArray(xyz)&&xyz.length===3&&xyz.every(Number.isFinite)&&
        Math.abs(xyz[0])<1.49&&xyz[1]>.07&&xyz[1]<.82&&Math.abs(xyz[2])<.75;
      lab.move(g,valid?{x:xyz[0],y:xyz[1],z:xyz[2]}:g.start,fixed);
    }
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
    down(){
      const parked=can.mesh.position;
      previous={...snapshot(),can:[parked.x,parked.z],marks:Object.keys(stages).filter(lab.seen)};
    },
    adjust(delta){
      tip=clamp(tip+delta,0,1.08);
      can.mesh.rotation.z=tip;
    },
    release(){
      can.mesh.rotation.z=tip=0;
      const p=can.mesh.position;
      if(p.z>.29)lab.put('Can',{x:p.x,y:.20,z:p.z});else lab.home('Can');
      previous=null;
      saveRiver();display(0);
      lab.hint(remaining?'다시 들어 기울기를 바꾸고 고운 모래와 굵은 모래가 움직인 수를 비교해요.':'물이 다 떨어졌어요. 처음 자리로 돌아가 다시 실험해요.');
    },
    cancel(){
      if(!previous)return;
      restore(previous);
      for(const stage of Object.keys(stages))if(!previous.marks.includes(stage))lab.unmark(stage);
      previous=null;saveRiver();
    },
    step(){
      const jet=streamJet(can.mesh.position,tip);
      const rate=remaining>0&&lab.holding('Can')?Math.min(jet.flow,remaining*12/dt):0;
      if(!rate && !pending)return;
      if(rate && previous && !previous.poured){
        previous.poured=true;baseline=movedCount();peak=0;
      }
      peak=Math.max(peak,rate);
      remaining=Math.max(0,remaining-rate*dt/12);
      if(remaining<1e-8)remaining=0;
      const target=jet.hits?rate:0;
      if(target){
        if(!inflow){source=jet.x;side=jet.z;}
        source+=(jet.x-source)*dt*10;
        side+=(jet.z-side)*dt*10;
      }
      inflow+=(target-inflow)*dt*(target?8:10);
      if(inflow<.006&&!target)inflow=0;
      elapsed=inflow?elapsed+dt:0;
      if(rate)lab.hint(jet.hits?'상류에 물이 닿았어요. 기울기를 바꿔 두 크기의 모래를 비교해요.':'주둥이가 상류의 모래 위로 오도록 높이와 위치를 맞춰요.');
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
  // Draw the live microscope field directly on the apparatus screen.
  const surface=document.createElement('canvas');
  surface.width=768;surface.height=392;
  const paint=createFieldPainter(),ctx=surface.getContext('2d');
  const texture=new THREE.CanvasTexture(surface);
  texture.colorSpace=THREE.SRGBColorSpace;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(.92,.47),new THREE.MeshBasicMaterial({map:texture}));
  lab.node('Screen').parent.add(panel);panel.position.set(-.87,.55,-.333);
  const dial=lab.node('Dial');
  lab.pick('Dial');lab.plaque('초점',.75,.16,-.20,.33);
  let slide,focus=0,frame=-1,config=optics(),notify,lastVisible;
  function tune(value){
    config=optics({...config,focus:value});
    focus=config.focus;dial.rotation.y=2.2-focus*4.4;
    lab.setDial(focus);lab.inspect({slide,...config});
    lab.hint(slide?'접안렌즈를 열어 배율을 바꾸고 초점을 맞춰요.':'프레파라트를 재물대 위에 올려요.');
    draw();
  }
  function draw(motion=false){
    const now=performance.now()/1000;
    const field=opticalField(slide,config,now);
    paint(ctx,surface.width,surface.height,field,now);
    texture.needsUpdate=true;
    if(motion&&lastVisible===field.visible)return;
    lastVisible=field.visible;
    notify?.(field);
    lab.read(slide?field.magnification+'× · 초점 '+(focus*100).toFixed(1)+' · '+
      (field.sharp?'상이 선명해요.':!field.visible?'재물대 위치와 조명을 확인해요.':'금색 손잡이를 돌리거나 미동으로 맞춰요.'):'프레파라트를 올린 뒤 초점을 맞춰요.');
    if(field.sharp&&!lab.holding('Dial'))lab.mark(slide,field.magnification+'× · '+specimens[slide].feature);
  }
  return {
    connectScope(cb){notify=cb;notify?.(opticalField(slide,config,performance.now()/1000));},
    setScope(delta){config=optics({...config,...delta});tune(config.focus);},
    down(id){if(id===slide){slide=null;draw();}},
    cancel(id,saved){if(ids.includes(id))slide=saved.slide;tune(saved.focus??0);},
    release(id){
      if(id==='Dial'){draw();return;}
      const obj=lab.node(id);
      if(!fitsSlide(obj.position,stage,obj.rotation.y)){
        lab.home(id);lab.inspect({slide,focus});draw();
        lab.hint('유리판을 가로로 맞추고 검은 재물대 중앙에 낮게 놓아요.');return;
      }
      if(slide && slide!==id)lab.home(slide);
      slide=id;obj.rotation.y=0;lab.put(id,{x:stage.x,y:stage.y+.016,z:stage.z});tune(focus);
    },
    action(id,value){if(id==='focus')tune(value);},
    adjust(delta){tune(focus+delta/4.4);},
    step(){
      const f=Math.floor(lab.time()*15);
      if(slide==='Ciliate'&&frame!==f){frame=f;draw(true);}
    },
    reset(saved){
      slide=ids.includes(saved?.slide)?saved.slide:null;
      if(slide)lab.put(slide,{x:stage.x,y:stage.y+.016,z:stage.z});
      config=optics(saved);tune(config.focus);
    },
    dispose(){panel.removeFromParent();panel.geometry.dispose();panel.material.dispose();texture.dispose();}
  };
}

function setupSorting(lab,quest){
  const rocks=quest==='rock-samples', fungi=quest==='fungi-cabinet', volcano=quest==='volcano-model';
  const ids=Object.keys(pieces[quest]), zones=Object.keys(stations[quest]);
  const inspected=new Set(), falling=new Set(), waiting=new Set();
  let burst=null,strength=0,examined=null,growth=0,doughAge=0;
  const quake=quest==='ground-alert';
  let plate,book,pressure=0,observed=false;
  if(volcano||quake){
    lab.pick('Dial');lab.plaque(volcano?'분출 세기':'흔들림',1.18,.132,.46,.43);
  }
  function tune(value){
    const next=clamp(value,0,1);
    if(volcano){
      if(next>.12 && pressure<=.12)burst=lab.time();
      if(next<=.12){burst=null;plume.forEach(m=>m.visible=false);}
      pressure=next;
    }else strength=next;
    lab.node('Dial').rotation.y=2.2-next*4.4;
    lab.setDial(next);lab.inspect({level:next,observed});
    lab.hint((volcano?'분출 세기 ':'흔들림 강도 ')+Math.round(next*100)+'%');
  }
  if(quest==='ground-alert'){
    plate=lab.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.283,-.26));
    lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.008,.08).setFriction(.36),plate);
    book=lab.body('Book',.055,.013,.036);
  }
  if(fungi){
    lab.tool('Dry',{height:.35});
    lab.plaque('습도 35% · 10°C',1.04,.17,.10,.52);
  }
  function destination(id){
    const zone=pieces[quest][id][1], p=lab.node(zone).position;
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
    lab.plaque(fungi && id==='Damp'?'습도 90% · 22°C':pieces[quest][id][0],item.home.x,.14,.60,ids.length>4?.40:.61);
  }
  // Render a separate optical view of the specimen into the lens aperture.
  let magnifier;
  if(rocks||fungi){
    const lens=lab.tool('Lens',{height:.39}).mesh;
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
      show(id){
        face.visible=!!id;
        if(subject!==id){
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
    if(!id){lab.hint('렌즈 중심을 표본 위에 맞추고 높이를 조절해요.');return;}
    if(lab.holding('Lens'))return;
    inspected.add(id);
    const traits=samples[id];
    lab.read('최근 관찰 · '+(rocks?'표본 '+id+' · '+(traits[0]<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+traits[1]+' mm':id==='Cap'?'갓 아랫면 확대 · 대에서 가장자리로 주름이 뻗어 있어요.':'빵 표면에 솜털처럼 얽힌 균사가 보여요.'));
    lab.inspect({inspected:[...inspected]});
    if(waiting.has(id))settle(id);
    lab.hint(rocks?(traits[0]<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+traits[1]+' mm':
      id==='Cap'?'렌즈를 조금 옮겨 긴 주름 사이에 짧은 주름이 있는지 살펴봐요.':'빵 표면에 솜털 같은 균사가 퍼져 있어요.');
  }
  if(quest==='microbe-impacts'){
    lab.plaque('발효유 · 상한 우유',.92,.18,-.04,.61);
  }
  const plume=volcano?lab.particles(54):[];
  if(volcano){

    plume.forEach((m,i)=>{m.material=new THREE.MeshStandardMaterial({color:[0xff5831,0x625956,0xd8eeef][i%3],
      transparent:i%3===2,opacity:i%3===2?.55:1});});
  }
  function animateBurst(){
    const age=(lab.time()-burst)*pressure,{volume,runout}=eruption(age,2.8-1.8*pressure);
    if(age>.32&&!observed&&!lab.holding('Dial')){observed=true;lab.inspect({observed});
      for(const id of [...waiting])if(!lab.holding(id))settle(id);
      lab.hint('흘러내리는 용암과 솟아오르는 재·기체를 보세요.');}
    plume.forEach((m,i)=>{
      const t=(age*.74+i/54)%1;
      m.visible=i/54<=volume;
      if(i%3===0){
        const u=runout*i/54;
        m.position.set(.43*u,.62-.51*u,-.32+.11*u+.025*Math.sin(i));m.scale.set(.065,.025,.053);
      }else{
        const ash=i%3===1, a=i*2.4, r=t*(ash?.40:.12);
        m.position.set(r*Math.cos(a),.60+(ash?(1+pressure)*t*(1-t):.60*t),-.32+r*Math.sin(a));
        m.scale.setScalar(ash?.013:.024+.026*t);
      }
    });
  }
  function settle(id){
    const zone=pieces[quest][id][1];
    lab.put(id,destination(id));
    if(((rocks || fungi) && id!=='Damp' && !inspected.has(id)) || (volcano && !observed)){
      waiting.add(id);lab.inspect({waiting:[...waiting]});
      lab.hint(volcano?'표지를 놓았어요. 분출을 관찰하면 기록돼요.':'표본을 놓았어요. 이 자리에서 돋보기로 살펴보면 기록돼요.');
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
    lab.mark(id,stations[quest][zone]+' · '+fact);
    lab.hint(pieces[quest][id][0]+' → '+stations[quest][zone]+' 칸에 놓았어요. 다시 집어 옮길 수 있어요.');
  }
  return {
    canGrab(id){return !falling.has(id);},
    action(id,value){if((volcano&&id==='pressure')||(quake&&id==='strength'))tune(value);},
    adjust(delta){tune((volcano?pressure:strength)+delta/4.4);},
    cancel(id,saved){if(id==='Dial')tune(saved.level??0);},
    release(id){
      if(id==='Lens'){
        const p=lab.node(id).position;lab.put(id,p);inspect();return;
      }
      if(id==='Dry'){
        lab.home(id);lab.hint('습도 35%, 10°C에서는 곰팡이의 생장이 더뎌요. 습한 숲에 맞는 카드를 찾아요.');return;
      }
      if(!ids.includes(id))return;
      const p=lab.node(id).position;
      const returning=lab.seen(id);
      if(waiting.delete(id))lab.inspect({waiting:[...waiting]});
      lab.unmark(id);
      const zone=zones.find(k=>fitsSlot(p,lab.node(k).position));
      if(!matches(quest,id,zone)){lab.home(id);lab.hint(returning&&!zone?'표본을 꺼냈어요. 다른 칸에 다시 놓을 수 있어요.':zone?pieces[quest][id][0]+' 표지는 '+stations[quest][zone]+' 칸과 맞지 않아요. 다른 칸의 특징을 비교해요.':'칸의 중앙에서 높이를 낮추고 놓아요.');return;}
      if(quest==='ground-alert'&&((id==='Cover'&&strength<=.17)||(id==='Leave'&&(strength>0||!lab.seen('vibration'))))){
        lab.home(id);lab.hint(id==='Cover'?'진동을 키워 흔들릴 때의 행동을 찾아요.':'교실을 흔든 뒤 손잡이를 끝까지 되돌리고 대피해요.');return;
      }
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
      if(volcano && burst!==null)animateBurst();
      if(quest==='ground-alert'){
        lab.node('Classroom').position.x=shake(lab.time(),strength);
        plate.resetForces(true);plate.resetTorques(true);
        plate.setNextKinematicTranslation({x:lab.node('Classroom').position.x,y:.283,z:-.26});
        if(!lab.holding('Dial')&&Math.abs(lab.node('Classroom').position.x)>.012)lab.mark('vibration','강도에 따라 교실이 좌우로 흔들려요');
      }
      if(fungi && lab.seen('Damp')){
        growth=Math.min(1,growth+dt*fungalGrowth(90,22)/4);
        lab.node('Hyphae').scale.y=1+growth;
      }
      if(fungi && !lab.seen('Damp')){growth=0;lab.node('Hyphae').scale.y=1;}
      if(quest==='microbe-impacts'){
        if(lab.seen('Yeast'))doughAge+=dt;else doughAge=0;
        lab.node('Dough').scale.y=.082+.07*(1-Math.exp(-doughAge/4));
        const x=.10+.09*Math.sin(lab.time()*1.3);
        lab.node('Fish').position.x=x;lab.node('Tail').position.x=x-.106;lab.node('Eye').position.x=x+.05;
      }
    },
    reset(saved){
      if(plate){
        const home={x:0,y:.283,z:-.26};
        plate.setTranslation(home,true);plate.setNextKinematicTranslation(home);
        lab.home(book.id);lab.node('Classroom').position.x=0;
      }
      burst=null;strength=0;growth=0;doughAge=0;falling.clear();inspected.clear();waiting.clear();examined=null;
      plume.forEach(m=>m.visible=false);
      magnifier?.show(null);
      if(rocks||fungi)lab.read('돋보기를 표본 위에 놓아 관찰해요.');
      if(fungi)lab.node('Hyphae').scale.y=1;
      if(volcano||quake){
        pressure=0;observed=saved?.observed===true||ids.some(lab.seen);
        tune(Number(saved?.level)||0);
      }
      for(const id of ids){
        if(Array.isArray(saved?.inspected)&&saved.inspected.includes(id))inspected.add(id);
        lab.node(id).scale.setScalar(1);
        if(lab.seen(id)){inspected.add(id);lab.put(id,destination(id));}
        else if(Array.isArray(saved?.waiting)&&saved.waiting.includes(id)){
          waiting.add(id);lab.put(id,destination(id));
        }
      }
    },
    dispose(){magnifier?.dispose();plume.forEach(m=>m.material.dispose());}
  };
}
async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const prefix=['river-trail','volcano-model','rock-samples','ground-alert'].includes(quest)?'land':'bio';
  const model=(await new GLTFLoader().loadAsync('/models/g4-'+prefix+'-'+quest+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(new THREE.Vector3(-1.55,0,-1.42),
    new THREE.Vector3(1.55,1.35,.88)),{direction:new THREE.Vector3(.5,5.9,7.2),minZoom:.35,maxPolar:1.565});
  dressExhibit(model,quest,bench.ownedTex);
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
  let snapshot={},lastHint='';
  function hint(text){if(lastHint!==text){lastHint=text;options.onHint?.(text);}}
  function publish() {
    const keys=Object.keys(state.entries);
    const last=snapshot.history?.findLast(id=>keys.includes(id))??keys.at(-1);
    const lines=[last?labels[last]+' · '+state.entries[last]:'도구를 손으로 움직여 보세요.',
      '관찰 기록 '+keys.length+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    options.onChange?.({...state,apparatus:snapshot});
  }
  function mark(key,value) {
    if(state.entries[key])return;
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
  const lab={renderer:bench.renderer,read:text=>options.onLiveReading?.(text),node,tool,pick,body,move,world,items,put,home,mark,plaque,hint,particles,particleBody,
    holding:id=>id===held?.id,unmark,inspect,setDial:value=>options.onDial?.(value),
    seen:key=>Boolean(state.entries[key]),time:()=>ticks*dt};
  const sim=quest==='river-trail'?setupRiver(lab):quest==='pond-slide'?setupPond(lab):setupSorting(lab,quest);
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), hitPoint=new THREE.Vector3();
  const target=new THREE.Vector3(), start=new THREE.Vector3(), offset=new THREE.Vector3();
  function adjust(turn,lift){
    if(!held)return false;
    if(held.id==='Dial')sim.adjust(turn);
    else if(held.item){
      target.y=clamp(target.y+lift,held.id==='Can'?.76:held.item.home.y,.99);
      if(held.id==='Can')sim.adjust(turn);
      else held.item.mesh.rotation.y+=turn;
      trackHeldTool(held.item,target);
    }
    return true;
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(hit,ray) {
      if(sim.canGrab?.(hit.part)===false)return;
      const item=items.get(hit.part);
      held={id:hit.part,item,saved:{...snapshot},rotation:item?.mesh.rotation.clone()};
      if(hit.part==='Dial')hint('좌우로 끌어 손잡이를 돌려요.');
      if(hit.part==='Lens')hint('렌즈 중심을 표본 위에 맞추고 놓아 보세요.');
      start.copy(item?.mesh.position??hit.point);
      target.copy(start);
      plane.constant=-Math.min(hit.point.y,.20);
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
      if(held?.id==='Dial'){adjust((dx-dy)*.027,0);return;}
      if(!held || !ray.ray.intersectPlane(plane,hitPoint))return;
      target.x=clamp(hitPoint.x+offset.x,-1.23,1.23);
      target.z=clamp(hitPoint.z+offset.z,-.53,.60);
      trackHeldTool(held.item,target);
    },
    onItemUp(cancelled) {
      if(!held)return;
      const {id,item,rotation,saved}=held;
      held=null;bench.showHand(null);
      if(item)move(item,cancelled?start:target,item.isDynamic?dynamic:fixed);
      if(cancelled){
        if(item)item.mesh.rotation.copy(rotation);
        sim.cancel?.(id,saved);hint('조작을 취소해 원래 위치로 되돌렸어요.');return;
      }
      sim.release?.(id);
    }
  });
  function reset(saved) {
    held=null;bench.showHand(null);
    state=record(quest,saved);ticks=0;
    for(const item of items.values()){
      home(item.id);item.mesh.rotation.set(0,0,0);
      item.body.setRotation(item.mesh.quaternion,true);
    }
    snapshot={...saved?.apparatus,history:Array.isArray(saved?.apparatus?.history)?saved.apparatus.history:[]};
    sim.reset?.(snapshot);publish();
  }
  function step() {
    ticks++;
    for(const {body:rb} of bodies){rb.resetForces(true);rb.resetTorques(true);}
    sim.step?.();world.step();
    for(const {mesh,body:rb} of bodies)mesh.position.copy(rb.translation());
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){step();acc-=dt;}
    if(held){
      // Fixed dials rotate in place. A movable tool owns its visible grip.
      const p=held.item?.mesh.position ?? node(held.id).position;
      bench.showHand({x:p.x+.05,y:p.y+.12,z:p.z+.06,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    connectScope:cb=>sim.connectScope?.(cb),setScope:delta=>sim.setScope?.(delta),
    action:(id,value)=>sim.action?.(id,value),resetCamera:bench.cameraRig.reset,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:quest==='river-trail'?1.04:1.36,distanceRatio:.78,targetWorld:{x:0,y:.34,z:0}});},
    resetApparatus(){reset();options.onReset?.();hint(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();sim.dispose?.();world.free();geo.dispose();mat.dispose();bench.dispose([model]);}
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
