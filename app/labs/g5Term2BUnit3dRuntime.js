import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g5Term2BUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const exhibits = {
  thermometer:['heat-thermometer',['Thermo'],['찬물','미지근한 물','따뜻한 물']],
  contact:['heat-contact',['Hot'],['따뜻한 물','찬물']],
  conduction:['heat-conduction',['Clamp','Probe'],['구리 · 뒤쪽','나무 · 앞쪽']],
  'heat-paths':['heat-paths',['Heater','Shield'],['대류 수조','복사 흡수판']],
  insulation:['heat-insulation',['Wrap','Lid'],['기준 컵','실험 컵']],
  'resource-stocks':['res-stocks',['Plug'],['화석연료','태양광']],
  'renewable-site':['res-site',['Solar','Wind'],science.terrains.map(t=>t.name)],
  reuse:['res-reuse',['Timber','Used'],['투입구','상자 제작 라인']],
  'efficient-home':['res-efficient',['LED','Filament'],['왼쪽 소켓','오른쪽 소켓']],
};
const z=-.24, dt=1/120;
const vector=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const near=(p,x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;
const temp=t=>t.toFixed(1)+' °C';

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
  if(q==='insulation') support(science.cupSeat);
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
  if(q==='thermometer'||q==='contact'||q==='insulation') {
    for(const name of (q==='thermometer'?['Thermo']:['Gauge0','Gauge1'])) {
      for(let i=0;i<=7;i++){
        const {mesh}=plaque(String(i*10),.056,.052+i*.06,.025,.035,.022,0);
        node(name).add(mesh);
      }
    }
  }
  const board=bench.createWallBoard(0,1.10,-1.30,2.76,.58);
  const [title,guide]=science.lessons[q];
  const palette=new THREE.Color(),hotColor=new THREE.Color('#ff4928');
  if(q==='conduction') for(let r=0;r<2;r++) for(let i=0;i<15;i++) {
    const mesh=node('Rod'+r+'_'+i);
    mesh.material=mesh.material.clone();
    mesh.userData.baseColor=mesh.material.color.clone();
  }
  const particles=[];
  if(q==='heat-paths') {
    const geometry=new THREE.SphereGeometry(.018,10,8);
    for(let i=0;i<32;i++){
      const dot=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial());
      particles.push(dot);model.add(dot);
    }
  }
  let cable;
  if(q==='resource-stocks') {
    cable=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,1,10),new THREE.MeshStandardMaterial({color:0x273842}));
    model.add(cable);
  }
  const meters=q==='efficient-home'?[-.65,.65].map(x=>plaque('대기',x,.203,.08,.46,.088,-1)):[];
  let fuel,runFuel,heatingTime;
  let saved,held,elapsed,temperature,pair,profiles,phase,current,previous,acc=0,frame;
  const plane=new THREE.Plane(),hit=vector(),offset=vector(),up=vector(0,1,0);
  const slot=id=>tools[id].slot;
  const atRest=id=>slot(id)>=0 && (!tools[id].dynamic ||
    Math.abs(tools[id].mesh.position.y-seat(id).top-science.feet[id][1])<.009);
  function seat(id){return id==='Lid'?science.cupSeat:science.terrainSeats[slot(id)];}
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
    if(id==='Probe'||id==='Hot'||id==='Thermo'||id==='Heater') return;
    elapsed=0;
    if(id==='Plug') runFuel=fuel;
    if(id==='Clamp') profiles=[Array(15).fill(22),Array(15).fill(22)];
  }
  function release() {
    if(!held) return;
    const id=held,p=tools[id].mesh.position.clone();
    const zones=(xs,zz=z,r=.36)=>xs.findIndex(x=>near(p,x,zz,r));
    let i;
    if(id==='Thermo' && (i=zones([-.94,0,.94]))>=0) dock(id,i,(i-1)*.94,.20,z);
    else if(id==='Hot' && near(p,.17,z,.42)) dock(id,0,.17,.08,z);
    else if(id==='Clamp'||id==='Probe') {
      const row=[-.42,.07].findIndex(zz=>Math.abs(p.z-zz)<.21);
      if(row>=0 && (id==='Clamp'?Math.abs(p.x+.98)<.35:Math.abs(p.x)<1.14)) {
        const x=id==='Clamp'?-.98:THREE.MathUtils.clamp(p.x,-.98,.98);
        dock(id,row,x,id==='Clamp'?.22:.33,[-.42,.07][row]);
      }
    } else if(id==='Heater' && near(p,-.65,z,.38)) dock(id,0,-.65,.08,z);
    else if(id==='Shield' && near(p,.65,z,.40)) dock(id,0,.65,.50,z);
    else if(id==='Wrap' && near(p,.65,z,.36)) dock(id,0,.65,.104,z);
    else if(id==='Lid' && near(p,.65,z,.36)) dock(id,0,.65,.61,z,true);
    else if(id==='Plug' && (i=zones([-.76,.76],.01))>=0) dock(id,i,i?.76:-.76,.14,.01);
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
      p.set(THREE.MathUtils.clamp(hit.x,-1.31,1.31),held==='Hot'?.08:.53,THREE.MathUtils.clamp(hit.z,-.64,.65));
      if(held==='Hot') {
        p.z=z;p.x=Math.min(.17,p.x);
      }
    },
    onItemUp:release,
  });
  function column(name,t) {
    const m=node(name+'Column'),height=.006*Math.max(.1,t);
    m.scale.y=height;m.position.y=.052+height/2;
  }
  function reset(initial) {
    saved=science.record(q,initial);held=null;elapsed=0;fuel=40;runFuel=40;temperature=22;pair=[60,15];phase=0;
    profiles=[Array(15).fill(22),Array(15).fill(22)];current='';heatingTime=0;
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
      case 'thermometer': {
        const i=slot('Thermo'),target=science.baths[i]??22;
        temperature=science.equilibrate(temperature,target,.95,dt);
        column('Thermo',temperature);current='온도계  '+temp(temperature);
        if(i>=0 && Math.abs(temperature-target)<.05) observe(i,temp(temperature));
        break;
      }
      case 'contact': {
        if(near(tools.Hot.mesh.position,.65,z,.483)) {
          observe(0,'따뜻한 물 60 °C · 찬물 15 °C');
          pair=science.contact(...pair,dt);
          if(pair[0]<55) observe(1,pair.map(temp).join(' / '));
          if(pair[0]-pair[1]<.05) observe(2,pair.map(temp).join(' / '));
        }
        pair.forEach((t,i)=>column('Gauge'+i,t));
        current='따뜻한 물 '+temp(pair[0])+'   찬물 '+temp(pair[1]);
        break;
      }
      case 'conduction': {
        const r=slot('Clamp'),probe=slot('Probe');
        if(r>=0 && elapsed<=5+dt/2) profiles[r]=science.conduct(profiles[r],r===0,true,dt);
        const i=THREE.MathUtils.clamp(Math.round((tools.Probe.mesh.position.x+.98)/.14),0,14);
        const measured=probe>=0?temp(profiles[probe][i]):'막대 위에 탐침을 놓으세요';
        current=(r>=0?Math.min(5,elapsed).toFixed(1):'0')+'초 · '+measured;
        if(r>=0 && probe===r && i===7 && elapsed>=5) observe(r,measured);
        break;
      }
      case 'heat-paths': {
        const heating=slot('Heater')>=0,shield=slot('Shield')>=0;
        const result=science.heatPaths(elapsed,shield,heating);
        heatingTime=heating?heatingTime+dt:0;
        phase+=science.heatPaths(heatingTime,false,heating).speed*dt;
        current='검은 판 '+temp(result.plate)+' · 복사 차단 '+Math.round(result.blocked*100)+'%';
        if(heating && phase>.8) observe(0,'가열판 위로 상승 · 반대쪽에서 하강');
        if(!held && elapsed>=4) observe(shield?2:1,'4초 후 '+temp(science.heatPaths(4,shield,heating).plate));
        break;
      }
      case 'insulation': {
        const wrap=slot('Wrap')>=0,lid=atRest('Lid');
        if(held || slot('Lid')>=0 && !lid) elapsed=0;
        const minutes=Math.min(5,elapsed),a=science.cooling(minutes,false,false),b=science.cooling(minutes,wrap,lid);
        column('Gauge0',a);column('Gauge1',b);
        current=minutes.toFixed(1)+'분 · 기준 '+temp(a)+' / 실험 '+temp(b);
        if(minutes===5) observe(Number(wrap)+2*Number(lid),current);
        break;
      }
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
    if(q==='conduction') profiles.forEach((cells,r)=>cells.forEach((t,i)=>{
      const mesh=node('Rod'+r+'_'+i);
      mesh.material.color.copy(mesh.userData.baseColor).lerp(hotColor,(t-22)/58);
    }));
    if(q==='heat-paths') particles.forEach((dot,i)=>{
      const angle=phase*2+i*Math.PI/8,depth=i<16?-.065:.065;
      dot.position.set(-.65-.21*Math.cos(angle),.405+.15*Math.sin(angle),z+depth+.03*Math.sin(2*angle));
      dot.material.color.copy(palette.set('#379edf')).lerp(hotColor,(1+Math.cos(angle))/2);
    });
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

export const mountG5HeatThermometer3D=(canvas,options)=>mount(canvas,'thermometer',options);
export const mountG5HeatContact3D=(canvas,options)=>mount(canvas,'contact',options);
export const mountG5HeatConduction3D=(canvas,options)=>mount(canvas,'conduction',options);
export const mountG5HeatPaths3D=(canvas,options)=>mount(canvas,'heat-paths',options);
export const mountG5HeatInsulation3D=(canvas,options)=>mount(canvas,'insulation',options);
export const mountG5ResStocks3D=(canvas,options)=>mount(canvas,'resource-stocks',options);
export const mountG5ResSite3D=(canvas,options)=>mount(canvas,'renewable-site',options);
export const mountG5ResReuse3D=(canvas,options)=>mount(canvas,'reuse',options);
export const mountG5ResEfficient3D=(canvas,options)=>mount(canvas,'efficient-home',options);
