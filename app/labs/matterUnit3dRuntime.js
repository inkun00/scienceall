// Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 2 Unit 1 (`g3-2-matter`, 물체와 물질).
// Built to full g3-1-force / g4-2-gases standard:
// - 6-DOF Rapier 3D rigid bodies (gravity, collisions, magnetic 1/r^2 attraction, buoyancy, sliding friction)
// - Real Web Audio acoustic material tap frequencies
// - Torricelli tilted pouring with real alignment, puddles/spills, and solid volume displacement
// - Exact Boyle's-law inverted cup air pocket, rising 3D bubbles, and dry/wet paper contact
// - Blender 3D hand contact + full camera orbit/pan/zoom
import { dressMatterBench, finishRoom } from './matterModelDetails.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  paperFits, scratchTravel, settledSample, restorePour, rampReadingValid,
  CUP_WATERLINE,
  DESIGN_FEET,
  DESIGN_WINDOWS,
  MATTER_SPECIMENS,
  TRANSFER_CUPS,
  vesselLevel,
  advanceAirCup,
  advanceTransferPour,
  clampCupAgainstRim,
  compute3DPourTrajectory,
  createAirCup,
  cupProfile,
  cupWaterSurfaceSpan,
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

function playScratchSound(materialIndex) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
    const now = sharedAudioCtx.currentTime;
    const dur = materialIndex === 1 ? 0.14 : 0.24;
    const bufSize = Math.floor(sharedAudioCtx.sampleRate * dur);
    const buf = sharedAudioCtx.createBuffer(1, bufSize, sharedAudioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.65));
    const src = sharedAudioCtx.createBufferSource();
    src.buffer = buf;
    const filter = sharedAudioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = [1100, 3400, 520, 2600][materialIndex] ?? 1400;
    filter.Q.value = materialIndex === 1 ? 8 : 3;
    const gain = sharedAudioCtx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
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

export async function createMatterWorkshop(canvas, envelope, camOptions = {}) {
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
    maxPolar: camOptions.maxPolar ?? 1.565,
    minPolar: camOptions.minPolar,
    minZoom: camOptions.minZoom ?? 0.35,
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
  const semesterLab = canvas.dataset.semesterLab === 'second';
  if (semesterLab) finishRoom(bench,wall);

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
    frame.position.set(x, y - (semesterLab && y>1.40 ? .10 : 0), z);
    if(semesterLab){
      const support=new THREE.MeshStandardMaterial({color:'#384954',roughness:.36,metalness:.45});
      for(const sign of [-1,1]){
        const post=new THREE.Mesh(new THREE.BoxGeometry(.048,Math.max(.2,frame.position.y-height/2),.05),support);
        post.position.set(sign*width*.416,-(frame.position.y+height/2)/2,-.018);
        frame.add(post);
        const screw=new THREE.Mesh(new THREE.CylinderGeometry(.017,.017,.009,16),support);
        screw.rotation.x=Math.PI/2;
        screw.position.set(sign*(width/2+.029),0,.046);
        frame.add(screw);
      }
    }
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

  function createPlaque(text, bg, x, y, z, w = 0.62, h = 0.14, rotX = -0.22, fontSize) {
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
      ctx.font = `bold ${fontSize ?? (label.length > 8 ? 26 : 34)}px "Malgun Gothic", sans-serif`;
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

export function bindPointerController(canvas, cameraRig, targets, handlers) {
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
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      updateCursor('pan');
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    // Clearing a selection in a focused answer field can scroll the canvas out of view mid-grab.
    canvas.focus?.({ preventScroll:true });
    try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
    const picked = pickAt(e);
    activeId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if (picked) {
      const res = handlers.onItemDown?.(picked, raycaster, e);
      mode = res?.mode ?? 'item';
      if (mode === 'item' && handlers.onItemWheel) canvas.setAttribute?.('data-apparatus-held', '');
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
      cameraRig.orbitBy(dx, dy);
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

  function finishPointer(e, cancelled) {
    if (e.pointerId !== activeId) return;
    const wasItem = mode === 'item';
    // Clear first: releasing capture can trigger another termination event.
    activeId = null;
    mode = null;
    canvas.removeAttribute?.('data-apparatus-held');
    if (canvas.hasPointerCapture?.(e.pointerId)) {
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
    }
    if (cancelled) {
      hoveredPart = null;
      handlers.onHover?.(null);
    }
    // Consumers can restore held tools without recording a drop when cancelled.
    if (wasItem) handlers.onItemUp?.(cancelled, e);
    updateCursor(hoveredPart ? (handlers.hoverCursor?.(hoveredPart) ?? 'hover') : 'idle');
  }
  const onUp = e => finishPointer(e, false);
  const onCancel = e => finishPointer(e, true);

  function onWheel(e) {
    e.preventDefault();
    if (mode === 'item' && handlers.onItemWheel?.(e.deltaY)) return;
    cameraRig.zoomBy(e.deltaY);
  }

  function onContextMenu(e) { e.preventDefault(); }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('lostpointercapture', onCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  return () => {
    canvas.removeAttribute?.('data-apparatus-held');
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
    canvas.removeEventListener('lostpointercapture', onCancel);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContextMenu);
  };
}

export function drawBoard(ctx, w, h, title, lines, accent = '#266573') {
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
  dressMatterBench(root,room);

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
  const panCollider=world.createCollider(RAPIER.ColliderDesc.cuboid(0.31, 0.058, 0.26).setTranslation(0.68, 0.058, -0.14).setFriction(0.7));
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
  let tareGrams=0, grossGrams=0;
  const stableTime=new Map();
  const tareButton=root.getObjectByName('ScaleTareBtn');
  room.preparePart(tareButton,'tare',targets,partMap);
  room.addGrabHitbox(tareButton,.11,.07,.10,'tare',targets);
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
      tareGrams,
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
      if (picked.part==='tare') {
        tareGrams=grossGrams;
        emitState(tareGrams ? '지금 올린 질량을 빼고 표시해요. 빈 저울에서 다시 눌러 영점을 맞추세요.' : '빈 저울의 영점이 맞았어요.');
        return;
      }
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
    onItemUp(cancelled) {
      const released = draggingPart;
      draggingPart = null;
      room.showHand(null);

      if(cancelled) return;
      // Snap specimen cleanly into ClampVise when released near it
      if (released?.startsWith('strip:')) {
        const key = released.slice(6);
        const sb = specBodies[key];
        const p = sb.translation();
        const distClamp = Math.hypot(p.x - CLAMP_TARGET_XZ.x, p.z - CLAMP_TARGET_XZ.y);
        if (distClamp < 0.255) {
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
          const d = Math.hypot(hpUp.x - 0.11 - pt.x,hpUp.z - pt.z);
          if (d < .165) {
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

    const hp = hamBody.translation();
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
    const supported=[];
    grossGrams=0;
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
      let supportedByPan=false;
      if (Math.abs(p.x-.68)<.31 && Math.abs(p.z+.14)<.26 && p.y>.11 &&
          draggingPart!=='strip:'+key && key!==clampedKey && !(key==='Iron' && ironClung)) {
        world.contactPair(sb.collider(0),panCollider,m=>{
          if(m.numSolverContacts()>0) supportedByPan=true;
        });
      }
      if(supportedByPan){
        supported.push(key);
        grossGrams+=evaluateSpecimenMaterial(idx).massG;
      }
      const speed=sb.linvel();
      const settled = supportedByPan && Math.hypot(speed.x,speed.y,speed.z)<.045;
      stableTime.set(key,settled?(stableTime.get(key)??0)+dt:0);
    });
    const scaleGrams=grossGrams-tareGrams;
    if(settledSample(supported.length,tareGrams,stableTime.get(supported[0]))) {
      const key=supported[0], ev=ensureEv(key);
      if(ev.mass==null){
        ev.mass=grossGrams;
        selectedSpec=key;
        emitState('표본 '+ 'ABCD'[SPEC_KEYS.indexOf(key)]+' 질량 '+grossGrams.toFixed(1)+' g. 다른 표본을 재기 전에 저울을 비우세요.');
      }
    }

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
      const head=hamBody.translation(), pt=getStrikePoint(target);
      if (Math.hypot(head.x-.11-pt.x,head.z-pt.z)>.165) {
        options.onHint?.('먼저 망치 머리를 표본 위로 옮기세요.');
        return;
      }
      if (!hammerSwing.active) startHammerSwing(target,true);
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
      stableTime.clear();
      tareGrams=grossGrams=0;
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
  dressMatterBench(root,room);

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
    if (litPct > 50) {
      // Bright warm flashlight spotlight passing right through transparent Glass onto "과학" card!
      const grad = patCtx.createRadialGradient(128, 92, 16, 128, 92, 130);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#fff6a6');
      grad.addColorStop(1, '#ded6a2');
      patCtx.fillStyle = grad;
      patCtx.fillRect(0, 0, 256, 180);
    } else if (litPct === 0) {
      // Dimly lit card with a crisp dark shadow cast by the opaque specimen blocking the flashlight!
      patCtx.fillStyle = '#adb4b8';
      patCtx.fillRect(0, 0, 256, 180);
      patCtx.fillStyle = 'rgba(20, 28, 34, 0.72)';
      patCtx.fillRect(10, 48, 236, 84);
    } else {
      patCtx.fillStyle = '#ebe8df';
      patCtx.fillRect(0, 0, 256, 180);
    }
    patCtx.strokeStyle = '#2c424a';
    patCtx.lineWidth = 6;
    patCtx.strokeRect(4, 4, 248, 172);
    patCtx.fillStyle = litPct === 0 ? '#12191e' : '#0f2730';
    patCtx.font = 'bold 74px "Malgun Gothic", sans-serif';
    patCtx.textAlign = 'center';
    patCtx.textBaseline = 'middle';
    patCtx.fillText('과학', 128, 92);
    patTex.needsUpdate = true;
  }
  paintPattern(-1);

  // Two-stage Volumetric 3D Flashlight Beam Cones (apex at lens, widening along -Z!):
  // 1) beamFront: lens -> front surface of clamped specimen
  // 2) beamPass: rear surface of specimen -> "과학" card (ONLY visible when light transmits through Glass!)
  const beamMatFront = new THREE.MeshBasicMaterial({
    color: '#ffe866',
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamFront = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.118, 0.24, 24, 1, true), beamMatFront);
  beamFront.rotation.x = PI / 2;
  beamFront.visible = false;
  room.scene.add(beamFront);
  room.owned.push(beamFront);

  const beamMatPass = new THREE.MeshBasicMaterial({
    color: '#ffef7a',
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamPass = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.165, 0.14, 24, 1, true), beamMatPass);
  beamPass.rotation.x = PI / 2;
  beamPass.visible = false;
  room.scene.add(beamPass);
  room.owned.push(beamPass);

  // Bright illuminated spot on specimen front face when opaque material blocks the beam
  const blockSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 20),
    new THREE.MeshBasicMaterial({ color: '#fff8c4', transparent: true, opacity: 0.72, depthWrite: false }),
  );
  blockSpot.visible = false;
  room.scene.add(blockSpot);
  room.owned.push(blockSpot);

  const torchLight = new THREE.PointLight('#fff4b0', 0, 1.1, 1.5);
  room.scene.add(torchLight);
  room.owned.push(torchLight);

  // Dynamic 3D Carved Scratch Groove + Shavings/Spark Particle Pool
  const scratchMarkMat = new THREE.MeshStandardMaterial({ color: '#e8d8b5', roughness: 0.85, metalness: 0.05 });
  const scratchMark = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.006, 0.011), scratchMarkMat);
  scratchMark.visible = false;
  room.scene.add(scratchMark);
  room.owned.push(scratchMark);

  const scratchDebris = Array.from({ length: 10 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: '#e8d8b5', transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), mat);
    mesh.visible = false;
    room.scene.add(mesh);
    room.owned.push(mesh);
    return { mesh, mat, vx: 0, vy: 0, vz: 0, age: 1, maxAge: 0.45 };
  });
  let debrisIdx = 0;
  function spawnScratchDebris(x, y, z, colorHex, count = 2) {
    for (let i = 0; i < count; i++) {
      const p = scratchDebris[debrisIdx++ % scratchDebris.length];
      p.age = 0;
      p.maxAge = 0.32 + Math.random() * 0.22;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 0.95;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      p.vx = (Math.random() - 0.5) * 0.45;
      p.vy = 0.35 + Math.random() * 0.45;
      p.vz = (Math.random() - 0.3) * 0.35;
    }
  }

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
  let torchAimedLock = false;
  let scratchProgress = { Wood: 0, Glass: 0, Rubber: 0, Iron: 0 };
  let prevNailX = null;
  let scratchSoundCd = 0;
  const SCRATCH_COLORS = { Wood: 0xe8d8b5, Glass: 0xffffff, Rubber: 0x3f444e, Iron: 0xeef4fa };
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
  const TORCH_AIM_POS = new THREE.Vector3(-0.56, 0.378, 0.24);

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if (part === 'torch') options.onHint?.('손전등을 고정된 시편 앞에 대면 빛이 통과해 뒤쪽 "과학" 글씨가 비치는지 볼 수 있어요.');
      else if (part === 'weight') options.onHint?.('황동 추를 고정된 시편 끝에 올려 휘는 정도를 비교해 보세요.');
      else if (part === 'nail') options.onHint?.('쇠못을 고정된 시편 위에서 좌우로 긁거나 내려놓아 긁힘 자국이 남는지 확인해 보세요.');
      else if (part?.startsWith('strip:')) {
        const lbl = MATTER_SPECIMENS[SPEC_KEYS.indexOf(part.slice(6))].label;
        options.onHint?.(`${lbl} 시편을 잡아 왼쪽 시험대에 고정하거나 오른쪽 물 수조에 직접 떨어뜨려 보세요!`);
      }
    },
    onItemDown(picked, raycaster) {
      const b = bodyOf(picked.part);
      if (!b) return { mode: 'orbit', cursor: 'orbit' };
      draggingPart = picked.part;
      if (picked.part === `strip:${clampedKey}`) {
        clampedKey = null;
        if (weightSeatedOnTip) {
          weightSeatedOnTip = false;
          weightBody.wakeUp();
        }
      }
      if (picked.part === 'torch') torchAimedLock = false;
      if (picked.part === 'nail') {

        prevNailX = null;
      }
      b.wakeUp();
      const bp = b.translation();
      const liftY = picked.part === 'torch' ? 0.378 : bp.x > 0.15 && bp.z < 0.22 ? 0.68 : 0.42;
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
        const yTarget = draggingPart === 'torch'
          ? 0.378
          : draggingPart === 'weight' && Math.hypot(tx - CLAMP_POS.x, tz - CLAMP_POS.z) < 0.42
            ? 0.49
            : approachingTank ? 0.72 : 0.42;
        dragTarget.set(tx, yTarget, tz);
      }
    },
    onItemUp(cancelled) {
      if(cancelled){draggingPart=null;prevNailX=null;room.showHand(null);return;}
      if (draggingPart?.startsWith('strip:')) {
        const key = draggingPart.slice(6);
        const p = specBodies[key].translation();
        // Snap into left clamp if released near clamp jaws
        if (Math.hypot(p.x - CLAMP_POS.x, p.z - CLAMP_POS.z) < 0.28 && p.y > 0.12) {
          if (clampedKey && clampedKey !== key) {
            const prev = clampedKey;
            specBodies[prev].setTranslation(specHomes[prev], true);
            specBodies[prev].setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
            specBodies[prev].setLinvel({ x: 0, y: 0, z: 0 }, true);
            specBodies[prev].setAngvel({ x: 0, y: 0, z: 0 }, true);
          }
          if (weightSeatedOnTip) {
            weightSeatedOnTip = false;
            weightBody.setTranslation(toolHomes.weight, true);
            weightBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
            weightBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
            weightBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
          }
          currentBendAngle = 0;
          clampedKey = key;
          const lbl = MATTER_SPECIMENS[SPEC_KEYS.indexOf(key)].label;
          emitState(`${lbl} 시편을 시험대에 고정했어요! 손전등·추·쇠못으로 성질을 시험해 보세요.`);
        }
      } else if (draggingPart === 'weight' && clampedKey) {
        const wp = weightBody.translation();
        if (Math.hypot(wp.x - (CLAMP_POS.x + 0.14), wp.z - CLAMP_POS.z) < 0.34 && wp.y > 0.20) {
          weightSeatedOnTip = true;
        }
      } else if (draggingPart === 'torch') {
        const tp = torchBody.translation();
        if (Math.hypot(tp.x - TORCH_AIM_POS.x, tp.z - TORCH_AIM_POS.z) < 0.235) {
          torchAimedLock = true;
          torchBody.setTranslation(TORCH_AIM_POS, true);
          torchBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
          torchBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          torchBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
      draggingPart = null;
      prevNailX = null;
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
        const atRest = Math.abs(v.y)<.12 && (info.floats ? Math.abs(p.y-WATER_SURFACE_Y)<.05 : p.y<TANK_FLOOR_Y+.055);
        if(atRest)recordTest(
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
    if (torchAimedLock && draggingPart !== 'torch') {
      torchBody.setTranslation(TORCH_AIM_POS, true);
      torchBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      torchBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      torchBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  let weightSeatedOnTip = false;
  let currentBendAngle = 0;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    scratchSoundCd = Math.max(0, scratchSoundCd - dt);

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
    let nailTiltedPose = null;
    if (clampedKey) {
      const cIdx = SPEC_KEYS.indexOf(clampedKey);
      const info = evaluateSpecimenMaterial(cIdx);

      // 1. Flashlight test (physically split beam: lens->specimen always, specimen->"과학" ONLY if transparent!)
      const tp = torchBody.translation();
      const torchAimed = torchAimedLock || (
        Math.hypot(tp.x - CLAMP_POS.x, tp.z - (CLAMP_POS.z + 0.36)) < 0.235 && tp.y > 0.22
      );
      if (torchAimed) {
        const lensZ = tp.z - 0.132;
        const specFrontZ = CLAMP_POS.z + 0.055;
        const frontLen = Math.max(0.06, lensZ - specFrontZ);
        beamFront.visible = true;
        beamFront.position.set(tp.x, tp.y, (lensZ + specFrontZ) * 0.5);
        beamFront.scale.set(1, frontLen / 0.24, 1);

        const passes = info.lightPct > 50;
        beamPass.visible = passes;
        blockSpot.visible = !passes;
        if (passes) {
          beamPass.position.set(CLAMP_POS.x + 0.04, CLAMP_POS.y, -0.26);
          torchLight.position.set(CLAMP_POS.x + 0.04, CLAMP_POS.y, -0.26);
          torchLight.intensity = 1.6;
        } else {
          blockSpot.position.set(clamp(tp.x, CLAMP_POS.x - 0.14, CLAMP_POS.x + 0.14), CLAMP_POS.y, specFrontZ + 0.004);
          torchLight.position.set(tp.x, tp.y, specFrontZ + 0.05);
          torchLight.intensity = 1.1;
        }
        lightPctNow = info.lightPct;
        recordTest(
          clampedKey,
          'light',
          `${info.lightPct}%`,
          `${info.label} 투과 시험: 빛이 ${info.lightPct}% 지나가 뒤쪽 "과학" 글씨가 ${passes ? '선명하게 비쳐요!' : '가려져 그림자가 생겼어요.'}`,
        );
      } else {
        beamFront.visible = false;
        beamPass.visible = false;
        blockSpot.visible = false;
        torchLight.intensity = 0;
      }

      // 2. Brass Weight bending test — ONLY bends AFTER brass weight is actually placed/released onto the free tip!
      const targetBend = (weightSeatedOnTip && draggingPart !== 'weight')
        ? (clampedKey === 'Rubber' ? -0.38 : clampedKey === 'Wood' ? -0.05 : -0.01)
        : 0;
      currentBendAngle += (targetBend - currentBendAngle) * Math.min(1, dt * 11);
      bendAngle = currentBendAngle;
      if (weightSeatedOnTip && draggingPart !== 'weight') {
        const tipY = CLAMP_POS.y + bendAngle * 0.28 + 0.075;
        weightBody.setTranslation({ x: CLAMP_POS.x + 0.14, y: tipY, z: CLAMP_POS.z }, true);
        weightBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        weightBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
        weightBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        if (Math.abs(bendAngle - targetBend) < 0.08) {
          recordTest(
            clampedKey,
            'bend',
            `${info.bendMm} mm`,
            `${info.label} 굽힘 시험: 같은 추를 올렸을 때 ${info.bendMm >= 5 ? '눈에 띄게 쑥 휘어요!' : '거의 휘지 않아요.'} (${info.bendMm} mm)`,
          );
        }
      }

      // 3. Iron Nail physical scratch test (angled tip scrapes top surface + debris/spark + progressive groove!)
      const np = nailBody.translation();
      const draggingNailOnBar = draggingPart === 'nail'
        && Math.abs(np.x+.08-CLAMP_POS.x)<.19 && Math.abs(np.z-CLAMP_POS.z)<.12 && np.y>.22;
      if(!draggingNailOnBar) prevNailX=null;

      if (draggingNailOnBar) {
        const tiltRad = -0.66;
        const tipX = clamp(np.x + 0.08, CLAMP_POS.x - 0.06, CLAMP_POS.x + 0.15);
        const tipY = CLAMP_POS.y + 0.020;
        const tipZ = CLAMP_POS.z;
        nailTiltedPose = {
          x: tipX - 0.13 * Math.cos(tiltRad),
          y: tipY - 0.13 * Math.sin(tiltRad),
          z: tipZ,
          rotZ: tiltRad,
        };
        const gain=scratchTravel(prevNailX,tipX);
        prevNailX=tipX;
        scratchProgress[clampedKey]=clamp(scratchProgress[clampedKey]+gain,0,1);
        if (gain>.001 && scratchSoundCd <= 0) {
          playScratchSound(cIdx);
          scratchSoundCd = 0.28;
        }
        if (info.scratchable && gain>.001 && Math.random() < 0.45) {
          spawnScratchDebris(tipX, tipY + 0.008, tipZ, SCRATCH_COLORS[clampedKey], 1);
        }
        if (scratchProgress[clampedKey] >= 0.35) {
          recordTest(
            clampedKey,
            'scratch',
            info.scratchable ? '긁힘' : '안 긁힘',
            `${info.label} 긁힘 시험: 쇠못으로 긁었을 때 ${info.scratchable ? '표면에 긁힌 자국이 선명하게 남아요!' : '유리가 단단해 쇠못이 미끄러지며 긁히지 않아요!'}`,
          );
        }
      }
      showScratch = Boolean(info.scratchable && scratchProgress[clampedKey] > 0.05);
    } else {
      // If flashlight is aimed even with no specimen clamped, show full open beam straight onto "과학"!
      const tp = torchBody.translation();
      const openAimed = torchAimedLock || (Math.hypot(tp.x - CLAMP_POS.x, tp.z - (CLAMP_POS.z + 0.36)) < 0.235 && tp.y > 0.22);
      if (openAimed) {
        const lensZ = tp.z - 0.132;
        const cardZ = -0.305;
        beamFront.visible = true;
        beamFront.position.set(tp.x, tp.y, (lensZ + cardZ) * 0.5);
        beamFront.scale.set(1, Math.max(0.1, lensZ - cardZ) / 0.24, 1);
        beamPass.visible = false;
        blockSpot.visible = false;
        torchLight.position.set(CLAMP_POS.x + 0.04, CLAMP_POS.y, -0.24);
        torchLight.intensity = 1.5;
        lightPctNow = 100;
      } else {
        beamFront.visible = false;
        beamPass.visible = false;
        blockSpot.visible = false;
        torchLight.intensity = 0;
      }
      weightSeatedOnTip = false;
      currentBendAngle = 0;
    }

    paintPattern(lightPctNow);
    scratchMark.visible = showScratch;
    if (showScratch && clampedKey) {
      const prog = clamp(scratchProgress[clampedKey], 0.12, 1);
      scratchMarkMat.color.setHex(SCRATCH_COLORS[clampedKey] ?? 0xe8d8b5);
      scratchMark.scale.set(prog, 1, 1);
      // Anchor left end of groove at CLAMP_POS.x - 0.06 and grow rightward along the clamped bar!
      const halfW = 0.11 * prog;
      scratchMark.position.set(CLAMP_POS.x - 0.06 + halfW, CLAMP_POS.y + 0.020 + bendAngle * 0.14, CLAMP_POS.z);
      scratchMark.rotation.set(0, 0, bendAngle);
    }

    // Animate shavings/spark debris particles under gravity
    scratchDebris.forEach((p) => {
      if (p.age >= p.maxAge) { p.mesh.visible = false; return; }
      p.age += dt;
      p.vy -= 4.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 8 * dt;
      p.mesh.rotation.y += 6 * dt;
      p.mat.opacity = Math.max(0, 1 - p.age / p.maxAge);
    });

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
    if (nailTiltedPose) {
      nailNode.position.set(nailTiltedPose.x, nailTiltedPose.y, nailTiltedPose.z);
      nailNode.rotation.set(0, 0, nailTiltedPose.rotZ);
    } else {
      syncMeshToBody(nailNode, nailBody);
    }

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
      torchAimedLock = false;
      weightSeatedOnTip = false;
      currentBendAngle = 0;

      scratchProgress = { Wood: 0, Glass: 0, Rubber: 0, Iron: 0 };
      room.showHand(null);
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
  dressMatterBench(root,room);

  const wideNode = root.getObjectByName('WideBeaker');
  const narrowNode = root.getObjectByName('NarrowCup');
  const cubeNode = root.getObjectByName('SolidCube');

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(wideNode, 'wide', targets, partMap);
  room.preparePart(narrowNode, 'narrow', targets, partMap);
  room.preparePart(cubeNode, 'cube', targets, partMap);
  for(const [node,part] of [[wideNode,'wide'],[narrowNode,'narrow']]){
    const grip=node.getObjectByName(node.name+'Grip');
    room.addGrabHitbox(grip,.115,.145,.182,part,targets);
  }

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
  const saved=options.initialValue??{};
  let water=restorePour(saved);
  let stoneCup=['wide','narrow'].includes(saved.stoneCup)?saved.stoneCup:null;
  let observedCubeInCup = saved.observedCubeInCup===true;
  let observedPoured = saved.observedPoured===true;

  // 3D cup positions & tilt angles (Wide at x=-0.50, Narrow at x=+0.50)
  const cupHome = {
    wide: new THREE.Vector3(-0.50, 0.036, -0.04),
    narrow: new THREE.Vector3(0.50, 0.036, -0.04),
  };
  const cupPos = {
    wide: cupHome.wide.clone(),
    narrow: cupHome.narrow.clone(),
  };
  if (Array.isArray(saved.vesselX) && saved.vesselX.length===2 &&
      saved.vesselX.every(v=>Number.isFinite(v) && Math.abs(v)<=.91) &&
      saved.vesselX[1]-saved.vesselX[0]>.38){
    [cupPos.wide.x,cupPos.narrow.x]=saved.vesselX;
  }
  const cupAngleDeg = { wide: 0, narrow: 0 };
  let manualTiltOffset = 0, gripDrag = false, pourAnchor = null;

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
      volumes:[water.wide,water.narrow,water.spilled],
      vesselX:[cupPos.wide.x,cupPos.narrow.x],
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
        options.onHint?.('금색 손잡이를 상대 그릇 입구 가까이 올리고 더 들어 기울이세요. 그릇을 잡은 채 휠로도 기울일 수 있어요.');
      } else if (part === 'cube') {
        options.onHint?.('단단한 고체 블록을 들어 넓은 그릇이나 좁은 그릇에 넣어 모양과 수면 변화를 비교해 보세요.');
      }
    },
    onItemDown(picked, raycaster) {
      dragging = picked.part;
      gripDrag=picked.hit.object.name.endsWith('Grip') || picked.hit.object.parent?.name.endsWith('Grip');
      if(dragging!=='cube') {
        const sign=dragging==='wide'?-1:1;
        gripDrag ||= (picked.point.x-cupPos[dragging].x)*sign > (dragging==='wide'?.166:.106);
      }
      pourAnchor=null;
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
      manualTiltOffset = clamp(manualTiltOffset + Math.sign(deltaY)*8, 0, 92);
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
          const other=dragging==='wide'?'narrow':'wide';
          const x=clamp(dragHitTmp.x+dragOffset.x,-.91,.91);
          const y=clamp(dragHitTmp.y+dragOffset.y,.036,.96);
          const rim=cupPos[other].y+(other==='wide'?.38:.56);
          if(gripDrag && y>rim+.025 && !pourAnchor){
            pourAnchor={y:rim+.026};
            options.onHint?.('손잡이를 더 위로 올리면 기울고 내리면 물줄기가 멈춰요.');
          }
          if (pourAnchor) {
            manualTiltOffset=clamp((y-pourAnchor.y)*340,0,92);
            cupPos[dragging].y=pourAnchor.y;
          } else cupPos[dragging].y=y;
          // Below the rim the two vessels cannot pass through one another.
          const dir=dragging==='wide'?1:-1;
          cupPos[dragging].x=cupPos[dragging].y<rim && dir*(cupPos[other].x-x)<.377
            ? cupPos[other].x-dir*.377 : x;
          cupPos[dragging].z = -0.04;
        }
      }
    },
    onItemUp(cancelled) {
      if (cancelled && dragging==='cube') {
        cubeBody.setTranslation(cubeHome,true);cubeBody.setLinvel({x:0,y:0,z:0},true);
        emitState();
      } else if (dragging === 'cube') {
        const cp = cubeBody.translation();
        if (Math.hypot(cp.x - cupPos.wide.x, cp.z - cupPos.wide.z) < 0.162) {
          stoneCup = 'wide';
          cubeBody.setTranslation({ x: cupPos.wide.x, y: 0.11, z: cupPos.wide.z }, true);
          cubeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          emitState('넓은 그릇에 넣어도 고체의 모양은 그대로예요. 물이 있으면 눈금 변화를 확인하세요.');
        } else if (Math.hypot(cp.x - cupPos.narrow.x, cp.z - cupPos.narrow.z) < 0.089) {
          stoneCup = 'narrow';
          cubeBody.setTranslation({ x: cupPos.narrow.x, y: 0.11, z: cupPos.narrow.z }, true);
          cubeBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
          emitState('고체 블록을 좁은 그릇에 넣었어요! 그릇이 바뀌어도 고체의 모양과 크기는 변하지 않아요.');
        } else {
          emitState('블록은 실험판 위에 있어요. 그릇 입구 가운데로 옮겨 보세요.');
        }
      } else if (dragging === 'wide' || dragging === 'narrow') {
        const other=cupPos[dragging==='wide'?'narrow':'wide'];
        const side=dragging==='wide'?1:-1;
        const x=cancelled?cupHome[dragging].x:cupPos[dragging].x;
        const stop=side*(other.x-x)<.385?other.x-side*.385:x;
        cupPos[dragging].x=clamp(stop,-.91,.91);
        cupPos[dragging].y=.036;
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
    const wideWaterH = vesselLevel(dWideCm, TRANSFER_CUPS[0]);
    const narrowWaterH = vesselLevel(dNarrowCm, TRANSFER_CUPS[1]);

    if (dragging === 'wide' || dragging === 'narrow') {
      const isWide = dragging === 'wide';
      const other = isWide ? 'narrow' : 'wide';
      const dir = isWide ? 1 : -1;
      const otherRimY = cupPos[other].y + (other === 'wide' ? 0.38 : 0.56);
      const otherRadius = other === 'wide' ? 0.22 : 0.145;
      const otherWaterY = cupPos[other].y + 0.02 + (other === 'wide' ? wideWaterH : narrowWaterH);

      // The user controls tilt independently of alignment; an off-centre stream spills.
      const desiredTilt = stoneCup===dragging ? 0 : manualTiltOffset;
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
        water = advanceTransferPour(water, pose, dt);
        activePour = { ...traj, flowNorm };

        emitTick += dt;
        if (emitTick > 0.2) {
          emitTick = 0;
          emitState(
            !traj.hitsTarget
              ? '어이쿠! 물줄기가 그릇 입구를 벗어나 바닥에 흘렀어요. 입구 바로 위로 맞춰 부어 보세요!'
              : '물줄기가 다른 그릇으로 흐르며 모양과 수면 높이가 달라지고 있어요!',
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
    const wideH = vesselLevel(dWideNow, TRANSFER_CUPS[0]);
    const narrowH = vesselLevel(dNarrowNow, TRANSFER_CUPS[1]);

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
      observedPoured=observedCubeInCup=false;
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
    setCameraView(preset) {
      if (preset === 'front') {
        room.cameraRig.setView({ azimuth: 0, polar: 1.56, distanceRatio: 0.56, targetWorld: new THREE.Vector3(0, 0.30, -0.04) });
      } else if (preset === 'wide') {
        room.cameraRig.setView({ azimuth: 0, polar: 1.56, distanceRatio: 0.38, targetWorld: new THREE.Vector3(-0.50, 0.24, -0.04) });
      } else if (preset === 'narrow') {
        room.cameraRig.setView({ azimuth: 0, polar: 1.56, distanceRatio: 0.38, targetWorld: new THREE.Vector3(0.50, 0.32, -0.04) });
      } else {
        room.cameraRig.reset();
      }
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
  dressMatterBench(root,room);

  const cupNode = root.getObjectByName('InvertedCup');
  const paperNode = root.getObjectByName('PaperWad');
  const paperMats = [];
  const saved=options.initialValue??{};
  const paperHome=new THREE.Vector3(-1.005,.172,.066);
  const paperSeat=paperNode.position.clone();
  let installed=saved.paperInstalled===true || (saved.paperInstalled===undefined && (saved.seenTilted || saved.seenUpright));
  let holdingPaper=false, turning=false, throughMouth=false;
  function placePaper(inCup) {
    installed=Boolean(inCup);
    (installed?cupNode:root).add(paperNode);
    paperNode.position.copy(installed?paperSeat:paperHome);
  }
  placePaper(installed);
  paperNode?.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      paperMats.push(c.material);
    }
  });

  const targets = [];
  const partMap = {};
  room.preparePart(root, null, targets, partMap);
  room.preparePart(cupNode, 'cup', targets, partMap);
  if (cupNode) room.addGrabHitbox(cupNode, 0.235, 0.345, 0.235, 'cup', targets);

  room.preparePart(paperNode,'paper',targets,partMap);
  room.addGrabHitbox(paperNode,.25,.148,.18,'paper',targets);
  room.preparePart(root.getObjectByName('TiltGrip'),'grip',targets,partMap);
  room.addGrabHitbox(root.getObjectByName('TiltGrip'),.11,.12,.25,'grip',targets);

  // Enable world-space horizontal clipping AFTER preparePart so clippingPlanes stay live!
  room.renderer.localClippingEnabled = true;

  // World-space horizontal water-air boundary plane inside InvertedCup:
  // Keeps water strictly BELOW world y = waterWorldY (always horizontal under gravity!)
  const innerWaterClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.10);
  const innerAirClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.10);

  const innerWaterMat = new THREE.MeshStandardMaterial({
    color: '#2094d4',
    roughness: 0.08,
    metalness: 0.04,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    clippingPlanes: [innerWaterClip],
  });
  const innerWater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.119, 0.149, 0.326, 36, 1, false),
    innerWaterMat,
  );
  innerWater.visible = false;
  innerWater.renderOrder = 3;
  cupNode?.add(innerWater);

  // Subtle bright silvery air-pocket sheen ABOVE horizontal waterWorldY so air vs water boundary pops clearly!
  const innerAirMat = new THREE.MeshBasicMaterial({
    color: '#eefbff',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    clippingPlanes: [innerAirClip],
  });
  const innerAirPocket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.147, 0.322, 36, 1, true),
    innerAirMat,
  );
  innerAirPocket.visible = false;
  innerAirPocket.renderOrder = 3;
  cupNode?.add(innerAirPocket);

  // Crisp horizontal world-space water surface meniscus cap inside the cup (NEVER tilts with cup!)
  const innerMeniscus = new THREE.Mesh(
    new THREE.CircleGeometry(1, 36),
    new THREE.MeshBasicMaterial({
      color: '#a6ebff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  innerMeniscus.rotation.x = -PI / 2;
  innerMeniscus.visible = false;
  innerMeniscus.renderOrder = 4;
  room.scene.add(innerMeniscus);
  room.owned.push(innerMeniscus);

  // Pool of 14 real 3D buoyant air bubble spheres
  const bubbleGeo = new THREE.SphereGeometry(0.024, 14, 10);
  const bubbleMat = new THREE.MeshStandardMaterial({ color: '#e8fbff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.84 });
  const bubblePool = Array.from({ length: 14 }, () => {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.visible = false;
    b.renderOrder = 5;
    room.scene.add(b);
    room.owned.push(b);
    return b;
  });

  const paintBoard = room.createWallBoard(0, 1.56, -1.86, 3.15, 0.72);

  // Exact 1:1 geometric mapping between inverted-cup.js (halfHeight=19, rimRadius=25, CUP_WATERLINE=99)
  // and 3D InvertedCup (H_HALF=0.17m, R_MOUTH=0.165m, TANK_WATER_Y=0.62m, TANK_FLOOR_Y=0.042m)
  const TANK_WATER_Y = 0.62;
  const TANK_FLOOR_Y = 0.044;
  const TANK_HALF_W = 0.725;
  const H_HALF = 0.17;
  const R_MOUTH = 0.165;
  const SCALE_Y = H_HALF / 19; // exact 0.008947 m per board unit so 3D cup height matches 2D Boyle model 1:1!
  const boardToWorldX = (bx) => (bx - 50) * 0.024;
  const worldToBoardX = (wx) => clamp(50 + wx / 0.024, 20, 80);
  const boardToWorldY = (by) => TANK_WATER_Y - (by * 2 - CUP_WATERLINE) * SCALE_Y;
  const worldToBoardY = (wy) => ((TANK_WATER_Y - wy) / SCALE_Y + CUP_WATERLINE) / 2;

  // Rigid-body solid tank floor & glass wall collision constraint (cup rim can NEVER penetrate tank floor or walls!)
  function clampPoseTo3DTank(prev, next) {
    let p = clampCupAgainstRim(prev, next);
    const angle = clamp(p.angle, -48, 48);
    const rad = -(angle * PI) / 180;
    const lowestOffset = H_HALF * Math.cos(rad) + R_MOUTH * Math.abs(Math.sin(rad));
    const minWy = TANK_FLOOR_Y + lowestOffset + 0.004;
    const maxBy = worldToBoardY(minWy);
    const minBy = 15;
    let by = clamp(p.y, minBy, maxBy);
    let wy = boardToWorldY(by);
    let wx = boardToWorldX(p.x);
    if (wy - lowestOffset < 0.83) {
      const halfExtentX = R_MOUTH * Math.cos(rad) + H_HALF * Math.abs(Math.sin(rad));
      const limitX = Math.max(0.05, TANK_HALF_W - halfExtentX);
      wx = clamp(wx, -limitX, limitX);
    }
    return { x: worldToBoardX(wx), y: by, angle };
  }

  // Exact world-space horizontal cross-section [xMin, xMax] of the tilted tapered inner cup frustum at height yCut
  const INNER_CORNERS = [
    [-0.119, 0.162],
    [0.119, 0.162],
    [0.149, -0.162],
    [-0.149, -0.162],
  ];
  function innerHorizontalSpan(wx, wy, rad, yCut) {
    const c = Math.cos(rad), s = Math.sin(rad);
    const pts = INNER_CORNERS.map(([lx, ly]) => ({
      x: wx + lx * c - ly * s,
      y: wy + lx * s + ly * c,
    }));
    const xs = [];
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      if (Math.abs(a.y - b.y) < 1e-6) continue;
      if (yCut < Math.min(a.y, b.y) || yCut > Math.max(a.y, b.y)) continue;
      xs.push(a.x + ((b.x - a.x) * (yCut - a.y)) / (b.y - a.y));
    }
    if (xs.length < 2) return null;
    return [Math.min(...xs), Math.max(...xs)];
  }

  let airState = createAirCup({ pose: { x: 50, y: 20, angle: 0 },wet:!!(installed && saved.wet),
    seen:['upright','tilted'].filter(k=>k==='upright'?saved.seenUpright:saved.seenTilted) });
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
      paperInstalled:!!installed,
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
      if (!installed) options.onHint?.('왼쪽의 마른 종이를 컵 입구로 끌어 넣으세요.');
      else if (part==='grip') options.onHint?.('금색 손잡이를 위아래로 끌어 컵을 돌려 보세요.');
      else if (part === 'cup' || part==='paper') {
        options.onHint?.('거꾸로 세운 컵을 잡아 수직으로 물속에 눌러 넣거나, 기울여서 공기 방울이 빠지는 모습을 관찰해 보세요! (휠/슬라이더로 기울기 조절)');
      }
    },
    onItemDown(picked) {
      if (!installed) {
        holdingPaper=picked.part==='paper';
        throughMouth=false;
        options.onHint?.('마른 종이를 먼저 거꾸로 놓인 컵의 입구로 가져가세요.');
        return;
      }
      turning=picked.part==='grip';
      draggingCup = !turning;
      return { mode: 'item', cursor: 'grab' };
    },
    onItemMove(raycaster,event,dx,dy) {
      if (holdingPaper && raycaster.ray.intersectPlane(dragPlane,dragHit)) {
        const x=clamp(dragHit.x,-1.2,1.2), y=clamp(dragHit.y,.08,1.55);
        const p=paperNode.position, c=cupNode.position;
        const atLip=c.y-.17;
        if (y<atLip) throughMouth=false;
        if (p.y<=atLip && y>=atLip && y!==p.y)
          throughMouth=Math.abs(p.x+(x-p.x)*(atLip-p.y)/(y-p.y)-c.x)<.13;
        if (Math.abs(x-c.x)>.137) throughMouth=false;
        p.set(x, y, -.08);
        return;
      }
      if (turning) {
        targetPose=clampPoseTo3DTank(airState.pose,{...targetPose,angle:targetPose.angle+dy*.76});
        emitState();
        return;
      }
      if (!draggingCup) return;
      if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
        const raw = {
          x: worldToBoardX(dragHit.x),
          y: worldToBoardY(dragHit.y),
          angle: targetPose.angle,
        };
        targetPose = clampPoseTo3DTank(airState.pose, raw);
      }
    },
    onItemWheel(deltaY) {
      if (!draggingCup) return false;
      const nextAngle = clamp(targetPose.angle + (deltaY > 0 ? 6 : -6), -48, 48);
      targetPose = clampPoseTo3DTank(airState.pose, { ...targetPose, angle: nextAngle });
      emitState();
      return true;
    },
    onItemUp(cancelled) {
      if (holdingPaper) {
        const p=paperNode.position,c=cupNode.position;
        const fits=!cancelled && paperFits(p.x-c.x,p.y-c.y,throughMouth);
        placePaper(fits);
        options.onHint?.(fits?'종이가 컵 안에 고정됐어요. 컵을 물속에 넣었다 꺼내세요.':'종이를 컵 입구 가까이 가져가 놓으세요.');
      }
      turning=holdingPaper=false;
      draggingCup = false;
      room.showHand(null);
      emitState();
    },
  });

  let raf = 0;
  let lastNow = performance.now();
  let lastSeenLen = 0;
  let lastWet = false;
  let lastAirPct = 100;

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    // Enforce exact 3D solid tank floor & glass wall collision BEFORE advancing Boyle's-law air pocket physics!
    const clamped = clampPoseTo3DTank(airState.pose, targetPose);
    targetPose = clamped;
    if (installed) airState = advanceAirCup(airState, clamped, dt);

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

    // Physically accurate HORIZONTAL water-air interface inside the inverted cup (always level under gravity!)
    const lowestRimY = wy - (H_HALF * Math.cos(rad) + R_MOUTH * Math.abs(Math.sin(rad)));
    if (airState.waterline !== null && lowestRimY < TANK_WATER_Y) {
      const waterWorldY = clamp(
        TANK_WATER_Y - (airState.waterline - CUP_WATERLINE) * SCALE_Y,
        lowestRimY + 0.002,
        TANK_WATER_Y,
      );
      innerWaterClip.constant = waterWorldY;
      innerAirClip.constant = -waterWorldY;
      const waterRise = waterWorldY - lowestRimY;
      innerWater.visible = waterRise > 0.004;
      innerAirPocket.visible = airState.airFraction > 0.03;

      const span = innerHorizontalSpan(wx, wy, rad, waterWorldY);
      if (span && span[1] - span[0] > 0.015 && waterRise > 0.004) {
        const midX = (span[0] + span[1]) * 0.5;
        const halfX = (span[1] - span[0]) * 0.5;
        const localY = -(midX - wx) * Math.sin(rad) + (waterWorldY - wy) * Math.cos(rad);
        const rLocal = 0.149 + (0.119 - 0.149) * clamp((localY + 0.162) / 0.324, 0, 1);
        innerMeniscus.visible = true;
        innerMeniscus.position.set(midX, waterWorldY, -0.08);
        innerMeniscus.scale.set(halfX * 0.985, rLocal * 0.96, 1);
      } else {
        innerMeniscus.visible = false;
      }
    } else {
      innerWater.visible = false;
      innerAirPocket.visible = false;
      innerMeniscus.visible = false;
    }

    // Render live rising 3D bubbles escaping from the highest edge of the tilted rim!
    const rimDir = rad >= 0 ? 1 : -1;
    const highRimX = wx + rimDir * R_MOUTH * Math.cos(rad) + H_HALF * Math.sin(rad);
    const highRimY = wy + rimDir * R_MOUTH * Math.sin(rad) - H_HALF * Math.cos(rad);
    bubblePool.forEach((b, i) => {
      const src = airState.bubbles[i];
      if (!src) { b.visible = false; return; }
      b.visible = true;
      const rise = src.age * 0.52;
      const bx = highRimX + rimDir * 0.018 + Math.sin(src.age * 14 + i) * 0.018;
      const by = clamp(highRimY + rise, TANK_FLOOR_Y + 0.02, TANK_WATER_Y - 0.015);
      b.position.set(bx, by, -0.08 + Math.cos(src.age * 10 + i) * 0.02);
      b.scale.setScalar(0.75 + (i % 3) * 0.25);
    });

    const curAirPct = Math.round(airState.airFraction * 100);
    if (airState.seen.length !== lastSeenLen || airState.wet !== lastWet || Math.abs(curAirPct - lastAirPct) >= 5) {
      const seenOrWetChanged = airState.seen.length !== lastSeenLen || airState.wet !== lastWet;
      lastSeenLen = airState.seen.length;
      lastWet = airState.wet;
      lastAirPct = curAirPct;
      if (seenOrWetChanged && airState.wet && airState.trial) {
        emitState('공기가 방울로 빠져나가며 물이 컵 안으로 수평하게 차올라 종이가 젖었어요! 컵을 물 밖으로 꺼내 기록을 마치세요.');
      } else if (seenOrWetChanged && airState.wet && !airState.trial && !airState.seen.includes('upright')) {
        emitState('젖은 종이를 확인했어요. 새 종이를 꺼내 다시 넣고 수직으로 비교하세요.');
      } else if (seenOrWetChanged && airState.seen.includes('upright') && !airState.seen.includes('tilted')) {
        emitState('수직 실험 성공! 컵 속 공기가 자리를 차지해 종이가 마른 채 남았어요. 이번엔 물속에서 컵을 기울여 보세요!');
      } else if (seenOrWetChanged && airState.seen.includes('upright') && airState.seen.includes('tilted')) {
        emitState('두 실험 모두 완료! 눈에 보이지 않는 공기도 공간을 차지한다는 것을 직접 확인했어요!');
      } else {
        emitState();
      }
    }

    paintBoard(
      `${installed}|${Math.round(airState.airFraction * 100)}|${airState.wet}|${Math.round(targetPose.angle)}|${airState.seen.join(',')}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `보이지 않는 공기 실험 (${airState.seen.length}/2 관찰 완료)`,
          [
            `컵 기울기: ${Math.round(targetPose.angle)}°  |  컵 속 공기: ${Math.round(airState.airFraction * 100)}%  |  종이: ${!installed?'넣기 전':airState.wet ? '젖음' : '마름'}`,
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
      if (!installed) { emitState('마른 종이를 먼저 넣으세요.');return; }
      targetPose = clampPoseTo3DTank(airState.pose, { ...targetPose, angle: clamp(Number(deg), -48, 48) });
      emitState();
    },
    freshPaper() {
      placePaper(false);
      turning=holdingPaper=draggingCup=false;
      targetPose = { x: 50, y: 20, angle: 0 };
      airState = createAirCup({ pose: targetPose, wet: false, seen: airState.seen });
      lastWet = false;
      emitState('새 종이를 왼쪽에 꺼냈어요. 입구에 다시 넣으세요.');
    },
    resetApparatus() {
      placePaper(false);
      turning=holdingPaper=draggingCup=false;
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
  dressMatterBench(root,room);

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
  if (boxNode) {
    room.preparePart(boxNode, 'box', targets, partMap);
  }

  // Crisp visual distinction for mounted Rubber (matte charcoal) & Glass (icy sky) pads
  if (mountedFoot.Rubber) {
    mountedFoot.Rubber.traverse((c) => {
      if (c.isMesh && c.material) { c.material.color.setHex(0x1f2228); c.material.roughness = 0.92; c.material.needsUpdate = true; }
    });
  }
  if (mountedFoot.Glass) {
    mountedFoot.Glass.traverse((c) => {
      if (c.isMesh && c.material) { c.material.color.setHex(0x9be7f5); c.material.opacity = 0.55; c.material.transparent = true; c.material.needsUpdate = true; }
    });
  }

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addTableBounds(world, 2.3, 1.3);
  // Ramp base stand collider
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.88, 0.0175, 0.31).setTranslation(0, 0.0175, -0.16).setFriction(0.6));

  // Real Kinematic Rapier 3D Ramp Body (pivots around right hinge (0.80, 0.055, -0.16))
  const PIVOT_X = 0.80, PIVOT_Y = 0.055, RAMP_Z = -0.16;
  const START_DIST = 1.18;
  const rampBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(PIVOT_X, PIVOT_Y, RAMP_Z),
  );
  // RampDeck collider (friction=1.0 with Multiply combine rule -> effective Coulomb mu === boxCollider.friction!)
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.82, 0.018, 0.28)
      .setTranslation(-0.80, 0.018, 0)
      .setFriction(1.0)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
      .setRestitution(0.02),
    rampBody,
  );
  // Red RampBumper stopper collider at lower right end of ramp
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.0225, 0.075, 0.28)
      .setTranslation(-0.01, 0.09, 0)
      .setFriction(0.5)
      .setRestitution(0.14),
    rampBody,
  );
  // Upper-left lip stopper so box never falls off upper end
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.02, 0.07, 0.28)
      .setTranslation(-1.62, 0.085, 0)
      .setFriction(0.4)
      .setRestitution(0.08),
    rampBody,
  );

  // Real Dynamic Rapier 3D Rigid Body for SpecimenBox (true gravity, normal force, Coulomb static/kinetic friction, bumper impact!)
  const boxBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(PIVOT_X - START_DIST, PIVOT_Y + 0.036 + 0.152, RAMP_Z)
      .setLinearDamping(0.08)
      .setAngularDamping(2.5)
      .enabledTranslations(true, true, false)
      .enabledRotations(false, false, true),
  );
  let boxCollider = null;
  function rebuildBoxCollider(mu, hasFoot) {
    if (boxCollider) world.removeCollider(boxCollider, true);
    const halfH = hasFoot ? 0.161 : 0.150;
    const offsetY = hasFoot ? -0.011 : 0.0;
    boxCollider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.19, halfH, 0.16)
        .setTranslation(0, offsetY, 0)
        .setDensity(1.4)
        .setFriction(mu)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
        .setRestitution(0.02),
      boxBody,
    );
  }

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
  let currentRampDeg = rampDeg;
  let testedSlide = init.testedSlide===true && init.ready===true && rampDeg>=30;
  let stableSeconds = 0, rampGrab = null;
  const handle=root.getObjectByName('RampGrip');
  room.preparePart(handle,'ramp',targets,partMap);
  room.addGrabHitbox(handle,.153,.143,.13,'ramp',targets);
  for(const [kind,parts] of [['win',mountedWin],['foot',mountedFoot]]) {
    for(const [id,obj] of Object.entries(parts)) {
      obj.traverse(child=>{ if(child.isMesh) child.userData.part='mounted:'+kind+':'+id; });
    }
  }
  function syncFittings(){
    for(const [id,obj] of Object.entries(partNodes)){
      const [kind,key]=id.split(':');
      const mounted=kind==='win'?mountedWin[key]:mountedFoot[key];
      const inUse=key===(kind==='win'?windowId:footId);
      obj.visible=!inUse;
      mounted.visible=inUse;
      obj.traverse(child=>child.layers.set(inUse?1:0));
      mounted.traverse(child=>child.layers.set(inUse?0:1));
      if(partBodies[id].isEnabled()===inUse)partBodies[id].setEnabled(!inUse);
    }
  }
  function restartTest(){
    stableSeconds=0;
    testedSlide=false;
  }
  let draggingId = null;
  let bumperHitPlayed = false;
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.34);
  const boxDragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -RAMP_Z);
  const dragTarget = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  const dragHitTmp = new THREE.Vector3();

  function placeBoxAtRampStart(deg = currentRampDeg) {
    const theta = (deg * PI) / 180;
    const deckH = 0.036 + (footId ? 0.174 : 0.152);
    const bx = PIVOT_X - START_DIST * Math.cos(theta) + deckH * Math.sin(theta);
    const by = PIVOT_Y + START_DIST * Math.sin(theta) + deckH * Math.cos(theta);
    boxBody.wakeUp();
    boxBody.setTranslation({ x: bx, y: by, z: RAMP_Z }, true);
    boxBody.setRotation({ x: 0, y: 0, z: Math.sin(-theta / 2), w: Math.cos(-theta / 2) }, true);
    boxBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    boxBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    bumperHitPlayed = false;
  }

  function syncBoxPhysicsMaterial() {
    const ev = evaluateDesignBox({ windowId, footId, rampDeg });
    rebuildBoxCollider(ev.mu, Boolean(footId));
  }
  syncBoxPhysicsMaterial();
  placeBoxAtRampStart(currentRampDeg);

  function computeSlidMeters() {
    const theta = (currentRampDeg * PI) / 180;
    const bp = boxBody.translation();
    const distFromPivot = (PIVOT_X - bp.x) * Math.cos(theta) + (bp.y - PIVOT_Y) * Math.sin(theta);
    return clamp(START_DIST - distFromPivot, 0, 0.96);
  }

  function emitState(hintMsg) {
    const ev = evaluateDesignBox({ windowId, footId, rampDeg });
    syncFittings();
    const slidM = computeSlidMeters();
    const ready = ev.ideal && testedSlide && !ev.slidesAtRamp && slidM<.055 && rampDeg>=30;
    options.onChange?.({
      windowId,
      footId,
      rampDeg,
      transparent: ev.transparent,
      slidesAtRamp: ev.slidesAtRamp,
      criticalDeg: ev.criticalDeg,
      slidCm: Math.round(slidM * 100),
      testedSlide,
      ready,
    });
    if (hintMsg) options.onHint?.(hintMsg);
  }

  const unbind = bindPointerController(canvas, room.cameraRig, targets, {
    onHandMode: options.onHandMode,
    onHover(part) {
      room.setHighlights(partMap, part);
      if(part==='ramp') options.onHint?.('금색 손잡이를 위아래로 끌어 판을 올리거나 내리세요.');
      else if(part?.startsWith('mounted:')) options.onHint?.('장착한 부품을 잡으면 다시 뺄 수 있어요.');
      else if (part === 'box') {
        options.onHint?.('표본 관찰 상자를 직접 들어 경사판 위쪽에 올려놓아 미끄럼을 다시 시험할 수 있어요!');
      } else if (part?.startsWith('win:')) {
        const w = DESIGN_WINDOWS.find((x) => x.id === part.slice(4));
        options.onHint?.(`${w.label}을(를) 들어 관찰 상자 앞쪽에 붙여 안쪽 표본이 보이는지 확인해 보세요!`);
      } else if (part?.startsWith('foot:')) {
        const f = DESIGN_FEET.find((x) => x.id === part.slice(5));
        options.onHint?.(`${f.label}을(를) 들어 관찰 상자 바닥에 붙인 뒤 경사판을 기울여 미끄럼을 시험해 보세요!`);
      }
    },
    onItemDown(picked, raycaster) {
      if(picked.part==='ramp'){
        rampGrab=rampDeg;
        return;
      }
      if(picked.part.startsWith('mounted:')){
        const id=picked.part.slice(8);
        const mounted=partBodies[id];
        const center=boxBody.translation();
        if(id.startsWith('win:'))windowId=null;
        else {footId=null;syncBoxPhysicsMaterial();}
        restartTest();
        emitState('부품을 뺐어요. 앞쪽에 놓거나 다른 부품을 골라 보세요.');
        mounted.setTranslation({x:center.x,y:center.y+.15,z:center.z+.19},true);
        mounted.setLinvel({x:0,y:0,z:0},true);
        picked.part=id;
      }
      if (picked.part === 'box') {
        restartTest();
        emitState();
        draggingId = 'box';
        boxBody.wakeUp();
        const bp = boxBody.translation();
        dragTarget.set(bp.x, Math.max(bp.y, 0.35), RAMP_Z);
        if (raycaster?.ray?.intersectPlane(boxDragPlane, dragHitTmp)) {
          dragOffset.set(bp.x - dragHitTmp.x, bp.y - dragHitTmp.y, 0);
        } else {
          dragOffset.set(0, 0, 0);
        }
        return { mode: 'item', cursor: 'grab' };
      }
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
      if(rampGrab!==null && raycaster.ray.intersectPlane(boxDragPlane,dragHitTmp)){
        const angle=Math.atan2(dragHitTmp.y-PIVOT_Y,PIVOT_X-dragHitTmp.x)*180/PI;
        rampDeg=clamp(Math.round(angle),0,35);
        restartTest();
        emitState();
        return;
      }
      if (!draggingId) return;
      if (draggingId === 'box') {
        if (raycaster.ray.intersectPlane(boxDragPlane, dragHitTmp)) {
          const tx = clamp(dragHitTmp.x + dragOffset.x, -0.68, 0.56);
          const theta = (currentRampDeg * PI) / 180;
          const minDeckY = PIVOT_Y + Math.max(0, PIVOT_X - tx) * Math.sin(theta) + 0.24;
          const ty = clamp(dragHitTmp.y + dragOffset.y, minDeckY, 1.15);
          dragTarget.set(tx, ty, RAMP_Z);
        }
        return;
      }
      if (raycaster.ray.intersectPlane(dragPlane, dragHitTmp)) {
        dragTarget.x = clamp(dragHitTmp.x + dragOffset.x, -1.25, 1.25);
        dragTarget.z = clamp(dragHitTmp.z + dragOffset.z, -0.45, 0.85);
        dragTarget.y = 0.34;
      }
    },
    onItemUp(cancelled) {
      if(rampGrab!==null) {
        if(cancelled)rampDeg=rampGrab;
        rampGrab=null;
        emitState();
        return;
      }
      if (draggingId === 'box') {
        bumperHitPlayed = false;
        draggingId = null;
        room.showHand(null);
        emitState();
        return;
      }
      if (draggingId && partBodies[draggingId]) {
        const bp = partBodies[draggingId].translation();
        const boxPos = boxBody.translation();
        const nearBox = !cancelled && Math.abs(bp.x-boxPos.x)<.265 &&
          Math.abs(bp.z-boxPos.z)<.32 && Math.abs(bp.y-boxPos.y)<.34;
        if (nearBox) {
          restartTest();
          if (draggingId.startsWith('win:')) {
            windowId = draggingId.slice(4);
            const w = DESIGN_WINDOWS.find((x) => x.id === windowId);
            emitState(`창문에 '${w.label}'을(를) 장착했어요! ${w.visibilityText}`);
          } else if (draggingId.startsWith('foot:')) {
            footId = draggingId.slice(5);
            syncBoxPhysicsMaterial();
            placeBoxAtRampStart(currentRampDeg);
            const f = DESIGN_FEET.find((x) => x.id === footId);
            emitState(`바닥에 '${f.label}'을(를) 장착했어요! 이제 경사판을 30°까지 기울여 미끄러지는지 시험해 보세요.`);
          }
        } else options.onHint?.('부품이 상자에 닿지 않았어요. 판을 평평하게 한 뒤 다시 놓으세요.');
        {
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

  function applyStepForces() {
    boxBody.resetForces(true);
    boxBody.resetTorques(true);
    Object.values(partBodies).forEach((b) => { b.resetForces(true); b.resetTorques(true); });

    // Smoothly tilt Kinematic Rapier RampBody with gentle ease-out (zero upward launch impulse!)
    const diff = rampDeg - currentRampDeg;
    if (Math.abs(diff) > 0.005) {
      const rateDegPerSec = clamp(diff * 4.2, -24, 24);
      currentRampDeg += rateDegPerSec * STEP;
      if (Math.abs(rampDeg - currentRampDeg) < 0.02) currentRampDeg = rampDeg;
      boxBody.wakeUp();
    }
    const theta = (currentRampDeg * PI) / 180;
    const qRamp = { x: 0, y: 0, z: Math.sin(-theta / 2), w: Math.cos(-theta / 2) };
    rampBody.setNextKinematicTranslation({ x: PIVOT_X, y: PIVOT_Y, z: RAMP_Z });
    rampBody.setNextKinematicRotation(qRamp);

    if (draggingId === 'box') {
      pullBodyToward(boxBody, dragTarget, 18, 5.2);
      const qCur = boxBody.rotation();
      const curAngle = 2 * Math.atan2(qCur.z, qCur.w);
      boxBody.setAngvel({ x: 0, y: 0, z: (-theta - curAngle) * 10 }, true);
    } else if (draggingId && partBodies[draggingId]) {
      pullBodyToward(partBodies[draggingId], dragTarget, 18, 6.0);
      dampBodyUpright(partBodies[draggingId], 0);
    }
  }

  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (draggingId === 'box') {
      const bp = boxBody.translation();
      room.showHand({ pose: 'grab', x: bp.x + 0.04, y: bp.y + 0.16, z: bp.z + 0.14, pitch: -0.32, yaw: 0.10 });
    } else if (draggingId && partBodies[draggingId]) {
      const bp = partBodies[draggingId].translation();
      room.showHand({ pose: 'grab', x: bp.x + 0.04, y: bp.y + 0.08, z: bp.z + 0.12, pitch: -0.32, yaw: 0.12 });
    }
    winGhost.visible = Boolean(draggingId?.startsWith('win:'));
    footGhost.visible = Boolean(draggingId?.startsWith('foot:'));

    accum += dt;
    while (accum >= STEP) {
      applyStepForces();
      world.step();
      accum -= STEP;
    }

    // Sync 3D meshes directly to live Rapier rigid bodies!
    const theta = (currentRampDeg * PI) / 180;
    if (rampPivot) rampPivot.rotation.z = -theta;
    if (boxNode) syncMeshToBody(boxNode, boxBody);
    Object.keys(partBodies).forEach((id) => syncMeshToBody(partNodes[id], partBodies[id]));

    const ev = evaluateDesignBox({ windowId, footId, rampDeg });
    const slidM = computeSlidMeters();
    const curSlidCm = Math.round(slidM * 100);
    let contact=false;
    world.contactPair(boxCollider,rampBody.collider(0),manifold=>{if(manifold.numSolverContacts())contact=true;});
    const v=boxBody.linvel();
    const stable=ev.ideal && !draggingId && rampGrab===null && rampReadingValid({
      contact,angle:currentRampDeg,target:rampDeg,slide:slidM,speed:Math.hypot(v.x,v.y,v.z)
    });
    stableSeconds=stable ? stableSeconds+dt : 0;
    if(stableSeconds>=.4 && !testedSlide) {
      testedSlide=true;
      emitState('투명한 창으로 표본이 보이고 경사판 위에서 상자가 멈춰 있어요.');
    }
    if (curSlidCm >= 86 && !bumperHitPlayed && draggingId !== 'box') {
      bumperHitPlayed = true;
      playMaterialTapSound(220, 0, false);
    }
    if (Math.abs(curSlidCm - lastEmittedSlidCm) >= 8 || (curSlidCm >= 88 && lastEmittedSlidCm < 88)) {
      lastEmittedSlidCm = curSlidCm;
      emitState();
    }

    paintBoard(
      `${windowId}|${footId}|${Math.round(currentRampDeg)}|${curSlidCm}|${testedSlide}`,
      (ctx, w, h) => {
        drawBoard(
          ctx,
          w,
          h,
          `표본 관찰 상자 설계 · 경사각 ${Math.round(currentRampDeg)}°`,
          [
            `창문: ${ev.window ? ev.window.label : '비어 있음'}  |  받침: ${ev.foot ? ev.foot.label : '없음'}`,
            slidM > 0.08 ? `경사 시험: 실제 중력으로 미끄러져 내려왔어요! (${curSlidCm} cm)` : testedSlide && ev.ideal && currentRampDeg >= 29.9 ? `안쪽이 보이고 ${Math.round(currentRampDeg)}° 경사에서 상자가 멈춰 있어요.` : '부품을 상자에 끌어다 붙이고 경사각을 올려 시험해 보세요.',
          ],
          testedSlide && ev.ideal && !ev.slidesAtRamp && currentRampDeg >= 29.9 ? '#2f7a52' : '#277294',
        );
      },
    );

    room.renderer.render(room.scene, room.camera);
  }

  emitState();
  raf = requestAnimationFrame(animate);

  return {
    setRampDeg(deg) {
      const next = clamp(Number(deg), 0, 35);
      restartTest();
      rampDeg = next;
      if (next <= 1) {
        currentRampDeg = 0;
        placeBoxAtRampStart(0);
      } else if (computeSlidMeters() > 0.45 && next < currentRampDeg) {
        placeBoxAtRampStart(next);
      }
      emitState('경사판이 움직이는 동안 상자의 위치를 관찰하세요.');
    },
    resetApparatus() {
      rampGrab=null;
      restartTest();
      windowId = null;
      footId = null;
      rampDeg = 0;
      currentRampDeg = 0;
      testedSlide = false;
      draggingId = null;
      room.showHand(null);
      syncBoxPhysicsMaterial();
      placeBoxAtRampStart(0);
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
