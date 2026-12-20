import { exhibitMesh } from './toolModel.js';
import { waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { finishHealthKit } from './healthModelDetails.js';
import { benchStation } from './benchStation.js';
import { handLabel, sideMarks, teachingDots, soapContact, healthCue, healthNotes,
  setTrial, siteOf, siteOccupant, washCue } from '../physics/healthEvidence.js';
import { cleanEnough, turnWater, fitsStation, pickUp, community, initialRecord, lessons, readings, residue, rub } from '../physics/healthUnit3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const step = 1 / 120;
const zero = { x: 0, y: 0, z: 0 };
const clamp = THREE.MathUtils.clamp;

async function mount(canvas, quest, options) {
  await initializePhysics();
  const model = (await new GLTFLoader().loadAsync('/models/g3-health-' + quest + '.glb')).scene;
  const bench = await createMatterWorkshop(canvas,
    new THREE.Box3(new THREE.Vector3(-1.55, 0, -1.42), new THREE.Vector3(1.55, 1.35, .88)),
    { direction: new THREE.Vector3(.12, 6.7, 7.2), padding:.97, minZoom:.122, maxPolar:1.565, station:true, boardY:1.39 });
  bench.scene.add(model);
  const showUse=finishHealthKit(model,quest,bench);
  const soap=model.getObjectByName('Soap');
  if(soap){
    const bar=await exhibitMesh(bench,'bar-soap');
    if(bar){
      // The original pick group is centred on the rigid body's 60 mm height.
      soap.clear();
      soap.add(bar);
    }
  }
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = step;
  const box = (x,y,z) => RAPIER.ColliderDesc.cuboid(x,y,z);
  world.createCollider(box(1.49,.026,.75).setTranslation(0,.046,0));
  const node = name => model.getObjectByName(name);
  const lesson = lessons[quest];
  const board = bench.createWallBoard(0,1.05,-1.40,2.50,.62);
  const captions=[];
  const targets = [], highlights = {}, items = new Map(), germs = [];
  const washLab=quest==='habits';
  const sites = Object.entries(lesson.sites).map(([id,label]) => {
    const p = node(id).position;
    const floor = world.createCollider(box(.325,.012,.35).setTranslation(p.x,p.y-.012,p.z-.12));
    const plaque = bench.createPlaque(label,'#315964',p.x,.16,.12,.58,.11,-.55);
    return { id, label, p, floor, plaque };
  });
  function bodyFor(mesh, shape) {
    const home = mesh.position.clone();
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(home.x,home.y,home.z).lockRotations().setCcdEnabled(true));
    world.createCollider(shape,body);
    return { mesh, body, home };
  }
  for (const [id,[label,siteId]] of Object.entries(lesson.items)) {
    const item = bodyFor(node(id),box(.105,.03,.085));
    item.id=id;
    item.site = sites.find(site => site.id === siteId);
    items.set(id,item);
    bench.preparePart(item.mesh,id,targets,highlights);
    bench.addGrabHitbox(item.mesh,.27,.22,.20,id,targets);
    const sign = quest === 'community-impact';
    const plaque = bench.createPlaque(label,'#235963',0,sign ? .23 : .054,sign ? .027 : .146,
      sign ? .354 : .38,sign?.105:.088,sign ? 0 : -.78);
    if(!sign){
      captions.push(plaque.mesh);
      const raycast=plaque.mesh.raycast;
      plaque.mesh.raycast=function(...args){if(this.visible)raycast.apply(this,args);};
    }
    item.mesh.add(plaque.mesh);
    plaque.mesh.userData.part = id;
    targets.push(plaque.mesh);
  }
  if (quest === 'infection') {
    const pass=bodyFor(node('VaccinePass'),box(.161,.024,.098));
    pass.id='VaccinePass';
    pass.site={p:node('Shield').position};
    items.set('VaccinePass',pass);
    bench.preparePart(pass.mesh,'VaccinePass',targets,highlights);
    bench.addGrabHitbox(pass.mesh,.294,.072,.186,'VaccinePass',targets);
    const label=bench.createPlaque('독감 접종','#215d60',0,.04,.141,.39,.10,-.42);
    pass.mesh.add(label.mesh);
    label.mesh.userData.part='VaccinePass';
    targets.push(label.mesh);
  }
  let waterTime=0,wetClock=0,turning=0,control=null,station,pickText='',settleUntil=0;
  const faucet=quest==='habits'?waterJet(node('Sink'),'Faucet'):null;
  const nozzle=new THREE.Vector3(0,.382,-.049);
  if (quest === 'habits') {
    bench.preparePart(node('WaterLever'),'tap',targets,highlights);
    bench.addGrabHitbox(node('WaterLever'),.25,.13,.15,'tap',targets);
    bench.preparePart(node('Wrist'),'turn',targets,highlights);
    bench.addGrabHitbox(node('Wrist'),.202,.14,.091,'turn',targets);
    const glow = node('Germ0').material.clone();
    glow.color.set('#c3fa36');
    glow.emissive.set('#7acd12');
    glow.emissiveIntensity = .65;
    for (let i=0; i<24; i++) {
      node('Germ'+i).material = glow;
      const germ = bodyFor(node('Germ'+i),RAPIER.ColliderDesc.ball(.012));
      germs.push(germ);
    }
  }
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0));
  const target = new THREE.Vector3(), hitPoint = new THREE.Vector3(), offset = new THREE.Vector3();
  let state = initialRecord(quest,options.initialValue);
  const sink=washLab?node('Sink').position:null;
  const markPositions=washLab?teachingDots(sink.x,sink.z):[];
  germs.forEach((g,i)=>g.home.copy(markPositions[i]));
  const footprint=new THREE.Mesh(new THREE.RingGeometry(.107,.123,36),
    new THREE.MeshBasicMaterial({color:'#117486',side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.82}));
  footprint.rotation.x=-Math.PI/2;
  footprint.renderOrder=7;
  footprint.visible=false;
  model.add(footprint);
  function seedMarks() {
    if (germs.length && !state.marks)
      state={...state,marks:Array(24).fill(state.rinsed?0:residue(state.seconds,state.strokes))};
  }
  let held, lastRub, strokeDistance = 0, frame, previous, elapsed = 0;
  const pending = new Set();
  function publish(hint) {
    station?.dirty();
    settleUntil=performance.now()+940;
    if(hint!==false)options.onHint?.(hint||healthCue(quest,state));
    const lines = readings(quest,state);
    board(lines.join('|'),(ctx,w,h) => drawBoard(ctx,w,h,lesson.title,lines));
    if (quest === 'infection') node('Shield').scale.setScalar(state.vaccinated ? .882 : .624);
    for (const site of sites) {
      const done = state.placed.some(id => items.get(id).site === site);
      site.plaque.update((done ? '✓ ' : '') + site.label,done ? '#39743d' : '#315964');
    }
    options.onChange?.(state);
  }
  function move(item, p, type) {
    item.body.setBodyType(type,true);
    item.body.setRotation(item.mesh.quaternion,true);
    item.body.setTranslation(p,true);
    item.body.setLinvel(zero,true);
    if (item.body.isKinematic()) item.body.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
  }
  const fixed = RAPIER.RigidBodyType.Fixed, dynamic = RAPIER.RigidBodyType.Dynamic;
  function landing(site,spot) {
    return { x:site.p.x+(spot?.x??0),y:site.p.y+.03,z:site.p.z+(spot?.z??0) };
  }
  function seated(id, item) {
    if (id==='VaccinePass') return state.vaccinated ? {x:.12,y:.158,z:-.17} : item.home;
    if(state.loose?.[id])return {...state.loose[id],y:item.home.y};
    const site=sites.find(s=>s.id===siteOf(quest,state,id));
    return site&&!(id==='Soap'&&washLab)?landing(site,state.locations[id]):item.home;
  }
  function syncMarks() {
    germs.forEach((g,i) => {
      move(g,g.home,fixed);
      g.originalSize ??=g.mesh.scale.clone();
      g.mesh.visible = !state.rinsed && markPositions[i].back===state.back && state.marks[i]>.25;
      g.mesh.scale.copy(g.originalSize).multiplyScalar(Math.sqrt(state.marks[i]));
      g.body.setEnabled(g.mesh.visible);
      g.age=0;
    });
  }
  function restore() {
    seedMarks();
    strokeDistance=0;
    pending.clear();
    held = null;
    waterTime=wetClock=turning=0;control=null;
    footprint.visible=false;
    bench.showHand(null);
    for (const [id,item] of items) {
      item.mesh.rotation.y=state.locations[id]?.angle??state.loose?.[id]?.angle??0;
      move(item,seated(id,item),fixed);
    }

    syncMarks();
    showUse(state,0,true);
  }
  function flip() {
    if(!washLab||held)return;
    state=initialRecord(quest,{...state,back:!state.back});
    turning=.29;
    syncMarks();
    publish();
  }
  function wash(distance,time,x,z) {
    if(!state.wetHands || !(time>0))return;
    const marks=soapContact(state,markPositions,target,{x,z},held.item.mesh.rotation.y,time);
    if(!marks)return;
    strokeDistance+=distance;
    const strokes=Math.floor(strokeDistance/.16);
    strokeDistance-=strokes*.16;
    const before=state;
    // Adding soap again makes rinsing necessary, without recreating dirt.
    state=rub(initialRecord(quest,{...state,rinsed:false,marks}),time,strokes);
    germs.forEach((g,i)=>{
      if(!g.mesh.visible || g.body.isDynamic()) return;
      g.mesh.scale.copy(g.originalSize).multiplyScalar(Math.sqrt(marks[i]));
      if(marks[i]>.25) return;
      g.body.setBodyType(dynamic,true);
      g.body.setLinvel({x:(g.home.x-items.get('Soap').site.p.x)*1.1,y:-.08,z:.32},true);
    });
    if(Math.floor(before.seconds)!==Math.floor(state.seconds)||sideMarks(before)!==sideMarks(state)||
      before.rinsed!==state.rinsed||cleanEnough(before)!==cleanEnough(state))publish();
  }
  function destination(id,p){
    return sites.find(site=>!(washLab&&site.id==='Sink')&&
      fitsStation(p.x-site.p.x,p.z-site.p.z));
  }
  function release() {
    if(control) {
      const button=control;
      control=null;
      if(button==='turn')return flip();
      waterTime=Math.max(.18,1.35-wetClock);
      state=turnWater(state);
      syncMarks();
      publish((state.rinsed?'헹굼 완료. ':'손을 적셨어요. ')+healthCue(quest,state));
      return;
    }
    if (!held) return;
    const {id,item,moved,angle,origin}=held;
    held=null;
    footprint.visible=false;
    bench.showHand(null);
    if(!moved&&angle===item.mesh.rotation.y) {
      move(item,origin,fixed);
      return publish(state.ready?healthCue(quest,state):washLab&&id==='Soap'?washCue(state):healthNotes[id]);
    }
    if (washLab && id==='Soap') {
      item.mesh.rotation.y=0;
      move(item,item.home,fixed);
      publish();
      return;
    }
    if (id==='VaccinePass') {
      const near=Math.hypot(target.x-item.site.p.x,target.z-item.site.p.z)<.29;
      state=initialRecord(quest,{...state,vaccinated:near});
      item.mesh.rotation.y=0;
      move(item,seated(id,item),fixed);
      publish((near?healthNotes[id]:'접종 전 모형으로 돌아왔어요.')+' '+healthCue(quest,state));
      return;
    }
    const site=destination(id,target);
    state=pickUp(quest,state,id);
    if (site) {
      // A display holder fits one exhibit. Exchange the previous one for
      // the new one, including a mismatched tool the learner wants to try.
      const other=siteOccupant(quest,state,site.id);
      if(other){
        state=pickUp(quest,state,other);
        const old=items.get(other);
        old.mesh.rotation.y=0;
        move(old,old.home,fixed);
      }
      for(const key of pending)if(items.get(key).pad===site){
        const old=items.get(key);
        pending.delete(key);
        old.mesh.rotation.y=0;
        move(old,old.home,fixed);
      }
      item.pad=site;
      item.spot={x:target.x-site.p.x,z:target.z-site.p.z,angle:item.mesh.rotation.y};
      item.fallTime=0;
      move(item,{x:target.x,y:Math.max(target.y,site.p.y+.033),z:target.z},dynamic);
      pending.add(id);
      publish('받침에 닿으면 놓은 자리를 확인해요.');
    } else {
      const free=target.z>=.26&&[...items.values()].every(other=>other===item||
        [other.home,other.mesh.position].every(p=>Math.hypot(p.x-target.x,p.z-target.z)>.332));
      const loose={...state.loose};
      if(free)loose[id]={x:target.x,z:target.z,angle:item.mesh.rotation.y};
      else {delete loose[id];item.mesh.rotation.y=0;}
      state=initialRecord(quest,{...state,loose});
      move(item,seated(id,item),fixed);
      publish((free?'앞에 내려놓았어요. ':'받침을 벗어나 앞줄로 돌아왔어요. ')+healthCue(quest,state));
    }
  }
  function meter() {
    if(washLab) {
      const counts=handLabel(state)+' · 표시 '+sideMarks(state)+'/12 · '+(Math.floor(state.seconds*10)/10).toFixed(1)+'초';
      if(held?.id==='Soap'&&target.y>.36)return '비누를 손에 닿게 내리세요. · '+counts;
      return counts+(state.rinsed?' · 헹굼 완료':state.wetHands?'':' · 마른 손');
    }
    if(held)return pickText;
    if(quest==='infection')return '모형 '+state.placed.length+'/2 · '+(state.vaccinated?'접종 후 모형':'접종 전 모형');
    if(quest==='routes')return '알맞은 예방 도구 '+state.placed.length+'/4 · 모기는 확대·느린 동작';
    return '안내하는 장소 '+state.placed.length+'/3 · 배려 '+community(state.placed).care+'/4';
  }
  function siteReading(site){
    const k=siteOccupant(quest,state,site);
    if(k)return lesson.items[k][0]+' · '+(state.placed.includes(k)?'알맞은 위치':'다시 살펴보기');
    return lesson.sites[site]+'에 알맞은 '+(quest==='community-impact'?'표지판을':'도구를')+' 찾아요.';
  }
  const views=quest==='infection'?[
    ...['Flu','Allergy'].map((id,i)=>[lesson.items[id][0],()=>{
      const p=node(id).position.clone();p.y+=.088;return p;
    },.317,1.02,i?.33:-.26,()=>state.wrong?.[id]?'상자를 다시 확인해요.':healthNotes[id]]),
    ['독감 접종',[.12,.212,-.31],.395,1.04,-.25,()=>state.vaccinated?'보호를 준비해요.':'접종 전 모형'],
  ]:sites.map(({id,label,p})=>[
    label,id==='Sink'?[-.806,.303,-.104]:[p.x,id==='Insect'?.397:.282,p.z-.162],
    id==='Sink'?.323:id==='Insect'?.465:.46,
    id==='Sink'?.81:quest==='community-impact'?.815:1.02,
    id==='Sink'?-1.04:id==='Insect'?-.44:quest==='community-impact'?.245:-.31,
    ()=>id==='Sink'?meter():siteReading(id),
  ]);
  const bodies=[...items.values(),...germs].map(item=>item.body);
  station=benchStation(bench,canvas,views,bodies);
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    nearby:true,
    checkpoint:()=>station.checkpoint(()=>{
      const snapshot=structuredClone(state),spray=[waterTime,wetClock,turning];
      const angles=[...items.values()].map(({mesh})=>[mesh,mesh.rotation.y]);
      const drops=germs.map(g=>[g.mesh.visible,g.mesh.scale.clone(),g.age]);
      const falling=[...pending].map(id=>[id,items.get(id).fallTime]);
      return ()=>{
        state=snapshot;
        [waterTime,wetClock,turning]=spray;
        control=null;held=null;lastRub=null;
        footprint.visible=false;
        pending.clear();
        for(const [id,t] of falling){pending.add(id);items.get(id).fallTime=t;}
        for(const [mesh,y] of angles)mesh.rotation.y=y;
        for(const item of [...items.values(),...germs])item.mesh.position.copy(item.body.translation());
        germs.forEach((g,i)=>{
          g.mesh.visible=drops[i][0];
          g.body.setEnabled(g.mesh.visible);
          g.mesh.scale.copy(drops[i][1]);g.age=drops[i][2];
        });
        showUse(state,0,true);
        publish('잡기 전으로 돌아왔어요. '+healthCue(quest,state));
      };
    }),
    onHandMode:options.onHandMode,
    onHover:id=>{bench.setHighlights(highlights,id);station.dirty();},
    onItemDown(hit,ray) {
      const id=hit.part,item=items.get(id);
      if(id==='tap'||id==='turn'){
        control=id;
        if(id==='tap'){waterTime=1.35;wetClock=0;}
        station.dirty();
        return;
      }
      if(!item)return;
      if(pending.delete(id)){
        item.mesh.rotation.y=0;
        move(item,seated(id,item),fixed);
      }
      held={id,item,angle:item.mesh.rotation.y,origin:item.mesh.position.clone(),moved:false};
      const soap=washLab&&id==='Soap';
      plane.constant=-hit.point.y;
      target.copy(item.mesh.position);
      if (ray.ray.intersectPlane(plane,hitPoint))offset.copy(target).sub(hitPoint);
      else offset.set(0,0,0);
      target.y=soap?.318:.335;

      lastRub=null;
      strokeDistance=0;
      move(item,target,RAPIER.RigidBodyType.KinematicPositionBased);
      pickText=id==='VaccinePass'?'접종 카드':lesson.items[id][0];
      options.onHint?.(id==='VaccinePass'?'방패에 놓거나 앞줄로 꺼내 보세요.':soap?washCue(state):healthNotes[id]);
    },
    onItemMove(ray,event) {
      if (!held || !ray.ray.intersectPlane(plane,hitPoint))return;
      const {id,item}=held;
      const x=clamp(hitPoint.x+offset.x,-1.33,1.33),z=clamp(hitPoint.z+offset.z,-.55,.60);
      if (washLab&&id==='Soap') {
        const contact=Math.abs(x-sink.x)<.245&&Math.abs(z-sink.z)<.21&&target.y<=.36&&turning<=0;
        const distance=Math.hypot(x-target.x,z-target.z);
        if(state.wetHands&&contact&&lastRub!==null&&distance>.0001){
          wash(distance,Math.min(.12,(event.timeStamp-lastRub)/1000,distance*12),x,z);
        }
        lastRub=contact?event.timeStamp:null;
      } else {
        const pass=id==='VaccinePass';
        const site=pass?null:destination(id,{x,z});
        const fit=pass?Math.hypot(x-item.site.p.x,z-item.site.p.z)<.29:!!site;
        pickText=(pass?'접종 카드':lesson.items[id][0])+' · '+(site?.label??(fit?'방패 받침':'놓을 위치를 살펴보세요.'));
        footprint.visible=true;
        footprint.position.set(x,.113,z);
        footprint.material.color.set(fit?'#f4bc37':'#168e99');
      }
      held.moved ||=Math.hypot(x-held.origin.x,z-held.origin.z)>.003;
      target.x=x;target.z=z;
      item.mesh.position.copy(target);
    },
    onItemAdjust(dx,dy) {
      if(!held)return;
      target.y=clamp(target.y-dy*.003,held.id==='Soap'&&washLab?.31:.12,.78);
      held.item.mesh.rotation.y+=dx*.012;
      held.item.body.setRotation(held.item.mesh.quaternion,true);
    },
    onItemWheel(delta,event) {
      if(!held)return false;
      if(event?.shiftKey){this.onItemAdjust(0,delta*.2);return true;}
      held.item.mesh.rotation.y+=delta*Math.PI/1200;
      held.item.body.setRotation(held.item.mesh.quaternion,true);
      return true;
    },
    onItemUp:release,
  });
  function physics() {
    for (const item of items.values()) {
      item.body.resetForces(true);
      item.body.resetTorques(true);
    }
    for (const g of germs) {
      if (!g.body.isDynamic() || !g.body.isEnabled()) continue;
      g.body.resetForces(true);
      g.body.resetTorques(true);
      g.age += step;
      if (g.age > .75) { g.mesh.visible = false; g.body.setEnabled(false); }
    }
    held?.item.body.setNextKinematicTranslation(target);
    world.step();
    for (const id of pending) {
      const item = items.get(id);
      world.contactPair(item.body.collider(0),item.pad.floor,manifold => {
        if (manifold.numSolverContacts() === 0 || !pending.delete(id)) return;
        state=setTrial(quest,state,id,item.pad.id,item.spot);
      });
      if (!pending.has(id)) {
        move(item,landing(item.pad,item.spot),fixed);
        publish(state.placed.includes(id)?healthNotes[id]+' '+healthCue(quest,state):healthCue(quest,state));
      } else if ((item.fallTime+=step)>1.5) {
        pending.delete(id);
        item.mesh.rotation.y=0;
        move(item,item.home,fixed);
        publish('받침에서 벗어났어요. 가운데에 놓아 보세요.');
      }
    }
  }
  function animate(now) {
    const dt=Math.min(.10,(now-(previous ?? now))/1000);
    const running=!!(held||pending.size||germs.some(g=>g.mesh.visible&&g.body.isDynamic()));
    if(waterTime>0)wetClock+=dt;
    if(control!=='tap')waterTime=Math.max(0,waterTime-dt);
    turning=Math.max(0,turning-dt);
    previous=now;
    if(running){
      elapsed+=dt;
      while(elapsed>=step){physics();elapsed-=step;}
      for(const item of items.values())item.mesh.position.copy(item===held?.item?target:item.body.translation());
      for(const g of germs)if(g.mesh.visible)g.mesh.position.copy(g.body.translation());
    }
    if (germs.length) {
      node('Stream').visible=false;
      const seconds=wetClock;
      faucet(waterTime>0?nozzle:null,.229,seconds,.019);
      const drops=node('Spray');
      drops.visible=waterTime>0;
      if(drops.visible) drops.children.forEach((d,i)=>{
        const t=(seconds*4.9+i*.618)%1;
        const reach=.125*t,flight=.217*t;
        d.position.set(reach*Math.sin(i*4),.23+.54*flight-4.905*flight*flight,-.049+reach*Math.cos(i*4));
        d.scale.set(.005,.005+.005*t,.005);
      });
      node('WaterLever').rotation.y=waterTime>0 ? -.88 : 0;
      const foam=node('Lather');
      foam.visible=state.seconds>0&&!state.rinsed&&turning<=0;
      foam.rotation.y=state.back?Math.PI:0;
      foam.scale.x=foam.scale.z=.6+.4*state.seconds/30;
    }
    if (held) {
      const p = held.item.mesh.position;
      bench.showHand({x:p.x+.075,y:p.y+.15,z:p.z+.06,pose:'grab',
        ...(held.id==='Soap' ? {handScale:.37,pitch:-.5} : {})});
    }
    for(const tag of captions)tag.visible=!inspecting&&tag.parent!==held?.item.mesh;
    if(now<settleUntil||quest==='routes')showUse(state,dt);
    station.render(meter(),running||!!control||waterTime>0||turning>0,
      now<settleUntil||quest==='routes'?Math.floor(now*(canvas.clientWidth<560?.023:.030)):0,95);
    frame = requestAnimationFrame(animate);
  }
  let inspecting=false;
  const controls=station.controls(unbind);
  function resetCamera(){inspecting=false;controls.resetCamera();}
  restore();
  publish();
  frame = requestAnimationFrame(animate);
  return {
    closeView(){inspecting=true;controls.closeView();},resetCamera,flip,
    overhead() { resetCamera();bench.cameraRig.setView({azimuth:0,polar:.28,distanceRatio:.73,targetWorld:{x:0,y:.12,z:0}}); },
    eyeLevel() { resetCamera();bench.cameraRig.setView({azimuth:.10,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.30,z:0}}); },
    resetApparatus() {
      resetCamera();
      state = initialRecord(quest);
      restore();
      publish(lesson.guide);
    },
    dispose() { cancelAnimationFrame(frame); unbind(); station.dispose();world.free(); bench.dispose([model]); },
  };
}

export const mountHealthInfection3D = (canvas,options={}) => mount(canvas,'infection',options);
export const mountHealthCommunity3D = (canvas,options={}) => mount(canvas,'community-impact',options);
export const mountHealthRoutes3D = (canvas,options={}) => mount(canvas,'routes',options);
export const mountHealthHabits3D = (canvas,options={}) => mount(canvas,'habits',options);
