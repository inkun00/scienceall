import { wheelStroke, driveStroke, strokeBlocked, strokeContact, unobstructedFraction, startsInContact } from '../physics/toolStroke.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { benchStation } from './benchStation.js';
import { soundRecord, recordSound, sampleLabel, soundPrompt, tipSample, grainSpeed, drumMode, meterText, routePulse } from '../physics/soundEvidence.js';
import { finishWorkshop } from './soundWorkshopDetails.js';
import { validLength, tenth, modeShape, partials, struckSurface, impactStrength, reception, rulerPlacement, rulerX, fitsSlot, lengths, media, noiseReading, observations,
  panels, pluck, rice, rulerFrequency, slot } from '../physics/soundUnit3d.js';

const step = 1/120;
const clamp = THREE.MathUtils.clamp;
const zero = { x:0, y:0, z:0 };
const names = { vibrate:'악기 떨림 관찰대', volume:'소리 크기 비교대', pitch:'소리 높낮이 비교대',
  medium:'소리가 지나가는 길', noise:'옆방의 소리 측정기' };

function createAudio() {
  let ctx, drone, level;
  const voices=new Set();
  function damp() {
    for(const voice of voices) {
      try { voice.stop(); } catch {}
    }
    voices.clear();
  }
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
      voices.add(voice);
      voice.onended = () => { voices.delete(voice); voice.disconnect(); envelope.disconnect(); };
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
  return { unlock, tone, noise, damp, dispose() { try { ctx?.close().catch(()=>{}); } catch {} } };
}

async function mount(canvas, quest, options) {
  await initializePhysics();
  const model = (await new GLTFLoader().loadAsync('/models/g3-sound-'+quest+'.glb')).scene;
  const bench = await createMatterWorkshop(canvas,
    new THREE.Box3(new THREE.Vector3(-1.52,0,-1.10),new THREE.Vector3(1.52,1.14,.87)),
    { direction:new THREE.Vector3(.39,6,7.2), padding:1.024, maxPolar:1.565, minZoom:.116, station:true, boardY:1.40 });
  bench.scene.add(model);
  model.updateMatrixWorld(true);
  const parts = new Map();
  model.traverse(n=>parts.set(n.name,n));
  const node = id=>parts.get(id);
  const board = bench.createWallBoard(0,1.16,-1.35,2.36,.56);
  const { clamp:jaw, handle, sections=[], speakers=[], paths={}, flex, display }=finishWorkshop(bench,model,node,quest);
  bench.preparePart(model);
  const ruler=node('Ruler');
  let station,liveLine='';
  const live=text=>{
    if(liveLine===text)return;
    liveLine=text;
    options.onLiveReading?.(text);
  };
  const hint=text=>options.onHint?.(text);
  const marker=new THREE.Mesh(new THREE.RingGeometry(.088,.109,36),new THREE.MeshBasicMaterial({
    color:'#fbc34d',side:THREE.DoubleSide,depthTest:false,transparent:true
  }));
  marker.rotation.x=-Math.PI/2;
  marker.renderOrder=8;
  marker.visible=false;
  model.add(marker);
  const audio = createAudio();
  const world = new RAPIER.World({ x:0,y:-9.81,z:0 });
  world.timestep = step;
  const targets = [], highlights = {}, bodies = new Map(), grains = [];
  const strikingSurfaces = new Map();
  let swing=null;
  const obstacles=[];
  // Sweep the entire displacement, including a yaw change around an off-centre grip.
  // Only the head can ring an instrument. A wooden support is never a sound source.
  function moveMallet(body){
    const p=body.translation(),head=body.collider(0);
    const travel=pointer.copy(target).sub(p);
    const t=unobstructedFraction(head,travel,obstacles);
    if(t<1) {
      target.copy(travel).multiplyScalar(t).add(p);
      hint('받침이나 악기에 막혔어요. 북채를 올린 뒤 옮겨요.');
    }
    body.setNextKinematicTranslation(target);
  }
  function rotateHeld(angle) {
    yaw+=angle;
    target.sub(offset);
    offset.applyAxisAngle(new THREE.Vector3(0,1,0),angle);
    target.add(offset);
  }
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0));
  const target = new THREE.Vector3(), offset = new THREE.Vector3(), pointer = new THREE.Vector3();
  let state = soundRecord(quest,options.initialValue);
  let held = null, pressure = 0, downY = 0, strike = null, pulse = null, age = 0;
  let frame, previous, accumulator = 0, listening = false, lastLine = '';
  function publish() {
    station?.dirty();
    if(ruler) live(state.mount==='tray' ? (state.ready?'자 분리 · 관찰 기록 보존 · 제출 가능':'자 준비 중 · 받침에 먼저 끼우세요.') :
      state.length+' cm · '+(state.mount==='locked' ? '고정됨 · 오른쪽 끝을 튕겨 보세요.' : '나사가 풀려 있어요.'));
    if(quest==='noise') live((listening ? '듣는 중 · ' : '듣기 꺼짐 · ')+'스피커 '+state.sourceDb+' dB → 옆방 약 '+Math.round(reading().db)+' dB · 모형값');
    const lines = [lastLine || '도구를 잡고 소리를 내 보세요.', '관찰한 것 '+state.seen.length+' / '+observations[quest].length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,names[quest],lines));
    options.onChange?.({...state,seen:[...state.seen]});
  }
  function record(key, note=null) {
    state=recordSound(quest,state,key,note);
    lastLine=sampleLabel(quest,state,key);
    const compared=state.seen.length===observations[quest].length;
    hint(compared || ruler?soundPrompt(quest,state)||lastLine:lastLine);
    publish();
  }
  function plaque(label,x,y,z,w=.53) { bench.createPlaque(label,'#205661',x,y,z,w,.14,-.68,44); }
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
    // Match the solids under the playing surfaces in build_g3_sound_models.py.
    for(const shape of [
      RAPIER.ColliderDesc.cylinder(.185,.36).setTranslation(-.91,.25,-.16),
      RAPIER.ColliderDesc.cuboid(.35,.08,.215).setTranslation(0,.14,-.16),
      RAPIER.ColliderDesc.cuboid(.36,.12,.24).setTranslation(.94,.19,-.16),
    ]) obstacles.push(world.createCollider(shape.setCollisionGroups(0x00020004)));
    // The head strikes the instruments. Rice receives its launch from the vibrating skin.
    function surface(id,shape) {
      const p=node(id).position;
      const collider=world.createCollider(shape.setTranslation(p.x,p.y,p.z).setCollisionGroups(0x00020005));
      obstacles.push(collider);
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
    bench.addGrabHitbox(node('Mallet'),.24,.2,.2,'Mallet',targets);
    for(const id of strikingSurfaces.values()) {
      pick(id);
      if(id.startsWith('String')) bench.addGrabHitbox(node(id),1.95,4,7,id,targets);
    }
    for (const [name,x] of [['북',-.91],['철금',0],['고무줄 상자',.94]]) plaque(name,x,.116,.257);
  }
  let signal=null, sensor=null, repeating=null, nextPing=0, heldSince=0, previousTouch, dragStart, yaw=0, tilt=0, moved=false, direction=1, stringPull=0;
  const probeY={Wood:.394,Water:.317,Air:.30};
  function emitSignal(key) {
    signal=routePulse(key,state.probe);
    nextPing=signal.animationSeconds+.42;
    if(!signal.receive)audio.tone(330,.04,'sine',.3);
    hint(signal.receive?media[key].name+'에서 소리가 전해지고 있어요.':
      media[key].name+' 통로에 측정기를 놓으면 도착 시간을 잴 수 있어요.');
    live((repeating?'반복 · ':'')+media[key].name+' · 신호를 보냈어요.');
  }
  const tipIds=sections.slice(-4);
  function restRuler() {
    if(!ruler) return;
    ruler.rotation.set(0,0,0);
    if(state.mount==='tray') ruler.position.set(-.18,.078,.55);
    else ruler.position.set(rulerX(state.length),.5,.08);
    jaw.position.y=state.mount==='locked' ? .575 : .65;
    handle.rotation.y=state.mount==='locked' ? Math.PI/2 : 0;
  }
  if(ruler) {
    for(const section of sections) bench.preparePart(section,tipIds.includes(section) ? 'Tip' : 'Slide',targets,highlights);
    bench.preparePart(jaw,'Clamp',targets,highlights);
    restRuler();
    plaque('고정 나사',-.78,.26,.362,.59);
    if(quest==='pitch') for(let i=0;i<3;i++) pick('Bar'+i);
  }
  if(quest==='medium') {
    node('Probe').position.set(-.2,.092,.622);
    bodyFor('Probe',RAPIER.ColliderDesc.ball(.06).setSensor(true),false);
    pick('Probe');
    if(state.probe) {
      const {key,x,z,yaw:angle}=state.probe;
      sensor=key;
      place(bodies.get('Probe'),{x,y:probeY[key],z});
      node('Probe').rotation.y=angle;
    }
    bench.addGrabHitbox(node('Probe'),.21,.16,.2,'Probe',targets);
    Object.keys(media).forEach((key,i)=>{
      bench.preparePart(speakers[i],'Play'+key,targets,highlights);
      plaque(media[key].name,node('Site'+key).position.x,.12,.404);
    });
  }
  let groove, settling=null;
  if(quest==='noise') {
    groove=world.createCollider(RAPIER.ColliderDesc.cuboid(.105,.0225,.28).setTranslation(slot.x,slot.top-.0225,slot.z));
    bench.preparePart(speakers[0],'Source',targets,highlights);
    for(const [key,panel] of Object.entries(panels)) {
      const id='Panel'+key;
      const item=bodyFor(id,RAPIER.ColliderDesc.cuboid(.042,slot.panelHalfHeight,.225),true);
      pick(id);
      bench.addGrabHitbox(item.mesh,.14,.59,.46,id,targets);
      plaque(panel.name,item.home.x,.12,.695,.598);
      if(key===state.panel) place(item,{x:slot.x,y:installedY(),z:slot.z});
      else item.mesh.rotation.y=-.76;
    }
    plaque('홈',0,.13,.017,.26);
  }
  function reading() { return noiseReading(state.panel ?? 'Empty',state.sourceDb); }
  function refreshNoise() {
    audio.noise(listening ? reading().gain : 0);
    if(listening && state.panel) {
      record(state.panel);
      if(state.seen.length===4 && !state.ready) hint('스피커 음량이 달라요. 같은 음량에서 네 판을 다시 비교하세요.');
    }
    else {
      lastLine=listening ? '열린 홈 · '+state.sourceDb+' dB' : '듣기 멈춤 · 판을 끼우고 들어 보세요.';
      hint(!listening && state.ready?soundPrompt(quest,state):lastLine); publish();
    }
  }
  function setListening(on) {
    listening=on;
    if(on) audio.unlock();
    refreshNoise();
  }
  function setSource(db) {
    state={...state,sourceDb:clamp(Math.round(db),54,72)};
    refreshNoise();
  }
  function stopPulse() {
    audio.damp();
    pulse=null;
  }
  function startPulse(id,force,hz) {
    stopPulse();
    const modes=partials(id);
    pulse={id,force,hz,direction,duration:modes[0][2]}; age=0;
    for(const [ratio,level,duration] of modes) {
      if(hz*ratio<16000) audio.tone(hz*ratio,pluck(force).gain*level,'sine',duration);
    }
  }
  function instrument(id,force,hitRadius=0) {
    const drum=id==='Skin', string=id.startsWith('String');
    const hz=drum ? 107 : string ? 196*2**(+id.slice(-1)/6) : rulerFrequency(lengths[+id.slice(-1)]);
    const loudness=drum ? force*(.12+.88*drumMode(hitRadius)):force;
    if(!(loudness>0))return;
    startPulse(id,loudness,hz);
    if(drum) grains.forEach(({body})=>{
      const p=body.translation();
      if(p.y<rice.surface+.029){
        const radius=Math.hypot(p.x+.91,p.z+.16)/.34;
        body.setLinvel({x:0,y:grainSpeed(force,hitRadius,radius),z:0},true);
      }
    });
    if(quest==='vibrate')record(drum?'Drum':string?'String':'Metal',{strength:Math.max(1,Math.round(100*loudness)),hz});
    live(drum ? (hitRadius<.55?'북 가운데':'북 가장자리')+' · 기본 진동 '+Math.round(100*loudness)+' % · 쌀알을 비교하세요.' :
      (string ? '고무줄' : '철금')+'이 떨려요.');
  }
  function panelHome(item) {
    place(item,item.home);
    item.mesh.rotation.set(0,-.76,0);
    item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  }
  function alignRuler() {
    return rulerPlacement('pitch',target,yaw,tilt);
  }
  function possibleSite() {
    return Object.keys(media).find(key=>reception(key,target.x,target.z));
  }
  function release(cancelled) {
    if(!held) return;
    const id=held, item=bodies.get(id);
    if(item) item.mesh.rotation.z=0;
    held=null;
    bench.showHand(null);
    marker.visible=false;
    if(cancelled) {
      state=previousTouch.state;
      sensor=previousTouch.sensor;
      if(quest==='medium') live(sensor ? media[sensor].name+' 통로에 측정기를 댔어요.' : '측정기 분리됨');
      if(item) {
        place(item,previousTouch.point);
        item.mesh.rotation.y=previousTouch.yaw;
        if(id.startsWith('Panel')) item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      }
      restRuler();
      if(quest==='noise') { lastLine=previousTouch.line; audio.noise(listening ? reading().gain : 0); }
      publish(); hint('조작을 취소했어요. 다시 잡아 보세요.');
      return;
    }
    if(id==='Clamp') {
      if(state.mount==='tray') return hint('먼저 자를 나무 받침 위로 옮기세요.');
      if(moved && (state.mount==='locked' ? handle.rotation.y>.72 : handle.rotation.y<.85)) {
        restRuler();
        return hint(state.mount==='locked' ? '왼쪽으로 더 돌려 나사를 푸세요.' : '오른쪽으로 더 돌려 조이세요.');
      }
      state={...state,mount:state.mount==='locked' ? 'loose' : 'locked'};
      stopPulse(); restRuler(); publish();
      if(state.ready||state.mount==='locked'&&state.seen.length)return hint(soundPrompt(quest,state)||'고정했어요. 자의 오른쪽 끝을 튕기세요.');
      return hint(state.mount==='locked' ? '고정했어요. 자의 오른쪽 끝을 눌렀다가 놓으세요.' :
        '나사를 풀었어요. 자를 옮기거나 앞으로 빼세요.');
    }
    if(id==='Slide') {
      if(state.mount==='locked') return hint('노란 나사를 눌러 풀고 자를 옮기세요.');
      if(!moved) { restRuler(); return hint(state.mount==='tray' ? '앞줄 자를 받침 위로 끌어 놓으세요.' : '노란 나사를 눌러 조이세요.'); }
      const cm=alignRuler();
      state={...state,mount:cm ? 'loose' : 'tray',length:cm || state.length};
      restRuler(); publish();
      if(state.ready)return hint(soundPrompt(quest,state));
      return hint(cm ? cm+' cm가 나왔어요. 노란 나사를 눌러 조이세요.' : '자가 빠졌어요. 받침 위에 가로로 놓으세요.');
    }
    if(id==='Tip') {
      const note=tipSample(quest,state,pressure);
      if(!note) return hint('나사를 먼저 조이세요.');
      startPulse('Ruler',note.strength/100,note.hz);
      record(note.key,note);
      live(quest==='pitch' ? state.length+' cm · '+(state.length<12?'12 cm보다 높은 소리':state.length>12?'12 cm보다 낮은 소리':'비교할 소리') :
        '처음 켜진 불 '+Math.ceil(note.strength*.08)+'칸 / 8칸');
      return;
    }
    if(id.startsWith('Bar') || id==='Skin' || id.startsWith('String')) {
      if(quest==='pitch'||(id.startsWith('String') && stringPull>=.12))return instrument(id,pressure);
      if(pulse?.id===id && age<pulse.duration) {
        stopPulse(); live('떨림이 멎자 소리도 멎었어요.');
      } else if(id.startsWith('String'))hint('고무줄을 당겼다가 놓으세요.');
      else if(!moved){
        const p=previousTouch.point;
        instrument(id,.32,id==='Skin'?Math.hypot(p.x+.91,p.z+.16)/.34:0);
      }
      return;
    }
    if(id.startsWith('Play')) {
      const key=id.slice(4);
      if(repeating===key){
        signal=null;repeating=null;
        live('반복 재생을 멈췄어요.');hint(soundPrompt(quest,state)||liveLine);
      }else{
        repeating=performance.now()-heldSince>=470?key:null;
        emitSignal(key);
      }
      return;
    }
    if(id==='Source') {
      if(!moved) setListening(!listening);
      return;
    }
    if(id==='Mallet') {
      const head=item.body.collider(0);
      const resting=item.body.translation().y<=.147 ||
        obstacles.some(o=>head.contactCollider(o,.003)?.normal1.y<-.45);
      if(!swing && target.y<.59 && resting){
        item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
        place(item,item.home);
        item.mesh.rotation.y=0;
        swing=null;
        return;
      }
      if(swing) {
        strike={hit:false,time:0,dropY:Math.max(swing.start,item.body.translation().y)};
        swing=null;
        return;
      }
      item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      item.body.enableCcd(true);
      place(item,target);
      strike={hit:false,time:0,dropY:target.y};
    } else if(id==='Probe') {
      sensor=moved ? possibleSite():previousTouch.sensor;
      if(!moved){
        target.copy(previousTouch.point);item.mesh.rotation.y=previousTouch.yaw;
      }
      if(!sensor) {
        state={...state,probe:null};publish();
        place(item,item.home); item.mesh.rotation.y=0;
        live('측정기 분리됨');
        return hint('둥근 끝을 각 통로 가운데에 놓으세요.');
      }
      place(item,{x:target.x,y:probeY[sensor],z:target.z});
      state={...state,probe:{key:sensor,x:target.x,z:target.z,yaw:item.mesh.rotation.y}};publish();
      if(signal?.key===sensor){
        signal=routePulse(sensor,state.probe,signal.elapsed);
        if(signal?.receive){
          live('측정기로 소리가 오고 있어요.');
          return hint(media[sensor].name+'에서 소리가 전해지고 있어요.');
        }
        live('이 지점은 신호가 이미 지나갔어요.');
        return hint(repeating?'다음 소리를 기다리세요.':'다시 보내려면 뒤쪽 스피커를 누르세요.');
      }
      if(repeating===sensor){emitSignal(sensor);return;}
      live(media[sensor].name+' 통로에 측정기를 댔어요.');
      hint('측정기 뒤에 있는 스피커의 노란 단추를 누르세요.');
    } else if(id.startsWith('Panel')) {
      const key=id.slice(5);
      if(fitsSlot(target,yaw) && Math.abs(tilt)<.09) {
        if(state.panel && state.panel!==key) panelHome(bodies.get('Panel'+state.panel));
        item.mesh.rotation.y=0;
        place(item,{x:slot.x,y:installedY()+.035,z:slot.z});
        item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
        state={...state,panel:null};
        settling=item;
        audio.noise(listening ? reading().gain : 0);
        hint('판이 홈 바닥에 닿을 때까지 기다리세요.');
        publish();
        return;
      } else {
        panelHome(item);
        hint('판을 앞줄에 두었어요. 홈 방향에 맞춰 끼워 보세요.');
      }
      setListening(listening);
    }
  }
  function rulerReadout() {
    if(state.mount==='tray')return state.ready?'자 분리 · 기록 보존 · 제출 가능':'20 cm 눈금자 · 받침에 올려 보세요.';
    const at=state.length+' cm · '+(state.length<12?'12 cm보다 높은 소리':state.length>12?'12 cm보다 낮은 소리':'비교할 소리');
    return at+(state.mount!=='locked'?' · 나사 풀림':held==='Tip'?' · '+Math.round(pressure*100)+' %':
      pulse?.id==='Ruler'?' · 처음 '+Math.round(pulse.force*100)+' %':' · 고정');
  }
  const laneReading=k=>{
    const saved=state.samples[k];
    const sample=sensor===k?state.probe:saved;
    const label=media[k].name+' · '+media[k].speed.toLocaleString('ko-KR')+' m/s';
    if(!sample)return label+' · 측정 전';
    const info=reception(k,sample.x,sample.z);
    const hit=saved&&Math.hypot(sample.x-saved.x,sample.z-saved.z)<.0001;
    return label+' · '+Math.round(info.distance*100)+' cm'+(hit?' · '+(info.seconds*1000).toFixed(2)+' ms':' · 신호 대기');
  };
  const status=()=>{
    if(ruler)return rulerReadout();
    if(quest==='noise')return (listening?'재생 · ':'')+meterText(state);
    if(quest==='medium'){
      if(signal)return media[signal.key].name+' · '+(repeating?'반복 · ':'')+'신호 이동 중';
      if(repeating)return media[repeating].name+' · 반복 중 · 다시 누르면 멈춰요.';
      return sensor?laneReading(sensor):'스피커를 길게 누르면 반복해서 울려요.';
    }
    if(held==='Mallet')return '북채 머리 · 받침 위 '+Math.round((target.y-.06)*100)+' cm';
    if(held?.startsWith('String'))return '고무줄을 당긴 정도 '+Math.round(stringPull*100)+' %';
    return liveLine||lastLine||'북채를 놓거나 악기를 직접 두드려 보세요.';
  };
  const keyReadout=(...ids)=>()=>{
    const key=ids.find(id=>id===pulse?.id);
    if(key)return '떨리기 시작한 세기 '+Math.round(pulse.force*100)+' %';
    return '하나씩 튕겨 소리와 떨림을 비교하세요.';
  };
  const views=ruler?[
    ['고정 나사',[-.53,.573,.08],.326,1.07,.64,rulerReadout],
    ['자 끝',()=>sections.at(-1).getWorldPosition(new THREE.Vector3()),.32,.92,.18,rulerReadout],
    quest==='volume'?['진동 크기',[.908,.575,-.293],.531,.94,-.138,()=>pulse?'처음 '+Math.ceil(pulse.force*8)+'칸 / 8칸':rulerReadout()]
      :['철금',[.9,.24,-.35],.465,.65,.32,keyReadout('Bar0','Bar1','Bar2')],
  ]:quest==='vibrate'?[
    ['북과 쌀알',[-.91,.395,-.16],.475,.86,-.2,()=>pulse?.id==='Skin'?'떨림의 세기 '+Math.round(100*pulse.force)+' %':'가운데와 가장자리를 비교하세요.'],
    ['철금',[0,.21,-.16],.435,.74,.3,keyReadout('Bar0','Bar1','Bar2')],
    ['고무줄 상자',[.94,.24,-.16],.424,.86,.25,keyReadout('String0','String1','String2')],
  ]:quest==='medium'?Object.keys(media).map((k,i)=>[media[k].name+' 통로',[(i-1)*.9,.277,-.079],.634,.72,i===0?-.304:.27,()=>laneReading(k)]):[
    ['소음계',[.932,.373,-.338],.403,1.23,-.21,()=>meterText(state)],
    ['비교 홈',[0,.373,-.3],.525,.89,1.05,()=>meterText(state)],
    ['스피커',[-.88,.30,-.36],.378,.82,-.08,()=>state.sourceDb+' dB · '+(listening?'켜짐':'꺼짐')],
  ];
  station=benchStation(bench,canvas,views,[...bodies.values()].map(b=>b.body));
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    nearby:true,
    checkpoint:()=>station.checkpoint(()=>{
      const prior=structuredClone({state,sensor,signal,age,pulse,strike,pressure,direction,lastLine,liveLine,repeating,nextPing,listening});
      const angles=[...bodies.values()].map(({mesh})=>[mesh,mesh.rotation.clone()]);
      const pending=settling;
      return ()=>{
        ({state,sensor,signal,age,pulse,strike,pressure,direction,lastLine,repeating,nextPing,listening}=prior);
        settling=pending;
        swing=null;
        held=null;stringPull=0;marker.visible=false;
        for(const {body,mesh} of bodies.values())mesh.position.copy(body.translation());
        for(const [mesh,r] of angles)mesh.rotation.copy(r);
        restRuler();
        if(quest==='noise')audio.noise(listening?reading().gain:0);
        publish();live(prior.liveLine);
        hint('조작 전의 위치와 기록으로 돌아왔어요. '+soundPrompt(quest,state,listening));
      };
    }),
    onHandMode:options.onHandMode,
    onHover:id=>{bench.setHighlights(highlights,id);station?.dirty();},
    onItemDown(hit,ray,e) {
      audio.unlock();
      held=hit.part;
      heldSince=performance.now();
      downY=e.clientY;
      dragStart={x:e.clientX,y:downY};
      moved=false; stringPull=0; yaw=0; tilt=0; direction=1; pressure=quest==='pitch' ? .70 : .26;
      target.copy(hit.point);
      if(held==='Tip' && state.mount!=='locked') held='Slide';
      const item=bodies.get(held);
      previousTouch={state,sensor,line:lastLine,point:item?.mesh.position.clone()??hit.point.clone(),yaw:item?.mesh.rotation.y};
      if(held==='Tip') stopPulse();
      if(held==='Slide' && state.mount!=='locked') {
        plane.constant=-hit.point.y;
        offset.copy(ruler.position).sub(hit.point);
        target.copy(ruler.position);
        return;
      }
      if(!item) return;
      if(settling) {
        panelHome(settling);
        settling=null;
      }
      if(held==='Mallet') {
        swing=null;
        hint(e?.pointerType==='touch'
          ? '북채 머리를 악기 위로 끌어 놓아요. 두 번째 손가락을 위아래로 움직여 높이를 바꿔요.'
          : '휠 아래로 내리치고 위로 올려요. Alt와 휠로 높이를 조금씩 바꿔요.');
        strike=null;
        previousTouch.point=item.home;
      }
      if(held==='Probe') {
        sensor=null;
        if(signal?.receive)signal=routePulse(signal.key,null,signal.elapsed);
        live('측정기를 옮기는 중이에요.');
      }
      item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      item.mesh.rotation.y=0;
      plane.constant=-hit.point.y;
      offset.copy(item.mesh.position).sub(hit.point);
      target.copy(item.mesh.position);
      target.y=held==='Mallet' ? .88 : held==='Probe' ? .62 : .85;
      if(quest==='noise' && state.panel===held.slice(5)) {
        state={...state,panel:null}; lastLine='판을 꺼냈어요'; publish(); setListening(listening);
      }
    },
    onItemMove(ray,e) {
      if(!held) return;
      if(Math.hypot(e.clientX-dragStart.x,e.clientY-downY)>3) moved=true;
      const dy=e.clientY-downY;
      if(held==='Clamp' && state.mount!=='tray') {
        const start=state.mount==='locked' ? Math.PI/2 : 0;
        handle.rotation.y=clamp(start+(e.clientX-dragStart.x)*.042,0,Math.PI/2);
        jaw.position.y=.65-.075*handle.rotation.y/(Math.PI/2);
      } else if(held.startsWith('String')) {
        stringPull=clamp(Math.abs(dy)/Math.max(36,canvas.clientHeight*.13),0,1);
        direction=dy<0 ? -1 : 1;
        pressure=stringPull;
      } else if(held==='Tip') {
        direction=dy < -2 ? -1 : 1;
        if(Math.abs(dy)>3)pressure=clamp(.16+Math.abs(dy)/Math.max(36,canvas.clientHeight*.17),.17,1);
        else pressure=quest==='pitch'?.7:.26;
        live((direction<0 ? '위로 당긴 정도 ' : '아래로 누른 정도 ')+Math.round(pressure*100)+' % · 놓아서 소리를 들어 보세요.');
      } else if(held==='Source') {
        setSource(previousTouch.state.sourceDb-dy/5);
      } else if((bodies.has(held) || (held==='Slide' && state.mount!=='locked')) && ray.ray.intersectPlane(plane,pointer)) {
        target.x=clamp(pointer.x+offset.x,-1.35,1.35);
        target.z=clamp(pointer.z+offset.z,-.64,.67);
        // The groove lies below the centre of the tall panel. Also accept aiming directly at its floor.
        if(held.startsWith('Panel') && !fitsSlot(target,yaw)) {
          const floor=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-slot.top),pointer);
          if(floor && fitsSlot(floor,yaw)) { target.x=floor.x; target.z=floor.z; }
        }
      }
    },
    onItemAdjust(dx,dy) {
      if(!held || (!bodies.has(held) && !(held==='Slide' && state.mount!=='locked'))) return;
      moved=true;
      rotateHeld(dx*.016);
      if(held==='Mallet') {
        target.y=clamp(target.y-.005*dy,.60,1.13);
        live('북채 높이 '+Math.round((target.y-.06)*100)+' cm');
      } else if(held!=='Probe') tilt=clamp(tilt-.008*dy,-.6,.6);
    },
    onItemWheel(delta,event) {
      const rotating=event?.shiftKey;
      if(held==='Mallet' && !rotating && !event?.altKey) {
        const action=wheelStroke(event);
        if(action) {
          const {body}=bodies.get(held);
          if(swing?.direction===action.direction)return true;
          if(startsInContact(body.collider(0),obstacles,action.direction)){
            if(swing){
              swing=null;
              target.copy(body.translation());
              body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
              place(bodies.get(held),target);
            }
            hint(action.direction<0?'이미 악기에 닿아 있어요. 북채를 먼저 올려요.':'위가 막혀 있어요. 북채를 빼고 올려요.');
            return true;
          }
          swing={...action,start:body.translation().y};
          body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
          body.enableCcd(true);
          body.setLinvel(zero,true);
        }
      } else if(held==='Mallet' && !rotating) {
        target.y=clamp(target.y-.0015*delta,.60,1.13);
        live('북채 높이 '+Math.round((target.y-.06)*100)+' cm');
      }
      else if(bodies.has(held) || (held==='Slide' && state.mount!=='locked')) {
        if(rotating && (held==='Slide' || held.startsWith('Panel')))
          tilt=clamp(tilt-Math.sign(delta)*Math.PI/24,-.6,.6);
        else rotateHeld(Math.sign(delta)*Math.PI/12);
        moved=true;
      }
      else return false;
      return true;
    },
    onItemUp:release,
  });
  function physics() {
    if(swing) {
      const body=bodies.get('Mallet').body,p=body.translation();
      body.setLinvel({x:clamp((target.x-p.x)/step,-4,4),y:0,z:clamp((target.z-p.z)/step,-4,4)},true);
      driveStroke(body,swing,step,.145,1.14);
    } else if(held==='Mallet') moveMallet(bodies.get(held).body);
    else bodies.get(held)?.body.setNextKinematicTranslation(target);
    for(const {body} of bodies.values()) {
      body.resetForces(true);
      body.resetTorques(true);
    }
    world.step();
    if(swing){
      const item=bodies.get('Mallet'), body=item.body, p=body.translation();
      const head=body.collider(0);
      target.y=p.y;
      let hit=false;
      if((p.y-swing.start)*swing.direction>.005) {
        for(const [handle,id] of strikingSurfaces){
          if(id==='Skin' && (swing.direction>0 || p.y<.44))continue;
          const contact=head.contactCollider(world.getCollider(handle),.0015);
          if(!strokeContact(swing.direction,swing.incoming,contact))continue;
          instrument(id,Math.min(1,swing.incoming/3.8),id==='Skin'?Math.hypot(p.x+.91,p.z+.16)/.34:0);
          hit=true;
          break;
        }
      }
      if(hit || strokeBlocked(swing,p.y,step)) {
        if(!hit && swing.direction<0) hint(swing.start-p.y<.006
          ? '이미 닿아 있어요. 북채를 먼저 올려요.'
          : '소리가 나지 않았어요. 북채를 올리고 머리 아래 고리를 악기 위에 맞춰요.');
        swing=null;
        body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
        // Keep the point of contact. Further pointer motion can move the head.
        target.copy(p);
        place(item,target);
      }
    }
    if(settling) {
      const pos=settling.body.translation();
      let touching=false;
      world.contactPair(settling.body.collider(0),groove,m=>{
        // A persistent manifold can retain its original speculative separation.
        // The upward support impulse and the body's current height confirm seating.
        for(let i=0;i<m.numContacts();i++) if(m.contactImpulse(i)>0) touching=true;
      });
      if(touching && fitsSlot(pos) && Math.abs(pos.y-installedY())<.004 &&
         Math.abs(settling.body.linvel().y)<.06) {
        state={...state,panel:settling.id.slice(5)};
        settling=null;
        refreshNoise();
      }
    }
    if(repeating&&!held&&!signal) {
      nextPing-=step;
      if(nextPing<=0)emitSignal(repeating);
    }
    if(signal) {
      signal.elapsed+=step;
      if(signal.elapsed>=signal.animationSeconds) {
        const {key,gain,seconds,distance,x,z,receive}=signal;
        signal=null;
        nextPing=.42;
        if(receive&&key===sensor){
          audio.tone(330,.21*gain);
          if(!repeating||!state.samples[key]||state.samples[key].x!==x||state.samples[key].z!==z)record(key,{x,z});
          live((repeating?'반복 · ':'')+'통로 '+Math.round(distance*100)+' cm · 약 '+(seconds*1000).toFixed(2)+' ms 후 도착 (모형값)');
        }else live(repeating?'반복 중 · 같은 통로에 측정기를 대세요.':'신호가 지나갔어요. 길게 누르면 반복해서 보내요.');
      }
    }
    if(strike) {
      strike.time+=step;
      const mallet=bodies.get('Mallet');
      const id=!strike.hit && struckSurface(world,mallet.body.collider(0),strikingSurfaces);
      if(id) {
        strike.hit=true;
        const p=mallet.body.translation();
        instrument(id,impactStrength(strike.dropY,p.y),id==='Skin'?Math.hypot(p.x+.91,p.z+.16)/.34:0);
      }
      if(strike.time>.56) {
        if(!strike.hit) hint('빗나갔어요. 빨간 머리 아래의 고리를 악기 위에 맞추세요.');
        mallet.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
        place(mallet,mallet.home); mallet.mesh.rotation.y=0;
        strike=null;station?.dirty();
      }
    }
  }
  // Slow the visible cycles so children can follow them. The audio uses the actual model frequency.
  function visuals() {
    const envelope = pulse && age<pulse.duration ? Math.exp(-5*age/pulse.duration)*pulse.force : 0;
    const oscillation = pulse ? -envelope*Math.cos(2*Math.PI*(pulse.hz/75)*age) : 0;
    if(ruler) {
      if(held==='Slide' && moved && state.mount!=='locked') {
        ruler.position.set(target.x,.53+.8*Math.abs(Math.sin(tilt)),target.z);
        ruler.rotation.set(0,yaw,tilt,'YXZ');
      }
      const bend=held==='Tip' ? -direction*pluck(pressure).amplitude : pulse?.id==='Ruler' ? pulse.direction*.15*oscillation : 0;
      for(let i=0;i<sections.length;i++) {
        const u=Math.max(0,(i+.5-20+state.length)/state.length);
        const h=.5/state.length;
        const profile=v=>held==='Tip' ? Math.max(0,v)**2*(3-v)/2 : modeShape(v);
        sections[i].position.y=bend*profile(u);
        sections[i].rotation.z=u>0 ? Math.atan(12*bend*(profile(u+h)-profile(u-h))) : 0;
      }
    }
    if(held && (bodies.has(held) || (held==='Slide' && state.mount!=='locked' && moved))) {
      if(bodies.has(held)) bodies.get(held).mesh.rotation.set(0,yaw,tilt,'YXZ');
      marker.visible=true;
      const fits=held==='Slide' ? alignRuler() : held==='Probe' ? possibleSite() : held==='Mallet' ? null : fitsSlot(target,yaw) && Math.abs(tilt)<.09;
      marker.position.set(target.x,held==='Slide' ? .54 : .35,target.z);
      if(held==='Slide' && fits) live(fits+' cm · 여기서 놓고 나사를 조이세요.');
      else if(held==='Slide') live(Math.abs(tilt)>.075 || Math.abs(Math.sin(yaw))>.19
        ? '기울기 '+Math.round(tilt*180/Math.PI)+'° · 방향 '+Math.round(yaw*180/Math.PI)+'° · 자를 수평으로 맞추세요.'
        : '노란 눈금을 받침의 오른쪽 모서리에 맞추세요.');
      marker.material.color.set(fits ? '#40ffac' : '#ffbd49');
    }
    if(quest==='medium') {
      for(const [key,beads] of Object.entries(paths)) {
        beads.forEach((b,j)=>{
          b.visible=false;
          if(signal?.key!==key) return;
          const fraction=j/(beads.length-1);
          b.position.x=THREE.MathUtils.lerp(node('Site'+key).position.x,signal.x,fraction);
          b.position.z=THREE.MathUtils.lerp(-.34,signal.z,fraction);
          b.visible=Math.abs(fraction-signal.elapsed/signal.animationSeconds)<.15;
        });
      }
    }
    if (quest==='volume') {
      for (let i=0;i<8;i++) node('Lamp'+i).visible=i<Math.ceil(envelope*8);
      for (let i=0;i<3;i++) {
        const ring=node('Wave'+i), phase=(age*1.3+i/3)%1;
        ring.visible=envelope>.025;
        const radius=.12+.54*phase;
        ring.material.transparent=true; ring.material.opacity=envelope;
        ring.scale.set(radius,.05,radius);
      }
    }
    if (quest==='vibrate' || quest==='pitch') {
      for (const id of ['Skin','Bar0','Bar1','Bar2','String0','String1','String2']) {
        const mesh=node(id);
        if (!mesh) continue;
        const wave=pulse?.id===id ? oscillation : 0;
        if(id.startsWith('Bar')) mesh.position.y=.25+.018*wave;
        else if(id==='Skin') flex.skin(.022*wave);
        else flex[id](held===id ? direction*.073*stringPull : -.073*(pulse?.direction ?? 1)*wave);
      }
    }
    if (quest==='noise') {
      const meter=node('Meter');
      meter.scale.y=.49*Math.sqrt(reading().intensity);
      meter.position.y=.105+meter.scale.y/2;
    }
    if (held) {
      const p = held==='Tip' ? sections.at(-1).getWorldPosition(pointer) : bodies.get(held)?.mesh.position ?? target;
      if(held!=='Slide') bench.showHand({x:p.x+.05,y:p.y+.12,z:p.z+.07,pose:'grab'});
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
    const moving=!!(pulse&&age<pulse.duration);
    const meter=quest==='noise'?reading():null;
    display?.({pulse,age,signal,repeating,listening,meter,level:state.sourceDb,seconds:now*.001});
    station.render(status(),!!(held||strike||moving||signal||settling),
      listening?Math.floor(now*.024):0,155);
    frame=requestAnimationFrame(animate);
  }
  publish();
  const restored=soundPrompt(quest,state);
  if(restored)hint(restored);
  frame=requestAnimationFrame(animate);
  return {
    setLength(cm) {
      if(!held && ruler && state.mount==='loose' && validLength(cm)) {
        state={...state,length:tenth(cm)};
        stopPulse(); restRuler(); publish(); hint('노란 나사를 눌러 고정하세요.');
      }
    },
    setSource,
    setListening,
    ...station.controls(unbind),
    eyeLevel() { station.controls(unbind).resetCamera();bench.cameraRig.setView({azimuth:.10,polar:1.52,distanceRatio:.78,targetWorld:{x:0,y:.40,z:0}}); },
    resetApparatus() {
      station.controls(unbind).resetCamera();
      repeating=null;nextPing=0;
      swing=null;
      held=null; strike=null; stopPulse(); lastLine=''; signal=null; sensor=null; settling=null; marker.visible=false; live('');
      state=soundRecord(quest); restRuler();
      if (quest==='noise') { listening=false; audio.noise(0); }
      for (const item of bodies.values()) {
        if (item.id==='Mallet') item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
        if (item.id.startsWith('Panel')) { panelHome(item); continue; }
        item.mesh.rotation.set(0,0,0);
        place(item,item.home);
      }
      bench.showHand(null);
      options.onHint?.('처음 자리에서 다시 실험해 보세요.');
      publish();
    },
    dispose() {
      cancelAnimationFrame(frame);
      unbind(); station.dispose();audio.dispose(); world.free(); bench.dispose([model]);
    },
  };
}

export const mountSoundVibrate3D = (canvas,options={})=>mount(canvas,'vibrate',options);
export const mountSoundVolume3D = (canvas,options={})=>mount(canvas,'volume',options);
export const mountSoundPitch3D = (canvas,options={})=>mount(canvas,'pitch',options);
export const mountSoundMedium3D = (canvas,options={})=>mount(canvas,'medium',options);
export const mountSoundNoise3D = (canvas,options={})=>mount(canvas,'noise',options);
