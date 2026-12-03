import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { lessons,record,pieces,stations,matches,samples,bedHeight,grainAcceleration,
  sedimentStage,eruption,shake,fungalGrowth,microscope } from '../physics/g4Term1BUnit3d.js';
import { createMatterWorkshop,bindPointerController,drawBoard } from './matterUnit3dRuntime.js';

const dt=1/120, zero={x:0,y:0,z:0};
const dynamic=RAPIER.RigidBodyType.Dynamic, fixed=RAPIER.RigidBodyType.Fixed;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=THREE.MathUtils.clamp;

function setupRiver(lab){
  const can=lab.tool('Can',{height:.76});
  const origin={x:-1.02,y:.75,z:-.16};
  lab.plaque('상류',-1.03,.55,-.48);
  lab.plaque('하류',1.05,.14,-.48);
  const angle=-Math.atan(.25);
  lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.92/Math.cos(angle),.045,.31)
    .setTranslation(-.32,bedHeight(-.32)-.045,-.16)
    .setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)}).setFriction(.16));
  const grains=lab.particles(56).map((mesh,i)=>{
    const x=-1.14+(i%8)*.047;
    const start={x,y:bedHeight(x)+.014,z:-.32+Math.floor(i/8)*.05};
    mesh.material=new THREE.MeshStandardMaterial({color:i%3?0xbc8c52:0x795438});
    mesh.scale.setScalar(.016);
    const item=lab.particleBody(mesh,start,.016);
    return {...item,start};
  });
  const water=lab.particles(42);
  let pouring=false;
  return {
    release(id){
      if(id!=='Can')return;
      pouring=distance(can.mesh.position,origin)<.40;
      if(pouring)lab.put('Can',{x:-.86,y:.83,z:-.16});
      else lab.home('Can');
    },
    step(){
      water.forEach((mesh,i)=>{
        mesh.visible=pouring;
        const t=(lab.time()*2+i/20)%1;
        if(i<16)mesh.position.set(-1.08+.05*Math.sin(i),.84-t*.32,-.16+.05*Math.cos(i));
        else{
          const x=-1.07+2.10*t;
          mesh.scale.set(.046,.006,.015);
          mesh.position.set(x,bedHeight(x)+.008,-.16+.10*Math.sin(i+t));
        }
      });
      for(const [i,g] of grains.entries()){
        if(pouring && !g.body.isDynamic() && lab.time()%1>(i%8)*.08)g.body.setBodyType(dynamic,true);
        if(!g.body.isDynamic())continue;
        const p=g.body.translation(), v=g.body.linvel();
        if(pouring)g.body.addForce({x:g.body.mass()*grainAcceleration(p.x,v.x),y:0,z:0},true);
        const stage=sedimentStage(p.x,v.x);
        if(stage==='erosion' && p.x<g.start.x+.035)continue;
        if(stage==='deposit' && p.y>.17)continue;
        lab.mark(stage,{erosion:'물길에서 흙이 떨어져요',transport:'모래가 물길을 따라 이동해요',deposit:'완만한 하류에 모래가 쌓여요'}[stage]);
      }
    },
    reset(){pouring=false;for(const g of grains){lab.move(g,g.start,fixed);g.mesh.visible=true;}},
    dispose(){grains.forEach(g=>g.mesh.material.dispose());}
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
  surface.width=480;surface.height=236;
  const ctx=surface.getContext('2d'),texture=new THREE.CanvasTexture(surface);
  texture.colorSpace=THREE.SRGBColorSpace;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(.70,.35),new THREE.MeshBasicMaterial({map:texture}));
  lab.node('Screen').parent.add(panel);panel.position.set(0,.86,-.403);
  let slide,focus=0;
  function draw(){
    const {clarity,sharp,magnification}=microscope(slide,focus);
    ctx.fillStyle='#e0efdf';ctx.fillRect(0,0,480,236);ctx.save();
    ctx.filter='blur('+((1-clarity)*12)+'px)';
    if(slide==='Algae'){
      for(let row=0;row<3;row++)for(let i=0;i<13;i++){
        const x=i*40-18,y=38+row*70+14*Math.sin(i*.55+lab.time()*.45+row);
        ctx.fillStyle='#659f5c';ctx.fillRect(x,y,40,14);
        ctx.strokeStyle='#274a36';ctx.strokeRect(x,y,40,14);
        ctx.beginPath();ctx.moveTo(x,y+12);ctx.bezierCurveTo(x+14,y-8,x+23,y+27,x+40,y+2);ctx.stroke();
      }
    }else if(slide){
      for(let i=0;i<3;i++){
        ctx.save();ctx.translate(240+150*Math.sin(lab.time()*.65+i*2),118+59*Math.cos(lab.time()+i));
        ctx.rotate(Math.sin(lab.time()+i));ctx.fillStyle='#c29562';ctx.beginPath();
        ctx.ellipse(0,0,39,17,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#745443';ctx.fillRect(-7,-4,13,8);
        for(let j=0;j<28;j++){const a=j*Math.PI/14;ctx.beginPath();ctx.moveTo(39*Math.cos(a),17*Math.sin(a));
          ctx.lineTo(45*Math.cos(a+.04),22*Math.sin(a+.04));ctx.stroke();}
        ctx.restore();
      }
    }
    ctx.restore();ctx.fillStyle='#204538';ctx.font='19px sans-serif';
    ctx.fillText(slide?magnification+'×':'프레파라트를 올려요',12,24);texture.needsUpdate=true;
    if(sharp)lab.mark(slide,slide==='Algae'?'40× · 초록색 세포가 실처럼 이어져요':'100× · 타원형 한 세포가 헤엄쳐요');
  }
  return {
    down(id){if(id===slide)slide=null;},
    release(id){
      if(distance(lab.node(id).position,stage)>.30){lab.home(id);return;}
      if(slide && slide!==id)lab.home(slide);
      slide=id;lab.put(id,{x:stage.x,y:stage.y+.034,z:stage.z});draw();
    },
    action(id,value){if(id==='focus'){focus=value;draw();}},
    step(){if(Math.floor(lab.time()/dt)%5===0)draw();},
    reset(){slide=null;focus=0;draw();},
    dispose(){panel.removeFromParent();panel.geometry.dispose();panel.material.dispose();texture.dispose();}
  };
}

function setupSorting(lab,quest){
  const rocks=quest==='rock-samples', fungi=quest==='fungi-cabinet', volcano=quest==='volcano-model';
  const ids=Object.keys(pieces[quest]), zones=Object.keys(stations[quest]);
  const inspected=new Set(), falling=new Set();
  let burst=null,strength=0,examined=null,growth=0,doughAge=0;
  let plate,book;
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
    return {x:p.x+(peers.indexOf(id)-(peers.length-1)/2)*.28,y:rocks?.174:.15,z:p.z+.12};
  }
  for(const zone of zones){
    const p=lab.node(zone).position;
    lab.plaque(stations[quest][zone],p.x,.23,p.z-.27,.74);
    if(rocks)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.35,.012,.24).setTranslation(p.x,.094,p.z));
  }
  for(const id of ids){
    const item=lab.tool(id,{height:.48,half:rocks?[.125,.07,.09]:[.09,.035,.07]});
    lab.plaque(fungi && id==='Damp'?'습도 90% · 22°C':pieces[quest][id][0],item.home.x,.14,.60,ids.length>4?.40:.61);
  }
  if(rocks||fungi)lab.tool('Lens',{height:.38});
  function inspect(){
    const lens=lab.node('Lens').position;
    const id=ids.find(k=>distance(lab.node(k).position,lens)<.20 && k!=='Damp');
    if(examined===id)return;
    if(examined)lab.node(examined).scale.setScalar(1);
    examined=id;
    if(!id)return;
    inspected.add(id);lab.node(id).scale.setScalar(1.65);
    const traits=samples[id];
    lab.hint(rocks?(traits[0]<.4?'어두운 바탕':'밝은 바탕')+' · 알갱이 약 '+traits[1]+' mm':
      id==='Cap'?'갓 아래에 대가 보여요.':'빵 표면에 솜털 같은 균사가 퍼져 있어요.');
  }
  if(quest==='microbe-impacts'){
    lab.plaque('발효유 · 상한 우유',.92,.18,-.04,.61);
  }
  const plume=volcano?lab.particles(54):[];
  if(volcano){
    lab.pick('Switch');
    plume.forEach((m,i)=>{m.material=new THREE.MeshStandardMaterial({color:[0xff5831,0x625956,0xd8eeef][i%3],
      transparent:i%3===2,opacity:i%3===2?.55:1});});
  }
  function animateBurst(){
    const age=lab.time()-burst,{volume,runout}=eruption(age);
    plume.forEach((m,i)=>{
      const t=(age*.74+i/54)%1;
      m.visible=i/54<=volume;
      if(i%3===0){
        const u=runout*i/54;
        m.position.set(.43*u,.62-.51*u,-.32+.11*u+.025*Math.sin(i));m.scale.set(.065,.025,.053);
      }else{
        const ash=i%3===1, a=i*2.4, r=t*(ash?.40:.12);
        m.position.set(r*Math.cos(a),.60+(ash?1.4*t*(1-t):.60*t),-.32+r*Math.sin(a));
        m.scale.setScalar(ash?.013:.024+.026*t);
      }
    });
  }
  function settle(id){
    const zone=pieces[quest][id][1];
    lab.put(id,destination(id));
    lab.mark(id,stations[quest][zone]+' · '+pieces[quest][id][0]);
  }
  return {
    canGrab(id){return !ids.includes(id) || !lab.seen(id);},
    action(id,value){
      if(volcano && id==='erupt')burst=lab.time();
      if(id==='strength')strength=value;
    },
    down(id){falling.delete(id);if(id==='Switch')burst=lab.time();},
    release(id){
      if(id==='Lens'){
        const p=lab.node(id).position;lab.put(id,{x:p.x,y:.39,z:p.z});inspect();return;
      }
      if(id==='Dry'){
        lab.home(id);lab.hint('습도 35%, 10°C에서는 곰팡이의 생장이 더뎌요. 습한 숲에 맞는 카드를 찾아요.');return;
      }
      if(!ids.includes(id))return;
      const p=lab.node(id).position;
      const zone=zones.find(k=>distance(p,lab.node(k).position)<.36);
      if(!matches(quest,id,zone)){lab.home(id);lab.hint('표본의 특징과 칸의 이름을 다시 살펴보세요.');return;}
      if(((rocks || fungi) && id!=='Damp' && !inspected.has(id)) || (volcano && burst===null)){
        lab.home(id);lab.hint(volcano?'먼저 분출을 관찰해요.':'먼저 돋보기를 표본 위에 놓아요.');return;
      }
      if(rocks){
        lab.move(lab.items.get(id),{...destination(id),y:.50},dynamic);falling.add(id);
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
        if(Math.abs(lab.node('Classroom').position.x)>.012)lab.mark('vibration','강도에 따라 교실이 좌우로 흔들려요');
      }
      if(fungi && lab.seen('Damp')){
        growth=Math.min(1,growth+dt*fungalGrowth(90,22)/4);
        lab.node('BreadMold').children.slice(1).forEach(m=>m.scale.y=.019*(1+growth));
      }
      if(quest==='microbe-impacts'){
        if(lab.seen('Yeast'))doughAge+=dt;
        lab.node('Dough').scale.y=.082+.07*(1-Math.exp(-doughAge/4));
        lab.node('Fish').position.x=.10+.09*Math.sin(lab.time()*1.3);
      }
    },
    reset(){
      if(plate){
        const home={x:0,y:.283,z:-.26};
        plate.setTranslation(home,true);plate.setNextKinematicTranslation(home);
        lab.home(book.id);lab.node('Classroom').position.x=0;
      }
      burst=null;strength=0;growth=0;doughAge=0;falling.clear();inspected.clear();examined=null;
      plume.forEach(m=>m.visible=false);
      if(fungi)lab.node('BreadMold').children.slice(1).forEach(m=>m.scale.y=.019);
      for(const id of ids){
        lab.node(id).scale.setScalar(1);
        if(lab.seen(id)){inspected.add(id);lab.put(id,destination(id));}
      }
    },
    dispose(){plume.forEach(m=>m.material.dispose());}
  };
}
async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const prefix=['river-trail','volcano-model','rock-samples','ground-alert'].includes(quest)?'land':'bio';
  const model=(await new GLTFLoader().loadAsync('/models/g4-'+prefix+'-'+quest+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(new THREE.Vector3(-1.55,0,-1.42),
    new THREE.Vector3(1.55,1.35,.88)),{direction:new THREE.Vector3(.5,5.9,7.2),minZoom:.35,maxPolar:1.565});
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
  const hint=text=>options.onHint?.(text);
  function publish() {
    const keys=Object.keys(state.entries);
    const last=keys.at(-1);
    const lines=[last?labels[last]+' · '+state.entries[last]:'도구를 손으로 움직여 보세요.',
      '관찰 기록 '+keys.length+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    options.onChange?.(state);
  }
  function mark(key,value) {
    if(state.entries[key])return;
    state=record(quest,{entries:{...state.entries,[key]:value}});
    publish();
  }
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
    move(item,item.home,item.isDynamic?dynamic:fixed);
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
  const lab={node,tool,pick,body,move,world,items,put,home,mark,plaque,hint,particles,particleBody,
    seen:key=>Boolean(state.entries[key]),time:()=>ticks*dt};
  const sim=quest==='river-trail'?setupRiver(lab):quest==='pond-slide'?setupPond(lab):setupSorting(lab,quest);
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), hitPoint=new THREE.Vector3();
  const target=new THREE.Vector3(), start=new THREE.Vector3(), offset=new THREE.Vector3();
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(hit,ray) {
      if(sim.canGrab?.(hit.part)===false)return;
      const item=items.get(hit.part);
      held={id:hit.part,item};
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
    onItemMove(ray) {
      if(!held || !ray.ray.intersectPlane(plane,hitPoint))return;
      target.x=clamp(hitPoint.x+offset.x,-1.23,1.23);
      target.z=clamp(hitPoint.z+offset.z,-.53,.60);
      sim.drag?.(held.id,target,start);
    },
    onItemUp() {
      if(!held)return;
      const {id,item}=held;
      if(item) {
        target.y=item.home.y;
        move(item,target,item.isDynamic?dynamic:fixed);
      }
      held=null;sim.release?.(id);bench.showHand(null);
    }
  });
  function reset(saved) {
    held=null;bench.showHand(null);
    state=record(quest,saved);ticks=0;
    for(const item of items.values()){
      home(item.id);item.mesh.rotation.set(0,0,0);
      item.body.setRotation(item.mesh.quaternion,true);
    }
    sim.reset?.();publish();
  }
  function step() {
    ticks++;
    for(const {body:rb} of bodies){rb.resetForces(true);rb.resetTorques(true);}
    if(held?.item)held.item.body.setNextKinematicTranslation(target);
    sim.step?.();world.step();
    for(const {mesh,body:rb} of bodies)mesh.position.copy(rb.translation());
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){step();acc-=dt;}
    if(held)bench.showHand({x:target.x+.05,y:target.y+.12,z:target.z+.06,pose:'grab'});
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    action:(id,value)=>sim.action?.(id,value),resetCamera:bench.cameraRig.reset,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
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
