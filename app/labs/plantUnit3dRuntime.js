import { exhibitMesh } from './toolModel.js';
import { placeHand, planarGrip } from './surfaceGrip.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';
import { elapsedSeconds, formatDays } from './frameTime.js';
// Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 1 Unit 3 (`g3-1-plants`, 식물의 생활).
// Uses verified createLabCameraRig(canvas, envelope, ...) framing, Blender 3D hand contact,
// real-photo leaf magnifier loupe, cantilever stem bending, buoyancy pond layers, 7-day desert transpiration,
// and Rapier 3D burdock-hook breakaway tension testing.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  LEAF_SPECIMENS,
  POND_PLANTS,
  evaluateDesertWater, desertObservationClock, desertScaleUnderPot, desertScaleReadings, DESERT_DRY_MASS_G, DESERT_SCALE_TOP,
  evaluateFastenerPull, FASTENER_BENCH, fastenerPadFits,
  evaluateLeafInspection,
  pondLift, POND_LEVELS, pondCarryTarget,
  evaluateStemWindPair, stemWindMatch, windAtStem,
} from '../physics/plantUnit3d.js';
import { createLabCameraRig } from './labCamera3d.js';
import { detailLeaves, detailField, detailPond, detailDesert, detailFastener } from './plantModelDetails.js';
import { leafInTray, pondCurrentForce, desertCanCompare } from '../physics/plantUnit3d.js';
import { bindPointerController } from './labDragController.js';
import { benchRenderer, liveInstrument, closeView, checkpointBodies } from './benchTools.js';
import { preloadSpecimens } from './specimenPhotos.js';
import { wavePool } from './fieldInstruments.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { meanHumidity, waterRecordValid, pondObservation, plantReady } from '../physics/plantEvidence.js';

const loader = new GLTFLoader();
const STEP = 1 / 60;
const PI = Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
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

function greenhouseTileTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a4b8a6';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#738b78';
  g.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 64;
    for (let x = -64; x < 576; x += 128) {
      g.fillStyle = ((row + Math.floor(x / 128)) % 2 === 0) ? '#b7cab7' : '#a9bda9';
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

function addTableBounds(world, halfW = 3.2, halfD = 1.6) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 0.12, halfD + 1.0).setTranslation(0, -0.12, 0).setFriction(0.68).setRestitution(0.10));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.5, halfD + 1.0).setTranslation(-halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.5, halfD + 1.0).setTranslation(halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.5, 0.12).setTranslation(0, 2.2, -halfD));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.5, 0.12).setTranslation(0, 2.2, halfD));
}

async function createBotanyRoom(canvas, envelope, camOptions = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#778f7f');

  const cameraRig = createLabCameraRig(canvas, envelope, {
    direction: camOptions.direction ?? new THREE.Vector3(0.2, 3.8, 7.6),
    fov: camOptions.fov ?? 34,
    padding: camOptions.padding ?? 1.01, minZoom:.046, minAzimuth:-1.72, maxAzimuth:1.72,
  });
  const camera = cameraRig.camera;
  const output=liveInstrument(canvas);
  const render=benchRenderer(renderer,scene,camera);
  const signs=[];
  let focus=null;
  const resetCamera=()=>{focus=null;cameraRig.reset();};
  function views(onHint, list, before) {
    let next=0;
    return ()=>{
      before?.();
      const index=next++%list.length;
      const [label,position,note,zoom=.21,polar=1.16,azimuth=.17,read]=list[index];
      const p=position();
      closeView(cameraRig,p.x,p.y,p.z,typeof zoom==='function'?zoom():zoom,typeof polar==='function'?polar():polar);
      cameraRig.setView({azimuth:typeof azimuth==='function' ? azimuth():azimuth});
      focus={label,position,point:p.clone(),read,index};
      onHint?.(label+' · '+note);
    };
  }
  function draw(text,key,active=false) {
    for(const sign of signs) sign.visible=!focus;
    if(focus) {
      const p=focus.position();
      if(p.distanceToSquared(focus.point)>1e-9) {
        cameraRig.setView({targetWorld:p});
        focus.point.copy(p);
      }
    }
    output(focus?focus.label+' · '+(focus.read?.()??text):text);
    render(key,active);
  }

  scene.add(new THREE.HemisphereLight('#f9fcf2', '#6a8272', 1.28));
  const key = new THREE.DirectionalLight('#fff8ea', 1.68);
  key.position.set(4.5, 7.2, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(canvas.clientWidth<660?1024:2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 22;
  key.shadow.camera.left = -5.5;
  key.shadow.camera.right = 5.5;
  key.shadow.camera.top = 4.5;
  key.shadow.camera.bottom = -4.5;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const fill = new THREE.DirectionalLight('#d7eef6', 0.58);
  fill.position.set(-4.2, 3.2, 3.8);
  scene.add(fill);

  const woodTex = woodTexture();
  const tileTex = greenhouseTileTexture();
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

  const handGltf = await loader.loadAsync('/models/g3-force-hand.glb');
  const handRoot = handGltf.scene;
  handRoot.visible = false;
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
    if (!spec) { handRoot.visible = false; return; }
    handRoot.visible = true;
    const pose = spec.pose || 'grab';
    for (const [k, node] of Object.entries(handPoses)) {
      if (node) node.visible = k === pose;
    }
    placeHand(canvas, handRoot, spec);
  }

  const owned = [bench, wall, handRoot];
  const ownedTex = [woodTex, tileTex];

  function createWallBoard(x, y, z, width = 3.1, height = 0.74) {
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 512; boardCanvas.height = 150;
    const ctx = boardCanvas.getContext('2d');
    ctx.scale(512/768,150/224);
    const tex = new THREE.CanvasTexture(boardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    ownedTex.push(tex);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: '#345244', roughness: 0.55, metalness: 0.25 }),
    );
    frame.position.set(x, y, z);
    frame.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, 0, 0.045);
    frame.add(face);
    outside?.supportFieldSign(frame,width,height);
    signs.push(frame);
    scene.add(frame);
    owned.push(frame);
    let lastKey = '';
    return function paint(keyStr, drawFn) {
      if (keyStr === lastKey) return;
      lastKey = keyStr;
      drawFn(ctx, 768, 224);
      tex.needsUpdate = true;
    };
  }

  function preparePart(obj, partName, targets, partMap) {
    if (!obj) return;
    obj.traverse((child) => {
      if (!child.isMesh || !child.visible) return;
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
        if (child.material?.emissive) {
          child.material = child.material.clone();
          partMap[partName].push(child.material);
        }
      }
    });
  }

  function setHighlights(partMap, activePart) {
    for (const [name, mats] of Object.entries(partMap)) {
      const on = name === activePart;
      for (const mat of mats) {
        mat.emissive.set(on ? '#29573f' : '#000000');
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
    render.dispose();
    leaveField?.();
    cameraRig.dispose();
    ro.disconnect();
    for (const obj of [...owned, ...extraRoots]) {
      obj?.traverse?.((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          ms.forEach((m) => m.dispose());
        }
      });
    }
    ownedTex.forEach((t) => t.dispose());
    renderer.dispose();
  }

  return { renderer, scene, camera, cameraRig, ownedTex, views, draw, resetCamera, viewIndex:()=>focus?.index, createWallBoard, preparePart, setHighlights, showHand, dispose };
}

function poseKey(bodies) {
  return Object.values(bodies).map(({body})=>{
    const p=body.translation(), q=body.rotation();
    return [p.x,p.y,p.z,q.x,q.y,q.z,q.w].map(n=>Math.round(n*5000)).join(',');
  });
}

function cancelDrag(bodies, restore, onHint) {
  const rewind=checkpointBodies(Object.values(bodies).map(b=>b.body));
  return ()=>{
    rewind();
    restore();
    onHint?.('조작을 취소했어요. 직전 상태로 돌아왔어요.');
  };
}

// ===========================================================================
// LAB 1: g3-1-plants/leaves — 잎 도감의 빈 칸 (물길 정원 잎 분류대)
// ===========================================================================
export async function mountLeaves3D(canvas, { initialValue = {}, onChange, onHint, onHandMode, onInspect }) {
  const photoReady=preloadSpecimens(LEAF_SPECIMENS,onHint);
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.05, -0.1, -1.2), new THREE.Vector3(2.05, 1.8, 1.25));
  const room = await createBotanyRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 4.3, 6.2), fov: 34 });
  const gltf = await loader.loadAsync('/models/g3-plants-leaves.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  detailLeaves(root,room.ownedTex);
  const smoothTray = root.getObjectByName('SmoothTray');
  const teethTray = root.getObjectByName('SerratedTray');
  const leafNodes = {
    A: root.getObjectByName('LeafA'),
    B: root.getObjectByName('LeafB'),
    C: root.getObjectByName('LeafC'),
    D: root.getObjectByName('LeafD'),
  };
  const magNode = root.getObjectByName('MagnifierTool');
  smoothTray.position.set(-1.02, 0, -0.42);
  teethTray.position.set(1.02, 0, -0.42);

  function addPlaque(tray, text, bg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(4, 4, 504, 88);
    g.fillStyle = '#ffffff'; g.font = 'bold 38px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.20), new THREE.MeshBasicMaterial({ map: tex }));
    p.position.set(0, 0.088, 0.535);
    p.rotation.x = -0.14;
    tray.add(p);
  }
  addPlaque(smoothTray, '매끈한 가장자리', '#1f6f52');
  addPlaque(teethTray, '톱니 모양 가장자리', '#8c5b2f');

  const targets = [];
  const partMap = {};
  room.preparePart(smoothTray, null, targets, partMap);
  room.preparePart(teethTray, null, targets, partMap);
  for (const id of ['A', 'B', 'C', 'D']) room.preparePart(leafNodes[id], id, targets, partMap);
  room.preparePart(magNode, 'magnifier', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.24, -1.84, 3.15, 0.76);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.35, 1.35);
  for (const tx of [-1.02, 1.02]) {
    const tb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(tx, 0, -0.42));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.025, 0.525).setTranslation(0, 0.025, 0).setFriction(0.72), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.055, 0.03).setTranslation(0, 0.075, -0.495), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.045, 0.03).setTranslation(0, 0.065, 0.495), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.03, 0.055, 0.47).setTranslation(-0.72, 0.075, 0), tb);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.03, 0.055, 0.47).setTranslation(0.72, 0.075, 0), tb);
  }

  const specs = [
    { id: 'A', node: leafNodes.A, hx: 0.14, hy: 0.025, hz: 0.18, start: { x: -1.20, y: 0.06, z: 0.65 }, mass: 0.35 },
    { id: 'B', node: leafNodes.B, hx: 0.14, hy: 0.025, hz: 0.19, start: { x: -0.42, y: 0.06, z: 0.65 }, mass: 0.35 },
    { id: 'C', node: leafNodes.C, hx: 0.15, hy: 0.025, hz: 0.17, start: { x:  0.42, y: 0.06, z: 0.65 }, mass: 0.35 },
    { id: 'D', node: leafNodes.D, hx: 0.15, hy: 0.025, hz: 0.19, start: { x:  1.20, y: 0.06, z: 0.65 }, mass: 0.35 },
    { id: 'magnifier', node: magNode, hx: 0.19, hy: 0.035, hz: 0.28, start: { x: 0.0, y: 0.06, z: 0.14 }, mass: 0.8 },
  ];
  const bodies = {};
  for (const s of specs) {
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(s.start.x, s.start.y, s.start.z).setLinearDamping(0.6).setAngularDamping(1.3).setCcdEnabled(true),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz).setMass(s.mass).setFriction(0.7).setRestitution(0.08), b);
    bodies[s.id] = { body: b, spec: s };
  }

  let held = null;
  let sorted = { ...(initialValue.leavesSorted ?? {}) };
  let inspected = new Set(Object.keys(LEAF_SPECIMENS).filter(id=>initialValue.inspectedLeaves?.includes(id)));
  let lastLeaf=null, focusTime=0;
  // Match a saved sorting record when a learner returns to this activity.
  for (const [index,id] of Object.keys(LEAF_SPECIMENS).entries()) {
    if (!['smooth','teeth'].includes(sorted[id])) continue;
    const tx = sorted[id] === 'smooth' ? -1.02 : 1.02;
    bodies[id].body.setTranslation({ x: tx + (index - 1.5) * .34, y: .078, z: -.42 }, true);
  }
  let activeInspectId = null;
  let placedInspection = null;
  let magScale = initialValue.setting ?? 3;
  let lastWrong = '';
  // Map the pointer to the support plane. Lifting the hand must not move its shadow.
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.055);
  const lensCenter = new THREE.Vector3();
  const shadow = new THREE.Mesh(new THREE.RingGeometry(.17,.186,48),
    new THREE.MeshBasicMaterial({color:'#126c56',side:THREE.DoubleSide}));
  shadow.rotation.x = -PI/2;
  root.add(shadow);

  function publish(note = '') {
    const allOk = ['A', 'B', 'C', 'D'].every((id) => inspected.has(id) && sorted[id] === LEAF_SPECIMENS[id].tray);
    onChange?.({
      ...initialValue,
      setting: magScale,
      leavesSorted: { ...sorted },
      inspectedLeaves: [...inspected],
      ready: allOk,
      leafNote: note,
    });
  }

  function inspectionUnderLens() {
    const lens = magNode.getObjectByName('MagLens').getWorldPosition(lensCenter);
    let nearest = null;
    let nearestDistance = .175;
    for (const id of Object.keys(LEAF_SPECIMENS)) {
      const leaf = bodies[id].body.translation();
      if (lens.y < leaf.y + .008) continue;
      const dx = lens.x - leaf.x, dz = lens.z - leaf.z;
      const distance = Math.hypot(dx, dz);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = { id, offsetX: clamp(dx / 0.30, -1, 1), offsetY: clamp(dz / 0.30, -1, 1) };
      }
    }
    return nearest;
  }

  function updateInspection(dt=0) {
    const sample = held?.id === 'magnifier' || placedInspection ? inspectionUnderLens() : null;
    if(sample?.id!==lastLeaf) {lastLeaf=sample?.id;focusTime=0;}
    if(sample) focusTime+=dt;
    if (photoReady(sample && focusTime>=.15 ? sample.id : null)) {
      onInspect?.({ ...evaluateLeafInspection(sample.id, magScale), offsetX: sample.offsetX, offsetY: sample.offsetY });
      if (sample.id !== activeInspectId) {
        activeInspectId = sample.id;
        if (!inspected.has(sample.id)) {
          inspected.add(sample.id);
          publish(lastWrong);
        }
        onHint?.(`돋보기 관찰 · ${LEAF_SPECIMENS[sample.id].label}: ${LEAF_SPECIMENS[sample.id].clue}`);
      }
    } else if (activeInspectId !== null) {
      activeInspectId = null;
      onInspect?.(null);
    }
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetCamera();onHint?.('시점을 초기화했어요.');},
    checkpoint() {
      const saved={sorted:{...sorted},inspected:new Set(inspected),placedInspection,lastWrong};
      return cancelDrag(bodies,()=>{
        held=activeInspectId=lastLeaf=null;
        focusTime=0;
        photoReady(null,true);
        onInspect?.(null);
        ({sorted,inspected,placedInspection,lastWrong}=saved);
        publish(lastWrong);
      },onHint);
    },
    onItemDown(picked, ray) {
      const entry = bodies[picked.part];
      if (!entry) return;
      if (picked.part === 'magnifier' || placedInspection?.id === picked.part) placedInspection = null;
      if (picked.part==='magnifier' && room.viewIndex()!=null) room.resetCamera();
      entry.body.setGravityScale(0, true);
      const liftY = picked.part === 'magnifier' ? 0.38 : 0.44;
      const pos = entry.body.translation();
      dragPlane.constant = -picked.point.y;
      const hit=picked.point;
      held = { id: picked.part, target: new THREE.Vector3(pos.x, liftY, pos.z),
        dx: pos.x-hit.x, dz: pos.z-hit.z, clearance:new THREE.Vector3(pos.x,liftY,pos.z),
        lifting:picked.part==='magnifier' };
      if (sorted[held.id]) {
        delete sorted[held.id];
        lastWrong = '';
        publish();
      }
      onHint?.(picked.part === 'magnifier'
        ? '돋보기를 잎 위에 놓고 다이얼을 돌려 보세요!'
        : `${LEAF_SPECIMENS[picked.part].label}을 들어 가장자리에 맞는 상자에 넣어 보세요.`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
      if (hit) held.target.set(clamp(hit.x + held.dx, -1.9, 1.9), held.target.y, clamp(hit.z + held.dz, -1.05, 1.05));
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      if (held.id === 'magnifier') placedInspection = inspectionUnderLens();
      bodies[held.id].body.setLinvel({x:0,y:0,z:0}, true);
      bodies[held.id].body.setGravityScale(1, true);
      held = null;
    },
  });

  function checkTrays() {
    let changed = false;
    for (const id of ['A', 'B', 'C', 'D']) {
      if (held?.id === id) continue;
      const b = bodies[id].body;
      const p = b.translation();
      const v = b.linvel();
      const {hx} = bodies[id].spec;
      const next = leafInTray(p, Math.hypot(v.x, v.y, v.z), hx, .225);
      if (next !== (sorted[id] ?? null)) {
        if (next) {
          sorted[id] = next;
          if (next === LEAF_SPECIMENS[id].tray) {
            lastWrong = '';
            onHint?.(`${LEAF_SPECIMENS[id].label}을 바르게 분류했어요!`);
          } else {
            lastWrong = `${LEAF_SPECIMENS[id].label}: 돋보기로 잎 가장자리를 다시 살펴보세요!`;
            onHint?.(lastWrong);
          }
        } else {
          delete sorted[id];
        }
        changed = true;
      }
    }
    if (changed) publish(lastWrong);
  }

  let frameId = 0, last = performance.now(), acc = 0, disposed = false;
  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now; acc += dt;
    while (acc >= STEP) {
      if (held) {
        const b = bodies[held.id].body;
        if(held.lifting && b.translation().y>.21) held.lifting=false;
        pullBodyToward(b, held.lifting?held.clearance:held.target, 28, 8);
        dampBodyUpright(b, 0);
      }
      world.step();
      acc -= STEP;
    }
    for (const s of specs) syncMeshToBody(s.node, bodies[s.id].body);

    updateInspection(dt);
    shadow.visible = Boolean(held);
    if (held) {
      const p = bodies[held.id].body.translation();
      shadow.position.set(p.x,.061,p.z-(held.id === 'magnifier' ? .12 : 0));
    }
    checkTrays();
    if (held) {
      const p = bodies[held.id].body.translation();
      room.showHand({ pose: 'grab', x: p.x, y: p.y + bodies[held.id].spec.hy + 0.08, z: p.z + (held.id === 'magnifier' ? 0.22 : 0) });
    } else room.showHand(null);

    const okCount = ['A', 'B', 'C', 'D'].filter((id) => inspected.has(id) && sorted[id] === LEAF_SPECIMENS[id].tray).length;
    paintBoard(`${activeInspectId}|${okCount}|${lastWrong}`, (c, w, h) => {
      c.fillStyle = '#e0ecd6'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#365848'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3d2f'; c.font = 'bold 36px sans-serif'; c.textAlign = 'left';
      c.fillText(`잎 가장자리 분류대  (분류 완료: ${okCount} / 4)`, 24, 58);
      c.fillStyle = lastWrong ? '#a33c20' : '#325847'; c.font = 'bold 32px sans-serif';
      c.fillText(lastWrong || '돋보기로 가장자리를 살펴보고 나눠 보세요.', 24, 151, 718);
    });
    room.setHighlights(partMap, activeInspectId || pointer.getActivePart());
    room.draw('사진 '+inspected.size+'/4 · 관찰 후 분류 '+okCount+'/4 · '+magScale+'배',
      [pointer.getActivePart(),activeInspectId,okCount,lastWrong,magScale,...poseKey(bodies)],!!held);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera:room.resetCamera,
    closeView:room.views(onHint,Object.values(LEAF_SPECIMENS).map(({id,label,clue})=>[
      label,()=>leafNodes[id].position,clue,.136,.31,.03,
      ()=> (inspected.has(id)?'사진 관찰함':'사진 관찰 전')+' · '+(sorted[id]===LEAF_SPECIMENS[id].tray?'분류 완료':sorted[id]?'분류 확인 필요':'분류 전'),
    ]),()=>{
      // The stationary loupe is a separate instrument from the 3D close view.
      placedInspection=activeInspectId=lastLeaf=null;
      focusTime=0;
      photoReady(null,true);
      onInspect?.(null);
    }),
    setMagnification(scale) { magScale = clamp(scale, 2, 5); updateInspection(); publish(lastWrong); },
    resetApparatus() {
      pointer.cancel();
      room.resetCamera();
      held = null; sorted = {}; lastWrong = '';
      photoReady(null,true); lastLeaf=null; focusTime=0;
      onHint?.('관찰한 사진은 남기고 잎을 처음 자리로 옮겼어요.');
      placedInspection = null; activeInspectId = null; onInspect?.(null);
      for (const s of specs) {
        const b = bodies[s.id].body;
        b.setGravityScale(1, true);
        b.setTranslation(s.start, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      publish();
    },
    dispose() { disposed = true; cancelAnimationFrame(frameId); pointer.dispose(); world.free(); room.dispose([root]); },
  };
}

// ===========================================================================
// LAB 2: g3-1-plants/field — 숲가 길의 두 줄기 (소나무 목질 vs 민들레 초본 + 바람발생기)
// ===========================================================================
export async function mountField3D(canvas, { initialValue = {}, onChange, onHint, onHandMode, onWindReadout }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.15, -0.1, -1.05), new THREE.Vector3(2.15, 2.05, 1.25));
  const room = await createBotanyRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 2.7, 7.6), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-plants-field.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const power = detailField(root);
  const bedNode = root.getObjectByName('FieldBed');
  const pineNode = root.getObjectByName('PineModel');
  const dandNode = root.getObjectByName('DandelionModel');
  const blowerNode = root.getObjectByName('WindBlowerTool');
  const pineStem = pineNode.getObjectByName('PineStemPivot');
  const dandSeg1 = dandNode.getObjectByName('DandSeg1');
  const dandSeg2 = dandNode.getObjectByName('DandSeg2');
  const dandSeg3 = dandNode.getObjectByName('DandSeg3');
  const fanRotor = blowerNode.getObjectByName('FanRotor');

  pineNode.position.set(-0.55, 0.60, 0);
  dandNode.position.set(0.75, 0.60, 0);

  // Subtle animated wind-stream ribbons when blower runs
  const ribbons = [];
  const ribGeo = new THREE.BoxGeometry(0.32, 0.014, 0.014);
  const ribMat = new THREE.MeshBasicMaterial({ color: '#e6f9ff', transparent: true, opacity: 0.72 });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ribGeo, ribMat);
    m.visible = false;
    room.scene.add(m);
    ribbons.push({ mesh: m, phase: i / 8 });
  }

  const targets = [];
  const partMap = {};
  room.preparePart(bedNode, null, targets, partMap);
  room.preparePart(pineNode, 'pine', targets, partMap);
  room.preparePart(dandNode, 'dandelion', targets, partMap);
  room.preparePart(blowerNode, 'blower', targets, partMap);
  power.userData.part = 'power';
  const socket = new THREE.Mesh(new THREE.RingGeometry(.197,.215,48),
    new THREE.MeshBasicMaterial({color:'#fff4c1', side:THREE.DoubleSide}));
  socket.rotation.x=-PI/2;
  socket.position.set(-1.15,.607,0);
  root.add(socket);
  const paintBoard = room.createWallBoard(0, 1.72, -1.84, 3.2, 0.72);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.45, 1.45);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.78, 0.30, 0.56).setTranslation(0, 0.30, 0));

  const blowerStart = { x: -1.68, y: 0.30, z: 0.78 };
  const blowerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(blowerStart.x, blowerStart.y, blowerStart.z).setLinearDamping(0.6).setAngularDamping(1.3).setCcdEnabled(true),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.16, 0.28, 0.18).setMass(1.2).setFriction(0.75), blowerBody);

  let windSpeed = initialValue.setting ?? 4;
  let blowing = false;
  let blowElapsed = 0;
  let records = { ...(initialValue.records ?? {}) };
  let heldBlower = null;
  const axis = new THREE.Vector3(1, 0, 0);
  const stems = ['pine', 'dandelion'];
  const bends = { pine: 0, dandelion: 0 };
  const angles = { pine: 0, dandelion: 0 };
  const sampleSeconds = 1.5;
  let sampleTime = 0;
  let sampled = false;
  let verifiedComparison = Boolean(initialValue.verifiedComparison);
  let lastReadout = '';
  let lastReadoutAt = -Infinity;

  function publishReadout(now, speeds, status) {
    const pine = speeds.pine.toFixed(2);
    const dandelion = speeds.dandelion.toFixed(2);
    const key = `${pine}|${dandelion}|${status}`;
    if (key === lastReadout || now - lastReadoutAt < 120) return;
    lastReadout = key;
    lastReadoutAt = now;
    onWindReadout?.({ pine, dandelion, status });
  }

  function clearSample() {
    sampleTime = 0;
    sampled = false;
  }

  function publish() {
    onChange?.({
      ...initialValue,
      setting: windSpeed,
      records: { ...records },
      verifiedComparison,
      ready: verifiedComparison && Boolean(records.pine && records.dandelion),
    });
  }

  function stopWind() {
    blowing = false;
    clearSample();
    onHint?.('바람을 껐어요. 줄기가 원래 모습으로 돌아오는지 살펴보세요.');
  }

  function startWindTest() {
    blowing = true;
    blowElapsed = 0;
    clearSample();
    onHint?.('두 줄기에 닿는 풍속을 보면서 바람발생기의 위치를 맞춰 보세요.');
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetCamera();onHint?.('시점을 초기화했어요.');},
    checkpoint(picked) {
      if(!['power','blower'].includes(picked.part)) return;
      const saved={blowing,blowElapsed,sampleTime,sampled,verifiedComparison,records:{...records}};
      const savedBends={...bends},savedAngles={...angles};
      return cancelDrag([{body:blowerBody}],()=>{
        heldBlower=null;
        ({blowing,blowElapsed,sampleTime,sampled,verifiedComparison,records}=saved);
        Object.assign(bends,savedBends);
        Object.assign(angles,savedAngles);
        publish();
      },onHint);
    },
    onItemDown(picked, ray) {
      if (picked.part === 'power') {
        // Power toggles only on release. An interrupted tap leaves the fan unchanged.
        return { cursor:'push' };
      }
      if (picked.part === 'blower') {
        blowerBody.setGravityScale(0, true);
        const pos = blowerBody.translation();
        const plane = new THREE.Plane(new THREE.Vector3(0,1,0),-picked.point.y);
        heldBlower = {target:new THREE.Vector3(pos.x,1.09,pos.z),plane,offset:planarGrip(picked.point,pos)};
        clearSample();
        onHint?.('두 줄기에 비슷한 세기로 바람이 닿는 자리를 찾아 보세요.');
        return { cursor: 'grab' };
      }
      if (picked.part === 'pine' || picked.part === 'dandelion') {
        onHint?.('두 식물 모두 땅에 뿌리를 내려요. 단면에서 뿌리를 살펴보세요.');
        return { cursor: 'hover' };
      }
    },
    onItemMove(mode, ray) {
      if (!heldBlower) return 'idle';
      const hit = ray.ray.intersectPlane(heldBlower.plane, new THREE.Vector3());
      if (hit) heldBlower.target.set(clamp(hit.x+heldBlower.offset.x,-2,2),1.09,clamp(hit.z+heldBlower.offset.z,-1,1));
      return 'grab';
    },
    onItemUp(mode) {
      if (mode.part==='power') {
        if (blowing) stopWind(); else startWindTest();
        return;
      }
      if (!heldBlower) return;
      blowerBody.setGravityScale(1, true);
      blowerBody.setLinvel({x:0,y:0,z:0}, true);
      heldBlower = null;
      onHint?.(blowing ? '두 줄기에 닿는 풍속을 비교해 보세요.' : '발생기 위의 빨간 스위치를 눌러 바람을 켜세요.');
    },
  });

  let frameId = 0, last = performance.now(), acc = 0, disposed = false;
  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now; acc += dt;

    let readout;
    while (acc >= STEP) {
      if (heldBlower) {
        pullBodyToward(blowerBody, heldBlower.target, 28, 8);
        dampBodyUpright(blowerBody, 0);
      }
      world.step();
      const pos = blowerBody.translation();
      const q = blowerBody.rotation();
      axis.set(1, 0, 0).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
      if (blowing) blowElapsed += STEP;
      // Integrate the cantilever response towards the local steady deflection.
      const gain = 1 - Math.exp(-8 * STEP);
      const origin = new THREE.Vector3(.09,.12,0).applyQuaternion(q).add(pos);
      const speeds = {};
      for (const stem of stems) {
        speeds[stem] = blowing ? windAtStem(windSpeed, origin, axis, stem === 'pine' ? -.55 : .75, 1) : 0;
        const response = evaluateStemWindPair(speeds[stem], 5);
        bends[stem] += gain * (response[stem + 'BendMm'] - bends[stem]);
        angles[stem] += gain * (response[stem + 'AngleRad'] - angles[stem]);
      }
      let status = 'off';
      if (blowing) {
        const linear = blowerBody.linvel();
        const angular = blowerBody.angvel();
        const moving = heldBlower || Math.hypot(linear.x, linear.y, linear.z) > .06
          || Math.hypot(angular.x, angular.y, angular.z) > .35;
        const match = stemWindMatch(speeds.pine, speeds.dandelion);
        if (moving || match !== 'matched') {
          clearSample();
          status = moving ? 'moving' : match;
        } else {
          sampleTime += STEP;
          if (!sampled && sampleTime + 1e-9 >= sampleSeconds) {
            for (const stem of stems) records[stem] = {
              speed: Number(speeds[stem].toFixed(2)), bendMm: Number(bends[stem].toFixed(2)),
            };
            sampled = verifiedComparison = true;
            publish();
            if (room.viewIndex()==null) onHint?.('풍속이 비슷할 때의 기록이에요. 두 줄기가 얼마나 휘었는지 비교해 보세요.');
          }
          status = sampled ? 'recorded' : 'matched';
        }
      }
      readout = { speeds, status };
      acc -= STEP;
    }

    if (readout) publishReadout(now, readout.speeds, readout.status);
    syncMeshToBody(blowerNode, blowerBody);
    const windRes = { pineBendMm: bends.pine.toFixed(2), dandelionBendMm: bends.dandelion.toFixed(1) };
    for (const [pivot, angle] of [[pineStem, angles.pine], [dandSeg1, angles.dandelion * .38],
      [dandSeg2, angles.dandelion * .34], [dandSeg3, angles.dandelion * .28]]) {
      if (!pivot) continue;
      pivot.rotation.z = -axis.x * angle;
      pivot.rotation.x = axis.z * angle;
    }
    power.position.y=blowing ? .324 : .337;
    power.material.color.set(blowing ? '#29a43a' : '#ce4023');
    if (fanRotor && blowing) fanRotor.rotation.x += dt * (8 + windSpeed * 4);

    for (const r of ribbons) {
      r.mesh.visible = blowing;
      if (!blowing) continue;
      const u = (blowElapsed * (0.7 + windSpeed * 0.18) + r.phase) % 1;
      r.mesh.quaternion.copy(blowerNode.quaternion);
      r.mesh.position.set(.18 + u * 2.8, .12 + (r.phase - .5) * .32, Math.sin(r.phase * 12) * .14)
        .applyQuaternion(blowerNode.quaternion).add(blowerNode.position);
    }
    if (heldBlower) {
      const bp = blowerBody.translation();
      room.showHand({ pose: 'grab', x: bp.x, y: bp.y + 0.26, z: bp.z });
    } else room.showHand(null);

    paintBoard(`${windSpeed}|${blowing}|${windRes.pineBendMm}|${windRes.dandelionBendMm}`, (c, w, h) => {
      c.fillStyle = '#e0ecd6'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#365848'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3d2f'; c.font = 'bold 28px sans-serif'; c.textAlign = 'left';
      c.fillText(`바람 세기 ${windSpeed} m/s · 땅속 뿌리와 줄기 비교`, 24, 54);
      c.fillStyle = '#225946'; c.font = 'bold 26px sans-serif';
      c.fillText(
        blowing || records.pine
          ? `소나무(목질) ${windRes.pineBendMm} mm  vs  민들레(초본) ${windRes.dandelionBendMm} mm`
          : '바람을 켜고 줄기가 휘는 정도를 비교하세요.',
        24, 128, 710,
      );
    });
    room.setHighlights(partMap, pointer.getActivePart());
    room.draw('휨 · 소나무 '+windRes.pineBendMm+' mm · 민들레 '+windRes.dandelionBendMm+' mm',
      [pointer.getActivePart(),windSpeed,blowing,windRes.pineBendMm,windRes.dandelionBendMm,...poseKey([{body:blowerBody}])],
      blowing||!!heldBlower||Math.max(...Object.values(angles))>.001);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera:room.resetCamera,
    closeView:room.views(onHint,[
      ['소나무',()=>new THREE.Vector3(-.55,1.35,0),'단단한 나무줄기와 바늘잎을 살펴보세요.',.36,1.33,-.18,
        ()=> '지금 휨 '+bends.pine.toFixed(2)+' mm · 나무줄기'],
      ['민들레',()=>new THREE.Vector3(.75,1,0),'바닥에서 잎이 퍼지고 가는 꽃대가 올라와요.',.274,1.34,-.16,
        ()=> '지금 휨 '+bends.dandelion.toFixed(1)+' mm · 꽃대'],
      ['땅속 단면',()=>new THREE.Vector3(.10,.31,.50),'소나무의 뻗은 뿌리와 민들레의 굵은 곧은뿌리를 비교해요.',.375,1.53,0,
        ()=> '왼쪽 소나무 · 오른쪽 민들레'],
      ['바람발생기',()=>blowerNode.position.clone().add(new THREE.Vector3(0,.08,0)),'보호망 위의 스위치로 켜거나 끌 수 있어요.',.169,1.13,
        ()=>blowerNode.position.x<0 ? -1.04:1.04,
        ()=> (blowing?'켜짐':'꺼짐')+' · 설정 '+windSpeed+' m/s'],
    ]),
    setWindSpeed(s) { windSpeed = clamp(s, 1, 6); clearSample(); publish(); },
    stopWind,
    startWindTest,
    resetApparatus() {
      pointer.cancel();
      room.resetCamera();
      blowing = false;
      blowerBody.setGravityScale(1, true);
      heldBlower = null;
      clearSample();
      for(const stem of stems) bends[stem]=angles[stem]=0;
      blowerBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      blowerBody.setTranslation(blowerStart, true);
      blowerBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      blowerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      onHint?.('바람발생기를 처음 자리로 되돌렸어요.');
    },
    dispose() { disposed = true; cancelAnimationFrame(frameId); pointer.dispose(); ribGeo.dispose(); ribMat.dispose(); world.free(); room.dispose([root, ...ribbons.map((r) => r.mesh)]); },
  };
}

// ===========================================================================
// LAB 3: g3-1-plants/pond — 연못의 세 층 (유리 연못 수조 + 4종 부력/뿌리 수생식물)
// ===========================================================================
export async function mountPond3D(canvas, { initialValue = {}, onChange, onHint, onHandMode, onOccupancy }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.25, -0.1, -1.0), new THREE.Vector3(2.25, 2.05, 1.35));
  const room = await createBotanyRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 2.9, 8.2), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-plants-pond.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  detailPond(root);
  const tankNode = root.getObjectByName('PondTank');
  const nodes = {
    cattail: root.getObjectByName('CattailModel'),
    lily: root.getObjectByName('WaterLilyModel'),
    hyacinth: root.getObjectByName('WaterHyacinthModel'),
    vallisneria: root.getObjectByName('VallisneriaModel'),
  };

  // The model leaf can drift a little, but its root stays pinned to the mud.
  const lilyStemMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.014, 1, 10),
    new THREE.MeshStandardMaterial({ color: '#397338', roughness: 0.65 }),
  );
  lilyStemMesh.visible = false;
  const lilyRoots = new THREE.Group();
  lilyRoots.visible = false;
  const rootMaterial = new THREE.MeshStandardMaterial({ color: '#76513a', roughness: .85 });
  const rootGeometry = new THREE.CylinderGeometry(.011, .016, 1, 8);
  const up = new THREE.Vector3(0, 1, 0);
  function connectRod(mesh, from, to) {
    const offset = to.clone().sub(from);
    mesh.position.copy(from).addScaledVector(offset, .5);
    mesh.scale.y = Math.max(.001, offset.length());
    mesh.quaternion.setFromUnitVectors(up, offset.normalize());
  }
  for (let i = 0; i < 5; i++) {
    const angle = i * PI * 2 / 5;
    const root = new THREE.Mesh(rootGeometry, rootMaterial);
    connectRod(root, new THREE.Vector3(0, .055, 0),
      new THREE.Vector3(.13 * Math.cos(angle), 0, .10 * Math.sin(angle)));
    lilyRoots.add(root);
  }
  const waterLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.95, POND_LEVELS.water, .535),
      new THREE.Vector3(1.95, POND_LEVELS.water, .535),
    ]),
    new THREE.LineBasicMaterial({ color: '#297e89', transparent: true, opacity: .65 }),
  );
  room.scene.add(lilyStemMesh, lilyRoots, waterLine);

  const targets = [];
  const partMap = {};
  room.preparePart(tankNode, null, targets, partMap);
  for (const id of Object.keys(nodes)) room.preparePart(nodes[id], id, targets, partMap);
  // Include gaps between thin leaves in the touch target without changing the collider.
  const pickMaterial = new THREE.MeshBasicMaterial();
  for (const [id, width, low, high, depth] of [
    ['cattail', .26, -.25, .67, .19],
    ['lily', .49, -.20, .17, .45],
    ['hyacinth', .46, -.20, .25, .42],
    ['vallisneria', .42, -.24, .33, .22],
  ]) {
    const touchTarget = new THREE.Mesh(new THREE.BoxGeometry(width, high - low, depth), pickMaterial);
    touchTarget.position.y = (low + high) / 2;
    touchTarget.visible = false;
    touchTarget.userData.part = id;
    nodes[id].add(touchTarget);
    targets.push(touchTarget);
  }
  const paintBoard = room.createWallBoard(0, 1.82, -1.84, 3.25, 0.72);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.55, 1.45);
  // Pond mud floor (top Y = 0.18) + front wooden staging tray (top Y = 0.05)
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.98, 0.09, 0.56).setTranslation(0, 0.09, 0).setFriction(0.8));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.72, 0.025, 0.26).setTranslation(0, 0.025, 0.98).setFriction(0.75));

  for (const side of [-1, 1]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(1.98, .57, .01).setTranslation(0, .65, side * .58));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.01, .57, .58).setTranslation(side * 1.99, .65, 0));
  }
  nodes.cattail.scale.y *= 1.25;
  const plantSpecs = [
    { id: 'cattail', hx: 0.10, hy: 0.26, hz: 0.08, start: { x: -1.15, y: 0.30, z: 0.98 }, pondX: -1.30 },
    { id: 'lily', hx: 0.20, hy: 0.14, hz: 0.20, start: { x: -0.38, y: 0.20, z: 0.98 }, pondX: -0.45 },
    { id: 'hyacinth', hx: 0.16, hy: 0.14, hz: 0.16, start: { x: 0.38, y: 0.20, z: 0.98 }, pondX: 0.45 },
    { id: 'vallisneria', hx: 0.12, hy: 0.20, hz: 0.08, start: { x: 1.15, y: 0.26, z: 0.98 }, pondX: 1.30 },
  ];
  const bodies = {};
  for (const s of plantSpecs) {
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(s.start.x, s.start.y, s.start.z).setLinearDamping(0.9).setAngularDamping(2.0).setCcdEnabled(true),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz).setMass(0.7).setFriction(0.7).setRestitution(0.06), b);
    bodies[s.id] = { body: b, spec: s, inPond: false };
  }

  let held = null;
  let placed=Object.fromEntries(Object.entries(initialValue.records??{}).filter(([id,r])=>pondObservation(id,r)));
  let flow = 0;
  let stirring = null;
  const surface = tankNode.getObjectByName('PondWaterVol');
  surface.userData.part = 'current';
  targets.push(surface);
  const wakes=wavePool(root,POND_LEVELS.water,fluidDetail(3,6,12),1.96);
  const ripples = [];
  for (let i=0; i<9; i++) {
    const ripple = new THREE.Mesh(new THREE.RingGeometry(.078,.088,24),
      new THREE.MeshBasicMaterial({color:'#fcffff',transparent:true,side:THREE.DoubleSide}));
    ripple.rotation.x=-PI/2;
    ripple.position.set(-1.76+i*.41, POND_LEVELS.water+.006, .36*Math.sin(i*6.9));
    ripples.push(ripple);
    root.add(ripple);
  }
  let occupancy=-1;
  let lastClue = '식물을 넣은 뒤 물을 좌우로 저어 보세요.';

  function publish() {
    const ready = Object.keys(POND_PLANTS).every((id) => Boolean(placed[id]));
    onChange?.({
      ...initialValue,
      records: { ...placed },
      ready,
    });
  }

  function placeInPond(id) {
    const entry = bodies[id];
    entry.anchor = null;
    entry.body.setGravityScale(1, true);
    entry.body.setTranslation({ x: entry.spec.pondX, y: 1.52, z: 0 }, true);
    entry.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    entry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    entry.inPond = false;
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetCamera();onHint?.('시점을 초기화했어요.');},
    checkpoint() {
      const saved={flow,lastClue,placed:{...placed}};
      const motion=Object.values(bodies).map(({inPond,anchor,rested,recorded,touched})=>({inPond,anchor,rested,recorded,touched}));
      return cancelDrag(bodies,()=>{
        held=stirring=null;
        ({flow,lastClue,placed}=saved);
        wakes.clear();
        Object.values(bodies).forEach((entry,i)=>Object.assign(entry,motion[i]));
        publish();
      },onHint);
    },
    onItemDown(picked, ray) {
      if (picked.part === 'current') {
        wakes.emit(picked.point.x,clamp(picked.point.z,-.13,.13));
        stirring = { x:picked.point.x, plane:new THREE.Plane(new THREE.Vector3(0,0,1),-picked.point.z) };
        onHint?.('물을 좌우로 저어 보세요. 뿌리가 바닥에 닿는 식물과 떠 있는 식물을 비교하세요.');
        return {cursor:'push'};
      }
      const entry = bodies[picked.part];
      if (!entry) return;
      const pos = entry.body.translation();
      const fromPond = entry.inPond || (Math.abs(pos.x) < 1.97 && Math.abs(pos.z) < .56);
      entry.inPond = false;
      entry.anchor = null;
      entry.body.setGravityScale(0, true);
      const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-picked.point.z);
      const hit=picked.point;
      held = {
        id: picked.part, plane, dx: pos.x - hit.x, dy: pos.y - hit.y,
        x: pos.x, y: pos.y, z: pos.z, transferred: false,
        destinationZ: fromPond ? POND_LEVELS.frontTrayZ : POND_LEVELS.pondCarryZ,
      };
      const label = POND_PLANTS[picked.part].label;
      onHint?.(`${label} 모형을 잡았어요. 유리 벽보다 높게 들어 ${fromPond ? '앞쪽으로 꺼내' : '수조 안으로 옮겨'} 보세요.`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (stirring) {
        const p=ray.ray.intersectPlane(stirring.plane,new THREE.Vector3());
        if (p) {
          flow=clamp(flow + (p.x-stirring.x)*.5,-.55,.55);
          stirring.x=p.x;
        }
        return 'push';
      }
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(held.plane, new THREE.Vector3());
      if (hit) {
        held.x = clamp(hit.x + held.dx, -1.83, 1.83);
        held.y = clamp(hit.y + held.dy, .20, 2.03);
      }
      return 'grab';
    },
    onItemUp() {
      stirring = null;
      if (!held) return;
      if (!held.transferred) onHint?.('유리 벽을 넘지 못했어요. 더 높이 들어 보세요.');
      const id = held.id;
      held = null;
      bodies[id].body.setLinvel({x:0,y:0,z:0},true);
      bodies[id].body.setGravityScale(1, true);
    },
  });

  let frameId = 0, last = performance.now(), acc = 0, disposed = false;
  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now; acc += dt;

    while (acc >= STEP) {
      flow *= Math.exp(-1.15*STEP);
      if (held) {
        const { body, spec } = bodies[held.id];
        const carry = pondCarryTarget(held.y, body.translation(), spec.hy, held.destinationZ, held.transferred);
        if (carry.transferred && !held.transferred) {
          onHint?.('유리 벽을 넘고 있어요. 안쪽 또는 받침대 위에 도착하면 놓으세요.');
        }
        held.transferred = carry.transferred;
        pullBodyToward(body, { x: held.x, y: carry.y, z: held.transferred ? held.destinationZ : held.z }, 27, 8);
        dampBodyUpright(body, 0);
      }
      for (const s of plantSpecs) {
        const entry = bodies[s.id], b = entry.body;
        b.resetForces(false);
        if (held?.id === s.id) continue;
        const p = b.translation(), v = b.linvel();
        if (Math.abs(p.x) >= 1.97 || Math.abs(p.z) >= .56 || p.y > POND_LEVELS.rim) {
          entry.inPond = false;
          continue;
        }
        if (!entry.inPond) {
          entry.inPond = true;
          entry.touched=false;
          entry.anchor = null;
          entry.rested = 0;
          entry.recorded = false;
        }
        const { submerged, lift } = pondLift(s.id, p.y, b.mass());
        if(submerged>0 && !entry.touched) {
          wakes.emit(p.x,clamp(p.z,-.13,.13));
          entry.touched=true;
        }
        if (s.id === 'lily' && submerged > 0 && !entry.anchor) {
          entry.anchor = new THREE.Vector3(p.x, POND_LEVELS.mud, p.z);
        }
        const floating = s.id === 'lily' || s.id === 'hyacinth';
        const current = floating ? flow : 0;
      const drag = submerged * b.mass() * ((floating ? 14 : 1.5) + Math.hypot(v.x-current, v.y, v.z) * 4);
        const tether = entry.anchor ? 8 : 0;
        b.addForce({
          x: pondCurrentForce(current, v.x, drag, p.x - (entry.anchor?.x ?? p.x)),
          y: lift - drag * v.y,
          z: -drag * v.z + tether * ((entry.anchor?.z ?? p.z) - p.z),
        }, true);
        dampBodyUpright(b, 0);
        const balanced = floating ? Math.abs(lift / (9.81 * b.mass()) - 1) < .08
          : p.y - s.hy < POND_LEVELS.mud + .03;
        entry.rested = balanced && Math.hypot(v.x, v.y, v.z) < .10 ? entry.rested + STEP : 0;
        if (entry.rested >= .3 && !entry.recorded) {
          const spec = POND_PLANTS[s.id];
          entry.recorded = true;
          placed[s.id] = { ...spec, heightCm: Number(((p.y - POND_LEVELS.mud) * 100).toFixed(1)),
            floating };
          lastClue = `${spec.label}: ${spec.clue}`;
          publish();
          // A plant can settle while the user is inspecting another specimen.
          if (room.viewIndex()==null && !held) onHint?.(lastClue);
        }
      }
      world.step();
      acc -= STEP;
    }

    for (const s of plantSpecs) syncMeshToBody(nodes[s.id], bodies[s.id].body);
    for (const r of ripples) {
      r.visible = Math.abs(flow)>.018;
      r.material.opacity=Math.abs(flow)*1.5;
      r.position.x=THREE.MathUtils.euclideanModulo(r.position.x+1.8+flow*dt,3.6)-1.8;
    }
    const rippleActive=wakes.tick(dt);
    // The front rim is above the real water surface. Keep the optical path clear at the meniscus.
    tankNode.getObjectByName('FrontRim').visible=room.viewIndex()==null;
    const grass=nodes.vallisneria.getObjectByName('RibbonLeaves');
    const bend=bodies.vallisneria.inPond?-.54*flow:0;
    grass.rotation.z=bend;
    grass.position.x=-.14*Math.sin(bend);
    grass.position.y=.14*(Math.cos(bend)-1);
    const lily = bodies.lily;
    const rootAnchor = lily.inPond ? lily.anchor : null;
    lilyStemMesh.visible = lilyRoots.visible = Boolean(rootAnchor);
    if (rootAnchor) {
      const leaf = nodes.lily.localToWorld(new THREE.Vector3(0, -.06, 0));
      lilyRoots.position.copy(rootAnchor);
      connectRod(lilyStemMesh, rootAnchor.clone().add(new THREE.Vector3(0, .05, 0)), leaf);
    }
    if (held) {
      const p = bodies[held.id].body.translation();
      room.showHand({ pose: 'grab', x: p.x, y: p.y + 0.24, z: p.z });
    } else room.showHand(null);

    const count = Object.keys(POND_PLANTS).filter((id) => Boolean(placed[id])).length;
    const inside=plantSpecs.filter(s=>bodies[s.id].inPond).length;
    if(inside!==occupancy) {
      occupancy=inside;
      onOccupancy?.(inside);
    }
    paintBoard(`${count}|${lastClue}`, (c, w, h) => {
      c.fillStyle = '#e0ecd6'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#365848'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3d2f'; c.font = 'bold 28px sans-serif'; c.textAlign = 'left';
      c.fillText(`연못의 세 층 수생식물 관찰  (${count} / 4 완료)`, 24, 54);
      c.fillStyle = '#205b63'; c.font = 'bold 30px sans-serif';
      const line = lastClue.length>28 ? lastClue.lastIndexOf(' ',28) : lastClue.length;
      c.fillText(lastClue.slice(0,line),24,119,718);
      c.fillText(lastClue.slice(line).trim(),24,172,718);
    });
    room.setHighlights(partMap, pointer.getActivePart());
    const moving=Math.abs(flow)>.015;
    room.draw(held ? POND_PLANTS[held.id].label+' · '+(held.transferred?'벽 통과 중':'위로 들어 옮겨요')
      : moving?'물살 '+(flow>0?'→':'←')+' '+Math.abs(flow).toFixed(2)+' m/s · 모형'
      :'수면 90 cm · 바닥 흙을 기준으로 관찰',
      [pointer.getActivePart(),count,lastClue,...poseKey(bodies)],!!held||moving||rippleActive);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera:room.resetCamera,
    closeView:room.views(onHint,Object.values(POND_PLANTS).map(({id,label,clue})=>[
      label,()=>nodes[id].position.clone().add(new THREE.Vector3(0,id==='cattail' ? .30:id==='vallisneria' ? .13:.02,0)),clue,
      {cattail:.376,lily:.198,hyacinth:.19,vallisneria:.238}[id],id==='lily' ? .72:id==='hyacinth'?1.55:1.38,.12,
      ()=>bodies[id].inPond ? (bodies[id].recorded?'관찰함 · ':'')+POND_PLANTS[id].zoneLabel : '수조 밖 · '+(placed[id]?'기록 있음':'관찰 전'),
    ])),
    dropPlant: (id) => placeInPond(id),
    resetApparatus() {
      pointer.cancel();
      room.resetCamera();
      held = stirring = null;
      flow=0;
      wakes.clear();
      lastClue=Object.keys(placed).length?'기록은 남아 있어요. 다시 물에 넣어 비교할 수 있어요.':'식물을 넣은 뒤 물을 좌우로 저어 보세요.';
      for (const s of plantSpecs) {
        const entry = bodies[s.id];
        entry.inPond = false;
        entry.body.resetForces(true);
        entry.body.setAngvel({x:0,y:0,z:0},true);
        entry.body.setGravityScale(1, true);
        entry.body.setTranslation(s.start, true);
        entry.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      onHint?.('수생식물 4종을 앞쪽 받침대로 되돌렸어요.');
    },
    dispose() { disposed = true; cancelAnimationFrame(frameId); pointer.dispose(); world.free(); room.dispose([root, lilyStemMesh, lilyRoots, waterLine]); },
  };
}

// ===========================================================================
// LAB 4: g3-1-plants/desert — 물을 간직한 줄기 (사막 온실 7일 수분 비교)
// ===========================================================================
export async function mountDesert3D(canvas, { initialValue = {}, onChange, onHint, onHandMode, onScaleReadout }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.95, -0.1, -0.9), new THREE.Vector3(2.15, 1.85, 1.18));
  const room = await createBotanyRoom(canvas, envelope, { direction: new THREE.Vector3(0.1, 2.7, 7.2), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-plants-desert.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const displays=detailDesert(root,room.ownedTex,await exhibitMesh(room,'column-cactus'));
  const leftScale = root.getObjectByName('LeftScale');
  const rightScale = root.getObjectByName('RightScale');
  const cacPot = root.getObjectByName('CactusPot');
  const broadPot = root.getObjectByName('BroadLeafPot');
  const cacWater = root.getObjectByName('CactusWaterCol');
  const broadWater = root.getObjectByName('BroadWaterCol');
  const broadPivots = Array.from({ length: 6 }, (_, k) => broadPot.getObjectByName(`BroadLeafPivot_${k}`)).filter(Boolean);

  leftScale.position.set(-1.15, 0, 0);
  rightScale.position.set(0.95, 0, 0);
  cacWater.visible=broadWater.visible=false;

  const targets = [];
  const partMap = {};
  room.preparePart(leftScale, null, targets, partMap);
  room.preparePart(rightScale, null, targets, partMap);
  room.preparePart(cacPot, 'cactus', targets, partMap);
  room.preparePart(broadPot, 'broad', targets, partMap);
  const paintBoard = room.createWallBoard(0.1, 1.56, -1.84, 3.25, 0.72);

  let started = Number.isFinite(initialValue.desertStartedAt) ? initialValue.desertStartedAt : null;
  let previewDay = Object.hasOwn(initialValue, 'desertPreviewDay') ? initialValue.desertPreviewDay
    : (initialValue.desertOffset > 0 ? clamp(Math.floor(initialValue.days ?? initialValue.desertOffset), 0, 7) : null);
  let humidity = clamp(initialValue.humidity ?? 35, 15, 85);
  let canCompare = false;
  let humidityHistory=initialValue.humidityHistory?.length ? [...initialValue.humidityHistory] : [{day:0,humidity}];
  let desertRecord=waterRecordValid(initialValue.desertRecord)?initialValue.desertRecord:null;
  let slots=Array.isArray(initialValue.desertSlots)?[...initialValue.desertSlots]:
    (started===null?[-1,-1]:[0,1]);
  let lastPublished = '';
  let lastReadout = '';
  let bothStable = 0;
  const scaleCenters = [-1.15, .95];
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableBounds(world, 2.4, 1.43);
  for (const x of scaleCenters) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(.46, .07, .41).setTranslation(x, .07, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.40, .0175, .35).setTranslation(x, DESERT_SCALE_TOP - .0175, 0).setFriction(.85));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.4,.054,.078).setTranslation(x,.054,.468));
  }

  const pots = [
    { id: 'cactus', label: '선인장', mesh: cacPot, key: 'cactusWaterG', x: scaleCenters[0] },
    { id: 'broad', label: '넓은 잎 식물', mesh: broadPot, key: 'broadWaterG', x: scaleCenters[1] },
  ];
  const pickMaterial = new THREE.MeshBasicMaterial();
  for (const pot of pots) {
    const side=slots[pots.indexOf(pot)];
    const restored=side===0 || side===1;
    const position = { x: restored?scaleCenters[side]:pot.x, y: restored ? DESERT_SCALE_TOP : .005, z: restored ? 0 : .89 };
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z).setLinearDamping(1).setAngularDamping(1.8).setCcdEnabled(true));
    const collider = world.createCollider(RAPIER.ColliderDesc.cylinder(.17, .21).setTranslation(0, .17, 0)
      .setMass((DESERT_DRY_MASS_G + 100) / 1000).setFriction(.85), body);
    Object.assign(pot, { body, collider, lastWeight: null });
    syncMeshToBody(pot.mesh, body);
    const touchTarget = new THREE.Mesh(new THREE.BoxGeometry(.55, .42, .52), pickMaterial);
    touchTarget.position.y = .18;
    touchTarget.visible = false;
    touchTarget.userData.part = pot.id;
    pot.mesh.add(touchTarget);
    targets.push(touchTarget);
  }
  let held = null;

  function publish(clock, st) {
    if(!held) slots=onScales();
    const key = [humidity,canCompare,started,previewDay,Math.floor(clock.days*1440),slots,desertRecord?.humidity].join('|');
    if (key === lastPublished) return;
    lastPublished = key;
    onChange?.({
      ...initialValue,
      days: clock.days, desertStartedAt: started, desertOffset: 0, desertPreviewDay: previewDay,
      cactusWaterG: st.cactusWaterG, broadWaterG: st.broadWaterG,
      desertSlots:[...slots], desertRecord, humidityHistory:[...humidityHistory],
      ready:waterRecordValid(desertRecord), humidity, canCompare,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetCamera();onHint?.('시점을 초기화했어요.');},
    checkpoint() {
      const saved={bothStable,canCompare,slots:[...slots]};
      return cancelDrag(pots,()=>{
        held=null;
        ({bothStable,canCompare,slots}=saved);
        const clock=desertObservationClock(Date.now(),started,previewDay);
        publish(clock,evaluateDesertWater(clock.days,meanHumidity(clock.days,humidityHistory)));
      },onHint);
    },
    onItemDown(picked, ray) {
      const pot = pots.find(p => p.id === picked.part);
      if (!pot) return;
      const body = pot.body;
      const pos = body.translation();
      lastPublished='';
      const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-picked.point.y);
      held={pot,plane,x:pos.x,z:pos.z,offset:planarGrip(picked.point,pos)};
      body.setGravityScale(0, true);
      onHint?.(`${pot.label} 화분을 들었어요. 저울 가운데로 옮겨 놓으세요.`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(held.plane, new THREE.Vector3());
      if (hit) {
        hit.add(held.offset);
        held.x = clamp(hit.x, -2.12, 2.11);
        held.z = clamp(hit.z, -1.10, 1.13);
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      const { body } = held.pot;
      const pos = body.translation();
      if (!scaleCenters.some(x => Math.abs(x-pos.x)<=.2 && Math.abs(pos.z)<=.15)) {
        onHint?.('화분 바닥이 저울 밖으로 나왔어요. 저울판 가운데 놓아 보세요.');
      } else onHint?.('화분이 멈추면 저울 눈금을 읽어 보세요.');
      held = null;
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setGravityScale(1, true);
    },
  });

  function onScales() {
    return pots.map(({ body, id }) => {
      if (held?.pot.id === id) return -1;
      const v = body.linvel(), a = body.angvel(), q = body.rotation();
      if (Math.hypot(a.x, a.y, a.z) > .32) return -1;
      return desertScaleUnderPot(body.translation(), Math.hypot(v.x, v.y, v.z),
        1 - 2 * (q.x ** 2 + q.z ** 2), scaleCenters);
    });
  }

  let frameId = 0, disposed = false, last = performance.now(), acc = 0;
  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    acc += elapsedSeconds(now, last);
    last = now;
    while (acc >= STEP) {
      if (held) {
        const body = held.pot.body;
        const pos = body.translation();
        // Lift before moving sideways so the pot does not scrape through the scale.
        const clear = pos.y >= .29;
        pullBodyToward(body, { x: clear ? held.x : pos.x, y: .43, z: clear ? held.z : pos.z }, 28, 7);
        dampBodyUpright(body);
      }
      world.step();
      bothStable = desertCanCompare(onScales()) ? bothStable + STEP : 0;
      canCompare = bothStable > .25;
      if (started === null) {
        if (canCompare) {
          started = Date.now();
          if (room.viewIndex()==null) onHint?.('두 화분을 저울에 올렸어요. 같은 조건에서 실시간 관찰을 시작했어요.');
        }
      }
      acc -= STEP;
    }

    const clock = desertObservationClock(Date.now(), started, previewDay);
    const { days } = clock;
    const mean=meanHumidity(days,humidityHistory);
    const st = evaluateDesertWater(days,mean);
    if (canCompare && days>=7 && (desertRecord?.humidity!==mean || desertRecord?.preview!==(previewDay!==null))) {
      desertRecord={days:7,humidity:mean,preview:previewDay!==null,cactusWaterG:st.cactusWaterG,broadWaterG:st.broadWaterG};
      if (room.viewIndex()==null) onHint?.('7일째예요. 어느 모형에 물이 더 많이 남았는지 비교해 보세요.');
    }
    publish(clock, st);

    const readings = desertScaleReadings(onScales(), pots.map(pot => st[pot.key]));
    for (const pot of pots) {
      const water = st[pot.key], weight = DESERT_DRY_MASS_G + water;
      if (weight !== pot.lastWeight) {
        pot.collider.setMass(weight / 1000);
        pot.lastWeight = weight;
      }
      syncMeshToBody(pot.mesh, pot.body);
    }
    const weights = readings.map(reading => reading.mass);
    const readoutKey = weights.join('|');
    if (readoutKey !== lastReadout) {
      lastReadout = readoutKey;
      displays.forEach((render,i)=>render(weights[i]));
      onScaleReadout?.(weights);
    }
    if (held) {
      const p = held.pot.body.translation();
      room.showHand({ pose: 'grab', x: p.x, y: p.y + .30, z: p.z });
    } else room.showHand(null);
    for (let k = 0; k < broadPivots.length; k++) {
      // Tilt each petiole about its own local axis before rotating around the trunk.
      broadPivots[k].rotation.set(0, (k * 2 * PI) / 6, -st.broadWiltRatio * .72, 'YXZ');
    }

    paintBoard(`${Math.floor(days * 86400)}|${previewDay}|${st.cactusWaterG}|${st.broadWaterG}`, (c, w, h) => {
      c.fillStyle = '#e0ecd6'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#365848'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3d2f'; c.font = 'bold 28px sans-serif'; c.textAlign = 'left';
      c.fillText(`${previewDay === null ? '실시간' : '모형 미리 보기'} ${formatDays(days)} · 처음 물 100 g`, 24, 54);
      c.fillStyle = '#1d6650'; c.font = 'bold 27px sans-serif';
      c.fillText(`선인장 남은 물 ${st.cactusWaterG} g   vs   넓은 잎 ${st.broadWaterG} g`, 24, 134);
    });
    room.setHighlights(partMap, pointer.getActivePart());
    const display=mass=>mass===null?'비어 있음':mass.toFixed(1)+' g';
    room.draw((previewDay!==null?'예상 ':started===null?'준비 ':'실시간 ')+Math.floor(days)+'일 · 왼쪽 '+display(weights[0])+' · 오른쪽 '+display(weights[1]),
      [pointer.getActivePart(),readoutKey,Math.floor(days*86400),previewDay,...poseKey(pots)],!!held);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera:room.resetCamera,
    closeView:room.views(onHint,[
      ...pots.map((pot,i)=>[pot.label,()=>pot.mesh.position.clone().add(new THREE.Vector3(0,.62,0)),
        i?'잎자루가 기울어지는 모습과 물 손실을 비교하세요.':'물을 저장할 수 있는 두꺼운 줄기와 주름, 가시를 보세요.',.332,1.24,.37,
        ()=>{const side=onScales()[i];return side<0?'저울 밖':(side?'오른쪽':'왼쪽')+' 저울 · '+(pot.lastWeight??400).toFixed(1)+' g';}]),
      ...scaleCenters.map((x,i)=>[i?'오른쪽 저울':'왼쪽 저울',()=>new THREE.Vector3(x,.1,.38),
        '저울은 전체 질량을 재요. 처음 마른 화분과 식물은 300 g이에요.',.153,1.07,.05,
        ()=>{const pot=pots[onScales().indexOf(i)];return pot?pot.label+' · '+(pot.lastWeight??400).toFixed(1)+' g':'비어 있음';}]),
    ]),
    placePotOnScale(id) {
      const pot = pots.find(p => p.id === id);
      if(!pot || held) return;
      const side=onScales().indexOf(pots.indexOf(pot));
      if(side!==-1 && pots[side]!==pot) {onHint?.('다른 화분이 있어요. 먼저 저울판을 비워 주세요.');return;}
      const body = pot.body;
      body.setTranslation({ x: pot.x, y: .43, z: 0 }, true);
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    },
    setHumidity(next) {
      humidity=clamp(next,15,85);
      const {liveDays}=desertObservationClock(Date.now(),started);
      humidityHistory=humidityHistory.filter(p=>p.day<liveDays);
      if(humidityHistory.at(-1)?.humidity!==humidity) humidityHistory.push({day:liveDays,humidity});
      lastPublished='';
      onHint?.('지금부터 두 화분에 습도 '+humidity+'%를 적용해요. 지난 시간의 물 손실은 유지돼요.');
    },
    stepDay(direction=1) {
      if (started === null || !canCompare) {
        onHint?.('먼저 두 화분을 서로 다른 저울에 올려 관찰을 시작하세요.');
        return;
      }
      const clock = desertObservationClock(Date.now(), started, previewDay);
      previewDay = clamp(Math.floor(clock.days)+(direction===-1?-1:1),0,7);
      onHint?.('모형 '+previewDay+'일째예요. 실시간 관찰은 그대로 이어져요.');
    },
    backToLive() {
      if (previewDay === null) return;
      previewDay = null;
      onHint?.('실시간 관찰로 돌아왔어요. 미리 보기 날짜는 실제 시간에 더하지 않아요.');
    },
    resetApparatus() {
      pointer.cancel();
      room.resetCamera();
      held = null;
      bothStable = 0;
      canCompare=false;
      for (const { x, body } of pots) {
        body.setGravityScale(1, true);
        body.setTranslation({ x, y: .005, z: .89 }, true);
        body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      onHint?.('화분을 받침대로 옮겼어요. 관찰 시간을 지우려면 실험 초기화를 누르세요.');
    },
    dispose() { disposed = true; cancelAnimationFrame(frameId); pointer.dispose(); world.free(); room.dispose([root]); },
  };
}

// ===========================================================================
// LAB 5: g3-1-plants/design — 정원 주머니 고정장치 (도꼬마리 갈고리 5개 vs 15개 인장 시험)
// ===========================================================================
export async function mountDesign3D(canvas, { initialValue = {}, onChange, onHint, onHandMode, onMeasure }) {
  const envelope = new THREE.Box3(new THREE.Vector3(-1.95, -0.1, -0.95), new THREE.Vector3(1.95, 1.75, 1.18));
  const room = await createBotanyRoom(canvas, envelope, { direction: new THREE.Vector3(0.0, 2.8, 6.8), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-plants-design.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));

  const bur=detailFastener(root);
  // A vertical cut at the front of the central row exposes the real simulated joint.
  const section=[new THREE.Plane(new THREE.Vector3(0,0,-1),.036)];
  const noSection=[];
  const examining=()=> {
    const index=room.viewIndex();
    return index===3 || (!detached && [0,5,15][index]===activeHooks);
  };
  const benchNode = root.getObjectByName('FastenerBench');
  const hooks5 = root.getObjectByName('Hooks5Strip');
  const hooks15 = root.getObjectByName('Hooks15Strip');
  const sledNode = root.getObjectByName('FabricSled');
  const handleNode = root.getObjectByName('PullHandle');

  // Dynamic tension spring coil between FabricSled ring and PullHandle!
  const springGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, 0, 0)]),
    40, 0.011, 8, false,
  );
  const springMat = new THREE.MeshStandardMaterial({ color: '#4c5f6b', metalness: 0.72, roughness: 0.28 });
  const springMesh = new THREE.Mesh(springGeo, springMat);
  room.scene.add(springMesh);

  let lastSpring = [];
  function updateSpring(x0, x1, y0, y1) {
    const pose = [x0, x1, y0, y1];
    if (lastSpring.length && pose.every((v, i) => Math.abs(v - lastSpring[i]) < .001)) return;
    lastSpring = pose;
    const pts = [];
    const turns = 9;
    const steps = 108;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = x0 + (x1 - x0) * u;
      const r = (i === 0 || i === steps) ? 0 : 0.038;
      pts.push(new THREE.Vector3(x, THREE.MathUtils.lerp(y0, y1, u) + Math.sin(u * turns * 2 * PI) * r, Math.cos(u * turns * 2 * PI) * r));
    }
    springMesh.geometry.dispose();
    springMesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 128, 0.009, 8, false);
  }

  const targets = [];
  const partMap = {};
  room.preparePart(benchNode, null, targets, partMap);
  room.preparePart(hooks5, 'hooks5', targets, partMap);
  room.preparePart(hooks15, 'hooks15', targets, partMap);
  room.preparePart(sledNode, 'sled', targets, partMap);
  room.preparePart(handleNode, 'handle', targets, partMap);
  const gripTarget = new THREE.Mesh(new THREE.BoxGeometry(.30, .17, .38), new THREE.MeshBasicMaterial());
  gripTarget.position.x = .11;
  gripTarget.visible = false;
  gripTarget.userData.part = 'handle';
  handleNode.add(gripTarget);
  targets.push(gripTarget);
  const paintBoard = room.createWallBoard(0, 1.48, -1.84, 3.2, 0.72);

  const { mountX, mountZ, handleRest, marksPerUnit } = FASTENER_BENCH;
  const pads = {
    5: { node: hooks5, rack: new THREE.Vector3(-.75, .04, .78) },
    15: { node: hooks15, rack: new THREE.Vector3(.64, .04, .78) },
  };
  const indicator = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(mountX - .59, .255, -.28), new THREE.Vector3(mountX + .59, .255, -.28),
      new THREE.Vector3(mountX + .59, .255, .28), new THREE.Vector3(mountX - .59, .255, .28),
    ]),
    new THREE.LineBasicMaterial({ color: '#eea246' }),
  );
  indicator.visible = false;
  room.scene.add(indicator);

  for (const id of [5, 15]) {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 64;
    const c = cv.getContext('2d');
    c.fillStyle = '#213e35';
    c.fillRect(0, 0, 128, 64);
    c.font = 'bold 40px sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#fff6dd';
    c.fillText(`${id}개`, 64, 47);
    const map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.31, .15), new THREE.MeshBasicMaterial({ map }));
    const { rack } = pads[id];
    label.position.set(rack.x, .09, 1.045);
    label.rotation.x = -Math.PI / 3;
    root.add(label);
  }

  let activeHooks = [5,15].includes(initialValue.hooks) ? initialValue.hooks : 0;
  let handleX = handleRest, sledX = mountX, sledY = .35, sledVx = 0;
  let detached = !activeHooks || initialValue.detached !== false;
  let pullMarks = 0, releasedPeak = initialValue.releasedPeak ?? 0;
  if (detached) {
    sledX = .47;
    handleX = 1.47;
  }
  let gesture = null, returning = false;
  let readoutKey = '';
  let records = { ...(initialValue.records ?? {}) };

  function publish() {
    onChange?.({
      ...initialValue, hooks: activeHooks, detached, releasedPeak, records: { ...records },
      ready:plantReady('design',{records}),
    });
  }

  function placePads() {
    for (const count of [5, 15]) {
      const { node, rack } = pads[count];
      if (count === activeHooks) node.position.set(mountX, .22, mountZ);
      else node.position.copy(rack);
    }
  }
  placePads();

  function mountPad(count) {
    if (gesture || ![5,15].includes(count)) return;
    if (!detached || pullMarks>.05) {
      onHint?.('천이 걸려 있어요. 손잡이를 당겨 천을 분리한 뒤 패드를 빼세요.');
      return;
    }
    activeHooks = count;
    detached = true;
    releasedPeak = sledVx = pullMarks = 0;
    returning = false;
    sledX = .47;
    handleX = 1.47;
    placePads();
    publish();
    onHint?.('패드를 끼웠어요. 파란 천을 왼쪽으로 밀어 갈고리에 붙이세요.');
  }

  function seatHooks(count) {
    if (!count) {
      onHint?.('먼저 앞쪽 패드를 왼쪽 시험대에 끼우세요.');
      return;
    }
    activeHooks = count;
    detached = false;
    sledX = mountX;
    sledY = .35;
    sledVx = 0;
    handleX = handleRest;
    pullMarks = releasedPeak = 0;
    returning = false;
    placePads();
    publish();
    onHint?.(`갈고리 ${count}개 패드에 천을 붙였어요. 빨간 손잡이를 오른쪽으로 당겨 보세요.`);
  }

  function pullTo(x) {
    handleX = clamp(x, detached ? Math.max(handleRest, sledX + .70) : handleRest, 1.55);
    if (detached) return;
    pullMarks = Number(((handleX - handleRest) * marksPerUnit).toFixed(10));
    const ev = evaluateFastenerPull(activeHooks, pullMarks);
    if (!ev.detached) return;
    detached = true;
    // Release elastic energy (1/2 k x²) into a 50 g model sled.
    sledVx = Math.sqrt(250/.05) * ev.extensionCm / 100 * (250 / (.4 * marksPerUnit));
    // Preserve the separation threshold, not the force indicated after the cloth is loose.
    releasedPeak = ev.limitMarks;
    pullMarks = 0;
    records[activeHooks] = { hooks: activeHooks, limitMarks: ev.limitMarks };
    publish();
    onHint?.(`갈고리 ${activeHooks}개: ${releasedPeak}칸에서 떨어졌어요. 천을 왼쪽으로 밀면 다시 붙일 수 있어요.`);
  }

  const axialPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset:()=>{room.resetCamera();onHint?.('시점을 초기화했어요.');},
    checkpoint() {
      const saved={activeHooks,detached,handleX,sledX,sledY,sledVx,pullMarks,releasedPeak,returning,records:{...records}};
      return ()=>{
        gesture=null;
        indicator.visible=false;
        ({activeHooks,detached,handleX,sledX,sledY,sledVx,pullMarks,releasedPeak,returning,records}=saved);
        placePads();
        publish();
        onHint?.('취소했어요. 패드와 천, 힘 기록을 직전 상태로 되돌렸어요.');
      };
    },
    onItemDown(picked, ray) {
      if (picked.part === 'hooks5' || picked.part === 'hooks15') {
        const count = picked.part === 'hooks5' ? 5 : 15;
        if (pullMarks > .05 || !detached) {
          onHint?.('천이 걸려 있어요. 손잡이를 당겨 천을 분리한 뒤 패드를 빼세요.');
          return { cursor: 'hover' };
        }
        const { node } = pads[count];
        const rack = node.position.clone();
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -picked.point.y);
        const hit = ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? picked.point;
        gesture = { kind: 'pad', count, plane, dx: rack.x - hit.x, dz: rack.z - hit.z, x: rack.x, z: rack.z };
        node.position.y = .31;
        indicator.material.color.set('#eea246');
        indicator.visible = true;
        onHint?.(count===activeHooks?'패드를 앞쪽 받침까지 끌어 놓으면 빠져요.':`갈고리 ${count}개 패드를 왼쪽 시험대 테두리 안으로 끌어 놓으세요.`);
        return { cursor: 'grab' };
      }

      if (picked.part !== 'handle' && picked.part !== 'sled') return { cursor: 'hover' };
      const x = ray.ray.intersectPlane(axialPlane, new THREE.Vector3())?.x ?? picked.point.x;
      if (picked.part === 'handle') {
        returning = false;
        gesture = { kind: 'handle', dx: handleX - x };
        onHint?.(!activeHooks?'패드가 없어 천이 자유롭게 움직여요. 힘을 재려면 패드를 끼우세요.':detached ? '천이 떨어져 힘이 걸리지 않아요. 천을 왼쪽으로 밀어 다시 붙이세요.'
          : '빨간 손잡이를 오른쪽으로 당겨 떨어지는 순간의 힘 눈금을 확인하세요.');
        return { cursor: 'pull' };
      }
      if (detached) {
        sledVx = 0;
        gesture = { kind: 'sled', dx: sledX - x };
        onHint?.(activeHooks?'천을 왼쪽 끝까지 밀어 놓으면 갈고리에 다시 붙어요.':'패드가 없어 천을 밀어도 걸리지 않아요.');
        return { cursor: 'grab' };
      }
      onHint?.('천은 갈고리에 붙어 있어요. 힘을 재려면 빨간 손잡이를 오른쪽으로 당기세요.');
      return { cursor: 'hover' };
    },
    onItemMove(mode, ray) {
      if (!gesture) return 'idle';
      if (gesture.kind === 'pad') {
        const hit = ray.ray.intersectPlane(gesture.plane, new THREE.Vector3());
        if (hit) {
          gesture.x = clamp(hit.x + gesture.dx, -1.45, 1.28);
          gesture.z = clamp(hit.z + gesture.dz, -.34, 1.12);
          pads[gesture.count].node.position.set(gesture.x, .31, gesture.z);
          indicator.material.color.set(fastenerPadFits(gesture.x, gesture.z) ? '#64c77f' : '#eea246');
        }
        return 'grab';
      }
      const hit = ray.ray.intersectPlane(axialPlane, new THREE.Vector3());
      if (hit && gesture.kind === 'handle') pullTo(hit.x + gesture.dx);
      if (hit && gesture.kind === 'sled') {
        sledX = clamp(hit.x + gesture.dx, mountX, .82);
        handleX = Math.max(handleRest, sledX + .70);
      }
      return gesture.kind === 'handle' ? 'pull' : 'grab';
    },
    onItemUp() {
      if (!gesture) return;
      const done = gesture;
      gesture = null;
      indicator.visible = false;
      if (done.kind === 'handle') {
        if (!detached) returning = true;
        return;
      }
      if (done.kind === 'sled' && sledX <= mountX + .16) {
        seatHooks(activeHooks);
        return;
      }
      if (done.kind !== 'pad') return;
      const rack=pads[done.count].rack;
      if(done.count===activeHooks && Math.abs(done.x-rack.x)<.51 && Math.abs(done.z-rack.z)<.34) {
        activeHooks=releasedPeak=pullMarks=0;
        detached=true;
        placePads();
        publish();
        onHint?.('패드를 뺐어요. 지금까지의 분리 힘은 기록에 남아요.');
      } else if(fastenerPadFits(done.x,done.z)) mountPad(done.count);
      else {
        placePads();
        onHint?.('장착 위치에서 벗어나 패드를 원래 자리로 돌려놓았어요.');
      }
    },
  });

  let frameId = 0, last = performance.now(), disposed = false;
  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, last);
    last = now;

    if (returning) {
      handleX = THREE.MathUtils.lerp(handleX, handleRest, 1 - Math.exp(-10 * dt));
      if (handleX - handleRest < .002) {
        handleX = handleRest;
        returning = false;
      }
      pullMarks = (handleX - handleRest) * marksPerUnit;
    }
    if (detached) {
      if (gesture?.kind !== 'sled') {
        sledX = Math.min(handleX - .70, sledX + sledVx * (1 - Math.exp(-5.5 * dt)) / 5.5);
        sledVx *= Math.exp(-5.5 * dt);
      }
      sledY = THREE.MathUtils.lerp(sledY, .38, 1 - Math.exp(-9.75 * dt));
    } else {
      sledX = mountX + Math.min(.14, pullMarks * .018);
      sledY = .35;
    }

    sledNode.position.set(sledX, sledY, 0);
    handleNode.position.set(handleX, .35, 0);
    updateSpring(sledX + .56, handleX - .08, sledY, .35);
    if (gesture?.kind === 'handle') room.showHand({ pose: 'pull', x: handleX + .14, y: .35, z: .02, yaw: PI / 2 });
    else if (gesture?.kind === 'pad') room.showHand({ pose: 'grab', x: gesture.x, y: .39, z: gesture.z });
    else if (gesture?.kind === 'sled') room.showHand({ pose: 'grab', x: sledX, y: sledY + .10, z: 0 });
    else room.showHand(null);

    const marks = pullMarks.toFixed(1);
    const stretch = evaluateFastenerPull(activeHooks,pullMarks).extensionCm * 10;
    const key = `${activeHooks}|${marks}|${stretch.toFixed(1)}|${releasedPeak}|${detached}`;
    if (key !== readoutKey) {
      readoutKey = key;
      onMeasure?.({ activeHooks, marks, stretch, peak: releasedPeak, detached });
    }
    paintBoard(key, (c, w, h) => {
      c.fillStyle = '#e0ecd6'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#365848'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#1b3d2f'; c.font = 'bold 28px sans-serif'; c.textAlign = 'left';
      c.fillText(activeHooks ? `도꼬마리 갈고리 ${activeHooks}개 잠금 시험` : '갈고리 패드를 왼쪽 받침에 올리세요', 24, 54);
      c.fillStyle = detached ? '#1c7552' : '#8f4b21'; c.font = 'bold 28px sans-serif';
      c.fillText(!activeHooks ? '앞쪽에서 5개 또는 15개를 고르세요' : detached && !releasedPeak ? '천을 왼쪽으로 밀어 붙이세요' : detached ? `분리 순간 ${releasedPeak}칸 · 지금 0칸` : `당기는 힘 ${marks}칸 · 결합 유지 중`, 24, 134);
    });
    room.setHighlights(partMap, pointer.getActivePart());
    room.renderer.clippingPlanes=examining()?section:noSection;
    room.draw(!activeHooks?'패드와 파란 천을 맞춰 보세요':activeHooks+'개 · '+(detached
      ? (releasedPeak?'분리 '+releasedPeak+'칸 · 현재 0칸':'붙이기 전')
      : marks+'칸 · '+stretch.toFixed(1)+' mm'),
      [pointer.getActivePart(),room.viewIndex(),key,handleX.toFixed(4),sledX.toFixed(4),sledY.toFixed(4)],!!gesture||returning);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera:room.resetCamera,
    closeView:room.views(onHint,[
      ['도꼬마리',()=>bur.position,'끝이 휜 가시가 털이나 천에 걸려요.',.134,1.1,.54,()=> '열매 표면의 굽은 가시'],
      ...[5,15].map(n=>['갈고리 '+n+'개',()=>pads[n].node.position.clone().add(new THREE.Vector3(0,.095,0)),
        '끝이 휘어 있어요. 천을 붙이면 가운데 줄 단면으로 볼 수 있어요.',
        ()=>n===activeHooks&&!detached ? .087:.235,()=>n===activeHooks&&!detached?1.49:1.03,.11,()=>{
          if(n!==activeHooks) return records[n]?'분리 기록 '+records[n].limitMarks+'칸':'시험 전';
          return detached?(releasedPeak?'분리 '+releasedPeak+'칸':'붙이기 전'):'단면 · '+pullMarks.toFixed(1)+'칸';
        }]),
      ['천 고리',()=>sledNode.position.clone().add(new THREE.Vector3(.014,-.013,0)),
        '단면에서 파란 천 고리와 갈색 갈고리를 비교하세요.',.05,1.5,.33,()=>detached?'단면 · 분리됨':'단면 · 갈고리에 걸림'],
    ]),
    selectHooks: mountPad,
    moveGrip(dir) { if (!gesture && !detached) { returning = false; pullTo(handleX + dir * .5 / marksPerUnit); } },
    resetApparatus() {
      pointer.cancel();
      room.resetCamera();
      gesture = null;
      indicator.visible = false;
      seatHooks(activeHooks);
    },
    dispose() { disposed = true; cancelAnimationFrame(frameId); pointer.dispose(); room.dispose([root, springMesh, indicator]); },
  };
}
