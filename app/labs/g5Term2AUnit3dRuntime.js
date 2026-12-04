import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term2AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const parts={
  station:['Thermo','Wind','Rain'], 'dew-fog-cloud':['Parcel'], 'sea-breeze':['Lamp','Shade'],
  'pressure-map':['Barometer'],
};
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;
const near=(p,x,z,r=.28)=>Math.hypot(p.x-x,p.z-z)<r;
const sites=[-.91,0,.91];
const centerZ=-.20;

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const model=(await new GLTFLoader().loadAsync('/models/g5-wx-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.40),vec(1.55,1.35,.88)),
    {direction:vec(.48,5,6.5),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(object=>nodes.set(object.name,object));
  const node=name=>nodes.get(name);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  const box=(half,pos,parent)=>world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(...pos),parent);
  box([1.49,.031,.75],[0,.047,0]);
  const tools={}, targets=[],highlights={};
  for(const id of parts[q]) {
    const mesh=node(id),home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...home.toArray()));
    const bounds=new THREE.Box3().setFromObject(mesh);
    const half=bounds.getSize(vec()).multiplyScalar(.5), offset=bounds.getCenter(vec()).sub(home);
    world.createCollider(RAPIER.ColliderDesc.cuboid(...half.toArray()).setTranslation(...offset.toArray()).setSensor(true),body);
    bench.preparePart(mesh,id,targets,highlights);
    tools[id]={mesh,home,body};
  }
  const plaque=(label,x,z,w=.67)=>bench.createPlaque(label,'#27545e',x,.13,z,w,.10,-1);
  const [title,guide,labels]=science.lessons[q];
  const signage={
    station:[['나무 그늘',-.91],['운동장',0],['강가',.91]],
    'dew-fog-cloud':labels.map((l,i)=>[l,sites[i]]),
    'sea-breeze':[['육지',-.65],['바다',.65]],'pressure-map':[['서쪽 마을',-.73],['동쪽 마을',.73]],
  };
  signage[q].forEach(([l,x])=>plaque(l,x,.18,.51));
  if(q==='station') ['온습도계','풍향·풍속계','우량계'].forEach((l,i)=>plaque(l,sites[i],.68));
  const board=bench.createWallBoard(0,1.06,-1.33,2.70,.53);
  let state,held=null,selected=null;
  let lastReading='',night=false,phase=0,frame,previous,acc=0;
  const drops=[];
  const plane=new THREE.Plane(),hit=vec(),offset=vec(),up=vec(0,1,0);
  const sphere=new THREE.SphereGeometry(1,12,8);
  const colors={sand:0xdebc7e,rock:0x626c63,water:0x40b8ed,oil:0xf5ba39,mud:0x90603c,white:0xf1faff};
  const paint=Object.fromEntries(Object.entries(colors).map(([k,color])=>[k,new THREE.MeshStandardMaterial({color})]));
  function bead(radius,color) {
    const mesh=new THREE.Mesh(sphere,paint[color]);
    mesh.scale.setScalar(radius);model.add(mesh);return mesh;
  }
  function updateBoard() {
    const lines=[lastReading||'기구를 손으로 잡고 실험하세요.', '관찰 기록 '+state.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
  }
  function log(i,data) {
    state=science.observe(q,state,i,data);lastReading=state.entries[i];updateBoard();options.onChange?.(state);
  }
  function hint(message) {options.onHint?.(message);}
  function home(id) {
    const {mesh,home:p}=tools[id];mesh.position.copy(p);mesh.rotation.set(0,0,0);
  }
  if(q==='dew-fog-cloud' || q==='sea-breeze') {
    for(let i=0;i<36;i++){const mesh=bead(.014,'water');mesh.visible=false;drops.push(mesh);}
  }
  function visuals() {
    if(q==='sea-breeze') {
      const {land,sea}=science.breeze(night);
      node('Arrow').rotation.y=night?0:Math.PI;
      [land,sea].forEach((t,i)=>{
        const m=node('Mercury'+i);m.scale.y=(t-10)*.012;m.position.y=.15+m.scale.y/2;
      });
    }
  }
  function release() {
    if(!held) return;
    const id=held,p=node(id).position,at=near(p,0,centerZ);
    if(q==='station' || id==='Parcel' || id==='Barometer') {
      const xs=id==='Barometer'?[-.73,.73]:sites;
      const i=xs.findIndex(x=>near(p,x,centerZ,.37));
      if(i<0) home(id);
      else if(q==='station') {
        const k=parts.station.indexOf(id);
        p.set(xs[i]+(k-1)*.18,.15,centerZ+.12);log(i*3+k);
      } else if(id==='Parcel') {
        p.set(xs[i], [.24,.32,.84][i],centerZ);
        selected=i;log(i);
      } else {p.set(xs[i],.19,centerZ+.15);log(i);}
    } else if(q==='sea-breeze') {
      night=id==='Shade' && at;
      if(night) node('Shade').position.set(0,.74,centerZ);else home('Shade');
      log(Number(night));
    } else home(id);
    held=null;bench.showHand(null);visuals();
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick) {
      held=pick.part;
      offset.copy(node(held).position).sub(pick.point);
      plane.setFromNormalAndCoplanarPoint(up,pick.point);
    },
    onItemMove(ray) {
      if(!held || !ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);const p=node(held).position;
      const x=clamp(hit.x,-1.30,1.30),z=clamp(hit.z,-.60,.66);
      if(held==='Lamp') return;
      p.set(x,held==='Shade'?.74:.47,z);
    },
    onItemUp:release,
  });
  function updateParticles() {
    for(let i=0;i<drops.length;i++) {
      const dot=drops[i],f=(phase*1.55+i/36)%1,angle=i*2.4;
      dot.visible=true;
      if(q==='dew-fog-cloud' && selected!==null) {
        dot.material=paint.water;
        const y=[.18,.27,.83][selected];
        dot.position.set(sites[selected]+.22*Math.cos(angle)*Math.sqrt(i/36),
          y+(selected===0?0:.072*Math.sin(phase+i)),centerZ+.14*Math.sin(angle));
      } else if(q==='sea-breeze') {
        dot.material=paint.white;dot.visible=i<16;
        dot.position.set((night?1:-1)*(2*f-1)*.72,.32+.21*f**5+.019*Math.sin(angle),centerZ+.05*Math.cos(angle));
      } else dot.visible=false;
    }
  }
  function advance(dt) {
    for(const {body,mesh} of Object.values(tools)) {
      body.resetForces(true);body.resetTorques(true);
      body.setNextKinematicTranslation(mesh.position);body.setNextKinematicRotation(mesh.quaternion);
    }
    world.step();
  }
  function reset(saved) {
    held=null;selected=null;
    state=science.record(q,saved);lastReading=state.entries.filter(Boolean).at(-1)||'';
    night=q==='sea-breeze' && !!state.entries[1];
    for(const id of parts[q]) home(id);
    if(night) node('Shade').position.set(0,.74,centerZ);
    if(q==='dew-fog-cloud') {
      const i=state.entries.findLastIndex(Boolean);
      if(i>=0){selected=i;node('Parcel').position.set(sites[i],[.24,.32,.84][i],centerZ);}
    }
    bench.showHand(null);bench.setHighlights(highlights,null);
    visuals();updateBoard();options.onChange?.(state);
  }
  function animate(now) {
    const dt=Math.min(.08,(now-(previous??now))/1000);previous=now;acc+=dt;
    while(acc>=world.timestep){advance(world.timestep);acc-=world.timestep;}
    phase+=dt;
    updateParticles();
    if(held){const p=node(held).position;bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});}
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.40,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();hint(guide);},
    dispose(){
      cancelAnimationFrame(frame);unbind();
      for(const dot of drops) model.remove(dot);
      sphere.dispose();Object.values(paint).forEach(material=>material.dispose());
      world.free();bench.dispose([model]);
    },
  };
}

export { mountG5MixSieve3D, mountG5MixMagnet3D, mountG5MixLayers3D,
  mountG5MixSaltSand3D, mountG5MixCleanWater3D } from './g5Mixtures3dRuntime.js';
export const mountG5WxStation3D=(canvas,options)=>mount(canvas,'station',options);
export const mountG5WxDewFogCloud3D=(canvas,options)=>mount(canvas,'dew-fog-cloud',options);
export const mountG5WxSeaBreeze3D=(canvas,options)=>mount(canvas,'sea-breeze',options);
export const mountG5WxPressureMap3D=(canvas,options)=>mount(canvas,'pressure-map',options);
