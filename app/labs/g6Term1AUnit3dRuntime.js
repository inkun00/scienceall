import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as s from '../physics/g6Term1AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const parts = {
  indicator:['Dropper'], carbonate:['Chalk0','Chalk1'], mixing:['Piston0','Piston1'],
  'daily-use':['Cleaner0','Cleaner1'], acidification:['Inlet','Probe'],
  'position-time':['Cart'], 'speed-gates':['Gate0','Gate1','Cart'],
  compare:['Barrier','Cart','CartB'], braking:['Line','Cart'],
};
const dt=1/120, v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const f = n=>n.toFixed(1);
async function mount(canvas,q,options={}) {
  await initializePhysics();
  const motion=parts[q].includes('Cart');
  const model=(await new GLTFLoader().loadAsync('/models/g6-'+(motion?'motion-':'acid-')+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.55,0,-1.4),v(1.55,1.36,.88)),
    {direction:v(.48,5,6.5),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(n=>nodes.set(n.name,n));
  const node=name=>nodes.get(name);
  const world=new RAPIER.World(v());
  world.timestep=dt;
  const items={},targets=[],highlights={};
  bench.preparePart(model,null,targets,highlights);
  for(const id of parts[q]) {
    const mesh=node(id), home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...home.toArray()).lockRotations());
    world.createCollider(RAPIER.ColliderDesc.cuboid(.08,.04,.065).setSensor(true),body);
    items[id]={mesh,home,body,slot:-1};
    if(!(q==='compare' && id.startsWith('Cart'))) bench.preparePart(mesh,id,targets,highlights);
  }
  const board=bench.createWallBoard(0,1.08,-1.30,2.83,.62);
  const [title,guide,labels]=s.lessons[q];
  const plaque=(label,x,z,w=.58)=>bench.createPlaque(label,'#245363',x,.10,z,w,.092,-1);
  if(!motion) {
    const names=q==='mixing'?['산성 용액','BTB','염기성 용액']:q==='acidification'?['비교 호수','시험 호수']:labels;
    names.forEach((label,i)=>plaque(label,(i-(names.length-1)/2)*(names.length===3?.90:1.36),.16));
    if(q==='daily-use') ['식초','모형 주방 세제'].forEach((n,i)=>plaque(n,i?.68:-.68,.69));
  } else if(q==='braking') {
    plaque('낮은 받침',-1.16,-.59);plaque('높은 받침',-1.16,.20);plaque('제동 시작',-.45,.26);
  } else {
    for(let i=0;i<=4;i++) plaque(i*25+' cm',-1.2+i*.6,q==='compare'?.49:.10,.39);
    if(q==='speed-gates') ['A','B'].forEach((label,i)=>{
      const tag=bench.createPlaque(label,'#245363',0,.40,.035,.14,.083,0);
      node('Gate'+i).add(tag.mesh);
    });
  }
  const pos=id=>items[id].mesh.position;
  const slot=id=>items[id].slot;
  const liquids=[0,1,2].map(i=>node('Liquid'+i)).filter(Boolean);
  liquids.forEach(mesh=>{mesh.material=mesh.material.clone();});
  const particles=[];
  if(q==='indicator'||q==='carbonate') {
    const geom=new THREE.SphereGeometry(q==='indicator'?.026:.014,10,8);
    const mat=new THREE.MeshStandardMaterial({color:q==='indicator'?0x71b88d:0xc7efff});
    for(let i=0;i<(q==='indicator'?1:28);i++){
      const dot=new THREE.Mesh(geom,mat);
      dot.visible=false;model.add(dot);particles.push(dot);
    }
  }
  const zoneXs=q==='indicator'?[-.9,0,.9]:[-.68,.68];
  function zone(p) {
    return zoneXs.findIndex(x=>Math.hypot(p.x-x,p.z+.2)<(q==='acidification'?.38:.26));
  }
  let saved,held,current,ages,wet,volumes,stains,exposure,drop,phase;
  let race,trial,brake,height,speeds,dragVelocity,lastMove,startY,startScreenY;
  let frame,previous,acc=0;
  const plane=new THREE.Plane(),offset=v(),hit=v();
  function log(index,value) {
    if(saved.entries[index]===value) return;
    const entries=saved.entries.slice(); entries[index]=value;
    saved=s.record(q,{entries});options.onChange?.(saved);
  }
  function place(id,p) {
    const {body,mesh}=items[id];
    body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    body.setTranslation(p,true);body.setNextKinematicTranslation(p);
    mesh.position.copy(p);
  }
  function drive(id,velocity) {
    const body=items[id].body;
    body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    body.setTranslation(pos(id),true);body.setLinvel(v(velocity),true);
  }
  function park(id) {place(id,items[id].home);}
  function clearMarks() {
    if(q==='position-time') for(let i=0;i<24;i++) node('Mark'+i).visible=false;
  }
  function mark(i,x) {
    if(i>=24) return;
    const m=node('Mark'+i);m.position.x=x;m.visible=true;
  }
  function prepareRace() {
    race=null;park('Cart');park('CartB');park('Barrier');
  }
  function startRace() {
    if(race) return;
    race={t:0,finish:[null,null]};
    pos('Barrier').y=.48;
    ['Cart','CartB'].forEach((id,i)=>drive(id,speeds[i]*.024));
  }
  function prepareBrake(i) {
    height=i;brake=null;
    place('Cart',v(-1.25,.17+s.heights[i],i?-.04:-.36));
    node('Cart').rotation.z=-Math.atan(s.heights[i]/.8);
  }
  function launchBrake() {
    prepareBrake(height);
    brake={ramp:true,elapsed:0,velocity:0};drive('Cart',0);
  }
  function reset(initial) {
    saved=s.record(q,initial);held=null;trial=null;race=null;brake=null;
    current='';ages=[0,0];wet=[0,0,0];volumes=[0,0];stains=[1,1];exposure=0;drop=0;phase=0;
    speeds=[30,50];height=0;
    for(const [id,t] of Object.entries(items)){
      t.slot=-1;t.mesh.scale.set(1,1,1);park(id);
    }
    liquids.forEach(m=>m.material.color.set('#a8dce5'));
    if(q==='mixing') liquids[0].visible=false;
    clearMarks();
    if(q==='braking') prepareBrake(0);
    bench.showHand(null);bench.setHighlights(highlights,null);options.onChange?.(saved);
  }
  function release() {
    if(!held) return;
    const id=held,p=pos(id),i=zone(p);
    if(id==='Barrier') {
      if(p.y>.32) startRace(); else prepareRace();
    } else if(id==='Cart') {
      if(q==='braking') launchBrake();
      else if(Math.abs(dragVelocity)>.04 && performance.now()-lastMove<200) {
        trial={t:0,start:p.x,stamps:[null,null],marks:1};
        if(q==='position-time'){clearMarks();mark(0,p.x);}
        drive(id,dragVelocity);
      }
    } else if(id.startsWith('Gate')) {
      items[id].slot=Math.abs(p.z+.2)<.31?0:-1;
      if(slot(id)===0) p.z=-.2;else park(id);
    } else if(!motion && !id.startsWith('Piston')) {
      items[id].slot=id==='Inlet' && i!==1?-1:i;
      if(slot(id)<0) park(id);
      else {
        p.set(zoneXs[i]+(id==='Inlet'?-.16:0),id==='Dropper'?.64:id==='Probe'?.19:id==='Inlet'?.18:.17,-.2);
      }
    }
    held=null;bench.showHand(null);
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick,ray,e) {
      held=pick.part;const p=pos(held);
      if(trial && (held==='Cart'||held.startsWith('Gate'))){place('Cart',pos('Cart'));trial=null;}
      if(held==='Cart' && q==='braking') prepareBrake(height);
      offset.copy(p).sub(pick.point);plane.setFromNormalAndCoplanarPoint(v(0,1,0),pick.point);
      startScreenY=e.clientY;startY=p.y;lastMove=performance.now();dragVelocity=0;items[held].slot=-1;
    },
    onItemMove(ray,e) {
      if(!held) return;
      const p=pos(held);
      const vertical=(startScreenY-e.clientY)*2/canvas.getBoundingClientRect().height;
      if(held.startsWith('Piston')) {
        const i=Number(held.at(-1));
        volumes[i]=Math.round(s.clamp((.68-startY-vertical)/.25,0,1)*20);
        p.y=.68-.25*volumes[i]/20;return;
      }
      if(held==='Barrier'){p.y=s.clamp(startY+vertical,.17,.54);return;}
      if(!ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);
      if(held==='Cart' && q==='braking') {
        prepareBrake(hit.z>-.2?1:0);return;
      }
      const x=s.clamp(hit.x,motion?-1.2:-1.32,motion?1.2:1.32);
      if(held==='Cart') {
        const now=performance.now();
        dragVelocity=s.clamp((x-p.x)/Math.max(.008,(now-lastMove)/1000),-2.1,2.1);
        lastMove=now;p.x=x;return;
      }
      p.x=x;
      if(held!=='Line') p.z=s.clamp(hit.z,-.58,.64);
      if(!motion) p.y=held==='Dropper'?.64:.32;
    },onItemUp:release,
  });
function chemistry() {
    switch(q) {
      case 'indicator': {
        const p=pos('Dropper'),i=zone(p),dot=particles[0];
        dot.visible=i>=0;
        if(i>=0) {
          drop+=dt;
          if(drop>=.38){wet[i]=Math.max(.01,wet[i]);drop=0;}
          dot.position.set(p.x,p.y-.26*(drop/.38)**2,p.z);
        } else drop=0;
        wet.forEach((amount,j)=>{
          if(!amount) return;
          wet[j]=Math.min(1,amount+dt*1.8);
          const result=s.indicator(s.samples[j]);
          liquids[j].material.color.set('#a8dce5').lerp(tint.set(result.color),wet[j]);
          if(wet[j]===1) log(j,result.name+' · pH '+s.samples[j]);
        });
        current=i>=0?labels[i]+' · '+(wet[i]?s.indicator(s.samples[i]).name:'한 방울 떨어지는 중'):'세 비커에 BTB를 넣으세요';break;
      }
      case 'carbonate': {
        let text='';
        for(let j=0;j<2;j++){
          const id='Chalk'+j,i=slot(id);
          if(i===0) ages[j]+=dt;
          const result=s.carbonate(ages[j]);
          node(id).scale.setScalar(Math.max(.0001,result.radius));
          for(let k=0;k<14;k++){
            const dot=particles[14*j+k],rise=(phase*.75+k/14)%1;
            dot.visible=i===0 && result.radius>.001;
            if(dot.visible) dot.position.set(pos(id).x+.07*Math.cos(k),.18+.26*rise,-.2+.07*Math.sin(k));
          }
          if(i>=0){
            const observation=f(result.grams)+' g · '+(i===0?'CO₂ '+result.co2Grams.toFixed(2)+' g':'기포 없음');
            if(i===1 || ages[j]>.7){
              if(!saved.entries[i]) log(i,observation);
            }
            text+=labels[i]+' '+observation+'   ';
          }
        }
        current=text||'각 컵에 2 g 조각을 하나씩 넣으세요';break;
      }
      case 'mixing': {
        const [acid,base]=volumes,pH=s.mixingPH(acid,base),m=liquids[0];
        current='산 '+acid+' mL · 염기 '+base+' mL';
        m.visible=pH!==null;
        if(m.visible){
          const band=s.indicator(pH),h=.03+.27*(acid+base)/40;
          m.scale.y=h;m.position.y=.015+h/2;m.material.color.set(band.color);
          current+=' · pH '+f(pH)+' · '+band.name;
          log(band.index,current);
        }break;
      }
      case 'daily-use': {
        current='얼룩에 맞는 도구를 대세요';
        for(let j=0;j<2;j++){
          const id='Cleaner'+j,i=held===id?zone(pos(id)):slot(id);
          if(i<0) continue;
          if(s.cleans(j?'detergent':'vinegar',i?'oil':'scale')){
            stains[i]=Math.max(0,stains[i]-dt*.72);
            current=labels[i]+' 제거 '+Math.round((1-stains[i])*100)+'%';
            if(stains[i]===0) log(i,(j?'주방 세제':'식초')+'로 제거');
          } else current=labels[i]+' · 얼룩이 남아 있어요';
        }
        stains.forEach((amount,i)=>node('Stain'+i).scale.setScalar(amount));break;
      }
      case 'acidification': {
        if(slot('Inlet')===1) exposure+=dt;
        let i=slot('Probe');
        if(held==='Probe') i=zone(pos('Probe'));
        current='시험 호수 유입 '+f(exposure)+' 모형 시간';
        for(let j=0;j<2;j++){
          const result=s.lake(j?exposure:0),fish=node('Fish'+j);
          liquids[j].material.color.set('#a99b59').lerp(tint.set('#60b9cc'),result.activity);
          fish.position.x=zoneXs[j]+.16*Math.sin(phase*.9)*result.activity;
          fish.rotation.y=.40*Math.cos(phase*.9);
          if(i===j){
            const reading='pH '+result.pH.toFixed(2)+' · 활력 지수 '+Math.round(result.activity*100);
            current+=' · '+reading;
            if(!j || exposure>=1) log(j,reading);
          }
        }break;
      }
    }
  }
  function cartReadings(before) {
    if(!trial) return;
    const after=pos('Cart').x,t=trial.t;
    trial.t+=dt;
    if(q==='speed-gates' && slot('Gate0')===0 && slot('Gate1')===0) {
      const gates=[pos('Gate0').x,pos('Gate1').x];
      gates.forEach((x,i)=>{
        trial.stamps[i]??=s.crossing(before,after,x,t,dt);
      });
      if(trial.stamps.every(stamp=>stamp!==null) && Math.abs(gates[0]-gates[1])>.02){
        const result=s.gateResult(...gates,...trial.stamps);
        current=f(result.distance)+' cm ÷ '+result.seconds.toFixed(3)+' s = '+f(result.speed)+' cm/s';
        log(0,f(result.distance)+' cm');log(1,result.seconds.toFixed(3)+' s');log(2,f(result.speed)+' cm/s');
      } else current='통과한 광센서 '+trial.stamps.filter(x=>x!==null).length+' / 2';
    } else if(q==='position-time'){
      const n=trial.marks;
      if(trial.t+1e-8>=n*.25){
        mark(n,after);trial.marks++;
        if(n===2){
          log(0,f(s.trackCm(trial.start))+' cm');log(1,f(s.trackCm(node('Mark1').position.x))+' cm');
          log(2,f(s.trackCm(after))+' cm · '+f(s.speed(s.trackCm(trial.start),s.trackCm(after),.5))+' cm/s');
        }
      }
      current=trial.t.toFixed(2)+' s · 위치 '+f(s.trackCm(after))+' cm';
    }
    if(Math.abs(after)>=1.2){
      pos('Cart').x=s.clamp(after,-1.2,1.2);place('Cart',pos('Cart'));trial=null;
    }
  }
  function raceReadings(before) {
    if(!race) {
      current='설정 속력   A '+speeds[0]+' cm/s   B '+speeds[1]+' cm/s';return;
    }
    const t=race.t;
    race.t+=dt;
    const ids=['Cart','CartB'];
    ids.forEach((id,i)=>{
      if(race.finish[i]!==null) return;
      race.finish[i]=s.crossing(before[i],pos(id).x,1.2,t,dt);
      if(race.finish[i]!==null){pos(id).x=1.2;place(id,pos(id));}
    });
    if(t<.5 && race.t>=.5-1e-9) log(0,ids.map((id,i)=>'AB'[i]+' '+f(s.trackCm(pos(id).x))+' cm').join(' / '));
    current='A '+f(s.trackCm(pos('Cart').x))+' cm · B '+f(s.trackCm(pos('CartB').x))+' cm';
    if(race.finish.every(x=>x!==null)){
      log(1,race.finish.map((x,i)=>'AB'[i]+' '+x.toFixed(2)+' s').join(' / '));
      current=s.faster(...race.finish);log(2,current);
    }
  }
  function brakeVelocity(){
    if(!brake) return;
    const h=s.heights[height],body=items.Cart.body;
    if(brake.ramp){
      const slope=h/.8,acceleration=s.gravity*slope/(1+slope*slope);
      const vx=brake.velocity+acceleration*dt/2;
      body.setLinvel(v(vx,-vx*slope,0),true);brake.velocity+=acceleration*dt;
    } else {
      const {next,average}=s.brakeStep(brake.velocity,dt);
      body.setLinvel(v(average),true);brake.velocity=next;
    }
  }
  function brakeReadings(){
    const h=s.heights[height],p=pos('Cart'),pred=s.braking(h);
    if(brake?.ramp && p.x>=-.45){
      p.set(-.45,.17,p.z);items.Cart.body.setTranslation(p,true);
      node('Cart').rotation.z=0;brake.ramp=false;brake.velocity=pred.speed;
    }
    if(brake && !brake.ramp && brake.velocity===0){
      place('Cart',p);log(height,'진입 '+f(pred.speed)+' m/s · 정지 '+(p.x+.45).toFixed(2)+' m');
      brake=null;
    }
    const distance=pos('Line').x+.45;
    current='출발 높이 '+f(h*100)+' cm · 제동 거리 '+Math.max(0,p.x+.45).toFixed(2)+' m · 안전선 '+distance.toFixed(2)+' m';
    if(saved.entries[0] && saved.entries[1] && distance>s.braking(s.heights[1]).distance+.15){
      log(2,'차 앞쪽보다 먼 '+distance.toFixed(2)+' m');
    } else if(saved.entries[2]) log(2,'');
  }
  const tint=new THREE.Color();
  function advance(){
    const before=motion?pos('Cart').x:0,other=items.CartB?.mesh.position.x;
    for(const {body,mesh} of Object.values(items)){
      body.resetForces(true);body.resetTorques(true);
      if(body.isKinematic()) body.setNextKinematicTranslation(mesh.position);
    }
    if(q==='braking') brakeVelocity();
    world.step();phase+=dt;
    for(const {body,mesh} of Object.values(items)) if(body.isDynamic()) mesh.position.copy(body.translation());
    if(!motion) chemistry();
    else if(q==='compare') raceReadings([before,other]);
    else if(q==='braking') brakeReadings();
    else cartReadings(before);
  }
  function animate(now){
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){advance();acc-=dt;}
    if(held){
      const p=pos(held);bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    const lines=[current||guide,'관찰 기록 '+saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    adjustSpeed(i,delta){prepareRace();speeds[i]=s.clamp(speeds[i]+delta,10,80);},
    chooseHeight:prepareBrake,launchBrake,
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model]);},
  };
}
export const mountG6AcidIndicator3D=(canvas,options)=>mount(canvas,'indicator',options);
export const mountG6AcidCarbonate3D=(canvas,options)=>mount(canvas,'carbonate',options);
export const mountG6AcidMixing3D=(canvas,options)=>mount(canvas,'mixing',options);
export const mountG6AcidDailyUse3D=(canvas,options)=>mount(canvas,'daily-use',options);
export const mountG6AcidLake3D=(canvas,options)=>mount(canvas,'acidification',options);
export const mountG6MotionPosTime3D=(canvas,options)=>mount(canvas,'position-time',options);
export const mountG6MotionGates3D=(canvas,options)=>mount(canvas,'speed-gates',options);
export const mountG6MotionCompare3D=(canvas,options)=>mount(canvas,'compare',options);
export const mountG6MotionBraking3D=(canvas,options)=>mount(canvas,'braking',options);
