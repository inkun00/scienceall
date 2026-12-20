import * as T from 'three';
import { lessons } from '../physics/g6Term1BUnit3d.js';
import * as sky from '../physics/earthMotion.js';
import { createMatterWorkshop,drawBoard } from './matterUnit3dRuntime.js';
import { observatoryKit,timeRail,arcPosition } from './g6Observatory.js';
import { drawChart,brightStar,nearby } from './g6SkyChart.js';
import { bindSafePointerController, touchLiftGesture,createResourceBag } from './labPhysicsBench3d.js';
import { liveInstrument } from './benchTools.js';
import { experimentLoop } from './experimentLoop.js';
export { mountG6PlantCells3D,mountG6PlantRoots3D,mountG6PlantStems3D,
  mountG6PlantLeaves3D,mountG6PlantFlower3D } from './g6Plant3dRuntime.js';

const point=(x,y,z)=>new T.Vector3(x,y,z);
const up=point(0,1,0),flat=new T.Plane(up,-.533);
function report(a){
  const {q,p,saved,held,dropping}=a,{value:v,parameter:n}=p;
  let line,detail,more,hint=lessons[q][1],caption='';
  if(q==='sun-path'){
    const s=sky.sunPath(v/60,n/100);
    line=sky.clockLabel(v)+' · 그림자 '+sky.bearing(s.shadowBearing)+'쪽 '+(100*s.length).toFixed(1)+' cm';
    detail='태양 '+sky.bearing(s.azimuth)+'쪽 · 막대 '+n+' cm · 태양 고도 '+s.altitude.toFixed(1)+'°';
    more='태양 방위 '+s.azimuth.toFixed(1)+'° · 그림자 '+s.shadowBearing.toFixed(1)+'°';
    if(held==='Rod')hint='막대를 위아래로 끌어 길이를 바꿔요. 같은 높이에서 시간에 따른 그림자를 비교하세요.';
    else if(!sky.sighting(q,v,n))hint='중간 시간의 그림자를 자유롭게 재 보세요. 손잡이의 양 끝과 가운데가 비교 시각이에요.';
  }else if(q==='star-path'){
    const angle=sky.starAngle(v/60),star=nearby(p);
    line=sky.clockLabel(v)+' 경과 · 알타이르 '+sky.bearing(sky.southStar(v/60).azimuth)+'쪽 · 북쪽 반시계 '+angle.toFixed(1)+'°';
    detail='조준점 근처 · '+star.name+' · 고도 '+star.sky.altitude.toFixed(1)+'°';
    more='천구의 북극에서 '+(90-star.star.dec).toFixed(2)+'° · '+(p.trails?'별 자취 표시':'별 자취 숨김');
    caption=detail+' · '+more+' · 작은 금색 점이 북극성이에요. 청록색 원 중심이 천구의 북극이에요.';
    if(held==='Sky')hint='북쪽을 향해 본 별판이에요. 반시계로 돌리면 시간이 흐르고 시계 방향은 되감기예요.';
  }else if(q==='day-night'){
    const m=sky.village(v/4,n,p.lamp);
    line=m.time+' · '+m.phase+(p.lamp?' · '+(100*m.light).toFixed(1)+'%':'');
    detail=sky.latitudeName(n)+' · '+(p.lamp?'태양 고도 '+m.altitude.toFixed(1)+'°':'빛이 없어 낮밤을 판정할 수 없어요');
    more='정오에서 '+(v/4).toFixed(2)+'° · 맑은 날의 직달광 모형';
    if(!p.lamp)hint='전원을 켜야 지구가 어느 쪽을 향하는지 관찰할 수 있어요.';
    else if(held==='Village')hint='마을 표식을 위로 끌면 북쪽으로, 아래로 끌면 남쪽으로 옮겨요.';
    else if(!sky.sighting(q,v,n))hint='해가 뜨거나 지는 경계 근처예요. 마을이 밝은 쪽과 어두운 쪽에 충분히 들어가도록 돌려요.';
  }else{
    const s=sky.seasonAt(v,n),star=brightStar(s);
    const hour=n===24?'자정':n+'시';
    const name=s.station===null?'계절 사이':sky.stationNames[s.i];
    const scale=p.mode==='scale',bench=p.mode==='bench';
    const ratio=sky.solidScale(v,p.mode,p.focus,p.zoom);
    line=p.off?'공전 고리 밖':name;
    detail=p.off?'지구의를 다시 공전 고리에 올려요.':
      '춘분부터 약 '+Math.round(s.day)+'일 · '+s.sky;
    more=scale?'실제 비율 · '+(p.focus==='earth'?'지구':'태양')+' 중심 '+ratio.zoom.toFixed(1)+'배':
      bench?'실험 모형 · 크기 과장':'궤도 관찰 · 천체 크기 과장';
    if(!p.off){
      more+=' · '+hour+' '+(star.altitude<0?star.name+' 지평선 아래':s.sky+(s.station==null?' 쪽':''));
      caption=hour+' · '+s.sky+'의 '+star.name+' · 고도 '+star.altitude.toFixed(1)+'° · 방위 '+star.azimuth.toFixed(1)+'°'+(star.altitude<0?' · 지평선 아래라 보이지 않아요.':'');
    }else caption='지구의를 고리에 놓으면 관측지의 밤하늘이 열려요.';
    if(p.off)hint='탁자나 궤도 사이에 놓았어요. 날짜를 비교하려면 지구의를 공전 고리에 올려요.';
    else if(dropping)hint='지구의가 놓일 때까지 기다려요.';
    else if(scale)hint='작은 원은 천체 위치 표시예요. 지구와 태양을 선택하고 거리 배율을 올려 실제 크기 차이를 확인해요.';
    else if(bench)hint='고리를 따라 지구의를 옮겨요. 고리 밖에도 놓을 수 있어요. 계절의 네 눈금이 관측 위치예요.';
  }
  if(saved.ready&&!held&&!dropping&&!p.off&&p.lamp&&p.mode!=='scale')hint='비교 기록을 모았어요. 다른 조건도 관찰하거나 퀘스트 답을 확인하세요.';
  if(saved.mixed)hint='비교 조건이 달라요. '+(q==='sun-path'?'막대 높이를':q==='day-night'?'마을의 위도를':'밤하늘을 본 시각을')+' 같게 두고 다른 기록을 다시 재요.';
  if(a.feedback)hint=a.feedback;
  return {line,detail,more,hint,caption};
}

async function mount(canvas,q,options={}){
  const sun=q==='sun-path',star=q==='star-path',day=q==='day-night',orbit=q==='orbit';
  const bench=await createMatterWorkshop(canvas,new T.Box3(point(-1.49,0,-1.27),point(1.49,star?1.985:orbit?1.15:1.61,1.27)),
    {direction:point(0,star?2.85:day?3.16:sun?8.2:10,star?8:day?7.8:sun?5.14:2.68),station:true,
      padding:orbit?1.06:1.02,minZoom:.118,minPolar:.036,maxPolar:1.568,
      minAzimuth:orbit?-Math.PI:-1.44,maxAzimuth:orbit?Math.PI:1.44,boardY:1.38});
  const {scene,camera,cameraRig:rig}=bench,targets=[],highlights={},bag=createResourceBag();
  const board=sun||day?bench.createWallBoard(0,1.38,-1.29,2.98,.59):null;
  const landscape=scene.children.filter(m=>!m.isLight);
  const {background,fog}=scene;
  const kit=await observatoryKit(bench,q);
  const view=sky.createObservatory(q,options);
  for(const obj of [kit.root,kit.space]){
    obj.traverse(m=>{if(m.material)bag.track(m.material);});
    bench.preparePart(obj,null,targets,highlights);
  }
  for(const part of kit.parts)bench.preparePart(part,part.name,targets,highlights);
  const get=name=>kit.parts.find(m=>m.name===name);
  // Workshop lamps must not cast a second shadow on a calibrated sundial
  // or brighten the hemisphere facing away from the demonstration lamp.
  if(!star)bench.renderer.shadowMap.enabled=false;
  let inSpace=null;
  function surroundings(p){
    const space=orbit&&p.mode!=='bench';
    if(inSpace===space)return;
    inSpace=space;
    for(const m of landscape)m.visible=!space;
    scene.background=space?kit.sky:background;
    scene.backgroundIntensity=space?.53:1;
    scene.fog=space?null:fog;
  }
  const plane=new T.Plane(),hit=point(),delta=point();
  const readout=liveInstrument(canvas);
  const events=new AbortController();
  let drag,chart,notify,previous,lastUI,lastText,lastHint,pan,nextReading=0,closeIndex=0,lastMap;
  function pixel(p,rect=canvas.getBoundingClientRect()){
    const a=p.clone().project(camera);
    return new T.Vector2(rect.left+(1+a.x)*rect.width/2,rect.top+(1-a.y)*rect.height/2);
  }
  function polarHeading(ray){
    const face=get('Sky');
    if(!ray.ray.intersectPlane(plane,hit))return;
    const p=face.worldToLocal(hit);
    if(Math.hypot(p.x,p.y)<.073)return;
    return Math.atan2(p.y,p.x);
  }
  function adjust(height){
    if(!drag)return;
    const {p,model}=view.state;
    if(drag.id==='Earth'&&p.mode==='bench'){
      drag.lift=sky.clampSky(model.y+height,.16,1.18);
      view.setEarth(model.x,model.z,drag.lift);
    }else if(drag.id==='Rod'||drag.id==='Village'){
      view.parameter(sky.clampSky(p.parameter+Math.sign(height),sun?10:-65,sun?40:65));
    }
  }
  const unbind=bindSafePointerController(canvas,rig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part:id,point:contact},ray,e){
      if(slider)finishSlider(true);
      if(!view.begin(id))return {mode:'orbit'};
      const {p,model}=view.state;
      const rect=canvas.getBoundingClientRect();
      drag={id,rect,x:e.clientX,y:e.clientY,down:e.timeStamp,start:p.value,parameter:p.parameter,progress:p.value};
      canvas.dataset.pickedItem=id;
      const obj=get(id);
      delta.copy(obj.getWorldPosition(point())).sub(contact);
      plane.setFromNormalAndCoplanarPoint(up,contact);
      if(id==='Sky'){
        plane.setFromNormalAndCoplanarPoint(point(0,0,1).transformDirection(obj.matrixWorld),obj.getWorldPosition(point()));
        drag.angle=polarHeading(ray);
      }
      if(id==='Sun'){
        drag.origin=pixel(arcPosition(p.value));
        drag.arc=Array.from({length:97},(_,j)=>pixel(arcPosition(480+5*j),rect));
      }
      if(id==='Earth'&&p.mode!=='bench'&&ray.ray.intersectPlane(flat,hit)){
        const r=sky.solidScale(p.value,p.mode,p.focus,p.zoom);
        drag.offset=point(r.ex,.533,r.ez).sub(hit);
      }
      if(id==='Earth'&&p.mode==='bench')drag.source=model;
      if(id==='Globe'){
        const pos=obj.getWorldPosition(point());
        drag.diameter=Math.max(60,pixel(pos,rect).distanceTo(pixel(pos.clone().add(point(.533,0,0).applyQuaternion(camera.quaternion)),rect))*2);
      }
      bench.setHighlights(highlights,id);
    },
    onItemMove(ray,e,dx,dy,paired){
      if(!drag)return;
      const {id,rect,x,y,start}=drag,dX=e.clientX-x,dY=e.clientY-y;
      if(!drag.moved&&Math.hypot(dX,dY)<2)return;
      drag.vertical=touchLiftGesture(drag,e,paired);
      drag.moved=true;
      if(id==='Earth'){
        const {p}=view.state;
        if(p.mode==='bench'){
          if(e.altKey||drag.vertical){adjust(-dy/146);return;}
          if(!ray.ray.intersectPlane(plane,hit))return;
          hit.add(delta);view.setEarth(hit.x,hit.z,drag.lift??.531);return;
        }
        if(p.mode==='scale'&&p.zoom>0){
          view.setValue(start+360*dX/Math.max(148,rect.width*.79));return;
        }
        if(!drag.offset||!ray.ray.intersectPlane(flat,hit))return;
        hit.add(drag.offset);
        if(Math.hypot(hit.x,hit.z)>.14)view.setValue(Math.atan2(-hit.z,hit.x)/sky.degree);
      }else if(id==='Time'){
        if(!ray.ray.intersectPlane(plane,hit))return;
        const fraction=sky.clampSky((hit.x+delta.x)/timeRail.length+.5,0,1);
        view.setValue(day?Math.min(1439,fraction*1440):star?fraction*360:480+fraction*480,true);
      }else if(id==='Sun'){
        const pos=drag.origin.clone().add(new T.Vector2(dX,dY));
        let distance=Infinity,best=0;
        drag.arc.forEach((t,i)=>{
          const d=pos.distanceToSquared(t);
          if(d<distance){best=i;distance=d;}
        });
        view.setValue(480+best*5,true);
      }else if(id==='Rod')view.parameter(sky.clampSky(drag.parameter-dY*76/rect.height,10,40));
      else if(id==='Globe')view.setValue(start+dX*720/drag.diameter);
      else if(id==='Village')view.parameter(sky.clampSky(drag.parameter-dY*245/rect.height,-65,65));
      else if(id==='Sky'){
        const angle=polarHeading(ray);
        if(drag.angle!==undefined&&angle!==undefined){
          const step=angle-drag.angle;
          drag.progress=sky.clampSky(drag.progress+Math.atan2(Math.sin(step),Math.cos(step))/sky.degree*60/sky.starAngle(1),0,360);
          view.setValue(drag.progress,true);
        }
        drag.angle=angle;
      }
    },
    onItemAdjust(dx,dy){adjust(-dy/146);},
    onTilt(direction,e){adjust((e.type==='wheel'?-direction:direction)*.076);},
    onItemUp(cancelled){
      if(!drag)return;
      const lamp=drag.id==='Lamp'&&!cancelled&&!drag.moved;
      view.finish(cancelled);
      if(lamp)view.control('lamp');
      delete canvas.dataset.pickedItem;
      drag=null;nextReading=0;
      bench.showHand(null);bench.setHighlights(highlights,null);
    },
  });
  function head(a){
    return JSON.stringify({...a.p,held:a.held,dropping:a.dropping,feedback:a.feedback,ready:a.saved.ready,mixed:a.saved.mixed});
  }
  function updateUi(a){
    const ui=head(a);
    if(lastUI!==ui){
      lastUI=ui;notify?.({...a.p});
    }
  }
  function animate(now){
    view.advance((now-(previous??now))/1000);previous=now;
    const a=view.state;
    surroundings(a.p);
    if(pan){
      if(!rig.state.panOffset.equals(pan.offset)||a.p.mode!==pan.mode)pan=null;
      else{
        const position=target(a);
        if(pan.position.distanceToSquared(position)>1e-7){
          rig.setView({targetWorld:position});pan.offset.copy(rig.state.panOffset);pan.position.copy(position);
        }
      }
    }
    kit.render(a);
    if(drag&&drag.source){
      const m=a.model;
      bench.showHand({x:m.x+.062,y:m.y+.141,z:m.z+.042,pose:'grab'});
    }
    updateUi(a);
    if(now>=nextReading||!view.active()){
      const {line,detail,more,hint,caption}=report(a);
      const message=[line,detail,more].join(' · ');
      if(lastText!==message){
        readout(line);
        board?.(message,(c,w,h)=>drawBoard(c,w,h,lessons[q][0],[line,detail,more]));
        options.onLiveReading?.(message);lastText=message;
      }
      if(lastHint!==hint){lastHint=hint;options.onHint?.(hint);}
      if(chart){
        const key=[a.p.value,a.p.parameter,a.p.off!==null,a.p.lines,a.p.trails,...a.p.reticle].join('|');
        if(key!==lastMap){
          lastMap=key;
          drawChart(chart.getContext('2d'),chart.width,q,a.p);
          chart.nextElementSibling.textContent=caption;
        }
      }
      nextReading=now+70;
    }
    bench.renderer.render(scene,camera);
  }
  let slider;
  function finishSlider(cancel){
    if(!slider)return;
    slider=null;view.finish(cancel);nextReading=0;updateUi(view.state);
  }
  function cancel(){
    unbind.cancel();finishSlider(true);nextReading=0;
  }
  window.addEventListener('keydown',e=>{
    if(slider&&e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();finishSlider(true);
    }
  },{signal:events.signal,capture:true});
  window.addEventListener('blur',()=>finishSlider(true),{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finishSlider(true);},{signal:events.signal});
  function resetCamera(){
    pan=null;closeIndex=0;rig.reset();
    if(orbit&&view.state.p.mode==='scale')view.control('zoom',0);
  }
  function target(a){
    if(a.p.mode==='bench')return point(a.model.x,a.model.y,a.model.z);
    const r=sky.solidScale(a.p.value,a.p.mode,a.p.focus,a.p.zoom);
    return point(r.ex,.533,r.ez);
  }
  function closeView(){
    const a=view.state;
    const index=closeIndex++%3;
    pan=null;
    if(orbit&&a.p.mode==='scale'){
      view.control('focus',index===1?'sun':'earth');
      view.control('zoom',index===2?0:100);rig.reset();return;
    }
    const centre=orbit?target(a):null;
    const views=sun?[[0,.149,-.08,.59,.078],[0,.229,-.074,.359,1.19],[0,.16,1.067,.777,.565]]:
      star?[[0,.968,-.124,.326,1.15],[0,.973,-.12,.594,1.19],[0,.15,.749,.873,.42]]:
      day?[[.423,.74,-.124,.502,1.31],[-.885,.67,-.124,.406,1.31],[.04,.74,-.124,.836,.075]]:
      [[centre.x,centre.y,centre.z,a.p.mode==='bench'?.159:.172,1.3],
       [0,a.p.mode==='bench'?.348:.533,0,.215,.795],[0,a.p.mode==='bench'?.371:.533,0,a.p.mode==='bench'?.78:1.05,.072]];
    const [x,y,z,distanceRatio,polar]=views[index];
    rig.setView({azimuth:.016,polar,distanceRatio,targetWorld:{x,y,z}});
    if(orbit&&!index)pan={mode:a.p.mode,position:centre,offset:rig.state.panOffset.clone()};
  }
  const command=fn=>(...args)=>{cancel();return fn(...args);};
  function configure(key,value){
    view.control(key,value);
    if(key==='mode'||key==='focus'){
      rig.reset();closeIndex=0;pan=null;
    }
    if(key==='zoom')pan=null;
    updateUi(view.state);
  }
  function reset(keep){
    cancel();pan=null;closeIndex=0;lastText=lastHint=lastMap=lastUI=previous=undefined;
    bench.showHand(null);bench.setHighlights(highlights,null);rig.reset();
    if(keep)view.reposition();else view.reset();
    updateUi(view.state);
  }
  return experimentLoop(bench,animate,view.active,()=>{previous=undefined;},{
    configure:command(configure),
    changeBy:command((key,amount)=>configure(key,view.state.p[key]+amount)),
    connectSky(fn,el){notify=fn;chart=el;lastUI=lastMap=null;updateUi(view.state);},
    startInput:command(key=>{
      if(key==='value'&&view.state.p.off)return false;
      if(!view.begin(key==='aim'?'Finder':key==='zoom'?'Zoom':'Scale'))return false;
      slider=key;return true;
    }),
    preview(key,value){
      if(key!==slider)return;
      if(key==='aim')view.aim(...value);
      else view.preview(key,value);
      updateUi(view.state);
    },
    finishInput:finishSlider,
    closeView:command(closeView),resetCamera:command(resetCamera),
    eyeLevel:command(()=>{pan=null;closeIndex=0;rig.setView({azimuth:.03,polar:orbit?.934:1.377,distanceRatio:.94,targetWorld:{x:0,y:star?.952:day?.73:.46,z:0}});}),
    newTrial:()=>reset(true),resetApparatus:()=>reset(false),
    dispose(){events.abort();unbind();bag.dispose();bench.dispose([kit.root,kit.space]);},
  });
}

export const mountG6EarthSunPath3D=(canvas,options)=>mount(canvas,'sun-path',options);
export const mountG6EarthStarPath3D=(canvas,options)=>mount(canvas,'star-path',options);
export const mountG6EarthDayNight3D=(canvas,options)=>mount(canvas,'day-night',options);
export const mountG6EarthOrbit3D=(canvas,options)=>mount(canvas,'orbit',options);
