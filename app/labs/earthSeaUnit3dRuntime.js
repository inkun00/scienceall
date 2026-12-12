import { waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { detailExhibit } from './earthSeaDetails.js';
import { initializePhysics } from '../physics/piston3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import {
  eggSettled, breakwaterFactor, collectionSpot, dialHour, drawnMl, heatSample, heatingContact, blockSupported, canHeat, gaugeSocket, tideReading, sideX, dishZ, dockFor,
  samples, species, shores, surfaceNames, waterNames, nearestSite, pinwheelAngularSpeed, scanTiles,
  density, eggModel, hull, buoyancy, hydrometerLift, hydrometerMass, tideAt, initialRecord, isComplete, recordLines, evaporate,
} from '../physics/earthSeaUnit3d.js';

const STEP = 1/60;
const titles = { surface:'육지와 바다 위의 공기', area:'같은 넓이의 100칸', salt:'두 물의 증발 접시',
  coast:'해안 지형 관측소', tides:'항구의 물높이', mudflat:'서해안과 남해안 갯벌' };
const tools = {
  surface:['ProbeLand','ProbeSea'], area:['Scanner','BlockLand','BlockSea'],
  salt:['DishSetFresh','DishSetSalt','Dropper','EggFresh','EggSalt','MeterFresh','MeterSalt'], coast:['Drone',...Object.keys(shores).map(k=>'Pin'+k)],
  tides:['Boat','Gauge'], mudflat:['Loupe','Litter0','Litter1','Litter2'],
};
const litterId = id => Number(id.slice(6));
const zero = { x:0,y:0,z:0 };

async function mount(canvas, q, options) {
  await initializePhysics();
  const [asset,land]=await Promise.all([
    new GLTFLoader().loadAsync('/models/g3-earth-'+q+'.glb'),
    ['surface','area'].includes(q) ? fetch('/models/ne_110m_land.geojson').then(response=>{
      if(!response.ok) throw new Error('지구본의 대륙 자료를 읽지 못했어요.');
      return response.json();
    }) : null,
  ]);
  const model=asset.scene;
  const workshop = await createMatterWorkshop(canvas,
    new THREE.Box3(new THREE.Vector3(-1.55,0,-1.45),new THREE.Vector3(1.55,1.44,.84)),
    { direction:new THREE.Vector3(.25,5.7,7.2), maxPolar:1.565, minZoom:.35 });
  const { scene, renderer, cameraRig, camera, showHand, addGrabHitbox } = workshop;
  model.position.y = 0.012;
  scene.add(model);
  // Movable tools are reparented under world-space physics groups below.
  const parts = new Map();
  model.traverse(part=>parts.set(part.name,part));
  const node = name => parts.get(name);
  const details = detailExhibit(q,model,parts,workshop,land);
  const pourJet=q==='salt'?waterJet(model,'Pipette'):null;
  if(pourJet) node('PourStream').visible=false;
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep = STEP;
  const targets = [], items = new Map(), highlights = {};
  const paint = workshop.createWallBoard(0,1.13,-1.45,2.42,.61);
  const hint = text => options.onHint?.(text);
  let s = initialRecord(q,options.initialValue);
  let pourTime = 0, pourSample = null, pouringMl=0, drawTime=0, binFloor;
  const stairs=[];
  const globe=node('Globe'), atlas=globe?.getObjectByName('Atlas');
  const clock=node('TideClock');
  let winding=false, priorHour=0, observing=null, dwell=0;
  if(clock) workshop.preparePart(clock,'TideClock',targets,highlights);
  const sight=new THREE.Raycaster();
  function readGlobe() {
    if(!atlas) return;
    globe.updateWorldMatrix(true,true);
    const center=globe.getWorldPosition(new THREE.Vector3());
    sight.set(camera.position,center.sub(camera.position).normalize());
    const hit=sight.intersectObject(atlas,false)[0];
    if(!hit) return;
    const mark=node('AtlasMark');
    mark.position.copy(hit.point).sub(model.position);
    mark.quaternion.copy(camera.quaternion);
    return atlas.userData.surfaceAt(hit.uv);
  }
  let turning=false, previousPose, moved=false, priorGlobe;
  const preview = new THREE.Mesh(new THREE.RingGeometry(.078,.095,40),
    new THREE.MeshBasicMaterial({color:0xffdf6f,side:THREE.DoubleSide,transparent:true,opacity:.87,depthWrite:false}));
  preview.rotation.x=-Math.PI/2;
  preview.visible=false;
  scene.add(preview);
  if (globe) {
    atlas.userData.part='Globe';
    targets.push(atlas);
  }
  const scanStart = new THREE.Vector3();
  let held = null, frame = 0, elapsed = 0, accum = 0, previous;
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0));
  const pointer = new THREE.Vector3(), target = new THREE.Vector3();
  const sites = [];
  const tiles = [];
  const pads = new Map();
  const rotors = [];
  const eggs = {};
  const waves = [];
  const surf = node('Surf')?.geometry;
  function publish() {
    if(atlas) s.atlas=readGlobe();
    s.ready = isComplete(q,s);
    const lines = recordLines(q,s);
    paint(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,titles[q],lines));
    options.onChange?.({...s,progress:{...s.progress}});
  }
  function mark(key) {
    if (s.seen.includes(key)) return;
    s.seen = [...s.seen,key];
    publish();
  }
  function fixedBox(x,y,z,w,h,d) {
    return world.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z));
  }
  fixedBox(0,q==='mudflat'?0:-.05,0,4,.10,2.4);
  function plaque(label,x,y,z,w=.46) {
    workshop.createPlaque(label,'#205661',x,y,z,w,.115,-.36);
  }
  function addSite(key) {
    const p = node('Site'+key).getWorldPosition(new THREE.Vector3());
    sites.push([key,p.x,p.z]);
  }
  function makeItem(id) {
    const mesh = node(id);
    const group = new THREE.Group();
    group.position.copy(mesh.getWorldPosition(new THREE.Vector3()));
    scene.add(group);
    group.attach(mesh);
    const bounds = new THREE.Box3().setFromObject(mesh);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3()).sub(group.position);
    const dynamic = /^(Block|Egg|Meter|Boat|Litter)/.test(id);
    const desc = dynamic ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.kinematicPositionBased();
    desc.setTranslation(group.position.x,group.position.y,group.position.z).lockRotations().setLinearDamping(2.8);
    const body = world.createRigidBody(desc);
    let collider = RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2).setTranslation(center.x,center.y,center.z);
    if (id==='Boat') collider = RAPIER.ColliderDesc.cuboid(.26,hull.height/2,.12).setMass(hull.mass);
    if (id.startsWith('Egg')) collider = RAPIER.ColliderDesc.cuboid(.077,.10,.077).setMass(eggModel.volume*eggModel.density);
    if (id.startsWith('Meter')) collider = RAPIER.ColliderDesc.cuboid(.04,.065,.04).setMass(hydrometerMass);
    // Observe buoyancy independently in each vessel without letting the
    // kinematic pipette, dish handles or ruler shove the floating instruments.
    if (!dynamic) collider.setSensor(true);
    world.createCollider(collider.setFriction(.8),body);
    workshop.preparePart(mesh,id,targets,highlights);
    addGrabHitbox(group,Math.max(.16,size.x),Math.max(.12,size.y),Math.max(.16,size.z),id,targets);
    group.children.at(-1).position.copy(center);
    items.set(id,{id,group,body,dynamic,home:group.position.clone(),size,omega:0});
  }
  model.updateMatrixWorld(true);
  if (q==='surface') {
    for (const k of ['Land','Sea']) {
      addSite(k);
      rotors.push([k,node('Rotor'+k)]);
      plaque(surfaceNames[k],k==='Land'?-.87:.87,.34,-.574);
    }
    plaque('대기',0,1.23,-.574);
  }
  if (q==='area') {
    for (let i=0;i<100;i++) {
      const tile = node('Tile'+i);
      fixedBox(tile.position.x,.058,tile.position.z,.113,.048,.113);
      tile.material = tile.material.clone();
      tiles.push(tile);
    }
    pads.set('BlockLand',fixedBox(1.15,.017,-.33,.36,.034,.36));
    pads.set('BlockSea',fixedBox(1.15,.017,.33,.36,.034,.36));
    plaque('육지',-1.18,.12,.66,.30);
    plaque('바다',-.78,.12,.66,.30);
  }
  if (q==='salt') {
    for (const k of samples) {
      const x = sideX(k);
      sites.push(['Cup'+k,x,-.27],['Dish'+k,x,dishZ]);
      plaque(waterNames[k],x+Math.sign(x)*.325,.30,-.06,.31);
      const floor=fixedBox(x,.008,-.27,.53,.016,.53);
      fixedBox(Math.sign(x)*1.19,.019,-.30,.18,.038,.18);
      eggs[k] = {floor,source:node('Source'+k),puddle:node('Puddle'+k)};
    }
  }
  if(q==='tides') {
    for(let i=0;i<6;i++) {
      const h=.11*(i+1);
      stairs.push(fixedBox(-1.22+i*.16,.012+h/2,-.18,.16,h,.60));
    }
    world.createCollider(RAPIER.ColliderDesc.ball(.24).setTranslation(.94,.18,-.32));
  }
  if (q==='coast') {
    // Keep the bottom of every sign above the highest crest (0.128 m).
    function shorePlaque(label,x,z,width=.46) {
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.009,.012,.14,10),
        new THREE.MeshStandardMaterial({color:0x785037,roughness:.85}));
      post.position.set(x,.125,z-.015);
      model.add(post);
      plaque(label,x,.208,z,width);
    }
    for (const k of Object.keys(shores)) {
      addSite(k);
      shorePlaque(shores[k][0],sites.at(-1)[1],.19);
    }
    addSite('Flat');
    shorePlaque('갯벌',-1.204,.434,.30);
    for(let i=0;i<8;i++) waves.push(node('Wave'+i));
  }
  if (q==='mudflat') {
    for (const k of Object.keys(species)) {
      addSite(k);
      plaque(species[k],sites.at(-1)[1],.12,-.36,.39);
    }
    plaque('집을 지켜요',1,.43,-.38,.58);
    plaque('수거함',1.03,.17,.52,.44);
    node('Bin').children.forEach(wall=>{
      const box = new THREE.Box3().setFromObject(wall);
      const p = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
      const collider=fixedBox(p.x,p.y,p.z,d.x,d.y,d.z);
      if(d.y<.05) binFloor=collider;
    });
  }
  for (const name of tools[q]) makeItem(name);
  const level = () => tideAt(s.hour).level+.012;
  const vessel = id => s.containers[id] ?? (id.startsWith('Meter') ? id.slice(5) : null);
  function eggDrop(k) { return new THREE.Vector3(sideX(k)-.055,.60,-.27); }
  function dishDock(k) { return new THREE.Vector3(sideX(k),.147,dishZ); }
  function gaugeDock() { return new THREE.Vector3(gaugeSocket.x,.012,gaugeSocket.z); }
  function pad(id) { return new THREE.Vector3(1.15,.048,id==='BlockLand'?-.33:.33); }
  function savePose(item,p) {
    s.positions={...s.positions,[item.id]:[p.x,p.y,p.z]};
    s.rotation={...s.rotation,[item.id]:item.group.rotation.y};
  }
  function rotate(item,angle) {
    item.group.rotation.y=angle;
    item.body.setRotation(item.group.quaternion,true);
    if(item.body.isKinematic()) item.body.setNextKinematicRotation(item.group.quaternion);
  }
  function place(item,p) {
    item.body.setTranslation(p,true);
    item.body.setLinvel(zero,true);
    item.group.position.copy(p);
    if (item.body.isKinematic()) item.body.setNextKinematicTranslation(p);
  }
  function restore() {
    if (globe) globe.rotation.set(s.globe[0],s.globe[1],0,'YXZ');
    for (const item of items.values()) {
      rotate(item,s.rotation[item.id]??0);
      item.omega=0;
      item.turn=0;
      item.settled=0;
      item.grounded=false;
      let pos = item.home;
      const id = item.id;
      if (s.positions[id] && id!=='Dropper') pos=new THREE.Vector3().fromArray(s.positions[id]);
      if (!s.positions[id] && id.startsWith('DishSet') && s.installed.includes(id.slice(7))) pos=dishDock(id.slice(7));
      if (!s.positions[id] && id==='Gauge' && s.gauge) pos=gaugeDock();
      if (id.startsWith('Block')) {
        if (!s.positions[id] && s.seen.includes(id)) pos=pad(id);
        else if (pos.x>.78&&!dockFor(id,pos.x,pos.z)) pos=item.home;
      }
      if (!s.positions[id] && id.startsWith('Egg') && vessel(id)) pos=eggDrop(vessel(id));
      if (!s.positions[id] && id.startsWith('Pin') && s.seen.includes(id)) {
        const k = id.slice(3), [,x,z] = sites.find(([key])=>key===k);
        pos = {x,y:shores[k][2]+.10,z};
      }
      if (id.startsWith('Probe') && !s.positions[id] && s.seen.includes(id.slice(5))) {
        const [,x,z] = sites.find(([key])=>key===id.slice(5));
        pos = {x,y:.10,z};
      }
      if (id.startsWith('Litter') && !s.positions[id] && s.collected.includes(litterId(id))) {
        pos = {x:.91+litterId(id)*.115,y:.20,z:.28};
      }
      place(item,pos);
    }
    tiles.forEach((tile,i)=>tile.material.emissive.setHex(s.cells.includes(i)?0x26512b:0));
  }
  restore();

  function survey(pos) {
    // Sweep between pointer events so even a quick pass surveys every crossed tile.
    const steps = Math.max(1,Math.ceil(scanStart.distanceTo(pos)/.09));
    const crossed = new Set();
    for (let i=1;i<=steps;i++) {
      const x = THREE.MathUtils.lerp(scanStart.x,pos.x,i/steps);
      const z = THREE.MathUtils.lerp(scanStart.z,pos.z,i/steps);
      scanTiles(x,z).forEach(tile=>crossed.add(tile));
    }
    scanStart.copy(pos);
    const fresh = [...crossed].filter(i=>!s.cells.includes(i));
    if (!fresh.length) return;
    fresh.forEach(i=>tiles[i].material.emissive.setHex(0x26512b));
    s.cells = [...s.cells,...fresh];
    publish();
  }
  function useTool(item,pos) {
    const id = item.id;
    const site = nearestSite(pos.x, pos.z, sites, q === 'coast' ? .33 : .27);
    if (id==='Scanner') survey(pos);

    if (id.startsWith('Probe') && !held && site===id.slice(5) && s.breeze>0) {
      if(!pinwheelAngularSpeed(site,s.breeze,item.group.rotation.y)) {
        hint('날개가 바람과 나란해요. 잡고 휠을 굴려 바람을 받게 돌려 보세요.');
        return site;
      }
      hint(surfaceNames[site]+' 위에서 날개가 돌아가는지 지켜보세요.');
    }
    if (id==='Drone' && site==='Flat') hint('갯벌 · 물이 빠지면 평평한 진흙 땅이 드러나요.');
    if (id==='Drone' && shores[site]) {
      s.lastSite = site;
      if (s.seen.includes(site)) publish();
      else mark(site);
      hint(shores[site].slice(0,2).join(' · '));
    }
    if (id==='Loupe' && site) {
      mark(site);
      hint(species[site]+'의 집을 찾았어요. 굴을 파헤치지 않고 살펴봐요.');
    }
    return site;
  }
  function setPresence(list,key,present) {
    const others=list.filter(k=>k!==key);
    return present ? [...others,key] : others;
  }
  function saltDrop(item,pos,site) {
    const {id}=item;
    if (id.startsWith('DishSet')) {
      const k=id.slice(7);
      const ok=dockFor('Dish'+k,pos.x,pos.z);
      s.installed=setPresence(s.installed,k,ok);
      if(ok) pos.y=.147;
      else if(Math.abs(pos.x)>1.10&&pos.z>.125) {
        pos.x=THREE.MathUtils.clamp(pos.x,-1.23,1.23);
        pos.z=Math.min(.49,pos.z);
        pos.y=.015;
        if(Math.sign(pos.x)!==Math.sign(sideX(k))) pos.copy(item.home);
      } else pos.copy(item.home);
      hint(ok ? waterNames[k]+' 접시를 올렸어요. 빨간 스포이트를 비커에 넣어 보세요.'
        : '접시는 같은 쪽 가열판의 가운데에 놓으세요.');
    } else if (id==='Dropper') {
      if(site?.startsWith('Cup')) {
        const k=site.slice(3);
        if (s.load===k) {
          s.load=null;
          s.loadedMl=0;
          hint('물을 원래 비커에 돌려놓았어요.');
        } else if (s.load) hint('두 물이 섞이지 않게 원래 비커에 먼저 돌려놓으세요.');
        else if (s.progress[k]>=0) hint('이 접시는 이미 채웠어요.');
        else {
          s.loadedMl=Math.min(s.dose,20-drawnMl(s,k));
          s.load=k;
          drawTime=.28;
          hint(waterNames[k]+' '+s.loadedMl+' mL를 떴어요. 같은 쪽 접시에 놓으세요.');
        }
      } else if (s.load && s.installed.includes(s.load) &&
        Math.hypot(pos.x-items.get('DishSet'+s.load).group.position.x,pos.z-items.get('DishSet'+s.load).group.position.z)<.214) {
        pourSample=s.load;
        pourTime=.55;
        pouringMl=s.loadedMl??20;
        const volume=drawnMl(s,s.load)+(s.loadedMl??20);
        s.filled={...s.filled,[s.load]:volume};
        if(volume===20) s.progress[s.load]=0;
        s.load=null;
        s.loadedMl=0;
        hint(volume<20?waterNames[pourSample]+' 접시에 '+volume+' mL가 있어요. '+(20-volume)+' mL를 더 담아 보세요.'
          :canHeat(s)?'두 접시에 같은 양을 담았어요. 가열해 보세요.':'다른 접시에도 20 mL를 옮기세요.');
      } else hint(s.load?'같은 쪽 가열판에 흰 접시를 올린 뒤 그 위에 놓으세요.':'빨간 스포이트를 비커 속에 넣으세요.');
      pos.copy(item.home);
      if(drawTime>0) pos.set(sideX(s.load),.419,-.27);
      if(pourTime>0) {
        const dish=items.get('DishSet'+pourSample).group.position;
        pos.set(dish.x,.42,dish.z);
      }
    } else if(id.startsWith('Egg')) {
      const k=site?.startsWith('Cup')?site.slice(3):null;
      if(k && !samples.some(other=>'Egg'+other!==id&&vessel('Egg'+other)===k)) {
        const dx=pos.x-sideX(k), dz=pos.z+.27;
        const scale=Math.min(1,.136/Math.max(.001,Math.hypot(dx,dz)));
        pos.set(sideX(k)+Math.min(.012,dx*scale),.60,-.27+dz*scale);
        s.containers={...s.containers,[id]:k};
        item.settled=0;
        hint(waterNames[k]+'에 넣은 달걀이 어디에서 멈추는지 보세요.');
      } else {
        pos.copy(item.home);
        s.containers={...s.containers,[id]:null};
        hint(k?'이미 달걀이 있어요. 다른 비커에 넣어 보세요.':'달걀을 받침에 내려놓았어요.');
      }
    } else {
      pos.copy(item.home);
      pos.y=.60;
      hint('비중계의 줄무늬가 물 위로 몇 개 나왔나요?');
    }
  }

  function finishDrop(cancelled=false) {
    observing=null;
    if(winding) {
      winding=false;
      if(cancelled) s.hour=priorHour;
      publish();
      return;
    }
    if(turning) {
      turning=false;
      if(cancelled) globe.rotation.copy(priorGlobe);
      s.globe=[globe.rotation.x,globe.rotation.y];
      publish();
      return;
    }
    if (!held) return;
    const item=held, {id,body}=item;
    held=null;
    preview.visible=false;
    const pos=target.clone();
    if(cancelled || !moved) {
      pos.copy(previousPose.position);
      if(cancelled) rotate(item,previousPose.angle);
      else if(id.startsWith('Probe')) useTool(item,pos);
    } else {
      const site=useTool(item,pos);
      if(id.startsWith('Pin')) {
        const terrain=site&&shores[site]?node('Site'+site):null;
        sight.set(new THREE.Vector3(pos.x,1.30,pos.z),new THREE.Vector3(0,-1,0));
        const hit=terrain?sight.intersectObject(terrain,true)[0]:null;
        const ok=site===id.slice(3)&&s.seen.includes(site)&&hit&&hit.point.y>.095;
        s.seen=setPresence(s.seen,id,ok);
        if(ok) {
          pos.y=hit.point.y+.095;
          hint(shores[site][0]+'에 표시했어요. 핀을 다시 빼서 옮길 수 있어요.');
        } else {
          pos.copy(item.home);
          hint('드론으로 본 뒤 같은 이름의 핀을 그 지형에 꽂으세요.');
        }
      } else if(q==='salt') {
        saltDrop(item,pos,site);
      } else if(id.startsWith('Block')) {
        const ok=dockFor(id,pos.x,pos.z);
        s.seen=setPresence(s.seen,id,false);
        if(ok) pos.y=.06;
        // Leave both platforms clear when a block is released on the wrong
        // pad or within one block width of a platform edge.
        else if(pos.x>.78 || (pos.x<-.57&&pos.z<.17)) pos.copy(item.home);
        hint(ok?'블록이 비교대에 닿는지 보세요.':'오른쪽의 같은 색 네모에 놓아 두 블록의 높이를 비교하세요.');
      } else if(id==='Gauge') {
        s.gauge=dockFor(id,pos.x,pos.z);
        if(s.gauge) pos.y=.012;
        else pos.copy(item.home);
        hint(s.gauge?'시간을 바꾸며 밀물과 썰물을 한 번씩 기록하세요.':'눈금자를 노란 고리 가운데에 세워 보세요.');
      } else if(id==='Boat') {
        pos.x=THREE.MathUtils.clamp(pos.x,-1.09,1.09);
        pos.z=THREE.MathUtils.clamp(pos.z,-.39,.40);
        pos.y=Math.max(.81,level()+.29);
        item.grounded=false;
        hint('배를 놓았어요. 수면 위아래로 흔들리다 어디에 멈추나요?');
      } else if(id.startsWith('Probe')) {
        if(site===id.slice(5)) {
          const [,x,z]=sites.find(([key])=>key===site);
          const d=Math.hypot(pos.x-x,pos.z-z);
          if(d>.163) {
            pos.x=x+(pos.x-x)*.163/d;
            pos.z=z+(pos.z-z)*.163/d;
          }
          pos.y=.093;
          if(!s.breeze) hint('바람이 멈췄어요. 바람 세기를 바꿔 보세요.');
        } else {
          pos.copy(item.home);
          hint('바람개비 밑동과 같은 색 관측대의 흰 고리에 놓으세요.');
        }
      } else if(id.startsWith('Litter')) {
        const i=litterId(id);
        s.collected=setPresence(s.collected,i,false);
        if(Math.abs(pos.x-1.03)<.19&&Math.abs(pos.z-.28)<.18) {
          const others=[0,1,2].filter(j=>j!==i).map(j=>items.get('Litter'+j).body.translation());
          const spot=collectionSpot(pos.x,pos.z,others);
          if(spot) {
            pos.set(spot[0],.46,spot[1]);
            hint('수거함 바닥에 닿을 때까지 살펴보세요.');
          } else {
            pos.copy(item.home);
            hint('수거함에 빈 자리를 만들어 다시 놓으세요.');
          }
        } else if(site || Math.hypot(pos.x-.58,pos.z+.39)<.23) {
          pos.copy(item.home);
          hint('생물과 굴에서 멀리 떨어진 수거함으로 옮겨 주세요.');
        } else hint('수거함 안쪽을 향해 다시 놓으세요.');
      } else if(id!=='Drone') pos.y=.17;
    }
    place(item,pos);
    if(item.dynamic) {
      body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      body.setLinvel(zero,true);
    }
    savePose(item,pos);
    showHand(null);
    publish();
  }

  // Align the pointer with the receiving surface (rim, tray or waterline).
  // The object may be held considerably higher, especially the survey drone.
  function aim(ray) {
    const {id}=held;
    const y = q==='salt'?.18 : q==='tides'?level() : id==='Scanner'?.094 :
      id.startsWith('Block')?.034 : id.startsWith('Litter')?.25 : .105;
    plane.constant=-y;
    if(!ray.ray.intersectPlane(plane,pointer)) return;
    for(const [key,x,z] of sites) {
      let height = key.startsWith('Cup')?.5 : key==='Cliff'?.52 : null;
      if(height===null || id.startsWith('DishSet')) continue;
      plane.constant=-height;
      const p=ray.ray.intersectPlane(plane,new THREE.Vector3());
      if(p && Math.hypot(p.x-x,p.z-z)<.27) {
        pointer.copy(p);
        break;
      }
    }
    target.x=THREE.MathUtils.clamp(pointer.x,-1.32,1.32);
    target.z=THREE.MathUtils.clamp(pointer.z,-.64,.65);
    preview.position.set(target.x,pointer.y+.013,target.z);
    preview.visible=true;
    if(id==='Scanner') useTool(held,target);
    if(id==='Drone'||id==='Loupe') {
      const site=nearestSite(target.x,target.z,sites,.21);
      if(observing!==site) { observing=site; dwell=0; }
    }
    if(id==='Dropper'||id.startsWith('Egg')) {
      const cup=nearestSite(target.x,target.z,sites,.25)?.startsWith('Cup');
      target.y=id==='Dropper'?(cup?.415:.46):(cup?.59:.69);
    }
  }

  const unbind=bindPointerController(canvas,cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id=>workshop.setHighlights(highlights,id),
    onItemDown(picked) {
      if(picked.part==='TideClock') {
        winding=true;
        priorHour=s.hour;
        return;
      }
      if(picked.part==='Globe') {
        turning=true;
        priorGlobe=globe.rotation.clone();
        return;
      }
      const item=items.get(picked.part);
      if(item.id.startsWith('DishSet') && s.heating) {
        hint('가열을 멈춘 뒤 접시를 옮기세요.');
        return;
      }
      if(item.id==='Dropper'&&(pourTime>0||drawTime>0)) return;
      if(item.id.startsWith('DishSet') && pourTime>0) return;
      held=item;
      item.turn=0;
      moved=false;
      previousPose={position:item.group.position.clone(),angle:item.group.rotation.y};
      held.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      target.copy(held.group.position);
      target.y=Math.max(target.y+.12,.24);
      if(held.id==='Drone'||held.id.startsWith('Pin')) target.y=.79;
      if(held.id.startsWith('Litter')||held.id.startsWith('Block')) target.y=.49;
      if(q==='salt') target.y=.69;
      if(held.id==='Boat') target.y=Math.max(.81,level()+.29);
      scanStart.copy(target);
    },
    onItemMove(ray,event,dx,dy) {
      if(winding) {
        const c=clock.getWorldPosition(new THREE.Vector3());
        const p=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),-c.z-.024),pointer);
        if(!p) return;
        const hour=dialHour(p.x-c.x,p.y-c.y);
        if(hour!==null && hour!==s.hour) {
          s.hour=hour;
          publish();
        }
        return;
      }
      if(turning) {
        globe.rotation.y+=dx*.015;
        globe.rotation.x=THREE.MathUtils.clamp(globe.rotation.x+dy*.015,-1.5,1.5);
        return;
      }
      if(!held || !(dx||dy)) return;
      moved=true;
      aim(ray);
    },
    onItemWheel(delta) {
      if(!held) return false;
      rotate(held,held.group.rotation.y+Math.sign(delta)*Math.PI/12);
      return true;
    },
    onItemUp:finishDrop,
  });
  const pipetteMl = () => s.load?(s.loadedMl??20)*(1-drawTime/.28):pouringMl*pourTime/.55;
  const waterLevel = k => .437-.035*(drawnMl(s,k)+(s.load===k?pipetteMl():0))/20;
  function visuals() {
    if (q==='salt') {
      const liquid=node('PipetteLiquid');
      liquid.visible=pipetteMl()>0;
      liquid.scale.y=.18*pipetteMl()/20;
      liquid.position.y=liquid.scale.y/2-.016;
      pourJet(null);
      for (const k of samples) {
        const p = s.progress[k], {source,puddle} = eggs[k];
        const depth = waterLevel(k)-.017;
        source.position.y=.005+depth/2;
        source.scale.y=depth;
        const delivered=drawnMl(s,k)-(k===pourSample&&pourTime>0?pipetteMl():0);
        puddle.visible=delivered>0 && p<1;
        puddle.scale.y=.06*delivered/20*Math.max(.005,1-Math.max(0,p));
        puddle.position.y=.016+puddle.scale.y/2;
        if(k===pourSample && pourTime>0){
          const p=items.get('Dropper').group.position;
          const dish=items.get('DishSet'+k).group.position;
          const start=new THREE.Vector3(p.x,p.y-.1035,p.z).sub(model.position);
          const surface=dish.y-model.position.y+.016+puddle.scale.y;
          pourJet(start,surface,.55-pourTime,.009,0x3cb9ed);
        }
      }
      const crystals = node('Crystals');
      const amount = s.progress.Salt < 0 ? 0 : evaporate('Salt',s.progress.Salt).crystals;
      crystals.visible=amount>0;
      crystals.scale.setScalar(Math.cbrt(amount/.7175));
    }
    if (q==='tides') {
      const water = node('Water');
      water.scale.y=tideAt(s.hour).level;
      water.position.y=water.scale.y/2;
    }
  }
  function touching(body,base) {
    let active=false;
    world.contactPair(body.collider(0),base,m=>{ if(m.numSolverContacts()>0) active=true; });
    return active;
  }
  function step() {
    for (const {body} of items.values()) {
      body.resetForces(true);
      body.resetTorques(true);
    }
    held?.body.setNextKinematicTranslation(target);
    for (const item of items.values()) {
      if (item===held) continue;
      const {id,body} = item;
      const y=body.translation().y;
      let lift=0;
      if (id==='Boat') lift=buoyancy(y,level(),hull.height,hull.volume,density('Salt'));
      if (id.startsWith('Egg') && vessel(id)) {
        const k=vessel(id);
        lift=buoyancy(y,waterLevel(k),eggModel.height,eggModel.volume,density(k),true);
      }
      if (id.startsWith('Meter')) {
        const k=id.slice(5);
        lift=hydrometerLift(y,waterLevel(k),density(k));
      }
      if (lift) body.addForce({x:0,y:lift,z:0},true);
    }
    world.step();
    if(q==='salt') for(const name of samples) {
      const item=items.get('Egg'+name), k=vessel(item.id);
      if(!k||item===held||s.seen.includes('Egg'+k)) continue;
      const b=item.body;
      const stable=eggSettled(k,b.translation().y,waterLevel(k),b.linvel().y,touching(b,eggs[k].floor));
      item.settled=stable?item.settled+STEP:0;
      if(item.settled>=.18) {
        mark('Egg'+k);
        if(!s.heating) hint(k==='Fresh'?'민물에서 달걀이 바닥에 닿았어요.':'바닷물에서 달걀이 수면 가까이 떠 있어요.');
      }
    }
    if(q==='tides') {
      const boat=items.get('Boat');
      if(boat!==held) {
        const grounded=stairs.some(stair=>touching(boat.body,stair));
        if(grounded&&!boat.grounded) hint('배가 계단에 닿았어요. 물높이를 올리면 다시 뜰까요?');
        if(!grounded&&boat.grounded&&level()>=boat.body.translation().y) hint('물이 높아져 배가 계단에서 떠올랐어요.');
        boat.grounded=grounded;
      }
    }
    for(const [id,base] of pads) {
      const item=items.get(id);
      if(item===held) continue;
      const body=item.body;
      let touching=false;
      world.contactPair(body.collider(0),base,manifold=>{
        if(manifold.numSolverContacts()>0) touching=true;
      });
      const supported=blockSupported(id,body.translation(),body.linvel().y,touching);
      if(supported!==s.seen.includes(id)) {
        s.seen=setPresence(s.seen,id,supported);
        if(supported) hint('같은 색 비교대에 놓았어요. 블록 한 층은 10칸이에요.');
        publish();
      }
    }
    for (const item of items.values()) {
      if (!item.dynamic || item===held) continue;
      const p=item.body.translation();
      if (p.y < -.4 || Math.abs(p.x)>1.52 || Math.abs(p.z)>.82) place(item,item.home);
    }
    if (q==='salt' && s.heating) {
      const temperatures={...s.temperatures};
      let changed=false;
      for(const k of samples) {
        const dish=items.get('DishSet'+k).group.position;
        const power=s.power*heatingContact(Math.hypot(dish.x-sideX(k),dish.z-dishZ));
        const next=heatSample(k,temperatures[k],s.progress[k],power,STEP);
        if(Math.floor(next.fraction*100)!==Math.floor(s.progress[k]*100)||next.temp!==temperatures[k]) changed=true;
        s.progress[k]=next.fraction;
        temperatures[k]=next.temp;
      }
      s.temperatures=temperatures;
      if (!canHeat(s)) {
        s.heating=false;
        hint('물이 증발했어요. 접시에 남은 결정과 달걀의 높이를 비교해 보세요.');
      }
      if (!s.heating || changed) publish();
    }
    if (q==='mudflat') for (const item of items.values()) {
      if (!item.id.startsWith('Litter') || item===held) continue;
      const i=litterId(item.id), p=item.body.translation();
      if (!s.collected.includes(i) && Math.abs(p.x-1.03)<.19 && Math.abs(p.z-.28)<.18 &&
          p.y<.23 && Math.abs(item.body.linvel().y)<.08 && touching(item.body,binFloor)) {
        s.collected=[...s.collected,i];
        savePose(item,p);
        hint('수거했어요. 다시 꺼내면 수거 기록에서 빠져요.');
        publish();
      }
    }
  }
  const closeup = new THREE.OrthographicCamera(-.24,.24,.24,-.24,.01,4);
  closeup.up.set(0,0,-1);
  const viewport = new THREE.Vector2();
  function renderScene() {
    renderer.render(scene,camera);
    if (!held || !['Loupe','Drone','Scanner'].includes(held.id)) return;
    const p=held.group.position;
    closeup.position.set(p.x,2,p.z+.01);
    closeup.lookAt(p.x,0,p.z);
    renderer.getSize(viewport);
    const side=Math.floor(Math.min(viewport.x*.27,viewport.y*.38));
    held.group.visible=false;
    showHand(null);
    renderer.setScissorTest(true);
    renderer.setScissor(10,viewport.y-side-10,side,side);
    renderer.setViewport(10,viewport.y-side-10,side,side);
    renderer.render(scene,closeup);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,viewport.x,viewport.y);
    held.group.visible=true;
  }
  function animate(now) {
    const dt = Math.min(.10,(now-(previous??now))/1000);
    previous=now;
    elapsed+=dt;
    if(drawTime>0) {
      drawTime=Math.max(0,drawTime-dt);
      if(!drawTime) {
        const pip=items.get('Dropper');
        place(pip,pip.home);
        savePose(pip,pip.home);
      }
    }
    if(pourTime>0) {
      pourTime=Math.max(0,pourTime-dt);
      if(!pourTime) {
        const pip=items.get('Dropper');
        place(pip,pip.home);
        savePose(pip,pip.home);
        publish();
      }
    }
    accum+=dt;
    while (accum >= STEP) { step(); accum-=STEP; }
    for (const item of items.values()) item.group.position.copy(item.body.translation());
    if(held&&observing && dwell<.25) {
      dwell+=dt;
      if(dwell>=.25) useTool(held,target);
    }
    if (held) {
      const p=held.group.position;
      showHand({x:p.x+.09,y:p.y+.15,z:p.z+.10,pose:'grab'});
    }
    for (const [k,rotor] of rotors) {
      const item=items.get('Probe'+k);
      const p=item.group.position;
      const site=item===held?null:nearestSite(p.x,p.z,sites,.27);
      const speed=pinwheelAngularSpeed(site,s.breeze,item.group.rotation.y);
      item.omega+=(speed-item.omega)*(1-Math.exp(-4*dt));
      rotor.rotation.z+=item.omega*dt;
      item.turn=site===k && speed && speed*item.omega>0 ? item.turn+Math.abs(item.omega)*dt : 0;
      if(item.turn>.7&&!s.seen.includes(k)) {
        mark(k);
        hint(surfaceNames[k]+' 위에서 날개가 돌아가는 모습을 관찰했어요.');
      }
    }
    if (surf) {
      const points=surf.attributes.position;
      const amplitude=s.waveCm/100;
      for (let i=0;i<points.count;i++) {
        points.setY(i,.096+amplitude*breakwaterFactor(points.getX(i),points.getZ(i))*Math.sin(14*points.getZ(i)+1.5*points.getX(i)-2*elapsed));
      }
      points.needsUpdate=true;
      surf.computeVertexNormals();
      waves.forEach((w,i)=>{
        w.position.z=.20+amplitude*3.5*Math.sin(elapsed*2+i);
        w.position.y=.099+amplitude*Math.sin(14*w.position.z+1.5*w.position.x-2*elapsed);
      });
    }
    details(s,dt,elapsed,q==='tides'?level()-.012:0);
    if(atlas && !turning && readGlobe()!==s.atlas) publish();
    else if(turning) readGlobe();
    visuals();
    renderScene();
    frame=requestAnimationFrame(animate);
  }
  publish();
  frame=requestAnimationFrame(animate);
  return {
    setWave(cm) { s.waveCm=cm; publish(); },
    setBreeze(breeze) {
      s.breeze=breeze;
      for (const [k] of rotors) useTool(items.get('Probe'+k),items.get('Probe'+k).group.position);
      publish();
    },
    setHour(h) { s.hour=THREE.MathUtils.clamp(h,0,24); publish(); },
    recordTide() {
      const result=tideReading(held?.id==='Gauge'?{...s,gauge:false}:s);
      if(result.reading) {
        s.readings=[...s.readings,result.reading];
        publish();
      }
      hint(result.hint);
    },
    setDose(ml) { if(!s.load) { s.dose=ml; publish(); } },
    undoTide() { s.readings=s.readings.slice(0,-1); hint('마지막 관측을 지웠어요. 다시 기록해 보세요.'); publish(); },
    setPower(watts) { s.power=watts; publish(); },
    heat() {
      if(pourTime>0) { hint('물이 접시에 다 담기면 가열하세요.'); return; }
      if (!canHeat(s) || held?.id.startsWith('DishSet')) {
        hint('두 접시를 가열판에 놓고 민물과 바닷물을 20 mL씩 옮기세요.');
        return;
      }
      s.heating=!s.heating;
      hint(s.heating?'물이 줄어들면서 언제 결정이 보이는지 살펴보세요.':'가열을 멈췄어요. 다시 누르면 이어서 가열해요.');
      publish();
    },
    overhead() { cameraRig.setView({azimuth:0,polar:.28,distanceRatio:.77,targetWorld:{x:0,y:.09,z:0}}); },
    turnGlobe() {
      globe.rotation.y+=Math.PI/3;
      s.globe=[globe.rotation.x,globe.rotation.y];
      publish();
    },
    resetCamera:cameraRig.reset,
    eyeLevel() { cameraRig.setView({azimuth:q==='salt'?.54:0,polar:q==='salt'?1.36:1.52,distanceRatio:.78,targetWorld:{x:0,y:.40,z:0}}); },
    resetApparatus() {
      finishDrop(true);
      s=initialRecord(q);
      if (node('Globe')) node('Globe').rotation.y=0;
      for (const [,rotor] of rotors) rotor.rotation.z=0;
      drawTime=pourTime=pouringMl=0;
      restore();
      hint('처음 자리에서 다시 관찰해 보세요.');
      publish();
    },
    dispose() {
      cancelAnimationFrame(frame);
      unbind();
      world.free();
      workshop.dispose([preview,model,...Array.from(items.values(),i=>i.group)]);
    },
  };
}

export const mountEarthSurface3D = (canvas,options={})=>mount(canvas,'surface',options);
export const mountEarthArea3D = (canvas,options={})=>mount(canvas,'area',options);
export const mountSaltWater3D = (canvas,options={})=>mount(canvas,'salt',options);
export const mountCoastTerrain3D = (canvas,options={})=>mount(canvas,'coast',options);
export const mountTides3D = (canvas,options={})=>mount(canvas,'tides',options);
export const mountMudflat3D = (canvas,options={})=>mount(canvas,'mudflat',options);
