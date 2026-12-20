import { exhibitMesh } from './toolModel.js';
import { pondArrow, pondHabitat } from './pondHabitat.js';
import { applyHandCursor } from './handCursor3d.js';
import { getApparatusZoom } from './apparatusZoom.js';
import { dress } from './wildlife.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLabCameraRig } from './labCamera3d.js';
import {
  ecoLessons, addLeaves, reduceHoppers, leap,
  ecoLabelsFor,
  ecoRecord,
  initialEcoState,
  computeEnvironment,
  stepEcosystem,
  classifyComponent,
  classifyRole,
  validateFoodLink,
  validateProtectionPlacement,
} from '../physics/g4Ecosystem.js';

const MODEL_URL = '/models/g4-eco-pond-world.glb';

const INSPECT_DESCRIPTIONS = {
  Water: '연못의 물 — 살아 있지 않지만 개구리·달팽이·물풀이 살아가는 공간과 수분을 제공해요.',
  Stone: '물가 돌 — 살아 있지 않지만 개구리와 달팽이가 쉬거나 숨는 서식 환경을 이루어요.',
  Grass: '물가 풀·갈대 — 햇빛과 물로 스스로 자라며 곤충과 달팽이의 먹이가 되는 생물이에요.',
  Reed: '갈대 — 햇빛을 받아 스스로 양분을 만들어요.',
  Frog: '참개구리 — 숨을 쉬고 뛰며 메뚜기와 나방을 잡아먹고 살아가는 생물이에요.',
  Snail: '연못 달팽이 — 배 쪽의 넓은 발로 기어가며 물풀과 표면에 붙은 조류를 갉아 먹어요.',
  Grasshopper: '벼메뚜기 — 뒷다리로 뛰며 물가 풀잎을 갉아 먹는 1차 소비자예요.',
  Moth: '연못 나방 — 날개를 퍼덕이며 갈대 사이를 날아다니고 개구리의 먹이가 돼요.',
  Snake: '유혈목이 — 물가를 기어 다니며 개구리를 잡아먹는 상위 소비자예요.',
  Fungus: '버섯(균류) — 썩은 통나무와 떨어진 낙엽을 분해해 흙의 양분으로 되돌려요.',
};

const PROTECTION_ZONES = {
  Bank: { pos: new THREE.Vector3(0.78, 0.108, 0.50), radius: 0.33, label: '짓밟힌 물가' },
  Drain: { pos: new THREE.Vector3(0.474, 0.195, -0.835), radius: 0.36, label: '배수구 앞' },
  Gate: { pos: new THREE.Vector3(1.29, 0.186, 0.62), radius: 0.29, label: '산책길 입구' },
};

const PROTECTION_HOMES = {
  Deck: new THREE.Vector3(-1.08, 0.192, 0.88),
  Bin: new THREE.Vector3(-0.48, 0.17, 0.92),
  Sign: new THREE.Vector3(0.14, 0.187, 0.92),
};

function terrainHeight(x, z) {
  const nx = x / 1.8;
  const nz = z / 1.25;
  const dist = Math.hypot((nx + 0.14) / 0.74, (nz - 0.04) / 0.62);
  let y;
  if (dist < 0.72) {
    y = -0.22 * (1 - (dist / 0.72) ** 2.2) - 0.03;
  } else {
    const bank = Math.min(1, (dist - 0.72) / 0.55);
    y = -0.03 + 0.23 * (bank ** 0.85);
  }
  y += 0.016 * Math.sin(x * 3.1 + z * 2.4) * Math.min(1, Math.max(0, dist - 0.55));
  return y;
}

export async function mountG4Ecosystem3D(canvas, quest, options = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcde7f7);
  scene.fog = new THREE.Fog(0xcde7f7, 7.5, 16.0);

  const bounds = new THREE.Box3(new THREE.Vector3(-1.48, -0.15, -1.05), new THREE.Vector3(1.48, 0.72, 1.05));
  const cameraRig = createLabCameraRig(canvas, bounds, {
    direction: new THREE.Vector3(0.32, 2.35, 3.15),
    fov: 38,
    padding: 0.94,
    minZoom: 0.066,
    maxZoom: 2.2,
    maxPolar: 1.48,
    minPolar: 0.24,
    minAzimuth: -Math.PI,
    maxAzimuth: Math.PI,
  });
  const { camera } = cameraRig;
  camera.near=.018;camera.updateProjectionMatrix();
  const outside = canvas.closest('[data-field-site]') ? await import('./fieldLandscape.js') : null;
  const leaveField = await outside?.fieldSurroundings(canvas,scene,null,null,terrainHeight);

  // Natural outdoor pond lighting
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x567048, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff5dc, 1.85);
  sun.position.set(2.8, 4.6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 14;
  sun.shadow.camera.left = -2.4;
  sun.shadow.camera.right = 2.4;
  sun.shadow.camera.top = 2.0;
  sun.shadow.camera.bottom = -2.0;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
  const world = gltf.scene;
  world.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = !['WaterSurface','PondTerrain'].includes(obj.name);
      obj.receiveShadow = true;
      obj.material = obj.material.clone();
    }
  });
  scene.add(world);

  const node = (name) => world.getObjectByName(name);
  const waterMesh = node('WaterSurface');

  const frog = node('Frog');
  const snail = node('Snail');
  const hopper = node('Grasshopper');
  const moth = node('Moth');
  const mothWingL = node('MothWingL');
  const mothWingR = node('MothWingR');
  const snake = node('Snake');
  const fungus = node('Fungus');
  const reed = node('Reed');
  const reedBack = node('ReedBack');
  const bankReeds = node('BankReeds');
  const grass = node('Grass');
  const grass2 = node('Grass2');
  const fallenLog = node('FallenLog');
  const stone = node('Stone');
  if(outside)node('PondTerrain').visible=false;
  const frogPose=dress(frog,'pondFrog',-Math.PI/2,0);
  const snailPose=dress(snail,'ramshorn',-Math.PI/2,0);
  const hopperPose=dress(hopper,'hopper',-Math.PI/2,0);
  // Bend the existing textured snake along the spine, from neck to tail.
  const spine=[];
  snake?.traverse(obj=>{
    if(obj.isMesh)spine.push([obj.geometry.attributes.position,obj.geometry.attributes.position.array.slice()]);
  });
  const lilies = [node('WaterLily0'), node('WaterLily1'), node('WaterLily2')].filter(Boolean);
  const culvert = node('Culvert');
  let litter = node('Litter');
  if(litter && quest==='pond-protection'){
    const pieces=await Promise.all(['pet-bottle','marine-can','snack-wrapper'].map(id=>exhibitMesh(null,id)));
    // Keep the whole fallback if any one request failed. The scene owns maps.
    if(pieces.every(Boolean)){
      const group=new THREE.Group();
      group.name=litter.name;
      group.position.copy(litter.position);
      litter.parent.add(group);
      litter.removeFromParent();
      freeMeshes(litter);
      litter=group;
      const [bottle,can,bag]=pieces;
      bottle.rotation.z=1.44; bottle.position.set(-.08,.015,.04);
      can.rotation.z=1.64; can.position.set(.05,.018,.08);
      bag.rotation.y=-.48; bag.position.set(.01,.013,-.03);
      for(const piece of pieces){piece.scale.setScalar(.5);group.add(piece);}
    } else pieces.forEach(piece=>{if(piece)freeMeshes(piece);});
  }
  const deck = node('Deck');
  const bin = node('Bin');
  const sign = node('Sign');

  // Show conservation props only in pond-protection
  const isProtection = quest === 'pond-protection';
  const isRoles = quest === 'pond-roles', isFood=quest==='pond-food-web', isElements=quest==='pond-components';
  const readout=canvas.parentElement.querySelector('[data-instrument]');
  const plants=[grass,grass2,bankReeds,reed,reedBack];
  grass.position.set(.883,0,.012);
  grass2.position.set(1.21,0,.467);
  if(isProtection)bankReeds.position.set(.672,0,.259);
  for(const plant of plants)plant.position.y=terrainHeight(plant.position.x,plant.position.z)-.012;
  stone.position.set(-1.12,.003,.371);
  if(isFood||isProtection)bankReeds.scale.set(.81,.75,.77);
  if(isFood)bankReeds.position.set(.49,terrainHeight(.49,.601)-.015,.601);
  const habitat = pondHabitat(world,quest,terrainHeight);
  const { bundle, float }=habitat;
  const leafHome=bundle?.position.clone();
  if (culvert) culvert.visible = isProtection;
  if (litter) litter.visible = isProtection;
  for (const [id, mesh] of [['Deck', deck], ['Bin', bin], ['Sign', sign]]) {
    if (!mesh) continue;
    mesh.visible = isProtection;
    if (isProtection) mesh.position.copy(PROTECTION_HOMES[id]);
  }

  // Highlight selection ring
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(.131, .139, 64),
    new THREE.MeshBasicMaterial({ color: 0xffcc22, side: THREE.DoubleSide, transparent: true, opacity: 0.86, depthTest: false }),
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.renderOrder = 5;
  ringMesh.visible = false;
  scene.add(ringMesh);

  // Zone rings for pond-protection
  const zoneRings = {};
  if (isProtection) {
    for (const [zid, info] of Object.entries(PROTECTION_ZONES)) {
      const zr = new THREE.Mesh(
        new THREE.RingGeometry(0.20, 0.25, 28),
        new THREE.MeshBasicMaterial({ color: 0xef6c4d, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthTest: false }),
      );
      zr.name=zid;
      zr.rotation.x = -Math.PI / 2;
      zr.renderOrder = 4;
      zr.position.set(info.pos.x, info.pos.y + 0.03, info.pos.z);
      scene.add(zr);
      zoneRings[zid] = zr;
    }
  }

  const bubbleGroup = new THREE.Group();
  const bubbles = [];
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), bubbleMat);
    b.position.set(-0.95 + (i % 4) * 0.14, 0.02 + (i % 3) * 0.08, -0.52 + Math.floor(i / 4) * 0.12);
    bubbleGroup.add(b);
    bubbles.push({ mesh: b, phase: i * 0.6 });
  }
  scene.add(bubbleGroup);

  // Food-web 3D arrows group
  const arrowGroup = new THREE.Group();
  scene.add(arrowGroup);
  const arrowMap = new Map();
  const preview=isFood?pondArrow(arrowGroup,'Link preview',0x56fbe8):null;
  if(preview)preview.visible=false;

  // Pickable registry
  const pickables = [];
  const registerPickable = (rootObj, partId) => {
    if (!rootObj) return;
    rootObj.traverse((m) => {
      if (m.isMesh) {
        m.userData.ecoPart = partId;
        pickables.push(m);
      }
    });
  };
  if (isProtection) {
    registerPickable(deck, 'Deck');
    registerPickable(bin, 'Bin');
    registerPickable(sign, 'Sign');
    registerPickable(culvert, 'Drain');
    registerPickable(bankReeds, 'Bank');
    for(const [name,ring] of Object.entries(zoneRings))registerPickable(ring,name);
  } else {
    if(bundle)registerPickable(bundle,'Leaves');
    if(float){registerPickable(float,'Float');registerPickable(habitat.staff,'Float');}
    registerPickable(frog, 'Frog');
    registerPickable(snail, 'Snail');
    registerPickable(hopper, 'Grasshopper');
    registerPickable(moth, 'Moth');
    registerPickable(snake, 'Snake');
    registerPickable(fungus, 'Fungus');
    registerPickable(fallenLog, 'Fungus');
    registerPickable(reed, 'Reed');
    registerPickable(reedBack, 'Reed');
    registerPickable(bankReeds,'Reed');
    registerPickable(grass, 'Grass');
    registerPickable(grass2, 'Grass');
    registerPickable(stone, 'Stone');
    registerPickable(waterMesh, 'Water');
  }

  // Runtime state
  let eco = initialEcoState(quest);
  let saved = ecoRecord(quest, options.initialValue);
  let selectedId = null;
  let linkFromId = null;
  let heldProp = null;
  let animTime = 0;
  let lastFrame = performance.now();
  let rafId = 0;
  let disposed = false;
  let paused=false,rate=1,reduction=80,control=null,baseline=null;
  let viewId=null,viewIndex=-1,needFrame=true,phase=0;
  const views = isElements?['Frog','Stone','Grass','Water','Float']:isRoles?['Snail','Fungus','Reed','Leaves']:
    isFood?['Grasshopper','Frog','Snake','Moth','Grass']:['Bank','Drain','Gate'];
  const foodIds=['Grass','Grasshopper','Moth','Frog','Snake'];
  const offsets={Frog:.054,Snail:.052,Grasshopper:.05,Moth:.02,Snake:.038,Fungus:.047,Stone:.057,Grass:.091,
    Reed:.234,Leaves:.032,Deck:.115,Bin:.156,Sign:.24,Bank:.125,Drain:.114,Gate:.153,Water:0,Float:0};
  const startEnv=computeEnvironment(initialEcoState(quest));

  const anchors = {
    Water: waterMesh,
    Stone: stone,
    Grass: grass,
    Reed: reed,
    Frog: frog,
    Snail: snail,
    Grasshopper: hopper,
    Moth: moth,
    Snake: snake,
    Fungus: fungus,
    Deck: deck,
    Bin: bin,
    Sign: sign, Leaves:bundle, Float:float, ...zoneRings,
  };
  const anchorNode = id => anchors[id];

  function freeMeshes(root) {
    const resources = new Set();
    root.traverse(node => {
      if(node.isInstancedMesh)resources.add(node);
      if(node.geometry)resources.add(node.geometry);
      if(node.material?.map)resources.add(node.material.map);
      if(node.material)resources.add(node.material);
    });
    for(const resource of resources)resource.dispose();
  }

  function syncArrows() {
    if (quest !== 'pond-food-web') return;
    for (const [k, obj] of arrowMap) {
      if (!saved.entries[k]) {
        arrowGroup.remove(obj);
        freeMeshes(obj);
        arrowMap.delete(k);
      }
    }
    for (const link of ecoLessons['pond-food-web'].links) {
      if (saved.entries[link.id] && !arrowMap.has(link.id)) {
        const a = anchorNode(link.from);
        const b = anchorNode(link.to);
        if (a && b) {
          const arr = pondArrow(arrowGroup,link.id,link.from==='Moth'?0x68e8ff:0xffba42);
          arrowMap.set(link.id, arr);
        }
      }
    }
  }

  let lastReading;
  function fungusHint(){
    return '분해자로 예상했어요. '+(!eco.detritusAdded?'마른 잎을 통나무로 옮겨요.':
      paused?'낙엽을 놓았어요. 시간을 이어가거나 0.5초씩 진행해요.':'이미 놓은 낙엽이 줄어드는지 살펴요.');
  }
  const pc=x=>Math.round(100*x);
  const whole=x=>Math.round(10*x)/10;
  function emitSnapshot(hintText, refreshControls=true) {
    needFrame=true;
    const env=computeEnvironment(eco);
    let summary,detail;
    if(isElements){
      summary='수위 '+pc(eco.waterLevel)+'% · 양분 만들기 '+pc(env.photoRate)+'% · 개구리 활동 '+env.frogActivity+'%';
      detail='햇빛 '+pc(eco.sunlight)+'% · 수온 '+env.temp.toFixed(1)+' °C';
    }else if(isRoles){
      summary='낙엽 '+pc(eco.detritus)+' g · 흙 양분 '+pc(eco.soilNutrients)+'%';
      detail='양분 만들기 '+pc(env.photoRate)+'% · 양분 '+pc(eco.nutrientsStart)+' → '+pc(eco.soilNutrients)+'% · 분해된 낙엽 '+pc(eco.decomposed)+' g';
    }else if(isFood){
      const both=id=>(control?whole(control[id])+'→':'')+whole(eco[id]);
      summary=(control?'비교군 → 감소군 · ':'개체 수 지수 · ')+'나방 '+both('moth')+' · 개구리 '+both('frog');
      detail=(control?'메뚜기 '+eco.reduction+'% 감소 후 '+eco.perturbationDays.toFixed(1)+'일 · ':'')+
        '개체 수 지수 · 풀 '+both('grass')+' · 메뚜기 '+both('grasshopper')+' · 뱀 '+both('snake');
    }else{
      summary='물 맑기 '+startEnv.clarity+'→'+env.clarity+'% · 개구리 활동 '+env.frogActivity+'%';
      detail='세 시설 유지 '+eco.recoveryWeeks.toFixed(1)+'주 · 건강도 '+startEnv.health+'→'+env.health+'%';
    }
    const compact=(paused?'Ⅱ ':'')+(viewId?subjectName[viewId]+' · ':'')+summary;
    if(readout&&readout.textContent!==compact)readout.textContent=compact;
    const reading='모형 추정 · '+detail;
    if(reading!==lastReading){lastReading=reading;options.onLiveReading?.(reading);}
    if(refreshControls)options.onEcoState?.({
      selectedId,linkFromId,paused,rate,reduction,hasControl:!!control,
      sunlight:pc(eco.sunlight),waterLevel:pc(eco.waterLevel),pending:eco.fungusPending,
      detritusAdded:eco.detritusAdded,perturbed:eco.perturbed,placed:{...eco.placed},
    });
    if(hintText)options.onHint?.(hintText);
  }
  const subjectName={
    Water:'물',Grass:'풀',Frog:'참개구리',Stone:'돌',Reed:'갈대',Fungus:'균류',Snail:'달팽이',
    Moth:'나방',Grasshopper:'벼메뚜기',Snake:'유혈목이',Bank:'물가',Gate:'입구',Drain:'배수구',
    Float:'수위표',Leaves:'마른 잎',Deck:'데크',Bin:'분리수거함',Sign:'안내판',
  };
  const propIds=['Deck','Bin','Sign'];
  function emitChange() {
    if(disposed)return;
    const yaw={};
    for(const id of propIds)if(eco.placed[id])yaw[id]=heldProp?.id===id?heldProp.yaw:anchors[id].rotation.y;
    const current={...eco,placed:{...eco.placed},inspected:{...eco.inspected}};
    if(pointerMode==='gauge')current.waterLevel=originalLevel;
    options.onChange?.({...saved,pond:{current,yaw,paused,rate,reduction,control,baseline,animTime,phase,selectedId,linkFromId}});
  }
  function updateEntries(add,remove=[],message){
    const entries={...saved.entries,...add};
    for(const id of remove)delete entries[id];
    saved=ecoRecord(quest,{ecoVersion:saved.ecoVersion,entries});
    syncArrows();
    emitSnapshot(message);
    emitChange();
  }
  function markEntry(id,value,message){
    if(saved.entries[id]===value&&isFood)message='이미 연결한 관계예요. '+value;
    updateEntries({[id]:value},[],message);
  }
  function readState(raw){
    if(raw?.quest!==quest)return null;
    const out=initialEcoState(quest);
    for(const [key,initial] of Object.entries(out)){
      const val=raw[key];
      if(typeof initial==='boolean'&&typeof val==='boolean')out[key]=val;
      if((typeof initial==='number'||initial===null)&&Number.isFinite(val))out[key]=THREE.MathUtils.clamp(val,0,1e6);
    }
    out.waterLevel=THREE.MathUtils.clamp(out.waterLevel,.2,1);
    out.sunlight=THREE.MathUtils.clamp(out.sunlight,.1,1);
    out.detritus=Math.min(1,out.detritus);
    for(const id of Object.keys(anchors))if(raw.inspected?.[id]===true)out.inspected[id]=true;
    return out;
  }
  function resumeHint(){
    if(saved.ready)return '모든 관찰을 기록했어요. 시점은 바꾸고 관찰은 이어갈 수 있어요.';
    const time=paused?'시간을 이어가거나 0.5초씩 진행해요.':'계속 관찰해요.';
    if(isRoles&&eco.fungusPending)return fungusHint();
    if(isRoles&&eco.detritusAdded&&!saved.entries.Fungus){
      return !eco.decompositionObserved?'낙엽을 놓았어요. '+time:
        '낙엽이 분해됐어요. 균류를 관찰하고 양분을 얻는 방법을 골라요.';
    }
    if(isFood){
      if(control&&!saved.entries.Perturb){
        return '비교 실험 '+eco.perturbationDays.toFixed(1)+' / 3.2일 · '+time;
      }
      if(linkFromId)return subjectName[linkFromId]+' 선택 중 · 이 먹이를 먹는 생물을 골라요.';
      const left=ecoLessons[quest].links.filter(k=>!saved.entries[k.id]).length;
      if(!left)return '화살표를 다 이었어요. 메뚜기 감소율을 정하고 두 연못을 비교해요.';
      if(control||left<4)return '남은 먹이 관계 '+left+'개를 연결해요.';
    }
    if(isProtection){
      const placed=Object.values(eco.placed).filter(Boolean).length;
      if(placed===3)return '세 시설 유지 '+eco.recoveryWeeks.toFixed(1)+' / 2.2주 · '+time;
      if(placed)return '시설 '+placed+'개를 설치했어요. 남은 구역을 살펴요.';
    }
    if(isRoles||isElements){
      const left=ecoLessons[quest].items.filter(it=>!saved.entries[it.id]);
      if(!left.length)return '분류를 마쳤어요. 햇빛이나 수위를 처음 85%에서 10%p 이상 바꿔요.';
      if(left.length<ecoLessons[quest].items.length||saved.entries.AbioticEffect)
        return '남은 대상 · '+left.map(i=>i.label).join(', ')+'. 가까이 보고 분류해요.';
    }
    return ecoLessons[quest].guide;
  }
  function restoreFromSaved(initialVal,notifyChange=false){
    cancelPointer();
    const valid=initialVal?.ecoVersion===saved.ecoVersion;
    const data=valid?initialVal.pond??{}:{};
    saved=ecoRecord(quest,initialVal);
    eco=readState(data.current)||initialEcoState(quest);
    baseline=readState(data.baseline);
    control=readState(data.control);
    paused=!!data.paused;rate=[.5,1,2].includes(data.rate)?data.rate:1;
    reduction=Number.isFinite(data.reduction)?THREE.MathUtils.clamp(data.reduction,10,95):80;
    animTime=Number.isFinite(data.animTime)?data.animTime:0;
    phase=Number.isFinite(data.phase)?data.phase:0;
    selectedId=anchors[data.selectedId]?data.selectedId:null;
    linkFromId=isFood&&foodIds.includes(data.linkFromId)?data.linkFromId:null;
    viewId=null;viewIndex=-1;
    cameraRig.reset();
    habitat.reset();clockDebt=saveTimer=0;lastFrame=performance.now();
    if(bundle){bundle.position.copy(leafHome);bundle.rotation.y=0;}
    ringMesh.visible=false;
    if(isProtection){
      for(const m of ecoLessons[quest].measures){
        const installed=!!saved.entries[m.id],mesh=anchors[m.id];
        eco.placed[m.id]=installed;
        mesh.position.copy(installed?PROTECTION_ZONES[m.zone].pos:PROTECTION_HOMES[m.id]);
        mesh.rotation.y=installed&&Number.isFinite(data.yaw?.[m.id])?data.yaw[m.id]:0;
      }
      if(saved.entries.Recovery&&!data.current)for(let i=0;i<240;i++)eco=stepEcosystem(eco,1/60);
    }
    if(isRoles&&saved.entries.Fungus&&!data.current){
      eco=addLeaves(eco);for(let i=0;i<90;i++)eco=stepEcosystem(eco,1/60);
    }
    syncArrows();
    emitSnapshot(resumeHint());
    if(notifyChange)emitChange();
  }

  // Picking, carrying and free camera movement share one pointer transaction.
  const raycaster=new THREE.Raycaster(),dragPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-.16);
  const hitPt=new THREE.Vector3(),linkCursor=new THREE.Vector3(),pad=new THREE.Vector3();
  const clamp=THREE.MathUtils.clamp;
  let pointerMode=null,pointerId=null,aux=null,downHit=null,originalLevel=0,dragMoved=false,lastCursor='';
  let px=0,py=0,downX=0,downY=0;
  const validProp=id=>isProtection&&propIds.includes(id)||isRoles&&id==='Leaves';
  function setCursor(mode){
    if(lastCursor===mode)return;
    applyHandCursor(canvas,mode);
    options.onHandMode?.(mode);
    lastCursor=mode;
  }
  function setRay(e){
    const r=canvas.getBoundingClientRect();
    raycaster.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera);
  }
  function anchor(id,out=new THREE.Vector3()){
    out.copy(anchors[id].position);
    out.y+=offsets[id]??0;
    if(id==='Water')out.set(-.326,waterMesh.position.y,.005);
    return out;
  }
  function food(id){
    if(id==='Reed')return 'Grass';
    return foodIds.includes(id)?id:null;
  }
  function pickPart(e){
    setRay(e);
    const rect=canvas.getBoundingClientRect();
    const hits=raycaster.intersectObjects(pickables,false);
    let water=null,zone=null;
    for(const h of hits){
      const id=h.object.userData.ecoPart;
      if(!h.object.visible||!h.object.material.visible||!anchors[id]?.visible)continue;
      if(id==='Water'){
        if(terrainHeight(h.point.x,h.point.z)<waterMesh.position.y+.004)water=h;
        continue;
      }
      if(zoneRings[id]){zone=id;continue;}
      if(isFood&&!food(id))continue;
      return id;
    }
    const candidates=isFood?foodIds:isProtection?propIds:isRoles?['Leaves','Fungus','Snail','Reed']:['Frog','Float','Stone','Grass'];
    let d=e.pointerType==='touch'?19:10,best=null;
    for(const id of candidates){
      if(!anchors[id]?.visible)continue;
      const v=anchor(id,pad).project(camera);
      const gap=Math.hypot(e.clientX-rect.left-(v.x+1)*rect.width/2,e.clientY-rect.top-(1-v.y)*rect.height/2);
      if(Math.abs(v.z)<1&&gap<d){best=id;d=gap;}
    }
    return best||zone||(water?'Water':null);
  }
  function clearGesture(){
    const first=pointerId,second=aux?.id;
    heldProp=null;pointerId=null;pointerMode=null;aux=null;downHit=null;
    if(preview)preview.visible=false;
    canvas.removeAttribute('data-apparatus-held');canvas.removeAttribute('data-apparatus-twist');
    for(const id of [first,second])if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    setCursor('idle');needFrame=true;
  }
  function cancelPointer(e){
    if(pointerId===null||e?.pointerId!=null&&e.pointerId!==pointerId&&e.pointerId!==aux?.id)return;
    if(heldProp){
      heldProp.mesh.position.copy(heldProp.start);
      heldProp.mesh.rotation.y=heldProp.yaw;
    }
    if(pointerMode==='gauge')eco.waterLevel=originalLevel;
    clearGesture();
    emitSnapshot('조작을 취소했어요. 원래 상태와 기록을 유지해요.');
  }
  function connect(from,to){
    linkFromId=null;
    const res=validateFoodLink(from,to);
    if(!res.ok){emitSnapshot(res.message);emitChange();return;}
    markEntry(res.id,res.value,'먹이에서 먹는 생물로 연결했어요. '+res.value);
  }
  function handleSelectPart(part){
    if(!part)return;
    const id=isElements&&part==='Reed'?'Grass':isFood?food(part):part;
    if(!id)return;
    eco.inspected[id]=true;
    selectedId=id;
    let hint=INSPECT_DESCRIPTIONS[id];
    if(isFood){
      if(linkFromId===id){
        linkFromId=null;
        hint='연결을 취소했어요. 다른 먹이를 골라요.';
      }else if(linkFromId){connect(linkFromId,id);return;}
      else{
        linkFromId=id;hint+=' 다음에 이 먹이를 먹는 동물을 골라요.';
      }
    }else if(isProtection){
      hint=({Bank:'물가가 밟혀 풀이 줄었어요. 땅을 밟지 않고 관찰할 방법이 필요해요.',
        Drain:'빗물이 버려진 쓰레기를 연못으로 밀어 넣어요. 쓰레기를 모아 수거할 곳을 찾아요.',
        Gate:'산책로 입구예요. 물가를 돌아가도록 알릴 방법을 찾아요.'})[id];
    }else if(id==='Leaves')hint='잎을 잡고 통나무의 버섯 위로 옮긴 뒤 놓아요.';
    emitSnapshot(hint||ecoLessons[quest].guide);
    emitChange();
  }
  function onPointerDown(e){
    if(pointerId!==null){
      if(heldProp&&!aux&&e.pointerType==='touch'&&e.pointerId!==pointerId){
        canvas.setPointerCapture(e.pointerId);
        aux={id:e.pointerId,x:e.clientX,y:e.clientY};
      }
      return;
    }
    if(e.button!==0&&e.button!==2)return;
    pointerId=e.pointerId;
    canvas.setPointerCapture(pointerId);
    downX=px=e.clientX;downY=py=e.clientY;
    dragMoved=false;needFrame=true;
    downHit=pickPart(e);
    if(e.button===2||e.shiftKey){pointerMode='pan';setCursor('pan');return;}
    if(validProp(downHit)){
      const mesh=anchors[downHit];
      const start=mesh.position.clone(),offset=new THREE.Vector3();
      const contact=raycaster.intersectObjects(pickables,false).find(h=>h.object.userData.ecoPart===downHit&&h.object.visible&&h.object.material.visible);
      dragPlane.constant=-(contact?.point.y??anchor(downHit).y);
      if(raycaster.ray.intersectPlane(dragPlane,hitPt))offset.copy(start).sub(hitPt);
      heldProp={id:downHit,mesh,start,offset,yaw:mesh.rotation.y,height:start.y};
      pointerMode='drag';viewId=null;
      canvas.setAttribute('data-apparatus-held','');
      canvas.setAttribute('data-apparatus-twist','');
    }else if(downHit==='Float'){
      originalLevel=eco.waterLevel;pointerMode='gauge';
    }else if(isFood&&food(downHit)){
      pointerMode='link';
      dragPlane.constant=-.175;
    }else pointerMode='orbit';
    setCursor(pointerMode==='orbit'?'orbit':'grab');
  }
  function adjust(dx,dy){
    if(!heldProp)return;
    const p=heldProp.mesh;
    const {offset}=heldProp;
    p.position.sub(offset);
    offset.applyAxisAngle(new THREE.Vector3(0,1,0),dx*.018);
    p.position.add(offset);
    p.rotation.y+=dx*.018;
    heldProp.height=clamp(heldProp.height-dy*.004,.015,.84);
    p.position.y=Math.max(heldProp.height,terrainHeight(p.position.x,p.position.z)+.01);
    needFrame=dragMoved=true;
  }
  function onPointerMove(e){
    if(pointerId===null){setCursor(pickPart(e)?'ready':'idle');return;}
    if(e.pointerId===aux?.id){
      adjust(e.clientX-aux.x,e.clientY-aux.y);aux.x=e.clientX;aux.y=e.clientY;return;
    }
    if(e.pointerId!==pointerId)return;
    const dx=e.clientX-px,dy=e.clientY-py;
    px=e.clientX;py=e.clientY;
    if(Math.hypot(px-downX,py-downY)>4)dragMoved=true;
    if(!dragMoved)return;
    needFrame=true;
    if(pointerMode==='drag'){
      setRay(e);
      if(raycaster.ray.intersectPlane(dragPlane,hitPt)){
        const {mesh,offset,height}=heldProp;
        const x=clamp(hitPt.x+offset.x,-1.62,1.62),z=clamp(hitPt.z+offset.z,-1.12,1.15);
        mesh.position.set(x,Math.max(height,terrainHeight(x,z)+.025),z);
      }
    }else if(pointerMode==='link'){
      setRay(e);
      if(raycaster.ray.intersectPlane(dragPlane,linkCursor))preview.visible=true;
    }else if(pointerMode==='gauge'){
      const dy=(downY-py)/Math.max(65,canvas.clientHeight*.31);
      eco.waterLevel=clamp(Math.round((originalLevel+dy)*20)/20,.2,1);
      emitSnapshot();
    }else if(pointerMode==='pan'){
      viewId=null;cameraRig.panBy(dx,dy);
    }else cameraRig.orbitBy(dx,dy);
  }
  function place(id,zone,previous){
    const def=ecoLessons[quest].measures.find(m=>m.id===id);
    const mesh=anchors[id];
    if(!def||!mesh)return;
    const res=validateProtectionPlacement(id,zone);
    if(res.ok){
      mesh.position.copy(PROTECTION_ZONES[zone].pos);
      eco.placed[id]=true;
      markEntry(id,res.value,def.label+' 설치 · '+(id==='Bin'?'꾸준한 수거로 물가에 버려지는 쓰레기가 줄어요.':
        id==='Deck'?'데크를 따라 다니면 풀이 덜 밟혀요.':'길을 지키면 식물이 자랄 수 있어요.'));
      return;
    }
    if(zone){
      if(previous){mesh.position.copy(previous.start);mesh.rotation.y=previous.yaw;}
      emitSnapshot(res.message);return;
    }
    mesh.position.copy(PROTECTION_HOMES[id]);mesh.rotation.y=0;
    const had=eco.placed[id];
    eco.placed[id]=false;
    if(had){
      eco.recoveryWeeks=0;
      updateEntries({},[id,'Recovery'],def.label+'을 회수했어요. 다른 시설은 그대로예요.');
    }else emitSnapshot('표시가 있는 곳으로 시설을 옮겨요. 다른 위치에도 다시 시도할 수 있어요.');
  }
  function drop(grip){
    const {id,mesh}=grip,p=mesh.position;
    if(p.y>.69){
      mesh.position.copy(grip.start);mesh.rotation.y=grip.yaw;
      emitSnapshot('너무 높아요. 조금 내려서 놓아요.');return;
    }
    if(id==='Leaves'){
      const log=fallenLog.position;
      const onLog=Math.abs(p.x-log.x)<.358&&Math.abs(p.z-log.z)<.221;
      p.copy(leafHome);mesh.rotation.y=0;
      if(onLog)action('addDetritus');
      else emitSnapshot('통나무에 닿지 않았어요. 마른 잎을 다시 집어 옮겨요.');
      return;
    }
    let zone,closest=Infinity;
    for(const [key,{pos,radius}] of Object.entries(PROTECTION_ZONES)){
      const d=Math.hypot(p.x-pos.x,p.z-pos.z);
      if(d<radius&&d<closest){zone=key;closest=d;}
    }
    place(id,zone,grip);
  }
  function onPointerUp(e){
    if(e.pointerId===aux?.id){aux=null;return;}
    if(e.pointerId!==pointerId)return;
    const origin=downHit,mode=pointerMode,grip=heldProp;
    const target=mode==='link'&&dragMoved?food(pickPart(e)):null;
    clearGesture();
    if(mode==='drag'&&dragMoved)drop(grip);
    else if(mode==='gauge'&&dragMoved){
      const next=pc(eco.waterLevel);
      eco.waterLevel=originalLevel;
      action('waterLevel',next);
    }
    else if(mode==='link'&&dragMoved){
      if(target&&food(origin)!==target){selectedId=target;connect(food(origin),target);}
      else emitSnapshot('다른 생물 위에서 놓으면 먹이 관계를 확인해요.');
    }else if(!dragMoved&&mode!=='pan')handleSelectPart(origin);
  }
  function onKey(e){
    if(e.key==='Escape'){
      if(pointerId!==null)cancelPointer();
      else if(linkFromId){linkFromId=null;emitSnapshot('선택 취소');emitChange();}
    }else if(heldProp&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['KeyQ','KeyE'].includes(e.code)){
      adjust(0,e.code==='KeyQ'?12:-12);e.preventDefault();
    }
  }
  function onWheel(e){
    e.preventDefault();
    if(heldProp)adjust(e.shiftKey?0:e.deltaY/9,e.shiftKey?e.deltaY/5.714:0);
    else if(!pointerMode){cameraRig.zoomBy(e.deltaY);needFrame=true;}
  }
  window.addEventListener('keydown',onKey);
  window.addEventListener('blur',cancelPointer);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  const preventMenu = e => e.preventDefault();
  canvas.addEventListener('contextmenu', preventMenu);

  let lastW = 0;
  let lastH = 0;
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    if (lastW !== w || lastH !== h) {
      lastW = w;
      lastH = h;
      renderer.setSize(w, h, false);
      cameraRig.resize();camera.near=.018;camera.updateProjectionMatrix();
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  // Expose live animation & ecological updates
  const {sin,cos}=Math;
  const from=new THREE.Vector3(),to=from.clone();
  const heights=new Float32Array(19);
  function updateVisuals(dt) {
    animTime+=dt;
    habitat.update(animTime,dt,eco);
    const env = computeEnvironment(eco);

    // 1. Lighting & Sky respond to sunlight
    const sunMix = 0.25 + 0.75 * eco.sunlight;
    sun.intensity = 0.35 + 1.65 * eco.sunlight;
    hemi.intensity = 0.35 + 0.65 * eco.sunlight;
    scene.background.setRGB(0.42 + 0.38 * sunMix, 0.56 + 0.35 * sunMix, 0.68 + 0.29 * sunMix);
    scene.fog.color.copy(scene.background);

    // 2. Water level, color (clarity/pollution), and gentle surface ripples
    const waterY = -0.11 + 0.11 * eco.waterLevel;
    waterMesh.position.y=waterY;
    const poll=env.pollution;
    waterMesh.material.color.setRGB(.074+.24*poll,.376-.162*poll,.34-.277*poll);
    waterMesh.material.opacity=.566+.24*poll;
    // 3. Water lilies bob on water surface
    lilies.forEach((lily, idx) => {
      lily.position.y = waterY + 0.003 + 0.004 * Math.sin(animTime * 1.9 + idx * 1.4);
      lily.rotation.y = 0.2 * Math.sin(animTime * 0.5 + idx);
    });

    // 4. Reeds & Grass sway + growth/trampling scale
    const plantScale = 0.55 + 0.50 * (eco.reed / 85);
    if (reed) {
      reed.scale.y = plantScale;
      reed.rotation.z = 0.04 * Math.sin(animTime * 1.7);
    }
    if (reedBack) {
      reedBack.scale.y = plantScale * 1.05;
      reedBack.rotation.z = 0.035 * Math.sin(animTime * 1.5 + 1.1);
    }
    if (bankReeds) {
      const bankH = isProtection ? (0.28 + 0.80 * (1 - eco.trampling)) : plantScale * 0.95;
      bankReeds.scale.y = bankH;
      bankReeds.rotation.z = 0.03 * Math.sin(animTime * 1.8 + 0.6);
    }
    if (grass) grass.scale.y = 0.5 + 0.55 * (eco.grass / 85);
    if (grass2) grass2.scale.y = 0.5 + 0.55 * (eco.grass / 85);

    // Changing the water level influences rest time, not the position mid-hop.
    if(frog){
      const length=.228,rest=1.4+(1-env.frogActivity/100)*3.5;
      let remaining=dt;
      while(remaining>1e-8){
        const boundary=Math.floor(phase)+(phase%1<.1999999?.2:1);
        const speed=phase%1<.1999999?.2/length:.8/rest;
        const slice=Math.min(remaining,(boundary-phase)/speed);
        remaining-=slice;
        phase=(slice*speed>=boundary-phase-1e-8?boundary:phase+slice*speed)%2;
      }
      const outbound=phase<1,u=phase%1;
      const a=lilies[outbound?1:2].position,b=lilies[outbound?2:1].position;
      const l=leap(u*length/.2,length,a.y+.008,b.y+.008);
      frogPose(animTime,4*l.u*(1-l.u));
      frog.position.lerpVectors(a,b,l.u);frog.position.y=l.y;
      // Turn to face the next landing during the rest on each leaf.
      frog.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)+Math.PI*THREE.MathUtils.smoothstep(u,.67,.95);
    }

    // The ramshorn grazes a submerged stone, not the water surface.
    if(snail){
      const t=.18*animTime;
      const sx=-.832+.099*sin(t),sz=.408+.036*cos(t);
      snail.position.set(sx,Math.max(terrainHeight(sx,sz),-.055)+.006,sz);
      snail.rotation.y=Math.atan2(.099*cos(t),-.036*sin(t));
      snailPose(animTime);
    }

    if(hopper){
      const hp=(animTime/2.13)%2,length=.212;
      const forward=hp<1,ux=forward?.887:1.165,uz=forward?.25:.106;
      const vx=forward?1.165:.887,vz=forward?.106:.25;
      const l=leap((hp%1)*2.13,length,terrainHeight(ux,uz)+.003,terrainHeight(vx,vz)+.003,.51);
      hopper.position.set(ux+(vx-ux)*l.u,l.y,uz+(vz-uz)*l.u);
      hopper.rotation.y=Math.atan2(vx-ux,vz-uz)+Math.PI*THREE.MathUtils.smoothstep(hp%1,.77,.98);
      hopperPose(animTime,4*l.u*(1-l.u));
    }

    // 8. Moth fluttering in 3D figure-8 above reeds
    if (moth) {
      const mt = animTime * 0.85;
      const mx = 0.25 + 0.42 * Math.sin(mt);
      const mz = -0.28 + 0.26 * Math.sin(mt * 2.0);
      const my = 0.44 + 0.07 * Math.sin(mt * 3.1);
      moth.position.set(mx, my, mz);
      moth.rotation.y = Math.atan2(0.42 * Math.cos(mt), 0.52 * Math.cos(mt * 2.0));
      const flap = 0.68 * Math.sin(animTime * 22.0);
      if (mothWingL) mothWingL.rotation.z = flap;
      if (mothWingR) mothWingR.rotation.z = -flap;
    }

    // 9. Snake slithering smoothly along back bank (flush on terrain)
    if (snake) {
      const st = animTime * 0.28;
      const nx=1.315+.106*sin(st),nz=-.283+.16*cos(st);
      const yaw=Math.atan2(.106*cos(st),-.16*sin(st))+.1*sin(animTime*3.6);
      const h=terrainHeight(nx,nz),s=sin(yaw),c=cos(yaw);
      // Sample the bank along the spine instead of letting the tail cut into hills.
      for(let j=0;j<heights.length;j++){
        const z=.257-j*.031;
        heights[j]=terrainHeight(nx+z*s,nz+z*c)-h;
      }
      for(const [pos,rest] of spine){
        for(let j=0;j<pos.count;j++){
          const u=clamp((.257-rest[3*j+2])/.031,0,17.99),i=Math.floor(u);
          pos.setX(j,rest[j*3]+.048*u/18*sin(u*.44-animTime*4));
          pos.setY(j,rest[j*3+1]+THREE.MathUtils.lerp(heights[i],heights[i+1],u-i));
        }
        pos.needsUpdate=true;
      }
      snake.position.set(nx,h+.008,nz);
      snake.rotation.y=yaw;
    }
    fungus.scale.setScalar(.88+.28*eco.fungusActivity);
    // 11. Oxygen bubbles rising from reeds proportional to photosynthesis
    bubbles.forEach(({ mesh, phase }) => {
      const rate = env.photoRate;
      mesh.visible = rate > 0.15;
      const cycle = (animTime * (0.4 + 0.9 * rate) + phase) % 1.0;
      mesh.position.y = waterY - 0.10 + cycle * 0.105;
      if(terrainHeight(mesh.position.x,mesh.position.z)>mesh.position.y)mesh.visible=false;
      mesh.scale.setScalar(0.6 + 0.6 * rate);
    });

    // 12. Litter visibility & zone rings in pond-protection
    if (isProtection) {
      if (litter) {
        litter.visible = eco.litterRunoff > 0.18;
        litter.position.set(.235,waterY+.003*Math.sin(animTime*2),-.21);
      }
      for (const m of ecoLessons['pond-protection'].measures) {
        const zr = zoneRings[m.zone];
        if (zr) zr.visible = !eco.placed[m.id];
      }
    }
    // Rings and energy paths are overview aids. Leave the specimen unobscured
    // for close observation and follow even a moving insect across the pond.
    if(viewId){
      cameraRig.setView({targetWorld:anchor(viewId,pad)});
    }
    ringMesh.visible=!viewId&&!!anchors[selectedId]&&!validProp(selectedId)&&!zoneRings[selectedId];
    if(ringMesh.visible){
      const p=anchor(selectedId,ringMesh.position);
      p.y=Math.max(waterY+.02,p.y-(offsets[selectedId]??0)+.01);
    }
    if(isFood){
      arrowGroup.visible=!viewId||pointerMode==='link';
      for(const [key,arrow] of arrowMap){
        const [source,dest]=key.split('->');
        anchor(source,from);anchor(dest,to);
        from.y+=.06;to.y+=.071;
        arrow.userData.connect(from,to,camera);
      }
      if(preview.visible)preview.userData.connect(anchor(food(downHit),from),linkCursor,camera);
    }
  }

  function observe(){
    if(pointerMode)return;
    if(isProtection&&Object.values(eco.placed).every(Boolean)&&eco.recoveryWeeks>=2.2&&!saved.entries.Recovery){
      const env=computeEnvironment(eco);
      markEntry('Recovery','건강도 '+startEnv.health+'→'+env.health+'%',
        '시설을 이용하고 정기적으로 쓰레기를 수거하는 동안 물가 환경이 나아졌어요.');
    }
    if(isFood&&control&&eco.perturbed&&eco.perturbationDays>=3.2&&!saved.entries.Perturb){
      const pair=k=>whole(control[k])+'→'+whole(eco[k]);
      markEntry('Perturb','메뚜기 '+eco.reduction+'% 감소 · 나방 '+pair('moth')+' · 개구리 '+pair('frog'),
        '같은 시간의 비교군과 나란히 읽어요. 개구리가 나방을 더 먹으면 나방과 개구리의 개체 수 지수는 어떻게 달라질까요?');
    }
    if(isRoles&&eco.decompositionObserved&&eco.fungusPending){
      eco.fungusPending=false;
      markEntry('Fungus','분해자 · 낙엽 '+pc(eco.leafStart)+'→'+pc(eco.detritus)+' g','낙엽이 줄었어요. 먼저 예상한 분해자 역할을 확인했어요.');
    }
  }

  let uiTimer=0,saveTimer=0,clockDebt=0,lastDraw=-1;
  let visible=true;
  const inView=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;lastFrame=performance.now();needFrame=true;
  },{rootMargin:'340px'});
  inView.observe(canvas);
  function advance(dt){
    // A detached control group advances in lockstep with the changed pond.
    // Keep both samples at the measurement day so the evidence stays legible.
    clockDebt+=dt;
    while(clockDebt>=1/60-1e-9){
      if(!isFood||!control||eco.perturbationDays<3.2-1e-7){
        eco=stepEcosystem(eco,1/60);
        if(control)control=stepEcosystem(control,1/60);
        if(control&&eco.perturbationDays>=3.2-1e-7)eco.perturbationDays=3.2;
      }
      clockDebt-=1/60;
    }
  }
  function animate(now){
    if(disposed)return;
    rafId=requestAnimationFrame(animate);
    if(document.hidden||!visible){lastFrame=now;return;}
    const active=pointerMode!==null;
    if(lastDraw!==-1&&!active&&!needFrame&&(paused||now-lastDraw<31))return;
    const seconds=Math.min(.12,Math.max(0,now-lastFrame)/1000);
    const elapsed=paused||pointerMode==='link'||pointerMode==='gauge'?0:seconds*rate;
    lastFrame=now;lastDraw=now;
    advance(elapsed);
    updateVisuals(elapsed);
    observe();
    uiTimer+=seconds;saveTimer+=elapsed;
    if(uiTimer>.24){uiTimer=0;emitSnapshot(undefined,false);}
    if(saveTimer>1.25&&!active){
      saveTimer=0;
      if((eco.detritusAdded&&eco.detritus>.01)||(control&&eco.perturbationDays<3.2)||
        (isProtection&&Object.values(eco.placed).some(Boolean)&&eco.recoveryWeeks<8))emitChange();
    }
    renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);needFrame=false;
  }
  function overview(){
    cancelPointer();viewId=null;viewIndex=-1;cameraRig.reset();emitSnapshot();
  }
  function focus(id){
    if(!anchors[id])return;
    viewId=id;
    getApparatusZoom(canvas)?.reset();
    const settings={
      Water:[1.91,.1,.71],Stone:[.84,-.72,1.1],Grass:[.54,.72,1.13],Reed:[1.155,.725,1.08],Frog:[.417,1.36,1.065],
      Snail:[.412,.73,.96],Grasshopper:[.522,-.29,.96],Moth:[.568,.32,.67],Snake:[1.04,-.41,.645],
      Fungus:[.537,.32,.99],Leaves:[.815,.08,.74],Float:[.888,.05,1.051],
      Bank:[1.36,.21,.86],Drain:[1.31,-.54,.95],Gate:[1.22,.35,.952],
    }[id]??[1.35,.28,.95];
    cameraRig.setView({distance:settings[0],azimuth:settings[1],polar:settings[2],targetWorld:anchor(id)});
    emitSnapshot();
  }
  function setExperiment(key,value){
    if(!Number.isFinite(value))return;
    const sun=key==='sunlight';
    const before=computeEnvironment(eco),old=pc(eco[key]);
    eco[key]=clamp(value/100,sun?.1:.2,1);
    const after=computeEnvironment(eco);
    const pair=sun?[pc(before.photoRate),pc(after.photoRate)]:[before.frogActivity,after.frogActivity];
    const label=sun?'햇빛':'수위',effect=sun?'양분 만들기':'개구리 활동';
    const hint=label+' '+old+'→'+pc(eco[key])+'% · '+effect+' '+pair[0]+'→'+pair[1]+'%';
    if(isElements&&Math.abs(pc(eco[key])-85)>=10){
      eco.abioticTested=true;
      const reference=computeEnvironment({...eco,[key]:.85});
      markEntry('AbioticEffect','처음과 비교 · '+label+' 85→'+pc(eco[key])+'% · '+effect+' '+(sun?pc(reference.photoRate):reference.frogActivity)+'→'+pair[1]+'%',hint);
    }else{emitSnapshot(hint);emitChange();}
  }
  function action(type,payload){
    if(pointerId!==null)return;
    if(type==='inspect'){handleSelectPart(payload);return;}
    if(type==='focus'){
      handleSelectPart(payload);
      // Inspectors can finish a connection from a close-up. Its result should
      // appear on the whole web, even when the second animal was off screen.
      if(isFood&&!linkFromId)overview();else focus(payload);
      return;
    }
    if(type==='pause'){
      paused=!paused;lastFrame=performance.now();
      emitSnapshot(paused?'시간을 멈췄어요. 관찰과 도구 조작을 계속할 수 있어요.':'이어서 변화를 관찰해요.');
      emitChange();return;
    }
    if(type==='rate'&&[.5,1,2].includes(payload)){
      rate=payload;emitSnapshot();emitChange();return;
    }
    if(type==='step'&&paused){
      advance(.5);updateVisuals(.5);observe();emitSnapshot(resumeHint());emitChange();return;
    }
    if(type==='sunlight'||type==='waterLevel'){setExperiment(type,payload);return;}
    if(type==='classifyComponent'||type==='classifyRole'){
      const validate=isElements?classifyComponent:classifyRole;
      const res=validate(eco,selectedId,payload);
      if(isRoles&&selectedId==='Fungus')eco.fungusPending=!!res.pending;
      if(!res.ok){emitSnapshot(res.pending?fungusHint():res.message);emitChange();return;}
      const evidence=selectedId==='Fungus'?' · 낙엽 '+pc(eco.leafStart)+'→'+pc(eco.detritus)+' g':'';
      markEntry(selectedId,res.value+evidence,ecoLabelsFor(quest)[selectedId]+' → '+res.value+evidence);
      return;
    }
    if(type==='addDetritus'&&isRoles){
      if(eco.detritus>.79){emitSnapshot('잎이 충분해요. 시간을 진행해 분해를 살펴요.');return;}
      eco=addLeaves(eco);
      habitat.release();
      emitSnapshot('통나무에 낙엽을 놓았어요. '+(paused?'시간을 진행해요.':'균사가 퍼지며 낙엽이 줄고 흙으로 양분이 돌아가요.'));
      emitChange();return;
    }
    if(type==='connectFood'){connect(...payload);return;}
    if(type==='unlink'&&isFood){
      linkFromId=null;selectedId=null;overview();
      updateEntries({},payload?[payload]:[],payload?'연결 하나를 지웠어요. 나머지 화살표와 실험 결과는 유지돼요.':'선택을 취소했어요.');
      return;
    }
    if(type==='reduction'&&isFood&&Number.isFinite(payload)){
      reduction=clamp(Math.round(payload),10,95);
      emitSnapshot('다음 실험에서는 메뚜기를 '+reduction+'% 줄여 비교해요.');emitChange();return;
    }
    if(type==='perturb'&&isFood){
      baseline??={...eco};
      control={...baseline};
      const adjusted=reduceHoppers(baseline,reduction);
      eco={...adjusted,inspected:{...eco.inspected}};
      clockDebt=0;
      updateEntries({},['Perturb'],'메뚜기 '+reduction+'% 감소 실험 · '+(paused?'시간을 이어서 관찰해요.':'같은 연못의 두 조건을 모형 시간 3.2일 동안 비교해요.'));
      return;
    }
    if(type==='undoPerturb'&&baseline){
      eco={...baseline,inspected:{...eco.inspected}};
      baseline=control=null;
      updateEntries({},['Perturb'],'감소 전 연못으로 돌아왔어요. 먹이 연결은 유지돼요.');return;
    }
    if(type==='placeMeasure'&&isProtection)place(...payload);
  }

  cameraRig.onViewChange(()=>{needFrame=true;});
  restoreFromSaved(options.initialValue);
  rafId=requestAnimationFrame(animate);
  return {
    action,
    closeView(){
      cancelPointer();
      viewIndex=(viewIndex+1)%views.length;
      focus(views[viewIndex]);
    },
    resetCamera:overview,
    eyeLevel(){
      overview();cameraRig.setView({azimuth:.12,polar:1.38,distanceRatio:.72,targetWorld:{x:.1,y:.16,z:0}});
    },
    resetApparatus: () => {
      restoreFromSaved({}, true);
      options.onReset?.();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelPointer();
      inView.disconnect();
      window.removeEventListener('keydown',onKey);
      window.removeEventListener('blur',cancelPointer);
      resizeObserver.disconnect();
      cameraRig.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', cancelPointer);
      canvas.removeEventListener('lostpointercapture', cancelPointer);
      canvas.removeEventListener('contextmenu', preventMenu);
      canvas.removeEventListener('wheel', onWheel);
      leaveField?.();
      freeMeshes(scene);
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}

export const mountG4EcoComponents3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-components', options);
export const mountG4EcoRoles3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-roles', options);
export const mountG4EcoFoodWeb3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-food-web', options);
export const mountG4EcoProtection3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-protection', options);
