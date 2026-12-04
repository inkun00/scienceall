import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term1BUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const tools={
  dissolve:['Sugar','Rod'], 'solute-type':['Salt','Sugar','Rod'], temperature:['Sugar','Heat'],
  concentration:['Salt','Piston'], compare:['Float'], muscles:['Flex','Extend'],
  digestion:['Food'], breathing:['Membrane'], circulation:['Load'], excretion:['Probe'],
};
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const {clamp,lessons}=science;
const kidneySites=[-.77,0,.84];
const up=vec(0,1,0);
const isCup=id=>id==='Salt'||id==='Sugar';
const density=i=>science.brineDensity([2,24][i]);

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const solution=['dissolve','solute-type','temperature','concentration','compare'].includes(q);
  const model=(await new GLTFLoader().loadAsync('/models/g5-'+(solution?'sol-':'body-')+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.40),vec(1.55,1.32,.87)),
    {direction:vec(.48,5,6.5),minZoom:.35,maxPolar:1.565});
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
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(home.x,home.y,home.z));
    let collider;
    if(id==='Float') collider=RAPIER.ColliderDesc.cylinder(science.floatHeight/2,.047).setMass(.12);
    else if(id==='Food') collider=RAPIER.ColliderDesc.ball(.078);
    else {
      const bounds=new THREE.Box3().setFromObject(mesh);
      const half=bounds.getSize(vec()).multiplyScalar(.5),offset=bounds.getCenter(vec()).sub(home);
      collider=RAPIER.ColliderDesc.cuboid(half.x,half.y,half.z).setTranslation(offset.x,offset.y,offset.z).setSensor(true);
    }
    const shape=world.createCollider(collider,rb);
    items[id]={mesh,home,rb,shape};
    bench.preparePart(mesh,id,targets,highlights);
  }
  const board=bench.createWallBoard(0,1.03,-1.33,2.6,.50);
  const plaque=(label,x,z,w=.48,y=.12)=>bench.createPlaque(label,'#27545e',x,y,z,w,.10,-1);
  const xs=node('Beaker1')?[-.65,.65]:[0];
  if(q==='compare'||q==='solute-type') xs.forEach((x,i)=>plaque(lessons[q][2][i],x,.18,.58));
  if(q==='digestion') organs.forEach((x,i)=>plaque(lessons[q][2][i],x,.13));
  if(q==='excretion') kidneySites.forEach((x,i)=>plaque(lessons[q][2][i],x,.16));
  if(q==='muscles') {plaque('굽히기',-.85,.67);plaque('펴기',-.35,.67);}
  if(q==='circulation') {
    ['폐','심장','온몸'].forEach((label,i)=>plaque(label,(i-1)*.85,-.55));
    lessons[q][2].forEach((label,i)=>plaque(label,(i-1)*.52,.65,.35));
  }
  const scale=q==='dissolve'?plaque('100 g',0,.19,.40,.21):null;
  let scaleText='';
  if(q==='concentration') node('Liquid0').material=node('Liquid0').material.clone();
  const marker=q==='excretion'?new THREE.Mesh(new THREE.TorusGeometry(.13,.012,10,48),
    new THREE.MeshStandardMaterial({color:0xffd859})):null;
  if(marker) {marker.rotation.x=Math.PI/2;model.add(marker);}
  const [title,guide]=lessons[q];
  let state,held=null,flight=null,tilt=0,frame,phase=0,respPhase=0;
  const plane=new THREE.Plane(),hit=vec(),offset=vec(),last=vec();
  let startFlex=0, heatSetting=20, heatTime=0;
  const falling=[];
  const crystalGeometry=new THREE.IcosahedronGeometry(.017,0);
  const crystalMaterial=new THREE.MeshStandardMaterial({color:0xfff6d7});
  function clearCrystals() {
    for(const {mesh,rb} of falling){model.remove(mesh);world.removeRigidBody(rb);}
    falling.length=0;
  }
  const beakerAt=p=>xs.findIndex(x=>Math.hypot(x-p.x,p.z+.2)<.24);
  const change=(action,v)=>{state=science.observe(q,state,action,v);};
  const publish=()=>options.onChange?.(state);
  const displayFloat=(index)=>science.surface+science.floatHeight/2-science.immersion(density(index));
  function refresh() {
    let reading='';
    if(solution) {
      xs.forEach((x,i)=>{
        const max=q==='solute-type'?50:q==='temperature'?68:24;
        const count=Math.ceil(30*science.residue(q,state,i)/max);
        for(let j=0;j<30;j++) {
          const grain=node('Grain'+i+'_'+j);
          if(grain) grain.visible=j<count;
        }
      });
      for(const id of tools[q].filter(isCup))
        node(id+'Fill').visible=!(q==='solute-type'?state[id==='Salt'?'saltDose':'sugarDose']:state.dose);
    }
    if(q==='dissolve') {
      const mass=science.totalMass(state.water,state.dose)+' g';
      if(mass!==scaleText){scale.update(mass,'#173832');scaleText=mass;}
      reading='저울 '+mass+' · 남은 알갱이 '+science.residue(q,state).toFixed(1)+' g';
    } else if(q==='solute-type') {
      reading='남은 소금 '+science.residue(q,state,0).toFixed(1)+' g · 남은 설탕 '+science.residue(q,state,1).toFixed(1)+' g';
    } else if(q==='temperature') {
      node('Heat').position.x=-.35+.70*(heatSetting-20)/60;
      const mercury=node('Mercury');mercury.scale.y=.28+(state.temp-20)*.005;
      mercury.position.y=.28+mercury.scale.y/2;
      reading=state.temp+' °C · 녹은 설탕 '+(state.dose-science.residue(q,state)).toFixed(1)+' g · 남은 설탕 '+science.residue(q,state).toFixed(1)+' g';
    } else if(q==='concentration') {
      const c=science.concentration(state.water,state.dose),liquid=node('Liquid0');
      liquid.scale.y=.27*(state.water+state.dose*.4)/100;
      liquid.position.y=liquid.scale.y/2;
      liquid.material.color.setHSL(.54,.65,.80-c*.025);
      node('Piston').position.x=1.20-(state.water-100)*.008;
      reading='소금 '+state.dose+' g · 물 '+state.water.toFixed(1)+' g · '+c.toFixed(1)+' % · '+(science.brineDensity(c)/1000).toFixed(3)+' g/mL';
    } else if(q==='compare') reading=flight?'부표가 평형을 찾는 중':state.entries[state.beaker]||'눈금 한 칸 2 cm';
    else if(q==='muscles') {
      const angle=science.elbowAngle(state.flex);
      node('Forearm').rotation.y=-(180-angle)*Math.PI/180;
      ['Flex','Extend'].forEach((id,i)=>{
        const side=i?-1:1,a=vec(-.76,.30,-.20+side*.11);
        const b=node('Forearm').localToWorld(vec(.18,.02,side*.07));
        const length=.54-.16*(i?1-state.flex:state.flex);
        const end=a.clone().add(vec(length,0,0));
        const band=node(id+'Band');
        band.position.copy(a).lerp(end,.5);band.scale.set(length/2,.033/Math.sqrt(length),.040);
        const tendon=node(id+'Tendon'),dir=b.clone().sub(end);
        tendon.position.copy(end).lerp(b,.5);tendon.scale.set(.024,dir.length(),.024);
        tendon.quaternion.setFromUnitVectors(up,dir.normalize());
      });
      reading='팔꿈치 안쪽 각도 '+angle.toFixed(0)+'°';
    } else if(q==='digestion') {
      const size=state.station<0?1:science.digestion[state.station][1];
      node('Food').scale.setScalar(.078*size);
      items.Food.shape.setRadius(.078*size);
      reading=state.station<0?'입부터 시작하세요':lessons[q][2][state.station]+' · '+science.digestion[state.station][0];
    } else if(q==='breathing') {
      const {chest,lung}=science.breath(state.stroke);
      node('Membrane').position.y=.46-.23*state.stroke;
      const skirt=node('RubberSkirt');skirt.position.y=node('Membrane').position.y;
      skirt.scale.y=Math.max(.005,.46-skirt.position.y);
      for(let i=0;i<2;i++) node('Lung'+i).scale.setScalar(Math.cbrt(lung));
      reading='흉강 부피 '+chest.toFixed(2)+'배 · 풍선 부피 '+lung.toFixed(2)+'배';
    } else if(q==='circulation') {
      node('Load').position.x=(state.load-1)*.52;
      const [heart,lung]=science.rates[state.load];
      reading=lessons[q][2][state.load]+' · 분당 심박 '+heart+'회 · 호흡 '+lung+'회';
    } else {
      marker.visible=state.site>=0;
      if(marker.visible) marker.position.set(kidneySites[state.site],.34,-.22);
      reading=science.renal[state.site]||'탐침 끝을 기관에 대세요';
    }
    const lines=[reading,'관찰 기록 '+state.entries.filter(Boolean).length+' / '+state.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
  }

  function kinematic(id) {
    const {rb,mesh}=items[id];
    rb.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    rb.setTranslation(mesh.position,true);
    rb.setNextKinematicTranslation(mesh.position);
  }
  function launch(id,i) {
    const {mesh,rb}=items[id];
    mesh.position.set(id==='Float'?xs[i]:organs[i],id==='Float'?.72:.55,-.20);
    rb.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    rb.setTranslation(mesh.position,true);
    rb.setLinvel(vec(),true);rb.setAngvel(vec(),true);
    rb.lockRotations(true,true);
    flight={id,i};
  }
  function pour() {
    const p=node(held).position,i=beakerAt(p);
    if(i<0 || tilt<Math.PI/3 || (q==='solute-type' && i!==Number(held==='Sugar'))) return;
    if(!node(held+'Fill').visible) return;
    for(let j=0;j<18;j++) {
      const mesh=new THREE.Mesh(crystalGeometry,crystalMaterial);
      mesh.position.set(xs[i]+.055*Math.cos(j*2.4),p.y+.011*j,-.20+.055*Math.sin(j*2.4));
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...mesh.position.toArray()));
      world.createCollider(RAPIER.ColliderDesc.ball(.017).setSensor(true),rb);
      model.add(mesh);falling.push({mesh,rb,bottom:node('Beaker'+i).position.y+.045});
    }
    change('pour',i);
  }
  function drag(ray) {
    if(!held || !ray.ray.intersectPlane(plane,hit)) return;
    hit.add(offset);
    const {mesh,home}=items[held];
    hit.x=clamp(hit.x,-1.34,1.34);hit.z=clamp(hit.z,-.65,.70);
    if(isCup(held)) {
      mesh.position.set(hit.x,.76,hit.z);
      tilt=Math.max(tilt,clamp((.22-hit.z)*3.9,0,1.42));
      mesh.rotation.z=-tilt;pour();
    } else if(held==='Rod') {
      mesh.position.set(hit.x,.48,hit.z);mesh.rotation.x=-1.30;
      const i=beakerAt(hit);
      if(i>=0 && i===beakerAt(last)) {
        const distance=Math.hypot(hit.x-last.x,hit.z-last.z);
        if(q==='dissolve') change('stir',distance);else change('mix',[i,distance]);
      }
    } else if(held==='Heat') heatSetting=clamp(Math.round(20+60*(hit.x+.35)/.70),20,80);
    else if(held==='Load') change('exercise',1+hit.x/.52);
    else if(held==='Piston') change('inject',(1.20-hit.x)/.32);
    else if(held==='Membrane') change('breathe',(.46-hit.y)/.23);
    else if(held==='Flex'||held==='Extend') {
      const travel=clamp(hit.z-home.z,0,.34);
      mesh.position.z=home.z+travel;
      change('pull',startFlex+(held==='Flex'?1:-1)*travel/.32);
    } else mesh.position.set(hit.x,held==='Probe'?.34:.72,hit.z);
    last.copy(hit);refresh();
  }
  function release() {
    if(!held) return;
    const id=held,{mesh,home}=items[id],p=mesh.position;
    if(id==='Float') {
      const i=beakerAt(p);
      if(i>=0) launch(id,i);
      else if(state.beaker>=0) p.set(xs[state.beaker],displayFloat(state.beaker),-.20);
      else p.copy(home);
    } else if(id==='Food') {
      const i=organs.findIndex(x=>Math.hypot(p.x-x,p.z+.20)<.22);
      if(i===state.station+1 && i>=0) launch(id,i);
      else {
        if(state.station<0) p.copy(home);else p.set(organs[state.station],.33+mesh.scale.x,-.20);
        options.onHint?.(state.station<3?'다음 정거장인 '+lessons[q][2][state.station+1]+'에 놓으세요.':guide);
      }
    } else if(id==='Probe') {
      const i=kidneySites.findIndex(x=>Math.hypot(p.x-x,p.z-.12+.22)<.24);
      if(i>=0) change('probe',i);else p.copy(home);
    } else if(!['Heat','Load','Membrane','Piston'].includes(id)) {
      mesh.rotation.set(0,0,0);p.copy(home);
    } else if(id==='Load') change('exercise',state.load);
    held=null;bench.showHand(null);refresh();publish();
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick) {
      held=pick.part;tilt=0;startFlex=state.flex;
      if(flight?.id===held){flight=null;kinematic(held);}
      last.copy(node(held).position);offset.copy(last).sub(pick.point);
      const normal=held==='Membrane'?bench.camera.getWorldDirection(vec()):up.clone();
      if(held==='Membrane'){normal.y=0;normal.normalize();}
      plane.setFromNormalAndCoplanarPoint(normal,pick.point);
    },
    onItemMove:drag,onItemUp:release,onItemWheel(delta) {
      if(!isCup(held)) return false;
      tilt=clamp(tilt+Math.sign(delta)*.20,0,1.6);
      node(held).rotation.z=-tilt;pour();refresh();return true;
    },
  });
  function reset(saved) {
    clearCrystals();flight=null;held=null;state=science.record(q,saved);heatSetting=state.temp;heatTime=0;
    for(const [id,{mesh,home}] of Object.entries(items)) {
      mesh.position.copy(home);mesh.rotation.set(0,0,0);kinematic(id);
    }
    if(q==='compare' && state.beaker>=0) node('Float').position.set(xs[state.beaker],displayFloat(state.beaker),-.20);
    if(q==='digestion' && state.station>=0) node('Food').position.set(organs[state.station],.33+.078*science.digestion[state.station][1],-.20);
    bench.showHand(null);bench.setHighlights(highlights,null);refresh();publish();
  }
  let acc=0,previous;
  function animate(now) {
    const dt=Math.min(.08,(now-(previous??now))/1000);
    previous=now;acc+=dt;
    while(acc>=world.timestep) {
      for(const [id,{rb,mesh}] of Object.entries(items)) {
        rb.resetForces(true);rb.resetTorques(true);
        if(flight?.id===id) {
          if(id==='Float') {
            const m=rb.mass(),force=science.buoyancy(rb.translation().y,density(flight.i),m);
            rb.addForce({x:0,y:force-5*m*rb.linvel().y,z:0},true);
          }
        } else {rb.setNextKinematicTranslation(mesh.position);rb.setNextKinematicRotation(mesh.quaternion);}
      }
      for(const {rb} of falling){rb.resetForces(true);rb.resetTorques(true);}
      world.step();acc-=world.timestep;
      for(let j=falling.length-1;j>=0;j--){
        const {rb,mesh,bottom}=falling[j];mesh.position.copy(rb.translation());
        if(mesh.position.y<=bottom){model.remove(mesh);world.removeRigidBody(rb);falling.splice(j,1);}
      }
      if(flight) {
        const {id,i}=flight,{mesh,rb}=items[id];mesh.position.copy(rb.translation());
        const equilibrium=id==='Float'?displayFloat(i):.33+mesh.scale.x;
        if(Math.abs(mesh.position.y-equilibrium)<.004 && Math.abs(rb.linvel().y)<.014) {
          change(id==='Float'?'float':'land',i);flight=null;refresh();
          mesh.position.y=id==='Float'?equilibrium:.33+mesh.scale.x;kinematic(id);publish();
        }
      }
    }
    if(q==='temperature' && heatSetting!==state.temp) {
      heatTime+=dt;
      if(heatTime>=.04) {
        change('heat',state.temp+Math.sign(heatSetting-state.temp));heatTime=0;refresh();
        if(heatSetting===state.temp) publish();
      }
    }
    if(q==='circulation') {
      const [heart,lung]=science.rates[state.load];
      phase+=dt*heart/60;respPhase+=dt*lung/60;
      const pulse=1+.14*Math.max(0,Math.sin(phase*2*Math.PI))**3;
      node('Heart').scale.set(.16*pulse,.15*pulse,.13*pulse);
      node('Lungs').scale.setScalar(1+.10*Math.sin(respPhase*2*Math.PI));
      for(let i=0;i<8;i++){
        const t=(phase*.85+i)%8,k=Math.floor(t);
        node('Cell'+i).position.copy(node('Route'+k).position).lerp(node('Route'+((k+1)%8)).position,t-k);
      }
    }
    if(held) {
      const p=node(held).position;bench.showHand({x:p.x+.055,y:p.y+.07,z:p.z+.055,pose:'grab'});
    }
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.39,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();clearCrystals();crystalGeometry.dispose();crystalMaterial.dispose();world.free();bench.dispose([model]);},
  };
}
export const mountG5SolDissolve3D=(canvas,options)=>mount(canvas,'dissolve',options);
export const mountG5SolType3D=(canvas,options)=>mount(canvas,'solute-type',options);
export const mountG5SolTemp3D=(canvas,options)=>mount(canvas,'temperature',options);
export const mountG5SolConc3D=(canvas,options)=>mount(canvas,'concentration',options);
export const mountG5SolCompare3D=(canvas,options)=>mount(canvas,'compare',options);
export const mountG5BodyMuscles3D=(canvas,options)=>mount(canvas,'muscles',options);
export const mountG5BodyDigestion3D=(canvas,options)=>mount(canvas,'digestion',options);
export const mountG5BodyBreathing3D=(canvas,options)=>mount(canvas,'breathing',options);
export const mountG5BodyCirculation3D=(canvas,options)=>mount(canvas,'circulation',options);
export const mountG5BodyExcretion3D=(canvas,options)=>mount(canvas,'excretion',options);
