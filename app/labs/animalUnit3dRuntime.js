import { placeHand, planarGrip } from './surfaceGrip.js';
import { benchRenderer, liveInstrument, checkpointBodies, closeView } from './benchTools.js';
import { bindPointerController } from './labDragController.js';
import { observationCamera, measuringRail, wavePool, soilSection, wormSkin } from './fieldInstruments.js';
import { preloadSpecimens } from './specimenPhotos.js';
import { latestTake, motionRecorded, strokeRecorded, inFrame } from '../physics/animalEvidence.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { dress } from './wildlife.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';
import { coatSpecimen, detailAquarium, detailHabitats, detailLand, detailPaddles, detailSpecimens } from './animalModelDetails.js';
import { elapsedSeconds } from './frameTime.js';
// Shared Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 1 Unit 2 (`g3-1-animals`, 동물의 생활).
// Follows threejs-physics rules: fixed 1/60 s Rapier step, CCD, primitive/compound colliders,
// 6-DOF dynamic rigid bodies, Blender 3D hand contact, left-orbit/right-pan/wheel-zoom camera, clean teardown.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  CLASSIFY_SPECIMENS,
  HABITAT_SPECS,
  LAND_ANIMALS,
  WATER_AIR_ANIMALS,
  evaluateLandSample,
  motorStroke, bladeLoad, classifyReady, habitatAt, sensorTarget, duckHeave, rabbitHop, moleStroke, wormStep,
  evaluateWaterAirSample,
  inspectAnimalWithLens,
} from '../physics/animalUnit3d.js';
import { createLabCameraRig } from './labCamera3d.js';

const loader = new GLTFLoader();
const STEP = 1 / 60;
const PI = Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#cf9e69';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    const shade = Math.sin(y * 0.08) * 10 + Math.sin(y * 0.25) * 5;
    g.fillStyle = `rgb(${205 + shade},${156 + shade * 0.7},${102 + shade * 0.5})`;
    g.fillRect(0, y, 512, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function tileTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a3b3a3';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#738577';
  g.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 64;
    for (let x = -64; x < 576; x += 128) {
      g.fillStyle = ((row + Math.floor(x / 128)) % 2 === 0) ? '#b5c4b4' : '#a7b8a8';
      g.fillRect(x + off + 2, y + 2, 124, 60);
      g.strokeRect(x + off, y, 128, 64);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 1.5);
  return tex;
}

function syncMeshToBody(mesh, body) {
  const p = body.translation();
  const q = body.rotation();
  mesh.position.set(p.x, p.y, p.z);
  mesh.quaternion.set(q.x, q.y, q.z, q.w);
}

function pullBodyToward(body, target, gain = 18, maxSpeed = 6.0) {
  const p = body.translation();
  let vx = (target.x - p.x) * gain;
  let vy = (target.y - p.y) * gain;
  let vz = (target.z - p.z) * gain;
  const spd = Math.hypot(vx, vy, vz);
  if (spd > maxSpeed) {
    const s = maxSpeed / spd;
    vx *= s; vy *= s; vz *= s;
  }
  body.setLinvel({ x: vx, y: vy, z: vz }, true);
}

function dampBodyUpright(body, targetYaw = 0) {
  const q = body.rotation();
  const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w), 'YXZ');
  const dyaw = Math.atan2(Math.sin(targetYaw - euler.y), Math.cos(targetYaw - euler.y));
  body.setAngvel({ x: -euler.x * 10, y: dyaw * 8, z: -euler.z * 10 }, true);
}

// A tag marks which animal to track. The camera itself sits on the fixed
// tripod, away from the animals and outside the water. Watching is always free.
function installSensor({body, home, part, subjects, specs, busy, start, onHint,
  initialTarget, dock, display, publish}) {
  let installed = Object.hasOwn(specs,initialTarget) ? initialTarget : null;
  let held = null, pending = null, tracking = null, time = 0;
  function seat(id) {
    installed=id;
    body.collider(0).setSensor(!!id);
    body.setGravityScale(id?0:1,true);
    body.setTranslation(id?dock:home,true);
    body.setLinvel({x:0,y:0,z:0},true);
    body.setAngvel({x:0,y:0,z:0},true);
    body.setRotation({x:0,y:0,z:0,w:1},true);
    time=0;
  }
  seat(installed);
  function aim(ray) {
    const offsets = {};
    for (const [id,p] of Object.entries(subjects())) {
      const hit=ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),-p.z),new THREE.Vector3());
      if (hit) offsets[id]=hit.add(held.offset).sub(p);
    }
    const hit=ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),-.89),new THREE.Vector3());
    if (hit) held.target.set(clamp(hit.x+held.offset.x,-2.15,2.15),clamp(hit.y+held.offset.y,.14,2.5),.89);
    held.id=sensorTarget({x:0,y:0},offsets);
    onHint?.(held.id ? specs[held.id].label + ' 초점 · 놓으면 촬영대에 고정돼요.' : '촬영할 동물의 몸 위로 옮겨 놓으세요.');
  }
  function trigger(id) {
    if (held || !Object.hasOwn(specs,id)) return;
    tracking = installed===id ? id : null;
    time=0;
    start(id);
    if(!tracking) onHint?.('맨눈 관찰 · '+specs[id].label+'의 '+specs[id].part+'에 주목하세요. 기록하려면 카메라를 동물 위로 옮기세요.');
  }
  return {
    trigger,
    target:()=>installed,
    reset(){held=pending=tracking=null;seat(null);},
    isHeld:()=>!!held,
    isRecording:id=>Boolean(id && tracking===id),
    status() {return held ? (held.id?specs[held.id].label+' 초점':'초점 찾는 중')
      : installed ? specs[installed].label+' 촬영 준비' : '맨눈 관찰 · 앞쪽 카메라로 기록';},
    step() {
      if (held) {
        pullBodyToward(body,held.target,27,10);
        dampBodyUpright(body);
      }
      const p=installed ? subjects()[installed] : null;
      if(tracking && !held && busy()) {
        if (!p || !inFrame(p,dock)) tracking=null;
        else time+=STEP;
      }
      display(installed?specs[installed].label:'',p,time,!!tracking && busy() && !held);
    },
    finish(id){
      const tracked = tracking===id && !held;
      tracking=null;
      if(!tracked) onHint?.('맨눈으로 움직임을 봤어요. '+specs[id].label+' 위에 카메라를 놓고 동물을 누르면 거리를 잴 수 있어요.');
      return tracked;
    },
    checkpoint(picked){
      if (picked.part!==part) return ()=>{ pending=null; };
      const restore=checkpointBodies([body]);
      const before=tracking;
      return ()=>{
        restore();
        body.collider(0).setSensor(!!installed);
        held=pending=null;
        if(!busy()) tracking=null;
        else if(before) tracking=null; // A camera that moved has a gap in its recording.
        onHint?.('취소했어요. 카메라가 이전 자리로 돌아왔어요.'+(before?' 끊긴 촬영은 다시 시작하세요.':''));
      };
    },
    onItemDown(picked,ray) {
      if(picked.part!==part){pending=picked.part;return {cursor:'push'};}
      held={target:new THREE.Vector3(),offset:planarGrip(picked.point,body.translation(),'z')};
      tracking=null;
      body.collider(0).setSensor(true);
      body.setGravityScale(0,true);
      aim(ray.ray);
      return {cursor:'grab'};
    },
    onItemMove(mode,ray) {
      if(!held)return 'push';
      aim(ray.ray);
      return 'grab';
    },
    onItemUp() {
      if(pending){const id=pending;pending=null;trigger(id);return;}
      if(!held)return;
      seat(held.id);
      held=null;
      publish();
      onHint?.(installed ? specs[installed].label+' 촬영 준비! 동물을 눌러 이동 거리를 재세요.'
        : '시야에서 벗어났어요. 동물의 몸 위로 카메라를 다시 끌어 보세요.');
    },
  };
}

function addTableBounds(world, halfW = 3.2, halfD = 1.6) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 0.12, halfD + 1.0).setTranslation(0, -0.12, 0).setFriction(0.68).setRestitution(0.10));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.5, halfD + 1.0).setTranslation(-halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.5, halfD + 1.0).setTranslation(halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.5, 0.12).setTranslation(0, 2.2, -halfD));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.5, 0.12).setTranslation(0, 2.2, halfD));
}

async function createObservationRoom(canvas, envelope, camOptions = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .91;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#778b7e');

  const cameraRig = createLabCameraRig(canvas, envelope, {
    direction: camOptions.direction ?? new THREE.Vector3(0.4, 3.8, 7.6),
    fov: camOptions.fov ?? 34,
    padding: camOptions.padding ?? .99, minZoom:.094, minAzimuth:-1.67, maxAzimuth:1.67,
  });
  const camera = cameraRig.camera;
  const output=liveInstrument(canvas);
  let detail=null;
  function read(text, forSubject) {
    if(detail) {
      const p=detail.position();
      if(detail.previous.distanceToSquared(p)>1e-9) {
        cameraRig.setView({targetWorld:p});
        detail.previous.copy(p);
      }
    }
    output(detail ? detail.label+' · '+(forSubject?.(detail.label)??text) : text);
  }
  function examine(label,position) {detail={label,position,previous:position().clone()};}
  function resetView(){detail=null;cameraRig.reset();}
  function showTrial(label){if(detail && detail.label!==label) resetView();}
  const render = benchRenderer(renderer,scene,camera);
  const studio = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio,.06);
  scene.environment = environment.texture;
  scene.environmentIntensity = .36;
  studio.dispose();
  pmrem.dispose();
  function draw(now,key,moving,animate=true) {
    const idleStep = canvas.clientWidth<560 ? 70 : 50;
    render([key,animate ? Math.floor(now/idleStep) : 0],moving);
  }

  scene.add(new THREE.HemisphereLight('#f8fbf2', '#6b7e73', 1.25));
  const key = new THREE.DirectionalLight('#fff8eb', 1.65);
  key.position.set(4.5, 7.2, 5.5);
  key.castShadow = true;
  const size=canvas.clientWidth<560?1024:2048;
  key.shadow.mapSize.set(size,size);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 22;
  key.shadow.camera.left = -5.5;
  key.shadow.camera.right = 5.5;
  key.shadow.camera.top = 4.5;
  key.shadow.camera.bottom = -4.5;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const fill = new THREE.DirectionalLight('#d8eef5', 0.58);
  fill.position.set(-4.2, 3.2, 3.8);
  scene.add(fill);

  const woodTex = woodTexture();
  const tileTex = tileTexture();
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.24, 5.0),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.04 }),
  );
  bench.position.set(0, -0.12, 0);
  bench.receiveShadow = true;
  scene.add(bench);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(13.0, 5.5),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.85, metalness: 0.02 }),
  );
  // Keep the grout behind the specimens low contrast.
  wall.material.emissive.setHex(0x586570);
  wall.material.emissiveIntensity = .75;
  wall.position.set(0, 2.2, -1.95);
  wall.receiveShadow = true;
  scene.add(wall);
  const outside = canvas.closest('[data-field-site]') ? await import('./fieldLandscape.js') : null;
  const leaveField = await outside?.fieldSurroundings(canvas,scene,bench,wall);

  // Load shared Blender 3D Hand rig (`g3-force-hand.glb`)
  const handGltf = await loader.loadAsync('/models/g3-force-hand.glb');
  const handRoot = handGltf.scene;
  handRoot.visible = false;
  handRoot.scale.setScalar(1.0);
  handRoot.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.renderOrder = 3;
    }
  });
  scene.add(handRoot);
  const handPoses = {
    push: handRoot.getObjectByName('HandPush'),
    pull: handRoot.getObjectByName('HandPull'),
    grab: handRoot.getObjectByName('HandGrab'),
  };

  function showHand(spec) {
    if (!spec) {
      handRoot.visible = false;
      return;
    }
    handRoot.visible = true;
    const pose = spec.pose || 'grab';
    for (const [k, node] of Object.entries(handPoses)) {
      if (node) node.visible = k === pose;
    }
    placeHand(canvas, handRoot, spec);
  }

  const owned = [bench, wall, handRoot];
  const ownedTex = [woodTex, tileTex];

  function createWallBoard(x, y, z, width = 2.6, height = 0.72) {
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 768;
    boardCanvas.height = 224;
    const ctx = boardCanvas.getContext('2d');
    const tex = new THREE.CanvasTexture(boardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: '#3b524a', roughness: 0.55, metalness: 0.25 }),
    );
    frame.position.set(x, y, z);
    frame.castShadow = true;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
    );
    face.position.set(0, 0, 0.045);
    frame.add(face);
    outside?.supportFieldSign(frame,width,height);
    scene.add(frame);
    owned.push(frame);
    let lastKey = '';
    return function paint(keyStr, drawFn) {
      if (keyStr === lastKey) return;
      lastKey = keyStr;
      drawFn(ctx, boardCanvas.width, boardCanvas.height);
      tex.needsUpdate = true;
    };
  }

  function preparePart(obj, partName, targets, partMap) {
    if (!obj) return;
    obj.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material?.transparent || (child.material?.opacity ?? 1) < 0.95) {
        child.castShadow = false;
        child.material.depthWrite = false;
      }
      if (partName) {
        child.userData.part = partName;
        targets.push(child);
        if (!partMap[partName]) partMap[partName] = [];
        if (child.material && child.material.emissive) {
          child.material = coatSpecimen(child,partName);
          partMap[partName].push(child.material);
        }
      }
    });
  }

  function setHighlights(partMap, activePart) {
    for (const [name, mats] of Object.entries(partMap)) {
      const on = name === activePart;
      for (const mat of mats) {
        mat.emissive.set(on ? '#285244' : '#000000');
        mat.emissiveIntensity = on ? 0.42 : 0;
      }
    }
  }

  function resize() {
    const w = Math.max(320, canvas.clientWidth || 640);
    const h = Math.max(220, canvas.clientHeight || 360);
    renderer.setSize(w, h, false);
    cameraRig.resize();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  function dispose(extraRoots = []) {
    leaveField?.();
    cameraRig.dispose();
    ro.disconnect();
    for (const obj of [...owned, ...extraRoots]) {
      obj?.traverse?.((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          ms.forEach((m) => { m.map?.dispose(); m.dispose(); });
        }
      });
    }
    ownedTex.forEach((t) => t.dispose());
    render.dispose();
    environment.dispose();
    renderer.dispose();
  }

  return { renderer, scene, camera, cameraRig, read, draw, examine, resetView, showTrial, ownedTex, createWallBoard, preparePart, setHighlights, showHand, dispose };
}

function browseSpecimens(room,onHint,views) {
  let index=0;
  return ()=>{
    const items=views();
    const [label,position,description,azimuth=0,polar=1.3,distance=.20]=items[index++ % items.length];
    const p=position();
    closeView(room.cameraRig,p.x,p.y,p.z,distance,polar);
    room.cameraRig.setView({azimuth});
    room.examine(label,position);
    onHint?.(label+' · '+description);
  };
}

function reportMotion(room, animals, sensor, activeId, liveDistance, records, latest) {
  const spec=animals[activeId];
  const distance=take=>(take.distanceCm??take.distCm)+' cm';
  const live=spec && ((sensor.isRecording(activeId) ? '촬영 · '+liveDistance+' cm' : '맨눈 관찰')+' · '+spec.part);
  const recent=latest?' · 최근 '+animals[latest.id].label+' '+distance(latest):'';
  room.read(spec ? spec.label+' · '+live : sensor.status()+recent, label=>{
    if(spec?.label===label) return live;
    const focus=Object.values(animals).find(animal=>animal.label===label);
    const record=records[focus.id];
    return (record?'기록 '+distance(record):'촬영 전')+' · '+focus.part;
  });
}

function rewindTable(bodies,restore) {
  const rewind=checkpointBodies(Object.values(bodies).map(item=>item.body));
  return ()=>{rewind();restore();};
}

// ===========================================================================
// LAB 1: g3-1-animals/classify — 관찰실 카드 나누기 (동물 관찰실 분류대)
// - Full 6-DOF Rapier 3D specimens (Dragonfly, Snail, Frog) + 3D Magnifier!
// - Hover 3D Magnifier over any specimen -> live anatomical inspection board!
// - Drop specimens into the two wooden sorting trays (real Rapier rim walls!)
// ===========================================================================
export async function mountClassify3D(canvas, { initialValue = {}, onChange, onHint, onHandMode, onInspect }) {
  const photoReady=preloadSpecimens(CLASSIFY_SPECIMENS,onHint);
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.05, -0.1, -1.2), new THREE.Vector3(2.05, 1.8, 1.25));
  const room = await createObservationRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 4.3, 6.2), fov: 34 });
  const gltf = await loader.loadAsync('/models/g3-animals-classify.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const wingTray = root.getObjectByName('WingTray');
  const nowingTray = root.getObjectByName('NoWingTray');
  const dfNode = root.getObjectByName('DragonflyModel');
  const snailNode = root.getObjectByName('SnailModel');
  const frogNode = root.getObjectByName('FrogModel');
  const magNode = root.getObjectByName('MagnifierTool');

  detailSpecimens(dfNode,snailNode,frogNode);
  const life=[dress(dfNode,'dragonfly'),dress(snailNode,'snail'),dress(frogNode,'frog')];
  wingTray.position.set(-1.02, 0, -0.42);
  nowingTray.position.set(1.02, 0, -0.42);

  // Add clear tray front plaques directly on the trays
  function addTrayLabel(tray, text, bg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(4, 4, 504, 88);
    g.fillStyle = '#ffffff';
    g.font = 'bold 42px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.20), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plaque.position.set(0, 0.088, 0.535);
    plaque.rotation.x = -0.14;
    tray.add(plaque);
  }
  addTrayLabel(wingTray, '날개가 있어요', '#1d6b76');
  addTrayLabel(nowingTray, '날개가 없어요', '#8c5d33');

  const targets = [];
  const partMap = {};
  room.preparePart(wingTray, null, targets, partMap);
  room.preparePart(nowingTray, null, targets, partMap);
  room.preparePart(dfNode, 'dragonfly', targets, partMap);
  room.preparePart(snailNode, 'snail', targets, partMap);
  room.preparePart(frogNode, 'frog', targets, partMap);
  room.preparePart(magNode, 'magnifier', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.50, -1.84, 3.10, 0.78);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.35, 1.35);

  // Static compound Rapier colliders for both wooden trays (base + 4 rim walls!)
  for (const tx of [-1.02, 1.02]) {
    const tb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(tx, 0, -0.42));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.025, 0.525).setTranslation(0, 0.025, 0).setFriction(0.72), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.055, 0.03).setTranslation(0, 0.075, -0.495), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.045, 0.03).setTranslation(0, 0.065, 0.495), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.03, 0.055, 0.47).setTranslation(-0.72, 0.075, 0), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.03, 0.055, 0.47).setTranslation(0.72, 0.075, 0), tb);
  }

  const itemSpecs = [
    { id: 'dragonfly', node: dfNode, hx: 0.24, hy: 0.09, hz: 0.22, start: { x: -0.95, y: 0.12, z: 0.62 }, mass: 0.6 },
    { id: 'snail', node: snailNode, hx: 0.20, hy: 0.13, hz: 0.13, start: { x: 0.0, y: 0.16, z: 0.62 }, mass: 0.9 },
    { id: 'frog', node: frogNode, hx: 0.18, hy: 0.12, hz: 0.16, start: { x: 0.95, y: 0.15, z: 0.62 }, mass: 1.0 },
    { id: 'magnifier', node: magNode, hx: 0.19, hy: 0.035, hz: 0.28, start: { x: 0.0, y: 0.04, z: 0.01 }, mass: 0.8 },
  ];

  const bodies = {};
  for (const s of itemSpecs) {
    // An invisible grasp volume catches small gaps between feet or wing veins.
    const grip = new THREE.Mesh(new THREE.BoxGeometry(s.hx*1.7,s.hy*1.65,s.hz*1.6), new THREE.MeshBasicMaterial({visible:false}));
    grip.userData.part = s.id;
    s.node.add(grip);
    targets.push(grip);
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(s.start.x, s.start.y, s.start.z)
        .setLinearDamping(0.55)
        .setAngularDamping(1.1)
        .setCcdEnabled(true),
    );
    if (s.id==='magnifier') {
      world.createCollider(RAPIER.ColliderDesc.cylinder(.023,.214).setTranslation(0,0,-.12)
        .setMass(.51).setFriction(.57).setRestitution(.035),b);
      world.createCollider(RAPIER.ColliderDesc.cuboid(.027,.027,.178).setTranslation(0,0,.239)
        .setMass(.29).setFriction(.67).setRestitution(.035),b);
    } else {
      world.createCollider(RAPIER.ColliderDesc.cuboid(s.hx,s.hy,s.hz)
        .setMass(s.mass).setFriction(.65).setRestitution(.04),b);
    }
    bodies[s.id] = { body: b, spec: s };
  }

  let held = null; // { id, target }
  let inspected = new Set(Object.keys(CLASSIFY_SPECIMENS).filter(id=>initialValue.inspected?.[id]===true));
  let sorted = { ...(initialValue.sorted ?? {}) };
  for (const [id,tray] of Object.entries(sorted)) {
    if (!CLASSIFY_SPECIMENS[id]) continue;
    const {body,spec} = bodies[id];
    body.setTranslation({x:(tray === 'wings' ? -1.02 : 1.02) + (id === 'frog' ? .27 : id === 'snail' ? -.27 : 0),y:spec.hy+.06,z:-.42},true);
  }
  let activeInspectId = null;
  let inFocus = 0;
  let lastLensTarget = null;
  let lastWrongMsg = '';
  let magScale = initialValue.setting ?? 3;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.42);

  function publish(note = '') {
    const allCorrect = classifyReady(sorted, inspected);
    onChange?.({
      ...initialValue,
      setting: magScale,
      inspected: Object.fromEntries([...inspected].map((k) => [k, true])),
      sorted: { ...sorted },
      ready: allCorrect,
      note,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetView();onHint?.('시점을 초기화했어요.');},
    checkpoint() {
      const saved={sorted:{...sorted},inspected:new Set(inspected),lastWrongMsg};
      return rewindTable(bodies,()=>{
        held=activeInspectId=lastLensTarget=null;
        photoReady(null,true);
        inFocus=0;
        ({sorted,inspected,lastWrongMsg}=saved);
        onInspect?.(null);
        publish(lastWrongMsg);
        onHint?.('이동을 취소하고 표본과 돋보기를 돌려놓았어요.');
      });
    },
    onItemDown(picked, ray) {
      const id = picked.part;
      const entry = bodies[id];
      if (!entry) return;
      if (sorted[id]) { delete sorted[id]; publish(); }
      entry.body.setGravityScale(0, true);
      const liftY = id === 'magnifier' ? 0.44 : 0.48;
      dragPlane.constant = -picked.point.y;
      const start=entry.body.translation();
      held = { id, offset:planarGrip(picked.point,start), target: new THREE.Vector3().copy(start).setY(liftY),
        lifting:id==='magnifier',clearance:{x:start.x,y:liftY,z:start.z} };
      if (id === 'magnifier') {
        onHint?.('돋보기를 동물 위로 가져가 날개와 다리를 자세히 살펴보세요!');
      } else {
        onHint?.(`${CLASSIFY_SPECIMENS[id].label}를 들어 알맞은 분류 상자에 놓아 보세요.`);
      }
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
      if (hit) {
        hit.add(held.offset);
        held.target.set(clamp(hit.x, -1.9, 1.9), held.target.y, clamp(hit.z, -1.05, .94));
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      if(held.id==='magnifier') photoReady(null);
      const body = bodies[held.id].body;
      body.setLinvel({ x:0, y:0, z:0 },true);
      body.setGravityScale(1,true);
      held = null;
    },
  });

  function checkTrayPlacements() {
    let changed = false;
    for (const id of ['dragonfly', 'snail', 'frog']) {
      if (held?.id === id) continue;
      const b = bodies[id].body;
      const p = b.translation();
      const v = b.linvel();
      if (Math.hypot(v.x, v.y, v.z) > .1 || p.y > bodies[id].spec.hy + .085) continue;
      const {hx,hz} = bodies[id].spec;
      const inside = x => Math.abs(p.x-x)+hx <= .70 && Math.abs(p.z+.42)+hz <= .48;
      const inWing = inside(-1.02);
      const inNoWing = inside(1.02);
      const nextTray = inWing ? 'wings' : inNoWing ? 'no-wings' : null;
      if (nextTray !== (sorted[id] ?? null)) {
        if (nextTray) {
          sorted[id] = nextTray;
          if (nextTray === CLASSIFY_SPECIMENS[id].tray) {
            lastWrongMsg = '';
            onHint?.(`${CLASSIFY_SPECIMENS[id].label}를 알맞은 상자에 분류했어요! (${CLASSIFY_SPECIMENS[id].clue})`);
          } else {
            lastWrongMsg = `${CLASSIFY_SPECIMENS[id].label}: 돋보기로 날개가 있는지 다시 확인해 보세요!`;
            onHint?.(lastWrongMsg);
          }
        } else {
          delete sorted[id];
        }
        changed = true;
      }
    }
    if (changed) publish(lastWrongMsg);
  }

  let frameId = 0;
  let last = performance.now();
  let acc = 0;
  let disposed = false;

  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now;
    acc += dt;

    while (acc >= STEP) {
      if (held) {
        const b = bodies[held.id].body;
        // First lift the rim clear of the neighbouring specimens. Following
        // a diagonal path from table height would hit the snail with the handle.
        if (b.translation().y>.35) held.lifting=false;
        pullBodyToward(b,held.lifting ? held.clearance : held.target,25,8);
        dampBodyUpright(b, 0);
      }
      world.step();
      acc -= STEP;
    }

    for (const s of itemSpecs) syncMeshToBody(s.node, bodies[s.id].body);

    // Check if 3D Magnifier lens is hovering over any animal!
    const lens = magNode.getObjectByName('MagLens').getWorldPosition(new THREE.Vector3());
    const lensX = lens.x;
    const lensZ = lens.z;
    let found = null;
    let foundOffset = { x: 0, y: 0 };
    for (const id of ['dragonfly', 'snail', 'frog']) {
      const sp = bodies[id].body.translation();
      const dist = Math.hypot(lensX - sp.x, lensZ - sp.z);
      if (dist < .225 && held?.id === 'magnifier' && lens.y > sp.y + bodies[id].spec.hy + .03) {
        found = id;
        foundOffset = {
          x: clamp((lensX - sp.x) / 0.34, -1, 1),
          y: clamp((lensZ - sp.z - .045) / 0.34, -1, 1),
        };
        break;
      }
    }
    if (found!==lastLensTarget) {inFocus=0;lastLensTarget=found;}
    if (found) inFocus+=dt;
    if (photoReady(found && inFocus>=.18 ? found : null)) {
      const detail = inspectAnimalWithLens(found, magScale);
      onInspect?.({
        ...detail,
        offsetX: foundOffset.x,
        offsetY: foundOffset.y,
      });
      if (found !== activeInspectId) {
        activeInspectId = found;
        if (!inspected.has(found)) {
          inspected.add(found);
          publish();
        }
        onHint?.(`돋보기 관찰 · ${CLASSIFY_SPECIMENS[found].label}: ${CLASSIFY_SPECIMENS[found].clue}`);
      }
    } else if (activeInspectId !== null) {
      activeInspectId = null;
      onInspect?.(null);
    }

    checkTrayPlacements();

    if (held) {
      const p = bodies[held.id].body.translation();
      const hy = bodies[held.id].spec.hy;
      room.showHand({ pose: 'grab', x: p.x, y: p.y + hy + 0.08, z: p.z + (held.id === 'magnifier' ? 0.22 : 0) });
    } else {
      room.showHand(null);
    }

    const correctCount = ['dragonfly', 'snail', 'frog'].filter((id) => inspected.has(id) && sorted[id] === CLASSIFY_SPECIMENS[id].tray).length;
    const info = activeInspectId ? inspectAnimalWithLens(activeInspectId, magScale) : null;
    paintBoard(`${activeInspectId}|${magScale}|${correctCount}|${lastWrongMsg}`, (c, w, h) => {
      c.fillStyle = '#dfead5';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3b594e';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3a32';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'left';
      if (info) {
        c.fillText(`🔍 ${info.label} 확대 (${info.magnification}배 · 시야 ${info.fieldMm} mm)`, 24, 54);
        c.fillStyle = '#205b63';
        c.font = 'bold 28px sans-serif';
        c.fillText(`날개 ${info.wings}장 · 다리 ${info.legs}개`, 24, 114);
        c.fillStyle = '#3d544c';
        c.font = '24px sans-serif';
        c.fillText(info.clue, 24, 174);
      } else {
        c.fillText(`동물 분류 관찰대  (알맞게 분류: ${correctCount} / 3)`, 24, 58);
        c.fillStyle = lastWrongMsg ? '#a63e22' : '#35534a';
        c.font = 'bold 25px sans-serif';
        c.fillText(lastWrongMsg || '돋보기를 동물 위에 대고 날개 유무로 상자에 넣어 보세요!', 24, 134);
      }
    });

    room.setHighlights(partMap, activeInspectId || pointer.getActivePart());
    life.forEach(update=>update(now/1000));
    room.read(info ? info.label+' · '+magScale+'배 · 날개 '+info.wings+'장 · 다리 '+info.legs+'개' :
      '사진 '+inspected.size+'/3 · 관찰 후 분류 '+correctCount+'/3 · '+magScale+'배');
    room.draw(now,[pointer.getActivePart(),activeInspectId,correctCount,magScale,lastWrongMsg],
      !!held || Object.values(bodies).some(({body})=>!body.isSleeping()));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView:browseSpecimens(room,onHint,()=>[
      ['잠자리',()=>dfNode.position,'가슴 양쪽으로 이어진 투명한 날개 두 쌍을 살펴보세요.',.25,.61,.205],
      ['달팽이',()=>snailNode.position,'껍데기 아래의 배발과 더듬이를 살펴보세요.',.4,1.27,.155],
      ['개구리',()=>frogNode.position,'접은 뒷다리와 발가락 사이의 막을 살펴보세요.',-.54,.86,.167],
    ]),
    resetCamera:()=>{room.resetView();onHint?.('전체 관찰대로 돌아왔어요.');},
    setMagnification(scale) { magScale = clamp(scale, 2, 5); publish(); },
    resetApparatus() {
      pointer.cancel();
      room.resetView();
      held = null;
      sorted = {};
      inFocus=0;
      lastLensTarget=null;
      activeInspectId = null;
      onInspect?.(null);
      lastWrongMsg = '';
      for (const s of itemSpecs) {
        const b = bodies[s.id].body;
        b.setGravityScale(1, true);
        b.setTranslation(s.start, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      publish();
      onHint?.('표본과 돋보기를 돌려놨어요. 사진 관찰은 남고 분류는 다시 할 수 있어요.');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      world.free();
      room.dispose([root]);
    },
  };
}

// ===========================================================================
// LAB 2: g3-1-animals/land — 흙길에서 끊긴 발자국 (숲길과 땅속 단면 관찰대)
// - Cutaway soil terrarium + Mole (digging with real Rapier flying dirt clods!),
//   Rabbit (real Rapier 3D ballistic jump over the wooden stump!),
//   Earthworm (10-segment peristaltic wave!) + draggable 6-DOF Motion Tracker!
// ===========================================================================
export async function mountLand3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.35, -0.1, -1.1), new THREE.Vector3(2.35, 1.85, 1.25));
  const room = await createObservationRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 2.7, 7.8), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-animals-land.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const terrarium = root.getObjectByName('SoilTerrarium');
  const moleNode = root.getObjectByName('MoleModel');
  const rabbitNode = root.getObjectByName('RabbitModel');
  const wormNode = root.getObjectByName('EarthwormModel');
  const clodPrefab = root.getObjectByName('DirtClodPrefab');
  const trackerNode = root.getObjectByName('MotionTrackerTool');
  detailLand(moleNode,rabbitNode,wormNode);
  const dock={x:0,y:.58,z:1.34};
  const display=observationCamera(root,trackerNode,'TrackerBody',dock);
  measuringRail(root,0,.667,.48,3);
  const rabbitMotion=dress(rabbitNode,'rabbit');
  const moleMotion=dress(moleNode,'mole',0,-.119);
  soilSection(terrarium);
  clodPrefab.visible = false;

  const moleTorso = moleNode.getObjectByName('MoleTorso') || moleNode;
  const moleHead = moleNode.getObjectByName('MoleHeadPivot');
  const molePawL = moleNode.getObjectByName('MolePaw_1');
  const molePawR = moleNode.getObjectByName('MolePaw_-1');
  const moleHindL = moleNode.getObjectByName('MoleHind_1');
  const moleHindR = moleNode.getObjectByName('MoleHind_-1');

  const rabTorso = rabbitNode.getObjectByName('RabTorso') || rabbitNode;
  const rabHead = rabbitNode.getObjectByName('RabHeadPivot');
  const rabEarL = rabbitNode.getObjectByName('RabEar_1');
  const rabEarR = rabbitNode.getObjectByName('RabEar_-1');
  const rabHindL = rabbitNode.getObjectByName('RabHind_1');
  const rabHindR = rabbitNode.getObjectByName('RabHind_-1');
  const rabFrontL = rabbitNode.getObjectByName('RabFront_1');
  const rabFrontR = rabbitNode.getObjectByName('RabFront_-1');

  const wormSegs = Array.from({ length: 14 }, (_, k) => wormNode.getObjectByName(`WormSeg_${k}`)).filter(Boolean);

  // Dark carved underground burrow recess placed BEHIND the mole cutaway plane (z = 0.17) so it NEVER obscures the mole!
  const tunnelMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.26, 0.12),
    new THREE.MeshStandardMaterial({ color: '#21140b', roughness: 0.98 }),
  );
  tunnelMesh.position.set(-1.55, 0.34, 0.17);
  tunnelMesh.scale.x = 0.01;
  room.scene.add(tunnelMesh);

  const targets = [];
  const partMap = {};
  room.preparePart(terrarium, null, targets, partMap);
  room.preparePart(moleNode, 'mole', targets, partMap);
  room.preparePart(rabbitNode, 'rabbit', targets, partMap);
  const reshapeWorm=wormSkin(wormNode,wormSegs);
  room.preparePart(wormNode, 'earthworm', targets, partMap);
  room.preparePart(trackerNode, 'tracker', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.56, -1.84, 3.25, 0.72);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.6, 1.45);

  // Static terrarium grass surface collider (top Y = 0.7425) + tree stump hurdle at (0.05, 0.84, -0.08)
  world.createCollider(RAPIER.ColliderDesc.cuboid(2.08, 0.37, 0.50).setTranslation(0, 0.3725, -0.10).setFriction(0.75));
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.11, 0.14).setTranslation(0.05, 0.85, -0.08).setFriction(0.6));
  // Underground tunnel floor collider at Y = 0.18 for flying Rapier dirt clods!
  world.createCollider(RAPIER.ColliderDesc.cuboid(2.08,.07,.19).setTranslation(0,.15,.49).setFriction(0.8));

  const rabbitStart = { x: -1.52, y: 0.90, z: -0.08 };
  // Rabbit uses biomechanically articulated 3-hop saltatorial gait (crouch -> hindlimb kick -> ballistic vault over stump -> forelimb landing!)
  rabbitNode.position.set(rabbitStart.x, rabbitStart.y, rabbitStart.z);

  // Real 6-DOF dynamic Motion Tracker tool
  const trackerStart = { x: -1.0, y:.12, z: 1.06 };
  const trackerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(trackerStart.x, trackerStart.y, trackerStart.z)
      .setLinearDamping(0.55)
      .setAngularDamping(1.1)
      .setCcdEnabled(true),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(.18,.113,.088).setMass(.24).setFriction(0.65).setRestitution(0.12), trackerBody);

  // Pool of 14 real Rapier 3D dirt clods kicked backward by the mole's lateral-stroke digging forepaws!
  const clods = [];
  for (let i = 0; i < 14; i++) {
    const mesh = clodPrefab.clone();
    mesh.visible = false;
    room.scene.add(mesh);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.8, -5, 0.36).setLinearDamping(0.28).setCcdEnabled(true),
    );
    world.createCollider(RAPIER.ColliderDesc.ball(0.034).setMass(0.08).setFriction(0.75).setRestitution(0.16), body);
    clods.push({ mesh, body, active: false });
  }
  let clodCursor = 0;

  let activeAnimal = null; // 'mole' | 'rabbit' | 'earthworm'
  let trialElapsed = 0;
  let clodTimer = 0;
  const observed=Object.fromEntries(Object.entries(initialValue.records??{}).filter(([id,r])=>motionRecorded(id,r)));
  let latest=latestTake(observed,initialValue.lastRecorded);
  let effort = initialValue.effort ?? 1;
  let trialEffort = effort;
  const sensor = installSensor({
    body:trackerBody, home:trackerStart, part:'tracker', specs:LAND_ANIMALS,
    subjects: () => ({mole:moleNode.position,rabbit:rabbitNode.position,earthworm:wormSegs[7].position.clone().add(wormNode.position)}),
    busy: () => !!activeAnimal, start:startTrial, onHint,
    dock, display, publish, initialTarget:initialValue.tracking,
  });
  let rabbitPeakY = rabbitStart.y;
  const moleStartX = -1.55;
  let moleX = moleStartX;
  const wormStartX = 0.55;
  const wormSegX = wormSegs.map((_, k) => wormStartX - 0.21 + k * 0.032);

  moleNode.position.set(moleStartX, 0.34, 0.38);
  wormNode.position.set(0, .748, 0.18);
  function syncWormSegsInitial() {
    for (let k = 0; k < wormSegs.length; k++) {
      wormSegX[k] = wormStartX - 0.21 + k * 0.032;
      wormSegs[k].position.set(wormSegX[k], 0, 0);
      wormSegs[k].scale.set(1, 1, 1);
    }
    reshapeWorm();
  }
  syncWormSegsInitial();

  function resetAnimalPoses() {
    rabTorso.position.set(0, 0, 0);
    rabTorso.rotation.set(0, 0, 0);
    rabTorso.scale.set(1, 1, 1);
    if (rabHead) rabHead.rotation.set(0, 0, 0);
    if (rabEarL) rabEarL.rotation.z = 0;
    if (rabEarR) rabEarR.rotation.z = 0;
    if (rabHindL) rabHindL.rotation.set(0, 0, 0);
    if (rabHindR) rabHindR.rotation.set(0, 0, 0);
    if (rabFrontL) rabFrontL.rotation.set(0, 0, 0);
    if (rabFrontR) rabFrontR.rotation.set(0, 0, 0);
    moleTorso.rotation.set(0, 0, 0);
    if (moleHead) moleHead.rotation.set(0, 0, 0);
    if (molePawL) molePawL.rotation.set(0, 0, 0);
    if (molePawR) molePawR.rotation.set(0, 0, 0);
    if (moleHindL) moleHindL.rotation.set(0, 0, 0);
    if (moleHindR) moleHindR.rotation.set(0, 0, 0);
  }

  function measuredLandSample(id, time) {
    const sample = evaluateLandSample(id, time);
    switch (id) {
      case 'rabbit':
        sample.distanceCm = (rabbitNode.position.x - rabbitStart.x) * 100;
        sample.heightCm = Math.max(0, (rabbitNode.position.y - rabbitStart.y) * 100);
        sample.peakCm = Math.round((rabbitPeakY - rabbitStart.y) * 100);
        sample.primaryLabel = `최고 도약 높이 ${sample.peakCm} cm`;
        break;
      case 'mole':
        sample.distanceCm = (moleX - moleStartX) * 100;
        sample.digMarks = Number((4.5 * trialEffort).toFixed(1));
        sample.primaryLabel = `모형 파기 힘 ${sample.digMarks}칸`;
        break;
      case 'earthworm':
        sample.segments = Array.from(wormSegX, x => (x - wormStartX + .21) / 5);
        sample.distanceCm = sample.segments[0] * 100;
        sample.segGapMm = Number(((sample.segments[5] - sample.segments[4]) * 1000).toFixed(1));
        sample.primaryLabel = `마디 간격 ${sample.segGapMm} mm`;
        break;
    }
    sample.distanceCm = Number(sample.distanceCm.toFixed(1));
    return sample;
  }

  function updateRabbitSaltatorialGait(t) {
    const { x, height, u } = rabbitHop(t, trialEffort);
    // Biomechanical phases: 0..0.24 Crouch/Flex -> 0.24..0.38 Hindlimb Kick Takeoff -> 0.38..0.82 Ballistic Flight -> 0.82..1.00 Forelimb Touchdown & Cushion
    let rx = x;
    let ry = rabbitStart.y;
    let pitch = 0;
    let sx = 1, sy = 1;
    let hindRot = 0;
    let frontRot = 0;
    let earBack = 0;

    if (u < 0.24) {
      // Phase 1: Deep crouch & spine flexion (compresses downward, arches back, hind legs tuck forward!)
      const c = Math.sin(u / .24 * PI);
      rx = x;
      ry = rabbitStart.y - 0.048 * c;
      sx = 1 - 0.14 * c;
      sy = 1 + 0.13 * c;
      pitch = -0.14 * c;
      hindRot = 0.52 * c;
      frontRot = -0.18 * c;
      earBack = 0.12 * c;
    } else if (u < 0.82) {
      // Phase 2 & 3: Explosive hindlimb extension & ballistic parabolic flight!
      const f = (u - 0.24) / (0.82 - 0.24); // 0 -> 1 in air
      ry = rabbitStart.y + height;
      // Spine stretches longitudinally during launch & mid-flight!
      const stretch = Math.sin(f * PI);
      sx = 1 + 0.20 * stretch;
      sy = 1 - 0.10 * stretch;
      // Pitch nose-up on takeoff (+0.48 rad) -> level at apex -> nose-down preparing to land (-0.38 rad)
      pitch = 0.48 * (1 - f) - 0.38 * f;
      // Hind legs explosively kick backward (-1.15 rad) then swing forward before landing (+0.45 rad)
      hindRot = f < 0.45 ? -1.15 * Math.sin((f / 0.45) * (PI / 2)) : -1.15 * (1 - (f - 0.45) / 0.55) + 0.45 * ((f - 0.45) / 0.55);
      // Front paws tuck under chin on takeoff, then reach forward for forelimb-first touchdown!
      frontRot = f < 0.55 ? -0.65 * Math.sin((f / 0.55) * PI) : 0.72 * ((f - 0.55) / 0.45);
      earBack = -0.52 * Math.sin(f * PI);
    } else {
      // Phase 4: Forelimb-first touchdown, hindlimb tuck & elastic landing cushion!
      const l = (u - 0.82) / 0.18;
      const dip = Math.sin(l * PI);
      rx = x;
      ry = rabbitStart.y - 0.042 * dip;
      sx = 1 - 0.12 * dip;
      sy = 1 + 0.10 * dip;
      pitch = -0.22 * (1 - l);
      hindRot = 0.48 * dip;
      frontRot = 0.40 * (1 - l);
      earBack = 0.22 * dip;
    }

    rabbitNode.position.set(rx, ry, rabbitStart.z);
    rabTorso.rotation.set(0, 0, pitch);
    rabTorso.scale.set(sx, sy, 1);
    if (rabHindL) rabHindL.rotation.z = hindRot;
    if (rabHindR) rabHindR.rotation.z = hindRot;
    if (rabFrontL) rabFrontL.rotation.z = frontRot;
    if (rabFrontR) rabFrontR.rotation.z = frontRot;
    if (rabEarL) rabEarL.rotation.z = earBack;
    if (rabEarR) rabEarR.rotation.z = earBack;
    rabbitPeakY = Math.max(rabbitPeakY, ry);
  }

  function publish() {
    const ready = ['mole', 'rabbit', 'earthworm'].every((id) => Boolean(observed[id]));
    onChange?.({
      ...initialValue,
      records: { ...observed }, lastRecorded:latest?.id??null, effort, tracking:sensor.target(),
      ready,
    });
  }

  function startTrial(animalId) {
    room.showTrial(LAND_ANIMALS[animalId].label);
    activeAnimal = animalId;
    trialElapsed = 0;
    trialEffort = effort;
    clodTimer = 0;
    resetAnimalPoses();
    if (animalId === 'mole') {
      moleX = moleStartX;
      moleNode.position.set(moleX, 0.34, 0.38);
      tunnelMesh.scale.x = 0.01;
      onHint?.('두더지가 넓은 앞발을 양옆 뒤로 휘저어 흙을 파내며 땅속 굴을 뚫고 있어요!');
    } else if (animalId === 'rabbit') {
      rabbitNode.position.set(rabbitStart.x, rabbitStart.y, rabbitStart.z);
      rabbitPeakY = rabbitStart.y;
      onHint?.('토끼가 몸을 웅크렸다 튼튼한 뒷다리로 힘껏 차올려 깡충깡충 그루터기를 뛰어넘고 있어요!');
    } else if (animalId === 'earthworm') {
      syncWormSegsInitial();
      onHint?.('지렁이가 앞마디를 가늘고 길게 뻗어 고정한 뒤, 뒷마디를 두껍게 수축하며 앞으로 기어가고 있어요!');
    }
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetView();onHint?.('시점을 초기화했어요.');},
    ...sensor,
  });

  let frameId = 0;
  let last = performance.now();
  let acc = 0;
  let disposed = false;

  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now;
    acc += dt;

    while (acc >= STEP) {
      sensor.step();
      if (activeAnimal) {
        trialElapsed += STEP;
        const dur = LAND_ANIMALS[activeAnimal].duration;
        if (activeAnimal === 'mole') {
          // Real humeral lateral-stroke digging: alternating Recovery (paw forward + snout probe) -> Power Stroke (outward/backward sweep + forward burst + flying clods!)
          const { phase:strokePhase, inPower, burst, speed } = moleStroke(trialElapsed, trialEffort);
          const powerU = inPower ? (strokePhase - 0.38) / 0.62 : 0;
          const recU = !inPower ? strokePhase / 0.38 : 0;
          moleX += speed * STEP;
          moleNode.position.set(moleX, 0.34 + burst * 0.014, 0.38);

          // Alternating shoulder roll + snout probing into earth ahead!
          const alt = Math.sin(trialElapsed * 2.5 * PI);
          moleTorso.rotation.set(alt * 0.10, alt * 0.06, -burst * 0.07);
          if (moleHead) {
            moleHead.rotation.y = Math.sin(trialElapsed * 9.5) * 0.18;
            moleHead.rotation.z = Math.cos(trialElapsed * 7.5) * 0.12;
          }
          // Lateral breaststroke sweep: forward beside nose in recovery -> wide outward & backward in power stroke!
          const sweepAngle = inPower ? (0.55 - 1.55 * powerU) : (-1.00 + 1.55 * recU);
          if (molePawL) {
            molePawL.rotation.y = -0.35 + sweepAngle * 0.85;
            molePawL.rotation.z = sweepAngle * 0.45;
          }
          if (molePawR) {
            molePawR.rotation.y = 0.35 - sweepAngle * 0.85;
            molePawR.rotation.z = sweepAngle * 0.45;
          }
          if (moleHindL) moleHindL.rotation.z = -burst * 0.38;
          if (moleHindR) moleHindR.rotation.z = -burst * 0.38;

          // Tunnel grows cleanly BEHIND the mole (never covers its body!)
          const tunnelLen = Math.max(0.02, moleX - moleStartX + 0.06);
          tunnelMesh.scale.x = tunnelLen;
          tunnelMesh.position.set(moleStartX - 0.18 + tunnelLen / 2, 0.34, 0.17);

          // Kick real Rapier dirt clods backward ONLY during the power stroke!
          clodTimer += STEP;
          if (speed > 0 && clodTimer >= 0.12 && moleX < 1.38) {
            clodTimer = 0;
            const c = clods[clodCursor++ % clods.length];
            c.active = true;
            c.mesh.visible = true;
            c.body.setTranslation({ x: moleX - 0.12, y: 0.32, z: 0.38 + (Math.random() - 0.5) * 0.10 }, true);
            c.body.setLinvel({ x: -1.35 - Math.random() * 0.65, y: 1.15 + Math.random() * 0.65, z: (Math.random() - 0.5) * 0.22 }, true);
          }
        } else if (activeAnimal === 'rabbit') {
          updateRabbitSaltatorialGait(trialElapsed);
        } else if (activeAnimal === 'earthworm') {
          // True retrograde hydrostatic peristalsis: anterior segments thin & elongate forward while thick contracted anchor segments stay pinned (0 velocity)!
          for (let k = 0; k < wormSegs.length; k++) {
            const seg = wormSegs[k];
            const {length:lenScale,radius:radScale,speed} = wormStep(trialElapsed,k,trialEffort);
            wormSegX[k] += speed * 5 * STEP;
            const probeZ = k >= 10 ? Math.sin(trialElapsed * 4.5) * 0.018 * ((k - 9) / 4) : 0;
            seg.position.set(wormSegX[k], 0, probeZ);
            seg.scale.set(lenScale, radScale, radScale);
          }
          reshapeWorm();
        }
        if (trialElapsed >= dur) {
          const sample = measuredLandSample(activeAnimal, dur);
          if (sensor.finish(activeAnimal)) {
            latest = { ...sample, effort: trialEffort };
            observed[activeAnimal] = latest;
            publish();
            onHint?.(`${LAND_ANIMALS[activeAnimal].label} 촬영 완료 · ${sample.distanceCm} cm · ${LAND_ANIMALS[activeAnimal].part}`);
          }
          activeAnimal = null;
          resetAnimalPoses();
        }
      }
      world.step();
      acc -= STEP;
    }

    syncMeshToBody(trackerNode, trackerBody);
    for (const c of clods) {
      if (c.active) syncMeshToBody(c.mesh, c.body);
    }

    if (sensor.isHeld()) {
      const tp = trackerBody.translation();
      room.showHand({ pose: 'grab', x: tp.x, y: tp.y + 0.15, z: tp.z });
    } else {
      room.showHand(null);
    }

    const doneCount = ['mole', 'rabbit', 'earthworm'].filter((id) => Boolean(observed[id])).length;
    const liveSample = activeAnimal ? measuredLandSample(activeAnimal, trialElapsed) : null;
    const liveDistCm = liveSample ? liveSample.distanceCm.toFixed(1) : '0.0';
    paintBoard(`${activeAnimal}|${doneCount}|${sensor.isRecording(activeAnimal)}|${liveDistCm}`, (c, w, h) => {
      c.fillStyle = '#dfead5';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3b594e';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3a32';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'left';
      if (activeAnimal) {
        const spec = LAND_ANIMALS[activeAnimal];
        const peakCm = ((rabbitPeakY - rabbitStart.y) * 100).toFixed(0);
        c.fillText(`${spec.label} 관찰 중 · ${spec.part}`, 24, 56);
        c.fillStyle = '#205b63';
        c.font = 'bold 28px sans-serif';
        c.fillText(
          !sensor.isRecording(activeAnimal) ? '맨눈 관찰 · 움직이는 부위를 살펴보세요.' : activeAnimal === 'rabbit'
            ? `이동 ${liveDistCm} cm · 뛰어오른 높이 ${peakCm} cm`
            : `이동 ${liveDistCm} cm · ${liveSample?.primaryLabel ?? ''}`,
          24, 134,
        );
      } else {
        c.fillText(`숲길·땅속 동물 관찰 (${doneCount} / 3 기록 완료)`, 24, 56);
        c.fillStyle = '#38544c';
        c.font = 'bold 25px sans-serif';
        c.fillText('카메라를 놓고 동물을 눌러 촬영해요.', 24, 134);
      }
    });

    room.setHighlights(partMap, activeAnimal || pointer.getActivePart());
    moleMotion(activeAnimal==='mole'?trialElapsed:now/1000,activeAnimal==='mole'?1:0);
    rabbitMotion(now/1000,Math.max(0,-(rabHindL?.rotation.z??0)));
    reportMotion(room,LAND_ANIMALS,sensor,activeAnimal,liveDistCm,observed,latest);
    room.draw(now,[pointer.getActivePart(),doneCount,sensor.target(),effort],Boolean(activeAnimal || sensor.isHeld()));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView:browseSpecimens(room,onHint,()=>[
      ['토끼',()=>rabbitNode.position,'뒷다리를 굽혔다 펴며 도약해요.',.26,1.28,.217],
      ['두더지',()=>moleNode.position.clone().add(new THREE.Vector3(.09,0,.03)),'옆으로 넓은 앞발의 다섯 발톱으로 흙을 파요.',.66,1.4,.16],
      ['지렁이',()=>wormSegs[7].position.clone().add(wormNode.position),'5배 모형이에요. 굵어진 마디가 땅을 짚어요.',.1,.93,.145],
    ]),
    resetCamera:()=>{room.resetView();onHint?.('전체 관찰대로 돌아왔어요.');},
    triggerAnimal: sensor.trigger,
    setEffort(next) { effort = clamp(next, .8, 1); publish(); },
    resetApparatus() {
      pointer.cancel();
      room.resetView();
      activeAnimal = null;
      resetAnimalPoses();
      moleX = moleStartX;
      moleNode.position.set(moleStartX, 0.34, 0.38);
      tunnelMesh.scale.x = 0.01;
      syncWormSegsInitial();
      rabbitNode.position.set(rabbitStart.x, rabbitStart.y, rabbitStart.z);
      sensor.reset();
      latest=undefined;
      publish();

      for (const c of clods) {
        c.active = false;
        c.mesh.visible = false;
        c.body.setTranslation({ x: -1.8, y: -5, z: 0.36 }, true);
      }
      onHint?.('동물과 카메라를 돌려놨어요. 기록한 이동 거리는 남아요.');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      world.free();
      room.dispose([root, tunnelMesh, ...clods.map((c) => c.mesh)]);
    },
  };
}

// ===========================================================================
// LAB 3: g3-1-animals/water-air — 수면 위와 수면 아래 (생태 수조)
// - Glass aquarium + submerged Fish (tail fin propulsion + bubbles),
//   buoyant Duck (submerged webbed feet paddling + wake rings),
//   airborne Butterfly (flapping wings + lift climb) + fixed video camera.
// ===========================================================================
export async function mountWaterAir3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.3, -0.1, -1.0), new THREE.Vector3(2.3, 2.25, 1.25));
  const room = await createObservationRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 2.8, 8.2), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-animals-water-air.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const tankNode = root.getObjectByName('AquariumTank');
  const fishNode = root.getObjectByName('FishModel');
  const duckNode = root.getObjectByName('DuckModel');
  const bfNode = root.getObjectByName('ButterflyModel');
  const probeNode = root.getObjectByName('FlowSensorTool');

  detailAquarium(fishNode,duckNode,bfNode);
  const dock={x:0,y:.65,z:1.34};
  const display=observationCamera(root,probeNode,'ProbeGrip',dock);
  measuringRail(root,0,.132,.66,3);
  const wakes=wavePool(root,1.031,fluidDetail(3,6,10),2.05);
  const life=[dress(fishNode,'fish'),dress(duckNode,'duck'),dress(bfNode,'butterfly')];
  // Integrate each stroke phase so changing effort does not jump a fin or wing.
  const phase=[0,0,0];

  // Dynamic underwater bubbles for fish & duck wake feedback
  const bubbles = [];
  const bubbleGeo = new THREE.SphereGeometry(0.025, 10, 8);
  const bubbleMat = new THREE.MeshStandardMaterial({ color: '#e6fbff', roughness: 0.1, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(bubbleGeo, bubbleMat);
    m.visible = false;
    room.scene.add(m);
    bubbles.push({ mesh: m, vx: 0, vy: 0, life: 0 });
  }
  let bubbleIdx = 0;

  const targets = [];
  const partMap = {};
  room.preparePart(tankNode, null, targets, partMap);
  room.preparePart(fishNode, 'fish', targets, partMap);
  room.preparePart(duckNode, 'duck', targets, partMap);
  room.preparePart(bfNode, 'butterfly', targets, partMap);
  room.preparePart(probeNode, 'probe', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.98, -1.84, 3.25, 0.70);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.55, 1.45);
  // Tank outer shell collider so dropped probe lands naturally on table or tank rim
  world.createCollider(RAPIER.ColliderDesc.cuboid(2.14, 0.04, 0.65).setTranslation(0, 0.04, 0));

  const probeStart = { x: -1.0, y:.12, z: 1.06 };
  const probeBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(probeStart.x, probeStart.y, probeStart.z)
      .setLinearDamping(0.6)
      .setAngularDamping(1.2)
      .setCcdEnabled(true),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(.18,.113,.088).setMass(.24).setFriction(0.6).setRestitution(0.1), probeBody);

  const starts = {
    fish: new THREE.Vector3(-1.35, 0.56, 0.0),
    duck: new THREE.Vector3(-1.30, 1.03, 0.0),
    butterfly: new THREE.Vector3(-1.35, 1.50, 0.0),
  };
  fishNode.position.copy(starts.fish);
  duckNode.position.copy(starts.duck);
  bfNode.position.copy(starts.butterfly);

  let activeAnimal = null;
  let trialElapsed = 0;
  const observed=Object.fromEntries(Object.entries(initialValue.records??{}).filter(([id,r])=>motionRecorded(id,r)));
  let latest=latestTake(observed,initialValue.lastRecorded);
  let effort = initialValue.effort ?? 1;
  let trialEffort = effort;
  const sensor = installSensor({
    body:probeBody, home:probeStart, part:'probe', specs:WATER_AIR_ANIMALS,
    subjects: () => ({fish:fishNode.position,duck:duckNode.position,butterfly:bfNode.position}),
    busy: () => !!activeAnimal, start:startTrial, onHint,
    dock, display, publish, initialTarget:initialValue.tracking,
  });

  function publish() {
    const ready = ['fish', 'duck', 'butterfly'].every((id) => Boolean(observed[id]));
    onChange?.({
      ...initialValue,
      records: { ...observed }, lastRecorded:latest?.id??null, effort, tracking:sensor.target(),
      ready,
    });
  }

  function startTrial(id) {
    room.showTrial(WATER_AIR_ANIMALS[id].label);
    activeAnimal = id;
    trialElapsed = 0;
    trialEffort = effort;
    fishNode.position.copy(starts.fish);
    duckNode.position.copy(starts.duck);
    bfNode.position.copy(starts.butterfly);
    onHint?.(`${WATER_AIR_ANIMALS[id].label} 관찰 시작! ${WATER_AIR_ANIMALS[id].clue}`);
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetView();onHint?.('시점을 초기화했어요.');},
    ...sensor,
  });

  let frameId = 0;
  let last = performance.now();
  let acc = 0;
  let heave = {offset:0, velocity:0};
  let disposed = false;

  function spawnBubble(x, y, z) {
    const b = bubbles[bubbleIdx++ % bubbles.length];
    b.mesh.visible = true;
    b.mesh.position.set(x, y, z);
    b.vx = -0.35 - Math.random() * 0.25;
    b.vy = 0.28 + Math.random() * 0.25;
    b.life = 1.0;
  }

  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now;
    acc += dt;

    while (acc >= STEP) {
      sensor.step();
      heave = duckHeave(heave.offset, heave.velocity, trialElapsed, activeAnimal === 'duck' ? trialEffort : 0, STEP);
      duckNode.position.y = starts.duck.y + heave.offset;
      if (activeAnimal) {
        trialElapsed += STEP;
        const dur = 2.4;
        const sample = evaluateWaterAirSample(activeAnimal, trialElapsed, trialEffort);
        if (activeAnimal === 'fish') {
          const fx = starts.fish.x + sample.distCm / 100;
          fishNode.position.set(fx, starts.fish.y + Math.sin(trialElapsed * 5) * 0.04, 0);
          if (Math.random() < 0.35) spawnBubble(fx - 0.24, fishNode.position.y, (Math.random() - 0.5) * 0.08);
        } else if (activeAnimal === 'duck') {
          const dx = starts.duck.x + sample.distCm / 100;
          duckNode.position.x = dx;
          if (Math.floor(trialElapsed*5*trialEffort)!==Math.floor((trialElapsed-STEP)*5*trialEffort))
            wakes.emit(dx-.08,.16*Math.sign(Math.sin(14*trialElapsed*trialEffort)));
        } else if (activeAnimal === 'butterfly') {
          bfNode.position.set(
            starts.butterfly.x + sample.distCm / 100,
            starts.butterfly.y + sample.riseCm / 100,
            Math.sin(trialElapsed * 4) * 0.10,
          );
        }
        if (trialElapsed >= dur) {
          if (sensor.finish(activeAnimal)) {
            latest = { ...sample, effort: trialEffort };
            observed[activeAnimal] = latest;
            publish();
            onHint?.(`${WATER_AIR_ANIMALS[activeAnimal].label} 촬영 완료 · ${sample.distCm} cm · ${WATER_AIR_ANIMALS[activeAnimal].part}`);
          }
          activeAnimal = null;
        }
      }
      world.step();
      acc -= STEP;
    }

    // Continuous lifelike articulation (faster during active propulsion trial!)
    const rates=[activeAnimal==='fish'?18*trialEffort:5,
      activeAnimal==='duck'?14*trialEffort:3.2,activeAnimal==='butterfly'?22*trialEffort:7.5];
    for(let i=0;i<3;i++)phase[i]+=dt*rates[i]/[8.6,4.8,15][i];

    const ripple=wakes.tick(dt);
    for (const b of bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt * 0.9;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y = Math.min(1.01, b.mesh.position.y + b.vy * dt);
      b.mesh.visible = b.life > 0;
    }

    syncMeshToBody(probeNode, probeBody);
    if (sensor.isHeld()) {
      const pp = probeBody.translation();
      room.showHand({ pose: 'grab', x: pp.x, y: pp.y + 0.22, z: pp.z });
    } else {
      room.showHand(null);
    }

    const doneCount = ['fish', 'duck', 'butterfly'].filter((id) => Boolean(observed[id])).length;
    const live = activeAnimal ? evaluateWaterAirSample(activeAnimal, trialElapsed, trialEffort) : null;
    paintBoard(`${activeAnimal}|${doneCount}|${sensor.isRecording(activeAnimal)}|${live?.speedCmS ?? 0}`, (c, w, h) => {
      c.fillStyle = '#dfead5';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3b594e';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3a32';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'left';
      if (activeAnimal && live) {
        const spec = WATER_AIR_ANIMALS[activeAnimal];
        c.fillText(`${spec.label} (${spec.medium}) · ${spec.part}`, 24, 54);
        c.fillStyle = '#1d6572';
        c.font = 'bold 28px sans-serif';
        c.fillText(sensor.isRecording(activeAnimal)
          ? `모형 힘 ${live.pushMarks}칸 · 빠르기 초속 ${live.speedCmS} cm`
          : '맨눈 관찰 · 물이나 공기를 미는 모습을 보세요.',24,134);
      } else {
        c.fillText(`물과 공중의 동물 관찰 (${doneCount} / 3 기록 완료)`, 24, 54);
        c.fillStyle = '#38544c';
        c.font = 'bold 25px sans-serif';
        c.fillText('카메라를 놓고 동물을 눌러 촬영해요.', 24, 134);
      }
    });

    room.setHighlights(partMap, activeAnimal || pointer.getActivePart());
    life.forEach((update,i)=>update(phase[i]));
    reportMotion(room,WATER_AIR_ANIMALS,sensor,activeAnimal,live?.distCm,observed,latest);
    room.draw(now,[pointer.getActivePart(),doneCount,sensor.target(),effort],Boolean(activeAnimal || sensor.isHeld() || ripple));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView:browseSpecimens(room,onHint,()=>[
      ['오리',()=>duckNode.position.clone().add(new THREE.Vector3(-.055,-.069,.022)),'물속에서 넓게 펼쳐 물을 미는 발가락 사이 막을 보세요.',1.02,1.56,.144],
      ['물고기',()=>fishNode.position,'꼬리지느러미가 좌우로 물을 밀어요.',-.24,1.4,.177],
      ['나비',()=>bfNode.position,'가슴에 붙은 앞날개와 뒷날개를 보세요.',.24,.79,.195],
    ]),
    resetCamera:()=>{room.resetView();onHint?.('전체 관찰대로 돌아왔어요.');},
    triggerAnimal: sensor.trigger,
    setEffort(next) { effort = clamp(next, .8, 1); publish(); },
    resetApparatus() {
      pointer.cancel();
      room.resetView();
      activeAnimal = null;
      fishNode.position.copy(starts.fish);
      duckNode.position.copy(starts.duck);
      bfNode.position.copy(starts.butterfly);
      sensor.reset();
      latest=undefined;
      publish();

      wakes.clear();
      heave = {offset:0, velocity:0};
      for (const b of bubbles) { b.mesh.visible = false; b.life = 0; }
      onHint?.('수조 동물과 카메라를 돌려놨어요. 기록한 이동 거리는 남아요.');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      bubbleGeo.dispose();
      bubbleMat.dispose();
      world.free();
      room.dispose([root, ...bubbles.map((b) => b.mesh)]);
    },
  };
}

// ===========================================================================
// LAB 4: g3-1-animals/habitats — 서식지에서 온 음성 쪽지 (3대 서식지 디오라마)
// - Full 6-DOF Rapier 3D Fennec Fox, Mountain Goral, Arctic Fox figurines!
// - Drop onto Mountain / Polar Ice / Desert 3D terrain bays -> real gravity drop,
//   bounce, collision, and environmental adaptation feedback!
// ===========================================================================
export async function mountHabitats3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.35, -0.1, -1.2), new THREE.Vector3(2.35, 1.85, 1.35));
  const room = await createObservationRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 4.4, 6.8), fov: 34 });
  const gltf = await loader.loadAsync('/models/g3-animals-habitats.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const board = root.getObjectByName('DioramaBoard');
  const fennecNode = root.getObjectByName('FennecModel');
  const goralNode = root.getObjectByName('GoralModel');
  const arcticNode = root.getObjectByName('ArcticFoxModel');

  detailHabitats(fennecNode,goralNode,arcticNode);
  const life=[dress(fennecNode,'fennec',0,-.149),dress(goralNode,'goral',0,-.179),dress(arcticNode,'arctic',0,-.149)];
  // Crisp biome title signs on back wall of each diorama bay
  function addBaySign(x, title, bg) {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 384, 96);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(4, 4, 376, 88);
    g.fillStyle = '#ffffff';
    g.font = 'bold 42px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(title, 192, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.23), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    sign.position.set(x, 0.92, -1.08);
    room.scene.add(sign);
    return sign;
  }
  const signs = [
    addBaySign(-1.50, '바위산', '#535c66'),
    addBaySign(0.0, '극지방', '#35789c'),
    addBaySign(1.50, '사막', '#b57c30'),
  ];

  const targets = [];
  const partMap = {};
  room.preparePart(board, null, targets, partMap);
  room.preparePart(fennecNode, 'fennec', targets, partMap);
  room.preparePart(goralNode, 'goral', targets, partMap);
  room.preparePart(arcticNode, 'arctic', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.62, -1.84, 3.25, 0.72);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.55, 1.45);

  // Static Diorama Board & bay divider colliders (exact match to Blender mesh!)
  world.createCollider(RAPIER.ColliderDesc.cuboid(2.28, 0.04, 1.13).setTranslation(0, 0.04, 0).setFriction(0.75));
  world.createCollider(RAPIER.ColliderDesc.cuboid(2.22, 0.03, 0.73).setTranslation(0, 0.10, -0.34).setFriction(0.75));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.03, 0.08, 0.74).setTranslation(-0.75, 0.14, -0.34));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.03, 0.08, 0.74).setTranslation(0.75, 0.14, -0.34));
  // Mountain rock ledge collider so Goral physically stands right on the rocky ledge!
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.29, 0.08, 0.23).setTranslation(-1.46, 0.20, -0.18).setFriction(0.88));

  world.createCollider(RAPIER.ColliderDesc.cuboid(.43,.048,.24).setTranslation(0,.177,-.18).setFriction(.28));
  const animalSpecs = [
    { id: 'fennec', habitat: 'desert', label: '사막여우', node: fennecNode, hx: 0.20, hy: 0.15, hz: 0.11, start: { x: -1.15, y: 0.24, z: 0.78 } },
    { id: 'goral', habitat: 'mountain', label: '산양', node: goralNode, hx: 0.20, hy: 0.18, hz: 0.12, start: { x: 0.0, y: 0.27, z: 0.78 } },
    { id: 'arctic', habitat: 'ice', label: '북극여우', node: arcticNode, hx: 0.21, hy: 0.15, hz: 0.13, start: { x: 1.15, y: 0.24, z: 0.78 } },
  ];

  const bodies = {};
  for (const s of animalSpecs) {
    // An invisible grasp volume catches small gaps between feet or wing veins.
    const grip = new THREE.Mesh(new THREE.BoxGeometry(s.hx*1.7,s.hy*1.65,s.hz*1.6), new THREE.MeshBasicMaterial({visible:false}));
    grip.userData.part = s.id;
    s.node.add(grip);
    targets.push(grip);
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(s.start.x, s.start.y, s.start.z)
        .setLinearDamping(0.55)
        .setAngularDamping(1.2)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz).setMass(1.0).setFriction(0.72).setRestitution(0.10),
      b,
    );
    bodies[s.id] = { body: b, spec: s };
  }

  let held = null;
  let placements = {};
  let scouted = new Set(animalSpecs.filter(s=>Array.isArray(initialValue.scouted) &&
    initialValue.scouted.includes(s.habitat) && (!initialValue.placements || initialValue.placements[s.id]===s.habitat)
  ).map(s=>s.habitat));
  for (const s of animalSpecs) {
    if (!scouted.has(s.habitat)) continue;
    placements[s.id] = s.habitat;
    const [x,y,z] = {mountain:[-1.46,.28,-.1],ice:[0,.225,-.16],desert:[1.5,.13,.11]}[s.habitat];
    bodies[s.id].body.setTranslation({x,y:y+s.hy+.01,z}, true);
  }
  let lastClue = '사막여우·산양·북극여우를 들어 알맞은 서식지에 놓아 보세요!';
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.17);

  function publish(note = lastClue) {
    const arr = [...scouted];
    const ready = arr.length === 3;
    onChange?.({
      ...initialValue,
      scouted: arr, placements:{...placements},
      scoutNote: note,
      ready,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetView();onHint?.('시점을 초기화했어요.');},
    checkpoint() {
      const saved={placements:{...placements},scouted:new Set(scouted),lastClue};
      return rewindTable(bodies,()=>{
        held=null;
        ({placements,scouted,lastClue}=saved);
        publish();
        onHint?.('이동을 취소해 동물과 서식지 기록이 돌아왔어요.');
      });
    },
    onItemDown(picked, ray) {
      const entry = bodies[picked.part];
      if (!entry) return;
      delete placements[picked.part];
      if (scouted.delete(entry.spec.habitat)) publish();
      entry.body.setGravityScale(0, true);
      dragPlane.constant = -picked.point.y;
      held = { id: picked.part, offset:planarGrip(picked.point,entry.body.translation()),
        target: new THREE.Vector3().copy(entry.body.translation()).setY(.72) };
      onHint?.(`${entry.spec.label} 모형을 잡았어요. 바위산·극지방·사막 중 알맞은 곳에 놓아 보세요!`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
      if (hit) {
        // Keep feet on the open foreground shelf in front of the raised scenery.
        hit.add(held.offset);
        const x = clamp(hit.x, -2.03, 2.03);
        const back = x < -.75 ? -.13 : x > .75 ? .09 : -.17;
        held.target.set(x, .72, clamp(hit.z, back, .95));
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      const body = bodies[held.id].body;
      body.setLinvel({ x:0, y:0, z:0 },true);
      body.setGravityScale(1,true);
      held = null;
    },
  });

  function checkHabitats() {
    let changed = false;
    for (const s of animalSpecs) {
      if (held?.id === s.id) continue;
      const b = bodies[s.id].body;
      const p = b.translation();
      const v = b.linvel();
      if (Math.hypot(v.x,v.y,v.z) > .1 || p.y > s.hy + .31) continue;
      const bay = habitatAt(p, s.hx, s.hz);
      if (bay !== (placements[s.id] ?? null)) {
        placements[s.id] = bay;
        scouted.delete(s.habitat);
        changed = true;
        if (bay) {
          if (bay === s.habitat) {
            scouted.add(bay);
            lastClue = HABITAT_SPECS[bay].clue;
            onHint?.(`정답! ${lastClue}`);
          } else {
            lastClue = `${s.label} → ${HABITAT_SPECS[bay].label}: ${HABITAT_SPECS[bay].wrongHint}`;
            onHint?.(lastClue);
          }
          changed = true;
        }
      }
    }
    if (changed) publish(lastClue);
  }

  let frameId = 0;
  let last = performance.now();
  let acc = 0;
  let disposed = false;

  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now;
    acc += dt;

    while (acc >= STEP) {
      if (held) {
        const b = bodies[held.id].body;
        pullBodyToward(b, held.target, 18, 6.0);
        dampBodyUpright(b, 0);
      }
      world.step();
      acc -= STEP;
    }

    for (const s of animalSpecs) syncMeshToBody(s.node, bodies[s.id].body);
    checkHabitats();

    if (held) {
      const p = bodies[held.id].body.translation();
      room.showHand({ pose: 'grab', x: p.x, y: p.y + bodies[held.id].spec.hy + 0.08, z: p.z });
    } else {
      room.showHand(null);
    }

    paintBoard(`${scouted.size}|${lastClue}`, (c, w, h) => {
      c.fillStyle = '#dfead5';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3b594e';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3a32';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'left';
      c.fillText(`서식지 관찰 지도  (${scouted.size} / 3 완료)`, 24, 54);
      c.fillStyle = '#255449';
      c.font = 'bold 23px sans-serif';
      c.fillText(lastClue.slice(0, 44), 24, 128);
      if (lastClue.length > 44) c.fillText(lastClue.slice(44, 88), 24, 166);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    life.forEach(update=>update(now/1000));
    room.read(held ? bodies[held.id].spec.label+' · '+HABITAT_SPECS[bodies[held.id].spec.habitat].envText :
      '서식지 '+scouted.size+'/3 · '+(scouted.size===3?'세 동물의 적응을 비교해요':'귀·털·발굽을 살펴보세요'));
    room.draw(now,[pointer.getActivePart(),scouted.size,lastClue],
      !!held || Object.values(bodies).some(({body})=>!body.isSleeping()));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView:browseSpecimens(room,onHint,()=>[
      ['사막여우',()=>fennecNode.position,'큰 귀와 모래에 닿는 발바닥의 털을 살펴보세요.',.46,1.31,.177],
      ['산양',()=>goralNode.position.clone().add(new THREE.Vector3(.056,-.073,.019)),'발굽이 두 갈래로 갈라져 바위를 디뎌요.',1.1,1.29,.131],
      ['북극여우',()=>arcticNode.position,'사막여우보다 귀가 작고 털이 두툼해요.',.49,1.3,.167],
    ]),
    resetCamera:()=>{room.resetView();onHint?.('전체 관찰대로 돌아왔어요.');},
    resetApparatus() {
      pointer.cancel();
      room.resetView();
      held = null;
      placements = {};
      scouted.clear();
      lastClue = '동물을 잡아 알맞은 서식지에 놓아 보세요.';
      publish();
      for (const s of animalSpecs) {
        const b = bodies[s.id].body;
        b.setGravityScale(1, true);
        b.setTranslation(s.start, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      onHint?.('동물들을 앞쪽 받침대로 되돌렸어요.');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      world.free();
      room.dispose([root, ...signs]);
    },
  };
}

// ===========================================================================
// LAB 5: g3-1-animals/invention — 수영 장갑 새 도면 (생체모방 수영 시험 수조)
// - Freely draggable 6-DOF BareHandPaddle & WebbedGlovePaddle (mount into sled socket!)
// - Pull/release the 3D sled handle (with 3D hand contact!) to run a real hydrodynamic
//   water propulsion test driven by Rapier 3D + water drag & splash wake!
// ===========================================================================
export async function mountInvention3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.15, -0.1, -0.95), new THREE.Vector3(2.15, 1.95, 1.35));
  const room = await createObservationRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 2.9, 7.6), fov: 34 });
  const gltf = await loader.loadAsync('/models/g3-animals-invention.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const flumeNode = root.getObjectByName('FlumeTank');
  const sledNode = root.getObjectByName('TestSled');
  const bareNode = root.getObjectByName('BareHandPaddle');
  const webbedNode = root.getObjectByName('WebbedGlovePaddle');
  detailPaddles(bareNode,webbedNode,sledNode);
  const handle = sledNode.getObjectByName('SledHandle');
  const knob = sledNode.getObjectByName('SledKnob');

  const targets = [];
  const partMap = {};
  room.preparePart(flumeNode, null, targets, partMap);
  room.preparePart(sledNode, 'sled', targets, partMap);
  room.preparePart(bareNode, 'bare', targets, partMap);
  room.preparePart(webbedNode, 'webbed', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.66, -1.84, 3.25, 0.72);

  // Water wake droplets behind moving paddle
  const droplets = [];
  const flumeSurface = new THREE.Box3().setFromObject(root.getObjectByName('FlumeWater')).max.y;
  const waves=wavePool(root,flumeSurface,fluidDetail(3,7,12),1.85);
  measuringRail(root,.18,.102,.62,3);
  const poolSize = fluidDetail(7,16,26);
  const dropGeo = new THREE.SphereGeometry(0.024, fluidDetail(6,10,18), fluidDetail(4,7,12));
  const dropMat = new THREE.MeshStandardMaterial({ color: '#d8f9ff', transparent: true, opacity: 0.78, roughness: 0.1 });
  for (let i = 0; i < poolSize; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat);
    m.visible = false;
    room.scene.add(m);
    droplets.push({ mesh: m, vx: 0, vy: 0, life: 0 });
  }
  let dropCursor = 0;

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.45, 1.45);
  // Wooden front paddle rack collider
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.68, 0.025, 0.24).setTranslation(-1.15, 0.025, 0.98).setFriction(0.75));
  // Flume tank base collider
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.94, 0.04, 0.59).setTranslation(0, 0.04, 0));

  const rackStart = {
    bare: { x: -1.45, y: 0.26, z: 0.98 },
    webbed: { x: -0.82, y: 0.26, z: 0.98 },
  };
  const rackRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PI / 2);

  function makePaddleBody(id, node) {
    const st = rackStart[id];
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(st.x, st.y, st.z)
        .setRotation({ x: rackRot.x, y: rackRot.y, z: rackRot.z, w: rackRot.w })
        .setLinearDamping(0.65)
        .setAngularDamping(1.4)
        .setCcdEnabled(true),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 0.215, 0.15).setMass(0.55).setFriction(0.72).setRestitution(0.10), b);
    return { body: b, node, id };
  }

  const paddles = {
    bare: makePaddleBody('bare', bareNode),
    webbed: makePaddleBody('webbed', webbedNode),
  };

  // Real Rapier 1D-rail sliding Test Sled body (moves smoothly along X in the water flume!)
  const sledStartX = -1.32;
  const sledBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(sledStartX, 0, 0)
      .enabledTranslations(true, false, false)
      .enabledRotations(false, false, false)
      .setLinearDamping(0.15)
      .setCcdEnabled(true),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.28, 0.06, 0.18).setTranslation(0, 1.05, 0).setMass(2.0).setFriction(0.05), sledBody);
  // Tank end-stop bumpers for sled
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 0.5, 0.5).setTranslation(-1.72, 1.05, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 0.5, 0.5).setTranslation(1.72, 1.05, 0));

  let mountedId = null;
  let gloveArea = initialValue.setting ?? 250;
  let height = .60;
  let running = false;
  let runTime = 0;
  let lever = null;
  let manual = false;
  let bladeX = 0, bladeTarget = 0, thrust = 0, peakForce = 0;
  function zeroGauge() {
    lever = null;
    height=.60;
    bladeX = bladeTarget = thrust = peakForce = 0;
    sledBody.resetForces(true);
  }
  let records=Object.fromEntries(Object.entries(initialValue.records??{}).filter(([id,r])=>strokeRecorded(id,r)));
  let held = null; // { part, target, plane }

  function updateWebScale() {
    webbedNode.scale.z = gloveArea / 250;
    paddles.webbed.body.collider(0).setHalfExtents({x:.05,y:.215,z:.15 * webbedNode.scale.z});
  }
  updateWebScale();

  function parkPaddleOnRack(id) {
    const p = paddles[id];
    const st = rackStart[id];
    p.body.collider(0).setSensor(false);
    p.body.setGravityScale(1, true);
    p.body.setTranslation(st, true);
    p.body.setRotation({ x: rackRot.x, y: rackRot.y, z: rackRot.z, w: rackRot.w }, true);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  function mountPaddle(id) {
    if (mountedId && mountedId !== id) parkPaddleOnRack(mountedId);
    zeroGauge();
    mountedId = id;
    paddles[id].body.collider(0).setSensor(true);
    running = false;
    runTime = 0;
    sledBody.setTranslation({ x: sledStartX, y: 0, z: 0 }, true);
    sledBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    onHint?.(`${id === 'webbed' ? `물갈퀴 장갑 (${gloveArea} cm²)` : '맨손 (100 cm²)'}을 시험 썰매에 끼웠어요. 손잡이를 왼쪽으로 당겨 물을 저어 보세요!`);
  }
  function publish() {
    const ready = strokeRecorded("bare",records.bare) && strokeRecorded("webbed",records.webbed);
    onChange?.({
      ...initialValue,
      setting: gloveArea, mountedId,
      records: { ...records },
      ready,
    });
  }

  if (initialValue.mountedId==='webbed' || initialValue.mountedId==='bare') mountPaddle(initialValue.mountedId);
  function startStroke(byHand = false) {
    if (running || held) return;
    if (mountedId) room.showTrial(mountedId==='bare'?'맨손':'물갈퀴 장갑');
    if (!mountedId) {
      onHint?.('먼저 맨손이나 물갈퀴 장갑을 끌어 수조 위 썰매에 끼워 주세요!');
      return;
    }
    sledBody.setTranslation({ x: sledStartX, y: 0, z: 0 }, true);
    sledBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    zeroGauge();
    running = true;
    manual = byHand;
    runTime = 0;
    if (manual) return;
    onHint?.(`${mountedId === 'webbed' ? '물갈퀴 장갑' : '맨손'}으로 같은 빠르기로 물을 젓고 있어요!`);
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetView();onHint?.('시점을 초기화했어요.');},
    checkpoint(picked) {
      if (running && (!manual || picked.part !== 'sled')) return;
      const before={mountedId,manual,running,runTime,bladeX,bladeTarget,thrust,peakForce,height,records:{...records}};
      const restore=checkpointBodies([sledBody,paddles.bare.body,paddles.webbed.body]);
      return () => {
        restore();
        held=lever=null;
        ({mountedId,manual,running,runTime,bladeX,bladeTarget,thrust,peakForce,height,records}=before);
        for(const p of Object.values(paddles)) p.body.collider(0).setSensor(mountedId===p.id);
        for(const d of droplets) { d.life=0; d.mesh.visible=false; }
        waves.clear();
        publish();
        onHint?.('취소했어요. 장갑과 썰매를 이전 상태로 돌렸어요.');
      };
    },
    onItemDown(picked, ray) {
      if (running && (!manual || picked.part !== 'sled')) {
        onHint?.('측정이 끝나면 장갑을 바꿔 끼울 수 있어요.');
        return {cursor:'hover'};
      }
      if (picked.part === 'sled') {
        if (!mountedId) { startStroke(); return { cursor: 'hover' }; }
        if (!manual || !running) startStroke(true);
        lever = { plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -picked.point.y),
          x: picked.point.x, initial: bladeX };
        onHint?.('왼쪽으로 당겨 물을 밀고 오른쪽으로 되돌리세요. 빠르게 젓거나 천천히 저어 보세요.');
        return { cursor: 'pull' };
      }
      if (picked.part === 'bare' || picked.part === 'webbed') {
        if (mountedId === picked.part) { mountedId = null; running = false; zeroGauge(); }
        const p = paddles[picked.part];
        p.body.collider(0).setSensor(false);
        p.body.setGravityScale(0, true);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -picked.point.y);
        const start = p.body.translation();
        held = { part: picked.part, target: new THREE.Vector3(start.x,.68,start.z),
          offset:planarGrip(picked.point,start), plane };
        onHint?.(`${picked.part === 'webbed' ? '물갈퀴 장갑' : '맨손'}을 잡았어요. 수조 위 빨간 썰매에 가까이 놓으면 끼워져요!`);
        return { cursor: 'grab' };
      }
    },
    onItemMove(mode, ray) {
      if (lever) {
        const hit = ray.ray.intersectPlane(lever.plane, new THREE.Vector3());
        if (hit) bladeTarget = clamp(lever.initial + hit.x - lever.x, -.38, 0);
        return 'pull';
      }
      if (!held) return 'idle';
      const hit = ray.ray.intersectPlane(held.plane, new THREE.Vector3());
      if (hit) {
        hit.add(held.offset);
        held.target.set(clamp(hit.x, -1.9, 1.9), 0.68, clamp(hit.z, -0.5, 1.15));
      }
      return 'grab';
    },
    onItemUp() {
      if (lever) { lever = null; return; }
      if (!held) return;
      const id = held.part;
      const pos = held.target;
      const sp = sledBody.translation();
      held = null;
      if (Math.abs(pos.x - sp.x) < .38 && Math.abs(pos.z - sp.z) < .52) {
        mountPaddle(id);
      } else {
        parkPaddleOnRack(id);
        onHint?.('썰매와 멀어서 끼워지지 않았어요. 빨간 다리 위에 놓아 주세요.');
      }
      publish();
    },
  });

  let frameId = 0;
  let last = performance.now();
  let acc = 0;
  let disposed = false;

  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now;
    acc += dt;

    while (acc >= STEP) {
      if (held) {
        const b = paddles[held.part].body;
        pullBodyToward(b, held.target, 18, 6.0);
        dampBodyUpright(b, 0);
      }

      sledBody.resetForces(true);
      const vx = sledBody.linvel().x;
      thrust = 0;
      if (running && mountedId) {
        runTime += STEP;
        const areaCm2 = mountedId === 'bare' ? 100 : gloveArea;
        // Automatic comparisons use a triangular stroke at 1 m/s. The return
        // stroke lifts the blade. Manual movement follows the dragged lever.
        if (!manual) ({x:bladeTarget,height}=motorStroke(runTime));
        const shift = clamp(bladeTarget - bladeX, -1.8 * STEP, 1.8 * STEP);
        bladeX += shift;
        // The swinging link takes time to lift the fingers clear of the water.
        if(manual) height += clamp((shift>0 ? 1.02 : .60)-height,-3.8*STEP,3.8*STEP);
        const wetFraction=clamp((flumeSurface-height+.205)/.285,0,1);
        thrust=bladeLoad(areaCm2,-shift/STEP,vx,wetFraction);
        peakForce = Math.max(peakForce, thrust);
        if (runTime >= 3.2 || sledBody.translation().x > 1.38) {
          running = false;
          lever = null;
          thrust = 0;
          const distanceCm = Math.round((sledBody.translation().x - sledStartX) * 100);
          const pushMarks = Number((peakForce / 2.5).toFixed(1));
          if (pushMarks > 0 && distanceCm > 0) {
            records[mountedId] = { areaCm2, pushMarks, distanceCm, manual };
            publish();
            onHint?.(`측정 완료! 가장 큰 힘 ${pushMarks}칸, 이동 거리 ${distanceCm} cm`);
          } else onHint?.('손잡이를 왼쪽으로 당겨 물을 밀어 보세요.');
        }
      }
      const drag = 3.2 * vx * Math.abs(vx);
      if (running) sledBody.addForce({ x: thrust - drag, y: 0, z: 0 }, true);
      else sledBody.setLinvel({ x: 0, y: 0, z: 0 }, true); // rail brake

      // Pin mounted paddle cleanly beneath the moving test sled with paddling sweep!
      if (mountedId) {
        const sp = sledBody.translation();
        const sweep = bladeX + .19;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sweep);
        const pb = paddles[mountedId].body;
        pb.setGravityScale(0, true);
        pb.setTranslation({ x: sp.x + sweep, y: height, z: 0 }, true);
        pb.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
        pb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        pb.setAngvel({ x: 0, y: 0, z: 0 }, true);
        if (thrust > .2 && Math.random() < 0.42) {
          const d = droplets[dropCursor++ % droplets.length];
          d.mesh.visible = true;
          d.mesh.position.set(sp.x+sweep-.04,flumeSurface,(Math.random()-.5)*.22);
          d.vx = -0.65 - Math.random() * 0.45;
          d.vy = .78 + Math.random() * .58;
          d.life = 2*d.vy/9.81;
        }
      }

      world.step();
      acc -= STEP;
    }

    sledNode.position.set(sledBody.translation().x, 0, 0);
    handle.position.x = knob.position.x = mountedId ? bladeX + .19 : 0;
    for (const p of Object.values(paddles)) syncMeshToBody(p.node, p.body);

    const ripple=waves.tick(dt);
    for (const d of droplets) {
      if (d.life <= 0) continue;
      const flight = Math.min(dt,d.life);
      d.life -= flight;
      d.mesh.position.x += d.vx * flight;
      d.mesh.position.y += d.vy * flight - 4.905 * flight**2;
      d.vy -= 9.81 * flight;
      d.mesh.scale.y = .82 + Math.abs(d.vy)*.32;
      if (d.life<=0) waves.emit(d.mesh.position.x,d.mesh.position.z);
      d.mesh.visible = d.life > 0 && Math.abs(d.mesh.position.x)<1.85;
    }

    if (held) {
      const hp = paddles[held.part].body.translation();
      room.showHand({ pose: 'grab', x: hp.x, y: hp.y + 0.22, z: hp.z });
    } else if (running && manual && lever) {
      const sp = sledBody.translation();
      room.showHand({ pose: 'push', x: sp.x + knob.position.x, y: 1.18, z: 0.02, yaw: -PI / 2 });
    } else {
      room.showHand(null);
    }

    const sp = sledBody.translation();
    const liveDistCm = Math.round((sp.x - sledStartX) * 100);
    const area = mountedId === 'webbed' ? gloveArea : 100;
    const gauge = (thrust / 2.5).toFixed(1);
    paintBoard(`${gauge}|${mountedId}|${gloveArea}|${liveDistCm}|${Boolean(records.bare)}|${Boolean(records.webbed)}`, (c, w, h) => {
      c.fillStyle = '#dfead5';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3b594e';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3a32';
      c.font = 'bold 28px sans-serif';
      c.textAlign = 'left';
      c.fillText(
        mountedId
          ? `장착: ${mountedId === 'webbed' ? '물갈퀴 장갑' : '맨손'} (${area} cm²)`
          : '장갑이나 맨손을 끌어 빨간 썰매에 끼워 주세요',
        24, 52,
      );
      c.fillStyle = '#1c6472';
      c.font = 'bold 28px sans-serif';
      c.fillText(
        mountedId ? `물 미는 힘 ${gauge}칸 · 나아간 거리 ${liveDistCm} cm` : '시험 대기 중',
        24, 134,
      );
    });

    room.setHighlights(partMap, pointer.getActivePart());
    const areaLabel=mountedId==='bare'?'맨손':'장갑';
    const gaugeText=area+' cm² · '+(running?'현재 '+gauge:'최대 '+(peakForce/2.5).toFixed(1))+'칸 · '+liveDistCm+' cm';
    room.read(mountedId ? areaLabel+' '+gaugeText : '손잡이를 당기거나 모터로 빠르기를 맞춰요', label=>{
      const id=label==='맨손'?'bare':'webbed';
      if (mountedId===id) return gaugeText;
      const record=records[id];
      return record ? '기록 '+record.areaCm2+' cm² · '+record.pushMarks+'칸 · '+record.distanceCm+' cm'
        : (id==='bare'?100:gloveArea)+' cm² · 시험 전';
    });
    room.draw(now,[pointer.getActivePart(),mountedId,gloveArea,liveDistCm,bladeX,height,...Object.values(paddles).map(p=>
      [...p.node.position,...p.node.quaternion].map(v=>v.toFixed(4)))],
      Boolean(held || running || ripple || droplets.some(d=>d.life>0)),false);
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView:browseSpecimens(room,onHint,()=>['webbed','bare'].map(id=>{
      const grip=paddles[id].node, mounted=id===mountedId;
      return [id==='webbed'?'물갈퀴 장갑':'맨손',
        ()=>grip.localToWorld(new THREE.Vector3(0,-.067,0)),
        id==='webbed'?'손가락 사이 막이 물을 미는 넓이를 늘려요.':'손가락 사이로 물이 빠져나갈 수 있어요.',
        mounted ? (grip.position.x>0 ? -1.53 : 1.53) : .04, mounted ? 1.48 : 1.24,.139];
    })),
    resetCamera:()=>{room.resetView();onHint?.('전체 관찰대로 돌아왔어요.');},
    setGloveArea(area) {
      pointer.cancel();
      gloveArea = clamp(area, 150, 350);
      if (mountedId === 'webbed') {
        const interrupted=running;
        mountPaddle(mountedId);
        waves.clear();
        for (const d of droplets) { d.mesh.visible=false; d.life=0; }
        onHint?.((interrupted?'측정을 멈췄어요. ':'')+gloveArea+' cm²로 바꿨어요. 새 넓이로 다시 저어 보세요.');
      }
      updateWebScale();
      publish();
    },
    startStroke,
    resetApparatus() {
      pointer.cancel();
      room.resetView();
      running = false;
      runTime = 0;
      parkPaddleOnRack('bare');
      parkPaddleOnRack('webbed');
      mountedId = held = null;
      waves.clear();
      zeroGauge();
      sledBody.setTranslation({x:sledStartX,y:0,z:0},true);
      sledBody.setLinvel({x:0,y:0,z:0},true);
      for (const d of droplets) { d.mesh.visible = false; d.life = 0; }
      publish();
      onHint?.('썰매와 장갑을 돌려놨어요. 측정 기록은 남아 있어요.');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      dropGeo.dispose();
      dropMat.dispose();
      world.free();
      room.dispose([root, ...droplets.map((d) => d.mesh)]);
    },
  };
}
