import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPlantBench } from '../physics/plantBench.js';
import { lessons,condensation,flowerSection } from '../physics/g6Term1BUnit3d.js';
import { createMatterWorkshop,drawBoard } from './matterUnit3dRuntime.js';
import { bindSafePointerController, touchLiftGesture,createResourceBag } from './labPhysicsBench3d.js';
import { liveInstrument } from './benchTools.js';
import { experimentLoop } from './experimentLoop.js';
import { assemblePlantKit } from './g6PlantKit.js';
import { paintPlantSection } from './g6PlantSections.js';

const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const trialTime=(fraction,minutes)=>{
  const n=Math.floor(minutes*fraction/5);
  return n>=60?Math.floor(n/60)+'시간 '+n%60+'분':n+'분';
};
function describe(q,a){
  const [,guide,labels]=lessons[q];
  const i=a.viewed,{held,rate}=a;
  let primary,detail,third,hint=guide;
  if(q==='cells'){
    const {magnification,light,clarity,width,visible,sharp,focus}=a.field;
    primary=magnification+'× · '+(labels[i]||'빈 재물대');
    detail='초점 '+(focus*100).toFixed(1)+' · 조명 '+Math.round(light*100)+'%';
    third='시야 '+width+' µm · '+(i<0?'표본 대기':light<=.08?'어두움':!visible?'시야 밖':sharp?'선명':'선명도 '+Math.round(clarity*100)+'%');
    if(i>=0)hint=light<=.08?'오른쪽 조명 손잡이를 돌려 빛을 비춰요.':!visible?
      '표본을 벗어났어요. 관찰창에서 재물대를 끌어오거나 중앙으로 맞춰요.':sharp?
      '접안렌즈에서 배율을 바꿔 보세요. 표본을 교체할 때 먼저 쓰던 슬라이드를 옆에 놓아요.':
      '회색 초점 손잡이로 맞추고 금색 미동 손잡이로 선명하게 해 보세요. 접안렌즈에서도 조절할 수 있어요.';
  }else if(q==='roots'||q==='leaves'){
    const roots=q==='roots';
    const lines=a.channels.map((c,index)=>{
      const label=(roots?'컵 ':'덮개 ')+'AB'[index];
      const value=roots?(100-c.loss).toFixed(1)+' mL':condensation(c.loss).count+'방울';
      const actual=roots?a.slots.indexOf(index):a.slots[index];
      const which=c.mixed?'혼합':c.who==null?'시작 전':labels[c.who];
      const done=c.t===5?'완료':actual<0&&c.t?'꺼냄':'';
      return label+' · '+value+' · '+trialTime(c.t,roots?360:60)+' · '+which+(done?' '+done:'');
    });
    [primary,detail]=lines;
    third=roots?'시작 100 mL · 비교 6시간':'3 mg / 방울 · 비교 1시간';
    if(a.channels.some(c=>c.mixed))hint='한 '+(roots?'컵':'덮개')+'에 두 조건이 섞였어요. 기록을 두고 새 시료로 다시 비교해요.';
    else if(a.channels.some(c=>c.t===5))hint='완료된 '+(roots?'컵':'덮개')+'은 이전 조건의 값을 보관해요. 새 시료로 바꾸면 다시 잴 수 있어요.';
    else if(a.progressing)hint=roots?'물 높이를 비교해요. 표본을 꺼낸 동안 그 컵의 시계가 멈춰요.':'손잡이를 잡고 덮개를 옮겨 보세요. 덮개를 벗기면 물방울을 그대로 두고 시계를 멈춰요.';
    if(!roots)third+=' · 응결 '+a.channels.map(c=>condensation(c.loss).liquid.toFixed(1)).join(' / ')+' mg';
  }else if(q==='stems'){
    primary='색소 높이 '+(a.height*100).toFixed(1)+' cm';
    detail='담근 시간 '+trialTime(a.elapsed,60)+' · '+(a.slots[0]===0?'색 물 속':'물 밖');
    third=i>=0?(a.elapsed===5?'통로가 붉어졌어요':'아직 단면까지 닿지 않았어요'):
      a.gap>.234?'돋보기를 낮춰요':'돋보기 중심을 줄기 끝에 맞춰요';
    if(i>=0&&a.slots[0]<0)hint='마른 단면을 관찰할 수 있어요. 줄기를 색 물에 담근 뒤 단면을 다시 비교해요.';
    else if(i<0)hint='돋보기 테두리를 잡고 줄기 끝 위에 놓아요. 간격이 크면 돋보기를 내려요.';
    else if(a.elapsed<5)hint='줄기 아래쪽에서 위쪽으로 올라가는 색소를 직접 추적하세요.';
  }else{
    primary=labels[i]||'토마토 표본 3점';
    detail=i>=0?flowerSection(i):'관찰대 가운데에 놓기';
    third=i>=0?'회전 '+Math.round(a.tools[a.ids[i]].yaw*180/Math.PI)+'° · 단면 확대':'순서는 자유예요';
    if(i>=0)hint='관찰대 테두리를 돌려 위치를 맞춰 보세요. 본 표본을 옆에 내려놓고 다른 단면과 비교해요.';
  }
  if(['stems','leaves','roots'].includes(q))third+=' · '+(rate?rate+'배속':'일시 정지');
  if(q==='leaves'&&a.saved.entries.every(Boolean)&&!a.saved.starch)hint='아래 빛과 녹말 비교 실험에서 한 잎만 가리고 두 잎을 검사해요.';
  if(q==='cells'&&a.saved.entries.every(Boolean)&&!a.saved.ready)hint='양파 표피를 100배 이상으로 선명하게 관찰해요.';
  if(a.saved.ready&&!a.channels.some(c=>c.mixed))hint='관찰 기록을 모았어요. 조건을 바꾸어 보거나 퀘스트 답을 확인하세요.';
  if(a.notice)hint=a.notice;
  if(held){
    const tool=held==='Lens'?'돋보기':q==='leaves'?'덮개 '+'AB'[a.ids.indexOf(held)]:held==='Stem'?'줄기':labels[a.ids.indexOf(held)];
    third=tool+' · '+(a.target>=0?'중심이 맞아요':'옮기는 중');
    hint='둘째 손가락이나 Q / E로 높이를 조절해요. Esc나 실험대 밖에서 놓으면 취소해요.';
  }
  return {lines:[primary,detail,third],hint};
}

async function mount(canvas,q,options={}){
  const model=(await new GLTFLoader().loadAsync('/models/g6-plant-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.58),vec(1.55,1.88,1.26)),
    {direction:vec(.19,5.63,6.8),station:true,padding:1,minZoom:.118,maxPolar:1.565});
  const board=bench.createWallBoard(0,1.525,-1.4,2.94,.65);
  const lab=createPlantBench(q,options);
  const targets=[],highlights={},bag=createResourceBag();
  const own=()=>model.traverse(m=>{
    if(m.geometry)bag.track(m.geometry);
    if(m.material)bag.track(m.material);
  });
  bench.scene.add(model);
  own();
  const kit=assemblePlantKit(bench,model,q,lab.state.ids);
  own();
  bench.preparePart(model,null,targets,highlights);
  for(const part of Object.values({...kit.tools,...kit.actions})){
    bench.preparePart(part,part.name,targets,highlights);
  }
  const marker=new THREE.Mesh(bag.track(new THREE.RingGeometry(.89,1,48)),
    bag.track(new THREE.MeshBasicMaterial({color:0xa1f9e7,side:THREE.DoubleSide,transparent:true,opacity:.92,depthWrite:false})));
  marker.rotation.x=-Math.PI/2;marker.visible=false;model.add(marker);
  const plane=new THREE.Plane(),hit=vec(),offset=vec();
  const readout=liveInstrument(canvas),listeners=new AbortController();
  let drag,view=0,notify,resetNotes,section,prevField,prevSection,previous,lastHint,lastReading,nextReadout=0;
  function adjust(dy,turn=0){
    if(!drag||drag.dial)return;
    const p=lab.state.tools[drag.id];
    if(!p)return;
    drag.moved=true;
    if(dy)drag.y=p.y+dy;
    lab.move(p.x,p.z,drag.y??p.y,p.yaw+turn);
  }
  function dial(delta){
    drag.turn+=delta;
    lab.rotate(drag.turn);
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point},ray,e){
      const a=lab.state;
      const table=part==='Turntable';
      const id=table?a.ids[a.viewed]:part;
      if(!id)return {mode:'orbit'};
      canvas.dataset.pickedItem=part;
      drag={id,table,dial:!a.tools[id],x:e.clientX,sy:e.clientY,down:e.timeStamp,moved:false,turn:0};
      if(drag.dial){lab.dial(id);return;}
      lab.hold(id);
      const p=a.tools[id];
      offset.set(p.x,p.y,p.z).sub(point);
      plane.setFromNormalAndCoplanarPoint(vec(0,1,0),point);
      bench.setHighlights(highlights,part);
    },
    onItemMove(ray,e,dx,dy,paired){
      if(!drag)return;
      const {id}=drag;
      if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.sy)<2)return;
      drag.vertical=touchLiftGesture(drag,e,paired);
      drag.moved=true;
      if(drag.dial){dial((dx-dy)/(id==='Turret'?54:164));return;}
      if(drag.table||e.shiftKey){adjust(0,(dx-dy)*.022);return;}
      if(e.altKey||drag.vertical){adjust(-dy/164);return;}
      if(!ray.ray.intersectPlane(plane,hit))return;
      hit.add(offset);
      lab.move(hit.x,hit.z,drag.y);
    },
    onItemAdjust(dx,dy){
      if(drag?.dial)dial((dx-dy)/(drag.id==='Turret'?54:164));
      else adjust(-dy/164,dx*.022);
    },
    onTilt(direction,e){adjust((e.type==='wheel'?-direction:direction)*.065);},
    onItemUp(cancelled){
      if(!drag)return;
      if(drag.dial){
        if(!cancelled&&!drag.moved&&!drag.turn){
          const a=lab.state;
          dial(drag.id==='Turret'?1:drag.id==='Lamp'?(a.config.light>.08?-1:.84):.05);
        }
        lab.releaseDial(cancelled);
      }else{
        if(drag.table&&!drag.moved&&!cancelled)adjust(0,Math.PI/6);
        lab.drop(cancelled);
      }
      delete canvas.dataset.pickedItem;
      drag=null;bench.showHand(null);bench.setHighlights(highlights,null);nextReadout=0;
    },
  });
  window.addEventListener('keydown',e=>{
    if(drag&&!drag.dial&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();adjust(0,e.key==='ArrowLeft'?-.13:.13);
    }
  },{signal:listeners.signal});
  function paintSection(a){
    if(!section)return;
    const i=a.viewed,stained=a.elapsed===5;
    const yaw=a.tools[a.ids[i]]?.yaw||0,key=[i,stained,yaw].join();
    if(key===prevSection)return;
    prevSection=key;
    section.hidden=i<0;
    const caption=i<0?(q==='stems'?'줄기 윗면에 돋보기를 맞춰요.':'표본 한 점을 가운데 관찰대에 올려요.'):
      q==='stems'?(stained?'둘레의 여러 통로에 붉은 색소가 보여요.':'단면까지 붉은 색소가 올라오지 않았어요.'):
      flowerSection(i)+' · 토마토의 세 칸과 가운데에 연결된 자리를 살펴요.';
    section.nextElementSibling.textContent=caption;
    section.setAttribute('aria-label',caption);
    if(i>=0)paintPlantSection(section.getContext('2d'),section.width,section.height,q,i,stained,yaw);
  }
  function animate(now){
    lab.step((now-(previous??now))/1000);previous=now;
    const a=lab.state;
    for(const [id,p] of Object.entries(a.tools)){
      const obj=kit.tools[id];
      obj.position.set(p.x,p.y,p.z);
      obj.rotation.y=p.yaw;
    }
    kit.render(a);
    marker.visible=!!a.held;
    if(a.held){
      const p=a.tools[a.held];
      bench.showHand({x:p.x-offset.x+.043,y:p.y-offset.y+.071,z:p.z-offset.z+.047,pose:'grab'});
      marker.position.set(p.x,a.target<0?.087:
        q==='cells'?.415:q==='flower-fruit'?.344:a.held==='Lens'?a.tools.Stem.y+.605:q==='leaves'?.107:.451,p.z);
      marker.material.color.setHex(a.target<0?0xffc663:0x59ffd0);
      marker.scale.setScalar(p.r);
    }
    if(notify){
      const key=JSON.stringify(a.field);
      if(prevField!==key){prevField=key;notify(a.field);}
    }
    paintSection(a);
    const {lines,hint}=describe(q,a);
    if(hint!==lastHint){lastHint=hint;options.onHint?.(hint);}
    if(now>=nextReadout||!lab.active()){
      const text=lines.join(' · ');
      if(lastReading!==text){
        board(text,(ctx,w,h)=>drawBoard(ctx,w,h,lessons[q][0],lines));
        readout(a.held?lines[2]:q==='roots'||q==='leaves'?lines[0].split(' · ').slice(0,2).join(' ')+' / '+lines[1].split(' · ').slice(0,2).join(' '):lines[0]);
        options.onLiveReading?.(text);lastReading=text;
      }
      nextReadout=now+80;
    }
    bench.renderer.render(bench.scene,bench.camera);
  }
  function closeView(){
    const at=(id,h,r=.24,polar=1.13)=>{
      const p=lab.state.tools[id];
      return [p.x,p.y+h,p.z,r,polar];
    };
    const views=q==='cells'?[[.039,.564,-.179,.298,1.25],[.369,.291,-.347,.222,.965],[-.94,.636,-.582,.321,1.08]]:
      q==='roots'?[at('Plant0',.134,.253),at('Plant1',.134,.253),[0,.248,-.22,.786,1.444]]:
      q==='leaves'?[at('Cover0',.436,.398),at('Cover1',.436,.398),[0,.648,-.38,.82,.41]]:
      q==='stems'?[at('Stem',.303,.3,1.471),at('Stem',.60,.165,.18),at('Lens',0,.285,.76)]:
      [[0,.52,-.27,.281,.103],[0,.508,-.27,.301,1.14],[0,.234,.481,.84,.14]];
    const [x,y,z,distanceRatio,polar]=views[view++%3];
    bench.cameraRig.setView({azimuth:.068,polar,distanceRatio,targetWorld:{x,y,z}});
  }
  function reset(keep){
    unbind.cancel();bench.showHand(null);bench.setHighlights(highlights,null);
    nextReadout=view=0;lastHint=previous=lastReading=undefined;
    bench.cameraRig.reset();
    if(keep)lab.newTrial();else {lab.reset();resetNotes?.();}
  }
  const command=fn=>(...args)=>{unbind.cancel();nextReadout=0;return fn(...args);};
  return experimentLoop(bench,animate,lab.active,()=>{previous=undefined;},{
    connectScope(cb){notify=cb;prevField=null;notify?.(lab.state.field);},
    setScope:command(delta=>{
      lab.turn(delta);
      // Echo a controlled input in its own event. A second keystroke can
      // arrive before the next GPU frame, especially on a large specimen.
      if(notify){
        const field=lab.state.field;
        prevField=JSON.stringify(field);notify(field);
      }
    }),
    connectSection(el){section=el;prevSection=null;paintSection(lab.state);},
    connectNotesReset(cb){resetNotes=cb;},
    noteStarch:command(lab.noteStarch),
    setRate:command(lab.setRate),
    closeView:command(closeView),
    eyeLevel:command(()=>{view=0;bench.cameraRig.setView({azimuth:.03,polar:1.41,distanceRatio:.93,targetWorld:{x:0,y:.524,z:0}});}),
    resetCamera:command(()=>{view=0;bench.cameraRig.reset();}),
    newTrial:()=>reset(true),resetApparatus:()=>reset(false),
    dispose(){listeners.abort();unbind();lab.dispose();marker.removeFromParent();bag.dispose();bench.dispose([model]);},
  });
}

export const mountG6PlantCells3D=(canvas,options)=>mount(canvas,'cells',options);
export const mountG6PlantRoots3D=(canvas,options)=>mount(canvas,'roots',options);
export const mountG6PlantStems3D=(canvas,options)=>mount(canvas,'stems',options);
export const mountG6PlantLeaves3D=(canvas,options)=>mount(canvas,'leaves',options);
export const mountG6PlantFlower3D=(canvas,options)=>mount(canvas,'flower-fruit',options);
