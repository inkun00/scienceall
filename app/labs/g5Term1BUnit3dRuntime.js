import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term1BUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const tools={
  muscles:['Flex','Extend'],
  digestion:['Food'], breathing:['Membrane'], circulation:['Load'], excretion:['Probe'],
};
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const {clamp,lessons}=science;
function renalProbe(model,node,canvas,bench,options) {
  const probe=node('Probe'),ray=new THREE.Raycaster(),delta=vec();
  const sites=Object.keys(science.renalNames);
  const surfaces=[node('Tray'),...sites.map(node)];
  const rings={};
  model.updateMatrixWorld(true);
  for(const site of sites) {
    const organ=node(site);
    organ.traverse(mesh=>{if(mesh.isMesh) mesh.userData.site=site;});
    // Guide rings sit on the actual surface and are excluded from the hit test.
    const aim=node(site+'Aim')??organ;
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.064,.011,8,40),
      new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}));
    ring.rotation.x=-Math.PI/2;
    aim.getWorldPosition(ring.position);
    ring.position.y=new THREE.Box3().setFromObject(organ,true).max.y+.009;
    model.add(ring);rings[site]=ring;
  }
  const pointer=e=>{
    const r=canvas.getBoundingClientRect();
    return vec(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
  };
  let touching;
  return {
    start(e){delta.copy(probe.position).project(bench.camera).sub(pointer(e));},
    move(e){
      // Keep the tip offset from the finger and lower it onto the first visible mesh.
      const cursor=pointer(e), tip=cursor.clone().add(delta);
      ray.setFromCamera(tip,bench.camera);
      const hit=ray.intersectObjects(surfaces,true)[0];
      touching=null;
      if(hit) {
        probe.position.copy(hit.point);
        if([cursor.x,cursor.y,tip.x,tip.y].every(v=>Math.abs(v)<=1)) touching=hit.object.userData.site;
      } else probe.position.copy(ray.ray.at(bench.camera.position.distanceTo(vec()),vec()));
      return touching;
    },
    display(trace,held){
      const next=science.renalNext(trace);
      for(const site of sites) rings[site].visible=next.includes(site);
      if(!held) touching=null;
      const target=next.length===2?'콩팥':science.renalNames[next[0]];
      const label=touching?science.renalNames[touching]+(next.includes(touching)?' · 놓으세요':'')
        :target?('○ '+target):'두 길 관찰 완료';
      options.onLiveReading?.(label+' · '+trace.length+'/8');
    }
  };
}
const up=vec(0,1,0);
function bloodFlow(node,camera) {
  // Draw outlined arrows over the opaque vessels, aligned to the projected route.
  const geometry=new THREE.BufferGeometry(),vertices=[],colors=[];
  for(const [scale,color] of [[1,0x102939],[.68,0xfff68a]]) {
    for(const [x,y] of [[.088,0],[-.056,.068],[-.056,-.068]]) {
      vertices.push(x*scale,y*scale,0);
      colors.push(...new THREE.Color(color).toArray());
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const material=new THREE.MeshBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false});
  const cells=Array.from({length:8},(_,i)=>node('Cell'+i));
  const route=cells.map((_,i)=>node('Route'+i).position);
  for(const cell of cells) {
    cell.geometry=geometry;cell.material=material;cell.scale.setScalar(1);cell.renderOrder=10;
  }
  const from=vec(),to=vec();
  return phase=>cells.forEach((cell,i)=>{
    // Stagger the two loops so arrows do not arrive at the heart together.
    const t=(phase*.55+i+(i>=4 ? .5 : 0))%8,k=Math.floor(t);
    const a=route[k],b=route[(k+1)%8];
    cell.position.lerpVectors(a,b,t-k);
    from.copy(a).project(camera);to.copy(b).project(camera).sub(from);
    cell.quaternion.copy(camera.quaternion);
    cell.rotateZ(Math.atan2(to.y,to.x*camera.aspect));
  });
}
// The ring marks the pickup area only. Landing still uses the food's center and collider.
function foodGrip(model,targets,food,camera,canvas) {
  const grip=new THREE.Mesh(new THREE.CircleGeometry(1,64),
    new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
  grip.userData.part='Food';
  targets.push(grip);
  for(const [inner,outer,color] of [[.84,1,0x583c10],[.88,.96,0xffde60]]) {
    const ring=new THREE.Mesh(new THREE.RingGeometry(inner,outer,64),
      new THREE.MeshBasicMaterial({color,toneMapped:false,transparent:true,depthTest:false,depthWrite:false}));
    ring.renderOrder=5;
    grip.add(ring);
  }
  model.add(grip);
  const view=vec();
  return ()=>{
    grip.position.copy(food.position);
    grip.quaternion.copy(camera.quaternion);
    const depth=-view.copy(food.position).applyMatrix4(camera.matrixWorldInverse).z;
    const pixel=2*depth/(camera.projectionMatrix.elements[5]*Math.max(1,canvas.clientHeight));
    grip.scale.setScalar(Math.max(22.1*pixel,food.scale.x*1.32));
  };
}
async function mount(canvas,q,options={}) {
  await initializePhysics();
  const model=(await new GLTFLoader().loadAsync('/models/g5-body-'+q+'.glb')).scene;
  const circulation=q==='circulation';
  const framing={
    muscles:[vec(-1.53,0,-1.03),vec(1.53,.51,.78),vec(0,9,3)],
    digestion:[vec(-1.53,0,-1.1),vec(1.53,.65,.78),vec(0,9,3)],
    breathing:[vec(-.75,0,-.58),vec(.75,1.18,.38),vec(.08,.16,6.5)],
    circulation:[vec(-1.3,.08,-1.07),vec(1.3,.42,.83),vec(0,8,3)],
    excretion:[vec(-1.49,0,-.75),vec(1.49,.44,.75),vec(0,8,3)],
  };
  const [min,max,direction]=framing[q];
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(min,max),
    {direction,minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(o=>nodes.set(o.name,o));
  const node=id=>nodes.get(id);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.49,.031,.75).setTranslation(0,.047,0));
  const organs=Array.from({length:4},(_,i)=>(i-1.5)*.67);
  if(q==='digestion') for(const x of organs)
    world.createCollider(RAPIER.ColliderDesc.cylinder(.008,.20).setTranslation(x,.322,-.20));
  const targets=[],highlights={},items={};
  for(const id of tools[q]) {
    const mesh=node(id),home=mesh.position.clone();
    if(id==='Load') mesh.scale.multiply(vec(2,1.35,1.5));
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(home.x,home.y,home.z));
    let collider;
    if(id==='Food') {
      home.y=.078+science.foodRadius(-1);
      collider=RAPIER.ColliderDesc.ball(science.foodRadius(-1));
    }
    else {
      const bounds=new THREE.Box3().setFromObject(mesh);
      const half=bounds.getSize(vec()).multiplyScalar(.5),offset=bounds.getCenter(vec()).sub(home);
      collider=RAPIER.ColliderDesc.cuboid(half.x,half.y,half.z).setTranslation(offset.x,offset.y,offset.z).setSensor(true);
    }
    const shape=world.createCollider(collider,rb);
    items[id]={mesh,home,rb,shape};
    bench.preparePart(mesh,id,targets,highlights);
    if(id==='Load') bench.addGrabHitbox(mesh,.46/mesh.scale.x,.19/mesh.scale.y,.39/mesh.scale.z,id,targets);
  }
  const board=['excretion','breathing','digestion'].includes(q)?null:bench.createWallBoard(0,1.03,-1.33,2.6,.50);
  const plaque=(label,x,z,w=.48,y=.12)=>bench.createPlaque(label,'#27545e',x,y,z,w,.10,-1);
  if(q==='digestion') organs.forEach((x,i)=>{
    const {mesh}=bench.createPlaque(lessons[q][2][i],'#193b4a',x,.14,.14,.61,.19,-1.26);
    mesh.material.map.repeat.set(.48,.54);
    mesh.material.map.offset.set(.26,.23);
  });
  if(q==='excretion') for(const [label,x] of [['콩팥 가',-1.04],['콩팥 나',1.04]])
    bench.createPlaque(label,'#27545e',x,.11,.08,.73,.20,-1.4,62);
  if(q==='muscles') for(const id of tools[q]) bench.addGrabHitbox(node(id),.50,.16,.43,id,targets);
  const moveBlood=circulation?bloodFlow(node,bench.camera):null;
  let pendingCycle=null;
  if(circulation) {
    const labelAt=(label,x,z,y)=>{
      const {mesh}=bench.createPlaque(label,'#193b4a',x,y,z,.46,.17,-1.26);
      mesh.material.map.repeat.set(.40,.56);
      mesh.material.map.offset.set(.30,.22);
    };
    ['폐','심장','온몸'].forEach((label,i)=>labelAt(label,(i-1)*.85,-.51,.31));
    lessons[q][2].forEach((label,i)=>labelAt(label,(i-1)*.52,.67,.12));
  }
  const probe=q==='excretion'?renalProbe(model,node,canvas,bench,options):null;
  const [title,guide]=lessons[q];
  const updateGrip=q==='digestion'?foodGrip(model,targets,node('Food'),bench.camera,canvas):null;
  let state,held=null,flight=null,frame,phase=0,respPhase=0;
  const plane=new THREE.Plane(),hit=vec(),offset=vec();
  const armTravel=.32;
  function poseArm(angle) {
    const arm=node('Forearm');
    arm.rotation.y=THREE.MathUtils.degToRad(angle-180);
    function span(part,a,b) {
      const d=b.clone().sub(a);
      part.position.copy(a).lerp(b,.5);
      part.scale.y=d.length();
      part.quaternion.setFromUnitVectors(up,d.normalize());
    }
    for(const id of tools.muscles) {
      const {mesh,home}=items[id],band=node(id+'Band'),pin=node(id+'Pin');
      const pull=armTravel*(id==='Flex'?state.flex:1-state.flex);
      mesh.position.z=home.z+pull;
      const corner=vec(home.x,home.y,band.position.z);
      span(node(id+'Cord'),mesh.position,corner);
      const length=.78-pull;
      band.position.x=-.49+length/2;
      band.scale.set(length/2,.056/Math.sqrt(length),.056/Math.sqrt(length));
      // The same length unwinds from the elbow drum as the band shortens.
      const hub=arm.position,radius=Math.abs(corner.z-hub.z);
      let last=vec(hub.x,corner.y,corner.z);
      span(node(id+'Tendon'),vec(-.49+length-.025,corner.y,corner.z),last);
      const start=(id==='Flex'?1:-1)*Math.PI/2;
      const end=Math.atan2(pin.position.z,pin.position.x)-arm.rotation.y;
      for(let j=0;j<12;j++){
        const t=start+(end-start)*(j+1)/12;
        const next=vec(hub.x+radius*Math.cos(t),corner.y,hub.z+radius*Math.sin(t));
        span(node(id+'Wrap'+j),last,next);
        last=next;
      }
    }
  }
  const change=(action,v)=>{state=science.observe(q,state,action,v);};
  const publish=()=>options.onChange?.(state);
  function refresh() {
    let reading='';
    if(q==='muscles') {
      const angle=science.elbowAngle(state.flex);
      poseArm(angle);
      reading='팔꿈치 안쪽 각도 (모형 예시) '+angle.toFixed(0)+'°';
    } else if(q==='digestion') {
      const radius=science.foodRadius(state.station);
      node('Food').scale.setScalar(radius);
      items.Food.shape.setRadius(radius);
      reading=state.station<0?'입부터 시작하세요':lessons[q][2][state.station]+' · '+science.digestion[state.station][0];
    } else if(q==='breathing') {
      const {chest,lung}=science.breath(state.stroke);
      node('Membrane').position.y=.46-.23*state.stroke;
      const skirt=node('RubberSkirt');skirt.position.y=node('Membrane').position.y;
      skirt.scale.y=Math.max(.005,.46-skirt.position.y);
      for(let i=0;i<2;i++) node('Lung'+i).scale.setScalar(Math.cbrt(lung));
      reading='모형 속 공간 '+chest.toFixed(2)+'배 · 풍선 '+lung.toFixed(2)+'배';
    } else if(q==='circulation') {
      node('Load').position.x=(state.load-1)*.52;
      reading=lessons[q][2][state.load]+' · '+science.modelRate(state.load);
    } else {
      probe.display(state.renalTrace,held);
      return;
    }
    const lines=[reading,'관찰 기록 '+state.entries.filter(Boolean).length+' / '+state.entries.length];
    if(board) board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    if(q==='breathing') options.onLiveReading?.(reading);
  }

  function kinematic(id) {
    const {rb,mesh}=items[id];
    rb.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    rb.setTranslation(mesh.position,true);
    rb.setNextKinematicTranslation(mesh.position);
  }
  function launch(id,i) {
    const {mesh,rb}=items[id];
    mesh.position.set(organs[i],.55,-.20);
    rb.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    rb.setTranslation(mesh.position,true);
    rb.setLinvel(vec(),true);rb.setAngvel(vec(),true);
    rb.lockRotations(true,true);
    flight={id,i};
  }
  function drag(ray,event) {
    if(held==='Probe') {probe.move(event);refresh();return;}
    if(!held || !ray.ray.intersectPlane(plane,hit)) return;
    hit.add(offset);
    const {mesh}=items[held];
    hit.x=clamp(hit.x,-1.34,1.34);hit.z=clamp(hit.z,-.65,.70);
    if(held==='Load') change('exercise',1+hit.x/.52);
    else if(held==='Membrane') change('breathe',(.46-hit.y)/.23);
    else if(held==='Flex'||held==='Extend') {
      const travel=Math.max(0,hit.z-beforeGesture.position.z);
      state={...state,flex:clamp(beforeGesture.state.flex+(held==='Flex'?1:-1)*travel/armTravel,0,1)};
    } else mesh.position.set(hit.x,.33+mesh.scale.x,hit.z);
    refresh();
  }
  let beforeGesture;
  function release(cancelled,event) {
    if(!held) return;
    const id=held,{mesh,home}=items[id],p=mesh.position;
    if(cancelled) {
      state=beforeGesture.state;
      p.copy(beforeGesture.position);
      held=null;bench.showHand(null);refresh();kinematic(id);
      return;
    }
    if(id==='Food') {
      const i=organs.findIndex(x=>Math.hypot(p.x-x,p.z+.20)<.22);
      if(i===state.station+1 && i>=0) {
        options.onHint?.('음식 모형이 내려앉는 모습을 보세요.');
        launch(id,i);
      }
      else {
        if(state.station<0) p.copy(home);else p.set(organs[state.station],.33+mesh.scale.x,-.20);
        foodHint();
      }
    } else if(id==='Probe') {
      const site=probe.move(event);
      if(site) change('probe',site);
      p.copy(home);
      const prefix=site?'':'탐침 끝이 기관에 닿지 않았어요. ';
      options.onHint?.(prefix+science.renalHint(state.renalTrace));
    } else if(q==='muscles') {
      state=science.observe(q,beforeGesture.state,'pull',state.flex);
    } else if(id==='Load' && !state.entries[state.load]) {
      pendingCycle={load:state.load,seconds:0};
      options.onHint?.(lessons[q][2][state.load]+' 관찰 중 · 심장 박동을 보며 혈액이 흐르는 방향으로 화살표를 따라가 보세요.');
    } else if(id==='Load') circulationHint();
    held=null;bench.showHand(null);refresh();publish();
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick,ray,event) {
      // A sample already falling onto a station must settle before it can be lifted again.
      if(flight) return;
      beforeGesture={state,position:node(pick.part).position.clone()};
      held=pick.part;
      if(held==='Probe') {probe.start(event);return;}
      if(held==='Load' && pendingCycle) {pendingCycle=null;circulationHint();}
      offset.copy(node(held).position).sub(pick.point);
      const normal=held==='Membrane'?bench.camera.getWorldDirection(vec()):up.clone();
      if(held==='Membrane'){normal.y=0;normal.normalize();}
      plane.setFromNormalAndCoplanarPoint(normal,pick.point);
    },
    onItemMove:drag,onItemUp:release,
  });
  function foodHint() {
    options.onHint?.(state.ready?'네 기관에서 음식이 어떻게 변했는지 기록을 비교해 보세요.':
      '노란 원 안을 잡고 음식 모형을 '+lessons[q][2][state.station+1]+'에 놓으세요.');
  }
  function circulationHint() {
    const next=state.entries.findIndex(e=>!e),labels=lessons[q][2];
    if(state.ready) options.onHint?.('세 단계의 심박 수와 호흡 수를 비교해 보세요.');
    else if(state.entries[state.load])
      options.onHint?.(labels[state.load]+' 기록 완료 · '+labels[next]+' 눈금에 손잡이를 놓고 관찰하세요.');
    else options.onHint?.(labels[state.load]+' 눈금에서 손잡이를 눌렀다 놓고 기록이 뜰 때까지 관찰하세요.');
  }
  function reset(saved) {
    pendingCycle=null;
    flight=null;held=null;state=science.record(q,saved);
    if(circulation && (state.load || state.entries.some(Boolean))) circulationHint();
    if(probe && state.renalTrace.length) options.onHint?.(science.renalHint(state.renalTrace));
    for(const [id,{mesh,home}] of Object.entries(items)) {
      mesh.position.copy(home);mesh.rotation.set(0,0,0);kinematic(id);
    }
    if(q==='digestion' && state.station>=0) {
      node('Food').position.set(organs[state.station],.33+science.foodRadius(state.station),-.20);
      foodHint();
    }
    bench.showHand(null);bench.setHighlights(highlights,null);refresh();publish();
  }
  let acc=0,previous;
  function animate(now) {
    const dt=Math.min(.08,(now-(previous??now))/1000);
    previous=now;acc+=dt;
    while(acc>=world.timestep) {
      for(const [id,{rb,mesh}] of Object.entries(items)) {
        rb.resetForces(true);rb.resetTorques(true);
        if(flight?.id!==id) {rb.setNextKinematicTranslation(mesh.position);rb.setNextKinematicRotation(mesh.quaternion);}
      }
      world.step();acc-=world.timestep;
      if(flight) {
        const {id,i}=flight,{mesh,rb}=items[id];mesh.position.copy(rb.translation());
        const equilibrium=.33+mesh.scale.x;
        if(Math.abs(mesh.position.y-equilibrium)<.004 && Math.abs(rb.linvel().y)<.014) {
          change('land',i);flight=null;refresh();
          mesh.position.y=.33+mesh.scale.x;kinematic(id);foodHint();publish();
        }
      }
    }
    if(q==='circulation') {
      const [heart,lung]=science.rates[state.load];
      let elapsed=dt;
      if(pendingCycle) {
        // Pause the model and its observation together if the student scrolls away.
        const rect=canvas.getBoundingClientRect();
        if(document.hidden || document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)!==canvas)
          elapsed=0;
      }
      phase+=elapsed*heart/60;respPhase+=elapsed*lung/60;
      const pulse=1+.14*Math.max(0,Math.sin(phase*2*Math.PI))**3;
      node('Heart').scale.set(.16*pulse,.15*pulse,.13*pulse);
      node('Lungs').scale.setScalar(1+.10*Math.sin(respPhase*2*Math.PI));
      moveBlood(phase);
      if(pendingCycle) {
        pendingCycle.seconds+=elapsed;
        if(pendingCycle.seconds>=science.breathSeconds(state.load)) {
          change('cycle',pendingCycle);pendingCycle=null;
          circulationHint();refresh();publish();
        }
      }
    }
    if(held && held!=='Probe') {
      const p=node(held).position;bench.showHand({x:p.x+.055,y:p.y+.07,z:p.z+.055,pose:'grab'});
    }
    updateGrip?.();
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){
      if(q==='breathing') bench.cameraRig.reset();
      else bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.39,z:0}});
    },
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model]);},
  };
}
export { mountG5SolDissolve3D, mountG5SolType3D, mountG5SolTemp3D, mountG5SolConc3D,
  mountG5SolCompare3D } from './g5Solutions3dRuntime.js';
export const mountG5BodyMuscles3D=(canvas,options)=>mount(canvas,'muscles',options);
export const mountG5BodyDigestion3D=(canvas,options)=>mount(canvas,'digestion',options);
export const mountG5BodyBreathing3D=(canvas,options)=>mount(canvas,'breathing',options);
export const mountG5BodyCirculation3D=(canvas,options)=>mount(canvas,'circulation',options);
export const mountG5BodyExcretion3D=(canvas,options)=>mount(canvas,'excretion',options);
