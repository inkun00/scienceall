import { placeHand, planarGrip } from './surfaceGrip.js';
import { benchRenderer, liveInstrument, tiledWall, openHook, closeView, checkpointBodies } from './benchTools.js';
import { panDropOffset, validNotch, panDirections, goodLift, atDock, completedRun, plankClear, rampSample, validRamp, springSample } from '../physics/forceEvidence.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';
import { elapsedSeconds } from './frameTime.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { initializePhysics } from '../physics/piston3d.js';
import { createLabCameraRig } from './labCamera3d.js';
import { bindPointerController } from './labDragController.js';
import {
  BALANCE_WEIGHTS,
  PARCELS,
  RAMP_SPECS,
  balanceTorque,
  gripAngularVelocity,
  canLoadDish,
  leverContact,
  rampPose,
  rampGravityMarks,
  stepBalanceBeam,
  stepSpringOscillator,
  targetSpringExtension,
} from '../physics/forceUnit3d.js';

const { PI } = Math;
const { clamp } = THREE.MathUtils;
const STEP = 1 / 60;
const loader = new GLTFLoader();

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d') };
}

function makeWoodTexture(base = '#c69a6b') {
  const { canvas, context: ctx } = makeCanvas(1024, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 256);
  for (let row = 0; row < 256; row += 2) {
    const tone = Math.sin(row * 1.4) + Math.cos(row * 0.22);
    ctx.strokeStyle = tone > 0 ? 'rgba(95,55,28,0.11)' : 'rgba(255,232,196,0.16)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 12) {
      const y = row + 1.2 * Math.sin(x / 120 + row * 0.015);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Pull a dynamic Rapier rigid body smoothly toward a 3D target with bounded speed
// so it STILL collides solidly with floors, walls, and fixtures (never teleports through!).
function pullBodyToward(body, target, gain = 16, maxSpeed = 6.5) {
  const p = body.translation();
  const vx = (target.x - p.x) * gain;
  const vy = (target.y - p.y) * gain;
  const vz = (target.z - p.z) * gain;
  const len = Math.hypot(vx, vy, vz);
  const s = len > maxSpeed ? maxSpeed / len : 1;
  body.setLinvel({ x: vx * s, y: vy * s, z: vz * s }, true);
}

// Gently damp rotation toward upright while held in the student's hand.
function dampBodyUpright(body) {
  const q = body.rotation();
  const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w), 'YXZ');
  body.setAngvel({ x: -euler.x * 8, y: body.angvel().y * 0.8, z: -euler.z * 8 }, true);
}

function syncMeshToBody(mesh, body) {
  const p = body.translation();
  const q = body.rotation();
  mesh.position.set(p.x, p.y, p.z);
  mesh.quaternion.set(q.x, q.y, q.z, q.w);
}

async function createStudioRoom(canvas, envelope, camOptions = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = .85;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d2e0de');

  const cameraRig = createLabCameraRig(canvas, envelope, { padding:1.035, ...camOptions });
  const draw = benchRenderer(renderer,scene,cameraRig.camera);
  const read = liveInstrument(canvas);
  const resources = new Set();
  const textures = new Set();
  // A studio reflection map keeps brass, steel and enamel distinct as the camera turns.
  const studio = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.38;
  resources.add(env);
  studio.dispose();
  pmrem.dispose();

  function material(color, metalness = 0.04, roughness = 0.6) {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    resources.add(m);
    return m;
  }

  function box(parent, w, h, d, x, y, z, mat, radius = 0) {
    const geo = radius > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2))
      : new THREE.BoxGeometry(w, h, d);
    resources.add(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function createWallBoard(x, y, z, w = 2.1, h = 0.68) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    scene.add(g);
    box(g, w + 0.16, h + 0.16, 0.1, 0, 0, 0, material('#3a5c6b', 0.16, 0.5), 0.04);
    const { canvas: surf, context } = makeCanvas(640, 200);
    const tex = new THREE.CanvasTexture(surf);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.add(tex);
    const face = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    resources.add(face);
    const geo = new THREE.PlaneGeometry(w, h);
    resources.add(geo);
    const panel = new THREE.Mesh(geo, face);
    panel.position.set(0, 0, 0.056);
    g.add(panel);
    let last;
    return (key, paint) => {
      if (last === key) return;
      last = key;
      context.clearRect(0, 0, 640, 200);
      paint(context, 640, 200);
      tex.needsUpdate = true;
    };
  }

  scene.add(new THREE.HemisphereLight(0xf6fbff, 0xe5ded4, 1.12));
  const key = new THREE.DirectionalLight(0xfff4dd, 1.82);
  key.position.set(-3.2, 7.2, 4.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6.2, right: 6.2, top: 5.0, bottom: -4.2, near: 0.1, far: 24 });
  key.shadow.normalBias = 0.015;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc8ecff, 0.92);
  fill.position.set(3.5, 4.2, -2.8);
  scene.add(fill);

  // Tabletop / warehouse floor + tiled wall
  const wood = material('#ffffff', 0.02, 0.76);
  wood.map = makeWoodTexture();
  textures.add(wood.map);
  box(scene, 15, 0.24, 7.0, 0, -0.12, 0, wood, 0.04);

  const wallBase = material('#c2cfce', 0.04, 0.75);
  const wallTile = material('#adbfbe', 0.04, 0.68);
  const steel = material('#6f848c', 0.42, 0.38);
  box(scene, 15, 6, 0.14, 0, 2.8, -1.85, wallBase);
  tiledWall(scene,wallTile,resources);
  box(scene, 15, 0.1, 0.14, 0, 0.05, -1.72, steel);

  // Load sculpted Blender 3D hand rig into every lab!
  const handGltf = await loader.loadAsync('/models/g3-force-hand.glb');
  const handRoot = handGltf.scene;
  const hands = {
    push: handRoot.getObjectByName('HandPush'),
    pull: handRoot.getObjectByName('HandPull'),
    grab: handRoot.getObjectByName('HandGrab'),
  };
  for (const h of Object.values(hands)) {
    if (!h) continue;
    h.visible = false;
    h.scale.setScalar(1.35);
    h.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  }
  scene.add(handRoot);

  function showHand(spec) {
    for (const h of Object.values(hands)) {
      if (h) h.visible = false;
    }
    if (!spec) return;
    const h = hands[spec.pose] ?? hands.grab;
    if (!h) return;
    h.visible = true;
    placeHand(canvas, h, spec);
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    cameraRig.resize();
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  function preparePart(node, part, targets, map) {
    if (!node) return;
    if (part && !map[part]) map[part] = [];
    node.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        child.material = child.material.clone();
        resources.add(child.material);
      }
      if (part) {
        child.userData.part = part;
        targets.push(child);
        map[part].push(child);
      }
    });
  }

  let highlighted;
  function setHighlights(map, activePart) {
    if (highlighted === activePart) return;
    highlighted = activePart;
    for (const [part, list] of Object.entries(map)) {
      const active = activePart === part;
      for (const m of list) {
        if (!m.material?.emissive) continue;
        m.material.emissive.setHex(active ? 0x2a4540 : 0x000000);
        m.material.emissiveIntensity = active ? 0.34 : 0;
      }
    }
  }

  function dispose(extraRoots = []) {
    draw.dispose();
    cameraRig.dispose();
    observer.disconnect();
    for (const root of [handRoot, ...extraRoots]) {
      root?.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
          else n.material.dispose();
        }
      });
    }
    for (const r of resources) r.dispose();
    for (const t of textures) t.dispose();
    renderer.dispose();
  }

  return {
    renderer, scene, camera: cameraRig.camera, cameraRig,
    draw, read, material, box, textures, createWallBoard, preparePart, setHighlights, showHand, dispose,
  };
}


function addTableWalls(world, halfX = 3.2, halfZ = 1.65) {
  // Tabletop + perimeter invisible bounds so rolling weights/parcels stay on the lab table
  world.createCollider(RAPIER.ColliderDesc.cuboid(5.5, 0.12, 3.2).setTranslation(0, -0.12, 0).setFriction(0.68).setRestitution(0.12));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 1.5, 3.2).setTranslation(-halfX - 0.12, 1.4, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 1.5, 3.2).setTranslation(halfX + 0.12, 1.4, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(5.5, 1.5, 0.12).setTranslation(0, 1.4, -halfZ - 0.12));
  world.createCollider(RAPIER.ColliderDesc.cuboid(5.5, 1.5, 0.12).setTranslation(0, 1.4, halfZ + 0.12));
}

// ===========================================================================
// LAB 2: Full 6-DOF Rapier 3D Pan Balance (g3-1-force/level — 흔들리는 무게 검사대)
// - All 3 weights start on the floor in front of the stand!
// - Full 6-DOF drop, bounce, roll, collision against table, stand, pans, and other weights!
// ===========================================================================
export async function mountBalance3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.35, -0.1, -1.1), new THREE.Vector3(2.35, 2.35, 1.2));
  const room = await createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.4, 3.3, 8.8), fov: 32 });
  const gltf = await loader.loadAsync('/models/g3-force-balance.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.textures.add(map));

  const stand = root.getObjectByName('BalanceStand');
  const beam = root.getObjectByName('BalanceBeam');
  const leftPan = root.getObjectByName('LeftPan');
  const rightPan = root.getObjectByName('RightPan');
  const weightSpecs = [
    { id: '0', node: root.getObjectByName('Weight1A'), r: .114, h: 0.20, mass: 1.0, start: { x: -0.78, y: 0.10, z: 0.78 } },
    { id: '1', node: root.getObjectByName('Weight2'), r: .132, h: 0.30, mass: 2.0, start: { x: 0.0, y: 0.15, z: 0.84 } },
    { id: '2', node: root.getObjectByName('Weight1B'), r: .114, h: 0.20, mass: 1.0, start: { x: 0.78, y: 0.10, z: 0.78 } },
  ];

  const poses = [beam,leftPan,rightPan,...weightSpecs.map(w=>w.node)];
  // Hanging eyes sit on the curved pins, with room for the dish to clear the pillar.
  const brass = room.material('#d89e47',.78,.28);
  for (const side of [-1,1]) {
    beam.getObjectByName('EndHook_'+side).visible = false;
    for (const notch of [2,3,4]) {
      const x = side * notch * .38;
      openHook(beam, 'BalancePin_'+side+'_'+notch, x,-.041,.042,.012,brass);
      for (let i=0;i<notch;i++) room.box(beam,.012,.048,.007,x+(i-(notch-1)/2)*.025,.003,.046,brass);
    }
  }
  const targets = [];
  const partMap = {};
  room.preparePart(stand, null, targets, partMap);
  room.preparePart(beam, null, targets, partMap);
  room.preparePart(leftPan, 'left', targets, partMap);
  room.preparePart(rightPan, 'right', targets, partMap);
  for (const w of weightSpecs) room.preparePart(w.node, w.id, targets, partMap);

  const zero = root.getObjectByName('ZeroPlate');
  zero.position.set(0,.58,.123);
  zero.scale.x *= 1.4;
  const ink = room.material('#28373b');
  const red = room.material('#bb3b24');
  for (let i=-5;i<=5;i++) {
    room.box(stand,.012,i===0 ? .16 : .09,.012,.053*i,.58,.15,i===0 ? red : ink);
  }
  root.getObjectByName('PointerNeedle').position.z = .18;
  for (const w of weightSpecs) {
    // Same alloy and nearly twice the volume for the double mass.
    const radialScale = w.r / (w.mass === 2 ? .160 : .125);
    w.node.scale.x *= radialScale;
    w.node.scale.z *= radialScale;
    for (let i=0;i<w.mass;i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(w.r/radialScale,.006,8,40),ink);
      ring.rotation.x = PI / 2;
      ring.position.y = (i-(w.mass-1)/2)*.046;
      w.node.add(ring);
    }
  }
  const paintBoard = room.createWallBoard(0, 2.11, -1.68, 2.55, 0.58);

  // Real 6-DOF Rapier 3D world
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 8;
  addTableWalls(world, 2.6, 1.35);

  // Stand static colliders
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.68, 0.055, 0.36).setTranslation(0, 0.055, 0).setFriction(0.6));
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.75, 0.095).setTranslation(0, 0.86, 0).setFriction(0.5));

  // Kinematic-position compound pan dishes (solid bottom disc + 10 raised rim walls!)
  function createPanBody(x, y) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, 0));
    const dishCol = world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.028, 0.35).setTranslation(0, -0.78, 0).setFriction(0.78).setRestitution(.01),
      body,
    );
    for (let i = 0; i < 10; i++) {
      const a = (i * 2 * PI) / 10;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.025, 0.045, 0.13)
          .setTranslation(0.365 * Math.cos(a), -0.735, 0.365 * Math.sin(a))
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          .setFriction(0.55)
          .setRestitution(.04),
        body,
      );
    }
    return { body, dishCol };
  }
  const leftPanPhys = createPanBody(-1.52, .814);
  const rightPanPhys = createPanBody(1.52, .814);
  const pans = {left:leftPanPhys, right:rightPanPhys};
  const mounted = {left:initialValue.panSetup?.left === true, right:initialValue.panSetup?.right === true};
  const slots = {left:validNotch(initialValue.slots?.left),right:validNotch(initialValue.slots?.right)};
  const arm = 1.52;
  const panAnchor = (side, notch=slots[side]) => {
    const dx = (side === 'left' ? -1 : 1) * notch * .38;
    return new THREE.Vector3(dx*Math.cos(angle)+.083*Math.sin(angle),
      1.64+dx*Math.sin(angle)-.083*Math.cos(angle)-.055,0);
  };
  const panRest = side => new THREE.Vector3(side==='left' ? -arm : arm,.814,0);
  const nearest = (side,x) => clamp(Math.round(Math.abs(x)/(.38*Math.cos(angle))),2,4);
  onHint?.(mounted.left && mounted.right ? '걸어 둔 접시를 복원했어요. 추와 걸이 위치를 바꿔 보세요.' :
    '접시의 둥근 고리를 저울대 아래 2·3·4칸 걸이에 걸어 보세요. 양끝은 4칸이에요.');

  // Full 6-DOF dynamic weight bodies — ALWAYS start resting on the floor!
  const weightBodies = {};
  for (const w of weightSpecs) {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(w.start.x, w.start.y, w.start.z)
        .setLinearDamping(0.25)
        .setAngularDamping(1.35)
        .setCcdEnabled(true),
    );
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(w.h / 2, w.r)
        .setDensity(w.mass / (PI * w.r * w.r * w.h))
        .setFriction(0.62)
        .setRestitution(.015),
      body,
    );
    // Top knob collider so rolling/tipping feels genuinely weighted
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.04, w.r * 0.55).setTranslation(0, w.h / 2 + 0.04, 0).setDensity(0).setFriction(0.5).setRestitution(.04),
      body,
    );
    weightBodies[w.id] = { body, col, spec: w };
  }

  let checks = panDirections(initialValue);
  const panTrials = {...initialValue.panTrials};
  let touched = false;
  let restingFrames = 0;
  let savedLayout = '';
  let angle = Number.isFinite(initialValue.panAngle) ? clamp(initialValue.panAngle,-.24,.24) : 0;
  let omega = 0;
  let held = null; // { id, target }
  let steadyFrames = 0;
  let lastReportedKey = '';
  let lastExplanation = '';
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  function saveSetup(loads, storePose=true) {
    const panPoses = {};
    if (storePose) for (const {body,spec} of Object.values(weightBodies)) {
      const p = body.translation(), q = body.rotation();
      panPoses[spec.id] = [p.x,p.y,p.z,q.x,q.y,q.z,q.w];
    }
    onChange?.({...initialValue, panAngle:angle, panPoses, panSetup:{...mounted}, slots:{...slots}, panLoads:{...loads},
      panTrials:{...panTrials}, panChecks:[...checks], ready:checks.length === 3});
  }
  for (const side of ['left','right']) {
    const pos = mounted[side] ? panAnchor(side) : panRest(side);
    pans[side].body.setTranslation(pos,true);
    const items = weightSpecs.filter(w=>initialValue.panLoads?.[w.id]===side);
    items.forEach((w,i)=>{
      const dx = i%2 ? .155 : -.155;
      weightBodies[w.id].body.setTranslation({x:pos.x+dx,y:pos.y-.74+w.h/2+(i===2 ? .32 : 0),z:0},true);
    });
  }
  for (const {body,spec} of Object.values(weightBodies)) {
    const pose = initialValue.panPoses?.[spec.id];
    if (!Array.isArray(pose) || pose.length!==7 || !pose.every(Number.isFinite)) continue;
    const [x,y,z,i,j,k,w] = pose;
    if (Math.abs(x)>2.6 || y<0 || y>2.5 || Math.abs(z)>1.35 || Math.abs(Math.hypot(i,j,k,w)-1)>.001) continue;
    body.setTranslation({x,y,z},true);
    body.setRotation({x:i,y:j,z:k,w},true);
  }
  function moved() {
    touched = true;
    restingFrames = steadyFrames = 0;
    savedLayout = '';
  }
  function still({body}) {
    const v=body.linvel(), a=body.angvel();
    return Math.hypot(v.x,v.y,v.z)<.045 && Math.hypot(a.x,a.y,a.z)<.19;
  }
  function openSpot(id,side,x) {
    const origin = pans[side].body.translation();
    const loads = detectPanLoads(true);
    const occupied = [];
    for (const w of weightSpecs) {
      if (w.id === id || loads[w.id] !== side) continue;
      const p = weightBodies[w.id].body.translation();
      occupied.push({x:p.x-origin.x, z:p.z-origin.z, r:w.r});
    }
    const delta = panDropOffset(x-origin.x, side, weightBodies[id].spec.r, occupied);
    return {x:origin.x+delta.x,z:origin.z+delta.z};
  }
  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    checkpoint() {
      const restore = checkpointBodies([leftPanPhys.body,rightPanPhys.body,...Object.values(weightBodies).map(v=>v.body)]);
      const before = { angle, omega, restingFrames };
      return () => {
        held = null;
        ({ angle, omega, restingFrames } = before);
        restore();
        steadyFrames = 0;
        onHint?.('취소했어요. 접시와 추를 원래 위치로 돌렸어요.');
      };
    },
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      if (pans[picked.part]) {
        const loads = detectPanLoads(true);
        const origin = pans[picked.part].body.translation();
        planeZ.constant = -picked.point.z;
        const cargo = weightSpecs.filter(w=>loads[w.id]===picked.part).map(w=>{
          const b = weightBodies[w.id].body, p = b.translation();
          b.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
          return {b,offset:new THREE.Vector3(p.x-origin.x,p.y-origin.y,p.z-origin.z)};
        });
        held = { id:picked.part, pan:true, cargo, target:new THREE.Vector3(origin.x,origin.y,0),
          offset:planarGrip(picked.point,origin,'z') };
        return {cursor:'grab'};
      }
      const wb = weightBodies[picked.part];
      if (!wb) return {};
      const pos = wb.body.translation();
      planeZ.constant = -picked.point.z;
      wb.body.setGravityScale(0, true);
      held = { id:picked.part, offset:planarGrip(picked.point,pos,'z'),
        target:new THREE.Vector3(pos.x,Math.max(.35,pos.y),pos.z) };
      onHint?.(`${BALANCE_WEIGHTS[Number(picked.part)].label}를 들었어요. 접시 위나 바닥에 놓아 보세요!`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      // Aim toward z = 0 plane (plane of the balance pans) when lifted high, else keep natural depth
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3());
      if (hit) {
        if (held.pan) {
          held.target.copy(hit).add(held.offset);
          held.target.z = 0; // The hook rail fixes depth, even when grabbing the front rim.
          held.target.y = clamp(held.target.y,.814,1.96);
          held.target.x = held.id==='left' ? clamp(held.target.x,-2.1,-.65) : clamp(held.target.x,.65,2.1);
          const targetAnchor = panAnchor(held.id, nearest(held.id,held.target.x));
          if (held.target.distanceTo(targetAnchor)<.23) held.target.copy(targetAnchor);
        } else {
          hit.add(held.offset);
          const side = hit.x < 0 ? 'left' : 'right';
          const pan = mounted[side] ? panAnchor(side) : panRest(side);
          const overRim = Math.abs(hit.x-pan.x)<.41 && hit.y>pan.y-.96;
          // Approach the rim from the front. Lifting straight from the bench otherwise
          // jams the weight under the dish when dragging diagonally.
          held.over = overRim ? side : null;
          held.aim = hit.x;
          const spot = overRim ? openSpot(held.id,side,hit.x) : {x:hit.x,z:.72};
          held.target.set(clamp(spot.x,-2.15,2.15),clamp(hit.y,overRim ? pan.y-.44 : .16,2.05),spot.z);
        }
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      if (held.pan) {
        const slot = nearest(held.id,held.target.x);
        mounted[held.id] = held.target.distanceTo(panAnchor(held.id,slot)) < .26;
        if (mounted[held.id]) slots[held.id] = slot;
        const anchor = mounted[held.id] ? panAnchor(held.id) : panRest(held.id);
        pans[held.id].body.setTranslation(anchor,true);
        for (const {b,offset} of held.cargo) {
          b.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
          b.setTranslation(anchor.clone().add(offset),true);
          b.setLinvel({x:0,y:0,z:0},true);
          b.setAngvel({x:0,y:0,z:0},true);
        }
        onHint?.(mounted.left && mounted.right ? '이제 추를 양쪽 접시에 놓아 보세요. 검은 띠 하나가 한 눈금이에요.' :
          mounted[held.id] ? '반대편 접시도 들어서 걸어 보세요.' : '위쪽 고리가 저울대 끝에 닿게 올려 보세요.');
        held = null;
        moved();
        return;
      }
      const wb = weightBodies[held.id];
      const drop = wb.body.translation();
      const pan = panAnchor(drop.x < 0 ? 'left' : 'right');
      if (Math.abs(drop.x-pan.x)<.31 && Math.abs(drop.z)<.25 && drop.y>pan.y-.68) {
        wb.body.setLinvel({x:0,y:0,z:0},true);
        wb.body.setAngvel({x:0,y:0,z:0},true);
      }
      wb.body.setGravityScale(1, true);
      moved();
      onHint?.('추를 놓았어요. 저울이 멈추면 양쪽 무게와 걸이 거리를 비교해 보세요.');
      held = null;
      steadyFrames = 0;
    },
  });

  function detectPanLoads(includeRest = false) {
    const loads = {};
    const lp = leftPanPhys.body.translation();
    const rp = rightPanPhys.body.translation();
    for (const w of weightSpecs) {
      if (held?.id === w.id) continue;
      const wb = weightBodies[w.id];
      const p = wb.body.translation();
      const v = wb.body.linvel();
      if (Math.hypot(v.x, v.y, v.z) > 1.4) continue;
      const inLeft = Math.hypot(p.x - lp.x, p.z - lp.z) < 0.37 && p.y > lp.y - 0.82 && p.y < lp.y - 0.25;
      const inRight = Math.hypot(p.x - rp.x, p.z - rp.z) < 0.37 && p.y > rp.y - 0.82 && p.y < rp.y - 0.25;
      if ((includeRest || mounted.left) && inLeft) loads[w.id] = 'left';
      else if ((includeRest || mounted.right) && inRight) loads[w.id] = 'right';
    }
    return loads;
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

    let loads = detectPanLoads();
    let { leftMass, rightMass, torque, direction } = balanceTorque(loads,slots.left,slots.right);

    while (acc >= STEP) {
      if (held && !held.pan) {
        const wb = weightBodies[held.id];
        const pos = wb.body.translation();
        const target = held.target.clone();
        if (held.over) {
          const spot = openSpot(held.id,held.over,held.aim);
          target.x = spot.x;
          target.z = pos.z>.43 && pos.y < target.y-.05 ? .68 : spot.z;
        }
        pullBodyToward(wb.body,target, 18, 6.5);
        wb.body.setAngvel(gripAngularVelocity(wb.body.rotation(),wb.body.angvel().y),true);
      }

      if (held?.pan) {
        for (const {b,offset} of held.cargo) b.setNextKinematicTranslation(held.target.clone().add(offset));
      }
      const nextBeam = stepBalanceBeam({ angle, omega, torque, dt: STEP });
      angle = nextBeam.angle;
      omega = nextBeam.omega;

      for (const side of ['left','right']) {
        const rest = {x:side==='left' ? -arm : arm, y:.814, z:0};
        pans[side].body.setNextKinematicTranslation(held?.id===side ? held.target :
          mounted[side] ? panAnchor(side) : rest);
      }

      world.step();
      acc -= STEP;

      loads = detectPanLoads();
      ({ leftMass, rightMass, torque, direction } = balanceTorque(loads,slots.left,slots.right));
      // Record only the settled configuration after an actual manipulation.
      // A reload, or a weight passing through the dish on its way out, is not a trial.
      const resting = touched && !held && nextBeam.settled;
      const unsettled = resting ? Object.values(weightBodies).filter(weight => !still(weight)) : [];
      const stable = resting && !unsettled.some(({body,spec}) => {
        const p = body.translation();
        return (mounted.left && canLoadDish(p,spec.r,leftPanPhys.body.translation())) ||
          (mounted.right && canLoadDish(p,spec.r,rightPanPhys.body.translation()));
      });
      restingFrames = stable ? restingFrames+1 : 0;
      if (restingFrames >= 14 && !unsettled.some(({body}) => Math.abs(body.linvel().y) > .08)) {
        const actual = detectPanLoads(true);
        const layout = JSON.stringify([actual,mounted,slots,unsettled.length===0]);
        if (layout !== savedLayout) {
          savedLayout = layout;
          saveSetup(actual);
        }
      }
      if (!held && nextBeam.settled && mounted.left && mounted.right && slots.left !== slots.right && leftMass && rightMass) {
        const description = direction === 0 ? '두 곱이 같아 수평이에요.' :
          direction > 0 ? '왼쪽의 곱이 커서 내려가요.' : '오른쪽의 곱이 커서 내려가요.';
        const key = [leftMass,rightMass,slots.left,slots.right].join(':');
        if (key !== lastExplanation) {
          lastExplanation = key;
          onHint?.(`${leftMass} × ${slots.left}칸과 ${rightMass} × ${slots.right}칸을 비교해요. ${description} 세 기록은 양쪽을 같은 칸에 걸어야 남아요.`);
        }
      } else lastExplanation = '';
      if (leftMass > 0 && rightMass > 0 && stable && slots.left === slots.right) {
        steadyFrames += 1;
        if (steadyFrames >= 25 && !checks.includes(direction)) {
          checks = [...checks, direction];
          const keyStr = JSON.stringify(checks);
          if (keyStr !== lastReportedKey) {
            lastReportedKey = keyStr;
            panTrials[direction] = {loads:{...loads},notch:slots.left};
            saveSetup(loads);
            onHint?.(direction === 0 ? '양팔저울이 수평을 이루었어요!' : direction > 0 ? '왼쪽이 더 무거워 내려갔어요!' : '오른쪽이 더 무거워 내려갔어요!');
          }
        }
      } else {
        steadyFrames = 0;
      }
    }

    beam.rotation.z = angle;
    const lp = leftPanPhys.body.translation();
    const rp = rightPanPhys.body.translation();
    leftPan.position.set(lp.x, lp.y, lp.z);
    rightPan.position.set(rp.x, rp.y, rp.z);

    for (const w of weightSpecs) {
      syncMeshToBody(w.node, weightBodies[w.id].body);
    }

    if (held?.pan) {
      const p = pans[held.id].body.translation();
      room.showHand({pose:'grab',x:p.x,y:p.y,z:p.z});
    } else if (held) {
      const p = weightBodies[held.id].body.translation();
      const h = weightBodies[held.id].spec.h;
      room.showHand({ pose: 'grab', x: p.x, y: p.y + h / 2 + 0.08, z: p.z });
    } else {
      room.showHand(null);
    }

    const stateLabel = !mounted.left || !mounted.right ? '접시를 걸어 보세요' :
      Math.abs(omega)>.02 ? '흔들리는 중' : direction > 0 ? '왼쪽이 내려감' : direction < 0 ? '오른쪽이 내려감' : '양팔저울이 수평!';
    const display = `왼쪽 ${leftMass} × ${mounted.left ? slots.left : '–'} · 오른쪽 ${rightMass} × ${mounted.right ? slots.right : '–'} · ${stateLabel}`;
    paintBoard(`${display}|${mounted.left}|${mounted.right}|${leftMass}|${rightMass}|${direction}|${checks.length}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 34px sans-serif';
      c.textAlign = 'left';
      c.fillText(`왼쪽 ${leftMass} × ${mounted.left ? slots.left+'칸' : '–'}     오른쪽 ${rightMass} × ${mounted.right ? slots.right+'칸' : '–'}`, 26, 68);
      c.fillStyle = direction === 0 ? '#1b7a57' : '#9c4b23';
      c.font = 'bold 32px sans-serif';
      c.fillText(`${stateLabel} (${checks.length}/3 관찰)`, 26, 142);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.read(display);
    room.draw([display, pointer.getActivePart(), ...poses.map(p=>
      [p.visible, ...[...p.position,...p.quaternion].map(n=>n.toFixed(4))])], Boolean(held));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView: () => closeView(room.cameraRig,0,.90,.14,.35,1.48),
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      pointer.cancel();
      held = null;
      angle = omega = steadyFrames = 0;
      mounted.left = mounted.right = false;
      slots.left = slots.right = 4;
      restingFrames = 0;
      touched = false;
      savedLayout = '';
      saveSetup({},false);
      for (const w of weightSpecs) {
        const b = weightBodies[w.id].body;
        b.setGravityScale(1, true);
        b.setTranslation(w.start, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      onHint?.('접시와 추를 제자리로 돌렸어요. 양쪽 접시를 다시 걸어 보세요.');
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (held) return;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const side = key === 'ArrowLeft' ? 'left' : 'right';
        const loads = detectPanLoads(true);
        const next = !mounted[side] ? 4 : slots[side] === 2 ? 0 : slots[side]-1;
        mounted[side] = next !== 0;
        slots[side] = next || 4;
        const pos = mounted[side] ? panAnchor(side) : panRest(side);
        const origin = pans[side].body.translation();
        for (const w of weightSpecs.filter(w=>loads[w.id]===side)) {
          const b = weightBodies[w.id].body, p = b.translation();
          b.setTranslation({x:pos.x+p.x-origin.x,y:pos.y+p.y-origin.y,z:p.z},true);
        }
        pans[side].body.setTranslation(pos,true);
        moved();
        onHint?.(mounted.left && mounted.right ? '1, 2, 3번 키로 추를 옮기세요.' : '반대편 접시도 걸어 보세요.');
        return;
      }
      const map = { '1': '0', '2': '1', '3': '2' };
      const id = map[key];
      if (!id) return;
      const b = weightBodies[id].body;
      const loads = detectPanLoads(true);
      const side = loads[id];
      const next = side === 'right' ? null : side === 'left' ? 'right' : 'left';
      const target = next ? (mounted[next] ? panAnchor(next) : panRest(next)) : weightBodies[id].spec.start;
      if (next) {
        Object.assign(target,openSpot(id,next,target.x));
        target.y -= .38;
      }
      b.setTranslation(target, true);
      b.setRotation({x:0,y:0,z:0,w:1},true);
      moved();
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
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
// LAB 3: Full 6-DOF Rapier 3D Spring Scale (g3-1-force/spring — 수상한 두 꾸러미)
// - Drop either parcel anywhere -> real 6-DOF gravity fall, bounce, tumble, collision!
// - Hang one or both parcels on the brass hook -> Hooke's law damped spring oscillation!
// ===========================================================================
export async function mountSpring3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.95, -0.1, -1.05), new THREE.Vector3(2.25, 2.55, 1.15));
  const room = await createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.5, 2.8, 8.4), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-force-spring.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.textures.add(map));

  const stand = root.getObjectByName('SpringStand');
  const scaleBody = root.getObjectByName('ScaleBody');
  const springHook = root.getObjectByName('SpringHook');
  const clothNode = root.getObjectByName('ClothParcel');
  const ironNode = root.getObjectByName('IronParcel');

  stand.position.set(-0.75, 0, 0);
  const instrument = new THREE.Group();
  instrument.name = 'SpringMeter';
  root.add(instrument);
  instrument.add(scaleBody, springHook);
  scaleBody.position.set(0, 0, 0);
  const socket = new THREE.Vector3(-0.53, 2.188, 0);
  const rest = new THREE.Vector3(0.12, 0.155, -0.61);
  let installed = false;
  function placeMeter(mounted) {
    installed = mounted;
    instrument.position.copy(installed ? socket : rest);
    instrument.rotation.z = installed ? 0 : PI / 2;
    onHint?.(installed ? '저울이 걸렸어요. 아래 고리에 꾸러미를 하나씩 걸어 보세요.' :
      '탁자에 누운 저울을 끌어 왼쪽 스탠드의 황동 고리에 걸어 보세요.');
  }
  placeMeter(initialValue.installed === true);
  const steel = room.material('#ddb165',.82,.22);
  root.getObjectByName('TopRing').visible = false;
  root.getObjectByName('HookCurve').visible = false;
  openHook(stand, 'SupportHook', .22,2.309,.042,.011,steel);
  openHook(springHook, 'LoadHook',0,-.008,.054,.012,steel);
  room.box(springHook,.029,.026,.073,0,.101,-.026,steel,.01);
  for (const sign of [-1,1]) {
    room.box(stand,.105,.028,.135, -.42+sign*.087,2.382,0,steel,.011);
    room.box(stand,.11,.026,.07, -.42+sign*.097,2.383,.087,steel,.012);
  }
  const poses = [instrument,springHook,clothNode,ironNode];
  const mountingRing = new THREE.Mesh(new THREE.TorusGeometry(.053,.012,10,32), room.material('#cc923d',.8,.25));
  mountingRing.position.set(0,.050,0);
  scaleBody.add(mountingRing);
  // The moving index and the printed graduation use the same vertical scale.
  const cm = .055;
  const { canvas: dial, context: ctx } = makeCanvas(200, 860);
  ctx.fillStyle = '#fcf9eb';
  ctx.fillRect(0,0,200,860);
  ctx.fillStyle = '#162e3c';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('cm',70,63);
  for (let i=0;i<=20;i++) {
    const y=220+i*cm*500;
    ctx.fillRect(0,y-2,i%2 ? 36 : 74,5);
    if (!(i%2)) ctx.fillText(String(i/2),86,y+18);
  }
  const graduation = room.material('#ffffff',0,.82);
  graduation.map = new THREE.CanvasTexture(dial);
  graduation.map.colorSpace = THREE.SRGBColorSpace;
  room.textures.add(graduation.map);
  room.box(scaleBody,.2,.86,.025,.213,-.55,.061,graduation);
  room.box(springHook,.175,.017,.02,.097,.728,.13,room.material('#dc3725'));
  root.getObjectByName('PointerDisc').position.y = .728;
  const stem = root.getObjectByName('HookStem');
  stem.scale.y *= 2.04;
  stem.scale.y *= .736;
  stem.position.y = .415;
  const glass = root.getObjectByName('AcrylicTube');
  glass.material.transparent = true;
  glass.material.opacity = .17;
  glass.material.depthWrite = false;

  const coilMat = room.material('#445864', 0.65, 0.28);
  // Scale a single helical centreline and its wire rings, avoiding per-frame allocations.
  const coilMesh = new THREE.Mesh(new THREE.BufferGeometry(), coilMat);
  coilMesh.castShadow = true;
  instrument.add(coilMesh);
  let lastLength;

  function updateCoil(topY, botY) {
    if (lastLength === botY) return;
    if (lastLength === undefined) {
      const pts = [];
      for (let i = 0; i <= 144; i++) {
        const t = i / 144, a = t * 18 * PI;
        pts.push(new THREE.Vector3(.055 * Math.cos(a), -t, .055 * Math.sin(a)));
      }
      coilMesh.geometry.dispose();
      coilMesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 144,.010,8,false);
      const position = coilMesh.geometry.attributes.position;
      coilMesh.userData.y = Array.from({length:position.count},(_,i)=>position.getY(i));
      coilMesh.frustumCulled = false;
    }
    lastLength = botY;
    const position = coilMesh.geometry.attributes.position;
    for (let i=0;i<position.count;i++) {
      const t = Math.floor(i/9) / 144;
      position.setY(i,topY+t*(botY-topY)+coilMesh.userData.y[i]+t);
    }
    position.needsUpdate = true;
  }

  const targets = [];
  const partMap = {};
  room.preparePart(stand, null, targets, partMap);
  room.preparePart(scaleBody, 'meter', targets, partMap);
  room.preparePart(springHook, 'meter', targets, partMap);
  room.preparePart(clothNode, 'cloth', targets, partMap);
  room.preparePart(ironNode, 'iron', targets, partMap);

  const paintBoard = room.createWallBoard(1.05, 1.78, -1.68, 2.15, 0.64);

  // Full 6-DOF Rapier 3D world
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableWalls(world, 2.45, 1.25);

  // Stand baseplate & vertical rod static colliders
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.64, 0.045, 0.46).setTranslation(-0.75, 0.045, 0).setFriction(0.6));
  world.createCollider(RAPIER.ColliderDesc.cylinder(1.19, 0.048).setTranslation(-1.17, 1.24, 0).setFriction(0.5));

  const parcelSpecs = {
    cloth: {
      id: 'cloth', node: clothNode, hx: 0.32, hy: 0.21, hz: 0.24, loopY: 0.26,
      mass: PARCELS.cloth.massKg, rest: 0.06, fric: 0.80, start: { x: 0.72, y: 0.21, z: 0.25 },
    },
    iron: {
      id: 'iron', node: ironNode, hx: 0.17, hy: 0.14, hz: 0.15, loopY: 0.19,
      mass: PARCELS.iron.massKg, rest: 0.16, fric: 0.55, start: { x: 1.56, y: 0.14, z: 0.35 },
    },
  };

  const parcelBodies = {};
  for (const spec of Object.values(parcelSpecs)) {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spec.start.x, spec.start.y, spec.start.z)
        .setLinearDamping(0.22)
        .setAngularDamping(0.35)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz)
        .setDensity(spec.mass / (8 * spec.hx * spec.hy * spec.hz))
        .setFriction(spec.fric)
        .setRestitution(spec.rest),
      body,
    );
    parcelBodies[spec.id] = { body, spec };
  }

  let hung = [];
  const readings = { ...initialValue.springReadings };
  let observed = [0,1].filter(i => springSample(initialValue,i));
  // Offset the two suspension points so the combined centre of mass is under the hook.
  const separation = .56;
  const ironArm = separation * PARCELS.cloth.massKg / (PARCELS.iron.massKg + PARCELS.cloth.massKg);
  const yoke = new THREE.Group();
  yoke.name = 'EqualizerBar';
  springHook.add(yoke);
  room.box(yoke,separation+.08,.022,.028,separation/2-ironArm,.004,-.049,steel,.009);
  room.box(yoke,.025,.105,.028,0,-.047,-.049,steel,.01);
  for (const x of [-ironArm,separation-ironArm]) {
    openHook(yoke,'YokeHook',x,-.066,.042,.010,steel);
  }
  yoke.visible = false;
  let extensionCm = 0;
  let velocityCm = 0;
  let held = null; // { id, target }

  function setHang(id, attached) {
    const body = parcelBodies[id].body;
    if (attached) {
      hung = [...hung,id];
      // The hook constrains the parcel until it is picked up again. The damped
      // oscillator supplies the vertical motion of the whole hanging mass.
      body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      body.setRotation({x:0,y:0,z:0,w:1},true);
    } else {
      hung = hung.filter(item => item !== id);
      body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    }
    body.setLinvel({x:0,y:0,z:0},true);
    body.setAngvel({x:0,y:0,z:0},true);
  }

  if (installed && Array.isArray(initialValue.loads)) {
    if (initialValue.loads.includes(0)) setHang('cloth',true);
    if (initialValue.loads.includes(1)) setHang('iron',true);
    extensionCm = targetSpringExtension(hung);
    if (hung.length) onHint?.(`걸어 둔 꾸러미를 복원했어요. 현재 ${extensionCm.toFixed(1)} cm예요.`);
  }
  function publish(settledSolo) {
    if (settledSolo !== undefined && !observed.includes(settledSolo)) {
      observed = [...observed, settledSolo];
      readings[settledSolo] = extensionCm;
    }
    onChange?.({
      ...initialValue,
      loads: hung.map((id) => (id === 'cloth' ? 0 : 1)),
      selected: observed,
      springReadings: { ...readings },
      installed,
      ready: observed.includes(0) && observed.includes(1),
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    checkpoint() {
      const rewind = checkpointBodies(Object.values(parcelBodies).map(p=>p.body));
      const before = {hung:[...hung],installed,extensionCm,velocityCm};
      return () => {
        held = null;
        ({ hung, extensionCm, velocityCm } = before);
        placeMeter(before.installed);
        rewind();
        onHint?.('취소했어요. 저울과 꾸러미를 잡기 전으로 돌렸어요.');
      };
    },
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      if (picked.part === 'meter') {
        if (hung.length) {
          onHint?.('먼저 꾸러미를 잡아 고리에서 빼세요.');
          return {};
        }
        const origin=instrument.position;
        const offset=planarGrip(picked.point,origin,'z').applyAxisAngle(new THREE.Vector3(0,0,1),-instrument.rotation.z);
        held = { id: 'meter', moved:false, offset, depth:picked.point.z-origin.z };
        return { cursor: 'grab' };
      }
      const pb = parcelBodies[picked.part];
      if (!pb) return {};
      // Unhook when grabbed
      if (hung.includes(picked.part)) {
        setHang(picked.part,false);
      }
      const p = pb.body.translation();
      pb.body.setGravityScale(0, true);
      held = { id:picked.part, offset:planarGrip(picked.point,p,'z'),depth:picked.point.z-p.z,
        target:new THREE.Vector3(p.x,Math.max(.35,p.y),p.z),
        lifting: p.y < .35, startX:p.x, startZ:p.z };
      onHint?.(`${PARCELS[picked.part].label}를 용수철저울 고리에 걸거나 바닥에 떨어뜨려 보세요!`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),-held.depth),new THREE.Vector3());
      if (hit) {
        const overSocket=Math.abs(hit.x-socket.x)<.19 && Math.abs(hit.y-socket.y)<.2;
        hit.add(held.offset);
        if (held.id === 'meter') {
          held.moved = true;
          instrument.rotation.z = 0;
          instrument.position.set(clamp(hit.x,-1.85,1.94),clamp(hit.y,1.29,2.56),0);
          if (overSocket || (Math.abs(hit.x-socket.x)<.33 && Math.abs(hit.y-socket.y)<.44)) instrument.position.copy(socket);
          return 'grab';
        }
        held.target.set(clamp(hit.x, -1.6, 2.05), clamp(hit.y, 0.22, 1.95), 0);
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      if (held.id === 'meter') {
        if (held.moved) {
          placeMeter(instrument.position.distanceTo(socket) < .05);
          publish();
        }
        held = null;
        return;
      }
      const pb = parcelBodies[held.id];
      const p = pb.body.translation();
      const hookY = 1.12 - extensionCm * cm;
      const loopDist = Math.hypot(p.x - socket.x, p.y + pb.spec.loopY - (hookY - 0.08));
      // A second load approaches the hook from in front of the first.
      const aimingAtHook = hung.length === 1 && Math.abs(held.target.x-socket.x)<.23 &&
        Math.abs(held.target.y-hookY)<.38 && Math.abs(p.x-socket.x)<.63;
      pb.body.setGravityScale(1, true);
      if (installed && (loopDist < .305 || aimingAtHook)) {
        if (!hung.includes(held.id)) setHang(held.id,true);
        onHint?.('고리에 걸었어요. 바늘이 멈출 때까지 눈금을 관찰하세요.');
      } else onHint?.(installed ? '꾸러미를 내려놓았어요. 둥근 고리를 저울 아래 갈고리에 맞춰 보세요.' : '꾸러미를 옮겼어요. 무게를 재려면 저울을 스탠드에 걸어 보세요.');
      publish();
      held = null;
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

    const targetCm = targetSpringExtension(hung);
    let justSettled = false;

    while (acc >= STEP) {
      const wasSteady = Math.abs(extensionCm - targetCm) < 0.025 && Math.abs(velocityCm) < 0.05;
      const next = stepSpringOscillator({ extensionCm, velocityCm, targetCm, dt: STEP });
      extensionCm = next.extensionCm;
      velocityCm = next.velocityCm;
      if (next.steady && !held && (!wasSteady || (hung.length === 1 &&
          !observed.includes(hung[0] === 'cloth' ? 0 : 1)))) justSettled = true;

      const hookY = 1.12 - extensionCm * cm;
      if (held && held.id !== 'meter') {
        const pb = parcelBodies[held.id];
        // Lift clear of the other parcel first so that dragging towards the hook
        // does not push a second load under the suspended one.
        if (pb.body.translation().y >= .61 || held.target.y < .35) held.lifting = false;
        const target = held.lifting && held.target.x < held.startX
          ? { x:held.startX, y:.72, z:held.startZ } : held.target;
        pullBodyToward(pb.body, target, 18, 6.5);
        dampBodyUpright(pb.body);
      }

      for (const id of hung) {
        const { body, spec } = parcelBodies[id];
        const arm = hung.length === 1 ? 0 : id === 'cloth' ? separation-ironArm : -ironArm;
        body.setNextKinematicTranslation({x:socket.x+arm,y:hookY-(hung.length === 1 ? .086 : .135)-spec.loopY,z:0});
      }

      world.step();
      acc -= STEP;
    }

    if (justSettled && hung.length === 2) {
      onHint?.(`함께 걸면 ${extensionCm.toFixed(1)} cm 늘어나요. 하나씩 걸었을 때와 비교하세요.`);
    }
    if (justSettled && hung.length === 1) {
      const idx = hung[0] === 'cloth' ? 0 : 1;
      publish(idx);
      onHint?.(`${PARCELS[hung[0]].label}의 눈금이 ${targetCm.toFixed(1)} cm에서 멈췄어요!`);
    }

    const hookY = 1.12 - extensionCm * cm;
    springHook.position.set(0, hookY - socket.y, 0);
    yoke.visible = hung.length === 2;
    updateCoil(-.105, springHook.position.y + .728);

    for (const pb of Object.values(parcelBodies)) syncMeshToBody(pb.spec.node, pb.body);

    if (held && held.id !== 'meter') {
      const pb = parcelBodies[held.id];
      const p = pb.body.translation();
      room.showHand({ pose: 'grab', x: p.x, y: p.y + pb.spec.loopY + 0.06, z: p.z });
    } else {
      room.showHand(null);
    }

    const display = !installed ? '스탠드에 저울을 걸어 보세요' :
      `${hung.length===2 ? '두 꾸러미' : hung.length ? PARCELS[hung[0]].label : '빈 고리'} · 늘어난 길이 ${extensionCm.toFixed(1)} cm`;
    const hungText = !installed ? '스탠드에 저울을 걸어 보세요' : hung.length === 0 ? '고리가 비어 있어요' : hung.map((id) => PARCELS[id].label).join(' + ');
    paintBoard(`${hungText}|${extensionCm.toFixed(1)}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'left';
      c.fillText('용수철이 늘어난 길이', 24, 52);
      c.fillStyle = '#456159';
      c.font = 'bold 24px sans-serif';
      c.fillText(hungText, 24, 146);
      c.textAlign = 'right';
      c.fillStyle = '#15322b';
      c.font = 'bold 64px sans-serif';
      c.fillText(`${extensionCm.toFixed(1)} cm`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.read(display);
    room.draw([display, pointer.getActivePart(), ...poses.map(p=>
      [p.visible, ...[...p.position,...p.quaternion].map(n=>n.toFixed(4))])], Boolean(held));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView: () => installed ? closeView(room.cameraRig,-.43,1.59,0,.35,1.54) :
      closeView(room.cameraRig,.84,.17,-.62,.44,.50),
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      pointer.cancel();
      for (const id of hung) setHang(id,false);
      held = null;
      extensionCm = velocityCm = 0;
      placeMeter(false);
      for (const pb of Object.values(parcelBodies)) {
        pb.body.setGravityScale(1, true);
        pb.body.resetForces(true);
        pb.body.setTranslation(pb.spec.start, true);
        pb.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        pb.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        pb.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      publish();
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (held) return;
      if (key === '3' && !hung.length) { placeMeter(!installed); publish(); return; }
      if (!installed) { onHint?.('3번 키로 저울을 먼저 걸어 보세요.'); return; }
      const id = key === '1' ? 'cloth' : key === '2' ? 'iron' : null;
      if (!id) return;
      const remove = hung.includes(id);
      setHang(id,!remove);
      if (remove) parcelBodies[id].body.setTranslation(parcelBodies[id].spec.start,true);
      publish();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      coilMesh.geometry.dispose();
      pointer.dispose();
      world.free();
      room.dispose([root]);
    },
  };
}

// ===========================================================================
// LAB 4: Full Rapier 3D Solid-Contact Lever (g3-1-force/lever — 끼인 뚜껑 들어 올리기)
// - ZERO interpenetration! Real Rapier RevoluteJoint on HatchLid, real convex-hull
//   FulcrumBlock wedge, real rigid-body LeverBar prying the lid via solid contact!
// ===========================================================================
export async function mountLever3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-2.5, -0.1, -1.1), new THREE.Vector3(2.45, 2.05, 1.1));
  const room = await createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.4, 3.2, 8.8), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-force-lever.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.textures.add(map));

  const hatchBase = root.getObjectByName('HatchBase');
  const hatchLid = root.getObjectByName('HatchLid');
  const fulcrumNode = root.getObjectByName('FulcrumBlock');
  const barNode = root.getObjectByName('LeverBar');
  hatchBase.position.set(1.42, 0, 0);
  const zinc = room.material('#c3c9c6',.82,.26);
  const rubber = room.material('#28353a',.08,.86);
  for (let i=0;i<10;i++) room.box(barNode,.022,.096,.14,-1.17+i*.041,0,0,rubber,.008);
  for (let i=0;i<18;i++) room.box(barNode,.012,.01,i%5===0 ? .11 : .065,-.7+i*.1,.033,.004,zinc);
  for (let i=-3;i<=3;i++) room.box(hatchLid,.71,.008,.023,0,.071,i*.096,zinc,.004);
  for (const z of [-.32,.32]) room.box(hatchBase,.1,.12,.19,.57,.409,z,zinc,.028);


  const poses = [hatchLid,barNode,fulcrumNode];
  // Brass pins and collars are concentric with the physical hinge, not the lid centre.
  for (const z of [-.32,.32]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.031,.031,.285,18),room.material('#ae8446',.81,.22));
    pin.rotation.x = PI/2;
    pin.position.set(.57,.415,z);
    hatchBase.add(pin);
  }
  const targets = [];
  const partMap = {};
  room.preparePart(hatchBase, null, targets, partMap);
  room.preparePart(hatchLid, null, targets, partMap);
  room.preparePart(fulcrumNode, 'fulcrum', targets, partMap);
  room.preparePart(barNode, 'bar', targets, partMap);

  const paintBoard = room.createWallBoard(-0.35, 1.76, -1.68, 2.45, 0.62);

  // Full Rapier 3D world with zero-clipping solid contacts!
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableWalls(world, 2.8, 1.3);

  // Static HatchBase compound colliders (matching Blender pit with left pry slot!)
  const hatchAnchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(1.42, 0, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.62, 0.18, 0.07).setTranslation(0, 0.18, -0.52).setFriction(0.7), hatchAnchor);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.62, 0.18, 0.07).setTranslation(0, 0.18, 0.52).setFriction(0.7), hatchAnchor);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.18, 0.46).setTranslation(0.53, 0.18, 0).setFriction(0.7), hatchAnchor);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.08, 0.12, 0.46).setTranslation(-0.54, 0.12, 0).setFriction(0.7), hatchAnchor);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.50, 0.03, 0.46).setTranslation(0, 0.03, 0).setFriction(0.7), hatchAnchor);

  // Dynamic hinged HatchLid connected to right frame edge via REAL RevoluteJoint!
  const lidBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(1.42, 0.415, 0)
      .setAngularDamping(3.5)
      .setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.57, 0.05, 0.50)
      .setDensity(40.0) // ~4.56 kg heavy riveted iron lid
      .setFriction(0.60)
      .setRestitution(0.05),
    lidBody,
  );
  // Hinge pivot at right edge of hatch (local +0.57 on hatchAnchor, +0.57 on lidBody)
  const hingeJoint = RAPIER.JointData.revolute(
    { x: 0.57, y: 0.415, z: 0 },
    { x: 0.57, y: 0, z: 0 },
    { x: 0, y: 0, z: 1 },
  );
  const createdHinge = world.createImpulseJoint(hingeJoint, hatchAnchor, lidBody, true);
  createdHinge.setLimits(-0.62, 0.01); // negative Z rotation swings left edge of lid UP!

  // Dynamic FulcrumBlock with true triangular prism convex hull (planar Z locked so it stays aligned under the lever)
  const fulcrumBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(-.55, 0.145, 0)
      .enabledTranslations(true, true, false)
      .enabledRotations(false, false, false)
      .setLinearDamping(2.0)
      .setCcdEnabled(true),
  );
  const wedgeVerts = new Float32Array([
    -0.19, -0.145, -0.29,  0.19, -0.145, -0.29,  0.0, 0.145, -0.29,
    -0.19, -0.145,  0.29,  0.19, -0.145,  0.29,  0.0, 0.145,  0.29,
  ]);
  const wedgeCol = RAPIER.ColliderDesc.convexHull(wedgeVerts)
    .setDensity(160.0) // heavy hardwood fulcrum block
    .setFriction(0.95)
    .setRestitution(0.04);
  world.createCollider(wedgeCol, fulcrumBody);

  // Dynamic LeverBar (2.40 m steel bar, free X/Y translation and Z rotation, zero pass-through!)
  const barBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(-0.55, 0.039, .78)
      .enabledTranslations(true, true, true)
      .enabledRotations(false, false, true)
      .setLinearDamping(1.2)
      .setAngularDamping(2.2)
      .setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(1.20, 0.030, 0.055)
      .setMass(.58)
      .setFriction(0.85)
      .setRestitution(0.04),
    barBody,
  );

  let held = null; // { part, target, grabLocalX, appliedMarks }
  let liftedDone = goodLift(initialValue.leverReading);
  let reading = liftedDone ? initialValue.leverReading : undefined;
  const zeroVelocity = {x:0,y:0,z:0};
  const upright = {...zeroVelocity,w:1};
  let pendingLift = null;
  let settleTicks = 0;
  if (initialValue.leverSupport && Number.isFinite(initialValue.fulcrumX)) {
    fulcrumBody.setTranslation({x:clamp(initialValue.fulcrumX,-.39,.62),y:.145,z:0},true);
  }
  if (initialValue.leverBeam) {
    barBody.setTranslation({x:clamp(initialValue.barX ?? -.18,-.32,.4),y:.325,z:0},true);
  }
  onHint?.(initialValue.leverBeam && initialValue.leverSupport ?
    '막대와 받침을 다시 놓았어요. 손잡이를 아래로 눌러 보세요.' : '왼쪽의 삼각 받침대를 끌고, 막대 끝을 뚜껑 틈에 맞춰 보세요.');
  let keyPressUntil = 0;
  function geometry() {
    const center = barBody.translation();
    const angle = 2*Math.atan2(barBody.rotation().z,barBody.rotation().w);
    const pivotX = fulcrumBody.translation().x;
    const info = leverContact(center.x,angle,pivotX,held?.isLeftHandle ? held.localGrabX : -1);
    const tipHeight = center.y+1.2*Math.sin(angle);
    const support = pivotX > -.4 && pivotX <= .63 && fulcrumBody.translation().y<.19;
    const inserted = info.inserted && Math.abs(center.z)<.39 && tipHeight>.23 && tipHeight<.86;
    const seated = Math.abs(center.z)<.30 && Math.abs(center.y+(pivotX-center.x)*Math.tan(angle)-.32)<.055;
    const required = Math.max(0,lidBody.mass()*9.81*.5*info.loadArm -
      barBody.mass()*9.81*(pivotX-center.x)) / (5*Math.max(.05,info.effortArm));
    return {support, inserted, seated, required, pivotX};
  }
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  function publish(patch = {}) {
    const {support, inserted, pivotX} = geometry();
    onChange?.({
      ...initialValue,
      leverSupport: support,
      leverBeam: inserted,
      leverReading: reading,
      fulcrumX: pivotX,
      barX: barBody.translation().x,
      ready: liftedDone,
      ...patch,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    checkpoint() {
      const rewind = checkpointBodies([fulcrumBody,barBody,lidBody]);
      return () => {
        held = pendingLift = null;
        settleTicks = keyPressUntil = 0;
        rewind();
        onHint?.('취소했어요. 받침대와 막대, 뚜껑을 원래 위치로 돌렸어요.');
      };
    },
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      const hit=picked.point;
      planeZ.constant=-hit.z;
      if (picked.part === 'fulcrum') {
        fulcrumBody.setGravityScale(0, true);
        const pos=fulcrumBody.translation();
        held = {part:'fulcrum',offset:planarGrip(hit,pos,'z'),target:new THREE.Vector3(pos.x,Math.max(.16,pos.y),0)};
        onHint?.('삼각형 받침대를 뚜껑 가까이나 멀리 옮겨 놓아 보세요.');
        return { cursor: 'grab' };
      }
      // Compute where along the lever bar the student grabbed (left end = push down!)
      const bp = barBody.translation();
      const bq = barBody.rotation();
      const invQ = new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w).invert();
      const localGrab=hit.clone().sub(bp).applyQuaternion(invQ);
      const g = geometry();
      const isLeftHandle = localGrab.x < -0.35 && g.support && g.inserted && g.seated;
      if (!isLeftHandle) barBody.setGravityScale(0, true);
      held = {
        part: 'bar',
        isLeftHandle,
        localGrab,localGrabX: clamp(localGrab.x, -1.05, 1.05),
        target: isLeftHandle ? hit.clone() : new THREE.Vector3(bp.x,bp.y,bp.z),
        appliedMarks: 0,
      };
      onHint?.(isLeftHandle
        ? '손잡이를 아래로 꾹 밀어 무거운 뚜껑을 들어 올려 보세요!'
        : '긴 막대의 오른쪽 끝을 뚜껑 아래 틈에 끼우고 받침대 위에 올려 보세요.');
      return { cursor: isLeftHandle ? 'push' : 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3());
      if (!hit) return 'grab';
      if (held.part === 'fulcrum') {
        held.target.set(clamp(hit.x+held.offset.x, -2.25, 0.62), .145, 0);
        return 'grab';
      }
      if (held.isLeftHandle) held.target.set(hit.x,clamp(hit.y,-1,1.55),0);
      else {
        const arm=held.localGrab.clone().applyQuaternion(barBody.rotation());
        const x=hit.x-arm.x;
        hit.y-=arm.y;
        const aligned = x>=-.38 && x<.34 && Math.abs(hit.y-.32)<.23;
        const y = aligned ? .324 : clamp(hit.y,.05,1.2);
        held.target.set(aligned ? -.18 : clamp(x,-1.55,.4), y, y<.19 ? .78 : 0);
      }
      if (held.isLeftHandle) return hit.y < barBody.translation().y ? 'push' : 'pull';
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      if (held.part === 'fulcrum') fulcrumBody.setGravityScale(1, true);
      else {
        // Guide the thin tip into the slot only when the user has aligned it.
        if (!held.isLeftHandle && held.target.x === -.18 && held.target.y === .324) {
          barBody.setTranslation(held.target,true);
          barBody.setRotation({x:0,y:0,z:0,w:1},true);
          barBody.setLinvel({x:0,y:0,z:0},true);
          barBody.setAngvel({x:0,y:0,z:0},true);
          onHint?.(geometry().support ? '막대가 걸렸어요. 검은 손잡이를 아래로 눌러 보세요.' : '막대 끝을 끼웠어요. 받침대를 막대 밑에 밀어 넣어 보세요.');
        }
        barBody.setGravityScale(1, true);
        barBody.resetForces(true);
        barBody.resetTorques(true);
      }
      if (pendingLift) {
        reading = pendingLift;
        liftedDone = true;
        pendingLift = null;
        onHint?.('뚜껑을 열었어요. 받침대 위치를 바꿔 비교해 보세요.');
      }
      held = null;
      settleTicks = 36;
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

    let displayMarks = held?.appliedMarks ?? 0;

    while (acc >= STEP) {
      barBody.resetForces(true);
      barBody.resetTorques(true);
      if (held?.part === 'fulcrum') {
        pullBodyToward(fulcrumBody, held.target, 28, 8.5);
      } else if (held?.part === 'bar') {
        if (held.isLeftHandle) {
          // Apply REAL physical downward/upward force at the left grip point!
          const bp = barBody.translation();
          const bq = barBody.rotation();
          const worldGrip = new THREE.Vector3(held.localGrabX, 0, 0)
            .applyQuaternion(new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w))
            .add(new THREE.Vector3(bp.x, bp.y, 0));
          const fx = clamp((held.target.x - worldGrip.x) * 28, -22, 22);
          const fy = clamp((held.target.y - worldGrip.y) * 58, -68, 35);
          barBody.addForceAtPoint({ x: fx, y: fy, z: 0 }, { x: worldGrip.x, y: worldGrip.y, z: 0 }, true);
          displayMarks = Math.max(0,-fy) / 5;
          held.appliedMarks = displayMarks;
        } else {
          // Move bar cleanly with bounded velocity so it NEVER clips through hatch/fulcrum!
          const p = barBody.translation();
          // Clear the resting block before traversing from the front of the table.
          if (p.z>.37 && held.target.z===0 && p.y<.32) {
            pullBodyToward(barBody,{x:held.target.x, y:.37, z:p.z},23,5);
          } else pullBodyToward(barBody, held.target, 23, 5);
          barBody.setAngvel({ x:0, y:0, z:-16*barBody.rotation().z },true);
        }
      }

      world.step();
      acc -= STEP;
    }

    syncMeshToBody(hatchLid, lidBody);
    syncMeshToBody(fulcrumNode, fulcrumBody);
    syncMeshToBody(barNode, barBody);

    // Measure real lid open angle from Rapier lidBody quaternion!
    const lq = lidBody.rotation();
    const lidEuler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(lq.x, lq.y, lq.z, lq.w));
    const lidOpenRad = Math.max(0, -lidEuler.z);
    const g = geometry();
    if (lidOpenRad >= 0.07 && g.seated && g.support && g.inserted &&
        ((held?.isLeftHandle && held.appliedMarks>0) || now<keyPressUntil) && !liftedDone) {
      const sample = {degrees: Math.round(lidOpenRad*180/PI), pivotX:g.pivotX};
      if (held?.isLeftHandle) {
        if (!pendingLift) onHint?.('뚜껑이 열렸어요. 손을 놓으면 관찰한 각도를 기록해요.');
        pendingLift ??= sample;
      } else {
        reading = sample;
        liftedDone = true;
        publish();
        onHint?.('지레로 뚜껑을 열었어요. 받침대 위치를 바꿔 비교해 보세요.');
      }
    }
    if (!held && settleTicks > 0 && --settleTicks === 0) {
      publish();
      if (!liftedDone) {
        if (g.support && g.seated && g.inserted) onHint?.('받침과 막대가 맞닿았어요. 왼쪽 검은 손잡이를 아래로 눌러 보세요.');
        else if (!g.support) onHint?.('삼각 받침대를 뚜껑 가까이에 놓아 보세요.');
        else onHint?.('막대의 가운데를 잡아 오른쪽 끝을 뚜껑 아래 틈에 맞춰 보세요.');
      }
    }

    // 3D Hand contact on fulcrum or lever handle!
    if (held?.part === 'fulcrum') {
      const fp = fulcrumBody.translation();
      room.showHand({ pose: 'grab', x: fp.x, y: fp.y + 0.18, z: 0.05 });
    } else if (held?.part === 'bar') {
      const bp = barBody.translation();
      const bq = barBody.rotation();
      const wp = new THREE.Vector3(held.localGrabX, 0.05, 0)
        .applyQuaternion(new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w))
        .add(new THREE.Vector3(bp.x, bp.y, 0));
      room.showHand({
        pose: held.isLeftHandle ? 'push' : 'grab',
        x: wp.x,
        y: wp.y + 0.04,
        z: bp.z + 0.04,
        pitch: held.isLeftHandle ? PI / 2 : 0,
      });
    } else {
      room.showHand(null);
    }

    const fx = fulcrumBody.translation().x;
    const requiredMarks = g.required;
    const posNote = fx > 0.15 ? '받침대가 뚜껑에 가까움 (작은 힘)' : '받침대가 뚜껑에서 멂 (큰 힘 필요)';
    const display = `${g.support && g.inserted && g.seated ? '예상 '+requiredMarks.toFixed(1)+'칸' : '받침과 막대를 맞춰요'} · 누름 ${displayMarks.toFixed(1)}칸 · ${Math.round(lidOpenRad*180/PI)}°`;
    paintBoard(`${display}|${fx.toFixed(2)}|${displayMarks.toFixed(1)}|${lidOpenRad.toFixed(2)}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 28px sans-serif';
      c.textAlign = 'left';
      c.fillText(!g.support ? '삼각 받침대를 오른쪽으로 옮겨요' : !g.inserted ? '막대 끝을 틈에 끼우세요' : posNote, 24, 52);
      c.fillStyle = '#435e56';
      c.font = 'bold 24px sans-serif';
      c.fillText(g.inserted && g.support ? `예상 ${requiredMarks.toFixed(1)}칸 · 열림 ${Math.round(lidOpenRad*180/PI)}°` : '받침대와 막대를 먼저 놓아요',24,154);
      c.textAlign = 'right';
      c.fillStyle = lidOpenRad >= 0.07 ? '#1a7954' : '#9c4c24';
      c.font = 'bold 54px sans-serif';
      c.fillText(`${displayMarks.toFixed(1)}칸`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.read(display);
    room.draw([display, pointer.getActivePart(), ...poses.map(p=>
      [p.visible, ...[...p.position,...p.quaternion].map(n=>n.toFixed(4))])], Boolean(held));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView: () => closeView(room.cameraRig,.58,.31,0,.39,1.49),
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      pointer.cancel();
      held = null;
      keyPressUntil = 0;
      fulcrumBody.setGravityScale(1, true);
      pendingLift = null;
      settleTicks = 0;
      lidBody.setTranslation({x:1.42,y:.415,z:0},true);
      lidBody.setRotation(upright,true);
      lidBody.setLinvel(zeroVelocity,true);
      lidBody.setAngvel(zeroVelocity,true);
      fulcrumBody.setTranslation({ x: -.55, y: 0.145, z: 0 }, true);
      fulcrumBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      barBody.setGravityScale(1, true);
      barBody.resetForces(true);
      barBody.resetTorques(true);
      barBody.setTranslation({ x: -0.55, y: 0.039, z: .78 }, true);
      barBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      barBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      barBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      publish();
      onHint?.('받침대와 막대를 뚜껑 앞 준비 위치로 놓았어요.');
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (held) return;
      if (key === '1') {
        const fx = fulcrumBody.translation().x;
        fulcrumBody.setTranslation({ x: fx > .25 ? -.18 : .42, y:.145, z:0 },true);
        fulcrumBody.setLinvel(zeroVelocity,true);
        if (geometry().inserted) {
          barBody.setTranslation({x:-.18,y:.325,z:0},true);
          barBody.setRotation(upright,true);
          barBody.setLinvel(zeroVelocity,true);
          barBody.setAngvel(zeroVelocity,true);
        }
        settleTicks = 36;
        publish();
      }
      if (key === '2') {
        barBody.resetForces(true);
        barBody.resetTorques(true);
        barBody.setLinvel(zeroVelocity,true);
        barBody.setAngvel(zeroVelocity,true);
        barBody.setTranslation({ x: -0.20, y: 0.325, z: 0 }, true);
        settleTicks = 36;
        barBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        publish();
      }
      if (key === 'ArrowDown') {
        const g = geometry();
        if (!g.support || !g.inserted || !g.seated) {
          onHint?.('1번으로 받침대를 놓고 2번으로 막대를 끼운 뒤 아래 방향키로 누르세요.');
          return;
        }
        const bp = barBody.translation();
        keyPressUntil = performance.now()+500;
        barBody.applyImpulseAtPoint({ x: 0, y: -1.5, z: 0 }, { x: bp.x - 1.0, y: bp.y, z: 0 }, true);
      }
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
// LAB 5: Full 6-DOF Rapier 3D Ramp & Freely Draggable Planks (g3-1-force/ramp)
// - Both SteepPlank (2 m) and GentlePlank (5 m) are draggable 3D tools!
// - CargoCart is a real 6-DOF Rapier rigid body that rolls down ramps onto the flat
//   floor, coasts with momentum, collides with walls, and can even tip over!
// ===========================================================================
export async function mountRamp3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-4.75, -0.1, -1.4), new THREE.Vector3(3.15, 2.3, 1.55));
  const room = await createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.5, 3.4, 9.8), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-force-ramp.glb');
  const root = gltf.scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.textures.add(map));

  const dock = root.getObjectByName('LoadingDock');
  const cartNode = root.getObjectByName('CargoCart');
  const steepNode = root.getObjectByName('SteepPlank');
  const gentleNode = root.getObjectByName('GentlePlank');
  dock.position.set(2.25, 0, 0);
  // The original mesh lengths are 2.02 and 3.92. Use the same metre scale as Rapier.
  const stripe = room.material('#ffcf70',.15,.45);
  for (const [plank, id, original] of [[steepNode,'steep',2.02],[gentleNode,'long',3.92]]) {
    const length = RAMP_SPECS[id].lengthM;
    plank.scale.x = length / original;
    for (let i=0;i<=length*2;i++) {
      const x = (i/(length*2)-.5)*(original-.04);
      room.box(plank,.024,.006,i%2===0 ? .28 : .13,x,.092,.39,stripe);
    }
  }
  const wheels = [];
  for (const x of [-.22,.22]) for (const z of [-.31,.31]) {
    wheels.push(room.box(cartNode,.134,.018,.012,x,-.155,z,stripe,.004));
  }
  let lastX = -4.1;

  const poses = [cartNode,steepNode,gentleNode];
  const targets = [];
  const partMap = {};
  room.preparePart(dock, null, targets, partMap);
  room.preparePart(cartNode, 'cart', targets, partMap);
  room.preparePart(steepNode, 'steep', targets, partMap);
  room.preparePart(gentleNode, 'long', targets, partMap);

  const paintBoard = room.createWallBoard(-0.6, 1.92, -1.72, 2.65, 0.62);

  // Full 6-DOF Rapier 3D world
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableWalls(world, 4.85, 1.75);

  // Elevated 1.0 m LoadingDock static collider (platform + door side posts)
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.82, 0.50, 0.87).setTranslation(2.25, 0.50, 0).setFriction(0.55));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.55, 0.08).setTranslation(2.70, 1.53, -0.50));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.55, 0.08).setTranslation(2.70, 1.53, 0.50));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 0.50, 0.46).setTranslation(2.82, 1.49, 0));

  // Two freely draggable kinematic-position ramp planks (each with deck + side rails!)
  const parkPoses = {
    steep: { x: -1.65, y: 0.045, z: -1.18, angleZ: 0, seated: false },
    long: { x: -0.95, y: 0.045, z: 1.18, angleZ: 0, seated: false },
  };

  function makePlankBody(id, len, startPose) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), startPose.angleZ);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(startPose.x, startPose.y, startPose.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
    // Smooth low-rolling-friction plank surface + low side guide rails
    world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, 0.035, 0.44).setFriction(0.06).setRestitution(0.04), body);
    for (const sz of [-0.42, 0.42]) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, 0.04, 0.025).setTranslation(0, 0.055, sz).setFriction(0.25), body);
    }
    return { body, pose: { ...startPose }, len, node: id === 'steep' ? steepNode : gentleNode };
  }

  const planks = {
    steep: makePlankBody('steep', RAMP_SPECS.steep.lengthM, parkPoses.steep),
    long: makePlankBody('long', RAMP_SPECS.long.lengthM, parkPoses.long),
  };

  // Full 6-DOF dynamic CargoCart rigid body (NO locked rotations — rolls, coasts, bounces, tips!)
  const cartStart = { x: -4.1, y: 0.28, z: 0 };
  const cartBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(cartStart.x, cartStart.y, cartStart.z)
      .setLinearDamping(0.18)
      .setAngularDamping(0.55)
      .setCcdEnabled(true),
  );
  // Four rounded contacts climb the toe of the board. Total weight 50 N = 10 marks.
  const totalMass = 50 / 9.81;
  for (const x of [-.22,.22]) for (const z of [-.27,.27]) {
    world.createCollider(RAPIER.ColliderDesc.ball(.105).setTranslation(x,-.155,z)
      .setMass(.05*totalMass).setFriction(.02).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),cartBody);
  }
  world.createCollider(RAPIER.ColliderDesc.cuboid(.34,.04,.26).setTranslation(0,-.08,0)
    .setMass(.45*totalMass).setFriction(.3),cartBody);
  world.createCollider(RAPIER.ColliderDesc.cuboid(.24,.20,.21).setTranslation(.04,.155,0)
    .setMass(.35*totalMass).setFriction(.42),cartBody);

  let run = null;
  let forceChecks = { ...(initialValue.forceChecks ?? {}) };
  let travel = { ...(initialValue.travel ?? {}) };
  let held = null;
  let livePushMarks = 0;
  let arrived = false;
  let pendingRun = null;
  for (const id of ['steep','long']) {
    if (!rampSample(initialValue,id)) { delete forceChecks[id]; delete travel[id]; }
  }
  if (validRamp(initialValue.rampId)) {
    applyPlankPose(initialValue.rampId,rampPose(initialValue.rampId));
    onHint?.('걸어 둔 경사판을 복원했어요. 수레를 다시 밀어 보세요.');
  } else onHint?.('수레를 평지에서 밀어 보거나 짧은 판과 긴 판 중 하나를 출입문에 연결해 보세요.');

  function activeSeatedRamp() {
    if (planks.steep.pose.seated) return 'steep';
    if (planks.long.pose.seated) return 'long';
    return null;
  }

  function applyPlankPose(id, pose) {
    run = pendingRun = null;
    arrived = false;
    planks[id].pose = { ...pose };
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pose.angleZ);
    // A snapped board must not launch a cart by sweeping through the room in one timestep.
    planks[id].body.setTranslation(pose,true);
    planks[id].body.setRotation(q,true);
  }

  function publish() {
    const ready = Boolean(forceChecks.steep && forceChecks.long);
    onChange?.({
      ...initialValue,
      rampId: activeSeatedRamp(),
      travel: { ...travel },
      forceChecks: { ...forceChecks },
      ready,
    });
  }

  function saveRun(result) {
    const { minMarks, spec } = rampGravityMarks(result.id);
    const measured = Number(result.peak.toFixed(1));
    run = pendingRun = null;
    forceChecks = { ...forceChecks, [result.id]: measured };
    travel = { ...travel, [result.id]: spec.lengthM };
    publish();
    onHint?.(`${spec.label}로 출입문 도착! 민 최대 힘 ${measured}칸, 경사면을 따라 아래로 끄는 중력은 ${minMarks}칸이에요.`);
  }
  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    checkpoint() {
      const rewind = checkpointBodies([cartBody]);
      const before = {steep:planks.steep.pose,long:planks.long.pose,arrived,run:run && {...run}};
      return () => {
        held = null;
        livePushMarks = 0;
        applyPlankPose('steep',before.steep);
        applyPlankPose('long',before.long);
        ({arrived,run}=before);
        rewind();
        onHint?.('취소했어요. 경사판과 수레를 제자리로 돌렸어요.');
      };
    },
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      if (picked.part === 'steep' || picked.part === 'long') {
        if (!plankClear(cartBody.translation().x,picked.part,activeSeatedRamp())) {
          onHint?.('수레와 판이 겹쳐요. 수레를 더 뒤로 당기거나 수레 바로 세우기로 복귀해 보세요.');
          return {};
        }
        const pose=planks[picked.part].pose;
        held = {part:picked.part, depth:picked.point.y,offset:planarGrip(picked.point,pose)};
        onHint?.(`${RAMP_SPECS[picked.part].label} 경사판을 잡았어요. 출입문 앞 바닥 중앙에 놓아 연결하거나 바닥 옆에 내려놓으세요!`);
        return { cursor: 'grab' };
      }
      const cp = cartBody.translation();
      held = { part:'cart', offset:planarGrip(picked.point,cp,'z'), depth:picked.point.z, target:new THREE.Vector3(cp.x,cp.y,cp.z) };
      onHint?.(activeSeatedRamp() ? '수레를 출입문까지 밀어 올려 보세요. 중간에 손을 놓으면 굴러 내려와요.' : '평지에서는 자유롭게 밀고 당겨요. 판을 놓을 때는 출발점으로 돌아오세요.');
      return { cursor: 'push' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      if (held.part === 'steep' || held.part === 'long') {
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -held.depth), new THREE.Vector3());
        if (hit) {
          hit.add(held.offset);
          const nearDock = Math.abs(hit.z) < 0.62 && hit.x > -2.3 && hit.x < 1.75;
          if (nearDock) {
            // Park the other plank neatly aside so two planks don't overlap on the dock!
            const other = held.part === 'steep' ? 'long' : 'steep';
            if (planks[other].pose.seated) applyPlankPose(other, parkPoses[other]);
            applyPlankPose(held.part, rampPose(held.part));
          } else {
            applyPlankPose(held.part, {
              x: clamp(hit.x, -2.6, 0.2),
              y: 0.045,
              z: clamp(hit.z, -1.35, 1.35),
              angleZ: 0,
              seated: false,
            });
          }
        }
        return 'grab';
      }
      const cp = cartBody.translation();
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -held.depth), new THREE.Vector3());
      if (hit) {
        hit.add(held.offset);
        held.target.set(clamp(hit.x, -4.45, 2.65), clamp(hit.y, 0.2, 1.9), clamp(cp.z, -1.2, 1.2));
        return hit.x < cp.x - 0.12 ? 'pull' : 'push';
      }
      return 'push';
    },
    onItemUp() {
      if (held && held.part !== 'cart') {
        const id = held.part;
        if (!planks[id].pose.seated) applyPlankPose(id, parkPoses[id]);
        onHint?.(planks[id].pose.seated ? '판을 연결했어요. 수레를 경사로 위로 밀어 보세요.' : '출입문 앞 중앙까지 끌어야 판이 고정돼요.');
        publish();
      }
      if (held?.part === 'cart') {
        cartBody.resetForces(true);
        if (pendingRun) saveRun(pendingRun);
      }
      held = null;
      livePushMarks = 0;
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
      cartBody.resetForces(true);
      if (held?.keyboard && now>held.until) held = null;
      if (held?.part === 'cart') {
        const cp = cartBody.translation();
        const cv = cartBody.linvel();
        const id = activeSeatedRamp();
        const angleZ = id ? planks[id].pose.angleZ : 0;
        const foot = id ? 1.43 - planks[id].len * Math.cos(angleZ) : Infinity;
        const slope = cp.x > foot - .24 && cp.x < 1.43 ? angleZ : 0;
        const dx = Math.cos(slope), dy = Math.sin(slope);
        const error = (held.target.x-cp.x)*dx + (held.target.y-cp.y)*dy;
        // Limit the travel of the compliant handle. As the cart catches up,
        // damping reduces the push, including when crossing the dock edge.
        const force = clamp(65*clamp(error,-.74,.74) - 25*(cv.x*dx+cv.y*dy),-48,48);
        cartBody.addForce({ x:force*dx, y:force*dy, z:-cp.z*8-cv.z*3 },true);
        livePushMarks = Math.abs(force)/5;
        if (id && cp.x<=foot && force>0) run = { id, peak:0, crossed:false };
        if (run?.id===id && cp.x>=foot && cp.x<1.43) {
          run.peak = Math.max(run.peak,force/5);
          if (cp.x>(foot+1.43)/2 && Math.abs(cp.z)<.38) run.crossed = true;
        }
      } else {
        livePushMarks = 0;
      }

      world.step();
      acc -= STEP;
    }

    syncMeshToBody(cartNode, cartBody);
    for (const id of ['steep', 'long']) syncMeshToBody(planks[id].node, planks[id].body);

    // Check if cart arrived on top of the 1.0 m loading dock!
    const cp = cartBody.translation();
    const seatedId = activeSeatedRamp();
    for (const w of wheels) w.rotation.z -= (cp.x-lastX)/.105;
    lastX = cp.x;
    if (completedRun(cp,seatedId,run) && !pendingRun) {
      arrived = true;
      if (held && !held.keyboard) {
        pendingRun = { ...run };
        onHint?.('출입문에 도착했어요. 손을 놓으면 경사로에서 민 힘이 기록돼요.');
      } else saveRun(run);
    }
    if (!atDock(cp)) arrived = false;

    // 3D Hand contact on cart handle or plank!
    if (held?.part === 'cart') {
      const cq = cartBody.rotation();
      const handleWorld = new THREE.Vector3(-0.34, 0.32, 0)
        .applyQuaternion(new THREE.Quaternion(cq.x, cq.y, cq.z, cq.w))
        .add(new THREE.Vector3(cp.x, cp.y, cp.z));
      room.showHand({ pose: 'push', x: handleWorld.x - 0.06, y: handleWorld.y, z: handleWorld.z, yaw: -PI / 2 });
    } else if (held?.part === 'steep' || held?.part === 'long') {
      const pp = planks[held.part].body.translation();
      room.showHand({ pose: 'grab', x: pp.x, y: pp.y + 0.16, z: pp.z });
    } else {
      room.showHand(null);
    }

    const activeSpec = seatedId ? RAMP_SPECS[seatedId] : null;
    const display = `${activeSpec ? activeSpec.lengthM+' m 판' : '평지'} · 민 힘 ${livePushMarks.toFixed(1)}칸${arrived ? ' · 도착' : activeSpec ? ' · 아래로 '+rampGravityMarks(seatedId).minMarks+'칸' : ''}`;
    paintBoard(`${display}|${seatedId}|${cp.x.toFixed(1)}|${cp.y.toFixed(1)}|${livePushMarks.toFixed(1)}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 28px sans-serif';
      c.textAlign = 'left';
      c.fillText(activeSpec ? `${activeSpec.label} (${activeSpec.lengthM} m 연결됨)` : '경사판을 출입문에 놓아 보세요', 24, 52);
      c.fillStyle = '#445e56';
      c.font = 'bold 24px sans-serif';
      c.fillText(arrived ? '화물 출입문 도착!' : '경사판을 직접 끌어 바꿀 수 있어요', 24, 146);
      c.textAlign = 'right';
      c.fillStyle = '#15322b';
      c.font = 'bold 54px sans-serif';
      c.fillText(`${livePushMarks.toFixed(1)}칸`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.read(display);
    room.draw([display, pointer.getActivePart(), ...poses.map(p=>
      [p.visible, ...[...p.position,...p.quaternion].map(n=>n.toFixed(4))])], Boolean(held));
  }
  frameId = requestAnimationFrame(tick);

  return {
    closeView: () => {
      const p = cartBody.translation();
      closeView(room.cameraRig,p.x,p.y+.24,p.z,.40,1.14);
    },
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      pointer.cancel();
      held = null;
      run = pendingRun = null;
      arrived = false;
      const startX = cartStart.x;
      cartBody.resetForces(true);
      cartBody.setTranslation({ x: startX, y: 0.28, z: 0 }, true);
      cartBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      cartBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      cartBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      onHint?.('수레를 경사로 앞 바닥에 바로 세웠어요.');
    },
    swapPlank(id) {
      if (held || !validRamp(id)) return;
      if (!plankClear(cartBody.translation().x,id,activeSeatedRamp())) {
        onHint?.('수레와 판이 겹쳐요. 수레를 더 뒤로 당기거나 수레 바로 세우기로 복귀해 보세요.');
        return;
      }
      const other = id === 'steep' ? 'long' : 'steep';
      applyPlankPose(other, parkPoses[other]);
      applyPlankPose(id, rampPose(id));
      publish();
      onHint?.(`${RAMP_SPECS[id].label}을 출입문에 놓았어요. 직접 경사판을 끌어 옮길 수도 있어요!`);
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (key === '1' || key === '2') { this.swapPlank(key === '1' ? 'steep' : 'long'); return; }
      if (key.startsWith('Arrow')) {
        const forward = key === 'ArrowRight' || key === 'ArrowUp';
        if (!held || held.keyboard) {
          held = {part:'cart', keyboard:true, target:new THREE.Vector3(forward ? 2.1 : -4.10,forward ? 1.26 : .28,0), until:performance.now()+240};
        }
      }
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
