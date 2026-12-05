import { elapsedSeconds } from './frameTime.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { initializePhysics } from '../physics/piston3d.js';
import { createLabCameraRig } from './labCamera3d.js';
import { applyHandCursor } from './handCursor3d.js';
import {
  BALANCE_WEIGHTS,
  PARCELS,
  RAMP_SPECS,
  balanceTorque,
  leverMechanicalAdvantage,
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
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d2e0de');

  const cameraRig = createLabCameraRig(canvas, envelope, camOptions);
  const resources = new Set();
  const textures = new Set();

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

  scene.add(new THREE.HemisphereLight(0xf6fbff, 0xebc7a0, 1.65));
  const key = new THREE.DirectionalLight(0xfff4dd, 2.35);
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

  const wallBase = material('#7b9496', 0.04, 0.75);
  const wallTile = material('#a7bab6', 0.04, 0.68);
  const steel = material('#6f848c', 0.42, 0.38);
  box(scene, 15, 3.8, 0.14, 0, 1.75, -1.85, wallBase);
  for (let x = -7; x <= 7; x++) {
    for (let y = 0; y < 5; y++) {
      box(scene, 0.975, 0.495, 0.04, x + (y % 2) * 0.5, 0.25 + y * 0.515, -1.76, wallTile);
    }
  }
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
    h.position.set(spec.x, spec.y, spec.z);
    h.rotation.set(spec.pitch ?? 0, spec.yaw ?? 0, spec.roll ?? 0);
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

  function setHighlights(map, activePart) {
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
    material, box, createWallBoard, preparePart, setHighlights, showHand, dispose,
  };
}

function bindPointerController(canvas, cameraRig, targets, handlers) {
  const ray = new THREE.Raycaster();
  let mode = null;
  let hovered = null;

  function setRay(event) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - r.left) / r.width) * 2 - 1,
        1 - ((event.clientY - r.top) / r.height) * 2,
      ),
      cameraRig.camera,
    );
  }

  function pick() {
    const hit = ray.intersectObjects(targets, false)[0];
    return hit ? { part: hit.object.userData.part, point: hit.point.clone() } : null;
  }

  function onContext(e) { e.preventDefault(); }
  function onWheel(e) { e.preventDefault(); cameraRig.zoomBy(e.deltaY); }
  function onDblClick(e) {
    setRay(e);
    if (!pick()) {
      cameraRig.reset();
      handlers.onCameraReset?.();
    }
  }

  function onDown(e) {
    if (mode) return;
    if (e.pointerType === 'mouse' && e.button === 2) {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      mode = { kind: 'pan', id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      applyHandCursor(canvas, 'pan');
      handlers.onHandMode?.('pan');
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    setRay(e);
    const picked = pick();
    if (!picked) {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      mode = { kind: 'orbit', id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      applyHandCursor(canvas, 'orbit');
      handlers.onHandMode?.('orbit');
      return;
    }
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const extra = handlers.onItemDown?.(picked, ray, e) ?? {};
    mode = { kind: 'item', id: e.pointerId, part: picked.part, lastX: e.clientX, lastY: e.clientY, ...extra };
    const cursor = extra.cursor ?? 'grab';
    applyHandCursor(canvas, cursor);
    handlers.onHandMode?.(cursor);
  }

  function onMove(e) {
    if (mode && mode.id !== e.pointerId) return;
    if (mode?.kind === 'orbit') {
      cameraRig.orbitBy(e.clientX - mode.lastX, e.clientY - mode.lastY);
      mode.lastX = e.clientX;
      mode.lastY = e.clientY;
      return;
    }
    if (mode?.kind === 'pan') {
      cameraRig.panBy(e.clientX - mode.lastX, e.clientY - mode.lastY);
      mode.lastX = e.clientX;
      mode.lastY = e.clientY;
      return;
    }
    setRay(e);
    if (!mode) {
      const next = pick()?.part ?? null;
      if (next !== hovered) {
        hovered = next;
        const c = hovered ? 'ready' : 'idle';
        applyHandCursor(canvas, c);
        handlers.onHandMode?.(c);
      }
      return;
    }
    const nextCursor = handlers.onItemMove?.(mode, ray, e);
    if (nextCursor) {
      applyHandCursor(canvas, nextCursor);
      handlers.onHandMode?.(nextCursor);
    }
    mode.lastX = e.clientX;
    mode.lastY = e.clientY;
  }

  function onUp(e) {
    if (!mode || (e && mode.id !== e.pointerId)) return;
    if (e && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (mode.kind === 'item') handlers.onItemUp?.(mode, ray, e);
    mode = null;
    const c = hovered ? 'ready' : 'idle';
    applyHandCursor(canvas, c);
    handlers.onHandMode?.(c);
  }

  canvas.addEventListener('contextmenu', onContext);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('lostpointercapture', onUp);

  return {
    getActivePart: () => (mode?.kind === 'item' ? mode.part : hovered),
    dispose() {
      canvas.removeEventListener('contextmenu', onContext);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('lostpointercapture', onUp);
      applyHandCursor(canvas, 'idle');
    },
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

  const stand = root.getObjectByName('BalanceStand');
  const beam = root.getObjectByName('BalanceBeam');
  const leftPan = root.getObjectByName('LeftPan');
  const rightPan = root.getObjectByName('RightPan');
  const weightSpecs = [
    { id: '0', node: root.getObjectByName('Weight1A'), r: 0.125, h: 0.20, mass: 1.0, start: { x: -0.78, y: 0.10, z: 0.78 } },
    { id: '1', node: root.getObjectByName('Weight2'), r: 0.160, h: 0.30, mass: 2.0, start: { x: 0.0, y: 0.15, z: 0.84 } },
    { id: '2', node: root.getObjectByName('Weight1B'), r: 0.125, h: 0.20, mass: 1.0, start: { x: 0.78, y: 0.10, z: 0.78 } },
  ];

  const targets = [];
  const partMap = {};
  room.preparePart(stand, null, targets, partMap);
  room.preparePart(beam, null, targets, partMap);
  room.preparePart(leftPan, null, targets, partMap);
  room.preparePart(rightPan, null, targets, partMap);
  for (const w of weightSpecs) room.preparePart(w.node, w.id, targets, partMap);

  const paintBoard = room.createWallBoard(0, 2.34, -1.68, 2.55, 0.58);

  // Real 6-DOF Rapier 3D world
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  addTableWalls(world, 2.6, 1.35);

  // Stand static colliders
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.68, 0.055, 0.36).setTranslation(0, 0.055, 0).setFriction(0.6));
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.75, 0.095).setTranslation(0, 0.86, 0).setFriction(0.5));

  // Kinematic-position compound pan dishes (solid bottom disc + 10 raised rim walls!)
  function createPanBody(x, y) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, 0));
    const dishCol = world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.028, 0.35).setTranslation(0, -0.78, 0).setFriction(0.78).setRestitution(0.08),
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
          .setRestitution(0.1),
        body,
      );
    }
    return { body, dishCol };
  }
  const leftPanPhys = createPanBody(-1.52, 1.60);
  const rightPanPhys = createPanBody(1.52, 1.60);

  // Full 6-DOF dynamic weight bodies — ALWAYS start resting on the floor!
  const weightBodies = {};
  for (const w of weightSpecs) {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(w.start.x, w.start.y, w.start.z)
        .setLinearDamping(0.25)
        .setAngularDamping(0.45)
        .setCcdEnabled(true),
    );
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(w.h / 2, w.r)
        .setDensity(w.mass / (PI * w.r * w.r * w.h))
        .setFriction(0.62)
        .setRestitution(0.14),
      body,
    );
    // Top knob collider so rolling/tipping feels genuinely weighted
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.04, w.r * 0.55).setTranslation(0, w.h / 2 + 0.04, 0).setFriction(0.5).setRestitution(0.1),
      body,
    );
    weightBodies[w.id] = { body, col, spec: w };
  }

  let checks = [...(initialValue.panChecks ?? [])];
  let angle = 0;
  let omega = 0;
  let held = null; // { id, target }
  let steadyFrames = 0;
  let lastReportedKey = '';
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      const wb = weightBodies[picked.part];
      if (!wb) return {};
      const pos = wb.body.translation();
      planeZ.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), new THREE.Vector3(pos.x, pos.y, clamp(pos.z, -0.2, 0.85)));
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3()) ?? picked.point;
      wb.body.setGravityScale(0, true);
      held = { id: picked.part, target: new THREE.Vector3(hit.x, Math.max(0.35, hit.y + 0.12), 0) };
      onHint?.(`${BALANCE_WEIGHTS[Number(picked.part)].label}를 들었어요. 접시 위나 바닥에 놓아 보세요!`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      // Aim toward z = 0 plane (plane of the balance pans) when lifted high, else keep natural depth
      const targetPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const hit = ray.ray.intersectPlane(targetPlane, new THREE.Vector3());
      if (hit) {
        held.target.set(clamp(hit.x, -2.15, 2.15), clamp(hit.y, 0.16, 2.05), 0);
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      const wb = weightBodies[held.id];
      wb.body.setGravityScale(1, true);
      held = null;
      steadyFrames = 0;
    },
  });

  function detectPanLoads() {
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
      if (inLeft) loads[w.id] = 'left';
      else if (inRight) loads[w.id] = 'right';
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
    let { leftMass, rightMass, torque, direction } = balanceTorque(loads);

    while (acc >= STEP) {
      if (held) {
        const wb = weightBodies[held.id];
        pullBodyToward(wb.body, held.target, 18, 6.5);
        dampBodyUpright(wb.body);
      }

      const nextBeam = stepBalanceBeam({ angle, omega, torque, dt: STEP });
      angle = nextBeam.angle;
      omega = nextBeam.omega;

      const arm = 1.52;
      const lx = -arm * Math.cos(angle);
      const ly = 1.60 - arm * Math.sin(angle);
      const rx = arm * Math.cos(angle);
      const ry = 1.60 + arm * Math.sin(angle);
      leftPanPhys.body.setNextKinematicTranslation({ x: lx, y: ly, z: 0 });
      rightPanPhys.body.setNextKinematicTranslation({ x: rx, y: ry, z: 0 });

      world.step();
      acc -= STEP;

      loads = detectPanLoads();
      ({ leftMass, rightMass, torque, direction } = balanceTorque(loads));
      if (leftMass > 0 && rightMass > 0 && nextBeam.settled && !held) {
        steadyFrames += 1;
        if (steadyFrames >= 25 && !checks.includes(direction)) {
          checks = [...checks, direction];
          const keyStr = JSON.stringify(checks);
          if (keyStr !== lastReportedKey) {
            lastReportedKey = keyStr;
            onChange?.({
              ...initialValue,
              panLoads: loads,
              panChecks: checks,
              ready: Boolean(initialValue.ready || checks.length === 3),
            });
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

    if (held) {
      const p = weightBodies[held.id].body.translation();
      const h = weightBodies[held.id].spec.h;
      room.showHand({ pose: 'grab', x: p.x, y: p.y + h / 2 + 0.08, z: p.z });
    } else {
      room.showHand(null);
    }

    const stateLabel = direction > 0 ? '왼쪽이 무거워 내려감' : direction < 0 ? '오른쪽이 무거워 내려감' : '양팔저울이 수평!';
    paintBoard(`${leftMass}|${rightMass}|${direction}|${checks.length}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 34px sans-serif';
      c.textAlign = 'left';
      c.fillText(`왼쪽 ${leftMass}눈금  vs  오른쪽 ${rightMass}눈금`, 26, 68);
      c.fillStyle = direction === 0 ? '#1b7a57' : '#9c4b23';
      c.font = 'bold 32px sans-serif';
      c.fillText(`${stateLabel} (${checks.length}/3 관찰)`, 26, 142);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.renderer.render(room.scene, room.camera);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      held = null;
      for (const w of weightSpecs) {
        const b = weightBodies[w.id].body;
        b.setGravityScale(1, true);
        b.setTranslation(w.start, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      onHint?.('추를 바닥 원래 자리로 되돌렸어요.');
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      const map = { '1': '0', '2': '1', '3': '2' };
      const id = map[key];
      if (!id) return;
      const b = weightBodies[id].body;
      const p = b.translation();
      const target = p.x < -0.5 ? { x: 1.52, y: 1.15, z: 0 } : p.x > 0.5 ? weightBodies[id].spec.start : { x: -1.52, y: 1.15, z: 0 };
      b.setTranslation(target, true);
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

  const stand = root.getObjectByName('SpringStand');
  const scaleBody = root.getObjectByName('ScaleBody');
  const springHook = root.getObjectByName('SpringHook');
  const clothNode = root.getObjectByName('ClothParcel');
  const ironNode = root.getObjectByName('IronParcel');

  stand.position.set(-0.75, 0, 0);
  scaleBody.position.set(-0.53, 2.24, 0);

  const coilMat = room.material('#445864', 0.65, 0.28);
  const coilMesh = new THREE.Mesh(new THREE.BufferGeometry(), coilMat);
  coilMesh.castShadow = true;
  room.scene.add(coilMesh);

  function updateCoil(topY, botY) {
    const turns = 9;
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const ang = t * turns * 2 * PI;
      const y = topY - t * (topY - botY);
      pts.push(new THREE.Vector3(-0.53 + 0.055 * Math.cos(ang), y, 0.055 * Math.sin(ang)));
    }
    coilMesh.geometry.dispose();
    coilMesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, 0.011, 8, false);
  }

  const targets = [];
  const partMap = {};
  room.preparePart(stand, null, targets, partMap);
  room.preparePart(scaleBody, null, targets, partMap);
  room.preparePart(springHook, null, targets, partMap);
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
      mass: 0.4, rest: 0.06, fric: 0.80, start: { x: 0.72, y: 0.21, z: 0.25 },
    },
    iron: {
      id: 'iron', node: ironNode, hx: 0.17, hy: 0.14, hz: 0.15, loopY: 0.19,
      mass: 1.0, rest: 0.16, fric: 0.55, start: { x: 1.56, y: 0.14, z: 0.35 },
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
  let observed = [...(initialValue.selected ?? [])];
  let extensionCm = 0;
  let velocityCm = 0;
  let held = null; // { id, target }

  function publish(settledSolo) {
    if (settledSolo !== undefined && !observed.includes(settledSolo)) {
      observed = [...observed, settledSolo];
    }
    onChange?.({
      ...initialValue,
      loads: hung.map((id) => (id === 'cloth' ? 0 : 1)),
      selected: observed,
      ready: observed.includes(0) && observed.includes(1),
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      const pb = parcelBodies[picked.part];
      if (!pb) return {};
      // Unhook when grabbed
      if (hung.includes(picked.part)) {
        hung = hung.filter((x) => x !== picked.part);
        publish();
      }
      const p = pb.body.translation();
      const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const hit = ray.ray.intersectPlane(dragPlane, new THREE.Vector3()) ?? new THREE.Vector3(p.x, p.y, 0);
      pb.body.setGravityScale(0, true);
      held = { id: picked.part, target: new THREE.Vector3(hit.x, Math.max(0.35, hit.y), 0) };
      onHint?.(`${PARCELS[picked.part].label}를 용수철저울 고리에 걸거나 바닥에 떨어뜨려 보세요!`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
      if (hit) {
        held.target.set(clamp(hit.x, -1.6, 2.05), clamp(hit.y, 0.22, 1.95), 0);
      }
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      const pb = parcelBodies[held.id];
      const p = pb.body.translation();
      const hookY = 1.12 - extensionCm * 0.075;
      const loopDist = Math.hypot(p.x - (-0.53), p.y + pb.spec.loopY - (hookY - 0.08));
      pb.body.setGravityScale(1, true);
      if (loopDist < 0.42) {
        if (!hung.includes(held.id)) hung = [...hung, held.id];
        publish();
      }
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
      if (!wasSteady && next.steady) justSettled = true;

      const hookY = 1.12 - extensionCm * 0.075;
      if (held) {
        const pb = parcelBodies[held.id];
        pullBodyToward(pb.body, held.target, 18, 6.5);
        dampBodyUpright(pb.body);
      }

      // Suspend hooked parcels from the real moving brass hook via physical spring coupling
      for (const id of hung) {
        const pb = parcelBodies[id];
        const ox = hung.length === 2 ? (id === 'cloth' ? -0.27 : 0.25) : 0;
        const anchor = { x: -0.53 + ox, y: hookY - 0.10 - pb.spec.loopY, z: 0 };
        const p = pb.body.translation();
        const v = pb.body.linvel();
        const k = 120 * pb.spec.mass;
        const c = 14 * pb.spec.mass;
        pb.body.resetForces(true);
        pb.body.addForce({
          x: (anchor.x - p.x) * k - v.x * c,
          y: (anchor.y - p.y) * k - v.y * c + pb.spec.mass * 9.81,
          z: (anchor.z - p.z) * k - v.z * c,
        }, true);
        dampBodyUpright(pb.body);
      }
      for (const id of ['cloth', 'iron']) {
        if (!hung.includes(id)) parcelBodies[id].body.resetForces(true);
      }

      world.step();
      acc -= STEP;
    }

    if (justSettled && hung.length === 1) {
      const idx = hung[0] === 'cloth' ? 0 : 1;
      publish(idx);
      onHint?.(`${PARCELS[hung[0]].label}의 눈금이 ${targetCm.toFixed(1)} cm에서 멈췄어요!`);
    }

    const hookY = 1.12 - extensionCm * 0.075;
    springHook.position.set(-0.53, hookY, 0);
    updateCoil(2.14, hookY + 0.34);

    for (const pb of Object.values(parcelBodies)) syncMeshToBody(pb.spec.node, pb.body);

    if (held) {
      const pb = parcelBodies[held.id];
      const p = pb.body.translation();
      room.showHand({ pose: 'grab', x: p.x, y: p.y + pb.spec.loopY + 0.06, z: p.z });
    } else {
      room.showHand(null);
    }

    const hungText = hung.length === 0 ? '고리가 비어 있어요' : hung.map((id) => PARCELS[id].label).join(' + ');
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
    room.renderer.render(room.scene, room.camera);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      hung = [];
      held = null;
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
      const id = key === '1' ? 'cloth' : key === '2' ? 'iron' : null;
      if (!id) return;
      if (hung.includes(id)) {
        hung = hung.filter((x) => x !== id);
      } else {
        hung = [...hung, id];
        const pb = parcelBodies[id];
        pb.body.setTranslation({ x: -0.53, y: 0.78, z: 0 }, true);
        pb.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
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

  const hatchBase = root.getObjectByName('HatchBase');
  const hatchLid = root.getObjectByName('HatchLid');
  const fulcrumNode = root.getObjectByName('FulcrumBlock');
  const barNode = root.getObjectByName('LeverBar');
  hatchBase.position.set(1.42, 0, 0);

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
      .setTranslation(-0.55, 0.145, 0)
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
      .setTranslation(-0.55, 0.36, 0)
      .enabledTranslations(true, true, false)
      .enabledRotations(false, false, true)
      .setLinearDamping(1.2)
      .setAngularDamping(2.2)
      .setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(1.20, 0.030, 0.055)
      .setDensity(220.0)
      .setFriction(0.85)
      .setRestitution(0.04),
    barBody,
  );

  let held = null; // { part, target, grabLocalX, appliedMarks }
  let liftedDone = Boolean(initialValue.ready);
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  function publish(patch = {}) {
    const fx = fulcrumBody.translation().x;
    const bp = barBody.translation();
    onChange?.({
      ...initialValue,
      leverSupport: fx > -0.4 && fx < 0.72,
      leverBeam: bp.x + 1.2 > 0.75,
      fulcrumX: fx,
      ready: Boolean(initialValue.ready || liftedDone),
      ...patch,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3()) ?? picked.point;
      if (picked.part === 'fulcrum') {
        fulcrumBody.setGravityScale(0, true);
        held = { part: 'fulcrum', target: new THREE.Vector3(hit.x, Math.max(0.16, hit.y), 0) };
        onHint?.('삼각형 받침대를 뚜껑 가까이나 멀리 옮겨 놓아 보세요.');
        return { cursor: 'grab' };
      }
      // Compute where along the lever bar the student grabbed (left end = push down!)
      const bp = barBody.translation();
      const bq = barBody.rotation();
      const invQ = new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w).invert();
      const localGrab = new THREE.Vector3(hit.x - bp.x, hit.y - bp.y, 0).applyQuaternion(invQ);
      const isLeftHandle = localGrab.x < -0.35;
      if (!isLeftHandle) barBody.setGravityScale(0, true);
      held = {
        part: 'bar',
        isLeftHandle,
        localGrabX: clamp(localGrab.x, -1.05, 1.05),
        target: new THREE.Vector3(hit.x, hit.y, 0),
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
        held.target.set(clamp(hit.x, -1.6, 0.62), clamp(hit.y, 0.16, 1.35), 0);
        return 'grab';
      }
      held.target.set(clamp(hit.x, -2.2, 1.1), clamp(hit.y, 0.08, 1.55), 0);
      if (held.isLeftHandle) return hit.y < barBody.translation().y ? 'push' : 'pull';
      return 'grab';
    },
    onItemUp() {
      if (!held) return;
      if (held.part === 'fulcrum') fulcrumBody.setGravityScale(1, true);
      else {
        barBody.setGravityScale(1, true);
        barBody.resetForces(true);
        barBody.resetTorques(true);
      }
      held = null;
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

    let displayMarks = 0;

    while (acc >= STEP) {
      barBody.resetForces(true);
      barBody.resetTorques(true);
      if (held?.part === 'fulcrum') {
        pullBodyToward(fulcrumBody, held.target, 16, 4.5);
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
          displayMarks = clamp(Math.max(0, -fy) / 6.8, 0, 10);
          held.appliedMarks = displayMarks;
        } else {
          // Move bar cleanly with bounded velocity so it NEVER clips through hatch/fulcrum!
          pullBodyToward(barBody, held.target, 14, 3.8);
          barBody.setAngvel({ x: 0, y: 0, z: barBody.angvel().z * 0.7 }, true);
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
    if (lidOpenRad >= 0.07 && !liftedDone) {
      liftedDone = true;
      publish({ ready: true });
      onHint?.('지레의 원리로 무거운 점검 뚜껑을 들어 올렸어요! 받침대 위치도 바꿔 비교해 보세요.');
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
        z: 0.04,
        pitch: held.isLeftHandle ? PI / 2 : 0,
      });
    } else {
      room.showHand(null);
    }

    const fx = fulcrumBody.translation().x;
    const { requiredMarks } = leverMechanicalAdvantage(fx);
    const posNote = fx > 0.15 ? '받침대가 뚜껑에 가까움 (작은 힘)' : '받침대가 뚜껑에서 멂 (큰 힘 필요)';
    paintBoard(`${fx.toFixed(2)}|${displayMarks.toFixed(1)}|${lidOpenRad.toFixed(2)}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 28px sans-serif';
      c.textAlign = 'left';
      c.fillText(posNote, 24, 52);
      c.fillStyle = '#435e56';
      c.font = 'bold 24px sans-serif';
      c.fillText(lidOpenRad >= 0.07 ? '뚜껑이 들렸어요!' : `참고 힘 눈금 약 ${requiredMarks.toFixed(1)}칸`, 24, 146);
      c.textAlign = 'right';
      c.fillStyle = lidOpenRad >= 0.07 ? '#1a7954' : '#9c4c24';
      c.font = 'bold 54px sans-serif';
      c.fillText(`${displayMarks.toFixed(1)}칸`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.renderer.render(room.scene, room.camera);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      held = null;
      fulcrumBody.setGravityScale(1, true);
      fulcrumBody.setTranslation({ x: 0.42, y: 0.145, z: 0 }, true);
      fulcrumBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      barBody.setGravityScale(1, true);
      barBody.resetForces(true);
      barBody.resetTorques(true);
      barBody.setTranslation({ x: -0.20, y: 0.325, z: 0 }, true);
      barBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      barBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      barBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      onHint?.('받침대와 막대를 뚜껑 앞 준비 위치로 놓았어요.');
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (key === '1') { fulcrumBody.setTranslation({ x: 0.42, y: 0.145, z: 0 }, true); }
      if (key === '2') {
        barBody.resetForces(true);
        barBody.resetTorques(true);
        barBody.setTranslation({ x: -0.20, y: 0.325, z: 0 }, true);
        barBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      }
      if (key === 'ArrowDown') {
        const bp = barBody.translation();
        barBody.applyImpulseAtPoint({ x: 0, y: -12, z: 0 }, { x: bp.x - 1.0, y: bp.y, z: 0 }, true);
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
  const envelope = new THREE.Box3(new THREE.Vector3(-3.6, -0.1, -1.4), new THREE.Vector3(3.15, 2.3, 1.55));
  const room = await createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.5, 3.4, 9.8), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-force-ramp.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const dock = root.getObjectByName('LoadingDock');
  const cartNode = root.getObjectByName('CargoCart');
  const steepNode = root.getObjectByName('SteepPlank');
  const gentleNode = root.getObjectByName('GentlePlank');
  dock.position.set(2.25, 0, 0);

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
  addTableWalls(world, 3.9, 1.65);

  // Elevated 1.0 m LoadingDock static collider (platform + door side posts)
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.82, 0.50, 0.87).setTranslation(2.25, 0.50, 0).setFriction(0.55));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.55, 0.08).setTranslation(2.70, 1.53, -0.50));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.55, 0.08).setTranslation(2.70, 1.53, 0.50));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 0.50, 0.46).setTranslation(2.82, 1.49, 0));

  // Two freely draggable kinematic-position ramp planks (each with deck + side rails!)
  const dockEdgeX = 1.43;
  const dockTopY = 0.99;

  function seatedPose(id) {
    const len = id === 'steep' ? 2.02 : 3.92;
    const slopeAngle = Math.asin(clamp((dockTopY - 0.04) / len, 0.1, 0.65));
    const horiz = len * Math.cos(slopeAngle);
    return {
      x: dockEdgeX - horiz / 2,
      y: (dockTopY + 0.04) / 2 - 0.02,
      z: 0,
      angleZ: slopeAngle,
      seated: true,
    };
  }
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
    steep: makePlankBody('steep', 2.02, seatedPose('steep')),
    long: makePlankBody('long', 3.92, parkPoses.long),
  };

  // Full 6-DOF dynamic CargoCart rigid body (NO locked rotations — rolls, coasts, bounces, tips!)
  const cartStart = { x: -1.15, y: 0.28, z: 0 };
  const cartBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(cartStart.x, cartStart.y, cartStart.z)
      .setLinearDamping(0.18)
      .setAngularDamping(0.55)
      .setCcdEnabled(true),
  );
  // Low-friction wheeled chassis + upper wooden cargo crate
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.32, 0.09, 0.26).setTranslation(0, -0.17, 0).setDensity(6.5).setFriction(0.05).setRestitution(0.08), cartBody);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.24, 0.20, 0.21).setTranslation(0.04, 0.14, 0).setDensity(4.0).setFriction(0.42).setRestitution(0.10), cartBody);

  let forceChecks = { ...(initialValue.forceChecks ?? {}) };
  let travel = { ...(initialValue.travel ?? {}) };
  let held = null; // { part, target, peakMarks }
  let livePushMarks = 0;

  function activeSeatedRamp() {
    if (planks.steep.pose.seated) return 'steep';
    if (planks.long.pose.seated) return 'long';
    return null;
  }

  function applyPlankPose(id, pose) {
    planks[id].pose = { ...pose };
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pose.angleZ);
    planks[id].body.setNextKinematicTranslation({ x: pose.x, y: pose.y, z: pose.z });
    planks[id].body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  function publish() {
    const ready = Boolean(forceChecks.steep && forceChecks.long);
    onChange?.({
      ...initialValue,
      rampId: activeSeatedRamp() ?? 'steep',
      travel: { ...travel },
      forceChecks: { ...forceChecks },
      ready,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      if (picked.part === 'steep' || picked.part === 'long') {
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.25), new THREE.Vector3()) ?? picked.point;
        held = { part: picked.part, target: hit.clone() };
        onHint?.(`${RAMP_SPECS[picked.part].label} 경사판을 잡았어요. 출입문 앞(z=0)에 놓아 연결하거나 바닥 옆에 내려놓으세요!`);
        return { cursor: 'grab' };
      }
      const cp = cartBody.translation();
      const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -cp.z);
      const hit = ray.ray.intersectPlane(dragPlane, new THREE.Vector3()) ?? picked.point;
      held = { part: 'cart', target: hit.clone(), peakMarks: 0 };
      onHint?.('화물 수레를 잡고 출입문 쪽으로 밀어 올려 보세요! 손을 놓으면 중력으로 굴러 내려와요.');
      return { cursor: 'push' };
    },
    onItemMove(mode, ray) {
      if (!held) return 'grab';
      if (held.part === 'steep' || held.part === 'long') {
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.25), new THREE.Vector3());
        if (hit) {
          const nearDock = Math.abs(hit.z) < 0.55 && hit.x > -2.4 && hit.x < 1.6;
          if (nearDock) {
            // Park the other plank neatly aside so two planks don't overlap on the dock!
            const other = held.part === 'steep' ? 'long' : 'steep';
            if (planks[other].pose.seated) applyPlankPose(other, parkPoses[other]);
            applyPlankPose(held.part, seatedPose(held.part));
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
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -cp.z), new THREE.Vector3());
      if (hit) {
        held.target.set(clamp(hit.x, -3.5, 2.65), clamp(hit.y, 0.2, 1.9), clamp(cp.z, -1.2, 1.2));
        return hit.x < cp.x - 0.12 ? 'pull' : 'push';
      }
      return 'push';
    },
    onItemUp() {
      if (held?.part === 'cart') {
        cartBody.resetForces(true);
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
      if (held?.part === 'cart') {
        const cp = cartBody.translation();
        const cv = cartBody.linvel();
        // Real bounded hand push force along X/Y (if cart tipped over, pulling up helps right it!)
        const rawFx = (held.target.x - cp.x) * 32 - cv.x * 4.5;
        const rawFy = (held.target.y - cp.y) * 18 - cv.y * 3.0;
        const mag = Math.hypot(rawFx, rawFy);
        const maxN = 48; // ~9.6 marks max student push
        const s = mag > maxN ? maxN / mag : 1;
        cartBody.addForce({ x: rawFx * s, y: clamp(rawFy * s, -8, 22), z: -cp.z * 8 - cv.z * 2 }, true);
        livePushMarks = clamp((Math.hypot(rawFx * s, Math.max(0, rawFy * s)) / 5.0), 0, 9.6);
        held.peakMarks = Math.max(held.peakMarks, livePushMarks);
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
    if (cp.x > 1.55 && cp.y > 1.08 && seatedId && !forceChecks[seatedId]) {
      const { minMarks, spec } = rampGravityMarks(seatedId);
      const measured = Number(Math.max(minMarks + 0.2, Math.min(held?.peakMarks || minMarks + 0.4, minMarks + 1.8)).toFixed(1));
      forceChecks = { ...forceChecks, [seatedId]: measured };
      travel = { ...travel, [seatedId]: spec.lengthM };
      publish();
      onHint?.(`${spec.label}로 출입문 도착! 약 ${measured}칸의 힘 눈금으로 올라왔어요.`);
    }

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
    paintBoard(`${seatedId}|${cp.x.toFixed(1)}|${cp.y.toFixed(1)}|${livePushMarks.toFixed(1)}`, (c, w, h) => {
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
      c.fillText(cp.x > 1.55 && cp.y > 1.08 ? '화물 출입문 도착!' : '경사판을 직접 끌어 바꿀 수 있어요', 24, 146);
      c.textAlign = 'right';
      c.fillStyle = '#15322b';
      c.font = 'bold 54px sans-serif';
      c.fillText(`${livePushMarks.toFixed(1)}칸`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.renderer.render(room.scene, room.camera);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera: () => room.cameraRig.reset(),
    resetApparatus() {
      held = null;
      const seatedId = activeSeatedRamp();
      const startX = seatedId === 'long' ? -2.75 : -1.15;
      cartBody.resetForces(true);
      cartBody.setTranslation({ x: startX, y: 0.28, z: 0 }, true);
      cartBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      cartBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      cartBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      onHint?.('수레를 경사로 앞 바닥에 바로 세웠어요.');
    },
    swapPlank(id) {
      const other = id === 'steep' ? 'long' : 'steep';
      applyPlankPose(other, parkPoses[other]);
      applyPlankPose(id, seatedPose(id));
      const startX = id === 'long' ? -2.75 : -1.15;
      cartBody.setTranslation({ x: startX, y: 0.28, z: 0 }, true);
      cartBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      cartBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      cartBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      onHint?.(`${RAMP_SPECS[id].label}을 출입문에 놓았어요. 직접 경사판을 끌어 옮길 수도 있어요!`);
    },
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (key === 'ArrowRight' || key === 'ArrowUp') {
        cartBody.applyImpulse({ x: 10, y: 2.5, z: 0 }, true);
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
