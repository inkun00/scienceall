import { experimentLoop } from './experimentLoop.js';

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createHeatingBench, heatingBeam, HEATING_ARC_RADIUS, HEATING_ANGLES, lessons, record } from '../physics/g6Term2AUnit3d.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const q='heating-angle', [title,guide]=lessons[q];
const sides=['왼쪽','오른쪽'];
const tint=new THREE.Color(), hotTint=new THREE.Color('#af5f3b');
const plateY=.19, trackZ=-.10;
const pivot=[vec(-.64,plateY,trackZ),vec(.64,plateY,trackZ)];
const inward=i=>i===0?1:-1;
const pos=(i,angle,d=1)=>pivot[i].clone().add(vec(
  inward(i)*HEATING_ARC_RADIUS*d*Math.cos(angle*Math.PI/180),
  HEATING_ARC_RADIUS*d*Math.sin(angle*Math.PI/180),0));
const messages={
  'power-on':'전원이 켜졌어요. 빛과 온도 변화를 살펴보세요.',
  unstable:'비추는 동안 램프의 자리나 각도가 바뀌었어요. 이 기록은 정식 비교에서 제외해요.',
  'too-short':'같은 각도로 2초 이상 비춘 뒤 전원을 끄세요.',
  warm:'시작 온도가 달라요. 판의 온도가 20.0 °C로 내려간 뒤에도 몇 초 더 식혀 다시 비춰 보세요.',
  reference:'첫 기록을 남겼어요. 다른 판을 골라 다른 각도로 같은 시간만큼 비추세요.',
  'same-plate':'다른 지표에 비춘 결과를 비교 기록으로 남겨요.',
  distance:'램프 거리가 달라요. 첫 거리로 맞추고 판이 식으면 다시 비춰 보세요.',
  angle:'두 각도가 너무 비슷해요. 5° 이상 다르게 비춰 보세요.',
  'need-time':'첫 기록과 같은 시간까지 더 오래 비춰 보세요.',
  matched:'같은 시간에 얼마나 따뜻해졌는지 비교할 수 있어요.',
};

export async function mountG6SeasonHeating3D(canvas,options={}){
  const model=(await new GLTFLoader().loadAsync('/models/g6-season-heating-angle.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.53,0,-1.30),vec(1.53,1.6,1.04)),
    {direction:vec(.24,4.6,6.8),minZoom:.35,maxPolar:1.565});
  const {scene,camera,renderer}=bench;
  const lamp=model.getObjectByName('Lamp'),tray=model.getObjectByName('Tray');
  const rig=new THREE.Group();
  scene.add(rig);
  rig.add(tray,lamp);
  bench.preparePart(rig,null,[],{});
  const targets=[],highlights={};
  bench.preparePart(lamp,'Lamp',targets,highlights);
  const hitbox=new THREE.Mesh(new THREE.BoxGeometry(.26,.20,.24),new THREE.MeshBasicMaterial({visible:false}));
  hitbox.position.y=.055;hitbox.userData.part='Lamp';lamp.add(hitbox);targets.push(hitbox);
  // The camera orbit plane is independent of the vertical guide rails.
  const dragPlane=new THREE.Plane(vec(0,0,1),-trackZ);
  const hit=vec(), offset=vec(), aim=vec(), up=vec(0,1,0), beamLine=vec();
  const geometry=(shape,color,params)=>new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color,...params}));
  const plates=pivot.map((p,i)=>{
    const plate=geometry(new THREE.BoxGeometry(.50,.09,.47),'#79624f',{roughness:.82});
    plate.position.copy(p);plate.position.y-=.046;
    rig.add(plate);bench.preparePart(plate,'Plate'+i,targets,highlights);
    const sensor=geometry(new THREE.RingGeometry(.027,.032,24),'#d4e5dc',{side:THREE.DoubleSide});
    sensor.rotation.x=-Math.PI/2;
    sensor.position.copy(p).add(vec(0,.004,0));rig.add(sensor);
    const railPoints=Array.from({length:26},(_,j)=>pos(i,HEATING_ANGLES[0]+(HEATING_ANGLES[1]-HEATING_ANGLES[0])*j/25));
    const rail=geometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPoints),27,.014,8,false),'#589099');
    rail.position.z=-.14;
    const base=geometry(new THREE.CylinderGeometry(.045,.062,.10,12),'#365963');
    base.position.copy(p);base.position.z-=.17;base.position.y-=.055;
    rig.add(rail,base);
    const decal=bench.createPlaque('', '#284956',p.x,.13,p.z+.42,.63,.155,-.92);
    return {plate,decal,rail};
  });
  const lever=geometry(new THREE.BoxGeometry(.19,.11,.15),'#684248');
  lever.position.set(0,.14,.57);rig.add(lever);bench.preparePart(lever,'Power',targets,highlights);
  const led=geometry(new THREE.SphereGeometry(.036,12,12),'#9f5262',{emissive:'#340c19'});
  led.position.copy(lever.position).add(vec(0,.075,0));rig.add(led);led.userData.part='Power';targets.push(led);
  const switchLabel=bench.createPlaque('램프 전원','#284956',0,.114,.76,.42,.10,-.95);
  const light=new THREE.Mesh(new THREE.CylinderGeometry(.020,.043,1,24,1,true),
    new THREE.MeshBasicMaterial({color:'#ffce62',opacity:.23,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  const spot=new THREE.Mesh(new THREE.CircleGeometry(.043,36),
    new THREE.MeshBasicMaterial({color:'#ffe894',opacity:.85,transparent:true,depthWrite:false}));
  spot.rotation.x=-Math.PI/2;
  rig.add(light,spot);
  const board=bench.createWallBoard(0,1.37,-1.16,2.72,.65);
  let lab=createHeatingBench(options.initialValue?.heat),last,lastPublished='',lastDisplay='',publishTime=0,displayTime=Infinity,gesture=null,loosePosition=null;
  let previous=record(q,options.initialValue).previous;
  function publish(force=false){
    const heat=lab.snapshot(), signature=JSON.stringify(heat,(_,x)=>typeof x==='number'?Math.round(x*10)/10:x);
    if(force||signature!==lastPublished){ lastPublished=signature;options.onChange?.({...record(q,{heat,previous}),heat}); }
  }
  function select(i){
    if(gesture?.part==='Lamp')return;
    lab.select(i); if(lab.state.aligned)loosePosition=null; publish(true);
  }
  function power(){
    if(gesture?.part==='Lamp')return;
    const result=lab.togglePower();
    options.onHint?.(!lab.state.aligned?'램프가 레일 밖에 있어 빛이 닿지 않아요. 각도와 거리를 맞춰 다시 켜세요.':messages[result]);publish(true);
  }
  function nudge(change){
    if(gesture?.part==='Lamp')return;
    lab.setAim(lab.state.angles[lab.state.selected]+change,true);loosePosition=null;
    publish(true);
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:part=>bench.setHighlights(highlights,part),
    onItemDown({part,point}){
      const {selected,aligned,angles}=lab.state;
      gesture={part,distance:lab.state.distance,aligned,angle:angles[selected],moved:false,pointerTravel:0,loosePosition:loosePosition?.clone()??null};
      if(part==='Lamp'){
        // Set the drag plane through the actual grabbed pixel, parallel to the rail.
        dragPlane.setFromNormalAndCoplanarPoint(vec(0,0,1),point);
        offset.copy(lamp.position).sub(point);
      }
    },
    onItemMove(ray,e,dx,dy){
      if(!gesture)return;
      if(gesture.part!=='Lamp'){
        gesture.pointerTravel+=Math.hypot(dx,dy);
        return;
      }
      if(!ray.ray.intersectPlane(dragPlane,hit))return;
      aim.copy(hit).add(offset);
      const i=lab.state.selected, p=pivot[i];
      const x=(aim.x-p.x)*inward(i), y=aim.y-p.y, radius=Math.hypot(x,y);
      if(!gesture.moved && aim.distanceTo(pos(i,gesture.angle,gesture.distance))<.017)return;
      gesture.moved=true;
      const angle=THREE.MathUtils.radToDeg(Math.atan2(y,Math.max(0,x)));
      // The constrained arm follows the continuous angle; only a release near its rail latches it.
      const ratio=radius/HEATING_ARC_RADIUS;
      gesture.nearRail=ratio>.80 && ratio<1.54 && x>-.12 && angle>=9;
      const reference=lab.state.reference?.distance??1;
      const distance=Math.abs(ratio-reference)<.045?reference:
        ratio<1.045?1:Math.round(ratio*100)/100;
      loosePosition=gesture.nearRail?null:aim.clone().clamp(vec(-1.18,.29,trackZ),vec(1.18,1.28,trackZ));
      lab.setAim(angle,false,gesture.nearRail?distance:gesture.distance);
    },
    onItemUp(cancelled){
      const g=gesture;gesture=null;
      if(!g)return;
      if(g.part==='Lamp'){
        if(cancelled){lab.setAim(g.angle,g.aligned,g.distance);loosePosition=g.loosePosition;}
        else if(g.moved){
          lab.setAim(lab.state.angles[lab.state.selected],g.nearRail);
          if(g.nearRail)options.onHint?.(lab.state.power?messages.unstable:'램프가 지표 중심을 향해요. 거리와 각도를 확인하세요.');
          else options.onHint?.('램프를 곡선 레일 가까이 옮겨 놓으면 다시 빛을 비출 수 있어요.');
        }
        publish(true);
      }else if(!cancelled&&g.pointerTravel<10){
        if(g.part==='Power')power();
        else select(Number(g.part.slice(-1)));
      }
      bench.showHand(null);
    },
  });
  function keyboard(e){
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(e.key==='ArrowUp'||e.key==='ArrowDown')nudge(e.key==='ArrowUp'?5:-5);
    else if(e.key==='1'||e.key==='2')select(Number(e.key)-1);
    else if((e.key==='p'||e.key==='P')&&!e.repeat)power();
    else return;
    e.preventDefault();e.stopPropagation();
  }
  canvas.addEventListener('keydown',keyboard);
  const resetWallClock=()=>{last=undefined;};
  document.addEventListener('visibilitychange',resetWallClock);
  function animate(now){
    // Freeze time when a backgrounded tab resumes, but use real elapsed time in view.
    const dt=document.hidden?0:Math.min(.50,Math.max(0,(now-(last??now))/1000));last=now;
    lab.step(dt);publishTime+=dt;displayTime+=dt;
    if(publishTime>=.25){publishTime=0;publish();}
    const {selected,aligned,power:enabled,angles,temperatures,reference,active}=lab.state;
    const sampleReady=lab.snapshot().sampleReady;
    const angle=angles[selected], lit=enabled&&aligned;
    const d=lab.state.distance;
    plates.forEach(({rail},i)=>{
      rail.scale.set(d,d,1);
      rail.position.x=pivot[i].x*(1-d);rail.position.y=plateY*(1-d);
    });
    lamp.position.copy(loosePosition??pos(selected,angle,d));
    if(!aligned&&!loosePosition&&!gesture)lamp.position.z+=.16;
    lamp.rotation.z=-inward(selected)*(Math.PI/2-angle*Math.PI/180);
    const point=pivot[selected];
    const beam=heatingBeam(angle,lit,d);
    light.visible=spot.visible=lit;
    if(lit){
      beamLine.copy(lamp.position).sub(point);
      light.position.copy(point).addScaledVector(beamLine,.5);
      light.quaternion.setFromUnitVectors(up,beamLine.clone().normalize());
      light.scale.set(d,beamLine.length(),d);
      spot.position.copy(point).add(vec(0,.003,0));spot.scale.set(beam.area/d,d,1);
    }
    const textKey=JSON.stringify([selected,enabled,aligned,angle.toFixed(1),temperatures.map(t=>t.toFixed(1)),
      reference?.elapsed.toFixed(1),active?.elapsed.toFixed(1),sampleReady]);
    if(textKey!==lastDisplay&&displayTime>=.15){
      lastDisplay=textKey;displayTime=0;
      plates.forEach(({plate,decal,rail},i)=>{
        const label=sides[i]+' '+temperatures[i].toFixed(1)+' °C';
        decal.update(label,i===selected?'#1c6666':'#284956');
        plate.material.color.copy(tint.set('#79624f')).lerp(hotTint,Math.min(1,(temperatures[i]-20)/20));
        rail.material.color.set(i===selected?'#69acb2':'#3c6970');
      });
      const mode=lit?'비추는 중':enabled?'정렬 안 됨':'꺼짐 · 식는 중';
      led.material.color.set(enabled?'#ffab51':'#9f5262');
      led.material.emissive.set(enabled?'#ff7927':'#340c19');
      switchLabel.update(enabled?'전원 켜짐':'전원 꺼짐','#284956');
      const lines=[sides[selected]+' 지표 · '+angle.toFixed(1)+'° · '+mode,
        '왼쪽 '+temperatures[0].toFixed(1)+' °C  /  오른쪽 '+temperatures[1].toFixed(1)+' °C',
        '이번 '+(active?.elapsed??0).toFixed(1)+'초'+(reference?' · 비교 '+reference.elapsed.toFixed(1)+'초':'')];
      if(sampleReady)lines.push('같은 시간 도달 · 지금 전원을 끄세요');
      board(textKey,(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    }
    if(gesture?.part==='Lamp'){ const p=lamp.position;bench.showHand({x:p.x+.075,y:p.y+.11,z:p.z+.055,pose:'grab'}); }
    renderer.render(scene,camera);
  }
  publish(true);
  return experimentLoop(bench,animate,()=>gesture || lab.state.power ||
    lab.state.temperatures.some(t=>t>20.005),
    ()=>{last=undefined;},{
    matchDistance(){
      if(gesture)return;
      lab.setAim(lab.state.angles[lab.state.selected],true,lab.state.reference?.distance??1);
      loosePosition=null;publish(true);options.onHint?.("거리를 맞췄어요. 비교할 판이 20 °C로 식으면 전원을 켜세요.");
    },
    selectHeatPlate:select,toggleHeatPower:power,nudgeHeatAngle:nudge,
    eyeLevel(){bench.cameraRig.setView({azimuth:0,polar:1.26,distanceRatio:.92,targetWorld:{x:0,y:.48,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){previous=undefined;gesture=null;loosePosition=null;lab=createHeatingBench();displayTime=Infinity;bench.showHand(null);bench.setHighlights(highlights,null);publish(true);options.onHint?.(guide);},
    dispose(){unbind();canvas.removeEventListener('keydown',keyboard);document.removeEventListener('visibilitychange',resetWallClock);bench.dispose([model,rig]);},
  });
}
