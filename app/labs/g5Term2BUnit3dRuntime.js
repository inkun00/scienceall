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
const near=(p,x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const [asset,ids,labels]=exhibits[q];
  const model=(await new GLTFLoader().loadAsync('/models/g5-'+asset+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vector(-1.55,0,-1.4),vector(1.55,1.36,.88)),
    {direction:vector(.48,5,6.5),minZoom:.35,maxPolar:1.565});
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
  const [title,guide]=science.lessons[q];
  let cable;
  if(q==='resource-stocks') {
    cable=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,1,10),new THREE.MeshStandardMaterial({color:0x273842}));
    model.add(cable);
  }
  const meters=q==='efficient-home'?[-.65,.65].map(x=>plaque('대기',x,.203,.08,.46,.088,-1)):[];
  let fuel,runFuel;
  let saved,held,elapsed,current,previous,acc=0,frame;
  const plane=new THREE.Plane(),hit=vector(),offset=vector(),up=vector(0,1,0);
  const slot=id=>tools[id].slot;
  const atRest=id=>slot(id)>=0 && (!tools[id].dynamic ||
    Math.abs(tools[id].mesh.position.y-seat(id).top-science.feet[id][1])<.009);
  function seat(id){return science.terrainSeats[slot(id)];}
  function observe(i,value) {
    if(saved.entries[i]) return;
    const entries=saved.entries.slice();entries[i]=value;
    saved=science.record(q,{entries});options.onChange?.(saved);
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
  function resetTrial(id) {
    elapsed=0;
    if(id==='Plug') runFuel=fuel;
  }
  function release() {
    if(!held) return;
    const id=held,p=tools[id].mesh.position.clone();
    const zones=(xs,zz=z,r=.36)=>xs.findIndex(x=>near(p,x,zz,r));
    let i;
    if(id==='Plug' && (i=zones([-.76,.76],.01))>=0) dock(id,i,i?.76:-.76,.14,.01);
    else if((id==='Solar'||id==='Wind') && (i=zones(science.terrains.map(t=>t.x),z,.45))>=0) {
      const site=science.terrains[i];dock(id,i,site.x+(id==='Wind'?.18:-.18),site.top+.12,z,true);
    } else if((id==='Timber'||id==='Used') && near(p,-.83,z,.41)) {
      const other=id==='Used'?'Timber':'Used';
      tools[other].slot=-1;setPosition(other,tools[other].home);
      dock(id,0,-.83,.45,z);
    } else if((id==='LED'||id==='Filament') && (i=zones([-.65,.65]))>=0 &&
      slot(id==='LED'?'Filament':'LED')!==i) dock(id,i,i?.65:-.65,.183,z);
    if(slot(id)<0) setPosition(id,tools[id].home);
    resetTrial(id);held=null;bench.showHand(null);
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick) {
      held=pick.part;const t=tools[held];
      offset.copy(t.mesh.position).sub(pick.point);plane.setFromNormalAndCoplanarPoint(up,pick.point);
      t.slot=-1;setPosition(held,t.mesh.position);resetTrial(held);
    },
    onItemMove(ray) {
      if(!held||!ray.ray.intersectPlane(plane,hit)) return;
      const p=tools[held].mesh.position;
      hit.add(offset);
      p.set(THREE.MathUtils.clamp(hit.x,-1.31,1.31),.53,THREE.MathUtils.clamp(hit.z,-.64,.65));
    },
    onItemUp:release,
  });
  function reset(initial) {
    saved=science.record(q,initial);held=null;elapsed=0;fuel=40;runFuel=40;current='';
    for(const id of ids){tools[id].slot=-1;setPosition(id,tools[id].home);}
    bench.showHand(null);bench.setHighlights(highlights,null);
    options.onChange?.(saved);
  }
  function advance() {
    for(const {body,mesh,dynamic} of Object.values(tools)) {
      body.resetForces(true);body.resetTorques(true);
      if(!dynamic) body.setNextKinematicTranslation(mesh.position);
    }
    world.step();
    for(const {body,mesh,dynamic} of Object.values(tools)) if(dynamic) mesh.position.copy(body.translation());
    elapsed+=dt;
    switch(q) {
      case 'resource-stocks': {
        const i=slot('Plug'),seconds=i<0?0:elapsed*120;
        const data=science.generator(i===0,seconds,runFuel);
        fuel=data.fuel;
        node('FuelGauge').scale.x=.39*data.fuel/40;
        node('LoadGlobe').material.color.set(i>=0 && data.watts?'#ffe687':'#9eaaaa');
        current=(i<0?0:data.watts)+' W · '+data.wh.toFixed(2)+' Wh · 연료 '+data.fuel.toFixed(2)+' g';
        if(i>=0 && seconds>=600) {
          const m=science.generator(i===0,600,runFuel);
          observe(i,'10분 · '+m.wh.toFixed(2)+' Wh · '+(i?'햇빛 계속 공급':'연료 '+runFuel.toFixed(1)+' → '+m.fuel.toFixed(1)+' g'));
        }
        break;
      }
      case 'renewable-site': {
        const readings=ids.map((id,k)=>{
          if(!atRest(id)) return '—';
          const i=slot(id),w=science.sitePower(science.terrains[i],k===1);
          if(k===1) node('Rotor').rotation.z+=w*.16*dt;
          const reading=w.toFixed(1)+' W';
          observe(3*k+i,reading);return reading;
        });
        current='태양광 '+readings[0]+' · 풍력 '+readings[1];break;
      }
      case 'reuse': {
        const reused=slot('Used')>=0,feeding=reused||slot('Timber')>=0;
        const m=science.packing(feeding?elapsed*2:0,reused);
        for(let i=0;i<10;i++) node('Box'+i).visible=i<m.boxes;
        node('WoodGauge').scale.x=1.80*(20-m.wood)/20;
        current='상자 '+m.boxes+'/10개 · 새 목재 '+m.wood+'단위 · 절약 '+m.saved+'단위';
        if(m.boxes===10) observe(Number(reused),current);break;
      }
      case 'efficient-home': {
        const on=ids.every(id=>slot(id)>=0);
        if(!on) {
          elapsed=0;
          for(const meter of meters) if(meter.last!=='대기'){
            meter.last='대기';meter.update('대기','#245363');
          }
        }
        const seconds=Math.min(3600,elapsed*720);
        const lamps=ids.map((id,i)=>{
          const m=science.lighting(i===0,seconds);
          node(id+'Globe').material.color.set(on?'#fff4c4':i===0?'#e2edf1':'#dbac71');
          const socket=slot(id);
          if(socket>=0) {
            const label=on?m.lumens+' lm · '+m.watts+' W · '+m.wh.toFixed(1)+' Wh':'대기';
            if(meters[socket].last!==label){
              meters[socket].last=label;meters[socket].update(label,'#245363');
            }
          }
          if(seconds===3600) observe(i,m.lumens+' lm · '+m.watts+' W · '+m.wh+' Wh');
          return m;
        });
        current=on?'각 800 lm · '+Math.round(seconds/60)+'분 · LED 9 W / '+lamps[0].wh.toFixed(1)+' Wh · 백열 60 W / '+lamps[1].wh.toFixed(1)+' Wh':'비교할 전구 두 개를 끼우세요';
        break;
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
    const count=saved.entries.filter(Boolean).length;
    const lines=[current,'관찰 기록 '+count+' / '+saved.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
  }
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){advance();acc-=dt;}
    visuals();bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});},
    resetCamera:bench.cameraRig.reset,
    resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();world.free();bench.dispose([model]);},
  };
}

export { mountG5HeatThermometer3D, mountG5HeatContact3D, mountG5HeatConduction3D,
  mountG5HeatPaths3D, mountG5HeatInsulation3D } from './g5Heat3dRuntime.js';
export const mountG5ResStocks3D=(canvas,options)=>mount(canvas,'resource-stocks',options);
export const mountG5ResSite3D=(canvas,options)=>mount(canvas,'renewable-site',options);
export const mountG5ResReuse3D=(canvas,options)=>mount(canvas,'reuse',options);
export const mountG5ResEfficient3D=(canvas,options)=>mount(canvas,'efficient-home',options);
