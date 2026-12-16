import { placeHand } from './surfaceGrip.js';
import { benchRenderer, tiledWall, liveInstrument } from './benchTools.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CABINET, WAREHOUSE_BOUNDS, forceToMarks } from '../physics/cargoPush.js';
import { createLabCameraRig } from './labCamera3d.js';

const { PI } = Math;

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d') };
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function warehouseFloorTexture() {
  const { canvas, context: ctx } = makeCanvas(1024, 512);
  ctx.fillStyle = '#c89e70';
  ctx.fillRect(0, 0, 1024, 512);

  const planks = 10;
  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255,235,205,0.08)' : 'rgba(110,68,36,0.06)';
    ctx.fillRect(0, p * plankH, 1024, plankH);
    ctx.strokeStyle = 'rgba(84,50,26,0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, p * plankH);
    ctx.lineTo(1024, p * plankH);
    ctx.stroke();
  }
  for (let row = 0; row < 512; row += 2) {
    const tone = Math.sin(row * 0.9) + Math.cos(row * 0.19);
    ctx.strokeStyle = tone > 0 ? 'rgba(98,58,30,0.09)' : 'rgba(255,234,198,0.13)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 16) {
      const y = row + 1.2 * Math.sin(x / 140 + row * 0.014);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Painted cargo-bay start & distance lines
  ctx.strokeStyle = 'rgba(244, 212, 120, 0.78)';
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(410, 218);
  ctx.lineTo(890, 218);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(255, 250, 232, 0.45)';
  ctx.lineWidth = 3;
  for (const yMark of [295, 372]) {
    ctx.beginPath();
    ctx.moveTo(420, yMark);
    ctx.lineTo(880, yMark);
    ctx.stroke();
  }

  return canvasTexture(canvas);
}

export async function createCargoPushScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d2e0de');

  const envelope = new THREE.Box3(
    new THREE.Vector3(-3.08, -0.15, -1.45),
    new THREE.Vector3(3.08, 2.28, 1.48),
  );
  const cameraRig = createLabCameraRig(canvas, envelope, {
    direction: new THREE.Vector3(0.9, 4.5, 8.8),
    fov: 33,
    padding: 1.08,
  });
  const { camera } = cameraRig;

  const targets = [];
  const partMeshes = { door: [], drawer: [], empty: [], heavy: [], books: [] };
  const resources = new Set();
  const textures = new Set();

  function material(color, metalness = 0, roughness = 0.58) {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    resources.add(m);
    return m;
  }

  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  function mesh(parent, geometry, mat, x = 0, y = 0, z = 0) {
    resources.add(geometry);
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  function box(parent, w, h, d, x, y, z, mat, radius = 0) {
    const geo = radius > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2))
      : new THREE.BoxGeometry(w, h, d);
    return mesh(parent, geo, mat, x, y, z);
  }

  function cylinder(parent, top, bottom, h, x, y, z, mat, sides = 24) {
    return mesh(parent, new THREE.CylinderGeometry(top, bottom, h, sides), mat, x, y, z);
  }

  function display(parent, w, h, x, y, z, width = 640, height = 192) {
    const { canvas: surface, context } = makeCanvas(width, height);
    const texture = canvasTexture(surface);
    textures.add(texture);
    const face = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    resources.add(face);
    const panel = mesh(parent, new THREE.PlaneGeometry(w, h), face, x, y, z);
    panel.castShadow = false;
    panel.receiveShadow = false;
    let last;
    return (key, paint) => {
      if (last === key) return;
      last = key;
      context.clearRect(0, 0, width, height);
      paint(context, width, height);
      texture.needsUpdate = true;
    };
  }

  function plaque(parent, label, w, h, x, y, z, paper, color, size = 56) {
    display(parent, w, h, x, y, z, 512, 144)(label, (c, sw, sh) => {
      c.fillStyle = paper;
      c.fillRect(0, 0, sw, sh);
      c.strokeStyle = 'rgba(40,56,64,0.24)';
      c.lineWidth = 6;
      c.strokeRect(4, 4, sw - 8, sh - 8);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `bold ${size}px sans-serif`;
      c.fillStyle = color;
      c.fillText(label, sw / 2, sh / 2, sw * 0.9);
    });
  }

  // Lighting
  scene.add(new THREE.HemisphereLight(0xf6fbff, 0xebc7a0, 1.6));
  const key = new THREE.DirectionalLight(0xfff4dd, 2.35);
  key.position.set(-3.2, 7.2, 4.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -5.2, right: 5.2, top: 4.5, bottom: -4.2, near: 0.1, far: 20 });
  key.shadow.normalBias = 0.015;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xc8ecff, 0.92);
  fill.position.set(3.6, 4.2, -2.8);
  scene.add(fill);

  // Room architecture: wooden warehouse floor, perimeter curbs, tiled back wall
  const floorMat = material('#ffffff', 0.02, 0.76);
  floorMat.map = warehouseFloorTexture();
  textures.add(floorMat.map);
  box(scene, 13.5, 0.24, 6.4, 0, -0.12, 0.1, floorMat, 0.04);

  const railWood = material('#9b734e', 0.04, 0.64);
  for (const z of [WAREHOUSE_BOUNDS.zMin - 0.07, WAREHOUSE_BOUNDS.zMax + 0.07]) {
    box(scene, 6.2, 0.14, 0.12, 0, 0.07, z, railWood, 0.025);
  }
  for (const x of [WAREHOUSE_BOUNDS.xMin - 0.07, WAREHOUSE_BOUNDS.xMax + 0.07]) {
    box(scene, 0.12, 0.14, 2.86, x, 0.07, 0, railWood, 0.025);
  }

  const wallBase = material('#7b9496', 0.04, 0.75);
  const wallTile = material('#a7bab6', 0.04, 0.68);
  const steel = material('#6f848c', 0.42, 0.38);
  box(scene, 13.5, 3.4, 0.14, 0, 1.55, -1.68, wallBase);
  tiledWall(scene,wallTile,resources,{rows:6, size:.988, z:-1.59});
  box(scene, 13.5, 0.1, 0.14, 0, 0.05, -1.55, steel);

  // Wall-mounted 3rd-grade Force Gauge Display (산마루 힘 눈금판 — 칸 단위!)
  const board = group(scene, 1.15, 1.66, -1.51);
  box(board, 2.32, 0.78, 0.11, 0, 0, 0, material('#3a5c6b', 0.16, 0.5), 0.04);
  box(board, 2.14, 0.62, 0.04, 0, 0, 0.045, material('#20343e', 0.05, 0.8), 0.02);
  const paintBoard = display(board, 2.06, 0.56, 0, 0, 0.07, 680, 192);

  // Load high-detail Blender 4.5 GLB apparatus model AND sculpted 3D experimenter hand!
  const loader = new GLTFLoader();
  const [gltf, handGltf] = await Promise.all([
    loader.loadAsync('/models/g3-force-warehouse.glb'),
    loader.loadAsync('/models/g3-force-hand.glb'),
  ]);
  const glbRoot = gltf.scene;
  finishSpecimens(glbRoot, map => textures.add(map));
  const handRoot = handGltf.scene;
  const handPush = handRoot.getObjectByName('HandPush');
  const handPull = handRoot.getObjectByName('HandPull');
  const handGrab = handRoot.getObjectByName('HandGrab');
  for (const h of [handPush, handPull, handGrab]) {
    if (!h) continue;
    h.visible = false;
    h.scale.setScalar(1.45);
    h.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  }
  scene.add(handRoot);

  const cabNode = glbRoot.getObjectByName('CabinetBody');
  const doorHinge = glbRoot.getObjectByName('DoorHinge');
  const drawerSlide = glbRoot.getObjectByName('DrawerSlide');
  const emptyCrate = glbRoot.getObjectByName('EmptyCrate');
  const heavyCrate = glbRoot.getObjectByName('HeavyCrate');

  // Twelve separate volumes, strapped together so the pupil can lift them as one load.
  const books = group(scene);
  books.name = 'BookBundle';
  for (const child of [...heavyCrate.children]) {
    if (/^(Book|Pages)_/.test(child.name)) {
      books.add(child);
      if (child.name.startsWith('Pages_')) child.position.y += .006;
    }
  }
  const webbing = material('#a26632',0,.88);
  for (const x of [-.19,.19]) {
    for (const z of [-.34,.34]) box(books,.055,.59,.015,x,0,z,webbing);
    for (const y of [-.29,.29]) box(books,.055,.015,.69,x,y,0,webbing);
  }
  const rivet = material('#c5b495',.55,.37);
  for (const bin of [heavyCrate,emptyCrate]) {
    for (const x of [-.39,.39]) for (const y of [-.21,0,.21]) {
      cylinder(bin,.017,.017,.014,x,y,.434,rivet).rotation.x = PI/2;
    }
  }
  // Enable shadows and clone per-part materials so hover/grab highlight stays isolated
  function registerInteractive(node, part) {
    if (!node) return;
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
        partMeshes[part].push(child);
      }
    });
  }

  // Register static cabinet meshes first, then interactive subtrees
  cabNode.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  registerInteractive(doorHinge, 'door');
  registerInteractive(drawerSlide, 'drawer');
  registerInteractive(emptyCrate, 'empty');
  registerInteractive(heavyCrate, 'heavy');
  registerInteractive(books, 'books');

  // Place Blender assemblies into warehouse coordinates
  cabNode.position.set(CABINET.x, 0, CABINET.z);
  scene.add(cabNode);
  scene.add(emptyCrate);
  scene.add(heavyCrate);

  // Add crisp Korean plaques onto the Blender meshes
  plaque(cabNode, '산마루 보관함', 0.86, 0.16, 0, CABINET.height + 0.02, CABINET.halfD + 0.066, '#f4edd6', '#213a43', 50);
  plaque(doorHinge, '밀어서 열기', 0.56, 0.14, 0.55, 0.22, 0.044, '#f9f3e1', '#3b2c1d', 52);
  plaque(drawerSlide, '당겨서 열기', 0.54, 0.13, 0, -0.10, 0.425, '#eef6f8', '#1d3c47', 50);
  plaque(emptyCrate, 'A 상자', 0.54, 0.17, 0, 0.03, 0.428, '#fbf4df', '#233840', 60);
  plaque(heavyCrate, 'B 상자', 0.54, 0.17, 0, 0.03, 0.428, '#fbf4df', '#233840', 60);

  // Store drawer base local Z from Blender export
  const drawerBaseZ = drawerSlide.position.z;

  // 3D Force Direction Arrow + Grip Ring
  const arrowMat = material('#22787d', 0.12, 0.42);
  const springMat = material('#425b65', 0.45, 0.35);
  const forceRig = group(scene, 0, 0.42, 0);
  forceRig.visible = false;
  const forceShaft = cylinder(forceRig, 0.032, 0.032, 1, 0, 0, 0, arrowMat);
  forceShaft.rotation.z = PI / 2;
  const forceTip = mesh(forceRig, new THREE.ConeGeometry(0.088, 0.22, 20), arrowMat, 0.55, 0, 0);
  forceTip.rotation.z = -PI / 2;
  const gripRing = mesh(forceRig, new THREE.TorusGeometry(0.075, 0.022, 10, 24), springMat, 0, 0, 0);
  gripRing.rotation.x = PI / 2;

  function updateBoard(statusText, forceNewtons, targetName, moving) {
    const marks = forceToMarks(forceNewtons);
    const keyStr = `${targetName}|${marks.toFixed(1)}|${statusText}|${moving ? 1 : 0}`;
    paintBoard(keyStr, (c, w, h) => {
      c.fillStyle = '#dde9d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);

      c.fillStyle = '#204139';
      c.font = 'bold 34px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(targetName || '산마루 힘 눈금판', 24, 42);

      // Visual 10-bar grade-3 force gauge (1칸 ~ 10칸+)
      const bars = 10;
      const barStart = 24;
      const barY = 78;
      const barW = 34;
      const gap = 7;
      for (let i = 0; i < bars; i++) {
        const fillRatio = Math.max(0, Math.min(1, marks - i));
        c.fillStyle = '#c5d4be';
        c.fillRect(barStart + i * (barW + gap), barY, barW, 30);
        if (fillRatio > 0) {
          c.fillStyle = i >= 7 ? '#c85428' : i >= 3 ? '#d58c2a' : '#258168';
          c.fillRect(barStart + i * (barW + gap), barY, barW * fillRatio, 30);
        }
        c.strokeStyle = '#4f6d63';
        c.lineWidth = 2;
        c.strokeRect(barStart + i * (barW + gap), barY, barW, 30);
      }

      c.fillStyle = moving ? '#1a6b48' : marks > 0.1 ? '#9d4822' : '#435b55';
      c.font = 'bold 26px sans-serif';
      c.fillText(statusText, 24, 150);

      c.textAlign = 'right';
      c.fillStyle = '#15322b';
      c.font = 'bold 58px sans-serif';
      c.fillText(`${marks.toFixed(1)}칸`, w - 24, 96);
    });
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    cameraRig.resize();
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const draw = benchRenderer(renderer,scene,camera);
  const displayForce = liveInstrument(canvas);
  function render(frame) {
    const b = frame.bookPose;
    books.position.set(b.x,b.y,b.z);
    doorHinge.rotation.y = frame.doorAngle;
    drawerSlide.position.z = drawerBaseZ + frame.drawerExt;

    emptyCrate.position.set(frame.empty.x, frame.empty.y, frame.empty.z);
    heavyCrate.position.set(frame.heavy.x, frame.heavy.y, frame.heavy.z);

    if (frame.forceArrow && frame.forceArrow.magnitude > 0.4) {
      const { origin, fx, fz, magnitude, broke } = frame.forceArrow;
      const len = Math.min(1.35, 0.24 + magnitude * 0.017);
      const yaw = Math.atan2(-fz, fx);
      forceRig.visible = true;
      forceRig.position.set(origin.x, origin.y + 0.14, origin.z);
      forceRig.rotation.y = yaw;
      forceShaft.scale.set(1, len, 1);
      forceShaft.position.set(len / 2 + 0.36, 0, 0);
      forceTip.position.set(len + 0.44, 0, 0);
      gripRing.position.set(0.36, 0, 0);
      arrowMat.color.set(broke ? '#248761' : magnitude > 25 ? '#c75a2b' : '#2b7a8a');
    } else {
      forceRig.visible = false;
    }

    for (const [part, list] of Object.entries(partMeshes)) {
      const active = frame.highlight === part;
      for (const m of list) {
        if (!m.material?.emissive) continue;
        m.material.emissive.setHex(active ? 0x2a4540 : 0x000000);
        m.material.emissiveIntensity = active ? 0.32 : 0;
      }
    }

    // Place actual 3D Blender hand directly in contact with door, drawer handle, or crate face!
    for (const h of [handPush, handPull, handGrab]) {
      if (h) h.visible = false;
    }
    if (frame.hand3d) {
      const { pose, x, y, z, yaw = 0, pitch = 0 } = frame.hand3d;
      const activeHand = pose === 'push' ? handPush : pose === 'pull' ? handPull : handGrab;
      if (activeHand) {
        activeHand.visible = true;
        placeHand(canvas,activeHand,frame.hand3d);
      }
    }

    updateBoard(
      frame.boardStatus || '상자·문·서랍을 직접 밀거나 당겨 보세요',
      frame.boardForce || 0,
      frame.boardTarget || '산마루 힘 눈금판',
      Boolean(frame.boardMoving),
    );

    displayForce(`${frame.boardTarget} · ${forceToMarks(frame.boardForce).toFixed(1)}칸`);
    const pose = [frame.doorAngle,frame.drawerExt,b.x,b.y,b.z,frame.empty.x,frame.empty.z,
      frame.heavy.x,frame.heavy.z,frame.boardForce].map(n=>n.toFixed(4));
    draw([pose,frame.highlight,frame.boardTarget,frame.boardStatus,frame.boardMoving], Boolean(frame.hand3d));
  }

  function dispose() {
    draw.dispose();
    cameraRig.dispose();
    observer.disconnect();
    for (const r of [glbRoot, handRoot, books, emptyCrate, heavyCrate, cabNode]) {
      r.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
          else node.material.dispose();
        }
      });
    }
    for (const r of resources) r.dispose();
    for (const t of textures) t.dispose();
    renderer.dispose();
  }

  return {
    canvas,
    camera,
    cameraRig,
    scene,
    targets,
    render,
    dispose,
  };
}
