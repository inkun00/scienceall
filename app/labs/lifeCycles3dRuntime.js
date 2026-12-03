// Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 1 Unit 4 (`g3-1-life-cycles`, 생물의 한살이).
// Uses verified createLabCameraRig(canvas, envelope, ...) framing, Blender 3D hand contact,
// Rapier 3D rigid-body physics for draggable instruments, and Grade 3 appropriate units (°C, 일, cm, 알, 시간).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  BUTTERFLY_STAGES,
  NURSERY_ANIMALS,
  evaluateButterflyTerrarium,
  evaluateGreenhouseSeasons,
  evaluateGrowthChamber,
  evaluateNurseryAnimal,
  evaluateSeedDishes,
} from '../physics/lifeCycles3d.js';
import { createLabCameraRig } from './labCamera3d.js';
import { applyHandCursor } from './handCursor3d.js';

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

function observatoryWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a2b7aa';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#738b7d';
  g.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 64;
    for (let x = -64; x < 576; x += 128) {
      g.fillStyle = ((row + Math.floor(x / 128)) % 2 === 0) ? '#b6cabd' : '#a7bcb0';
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

async function createObservatoryRoom(canvas, envelope, camOptions = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#778f82');

  const cameraRig = createLabCameraRig(canvas, envelope, {
    direction: camOptions.direction ?? new THREE.Vector3(0.2, 3.8, 7.6),
    fov: camOptions.fov ?? 34,
    padding: camOptions.padding ?? 1.12,
  });
  const camera = cameraRig.camera;

  scene.add(new THREE.HemisphereLight('#f9fcf2', '#6a8274', 1.28));
  const key = new THREE.DirectionalLight('#fff8ea', 1.68);
  key.position.set(4.5, 7.2, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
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
  const tileTex = observatoryWallTexture();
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
  wall.position.set(0, 2.2, -1.95);
  wall.receiveShadow = true;
  scene.add(wall);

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
    handRoot.position.set(spec.x, spec.y, spec.z);
    handRoot.rotation.set(spec.pitch ?? 0, spec.yaw ?? 0, spec.roll ?? 0);
  }

  const owned = [bench, wall, handRoot];
  const ownedTex = [woodTex, tileTex];

  function createWallBoard(x, y, z, width = 3.1, height = 0.74) {
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 768; boardCanvas.height = 224;
    const ctx = boardCanvas.getContext('2d');
    const tex = new THREE.CanvasTexture(boardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: '#335046', roughness: 0.55, metalness: 0.25 }),
    );
    frame.position.set(x, y, z);
    frame.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, 0, 0.045);
    frame.add(face);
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

  function createPlaque(text, bg, x, y, z, w = 0.66, h = 0.17, rotX = -0.22) {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 88;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);

    function draw(label, color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 320, 88);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, 310, 78);
      ctx.fillStyle = '#ffffff';
      ctx.font = label.length > 8 ? 'bold 26px "Malgun Gothic", sans-serif' : 'bold 34px "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 160, 45);
      tex.needsUpdate = true;
    }
    draw(text, bg);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    mesh.position.set(x, y, z);
    mesh.rotation.x = rotX;
    scene.add(mesh);
    owned.push(mesh);
    return { mesh, update: draw };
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

  return { renderer, scene, camera, cameraRig, createWallBoard, createPlaque, preparePart, setHighlights, showHand, dispose };
}

function bindPointerController(canvas, cameraRig, targets, handlers) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let mode = null;
  let activeId = null;
  let lastX = 0;
  let lastY = 0;
  let hoveredPart = null;

  function updateCursor(kind) {
    applyHandCursor(canvas, kind);
    handlers.onHandMode?.(kind);
  }

  function pickAt(e) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, cameraRig.camera);
    const hits = raycaster.intersectObjects(targets, false);
    if (!hits.length) return null;
    return { part: hits[0].object.userData.part, point: hits[0].point.clone(), hit: hits[0] };
  }

  function onDown(e) {
    if (activeId !== null) return;
    if (e.button === 2) {
      e.preventDefault();
      activeId = e.pointerId;
      mode = 'pan';
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      updateCursor('pan');
      return;
    }
    if (e.button !== 0) return;
    const picked = pickAt(e);
    activeId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);

    if (picked) {
      const res = handlers.onItemDown?.(picked, raycaster, e);
      mode = res?.mode ?? 'item';
      updateCursor(res?.cursor ?? 'grab');
    } else {
      mode = 'orbit';
      updateCursor('orbit');
    }
  }

  function onMove(e) {
    if (activeId === null) {
      const picked = pickAt(e);
      const p = picked?.part ?? null;
      if (p !== hoveredPart) {
        hoveredPart = p;
        handlers.onHover?.(p, picked);
        updateCursor(p ? (handlers.hoverCursor?.(p) ?? 'hover') : 'idle');
      }
      return;
    }
    if (e.pointerId !== activeId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (mode === 'orbit') {
      cameraRig.orbitBy(-dx * 0.0065, -dy * 0.0055);
    } else if (mode === 'pan') {
      cameraRig.panBy(dx, dy);
    } else if (mode === 'item') {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, cameraRig.camera);
      handlers.onItemMove?.(raycaster, e);
    }
  }

  function onUp(e) {
    if (e.pointerId !== activeId) return;
    if (mode === 'item') handlers.onItemUp?.();
    activeId = null;
    mode = null;
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    updateCursor(hoveredPart ? (handlers.hoverCursor?.(hoveredPart) ?? 'hover') : 'idle');
  }

  function onWheel(e) {
    e.preventDefault();
    cameraRig.zoomBy(e.deltaY > 0 ? 1.09 : 0.91);
  }

  function onContextMenu(e) { e.preventDefault(); }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContextMenu);
  };
}

function drawWallBoardText(ctx, w, h, title, lines, accent = '#2e6f57') {
  ctx.fillStyle = '#f8fbf7';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#10241d';
  ctx.font = 'bold 34px "Malgun Gothic", sans-serif';
  ctx.fillText(title, 30, 58);
  ctx.font = 'bold 25px "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#1b3a30';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 30, 110 + idx * 44);
  });
}

// ============================================================================
// 1. g3-1-life-cycles/butterfly — 나비 사육장 3D 실험대
// ============================================================================
export async function mountButterfly3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.35, 0, -0.75), new THREE.Vector3(1.35, 1.95, 0.85));
  const room = await createObservatoryRoom(canvas, envelope, {
    direction: new THREE.Vector3(0.25, 3.2, 6.8),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-life-butterfly.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const terrarium = root.getObjectByName('Terrarium');
  const stageEggs = root.getObjectByName('StageEggs');
  const stageLarva = root.getObjectByName('StageLarva');
  const stagePupa = root.getObjectByName('StagePupa');
  const stageButterfly = root.getObjectByName('StageButterfly');
  const wingL = root.getObjectByName('BfWingPivot_L');
  const wingR = root.getObjectByName('BfWingPivot_R');
  const mercury = root.getObjectByName('MercuryColumn');
  const magnifier = root.getObjectByName('Magnifier');

  const larvaSegs = Array.from({ length: 8 }, (_, i) => root.getObjectByName(`LarvaSeg_${i}`));
  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(magnifier, 'magnifier', targets, partMap);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.2, 1.2);
  // Static collider for terrarium base so dropped magnifier collides realistically
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.68, 0.52, 0.46).setTranslation(-0.12, 0.52, -0.05));

  const magHome = new THREE.Vector3(0.72, 0.05, 0.44);
  const magBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(magHome.x, magHome.y, magHome.z).setLinearDamping(3.4).setAngularDamping(5.0),
  );
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.032, 0.14).setFriction(0.65).setRestitution(0.1), magBody);

  const paintBoard = room.createWallBoard(0, 1.44, -1.86, 3.0, 0.72);

  const init = options.initialValue || {};
  let tempC = clamp(Number(init.tempC ?? 20), 15, 25);
  let days = clamp(Number(init.days ?? 0), 0, 56);
  let running = false;
  let speedDaysPerSec = Number(init.speed ?? 4);
  let observedStages = new Set(Array.isArray(init.observedStages) ? init.observedStages : [0]);
  let draggingMag = false;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  const dragTarget = new THREE.Vector3();

  function emitState(force = false) {
    const ev = evaluateButterflyTerrarium(days, tempC);
    observedStages.add(ev.stageIndex);
    const list = [...observedStages].sort((a, b) => a - b);
    const ready = list.length >= 4 || ev.completed;
    options.onChange?.({
      tempC,
      days: Number(ev.days.toFixed(1)),
      speed: speedDaysPerSec,
      stageIndex: ev.stageIndex,
      stageName: ev.stage.label,
      observedStages: list,
      dates: ev.dates.map((d) => Number(d.toFixed(1))),
      running,
      ready,
    });
    if (force) options.onHint?.(`${ev.stage.label} 단계(${ev.days.toFixed(1)}일째): ${ev.stage.summary}`);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'magnifier') options.onHint?.('돋보기를 들어 사육장 가까이 대면 지금 자라는 단계를 살펴볼 수 있어요.');
    },
    onItemDown(picked) {
      if (picked.part === 'magnifier') {
        draggingMag = true;
        magBody.wakeUp();
        room.setHighlights(partMap, 'magnifier');
        return { mode: 'item', cursor: 'grab' };
      }
      return { mode: 'orbit', cursor: 'orbit' };
    },
    onItemMove(raycaster) {
      if (!draggingMag) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -0.95, 1.05);
        dragTarget.z = clamp(dragTarget.z, -0.45, 0.72);
        dragTarget.y = 0.48;
      }
    },
    onItemUp() {
      draggingMag = false;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let clockAnim = 0;
  let saveTimer = 0;
  const baseBfPos = stageButterfly ? stageButterfly.position.clone() : new THREE.Vector3(0.08, 0.68, 0.02);

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    clockAnim += dt;

    const ev = evaluateButterflyTerrarium(days, tempC);
    if (running) {
      days = clamp(days + dt * speedDaysPerSec, 0, ev.totalDays);
      saveTimer += dt;
      if (days >= ev.totalDays - 1e-4) {
        running = false;
        emitState(true);
      } else if (saveTimer >= 0.25) {
        saveTimer = 0;
        emitState(false);
      }
    }

    const cur = evaluateButterflyTerrarium(days, tempC);
    observedStages.add(cur.stageIndex);

    // Update thermometer mercury height (15°C..25°C -> 0.28..0.95)
    if (mercury) {
      mercury.scale.y = 0.28 + ((tempC - 15) / 10) * 0.67;
    }

    // Show active life-cycle stage & biomechanical motion
    if (stageEggs) stageEggs.visible = cur.stageIndex === 0;
    if (stageLarva) {
      stageLarva.visible = cur.stageIndex === 1;
      if (cur.stageIndex === 1) {
        const growthScale = 0.65 + 0.55 * cur.stageProgress;
        stageLarva.scale.setScalar(growthScale);
        larvaSegs.forEach((seg, i) => {
          if (!seg) return;
          const wave = Math.sin(clockAnim * 5.2 - i * 0.75);
          seg.position.x = -0.105 + i * 0.030 + wave * 0.005;
          seg.position.y = Math.max(0, wave) * 0.006;
        });
      }
    }
    if (stagePupa) {
      stagePupa.visible = cur.stageIndex === 2;
      if (cur.stageIndex === 2) {
        stagePupa.rotation.z = -0.3 + Math.sin(clockAnim * 2.1) * 0.03;
      }
    }
    if (stageButterfly) {
      stageButterfly.visible = cur.stageIndex === 3;
      if (cur.stageIndex === 3) {
        const flap = Math.sin(clockAnim * 13.5) * 0.72 + 0.15;
        if (wingL) wingL.rotation.x = flap;
        if (wingR) wingR.rotation.x = -flap;
        stageButterfly.position.set(
          baseBfPos.x + Math.sin(clockAnim * 1.4) * 0.26,
          baseBfPos.y + Math.sin(clockAnim * 2.8) * 0.08 + 0.04,
          baseBfPos.z + Math.cos(clockAnim * 1.4) * 0.14,
        );
        stageButterfly.rotation.y = Math.atan2(Math.cos(clockAnim * 1.4) * 0.26, -Math.sin(clockAnim * 1.4) * 0.14) - PI / 2;
      }
    }

    if (draggingMag) {
      pullBodyToward(magBody, dragTarget, 16, 5.2);
      dampBodyUpright(magBody, 0);
      const mp = magBody.translation();
      room.showHand({ pose: 'grab', x: mp.x + 0.04, y: mp.y + 0.09, z: mp.z + 0.22, pitch: -0.35, yaw: 0.15 });
      if (mp.x < 0.48 && mp.z < 0.36) {
        options.onHint?.(`돋보기 관찰 · ${cur.stage.label} (${cur.days.toFixed(1)}일째): ${cur.stage.summary}`);
      }
    } else {
      dampBodyUpright(magBody, 0);
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    if (magnifier) syncMeshToBody(magnifier, magBody);

    const dateLine = cur.dates.map((d, i) => `${BUTTERFLY_STAGES[i].label} ${d.toFixed(1)}일`).join(' → ');
    paintBoard(
      `${cur.stageIndex}|${cur.days.toFixed(1)}|${tempC}|${observedStages.size}`,
      (ctx, w, h) => {
        drawWallBoardText(
          ctx,
          w,
          h,
          `배추흰나비 사육장 · ${tempC} °C · ${cur.days.toFixed(1)}일째`,
          [
            `현재 모습: ${cur.stage.label} (${observedStages.size}/4 단계 관찰)`,
            dateLine || '관찰 시작 버튼을 눌러 한살이를 기록해 보세요.',
          ],
          '#2e6f57',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState(false);
  raf = requestAnimationFrame(animate);

  return {
    setTemperature(nextTemp) {
      tempC = clamp(Number(nextTemp), 15, 25);
      days = clamp(days, 0, evaluateButterflyTerrarium(0, tempC).totalDays);
      emitState(true);
    },
    setSpeed(nextSpeed) {
      speedDaysPerSec = clamp(Number(nextSpeed), 1, 12);
      emitState(false);
    },
    toggleRun() {
      const ev = evaluateButterflyTerrarium(days, tempC);
      if (days >= ev.totalDays - 0.05) days = 0;
      running = !running;
      emitState(true);
    },
    jumpStage(stageIdx) {
      running = false;
      const thresholds = [0, 42, 182, 280];
      const rate = Math.max(1, tempC - 10);
      days = thresholds[clamp(stageIdx, 0, 3)] / rate;
      emitState(true);
    },
    resetApparatus() {
      running = false;
      days = 0;
      observedStages = new Set([0]);
      magBody.setTranslation(magHome, true);
      magBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      magBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      emitState(true);
    },
    resetCamera() { room.cameraRig.reset(); },
    dispose() {
      cancelAnimationFrame(raf);
      unbind();
      world.free();
      room.dispose([root]);
    },
  };
}

// ============================================================================
// 2. g3-1-life-cycles/animals — 사계절 관찰소 보육실 3D
// ============================================================================
export async function mountNursery3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.45, 0, -0.75), new THREE.Vector3(1.45, 1.85, 0.95));
  const room = await createObservatoryRoom(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 3.6, 7.2),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-life-animals.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const chickStages = [0, 1, 2].map((i) => root.getObjectByName(`Chick_Stage${i}`));
  const puppyStages = [0, 1, 2].map((i) => root.getObjectByName(`Puppy_Stage${i}`));
  const frogStages = [0, 1, 2, 3].map((i) => root.getObjectByName(`Frog_Stage${i}`));
  const pupTail = root.getObjectByName('PupTailPivot');
  const tadTail1 = root.getObjectByName('TadTail1');
  const tadTail2 = root.getObjectByName('TadTail2');
  const scope = root.getObjectByName('NurseryScope');

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(scope, 'scope', targets, partMap);

  // Bay labels on front tray edge
  room.createPlaque('병아리', '#c68924', -0.81, 0.11, 0.49, 0.56, 0.14, -0.25);
  room.createPlaque('강아지', '#a55c42', 0.0, 0.11, 0.49, 0.56, 0.14, -0.25);
  room.createPlaque('개구리', '#2d7b63', 0.81, 0.11, 0.49, 0.56, 0.14, -0.25);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.4, 1.3);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.22, 0.03, 0.44).setTranslation(0, 0.03, -0.04));

  const scopeHome = new THREE.Vector3(0.0, 0.05, 0.68);
  const scopeBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(scopeHome.x, scopeHome.y, scopeHome.z).setLinearDamping(3.5).setAngularDamping(5.0),
  );
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.03, 0.13).setFriction(0.65).setRestitution(0.1), scopeBody);

  const paintBoard = room.createWallBoard(0, 1.32, -1.86, 3.1, 0.72);

  const init = options.initialValue || {};
  let activeAnimal = clamp(Number(init.activeAnimal ?? 0), 0, 2);
  let daysByAnimal = Array.isArray(init.daysByAnimal) && init.daysByAnimal.length === 3 ? [...init.daysByAnimal] : [0, 0, 0];
  let classified = { ...(init.classified || {}) };
  let running = false;
  let draggingScope = false;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.36);
  const dragTarget = new THREE.Vector3();

  function emitState(hintMsg) {
    const ev = evaluateNurseryAnimal(activeAnimal, daysByAnimal[activeAnimal]);
    const doneCount = NURSERY_ANIMALS.filter((a, idx) => classified[a.id] === a.birthType && daysByAnimal[idx] >= a.endDays - 1).length;
    options.onChange?.({
      activeAnimal,
      daysByAnimal: daysByAnimal.map((d) => Number(d.toFixed(1))),
      classified: { ...classified },
      stageName: ev.stageName,
      history: ev.history,
      running,
      doneCount,
      ready: doneCount === 3,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'scope') options.onHint?.('관찰경을 병아리·강아지·개구리 칸 위로 옮기면 그 동물의 성장을 관찰해요.');
    },
    onItemDown(picked) {
      if (picked.part === 'scope') {
        draggingScope = true;
        scopeBody.wakeUp();
        return { mode: 'item', cursor: 'grab' };
      }
      return { mode: 'orbit', cursor: 'orbit' };
    },
    onItemMove(raycaster) {
      if (!draggingScope) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -1.15, 1.15);
        dragTarget.z = clamp(dragTarget.z, -0.35, 0.78);
        dragTarget.y = 0.38;
      }
    },
    onItemUp() {
      if (draggingScope) {
        const p = scopeBody.translation();
        if (p.z < 0.42) {
          const pickedIdx = p.x < -0.38 ? 0 : p.x > 0.38 ? 2 : 1;
          activeAnimal = pickedIdx;
          if (daysByAnimal[activeAnimal] >= NURSERY_ANIMALS[activeAnimal].endDays - 0.5) {
            daysByAnimal[activeAnimal] = 0;
          }
          running = true;
          emitState(`${NURSERY_ANIMALS[activeAnimal].name} 관찰을 시작했어요!`);
        }
      }
      draggingScope = false;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let animT = 0;
  let saveTimer = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    animT += dt;

    const meta = NURSERY_ANIMALS[activeAnimal];
    if (running) {
      const rate = meta.endDays / 5.5;
      daysByAnimal[activeAnimal] = clamp(daysByAnimal[activeAnimal] + dt * rate, 0, meta.endDays);
      saveTimer += dt;
      if (daysByAnimal[activeAnimal] >= meta.endDays - 1e-4) {
        running = false;
        emitState(`${meta.name}의 자람 관찰을 마쳤어요! 아래에서 태어나는 방법을 골라 보세요.`);
      } else if (saveTimer >= 0.25) {
        saveTimer = 0;
        emitState();
      }
    }

    const evs = [0, 1, 2].map((i) => evaluateNurseryAnimal(i, daysByAnimal[i]));
    chickStages.forEach((n, s) => {
      if (!n) return;
      n.visible = evs[0].stage === s;
      if (n.visible) n.position.y = (s === 2 ? 0.14 : 0.105) + Math.abs(Math.sin(animT * (s === 2 ? 4.5 : 2.2))) * (s === 2 ? 0.025 : 0.008);
    });
    puppyStages.forEach((n, s) => {
      if (!n) return;
      n.visible = evs[1].stage === s;
      if (n.visible && s === 2 && pupTail) pupTail.rotation.z = Math.sin(animT * 9.0) * 0.42;
    });
    frogStages.forEach((n, s) => {
      if (!n) return;
      n.visible = evs[2].stage === s;
      if (n.visible) {
        if (s === 1 && tadTail1) tadTail1.rotation.y = Math.sin(animT * 8.0) * 0.45;
        if (s === 2 && tadTail2) tadTail2.rotation.y = Math.sin(animT * 7.0) * 0.35;
        if (s === 3) n.position.y = 0.295 + Math.max(0, Math.sin(animT * 3.5)) * 0.045;
      }
    });

    if (draggingScope) {
      pullBodyToward(scopeBody, dragTarget, 16, 5.2);
      dampBodyUpright(scopeBody, 0);
      const sp = scopeBody.translation();
      room.showHand({ pose: 'grab', x: sp.x + 0.04, y: sp.y + 0.09, z: sp.z + 0.20, pitch: -0.35, yaw: 0.15 });
    } else {
      dampBodyUpright(scopeBody, 0);
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    if (scope) syncMeshToBody(scope, scopeBody);

    const cur = evs[activeAnimal];
    const doneCount = NURSERY_ANIMALS.filter((a, idx) => classified[a.id] === a.birthType && daysByAnimal[idx] >= a.endDays - 1).length;
    paintBoard(
      `${activeAnimal}|${cur.stage}|${Math.round(cur.days)}|${doneCount}`,
      (ctx, w, h) => {
        drawWallBoardText(
          ctx,
          w,
          h,
          `사계절 관찰소 보육실 (${doneCount}/3 분류 완료)`,
          [
            `관찰 중: ${cur.animalName} · ${Math.round(cur.days)}일째 (${cur.stageName})`,
            `변화: ${cur.history.join(' → ')}`,
          ],
          '#2d7b63',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    selectAnimal(idx) {
      activeAnimal = clamp(Number(idx), 0, 2);
      running = false;
      emitState(`${NURSERY_ANIMALS[activeAnimal].name} 보육 칸을 선택했어요. 관찰 시작을 눌러 자람을 살펴보세요.`);
    },
    startObserve() {
      const meta = NURSERY_ANIMALS[activeAnimal];
      if (daysByAnimal[activeAnimal] >= meta.endDays - 0.5) daysByAnimal[activeAnimal] = 0;
      running = true;
      emitState(`${meta.name}의 성장 과정을 관찰 중이에요...`);
    },
    classifyActive(choice) {
      const meta = NURSERY_ANIMALS[activeAnimal];
      if (choice === meta.birthType) {
        classified[meta.id] = choice;
        if (daysByAnimal[activeAnimal] < meta.endDays - 1) daysByAnimal[activeAnimal] = meta.endDays;
        emitState(`맞아요! ${meta.name}는 '${meta.birthLabel}'로 한살이를 시작해요.`);
      } else {
        emitState(`${meta.name}의 첫 단계 모습을 다시 살펴보세요!`);
      }
    },
    resetApparatus() {
      running = false;
      daysByAnimal = [0, 0, 0];
      classified = {};
      activeAnimal = 0;
      scopeBody.setTranslation(scopeHome, true);
      scopeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      emitState('보육실 기록을 처음으로 되돌렸어요.');
    },
    resetCamera() { room.cameraRig.reset(); },
    dispose() {
      cancelAnimationFrame(raf);
      unbind();
      world.free();
      room.dispose([root]);
    },
  };
}

// ============================================================================
// 3. g3-1-life-cycles/seeds — 젖은 접시, 마른 접시 3D 발아 실험대
// ============================================================================
export async function mountSeeds3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.35, 0, -0.75), new THREE.Vector3(1.35, 1.75, 0.90));
  const room = await createObservatoryRoom(canvas, envelope, {
    direction: new THREE.Vector3(0.08, 3.8, 6.4),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-life-seeds.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const padLeft = root.getObjectByName('Pad_Left');
  const padRight = root.getObjectByName('Pad_Right');
  const dropper = root.getObjectByName('WaterDropper');
  const seedMercury = root.getObjectByName('SeedMercury');

  const sproutsLeft = Array.from({ length: 5 }, (_, i) => root.getObjectByName(`Sprout_Left_${i}`));
  const sproutsRight = Array.from({ length: 5 }, (_, i) => root.getObjectByName(`Sprout_Right_${i}`));
  const beansLeft = Array.from({ length: 5 }, (_, i) => root.getObjectByName(`BeanBody_Left_${i}`));
  const beansRight = Array.from({ length: 5 }, (_, i) => root.getObjectByName(`BeanBody_Right_${i}`));

  // Clone pad materials so we can toggle wet/dry colors independently
  if (padLeft?.material) padLeft.material = padLeft.material.clone();
  if (padRight?.material) padRight.material = padRight.material.clone();

  // Animated 3D water drop mesh when squeezing dropper
  const dropMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#39a7eb', roughness: 0.12, transparent: true, opacity: 0.85 }),
  );
  dropMesh.visible = false;
  room.scene.add(dropMesh);

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(dropper, 'dropper', targets, partMap);

  const plaqueLeft = room.createPlaque('왼쪽 접시 (마름)', '#996d47', -0.44, 0.13, 0.45, 0.68, 0.14, -0.25);
  const plaqueRight = room.createPlaque('오른쪽 접시 (마름)', '#996d47', 0.44, 0.13, 0.45, 0.68, 0.14, -0.25);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.2, 1.2);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.94, 0.025, 0.49).setTranslation(0, 0.025, -0.04));

  const dropHome = new THREE.Vector3(0.0, 0.06, 0.70);
  const dropYaw = -PI / 2 + 0.15;
  const dropQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dropYaw);
  const dropBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(dropHome.x, dropHome.y, dropHome.z)
      .setRotation({ x: dropQ.x, y: dropQ.y, z: dropQ.z, w: dropQ.w })
      .setLinearDamping(3.8)
      .setAngularDamping(5.2),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.055, 0.045, 0.18).setFriction(0.65).setRestitution(0.08), dropBody);

  const paintBoard = room.createWallBoard(0, 1.24, -1.86, 3.05, 0.72);

  const init = options.initialValue || {};
  let leftWet = Boolean(init.leftWet ?? false);
  let rightWet = Boolean(init.rightWet ?? false);
  let tempC = Number(init.tempC ?? 22);
  let days = clamp(Number(init.days ?? 0), 0, 7);
  let running = false;
  let draggingDropper = false;
  let dropAnim = 0;
  let dropTargetX = -0.44;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.36);
  const dragTarget = new THREE.Vector3();

  function emitState(hintMsg) {
    const ev = evaluateSeedDishes({ leftWet, rightWet, tempC, days });
    options.onChange?.({
      leftWet,
      rightWet,
      tempC,
      days: Number(ev.days.toFixed(1)),
      leftSprouted: ev.left.sproutedCount,
      rightSprouted: ev.right.sproutedCount,
      isFairWaterTest: ev.isFairWaterTest,
      running,
      ready: ev.completed,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  function applyWetVisuals() {
    if (padLeft?.material) {
      padLeft.material.color.set(leftWet ? '#7cb6d1' : '#f3efe5');
      padLeft.material.roughness = leftWet ? 0.28 : 0.88;
    }
    if (padRight?.material) {
      padRight.material.color.set(rightWet ? '#7cb6d1' : '#f3efe5');
      padRight.material.roughness = rightWet ? 0.28 : 0.88;
    }
    plaqueLeft.update(leftWet ? '왼쪽 접시 (촉촉함)' : '왼쪽 접시 (마름)', leftWet ? '#2c779c' : '#996d47');
    plaqueRight.update(rightWet ? '오른쪽 접시 (촉촉함)' : '오른쪽 접시 (마름)', rightWet ? '#2c779c' : '#996d47');
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'dropper') options.onHint?.('스포이트를 잡아 접시 위로 옮겨 놓으면 솜에 물을 적실 수 있어요.');
    },
    onItemDown(picked) {
      if (picked.part === 'dropper') {
        draggingDropper = true;
        dropBody.wakeUp();
        return { mode: 'item', cursor: 'grab' };
      }
      return { mode: 'orbit', cursor: 'orbit' };
    },
    onItemMove(raycaster) {
      if (!draggingDropper) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -0.95, 0.95);
        dragTarget.z = clamp(dragTarget.z, -0.35, 0.78);
        dragTarget.y = 0.36;
      }
    },
    onItemUp() {
      if (draggingDropper) {
        const p = dropBody.translation();
        if (p.z < 0.34) {
          if (p.x < 0) {
            leftWet = true;
            dropTargetX = -0.44;
            dropAnim = 0.65;
            days = 0;
            running = false;
            emitState('왼쪽 접시 솜을 촉촉하게 적셨어요! 이제 한쪽만 촉촉한지 확인하고 발아 관찰을 시작해 보세요.');
          } else {
            rightWet = true;
            dropTargetX = 0.44;
            dropAnim = 0.65;
            days = 0;
            running = false;
            emitState('오른쪽 접시 솜을 촉촉하게 적셨어요! 물의 영향을 보려면 한쪽은 마른 채로 두어야 해요.');
          }
        }
      }
      draggingDropper = false;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let saveTimer = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (running) {
      days = clamp(days + dt * 1.4, 0, 7);
      saveTimer += dt;
      if (days >= 7 - 1e-4) {
        running = false;
        const ev = evaluateSeedDishes({ leftWet, rightWet, tempC, days });
        const msg = ev.isFairWaterTest
          ? `7일 관찰 완료! 촉촉한 접시 ${Math.max(ev.left.sproutedCount, ev.right.sproutedCount)}알 싹틈, 마른 접시 0알!`
          : !ev.warmEnough
            ? '온도가 너무 낮아 두 접시 모두 싹이 트지 않았어요. 온도를 22 °C로 맞춰 비교해 보세요!'
            : '두 접시의 물 조건이 같아 물의 영향을 비교하기 어려워요. 한쪽만 촉촉하게 설정해 보세요!';
        emitState(msg);
      } else if (saveTimer >= 0.25) {
        saveTimer = 0;
        emitState();
      }
    }

    applyWetVisuals();
    const ev = evaluateSeedDishes({ leftWet, rightWet, tempC, days });

    // Update 3D seed swelling and sprouts
    sproutsLeft.forEach((sp, i) => {
      const g = ev.left.perSeed[i];
      if (sp) {
        sp.visible = g > 0.02;
        sp.scale.setScalar(Math.max(0.001, g));
      }
      if (beansLeft[i]) beansLeft[i].scale.setScalar(1 + (leftWet ? 0.16 * Math.min(1, days / 2) : 0));
    });
    sproutsRight.forEach((sp, i) => {
      const g = ev.right.perSeed[i];
      if (sp) {
        sp.visible = g > 0.02;
        sp.scale.setScalar(Math.max(0.001, g));
      }
      if (beansRight[i]) beansRight[i].scale.setScalar(1 + (rightWet ? 0.16 * Math.min(1, days / 2) : 0));
    });

    if (seedMercury) seedMercury.scale.y = tempC >= 18 ? 0.78 : 0.26;

    // Falling water drop effect
    if (dropAnim > 0) {
      dropAnim = Math.max(0, dropAnim - dt);
      dropMesh.visible = true;
      const frac = 1 - dropAnim / 0.65;
      dropMesh.position.set(dropTargetX, 0.34 - frac * 0.26, -0.04);
    } else {
      dropMesh.visible = false;
    }

    if (draggingDropper) {
      pullBodyToward(dropBody, dragTarget, 16, 5.0);
      dampBodyUpright(dropBody, dropYaw);
      const dp = dropBody.translation();
      room.showHand({ pose: 'grab', x: dp.x - 0.14, y: dp.y + 0.08, z: dp.z + 0.12, pitch: -0.35, yaw: 0.25 });
    } else {
      dampBodyUpright(dropBody, dropYaw);
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    if (dropper) syncMeshToBody(dropper, dropBody);

    paintBoard(
      `${leftWet}|${rightWet}|${tempC}|${days.toFixed(1)}`,
      (ctx, w, h) => {
        drawWallBoardText(
          ctx,
          w,
          h,
          `콩 씨 발아 비교 실험대 · ${tempC} °C · ${days.toFixed(1)}일째`,
          [
            `왼쪽(${leftWet ? '촉촉함' : '마름'}): ${ev.left.sproutedCount} / 5알   |   오른쪽(${rightWet ? '촉촉함' : '마름'}): ${ev.right.sproutedCount} / 5알`,
            ev.isFairWaterTest ? '물 조건만 다르게 설계했어요!' : '스포이트로 한쪽 접시만 촉촉하게 적셔 비교해 보세요.',
          ],
          ev.isFairWaterTest ? '#2c779c' : '#8a623c',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    toggleDish(side) {
      if (side === 'left') leftWet = !leftWet;
      else rightWet = !rightWet;
      days = 0;
      running = false;
      emitState(`${side === 'left' ? '왼쪽' : '오른쪽'} 접시 솜을 ${((side === 'left' ? leftWet : rightWet) ? '촉촉하게' : '마르게')} 바꿨어요.`);
    },
    setTemp(nextTemp) {
      tempC = Number(nextTemp);
      days = 0;
      running = false;
      emitState(`실험실 온도를 ${tempC} °C로 맞췄어요.`);
    },
    startObserve() {
      if (days >= 6.95) days = 0;
      running = true;
      emitState('7일 동안 콩 씨가 싹 트는 모습을 관찰해요!');
    },
    resetApparatus() {
      running = false;
      leftWet = false;
      rightWet = false;
      tempC = 22;
      days = 0;
      dropBody.setTranslation(dropHome, true);
      dropBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      emitState('두 접시를 처음 상태(마른 솜)로 되돌렸어요.');
    },
    resetCamera() { room.cameraRig.reset(); },
    dispose() {
      cancelAnimationFrame(raf);
      unbind();
      world.free();
      room.dispose([root, dropMesh]);
    },
  };
}

// ============================================================================
// 4. g3-1-life-cycles/growth — 싹이 난 뒤의 화분: 빛·물 생장실 3D
// ============================================================================
export async function mountGrowth3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.35, 0, -0.75), new THREE.Vector3(1.35, 1.95, 0.90));
  const room = await createObservatoryRoom(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 3.2, 7.2),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-life-growth.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const stemSun = root.getObjectByName('Stem_Sun');
  const crownSun = root.getObjectByName('Crown_Sun');
  const stemDark = root.getObjectByName('Stem_Dark');
  const crownDark = root.getObjectByName('Crown_Dark');
  const soilSun = root.getObjectByName('PotSoil_Sun');
  const soilDark = root.getObjectByName('PotSoil_Dark');
  const shadeHood = root.getObjectByName('ShadeHood');
  const can = root.getObjectByName('WateringCan');

  if (soilSun?.material) soilSun.material = soilSun.material.clone();
  if (soilDark?.material) soilDark.material = soilDark.material.clone();

  // Warm spotlight under sun lamp
  const sunLight = new THREE.PointLight('#ffe79c', 2.0, 2.8);
  sunLight.position.set(-0.52, 0.98, 0.05);
  room.scene.add(sunLight);

  // Watering stream droplets
  const pourDrops = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#45b2f0', roughness: 0.15 }),
    );
    d.position.set((i % 3 - 1) * 0.03, -i * 0.045, (i % 2 - 0.5) * 0.025);
    pourDrops.add(d);
  }
  pourDrops.visible = false;
  room.scene.add(pourDrops);

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(can, 'can', targets, partMap);
  room.preparePart(shadeHood, 'hood', targets, partMap);

  const pLeft = room.createPlaque('햇빛 화분 (마름)', '#9c6c3b', -0.56, 0.12, 0.43, 0.66, 0.14, -0.25);
  const pRight = room.createPlaque('오른쪽 화분 (마름)', '#9c6c3b', 0.56, 0.12, 0.43, 0.66, 0.14, -0.25);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.3, 1.3);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.05, 0.02, 0.48).setTranslation(0, 0.02, -0.04));

  const canHome = new THREE.Vector3(0.0, 0.14, 0.68);
  const canBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(canHome.x, canHome.y, canHome.z).setLinearDamping(3.8).setAngularDamping(5.4),
  );
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.095, 0.11).setFriction(0.68).setRestitution(0.08), canBody);

  const paintBoard = room.createWallBoard(0, 1.48, -1.86, 3.05, 0.72);

  const init = options.initialValue || {};
  let leftWatered = Boolean(init.leftWatered ?? false);
  let rightWatered = Boolean(init.rightWatered ?? false);
  let rightShaded = Boolean(init.rightShaded ?? true);
  let days = clamp(Number(init.days ?? 0), 0, 7);
  let running = false;
  let draggingCan = false;
  let pourAnim = 0;
  let pourX = -0.52;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.52);
  const dragTarget = new THREE.Vector3();

  function emitState(hintMsg) {
    const ev = evaluateGrowthChamber({ leftWatered, rightWatered, rightShaded, days });
    options.onChange?.({
      leftWatered,
      rightWatered,
      rightShaded,
      days: Number(ev.days.toFixed(1)),
      leftCm: Number(ev.leftCm.toFixed(1)),
      rightCm: Number(ev.rightCm.toFixed(1)),
      isFairLightTest: ev.isFairLightTest,
      running,
      ready: ev.completed,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'can') options.onHint?.('물뿌리개를 들어 두 화분 위에 올려 똑같이 물을 주세요.');
      else if (part === 'hood') options.onHint?.('차광 상자를 눌러 햇빛을 가리거나 열어 볼 수 있어요.');
    },
    onItemDown(picked) {
      if (picked.part === 'can') {
        draggingCan = true;
        canBody.wakeUp();
        return { mode: 'item', cursor: 'grab' };
      }
      if (picked.part === 'hood') {
        rightShaded = !rightShaded;
        days = 0;
        running = false;
        emitState(rightShaded ? '오른쪽 화분에 차광 상자를 덮어 햇빛을 가렸어요.' : '차광 상자를 들어 올려 두 화분 모두 햇빛을 받게 했어요.');
        return { mode: 'item', cursor: 'grab' };
      }
      return { mode: 'orbit', cursor: 'orbit' };
    },
    onItemMove(raycaster) {
      if (!draggingCan) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -1.05, 1.05);
        dragTarget.z = clamp(dragTarget.z, -0.35, 0.78);
        dragTarget.y = 0.56;
      }
    },
    onItemUp() {
      if (draggingCan) {
        const p = canBody.translation();
        if (p.z < 0.34) {
          if (p.x < 0) {
            leftWatered = true;
            pourX = -0.52;
            pourAnim = 0.75;
            emitState(rightWatered ? '두 화분에 똑같이 물을 주었어요! 이제 7일 자람 관찰을 시작해 보세요.' : '햇빛 화분에 물을 주었어요! 오른쪽 화분에도 똑같이 물을 주세요.');
          } else {
            rightWatered = true;
            pourX = 0.52;
            pourAnim = 0.75;
            emitState(leftWatered ? '두 화분에 똑같이 물을 주었어요! 이제 7일 자람 관찰을 시작해 보세요.' : '오른쪽 화분에 물을 주었어요! 왼쪽 햇빛 화분에도 똑같이 물을 주세요.');
          }
        }
      }
      draggingCan = false;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let saveTimer = 0;
  let hoodY = rightShaded ? 0.04 : 0.78;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (running) {
      days = clamp(days + dt * 1.4, 0, 7);
      saveTimer += dt;
      if (days >= 7 - 1e-4) {
        running = false;
        const ev = evaluateGrowthChamber({ leftWatered, rightWatered, rightShaded, days });
        emitState(
          ev.isFairLightTest
            ? `7일 관찰 완료! 햇빛 화분 ${ev.leftCm.toFixed(1)} cm vs 차광 화분 ${ev.rightCm.toFixed(1)} cm로 큰 차이가 났어요!`
            : '두 화분에 물을 똑같이 주고 오른쪽만 차광 상자로 가려 햇빛의 영향을 비교해 보세요.',
        );
      } else if (saveTimer >= 0.25) {
        saveTimer = 0;
        emitState();
      }
    }

    const ev = evaluateGrowthChamber({ leftWatered, rightWatered, rightShaded, days });

    // Scale 3D seedlings accurately to cm rulers (1 cm = 0.036 m; base stem = 0.30 m)
    const leftH = ev.leftCm * 0.036;
    const rightH = ev.rightCm * 0.036;
    if (stemSun) stemSun.scale.y = clamp(leftH / 0.30, 0.30, 1.95);
    if (crownSun) {
      crownSun.position.y = leftH;
      const leafS = 0.65 + clamp((ev.leftCm - 3) / 11, 0, 1) * 0.65;
      crownSun.scale.setScalar(leafS);
    }
    if (stemDark) stemDark.scale.y = clamp(rightH / 0.30, 0.30, 1.95);
    if (crownDark) {
      crownDark.position.y = rightH;
      const leafS = 0.62 + clamp((ev.rightCm - 3) / 11, 0, 1) * 0.40;
      crownDark.scale.setScalar(leafS);
    }

    if (soilSun?.material) soilSun.material.color.set(leftWatered ? '#3f2818' : '#74563a');
    if (soilDark?.material) soilDark.material.color.set(rightWatered ? '#3f2818' : '#74563a');

    pLeft.update(leftWatered ? '햇빛 화분 (물 줌)' : '햇빛 화분 (마름)', leftWatered ? '#2f7a4b' : '#9c6c3b');
    pRight.update(
      `${rightShaded ? '차광' : '햇빛'} 화분 (${rightWatered ? '물 줌' : '마름'})`,
      rightWatered ? '#3a5f78' : '#9c6c3b',
    );

    // Smoothly lift/lower shade hood
    const targetHoodY = rightShaded ? 0.04 : 0.78;
    hoodY += (targetHoodY - hoodY) * Math.min(1, dt * 8);
    if (shadeHood) shadeHood.position.y = hoodY;

    if (pourAnim > 0) {
      pourAnim = Math.max(0, pourAnim - dt);
      pourDrops.visible = true;
      const f = 1 - pourAnim / 0.75;
      pourDrops.position.set(pourX, 0.62 - f * 0.25, -0.04);
    } else {
      pourDrops.visible = false;
    }

    if (draggingCan) {
      pullBodyToward(canBody, dragTarget, 16, 5.0);
      dampBodyUpright(canBody, 0);
      const cp = canBody.translation();
      room.showHand({ pose: 'grab', x: cp.x + 0.14, y: cp.y + 0.07, z: cp.z + 0.08, pitch: -0.25, yaw: -0.2 });
    } else {
      dampBodyUpright(canBody, 0);
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    if (can) syncMeshToBody(can, canBody);

    paintBoard(
      `${leftWatered}|${rightWatered}|${rightShaded}|${days.toFixed(1)}`,
      (ctx, w, h) => {
        drawWallBoardText(
          ctx,
          w,
          h,
          `빛·물 생장실 · 22 °C · ${days.toFixed(1)}일째`,
          [
            `햇빛: ${ev.leftCm.toFixed(1)} cm (${leftWatered ? '물 줌' : '마름'})  |  오른쪽: ${ev.rightCm.toFixed(1)} cm (${rightShaded ? '차광' : '햇빛'})`,
            ev.isFairLightTest ? '물·온도는 같고 햇빛만 다르게 준비했어요!' : '물뿌리개로 두 화분에 똑같이 물을 주세요.',
          ],
          ev.isFairLightTest ? '#2f7a4b' : '#8a623c',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    waterBoth() {
      leftWatered = true;
      rightWatered = true;
      pourX = 0.0;
      pourAnim = 0.6;
      emitState('두 화분에 같은 양의 물을 주었어요!');
    },
    toggleShade() {
      rightShaded = !rightShaded;
      days = 0;
      running = false;
      emitState(rightShaded ? '차광 상자를 덮었어요.' : '차광 상자를 열었어요.');
    },
    startObserve() {
      if (days >= 6.95) days = 0;
      running = true;
      emitState('일주일 동안 두 화분의 자람을 비교 관찰해요!');
    },
    resetApparatus() {
      running = false;
      leftWatered = false;
      rightWatered = false;
      rightShaded = true;
      days = 0;
      canBody.setTranslation(canHome, true);
      canBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      emitState('생장실을 처음 상태로 되돌렸어요.');
    },
    resetCamera() { room.cameraRig.reset(); },
    dispose() {
      cancelAnimationFrame(raf);
      unbind();
      world.free();
      room.dispose([root, sunLight, pourDrops]);
    },
  };
}

// ============================================================================
// 5. g3-1-life-cycles/plant-cycles — 계절을 건너는 식물: 사계절 온실 3D
// ============================================================================
export async function mountSeasons3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.45, 0, -0.75), new THREE.Vector3(1.45, 1.95, 0.92));
  const room = await createObservatoryRoom(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 3.2, 7.4),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-life-seasons.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const ghGround = root.getObjectByName('GhGround');
  const ghSnow = root.getObjectByName('GhSnowCap');
  const sunOrb = root.getObjectByName('SunOrb');
  const beanMesh = root.getObjectByName('BeanPlantMesh');
  const beanFlowers = root.getObjectByName('BeanFlowers');
  const beanPods = root.getObjectByName('BeanPods');
  const treeCanopy = root.getObjectByName('TreeCanopyGroup');
  const treeBlossoms = root.getObjectByName('TreeBlossoms');
  const treeFruits = root.getObjectByName('TreeFruits');
  const logger = root.getObjectByName('SeasonLogger');

  if (ghGround?.material) ghGround.material = ghGround.material.clone();
  const canopyMats = [];
  treeCanopy?.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      canopyMats.push(c.material);
    }
  });

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(logger, 'logger', targets, partMap);

  room.createPlaque('콩 (한해살이)', '#4e8a3c', -0.52, 0.14, 0.49, 0.72, 0.14, -0.25);
  room.createPlaque('나무 (여러해살이)', '#2f6e52', 0.50, 0.14, 0.49, 0.76, 0.14, -0.25);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.3, 1.3);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.08, 0.04, 0.51).setTranslation(0, 0.04, -0.05));

  const logHome = new THREE.Vector3(0.0, 0.065, 0.62);
  const logBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(logHome.x, logHome.y, logHome.z).setLinearDamping(3.6).setAngularDamping(5.0),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.095, 0.06, 0.065).setFriction(0.68).setRestitution(0.08), logBody);

  const paintBoard = room.createWallBoard(0, 1.48, -1.86, 3.1, 0.72);

  const init = options.initialValue || {};
  let days = clamp(Number(init.days ?? 0), 0, 730);
  let running = false;
  let focusPlant = init.focusPlant || 'both';
  let draggingLogger = false;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.34);
  const dragTarget = new THREE.Vector3();

  function emitState(hintMsg) {
    const ev = evaluateGreenhouseSeasons(days);
    options.onChange?.({
      days: Math.round(ev.days),
      year: ev.year,
      seasonName: ev.seasonName,
      calendar: ev.calendar,
      temperatureC: Number(ev.temperatureC.toFixed(1)),
      daylightHours: Number(ev.daylightHours.toFixed(1)),
      beanCm: Number(ev.beanCm.toFixed(1)),
      treeCm: Number(ev.treeCm.toFixed(1)),
      beanFruit: ev.beanFruit,
      treeFruit: ev.treeFruit,
      focusPlant,
      running,
      ready: ev.completed,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'logger') options.onHint?.('온실 기록계를 콩이나 나무 화단 위로 옮겨 두 해의 변화를 확인해 보세요.');
    },
    onItemDown(picked) {
      if (picked.part === 'logger') {
        draggingLogger = true;
        logBody.wakeUp();
        return { mode: 'item', cursor: 'grab' };
      }
      return { mode: 'orbit', cursor: 'orbit' };
    },
    onItemMove(raycaster) {
      if (!draggingLogger) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -0.95, 0.95);
        dragTarget.z = clamp(dragTarget.z, -0.30, 0.78);
        dragTarget.y = 0.34;
      }
    },
    onItemUp() {
      if (draggingLogger) {
        const p = logBody.translation();
        if (p.z < 0.38) {
          focusPlant = p.x < 0 ? 'bean' : 'tree';
          const ev = evaluateGreenhouseSeasons(days);
          emitState(
            focusPlant === 'bean'
              ? `콩 기록 (${ev.calendar}): ${ev.beanAlive ? `키 ${ev.beanCm.toFixed(1)} cm로 자라고 있어요.` : '1년째 겨울에 한살이를 마치고 2년째엔 새로 나지 않아요.'}`
              : `나무 기록 (${ev.calendar}): 키 ${ev.treeCm.toFixed(1)} cm · 겨울을 견디고 해마다 다시 잎과 꽃을 피워요.`,
          );
        }
      }
      draggingLogger = false;
      room.showHand(null);
    },
  });

  const SEASON_GROUND_COLORS = ['#74b457', '#428f3d', '#c4863c', '#d5e0e6'];
  const SEASON_CANOPY_COLORS = ['#6ac258', '#2f7f38', '#d46c28', '#8b7b6b'];

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let saveTimer = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (running) {
      days = clamp(days + dt * 55, 0, 730);
      saveTimer += dt;
      if (days >= 730 - 1e-4) {
        running = false;
        emitState('두 해(8계절) 관찰 완료! 콩은 한 해에 한살이를 마치고, 나무는 겨울을 지나 2년째 봄에 다시 꽃과 잎을 피웠어요!');
      } else if (saveTimer >= 0.25) {
        saveTimer = 0;
        emitState();
      }
    }

    const ev = evaluateGreenhouseSeasons(days);

    // Sun orb arc across sky reflecting daylight length
    if (sunOrb) {
      const ang = (ev.dayOfYear / 365) * 2 * PI;
      sunOrb.position.set(Math.sin(ang) * 0.78, 1.15 + Math.sin(ang - PI / 3) * 0.16, -0.36);
    }
    if (ghGround?.material) ghGround.material.color.set(SEASON_GROUND_COLORS[ev.seasonIndex]);
    if (ghSnow) ghSnow.visible = ev.snowAmount > 0.5;

    // Annual Bean (grows in Year 1 only; disappears after Year 1 winter)
    if (beanMesh) {
      beanMesh.visible = ev.beanAlive && ev.beanCm > 0.5;
      if (beanMesh.visible) {
        const s = clamp(ev.beanCm / 60, 0.08, 1.08);
        beanMesh.scale.set(s, s, s);
      }
    }
    if (beanFlowers) beanFlowers.visible = ev.beanFlowering;
    if (beanPods) beanPods.visible = ev.beanFruit;

    // Perennial Tree (revives in Year 2!)
    if (treeCanopy) {
      treeCanopy.visible = ev.treeFoliage > 0.05;
      if (treeCanopy.visible) {
        const cs = 0.55 + ev.treeFoliage * 0.52 + (ev.year === 2 ? 0.08 : 0);
        treeCanopy.scale.setScalar(cs);
        const col = SEASON_CANOPY_COLORS[ev.seasonIndex];
        canopyMats.forEach((m) => m.color.set(col));
      }
    }
    if (treeBlossoms) treeBlossoms.visible = ev.treeBlossom;
    if (treeFruits) treeFruits.visible = ev.treeFruit;

    if (draggingLogger) {
      pullBodyToward(logBody, dragTarget, 16, 5.0);
      dampBodyUpright(logBody, 0);
      const lp = logBody.translation();
      room.showHand({ pose: 'grab', x: lp.x + 0.02, y: lp.y + 0.11, z: lp.z + 0.09, pitch: -0.3, yaw: 0.0 });
    } else {
      dampBodyUpright(logBody, 0);
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    if (logger) syncMeshToBody(logger, logBody);

    paintBoard(
      `${ev.year}|${ev.seasonIndex}|${Math.round(ev.days / 5)}`,
      (ctx, w, h) => {
        drawWallBoardText(
          ctx,
          w,
          h,
          `사계절 온실 달력 · ${ev.calendar} (${ev.temperatureC.toFixed(1)} °C)`,
          [
            `콩(한해살이): ${ev.beanAlive ? `${ev.beanCm.toFixed(1)} cm${ev.beanFruit ? ' · 열매 맺힘' : ''}` : '한살이 마침 (0 cm)'}`,
            `나무(여러해살이): ${ev.treeCm.toFixed(1)} cm${ev.treeBlossom ? ' · 봄꽃 핌' : ev.treeFruit ? ' · 열매 맺힘' : ev.snowAmount ? ' · 겨울나기' : ' · 잎 무성'}`,
          ],
          ev.year === 2 ? '#2f6e52' : '#4e8a3c',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    setDays(nextDays) {
      running = false;
      days = clamp(Number(nextDays), 0, 730);
      emitState();
    },
    toggleRun() {
      if (days >= 728) days = 0;
      running = !running;
      emitState(running ? '두 해 동안의 사계절 변화를 자동으로 관찰해요!' : '관찰을 잠시 멈췄어요.');
    },
    resetApparatus() {
      running = false;
      days = 0;
      focusPlant = 'both';
      logBody.setTranslation(logHome, true);
      logBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      emitState('온실 달력을 1년째 봄(0일)으로 되돌렸어요.');
    },
    resetCamera() { room.cameraRig.reset(); },
    dispose() {
      cancelAnimationFrame(raf);
      unbind();
      world.free();
      room.dispose([root]);
    },
  };
}
