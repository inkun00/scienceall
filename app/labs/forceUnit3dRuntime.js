import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLabCameraRig } from './labCamera3d.js';
import { applyHandCursor } from './handCursor3d.js';
import {
  BALANCE_WEIGHTS,
  LEVER_GEOMETRY,
  PARCELS,
  RAMP_SPECS,
  balanceTorque,
  leverMechanicalAdvantage,
  rampGravityMarks,
  stepBalanceBeam,
  stepLeverLift,
  stepRampCart,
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

function createStudioRoom(canvas, envelope, camOptions = {}) {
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

  // Lighting matching Mountain-Ridge base aesthetic
  scene.add(new THREE.HemisphereLight(0xf6fbff, 0xebc7a0, 1.65));
  const key = new THREE.DirectionalLight(0xfff4dd, 2.35);
  key.position.set(-3.2, 7.2, 4.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 4.8, bottom: -4.2, near: 0.1, far: 22 });
  key.shadow.normalBias = 0.015;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc8ecff, 0.92);
  fill.position.set(3.5, 4.2, -2.8);
  scene.add(fill);

  // Workbench tabletop + tiled observatory wall
  const wood = material('#ffffff', 0.02, 0.76);
  wood.map = makeWoodTexture();
  textures.add(wood.map);
  box(scene, 14, 0.24, 6.2, 0, -0.12, 0, wood, 0.04);

  const wallBase = material('#7b9496', 0.04, 0.75);
  const wallTile = material('#a7bab6', 0.04, 0.68);
  const steel = material('#6f848c', 0.42, 0.38);
  box(scene, 14, 3.6, 0.14, 0, 1.65, -1.78, wallBase);
  for (let x = -7; x <= 7; x++) {
    for (let y = 0; y < 5; y++) {
      box(scene, 0.975, 0.495, 0.04, x + (y % 2) * 0.5, 0.25 + y * 0.515, -1.69, wallTile);
    }
  }
  box(scene, 14, 0.1, 0.14, 0, 0.05, -1.65, steel);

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
    observer.disconnect();
    for (const root of extraRoots) {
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
    material, box, createWallBoard, preparePart, setHighlights, dispose,
  };
}

// Shared left-orbit / right-pan / wheel-zoom + object pointer routing
function bindPointerController(canvas, cameraRig, targets, handlers) {
  const ray = new THREE.Raycaster();
  let mode = null; // { kind: 'orbit'|'pan'|'item', id, part, lastX, lastY, ... }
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
        handlers.onHover?.(hovered);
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

// ===========================================================================
// LAB 2: Pan Balance 3D (g3-1-force/level — 흔들리는 무게 검사대)
// ===========================================================================
export async function mountBalance3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  const envelope = new THREE.Box3(new THREE.Vector3(-2.3, -0.1, -1.1), new THREE.Vector3(2.3, 2.25, 1.15));
  const room = createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.4, 3.3, 8.6), fov: 32 });
  const gltf = await loader.loadAsync('/models/g3-force-balance.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const stand = root.getObjectByName('BalanceStand');
  const beam = root.getObjectByName('BalanceBeam');
  const leftPan = root.getObjectByName('LeftPan');
  const rightPan = root.getObjectByName('RightPan');
  const weightNodes = {
    '0': root.getObjectByName('Weight1A'),
    '1': root.getObjectByName('Weight2'),
    '2': root.getObjectByName('Weight1B'),
  };

  const targets = [];
  const partMap = {};
  room.preparePart(stand, null, targets, partMap);
  room.preparePart(beam, null, targets, partMap);
  room.preparePart(leftPan, null, targets, partMap);
  room.preparePart(rightPan, null, targets, partMap);
  for (const [id, node] of Object.entries(weightNodes)) {
    room.preparePart(node, id, targets, partMap);
  }

  const paintBoard = room.createWallBoard(0, 2.28, -1.61, 2.5, 0.56);
  const benchPos = { '0': { x: -0.78, z: 0.72 }, '1': { x: 0, z: 0.78 }, '2': { x: 0.78, z: 0.72 } };

  let loads = { ...(initialValue.panLoads ?? {}) };
  let checks = [...(initialValue.panChecks ?? [])];
  let angle = 0;
  let omega = 0;
  let dragged = null; // { id, pos }
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  function publish() {
    const { leftMass, rightMass, direction } = balanceTorque(loads);
    if (leftMass > 0 && rightMass > 0 && !checks.includes(direction)) {
      checks = [...checks, direction];
    }
    onChange?.({
      ...initialValue,
      panLoads: { ...loads },
      panChecks: checks,
      ready: Boolean(initialValue.ready || checks.length === 3),
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray) {
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3()) ?? picked.point;
      dragged = { id: picked.part, pos: hit.clone() };
      onHint?.(`${BALANCE_WEIGHTS[Number(picked.part)].label}를 왼쪽이나 오른쪽 접시 위에 놓아 보세요.`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3());
      if (hit && dragged) {
        dragged.pos.set(clamp(hit.x, -2.1, 2.1), clamp(hit.y, 0.05, 2.0), clamp(hit.z, -0.5, 0.9));
      }
      return 'grab';
    },
    onItemUp() {
      if (!dragged) return;
      const { id, pos } = dragged;
      dragged = null;
      const lx = leftPan.position.x;
      const rx = rightPan.position.x;
      if (Math.abs(pos.x - lx) < 0.65 && pos.y > 0.35) {
        loads = { ...loads, [id]: 'left' };
      } else if (Math.abs(pos.x - rx) < 0.65 && pos.y > 0.35) {
        loads = { ...loads, [id]: 'right' };
      } else {
        const next = { ...loads };
        delete next[id];
        loads = next;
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
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    acc += dt;
    const { leftMass, rightMass, torque, direction } = balanceTorque(loads);
    while (acc >= STEP) {
      const next = stepBalanceBeam({ angle, omega, torque, dt: STEP });
      angle = next.angle;
      omega = next.omega;
      acc -= STEP;
    }

    // Beam pivot at y = 1.60, arm radius = 1.52 m
    beam.rotation.z = angle;
    const arm = 1.52;
    leftPan.position.set(-arm * Math.cos(angle), 1.60 - arm * Math.sin(angle), 0);
    rightPan.position.set(arm * Math.cos(angle), 1.60 + arm * Math.sin(angle), 0);

    // Position weights on pans or bench
    const leftIds = BALANCE_WEIGHTS.filter((w) => loads[w.id] === 'left').map((w) => w.id);
    const rightIds = BALANCE_WEIGHTS.filter((w) => loads[w.id] === 'right').map((w) => w.id);

    for (const w of BALANCE_WEIGHTS) {
      const node = weightNodes[w.id];
      if (dragged?.id === w.id) {
        node.position.copy(dragged.pos);
      } else if (loads[w.id] === 'left') {
        const idx = leftIds.indexOf(w.id);
        const ox = (idx - (leftIds.length - 1) / 2) * 0.28;
        node.position.set(leftPan.position.x + ox, leftPan.position.y - 0.74, 0);
      } else if (loads[w.id] === 'right') {
        const idx = rightIds.indexOf(w.id);
        const ox = (idx - (rightIds.length - 1) / 2) * 0.28;
        node.position.set(rightPan.position.x + ox, rightPan.position.y - 0.74, 0);
      } else {
        node.position.set(benchPos[w.id].x, 0, benchPos[w.id].z);
      }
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
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      const map = { '1': '0', '2': '1', '3': '2' };
      const id = map[key];
      if (!id) return;
      const cur = loads[id];
      loads = { ...loads, [id]: cur === 'left' ? 'right' : cur === 'right' ? undefined : 'left' };
      if (!loads[id]) delete loads[id];
      publish();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      room.dispose([root]);
    },
  };
}

// ===========================================================================
// LAB 3: Spring Scale 3D (g3-1-force/spring — 수상한 두 꾸러미)
// ===========================================================================
export async function mountSpring3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  const envelope = new THREE.Box3(new THREE.Vector3(-1.85, -0.1, -1.0), new THREE.Vector3(2.15, 2.55, 1.1));
  const room = createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.5, 2.8, 8.2), fov: 33 });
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

  // Dynamic 3D helical spring coil mesh inside the acrylic scale tube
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
    const curve = new THREE.CatmullRomCurve3(pts);
    coilMesh.geometry.dispose();
    coilMesh.geometry = new THREE.TubeGeometry(curve, 72, 0.011, 8, false);
  }

  const targets = [];
  const partMap = {};
  room.preparePart(stand, null, targets, partMap);
  room.preparePart(scaleBody, null, targets, partMap);
  room.preparePart(springHook, null, targets, partMap);
  room.preparePart(clothNode, 'cloth', targets, partMap);
  room.preparePart(ironNode, 'iron', targets, partMap);

  const paintBoard = room.createWallBoard(1.05, 1.75, -1.61, 2.1, 0.64);
  const traySpots = { cloth: { x: 0.72, z: 0.25 }, iron: { x: 1.56, z: 0.35 } };

  let hung = [...(initialValue.loads ?? [])].map((i) => (i === 0 || i === 'cloth' ? 'cloth' : 'iron'));
  let observed = [...(initialValue.selected ?? [])];
  let extensionCm = targetSpringExtension(hung);
  let velocityCm = 0;
  let dragged = null;
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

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
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3()) ?? picked.point;
      dragged = { id: picked.part, pos: hit.clone() };
      onHint?.(`${PARCELS[picked.part].label}를 용수철저울 고리에 걸거나 책상에 내려놓아 보세요.`);
      return { cursor: 'grab' };
    },
    onItemMove(mode, ray) {
      const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3());
      if (hit && dragged) {
        dragged.pos.set(clamp(hit.x, -1.4, 1.9), clamp(hit.y, 0.05, 1.85), clamp(hit.z, -0.5, 0.8));
      }
      return 'grab';
    },
    onItemUp() {
      if (!dragged) return;
      const { id, pos } = dragged;
      dragged = null;
      const nearHook = Math.hypot(pos.x - (-0.53), pos.y - 0.9) < 0.75;
      if (nearHook) {
        if (!hung.includes(id)) hung = [...hung, id];
      } else {
        hung = hung.filter((x) => x !== id);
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
    const dt = Math.min(0.08, (now - last) / 1000);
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
      acc -= STEP;
    }
    if (justSettled && hung.length === 1) {
      const idx = hung[0] === 'cloth' ? 0 : 1;
      publish(idx);
      onHint?.(`${PARCELS[hung[0]].label}의 눈금이 ${targetCm.toFixed(1)} cm에서 멈췄어요!`);
    }

    // Visual stretch inside tube: 0 cm -> hook y = 1.12, 7 cm -> hook y = 0.56
    const hookY = 1.12 - extensionCm * 0.075;
    springHook.position.set(-0.53, hookY, 0);
    updateCoil(2.14, hookY + 0.34);

    // Position parcels
    for (const [id, node] of [['cloth', clothNode], ['iron', ironNode]]) {
      const h = id === 'cloth' ? 0.45 : 0.32;
      if (dragged?.id === id) {
        node.position.set(dragged.pos.x, dragged.pos.y - h * 0.5, dragged.pos.z);
      } else if (hung.includes(id)) {
        const ox = hung.length === 2 ? (id === 'cloth' ? -0.26 : 0.24) : 0;
        node.position.set(-0.53 + ox, hookY - 0.08 - h, 0);
      } else {
        node.position.set(traySpots[id].x, 0, traySpots[id].z);
      }
    }

    const hungText = hung.length === 0
      ? '고리가 비어 있어요'
      : hung.map((id) => PARCELS[id].label).join(' + ');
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
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (key === '1') { hung = hung.includes('cloth') ? hung.filter((x) => x !== 'cloth') : [...hung, 'cloth']; publish(); }
      if (key === '2') { hung = hung.includes('iron') ? hung.filter((x) => x !== 'iron') : [...hung, 'iron']; publish(); }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      coilMesh.geometry.dispose();
      pointer.dispose();
      room.dispose([root]);
    },
  };
}

// ===========================================================================
// LAB 4: First-Class Lever 3D (g3-1-force/lever — 끼인 뚜껑 들어 올리기)
// ===========================================================================
export async function mountLever3D(canvas, { initialValue = {}, onChange, onHint, onHandMode }) {
  const envelope = new THREE.Box3(new THREE.Vector3(-2.4, -0.1, -1.1), new THREE.Vector3(2.4, 2.0, 1.1));
  const room = createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.4, 3.2, 8.6), fov: 33 });
  const gltf = await loader.loadAsync('/models/g3-force-lever.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const hatchBase = root.getObjectByName('HatchBase');
  const hatchLid = root.getObjectByName('HatchLid');
  const fulcrum = root.getObjectByName('FulcrumBlock');
  const leverBar = root.getObjectByName('LeverBar');

  hatchBase.position.set(1.45, 0, 0);
  // Lid hinges at right edge of hatch (x = 1.99, y = 0.42)
  hatchLid.position.set(1.99, 0.42, 0);

  const targets = [];
  const partMap = {};
  room.preparePart(hatchBase, null, targets, partMap);
  room.preparePart(hatchLid, null, targets, partMap);
  room.preparePart(fulcrum, 'fulcrum', targets, partMap);
  room.preparePart(leverBar, 'bar', targets, partMap);

  const paintBoard = room.createWallBoard(-0.3, 1.72, -1.61, 2.35, 0.62);

  let fulcrumX = Number.isFinite(initialValue.fulcrumX) ? initialValue.fulcrumX : -0.95;
  let fulcrumPlaced = Boolean(initialValue.leverSupport);
  let barPlaced = Boolean(initialValue.leverBeam);
  let lift = initialValue.ready ? 0.85 : 0;
  let liftVel = 0;
  let appliedMarks = 0;
  let liftedNear = Boolean(initialValue.liftedNear);
  let liftedFar = Boolean(initialValue.liftedFar);
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  function publish(patch = {}) {
    onChange?.({
      ...initialValue,
      leverSupport: fulcrumPlaced,
      leverBeam: barPlaced,
      fulcrumX,
      liftedNear,
      liftedFar,
      ready: Boolean(initialValue.ready || lift >= 0.72),
      ...patch,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray, e) {
      if (picked.part === 'fulcrum') {
        onHint?.('삼각형 받침대를 뚜껑 가까이나 멀리 옮겨 지레의 힘 차이를 비교해 보세요.');
        return { cursor: 'grab' };
      }
      if (!barPlaced) {
        onHint?.('긴 막대의 오른쪽 끝을 점검 뚜껑 밑으로 끼워 넣으세요.');
        return { cursor: 'grab' };
      }
      onHint?.('막대의 왼쪽 손잡이를 아래로 꾹 눌러 뚜껑을 들어 올려 보세요!');
      return { cursor: 'push', startY: e.clientY };
    },
    onItemMove(mode, ray, e) {
      if (mode.part === 'fulcrum') {
        const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3());
        if (hit) {
          fulcrumX = clamp(hit.x, -1.2, LEVER_GEOMETRY.fulcrumMaxX);
          fulcrumPlaced = fulcrumX >= LEVER_GEOMETRY.fulcrumMinX;
        }
        return 'grab';
      }
      if (mode.part === 'bar') {
        if (!barPlaced) {
          const hit = ray.ray.intersectPlane(planeZ, new THREE.Vector3());
          if (hit && hit.x > -0.2) {
            barPlaced = true;
            publish();
            onHint?.('막대를 뚜껑 밑에 끼웠어요! 이제 왼쪽 손잡이를 아래로 눌러 보세요.');
          }
          return 'grab';
        }
        const downPx = Math.max(0, e.clientY - mode.startY);
        appliedMarks = clamp((downPx / Math.max(70, canvas.clientHeight * 0.24)) * 10, 0, 11);
        return downPx > 4 ? 'push' : 'grab';
      }
      return 'grab';
    },
    onItemUp(mode) {
      if (mode.part === 'bar') appliedMarks = 0;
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
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    acc += dt;
    const assembled = fulcrumPlaced && barPlaced;
    const { requiredMarks } = leverMechanicalAdvantage(fulcrumX);
    while (acc >= STEP) {
      const next = stepLeverLift({ lift, velocity: liftVel, appliedMarks, fulcrumX, assembled, dt: STEP });
      lift = next.lift;
      liftVel = next.velocity;
      acc -= STEP;
    }
    if (lift >= 0.72) {
      if (fulcrumX > 0.15 && !liftedNear) { liftedNear = true; publish({ ready: true }); }
      else if (fulcrumX <= 0.15 && !liftedFar) { liftedFar = true; publish({ ready: true }); }
      else if (!initialValue.ready) publish({ ready: true });
    }

    fulcrum.position.set(fulcrumX, 0, 0);
    if (barPlaced) {
      const tilt = 0.08 + lift * 0.28;
      leverBar.position.set(fulcrumX - 0.18, 0.37 + lift * 0.04, 0);
      leverBar.rotation.z = tilt;
    } else {
      leverBar.position.set(-0.65, 0.05, 0.65);
      leverBar.rotation.z = 0;
    }
    // Hatch lid swings open counter-clockwise around right hinge when pried up
    hatchLid.rotation.z = -lift * 0.42;

    const posText = !fulcrumPlaced ? '받침대를 막대 밑에 놓으세요'
      : fulcrumX > 0.15 ? '받침대가 뚜껑에 가까움 (작은 힘!)' : '받침대가 뚜껑에서 멂 (큰 힘 필요)';
    paintBoard(`${assembled}|${fulcrumX.toFixed(2)}|${appliedMarks.toFixed(1)}|${lift.toFixed(2)}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 28px sans-serif';
      c.textAlign = 'left';
      c.fillText(posText, 24, 52);
      c.fillStyle = '#435e56';
      c.font = 'bold 24px sans-serif';
      c.fillText(`필요한 힘 눈금 약 ${requiredMarks.toFixed(1)}칸`, 24, 146);
      c.textAlign = 'right';
      c.fillStyle = lift >= 0.72 ? '#1a7954' : '#9c4c24';
      c.font = 'bold 54px sans-serif';
      c.fillText(`${appliedMarks.toFixed(1)}칸`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.renderer.render(room.scene, room.camera);
  }
  frameId = requestAnimationFrame(tick);

  return {
    resetCamera: () => room.cameraRig.reset(),
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (key === '1') { fulcrumX = 0.42; fulcrumPlaced = true; publish(); }
      if (key === '2') { barPlaced = true; publish(); }
      if (key === 'ArrowDown' && fulcrumPlaced && barPlaced) {
        appliedMarks = 8.0;
        setTimeout(() => { appliedMarks = 0; }, 450);
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      room.dispose([root]);
    },
  };
}

// ===========================================================================
// LAB 5: Inclined Plane / Ramp 3D (g3-1-force/ramp — 경사로 놓기)
// ===========================================================================
export async function mountRamp3D(canvas, { initialValue = {}, rampId = 'steep', onChange, onHint, onHandMode }) {
  const envelope = new THREE.Box3(new THREE.Vector3(-3.3, -0.1, -1.1), new THREE.Vector3(2.9, 2.2, 1.1));
  const room = createStudioRoom(canvas, envelope, { direction: new THREE.Vector3(0.4, 3.0, 9.4), fov: 32 });
  const gltf = await loader.loadAsync('/models/g3-force-ramp.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const dock = root.getObjectByName('LoadingDock');
  const cart = root.getObjectByName('CargoCart');
  dock.position.set(2.05, 0, 0);

  // Dynamic wooden ramp plank connecting floor to dock lip (x = 1.32, y = 1.0)
  const rampMat = room.material('#b77e49', 0.04, 0.62);
  const rampPlank = room.box(room.scene, 1, 0.07, 0.96, 0, 0.5, 0, rampMat, 0.015);
  const rampSideMat = room.material('#7a5534', 0.05, 0.68);
  const rampRailF = room.box(room.scene, 1, 0.09, 0.05, 0, 0.54, 0.46, rampSideMat, 0.01);
  const rampRailB = room.box(room.scene, 1, 0.09, 0.05, 0, 0.54, -0.46, rampSideMat, 0.01);

  const targets = [];
  const partMap = {};
  room.preparePart(dock, null, targets, partMap);
  room.preparePart(cart, 'cart', targets, partMap);

  const paintBoard = room.createWallBoard(-0.6, 1.88, -1.61, 2.55, 0.62);

  let activeRamp = rampId;
  let travel = { ...(initialValue.travel ?? {}) };
  let forceChecks = { ...(initialValue.forceChecks ?? {}) };
  let posM = travel[activeRamp] ?? 0;
  let velM = 0;
  let pushMarks = 0;
  let peakPush = 0;

  function layoutRamp(id) {
    const spec = RAMP_SPECS[id];
    // Visual horizontal span scaled cleanly: 2m -> 1.73m, 5m -> 3.85m
    const horiz = id === 'steep' ? 1.73 : 3.85;
    const topX = 1.32;
    const topY = 0.99;
    const botX = topX - horiz;
    const botY = 0.04;
    const visualLen = Math.hypot(horiz, topY - botY);
    const slopeAngle = Math.atan2(topY - botY, horiz);
    const midX = (botX + topX) / 2;
    const midY = (botY + topY) / 2;
    for (const part of [rampPlank, rampRailF, rampRailB]) {
      part.scale.set(visualLen, 1, 1);
      part.position.x = midX;
      part.position.y = midY + (part === rampPlank ? 0 : 0.045);
      part.rotation.z = slopeAngle;
    }
    rampMat.color.set(id === 'steep' ? '#b36236' : '#4a7a62');
    return { botX, botY, topX, topY, slopeAngle, lengthM: spec.lengthM };
  }

  let geom = layoutRamp(activeRamp);

  function publish() {
    const nextTravel = { ...travel, [activeRamp]: Number(posM.toFixed(2)) };
    travel = nextTravel;
    const ready = Object.entries(RAMP_SPECS).every(([k, s]) => (nextTravel[k] ?? 0) >= s.lengthM - 0.05);
    onChange?.({
      ...initialValue,
      rampId: activeRamp,
      travel: nextTravel,
      forceChecks: { ...forceChecks },
      ready,
    });
  }

  const pointer = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode,
    onCameraReset: () => onHint?.('시점을 초기화했어요.'),
    onItemDown(picked, ray, e) {
      peakPush = 0;
      onHint?.('화물 수레를 출입문(오른쪽 위) 쪽으로 밀어 올려 보세요. 멀리 밀수록 힘이 커져요!');
      return { cursor: 'push', startX: e.clientX };
    },
    onItemMove(mode, ray, e) {
      const dx = e.clientX - mode.startX;
      pushMarks = clamp((dx / Math.max(90, canvas.clientWidth * 0.25)) * 7.5, 0, 8.0);
      peakPush = Math.max(peakPush, pushMarks);
      return dx < -8 ? 'pull' : 'push';
    },
    onItemUp() {
      pushMarks = 0;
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
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    acc += dt;
    const { minMarks, spec } = rampGravityMarks(activeRamp);
    while (acc >= STEP) {
      const next = stepRampCart({ rampId: activeRamp, positionM: posM, velocityM: velM, pushMarks, dt: STEP });
      posM = next.positionM;
      velM = next.velocityM;
      acc -= STEP;
    }

    if (posM >= spec.lengthM - 0.05 && !forceChecks[activeRamp]) {
      forceChecks = { ...forceChecks, [activeRamp]: Number(Math.max(minMarks + 0.2, Math.min(peakPush || minMarks + 0.3, minMarks + 1.5)).toFixed(1)) };
      publish();
      onHint?.(`${spec.label} 도착! 최소 힘 눈금 약 ${forceChecks[activeRamp]}칸으로 올라갔어요.`);
    }

    const frac = clamp(posM / geom.lengthM, 0, 1);
    const delivered = frac >= 0.985;
    if (delivered) {
      cart.position.set(geom.topX + 0.38, geom.topY + 0.02, 0);
      cart.rotation.z = 0;
    } else {
      const cx = geom.botX + (geom.topX - geom.botX) * frac;
      const cy = geom.botY + (geom.topY - geom.botY) * frac + 0.04;
      cart.position.set(cx, cy, 0);
      cart.rotation.z = geom.slopeAngle;
    }

    paintBoard(`${activeRamp}|${posM.toFixed(1)}|${pushMarks.toFixed(1)}`, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#204139';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'left';
      c.fillText(`${spec.label} (${spec.lengthM} m · 높이 1 m)`, 24, 52);
      c.fillStyle = '#445e56';
      c.font = 'bold 24px sans-serif';
      c.fillText(`이동 ${posM.toFixed(1)} / ${spec.lengthM} m`, 24, 146);
      c.textAlign = 'right';
      c.fillStyle = pushMarks > minMarks ? '#1a7954' : '#9c4b23';
      c.font = 'bold 54px sans-serif';
      c.fillText(`${pushMarks.toFixed(1)}칸`, w - 24, 108);
    });

    room.setHighlights(partMap, pointer.getActivePart());
    room.renderer.render(room.scene, room.camera);
  }
  frameId = requestAnimationFrame(tick);

  return {
    setRamp(nextId) {
      if (nextId === activeRamp) return;
      activeRamp = nextId;
      geom = layoutRamp(activeRamp);
      posM = travel[activeRamp] ?? 0;
      velM = 0;
      pushMarks = 0;
    },
    resetAll() {
      travel = {};
      forceChecks = {};
      posM = 0;
      velM = 0;
      pushMarks = 0;
      onChange?.({ ...initialValue, rampId: activeRamp, travel: {}, forceChecks: {}, ready: false });
    },
    resetCamera: () => room.cameraRig.reset(),
    operate(key) {
      if (key === 'r' || key === 'R') { room.cameraRig.reset(); return; }
      if (key === 'ArrowRight' || key === 'ArrowUp') {
        const { minMarks } = rampGravityMarks(activeRamp);
        pushMarks = minMarks + 1.2;
        peakPush = pushMarks;
        setTimeout(() => { pushMarks = 0; }, 650);
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      pointer.dispose();
      room.dispose([root]);
    },
  };
}
