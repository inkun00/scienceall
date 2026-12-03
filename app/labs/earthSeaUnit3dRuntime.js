import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { bindPointerController, createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import {
  samples, species, shores, surfaceNames, waterNames, nearestSite, pinwheelAngularSpeed, scanTiles,
  density, eggModel, hull, buoyancy, hydrometerLift, hydrometerMass, tideAt, initialRecord, isComplete, recordLines, evaporate,
} from '../physics/earthSeaUnit3d.js';

const STEP = 1/60;
const titles = { surface:'육지와 바다 위의 공기', area:'같은 넓이의 100칸', salt:'두 물의 증발 접시',
  coast:'해안 지형 관측소', tides:'항구의 물높이', mudflat:'서해안과 남해안 갯벌' };
const tools = {
  surface:['ProbeLand','ProbeSea'], area:['Scanner','BlockLand','BlockSea'],
  salt:['Dropper','EggFresh','EggSalt','MeterFresh','MeterSalt'], coast:['Drone',...Object.keys(shores).map(k=>'Pin'+k)],
  tides:['Boat'], mudflat:['Loupe','Litter0','Litter1','Litter2'],
};
const litterId = id => Number(id.slice(6));
const zero = { x:0,y:0,z:0 };

async function mount(canvas, q, options) {
  await initializePhysics();
  const model = (await new GLTFLoader().loadAsync('/models/g3-earth-'+q+'.glb')).scene;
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
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep = STEP;
  const targets = [], items = new Map(), highlights = {};
  const paint = workshop.createWallBoard(0,1.13,-1.45,2.42,.61);
  const hint = text => options.onHint?.(text);
  let s = initialRecord(q,options.initialValue);
  let pourTime = 0, pourSample = null;
  const scanStart = new THREE.Vector3();
  let held = null, frame = 0, elapsed = 0, accum = 0, previous;
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0));
  const dragOffset = new THREE.Vector3(), pointer = new THREE.Vector3(), target = new THREE.Vector3();
  const sites = [];
  const tiles = [];
  const rotors = [];
  const eggs = {};
  const waves = [];
  const surf = node('Surf')?.geometry;
  function publish() {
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
    world.createCollider(collider.setFriction(.8),body);
    workshop.preparePart(mesh,id,targets,highlights);
    addGrabHitbox(group,Math.max(.16,size.x),Math.max(.12,size.y),Math.max(.16,size.z),id,targets);
    group.children.at(-1).position.copy(center);
    items.set(id,{id,group,body,dynamic,home:group.position.clone(),size});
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
    plaque('육지',-1.18,.12,.66,.30);
    plaque('바다',-.78,.12,.66,.30);
  }
  if (q==='salt') {
    for (const k of samples) {
      const x = k==='Fresh'?-.64:.64;
      sites.push(['Cup'+k,x,-.27],['Dish'+k,x,.47]);
      plaque(waterNames[k],x,.27,.018);
      fixedBox(x,.008,-.27,.53,.016,.53);
      eggs[k] = {source:node('Source'+k),puddle:node('Puddle'+k)};
    }
  }
  if (q==='coast') {
    for (const k of Object.keys(shores)) {
      addSite(k);
      plaque(shores[k][0],sites.at(-1)[1],.105,.14);
    }
    addSite('Flat');
    plaque('갯벌',-.92,.13,.40,.30);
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
      fixedBox(p.x,p.y,p.z,d.x,d.y,d.z);
    });
  }
  for (const name of tools[q]) makeItem(name);
  function place(item,p) {
    item.body.setTranslation(p,true);
    item.body.setLinvel(zero,true);
    item.group.position.copy(p);
    if (item.body.isKinematic()) item.body.setNextKinematicTranslation(p);
  }
  function restore() {
    for (const item of items.values()) {
      let pos = item.home;
      const id = item.id;
      if (id.startsWith('Pin') && s.seen.includes(id)) {
        const k = id.slice(3), [,x,z] = sites.find(([key])=>key===k);
        pos = {x,y:shores[k][2]+.10,z};
      }
      if (id.startsWith('Probe') && s.seen.includes(id.slice(5))) {
        const [,x,z] = sites.find(([key])=>key===id.slice(5));
        pos = {x,y:.10,z};
      }
      if (id.startsWith('Litter') && s.collected.includes(litterId(id))) {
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
    if (id.startsWith('Block')) mark(id);
    if (id.startsWith('Probe') && site===id.slice(5) && s.breeze>0) {
      mark(site);
      hint(surfaceNames[site]+' 위에서 공기가 움직여 바람개비가 돌아요.');
    }
    if (id==='Drone' && site==='Flat') hint('갯벌 · 물이 빠지면 평평한 진흙 땅이 드러나요.');
    if (id==='Drone' && shores[site] && s.lastSite!==site) {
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
  function finishDrop() {
    if (!held) return;
    const item = held, {id,body} = item;
    held = null;
    const pos = target.clone();
    const site = useTool(item,pos);
    if (id.startsWith('Pin')) {
      if (site===id.slice(3) && s.seen.includes(site)) {
        const [,x,z] = sites.find(([k])=>k===site);
        pos.set(x,shores[site][2]+.10,z);
        mark(id);
      } else {
        pos.copy(item.home);
        s.seen = s.seen.filter(k=>k!==id);
        publish();
        hint('드론으로 본 뒤 같은 이름의 핀을 그 지형에 꽂으세요.');
      }
    } else if (id==='Dropper') {
      if (site?.startsWith('Cup')) {
        const k = site.slice(3);
        if (!s.load && s.progress[k]<0) { s.load=k; hint(waterNames[k]+' 20 mL를 떴어요. 같은 쪽 접시로 옮기세요.'); }
      } else if (s.load && site==='Dish'+s.load && s.progress[s.load]<0) {
        pourSample=s.load;
        pourTime=.55;
        s.progress[s.load]=0;
        s.load=null;
        hint('접시에 물을 옮겼어요. 두 접시를 채우고 가열하세요.');
      }
      pos.y = site?.startsWith('Cup') ? .61 : .30;
      publish();
    } else if (id.startsWith('Egg') || id.startsWith('Meter')) {
      pos.copy(item.home);
      pos.y=.54;
      mark(id);
    } else if (id==='Boat') {
      pos.x=item.home.x;
      pos.z=item.home.z;
    } else if (!item.dynamic && id!=='Drone') {
      pos.y = id === 'Loupe' ? .19 : item.home.y;
      if (id.startsWith('Probe') && site) pos.y=.082;
    }
    place(item,pos);
    if (item.dynamic) {
      body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      body.setLinvel(zero,true);
    }
    showHand(null);
  }
  const unbind = bindPointerController(canvas,cameraRig,targets,{
    onHandMode:options.onHandMode,
    onHover:id=>workshop.setHighlights(highlights,id),
    onItemDown(picked) {
      held = items.get(picked.part);
      if (held.id.startsWith('Litter') && s.collected.includes(litterId(held.id))) {
        held=null;
        return { mode:'orbit',cursor:'orbit' };
      }
      held.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      plane.constant = -picked.point.y;
      dragOffset.copy(held.group.position).sub(picked.point);
      target.copy(held.group.position);
      target.y = Math.max(target.y+.14,held.id.startsWith('Litter') ? .45 : .24);
      if (held.id==='Drone') target.y=.78;
      if (held.id.startsWith('Egg') || held.id==='Boat') target.y=.80;
      scanStart.copy(target);
      useTool(held,target);
    },
    onItemMove(ray) {
      if (!held || !ray.ray.intersectPlane(plane,pointer)) return;
      pointer.add(dragOffset);
      target.x = THREE.MathUtils.clamp(pointer.x,-1.32,1.32);
      target.z = THREE.MathUtils.clamp(pointer.z,-.64,.65);
      useTool(held,target);
    },
    onItemUp:finishDrop,
  });
  const waterLevel = k => (s.load===k || s.progress[k]>=0) ? .39 : .425;
  function visuals() {
    if (q==='salt') {
      node('PipetteLiquid').visible=Boolean(s.load);
      const stream=node('PourStream');
      stream.visible=pourTime>0;
      if (stream.visible) {
        const p=items.get('Dropper').group.position;
        const dish=node('Dish'+pourSample).position;
        const start=new THREE.Vector3(p.x,p.y-.035,p.z);
        const end=new THREE.Vector3(dish.x,.17,dish.z);
        stream.position.copy(end).lerp(start,.5);
        stream.scale.y=start.distanceTo(end);
        stream.quaternion.setFromUnitVectors(plane.normal,start.sub(end).normalize());
      }
      for (const k of samples) {
        const p = s.progress[k], {source,puddle} = eggs[k];
        const depth = waterLevel(k)-.005;
        source.position.y=.005+depth/2;
        source.scale.y=depth;
        puddle.visible=p>=0 && p<1;
        puddle.scale.y=.06*Math.max(.005,1-p);
        puddle.position.y=.151+puddle.scale.y/2;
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
      if (id==='Boat') lift=buoyancy(y,tideAt(s.hour).level,hull.height,hull.volume,density('Salt'));
      if (id.startsWith('Egg')) {
        const k=id.slice(3);
        lift=buoyancy(y,waterLevel(k),eggModel.height,eggModel.volume,density(k),true);
      }
      if (id.startsWith('Meter')) {
        const k=id.slice(5);
        lift=hydrometerLift(y,waterLevel(k),density(k));
      }
      if (lift) body.addForce({x:0,y:lift,z:0},true);
    }
    world.step();
    for (const item of items.values()) {
      if (!item.dynamic || item===held) continue;
      const p=item.body.translation();
      if (p.y < -.4 || Math.abs(p.x)>1.52 || Math.abs(p.z)>.82) place(item,item.home);
    }
    if (q==='salt' && s.heating) {
      for (const k of samples) s.progress[k]=Math.min(1,s.progress[k]+STEP/5);
      if (s.progress.Salt===1) s.heating=false;
      if (!s.heating || Math.floor(s.progress.Salt*100)!==Math.floor((s.progress.Salt-STEP/5)*100)) publish();
    }
    if (q==='mudflat') for (const item of items.values()) {
      if (!item.id.startsWith('Litter') || item===held) continue;
      const i=litterId(item.id), p=item.body.translation();
      if (!s.collected.includes(i) && Math.abs(p.x-1.03)<.19 && Math.abs(p.z-.28)<.18 &&
          p.y<.23 && Math.abs(item.body.linvel().y)<.08) {
        s.collected=[...s.collected,i];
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
    pourTime=Math.max(0,pourTime-dt);
    accum+=dt;
    while (accum >= STEP) { step(); accum-=STEP; }
    for (const item of items.values()) item.group.position.copy(item.body.translation());
    if (held) {
      const p=held.group.position;
      showHand({x:p.x+.09,y:p.y+.15,z:p.z+.10,pose:'grab'});
    }
    for (const [k,rotor] of rotors) {
      const p = items.get('Probe'+k).group.position;
      const site = nearestSite(p.x,p.z,sites,.27);
      rotor.rotation.z+=pinwheelAngularSpeed(site,s.breeze)*dt;
    }
    if (surf) {
      const points=surf.attributes.position;
      const amplitude=s.waveCm/100;
      for (let i=0;i<points.count;i++) {
        points.setY(i,.096+amplitude*Math.sin(14*points.getZ(i)+1.5*points.getX(i)-2*elapsed));
      }
      points.needsUpdate=true;
      surf.computeVertexNormals();
      waves.forEach((w,i)=>{
        w.position.z=.20+.035*Math.sin(elapsed*2+i);
        w.position.y=.099+amplitude*Math.sin(14*w.position.z+1.5*w.position.x-2*elapsed);
      });
    }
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
      if (!s.readings.some(r=>r.hour===s.hour)) {
        const {cm,direction}=tideAt(s.hour);
        s.readings=[...s.readings,{hour:s.hour,cm,direction}];
        publish();
      }
    },
    heat() {
      if (samples.every(k=>s.progress[k]===0)) { s.heating=true; publish(); }
      else hint('민물과 바닷물을 각각 20 mL씩 접시에 옮겨 주세요.');
    },
    overhead() { cameraRig.setView({azimuth:0,polar:.28,distanceRatio:.77,targetWorld:{x:0,y:.09,z:0}}); },
    turnGlobe() { const globe=node('Globe'); if (globe) globe.rotation.y+=Math.PI/3; },
    resetCamera:cameraRig.reset,
    eyeLevel() { cameraRig.setView({azimuth:0,polar:1.52,distanceRatio:.78,targetWorld:{x:0,y:.40,z:0}}); },
    resetApparatus() {
      finishDrop();
      s=initialRecord(q);
      if (node('Globe')) node('Globe').rotation.y=0;
      for (const [,rotor] of rotors) rotor.rotation.z=0;
      pourTime=0;
      restore();
      hint('처음 자리에서 다시 관찰해 보세요.');
      publish();
    },
    dispose() {
      cancelAnimationFrame(frame);
      unbind();
      world.free();
      workshop.dispose([model,...Array.from(items.values(),i=>i.group)]);
    },
  };
}

export const mountEarthSurface3D = (canvas,options={})=>mount(canvas,'surface',options);
export const mountEarthArea3D = (canvas,options={})=>mount(canvas,'area',options);
export const mountSaltWater3D = (canvas,options={})=>mount(canvas,'salt',options);
export const mountCoastTerrain3D = (canvas,options={})=>mount(canvas,'coast',options);
export const mountTides3D = (canvas,options={})=>mount(canvas,'tides',options);
export const mountMudflat3D = (canvas,options={})=>mount(canvas,'mudflat',options);
