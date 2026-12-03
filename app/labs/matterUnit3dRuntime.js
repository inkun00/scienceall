// Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 2 Unit 1 (`g3-2-matter`, 물체와 물질).
// Built to full g3-1-force / g4-2-gases standard:
// - 6-DOF Rapier 3D rigid bodies (gravity, collisions, magnetic 1/r^2 attraction, buoyancy, sliding friction)
// - Real Web Audio acoustic material tap frequencies
// - Torricelli tilted pouring with real alignment, puddles/spills, and solid volume displacement
// - Exact Boyle's-law inverted cup air pocket, rising 3D bubbles, and dry/wet paper contact
// - Blender 3D hand contact + full camera orbit/pan/zoom
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  CUP_WATERLINE,
  DESIGN_FEET,
  DESIGN_WINDOWS,
  MATTER_SPECIMENS,
  TRANSFER_CUPS,
  advanceAirCup,
  advanceTransferPour,
  clampCupAgainstRim,
  createAirCup,
  cupProfile,
  evaluateDesignBox,
  evaluateSpecimenMaterial,
  magneticAttractionForce,
  tankBuoyancyAcceleration,
  transferPourPose,
  transferWaterDepth,
} from '../physics/matterUnit3d.js';
import { createLabCameraRig } from './labCamera3d.js';
import { applyHandCursor } from './handCursor3d.js';

const loader = new GLTFLoader();
const STEP = 1 / 60;
const PI = Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Web Audio synthesizer for realistic material tap sound (wood / glass / rubber / iron)
let sharedAudioCtx = null;
function playMaterialTapSound(freqHz, materialIndex) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    // Map physical frequency to pleasant audible range while preserving distinct timbres
    const baseF = [240, 1480, 115, 2150][materialIndex] ?? clamp(freqHz, 120, 2600);
    const decay = [0.16, 0.55, 0.08, 0.65][materialIndex] ?? 0.25;
    osc.type = materialIndex === 2 ? 'sine' : materialIndex === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseF, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + decay);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + decay + 0.02);
  } catch {
    // Ignore audio errors in headless/restricted contexts
  }
}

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

function workshopWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#9db3b0';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#6f8785';
  g.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 64;
    for (let x = -64; x < 576; x += 128) {
      g.fillStyle = ((row + Math.floor(x / 128)) % 2 === 0) ? '#b2c6c4' : '#a4b9b7';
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

function pullBodyToward(body, target, gain = 18, maxSpeed = 6.2) {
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

function addTableBounds(world, halfW = 2.6, halfD = 1.4) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 0.12, halfD + 1.0).setTranslation(0, -0.12, 0).setFriction(0.66).setRestitution(0.14));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.8, halfD + 1.0).setTranslation(-halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.8, halfD + 1.0).setTranslation(halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.8, 0.12).setTranslation(0, 2.2, -halfD));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.8, 0.12).setTranslation(0, 2.2, halfD));
}

async function createMatterWorkshop(canvas, envelope, camOptions = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#748d8b');

  const cameraRig = createLabCameraRig(canvas, envelope, {
    direction: camOptions.direction ?? new THREE.Vector3(0.15, 3.6, 7.2),
    fov: camOptions.fov ?? 34,
    padding: camOptions.padding ?? 1.10,
  });
  const camera = cameraRig.camera;

  scene.add(new THREE.HemisphereLight('#f9fcf8', '#687e7c', 1.28));
  const key = new THREE.DirectionalLight('#fff8ea', 1.70);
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

  const fill = new THREE.DirectionalLight('#d8eef8', 0.60);
  fill.position.set(-4.2, 3.2, 3.8);
  scene.add(fill);

  const woodTex = woodTexture();
  const tileTex = workshopWallTexture();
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
      o.renderOrder = 4;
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

  function createWallBoard(x, y, z, width = 3.05, height = 0.72) {
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 768; boardCanvas.height = 224;
    const ctx = boardCanvas.getContext('2d');
    const tex = new THREE.CanvasTexture(boardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: '#2b4a52', roughness: 0.55, metalness: 0.25 }),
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

  function createPlaque(text, bg, x, y, z, w = 0.62, h = 0.14, rotX = -0.22) {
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
        mat.emissive.set(on ? '#255b66' : '#000000');
        mat.emissiveIntensity = on ? 0.40 : 0;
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

  return { renderer, scene, camera, cameraRig, createWallBoard, createPlaque, preparePart, setHighlights, showHand, dispose, ownedTex, owned };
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
      handlers.onItemMove?.(raycaster, e, dx, dy);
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
    if (mode === 'item' && handlers.onItemWheel?.(e.deltaY)) return;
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

function drawBoard(ctx, w, h, title, lines, accent = '#266573') {
  ctx.fillStyle = '#f8fbf9';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#11252a';
  ctx.font = 'bold 34px "Malgun Gothic", sans-serif';
  ctx.fillText(title, 30, 56);
  ctx.font = 'bold 25px "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#1c3e45';
  lines.forEach((line, idx) => ctx.fillText(line, 30, 108 + idx * 44));
}

// ============================================================================
// 1. g3-2-matter/materials — 물건 이름과 재료 이름 (6-DOF 전자저울 + 1/r^2 자석 + 망치 소리)
// ============================================================================
export async function mountMaterials3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.35, 0, -0.78), new THREE.Vector3(1.35, 1.72, 0.95));
  const room = await createMatterWorkshop(canvas, envelope, {
    direction: new THREE.Vector3(0.05, 3.6, 6.8),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-matter-materials.glb');
  const root = gltf.scene;
  room.scene.add(root);

  // Live 3D LCD display mounted on the front face of DigitalScale
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 256; lcdCanvas.height = 96;
  const lcdCtx = lcdCanvas.getContext('2d');
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  room.ownedTex.push(lcdTex);
  const lcdMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.085), new THREE.MeshBasicMaterial({ map: lcdTex }));
  lcdMesh.position.set(0.62, 0.105, 0.05);
  lcdMesh.rotation.x = -PI / 2;
  room.scene.add(lcdMesh);
  room.owned.push(lcdMesh);

  let lastLcd = '';
  function paintLcd(grams) {
    const txt = `${grams.toFixed(1)} g`;
    if (txt === lastLcd) return;
    lastLcd = txt;
    lcdCtx.fillStyle = '#d4e2cc';
    lcdCtx.fillRect(0, 0, 256, 96);
    lcdCtx.strokeStyle = '#334d3d';
    lcdCtx.lineWidth = 6;
    lcdCtx.strokeRect(4, 4, 248, 88);
    lcdCtx.fillStyle = '#182b20';
    lcdCtx.font = 'bold 52px monospace';
    lcdCtx.textAlign = 'right';
    lcdCtx.textBaseline = 'middle';
    lcdCtx.fillText(txt, 236, 52);
    lcdTex.needsUpdate = true;
  }
  paintLcd(0);

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.3, 1.3);
  // Static colliders for Digital Scale & Clamp Vise
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.31, 0.058, 0.26).setTranslation(0.68, 0.058, -0.14).setFriction(0.7));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.16, 0.095, 0.14).setTranslation(-0.72, 0.095, -0.16).setFriction(0.7));

  const SPEC_KEYS = ['Wood', 'Glass', 'Rubber', 'Iron'];
  const specNodes = {};
  const specBodies = {};
  const specHomes = {};

  SPEC_KEYS.forEach((key, i) => {
    const node = root.getObjectByName(`Strip_${key}`);
    specNodes[key] = node;
    room.preparePart(node, `strip:${key}`, targets, partMap);
    const home = new THREE.Vector3(-0.66 + i * 0.44, 0.025, 0.36);
    specHomes[key] = home;
    const matInfo = evaluateSpecimenMaterial(i);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(home.x, home.y, home.z)
        .setLinearDamping(2.0)
        .setAngularDamping(3.0),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.17, 0.018, 0.05)
        .setDensity(matInfo.density / 1000)
        .setFriction(matInfo.mu)
        .setRestitution(key === 'Rubber' ? 0.55 : key === 'Glass' ? 0.22 : 0.14),
      rb,
    );
    specBodies[key] = rb;
  });

  const magNode = root.getObjectByName('BarMagnet');
  const hamNode = root.getObjectByName('TapHammer');
  room.preparePart(magNode, 'magnet', targets, partMap);
  room.preparePart(hamNode, 'hammer', targets, partMap);

  const magHome = new THREE.Vector3(-0.34, 0.03, 0.72);
  const magBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(magHome.x, magHome.y, magHome.z).setLinearDamping(2.8).setAngularDamping(4.2),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.16, 0.0225, 0.0375).setFriction(0.6).setRestitution(0.1), magBody);

  const hamHome = new THREE.Vector3(0.38, 0.04, 0.66);
  const hamBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(hamHome.x, hamHome.y, hamHome.z).setLinearDamping(2.8).setAngularDamping(4.2),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.18, 0.034, 0.07).setFriction(0.6).setRestitution(0.12), hamBody);

  room.createPlaque('고정·소리 시험대', '#3b5863', -0.72, 0.09, 0.08, 0.64, 0.13, -0.25);
  room.createPlaque('전자저울 (g)', '#1f646d', 0.68, 0.09, 0.18, 0.56, 0.13, -0.25);

  const paintBoard = room.createWallBoard(0, 1.38, -1.86, 3.1, 0.72);

  const init = options.initialValue || {};
  let evidence = { ...(init.evidence || {}) }; // { Wood: { mass: 9.3, magnet: false, sound: true }, ... }
  let classified = { ...(init.classified || {}) }; // { Wood: 'Wood', ... }
  let selectedSpec = init.selectedSpec || 'Wood';
  let draggingPart = null;
  let hammerCooldown = 0;
  let ringTimers = { Wood: 0, Glass: 0, Rubber: 0, Iron: 0 };
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.32);
  const dragTarget = new THREE.Vector3();

  function ensureEv(k) {
    if (!evidence[k]) evidence[k] = {};
    return evidence[k];
  }

  function emitState(hintMsg) {
    const doneCount = SPEC_KEYS.filter((k) => classified[k] === k).length;
    options.onChange?.({
      selectedSpec,
      evidence: JSON.parse(JSON.stringify(evidence)),
      classified: { ...classified },
      doneCount,
      ready: doneCount === 4,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  function getBodyForPart(part) {
    if (part === 'magnet') return magBody;
    if (part === 'hammer') return hamBody;
    if (part?.startsWith('strip:')) return specBodies[part.slice(6)];
    return null;
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'magnet') options.onHint?.('막대자석을 들어 시편 가까이에 대어 보세요. 철 시편만 강하게 끌려와 붙어요!');
      else if (part === 'hammer') options.onHint?.('망치를 들어 시편 위에서 두드리면 재료마다 다른 소리를 들을 수 있어요.');
      else if (part?.startsWith('strip:')) {
        const k = part.slice(6);
        const idx = SPEC_KEYS.indexOf(k);
        options.onHint?.(`표본 ${['A', 'B', 'C', 'D'][idx]}을(를) 들어 전자저울 위에 올려 무게를 재거나 자석·망치로 조사해 보세요.`);
      }
    },
    onItemDown(picked) {
      const b = getBodyForPart(picked.part);
      if (!b) return { mode: 'orbit', cursor: 'orbit' };
      draggingPart = picked.part;
      if (picked.part.startsWith('strip:')) selectedSpec = picked.part.slice(6);
      b.wakeUp();
      dragPlane.constant = picked.part === 'hammer' ? -0.38 : -0.32;
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingPart) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -1.35, 1.35);
        dragTarget.z = clamp(dragTarget.z, -0.58, 0.85);
        dragTarget.y = draggingPart === 'hammer' ? 0.26 : 0.30;
      }
    },
    onItemUp() {
      draggingPart = null;
      room.showHand(null);
      emitState();
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let lastScaleGrams = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    hammerCooldown = Math.max(0, hammerCooldown - dt);

    // Drag active dynamic body with spring force + show 3D hand
    if (draggingPart) {
      const b = getBodyForPart(draggingPart);
      if (b) {
        pullBodyToward(b, dragTarget, 18, 6.2);
        dampBodyUpright(b, 0);
        const bp = b.translation();
        room.showHand({ pose: 'grab', x: bp.x + 0.06, y: bp.y + 0.09, z: bp.z + 0.14, pitch: -0.35, yaw: 0.15 });
      }
    }

    // Real 1/r^2 magnetic physics between BarMagnet and all 4 specimens!
    const mp = magBody.translation();
    SPEC_KEYS.forEach((key, idx) => {
      const sb = specBodies[key];
      const sp = sb.translation();
      const dx = mp.x - sp.x;
      const dy = mp.y - sp.y;
      const dz = mp.z - sp.z;
      const dist = Math.hypot(dx, dy, dz);
      const isIron = key === 'Iron';
      if (dist < 0.25 && draggingPart !== null) {
        const ev = ensureEv(key);
        if (ev.magnet == null) {
          ev.magnet = isIron;
          selectedSpec = key;
          emitState(
            isIron
              ? `표본 ${['A', 'B', 'C', 'D'][idx]}이(가) 자석에 강하게 끌려 붙었어요! (철의 성질)`
              : `표본 ${['A', 'B', 'C', 'D'][idx]}은(는) 자석에 붙지 않았어요.`,
          );
        }
      }
      if (isIron && dist < 0.50 && draggingPart !== 'strip:Iron') {
        const f = magneticAttractionForce(dist, true);
        const nx = dx / Math.max(0.02, dist);
        const ny = dy / Math.max(0.02, dist);
        const nz = dz / Math.max(0.02, dist);
        sb.wakeUp();
        sb.addForce({ x: nx * f * 0.42, y: ny * f * 0.42 + 0.5, z: nz * f * 0.42 }, true);
      }
    });

    // Real Hammer Tap detection + Web Audio resonance!
    const hp = hamBody.translation();
    if (draggingPart === 'hammer' && hammerCooldown <= 0) {
      SPEC_KEYS.forEach((key, idx) => {
        const sp = specBodies[key].translation();
        const distXZ = Math.hypot(hp.x - sp.x, hp.z - sp.z);
        if (distXZ < 0.24 && Math.abs(hp.y - sp.y) < 0.32) {
          hammerCooldown = 0.55;
          ringTimers[key] = 0.5;
          const info = evaluateSpecimenMaterial(idx);
          playMaterialTapSound(info.frequencyHz, idx);
          const ev = ensureEv(key);
          ev.sound = true;
          selectedSpec = key;
          specBodies[key].applyImpulse({ x: 0, y: -0.02, z: 0 }, true);
          emitState(`표본 ${['A', 'B', 'C', 'D'][idx]} 두드림 소리 확인! (${['탁한 나무 소리', '맑은 유리 소리', '둔한 고무 소리', '날카로운 금속 소리'][idx]})`);
        }
      });
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }

    // Measure total mass resting on Digital Scale pan (x in [0.40, 0.96], z in [-0.36, 0.08], y < 0.22)
    let scaleGrams = 0;
    const onPan = [];
    SPEC_KEYS.forEach((key, idx) => {
      const sb = specBodies[key];
      syncMeshToBody(specNodes[key], sb);
      if (ringTimers[key] > 0) {
        ringTimers[key] = Math.max(0, ringTimers[key] - dt);
        specNodes[key].position.y += Math.sin(ringTimers[key] * 70) * 0.005 * ringTimers[key];
      }
      const p = sb.translation();
      if (p.x > 0.38 && p.x < 0.98 && p.z > -0.38 && p.z < 0.10 && p.y > 0.07 && p.y < 0.26 && draggingPart !== `strip:${key}`) {
        const info = evaluateSpecimenMaterial(idx);
        scaleGrams += info.massG;
        onPan.push(key);
        const ev = ensureEv(key);
        if (ev.mass == null) {
          ev.mass = info.massG;
          selectedSpec = key;
          emitState(`표본 ${['A', 'B', 'C', 'D'][idx]} 무게 측정 완료: ${info.massG.toFixed(1)} g!`);
        }
      }
    });

    syncMeshToBody(magNode, magBody);
    syncMeshToBody(hamNode, hamBody);
    paintLcd(scaleGrams);
    if (Math.abs(scaleGrams - lastScaleGrams) > 0.5) lastScaleGrams = scaleGrams;

    const doneCount = SPEC_KEYS.filter((k) => classified[k] === k).length;
    const selIdx = SPEC_KEYS.indexOf(selectedSpec);
    const selEv = evidence[selectedSpec] || {};
    paintBoard(
      `${doneCount}|${selectedSpec}|${scaleGrams.toFixed(1)}|${selEv.magnet}|${selEv.mass}|${selEv.sound}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `물체와 물질 조사대 (${doneCount}/4 재료 판별 완료)`,
          [
            `전자저울: ${scaleGrams.toFixed(1)} g  |  선택 표본 ${['A', 'B', 'C', 'D'][selIdx]}`,
            `증거 — 무게: ${selEv.mass != null ? `${selEv.mass} g` : '미측정'} · 자석: ${selEv.magnet == null ? '미측정' : selEv.magnet ? '붙음' : '안 붙음'} · 소리: ${selEv.sound ? '확인' : '미측정'}`,
          ],
          '#1f646d',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    selectSpecimen(key) {
      if (SPEC_KEYS.includes(key)) {
        selectedSpec = key;
        emitState(`표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(key)]}을(를) 선택했어요. 저울·자석·망치로 직접 조사한 뒤 재료를 판별해 보세요.`);
      }
    },
    classifySpecimen(key, guessKey) {
      const ev = evidence[key] || {};
      if (ev.mass == null || ev.magnet == null) {
        emitState('먼저 이 표본을 전자저울에 올려 무게를 재고, 막대자석을 대어 자석 반응 증거를 모아 보세요!');
        return;
      }
      if (guessKey === key) {
        classified[key] = guessKey;
        const label = MATTER_SPECIMENS.find((m) => m.id === key)?.label;
        emitState(`정확해요! 표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(key)]}의 재료는 '${label}'입니다!`);
      } else {
        emitState('측정한 무게와 자석 반응을 다시 비교해 보세요! (철 118 g·자석 붙음 / 유리 38 g / 고무 17 g / 나무 9 g)');
      }
    },
    resetApparatus() {
      evidence = {};
      classified = {};
      draggingPart = null;
      SPEC_KEYS.forEach((k) => {
        const b = specBodies[k];
        b.setTranslation(specHomes[k], true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      });
      magBody.setTranslation(magHome, true);
      magBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      magBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      hamBody.setTranslation(hamHome, true);
      hamBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      hamBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      emitState('모든 표본과 도구를 처음 자리로 되돌렸어요.');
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
// 2. g3-2-matter/properties — 재료 시험표 (투과 빛 + 굽힘 추 + 쇠못 긁힘 + 물 부력 수조)
// ============================================================================
export async function mountProperties3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.38, 0, -0.82), new THREE.Vector3(1.38, 1.78, 0.96));
  const room = await createMatterWorkshop(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 3.6, 7.0),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-matter-properties.glb');
  const root = gltf.scene;
  room.scene.add(root);

  // "과학" Pattern Card mounted on PatternFrame behind clamped specimen
  const patCanvas = document.createElement('canvas');
  patCanvas.width = 256; patCanvas.height = 180;
  const patCtx = patCanvas.getContext('2d');
  const patTex = new THREE.CanvasTexture(patCanvas);
  patTex.colorSpace = THREE.SRGBColorSpace;
  room.ownedTex.push(patTex);
  const patMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), new THREE.MeshBasicMaterial({ map: patTex }));
  patMesh.position.set(-0.58, 0.38, -0.305);
  room.scene.add(patMesh);
  room.owned.push(patMesh);

  let lastPat = '';
  function paintPattern(litPct) {
    const key = String(litPct);
    if (key === lastPat) return;
    lastPat = key;
    patCtx.fillStyle = litPct > 50 ? '#fffbe2' : litPct === 0 ? '#5b6369' : '#e6e4dc';
    patCtx.fillRect(0, 0, 256, 180);
    patCtx.strokeStyle = '#2c424a';
    patCtx.lineWidth = 6;
    patCtx.strokeRect(4, 4, 248, 172);
    patCtx.fillStyle = litPct === 0 ? '#323a40' : '#142a33';
    patCtx.font = 'bold 74px "Malgun Gothic", sans-serif';
    patCtx.textAlign = 'center';
    patCtx.textBaseline = 'middle';
    patCtx.fillText('과학', 128, 92);
    patTex.needsUpdate = true;
  }
  paintPattern(-1);

  // Volumetric 3D Flashlight Beam Cone
  const beamCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.52, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }),
  );
  beamCone.visible = false;
  room.scene.add(beamCone);
  room.owned.push(beamCone);

  // Visible 3D Scratch Line overlay when nail scratches clamped specimen
  const scratchMark = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.008, 0.012),
    new THREE.MeshBasicMaterial({ color: '#f3ebd8' }),
  );
  scratchMark.visible = false;
  room.scene.add(scratchMark);
  room.owned.push(scratchMark);

  // Water ripple ring on buoyancy tank surface
  const rippleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.09, 28),
    new THREE.MeshBasicMaterial({ color: '#e6faff', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  rippleRing.rotation.x = -PI / 2;
  rippleRing.position.set(0.66, 0.495, -0.16);
  rippleRing.visible = false;
  room.scene.add(rippleRing);
  room.owned.push(rippleRing);

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.4, 1.4);
  // Clamp base collider
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.36, 0.022, 0.21).setTranslation(-0.58, 0.022, -0.16));
  // Hollow Buoyancy Tank colliders (floor + 4 walls — open top so specimens drop inside!)
  const TANK_X = 0.66, TANK_Z = -0.16, TANK_FLOOR_Y = 0.04, WATER_SURFACE_Y = 0.485;
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.37, 0.02, 0.27).setTranslation(TANK_X, 0.02, TANK_Z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.37, 0.30, 0.015).setTranslation(TANK_X, 0.32, TANK_Z - 0.265));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.37, 0.30, 0.015).setTranslation(TANK_X, 0.32, TANK_Z + 0.265));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.015, 0.30, 0.27).setTranslation(TANK_X - 0.365, 0.32, TANK_Z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.015, 0.30, 0.27).setTranslation(TANK_X + 0.365, 0.32, TANK_Z));

  const SPEC_KEYS = ['Wood', 'Glass', 'Rubber', 'Iron'];
  const specNodes = {};
  const specBodies = {};
  const specHomes = {};

  SPEC_KEYS.forEach((key, i) => {
    const node = root.getObjectByName(`PropStrip_${key}`);
    specNodes[key] = node;
    room.preparePart(node, `strip:${key}`, targets, partMap);
    const home = new THREE.Vector3(-0.69 + i * 0.46, 0.025, 0.34);
    specHomes[key] = home;
    const info = evaluateSpecimenMaterial(i);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(home.x, home.y, home.z).setLinearDamping(1.8).setAngularDamping(3.0),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.18, 0.018, 0.055).setDensity(info.density / 1000).setFriction(info.mu).setRestitution(0.12),
      rb,
    );
    specBodies[key] = rb;
  });

  const torchNode = root.getObjectByName('Flashlight');
  const weightNode = root.getObjectByName('BendWeight');
  const nailNode = root.getObjectByName('ScratchNail');
  room.preparePart(torchNode, 'torch', targets, partMap);
  room.preparePart(weightNode, 'weight', targets, partMap);
  room.preparePart(nailNode, 'nail', targets, partMap);

  const toolHomes = {
    torch: new THREE.Vector3(-0.58, 0.05, 0.66),
    weight: new THREE.Vector3(0.0, 0.07, 0.66),
    nail: new THREE.Vector3(0.56, 0.03, 0.66),
  };
  const torchBody = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...toolHomes.torch.toArray()).setLinearDamping(3.2).setAngularDamping(4.5));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.06, 0.045, 0.14).setFriction(0.65), torchBody);
  const weightBody = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...toolHomes.weight.toArray()).setLinearDamping(3.0).setAngularDamping(4.5));
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.055, 0.058).setFriction(0.65), weightBody);
  const nailBody = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...toolHomes.nail.toArray()).setLinearDamping(3.2).setAngularDamping(4.5));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 0.022, 0.035).setFriction(0.65), nailBody);

  room.createPlaque('빛·굽힘·긁힘 시험대', '#3b5863', -0.58, 0.09, 0.12, 0.72, 0.13, -0.25);
  room.createPlaque('물 뜨기 시험 수조', '#276d85', 0.66, 0.09, 0.16, 0.66, 0.13, -0.25);

  const paintBoard = room.createWallBoard(0, 1.44, -1.86, 3.15, 0.72);

  const init = options.initialValue || {};
  let tested = { ...(init.tested || {}) }; // { Wood: { light, bend, scratch, water }, ... }
  let clampedKey = null;
  let draggingPart = null;
  let rippleAge = 0;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  const dragTarget = new THREE.Vector3();

  function recordTest(key, testName, val, hint) {
    if (!tested[key]) tested[key] = {};
    const changed = tested[key][testName] !== val;
    tested[key][testName] = val;
    if (changed) emitState(hint);
  }

  function emitState(hintMsg) {
    let totalChecks = 0;
    SPEC_KEYS.forEach((k) => {
      const t = tested[k] || {};
      ['light', 'bend', 'scratch', 'water'].forEach((p) => { if (t[p] !== undefined) totalChecks++; });
    });
    // Ready once student tests at least 4 distinct property checks across materials
    options.onChange?.({
      clampedKey,
      tested: JSON.parse(JSON.stringify(tested)),
      totalChecks,
      ready: totalChecks >= 4,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  function bodyOf(part) {
    if (part === 'torch') return torchBody;
    if (part === 'weight') return weightBody;
    if (part === 'nail') return nailBody;
    if (part?.startsWith('strip:')) return specBodies[part.slice(6)];
    return null;
  }

  const CLAMP_POS = new THREE.Vector3(-0.62, 0.378, -0.16);

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'torch') options.onHint?.('손전등을 고정된 시편 앞에 대면 뒤쪽 "과학" 글씨가 비치는지 볼 수 있어요.');
      else if (part === 'weight') options.onHint?.('황동 추를 고정된 시편 끝에 올려 휘는 정도를 비교해 보세요.');
      else if (part === 'nail') options.onHint?.('쇠못을 고정된 시편 위로 그어 긁힘에 견디는 정도를 확인해 보세요.');
      else if (part?.startsWith('strip:')) {
        const lbl = MATTER_SPECIMENS[SPEC_KEYS.indexOf(part.slice(6))].label;
        options.onHint?.(`${lbl} 시편을 잡아 왼쪽 시험대에 고정하거나 오른쪽 물 수조에 직접 떨어뜨려 보세요!`);
      }
    },
    onItemDown(picked) {
      const b = bodyOf(picked.part);
      if (!b) return { mode: 'orbit', cursor: 'orbit' };
      draggingPart = picked.part;
      if (picked.part === `strip:${clampedKey}`) clampedKey = null;
      b.wakeUp();
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingPart) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -1.28, 1.28);
        dragTarget.z = clamp(dragTarget.z, -0.45, 0.85);
        // Lift high enough to clear buoyancy tank rim when over tank
        dragTarget.y = dragTarget.x > 0.15 && dragTarget.z < 0.22 ? 0.68 : 0.44;
      }
    },
    onItemUp() {
      if (draggingPart?.startsWith('strip:')) {
        const key = draggingPart.slice(6);
        const p = specBodies[key].translation();
        // Snap into left clamp if released near clamp jaws
        if (Math.hypot(p.x - CLAMP_POS.x, p.z - CLAMP_POS.z) < 0.32 && p.y > 0.16) {
          clampedKey = key;
          const lbl = MATTER_SPECIMENS[SPEC_KEYS.indexOf(key)].label;
          emitState(`${lbl} 시편을 시험대에 고정했어요! 손전등·추·쇠못으로 성질을 시험해 보세요.`);
        }
      }
      draggingPart = null;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (draggingPart) {
      const b = bodyOf(draggingPart);
      if (b) {
        pullBodyToward(b, dragTarget, 18, 6.2);
        dampBodyUpright(b, 0);
        const bp = b.translation();
        room.showHand({ pose: 'grab', x: bp.x + 0.05, y: bp.y + 0.09, z: bp.z + 0.14, pitch: -0.35, yaw: 0.12 });
      }
    }

    // Apply real Archimedean buoyancy + drag for ANY specimen inside the right glass water tank!
    SPEC_KEYS.forEach((key, idx) => {
      const sb = specBodies[key];
      if (key === clampedKey) {
        sb.setTranslation({ x: CLAMP_POS.x, y: CLAMP_POS.y, z: CLAMP_POS.z }, true);
        sb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        sb.setAngvel({ x: 0, y: 0, z: 0 }, true);
        return;
      }
      if (draggingPart === `strip:${key}`) return;
      const p = sb.translation();
      const inTank = Math.abs(p.x - TANK_X) < 0.34 && Math.abs(p.z - TANK_Z) < 0.24 && p.y < WATER_SURFACE_Y + 0.04;
      if (inTank) {
        const v = sb.linvel();
        const netAcc = tankBuoyancyAcceleration(idx, p.y, WATER_SURFACE_Y, TANK_FLOOR_Y, v.y);
        // Cancel gravity (Rapier applies -9.81) and apply exact buoyancy + drag acceleration
        const mass = sb.mass();
        sb.addForce({ x: -v.x * 2.5 * mass, y: (netAcc + 9.81) * mass, z: -v.z * 2.5 * mass }, true);
        dampBodyUpright(sb, 0);
        const info = evaluateSpecimenMaterial(idx);
        if (Math.abs(v.y) > 0.35) rippleAge = 0.7;
        recordTest(
          key,
          'water',
          info.floats ? '뜸' : '가라앉음',
          `${info.label} 시편이 물에 ${info.floats ? '둥둥 떠요!' : '가라앉았어요!'}`,
        );
      }
    });

    // Active Clamp Tests (Light transmission, Bending under brass weight, Nail scratching)
    let bendAngle = 0;
    let lightPctNow = -1;
    let showScratch = false;
    if (clampedKey) {
      const cIdx = SPEC_KEYS.indexOf(clampedKey);
      const info = evaluateSpecimenMaterial(cIdx);

      // 1. Flashlight test
      const tp = torchBody.translation();
      const torchAimed = Math.hypot(tp.x - CLAMP_POS.x, tp.z - (CLAMP_POS.z + 0.32)) < 0.38;
      beamCone.visible = torchAimed;
      if (torchAimed) {
        beamCone.position.set(tp.x, tp.y, tp.z - 0.26);
        beamCone.rotation.x = -PI / 2;
        lightPctNow = info.lightPct;
        recordTest(
          clampedKey,
          'light',
          `${info.lightPct}%`,
          `${info.label} 투과 시험: 빛이 ${info.lightPct}% 지나가 뒤쪽 "과학" 글씨가 ${info.lightPct > 50 ? '선명하게 보여요!' : '보이지 않아요.'}`,
        );
      }

      // 2. Brass Weight bending test
      const wp = weightBody.translation();
      const weightOnTip = Math.hypot(wp.x - (CLAMP_POS.x + 0.14), wp.z - CLAMP_POS.z) < 0.28 && wp.y > 0.24;
      if (weightOnTip) {
        bendAngle = clampedKey === 'Rubber' ? -0.36 : clampedKey === 'Wood' ? -0.05 : -0.01;
        recordTest(
          clampedKey,
          'bend',
          `${info.bendMm} mm`,
          `${info.label} 굽힘 시험: 같은 추를 올렸을 때 ${info.bendMm >= 10 ? '눈에 띄게 쑥 휘어요!' : '거의 휘지 않아요.'} (${info.bendMm} mm)`,
        );
      }

      // 3. Iron Nail scratch test
      const np = nailBody.translation();
      const nailContact = Math.hypot(np.x - CLAMP_POS.x, np.z - CLAMP_POS.z) < 0.28 && np.y > 0.26;
      if (nailContact) {
        recordTest(
          clampedKey,
          'scratch',
          info.scratchable ? '긁힘' : '안 긁힘',
          `${info.label} 긁힘 시험: 쇠못으로 긁었을 때 ${info.scratchable ? '자국이 남아요!' : '단단해서 긁히지 않아요!'}`,
        );
      }
      showScratch = Boolean(tested[clampedKey]?.scratch === '긁힘');
    } else {
      beamCone.visible = false;
    }

    paintPattern(lightPctNow);
    scratchMark.visible = showScratch;
    if (showScratch) scratchMark.position.set(CLAMP_POS.x + 0.04, CLAMP_POS.y + 0.021, CLAMP_POS.z);

    if (rippleAge > 0) {
      rippleAge = Math.max(0, rippleAge - dt);
      rippleRing.visible = true;
      const f = 1 - rippleAge / 0.7;
      rippleRing.scale.setScalar(0.6 + f * 2.2);
      rippleRing.material.opacity = 0.65 * (1 - f);
    } else {
      rippleRing.visible = false;
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }

    SPEC_KEYS.forEach((key) => {
      syncMeshToBody(specNodes[key], specBodies[key]);
      if (key === clampedKey) {
        specNodes[key].position.set(CLAMP_POS.x, CLAMP_POS.y + bendAngle * 0.16, CLAMP_POS.z);
        specNodes[key].rotation.set(0, 0, bendAngle);
      }
    });
    syncMeshToBody(torchNode, torchBody);
    syncMeshToBody(weightNode, weightBody);
    syncMeshToBody(nailNode, nailBody);

    let totalChecks = 0;
    SPEC_KEYS.forEach((k) => {
      const t = tested[k] || {};
      ['light', 'bend', 'scratch', 'water'].forEach((p) => { if (t[p] !== undefined) totalChecks++; });
    });
    const curLabel = clampedKey ? MATTER_SPECIMENS[SPEC_KEYS.indexOf(clampedKey)].label : '없음';
    const curT = clampedKey ? (tested[clampedKey] || {}) : {};
    paintBoard(
      `${clampedKey}|${totalChecks}|${curT.light}|${curT.bend}|${curT.scratch}|${curT.water}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `재료 성질 4종 시험대 (시험 완료 ${totalChecks}건)`,
          [
            `고정된 시편: ${curLabel}  |  빛 ${curT.light ?? '-'} · 굽힘 ${curT.bend ?? '-'} · 긁힘 ${curT.scratch ?? '-'} · 물 ${curT.water ?? '-'}`,
            '시편을 왼쪽에 고정해 시험하거나 오른쪽 물 수조에 넣어 보세요!',
          ],
          '#276d85',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    resetApparatus() {
      tested = {};
      clampedKey = null;
      draggingPart = null;
      SPEC_KEYS.forEach((k) => {
        specBodies[k].setTranslation(specHomes[k], true);
        specBodies[k].setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        specBodies[k].setLinvel({ x: 0, y: 0, z: 0 }, true);
        specBodies[k].setAngvel({ x: 0, y: 0, z: 0 }, true);
      });
      [
        [torchBody, toolHomes.torch],
        [weightBody, toolHomes.weight],
        [nailBody, toolHomes.nail],
      ].forEach(([b, h]) => {
        b.setTranslation(h, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      });
      emitState('모든 시편과 시험 도구를 처음 자리로 되돌렸어요.');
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
// 3. g3-2-matter/solid-liquid — 용기 바꾸기 검사 (직접 붓기·흘림·고체 부피 치환)
// ============================================================================
export async function mountSolidLiquid3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.35, 0, -0.78), new THREE.Vector3(1.35, 1.78, 0.90));
  const room = await createMatterWorkshop(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 3.2, 6.8),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-matter-liquid.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const wideNode = root.getObjectByName('WideBeaker');
  const narrowNode = root.getObjectByName('NarrowCup');
  const cubeNode = root.getObjectByName('SolidCube');

  // Dynamic 3D water cylinder inside WideBeaker and NarrowCup
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#2fa4e3',
    roughness: 0.10,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
  });
  const wideWater = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.208, 1.0, 32), waterMat);
  wideWater.position.set(0, 0.02, 0);
  wideNode?.add(wideWater);
  const narrowWater = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.130, 1.0, 32), waterMat);
  narrowWater.position.set(0, 0.02, 0);
  narrowNode?.add(narrowWater);

  // Parabolic 3D pouring water stream + spilled puddle on tray
  const streamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.020, 0.50, 14),
    new THREE.MeshStandardMaterial({ color: '#3cb4f2', roughness: 0.08, transparent: true, opacity: 0.85 }),
  );
  streamMesh.visible = false;
  room.scene.add(streamMesh);
  room.owned.push(streamMesh);

  const puddleMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.006, 28),
    new THREE.MeshStandardMaterial({ color: '#2b95d6', roughness: 0.12, transparent: true, opacity: 0.75 }),
  );
  puddleMesh.position.set(0, 0.039, -0.02);
  puddleMesh.visible = false;
  room.scene.add(puddleMesh);
  room.owned.push(puddleMesh);

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(wideNode, 'wide', targets, partMap);
  room.preparePart(narrowNode, 'narrow', targets, partMap);
  room.preparePart(cubeNode, 'cube', targets, partMap);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.2, 1.2);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.03, 0.018, 0.52).setTranslation(0, 0.018, -0.02));

  const cubeHome = new THREE.Vector3(0.0, 0.105, 0.28);
  const cubeBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(cubeHome.x, cubeHome.y, cubeHome.z).setLinearDamping(2.4).setAngularDamping(3.6),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.065, 0.065, 0.065).setFriction(0.62).setRestitution(0.12), cubeBody);

  room.createPlaque('넓은 그릇', '#277294', -0.50, 0.08, 0.42, 0.58, 0.13, -0.25);
  room.createPlaque('좁은 그릇', '#2b6c7a', 0.50, 0.08, 0.42, 0.58, 0.13, -0.25);

  const paintBoard = room.createWallBoard(0, 1.44, -1.86, 3.15, 0.72);

  // Use exact water-transfer.js physics state (total = 150 mL)
  const TOTAL_ML = 150;
  let water = { wide: TOTAL_ML, narrow: 0, spilled: 0, spillX: 200 };
  let stoneCup = null; // null | 'wide' | 'narrow'
  let observedCubeInCup = false;
  let observedPoured = false;

  // 3D cup positions & tilt angles (Wide at x=-0.50, Narrow at x=+0.50)
  const cupHome = {
    wide: new THREE.Vector3(-0.50, 0.036, -0.04),
    narrow: new THREE.Vector3(0.50, 0.036, -0.04),
  };
  const cupPos = {
    wide: cupHome.wide.clone(),
    narrow: cupHome.narrow.clone(),
  };
  const cupAngleDeg = { wide: 0, narrow: 0 };

  let dragging = null; // 'wide' | 'narrow' | 'cube' | null
  const dragPlaneZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.04); // Vertical XY plane for intuitive lifting & pouring!
  const dragPlaneXZ = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  const dragTarget = new THREE.Vector3();

  // Map 3D world (x, y) to water-transfer.js board coordinates (wide at x=90, narrow at x=310)
  const x3ToBoard = (x) => 200 + x * 220;
  const y3ToBoard = (y) => 186 - (y - 0.036) * 200;

  function emitState(hintMsg) {
    const dWide = transferWaterDepth(water.wide, TRANSFER_CUPS[0], stoneCup === 'wide');
    const dNarrow = transferWaterDepth(water.narrow, TRANSFER_CUPS[1], stoneCup === 'narrow');
    if (water.narrow >= 60) observedPoured = true;
    if (stoneCup) observedCubeInCup = true;
    options.onChange?.({
      wideMl: Math.round(water.wide),
      narrowMl: Math.round(water.narrow),
      spilledMl: Math.round(water.spilled),
      wideHeightCm: Number(dWide.toFixed(1)),
      narrowHeightCm: Number(dNarrow.toFixed(1)),
      stoneCup,
      observedPoured,
      observedCubeInCup,
      ready: observedPoured && observedCubeInCup,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'wide' || part === 'narrow') {
        options.onHint?.('그릇을 들어 다른 그릇 입구 위로 가져가 기울이면 물이 실제로 쏟아져 옮겨져요! (입구가 어긋나면 바닥에 흘러요)');
      } else if (part === 'cube') {
        options.onHint?.('단단한 고체 블록을 들어 넓은 그릇이나 좁은 그릇에 넣어 모양과 수면 변화를 비교해 보세요.');
      }
    },
    onItemDown(picked) {
      dragging = picked.part;
      if (dragging === 'cube') {
        stoneCup = null;
        cubeBody.wakeUp();
      }
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!dragging) return;
      if (dragging === 'cube') {
        if (raycaster.ray.intersectPlane(dragPlaneXZ, dragTarget)) {
          dragTarget.x = clamp(dragTarget.x, -0.95, 0.95);
          dragTarget.z = clamp(dragTarget.z, -0.35, 0.45);
          dragTarget.y = 0.62;
        }
      } else {
        if (raycaster.ray.intersectPlane(dragPlaneZ, dragTarget)) {
          cupPos[dragging].x = clamp(dragTarget.x, -0.92, 0.92);
          cupPos[dragging].y = clamp(dragTarget.y - 0.14, 0.036, 0.88);
          cupPos[dragging].z = -0.04;
        }
      }
    },
    onItemUp() {
      if (dragging === 'cube') {
        const cp = cubeBody.translation();
        if (Math.hypot(cp.x - cupPos.wide.x, cp.z - cupPos.wide.z) < 0.24) {
          stoneCup = 'wide';
          cubeBody.setTranslation({ x: cupPos.wide.x, y: 0.11, z: cupPos.wide.z }, true);
          cubeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          emitState('고체 블록을 넓은 그릇에 넣었어요! 고체 모양은 그대로이고 물 높이가 살짝 올라갔어요.');
        } else if (Math.hypot(cp.x - cupPos.narrow.x, cp.z - cupPos.narrow.z) < 0.18) {
          stoneCup = 'narrow';
          cubeBody.setTranslation({ x: cupPos.narrow.x, y: 0.11, z: cupPos.narrow.z }, true);
          cubeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          emitState('고체 블록을 좁은 그릇에 넣었어요! 그릇이 바뀌어도 고체의 모양과 크기는 변하지 않아요.');
        }
      } else if (dragging === 'wide' || dragging === 'narrow') {
        cupPos[dragging].copy(cupHome[dragging]);
        cupAngleDeg[dragging] = 0;
        emitState();
      }
      dragging = null;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let emitTick = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    // Cube physics
    if (dragging === 'cube') {
      pullBodyToward(cubeBody, dragTarget, 18, 6.0);
      dampBodyUpright(cubeBody, 0);
      const cp = cubeBody.translation();
      room.showHand({ pose: 'grab', x: cp.x + 0.05, y: cp.y + 0.09, z: cp.z + 0.12, pitch: -0.3, yaw: 0.1 });
    } else if (stoneCup) {
      cubeBody.setTranslation({ x: cupPos[stoneCup].x, y: cupPos[stoneCup].y + 0.08, z: cupPos[stoneCup].z }, true);
      cubeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      dampBodyUpright(cubeBody, 0);
    }

    // Active Cup Pouring using exact water-transfer.js physics!
    let activeStream = null;
    if (dragging === 'wide' || dragging === 'narrow') {
      const other = dragging === 'wide' ? 'narrow' : 'wide';
      const pBoard = { x: x3ToBoard(cupPos[dragging].x), y: y3ToBoard(cupPos[dragging].y) - 36 };
      const tBoard = { x: x3ToBoard(cupPos[other].x), y: y3ToBoard(cupPos[other].y) - 36 };
      const pose = transferPourPose(dragging, pBoard, tBoard, stoneCup);
      cupAngleDeg[dragging] = pose.angle;

      const beforeW = water[dragging];
      const beforeSpill = water.spilled;
      water = advanceTransferPour(water, pose, dt);
      const pouredNow = beforeW - water[dragging];

      if (pouredNow > 1e-4) {
        const dir = dragging === 'wide' ? 1 : -1;
        const rad = (pose.angle * PI) / 180;
        const rCup = dragging === 'wide' ? 0.23 : 0.15;
        const hCup = dragging === 'wide' ? 0.38 : 0.56;
        const lipX = cupPos[dragging].x + dir * (rCup * Math.cos(Math.abs(rad)) + hCup * Math.sin(Math.abs(rad)));
        const lipY = cupPos[dragging].y + hCup * Math.cos(Math.abs(rad)) - rCup * Math.sin(Math.abs(rad));
        const endY = pose.target ? 0.12 : 0.04;
        activeStream = { x: lipX, topY: lipY, botY: endY };
        emitTick += dt;
        if (emitTick > 0.2) {
          emitTick = 0;
          emitState(
            water.spilled > beforeSpill + 0.5
              ? '어이쿠! 그릇 입구가 어긋나 물이 바닥에 흘렀어요. 입구 바로 위로 맞춰 부어 보세요!'
              : '물이 다른 그릇으로 옮겨지며 모양과 높이가 달라지고 있어요!',
          );
        }
      }
      room.showHand({
        pose: 'grab',
        x: cupPos[dragging].x - (dragging === 'wide' ? 0.22 : -0.18),
        y: cupPos[dragging].y + 0.18,
        z: cupPos[dragging].z + 0.12,
        pitch: -0.25,
        yaw: dragging === 'wide' ? 0.35 : -0.35,
      });
    }

    // Apply cup transforms & dynamic 3D water levels
    if (wideNode) {
      wideNode.position.copy(cupPos.wide);
      wideNode.rotation.z = -(cupAngleDeg.wide * PI) / 180;
    }
    if (narrowNode) {
      narrowNode.position.copy(cupPos.narrow);
      narrowNode.rotation.z = -(cupAngleDeg.narrow * PI) / 180;
    }

    const dWideCm = transferWaterDepth(water.wide, TRANSFER_CUPS[0], stoneCup === 'wide');
    const dNarrowCm = transferWaterDepth(water.narrow, TRANSFER_CUPS[1], stoneCup === 'narrow');
    const wideH = clamp(dWideCm * 0.062, 0.0, 0.35);
    const narrowH = clamp(dNarrowCm * 0.062, 0.0, 0.52);

    wideWater.visible = wideH > 0.004;
    wideWater.scale.y = Math.max(0.001, wideH);
    wideWater.position.y = 0.018 + wideH * 0.5;

    narrowWater.visible = narrowH > 0.004;
    narrowWater.scale.y = Math.max(0.001, narrowH);
    narrowWater.position.y = 0.018 + narrowH * 0.5;

    if (activeStream) {
      streamMesh.visible = true;
      const len = Math.max(0.06, activeStream.topY - activeStream.botY);
      streamMesh.scale.y = len / 0.50;
      streamMesh.position.set(activeStream.x, activeStream.botY + len * 0.5, -0.04);
    } else {
      streamMesh.visible = false;
    }

    if (water.spilled > 1.0) {
      puddleMesh.visible = true;
      const sx = clamp((water.spillX - 200) / 220, -0.78, 0.78);
      puddleMesh.position.set(sx, 0.039, -0.02);
      const rScale = clamp(0.4 + Math.sqrt(water.spilled / 60), 0.4, 2.2);
      puddleMesh.scale.set(rScale, 1, rScale * 0.75);
    } else {
      puddleMesh.visible = false;
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    syncMeshToBody(cubeNode, cubeBody);

    paintBoard(
      `${Math.round(water.wide)}|${Math.round(water.narrow)}|${Math.round(water.spilled)}|${stoneCup}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          '고체·액체 용기 바꾸기 검사',
          [
            `넓은 그릇: ${Math.round(water.wide)} mL (높이 ${dWideCm.toFixed(1)} cm)  |  좁은 그릇: ${Math.round(water.narrow)} mL (${dNarrowCm.toFixed(1)} cm)`,
            `고체 블록 위치: ${stoneCup === 'wide' ? '넓은 그릇 안' : stoneCup === 'narrow' ? '좁은 그릇 안' : '받침 위'}${water.spilled >= 1 ? `  |  흘린 물: ${Math.round(water.spilled)} mL` : ''}`,
          ],
          '#277294',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    resetApparatus() {
      water = { wide: TOTAL_ML, narrow: 0, spilled: 0, spillX: 200 };
      stoneCup = null;
      dragging = null;
      cupPos.wide.copy(cupHome.wide);
      cupPos.narrow.copy(cupHome.narrow);
      cupAngleDeg.wide = 0;
      cupAngleDeg.narrow = 0;
      cubeBody.setTranslation(cubeHome, true);
      cubeBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      cubeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      emitState('물을 넓은 그릇(150 mL)에 다시 채우고 고체 블록을 처음 자리로 두었어요.');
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
// 4. g3-2-matter/air — 보이지 않는 자리 (Boyle 법칙 갇힌 공기·기울기 기포·종이 젖음)
// ============================================================================
export async function mountAirCup3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.28, 0, -0.78), new THREE.Vector3(1.28, 1.92, 0.85));
  const room = await createMatterWorkshop(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 2.4, 7.0),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-matter-air.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const cupNode = root.getObjectByName('InvertedCup');
  const paperNode = root.getObjectByName('PaperWad');
  const paperMats = [];
  paperNode?.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      paperMats.push(c.material);
    }
  });

  // Dynamic 3D water column inside InvertedCup (rises from bottom rim as air escapes!)
  const innerWater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.148, 0.30, 28),
    new THREE.MeshStandardMaterial({ color: '#2ea0de', roughness: 0.10, transparent: true, opacity: 0.68 }),
  );
  innerWater.visible = false;
  cupNode?.add(innerWater);

  // Pool of 14 real 3D buoyant air bubble spheres
  const bubbleGeo = new THREE.SphereGeometry(0.024, 14, 10);
  const bubbleMat = new THREE.MeshStandardMaterial({ color: '#e8fbff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.78 });
  const bubblePool = Array.from({ length: 14 }, () => {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.visible = false;
    room.scene.add(b);
    room.owned.push(b);
    return b;
  });

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(cupNode, 'cup', targets, partMap);

  const paintBoard = room.createWallBoard(0, 1.56, -1.86, 3.15, 0.72);

  // Exact inverted-cup.js state!
  // Coordinate map between inverted-cup.js (x in [20..80], y in [18..82], waterline=99 -> cy=y*2) and 3D tank:
  // Tank water surface in 3D is at y = 0.62, tank interior bottom y = 0.05, x in [-0.62..0.62]
  const boardToWorldX = (bx) => (bx - 50) * 0.024;
  const worldToBoardX = (wx) => clamp(50 + wx / 0.024, 24, 76);
  const boardToWorldY = (by) => 0.62 - (by * 2 - CUP_WATERLINE) * 0.0082;
  const worldToBoardY = (wy) => clamp(((0.62 - wy) / 0.0082 + CUP_WATERLINE) / 2, 16, 84);

  let airState = createAirCup({ pose: { x: 50, y: 20, angle: 0 } });
  let targetPose = { x: 50, y: 20, angle: 0 };
  let draggingCup = false;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.08);
  const dragHit = new THREE.Vector3();

  function emitState(hintMsg) {
    const seenUpright = airState.seen.includes('upright');
    const seenTilted = airState.seen.includes('tilted');
    options.onChange?.({
      angle: Math.round(targetPose.angle),
      airPct: Math.round(airState.airFraction * 100),
      wet: airState.wet,
      seenUpright,
      seenTilted,
      ready: seenUpright && seenTilted,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'cup') {
        options.onHint?.('거꾸로 세운 컵을 잡아 수직으로 물속에 눌러 넣거나, 기울여서 공기 방울이 빠지는 모습을 관찰해 보세요! (휠/슬라이더로 기울기 조절)');
      }
    },
    onItemDown(picked) {
      if (picked.part !== 'cup') return { mode: 'orbit', cursor: 'orbit' };
      draggingCup = true;
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingCup) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
        const raw = {
          x: worldToBoardX(dragHit.x),
          y: worldToBoardY(dragHit.y),
          angle: targetPose.angle,
        };
        targetPose = clampCupAgainstRim(airState.pose, raw);
      }
    },
    onItemWheel(deltaY) {
      if (!draggingCup) return false;
      const nextAngle = clamp(targetPose.angle + (deltaY > 0 ? 6 : -6), -48, 48);
      targetPose = clampCupAgainstRim(airState.pose, { ...targetPose, angle: nextAngle });
      emitState();
      return true;
    },
    onItemUp() {
      draggingCup = false;
      room.showHand(null);
      emitState();
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let lastSeenLen = 0;
  let lastWet = false;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    // Advance real Boyle's-law air pocket & bubble venting physics!
    const clamped = clampCupAgainstRim(airState.pose, targetPose);
    airState = advanceAirCup(airState, clamped, dt);

    const wx = boardToWorldX(airState.pose.x);
    const wy = boardToWorldY(airState.pose.y);
    const rad = -(airState.pose.angle * PI) / 180;

    if (cupNode) {
      cupNode.position.set(wx, wy, -0.08);
      cupNode.rotation.z = rad;
    }

    if (draggingCup) {
      room.showHand({ pose: 'grab', x: wx, y: wy + 0.24, z: 0.04, pitch: -0.25, yaw: 0 });
    }

    // Update dry vs wet paper visual appearance
    paperMats.forEach((m) => {
      m.color.set(airState.wet ? '#6688a0' : '#f7f5e8');
      m.roughness = airState.wet ? 0.30 : 0.85;
    });

    // Show internal water rushing into cup when air fraction drops (< 98%)
    const waterFrac = clamp(1 - airState.airFraction, 0, 1);
    innerWater.visible = airState.waterline !== null && waterFrac > 0.02;
    if (innerWater.visible) {
      innerWater.scale.y = Math.max(0.02, waterFrac);
      // Inverted cup mouth is at local y = -0.17, bottom (closed end) at y = +0.17
      innerWater.position.y = -0.165 + waterFrac * 0.15;
    }

    // Render live rising 3D bubbles escaping from the tilted rim!
    bubblePool.forEach((b, i) => {
      const src = airState.bubbles[i];
      if (!src) { b.visible = false; return; }
      b.visible = true;
      const bx = (src.x - 200) * 0.006;
      const by = 0.62 - ((src.y - 45 * src.age) - CUP_WATERLINE) * 0.0082;
      b.position.set(bx + Math.sin(src.age * 14 + i) * 0.015, clamp(by, 0.08, 0.61), -0.08 + Math.cos(src.age * 10 + i) * 0.02);
      b.scale.setScalar(0.75 + (i % 3) * 0.25);
    });

    if (airState.seen.length !== lastSeenLen || airState.wet !== lastWet) {
      lastSeenLen = airState.seen.length;
      lastWet = airState.wet;
      if (airState.wet) {
        emitState('공기가 방울로 빠져나가며 물이 컵 안으로 차올라 종이가 젖었어요! 컵을 물 밖으로 꺼내 기록을 마치세요.');
      } else if (airState.seen.includes('upright') && !airState.seen.includes('tilted')) {
        emitState('수직 실험 성공! 컵 속 공기가 자리를 차지해 종이가 마른 채 남았어요. 이번엔 물속에서 컵을 기울여 보세요!');
      } else if (airState.seen.includes('upright') && airState.seen.includes('tilted')) {
        emitState('두 실험 모두 완료! 눈에 보이지 않는 공기도 공간을 차지한다는 것을 직접 확인했어요!');
      } else {
        emitState();
      }
    }

    paintBoard(
      `${Math.round(airState.airFraction * 100)}|${airState.wet}|${Math.round(targetPose.angle)}|${airState.seen.join(',')}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `보이지 않는 공기 실험 (${airState.seen.length}/2 관찰 완료)`,
          [
            `컵 기울기: ${Math.round(targetPose.angle)}°  |  컵 속 공기: ${Math.round(airState.airFraction * 100)}%  |  종이: ${airState.wet ? '젖음' : '마름'}`,
            `수직 넣기: ${airState.seen.includes('upright') ? '완료 ✓' : '미완료'}   |   기울여 공기 빼기: ${airState.seen.includes('tilted') ? '완료 ✓' : '미완료'}`,
          ],
          airState.wet ? '#2c779c' : '#2f7a58',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    setAngle(deg) {
      targetPose = clampCupAgainstRim(airState.pose, { ...targetPose, angle: clamp(Number(deg), -48, 48) });
      emitState();
    },
    freshPaper() {
      targetPose = { x: 50, y: 20, angle: 0 };
      airState = createAirCup({ pose: targetPose, wet: false, seen: airState.seen });
      lastWet = false;
      emitState('새 마른 종이를 컵 안쪽 바닥에 붙였어요!');
    },
    resetApparatus() {
      targetPose = { x: 50, y: 20, angle: 0 };
      airState = createAirCup({ pose: targetPose });
      lastSeenLen = 0;
      lastWet = false;
      emitState('컵을 물 밖으로 꺼내고 새 마른 종이로 초기화했어요.');
    },
    resetCamera() { room.cameraRig.reset(); },
    dispose() {
      cancelAnimationFrame(raf);
      unbind();
      room.dispose([root]);
    },
  };
}

// ============================================================================
// 5. g3-2-matter/design — 관찰 상자를 완성해 (모듈 조립 + 3D 경사 미끄럼 마찰 시험)
// ============================================================================
export async function mountDesignBox3D(canvas, options = {}) {
  await initializePhysics();
  const envelope = new THREE.Box3(new THREE.Vector3(-1.35, 0, -0.78), new THREE.Vector3(1.35, 1.82, 0.90));
  const room = await createMatterWorkshop(canvas, envelope, {
    direction: new THREE.Vector3(0.0, 3.2, 7.0),
    fov: 34,
    padding: 1.08,
  });

  const gltf = await loader.loadAsync('/models/g3-matter-design.glb');
  const root = gltf.scene;
  room.scene.add(root);

  const rampPivot = root.getObjectByName('RampPivot');
  const boxNode = root.getObjectByName('SpecimenBox');

  const mountedWin = {
    Plastic: root.getObjectByName('MountedWindow_Plastic'),
    Wood: root.getObjectByName('MountedWindow_Wood'),
    Rubber: root.getObjectByName('MountedWindow_Rubber'),
  };
  const mountedFoot = {
    Rubber: root.getObjectByName('MountedFoot_Rubber'),
    Wood: root.getObjectByName('MountedFoot_Wood'),
    Glass: root.getObjectByName('MountedFoot_Glass'),
  };

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.3, 1.3);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.88, 0.035, 0.31).setTranslation(0, 0.035, -0.16));

  const partBodies = {};
  const partNodes = {};
  const partHomes = {};
  const WIN_KEYS = ['Plastic', 'Wood', 'Rubber'];
  const FOOT_KEYS = ['Rubber', 'Wood', 'Glass'];

  WIN_KEYS.forEach((k, i) => {
    const n = root.getObjectByName(`PartWindow_${k}`);
    const id = `win:${k}`;
    partNodes[id] = n;
    room.preparePart(n, id, targets, partMap);
    const home = new THREE.Vector3(-0.78 + i * 0.34, 0.025, 0.46);
    partHomes[id] = home;
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...home.toArray()).setLinearDamping(3.0).setAngularDamping(4.2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.13, 0.014, 0.09).setFriction(0.65), rb);
    partBodies[id] = rb;
  });

  FOOT_KEYS.forEach((k, i) => {
    const n = root.getObjectByName(`PartFoot_${k}`);
    const id = `foot:${k}`;
    partNodes[id] = n;
    room.preparePart(n, id, targets, partMap);
    const home = new THREE.Vector3(0.26 + i * 0.30, 0.025, 0.46);
    partHomes[id] = home;
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...home.toArray()).setLinearDamping(3.0).setAngularDamping(4.2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.11, 0.016, 0.08).setFriction(0.65), rb);
    partBodies[id] = rb;
  });

  room.createPlaque('창문 재료 (투명도)', '#277294', -0.44, 0.09, 0.72, 0.86, 0.13, -0.25);
  room.createPlaque('바닥 받침 (미끄럼)', '#6c4f3d', 0.56, 0.09, 0.72, 0.86, 0.13, -0.25);

  const paintBoard = room.createWallBoard(0, 1.48, -1.86, 3.15, 0.72);

  const init = options.initialValue || {};
  let windowId = init.windowId || null;
  let footId = init.footId || null;
  let rampDeg = clamp(Number(init.rampDeg ?? 0), 0, 35);
  let testedSlide = Boolean(init.testedSlide);
  // Real 1D sliding physics along tilted ramp deck (s=0 at left start, s=0.92 at red bumper)
  let boxS = 0.0;
  let boxV = 0.0;
  let draggingId = null;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.34);
  const dragTarget = new THREE.Vector3();

  function emitState(hintMsg) {
    const ev = evaluateDesignBox({ windowId, footId, rampDeg });
    if (rampDeg >= 25 && footId) testedSlide = true;
    const ready = ev.ideal && testedSlide && !ev.slidesAtRamp;
    options.onChange?.({
      windowId,
      footId,
      rampDeg,
      transparent: ev.transparent,
      slidesAtRamp: ev.slidesAtRamp,
      criticalDeg: ev.criticalDeg,
      slidCm: Math.round(boxS * 100),
      testedSlide,
      ready,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part?.startsWith('win:')) {
        const w = DESIGN_WINDOWS.find((x) => x.id === part.slice(4));
        options.onHint?.(`${w.label}을(를) 들어 관찰 상자 앞쪽에 붙여 안쪽 표본이 보이는지 확인해 보세요!`);
      } else if (part?.startsWith('foot:')) {
        const f = DESIGN_FEET.find((x) => x.id === part.slice(5));
        options.onHint?.(`${f.label}을(를) 들어 관찰 상자 바닥에 붙인 뒤 경사판을 기울여 미끄럼을 시험해 보세요!`);
      }
    },
    onItemDown(picked) {
      if (!partBodies[picked.part]) return { mode: 'orbit', cursor: 'orbit' };
      draggingId = picked.part;
      partBodies[draggingId].wakeUp();
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingId) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
        dragTarget.x = clamp(dragTarget.x, -1.25, 1.25);
        dragTarget.z = clamp(dragTarget.z, -0.45, 0.85);
        dragTarget.y = 0.34;
      }
    },
    onItemUp() {
      if (draggingId) {
        const bp = partBodies[draggingId].translation();
        const boxPos = boxNode.position;
        if (Math.hypot(bp.x - boxPos.x, bp.z - boxPos.z) < 0.45) {
          if (draggingId.startsWith('win:')) {
            windowId = draggingId.slice(4);
            const w = DESIGN_WINDOWS.find((x) => x.id === windowId);
            emitState(`창문에 '${w.label}'을(를) 장착했어요! ${w.visibilityText}`);
          } else if (draggingId.startsWith('foot:')) {
            footId = draggingId.slice(5);
            boxS = 0;
            boxV = 0;
            const f = DESIGN_FEET.find((x) => x.id === footId);
            emitState(`바닥에 '${f.label}'을(를) 장착했어요! 이제 경사판을 30°까지 기울여 미끄러지는지 시험해 보세요.`);
          }
          // Return loose part tile neatly to tray after installing
          partBodies[draggingId].setTranslation(partHomes[draggingId], true);
          partBodies[draggingId].setLinvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
      draggingId = null;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (draggingId && partBodies[draggingId]) {
      const b = partBodies[draggingId];
      pullBodyToward(b, dragTarget, 18, 6.0);
      dampBodyUpright(b, 0);
      const bp = b.translation();
      room.showHand({ pose: 'grab', x: bp.x + 0.04, y: bp.y + 0.08, z: bp.z + 0.12, pitch: -0.32, yaw: 0.12 });
    }

    // Show/hide mounted parts on SpecimenBox
    WIN_KEYS.forEach((k) => { if (mountedWin[k]) mountedWin[k].visible = windowId === k; });
    FOOT_KEYS.forEach((k) => { if (mountedFoot[k]) mountedFoot[k].visible = footId === k; });

    // Real Newton incline friction physics on tilted RampPivot!
    const ev = evaluateDesignBox({ windowId, footId, rampDeg });
    const theta = (rampDeg * PI) / 180;
    if (rampPivot) rampPivot.rotation.z = -theta; // Pivot at right (+0.80): negative Z rotation lifts left end UP so box slides +X toward bumper!

    const gSin = 9.81 * Math.sin(theta);
    const fStaticMax = ev.mu * 9.81 * Math.cos(theta);
    if (boxV > 0.001 || gSin > fStaticMax) {
      const a = gSin - 0.85 * fStaticMax;
      boxV = Math.max(0, boxV + a * dt);
      boxS = clamp(boxS + boxV * dt, 0, 0.94);
      if (boxS >= 0.94) boxV = 0;
    } else if (rampDeg < 2) {
      boxS = Math.max(0, boxS - dt * 1.6);
      boxV = 0;
    }

    // Place SpecimenBox cleanly flush on the tilted RampDeck
    if (boxNode) {
      const pivotX = 0.80, pivotY = 0.055;
      const distFromPivot = 1.18 - boxS; // starts 1.18m left of pivot, slides to 0.24m left of pivot
      const deckH = 0.205;
      const bx = pivotX - distFromPivot * Math.cos(theta) + deckH * Math.sin(theta);
      const by = pivotY + distFromPivot * Math.sin(theta) + deckH * Math.cos(theta);
      boxNode.position.set(bx, by, -0.16);
      boxNode.rotation.z = -theta;
    }

    accum += dt;
    while (accum >= STEP) {
      world.step();
      accum -= STEP;
    }
    Object.keys(partBodies).forEach((id) => syncMeshToBody(partNodes[id], partBodies[id]));

    paintBoard(
      `${windowId}|${footId}|${rampDeg}|${Math.round(boxS * 100)}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `표본 관찰 상자 설계 · 경사각 ${rampDeg}°`,
          [
            `창문: ${ev.window ? ev.window.label : '비어 있음'}  |  받침: ${ev.foot ? ev.foot.label : '없음'}`,
            boxS > 0.05 ? `경사 시험: 미끄러져 내려왔어요! (${Math.round(boxS * 100)} cm)` : ev.ideal && rampDeg >= 25 ? '성공! 안이 선명하게 보이고 30° 경사에서도 버텨요!' : '부품을 상자에 끌어다 붙이고 경사각을 올려 시험해 보세요.',
          ],
          ev.ideal && !ev.slidesAtRamp && rampDeg >= 25 ? '#2f7a52' : '#277294',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    setRampDeg(deg) {
      rampDeg = clamp(Number(deg), 0, 35);
      if (rampDeg === 0) { boxS = 0; boxV = 0; }
      const ev = evaluateDesignBox({ windowId, footId, rampDeg });
      emitState(
        rampDeg >= 25 && ev.slidesAtRamp
          ? `${ev.foot ? ev.foot.label : '바닥'}이(가) 매끄러워 경사 ${rampDeg}°에서 미끄러졌어요! 더 덜 미끄러운 받침으로 바꿔 보세요.`
          : rampDeg >= 25 && !ev.slidesAtRamp
            ? `고무 받침 덕분에 경사 ${rampDeg}°에서도 상자가 미끄러지지 않고 단단히 버텨요!`
            : undefined,
      );
    },
    installPart(kind, id) {
      if (kind === 'win') windowId = id;
      else { footId = id; boxS = 0; boxV = 0; }
      emitState();
    },
    resetApparatus() {
      windowId = null;
      footId = null;
      rampDeg = 0;
      boxS = 0;
      boxV = 0;
      testedSlide = false;
      Object.keys(partBodies).forEach((id) => {
        partBodies[id].setTranslation(partHomes[id], true);
        partBodies[id].setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        partBodies[id].setLinvel({ x: 0, y: 0, z: 0 }, true);
      });
      emitState('관찰 상자와 재료를 처음 상태로 되돌렸어요.');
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
