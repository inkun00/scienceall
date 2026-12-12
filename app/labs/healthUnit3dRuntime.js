import { waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { finishHealthKit } from './healthModelDetails.js';
import { cleanEnough, scrubMarks, turnWater, fitsStation, pickUp, initialRecord, lessons, placeTool, readings, residue, rub } from '../physics/healthUnit3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const step = 1 / 120;
const zero = { x: 0, y: 0, z: 0 };
const clamp = THREE.MathUtils.clamp;

async function mount(canvas, quest, options) {
  await initializePhysics();
  const model = (await new GLTFLoader().loadAsync('/models/g3-health-' + quest + '.glb')).scene;
  const bench = await createMatterWorkshop(canvas,
    new THREE.Box3(new THREE.Vector3(-1.55, 0, -1.42), new THREE.Vector3(1.55, 1.35, .88)),
    { direction: new THREE.Vector3(.12, 6.7, 7.2), padding:.93, minZoom: .35, maxPolar: 1.565 });
  bench.scene.add(model);
  const showUse=finishHealthKit(model,quest,bench);
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = step;
  const box = (x,y,z) => RAPIER.ColliderDesc.cuboid(x,y,z);
  world.createCollider(box(1.49,.026,.75).setTranslation(0,.046,0));
  const node = name => model.getObjectByName(name);
  const lesson = lessons[quest];
  const board = bench.createWallBoard(0,1.05,-1.40,2.50,.62);
  const targets = [], highlights = {}, items = new Map(), germs = [];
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
    item.site = sites.find(site => site.id === siteId);
    items.set(id,item);
    bench.preparePart(item.mesh,id,targets,highlights);
    bench.addGrabHitbox(item.mesh,.27,.22,.20,id,targets);
    const sign = quest === 'community-impact';
    const plaque = bench.createPlaque(label,'#235963',0,sign ? .23 : .09,sign ? .02 : .123,
      sign ? .36 : .43,.105,sign ? 0 : -.48);
    item.mesh.add(plaque.mesh);
    plaque.mesh.userData.part = id;
    targets.push(plaque.mesh);
  }
  if (quest === 'infection') {
    const pass=bodyFor(node('VaccinePass'),box(.161,.024,.098));
    pass.site={p:node('Shield').position};
    items.set('VaccinePass',pass);
    bench.preparePart(pass.mesh,'VaccinePass',targets,highlights);
    const label=bench.createPlaque('접종 카드','#215d60',0,.04,.141,.39,.10,-.42);
    pass.mesh.add(label.mesh);
    label.mesh.userData.part='VaccinePass';
    targets.push(label.mesh);
  }
  let waterTime=0;
  const faucet=quest==='habits'?waterJet(node('Sink'),'Faucet'):null;
  const nozzle=new THREE.Vector3(0,.382,-.049);
  if (quest === 'habits') {
    bench.preparePart(node('WaterLever'),'tap',targets,highlights);
    bench.addGrabHitbox(node('WaterLever'),.25,.13,.15,'tap',targets);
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
  const markPositions=germs.map(g=>g.home);
  function seedMarks() {
    if (germs.length && !state.marks)
      state={...state,marks:Array(24).fill(state.rinsed?0:residue(state.seconds,state.strokes))};
  }
  let held, lastRub, strokeDistance = 0, frame, previous, elapsed = 0;
  const pending = new Set();
  function publish(hint) {
    if (hint) options.onHint?.(hint);
    const lines = readings(quest,state);
    board(lines.join('|'),(ctx,w,h) => drawBoard(ctx,w,h,lesson.title,lines));
    if (quest === 'infection') node('Shield').scale.setScalar(state.vaccinated ? 1.4 : .76);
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
  function landing(item, lift, spot) {
    return { x:item.site.p.x+(spot?.x??0), y:item.site.p.y+.03+lift, z:item.site.p.z+(spot?.z??0) };
  }
  function seated(id, item) {
    if (id==='VaccinePass') return state.vaccinated ? {x:.16,y:.103,z:-.23} : item.home;
    if(state.loose?.[id]) return {...state.loose[id],y:item.home.y};
    return state.placed.includes(id) && !(id==='Soap' && quest==='habits')
      ? landing(item,0,state.locations[id]) : item.home;
  }
  function restore() {
    seedMarks();
    strokeDistance=0;
    pending.clear();
    held = null;
    waterTime=0;
    bench.showHand(null);
    for (const [id,item] of items) {
      item.mesh.rotation.y=state.locations[id]?.angle??state.loose?.[id]?.angle??0;
      move(item,seated(id,item),fixed);
    }

    germs.forEach((g,i) => {
      move(g,g.home,fixed);
      g.originalSize ??=g.mesh.scale.clone();
      g.mesh.visible = !state.rinsed && state.marks[i]>.25;
      g.mesh.scale.copy(g.originalSize).multiplyScalar(Math.sqrt(state.marks[i]));
      g.body.setEnabled(g.mesh.visible);
      g.age = 0;
    });
  }
  function wash(distance,time,x,z) {
    if(!state.wetHands || state.rinsed || !(time>0)) return;
    const marks=scrubMarks(state.marks,markPositions,target,{x,z},held.item.mesh.rotation.y,time);
    if(marks.every((v,i)=>v===state.marks[i])) return;
    strokeDistance+=distance;
    const strokes=Math.floor(strokeDistance/.16);
    strokeDistance-=strokes*.16;
    const before=state;
    state=rub({...state,marks},time,strokes);
    germs.forEach((g,i)=>{
      if(!g.mesh.visible || g.body.isDynamic()) return;
      g.mesh.scale.copy(g.originalSize).multiplyScalar(Math.sqrt(marks[i]));
      if(marks[i]>.25) return;
      g.body.setBodyType(dynamic,true);
      g.body.setLinvel({x:(g.home.x-items.get('Soap').site.p.x)*1.1,y:-.08,z:.32},true);
    });
    if(Math.floor(before.seconds)!==Math.floor(state.seconds) || cleanEnough(before)!==cleanEnough(state))
      publish(state.seconds<30 ? undefined : cleanEnough(state) ?
        '비누를 내려놓고 파란 손잡이를 눌러 헹궈요.' : '아직 표시가 남아 있는 곳을 문질러요.');
  }
  function release(cancelled) {
    if (!held) return;
    const {id,item,angle,origin} = held;
    held = null;
    bench.showHand(null);
    if (cancelled) {
      item.mesh.rotation.y=angle;
      move(item,origin,fixed);
      if(id==='Soap' && quest==='habits') publish();
      return;
    }
    if (quest==='habits' && id==='Soap') {
      move(item,item.home,fixed);
      publish(!state.wetHands ? '파란 손잡이를 눌러 손을 먼저 적셔요.' :
        state.seconds>=30 && !cleanEnough(state) ? '밝은 표시가 남은 곳을 더 문지르세요.' :
        state.seconds>=30 ? '파란 손잡이를 눌러 거품을 헹궈요.' : '비누를 다시 잡고 이어서 문질러 보세요.');
      return;
    }
    const spot={ x:target.x-item.site.p.x,z:target.z-item.site.p.z,angle:item.mesh.rotation.y };
    if (id==='VaccinePass') {
      const near=Math.hypot(spot.x,spot.z)<.27;
      state=initialRecord(quest,{...state,vaccinated:near && state.placed.length===2});
      move(item,seated(id,item),fixed);
      publish(state.vaccinated ? '접종 후 모형이에요. 특정 감염병에 대한 방어를 준비하는 모습을 비교하세요.' :
        state.placed.length===2 ? '접종 전 모형으로 돌아왔어요.' : '모형 두 개를 먼저 분류하세요.');
      return;
    }
    state=pickUp(quest,state,id);
    if (fitsStation(spot.x,spot.z)) {
      item.spot=spot;
      item.fallTime=0;
      move(item,{x:target.x,y:Math.max(target.y,item.site.p.y+.033),z:target.z},dynamic);
      pending.add(id);
      publish();
    } else {
      const free = target.z>=.26 && [...items.values()].every(other=>other===item ||
        Math.hypot(other.mesh.position.x-target.x,other.mesh.position.z-target.z)>.33);
      const loose={...state.loose};
      if(free) loose[id]={x:target.x,z:target.z,angle:spot.angle};
      else {delete loose[id];item.mesh.rotation.y=0;}
      state=initialRecord(quest,{...state,loose});
      move(item,seated(id,item),fixed);
      publish('앞쪽에 내려놓았어요. 도구를 다시 집어 알맞은 자리에 놓으세요.');
    }
  }
  // The shared controller forwards background drag, secondary drag and wheel to the camera rig.
  const unbind = bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id => bench.setHighlights(highlights,id),
    onItemDown(hit,ray) {
      const id = hit.part, item = items.get(id);
      if (id==='tap') {
        waterTime=1.35;
        state=turnWater(state);
        publish(state.rinsed ? '헹구기 완료! 깨끗한 수건으로 말려요.' : '손을 적셨어요. 손 위에서 비누를 앞뒤로 움직여 보세요.');
        return;
      }
      if (pending.has(id) || (quest==='habits' && id==='Soap' && state.rinsed)) return;
      held = { id,item,angle:item.mesh.rotation.y,origin:item.mesh.position.clone() };
      const soap = quest === 'habits' && id === 'Soap';
      plane.constant = -item.mesh.position.y;
      target.copy(item.mesh.position);
      if (ray.ray.intersectPlane(plane,hitPoint)) offset.copy(target).sub(hitPoint);
      else offset.set(0,0,0);
      target.y = soap ? .334 : .40;
      lastRub = null;
      strokeDistance = 0;
      move(item,target,RAPIER.RigidBodyType.KinematicPositionBased);
      options.onHint?.(id==='VaccinePass' ? '접종 카드를 노란 방패에 대 보세요.' : soap ? '손바닥과 손가락 사이를 앞뒤로 문질러요.' : lesson.items[id][0]+'을 놓을 곳을 찾아보세요.');
    },
    onItemMove(ray,event) {
      if (!held || !ray.ray.intersectPlane(plane,hitPoint)) return;
      const { id,item } = held;
      const x = clamp(hitPoint.x+offset.x,-1.33,1.33), z = clamp(hitPoint.z+offset.z,-.55,.60);
      if (quest === 'habits' && id === 'Soap') {
        const nearHand = Math.abs(x-item.site.p.x)<.25 && Math.abs(z-item.site.p.z)<.20 && target.y>=.303 && target.y<=.36;
        const distance = Math.hypot(x-target.x,z-target.z);
        if (state.wetHands && nearHand && lastRub !== null && distance > .0001) {
          wash(distance,Math.min(.12,(event.timeStamp-lastRub)/1000,distance*12),x,z);
        }
        lastRub = nearHand ? event.timeStamp : null;
      }
      target.x = x;
      target.z = z;
    },
    onItemAdjust(dx,dy) {
      if(!held) return;
      target.y=clamp(target.y-dy*.003,held.id==='Soap' && quest==='habits'?.31:.12,.78);
      held.item.mesh.rotation.y+=dx*.012;
      held.item.body.setRotation(held.item.mesh.quaternion,true);
    },
    onItemWheel(delta,event) {
      if (!held) return false;
      if(event?.shiftKey) {this.onItemAdjust(0,delta*.2);return true;}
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
      world.contactPair(item.body.collider(0),item.site.floor,manifold => {
        if (manifold.numSolverContacts() === 0 || !pending.delete(id)) return;
        state = placeTool(quest,{...state,locations:{...state.locations,[id]:item.spot}},id,item.site.id);
      });
      if (!pending.has(id)) {
        move(item,landing(item,0,item.spot),fixed);
        publish(lesson.items[id][0]+' → '+item.site.label+'에 놓았어요.');
      } else if ((item.fallTime+=step)>1.5) {
        pending.delete(id);
        move(item,item.home,fixed);
        publish('받침에서 벗어났어요. 가운데에 놓아 보세요.');
      }
    }
  }
  function animate(now) {
    const dt=Math.min(.10,(now-(previous ?? now))/1000);
    waterTime=Math.max(0,waterTime-dt);
    elapsed += dt;
    previous = now;
    while (elapsed >= step) { physics(); elapsed -= step; }
    for (const item of items.values()) item.mesh.position.copy(item.body.translation());
    for (const g of germs) if (g.mesh.visible) g.mesh.position.copy(g.body.translation());
    if (germs.length) {
      node('Stream').visible=false;
      const seconds=1.35-waterTime;
      faucet(waterTime>0?nozzle:null,.229,seconds,.019);
      const drops=node('Spray');
      drops.visible=waterTime>0;
      if(drops.visible) drops.children.forEach((d,i)=>{
        const t=(seconds*4.9+i*.618)%1;
        const reach=.126*t;
        d.position.set(reach*Math.sin(i*4),.23+.094*t-.21*t*t,-.049+reach*Math.cos(i*4));
        d.scale.set(.005,.005+.005*t,.005);
      });
      node('WaterLever').rotation.y=waterTime>0 ? -.88 : 0;
      const foam=node('Lather');
      foam.visible=state.seconds>0 && !state.rinsed;
      foam.scale.x=foam.scale.z=.6+.4*state.seconds/30;
    }
    if (held) {
      const p = held.item.mesh.position;
      bench.showHand({x:p.x+.05,y:p.y+.15,z:p.z+.06,pose:'grab'});
    }
    showUse(state,dt);
    bench.renderer.render(bench.scene,bench.camera);
    frame = requestAnimationFrame(animate);
  }
  restore();
  publish();
  frame = requestAnimationFrame(animate);
  return {
    overhead() { bench.cameraRig.setView({azimuth:0,polar:.28,distanceRatio:.73,targetWorld:{x:0,y:.12,z:0}}); },
    eyeLevel() { bench.cameraRig.setView({azimuth:.10,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.30,z:0}}); },
    resetCamera:bench.cameraRig.reset,
    resetApparatus() {
      state = initialRecord(quest);
      restore();
      publish(lesson.guide);
    },
    dispose() { cancelAnimationFrame(frame); unbind(); world.free(); bench.dispose([model]); },
  };
}

export const mountHealthInfection3D = (canvas,options={}) => mount(canvas,'infection',options);
export const mountHealthCommunity3D = (canvas,options={}) => mount(canvas,'community-impact',options);
export const mountHealthRoutes3D = (canvas,options={}) => mount(canvas,'routes',options);
export const mountHealthHabits3D = (canvas,options={}) => mount(canvas,'habits',options);
