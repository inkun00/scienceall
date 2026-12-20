import * as T from 'three';
import {specimens,bell,products,grid,lessons,names,candle,pads,bottles,
  deck,fullFuel,sector,dist,gfmt,clamp,mmPerUnit,massLabel,probeDelay,oxygenLabel,wattLabel} from '../physics/combustionReadings.js';
import {combustionTrial,collar} from '../physics/combustionBench.js';
import {combustionKit} from './g6CombustionKit.js';
import {createMatterWorkshop,drawBoard} from './matterUnit3dRuntime.js';
import {bindSafePointerController, touchLiftGesture} from './labPhysicsBench3d.js';
import {liveInstrument} from './benchTools.js';
import {experimentLoop} from './experimentLoop.js';

const vec=(x,y,z)=>new T.Vector3(x,y,z);
const liftHeight=(q,pos)=>gfmt(pos.y*mmPerUnit(q))+' mm';
function viewText({q,p,save,reading:m,pos,info,held,falling}){
  let line,note,extra,hint;
  const h=liftHeight(q,pos);
  if(q===specimens){
    const sample=pads[m.i];
    const valid=m.zoom>0&&m.zoom<=10;
    line=(sample?.label??'표본 사이')+' · '+(valid?'배율 '+gfmt(m.zoom)+'배':'초점 범위 밖');
    note='높이 '+h+' · 렌즈와 표면 '+gfmt(m.u)+' mm';
    extra=sample?.detail??'뒤쪽은 변화 전 · 앞쪽은 변화 후';
    if(sample&&!m.sharp)hint=m.u<26?'렌즈의 주황 손잡이를 위로 올려요.':'렌즈를 낮춰요. 표본과의 거리를 26~64 mm로 맞춰요.';
    else if(!m.centred)hint='렌즈의 한가운데가 표본 중심에 닿게 옮겨요. 손잡이를 잡으면 표본이 더 잘 보여요.';
    else if(held)hint='선명하게 보여요. 여기서 놓으면 수첩에 남겨요.';
    else hint=save.ready?'녹았을 때와 녹이 슬었을 때, 성질이 어떻게 변했나요?':'앞뒤 같은 열에서 물질의 색과 모양이 어떻게 달라졌나요?';
  }else if(q===bell){
    const d=dist(pos,candle),aimed=d<=.155,open=m.gap==='open';
    line=(open?'열림':m.gap?'틈 '+h:'밀폐')+' · 산소 '+oxygenLabel(m)+'% · '+(m.lit?'켜짐':'꺼짐');
    note='높이 '+h+' · 심지까지 가로 '+gfmt(d*200)+' mm';
    extra='연료 '+gfmt(m.fuel*100/fullFuel)+'% · '+(p.speed?p.speed+'배속':'멈춤');
    if(!p.speed)hint='멈춘 동안 위치와 틈을 바꿀 수 있어요. 시간을 다시 흐르게 하려면 배속을 골라요.';
    else if(m.reason==='fuel')hint='연료를 다 썼어요. 새 촛불로 덮개의 영향을 비교하세요.';
    else if(!m.lit){
      if(!open)hint='꺼졌어요. 124 mm 이상 열고 산소가 다시 많아지면 어떻게 되는지 관찰하세요.';
      else if(!save.notes[2])hint='산소가 돌아오고 있어요. 꺼진 불꽃은 어떻게 될까요?';
      else hint=save.ready?'산소 농도와 불꽃을 비교해요. 산소가 돌아와도 스스로 다시 켜지지 않아요.':'새 촛불로 바꿔 다른 틈을 시험하세요. 앞 기록은 남아요.';
    }else if(!aimed)hint=pos.y<.62?'둥근 꼭지를 124 mm 이상 들어요. 덮개를 옆으로 옮기려면 몸통을 잡아요.':'유리 몸통을 움직여 심지 위에 맞춰요. 바닥 고리 두 개가 겹치게 해요.';
    else if(open)hint='심지 위예요. 둥근 꼭지를 아래로 내려 덮개의 틈을 조절해요.';
    else if(!m.gap)hint='밀폐했어요. 시간이 지나면서 산소와 불꽃이 어떻게 달라지나요?';
    else if(m.gap<.2)hint='작은 틈으로 공기가 들어오지만 소비량을 따라가지 못해요. 틈을 더 바꿔 보세요.';
    else hint=save.notes[0]?'밀폐하려면 덮개를 0 mm까지 내려요.':'1초 이상 같은 틈을 유지하고 놓아 불꽃을 살펴요.';
    if(save.ready)hint='세 조건을 모두 기록했어요. 산소가 회복돼도 꺼진 불꽃이 다시 켜지지 않는 까닭을 찾아요.';
  }else if(q===products){
    const j=sector(pos,bottles,.102),depth=Math.max(0,collar-pos.y);
    line=(m.i<0?'시료 밖':m.i?'연소 후':'연소 전')+' · '+(m.ready?'석회수 '+(m.cloudy?'뿌옇게 변함':'맑음'):m.i<0?'탐침 높이 '+h:'안정화 '+Math.round(m.seconds/probeDelay*100)+'%');
    note=m.ready?'냉각판 '+p.temperature+' °C · '+(m.mg>0?'물방울이 맺혀요':'물방울이 없어요'):
      '삽입 '+gfmt(j<0?0:depth*200)+' mm · 냉각판 '+p.temperature+' °C';
    extra=m.ready?'두 병의 냉각판 온도를 같게 맞춰요':
      '시료 35 °C · A 연소 전 · B 연소 후';
    if(m.i>=0&&!p.speed)hint='측정 시간이 멈췄어요. 배속을 선택해요.';
    else if(m.i>=0)hint=!m.ready?'감지 구멍이 시료 속에 들어왔어요. 탐침의 값이 안정될 때까지 기다려요.':
      save.mixed?'냉각판 온도가 다릅니다. 두 기록 중 한 온도로 맞춰 다른 병을 다시 재요.':
      save.ready?'냉각판 온도를 바꾸면 물방울은 어떻게 될까요? 다이얼을 돌려요.':'주황 꼭지를 125 mm 이상 올리면 탐침 몸통을 잡고 다른 병으로 옮길 수 있어요.';
    else if(j>=0)hint='입구 위예요. 탐침을 높이 58~79 mm까지 내려 감지 구멍을 넣어요.';
    else hint=pos.y<collar?'주황 꼭지를 125 mm 이상 올리세요. 옆으로 움직일 때는 몸통을 잡아요.':'탐침 몸통을 병 입구까지 옮기고 꼭지를 내려요. 위에서 보면 맞추기 쉬워요.';
  }else{
    line='조명 '+wattLabel(m)+' / 10 W · 1시간 CO₂ '+m.emissions.toFixed(2)+' g';
    note='석탄 '+gfmt(m.coal)+' · 태양광 '+gfmt(m.photovoltaic)+' · 풍력 '+gfmt(m.turbine)+' W';
    extra=m.slots.map((s,i)=>'접점 '+(i+1)+' '+(names[s]??'비었음')).join(' · ');
    if(falling)hint='발전기가 내려가고 있어요.';
    else if(held)hint=names[p.selected]+' · 높이 '+h+' · 발전기 바닥을 원형 접점에 맞춰요.';
    else if(save.mixed)hint='바람과 햇빛의 세기를 같게 맞춰요. 양쪽에 태양광이 있으면 판의 각도도 같게 해요.';
    else if(m.slots.includes(null))hint='발전기 받침을 황동 접점으로 옮겨요. 기구를 바꾸려면 먼저 빈 곳에 내려놓아요.';
    else if(m.wind>=25&&m.slots.includes('Wind'))hint='바람이 너무 세서 풍력 발전기가 멈췄어요. 풍속을 낮춰요.';
    else if(!m.target)hint='공급 전력이 부족해요. 풍속, 햇빛과 발전판의 기울기를 바꿔 보세요.';
    else hint=save.ready?'조명에 쓰인 전력량은 같아요. 두 구성의 배출량은 어떻게 달랐나요?':'10 W에 도달했어요. 같은 날씨로 다른 발전기 조합도 찾아요.';
  }
  if(save.entries.every(Boolean)&&save.comparisons.some(v=>!v)){
    hint=q===bell?'아래 양초와 알코올 비교 실험에서 두 물질이 탈 때의 공통점을 찾아요.':'아래 섞기 전과 후 비교 실험에서 두 조합을 모두 관찰해요.';
  }
  return {line,note,extra,hint:info||hint};
}
async function mount(canvas,q,options={}){
  const flat=q===specimens;
  const bench=await createMatterWorkshop(canvas,new T.Box3(vec(-1.52,0,-1.21),vec(1.52,flat?1.06:1.68,1.185)),
    {direction:flat?vec(0,9.42,4.473):q===grid?vec(.37,7.003,7.18):vec(.4,4.21,8.36),station:true,
     padding:1.008,minZoom:.092,minPolar:.015,maxPolar:1.557,minAzimuth:-Math.PI,maxAzimuth:Math.PI,
     boardY:flat?.915:1.31});
  const {camera,cameraRig:rig,scene}=bench;
  bench.renderer.shadowMap.enabled=false;
  let kit;
  try{kit=await combustionKit(bench,q);}
  catch(e){bench.dispose([scene.getObjectByName('AnalysisStation')]);throw e;}
  const lab=combustionTrial(q,options),targets=[],assists=[],highlights={};
  // Some grips are nested in the moving body. Keep just the nearest
  // clickable ancestor and do not clone its already unique material.
  for(const root of kit.roots)root.traverse(m=>{
    if(!m.isMesh)return;
    let parent=m;
    while(parent&&parent!==root&&!kit.parts.includes(parent))parent=parent.parent;
    if(!parent||parent===root)return;
    const id=parent.name;
    m.userData.part=id;targets.push(m);
    if(m.material?.emissive)(highlights[id]??=[]).push(m.material);
  });
  for(const handle of kit.parts){
    if(['Lift','Tilt'].includes(handle.name)){
      const radius=flat?.078:.095;
      bench.addGrabHitbox(handle,radius*2,radius*1.57,radius*2,handle.name,assists);
    }
  }
  const board=bench.createWallBoard(0,1.08,-1.277,3.022,.59),read=liveInstrument(canvas);
  const events=new AbortController(),event={signal:events.signal};
  const plane=new T.Plane(),hit=vec(),offset=vec();
  let grip,slider,last,notify,previous,priorText,priorHint,next=0,index=0;
  function shiftGrip(d){
    if(!grip)return;
    const {pos,p}=lab.state;
    if(grip.id==='Tilt')lab.preview('tilt',p.tilt+d*80);
    else if(grip.id==='Temperature')lab.preview('temperature',p.temperature+d*35);
    else lab.move(pos.x,pos.z,pos.y+d);
    next=0;
  }
  const unbind=bindSafePointerController(canvas,rig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    // A larger touch target should not steal a visible piece of another tool.
    pickMiss(ray){
      const hit=ray.intersectObjects(assists,false)[0];
      if(hit)return {part:hit.object.userData.part,point:hit.point,hit};
    },
    onItemDown({part:id,point},ray,e){
      if(slider)finish(true);
      if(!lab.begin(id))return {mode:'orbit'};
      const {p,pos}=lab.state,rect=canvas.getBoundingClientRect();
      const origin=vec(pos.x,pos.y+deck,pos.z);
      grip={id,rect,x:e.clientX,y:e.clientY,down:e.timeStamp,origin,base:p.tilt,temp:p.temperature,
        lift:clamp(rect.height*.317,103,195)};
      offset.copy(origin).sub(point);
      plane.setFromNormalAndCoplanarPoint(vec(0,1,0),point);
      bench.setHighlights(highlights,id);canvas.dataset.pickedItem=id;
    },
    onItemMove(ray,e,dx,dy,paired){
      if(!grip)return;
      const {id,x,y,lift}=grip,X=e.clientX-x,Y=e.clientY-y;
      if(!grip.moved&&Math.hypot(X,Y)<1.5)return;
      grip.vertical=touchLiftGesture(grip,e,paired);
      grip.moved=true;
      if(id==='Tilt'){lab.preview('tilt',grip.base+(X-Y)*90/lift);return;}
      if(id==='Temperature'){lab.preview('temperature',grip.temp+(X-Y)*35/lift);return;}
      if(id==='Lift'||e.altKey||grip.vertical){shiftGrip(-dy/lift);return;}
      if(!ray.ray.intersectPlane(plane,hit))return;
      hit.add(offset);lab.move(hit.x,hit.z,lab.state.pos.y);
    },
    onItemAdjust(dx,dy){shiftGrip(-dy/(grip?.lift??151));},
    onTilt(direction,e){shiftGrip((e.type==='wheel'?-direction:direction)*.08);},
    onItemUp(cancelled){
      if(!grip)return;
      lab.finish(cancelled);grip=null;
      bench.showHand(null);bench.setHighlights(highlights,null);delete canvas.dataset.pickedItem;next=0;
    },
  });
  function update(a){
    if(!notify)return;
    const p=a.p;
    // Limit UI changes to visible precision. The integrator retains the
    // unrounded quantities, even when the rendered reading is stationary.
    const stamp=[JSON.stringify(p.items),p.selected,p.speed,p.wind,p.tilt,p.light,p.temperature,
      p.fire?.oxygen.toFixed(2),p.fire?.fuel.toFixed(1),p.fire?.lit,p.lines?.join(','),q===products?p.seconds:null].join('|');
    if(previous===stamp)return;
    previous=stamp;notify(JSON.parse(JSON.stringify(p)));
  }
  function finish(cancelled){
    if(!slider)return;
    slider=null;lab.finish(cancelled);update(lab.state);next=0;
  }
  function cancel(){unbind.cancel();finish(true);next=0;}
  let clearNotes;
  function command(key,value){
    cancel();lab.operate(key,value);
    if(key==='clear'&&q!==grid)clearNotes?.();
    update(lab.state);
  }
  canvas.addEventListener('keydown',e=>{
    if(grip||slider||e.altKey||e.metaKey||e.ctrlKey)return;
    const {p,pos}=lab.state;
    const axes={ArrowUp:'z',ArrowDown:'z',ArrowLeft:'x',ArrowRight:'x',PageUp:'y',PageDown:'y',e:'y',q:'y'};
    const k=axes[e.key];
    if(k){
      const dir=['PageUp','e','ArrowRight','ArrowDown'].includes(e.key)?1:-1;
      command(k,Math.round(pos[k]*mmPerUnit(q))+dir*(e.shiftKey?1:10));
    }else if(e.key==='Enter'||e.key===' '){if(!e.repeat)command('observe');}
    else if(q===grid&&['1','2','3'].includes(e.key))command('select',Object.keys(p.items)[Number(e.key)-1]);
    else return;
    e.preventDefault();e.stopPropagation();
  },event);
  window.addEventListener('keydown',e=>{
    if(slider&&e.key==='Escape'){
      e.stopImmediatePropagation();e.preventDefault();finish(true);
    }
  },{...event,capture:true});
  window.addEventListener('blur',()=>finish(true),event);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)finish(true);last=undefined;
  },event);
  function animate(now){
    const dt=document.hidden?0:clamp((now-(last??now))/1000,0,.5);last=now;
    lab.advance(dt);
    const a=lab.state;
    kit.render(a,dt);
    if(grip){
      const {pos}=a,tool=kit.parts.find(g=>g.name===grip.id);
      const hand=['Temperature','Tilt','Lift'].includes(grip.id)?tool.getWorldPosition(vec()):
        vec(pos.x,deck+pos.y,pos.z).sub(offset);
      bench.showHand({x:hand.x+.054,y:hand.y+.073,z:hand.z+.047,pose:'grab'});
    }
    if(now>=next){
      const {line,note,extra,hint}=viewText(a),summary=[line,note,extra].join(' · ');
      if(summary!==priorText){
        priorText=summary;read(line);
        board(summary,(c,w,h)=>drawBoard(c,w,h,lessons[q][0],[line,note,extra]));
        options.onLiveReading?.(summary);
      }
      if(hint!==priorHint){priorHint=hint;options.onHint?.(hint);}
      update(a);next=now+(grip?66:109);
    }
    bench.renderer.render(scene,camera);
  }
  function resetCamera(){cancel();index=0;rig.reset();}
  function view(x,y,z,distanceRatio,polar,azimuth=.01){
    rig.reset();rig.setView({targetWorld:{x,y,z},distanceRatio,polar,azimuth});
  }
  function closeView(){
    cancel();
    const {pos,p}=lab.state,i=index++%3,y=deck+pos.y;
    if(q===specimens){
      if(i===0)view(pos.x,y,pos.z,.242,.031);
      if(i===1)view(pos.x,.17,pos.z,.232,1.04,.42);
      if(i===2)view(0,.16,0,.846,.047);
    }else if(q===bell){
      if(i===0)view(candle.x,.431,candle.z,.263,1.31,.167);
      if(i===1)view(pos.x,y+.084,pos.z,.351,1.476,-.18);
      if(i===2)view(.01,.636,0,.968,.081);
    }else if(q===products){
      const side=pos.x<0?-1:1;
      if(i===0)view(side*.418,.592,-.274,.346,1.11,-side*.147);
      if(i===1)view(side*.737,.166,.926,.289,.74,.149);
      if(i===2)view(side*1.22,.337,-.875,.265,1.125,-side*.342);
    }else{
      if(i===0)view(pos.x,p.selected==='Wind'?.82:.432,pos.z,.38,1.067,.326);
      if(i===1)view(pos.x,.154,pos.z,.35,.856,-.877);
      if(i===2)view(0,.379,-.935,.655,1.028,-.482);
    }
  }
  function reset(keep){
    resetCamera();previous=priorText=priorHint=last=undefined;
    if(keep)lab.reposition();else {lab.reset();clearNotes?.();}
    bench.showHand(null);bench.setHighlights(highlights,null);update(lab.state);
  }
  return experimentLoop(bench,animate,()=>lab.active()||kit.active?.(),()=>{last=undefined;},{
    connectNotes(fn){clearNotes=fn;},
    connectAnalysis(fn){notify=fn;previous=undefined;update(lab.state);},
    startInput(key){
      cancel();if(!lab.begin(key))return false;
      slider=key;return true;
    },
    preview(key,v){if(slider===key){lab.preview(key,v);update(lab.state);}},
    finishInput:finish,configure:command,
    eyeLevel(){cancel();index=0;view(0,flat?.28:.748,0,.984,1.354);},
    topView(){cancel();index=0;view(0,.293,0,.99,.033);},
    resetCamera,closeView,newTrial:()=>reset(true),resetApparatus:()=>reset(false),
    dispose(){events.abort();unbind();kit.dispose?.();bench.dispose(kit.roots);},
  });
}
export const mountG6CombChange3D=(canvas,options)=>mount(canvas,'material-change',options);
export const mountG6CombOxygen3D=(canvas,options)=>mount(canvas,'oxygen-cover',options);
export const mountG6CombProducts3D=(canvas,options)=>mount(canvas,'products',options);
export const mountG6CombImpact3D=(canvas,options)=>mount(canvas,'air-impact',options);
