import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { initialRecord, lessons, placeTool, readings, residue, rub } from '../physics/healthUnit3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const step = 1 / 120;
const zero = { x: 0, y: 0, z: 0 };
const clamp = THREE.MathUtils.clamp;

async function mount(canvas, quest, options) {
  await initializePhysics();
  const model = (await new GLTFLoader().loadAsync('/models/g3-health-' + quest + '.glb')).scene;
  const bench = await createMatterWorkshop(canvas,
    new THREE.Box3(new THREE.Vector3(-1.55, 0, -1.42), new THREE.Vector3(1.55, 1.35, .88)),
    { direction: new THREE.Vector3(.5, 5.9, 7.2), minZoom: .35, maxPolar: 1.565 });
  bench.scene.add(model);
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
  if (quest === 'habits') {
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
  let held, lastRub, strokeDistance = 0, releasedGerms = 0, frame, previous, elapsed = 0;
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
    item.body.setTranslation(p,true);
    item.body.setLinvel(zero,true);
    if (item.body.isKinematic()) item.body.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
  }
  const fixed = RAPIER.RigidBodyType.Fixed, dynamic = RAPIER.RigidBodyType.Dynamic;
  function landing(item, lift) {
    return { x:item.site.p.x, y:item.site.p.y+.03+lift, z:item.site.p.z };
  }
  function germCount() {
    return Math.round(germs.length*(1-residue(state.seconds,state.strokes)));
  }
  function restore() {
    pending.clear();
    held = null;
    bench.showHand(null);
    for (const [id,item] of items) {
      const installed = state.placed.includes(id);
      const soap = quest === 'habits' && id === 'Soap';
      move(item,installed && !soap ? landing(item,0) : item.home,installed ? fixed : dynamic);
    }
    releasedGerms = germCount();
    germs.forEach((g,i) => {
      move(g,g.home,fixed);
      g.mesh.visible = i >= releasedGerms;
      g.body.setEnabled(g.mesh.visible);
      g.age = 0;
    });
  }
  function wash(distance, time) {
    if (state.placed.includes('Soap')) return;
    strokeDistance += distance;
    const strokes = Math.floor(strokeDistance/.16);
    strokeDistance -= strokes*.16;
    const before = state;
    state = rub(state,time,strokes);
    while (releasedGerms < germCount()) {
      const g = germs[releasedGerms++];
      g.body.setBodyType(dynamic,true);
      g.body.setLinvel({x:(g.home.x-items.get('Soap').site.p.x)*1.1,y:-.08,z:.32},true);
    }
    if (Math.floor(before.seconds) !== Math.floor(state.seconds) || state.placed.includes('Soap')) {
      publish(state.placed.includes('Soap') ? '손 씻기 성공! 물로 헹군 손은 깨끗한 수건으로 말려요.' : undefined);
    }
  }
  function release() {
    if (!held) return;
    const {id,item} = held;
    held = null;
    bench.showHand(null);
    if (quest === 'habits' && id === 'Soap') {
      move(item,item.home,state.placed.includes(id) ? fixed : dynamic);
      publish(state.placed.includes(id) ? '손 씻기를 실천표에 적었어요.' : '다시 비누를 잡으면 이어서 씻을 수 있어요.');
      return;
    }
    if (Math.abs(target.x-item.site.p.x) <= .30 && Math.abs(target.z-item.site.p.z) <= .27) {
      move(item,landing(item,.28),dynamic);
      pending.add(id);
    } else {
      move(item,item.home,dynamic);
      options.onHint?.('도구가 누구를 어떻게 돕는지 생각하고 다시 놓아 보세요.');
    }
  }
  // The shared controller forwards background drag, secondary drag and wheel to the camera rig.
  const unbind = bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id => bench.setHighlights(highlights,id),
    onItemDown(hit,ray) {
      const id = hit.part, item = items.get(id);
      if (pending.has(id) || state.placed.includes(id)) return;
      held = { id,item };
      const soap = quest === 'habits' && id === 'Soap';
      plane.constant = -(soap ? .325 : .105);
      target.copy(item.mesh.position);
      if (ray.ray.intersectPlane(plane,hitPoint)) offset.copy(target).sub(hitPoint);
      else offset.set(0,0,0);
      target.y = soap ? .334 : .40;
      lastRub = null;
      strokeDistance = 0;
      move(item,target,RAPIER.RigidBodyType.KinematicPositionBased);
      options.onHint?.(soap ? '손바닥과 손가락 사이를 앞뒤로 문질러요.' : lesson.items[id][0]+'을 놓을 곳을 찾아보세요.');
    },
    onItemMove(ray,event) {
      if (!held || !ray.ray.intersectPlane(plane,hitPoint)) return;
      const { id,item } = held;
      const x = clamp(hitPoint.x+offset.x,-1.33,1.33), z = clamp(hitPoint.z+offset.z,-.55,.60);
      if (quest === 'habits' && id === 'Soap') {
        const nearHand = Math.abs(x-item.site.p.x)<.21 && Math.abs(z-item.site.p.z)<.18;
        const distance = Math.hypot(x-target.x,z-target.z);
        if (nearHand && lastRub !== null && distance > .0001) {
          wash(distance,Math.min(.12,(event.timeStamp-lastRub)/1000,distance*12));
        }
        lastRub = nearHand ? event.timeStamp : null;
      }
      target.x = x;
      target.z = z;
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
        state = placeTool(quest,state,id,item.site.id);
      });
      if (!pending.has(id)) {
        move(item,landing(item,0),fixed);
        publish(lesson.items[id][0]+' → '+item.site.label+'에 놓았어요.');
      }
    }
  }
  function animate(now) {
    elapsed += Math.min(.10,(now-(previous ?? now))/1000);
    previous = now;
    while (elapsed >= step) { physics(); elapsed -= step; }
    for (const item of items.values()) item.mesh.position.copy(item.body.translation());
    for (const g of germs) if (g.mesh.visible) g.mesh.position.copy(g.body.translation());
    if (germs.length) node('Stream').scale.x = .020+.003*Math.sin(now*.016);
    if (held) {
      const p = held.item.mesh.position;
      bench.showHand({x:p.x+.05,y:p.y+.15,z:p.z+.06,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);
    frame = requestAnimationFrame(animate);
  }
  restore();
  publish();
  frame = requestAnimationFrame(animate);
  return {
    vaccinate() {
      if (quest !== 'infection') return;
      state = initialRecord(quest,{...state,vaccinated:true});
      publish('예방접종은 몸이 특정 병원체에 맞설 준비를 하도록 도와줘요.');
    },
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
