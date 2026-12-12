import { dress } from './wildlife.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';
// Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 1 Unit 4 (`g3-1-life-cycles`, 생물의 한살이).
// Uses verified createLabCameraRig(canvas, envelope, ...) framing, Blender 3D hand contact,
// Rapier 3D rigid-body physics for draggable instruments, and Grade 3 appropriate units (°C, 일, cm, 알, 시간).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  advanceTerrarium, canClassify, findBed, fallHeight, seasonRecordsReady,
  BUTTERFLY_STAGES,
  NURSERY_ANIMALS,
  evaluateGreenhouseSeasons,
  evaluateGrowthChamber,
  evaluateNurseryAnimal,
  evaluateSeedDishes,
} from '../physics/lifeCycles3d.js';
import { refineSpecimens } from './lifeCyclesDetails.js';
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
  key.shadow.mapSize.set(1024, 1024);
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

  function createPlaque(text, bg, x, y, z, w = 0.66, h = 0.17, rotX = -0.22) {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 88;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);

    let previous;
    function draw(label, color) {
      if (previous === label + color) return;
      previous = label + color;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 320, 88);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, 310, 78);
      ctx.fillStyle = '#ffffff';
      ctx.font = label.length > 8 ? 'bold 26px "Malgun Gothic", sans-serif' : 'bold 38px "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 160, 45, 295);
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

  return { renderer, scene, camera, cameraRig, ownedTex, createWallBoard, createPlaque, preparePart, setHighlights, showHand, dispose };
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
    const hits = raycaster.intersectObjects(targets, false).filter(hit => {
      for (let n = hit.object; n; n = n.parent) if (!n.visible) return false;
      return true;
    });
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
      cameraRig.orbitBy(dx, dy);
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
    if (mode === 'item') {
      if (e.type === 'pointerup') onMove(e);
      handlers.onItemUp?.(e.type !== 'pointerup');
    }
    activeId = null;
    mode = null;
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    updateCursor(hoveredPart ? (handlers.hoverCursor?.(hoveredPart) ?? 'hover') : 'idle');
  }

  function onWheel(e) {
    e.preventDefault();
    cameraRig.zoomBy(e.deltaY);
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
  ctx.font = 'bold 31px "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#1b3a30';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 30, 110 + idx * 44, w - 60);
  });
}


// All pointer targets are projected onto the actual receiving surface. The
// instrument tip is constrained above this point until the pointer is released.
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const sides = ['왼쪽', '오른쪽'];
const brass = '#be8f46';

async function setup(canvas, options, name, height, tilt) {
  await initializePhysics();
  const room = await createObservatoryRoom(canvas, new THREE.Box3(V(-1.4,0,-0.55), V(1.4,height,0.96)), {
    direction: V(0,tilt,7), padding: 1.04,
  });
  const root = (await loader.loadAsync('/models/g3-life-' + name + '.glb')).scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));
  const get = id => root.getObjectByName(id);
  refineSpecimens(name, get);
  const living=name==='butterfly' ? [dress(get('StageLarva'),'larva'),dress(get('StageButterfly'),'butterfly')]
    :name==='animals' ? [dress(get('Frog_Stage3'),'frog')] : [];
  const targets = [], partMap = {};
  const world = new RAPIER.World({x:0, y:-9.81, z:0});
  addTableBounds(world, 2.4, 1.55);
  const hint = text => options.onHint?.(text);
  const paint = room.createWallBoard(-0.33, height - (name==='seeds' ? 0.69 : 0.54), -1.84, 2.95, 0.65);
  const board = (title, a, b) => paint(title + a + b, (ctx,w,h) => drawWallBoardText(ctx,w,h,title,[a,b]));
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.073,0.087,36),
    new THREE.MeshBasicMaterial({color:brass, side:THREE.DoubleSide, depthTest:false}));
  halo.renderOrder = 8;
  halo.visible = false;
  root.add(halo);
  const parts = {};
  let active, raf, unbind, preview, lastTime = performance.now(), accum = 0;
  const aim = V(0,0,0);
  function tool(id, home, radius, halfHeight) {
    const mesh = get(id);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setLinearDamping(1.5));
    world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight,radius).setFriction(0.7).setRestitution(0.08),body);
    const rotation = mesh.quaternion.clone();
    function place(pos, euler) {
      body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      body.setTranslation(pos,true);
      body.setRotation(euler ? new THREE.Quaternion().setFromEuler(euler) : rotation,true);
      syncMeshToBody(mesh,body);
    }
    function park() {
      place(home);
      body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      body.setLinvel({x:0,y:0,z:0},true);
    }
    park();
    return {place,park,mesh,step:()=>syncMeshToBody(mesh,body)};
  }

  // Render a second view of the actual specimen, without enlarging the model.
  function loupe(subject, instrument) {
    const target = new THREE.WebGLRenderTarget(280,280);
    const camera = new THREE.PerspectiveCamera(30,1,0.01,5);
    const rim = new THREE.Mesh(new THREE.CircleGeometry(0.098,64),new THREE.MeshBasicMaterial({color:brass,depthTest:false}));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.091,64),new THREE.MeshBasicMaterial({map:target.texture,depthTest:false,toneMapped:false}));
    rim.renderOrder = 9;
    lens.renderOrder = 10;
    rim.add(lens);
    rim.position.set(-0.36,0.018,-1);
    room.camera.add(rim);
    room.scene.add(room.camera);
    preview = {
      draw() {
        rim.visible = false;
        const focus = subject();
        if (!focus || active) return;
        const [center, width] = focus;
        camera.position.copy(center).addScaledVector(V(0.2,0.91,1).normalize(), width / 0.536);
        camera.lookAt(center);
        const frame = ['TopFront','TopLeft','TopRight','TopScreen'].map(get).filter(Boolean);
        frame.forEach(n=>{n.visible=false;});
        instrument.visible = false;
        room.renderer.setRenderTarget(target);
        room.renderer.render(room.scene,camera);
        room.renderer.setRenderTarget(null);
        frame.forEach(n=>{n.visible=true;});
        instrument.visible = true;
        rim.visible = true;
      },
      dispose() {
        target.dispose();
        for (const n of [rim,lens]) {n.material.dispose(); n.geometry.dispose();}
      },
    };
  }

  function bind(objects, instrument, frame) {
    room.preparePart(root,null,targets,partMap);
    for (const [id,spec] of Object.entries(objects)) {
      parts[id] = spec;
      room.preparePart(get(id),id,targets,partMap);
    }
    unbind = bindPointerController(canvas,room.cameraRig,targets,{
      onHandMode: options.onHandMode,
      onHover(id) {
        room.setHighlights(partMap,id);
        if (id) hint(parts[id].tip);
      },
      onItemDown({part}) {
        active = parts[part];
        active.start?.();
        halo.visible = false;
        return {mode:'item',cursor:'grab'};
      },
      onItemMove({ray}) {
        if (!active) return;
        const {y,z} = active;
        const plane = z == null ? new THREE.Plane(V(0,1,0),-y) : new THREE.Plane(V(0,0,1),-z);
        if (!ray.intersectPlane(plane,aim)) {halo.visible = false; return;}
        aim.clamp(V(-2,-0.3,-1.4),V(2,2.2,1.5));
        const valid = active.hit(aim);
        halo.position.copy(aim);
        halo.rotation.x = z == null ? -PI/2 : 0;
        halo.visible = true;
        halo.material.color.set(valid >= 0 ? '#22d591' : '#ed844c');
        active.move(aim);
        room.showHand({pose:'grab',x:aim.x+0.09,y:aim.y+(z == null ? 0.45 : 0.14),z:aim.z+0.16,pitch:-0.45});
      },
      onItemUp(cancelled) {
        const part = active;
        active = null;
        room.showHand(null);
        const valid = !cancelled && halo.visible;
        halo.visible = false;
        part?.release(valid ? part.hit(aim) : -1, aim.clone());
      },
    });
    function animate(now) {
      raf = requestAnimationFrame(animate);
      const dt = Math.max(0,Math.min(0.1,(now-lastTime)/1000));
      lastTime = now;
      accum += dt;
      while (accum >= STEP) { world.step(); accum -= STEP; }
      instrument.step();
      frame(dt, now/1000);
      living.forEach(step=>step(now/1000));
      preview?.draw();
      room.renderer.render(room.scene, room.camera);
    }
    raf = requestAnimationFrame(animate);
  }
  function controls(api) {
    return {
      ...api,
      resetApparatus() {
        active = null;
        halo.visible = false;
        room.showHand(null);
        api.resetApparatus();
      },
      resetCamera: () => room.cameraRig.reset(),
      dispose() {
        cancelAnimationFrame(raf);
        unbind();
        preview?.dispose();
        world.free();
        room.dispose([root]);
      },
    };
  }
  return {root,get,tool,bind,controls,hint,board,loupe,plaque:room.createPlaque};
}


export async function mountButterfly3D(canvas, options = {}) {
  const {get,tool,bind,controls,hint,board,loupe} = await setup(canvas, options, 'butterfly', 1.83, 3.2);
  const stages = ['StageEggs','StageLarva','StagePupa','StageButterfly'].map(get);
  const [,stageLarva,stagePupa,stageButterfly] = stages;
  const stageEggs = stages[0];
  const wingL = get('BfWingPivot_L'), wingR = get('BfWingPivot_R');
  const larvaSegs = Array.from({length:8}, (_,i)=>get('LarvaSeg_'+i));
  const baseBfPos = stageButterfly.position.clone();
  const mag = tool('Magnifier',V(0.78,0.03,0.48),0.14,0.009);
  const init = options.initialValue || {};
  let tempC = init.tempC ?? 20;
  let attached = !!init.attached, running = false, saveTimer = 0;
  let cur = advanceTerrarium(init.development || {},0,tempC);
  const observed = new Set(init.observedStages || []);
  function dock() {
    mag.place(V(-0.45,0.67,0.46), new THREE.Euler(PI/2,0,0));
    attached = true;
    observed.add(cur.stageIndex);
  }
  if (attached) dock();
  function emit(msg) {
    options.onChange?.({
      attached, tempC, days:+cur.days.toFixed(1), stageIndex:cur.stageIndex, stageName:cur.stage.label,
      development:{days:cur.days,degreeDays:cur.degreeDays,dates:cur.dates},
      observedStages:[...observed], dates:cur.dates.map(d=>+d.toFixed(1)), running,
      ready:observed.size===4,
    });
    if (msg) hint(msg);
  }
  const needLens = '먼저 돋보기를 사육장 앞 유리에 붙여 주세요.';
  function setTemperature(t) {
    tempC = clamp(Math.round(t),15,25);
    cur = advanceTerrarium(cur,0,tempC);
    emit('지금부터 '+tempC+' °C에서 자라요. 앞서 기록한 날짜는 그대로예요.');
  }
  function advance(amount) {
    cur = advanceTerrarium(cur,amount,tempC);
    observed.add(cur.stageIndex);
  }
  loupe(()=>{
    if (!attached) return;
    const center = stages[cur.stageIndex].getWorldPosition(V(0,0,0));
    center.y += cur.stageIndex===0 ? 0.024 : 0;
    return [center,[0.22,0.38,0.35,0.66][cur.stageIndex]];
  },mag.mesh);
  bind({
    Magnifier:{
      tip:needLens, z:0.41,
      hit:p=>Math.abs(p.x+0.12)<0.63 && p.y>0.1 && p.y<1.04 ? 0 : -1,
      move:p=>mag.place(p,new THREE.Euler(PI/2,0,0)),
      release(hit) {
        running = false;
        if (hit<0) {mag.park(); attached=false; emit(needLens); return;}
        dock();
        emit('돋보기를 고정했어요. 온도계의 눈금을 끌고 관찰을 시작해 보세요.');
      },
    },
    ThermometerStand:{
      z:-0.045,tip:'온도계에서 빨간 기둥을 위아래로 끌어 보세요.',
      hit:()=>0, move:p=>setTemperature(15+(p.y-0.22)/0.0475),release:()=>{},
    },
  },mag,(dt,clockAnim)=>{
    if (running) {
      const before = cur.stageIndex;
      advance(dt*4);
      saveTimer += dt;
      if (cur.completed) running = false;
      if (before !== cur.stageIndex || saveTimer>=0.24) {
        emit(before!==cur.stageIndex ? cur.stage.summary : '');
        saveTimer = 0;
      }
    }
    get('MercuryColumn').scale.y = (0.06 + (tempC-15)*0.0475)/0.56;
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


    board(`배추흰나비 · ${tempC} °C · ${cur.days.toFixed(1)}일째`,
      cur.stage.summary, attached ? '돋보기 관찰  '+observed.size+' / 4단계' : needLens);
  });
  emit(needLens);
  return controls({
    setTemperature,
    toggleRun() {
      if (!attached) return hint(needLens);
      if (cur.completed) cur = advanceTerrarium({},0,tempC);
      running = !running;
      emit(running ? '자라는 모습을 돋보기로 살펴보세요.' : '관찰을 멈췄어요.');
    },
    jumpStage(idx) {
      if (!attached) return hint(needLens);
      if (idx > cur.stageIndex+1) return hint('한 단계씩 순서대로 관찰해 주세요.');
      running = false;
      if (idx <= cur.stageIndex) {
        const dates = cur.dates.slice(0,idx+1);
        cur = advanceTerrarium({days:dates.at(-1),degreeDays:[0,40,180,280][idx],dates},0,tempC);
      } else advance(([0,40,180,280][idx]-cur.degreeDays)/(tempC-10)+1e-10);
      emit(cur.stage.summary);
    },
    resetApparatus() {
      running = attached = false;
      tempC = 20;
      cur = advanceTerrarium({},0,tempC);
      observed.clear();
      mag.park();
      emit(needLens);
    },
  });
}

export async function mountNursery3D(canvas,options={}) {
  const {get,tool,bind,controls,hint,board,loupe,plaque} = await setup(canvas,options,'animals',1.63,3.7);
  const centers = [-0.81,0,0.81];
  const stages = ['Chick','Puppy','Frog'].map((id,i)=>Array.from({length:i===2 ? 4 : 3},(_,j)=>get(id+'_Stage'+j)));
  const scope = tool('NurseryScope',V(0,0.02,0.63),0.14,0.009);
  const init = options.initialValue || {};
  let index = init.activeAnimal ?? 0, days = [...(init.daysByAnimal || [0,0,0])];
  let classified = {...init.classified}, running = false, mounted = init.mounted ?? -1, saveTimer = 0;
  NURSERY_ANIMALS.forEach((m,i)=>plaque(m.name,['#b87914','#a55c42','#2d7b63'][i],centers[i],0.1,0.425,0.55,0.14,-0.42));
  const current = ()=>evaluateNurseryAnimal(index,days[index]);
  const needScope = '앞쪽 관찰경을 동물이 있는 칸으로 끌어 놓으세요.';
  function dock(i) {
    mounted = index = i;
    scope.place(V(centers[i]-0.12,0.58,-0.19), new THREE.Euler(0.45,0,0));
  }
  if (mounted>=0) dock(mounted);
  function emit(msg) {
    const cur = current();
    const doneCount = NURSERY_ANIMALS.filter((a,i)=>canClassify(i,days[i],classified[a.id])).length;
    options.onChange?.({
      activeAnimal:index, mounted, daysByAnimal:[...days], classified:{...classified},
      running, doneCount, stageName:cur.stageName, history:cur.history, ready:doneCount===3,
    });
    if (msg) hint(msg);
  }
  function startObserve() {
    if (mounted!==index) return hint(needScope);
    if (current().completed) {
      days[index] = 0;
      delete classified[current().id];
    }
    running = !running;
    emit(running ? current().animalName+'의 자람을 관찰하고 있어요.' : '관찰을 잠시 멈췄어요.');
  }
  loupe(()=>{
    if (mounted<0) return;
    const stage = evaluateNurseryAnimal(mounted,days[mounted]).stage;
    const center = stages[mounted][stage].getWorldPosition(V(0,0,0));
    center.y += mounted===2 ? 0.02 : 0.085;
    return [center, mounted===2 ? 0.43 : 0.64];
  },scope.mesh);
  bind({
    NurseryScope:{
      y:0.22,tip:needScope,
      hit:p=>findBed(p,centers,0.37,-0.04),
      move:p=>scope.place(V(p.x,0.57,p.z)),
      release(i) {
        running=false;
        if (i<0) {scope.park(); mounted=-1; emit(needScope); return;}
        dock(i);
        if (!current().completed) startObserve();
        else emit('태어나는 방법을 골라 주세요.');
      },
    },
  },scope,(dt,t)=>{
    if (running) {
      const {endDays} = current();
      days[index] = Math.min(endDays,days[index]+dt*endDays/5.5);
      saveTimer += dt;
      if (days[index]===endDays) {running=false; emit('관찰을 마쳤어요. 태어나는 방법을 골라 주세요.');}
      else if (saveTimer>0.24) {saveTimer=0; emit();}
    }
    stages.forEach((group,i)=>{
      const {stage} = evaluateNurseryAnimal(i,days[i]);
      group.forEach((obj,j)=>{obj.visible = stage===j;});
    });
    get('Chick_Stage2').rotation.y=.21*Math.sin(t*2.75);
    get('Chick_Stage2').rotation.x=.185*Math.max(0,Math.sin(t*3.62))**4;
    get('Puppy_Stage2').rotation.y=.19*Math.sin(t*1.86);
    get('MomEar_-1').rotation.x=.043*Math.sin(t*3.3);
    get('PupTailPivot').rotation.z = Math.sin(t*9)*0.42;
    get('TadTail1').rotation.y = Math.sin(t*8)*0.45;
    get('TadTail2').rotation.y = Math.sin(t*7)*0.35;
    const cur = current();
    board('동물 보육실 · '+cur.animalName+' · '+Math.floor(cur.days)+'일째',cur.stageName,
      mounted===index ? '관찰경으로 본 모습 · '+(cur.stage+1)+'단계' : needScope);
  });
  emit(needScope);
  return controls({
    startObserve,
    selectAnimal(i) {
      running=false;
      index=i;
      emit(mounted!==index ? needScope : current().stageName);
    },
    classifyActive(choice) {
      if (mounted!==index) return hint(needScope);
      if (!current().completed) return hint('자람을 끝까지 관찰한 다음에 골라 주세요.');
      if (!canClassify(index,days[index],choice)) return hint('처음 태어나는 모습을 다시 생각해 보세요.');
      classified[current().id]=choice;
      emit('맞아요! '+current().animalName+' · '+NURSERY_ANIMALS[index].birthLabel);
    },
    resetApparatus() {
      index=0; mounted=-1; days=[0,0,0]; classified={}; running=false;
      scope.park();
      emit(needScope);
    },
  });
}


export const mountSeeds3D = (canvas,options={}) => wetBench(canvas, options, true);
export const mountGrowth3D = (canvas,options={}) => wetBench(canvas, options, false);

async function wetBench(canvas,options,seeds) {
  const {root,get,tool,bind,controls,hint,board,plaque} = await setup(canvas,options,seeds?'seeds':'growth',seeds?1.53:1.92,seeds?4.6:3.4);
  const init = options.initialValue || {};
  let placed = [...(init.placed || [false,false])];
  let doses = [...(init.doses || [0,0])];
  let tempC = init.tempC ?? 22, rightShaded = init.rightShaded ?? false;
  let days = init.elapsedDays ?? init.days ?? 0, running=false, flight=null, timer=0;
  const vessel = seeds?'WaterDropper':'WateringCan';
  const water = tool(vessel,seeds?V(0,0.025,0.7):V(0,0.12,0.65),seeds?0.05:0.11,seeds?0.006:0.095);
  const item = seeds?'콩 씨를 담은 솜':'화분';
  const sampleIds = seeds?['SeedPadLeft','SeedPadRight']:['Pot_Sun','Pot_Dark'];
  const centers = seeds?[-0.44,0.44]:[-0.52,0.52];
  const centerZ = seeds?-0.04:-0.05;
  const bedHeight = seeds?0.084:0.29;
  const beds = centers.map(x=>V(x,seeds?0.05:0.056,centerZ));
  const home = centers.map(x=>V(Math.sign(x)*(seeds?0.93:1.31),0,seeds?0.65:0.22));
  const needSetup = seeds?'앞쪽의 솜 두 장을 각각 같은 쪽 유리 접시에 놓으세요.':'양쪽 화분을 같은 쪽의 둥근 받침 위로 옮기세요.';
  const needWater = seeds?'스포이트 끝을 한쪽 솜에 맞춰 두 번 물을 떨어뜨리세요.':'두 화분에 물을 두 번씩 주고 오른쪽에 차광 상자를 내리세요.';
  const names = ['Left','Right'];
  const labels = centers.map(x=>plaque('준비','#875932',x,0.115,0.45,0.63,0.15,-0.45));
  const samples = sampleIds.map((id,i)=>{
    const sample = seeds?new THREE.Group():get(id);
    if (seeds) {
      sample.name=id;
      root.add(sample);
      sample.add(get('Pad_'+names[i]));
      for (let j=0;j<5;j++) sample.add(get('Bean_'+names[i]+'_'+j));
      home[i].y=-0.016;
    }
    sample.position.copy(placed[i]?beds[i]:home[i]);
    return sample;
  });
  const surfaces = seeds?names.map(n=>get('Pad_'+n)):['Sun','Dark'].map(n=>get('PotSoil_'+n));
  surfaces.forEach(mesh=>{mesh.material=mesh.material.clone();});
  const hood = get('ShadeHood');
  const hoodTop = 0.74;
  if (hood) hood.position.y = rightShaded ? 0.04 : hoodTop;
  let lifting = false;
  const drop = new THREE.Mesh(new THREE.SphereGeometry(seeds?0.028:0.035,fluidDetail(7,14,24),fluidDetail(5,12,18)),
    new THREE.MeshStandardMaterial({color:'#1f9fe4',roughness:0.08,transparent:true,opacity:0.92}));
  drop.visible=false;
  root.add(drop);
  const aimHeight = seeds?0.4:0.6;
  const angle = seeds?new THREE.Euler(-PI/2,0,0):new THREE.Euler(0,0,1.03);
  const tip = (seeds ? V(0,0.04,-0.208) : V(-0.264,0.108,0)).applyEuler(angle);

  function read() {
    return (seeds?evaluateSeedDishes:evaluateGrowthChamber)({
      leftDose:doses[0],rightDose:doses[1],tempC,rightShaded,days,
    });
  }
  function emit(msg) {
    const ev = read();
    options.onChange?.({
      doses:[...doses],placed:[...placed],tempC,elapsedDays:days,days:+days.toFixed(1),running,rightShaded,
      leftWet:ev.leftWet,rightWet:ev.rightWet,leftSprouted:ev.left?.sproutedCount,rightSprouted:ev.right?.sproutedCount,
      isFairWaterTest:ev.isFairWaterTest,leftWatered:ev.leftWatered,rightWatered:ev.rightWatered,
      leftCm:ev.leftCm && +ev.leftCm.toFixed(1),rightCm:ev.rightCm && +ev.rightCm.toFixed(1),isFairLightTest:ev.isFairLightTest,
      ready:placed.every(Boolean) && ev.completed,
    });
    if (msg) hint(msg);
  }
  function restart(msg) {
    running=false;
    days=0;
    emit(msg);
  }
  function cancelFlight() {
    flight=null;
    drop.visible=false;
    water.park();
  }
  function refresh(side) {
    cancelFlight();
    doses[side]=0;
    restart(sides[side]+(seeds?'에 새 마른 솜과 씨를 놓았어요.':' 화분의 흙과 모종을 바꿨어요.'));
  }
  function setShade(on) {
    if (!placed[1] && on) {hint(needSetup); return;}
    if (flight && flight.side===1) {hint('물이 흙에 닿을 때까지 기다려 주세요.'); return;}
    if (on===rightShaded) return;
    rightShaded=on;
    restart(on?'오른쪽 화분에 차광 상자를 내렸어요.':'차광 상자를 올렸어요. 두 화분이 모두 빛을 받아요.');
  }
  function setTemp(t) {
    tempC=t;
    restart('두 접시를 '+t+' °C로 맞춰 첫날부터 비교해요.');
  }
  const parts = {};
  samples.forEach((sample,i)=>{
    parts[sample.name] = {
      tip:needSetup, y:seeds?0.08:0.18,
      hit:p=>findBed(p,centers,seeds?0.31:0.28,centerZ)===i ? i : -1,
      move(p) {
        if (!placed[i]) sample.position.set(p.x,0.18,p.z);
      },
      release(hit) {
        if (placed[i]) return hint(needWater);
        placed[i]=hit===i;
        sample.position.copy(placed[i]?beds[i]:home[i]);
        emit(!placed[i] ? needSetup : placed.every(Boolean) ? needWater : sides[1-i]+' '+item+'도 옮겨 주세요.');
      },
    };
  });
  parts[vessel] = {
    tip:needWater,y:bedHeight,
    hit:p=>findBed(p,centers,seeds?0.31:0.19,centerZ),
    move(p) {
      if (!flight) water.place(V(p.x,aimHeight,p.z).sub(tip),angle);
    },
    release(i,p) {
      if (flight) return;
      if (i<0 || !placed[i] || (rightShaded && i===1) || doses[i]>=2) {
        water.park();
        if (i<0) return hint('물이 밖으로 떨어졌어요. 초록색 고리가 보이는 곳에 놓으세요.');
        if (!placed[i]) return hint(needSetup);
        if (rightShaded && i===1) return hint('먼저 차광 상자를 들어 올려 주세요.');
        return hint('이미 충분히 젖었어요. 새 시료로 바꾸면 다시 물을 줄 수 있어요.');
      }
      running=false;
      flight={side:i,t:0};
      drop.position.set(p.x,aimHeight,p.z);
      drop.scale.setScalar(1);
      drop.visible=true;
    },
  };
  if (seeds) {
    parts.SeedThermometer = {
      z:-0.08,tip:'온도계의 위쪽이나 아래쪽을 눌러 온도를 바꾸세요.',
      hit:p=>p.y>0.3?22:5,move:()=>{},release:t=>{if(t>=0) setTemp(t);},
    };
  } else {
    parts.ShadeHood = {
      z:0.18,tip:'차광 상자를 끌어 올리거나 아래로 내리세요.',
      start:()=>{lifting=true;}, hit:p=>p.y<1.18?1:0,
      move:p=>{hood.position.y=clamp(p.y-0.88,0.04,hoodTop);},
      release:i=>{lifting=false; if(i>=0) setShade(i===1);},
    };
  }

  bind(parts,water,(dt)=>{
    if (flight) {
      flight.t+=dt;
      drop.position.y=fallHeight(aimHeight,flight.t);
      const stretch=1+Math.min(.30,flight.t*1.1);
      drop.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
      if (drop.position.y<=bedHeight) {
        const i=flight.side;
        doses[i]++;
        cancelFlight();
        restart(sides[i]+'에 물이 닿았어요. '+doses[i]+' / 2회 · '+(doses[i]<2?'한 번 더 물을 주세요.':seeds?'마른 쪽과 비교해 보세요.':needWater));
      }
    }
    if (running) {
      days=Math.min(7,days+dt*1.4);
      timer+=dt;
      if (days===7) {
        running=false;
        const ev=read();
        emit(ev.completed
          ? seeds?'촉촉한 쪽 5알, 마른 쪽 0알이 싹텄어요.':'7일째 두 화분의 줄기 길이와 잎 색을 비교하세요.'
          : seeds && !ev.warmEnough?'5 °C에서는 7일 동안 싹이 트지 않았어요. 22 °C에서 다시 비교하세요.':needWater);
      } else if (timer>=0.24) {timer=0; emit();}
    }
    const ev=read();
    surfaces.forEach((mesh,i)=>{
      const wet=doses[i]/2;
      mesh.material.color.set(seeds?'#f8f5ec':'#805334').lerp(new THREE.Color(seeds?'#74bed6':'#382519'),wet);
      mesh.material.roughness=0.9-0.48*wet;
      labels[i].update(placed[i]?sides[i]+' · 물 '+doses[i]+'/2':sides[i]+' · 준비',wet?'#226381':'#865534');
      if (seeds) {
        const side=names[i];
        const growth = i ? ev.right : ev.left;
        growth.perSeed.forEach((g,j)=>{
          const suffix = side+'_'+j;
          const sprout = get('Sprout_'+suffix);
          sprout.visible=g>=0.35;
          sprout.scale.setScalar(Math.max(0.01,g));
          for (const part of sprout.children) {
            if (!part.name.startsWith('Root')) part.visible=!part.name.startsWith('Radicle') && g>=0.52;
          }
          get('BeanBody_'+suffix).scale.setScalar(1+wet*0.16*Math.min(1,days/2));
        });
        get('SeedMercury').scale.y=tempC===22?0.82:0.24;
      } else {
        const suffix = i?'Dark':'Sun';
        const cm = i?ev.rightCm:ev.leftCm;
        const stem = get('Stem_'+suffix), crown = get('Crown_'+suffix);
        stem.scale.y=cm*0.036/0.30;
        crown.position.y=cm*0.036;
        crown.scale.setScalar(0.72+(cm-3)*0.065);
        crown.rotation.z=-(1-wet)*days*0.08;
        const leaves = get('Leaf_'+suffix+'_0').material;
        leaves.color.set('#55922d').lerp(new THREE.Color('#d8c366'),(i && rightShaded ? 1:1-wet)*days/7);
      }
    });
    if (hood && !lifting) hood.position.y+=((rightShaded?0.04:hoodTop)-hood.position.y)*Math.min(1,dt*12);
    const row = seeds ? '싹튼 씨    왼쪽 '+ev.left.sproutedCount+'알    오른쪽 '+ev.right.sproutedCount+'알'
      : '줄기    왼쪽 '+ev.leftCm.toFixed(1)+' cm    오른쪽 '+ev.rightCm.toFixed(1)+' cm';
    board((seeds?'콩 씨 발아':'빛과 자람')+' · '+tempC+' °C · '+days.toFixed(1)+'일째',
      placed.every(Boolean)?row:needSetup, '물 준 횟수    왼쪽 '+doses[0]+'회    오른쪽 '+doses[1]+'회');
  });
  emit(placed.every(Boolean)?needWater:needSetup);
  return controls({
    refresh,setTemp,toggleShade:()=>setShade(!rightShaded),
    startObserve() {
      if (flight) return hint('물이 닿은 뒤 시작해 주세요.');
      if (!placed.every(Boolean)) return hint(needSetup);
      if (days>=7) days=0;
      running=!running;
      emit(running?'두 시료가 7일 동안 어떻게 변하는지 비교해 보세요.':'관찰을 잠시 멈췄어요.');
    },
    resetApparatus() {
      cancelFlight();
      placed=[false,false]; doses=[0,0]; tempC=22; rightShaded=lifting=false;
      samples.forEach((sample,i)=>sample.position.copy(home[i]));
      restart(needSetup);
    },
  });
}


export async function mountSeasons3D(canvas,options={}) {
  const {root,get,tool,bind,controls,hint,board,plaque} = await setup(canvas,options,'seasons',1.93,3.4);
  const init=options.initialValue || {};
  let days=init.elapsedDays ?? init.days ?? 0, running=false, timer=0;
  const sensors=new Set(init.sensors || []);
  const ids=['bean','tree'], names=['콩','나무'], centers=[-0.52,0.5];
  const logger=tool('SeasonLogger',V(0,0.07,0.69),0.095,0.06);
  const needSensors='기록계를 두 화단의 흙에 한 번씩 대서 센서를 꽂으세요.';
  const labels=centers.map(x=>plaque('준비','#4e8a3c',x,0.14,0.49,0.79,0.16,-0.42));
  const probes=ids.map((id,i)=>{
    const probe=new THREE.Group();
    probe.name='Probe_'+id;
    probe.position.set(centers[i]-0.17,0.12,0.12);
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.009,0.009,0.17,10),
      new THREE.MeshStandardMaterial({color:'#708886',metalness:0.5}));
    stem.position.y=0.085;
    const led=new THREE.Mesh(new THREE.SphereGeometry(0.03),new THREE.MeshStandardMaterial({color:'#32e5a3',emissive:'#129f5e'}));
    led.position.y=0.17;
    probe.add(stem,led);
    root.add(probe);
    return probe;
  });
  function emit(msg) {
    const ev=evaluateGreenhouseSeasons(days);
    ids.forEach((id,i)=>{
      probes[i].visible=sensors.has(id);
      labels[i].update(names[i]+' · '+(sensors.has(id)?'기록 중':'센서 자리'),sensors.has(id)?'#176b49':'#845534');
    });
    options.onChange?.({
      elapsedDays:days,days:Math.round(days),year:ev.year,seasonName:ev.seasonName,calendar:ev.calendar,
      temperatureC:+ev.temperatureC.toFixed(1),daylightHours:+ev.daylightHours.toFixed(1),
      beanCm:+ev.beanCm.toFixed(1),treeCm:+ev.treeCm.toFixed(1),
      beanFruit:ev.beanFruit,treeFruit:ev.treeFruit,sensors:[...sensors],running,
      ready:seasonRecordsReady(days,[...sensors]),
    });
    if (msg) hint(msg);
  }
  function setDays(next) {
    if (sensors.size<2) return hint(needSensors);
    running=false;
    days=clamp(next,0,730);
    emit(days===730?'콩은 한 해를 살고 나무는 겨울을 지나 다시 자랐어요.':evaluateGreenhouseSeasons(days).calendar);
  }
  const canopy=get('TreeCanopyGroup');
  const palette=['#7fb449','#307138','#d27827','#8b7b6b'];
  const materials=new Set();
  canopy.traverse(c=>{if(c.material) materials.add(c.material);});
  bind({
    SeasonLogger:{
      y:0.13,tip:needSensors,
      hit:p=>findBed(p,centers,0.34,-0.05),
      move:p=>logger.place(V(p.x,0.29,p.z)),
      release(i) {
        logger.park();
        if (i<0) return hint(needSensors);
        sensors.add(ids[i]);
        emit(sensors.size===2?'두 센서를 꽂았어요. 해를 좌우로 끌어 날짜를 바꿔 보세요.':names[1-i]+'에도 센서를 꽂아 주세요.');
      },
    },
    SunOrb:{
      z:-0.36,tip:'해를 왼쪽에서 오른쪽으로 끌면 두 해가 지나가요.',
      hit:p=>Math.round(730*clamp((p.x+0.86)/1.72,0,1)),
      move:p=>setDays(Math.round(730*clamp((p.x+0.86)/1.72,0,1))),release:()=>{},
    },
  },logger,dt=>{
    if (running) {
      days=Math.min(730,days+dt*55);
      timer+=dt;
      if (days===730) setDays(730);
      else if(timer>=0.24) {timer=0; emit();}
    }
    const ev=evaluateGreenhouseSeasons(days);
    get('SunOrb').position.set(-0.86+1.72*days/730,1.27+0.034*(ev.daylightHours-12),-0.36);
    get('GhGround').material.color.set(['#81a956','#50833c','#b98648','#d5e0e6'][ev.seasonIndex]);
    get('GhSnowCap').visible=ev.snowAmount>0;
    get('BeanSeedMarker').visible=ev.beanAlive && ev.beanCm<1;
    get('BeanPlantMesh').visible=ev.beanAlive && ev.beanCm>=1;
    get('BeanPlantMesh').scale.setScalar(Math.max(0.06,ev.beanCm/60));
    get('BeanFlowers').visible=ev.beanFlowering;
    get('BeanPods').visible=ev.beanFruit;
    get('PerennialTree').scale.y=0.81*ev.treeCm/80;
    canopy.visible=ev.treeFoliage>0;
    canopy.scale.setScalar(0.72+0.28*ev.treeFoliage);
    materials.forEach(m=>m.color.set(palette[ev.seasonIndex]));
    get('TreeBlossoms').visible=ev.treeBlossom;
    get('TreeFruits').visible=ev.treeFruit;
    board(ev.calendar+' · '+ev.temperatureC.toFixed(1)+' °C',
      '콩    '+(ev.beanAlive?ev.beanCm.toFixed(1)+' cm'+(ev.beanFruit?' · 열매':''):'한살이를 마침'),
      '나무    '+ev.treeCm.toFixed(1)+' cm'+(ev.treeBlossom?' · 봄꽃':ev.treeFruit?' · 열매':ev.snowAmount?' · 겨울나기':''));
  });
  emit(needSensors);
  return controls({
    setDays,
    toggleRun() {
      if (sensors.size<2) return hint(needSensors);
      if (days===730) days=0;
      running=!running;
      emit(running?'두 해 동안 꽃과 열매가 언제 생기는지 살펴보세요.':'관찰을 멈췄어요.');
    },
    resetApparatus() {
      running=false; days=0; sensors.clear(); logger.park(); emit(needSensors);
    },
  });
}
