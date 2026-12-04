import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term2AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const parts={
  sieve:['Coarse','Fine','Sample'], 'magnet-sort':['Magnet'], layers:['Cup0','Cup1','Valve'],
  'salt-sand':['Bottle','Sample','Dish'], 'clean-water':[...science.filterNames,'Mud'],
  station:['Thermo','Wind','Rain'], 'dew-fog-cloud':['Parcel'], 'sea-breeze':['Lamp','Shade'],
  'pressure-map':['Barometer'],
};
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;
const near=(p,x,z,r=.28)=>Math.hypot(p.x-x,p.z-z)<r;
const mix=['sieve','magnet-sort','layers','salt-sand','clean-water'];
const sites=[-.91,0,.91];
const pourables=['Bottle','Sample','Mud'];
const centerZ=-.20;

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const model=(await new GLTFLoader().loadAsync('/models/g5-'+(mix.includes(q)?'mix-':'wx-')+q+'.glb')).scene;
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
    if(science.meshPitch[id]) {
      for(const [pos,half] of science.sieveBars(id)) box(half,pos,body);
    } else {
      const bounds=new THREE.Box3().setFromObject(mesh);
      const half=bounds.getSize(vec()).multiplyScalar(.5), offset=bounds.getCenter(vec()).sub(home);
      world.createCollider(RAPIER.ColliderDesc.cuboid(...half.toArray()).setTranslation(...offset.toArray()).setSensor(true),body);
    }
    bench.preparePart(mesh,id,targets,highlights);
    tools[id]={mesh,home,body};
  }
  const plaque=(label,x,z,w=.67)=>bench.createPlaque(label,'#27545e',x,.13,z,w,.10,-1);
  const [title,guide,labels]=science.lessons[q];
  const signage={
    sieve:[['고운 눈',-.94],['체 받침',0],['굵은 눈',.94]],
    'magnet-sort':[['혼합 시료',-.48],['철 수거함',.99]],
    layers:[['물 받는 컵',-.87],['꼭지',0],['기름 받는 컵',.87]],
    'salt-sand':[['시료 컵',-.76],['거름종이',0],['가열판',.95]],
    'clean-water':[['자갈층',-1.05],['모래층',-.45],['천층',.15],['흙탕물',1.07]],
    station:[['나무 그늘',-.91],['운동장',0],['강가',.91]],
    'dew-fog-cloud':labels.map((l,i)=>[l,sites[i]]),
    'sea-breeze':[['육지',-.65],['바다',.65]],'pressure-map':[['서쪽 마을',-.73],['동쪽 마을',.73]],
  };
  signage[q].forEach(([l,x])=>plaque(l,x,q==='clean-water'?.68:.18,.51));
  if(q==='station') ['온습도계','풍향·풍속계','우량계'].forEach((l,i)=>plaque(l,sites[i],.68));
  const board=bench.createWallBoard(0,1.06,-1.33,2.70,.53);
  let state,held=null,selected=null,loaded=false,shaking=0,tilt=0,trial=null,flow=null,cup=null;
  let lastReading='',night=false,phase=0,frame,previous,acc=0;
  const loose=[],pieces=[],drops=[];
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
  function clearGrains() {
    for(const {mesh,body} of loose){model.remove(mesh);world.removeRigidBody(body);}
    if(trial?.cover) world.removeCollider(trial.cover,true);
    loose.length=0;trial=null;
  }
  function pourGrains() {
    clearGrains();
    const pitch=science.meshPitch[selected];
    for(let i=0;i<12;i++) {
      const kind=Math.floor(i/4),r=science.grainRadii[kind];
      const x=(i%4-1.5)*.1, z=centerZ+(kind-1)*.15;
      const cell=v=>(Math.floor(v/pitch)+.5)*pitch;
      const p=vec(cell(x),.68+.015*(i%2),centerZ+cell(z-centerZ));
      const mesh=bead(r,kind===2?'rock':'sand');
      mesh.position.copy(p);
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...p.toArray()).setCcdEnabled(true));
      world.createCollider(RAPIER.ColliderDesc.ball(r).setFriction(.8),body);
      loose.push({mesh,body,kind});
    }
    // Loose grains initially bridge the apertures. Shaking breaks the temporary support.
    const cover=box([.29,.008,.29],[0,.009,0],tools[selected].body);
    loaded=true;trial={mesh:selected,time:0,cover};shaking=0;
    hint('체 손잡이를 잡고 좌우로 흔들어 모래와 자갈이 어느 쪽에 모이는지 보세요.');
  }
  if(q==='sieve') world.createCollider(RAPIER.ColliderDesc.cylinder(.013,.355).setTranslation(0,.106,centerZ));
  if(q==='magnet-sort') {
    world.createCollider(RAPIER.ColliderDesc.cylinder(.014,.25).setTranslation(.99,.095,centerZ));
    for(let i=0;i<8;i++) {
      const iron=i<4,mesh=node((iron?'Iron':'Plastic')+(i%4)),start=mesh.position.clone();
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...start.toArray()).setCcdEnabled(true));
      world.createCollider(RAPIER.ColliderDesc.cuboid(.055,.029,.044).setMass(.08),body);
      pieces.push({mesh,body,start,iron,i,attached:false,dropped:false});
    }
  }
  // Water, suspended particles, condensation and smoke share small, reusable display meshes.
  if(!['sieve','magnet-sort','pressure-map','station'].includes(q)) {
    for(let i=0;i<36;i++){const mesh=bead(.014,'water');mesh.visible=false;drops.push(mesh);}
  }
  if(q==='salt-sand') node('SampleFill').material=node('SampleFill').material.clone();
  if(q==='clean-water') node('Filtrate').material=node('Filtrate').material.clone();
  function visuals() {
    const done=i=>Boolean(state.entries[i]);
    if(q==='sieve') {
      node('Sample').children.slice(1).forEach(grain=>{grain.visible=!loaded;});
    }
    if(q==='layers') {
      for(let i=0;i<2;i++) {
        const source=node(i?'Oil':'Water'),catchment=node('Catch'+i);
        const fraction=done(i)?1:flow?.kind==='drain' && flow.i===i?flow.t:0;
        const h=i?.108:.16;
        source.visible=fraction<1;source.scale.y=Math.max(.001,h*(1-fraction));
        const drainedWater=done(0)?1:flow?.kind==='drain' && flow.i===0?flow.t:0;
        source.position.y=(i?.72-.16*drainedWater:.56)+source.scale.y/2;
        catchment.visible=fraction>0;catchment.scale.y=Math.max(.001,.18*fraction);
        catchment.position.y=.013+catchment.scale.y/2;
      }
      node('Valve').rotation.y=flow?.kind==='drain' && !flow.paused?Math.PI/2:0;
    }
    if(q==='salt-sand') {
      node('SampleFill').visible=!done(1);
      node('SampleFill').material.color.set(done(0)?0xb6b899:0xe0c294);
      node('BottleFill').visible=!done(0);
      node('Residue').visible=done(1);
      node('Brine').visible=done(1)&&!done(2);
      node('Brine').scale.y=.074*(flow?.kind==='heat'?1-flow.t:1);
      node('Crystals').visible=done(2) || (flow?.kind==='heat' && flow.t>.55);
    }
    if(q==='clean-water') {
      const i=science.filterNames.indexOf(selected);
      node('MudFill').scale.y=.19*(flow?.kind==='filter'?1-flow.t:1);
      node('Filtrate').visible=i>=0 && (done(i)||flow?.kind==='filter');
      if(i>=0) node('Filtrate').material.color.set(0x8acfe0).lerp(new THREE.Color(0x795534),science.filtering(i).turbidity/100);
    }
    if(q==='sea-breeze') {
      const {land,sea}=science.breeze(night);
      node('Arrow').rotation.y=night?0:Math.PI;
      [land,sea].forEach((t,i)=>{
        const m=node('Mercury'+i);m.scale.y=(t-10)*.012;m.position.y=.15+m.scale.y/2;
      });
    }
  }
  function startFlow(kind,i,from,to,color='water') {
    flow={kind,i,from,to,color,t:0};visuals();
  }
  function checkPour() {
    if(!held || tilt<=Math.PI/3 || flow) return;
    const p=node(held).position;
    if(q==='sieve' && selected && !loaded && near(p,0,centerZ)) pourGrains();
    if(q==='salt-sand') {
      if(held==='Bottle' && near(p,-.76,centerZ) && !state.entries[0])
        startFlow('dissolve',0,p.clone(),vec(-.76,.25,centerZ));
      if(held==='Sample' && near(p,0,centerZ) && state.entries[0] && !state.entries[1])
        startFlow('strain',1,p.clone(),vec(0,.47,centerZ),'mud');
    }
    if(q==='clean-water' && held==='Mud' && selected && near(p,0,centerZ))
      startFlow('filter',science.filterNames.indexOf(selected),p.clone(),vec(0,.19,centerZ),'mud');
  }
  function mountInsert(id,height) {
    if(selected && selected!==id) home(selected);
    selected=id;node(id).position.set(0,height,centerZ);
  }
  function release() {
    if(!held) return;
    const id=held,p=node(id).position,at=near(p,0,centerZ);
    if(science.meshPitch[id]) {
      if(at) {
        if(selected!==id){clearGrains();loaded=false;}
        mountInsert(id,.46);
      } else if(id===selected) {
        clearGrains();selected=null;loaded=false;home(id);
      } else home(id);
    } else if(science.filterNames.includes(id)) {
      if(at && !flow) mountInsert(id,.57);
      else if(id===selected && !flow){selected=null;home(id);}
      else if(id!==selected) home(id);
    } else if(id==='Magnet') {
      for(const piece of pieces.filter(piece=>piece.attached)) {
        piece.attached=false;
        piece.dropped=near(piece.body.translation(),.99,centerZ,.21);
      }
      home(id);
    } else if(id.startsWith('Cup')) {
      if(at) {if(cup && cup!==id) home(cup);cup=id;p.set(0,.08,centerZ);}
      else {if(cup===id) cup=null;home(id);}
    } else if(id==='Valve') {
      if(flow?.kind==='drain') flow.paused=!flow.paused;
      else {
        const i=state.entries[0]?1:0;
        if(!state.entries[i] && cup==='Cup'+i) startFlow('drain',i,vec(0,.43,centerZ),vec(0,.17,centerZ),i?'oil':'water');
        else hint(i?'노란 컵을 꼭지 밑에 놓으세요.':'파란 컵을 꼭지 밑에 놓으세요.');
      }
    } else if(id==='Dish') {
      if(near(p,.95,centerZ) && state.entries[1]) {
        p.set(.95,.18,centerZ);
        if(!state.entries[2]) startFlow('heat',2,vec(.95,.23,centerZ),vec(.95,.69,centerZ),'white');
      } else home(id);
    } else if(q==='station' || id==='Parcel' || id==='Barometer') {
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
      if(flow && !(flow.kind==='drain' && pick.part==='Valve')) return;
      held=pick.part;tilt=0;
      offset.copy(node(held).position).sub(pick.point);
      plane.setFromNormalAndCoplanarPoint(up,pick.point);
    },
    onItemMove(ray) {
      if(!held || !ray.ray.intersectPlane(plane,hit) || flow) return;
      hit.add(offset);const p=node(held).position;
      const x=clamp(hit.x,-1.30,1.30),z=clamp(hit.z,-.60,.66);
      if(held==='Valve'||held==='Lamp') return;
      if(science.meshPitch[held] && selected===held && loaded) {
        const shift=clamp(x,-.042,.042);shaking+=Math.abs(shift-p.x);p.x=shift;return;
      }
      if(pourables.includes(held)) {
        p.set(x,q==='clean-water'||q==='salt-sand'&&held==='Sample'?1.01:.79,z);
        tilt=Math.max(tilt,clamp((.18-z)*3.6,0,1.48));node(held).rotation.z=-tilt;
        checkPour();return;
      }
      p.set(x,held==='Magnet'?.28:held==='Shade'?.74:.47,z);
    },
    onItemUp:release,
    onItemWheel(delta) {
      if(!pourables.includes(held)) return false;
      tilt=clamp(tilt+Math.sign(delta)*.20,0,1.55);
      node(held).rotation.z=-tilt;checkPour();return true;
    },
  });
function updateParticles() {
    for(let i=0;i<drops.length;i++) {
      const dot=drops[i],f=(phase*1.55+i/36)%1,angle=i*2.4;
      dot.visible=true;
      if(flow) {
        dot.position.copy(flow.from).lerp(flow.to,f);
        dot.position.x+=.055*Math.sin(angle);
        dot.position.z+=.052*Math.cos(angle);
        dot.material=paint[flow.color];
        if(flow.kind==='strain' && i%2===0) {
          dot.material=paint.water;dot.position.y=.40-.24*f;
        }
        if(flow.kind==='filter') {
          const size=i%4;
          const trapped=size<science.filtering(flow.i).trapped;
          if(trapped) dot.position.y=Math.max(.612,dot.position.y);
          dot.material=trapped || (size!==3 && dot.position.y>.57)?paint.mud:paint.water;
        }
      } else if(q==='clean-water' && selected && state.entries[science.filterNames.indexOf(selected)]) {
        dot.visible=i<6*science.filtering(science.filterNames.indexOf(selected)).trapped;
        dot.material=paint.mud;
        dot.position.set(.16*Math.cos(angle),.608+.008*Math.sin(i),centerZ+.15*Math.sin(angle));
      } else if(q==='dew-fog-cloud' && selected!==null) {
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
    for(const piece of pieces) {
      const {body,i,iron}=piece;
      body.resetForces(true);body.resetTorques(true);
      if(held==='Magnet' && iron && !piece.dropped && !state.entries[i]) {
        const target=node('Magnet').position.clone();
        target.x+=(i-1.5)*.073;target.y-=.067;
        const delta=target.sub(body.translation());
        if(delta.length()<.075) piece.attached=true;
        body.addForce(science.magneticForce(true,delta,body.linvel(),body.mass(),piece.attached),true);
      }
    }
    for(const {body} of loose){body.resetForces(true);body.resetTorques(true);}
    world.step();
    for(const {mesh,body} of loose){mesh.position.copy(body.translation());mesh.quaternion.copy(body.rotation());}
    for(const piece of pieces) {
      const {mesh,body,i}=piece;
      mesh.position.copy(body.translation());mesh.quaternion.copy(body.rotation());
      if(piece.dropped && !state.entries[i] && mesh.position.y<.16 && near(mesh.position,.99,centerZ,.24)) {
        body.setBodyType(RAPIER.RigidBodyType.Fixed,true);log(i);
      } else if(piece.dropped && !state.entries[i] && mesh.position.y<.16 && !near(mesh.position,.99,centerZ,.24)) {
        piece.dropped=false;
      } else if(mesh.position.y<-.3) {
        piece.attached=false;piece.dropped=false;
        body.setTranslation(piece.start,true);body.setLinvel(vec(),true);body.setAngvel(vec(),true);
      }
    }
    if(trial) {
      if(trial.cover && shaking>.10) {
        world.removeCollider(trial.cover,true);trial.cover=null;
        for(const {body} of loose) body.wakeUp();
      }
      if(!trial.cover) trial.time+=dt;
      if(trial.time>.8) {
        const passed=loose.filter(({mesh})=>mesh.position.y<.39);
        const sand=passed.filter(g=>g.kind!==2).length, gravel=passed.length-sand;
        if(!gravel && sand>0) {
          log(Number(trial.mesh==='Fine'),{sand,gravel});trial=null;
        }
      }
    }
    if(flow && !flow.paused) {
      flow.t=Math.min(1,flow.t+dt/(flow.kind==='heat'?2:1.45));
      if(flow.t>=1) {const i=flow.i;flow=null;log(i);}
      visuals();
    }
  }
  function reset(saved) {
    clearGrains();held=null;selected=null;cup=null;flow=null;loaded=false;shaking=0;
    state=science.record(q,saved);lastReading=state.entries.filter(Boolean).at(-1)||'';
    night=q==='sea-breeze' && !!state.entries[1];
    for(const id of parts[q]) home(id);
    if(night) node('Shade').position.set(0,.74,centerZ);
    if(q==='salt-sand' && state.entries[2]) node('Dish').position.set(.95,.18,centerZ);
    if(q==='clean-water') {
      const i=state.entries.findLastIndex(Boolean);
      if(i>=0) mountInsert(science.filterNames[i],.57);
    }
    if(q==='dew-fog-cloud') {
      const i=state.entries.findLastIndex(Boolean);
      if(i>=0){selected=i;node('Parcel').position.set(sites[i],[.24,.32,.84][i],centerZ);}
    }
    for(const piece of pieces) {
      const {body,i,start,iron}=piece,done=iron && Boolean(state.entries[i]);
      piece.attached=false;piece.dropped=done;
      body.setBodyType(done?RAPIER.RigidBodyType.Fixed:RAPIER.RigidBodyType.Dynamic,true);
      body.setTranslation(done?vec(.99+(i-1.5)*.085,.14,centerZ):start,true);
      body.setRotation({x:0,y:0,z:0,w:1},true);body.setLinvel(vec(),true);body.setAngvel(vec(),true);
    }
    bench.showHand(null);bench.setHighlights(highlights,null);
    visuals();updateBoard();options.onChange?.(state);
  }
  function animate(now) {
    const dt=Math.min(.08,(now-(previous??now))/1000);previous=now;acc+=dt;
    while(acc>=world.timestep){advance(world.timestep);acc-=world.timestep;}
    if(!flow?.paused) phase+=dt;
    updateParticles();
    if(held){const p=node(held).position;bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});}
    bench.renderer.render(bench.scene,bench.camera);frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.40,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();hint(guide);},
    dispose(){
      cancelAnimationFrame(frame);unbind();clearGrains();
      for(const dot of drops) model.remove(dot);
      sphere.dispose();Object.values(paint).forEach(material=>material.dispose());
      world.free();bench.dispose([model]);
    },
  };
}

export const mountG5MixSieve3D=(canvas,options)=>mount(canvas,'sieve',options);
export const mountG5MixMagnet3D=(canvas,options)=>mount(canvas,'magnet-sort',options);
export const mountG5MixLayers3D=(canvas,options)=>mount(canvas,'layers',options);
export const mountG5MixSaltSand3D=(canvas,options)=>mount(canvas,'salt-sand',options);
export const mountG5MixCleanWater3D=(canvas,options)=>mount(canvas,'clean-water',options);
export const mountG5WxStation3D=(canvas,options)=>mount(canvas,'station',options);
export const mountG5WxDewFogCloud3D=(canvas,options)=>mount(canvas,'dew-fog-cloud',options);
export const mountG5WxSeaBreeze3D=(canvas,options)=>mount(canvas,'sea-breeze',options);
export const mountG5WxPressureMap3D=(canvas,options)=>mount(canvas,'pressure-map',options);
