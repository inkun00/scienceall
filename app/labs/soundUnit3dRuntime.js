import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { fitsSlot, initialRecord, lengths, media, noiseReading, observationLabel, observations,
  observe, panels, pluck, rice, rulerFrequency, slot } from '../physics/soundUnit3d.js';

const step = 1/120;
const clamp = THREE.MathUtils.clamp;
const zero = { x:0, y:0, z:0 };
const names = { vibrate:'악기 떨림 관찰대', volume:'소리 크기 비교대', pitch:'소리 높낮이 비교대',
  medium:'소리가 지나가는 길', noise:'옆방의 소리 측정기' };

function createAudio() {
  let ctx, drone, level;
  function unlock() {
    try {
      const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Audio) return;
      ctx ??= new Audio();
      if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
    } catch {}
  }
  function tone(hz, gain, type = 'sine', duration = .95) {
    if (!ctx) return;
    try {
      const voice = ctx.createOscillator(), envelope = ctx.createGain();
      const t = ctx.currentTime;
      voice.type = type;
      voice.frequency.value = hz;
      envelope.gain.setValueAtTime(.0001,t);
      envelope.gain.linearRampToValueAtTime(gain,t+.009);
      envelope.gain.exponentialRampToValueAtTime(.0001,t+duration);
      voice.connect(envelope).connect(ctx.destination);
      voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
      voice.start(t);
      voice.stop(t+duration);
    } catch {}
  }
  function noise(gain) {
    if (!ctx) return;
    try {
      if (!drone) {
        drone = ctx.createOscillator();
        level = ctx.createGain();
        level.gain.value = 0;
        drone.type = 'triangle';
        drone.frequency.value = 165;
        drone.connect(level).connect(ctx.destination);
        drone.start();
      }
      level.gain.setTargetAtTime(.13*gain,ctx.currentTime,.035);
    } catch {}
  }
  return { unlock, tone, noise, dispose() { try { ctx?.close().catch(()=>{}); } catch {} } };
}

async function mount(canvas, quest, options) {
  await initializePhysics();
  const model = (await new GLTFLoader().loadAsync('/models/g3-sound-'+quest+'.glb')).scene;
  const bench = await createMatterWorkshop(canvas,
    new THREE.Box3(new THREE.Vector3(-1.55,0,-1.45),new THREE.Vector3(1.55,1.4,.84)),
    { direction:new THREE.Vector3(1.2,5.7,7.2), maxPolar:1.565, minZoom:.35 });
  bench.scene.add(model);
  model.updateMatrixWorld(true);
  const parts = new Map();
  model.traverse(n=>parts.set(n.name,n));
  const node = id=>parts.get(id);
  const board = bench.createWallBoard(0,1.07,-1.43,2.58,.63);
  const audio = createAudio();
  const world = new RAPIER.World({ x:0,y:-9.81,z:0 });
  world.timestep = step;
  const targets = [], highlights = {}, bodies = new Map(), grains = [];
  const strikingSurfaces = new Map();
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0));
  const target = new THREE.Vector3(), offset = new THREE.Vector3(), pointer = new THREE.Vector3();
  let state = initialRecord(quest,options.initialValue);
  let held = null, pressure = 0, downY = 0, strike = null, pulse = null, age = 0;
  let frame, previous, accumulator = 0, listening = false, lastLine = '';
  function publish() {
    const lines = [lastLine || '도구를 잡고 소리를 내 보세요.', '관찰한 것 '+state.seen.length+' / '+observations[quest].length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,names[quest],lines));
    options.onChange?.({...state,seen:[...state.seen]});
  }
  function record(key) {
    state = observe(quest,state,key);
    lastLine = observationLabel(quest,key);
    options.onHint?.(lastLine);
    publish();
  }
  function plaque(label,x,y,z,w=.53) { bench.createPlaque(label,'#205661',x,y,z,w,.12,-.40); }
  function pick(id) { bench.preparePart(node(id),id,targets,highlights); }
  function bodyFor(id,collider,dynamic) {
    const mesh = node(id), home = mesh.position.clone();
    const desc = dynamic ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.kinematicPositionBased();
    const body = world.createRigidBody(desc.setTranslation(home.x,home.y,home.z).lockRotations().setCcdEnabled(dynamic));
    world.createCollider(collider,body);
    const item = {id,mesh,body,home};
    bodies.set(id,item);
    return item;
  }
  function place(item,point) {
    item.body.setTranslation(point,true);
    item.body.setLinvel(zero,true);
    if (item.body.isKinematic()) item.body.setNextKinematicTranslation(point);
    item.mesh.position.copy(point);
  }
  function installedY() { return slot.top+slot.panelHalfHeight; }
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.47,.025,.74).setTranslation(0,.035,0));
  if (quest==='vibrate') {
    // The head strikes the instruments. Rice receives its launch from the vibrating skin.
    function surface(id,shape) {
      const p=node(id).position;
      const collider=world.createCollider(shape.setTranslation(p.x,p.y,p.z).setCollisionGroups(0x00020005));
      strikingSurfaces.set(collider.handle,id);
    }
    surface('Skin',RAPIER.ColliderDesc.cylinder(.012,.34).setRestitution(rice.restitution));
    for (let i=0;i<3;i++) {
      surface('Bar'+i,RAPIER.ColliderDesc.cuboid(.08,.025,(.35+i*.13)/2));
      surface('String'+i,RAPIER.ColliderDesc.cuboid(.34,.014,.015));
    }
    for (let i=0;i<12;i++) grains.push(bodyFor('Rice'+i,RAPIER.ColliderDesc.ball(rice.radius)
      .setCollisionGroups(0x00010002).setRestitution(rice.restitution),true));
    bodyFor('Mallet',RAPIER.ColliderDesc.ball(.085).setCollisionGroups(0x00040002),false);
    pick('Mallet');
    for (const [name,x] of [['북',-.91],['철금',0],['고무줄 상자',.94]]) plaque(name,x,.12,.19);
  }
  const sections = [];
  if (node('Ruler')) {
    for (let i=0;i<12;i++) sections.push(node('Section'+i));
    for (const section of sections.slice(-4)) {
      bench.preparePart(section,'Tip',targets,highlights);
    }
    plaque('자 끝을 누르세요',-.63,.22,.35,.69);
    if (quest==='pitch') for (let i=0;i<3;i++) pick('Bar'+i);
  }
  if (quest==='medium') {
    bodyFor('Probe',RAPIER.ColliderDesc.ball(.06).setSensor(true),false);
    pick('Probe');
    for (const [k,m] of Object.entries(media)) plaque(m.name,node('Site'+k).position.x,.12,.39);
  }
  if (quest==='noise') {
    world.createCollider(RAPIER.ColliderDesc.cuboid(.105,.0225,.28).setTranslation(slot.x,slot.top-.0225,slot.z));
    for (const [key,panel] of Object.entries(panels)) {
      const id = 'Panel'+key;
      const item = bodyFor(id,RAPIER.ColliderDesc.cuboid(.042,slot.panelHalfHeight,.225),true);
      pick(id);
      bench.addGrabHitbox(item.mesh,.14,.56,.46,id,targets);
      plaque(panel.name,item.home.x,.12,.685);
      if (key===state.panel) place(item,{x:slot.x,y:installedY(),z:slot.z});
    }
    plaque('판 끼우는 곳',0,.16,.025,.62);
  }
  function setListening(on) {
    listening = on;
    if (on) audio.unlock();
    audio.noise(on ? noiseReading(state.panel ?? 'Empty').gain : 0);
  }
  function startPulse(id,force,hz,type) {
    pulse = {id, force, hz};
    age = 0;
    audio.tone(hz,pluck(force).gain,type);
  }
  function instrument(id) {
    const drum = id==='Skin', string = id.startsWith('String');
    startPulse(id,.78,drum ? 107 : string ? 196 : rulerFrequency(lengths[Number(id.slice(3))]),string ? 'triangle' : 'sine');
    if (drum) grains.forEach(({body},i)=>body.setLinvel({x:0,y:pluck(.63+i*.025).jumpSpeed,z:0},true));
    if (quest==='vibrate') record(drum ? 'Drum' : string ? 'String' : 'Metal');
  }
  function nearest(ids,point,radius) {
    let best = null, gap = radius;
    for (const id of ids) {
      const p = node(id).position, d = Math.hypot(point.x-p.x,point.z-p.z);
      if (d<gap) { best=id; gap=d; }
    }
    return best;
  }
  const instruments = ['Skin','Bar0','Bar1','Bar2','String0','String1','String2'];
  function release() {
    if (!held) return;
    const id = held;
    held = null;
    bench.showHand(null);
    if (id==='Tip') {
      const force = quest==='pitch' ? .70 : pressure;
      startPulse('Ruler',force,rulerFrequency(quest==='pitch' ? state.length : 12),'triangle');
      record(quest==='pitch' ? String(state.length) : force>=.58 ? 'strong' : 'weak');
      pressure=0;
      return;
    }
    if (id.startsWith('Bar')) { instrument(id); return; }
    const item = bodies.get(id);
    if (id==='Mallet') {
      item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      item.body.enableCcd(true);
      place(item,target);
      item.body.setLinvel({x:0,y:-1.1,z:0},true);
      strike = {hit:false,time:0};
    } else if (id==='Probe') {
      const hit = nearest(Object.keys(media).map(k=>'Site'+k),target,.32);
      if (!hit) { place(item,item.home); return; }
      const key = hit.slice(4), p = node(hit).position;
      place(item,{x:p.x,y:p.y+(key==='Wood' ? .024 : -.05),z:p.z});
      const m = media[key];
      audio.tone(330,.21*Math.sqrt(m.intensity),'sine');
      record(key);
    } else {
      const key = id.slice(5), fits = fitsSlot(target);
      if (fits) {
        if (state.panel && state.panel!==key) {
          const old = bodies.get('Panel'+state.panel);
          place(old,old.home);
        }
        place(item,{x:slot.x,y:installedY()+.035,z:slot.z});
        record(key);
      } else place(item,item.home);
      item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      setListening(listening);
    }
  }
  const unbind = bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(hit,ray,e) {
      audio.unlock();
      held = hit.part;
      downY = e.clientY;
      pressure = quest==='pitch' ? .70 : .26;
      target.copy(hit.point);
      if (held==='Tip' || held.startsWith('Bar')) return;
      const item = bodies.get(held);
      strike = null;
      item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      plane.constant = -hit.point.y;
      offset.copy(item.mesh.position).sub(hit.point);
      target.copy(item.mesh.position);
      target.y = held==='Mallet' ? .80 : held==='Probe' ? .54 : .72;
      if (quest==='noise') {
        if (state.panel===held.slice(5)) { state={...state,panel:null}; lastLine='판을 꺼냈어요'; publish(); }
        setListening(true);
      }
    },
    onItemMove(ray,e) {
      if (held==='Tip') {
        if (quest==='volume') pressure=clamp(.26+(e.clientY-downY)/Math.max(36,canvas.clientHeight*.17),.17,1);
      } else if (held && bodies.has(held) && ray.ray.intersectPlane(plane,pointer)) {
        target.x=clamp(pointer.x+offset.x,-1.35,1.35);
        target.z=clamp(pointer.z+offset.z,-.64,.67);
      }
    },
    onItemUp:release,
  });
  function physics() {
    for (const {body} of bodies.values()) {
      body.resetForces(true);
      body.resetTorques(true);
    }
    bodies.get(held)?.body.setNextKinematicTranslation(target);
    world.step();
    if (strike) {
      strike.time+=step;
      const mallet=bodies.get('Mallet');
      world.contactPairsWith(mallet.body.collider(0),other=>{
        const id=strikingSurfaces.get(other.handle);
        if (id && !strike.hit) { strike.hit=true; instrument(id); }
      });
      if (strike.time>.65) {
        if (!strike.hit) options.onHint?.('북채의 빨간 머리를 악기 바로 위에 놓아 보세요.');
        mallet.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
        place(mallet,mallet.home);
        strike=null;
      }
    }
  }
  // Slow the visible cycles so children can follow them. The audio uses the actual model frequency.
  function visuals() {
    const envelope = pulse ? Math.exp(-3*age)*pulse.force : 0;
    const oscillation = pulse ? -envelope*Math.cos(2*Math.PI*(3+pulse.hz/100)*age) : 0;
    if (sections.length) {
      const length = quest==='pitch' ? state.length/12 : 1;
      node('Ruler').scale.x=length;
      const bend = held==='Tip' ? -pluck(pressure).amplitude : pulse?.id==='Ruler' ? .15*oscillation : 0;
      for (let i=0;i<sections.length;i++) {
        const u=(i+.5)/sections.length;
        sections[i].position.y=bend*u*u;
        sections[i].rotation.z=Math.atan(2*bend*u);
      }
    }
    if (quest==='volume') {
      for (let i=0;i<8;i++) node('Lamp'+i).visible=i<Math.ceil(envelope*8);
      for (let i=0;i<3;i++) {
        const ring=node('Wave'+i), phase=(age*1.3+i/3)%1;
        ring.visible=envelope>.025;
        const radius=.12+.54*(pulse?.force ?? 0)*phase;
        ring.scale.set(radius,.05,radius);
      }
    }
    if (quest==='vibrate' || quest==='pitch') {
      for (const id of instruments) {
        const mesh=node(id);
        if (!mesh) continue;
        const y=id==='Skin' ? .44 : id.startsWith('Bar') ? .25 : .345;
        mesh.position.y=y+(pulse?.id===id ? .033*oscillation : 0);
      }
    }
    if (quest==='noise') {
      const meter=node('Meter');
      meter.scale.y=.49*Math.sqrt(noiseReading(state.panel ?? 'Empty').intensity);
      meter.position.y=.105+meter.scale.y/2;
    }
    if (held) {
      const p = held==='Tip' ? sections.at(-1).getWorldPosition(pointer) : bodies.get(held)?.mesh.position ?? target;
      bench.showHand({x:p.x+.05,y:p.y+.12,z:p.z+.07,pose:'grab'});
    }
  }
  function animate(now) {
    const dt = Math.min(.1,(now-(previous ?? now))/1000);
    previous=now;
    age+=dt;
    accumulator+=dt;
    while (accumulator>=step) { physics(); accumulator-=step; }
    for (const {mesh,body} of bodies.values()) mesh.position.copy(body.translation());
    visuals();
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  publish();
  frame=requestAnimationFrame(animate);
  return {
    setLength(cm) { if (!held && lengths.includes(cm)) { state={...state,length:cm}; pulse=null; publish(); } },
    setListening,
    eyeLevel() { bench.cameraRig.setView({azimuth:.10,polar:1.52,distanceRatio:.78,targetWorld:{x:0,y:.40,z:0}}); },
    resetCamera:bench.cameraRig.reset,
    resetApparatus() {
      held=null; strike=null; pulse=null; lastLine='';
      state=initialRecord(quest);
      if (quest==='noise') setListening(false);
      for (const item of bodies.values()) {
        if (item.id==='Mallet') item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
        if (item.id.startsWith('Panel')) item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
        place(item,item.home);
      }
      bench.showHand(null);
      options.onHint?.('처음 자리에서 다시 실험해 보세요.');
      publish();
    },
    dispose() {
      cancelAnimationFrame(frame);
      unbind(); audio.dispose(); world.free(); bench.dispose([model]);
    },
  };
}

export const mountSoundVibrate3D = (canvas,options={})=>mount(canvas,'vibrate',options);
export const mountSoundVolume3D = (canvas,options={})=>mount(canvas,'volume',options);
export const mountSoundPitch3D = (canvas,options={})=>mount(canvas,'pitch',options);
export const mountSoundMedium3D = (canvas,options={})=>mount(canvas,'medium',options);
export const mountSoundNoise3D = (canvas,options={})=>mount(canvas,'noise',options);
