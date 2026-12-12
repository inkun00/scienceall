import { experimentLoop, moving } from './experimentLoop.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g6Term2AUnit3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const vec = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const dt = 1/120;
const clamp = THREE.MathUtils.clamp;
const toolNames = { Tilted:'자전축 23.5°', Straight:'자전축 0°', Fossil:'화석 연료', Solar:'태양광', Wind:'풍력' };

function magnify(ctx,w,h,index) {
  ctx.fillStyle='#edf5ef';
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#193f49';
  ctx.font='bold 32px sans-serif';
  if(index<0) { ctx.fillText('렌즈를 표본 위에 놓으세요',90,120); return; }
  ctx.fillText(index ? '철과 종이' : '얼음',90,44);
  ctx.fillText(index ? '산화 철과 재' : '물',485,44);
  ctx.fillText('→',365,132);
  if(!index) {
    for(let i=0;i<3;i++){
      ctx.fillStyle=['#78b7ce','#a1d6e2','#c7eef3'][i];
      ctx.fillRect(90+i*38,83+(i%2)*26,70,70);
    }
    ctx.fillStyle='#67b6d1';ctx.beginPath();ctx.ellipse(560,151,104,27,0,0,Math.PI*2);ctx.fill();
  } else {
    for(const x of [95,490]){
      ctx.fillStyle=x===95?'#878d91':'#ad5b39';ctx.fillRect(x,81,160,25);
      for(let i=0;i<22 && x===490;i++){ctx.fillStyle='#784124';ctx.fillRect(x+(i*47)%150,83+(i*7)%19,8,4);}
    }
    ctx.fillStyle='#fff';ctx.fillRect(101,132,139,59);
    for(let i=0;i<26;i++){ctx.fillStyle=i%2?'#424748':'#828585';ctx.fillRect(480+(i*41)%160,139+(i*11)%43,16,9);}
  }
}

async function mount(canvas, q, options={}) {
  await initializePhysics();
  const ids=science.toolsByQuest[q], [title,guide,labels]=science.lessons[q];
  const prefix=['solar-shadow','daylength','heating-angle','axis-tilt'].includes(q)?'season':'comb';
  const model=(await new GLTFLoader().loadAsync('/models/g6-'+prefix+'-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.53,0,-1.52),vec(1.53,1.94,1.18)),
    {direction:vec(.25,4.7,6.8),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(n=>nodes.set(n.name,n));
  const node=id=>nodes.get(id);
  const world=new RAPIER.World(vec(0,-9.81,0));
  world.timestep=dt;
  const targets=[], highlights={}, items={};
  const plaque=(label,x,z)=>bench.createPlaque(label,'#245363',x,.105,z,.59,.09,-1);
  const stations=science.stationLabels[q].map((label,i)=>{
    const p=node('Station'+i).position;
    science.createSupport(RAPIER,world,p);
    plaque(label,p.x,p.z+.29);
    return p;
  });
  bench.preparePart(model,null,targets,highlights);
  for(const id of ids){
    const mesh=node(id), home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(...home.toArray()).lockRotations().setCcdEnabled(true));
    if(id!=='Time') science.createFoot(RAPIER,world,body);
    items[id]={id,mesh,home,body,slot:-1};
    bench.preparePart(mesh,id,targets,highlights);
    if(toolNames[id]) plaque(toolNames[id],home.x,home.z+.26);
  }
  const orbit=q==='daylength'||q==='axis-tilt';
  let poleDrag,originOrbit;
  if(orbit)for(const item of Object.values(items)){
    item.pole=node(item.id+'Frame');
    item.standard=item.id==='Straight'?0:23.5;
    const knob=new THREE.Mesh(new THREE.SphereGeometry(.082,20,12),
      new THREE.MeshStandardMaterial({color:0xf35742}));
    knob.position.y=.30;knob.name=item.id+'Pole';
    item.pole.add(knob);
    bench.preparePart(knob,'pole:'+item.id,targets,highlights);
  }
  function tilt(item,degrees){
    item.tilt=degrees;
    item.pole.rotation.z=-THREE.MathUtils.degToRad(degrees);
  }
  function orbitSample(item){
    if(!landed(item)&&!item.onRing)return null;
    const {x,z}=item.mesh.position;
    return science.orbitReading(-x/Math.hypot(x,z+.12),item.tilt);
  }
  const seasonText=s=>'남중 고도 '+Number(s.altitude.toFixed(1))+'° · 낮 '+s.daylight.toFixed(1)+'시간';
  if(q==='solar-shadow') labels.forEach((l,i)=>plaque(l,(i-1)*.78,.99));
  const board=bench.createWallBoard(0,1.63,-1.43,2.84,.55);
  const screen=q==='material-change'?bench.createWallBoard(0,.77,-.81,1.45,.47):null;
  const windows=q==='air-impact'?Array.from({length:5},(_,i)=>node('Window'+i)):[];

  if(windows.length){
    const glass=windows[0].material.clone();
    windows.forEach(win=>{win.material=glass;});
  }
  const solarGesture=science.createSolarShadowGesture();
  const shadowReading=s=>s.altitude.toFixed(0)+'° · 그림자 '+(100*s.length).toFixed(1)+' cm';
  let saved,held,candle,ajar,elapsed,current,last,acc=0;
  const plane=new THREE.Plane(),hit=vec(),offset=vec();
  function park(item){
    item.slot=-1;item.onRing=false;
    item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    item.mesh.position.copy(item.home);
    item.mesh.rotation.set(0,0,0);
    item.body.setTranslation(item.home,true);
    item.body.setNextKinematicTranslation(item.home);
  }
  function reset(value){
    held=null; ajar=false; elapsed=0; solarGesture.reset(); candle=science.freshCandle();
    poleDrag=null;
    ids.forEach(id=>{park(items[id]);if(orbit)tilt(items[id],items[id].standard);});
    bench.setHighlights(highlights,null);bench.showHand(null);
    saved=science.record(q,value);
    options.onChange?.(saved);
  }
  function log(i,message){
    if(saved.entries[i]===message) return;
    const entries=[...saved.entries];entries[i]=message;
    saved=science.record(q,{entries});options.onChange?.(saved);
  }
  function landed(item){
    if(item.slot<0) return false;
    return Math.abs(item.mesh.position.y-stations[item.slot].y)<.009 && Math.abs(item.body.linvel().y)<.05;
  }
  function drop(item,i){
    const p=stations[i];
    for(const other of Object.values(items)) if(other!==item && other.slot===i) park(other);
    item.slot=i;
    item.mesh.position.set(p.x,p.y+.10,p.z);
    item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    item.body.setTranslation(item.mesh.position,true);
    item.body.setLinvel(vec(),true);
  }
  function liftCover(gap){
    const item=items.Cover;
    item.slot=0;ajar=gap;elapsed=0;
    item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    item.mesh.position.copy(stations[0]);item.mesh.position.y+=.18*gap;
  }
  let candidate=-1, originSlot=-1, originGap, dragX, dragY;
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick){
      if(pick.part.startsWith('pole:')){
        const item=items[pick.part.slice(5)];
        poleDrag={item,start:item.tilt,dx:0};
        return;
      }
      held=items[pick.part];
      originOrbit=held.onRing?held.mesh.position.clone():null;
      candidate=originSlot=held.slot;
      held.slot=-1;
      held.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      originGap=Number(ajar);dragX=dragY=0;elapsed=0;ajar=false;
      plane.setFromNormalAndCoplanarPoint(vec(0,1,0),pick.point);
      offset.copy(held.mesh.position).sub(pick.point);
      if(held.id==='Time') solarGesture.begin(held.mesh.position.x);
    },
    onItemMove(ray,event,dx,dy){
      if(poleDrag){
        poleDrag.dx+=dx;
        let value=clamp(poleDrag.start+poleDrag.dx*.5,-35,35);
        value=[-23.5,0,23.5].find(n=>Math.abs(value-n)<1.5)??Math.round(value*2)/2;
        tilt(poleDrag.item,value);return;
      }
      if(originOrbit&&held?.onRing){
        dragX+=dx;dragY+=dy;
        if(Math.hypot(dragX,dragY)<3)return;
      }
      if(held?.id==='Cover' && originSlot===0){
        dragX+=dx;dragY+=dy;
        if(Math.abs(dragX)<30 && Math.abs(dragY)>Math.abs(dragX)){
          candidate=0;
          const gap=clamp(originGap-dragY/60,0,1);
          ajar=Math.round(gap*100)/100;
          held.mesh.position.copy(stations[0]);held.mesh.position.y+=.18*ajar;
          return;
        }
        ajar=0;
      }
      if(!held || !ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);
      if(held.id==='Time'){
        const x=solarGesture.move(hit.x);
        if(x!==null) held.mesh.position.x=x;
        return;
      }
      let closest=orbit ? .14:.29;
      candidate=-1;
      stations.forEach((p,i)=>{
        const distance=Math.min(ray.ray.distanceToPoint(p),Math.hypot(hit.x-p.x,hit.z-p.z));
        if(distance<closest){closest=distance;candidate=i;}
      });
      held.onRing=false;
      if(orbit && candidate<0){
        const projected=ray.ray.intersectPlane(new THREE.Plane(vec(0,1,0),-.15),vec());
        for(const point of [projected,hit]){
          if(!point)continue;
          const r=Math.hypot(point.x/.82,(point.z+.12)/.65);
          if(Math.abs(r-1)>.21)continue;
          held.onRing=true;held.mesh.position.set(point.x/r,.15,(point.z+.12)/r-.12);return;
        }
      }
      if(candidate>=0){
        held.mesh.position.copy(stations[candidate]);held.mesh.position.y+=.12;
      } else held.mesh.position.set(clamp(hit.x,-1.33,1.33),Math.max(.26,held.home.y+.15),clamp(hit.z,-1,1));
    },
    onItemUp(cancelled=false){
      if(poleDrag){
        const {item,start}=poleDrag;
        if(cancelled)tilt(item,start);
        options.onHint?.('기울기 '+item.tilt+'° · 기본 기울기와 받침에서만 비교 기록을 남겨요.');
        poleDrag=null;return;
      }
      if(!held) return;
      if(held.id==='Time'){
        const sample=solarGesture.end(cancelled);
        if(sample){
          held.mesh.position.x=sample.position;
          if(sample.tick!==null) log(sample.tick,shadowReading(science.sunPath(8+4*sample.tick)));
        }
      } else {
        const slot=cancelled?originSlot:candidate;
        if(held.id==='Cover'){
          if(cancelled || (!dragX&&!dragY&&originSlot===0)) ajar=originGap;
          if(slot<0) ajar=0;
          options.onHint?.(guide);
        }
        if(orbit){
          if(cancelled){
            held.onRing=!!originOrbit;
            if(originOrbit)held.mesh.position.copy(originOrbit);
          }
          const end=slot>=0?stations[slot]:held.mesh.position;
          if(slot>=0||held.onRing)for(const other of Object.values(items)){
            if(other!==held&&(other.slot>=0||other.onRing)&&end.distanceTo(other.mesh.position)<.40)park(other);
          }
        }
        if(slot<0 && !held.onRing){
          park(held);
          if(!cancelled)options.onHint?.(orbit?'궤도나 받침 위에 놓아 보세요.':held.id==='Cover'?guide:'받침 밖이에요. 표지 위에 다시 놓아 보세요.');
        }
        else if(held.onRing)options.onHint?.('받침 사이의 위치예요. 비교 기록은 받침에서 남겨요.');
        else if(held.id==='Cover' && ajar) liftCover(ajar);
        else {drop(held,slot);options.onHint?.(guide);}
      }
      held=null;bench.showHand(null);
    },
  });

  function observe(){
    current=guide;
    const item=items[ids[0]], slot=landed(item)?item.slot:-1;
    if(q==='solar-shadow'){
      const t=clamp((item.mesh.position.x+.78)/1.56,0,1), hour=8+8*t, s=science.sunPath(hour);
      node('Sun').position.set(.95*s.x,.10+.95*s.y,.95*s.z);
      const shadow=node('Shadow');
      shadow.scale.z=s.length;shadow.rotation.y=Math.atan2(s.shadowX,s.shadowZ);
      shadow.position.set(s.shadowX/2,.108,s.shadowZ/2);
      current=hour.toFixed(1)+'시 · 고도 '+shadowReading(s);
    } else if(q==='daylength'){
      const s=orbitSample(item);
      for(const [id,f] of [['Altitude',s?s.altitude/90:0],['Daylight',s?s.daylight/24:0]]){
        const m=node(id);m.scale.y=.50*f;m.position.y=.11+.25*f;
      }
      if(s){
        current='기울기 '+item.tilt+'° · '+seasonText(s);
        if(!poleDrag&&slot>=0&&item.tilt===item.standard)log(slot,seasonText(s));
      }
    } else if(q==='axis-tilt'){
      const readings=[];
      ids.forEach((id,j)=>{
        const globe=items[id];
        const i=globe.slot,s=orbitSample(globe);
        if(!s)return;
        const reading=seasonText(s);
        if(!poleDrag&&i>=0&&globe.tilt===globe.standard)log(j*2+i,reading);
        readings.push('기울기 '+globe.tilt+'° · '+reading);
      });
      if(readings.length) current=readings.join(' / ');

    } else if(q==='material-change'){
      screen(String(slot),(ctx,w,h)=>magnify(ctx,w,h,slot));
      if(slot>=0){
        current=slot===0?science.materialChange('ice').evidence:
          science.materialChange('iron').evidence+' / '+science.materialChange('paper').evidence;
        log(slot,current);
      }
    } else if(q==='oxygen-cover'){
      if(held||(!ajar&&item.slot===0&&slot<0)){current='덮개를 놓으면 관찰이 이어져요.';return;}
      const mode=ajar || (slot===0?'sealed':'open');
      const wasLit=candle.lit;
      candle=science.stepCandle(candle,mode,dt);
      const f=.24+.76*clamp((candle.oxygen-15)/6,0,1), flame=node('Flame');
      flame.visible=candle.lit;flame.scale.set(.046*f,.083*f,.046*f);flame.position.y=.44+.083*f;
      const gauge=node('Oxygen');gauge.scale.y=.63*candle.oxygen/21;gauge.position.y=.105+gauge.scale.y/2;
      current=(ajar?'틈 '+Math.round(ajar*100)+'%':mode==='sealed'?'닫힘':'열림')+' · 산소 '+candle.oxygen.toFixed(1)+'% · '+(candle.lit?'타는 중':'꺼짐');
      if(ajar>=.2 && candle.lit){elapsed+=dt;if(elapsed>=1) log(0,'틈으로 공기가 들어와 계속 탐');}
      if(wasLit&&!candle.lit&&ajar)options.onHint?.('작은 틈에서는 산소 공급이 부족해요. 새 촛불로 틈을 더 열거나 완전히 닫아 비교하세요.');
      if(mode==='sealed' && wasLit && !candle.lit) log(1,'산소 감소로 불꽃이 꺼짐');
      if(!held && item.slot<0 && !candle.lit && candle.oxygen>20.8) log(2,'산소가 회복되어도 꺼진 채 유지');
    } else if(q==='products'){
      if(slot>=0) elapsed+=dt;
      const tested=slot>=0 && elapsed>=1, s=science.gasSample(slot===1);
      node('Cloud').visible=tested && s.cloudy;
      for(let j=0;j<9;j++) node('Drop'+j).visible=tested && s.droplets;
      if(tested){
        current='수증기 '+s.water+'% · 이산화 탄소 '+s.co2+'% · '+(s.cloudy?'물방울 · 석회수 뿌옇게 변함':'물방울 없음 · 맑음');log(slot,current);
      } else if(slot>=0) current='시료 분석 중…';
    } else if(q==='air-impact'){
      const sources=ids.filter(id=>landed(items[id])), s=science.generation(sources);
      if(windows.length){
        windows[0].material.color.set(s.target?'#ffce60':sources.length?'#aa9052':'#3a464b');
        windows[0].material.emissive.set(s.target?'#aa6818':'#000000');
      }
      current='밝기 '+s.brightness+' / 목표 100 · 이산화 탄소 배출 '+s.emissions.toFixed(1)+' g';
      if(s.target) log(s.emissions?0:1,current);
    }
  }

  function advance(){
    for(const {body,mesh} of Object.values(items)){
      body.resetForces(true);body.resetTorques(true);
      if(body.isKinematic()) body.setNextKinematicTranslation(mesh.position);
    }
    world.step();
    for(const {body,mesh} of Object.values(items)) if(body.isDynamic()) mesh.position.copy(body.translation());
    observe();
  }
  function animate(now){
    acc+=Math.min(.075,(now-(last??now))/1000);last=now;
    while(acc>=dt){advance();acc-=dt;}
    if(held){
      const p=held.mesh.position;bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.06,pose:'grab'});
    }
    options.onLiveReading?.(current===guide?'':current);
    const lines=[current,'관찰 기록 '+saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
  }
  reset(options.initialValue);current=guide;
  // The dial can be positioned without recording until the student confirms.
  function dialKey(e){
    if(held || e.altKey || e.ctrlKey || e.metaKey)return;
    const dial=items.Time.mesh.position;
    if(e.key==='ArrowRight' || e.key==='ArrowLeft'){
      e.preventDefault();
      const tick=e.key==='ArrowRight'?Math.floor(dial.x/.78)+1:Math.ceil(dial.x/.78)-1;
      dial.x=science.solarShadowDial(tick*.78).position;
    }else if(e.key===' ' || e.key==='Enter'){
      e.preventDefault();
      const {tick}=science.solarShadowDial(dial.x);
      if(tick!==null && !e.repeat) log(tick,shadowReading(science.sunPath(8+4*tick)));
    }
  }
  if(q==='solar-shadow')canvas.addEventListener('keydown',dialKey);
  return experimentLoop(bench,animate,()=>held || poleDrag || moving(world) ||
    (q==='products' && landed(items[ids[0]]) && elapsed<1) ||
    (q==='oxygen-cover' && (items.Cover.slot>=0 ? candle.lit || ajar && candle.oxygen<20.99 : candle.oxygen<20.99)),
    ()=>{last=undefined;},{
    restoreTilt(){
      poleDrag=null;
      for(const item of Object.values(items))tilt(item,item.standard);
      options.onHint?.(guide);
    },
    toggleGap(){
      const item=items.Cover;
      if(!item || held || item.slot<0) {options.onHint?.('먼저 덮개를 촛불에 놓으세요.');return;}
      if(ajar){ajar=false;drop(item,0);}
      else liftCover(1);
      options.onHint?.(ajar?'덮개 아래에 틈이 생겼어요.':'덮개를 내렸어요.');
    },
    freshTrial(){park(items.Cover);ajar=false;held=null;elapsed=0;candle=science.freshCandle();bench.showHand(null);},
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.42,distanceRatio:.93,targetWorld:{x:0,y:.59,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){canvas.removeEventListener('keydown',dialKey);unbind();world.free();bench.dispose([model]);},
  });
}
export const mountG6SeasonShadow3D=(canvas,options)=>mount(canvas,'solar-shadow',options);
export const mountG6SeasonDaylength3D=(canvas,options)=>mount(canvas,'daylength',options);
export { mountG6SeasonHeating3D } from './g6HeatingAngle3dRuntime.js';
export const mountG6SeasonAxis3D=(canvas,options)=>mount(canvas,'axis-tilt',options);
export const mountG6CombChange3D=(canvas,options)=>mount(canvas,'material-change',options);
export const mountG6CombOxygen3D=(canvas,options)=>mount(canvas,'oxygen-cover',options);
export const mountG6CombProducts3D=(canvas,options)=>mount(canvas,'products',options);
export const mountG6CombImpact3D=(canvas,options)=>mount(canvas,'air-impact',options);
