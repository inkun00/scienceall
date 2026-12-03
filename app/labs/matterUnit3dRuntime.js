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
  compute3DPourTrajectory,
  createAirCup,
  cupProfile,
  evaluateDesignBox,
  evaluateSpecimenMaterial,
  magneticAttractionForce,
  retainedWater,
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
function playMaterialTapSound(freqHz, materialIndex, clamped = false) {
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
    const baseDecay = [0.18, 0.58, 0.09, 0.72][materialIndex] ?? 0.25;
    const decay = clamped ? baseDecay * 1.45 : baseDecay;
    const peakGain = clamped ? 0.28 : 0.20;
    osc.type = materialIndex === 2 ? 'sine' : materialIndex === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseF, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + decay);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + decay + 0.03);
    // Add metallic / glass harmonic overtone for brighter resonance
    if (materialIndex === 1 || materialIndex === 3) {
      const over = sharedAudioCtx.createOscillator();
      const og = sharedAudioCtx.createGain();
      over.type = 'sine';
      over.frequency.setValueAtTime(baseF * (materialIndex === 3 ? 2.756 : 2.12), now);
      og.gain.setValueAtTime(0.001, now);
      og.gain.linearRampToValueAtTime(peakGain * 0.42, now + 0.005);
      og.gain.exponentialRampToValueAtTime(0.0005, now + decay * 0.65);
      over.connect(og);
      og.connect(sharedAudioCtx.destination);
      over.start(now);
      over.stop(now + decay * 0.7);
    }
  } catch {
    // Ignore audio errors in headless/restricted contexts
  }
}

function playMagnetSnapSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.20, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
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
  canvas.style.touchAction = 'none';
  canvas.style.userSelect = 'none';
  canvas.style.webkitUserSelect = 'none';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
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

  function addGrabHitbox(parent, w, h, d, partName, targets) {
    if (!parent) return;
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    hit.userData.part = partName;
    parent.add(hit);
    targets.push(hit);
  }

  return { renderer, scene, camera, cameraRig, createWallBoard, createPlaque, preparePart, addGrabHitbox, setHighlights, showHand, dispose, ownedTex, owned };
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
    e.preventDefault();
    try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
    const picked = pickAt(e);
    activeId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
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
    // Ensure Iron reads clearly as bright metallic silver and Rubber as matte dark charcoal under direct lights
    if (key === 'Iron' || key === 'Rubber') {
      node.traverse((c) => {
        if (c.isMesh && c.material && !c.userData?.isHitbox) {
          if (key === 'Iron') {
            c.material.color.setHex(0xc8d2dc);
            c.material.metalness = 0.42;
            c.material.roughness = 0.26;
          } else {
            c.material.color.setHex(0x1f2228);
            c.material.metalness = 0.02;
            c.material.roughness = 0.92;
          }
          c.material.needsUpdate = true;
        }
      });
    }
    room.addGrabHitbox(node, 0.38, 0.11, 0.16, `strip:${key}`, targets);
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
  const clampViseNode = root.getObjectByName('ClampVise');
  const clampJawUpper = root.getObjectByName('ClampJawUpper');
  const clampScrew = root.getObjectByName('ClampScrew');
  const clampKnob = root.getObjectByName('ClampKnob');
  const clampJawBaseY = clampJawUpper ? clampJawUpper.position.y : 0.265;
  const clampScrewBaseY = clampScrew ? clampScrew.position.y : 0.32;
  const clampKnobBaseY = clampKnob ? clampKnob.position.y : 0.385;

  if (clampViseNode) {
    room.preparePart(clampViseNode, 'clamp', targets, partMap);
  }
  room.preparePart(magNode, 'magnet', targets, partMap);
  room.preparePart(hamNode, 'hammer', targets, partMap);
  room.addGrabHitbox(magNode, 0.38, 0.12, 0.15, 'magnet', targets);
  room.addGrabHitbox(hamNode, 0.42, 0.12, 0.20, 'hammer', targets);

  // Glowing snap guide inside ClampVise (left end gripped in jaws [-0.81..-0.59], right end cantilevered to -0.40)
  const CLAMP_SLOT = new THREE.Vector3(-0.57, 0.228, -0.16);
  const CLAMP_TARGET_XZ = new THREE.Vector2(-0.64, -0.16);
  const clampGuideMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.0,
    wireframe: false,
    depthWrite: false,
  });
  const clampGuideMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.042, 0.108), clampGuideMat);
  clampGuideMesh.position.copy(CLAMP_SLOT);
  const clampGuideEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.352, 0.044, 0.110)),
    new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0 }),
  );
  clampGuideMesh.add(clampGuideEdge);
  clampGuideMesh.visible = false;
  room.scene.add(clampGuideMesh);
  room.owned.push(clampGuideMesh);

  // 3D expanding acoustic wave rings spawned on hammer impact
  const SOUND_WAVE_COLORS = [0xd97706, 0x06b6d4, 0x64748b, 0xf59e0b];
  const soundWavePool = [0, 1, 2].map(() => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 12, 36), mat);
    mesh.rotation.x = PI / 2;
    mesh.visible = false;
    room.scene.add(mesh);
    room.owned.push(mesh);
    return { mesh, mat, t: 0, dur: 0.65, active: false, baseY: 0.25 };
  });

  // Subtle magnetic snap glow ring
  const magGlowMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const magGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.009, 10, 32), magGlowMat);
  magGlowRing.rotation.x = PI / 2;
  magGlowRing.visible = false;
  room.scene.add(magGlowRing);
  room.owned.push(magGlowRing);

  function spawnSoundWaves(x, y, z, matIdx, clamped) {
    const col = SOUND_WAVE_COLORS[matIdx] ?? 0x38bdf8;
    soundWavePool.forEach((w, i) => {
      w.active = true;
      w.t = -i * 0.075;
      w.dur = clamped ? 0.62 : 0.45;
      w.baseY = y + 0.015;
      w.mat.color.setHex(col);
      w.mesh.position.set(x, w.baseY, z);
      w.mesh.scale.setScalar(0.4);
      w.mesh.visible = false;
    });
  }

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
  let clampedKey = null;
  let clampTight = 0; // 0 = open, 1 = clamped down
  let ironClung = false;
  let magnetDetachCooldown = 0;
  let magGlowTimer = 0;
  let draggingPart = null;
  let hammerCooldown = 0;
  let hammerHoverKey = null;
  let hammerHoverTime = 0;
  let ringTimers = { Wood: 0, Glass: 0, Rubber: 0, Iron: 0 };
  const CLING_GAP = 0.0425; // halfH(mag=0.0225) + halfH(iron=0.018) + 0.002 clearance
  const HAMMER_GRIP_X = 0.15;
  const hammerSwing = {
    active: false,
    t: 0,
    duration: 0.44,
    hitFired: false,
    targetKey: null,
    autoAim: false,
    strikePos: new THREE.Vector3(),
    baseY: 0.34,
  };
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.32);
  const dragTarget = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  const dragHitTmp = new THREE.Vector3();

  function ensureEv(k) {
    if (!evidence[k]) evidence[k] = {};
    return evidence[k];
  }

  function emitState(hintMsg) {
    const doneCount = SPEC_KEYS.filter((k) => classified[k] === k).length;
    options.onChange?.({
      selectedSpec,
      clampedKey,
      ironClung,
      evidence: JSON.parse(JSON.stringify(evidence)),
      classified: { ...classified },
      doneCount,
      ready: doneCount === 4,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  function getStrikePoint(key) {
    const sp = specBodies[key].translation();
    const isClamped = key === clampedKey;
    return {
      x: isClamped ? CLAMP_SLOT.x + 0.10 : sp.x,
      topY: (isClamped ? CLAMP_SLOT.y : sp.y) + 0.018,
      z: isClamped ? CLAMP_SLOT.z : sp.z,
      isClamped,
    };
  }

  function startHammerSwing(targetKey, autoAim = false) {
    if (!SPEC_KEYS.includes(targetKey)) return;
    const pt = getStrikePoint(targetKey);
    hammerSwing.active = true;
    hammerSwing.t = 0;
    hammerSwing.hitFired = false;
    hammerSwing.targetKey = targetKey;
    hammerSwing.autoAim = autoAim;
    hammerSwing.strikePos.set(pt.x, pt.topY, pt.z);
    if (autoAim) {
      const aimX = pt.x + 0.11;
      const aimY = pt.topY + 0.17;
      const aimZ = pt.z;
      hamBody.wakeUp();
      hamBody.setTranslation({ x: aimX, y: aimY, z: aimZ }, true);
      hamBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      hamBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      hamBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      hammerSwing.baseY = aimY;
    } else {
      hammerSwing.baseY = hamBody.translation().y;
    }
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
      if (part === 'magnet') options.onHint?.('막대자석을 들어 시편 가까이에 대어 보세요. 철 시편만 부드럽게 끌려와 착 달라붙어요!');
      else if (part === 'hammer') options.onHint?.('망치를 들어 고정·소리 시험대나 시편 위로 가져가면 아래로 내리쳐 소리를 확인할 수 있어요.');
      else if (part === 'clamp') {
        options.onHint?.(
          clampedKey
            ? `고정·소리 시험대에 표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(clampedKey)]}이(가) 고정되어 있어요. 망치로 내리쳐 소리를 듣거나 시편을 잡아 빼낼 수 있어요.`
            : '시편을 끌어다 고정·소리 시험대에 놓으면 나사가 조여지며 단단히 고정돼요!',
        );
      } else if (part?.startsWith('strip:')) {
        const k = part.slice(6);
        const idx = SPEC_KEYS.indexOf(k);
        options.onHint?.(`표본 ${['A', 'B', 'C', 'D'][idx]}을(를) 들어 전자저울·고정 시험대에 올리거나 자석·망치로 조사해 보세요.`);
      }
    },
    onItemDown(picked, raycaster) {
      if (picked.part === 'clamp') {
        if (clampedKey) {
          const prev = clampedKey;
          clampedKey = null;
          const b = specBodies[prev];
          b.wakeUp();
          b.setTranslation({ x: CLAMP_SLOT.x + 0.16, y: 0.16, z: 0.12 }, true);
          b.setLinvel({ x: 0, y: 0, z: 0 }, true);
          emitState(`고정·소리 시험대 나사를 풀어 표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(prev)]}을(를) 꺼냈어요.`);
          return { mode: 'orbit', cursor: 'orbit' };
        }
        options.onHint?.('시편(A~D) 중 하나를 끌어다 고정·소리 시험대 턱 사이에 놓아 보세요!');
        return { mode: 'orbit', cursor: 'orbit' };
      }
      const b = getBodyForPart(picked.part);
      if (!b) return { mode: 'orbit', cursor: 'orbit' };
      draggingPart = picked.part;
      if (picked.part === 'hammer') {
        hammerSwing.active = false;
        hammerSwing.autoAim = false;
      }
      if (picked.part.startsWith('strip:')) {
        const key = picked.part.slice(6);
        selectedSpec = key;
        if (clampedKey === key) {
          clampedKey = null;
          emitState(`표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(key)]}을(를) 고정·소리 시험대에서 빼냈어요.`);
        }
        if (key === 'Iron' && ironClung) {
          ironClung = false;
          magnetDetachCooldown = 0.6;
          emitState('표본 D(철)를 막대자석에서 떼어냈어요.');
        }
      }
      b.wakeUp();
      const liftY = picked.part === 'hammer' ? 0.36 : picked.part === 'magnet' && ironClung ? 0.34 : 0.28;
      dragPlane.constant = -liftY;
      const bp = b.translation();
      dragTarget.set(bp.x, liftY, bp.z);
      if (raycaster?.ray?.intersectPlane(dragPlane, dragHitTmp)) {
        dragOffset.set(bp.x - dragHitTmp.x, 0, bp.z - dragHitTmp.z);
      } else {
        dragOffset.set(0, 0, 0);
      }
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingPart) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragHitTmp)) {
        dragTarget.x = clamp(dragHitTmp.x + dragOffset.x, -1.35, 1.35);
        dragTarget.z = clamp(dragHitTmp.z + dragOffset.z, -0.58, 0.85);
        if (draggingPart === 'hammer') {
          dragTarget.y = 0.36;
        } else if (draggingPart === 'magnet') {
          dragTarget.y = ironClung ? 0.34 : 0.26;
        } else {
          // Lift slightly higher over ClampVise so specimens slide smoothly between the jaws
          const overClamp = dragTarget.x < -0.22 && dragTarget.z < 0.20;
          dragTarget.y = overClamp ? 0.29 : 0.28;
        }
      }
    },
    onItemUp() {
      const released = draggingPart;
      draggingPart = null;
      room.showHand(null);

      // Snap specimen cleanly into ClampVise when released near it
      if (released?.startsWith('strip:')) {
        const key = released.slice(6);
        const sb = specBodies[key];
        const p = sb.translation();
        const distClamp = Math.hypot(p.x - CLAMP_TARGET_XZ.x, p.z - CLAMP_TARGET_XZ.y);
        if (distClamp < 0.44) {
          if (clampedKey && clampedKey !== key) {
            const prev = clampedKey;
            const pb = specBodies[prev];
            pb.setTranslation(specHomes[prev], true);
            pb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
            pb.setLinvel({ x: 0, y: 0, z: 0 }, true);
            pb.setAngvel({ x: 0, y: 0, z: 0 }, true);
          }
          if (key === 'Iron') ironClung = false;
          clampedKey = key;
          selectedSpec = key;
          sb.setTranslation(CLAMP_SLOT, true);
          sb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
          sb.setLinvel({ x: 0, y: 0, z: 0 }, true);
          sb.setAngvel({ x: 0, y: 0, z: 0 }, true);
          const idx = SPEC_KEYS.indexOf(key);
          emitState(`표본 ${['A', 'B', 'C', 'D'][idx]}을(를) 고정·소리 시험대에 단단히 고정했어요! 망치로 끝부분을 내리쳐 소리를 확인해 보세요.`);
          return;
        }
      }
      // If TapHammer is released over a specimen, execute a crisp downward strike!
      if (released === 'hammer' && !hammerSwing.active) {
        const hpUp = hamBody.translation();
        const checkOrder = clampedKey ? [clampedKey, ...SPEC_KEYS.filter((k) => k !== clampedKey)] : SPEC_KEYS;
        for (const key of checkOrder) {
          const pt = getStrikePoint(key);
          const d = Math.min(Math.hypot((hpUp.x - 0.11) - pt.x, hpUp.z - pt.z), Math.hypot(hpUp.x - pt.x, hpUp.z - pt.z));
          if (d < (pt.isClamped ? 0.50 : 0.28)) {
            startHammerSwing(key, true);
            break;
          }
        }
      }
      emitState();
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let lastScaleGrams = 0;

  function applyStepForces() {
    SPEC_KEYS.forEach((k) => {
      specBodies[k].resetForces(true);
      specBodies[k].resetTorques(true);
    });
    magBody.resetForces(true);
    magBody.resetTorques(true);
    hamBody.resetForces(true);
    hamBody.resetTorques(true);

    // Keep clamped specimen rigidly held in ClampVise jaws
    if (clampedKey && draggingPart !== `strip:${clampedKey}`) {
      const cb = specBodies[clampedKey];
      cb.setTranslation(CLAMP_SLOT, true);
      cb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      cb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      cb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    // Drag active dynamic body with smooth spring force
    if (draggingPart) {
      const b = getBodyForPart(draggingPart);
      if (b) {
        pullBodyToward(b, dragTarget, 18, 6.2);
        dampBodyUpright(b, 0);
      }
    } else if (hammerSwing.active && hammerSwing.autoAim) {
      // Hold hammer suspended cleanly at auto-aim strike height during swing
      const aimX = hammerSwing.strikePos.x + 0.11;
      const aimY = hammerSwing.baseY;
      const aimZ = hammerSwing.strikePos.z;
      hamBody.setTranslation({ x: aimX, y: aimY, z: aimZ }, true);
      hamBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      hamBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      hamBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    // Real 1/r^2 mass-scaled magnetic physics & clean cling between BarMagnet and Strip_Iron
    const mp = magBody.translation();
    const ironBody = specBodies.Iron;
    const ip = ironBody.translation();

    if (ironClung) {
      if (draggingPart === 'strip:Iron' || clampedKey === 'Iron') {
        ironClung = false;
      } else if (draggingPart === 'magnet') {
        // Carry Strip_Iron cleanly flush underneath BarMagnet (zero jitter, zero interpenetration)
        const clampedMagY = Math.max(0.0625, mp.y);
        if (mp.y < 0.0625) {
          magBody.setTranslation({ x: mp.x, y: clampedMagY, z: mp.z }, true);
        }
        ironBody.setTranslation({ x: mp.x, y: clampedMagY - CLING_GAP, z: mp.z }, true);
        ironBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        ironBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
        ironBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      } else {
        // Magnet released while Iron is clung: Iron rests under gravity, Magnet rides flush on top
        dampBodyUpright(ironBody, 0);
        const lv = ironBody.linvel();
        ironBody.setLinvel({ x: lv.x * 0.9, y: lv.y, z: lv.z * 0.9 }, true);
        magBody.setTranslation({ x: ip.x, y: ip.y + CLING_GAP, z: ip.z }, true);
        magBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        magBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
        magBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    } else if (clampedKey !== 'Iron' && draggingPart !== 'strip:Iron' && magnetDetachCooldown <= 0) {
      const dx = mp.x - ip.x;
      const dy = mp.y - ip.y;
      const dz = mp.z - ip.z;
      const dist = Math.hypot(dx, dy, dz);
      const distXZ = Math.hypot(dx, dz);
      const pullRadius = draggingPart === 'magnet' ? 0.36 : 0.26;
      if (dist < 0.145 || (distXZ < 0.12 && Math.abs(dy) < 0.14)) {
        // Clean magnetic contact snap!
        ironClung = true;
        magGlowTimer = 0.52;
        playMagnetSnapSound();
        const ev = ensureEv('Iron');
        ev.magnet = true;
        selectedSpec = 'Iron';
        emitState('표본 D(철)가 막대자석에 착 달라붙었어요! 자석을 들어 올려 확인해 보세요. (철 시편을 잡으면 떼어낼 수 있어요)');
      } else if (dist < pullRadius) {
        // Mass-scaled smooth 1/r^2 attraction so Iron glides & lifts smoothly without exploding
        const f = magneticAttractionForce(dist, true);
        const acc = clamp(f * 5.2, 0, 22.0);
        const mass = ironBody.mass();
        const nx = dx / Math.max(0.04, dist);
        const ny = dy / Math.max(0.04, dist);
        const nz = dz / Math.max(0.04, dist);
        ironBody.wakeUp();
        ironBody.addForce({ x: nx * acc * mass, y: ny * acc * mass, z: nz * acc * mass }, true);
        dampBodyUpright(ironBody, 0);
        // Clamp approach speed for smooth magnetic slide/lift
        const v = ironBody.linvel();
        const spd = Math.hypot(v.x, v.y, v.z);
        if (spd > 1.8) {
          const s = 1.8 / spd;
          ironBody.setLinvel({ x: v.x * s, y: v.y * s, z: v.z * s }, true);
        }
      }
    }
  }

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    hammerCooldown = Math.max(0, hammerCooldown - dt);
    magnetDetachCooldown = Math.max(0, magnetDetachCooldown - dt);

    // Step Rapier physics with fresh per-substep forces
    accum += dt;
    while (accum >= STEP) {
      applyStepForces();
      world.step();
      accum -= STEP;
    }

    // Record magnet evidence for non-magnetic specimens (and clamped Iron)
    const mp = magBody.translation();
    SPEC_KEYS.forEach((key, idx) => {
      const sp = specBodies[key].translation();
      const dist = Math.hypot(mp.x - sp.x, mp.y - sp.y, mp.z - sp.z);
      const isIron = key === 'Iron';
      if (dist < 0.28 && (draggingPart === 'magnet' || draggingPart === `strip:${key}`)) {
        const ev = ensureEv(key);
        if (ev.magnet == null) {
          ev.magnet = isIron;
          selectedSpec = key;
          emitState(
            isIron
              ? (clampedKey === 'Iron'
                  ? `고정된 표본 ${['A', 'B', 'C', 'D'][idx]}이(가) 자석에 강하게 끌려요! 시험대에서 꺼내면 자석에 착 붙어요.`
                  : `표본 ${['A', 'B', 'C', 'D'][idx]}이(가) 자석에 강하게 끌려 붙었어요! (철의 성질)`)
              : `표본 ${['A', 'B', 'C', 'D'][idx]}은(는) 자석에 붙지 않았어요.`,
          );
        }
        if (isIron && clampedKey === 'Iron' && dist < 0.24 && ringTimers.Iron <= 0.05) {
          ringTimers.Iron = 0.25;
        }
      }
    });

    // Trigger real downward hammer swing when slowed/aimed over a specimen (never misfires in fast transit!)
    const hp = hamBody.translation();
    const hv = hamBody.linvel();
    const hamSpeedXZ = Math.hypot(hv.x, hv.z);
    if (draggingPart === 'hammer' && !hammerSwing.active) {
      const checkOrder = clampedKey
        ? [clampedKey, ...SPEC_KEYS.filter((k) => k !== clampedKey)]
        : SPEC_KEYS;
      let nearestKey = null;
      let nearestDist = Infinity;
      for (const key of checkOrder) {
        const pt = getStrikePoint(key);
        const headDistXZ = Math.hypot((hp.x - 0.11) - pt.x, hp.z - pt.z);
        const centerDistXZ = Math.hypot(hp.x - pt.x, hp.z - pt.z);
        const d = Math.min(headDistXZ, centerDistXZ);
        const radius = pt.isClamped ? 0.48 : 0.24;
        if (d < radius && Math.abs(hp.y - pt.topY) < 0.48 && d < nearestDist) {
          nearestDist = d;
          nearestKey = key;
        }
      }
      if (nearestKey && hamSpeedXZ < 0.95) {
        if (nearestKey === hammerHoverKey) hammerHoverTime += dt;
        else { hammerHoverKey = nearestKey; hammerHoverTime = dt; }
        const dwellReq = nearestKey === clampedKey ? 0.06 : 0.16;
        if (hammerHoverTime >= dwellReq && (hammerCooldown <= 0 || (nearestKey === clampedKey && hammerCooldown < 0.45))) {
          hammerHoverTime = 0;
          startHammerSwing(nearestKey, false);
        }
      } else {
        hammerHoverKey = null;
        hammerHoverTime = 0;
      }
    } else if (draggingPart !== 'hammer') {
      hammerHoverKey = null;
      hammerHoverTime = 0;
    }

    // Advance downward hammer strike animation + fire impact sound & 3D sound waves at exact contact!
    let hammerAngle = 0;
    let hammerDropY = 0;
    if (hammerSwing.active) {
      hammerSwing.t += dt;
      const u = clamp(hammerSwing.t / hammerSwing.duration, 0, 1);
      // Keep strike point live in case specimen shifted
      const livePt = getStrikePoint(hammerSwing.targetKey);
      hammerSwing.strikePos.set(livePt.x, livePt.topY, livePt.z);
      if (u < 0.34) {
        // Phase 1: Wind-up backswing (-0.34 -> -0.92 rad)
        const p = u / 0.34;
        const e = 1 - (1 - p) * (1 - p);
        hammerAngle = -0.34 + (-0.92 - (-0.34)) * e;
        hammerDropY = 0.03 * e;
      } else if (u < 0.52) {
        // Phase 2: Fast accelerating downward strike (-0.92 -> +0.38 rad)
        const p = (u - 0.34) / 0.18;
        const e = p * p;
        hammerAngle = -0.92 + (0.38 - (-0.92)) * e;
        const impactBaseY = livePt.topY + 0.034 + 0.26 * Math.sin(0.38);
        hammerDropY = 0.03 * (1 - e) + (impactBaseY - hp.y) * e;
      } else {
        // Impact fires once at exact head-to-specimen contact!
        if (!hammerSwing.hitFired) {
          hammerSwing.hitFired = true;
          const tKey = hammerSwing.targetKey;
          const idx = SPEC_KEYS.indexOf(tKey);
          const info = evaluateSpecimenMaterial(idx);
          const isClamped = tKey === clampedKey;
          playMaterialTapSound(info.frequencyHz, idx, isClamped);
          spawnSoundWaves(livePt.x, livePt.topY, livePt.z, idx, isClamped);
          ringTimers[tKey] = isClamped ? 0.95 : 0.55;
          const ev = ensureEv(tKey);
          ev.sound = true;
          selectedSpec = tKey;
          if (!isClamped) {
            const sb = specBodies[tKey];
            sb.wakeUp();
            sb.applyImpulse({ x: 0, y: -Math.max(0.008, sb.mass() * 0.75), z: 0 }, true);
          }
          const soundDesc = ['탁하고 울림이 짧은 나무 소리', '맑고 높게 울리는 유리 소리', '둔하고 금방 멈추는 고무 소리', '날카롭고 길게 울리는 금속 소리'][idx];
          emitState(
            isClamped
              ? `고정·소리 시험대에 고정된 표본 ${['A', 'B', 'C', 'D'][idx]}을(를) 망치로 내리쳤어요! (${soundDesc})`
              : `표본 ${['A', 'B', 'C', 'D'][idx]}을(를) 망치로 내리쳤어요! (${soundDesc})`,
          );
        }
        // Phase 3: Elastic recoil (+0.38 -> -0.34 rad)
        const p = (u - 0.52) / 0.48;
        const e = 1 - Math.pow(1 - p, 2.2);
        hammerAngle = 0.38 + (-0.34 - 0.38) * e;
        const impactBaseY = livePt.topY + 0.034 + 0.26 * Math.sin(0.38);
        hammerDropY = (impactBaseY - hp.y) * Math.max(0, 1 - p * 1.45);
      }

      if (u >= 1) {
        const wasAuto = hammerSwing.autoAim;
        hammerSwing.active = false;
        hammerSwing.autoAim = false;
        hammerCooldown = 0.75;
        if (wasAuto && !draggingPart) {
          room.showHand(null);
          hamBody.setTranslation(hamHome, true);
          hamBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
          hamBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          hamBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
    } else if (draggingPart === 'hammer') {
      // Cocked ready-to-strike pose while carrying hammer
      hammerAngle = -0.34;
    }

    // Animate ClampVise upper jaw, brass screw, and rotating knob smoothly
    const targetTight = clampedKey ? 1 : 0;
    clampTight += (targetTight - clampTight) * Math.min(1, dt * 10);
    const jawLift = (1 - clampTight) * 0.024;
    if (clampJawUpper) clampJawUpper.position.y = clampJawBaseY + jawLift;
    if (clampScrew) {
      clampScrew.position.y = clampScrewBaseY + jawLift;
      clampScrew.rotation.y = clampTight * PI * 4;
    }
    if (clampKnob) {
      clampKnob.position.y = clampKnobBaseY + jawLift;
      clampKnob.rotation.y = clampTight * PI * 4;
    }

    // Show glowing ClampVise snap guide whenever dragging a specimen
    if (draggingPart?.startsWith('strip:')) {
      const dp = getBodyForPart(draggingPart).translation();
      const near = Math.hypot(dp.x - CLAMP_TARGET_XZ.x, dp.z - CLAMP_TARGET_XZ.y) < 0.44;
      clampGuideMesh.visible = true;
      clampGuideMat.opacity = near ? 0.36 + 0.12 * Math.sin(now * 0.012) : 0.16;
      clampGuideEdge.material.opacity = near ? 0.95 : 0.48;
    } else {
      clampGuideMesh.visible = false;
    }

    // Update 3D sound wave rings
    soundWavePool.forEach((w) => {
      if (!w.active) return;
      w.t += dt;
      if (w.t < 0) return;
      const frac = w.t / w.dur;
      if (frac >= 1) {
        w.active = false;
        w.mesh.visible = false;
        return;
      }
      w.mesh.visible = true;
      w.mesh.scale.setScalar(0.45 + frac * 3.1);
      w.mesh.position.y = w.baseY + frac * 0.16;
      w.mat.opacity = (1 - frac) * 0.78;
    });

    // Update magnetic snap glow ring
    if (magGlowTimer > 0) {
      magGlowTimer = Math.max(0, magGlowTimer - dt);
      const frac = 1 - magGlowTimer / 0.52;
      magGlowRing.visible = true;
      magGlowRing.position.set(mp.x, mp.y - 0.02, mp.z);
      magGlowRing.scale.setScalar(0.5 + frac * 2.2);
      magGlowMat.opacity = (1 - frac) * 0.75;
    } else {
      magGlowRing.visible = false;
    }

    // Measure total mass resting on Digital Scale pan (x in [0.40, 0.96], z in [-0.36, 0.08], y < 0.22)
    let scaleGrams = 0;
    SPEC_KEYS.forEach((key, idx) => {
      const sb = specBodies[key];
      syncMeshToBody(specNodes[key], sb);
      if (ringTimers[key] > 0) {
        ringTimers[key] = Math.max(0, ringTimers[key] - dt);
        const freq = [34, 82, 22, 95][idx];
        const amp = key === clampedKey ? (key === 'Rubber' ? 0.048 : 0.028) : 0.006;
        const vib = Math.sin(ringTimers[key] * freq) * amp * ringTimers[key];
        if (key === clampedKey) {
          // Realistic cantilever flexural vibration anchored at the vise jaw!
          specNodes[key].rotation.z = vib * 2.1;
          specNodes[key].position.y += vib * 0.22;
        } else {
          specNodes[key].position.y += vib;
        }
      }
      const p = sb.translation();
      if (
        p.x > 0.38 && p.x < 0.98 && p.z > -0.38 && p.z < 0.10 && p.y > 0.07 && p.y < 0.26
        && draggingPart !== `strip:${key}` && key !== clampedKey && !(key === 'Iron' && ironClung && draggingPart === 'magnet')
      ) {
        const info = evaluateSpecimenMaterial(idx);
        scaleGrams += info.massG;
        const ev = ensureEv(key);
        if (ev.mass == null) {
          ev.mass = info.massG;
          selectedSpec = key;
          emitState(`표본 ${['A', 'B', 'C', 'D'][idx]} 무게 측정 완료: ${info.massG.toFixed(1)} g!`);
        }
      }
    });

    syncMeshToBody(magNode, magBody);
    if (draggingPart === 'hammer' || hammerSwing.active) {
      // Grip-pivoted hammer swing kinematics so the handle stays in the 3D hand while the head arcs dramatically!
      let visX = hp.x;
      let visZ = hp.z;
      if (hammerSwing.active) {
        const uSwing = clamp(hammerSwing.t / hammerSwing.duration, 0, 1);
        const alignBlend = uSwing < 0.52 ? clamp(uSwing / 0.34, 0, 1) : clamp(1 - (uSwing - 0.52) / 0.48, 0, 1);
        visX = hp.x + ((hammerSwing.strikePos.x + 0.11) - hp.x) * alignBlend;
        visZ = hp.z + (hammerSwing.strikePos.z - hp.z) * alignBlend;
      }
      hamNode.rotation.set(0, 0, hammerAngle);
      hamNode.position.set(
        visX + HAMMER_GRIP_X * (1 - Math.cos(hammerAngle)),
        hp.y - HAMMER_GRIP_X * Math.sin(hammerAngle) + hammerDropY,
        visZ,
      );
      room.showHand({
        pose: 'grab',
        x: visX + HAMMER_GRIP_X + 0.02,
        y: hp.y + hammerDropY + 0.04,
        z: visZ + 0.12,
        pitch: -0.30 + hammerAngle * 0.32,
        yaw: 0.12,
      });
    } else {
      syncMeshToBody(hamNode, hamBody);
      if (draggingPart) {
        const b = getBodyForPart(draggingPart);
        if (b) {
          const bp = b.translation();
          room.showHand({ pose: 'grab', x: bp.x + 0.06, y: bp.y + 0.09, z: bp.z + 0.14, pitch: -0.35, yaw: 0.15 });
        }
      }
    }

    paintLcd(scaleGrams);
    if (Math.abs(scaleGrams - lastScaleGrams) > 0.5) lastScaleGrams = scaleGrams;

    const doneCount = SPEC_KEYS.filter((k) => classified[k] === k).length;
    const selIdx = SPEC_KEYS.indexOf(selectedSpec);
    const selEv = evidence[selectedSpec] || {};
    const clampLabel = clampedKey ? `표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(clampedKey)]} 고정` : '비어 있음';
    paintBoard(
      `${doneCount}|${selectedSpec}|${clampedKey}|${ironClung}|${scaleGrams.toFixed(1)}|${selEv.magnet}|${selEv.mass}|${selEv.sound}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `물체와 물질 조사대 (${doneCount}/4 재료 판별 완료)`,
          [
            `전자저울: ${scaleGrams.toFixed(1)} g  |  고정 시험대: ${clampLabel}  |  선택: 표본 ${['A', 'B', 'C', 'D'][selIdx]}`,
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
        emitState(`표본 ${['A', 'B', 'C', 'D'][SPEC_KEYS.indexOf(key)]}을(를) 선택했어요. 저울·고정 시험대·자석·망치로 직접 조사한 뒤 재료를 판별해 보세요.`);
      }
    },
    strikeHammer() {
      const target = clampedKey || selectedSpec || 'Wood';
      if (!hammerSwing.active) {
        startHammerSwing(target, true);
      }
    },
    detachMagnet() {
      if (ironClung) {
        ironClung = false;
        magnetDetachCooldown = 0.6;
        const mp2 = magBody.translation();
        const ib = specBodies.Iron;
        ib.wakeUp();
        ib.setTranslation({ x: clamp(mp2.x + 0.24, -1.1, 1.1), y: 0.06, z: clamp(mp2.z + 0.14, -0.4, 0.72) }, true);
        ib.setLinvel({ x: 0, y: 0, z: 0 }, true);
        emitState('막대자석에서 표본 D(철)를 떼어냈어요.');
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
      clampedKey = null;
      clampTight = 0;
      ironClung = false;
      magnetDetachCooldown = 0;
      hammerSwing.active = false;
      hammerSwing.autoAim = false;
      draggingPart = null;
      room.showHand(null);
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
    room.addGrabHitbox(node, 0.40, 0.11, 0.17, `strip:${key}`, targets);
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
  room.addGrabHitbox(torchNode, 0.18, 0.14, 0.34, 'torch', targets);
  room.addGrabHitbox(weightNode, 0.18, 0.18, 0.18, 'weight', targets);
  room.addGrabHitbox(nailNode, 0.30, 0.10, 0.12, 'nail', targets);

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
  const dragOffset = new THREE.Vector3();
  const dragHitTmp = new THREE.Vector3();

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
    onItemDown(picked, raycaster) {
      const b = bodyOf(picked.part);
      if (!b) return { mode: 'orbit', cursor: 'orbit' };
      draggingPart = picked.part;
      if (picked.part === `strip:${clampedKey}`) clampedKey = null;
      b.wakeUp();
      const bp = b.translation();
      const liftY = bp.x > 0.15 && bp.z < 0.22 ? 0.68 : 0.42;
      dragPlane.constant = -liftY;
      dragTarget.set(bp.x, liftY, bp.z);
      if (raycaster?.ray?.intersectPlane(dragPlane, dragHitTmp)) {
        dragOffset.set(bp.x - dragHitTmp.x, 0, bp.z - dragHitTmp.z);
      } else {
        dragOffset.set(0, 0, 0);
      }
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingPart) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragHitTmp)) {
        let tx = clamp(dragHitTmp.x + dragOffset.x, -1.25, 1.25);
        let tz = clamp(dragHitTmp.z + dragOffset.z, -0.34, 0.85);
        const approachingTank = draggingPart.startsWith('strip:') && tx > -0.05 && tz < 0.24;
        const overTank = draggingPart.startsWith('strip:') && tx > 0.22 && tz < 0.18;
        if (overTank) {
          tx = clamp(tx, TANK_X - 0.18, TANK_X + 0.18);
          tz = clamp(tz, TANK_Z - 0.12, TANK_Z + 0.12);
        }
        dragTarget.set(tx, approachingTank ? 0.72 : 0.42, tz);
      }
    },
    onItemUp() {
      if (draggingPart?.startsWith('strip:')) {
        const key = draggingPart.slice(6);
        const p = specBodies[key].translation();
        // Snap into left clamp if released near clamp jaws
        if (Math.hypot(p.x - CLAMP_POS.x, p.z - CLAMP_POS.z) < 0.42 && p.y > 0.12) {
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

  function applyStepForces() {
    // CRITICAL: Reset Rapier accumulated user forces/torques every physics substep!
    SPEC_KEYS.forEach((key, idx) => {
      const sb = specBodies[key];
      sb.resetForces(true);
      sb.resetTorques(true);
      if (key === clampedKey) {
        sb.setTranslation({ x: CLAMP_POS.x, y: CLAMP_POS.y, z: CLAMP_POS.z }, true);
        sb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        sb.setAngvel({ x: 0, y: 0, z: 0 }, true);
        return;
      }
      if (draggingPart === `strip:${key}`) return;
      const p = sb.translation();
      const inTank = Math.abs(p.x - TANK_X) < 0.34 && Math.abs(p.z - TANK_Z) < 0.24 && p.y < WATER_SURFACE_Y + 0.03;
      if (inTank) {
        const v = sb.linvel();
        const netAcc = tankBuoyancyAcceleration(idx, p.y, WATER_SURFACE_Y, TANK_FLOOR_Y, v.y);
        const mass = sb.mass();
        // Cancel Rapier gravity (-9.81) and apply exact Archimedean buoyancy + quadratic water drag
        sb.addForce({ x: -v.x * 4.5 * mass, y: (netAcc + 9.81) * mass, z: -v.z * 4.5 * mass }, true);
        dampBodyUpright(sb, 0);
        const info = evaluateSpecimenMaterial(idx);
        if (Math.abs(v.y) > 0.30) rippleAge = 0.7;
        recordTest(
          key,
          'water',
          info.floats ? '뜸' : '가라앉음',
          `${info.label} 시편이 물에 ${info.floats ? '둥둥 떠요!' : '가라앉았어요!'}`,
        );
      }
    });
    torchBody.resetForces(true); torchBody.resetTorques(true);
    weightBody.resetForces(true); weightBody.resetTorques(true);
    nailBody.resetForces(true); nailBody.resetTorques(true);
  }

  let weightSeatedOnTip = false;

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
      if (draggingPart === 'weight') weightSeatedOnTip = false;
    }

    // Active Clamp Tests (Light transmission, Bending under brass weight, Nail scratching)
    let bendAngle = 0;
    let lightPctNow = -1;
    let showScratch = false;
    if (clampedKey) {
      const cIdx = SPEC_KEYS.indexOf(clampedKey);
      const info = evaluateSpecimenMaterial(cIdx);

      // 1. Flashlight test
      const tp = torchBody.translation();
      const torchAimed = Math.hypot(tp.x - CLAMP_POS.x, tp.z - (CLAMP_POS.z + 0.30)) < 0.48;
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

      // 2. Brass Weight bending test (seats physically onto free tip of clamped specimen!)
      const wp = weightBody.translation();
      const nearTip = Math.hypot(wp.x - (CLAMP_POS.x + 0.14), wp.z - CLAMP_POS.z) < 0.34 && wp.y > 0.20;
      if (nearTip && draggingPart !== 'weight') weightSeatedOnTip = true;
      if (nearTip || weightSeatedOnTip) {
        bendAngle = clampedKey === 'Rubber' ? -0.38 : clampedKey === 'Wood' ? -0.05 : -0.01;
        if (weightSeatedOnTip && draggingPart !== 'weight') {
          const tipY = CLAMP_POS.y + bendAngle * 0.28 + 0.075;
          weightBody.setTranslation({ x: CLAMP_POS.x + 0.14, y: tipY, z: CLAMP_POS.z }, true);
          weightBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          weightBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
        recordTest(
          clampedKey,
          'bend',
          `${info.bendMm} mm`,
          `${info.label} 굽힘 시험: 같은 추를 올렸을 때 ${info.bendMm >= 5 ? '눈에 띄게 쑥 휘어요!' : '거의 휘지 않아요.'} (${info.bendMm} mm)`,
        );
      }

      // 3. Iron Nail scratch test
      const np = nailBody.translation();
      const nailContact = Math.hypot(np.x - CLAMP_POS.x, np.z - CLAMP_POS.z) < 0.36 && np.y > 0.22;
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
      weightSeatedOnTip = false;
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
      applyStepForces();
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

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(wideNode, 'wide', targets, partMap);
  room.preparePart(narrowNode, 'narrow', targets, partMap);
  room.preparePart(cubeNode, 'cube', targets, partMap);

  // Dynamic 3D horizontal-clipped water inside WideBeaker & NarrowCup!
  // Added AFTER preparePart so material.clone() never detaches our live clippingPlanes!
  const wideClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.25);
  const narrowClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.25);
  const wideWaterMat = new THREE.MeshStandardMaterial({
    color: '#2fa4e3',
    roughness: 0.10,
    metalness: 0.05,
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
    clippingPlanes: [wideClip],
  });
  const narrowWaterMat = new THREE.MeshStandardMaterial({
    color: '#2fa4e3',
    roughness: 0.10,
    metalness: 0.05,
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
    clippingPlanes: [narrowClip],
  });
  // Full-interior cylinders clipped at exact world horizontal water surface Y
  const wideWater = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.210, 0.36, 36), wideWaterMat);
  wideWater.position.set(0, 0.198, 0);
  wideNode?.add(wideWater);
  const narrowWater = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.130, 0.54, 36), narrowWaterMat);
  narrowWater.position.set(0, 0.288, 0);
  narrowNode?.add(narrowWater);

  // Horizontal meniscus surface cap discs in world space so top surface looks crisp at any angle
  const meniscusMat = new THREE.MeshStandardMaterial({
    color: '#57c2f7',
    roughness: 0.08,
    metalness: 0.08,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  const wideSurface = new THREE.Mesh(new THREE.CircleGeometry(0.212, 32), meniscusMat);
  wideSurface.rotation.x = -PI / 2;
  room.scene.add(wideSurface);
  room.owned.push(wideSurface);
  const narrowSurface = new THREE.Mesh(new THREE.CircleGeometry(0.131, 32), meniscusMat);
  narrowSurface.rotation.x = -PI / 2;
  room.scene.add(narrowSurface);
  room.owned.push(narrowSurface);

  // Curved parabolic 3D pouring water stream (rebuilt smoothly along true ballistic curve!)
  const streamMat = new THREE.MeshStandardMaterial({
    color: '#46bcf7',
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
  });
  const streamMesh = new THREE.Mesh(new THREE.BufferGeometry(), streamMat);
  streamMesh.visible = false;
  room.scene.add(streamMesh);
  room.owned.push(streamMesh);

  // Splash ring at stream landing point
  const splashRing = new THREE.Mesh(
    new THREE.RingGeometry(0.025, 0.055, 24),
    new THREE.MeshBasicMaterial({ color: '#daf5ff', transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
  );
  splashRing.rotation.x = -PI / 2;
  splashRing.visible = false;
  room.scene.add(splashRing);
  room.owned.push(splashRing);

  const puddleMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.006, 28),
    new THREE.MeshStandardMaterial({ color: '#2b95d6', roughness: 0.12, transparent: true, opacity: 0.75 }),
  );
  puddleMesh.position.set(0, 0.039, -0.02);
  puddleMesh.visible = false;
  room.scene.add(puddleMesh);
  room.owned.push(puddleMesh);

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
  let manualTiltOffset = 0;

  let dragging = null; // 'wide' | 'narrow' | 'cube' | null
  const dragPlaneZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.04); // Vertical XY plane for intuitive lifting & pouring!
  const dragPlaneXZ = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.58);
  const dragTarget = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  const dragHitTmp = new THREE.Vector3();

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
    onItemDown(picked, raycaster) {
      dragging = picked.part;
      manualTiltOffset = 0;
      if (dragging === 'cube') {
        stoneCup = null;
        cubeBody.wakeUp();
        const cp = cubeBody.translation();
        dragTarget.set(cp.x, 0.58, cp.z);
        if (raycaster?.ray?.intersectPlane(dragPlaneXZ, dragHitTmp)) {
          dragOffset.set(cp.x - dragHitTmp.x, 0, cp.z - dragHitTmp.z);
        } else {
          dragOffset.set(0, 0, 0);
        }
      } else if (dragging === 'wide' || dragging === 'narrow') {
        const cp = cupPos[dragging];
        if (raycaster?.ray?.intersectPlane(dragPlaneZ, dragHitTmp)) {
          dragOffset.set(cp.x - dragHitTmp.x, cp.y - dragHitTmp.y, 0);
        } else {
          dragOffset.set(0, -0.14, 0);
        }
      }
      return { mode: 'item', cursor: 'grab' };
    },
    onItemWheel(deltaY) {
      if (dragging !== 'wide' && dragging !== 'narrow') return false;
      manualTiltOffset = clamp(manualTiltOffset + (deltaY > 0 ? 6 : -6), -35, 45);
      return true;
    },
    onItemMove(raycaster) {
      if (!dragging) return;
      if (dragging === 'cube') {
        if (raycaster.ray.intersectPlane(dragPlaneXZ, dragHitTmp)) {
          dragTarget.x = clamp(dragHitTmp.x + dragOffset.x, -0.95, 0.95);
          dragTarget.z = clamp(dragHitTmp.z + dragOffset.z, -0.35, 0.45);
          dragTarget.y = 0.58;
        }
      } else {
        if (raycaster.ray.intersectPlane(dragPlaneZ, dragHitTmp)) {
          cupPos[dragging].x = clamp(dragHitTmp.x + dragOffset.x, -0.92, 0.92);
          cupPos[dragging].y = clamp(dragHitTmp.y + dragOffset.y, 0.036, 0.96);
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

    // Active Cup Pouring — true 3D lip geometry, smooth progressive tilt, parabolic stream & spills!
    let activePour = null;
    const dWideCm = transferWaterDepth(water.wide, TRANSFER_CUPS[0], stoneCup === 'wide');
    const dNarrowCm = transferWaterDepth(water.narrow, TRANSFER_CUPS[1], stoneCup === 'narrow');
    const wideWaterH = clamp(dWideCm * 0.062, 0.0, 0.35);
    const narrowWaterH = clamp(dNarrowCm * 0.062, 0.0, 0.52);

    if (dragging === 'wide' || dragging === 'narrow') {
      const isWide = dragging === 'wide';
      const other = isWide ? 'narrow' : 'wide';
      const dir = isWide ? 1 : -1;
      const otherRimY = cupPos[other].y + (other === 'wide' ? 0.38 : 0.56);
      const otherRadius = other === 'wide' ? 0.22 : 0.145;
      const otherWaterY = cupPos[other].y + 0.02 + (other === 'wide' ? wideWaterH : narrowWaterH);

      // Only begin tilting once the beaker is carried close to the target vessel's mouth AND lifted above its rim!
      const approachDist = dir * (cupPos[other].x - cupPos[dragging].x);
      const minApproach = isWide ? 0.08 : 0.08;
      const maxApproach = isWide ? 0.44 : 0.52;
      const liftAboveRim = cupPos[dragging].y + (isWide ? 0.10 : 0.18) - otherRimY;
      const inPourZone = approachDist >= minApproach && approachDist <= maxApproach && liftAboveRim > -0.02;
      const targetAutoDeg = inPourZone && stoneCup !== dragging
        ? clamp(((liftAboveRim + 0.02) / 0.26) * 90, 0, 90)
        : 0;
      const desiredTilt = clamp(targetAutoDeg + manualTiltOffset, 0, 92);
      // Smooth angular easing (max 95 deg/s) so lifting near the cup pours gently without sudden dumping!
      const prevMag = Math.abs(cupAngleDeg[dragging]);
      const maxStep = 95 * dt;
      const tiltMag = prevMag + clamp(desiredTilt - prevMag, -maxStep, maxStep);
      cupAngleDeg[dragging] = dir * tiltMag;

      const cupMeta = TRANSFER_CUPS[isWide ? 0 : 1];
      const maxRetained = retainedWater(cupMeta, tiltMag);
      const excess = Math.max(0, water[dragging] - maxRetained);

      if (excess > 0.05 && tiltMag > 4) {
        const flowNorm = clamp(excess / 45, 0.2, 1.0);
        const traj = compute3DPourTrajectory({
          cupId: dragging,
          cupPos: cupPos[dragging],
          angleDeg: tiltMag,
          targetPos: cupPos[other],
          targetRadius: otherRadius,
          targetRimY: otherRimY,
          targetWaterY: otherWaterY,
          trayY: 0.04,
          flowRate: flowNorm,
        });

        // Torricelli exact flow integration using water-transfer.js
        const pose = {
          id: dragging,
          target: traj.hitsTarget ? other : null,
          retained: maxRetained,
          lip: { x: 200 + traj.impactX * 220, y: 186 },
        };
        const beforeSpill = water.spilled;
        water = advanceTransferPour(water, pose, dt);
        activePour = { ...traj, flowNorm };

        emitTick += dt;
        if (emitTick > 0.2) {
          emitTick = 0;
          emitState(
            water.spilled > beforeSpill + 0.5
              ? '어이쿠! 물줄기가 그릇 입구를 벗어나 바닥에 흘렀어요. 입구 바로 위로 맞춰 부어 보세요!'
              : '물줄기가 좁은 그릇으로 흐르며 모양과 수면 높이가 달라지고 있어요!',
          );
        }
      }

      room.showHand({
        pose: 'grab',
        x: cupPos[dragging].x - dir * (isWide ? 0.12 : 0.10),
        y: cupPos[dragging].y + 0.11,
        z: cupPos[dragging].z + 0.16,
        pitch: -0.25,
        yaw: dir * 0.25,
      });
    }

    // Apply cup transforms pivoting cleanly around upper-middle body (pivotH = hCup * 0.55)
    // so tilting keeps the pouring spout right over the target cup mouth!
    function applyPivotedCupTransform(node, cPos, deg, hCup) {
      if (!node) return { x: cPos.x, y: cPos.y, z: cPos.z };
      const pivotH = hCup * 0.55;
      const rad = -(deg * PI) / 180;
      // Local bottom origin (0, 0) is at offset (0, -pivotH) relative to pivot (cPos.x, cPos.y + pivotH)
      const bx = cPos.x + pivotH * Math.sin(rad);
      const by = cPos.y + pivotH - pivotH * Math.cos(rad);
      node.position.set(bx, by, cPos.z);
      node.rotation.z = rad;
      return { x: bx, y: by, z: cPos.z };
    }
    const wideBottomPos = applyPivotedCupTransform(wideNode, cupPos.wide, cupAngleDeg.wide, 0.38);
    const narrowBottomPos = applyPivotedCupTransform(narrowNode, cupPos.narrow, cupAngleDeg.narrow, 0.56);

    // Recompute updated water levels & update horizontal clipping planes + top meniscus!
    const dWideNow = transferWaterDepth(water.wide, TRANSFER_CUPS[0], stoneCup === 'wide');
    const dNarrowNow = transferWaterDepth(water.narrow, TRANSFER_CUPS[1], stoneCup === 'narrow');
    const wideH = clamp(dWideNow * 0.062, 0.0, 0.35);
    const narrowH = clamp(dNarrowNow * 0.062, 0.0, 0.52);

    function syncHorizontalVesselLiquid(waterMesh, surfaceMesh, clipPlane, bPos, deg, volH, rIn, hFull) {
      const visible = volH > 0.005;
      waterMesh.visible = visible;
      if (!visible) {
        surfaceMesh.visible = false;
        return;
      }
      const rad = (Math.abs(deg) * PI) / 180;
      const dir = deg >= 0 ? 1 : -1;
      // Lowest pouring rim world Y caps horizontal liquid surface so liquid never pokes above the rim!
      const lipY = bPos.y + hFull * Math.cos(rad) - rIn * Math.sin(rad);
      const baseLowestY = bPos.y - rIn * Math.sin(rad) + 0.018 * Math.cos(rad);
      const levelY = Math.min(lipY - 0.004, baseLowestY + volH / Math.max(0.35, Math.cos(rad)));
      clipPlane.constant = levelY;
      // Show crisp horizontal top meniscus disc when upright/lightly tilted (stays strictly inside glass rim!)
      if (Math.abs(deg) < 18) {
        surfaceMesh.visible = true;
        const centerH = clamp((levelY - bPos.y) / Math.max(0.75, Math.cos(rad)), 0.02, hFull - 0.01);
        const surfX = bPos.x + dir * centerH * Math.sin(rad);
        surfaceMesh.position.set(surfX, levelY, bPos.z);
        surfaceMesh.scale.set(1, 1, 1);
      } else {
        surfaceMesh.visible = false;
      }
    }

    syncHorizontalVesselLiquid(wideWater, wideSurface, wideClip, wideBottomPos, cupAngleDeg.wide, wideH, 0.212, 0.38);
    syncHorizontalVesselLiquid(narrowWater, narrowSurface, narrowClip, narrowBottomPos, cupAngleDeg.narrow, narrowH, 0.131, 0.56);

    // Render curved parabolic 3D pouring water stream + splash ring!
    if (activePour && activePour.points.length >= 2) {
      const vecs = activePour.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const radius = 0.008 + activePour.flowNorm * 0.009;
      streamMesh.geometry.dispose();
      streamMesh.geometry = new THREE.TubeGeometry(curve, 16, radius, 10, false);
      streamMesh.visible = true;
      splashRing.visible = true;
      const pulse = 0.75 + 0.35 * Math.sin(now * 0.025);
      splashRing.position.set(activePour.impactX, activePour.impactY + 0.004, activePour.lipZ);
      splashRing.scale.setScalar(pulse);
    } else {
      streamMesh.visible = false;
      splashRing.visible = false;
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
            `넓은 그릇: ${Math.round(water.wide)} mL (높이 ${dWideNow.toFixed(1)} cm)  |  좁은 그릇: ${Math.round(water.narrow)} mL (${dNarrowNow.toFixed(1)} cm)`,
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
    room.addGrabHitbox(n, 0.30, 0.12, 0.24, id, targets);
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
    room.addGrabHitbox(n, 0.26, 0.12, 0.22, id, targets);
    const home = new THREE.Vector3(0.26 + i * 0.30, 0.025, 0.46);
    partHomes[id] = home;
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...home.toArray()).setLinearDamping(3.0).setAngularDamping(4.2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.11, 0.016, 0.08).setFriction(0.65), rb);
    partBodies[id] = rb;
  });

  // Crisp individual 3D labels right in front of each draggable part tile!
  const winLabels = ['플라스틱', '나무 판', '고무 판'];
  WIN_KEYS.forEach((k, i) => {
    room.createPlaque(winLabels[i], '#277294', -0.78 + i * 0.34, 0.055, 0.65, 0.28, 0.095, -0.35);
  });
  const footLabels = ['고무 받침', '나무 받침', '유리 받침'];
  FOOT_KEYS.forEach((k, i) => {
    room.createPlaque(footLabels[i], '#6c4f3d', 0.26 + i * 0.30, 0.055, 0.65, 0.26, 0.095, -0.35);
  });

  // Glowing 3D snap-target ghost frames on SpecimenBox when holding a window or foot part!
  const winGhost = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.25, 0.025),
    new THREE.MeshBasicMaterial({ color: '#3ce0ff', transparent: true, opacity: 0.42, wireframe: false }),
  );
  winGhost.position.set(0, 0, 0.155);
  winGhost.visible = false;
  boxNode?.add(winGhost);

  const footGhost = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.032, 0.32),
    new THREE.MeshBasicMaterial({ color: '#ffbe3d', transparent: true, opacity: 0.48 }),
  );
  footGhost.position.set(0, -0.165, 0);
  footGhost.visible = false;
  boxNode?.add(footGhost);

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
  const dragOffset = new THREE.Vector3();
  const dragHitTmp = new THREE.Vector3();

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
    onItemDown(picked, raycaster) {
      if (!partBodies[picked.part]) return { mode: 'orbit', cursor: 'orbit' };
      draggingId = picked.part;
      partBodies[draggingId].wakeUp();
      const bp = partBodies[draggingId].translation();
      dragTarget.set(bp.x, 0.34, bp.z);
      if (raycaster?.ray?.intersectPlane(dragPlane, dragHitTmp)) {
        dragOffset.set(bp.x - dragHitTmp.x, 0, bp.z - dragHitTmp.z);
      } else {
        dragOffset.set(0, 0, 0);
      }
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster) {
      if (!draggingId) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragHitTmp)) {
        dragTarget.x = clamp(dragHitTmp.x + dragOffset.x, -1.25, 1.25);
        dragTarget.z = clamp(dragHitTmp.z + dragOffset.z, -0.45, 0.85);
        dragTarget.y = 0.34;
      }
    },
    onItemUp() {
      if (draggingId) {
        const bp = partBodies[draggingId].translation();
        const boxPos = boxNode.position;
        const nearBox = Math.hypot(bp.x - boxPos.x, bp.z - boxPos.z) < 0.68 || (bp.z < 0.22 && Math.abs(bp.x) < 0.92);
        if (nearBox) {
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
          partBodies[draggingId].setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
          partBodies[draggingId].setLinvel({ x: 0, y: 0, z: 0 }, true);
          partBodies[draggingId].setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
      draggingId = null;
      room.showHand(null);
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let accum = 0;
  let lastEmittedSlidCm = 0;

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
    winGhost.visible = Boolean(draggingId?.startsWith('win:'));
    footGhost.visible = Boolean(draggingId?.startsWith('foot:'));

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

    const curSlidCm = Math.round(boxS * 100);
    if (Math.abs(curSlidCm - lastEmittedSlidCm) >= 8 || (curSlidCm >= 94 && lastEmittedSlidCm < 94)) {
      lastEmittedSlidCm = curSlidCm;
      emitState();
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
