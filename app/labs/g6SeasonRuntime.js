import * as T from 'three';
import {lessons,radiantTrial} from '../physics/g6Term2AUnit3d.js';
import * as season from '../physics/seasonBench.js';
import {clockLabel,latitudeName,degree as r,bearing,clampSky as clamp} from '../physics/earthMotion.js';
import {heatPanel,dragHeat,heatKeys} from './g6HeatingAngle3dRuntime.js';
import {timeRail,arcPosition} from './g6Observatory.js';
import {seasonKit,sensor} from './g6SeasonKit.js';
import {createMatterWorkshop,drawBoard} from './matterUnit3dRuntime.js';
import {bindSafePointerController, touchLiftGesture,createResourceBag} from './labPhysicsBench3d.js';
import {liveInstrument} from './benchTools.js';
import {experimentLoop} from './experimentLoop.js';

const vec=(x,y,z)=>new T.Vector3(x,y,z);
const up=vec(0,1,0),front=vec(0,0,1);
const movable=id=>['Earth','Tilted','Straight'].includes(id);
const pole=id=>id.startsWith('Pole');
const pin=id=>id.startsWith('Site');
const hot=id=>id==='Lamp'||id==='Extend'||id==='Needle';
function solarPanel(a){
  const {p}=a,m=season.measure(p);
  const line=clockLabel(p.value)+' · 자 '+p.radius.toFixed(1)+' cm · '+(m.aligned?'허용 범위':'끝을 맞춰요');
  const note=p.parameter+' cm 막대 · 예시 기온 '+season.airC(p.value).toFixed(1)+' °C · 그림자는 '+bearing(m.shadowBearing)+'쪽 · 눈금 차이 '+m.gap.toFixed(1)+' cm';
  const time='각도기 '+m.calculated.toFixed(1)+'° · '+(m.aligned?'태양 고도 '+m.altitude.toFixed(1)+'°':'자의 방향 '+p.azimuth.toFixed(1)+'°');
  let hint=lessons[a.q][1];
  if(!season.atHour.includes(p.value))hint='이 시각도 측정할 수 있어요. 네 시각을 비교할 때는 8시, 12시, 14시, 16시에 맞춰요.';
  else if(a.valid)hint='고리가 그림자 끝에서 허용 범위 안에 있어요. 시간 손잡이를 옮겨 그림자가 어떻게 바뀌는지 살펴봐요.';
  if(a.saved.mixed)hint='막대 높이가 다른 기록이 있어요. 높이를 같게 해서 다시 재요.';
  if(a.saved.ready)hint='그림자가 가장 짧은 때와 예시 기온이 가장 높은 때가 같은지 비교해요.';
  return {line,note,time,hint:a.info||hint};
}
function wheelPanel(a){
  const {p,q,saved,falling,held}=a,i=p.selected,g=p.items[i];
  const wheel=season.onWheel(g),s=season.solarReading(p);
  const tag=season.which(i)+' · '+g.tilt+'° · '+latitudeName(p.latitude);
  const when=!wheel?'고리 밖':wheel.station==null?'계절 사이':season.names[wheel.station];
  let line=when+' · '+(!p.lit?'소등':s?'낮 '+season.dayText(s.minutes):'자유 배치');
  let note=tag+' · '+clockLabel(p.minute);
  let time='태양을 향하는 쪽을 찾아요.';
  if(s){
    note+=' · '+s.meridian+' '+s.altitude.toFixed(1)+'°';
    time='현재 고도 '+s.elevation.toFixed(1)+'° · '+(s.phase||'일출 '+clockLabel(s.riseMinute)+' · 일몰 '+clockLabel(s.setMinute));
  }
  let hint=lessons[q][1];
  if(!p.lit)hint='전등이 꺼졌어요. 전구 옆 빨간 스위치를 눌러요.';
  else if(falling)hint='지구본이 내려가고 있어요. 탁자에 닿은 뒤에 기록해요.';
  else if(movable(held)){
    const target=season.place(g.x,g.z),landing=season.onWheel(target);
    hint=season.blocked(p.items,i,target)||(landing?.station!=null?season.names[landing.station]+' 자리에 놓을 수 있어요.':
      landing?'계절 사이의 위치예요.':'지구본을 놓을 위치를 찾아요. 고리 밖에도 둘 수 있어요.');
    line=season.which(i)+' · 바닥에서 '+(a.height-season.deck).toFixed(2)+' m';
  }else if(!s)hint='지구본을 옮겨 계절 고리 위에 놓으세요. 고리 안팎의 위치는 기록하지 않아요.';
  else if(p.latitude!==37.5)hint='다른 위도의 낮 길이를 살펴보세요. 비교 기록은 북위 37.5°에서 모아요.';
  else if(g.tilt!==23.5&&(q==='daylength'||g.tilt!==0))hint='붉은 꼭지를 기울여요. '+(q==='daylength'?'비교 각도는 23.5°예요.':'0°와 23.5°에서 두 계절을 비교해요.');
  else if(wheel.station==null)hint='두 계절 사이도 관찰할 수 있어요. 비교하려면 지구본을 둥근 자리에 놓아요.';
  else if(saved.ready)hint=q==='daylength'?'네 계절의 기록을 모았어요. 남중 고도와 낮 길이를 함께 비교해요.':'기록을 다 모았어요. 기울기에 따른 남중 고도와 낮 길이의 변화를 설명해 보세요.';
  return {line,note,time,hint:a.info||hint};
}

async function mount(canvas,q,options={}){
  const heat=q===season.lighting,dial=q===season.gnomon;
  const bench=await createMatterWorkshop(canvas,new T.Box3(vec(-1.49,0,-1.26),vec(1.49,heat?1.61:dial?1.52:1.18,1.24)),
    {direction:heat?vec(.51,4.23,8.16):dial?vec(0,10,3.2):vec(0,7.47,6.2),station:true,
     padding:1.03,minZoom:.131,minPolar:.037,maxPolar:1.566,minAzimuth:-Math.PI,maxAzimuth:Math.PI,
     boardY:heat?1.375:undefined});
  const {camera,cameraRig:rig,scene}=bench,bag=createResourceBag();
  const kit=await seasonKit(bench,q);
  const lab=heat?radiantTrial(options.initialValue,options.onChange):season.makeSeasonTrial(q,options);
  const targets=[],highlights={},get=id=>kit.parts.find(o=>o.name===id);
  for(const root of kit.roots){
    root.traverse(m=>{if(m.material)bag.track(m.material);});
    bench.preparePart(root,null,targets,highlights);
  }
  for(const obj of kit.parts){
    bench.preparePart(obj,obj.name,targets,highlights);
    const radius=obj.name==='Needle'?.04:pole(obj.name)?.065:pin(obj.name)?.032:obj.name==='Cursor'?.064:0;
    if(radius)bench.addGrabHitbox(obj,radius*2,radius*1.35,radius*2,obj.name,targets);
  }
  // Avoid a second, incongruent sun from the generic workshop lighting.
  bench.renderer.shadowMap.enabled=false;
  const board=bench.createWallBoard(0,heat?1.353:dial?1.293:1.026,-1.30,2.915,.537);
  const read=liveInstrument(canvas);
  const events=new AbortController(),eventOptions={signal:events.signal};
  const plane=new T.Plane(),hit=vec(),offset=vec();
  let drag,slider,last,notify,previous,priorText,priorHint,next=0,index=0;
  function screen(v,rect){
    const p=v.clone().project(camera);
    return new T.Vector2(rect.left+(1+p.x)*rect.width/2,rect.top+(1-p.y)*rect.height/2);
  }
  function shiftGrip(d){
    if(!drag)return;
    const {id}=drag,a=lab.state;
    if(movable(id)){
      const g=a.p.items[a.p.selected];
      drag.lift=clamp(a.height+d,season.deck,1.07);lab.move(g.x,g.z,drag.lift);
    }else if(id==='Rod')lab.preview('parameter',a.p.parameter+Math.sign(d));
    else if(id==='Lamp'||id==='Extend')lab.aim(a.arm.angle,a.arm.distance+d*.6);
    else if(pole(id))lab.preview('tilt',a.p.items[a.p.selected].tilt+Math.sign(d)*.5);
  }
  const unbind=bindSafePointerController(canvas,rig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part:id,point},ray,e){
      if(slider)finish(true);
      if(!lab.begin(id))return {mode:'orbit'};
      const rect=canvas.getBoundingClientRect(),a=lab.state;
      const origin=get(id).getWorldPosition(vec());
      drag={id,rect,x:e.clientX,y:e.clientY,down:e.timeStamp,origin,arm:a.arm,i:a.selected,base:a.p?.parameter,
        site:a.p?.latitude};
      offset.copy(origin).sub(point);
      const normal=hot(id)?front:up;
      plane.setFromNormalAndCoplanarPoint(normal,point);
      if(id==='Sun'||pole(id)){
        drag.anchor=screen(origin,rect);
        const g=pole(id)?a.p.items[a.p.selected]:null;
        drag.path=id==='Sun'?Array.from({length:97},(_,j)=>[480+j*5,screen(arcPosition(480+j*5),rect)]):
          Array.from({length:141},(_,j)=>{
            const tilt=(j-70)/2,b=tilt*r;
            const head=vec(g.x+season.lever*Math.sin(b),season.deck+season.pivot+season.lever*Math.cos(b),g.z);
            return [tilt,screen(head,rect)];
          });
      }
      bench.setHighlights(highlights,id);canvas.dataset.pickedItem=id;
    },
    onItemMove(ray,e,dx,dy,paired){
      if(!drag)return;
      const {id,x,y,rect}=drag,X=e.clientX-x,Y=e.clientY-y;
      if(!drag.moved&&Math.hypot(X,Y)<2)return;
      drag.vertical=touchLiftGesture(drag,e,paired);
      drag.moved=true;
      if(drag.path){
        let best=Infinity,value;
        const point=drag.anchor.clone().add(new T.Vector2(X,Y));
        for(const [n,spot] of drag.path){
          const d=spot.distanceToSquared(point);
          if(d<best){best=d;value=n;}
        }
        lab.preview(id==='Sun'?'value':'tilt',value,true);return;
      }
      if(id==='Rod'){lab.preview('parameter',drag.base-Y*60/rect.height);return;}
      if(pin(id)){lab.preview('latitude',drag.site-Y*245/rect.height,true);return;}
      if(movable(id)&&(e.altKey||drag.vertical)){shiftGrip(-dy/146);return;}
      if(!ray.ray.intersectPlane(plane,hit))return;
      hit.add(offset);
      if(id==='Time')lab.preview('value',480+480*clamp(hit.x/timeRail.length+.5,0,1),true);
      if(id==='Cursor')lab.handleRuler(hit.x,hit.z+.08);
      if(movable(id))lab.move(hit.x,hit.z,drag.lift??.19);
      if(hot(id))dragHeat(lab,drag,hit.x,hit.y);
    },
    onItemAdjust(dx,dy){shiftGrip(-dy/146);},
    onTilt(direction,e){shiftGrip((e.type==='wheel'?-direction:direction)*.078);},
    onItemUp(cancel){
      if(!drag)return;
      const {id,moved}=drag;drag=null;
      lab.finish(cancel);
      if(!cancel&&!moved){
        if(id==='Light')lab.operate('light');
        else if(id==='Power')lab.operate('power');
        else if(id.startsWith('Plate'))lab.operate('plate',Number(id.at(-1)));
      }
      bench.showHand(null);bench.setHighlights(highlights,null);delete canvas.dataset.pickedItem;next=0;
    },
  });

  function update(a){
    if(!notify)return;
    const state=heat?a:a.p,key=JSON.stringify(state);
    if(key!==previous){previous=key;notify(heat?state:{...state,items:state.items?.map(m=>({...m}))});}
  }
  function finish(cancel){
    if(!slider)return;
    slider=null;lab.finish(cancel);update(lab.state);next=0;
  }
  function cancel(){
    unbind.cancel();finish(true);next=0;
  }
  function command(key,v){
    cancel();lab.operate(key,v);update(lab.state);
  }
  function keydown(e){
    if(drag||slider||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
    if(heat){if(!heatKeys(e,lab))return;}
    else if(e.key==='Enter'||e.key===' '){if(!e.repeat)command('observe');}
    else if(dial&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){
      const step=lab.state.p.value/240;
      command('value',240*(e.key==='ArrowRight'?Math.floor(step)+1:Math.ceil(step)-1));
    }else return;
    e.preventDefault();e.stopPropagation();next=0;
  }
  canvas.addEventListener('keydown',keydown,eventOptions);
  window.addEventListener('keydown',e=>{
    if(slider&&e.key==='Escape'){
      e.stopImmediatePropagation();e.preventDefault();finish(true);
    }
  },{...eventOptions,capture:true});
  window.addEventListener('blur',()=>finish(true),eventOptions);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)finish(true);last=undefined;
  },eventOptions);
  function animate(now){
    const dt=(now-(last??now))/1000;last=now;
    if(!document.hidden)lab.advance(Math.max(0,Math.min(.5,dt)));
    const a=lab.state;
    kit.render(a);
    if(drag&&movable(drag.id)){
      const g=a.p.items[a.p.selected];
      bench.showHand({x:g.x+.121,y:a.height+.36,z:g.z+.077,pose:'grab'});
    }
    if(now>=next){
      const {line,note,time,hint}=heat?heatPanel(a):dial?solarPanel(a):wheelPanel(a);
      const summary=[line,note,time].join(' · ');
      if(summary!==priorText){
        priorText=summary;read(line);
        board(summary,(c,w,h)=>drawBoard(c,w,h,lessons[q][0],[line,note,time]));
        options.onLiveReading?.(summary);
      }
      if(hint!==priorHint){priorHint=hint;options.onHint?.(hint);}
      update(a);
      next=now+(heat?98:60);
    }
    bench.renderer.render(scene,camera);
  }
  function resetCamera(){cancel();index=0;rig.reset();}
  function view(x,y,z,distanceRatio,polar,azimuth=.01){
    rig.reset();rig.setView({targetWorld:{x,y,z},distanceRatio,polar,azimuth});
  }
  function siteView(a){
    // Sight from the side of the observer, stepping around the lamp and
    // neighbouring globe. Reject a ray through the brass mount itself.
    const {p,height}=a,i=p.selected,g=p.items[i];
    const ball=vec(g.x,height+season.pivot,g.z),target=ball.clone().add(vec(0,.061,0));
    const mark=get('Site'+i).localToWorld(vec(0,.027,0));
    const normal=mark.clone().sub(ball).normalize();
    const frame=get(q==='daylength'?'Earth':i?'Straight':'Tilted').getObjectByName('Meridian');
    const other=p.items[1-i];
    const obstacles=[vec(0,season.deck+season.pivot,season.Z)];
    if(other)obstacles.push(vec(other.x,season.deck+season.pivot,other.z));
    const distanceRatio=.276,distance=rig.state.homeDistance*distanceRatio;
    const candidates=[];
    for(const polar of [.683,.89,1.09,1.27,1.425,1.548]){
      for(let n=-10;n<10;n++){
        const azimuth=n*Math.PI/10;
        if(Math.abs(Math.cos(azimuth))<.39)continue;
        const v=vec().setFromSphericalCoords(1,polar,azimuth);
        const eye=target.clone().addScaledVector(v,distance);
        const path=new T.Line3(eye,target);
        const clearance=Math.min(...obstacles.map(c=>c.distanceTo(path.closestPointToPoint(c,true,vec()))));
        const aim=normal.dot(eye.clone().sub(mark).normalize());
        const penalty=Math.max(0,.54-clearance)*4+(eye.z< -1.24?2:0);
        const score=aim-penalty+.07*v.z-.12*Math.abs(polar-1.24);
        candidates.push({polar,azimuth,score,eye});
      }
    }
    candidates.sort((a,b)=>b.score-a.score);
    const ray=new T.Raycaster();
    const best=candidates.find(({eye})=>{
      ray.set(eye,mark.clone().sub(eye).normalize());ray.far=eye.distanceTo(mark)-.018;
      return ray.intersectObject(frame,true).length===0;
    })??candidates[0];
    view(target.x,target.y,target.z,distanceRatio,best.polar,best.azimuth);
  }
  function closeView(){
    cancel();const i=index++%3;
    const a=lab.state;
    if(dial){
      const {tip}=season.measure(a.p);
      const yaw=(90-a.p.azimuth)*r;
      view(...[[tip.x,.133,tip.z-.08,.224,.061,Math.atan2(Math.sin(yaw),Math.cos(yaw))],[0,.173,-.08,.715,.087],[0,.153,1.044,.786,.533]][i]);
    }else if(heat){
      const s=sensor(a.selected);
      if(i===0)view(s.x,.173,s.z,.261,.193);
      if(i===1){
        // A straight view from behind the rail keeps the lamp on the far
        // side of the scale. Include both arcs and all three rear readouts.
        const frame=Math.max(.941,1.807/camera.aspect);
        const distance=frame/(2*Math.tan(camera.fov*r/2));
        view(0,.45,-.686,distance/rig.state.homeDistance,1.456,Math.PI);
      }
      if(i===2)view(0,.15,.52,.717,.711);
    }else{
      const m=a.p.items[a.p.selected],y=a.height+season.pivot;
      if(i===0)siteView(a);
      if(i===1)view(m.x,y+.127,m.z,.258,1.36,m.z<season.Z?.664:0);
      if(i===2)view(0,.182,season.Z,.975,.083);
    }
  }
  let clearPractice;
  function reset(keep){
    resetCamera();previous=priorText=priorHint=last=undefined;
    if(keep){if(heat)lab.operate('new');else lab.reposition();}
    else {lab.reset();clearPractice?.();}
    bench.showHand(null);bench.setHighlights(highlights,null);
    update(lab.state);
  }
  return experimentLoop(bench,animate,()=>heat?lab.active:lab.active(),()=>{last=undefined;},{
    connectPractice(fn){clearPractice=fn;},
    connectSeason(fn){notify=fn;previous=undefined;update(lab.state);},
    startInput(key){
      cancel();if(!lab.begin(key))return false;
      slider=key;return true;
    },
    preview(key,v){if(slider===key){lab.preview(key,v);update(lab.state);}},
    finishInput:finish,configure:command,
    eyeLevel(){cancel();index=0;view(0,heat?.52:dial?.33:.389,0,.985,1.321);},
    resetCamera,closeView,newTrial:()=>reset(true),resetApparatus:()=>reset(false),
    dispose(){events.abort();unbind();bag.dispose();bench.dispose(kit.roots);},
  });
}

export const mountG6SeasonShadow3D=(canvas,options)=>mount(canvas,'solar-shadow',options);
export const mountG6SeasonHeating3D=(canvas,options)=>mount(canvas,'heating-angle',options);
export const mountG6SeasonAxis3D=(canvas,options)=>mount(canvas,'axis-tilt',options);
export const mountG6SeasonDaylength3D=(canvas,options)=>mount(canvas,'daylength',options);
