import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { lessons, record, poles, ironForce, barForce, compassTarget, needleTorque, doorStep,
  phaseFor, freezingReading, vaporTrial, condensed, collectorTrial, liquidHeight } from '../physics/g4Term1AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const dt=1/120, zero={x:0,y:0,z:0};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=THREE.MathUtils.clamp;
const dynamic=RAPIER.RigidBodyType.Dynamic, fixed=RAPIER.RigidBodyType.Fixed;

function setupMagnets(lab,quest) {
  const {node,body,tool,move,mark,seen,plaque,hint}=lab;
  const sort=quest==='metal-sort';
  const bar=tool('Magnet');
  const iron=(sort?['Clip','Screw']:Array.from({length:8},(_,i)=>'Clip'+i))
    .map(id=>body(id,.038,.013,.025));
  const attached=new Map(), stored=new Set(), stickers=new Map();
  const ends=()=>poles(node('Magnet').position);
  const others=['Can','Button','Wood'];
  if (sort) {
    plaque('철 부품',1,.25,.55);
    for (const [i,id] of others.entries()) {
      const p=node(id).position;
      plaque(['알루미늄','단추','나무'][i],p.x,.11,p.z-.16,.34);
    }
  } else {
    for (const id of ['Mark0','Mark1']) tool(id,{height:.24});
  }
  function step() {
    const tips=ends();
    for (const item of iron) {
      if (stored.has(item.id)) continue;
      const p=item.body.translation();
      let side=attached.get(item.id);
      if (side===undefined) {
        side=distance(p,tips[0])<distance(p,tips[1])?0:1;
        const tip=tips[side], gap=distance(p,tip);
        if (gap>.34) continue;
        if (gap>.073) {
          item.body.addForce(ironForce(item.id,item.body.mass(),p,tip),true);
          continue;
        }
        attached.set(item.id,side);
      }
      const tip=tips[side], index=iron.indexOf(item);
      move(item,{x:tip.x+(side?1:-1)*.028,y:tip.y-.033,z:tip.z+.019*(index%4-1.5)},fixed);
      if (sort && distance(bar.mesh.position,node('Basket').position)<.26) {
        move(item,{x:1+(index-.5)*.14,y:.116,z:.31},fixed);
        stored.add(item.id);
        mark(item.id,'자석에 붙어 바구니로 이동');
      }
    }
    for (const [id,side] of stickers) {
      const tip=tips[side];
      lab.put(id,{x:tip.x,y:tip.y+.052,z:tip.z});
    }
    if (sort && lab.held()==='Magnet') {
      for (const id of others) if (tips.some(t=>distance(t,node(id).position)<.16)) mark(id,'자석에 붙지 않음');
    }
  }
  return {
    step,
    release(id) {
      if (!id.startsWith('Mark')) return;
      const side=ends().findIndex(t=>distance(t,node(id).position)<.135);
      if (side>=0 && ![...stickers.values()].includes(side) && [...attached.values()].includes(side)) {
        stickers.set(id,side);
        mark(side?'right':'left','클립이 모인 끝');
      } else {lab.home(id);hint('클립이 모인 빈 끝에 표시해요.');}
    },
    canGrab:id=>!stickers.has(id),
    reset() {
      attached.clear(); stored.clear(); stickers.clear();
      if(sort) for(const [i,item] of iron.entries()) if(seen(item.id)) {
        stored.add(item.id);
        move(item,{x:1+(i-.5)*.14,y:.116,z:.31},fixed);
      }
    },
  };
}

function setupCompass(lab) {
  const {node,tool,mark,plaque}=lab;
  const bars=['BarA','BarB'].map(id=>tool(id,{dynamic:true,half:[.22,.04,.055]}));
  for(const {mesh} of bars) {
    for(const [side,label] of [[-1,'S'],[1,'N']]) {
      const tag=plaque(label,0,0,0,.085).mesh;
      tag.position.set(side*.15,.042,0);tag.rotation.x=-Math.PI/2;
      tag.scale.y=.65;mesh.add(tag);
    }
  }
  tool('Compass');
  let selected='BarA', speed=0, angle=0;
  const dial=node('Compass'), needle=node('Needle');
  const dialLabel=plaque('북',0,.12,-.53,.20);
  const dialMark=plaque('N',0,0,0,.07).mesh;
  dialMark.position.set(0,.054,-.16);dialMark.rotation.x=-Math.PI/2;
  dial.add(dialMark);
  const bearing=plaque('자침 0°',0,.14,.56);
  function rotate(id,radians) {
    const mesh=node(id);
    mesh.rotation.y+=radians;
    lab.items.get(id).body.setRotation(mesh.quaternion,true);
  }
  return {
    down(id){selected=id;},
    action(id) {if(id==='rotate') rotate(selected,selected==='Compass'?Math.PI/4:Math.PI);},
    step() {
      const [a,b]=bars.map(({body,mesh})=>({...body.translation(),angle:mesh.rotation.y}));
      const separation=distance(a,b);
      bars.forEach((item,i)=>{
        if(!item.body.isDynamic()) return;
        const f=barForce(i?b:a,i?a:b,item.body.mass());
        item.body.addForce(f,true);
        if(separation<.72 && Math.abs(f.x*(a.x-b.x)+f.z*(a.z-b.z))>.00001) {
          const radial=f.x*(i?b.x-a.x:a.x-b.x)+f.z*(i?b.z-a.z:a.z-b.z);
          mark(radial>0?'repel':'attract',Math.round(separation*100)+' cm');
        }
      });
      const target=compassTarget(dial.position,[a,b]);
      speed+=needleTorque(angle,target,speed)*dt;
      angle+=speed*dt;
      needle.rotation.y=angle-dial.rotation.y;
      dialLabel.mesh.position.set(dial.position.x,.14,dial.position.z-.27);
      if(Math.abs(Math.sin(angle/2))>.18 && Math.min(distance(a,dial.position),distance(b,dial.position))<.65)
        mark('turn',Math.round(-angle*180/Math.PI)+'°');
      if(lab.pulse()) bearing.update('자침 '+Math.round((-angle*180/Math.PI+360)%360)+'°','#285260');
    },
    reset(){speed=angle=0;selected='BarA';}
  };
}

function setupDoor(lab) {
  const {node,tool,mark,hint,plaque}=lab;
  const materials={Magnet:'자석',Plate:'철판',Wood:'나무',Rubber:'고무'};
  for(const [id,label] of Object.entries(materials)) {
    tool(id,{height:.43});
    plaque(label,node(id).position.x,.10,.63,.35);
  }
  lab.pick('Handle');
  let material, action, elapsed, state={}, windPassed=false;
  const fan=node('Fan'), door=node('Door');
  function test(mode) {
    if(!material){hint('먼저 재료를 손잡이 옆에 놓아요.');return;}
    action=mode; elapsed=0; state={}; door.rotation.y=0;
  }
  return {
    action(id){if(id==='wind') test('wind');},
    drag(id,p,start){if(id==='Handle' && p.z-start.z>.09 && action!=='pull') test('pull');},
    release(id) {
      if(!(id in materials)) return;
      if(distance(node(id).position,node('Strike').position)>.27){lab.home(id);return;}
      if(material && material!==id) lab.home(material);
      material=id; action=null; windPassed=false; state={}; door.rotation.y=0;
      lab.clear(['wind','pull']);
      lab.put(id,{x:.24,y:.44,z:-.13});
      hint(materials[id]+' 설치 · 바람 시험을 눌러요.');
    },
    step() {
      if(!action)return;
      state=doorStep(state,material,action,dt);
      door.rotation.y=-Math.asin(state.opening/.24*.94);
      if(material) {
        const p=new THREE.Vector3(.76,.35,.09).applyMatrix4(door.matrixWorld);
        lab.put(material,p);
      }
      if(action==='wind') fan.rotation.z+=dt*14;
      if((elapsed+=dt)<.8)return;
      if(action==='wind') {
        windPassed=state.opening<.01;
        if(windPassed)mark('wind',materials[material]+' · 문이 닫혀 있어요');
        else hint('바람에 열렸어요. 다른 재료로 바꾸어 보세요.');
      } else if(windPassed && state.opening>.12) mark('pull','손잡이를 당기면 열려요');
      action=null;
    },
    reset(){material=action=null;windPassed=false;door.rotation.y=fan.rotation.z=0;}
  };
}

function setupForms(lab) {
  const {node,tool,mark}=lab;
  for(const id of Object.keys(phaseFor)) tool(id,{height:.32});
  for(const [i,id] of Object.values(phaseFor).entries()) {
    const p=node(id).position;
    lab.plaque(['고체','액체','기체'][i],p.x,.16,p.z-.20);
  }
  const particles=lab.particles(13);
  function dock(id) {
    const p=node(phaseFor[id]).position;
    lab.put(id,{x:p.x,y:id==='Ice'?.21:.11,z:p.z});
  }
  return {
    release(id) {
      if(distance(node(id).position,node(phaseFor[id]).position)<.28) {
        dock(id);mark(id,lessons['water-forms'][2][id]);
      } else {lab.home(id);lab.hint('표본 속 물의 상태에 맞는 표지를 찾아요.');}
    },
    step(){lab.plume(particles,node('Kettle').position,.19,.32);},
    reset(){for(const id of Object.keys(phaseFor)) if(lab.seen(id))dock(id);}
  };
}

function setupFreezing(lab) {
  const {node,tool,mark,plaque}=lab;
  const sample=tool('Sample',{height:.35});
  sample.body.collider(0).setMass(.100);
  lab.pick('Switch');
  plaque('물 100 mL',-.79,.15,.37);
  const display=plaque('0.0 g',0,.15,.14);
  const scale=node('Scale'), fill=node('SampleFill'), waterMaterial=fill.material;
  const iceMaterial=waterMaterial.clone();
  iceMaterial.color.set('#b5e9fb'); iceMaterial.opacity=.88;
  const volume=plaque('100 mL',.76,.42,.23,.35);
  let frozen=false, onScale=false, thawed=false;
  function measure() {
    const {g,mL}=freezingReading(frozen,sample.body.collider(0).mass()*1000);
    volume.update(Math.round(mL)+' mL','#285260');
    fill.material=frozen?iceMaterial:waterMaterial;
    fill.scale.y=.34*mL/100; fill.position.y=.01+fill.scale.y/2;
    display.update(onScale?g.toFixed(1)+' g':'0.0 g','#215a50');
    if(onScale)mark(frozen?'ice':thawed?'thaw':'water',g.toFixed(1)+' g · '+Math.round(mL)+' mL');
  }
  function changePhase(next) {
    if(frozen && !next)thawed=true;
    frozen=next;measure();
  }
  return {
    action(id){if(id==='freeze'||id==='thaw')changePhase(id==='freeze');},
    down(id){if(id==='Switch')changePhase(!frozen);else{onScale=false;measure();}},
    release(id){
      if(id!=='Sample')return;
      onScale=distance(node(id).position,scale.position)<.26;
      if(onScale)lab.put(id,{x:0,y:.214,z:-.16});else lab.home(id);
      measure();
    },
    step(){const p=sample.mesh.position;volume.mesh.position.set(p.x,p.y+.30,p.z+.19);},
    reset(){onScale=frozen=thawed=false;measure();},
    dispose(){fill.material=waterMaterial;iceMaterial.dispose();}
  };
}
function setupVapor(lab) {
  const {node,mark,plaque}=lab;
  lab.tool('Probe',{height:.54});
  const steam=lab.particles(18), evaporation=lab.particles(12), bubbles=lab.particles(10);
  const beaker=node('Beaker'), cloth=node('Cloth'), fill=node('BeakerFill');
  const textile=cloth.material.clone();
  cloth.material=textile;
  const detector=plaque('탐지기 대기',0,.16,.61);
  let sample;
  return {
    step() {
      // A shortened classroom time scale keeps both sources observable.
      sample=vaporTrial(sample,dt*4);
      const probe=node('Probe').position;
      const boil=sample.bubbling && distance(probe,beaker.position)<.23;
      const dry=sample.wet>0 && distance(probe,cloth.position)<.24;
      fill.scale.y=.24*sample.beaker/100;
      fill.position.y=.01+fill.scale.y/2;
      textile.color.setHSL(.54,.58,.72-.43*sample.wet/20);
      lab.plume(steam,beaker.position,0,.30,sample.bubbling);
      lab.plume(evaporation,cloth.position,0,.13,sample.wet>0);
      bubbles.forEach((p,i)=>{
        p.visible=sample.bubbling;
        const t=(lab.time()*1.3+i/10)%1;
        p.position.set(-.72+.09*Math.sin(i*4),.21+t*fill.scale.y,-.19+.09*Math.cos(i*4));
      });
      if(boil)mark('boil','100 °C · 기포와 수증기');
      if(dry)mark('dry','32 °C · 표면에서 증발');
      if(lab.pulse())detector.update(boil||dry?'수증기 감지':'탐지기 대기','#285260');
    },
    reset(){sample={wet:20,beaker:100,temperature:99};}
  };
}

function setupCondensation(lab) {
  const {node,mark,plaque}=lab;
  lab.tool('Probe',{height:.39});
  plaque('얼음 컵 · 4 °C',-.69,.15,.13);
  plaque('따뜻한 수조 · 32 °C',.70,.15,.16,.68);
  const cold=node('Cold').position, warm=node('Warm').position;
  const droplets=lab.particles(20).map((mesh,i)=>{
    const a=i*2.4, y=.26+.19*((i*7)%20)/20, r=.175+.025*(y-.08)/.43;
    const origin={x:cold.x+r*Math.cos(a),y,z:cold.z+r*Math.sin(a)};
    const item=lab.particleBody(mesh,origin);
    return {...item,origin,age:0,delay:i*.095};
  });
  const rate=condensed(4,1);
  return {
    step() {
      for(const d of droplets) {
        d.age+=dt;
        const water=rate*Math.max(0,d.age-d.delay);
        d.mesh.visible=water>.0004;
        d.mesh.scale.setScalar(Math.min(.022,Math.cbrt(water)*.09));
        if(water>.013 && !d.body.isDynamic())d.body.setBodyType(dynamic,true);
        if(d.body.translation().y<.092 || d.age>5) {
          lab.move(d,d.origin,fixed);
          d.age=0;
        }
      }
      const probe=node('Probe').position;
      if(Math.abs(distance(probe,cold)-.19)<.13 && droplets.some(d=>d.mesh.visible))
        mark('cold','4 °C · 바깥에 물방울이 맺혀요');
      if(Math.abs(distance(probe,warm)-.25)<.15 && condensed(32,1)===0)
        mark('warm','32 °C · 바깥이 말라 있어요');
    },
    reset(){for(const d of droplets){lab.move(d,d.origin,fixed);d.age=0;d.mesh.visible=false;}}
  };
}

function setupCollector(lab) {
  const {node,mark,plaque}=lab;
  for(const [i,id] of ['Flat','Slope','Hole'].entries()){
    lab.tool(id,{height:.58});
    plaque(['평평한 뚜껑','기울어진 뚜껑','구멍 뚫린 뚜껑'][i],node(id).position.x,.13,.65,.59);
  }
  let lid, state, elapsed, captured, finished;
  const fill=node('CupFill'), pool=node('DishFill');
  const steam=lab.particles(12), film=lab.particles(10), [drop]=lab.particles(1);
  const cup=node('Cup').position;
  const spout={x:.31,y:.48,z:-.20};
  const falling=lab.particles(8).map(mesh=>lab.particleBody(mesh,spout));
  const display=plaque('0.00 mL',.40,.18,.02,.43);
  function start(id) {
    lid=id;state={};elapsed=0;captured=0;finished=false;
    for(const bead of falling){bead.mesh.visible=false;bead.body.setEnabled(false);}
    fill.visible=false;pool.scale.y=.075;display.update('0.00 mL','#285260');
    drop.visible=false;film.forEach(p=>p.visible=false);
  }
  return {
    down(id){if(id===lid)start(null);},
    release(id) {
      if(distance(node(id).position,{x:-.06,z:-.20})>.40){lab.home(id);return;}
      if(lid && lid!==id)lab.home(lid);
      lab.put(id,{x:-.015,y:.60,z:-.20});
      start(id);
    },
    step() {
      lab.plume(steam,node('Dish').position,0,.12);
      if(!lid || finished)return;
      const lastPath=state.path??0;
      if(elapsed<6)state=collectorTrial(state,lid,dt*4);
      elapsed+=dt;
      if(lastPath<.12 && state.path>=.12) {
        const bead=falling.find(b=>!b.body.isEnabled());
        if(bead) {
          bead.body.setEnabled(true);lab.move(bead,spout,dynamic);
          bead.mesh.scale.setScalar(.022);bead.mesh.visible=true;
          bead.amount=state.drop;
        }
      }
      for(const bead of falling) {
        if(!bead.body.isEnabled())continue;
        const p=bead.body.translation();
        if(p.y>cup.y+.11)continue;
        if(distance(p,cup)<.12)captured+=bead.amount;
        bead.mesh.visible=false;bead.body.setEnabled(false);
      }
      pool.scale.y=.075*state.pool/20;
      pool.position.y=.01+pool.scale.y/2;
      fill.visible=captured>0;
      fill.scale.y=.16*liquidHeight(captured,.8);
      fill.position.y=.01+fill.scale.y/2;
      film.forEach((p,i)=>{
        p.visible=state.film>.001*(i+1);
        const x=(i%5-2)*.105;
        p.position.set(x,.577-(lid==='Slope'?x*.28:0),-.2+(i%2-.5)*.14);
        p.scale.setScalar(.009+.012*Math.min(1,state.film));
      });
      drop.visible=state.drop>0 && state.path<.12 && elapsed<6;
      drop.scale.setScalar(.021);
      drop.position.set(-.12+Math.min(1,state.path/.12)*.43,
        .60-.12*Math.min(1,state.path/.12)-.29*Math.max(0,(state.path-.12)/.10),-.20);
      finished=elapsed>=6 && !falling.some(b=>b.body.isEnabled());
      if(lab.pulse() || finished)display.update(captured.toFixed(2)+' mL','#285260');
      if(finished && (lid!=='Slope'||captured>0))mark(lid,captured.toFixed(2)+' mL');
    },
    reset(){start(null);}
  };
}

const setups={'metal-sort':setupMagnets,'pole-inspection':setupMagnets,'compass-bench':setupCompass,
  'magnetic-latch':setupDoor,'water-forms':setupForms,'freezing-measurement':setupFreezing,
  'vapor-route':setupVapor,'condensation-trail':setupCondensation,'collector-design':setupCollector};

async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const prefix=['metal-sort','pole-inspection','compass-bench','magnetic-latch'].includes(quest)?'mag':'water';
  const model=(await new GLTFLoader().loadAsync('/models/g4-'+prefix+'-'+quest+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(new THREE.Vector3(-1.55,0,-1.42),
    new THREE.Vector3(1.55,1.35,.88)),{direction:new THREE.Vector3(.5,5.9,7.2),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  const box=RAPIER.ColliderDesc.cuboid;
  world.createCollider(box(1.5,.031,.75).setTranslation(0,.047,0));
  for(const side of [-1,1]) {
    world.createCollider(box(.025,.3,.76).setTranslation(side*1.49,.30,0));
    world.createCollider(box(1.49,.3,.025).setTranslation(0,.30,side*.75));
  }
  const items=new Map(), bodies=[], targets=[], highlights={};
  const board=bench.createWallBoard(0,1.08,-1.4,2.55,.58);
  const node=id=>model.getObjectByName(id);
  const [title,guide,labels]=lessons[quest];
  let state=record(quest,options.initialValue), held=null, ticks=0, frame;
  const hint=text=>options.onHint?.(text);
  function publish() {
    const keys=Object.keys(state.entries);
    const last=keys.at(-1);
    const lines=[last?labels[last]+' · '+state.entries[last]:'도구를 손으로 움직여 보세요.',
      '관찰 기록 '+keys.length+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    options.onChange?.(state);
  }
  function mark(key,value) {
    if(state.entries[key])return;
    state=record(quest,{entries:{...state.entries,[key]:value}});
    publish();
  }
  function clear(keys) {
    const entries={...state.entries};
    for(const k of keys)delete entries[k];
    state=record(quest,{entries});publish();
  }
  function pick(id) {bench.preparePart(node(id),id,targets,highlights);}
  function body(id,hx,hy,hz,isDynamic=true) {
    const mesh=node(id), home=mesh.position.clone();
    const desc=isDynamic?RAPIER.RigidBodyDesc.dynamic():RAPIER.RigidBodyDesc.fixed();
    const rb=world.createRigidBody(desc.setTranslation(home.x,home.y,home.z).lockRotations()
      .setLinearDamping(2.7).setCcdEnabled(true));
    world.createCollider(box(hx,hy,hz).setMass(.08).setFriction(.07),rb);
    const item={id,body:rb,mesh,home,isDynamic};
    items.set(id,item);bodies.push(item);return item;
  }
  function move(item,p,type) {
    item.body.setBodyType(type,true);item.body.setTranslation(p,true);item.body.setLinvel(zero,true);
    if(item.body.isKinematic())item.body.setNextKinematicTranslation(p);
    item.mesh.position.copy(p);
  }
  function tool(id,{height,dynamic:free=false,half=[.08,.035,.06]}={}) {
    const item=body(id,...half,free);
    item.height=height??item.home.y;
    pick(id);
    return item;
  }
  function home(id) {
    const item=items.get(id);
    move(item,item.home,item.isDynamic?dynamic:fixed);
  }
  function put(id,p){move(items.get(id),p,fixed);}
  const geo=new THREE.SphereGeometry(1,12,8);
  const mat=new THREE.MeshStandardMaterial({color:0x73d9ee,transparent:true,opacity:.68});
  function particles(n) {
    return Array.from({length:n},()=>{
      const mesh=new THREE.Mesh(geo,mat);
      mesh.scale.setScalar(.016);mesh.visible=false;model.add(mesh);return mesh;
    });
  }
  function particleBody(mesh,p) {
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
    world.createCollider(RAPIER.ColliderDesc.ball(.008).setCollisionGroups(0x00020001),rb);
    const item={mesh,body:rb};
    bodies.push(item);return item;
  }
  function plume(list,origin,dx,dy,visible=true) {
    list.forEach((p,i)=>{
      const t=(ticks*dt*.73+i/list.length)%1;
      p.visible=visible;p.scale.setScalar(.009+t*.011);
      p.position.set(origin.x+dx+Math.sin(i*2.4+t*4)*(.018+t*.07),
        origin.y+dy+t*.36,origin.z+Math.cos(i*2.4+t*3)*.045);
    });
  }
  const plaque=(text,x,y,z,w=.52)=>bench.createPlaque(text,'#285260',x,y,z,w,.105,-.52);
  const sim=setups[quest]({node,tool,pick,body,move,items,put,home,mark,clear,plaque,hint,particles,
    particleBody,plume,held:()=>held?.id,seen:key=>!!state.entries[key],time:()=>ticks*dt,pulse:()=>ticks%24===0},quest);
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), hitPoint=new THREE.Vector3();
  const target=new THREE.Vector3(), start=new THREE.Vector3(), offset=new THREE.Vector3();
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(hit,ray) {
      if(sim.canGrab?.(hit.part)===false)return;
      const item=items.get(hit.part);
      held={id:hit.part,item};
      start.copy(item?.mesh.position??hit.point);
      target.copy(start);
      plane.constant=-hit.point.y;
      if(ray.ray.intersectPlane(plane,hitPoint))offset.copy(start).sub(hitPoint);else offset.set(0,0,0);
      sim.down?.(held.id);
      if(item) {
        target.y=item.height;
        move(item,target,RAPIER.RigidBodyType.KinematicPositionBased);
      }
    },
    onItemMove(ray) {
      if(!held || !ray.ray.intersectPlane(plane,hitPoint))return;
      target.x=clamp(hitPoint.x+offset.x,-1.23,1.23);
      target.z=clamp(hitPoint.z+offset.z,-.53,.60);
      sim.drag?.(held.id,target,start);
    },
    onItemUp() {
      if(!held)return;
      const {id,item}=held;
      if(item) {
        target.y=item.home.y;
        move(item,target,item.isDynamic?dynamic:fixed);
      }
      held=null;sim.release?.(id);bench.showHand(null);
    }
  });
  function reset(saved) {
    held=null;bench.showHand(null);
    state=record(quest,saved);ticks=0;
    for(const item of items.values()){
      home(item.id);item.mesh.rotation.set(0,0,0);
      item.body.setRotation(item.mesh.quaternion,true);
    }
    sim.reset?.();publish();
  }
  function step() {
    ticks++;
    for(const {body:rb} of bodies){rb.resetForces(true);rb.resetTorques(true);}
    if(held?.item)held.item.body.setNextKinematicTranslation(target);
    sim.step?.();world.step();
    for(const {mesh,body:rb} of bodies)mesh.position.copy(rb.translation());
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){step();acc-=dt;}
    if(held)bench.showHand({x:target.x+.05,y:target.y+.12,z:target.z+.06,pose:'grab'});
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    action:id=>sim.action?.(id),resetCamera:bench.cameraRig.reset,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    resetApparatus(){reset();hint(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();sim.dispose?.();world.free();geo.dispose();mat.dispose();bench.dispose([model]);}
  };
}

export const mountG4MagMetalSort3D = (canvas,options) => mount(canvas,'metal-sort',options);
export const mountG4MagPoleInspection3D = (canvas,options) => mount(canvas,'pole-inspection',options);
export const mountG4MagCompassBench3D = (canvas,options) => mount(canvas,'compass-bench',options);
export const mountG4MagLatch3D = (canvas,options) => mount(canvas,'magnetic-latch',options);
export const mountG4WaterForms3D = (canvas,options) => mount(canvas,'water-forms',options);
export const mountG4WaterFreezing3D = (canvas,options) => mount(canvas,'freezing-measurement',options);
export const mountG4WaterVapor3D = (canvas,options) => mount(canvas,'vapor-route',options);
export const mountG4WaterCondensation3D = (canvas,options) => mount(canvas,'condensation-trail',options);
export const mountG4WaterCollector3D = (canvas,options) => mount(canvas,'collector-design',options);
