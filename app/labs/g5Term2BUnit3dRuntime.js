import { experimentLoop, moving } from './experimentLoop.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term2BUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const exhibits = {
  'resource-stocks':['res-stocks',['Plug'],['화석연료','태양광']],
  'renewable-site':['res-site',['Solar','Wind'],science.terrains.map(t=>t.name)],
  reuse:['res-reuse',['Timber','Used'],['투입구','상자 제작 라인']],
  'efficient-home':['res-efficient',['LED','Filament'],['왼쪽 소켓','오른쪽 소켓']],
};
const z=-.24, dt=1/120;
const vector=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
// Hit the visible surface, even when the user grabs the top of a tall tool.
const docks={
  'resource-stocks':[-.76,.76].map(x=>({x,y:.14,z:.01,r:.21})),
  'renewable-site':science.terrains.map(({x,top})=>({x,y:top,z})),
  reuse:[{x:-.83,y:.45,z,r:.29}],
  'efficient-home':[-.65,.65].map(x=>({x,y:.22,z,r:.23})),
};

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const [asset,ids,labels]=exhibits[q];
  const model=(await new GLTFLoader().loadAsync('/models/g5-'+asset+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vector(-1.55,0,-1.4),vector(1.55,1.36,.88)),
    {direction:vector(.48,5,6.5),padding:1,minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(n=>nodes.set(n.name,n));
  const node=name=>nodes.get(name);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  function support({x,z,top,half}) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(x,top-half[1],z));
  }
  support({x:0,z:0,top:.078,half:[1.49,.031,.75]});
  if(q==='renewable-site') science.terrainSeats.forEach(support);
  const tools={},targets=[],highlights={};
  for(const id of ids) {
    const mesh=node(id),home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(...home.toArray()).lockRotations().setCcdEnabled(true));
    const foot=science.feet[id];
    const desc=RAPIER.ColliderDesc.cuboid(...(foot??[.08,.04,.08])).setSensor(!foot);
    world.createCollider(desc,body);
    bench.preparePart(mesh,id,targets,highlights);
    tools[id]={mesh,home,body,slot:-1,dynamic:false};
  }
  const plaque=(label,x,y,z,w,h,rotation=-1)=>bench.createPlaque(label,'#245363',x,y,z,w,h,rotation);
  labels.forEach((label,i)=>plaque(label,(i-(labels.length-1)/2)*(labels.length===3?.94:1.32),.10,.24,.64,.093));
  const board=bench.createWallBoard(0,1.10,-1.30,2.76,.58);
  const [title]=science.lessons[q];
  let cable;
  if(q==='resource-stocks') {
    cable=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,1,10),new THREE.MeshStandardMaterial({color:0x273842}));
    model.add(cable);
    bench.addGrabHitbox(node('Plug'),.24,.22,.22,'Plug',targets);
    node('LoadGlobe').material=node('LoadGlobe').material.clone();
  }
  const meters=q==='efficient-home'?[-.65,.65].map(x=>plaque('대기',x,.203,.08,.46,.088,-1)):[];
  // The round button between the two sockets in res-efficient.glb.
  const button=q==='efficient-home'?node('Detail12'):null;
  if(button) {
    bench.preparePart(button,'Switch',targets,highlights);
    button.scale.multiplyScalar(1.45);
    plaque('전원',0,.106,.02,.29,.09);
  }
  if(q==='reuse') {
    for(let i=0;i<10;i++) node('Box'+i).material=node('Box'+i).material.clone();
    for(const id of ids) for(const bar of node(id).children.slice(1)) {
      // Three.js also raycasts invisible meshes. Empty bins still have a rim.
      bar.raycast=function(ray,hits) {if(this.visible) THREE.Mesh.prototype.raycast.call(this,ray,hits);};
    }
  }
  let saved,trial,held,origin,aim,ticks,current,details,previous,acc=0;
  const plane=new THREE.Plane(),hit=vector(),up=vector(0,1,0);
  const slot=id=>tools[id].slot;
  function atRest(id) {
    const t=tools[id],seat=science.terrainSeats[t.slot],p=t.mesh.position;
    return seat && Math.abs(p.x-seat.x)<.32 && Math.abs(p.z-seat.z)<.19 &&
      Math.abs(p.y-seat.top-science.feet[id][1])<.009 && Math.abs(t.body.linvel().y)<.02;
  }
  function observe(i,value) {
    if(!value || saved.entries[i]) return;
    const entries=saved.entries.slice();entries[i]=value;
    saved=science.record(q,{...saved,entries});options.onChange?.(saved);
  }
  function setPosition(id,p,fall=false) {
    const t=tools[id];t.dynamic=fall;
    t.body.setBodyType(fall?RAPIER.RigidBodyType.Dynamic:RAPIER.RigidBodyType.KinematicPositionBased,true);
    t.body.setTranslation(p,true);t.body.setLinvel(vector(),true);t.body.setAngvel(vector(),true);
    if(!fall) t.body.setNextKinematicTranslation(p);
    t.mesh.position.copy(p);
  }
  function dock(id,index,x,y,z,fall=false) {
    tools[id].slot=index;setPosition(id,vector(x,y,z),fall);
  }
  function home(id) {
    tools[id].slot=-1;
    setPosition(id,tools[id].home);
  }
  function switchLights() {
    if(trial.seconds===3600){trial.seconds=0;trial.lampTime=[0,0];}
    trial.power=!trial.power;
    options.onHint?.('');
  }
  let press;
  function release(cancelled,e) {
    if(press) {
      if(!cancelled && Math.hypot(press.x-e.clientX,press.y-e.clientY)<7) switchLights();
      press=null;return;
    }
    if(!held) return;
    const id=held,other=ids.find(k=>k!==id);
    held=null;bench.showHand(null);
    const rect=canvas.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom) cancelled=true;
    const occupied=q==='efficient-home' && aim>=0 && slot(other)===aim;
    if(cancelled || aim===undefined || occupied || aim===origin.slot) {
      tools[id].slot=origin.slot;
      setPosition(id,origin.position,origin.dynamic);
      if(!cancelled && occupied) options.onHint?.('이미 전구가 있어요. 빈 소켓에 놓으세요.');
      return;
    }
    options.onHint?.('');
    if(aim<0) home(id);
    else {
      const {x,y,z}=docks[q][aim];
      if(q==='renewable-site') dock(id,aim,x+(id==='Wind'?.18:-.18),y+.12,z,true);
      else {
        if(q==='reuse') home(other);
        dock(id,aim,x,q==='efficient-home'?.183:y,z);
      }
    }
    ticks=0;
    if(q==='resource-stocks') science.generate(trial,slot(id),0);
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick,ray,e) {
      if(pick.part==='Switch') {press={x:e.clientX,y:e.clientY};return;}
      held=pick.part;const t=tools[held];
      origin={slot:t.slot,position:t.mesh.position.clone(),dynamic:t.dynamic,x:e.clientX,y:e.clientY};
      aim=undefined;
      t.slot=-1;setPosition(held,t.mesh.position);
    },
    onItemMove(ray,e) {
      if(press && Math.hypot(press.x-e.clientX,press.y-e.clientY)>=7) press=null;
      if(!held) return;
      aim=undefined;
      if(Math.hypot(e.clientX-origin.x,e.clientY-origin.y)<3) {
        tools[held].mesh.position.copy(origin.position);return;
      }
      const intersect=y=>ray.ray.intersectPlane(plane.set(up,-y),hit);
      const i=docks[q].findIndex(d=>{
        if(!intersect(d.y)) return false;
        const dx=Math.abs(hit.x-d.x),dz=Math.abs(hit.z-d.z);
        return d.r?Math.hypot(dx,dz)<d.r:dx<=.415 && dz<=.27;
      });
      if(i>=0) aim=i;
      else if(intersect(.10) && Math.abs(hit.x)<1.48 && hit.z>.29 && hit.z<.76) aim=-1;
      else if(!intersect(.30)) return;
      tools[held].mesh.position.set(THREE.MathUtils.clamp(hit.x,-1.38,1.38),
        hit.y+.07,THREE.MathUtils.clamp(hit.z,-.66,.71));
    },
    onItemUp:release,
  });
  function reset(initial) {
    saved=science.record(q,initial);held=press=null;trial=science.resourceTrial();ticks=0;current=details='';
    ids.forEach(home);
    if(q==='renewable-site') {node('Solar').rotation.y=0;node('Rotor').rotation.z=0;}
    bench.showHand(null);bench.setHighlights(highlights,null);
    options.onHint?.('');options.onChange?.(saved);
  }
  function advance() {
    for(const {body,mesh,dynamic} of Object.values(tools)) {
      body.resetForces(true);body.resetTorques(true);
      if(!dynamic) body.setNextKinematicTranslation(mesh.position);
    }
    world.step();
    for(const {body,mesh,dynamic} of Object.values(tools)) if(dynamic) mesh.position.copy(body.translation());
    // Tool moves are provisional until pointerup. Pause the model during a drag.
    if(held) return;
    ticks++;
    switch(q) {
      case 'resource-stocks': {
        const i=slot('Plug'),watts=science.generate(trial,i,1);
        const {mg,seconds,total,night}=trial;
        node('FuelGauge').scale.x=.39*mg/40000;
        node('LoadGlobe').material.color.set(watts?'#ffe687':'#9eaaaa');
        const status=i<0?'분리':seconds===600?'측정 끝':i===0&&!mg?'연료 소진':i===1&&night?'햇빛 없음':labels[i];
        current=(night?'밤':'낮')+' · '+status+' · '+watts+' W · '+(seconds/60).toFixed(1)+'분 · '+science.generationWh(seconds).toFixed(2)+' Wh';
        details='남은 연료 '+(mg/1000).toFixed(3)+' g · 누적 '+science.generationWh(total).toFixed(2)+' Wh';
        if(seconds===600) observe(i,science.generatorEntry(trial));
        break;
      }
      case 'renewable-site': {
        const readings=ids.map((id,k)=>{
          if(!atRest(id)) return '—';
          const i=slot(id),r=science.siteReading(i,k===1,trial);
          if(k===1) node('Rotor').rotation.z+=r.input*dt;
          if(r.compare) observe(3*k+i,r.label);
          return labels[i]+' '+r.label;
        });
        current=(trial.night?'밤':'낮')+' · '+(trial.turned?'반대 방향':'해 방향')+' · 태양광 '+readings[0];
        details='풍력 '+readings[1];break;
      }
      case 'reuse': {
        const feeding=ids.find(id=>slot(id)>=0);
        if(ticks%60===0) {
          const next=trial.old+trial.made;
          science.feedBox(trial,feeding);
          if(trial.old+trial.made>next) node('Box'+next).material.color.set(feeding==='Used'?'#47ad79':'#c28850');
        }
        const {old,made}=trial,boxes=old+made;
        for(let i=0;i<10;i++) node('Box'+i).visible=i<boxes;
        node('WoodGauge').scale.x=1.80*(10-made)/10;
        for(const id of ids) {
          const remaining=id==='Timber'?(10-made)/10:(6-old)/6;
          // Three colored bars in each bin represent its remaining contents.
          node(id).children.slice(1).forEach((bar,i)=>{bar.visible=i<remaining*3;});
        }
        const status=boxes===10?(old&&old<6?'새 주문에서 6개를 다시 써요':'주문 완료'):
          feeding==='Used'&&old===6?'목재 통으로 바꿔요':'상자 준비';
        current=status+' · '+boxes+'/10개 · 재사용 '+old+'개 + 새 상자 '+made+'개';
        details='목재 사용 '+2*made+'단위 · 남은 목재 '+(20-2*made)+'단위 · 남은 상자 '+(6-old)+'개';
        if(boxes===10) observe(Number(old>0),science.boxEntry(trial));
        break;
      }
      case 'efficient-home': {
        const connected=ids.every(id=>slot(id)>=0);
        science.lightTime(trial,ids.map(id=>slot(id)>=0),6);
        const {seconds,power}=trial;
        button.material.color.set(power?'#41d585':'#dc5140');
        const lamps=ids.map((id,i)=>{
          const on=power && slot(id)>=0;
          const m=science.lighting(!i,trial.lampTime?.[i]??0);
          node(id+'Globe').material.color.set(on?'#fff4c4':i===0?'#e2edf1':'#dbac71');
          node(id+'Globe').material.emissive.set(on?'#ffcb66':'#000000');
          node(id+'Globe').material.emissiveIntensity=.55;
          if(seconds===3600) observe(i,science.lampEntry(!i));
          return (on?m.watts:0)+' W · '+m.wh.toFixed(1)+' Wh';
        });
        meters.forEach((meter,i)=>{
          const label=lamps[ids.findIndex(id=>slot(id)===i)]??'빈 소켓';
          if(meter.last!==label) {meter.last=label;meter.update(label,'#245363');}
        });
        const status=power?(connected?'각 800 lm':ids.some(id=>slot(id)>=0)?'한 전구 800 lm':'전원 켜짐 · 빈 소켓'):seconds===3600?'측정 끝':'전원 꺼짐';
        current=status+' · 함께 켠 시간 '+(seconds/60).toFixed(1)+'분';
        details='LED '+lamps[0]+' · 백열 '+lamps[1];break;
      }
    }
  }
  function visuals() {
    if(cable) {
      const end=tools.Plug.mesh.position,start=vector(0,.13,-.32),delta=end.clone().sub(start);
      cable.position.copy(start).addScaledVector(delta,.5);
      cable.scale.y=delta.length();cable.quaternion.setFromUnitVectors(up,delta.normalize());
    }
    if(held) {
      const p=tools[held].mesh.position;
      bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});
    }
    const preview=aim===undefined?'놓을 자리로 끌어 주세요':aim<0?'분리':labels[aim];
    const lines=held?['일시 정지 · '+preview,details]:[current,details];
    options.onLiveReading?.('모형 · '+lines.join(' · '));
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
  }
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){advance();acc-=dt;}
    visuals();bench.renderer.render(bench.scene,bench.camera);

  }
  reset(options.initialValue);
  return experimentLoop(bench,animate,()=>held || moving(world) ||
    (q==='resource-stocks' && slot('Plug')>=0 && trial.seconds<600) ||
    (q==='renewable-site' && atRest(ids[1])) ||
    (q==='reuse' && trial.old+trial.made<10 && ids.some(id=>slot(id)>=0)) ||
    (q==='efficient-home' && trial.power && ids.some(id=>slot(id)>=0) && trial.seconds<3600),
    ()=>{previous=undefined;},{
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){reset();},
    newOrder(){reset(saved);},
    changeSky(){trial.night=!trial.night;},
    turnPanel(){trial.turned=!trial.turned;node('Solar').rotation.y=trial.turned?Math.PI:0;},
    switchLights,
    dispose(){unbind();world.free();bench.dispose([model]);},
  });
}

export { mountG5HeatThermometer3D, mountG5HeatContact3D, mountG5HeatConduction3D,
  mountG5HeatPaths3D, mountG5HeatInsulation3D } from './g5Heat3dRuntime.js';
export const mountG5ResStocks3D=(canvas,options)=>mount(canvas,'resource-stocks',options);
export const mountG5ResSite3D=(canvas,options)=>mount(canvas,'renewable-site',options);
export const mountG5ResReuse3D=(canvas,options)=>mount(canvas,'reuse',options);
export const mountG5ResEfficient3D=(canvas,options)=>mount(canvas,'efficient-home',options);
