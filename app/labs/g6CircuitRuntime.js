import * as T from 'three';
import {circuit,samples,cells,magnet,meter,hasRheostat,mA,lamps,upper,decimals} from '../physics/electricalReadings.js';
import {lessons,toolLabels} from '../physics/g6Term2BUnit3d.js';
import {createMatterWorkshop,drawBoard} from './matterUnit3dRuntime.js';
import {bindSafePointerController, touchLiftGesture} from './labPhysicsBench3d.js';
import {liveInstrument} from './benchTools.js';
import {experimentLoop} from './experimentLoop.js';
import {circuitKit} from './g6CircuitKit.js';

const vec=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=T.MathUtils.clamp;
const axes=['x','y','z'];
const knobs={Load:'load',Drive:'drive'};
const switches={Switch:'power',Reverse:'reverse',Turns:'turns'};
function reading(q,a,trial,pos){
  let hint=lessons[q][1],note,extra;
  const name=toolLabels[a.selected],height=Math.round((pos.y-.078)*100);
  const line=a.message;
  if(hasRheostat(q)){
    note='전지 전류 '+mA(a.parallel&&a.polarity>0?a.current/2:a.current)+' · 전구 '+a.lampPower.toFixed(3)+' W';
    extra='가변 저항 '+a.load+' Ω · '+(q===circuit?'모형 전지 '+a.temperature.toFixed(1)+' °C':
      '전구 양 끝 '+(18*a.current).toFixed(2)+' V');
    if(q===circuit){
      if(a.shorted)hint='단락이 됐어요. 집게를 서로 떼세요. 실제 전지를 이렇게 연결하면 위험해요.';
      else if(a.current)hint='전구에 전류가 흘러요. 가변 저항을 돌리면 전구 전력은 어떻게 달라지나요?';
      else if(a.red>=0||a.black>=0)hint='다른 집게의 금속 턱을 남은 황동 단자에 올려요.';
      else hint='빨간 집게나 검정 집게를 끌어요. 청록색 원이 금속 턱 아래예요. 황동 단자 위에 놓아 보세요.';
    }else if(q===samples){
      hint=a.joint?'여러 시료가 닿았어요. 단독 비교를 할 때는 한 개씩 올려요.':
        Object.values(a.contacts).some(pair=>pair.every(Boolean))?'양쪽에 닿았어요. 전류계 바늘은 어디를 가리키나요? 시료를 빈 곳으로 옮겨 다른 재료도 시험해요.':
        '시료의 가운데가 두 금속판 사이에 오도록 놓아요. 양 끝을 맞대거나 나란히 연결해도 돼요.';
    }else{
      hint=a.parallel?'병렬 자리예요. 가운데 도선을 연결하고 전구와 전지 한 개에 흐르는 전류를 비교하세요.':
        a.contacts.Cell?.every(Boolean)&&a.polarity<0?'두 전지의 전압이 서로 상쇄돼요. 전지를 돌려 보세요.':
        '전지 아래 두 금속판을 가운데 직렬 접점에 올려요. 도선과 바꿔 보거나 왼쪽 병렬 접점도 써 보세요.';
    }
    if(a.saved.mixed&&!a.shorted)hint='수첩에 서로 다른 저항 값이 있어요. 같은 가변 저항에서 각 경우를 다시 재세요.';
  }else if(q===magnet){
    note=(a.power?'전류 '+Math.round(100*a.drive)+'%':'전류 0%')+' · 나침반 '+Math.round(a.compassAngle*180/Math.PI)+'°';
    extra=a.pending.length?'다이얼을 놓으면 수첩에 기록해요':trial?'비교 중 '+a.elapsed.toFixed(1)+' / 2.0초':a.elapsed===2?'2초 비교 완료':a.polarity===1?'정방향':'반대 방향';
    hint=trial?'2초 동안 붙는 개수를 지켜보세요. 전류, 감은 수나 철 조각을 바꾸면 자유 관찰로 이어져요.':
      a.power?'전원을 끄고 낙하를 관찰하세요. 수첩에서 같은 출발 배치를 다시 꺼내 감은 수를 바꿔 보세요.':
      a.drive?'철 조각을 자유롭게 놓고 바닥에서 멈추면 전원을 켜요. 30회와 60회 중 어느 쪽부터 해도 돼요.':
      '전류가 0%예요. 다이얼을 돌리고 나침반 방향을 살펴요.';
    if(a.pending.length)hint='다이얼을 놓아 측정 결과를 남기거나 Esc로 취소하세요.';
    else if(a.saved.mixed&&!trial)hint='두 출발 배치나 전류가 달라요. 수첩에서 한 배치를 불러오고 감은 수를 바꿔 다시 켜요.';
  }else{
    const lamp=lamps[a.index];
    note=lamp.lumens+' lm · TV '+(a.plugged?'대기 중':'분리됨');
    extra=a.slot>=0?a.hours+'시간 예상 '+a.watts*a.hours+' Wh':'두 탐침을 금속판에 대요';
    hint=a.saved.mixed?'비교한 두 조명의 광속이 달라요. 같은 광속에서 다시 재요.':
      a.terminals===1?'탐침이 한쪽 금속판에만 닿았어요. 청록색 원을 두 금속판 사이에 맞춰요.':
      a.slot===2?'TV 뒤의 흰 플러그를 직접 빼거나 꽂아 보세요. 전력계는 그대로 두어도 돼요.':
      '전력계의 아래쪽 금속 탐침 두 개를 둥근 판 가운데에 맞춰요. W는 순간 전력, Wh는 전력량이에요.';
  }
  if(a.held){
    note=name+' · 판 위 '+height+' mm';
    extra='좌우 '+Math.round(pos.x*100)+' · 앞뒤 '+Math.round(pos.z*100)+' mm';
    hint=name+'을 잡고 있어요. 청록색 원을 보고 놓을 곳을 찾아요. 잡은 동안은 비교 기록이 생기지 않아요.';
    if(a.held==='Plug')hint='플러그를 흰 소켓 입구에 맞추거나 멀리 떼어 놓아요.';
  }
  return {line,note,extra,hint};
}

export async function mountCircuit(canvas,q,options={},create){
  const bench=await createMatterWorkshop(canvas,new T.Box3(vec(-1.52,0,-1.19),vec(1.52,1.221,1.18)),
    {direction:q===magnet?vec(.81,6.21,7.11):vec(.05,7.82,6.04),station:true,padding:1.005,
     minZoom:.083,minPolar:.015,maxPolar:1.557,minAzimuth:-Math.PI,maxAzimuth:Math.PI,boardY:1.14});
  const {scene,camera,cameraRig:rig}=bench;
  bench.renderer.shadowMap.enabled=false;
  let kit,lab;
  try{
    lab=await create(q,{...options,directGrip:true});
    kit=circuitKit(bench,q,lab);
  }catch(e){lab?.dispose();bench.dispose([scene.getObjectByName('ElectricityStation')]);throw e;}
  const ids=Object.keys(lab.items);
  const targets=[],assists=[],highlights={};
  for(const obj of kit.parts){
    const id=obj.name;
    obj.traverse(m=>{
      if(!m.isMesh)return;
      m.userData.part=id;targets.push(m);
      if(m.material?.emissive)(highlights[id]??=[]).push(m.material);
    });
    const [w,h,d,y]=id.startsWith('Iron')?[.167,.13,.167,.038]:
      id==='Meter'?[.224,.247,.17,.115]:id==='Plug'?[.219,.153,.153,0]:
      q===circuit&&id!=='Load'?[.18,.159,.306,.056]:[.213,.108,.207,.046];
    if(!lab.items[id]||q===meter||q===magnet||q===circuit){
      bench.addGrabHitbox(obj,w,h,d,id,assists);
      assists.at(-1).position.y=y;
    }
  }
  const [title]=lessons[q];
  const board=bench.createWallBoard(0,1.02,-1.281,3.019,.611),read=liveInstrument(canvas);
  const events=new AbortController(),event={signal:events.signal};
  const plane=new T.Plane(),hit=vec(),offset=vec();
  let grip,slider,notify,stamp,last,priorText,priorHint,next=0,index=0;
  const position=()=>lab.items[lab.state.selected].body.translation();
  function update(){
    if(!notify)return;
    const a=lab.state,{x,y,z}=position(),{marginX,marginZ}=lab.items[a.selected];
    const {selected,held,turns,polarity,load,index,hours,power,plugged,slot,watts,red,black,shorted,parallel}=a;
    const show={selected,held,turns,polarity,load,index,hours,power,plugged,slot,watts,red,black,shorted,parallel,
      x:Math.round(100*x),z:Math.round(100*z),y:Math.round(100*(y-.078)),
      mx:Math.floor((1.46-marginX)*100),mz:Math.floor((1.10-marginZ)*100),
      drive:Math.round(a.drive*100),count:a.attached.length,volts:a.voltage,elapsed:decimals(a.elapsed),
      compass:Math.round(180*a.compassAngle/Math.PI),amps:decimals(a.current,6),temperature:decimals(a.temperature),
      energyWh:decimals(a.energyWh,4),lampPower:decimals(a.lampPower,4),contacts:a.contacts,trial:lab.trial};
    const key=JSON.stringify(show);if(key!==stamp){stamp=key;notify(show);}
  }
  function shiftGrip(d){
    if(!grip)return;
    if(knobs[grip.id]){
      const k=knobs[grip.id],n=k==='load'?upper:100;
      grip.value=clamp(grip.value+n*d,0,n);lab.configure(k,grip.value);
    }else if(lab.target)lab.move({...lab.target,y:lab.target.y+d});
    grip.changedY=true;next=0;
  }
  const padPlane=new T.Plane(vec(0,1,0),0),aim=vec();
  function guideTip(ray,id){
    if(grip.changedY||q!==circuit&&id!=='Meter')return;
    // When the pointer is aimed at the centre of a raised pad, project
    // onto its face and offset by the jaw or probe. Preserve free edge
    // placement, lateral adjustment and misses. Contact is still physical.
    for(const pad of lab.stations){
      const {x,y,z}=pad.translation();
      padPlane.constant=-(y+.015);
      if(!ray.ray.intersectPlane(padPlane,aim))continue;
      const d=Math.hypot(aim.x-x,aim.z-z);
      const u=1-T.MathUtils.smoothstep(d,.015,q===circuit?.105:.035);
      if(u<=0)continue;
      hit.x+=(aim.x-hit.x)*u;
      hit.z+=(aim.z+(q===circuit?.109:.11)-hit.z)*u;
      break;
    }
  }
  const unbind=bindSafePointerController(canvas,rig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    pickMiss(ray){
      const h=ray.intersectObjects(assists,false)[0];
      if(h)return {part:h.object.userData.part,point:h.point,hit:h};
    },
    onItemDown({part:id,point},ray,e){
      if(slider)finish(true);
      if(lab.state.held&&lab.state.held!==id)lab.release();
      const rect=canvas.getBoundingClientRect(),a=lab.state;
      grip={id,x:e.clientX,y:e.clientY,down:e.timeStamp,lift:clamp(rect.height*.326,99,190)};
      if(knobs[id]){
        lab.beginAdjust();grip.value=id==='Load'?a.load:100*a.drive;
      }else if(lab.items[id]){
        if(!a.held)lab.grab(id);
        offset.copy(position()).sub(point);
        plane.setFromNormalAndCoplanarPoint(vec(0,1,0),point);
      }
      bench.setHighlights(highlights,id);canvas.dataset.pickedItem=id;next=0;
    },
    onItemMove(ray,e,dx,dy,paired){
      if(!grip)return;
      const {id,x,y,lift}=grip;
      if(!grip.moved&&Math.hypot(e.clientX-x,e.clientY-y)<2)return;
      grip.vertical=touchLiftGesture(grip,e,paired,950);
      grip.moved=true;
      if(knobs[id]){shiftGrip((dx-dy)/lift);return;}
      if(!lab.target)return;
      if(e.altKey||grip.vertical){shiftGrip(-dy/lift);return;}
      if(!ray.ray.intersectPlane(plane,hit))return;
      hit.add(offset);guideTip(ray,id);
      // Keep the original pickup plane, so lifting can't add depth drift.
      hit.y=grip.changedY?lab.target.y:Math.max(lab.target.y,id==='Plug'?.296:.402);
      lab.move(hit);
    },
    onItemAdjust(dx,dy){shiftGrip(-dy/(grip?.lift??143));},
    onTilt(dir,e){shiftGrip((e.type==='wheel'?-dir:dir)*.08);},
    onItemUp(cancelled){
      if(!grip)return;
      const {id,moved}=grip;
      grip=null;
      if(knobs[id])lab.endAdjust(cancelled);
      else if(switches[id]){
        if(!cancelled&&!moved)operate(switches[id]);
      }else lab.release(cancelled);
      bench.showHand(null);bench.setHighlights(highlights,null);delete canvas.dataset.pickedItem;next=0;
      update();
    },
  });

  function start(key){
    cancelGesture();
    if(axes.includes(key)){
      if(!lab.state.held)lab.grab(lab.state.selected);
    }else{
      if(lab.state.held)lab.release();
      if(!lab.beginAdjust())return false;
    }
    slider=key;return true;
  }
  function preview(key,v){
    if(slider!==key||!Number.isFinite(v))return;
    if(axes.includes(key)){
      const dest={...lab.target,[key]:v/100+(key==='y'?.078:0)};
      lab.move(dest);
    }else lab.configure(key,v);
    update();next=0;
  }
  function finish(cancelled=false){
    if(!slider)return;
    if(axes.includes(slider)){
      if(cancelled)lab.release(true);
    }else lab.endAdjust(cancelled);
    slider=null;next=0;update();
  }
  function cancelGesture(){
    unbind.cancel();finish(true);next=0;
  }
  function cancel(){cancelGesture();lab.release(true);update();}
  function operate(key,v){
    if(key==='power')lab.togglePower();
    if(key==='turns')lab.toggleTurns();
    if(key==='reverse')lab.flipPolarity();
    if(key==='flip')lab.flipCell();
    if(key==='plug')lab.togglePlug();
    if(key==='drop')lab.release();
    if(key==='hold'&&!lab.state.held){
      lab.grab(lab.state.selected);
      lab.move({...lab.target,y:Math.max(.402,lab.target.y)});
    }
    if(key==='select'&&ids.includes(v)&&v!==lab.state.selected){lab.release();lab.select(v);}
    if(key==='iron'||key==='replay'){
      lab.release(true);lab.restoreIron(key==='replay'?lab.state.saved.notes[v]:null);
    }
    if(key==='clear'){lab.release(true);lab.clear();}
    if(key==='observe'){lab.release();lab.observe();}
    next=0;update();
  }
  function command(key,v){
    if(['x','y','z','load','drive','index','hours'].includes(key)){
      if(start(key)){preview(key,v);finish();}
    }else if(key==='cancel')cancel();
    else {cancelGesture();operate(key,v);}
  }
  canvas.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(q===cells&&e.code==='KeyR'){
      e.preventDefault();e.stopPropagation();if(!e.repeat)operate('flip');return;
    }
    if(grip||slider)return;
    const keyMap={ArrowUp:'z',ArrowDown:'z',ArrowLeft:'x',ArrowRight:'x',PageUp:'y',PageDown:'y',KeyE:'y',KeyQ:'y'};
    const k=keyMap[e.code];
    if(k){
      const d=['PageUp','KeyE','ArrowRight','ArrowDown'].includes(e.code)?1:-1;
      const val=Math.round(((lab.target??position())[k]-(k==='y'?.078:0))*100);
      command(k,val+d*(e.shiftKey?1:10));
    }else if(e.key==='Enter'||e.key===' '){
      if(!e.repeat)command(lab.state.held?'drop':e.key==='Enter'?'observe':'hold');
    }else if(ids[Number(e.key)-1])command('select',ids[Number(e.key)-1]);
    else return;
    e.preventDefault();e.stopPropagation();
  },event);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(slider||lab.state.held)){
      e.preventDefault();e.stopImmediatePropagation();cancel();
    }
  },{...event,capture:true});
  window.addEventListener('blur',cancel,event);
  window.addEventListener('pagehide',()=>{cancel();lab.persist();},event);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancel();lab.persist();}last=undefined;
  },event);
  function animate(now){
    const dt=document.hidden?0:clamp((now-(last??now))/1000,0,.134);
    last=now;lab.step(dt);
    const a=lab.state,pos=position();
    kit.render(a);
    if(grip&&a.held){
      const h=vec().copy(pos).sub(offset);
      bench.showHand({x:h.x+.053,y:h.y+.071,z:h.z+.047,pose:'grab'});
    }
    if(now>=next){
      const {line,note,extra,hint}=reading(q,a,lab.trial,pos),summary=[line,note,extra].join(' · ');
      if(summary!==priorText){
        priorText=summary;read(line);
        board(summary,(c,w,h)=>drawBoard(c,w,h,title,[line,note,extra]));
        options.onLiveReading?.(summary);
      }
      if(hint!==priorHint){priorHint=hint;options.onHint?.(hint);}
      update();next=now+(grip?68:119);
    }
    bench.renderer.render(scene,camera);
  }
  function view(x,y,z,distanceRatio,polar,azimuth=.01){
    rig.reset();rig.setView({targetWorld:{x,y,z},distanceRatio,polar,azimuth});
  }
  function resetCamera(){cancelGesture();index=0;rig.reset();}
  function closeView(){
    cancelGesture();
    const pos=position(),i=index++%4;
    if(!i)view(pos.x,pos.y+(q===meter?.112:.053),pos.z,.208,.916,.148);
    else if(q===magnet){
      if(i===1)view(.263,.516,-.243,.415,1.125,.034);
      if(i===2)view(-.36,.162,.45,.231,.028);
      if(i===3)view(-.886,.26,-.592,.325,.387);
    }else if(q===meter){
      if(i===1)view(1.133,.153,-.32,.196,.511,.24);
      if(i===2)view(-.426,.312,-.494,.437,1.114);
      if(i===3)view(.003,.119,.076,.878,.031);
    }else{
      if(i===1)view(.641,.327,-.455,.275,1.085,-.138);
      if(i===2)view(.535,.241,-.725,.485,.607,.009);
      if(i===3)view(q===circuit?.642:0,.151,q===circuit?-.15:0,q===circuit?.369:.29,.036);
    }
  }
  function reset(keep){
    cancel();resetCamera();
    const saved=lab.state.saved;
    if(keep&&q===magnet)lab.restoreIron();
    else lab.reset(keep?saved:null);
    last=stamp=priorText=priorHint=undefined;
    bench.showHand(null);bench.setHighlights(highlights,null);update();
  }
  return experimentLoop(bench,animate,()=>lab.busy()||!!grip,()=>{last=undefined;},{
    connectAnalysis(fn){notify=fn;stamp=undefined;update();},
    startInput:start,preview,finishInput:finish,configure:command,
    eyeLevel(){cancelGesture();index=0;view(0,.426,0,.97,1.331);},
    topView(){cancelGesture();index=0;view(0,.148,0,.973,.031);},
    resetCamera,closeView,newTrial:()=>reset(true),resetApparatus:()=>reset(false),
    dispose(){
      events.abort();cancel();unbind();lab.persist();lab.dispose();bench.dispose([kit.root]);
    },
  });
}
