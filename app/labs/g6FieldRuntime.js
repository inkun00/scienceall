import * as T from 'three';
import {town,rain,river,plan,inventories,dimensions,materials,clamp,round,zones,near,catchment} from '../physics/fieldEvidence.js';
import {surveyLab} from '../physics/fieldSurvey.js';
import {lessons} from '../physics/g6Term2BUnit3d.js';
import {createMatterWorkshop} from './matterUnit3dRuntime.js';
import {bindSafePointerController,touchLiftGesture} from './labPhysicsBench3d.js';
import {experimentLoop} from './experimentLoop.js';
import {liveInstrument} from './benchTools.js';
import {followWaterline} from './g6RainStation.js';
import {surveyKit} from './g6FieldKit.js';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const axes=['x','y','z'];
const dial={Azimuth:'angle',Boundary:'garden'};
const taps=['StaffA','StaffB','Valve'];
const rest={Thermometer:[.198,.277,.172,.126],Survey:[.163,.18,.311,-.014],Lens:[.254,.084,.251,0],
  Tester:[.123,.74,.123,.359],Temp:[.619,.253,.276,.116],Sprayer:[.402,.14,.112,.045]};
const litres=v=>round(v)+' L';
function report(lab){
  const {s}=lab,{q,selected:id,cfg,scope,lens,probe,ir,run,flow,saved}=s;
  const guide=lessons[q][1],name=materials[id],temp=s.temperature.toFixed(1)+' °C';
  let line,note,hint=guide;
  if(q===town){
    line=(ir.zone>=0?zones[ir.zone]:ir.edge?'경계가 섞임':'조사구 밖')+' · '+temp;
    note=cfg.hour+'시 · 높이 '+ir.height+' cm · 측정 원 지름 '+ir.diameter+' cm';
    hint=ir.edge?'측정 원에 다른 표면도 들어왔어요. 원 전체가 한 곳에 닿게 옮기세요.':
      ir.zone<0?guide:!s.steady?'온도계 표시가 멈출 때까지 지켜봐요.':
      '세 곳의 온도 중 어디가 가장 높나요? 나무 그늘의 온도와 비교해요.';
    if(saved.mixed&&ir.zone>=0)hint='수첩에 다른 시각이나 높이가 있어요. 조건을 맞춰 그 장소를 다시 재요.';
  }else if(q===rain){
    const percent=s.tray==='Garden'?cfg.garden:0;
    line=s.tray?'정원 '+percent+'% · 포장 '+(100-percent)+'%':'바닥을 시험 틀에 올려요';
    note='강우 설정 '+cfg.amount+' L · 정원판의 흙 '+cfg.garden+'%';
    const covers=near(catchment(s.pose.Sprayer,percent).coverage,1);
    if(s.tray)hint=covers?'초록 스위치를 누르면 비가 내려요. 주황 손잡이를 끌어 정원 넓이를 바꿀 수도 있어요.':
      '강우 장치가 비켜났어요. 틀에 다 담기려면 분사구를 가운데로 옮기세요. 밖으로 나간 빗물도 볼 수 있어요.';
    if(run){
      const state=run.stopped?'중단':flow.done?'측정 끝':run.paused||s.held||s.adjust?'잠시 멈춤':'강우 시험 중';
      line=state+' · 눈금통 '+litres(flow.collected);
      note='도착 '+litres(flow.caught)+' · 침투 '+litres(flow.infiltrated)+' · 유출 '+litres(flow.runoff);
      if(flow.missed>.00001)note+=' · 틀 밖 '+litres(flow.missed);
      if(run.stopped)hint='중단한 양으로는 비교하지 않아요. 새 시험을 시작하세요.';
      else if(run.paused)hint='비를 멈췄어요. 이어서 내리거나 시험을 중단할 수 있어요.';
      else if(!flow.done)hint='방울이 바닥에 닿고, 수로를 지나 눈금통에 모일 때까지 기다려요.';
      else if(covers)hint='정원 비율을 바꾸거나 바닥을 바꿔요. 같은 강우량에서 유출량이 줄어드는지 살펴보세요.';
    }
    if(saved.mixed&&flow?.done)hint='서로 다른 강우량이 수첩에 있어요. 한 설계를 골라 다른 쪽과 같은 양으로 시험해요.';
  }else if(q===river){
    if(id==='Survey'){
      line=scope.index<0?'자동 레벨 · '+cfg.angle+'°':'표척 '+(scope.index?'B':'A')+' · '+scope.metres.toFixed(3)+' m';
      note='기기 높이 '+(s.pose.Survey.y/.20).toFixed(3)+' m · 표척 방향 '+scope.angles.map(n=>Math.round(n)+'°').join(' / ');
      hint=!scope.level?'삼각대를 두 표척 앞 네모난 터로 옮겨요. 주황 나사를 돌리거나 표척을 눌러 조준해요.':
        '자동 레벨은 수평을 봐요. 표척 A와 B를 각각 누르거나 나사를 돌려 검은 선에 걸린 눈금을 읽어요.';
      if(saved.mixed)hint='두 눈금을 읽을 때 삼각대의 위치나 높이가 달랐어요. 같은 자리에서 두 표척을 다시 겨냥해요.';
      else if(saved.notes[0]&&saved.notes[1])note+=' · 높이 차 '+(saved.notes[0].metres-saved.notes[1].metres).toFixed(2)+' m';
    }else if(id==='Tester'){
      line=(probe.wet?'물속':probe.depth?'얕게 잠김':'공기 중')+' · '+temp;
      note='잠긴 길이 '+probe.cm+' cm · 실험 시간 10배';
      hint=!probe.over?'하천 위로 탐침을 옮긴 뒤 높이를 내려 은색 끝을 물에 담가요.':
        !probe.wet?'두 번째 손가락이나 높이 조절로 탐침을 더 내려요. 끝에서 1.2 cm 이상 잠기면 기록해요.':
        !s.steady?'물속에서 온도계가 안정될 때까지 기다려요.':'수온 하나로 물이 깨끗한지 판단할 수 있을까요?';
    }else{
      line=lens.focused?'돋보기 · '+lens.gain.toFixed(2)+'배':'돋보기 · 거리 조정';
      note='모래와 간격 '+lens.height+' cm · '+(lens.centre?'발자국 중심':'주변 관찰');
      hint=!lens.centre?'손잡이를 끌어 발자국의 갈래가 모인 부분을 확대해요.':!lens.focused?
        '높이를 조절해 돋보기를 모래에서 2.5~5.45 cm 떨어뜨려요.':'앞쪽과 뒤쪽의 발가락 자국을 세어 봐요. 이것만으로 새의 종류를 확정할 수는 없어요.';
    }
  }else{
    const a=s.proposal;
    line=a.ready?'공동 조사안 완성':a.mixed?'문제와 증거 확인':a.wrong?'칸의 이름 확인':'마을 회의 · '+a.entries.filter(Boolean).length+'/5';
    note=a.entries.slice(1,4).filter(Boolean).join(' · ')||'위쪽 세 칸에 기구·자료·동료를 놓아요';
    if(a.stack)hint='물건이 겹쳤어요. 한 칸에 하나씩 남기고 다른 것을 옆으로 옮겨요.';
    else if(a.wrong)hint='칸에 적힌 종류를 확인해요. 왼쪽에 기구, 가운데에 자료, 오른쪽에 동료를 놓아요.';
    else if(a.mixed)hint='이 기구로 선택한 문제의 자료를 얻을 수 있을까요? 우량계는 내린 비의 양을 재요.';
    else if(a.ready)hint='제안서를 읽고 각 동료가 어떤 자료를 보탤지 이야기해요.';
    else if(a.ids.every(Boolean))hint='마을에서 조사할 문제와 내가 맡을 일을 골라 제안서를 완성하세요.';
  }
  if(saved.ready&&q!==plan&&!(q===rain&&lab.flowing())&&!s.held&&!s.adjust&&!s.status)
    hint='비교 기록을 모았어요. 다른 조건을 시험하거나 퀘스트 답을 확인해요.';
  if(s.status)hint=s.status;
  if(s.held){
    const p=s.pose[id];
    note=name+' · 좌우 '+Math.round(p.x*100)+' · 앞뒤 '+Math.round(p.z*100)+' · 높이 '+Math.round(p.y*100);
    hint=q===rain&&run&&!flow.done?'들고 있는 동안은 강우가 멈춰요. 취소하면 원래 자리로 돌아가요.':
      '끌어서 옮기고 놓아요. 두 번째 손가락으로 높이를 바꾸거나 Esc로 잡기를 취소해요.';
  }
  if(s.adjust==='garden')line='정원 '+cfg.garden+'% · 포장 '+(100-cfg.garden)+'%';
  return {line,note,hint};
}

export async function mountSurvey(canvas,q,options={}){
  const ids=inventories[q],bank=q===river;
  const bench=await createMatterWorkshop(canvas,new T.Box3(vec(-1.61,-.06,-1.221),vec(1.61,q===rain?1.353:.953,1.207)),{
    direction:q===rain?vec(.881,6.16,7.817):vec(.093,9.551,bank?5.008:4.3),station:true,padding:1.006,
    minZoom:.074,minPolar:.012,maxPolar:q===rain?Math.PI/2:Math.PI/2-.0002,minAzimuth:-Math.PI,maxAzimuth:Math.PI,
  });
  const {scene,camera,cameraRig:rig}=bench;
  let kit;
  try{kit=await surveyKit(bench,q);}
  catch(error){bench.dispose([scene.getObjectByName('TownSurvey')]);throw error;}
  const lab=surveyLab(q,options.initialValue,options.onChange);
  const {s}=lab;
  const targets=[],assists=[],highlights={};
  for(const {id,obj,w,h,d,y} of kit.parts){
    obj.traverse(m=>{
      if(!m.isMesh)return;
      m.userData.part=id;
      if(!targets.includes(m))targets.push(m);
      if(m.material?.emissive)(highlights[id]??=[]).push(m.material);
    });
    const size=w?[w,h,d,y]:rest[id];
    if(size){
      bench.addGrabHitbox(obj,size[0],size[1],size[2],id,assists);
      assists.at(-1).position.y=size[3];
    }
  }
  const read=liveInstrument(canvas),events=new AbortController(),event={signal:events.signal};
  const plane=new T.Plane(),offset=vec(),hit=vec();
  let trackLevel,grip,slider,last,notify,stamp,priorText,priorHint,next=0,index=0;
  const position=()=>s.pose[s.selected];
  function update(){
    if(!notify)return;
    const {x,y,z}=position(),{min,max,mx,mz}=dimensions(q,s.selected);
    const show={selected:s.selected,held:s.held,adjust:s.adjust,x:Math.round(x*100),y:Math.round(y*100),z:Math.round(z*100),
      mx:Math.floor(mx*100),mz:Math.floor(mz*100),min:Math.round(min*100),max:Math.floor(max*100),
      ...s.cfg,probe:s.probe,lens:s.lens,scope:s.scope,ir:s.ir,tray:s.tray,run:s.run,flow:s.flow,proposal:s.proposal,
      progress:round(s.progress,2),temperature:round(s.temperature,1),steady:s.steady};
    const key=JSON.stringify(show);
    if(key!==stamp){
      stamp=key;
      if(show.run)show.run={...show.run};
      notify(show);
    }
  }
  function raise(d){
    if(!grip)return;
    const k=dial[grip.id];
    if(k){
      grip.value=clamp(grip.value+d*(k==='angle'?145:100),k==='angle'?-180:0,k==='angle'?180:100);
      lab.preview(k,grip.value);
    }else if(s.held)lab.move({...position(),y:position().y+d});
    grip.height=true;next=0;
  }
  const unbind=bindSafePointerController(canvas,rig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    pickMiss(ray){
      const h=ray.intersectObjects(assists,false)[0];
      if(h)return {part:h.object.userData.part,point:h.point,hit:h};
    },
    onItemDown({part:id,point},ray,e){
      if(slider)finish(true);
      if(s.held&&s.held!==id)lab.release();
      const r=canvas.getBoundingClientRect();
      grip={id,x:e.clientX,y:e.clientY,down:e.timeStamp,lift:clamp(r.height*.37,115,198)};
      if(dial[id]){
        lab.begin(dial[id]);grip.value=s.cfg[dial[id]];
      }else if(ids.includes(id)){
        if(!s.held)lab.grab(id);
        offset.copy(position()).sub(point);
        plane.setFromNormalAndCoplanarPoint(vec(0,1,0),point);
      }
      bench.setHighlights(highlights,id);canvas.dataset.pickedItem=id;next=0;
    },
    onItemMove(ray,e,dx,dy,paired){
      if(!grip)return;
      const {id,x,y,lift}=grip;
      if(!grip.moved&&Math.hypot(e.clientX-x,e.clientY-y)<2.5)return;
      grip.vertical=touchLiftGesture(grip,e,paired,950);grip.moved=true;
      if(dial[id]){raise((dx-dy)/lift);return;}
      if(!s.held)return;
      if(e.altKey||grip.vertical){raise(-dy/lift);return;}
      if(!ray.ray.intersectPlane(plane,hit))return;
      hit.add(offset);
      const up=q===plan?.291:q===rain&&id!=='Sprayer'?.59:-1;
      hit.y=grip.height?position().y:Math.max(position().y,up);
      lab.move(hit);
    },
    onItemAdjust(dx,dy){raise(-dy/(grip?.lift??158));},
    onTilt(dir,e){raise((e.type==='wheel'?-dir:dir)*.05);},
    onItemUp(cancelled){
      if(!grip)return;
      const {id,moved}=grip;grip=null;
      if(dial[id])lab.commit(cancelled);
      else if(taps.includes(id)){
        if(!cancelled&&!moved){
          if(id==='Valve')operate(s.flow&&!s.flow.done&&!s.run.stopped?'pause':'start');
          else lab.aim(id==='StaffA'?0:1);
        }
      }else lab.release(cancelled);
      bench.showHand(null);bench.setHighlights(highlights,null);delete canvas.dataset.pickedItem;next=0;
      update();
    },
  });
  function start(key){
    cancelInput();
    if(axes.includes(key)){if(!s.held)lab.grab(s.selected);}
    else {if(s.held)lab.release();if(!lab.begin(key))return false;}
    slider=key;return true;
  }
  function preview(key,v){
    if(slider!==key||!Number.isFinite(v))return;
    if(axes.includes(key))lab.move({...position(),[key]:v/100});
    else lab.preview(key,v);
    next=0;update();
  }
  function finish(cancel=false){
    if(!slider)return;
    if(!axes.includes(slider))lab.commit(cancel);
    else if(cancel)lab.release(true);
    slider=null;next=0;update();
  }
  function cancelInput(){unbind.cancel();finish(true);next=0;}
  function cancel(){cancelInput();lab.release(true);update();}
  let clearSheet;
  function operate(key,v){
    if(key==='drop')lab.release();
    if(key==='hold'&&!s.held){
      lab.grab(s.selected);
      const p=position();
      lab.move({...p,y:p.y+(q===rain||q===plan?.381:.10)});
    }
    if(key==='select'&&s.selected!==v){lab.release();lab.select(v);}
    if(key==='observe'){lab.release();lab.observe();}
    if(key==='clear'){lab.release(true);lab.clear();}
    if(key==='start'){lab.release();lab.startRain(v);}
    if(key==='pause'||key==='stop')lab.pause(key==='stop');
    if(key==='aim'){lab.release();lab.aim(v);}
    next=0;update();
  }
  function command(key,v){
    if(axes.includes(key)||Object.hasOwn(s.cfg,key)){
      if(start(key)){preview(key,v);finish();}
    }else if(key==='cancel')cancel();
    else{cancelInput();operate(key,v);}
  }
  canvas.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||grip||slider)return;
    const moves={ArrowUp:'z',ArrowDown:'z',ArrowLeft:'x',ArrowRight:'x',PageUp:'y',PageDown:'y',KeyE:'y',KeyQ:'y'};
    const k=moves[e.code];
    if(k){
      const d=['PageUp','KeyE','ArrowRight','ArrowDown'].includes(e.code)?1:-1;
      command(k,Math.round(position()[k]*100)+d*(e.shiftKey?1:10));
    }else if(e.key==='Enter'||e.key===' '){
      if(!e.repeat)command(s.held?'drop':e.key==='Enter'?'observe':'hold');
    }else if(ids[Number(e.key)-1])command('select',ids[Number(e.key)-1]);
    else return;
    e.preventDefault();e.stopPropagation();
  },event);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(slider||s.held)){
      e.preventDefault();e.stopImmediatePropagation();cancel();
    }
  },{...event,capture:true});
  window.addEventListener('blur',cancel,event);
  window.addEventListener('pagehide',()=>{cancel();lab.persist();},event);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancel();lab.persist();}last=undefined;
  },event);
  function animate(now){
    const dt=document.hidden?0:clamp((now-(last??now))/1000,0,.15);
    last=now;lab.step(dt);kit.render(s);
    if(trackLevel&&!trackLevel(s.flow?.collected??0))trackLevel=null;
    if(grip&&s.held){
      const h=vec().copy(position()).sub(offset);
      bench.showHand({x:h.x+.062,y:h.y+.089,z:h.z+.054,pose:'grab'});
    }
    if(now>=next){
      const {line,note,hint}=report(lab),message=line+' · '+note;
      if(message!==priorText){priorText=message;read(line);options.onLiveReading?.(message);}
      if(hint!==priorHint){priorHint=hint;options.onHint?.(hint);}
      update();next=now+(grip?61:100);
    }
    bench.renderer.render(scene,camera);
  }
  function view(x,y,z,distanceRatio,polar,azimuth=.01){
    trackLevel=null;rig.reset();rig.setView({targetWorld:{x,y,z},distanceRatio,polar,azimuth});
  }
  function resetCamera(){cancelInput();index=0;trackLevel=null;rig.reset();}
  function closeView(){
    cancelInput();
    const {x,y,z}=position(),i=index++%4;
    if(!i){
      const h={Tester:.585,Thermometer:.178,Sprayer:0,Garden:.092,Paving:.092}[s.selected]??.056;
      view(x,y+h,z,s.selected==='Sprayer'?.407:.236,bank&&s.selected==='Survey'?1.177:.341,.095);
    }else if(q===town){
      if(i===1)view(x,.038,z,.216,.694,-.112);
      if(i===2)view(x,y+.233,z,.117,.08);
      if(i===3)view(x,y/2,z,.607,1.259,.801);
    }else if(q===rain){
      if(i===1){
        rig.reset();trackLevel=followWaterline(canvas,rig);
        trackLevel(s.flow?.collected??0);
      }
      if(i===2)view(.181,.49,-.18,.686,1.19,.53);
      if(i===3)view(0,.45,-.33,.646,.22);
    }else if(q===river){
      const a=s.pose;
      if(i===1)view(a.Lens.x,a.Lens.y,a.Lens.z,.223,.021);
      if(i===2)view(a.Tester.x,a.Tester.y+.616,a.Tester.z,.181,.67);
      if(i===3)view(-.976,.331,-.61,.544,1.185,.131);
    }else{
      const id=ids[(i-1)*3+ids.indexOf(s.selected)%3],p=s.pose[id];
      view(p.x,p.y+.055,p.z,.211,.139);
    }
  }
  function reset(keep){
    cancel();resetCamera();lab.reset(keep?s.saved:null,keep);
    if(!keep)clearSheet?.();
    last=stamp=priorText=priorHint=undefined;
    bench.showHand(null);bench.setHighlights(highlights,null);update();
  }
  return experimentLoop(bench,animate,()=>lab.busy()||!!grip,()=>{last=undefined;},{
    connectWorksheet(fn){clearSheet=fn;},
    connectAnalysis(fn){notify=fn;stamp=undefined;update();},
    startInput:start,preview,finishInput:finish,configure:command,startRain:n=>command('start',n),
    eyeLevel(){cancelInput();index=0;view(0,.36,0,1.011,1.341);},
    topView(){cancelInput();index=0;view(0,.121,0,.98,.035);},
    resetCamera,closeView,newTrial:()=>reset(true),resetApparatus:()=>reset(false),
    dispose(){events.abort();cancel();unbind();lab.persist();bench.dispose([kit.root]);},
  });
}
