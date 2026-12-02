import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { frameApparatus } from './frameApparatus.js';
import { CABINET, CRATES, WAREHOUSE_BOUNDS } from '../physics/cargoPush.js';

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

  // Subtle wood planks running along X.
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

  // Painted floor safety lines in the cargo bay (right side of warehouse).
  ctx.strokeStyle = 'rgba(244, 212, 120, 0.72)';
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  // Start line around z = -0.35 (in texture UV space)
  ctx.beginPath();
  ctx.moveTo(410, 218);
  ctx.lineTo(890, 218);
  ctx.stroke();
  ctx.setLineDash([]);

  // Distance reference lines (0.5 m and 1.0 m forward)
  ctx.strokeStyle = 'rgba(255, 250, 232, 0.42)';
  ctx.lineWidth = 3;
  for (const yMark of [295, 372]) {
    ctx.beginPath();
    ctx.moveTo(420, yMark);
    ctx.lineTo(880, yMark);
    ctx.stroke();
  }

  return canvasTexture(canvas);
}

export function createCargoPushScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d2e0de');

  const camera = new THREE.OrthographicCamera(-4, 4, 2.4, -2.4, 0.1, 45);
  const direction = new THREE.Vector3(0.95, 4.75, 8.8);
  const envelope = new THREE.Box3(
    new THREE.Vector3(-3.08, -0.15, -1.45),
    new THREE.Vector3(3.08, 2.28, 1.48),
  );

  const targets = [];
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

  function mesh(parent, geometry, mat, x = 0, y = 0, z = 0, part = null) {
    resources.add(geometry);
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    if (part) {
      item.userData.part = part;
      targets.push(item);
    }
    return item;
  }

  function box(parent, w, h, d, x, y, z, mat, part = null, radius = 0) {
    const geo = radius > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2))
      : new THREE.BoxGeometry(w, h, d);
    return mesh(parent, geo, mat, x, y, z, part);
  }

  function cylinder(parent, top, bottom, h, x, y, z, mat, part = null, sides = 24) {
    return mesh(parent, new THREE.CylinderGeometry(top, bottom, h, sides), mat, x, y, z, part);
  }

  function display(parent, w, h, x, y, z, tilt = 0, width = 512, height = 160) {
    const { canvas: surface, context } = makeCanvas(width, height);
    const texture = canvasTexture(surface);
    textures.add(texture);
    const face = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    resources.add(face);
    const panel = mesh(parent, new THREE.PlaneGeometry(w, h), face, x, y, z);
    panel.castShadow = false;
    panel.receiveShadow = false;
    panel.rotation.x = tilt;
    let last;
    return (key, paint) => {
      if (last === key) return;
      last = key;
      context.clearRect(0, 0, width, height);
      paint(context, width, height);
      texture.needsUpdate = true;
    };
  }

  function plaque(parent, label, w, h, x, y, z, paper, color, size = 62) {
    display(parent, w, h, x, y, z, 0, 512, 144)(label, (c, sw, sh) => {
      c.fillStyle = paper;
      c.fillRect(0, 0, sw, sh);
      c.strokeStyle = 'rgba(40,56,64,0.22)';
      c.lineWidth = 6;
      c.strokeRect(4, 4, sw - 8, sh - 8);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `bold ${size}px sans-serif`;
      c.fillStyle = color;
      c.fillText(label, sw / 2, sh / 2, sw * 0.9);
    });
  }

  // Lighting matching the warm observatory / warehouse aesthetic of weigh-air.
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

  // Materials
  const floorMat = material('#ffffff', 0.02, 0.76);
  floorMat.map = warehouseFloorTexture();
  textures.add(floorMat.map);

  const railWood = material('#9b734e', 0.04, 0.64);
  const wallBase = material('#7b9496', 0.04, 0.75);
  const wallTile = material('#a7bab6', 0.04, 0.68);
  const steel = material('#6f848c', 0.42, 0.38);
  const brightSteel = material('#c8d6d6', 0.55, 0.28);
  const brass = material('#dca353', 0.54, 0.32);
  const cabinetBody = material('#3f6170', 0.14, 0.55);
  const cabinetInside = material('#223741', 0.05, 0.85);
  const cabinetTop = material('#a5b9c0', 0.22, 0.48);
  const doorWood = material('#c7935f', 0.04, 0.58);
  const doorTrim = material('#b07b48', 0.04, 0.62);
  const drawerFront = material('#6b95a4', 0.15, 0.52);
  const drawerWood = material('#ba9266', 0.03, 0.68);
  const emptyCrateMat = material('#d8ad78', 0.03, 0.66);
  const heavyCrateMat = material('#c89359', 0.03, 0.66);
  const crateBrace = material('#5c7078', 0.4, 0.42);
  const arrowMat = material('#22787d', 0.12, 0.42);
  const springMat = material('#425b65', 0.45, 0.35);

  const highlightMats = {
    door: doorWood,
    drawer: drawerFront,
    empty: emptyCrateMat,
    heavy: heavyCrateMat,
  };

  // Warehouse floor & boundary curbs
  box(scene, 13.5, 0.24, 6.4, 0, -0.12, 0.1, floorMat, null, 0.04);
  for (const z of [WAREHOUSE_BOUNDS.zMin - 0.07, WAREHOUSE_BOUNDS.zMax + 0.07]) {
    box(scene, 6.2, 0.14, 0.12, 0, 0.07, z, railWood, null, 0.025);
  }
  for (const x of [WAREHOUSE_BOUNDS.xMin - 0.07, WAREHOUSE_BOUNDS.xMax + 0.07]) {
    box(scene, 0.12, 0.14, 2.86, x, 0.07, 0, railWood, null, 0.025);
  }

  // Warehouse tiled back wall
  box(scene, 13.5, 3.2, 0.14, 0, 1.5, -1.68, wallBase);
  for (let x = -7; x <= 7; x++) {
    for (let y = 0; y < 5; y++) {
      box(scene, 0.975, 0.495, 0.04, x + (y % 2) * 0.5, 0.25 + y * 0.515, -1.59, wallTile);
    }
  }
  box(scene, 13.5, 0.1, 0.14, 0, 0.05, -1.55, steel);

  // Wall-mounted Digital Force Meter Display (산마루 화물 힘 측정판)
  const board = group(scene, 1.15, 1.62, -1.51);
  box(board, 2.15, 0.72, 0.11, 0, 0, 0, cabinetBody, null, 0.04);
  box(board, 1.98, 0.56, 0.04, 0, 0, 0.045, cabinetInside, null, 0.02);
  const paintBoard = display(board, 1.9, 0.5, 0, 0, 0.07, 0, 640, 176);

  // Left: Mountain-Ridge Storage Cabinet (보관함: 위 여닫이 문 + 아래 서랍)
  const cab = group(scene, CABINET.x, 0, CABINET.z);
  const cw = CABINET.halfW * 2;
  const ch = CABINET.height;
  const cd = CABINET.halfD * 2;

  // Cabinet back, sides, top, middle divider, bottom
  box(cab, cw, ch, 0.07, 0, ch / 2, -CABINET.halfD + 0.035, cabinetBody, null, 0.02);
  box(cab, 0.08, ch, cd, -CABINET.halfW + 0.04, ch / 2, 0, cabinetBody, null, 0.02);
  box(cab, 0.08, ch, cd, CABINET.halfW - 0.04, ch / 2, 0, cabinetBody, null, 0.02);
  box(cab, cw + 0.08, 0.08, cd + 0.08, 0, ch + 0.02, 0.02, cabinetTop, null, 0.03);
  box(cab, cw - 0.08, 0.06, cd - 0.06, 0, 0.58, 0, cabinetBody);
  box(cab, cw - 0.08, 0.06, cd - 0.06, 0, 0.03, 0, cabinetBody);
  // Dark interior backdrop & supply shelf inside upper door bay
  box(cab, cw - 0.18, 0.9, 0.04, 0, 1.07, -CABINET.halfD + 0.08, cabinetInside);
  box(cab, cw - 0.2, 0.04, cd - 0.24, 0, 1.02, -0.04, drawerWood);
  // Small supply canister visible once you push the door open!
  cylinder(cab, 0.1, 0.1, 0.26, 0.22, 1.17, -0.12, material('#7ab6b0', 0.25, 0.35));
  box(cab, 0.26, 0.2, 0.22, -0.18, 1.14, -0.14, material('#d98d4e', 0.08, 0.52), null, 0.02);
  plaque(cab, '산마루 보관함', 0.86, 0.17, 0, ch + 0.02, CABINET.halfD + 0.065, '#f4edd6', '#213a43', 52);

  // Hinged Door (upper bay) — swings INWARD (-z, away from body) when pushed!
  const doorW = cw - 0.18;
  const doorH = 0.92;
  const doorHinge = group(cab, -CABINET.halfW + 0.09, 1.07, CABINET.halfD - 0.02);
  box(doorHinge, doorW, doorH, 0.06, doorW / 2, 0, 0, doorWood, 'door', 0.02);
  box(doorHinge, doorW - 0.22, doorH - 0.22, 0.02, doorW / 2, 0, 0.03, doorTrim, 'door', 0.015);
  // Push plate & brass handle on right side of door
  box(doorHinge, 0.16, 0.28, 0.02, doorW - 0.18, 0, 0.035, brass, 'door', 0.01);
  box(doorHinge, 0.04, 0.2, 0.06, doorW - 0.18, 0, 0.065, brightSteel, 'door', 0.012);
  plaque(doorHinge, '밀어서 열기', 0.56, 0.15, doorW * 0.44, 0.22, 0.042, '#f9f3e1', '#3b2c1d', 52);
  // Hinges on left edge
  for (const hy of [-0.28, 0.28]) {
    cylinder(doorHinge, 0.022, 0.022, 0.11, 0, hy, 0.025, steel);
  }

  // Sliding Drawer (lower bay) — pulls OUTWARD (+z, toward body) when pulled!
  const drawerW = cw - 0.2;
  const drawerH = 0.44;
  const drawerD = cd - 0.14;
  const drawerGroup = group(cab, 0, 0.31, 0.03);
  // Front face
  box(drawerGroup, drawerW, drawerH, 0.06, 0, 0, drawerD / 2, drawerFront, 'drawer', 0.022);
  // Pull bar handle
  box(drawerGroup, 0.36, 0.045, 0.055, 0, 0.03, drawerD / 2 + 0.055, brightSteel, 'drawer', 0.014);
  for (const sx of [-0.14, 0.14]) {
    box(drawerGroup, 0.035, 0.035, 0.05, sx, 0.03, drawerD / 2 + 0.028, steel, 'drawer');
  }
  plaque(drawerGroup, '당겨서 열기', 0.54, 0.13, 0, -0.1, drawerD / 2 + 0.033, '#eef6f8', '#1d3c47', 50);
  // Drawer tray sides & bottom
  box(drawerGroup, drawerW - 0.04, 0.04, drawerD - 0.04, 0, -drawerH / 2 + 0.03, -0.02, drawerWood, 'drawer');
  box(drawerGroup, 0.04, drawerH - 0.08, drawerD - 0.04, -drawerW / 2 + 0.03, -0.02, -0.02, drawerWood, 'drawer');
  box(drawerGroup, 0.04, drawerH - 0.08, drawerD - 0.04, drawerW / 2 - 0.03, -0.02, -0.02, drawerWood, 'drawer');
  box(drawerGroup, drawerW - 0.08, drawerH - 0.08, 0.04, 0, -0.02, -drawerD / 2 + 0.02, drawerWood);
  // Roll of tape & clipboard inside drawer
  cylinder(drawerGroup, 0.085, 0.085, 0.06, -0.22, -0.13, 0.04, material('#e4c063', 0.05, 0.5));
  box(drawerGroup, 0.28, 0.04, 0.32, 0.18, -0.14, 0.02, material('#e8e4d5', 0.02, 0.7));

  // Build identical slatted wooden crates (open-top so contents are clearly visible!)
  function buildCrate(part, woodMat, labelText, hasBooks) {
    const g = group(scene, 0, 0, 0);
    const w = CRATES[part].halfSize.x * 2;
    const h = CRATES[part].halfSize.y * 2;
    const d = CRATES[part].halfSize.z * 2;
    const t = 0.055;

    // Bottom floor of crate
    box(g, w, t, d, 0, -h / 2 + t / 2, 0, woodMat, part, 0.012);
    // Four perimeter walls (hollow inside!)
    box(g, w, h, t, 0, 0, d / 2 - t / 2, woodMat, part, 0.015);
    box(g, w, h, t, 0, 0, -d / 2 + t / 2, woodMat, part, 0.015);
    box(g, t, h, d - t * 2, -w / 2 + t / 2, 0, 0, woodMat, part, 0.015);
    box(g, t, h, d - t * 2, w / 2 - t / 2, 0, 0, woodMat, part, 0.015);

    // Metal corner vertical braces
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(g, 0.07, h + 0.01, 0.07, sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.025), crateBrace, part, 0.01);
      }
    }

    // Front label plaque
    plaque(g, labelText, 0.56, 0.17, 0, 0.04, d / 2 + 0.008, '#fbf4df', '#233840', 54);

    if (hasBooks) {
      // Pack two dense rows of colorful hardcover books inside!
      const bookColors = ['#3c6e8f', '#b85642', '#4c8562', '#d2993b', '#6d5788', '#3e7c7d', '#c16c49'];
      const pageMat = material('#f4efe0', 0.01, 0.85);
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 6; i++) {
          const bx = -0.28 + i * 0.112;
          const bz = row === 0 ? -0.17 : 0.17;
          const bh = 0.44 + ((i + row) % 3) * 0.05;
          const cover = material(bookColors[(i + row * 3) % bookColors.length], 0.06, 0.52);
          box(g, 0.088, bh, 0.28, bx, -h / 2 + t + bh / 2, bz, cover, part, 0.01);
          box(g, 0.064, bh - 0.03, 0.25, bx, -h / 2 + t + bh / 2 + 0.015, bz, pageMat, part);
        }
      }
    }
    return g;
  }

  const emptyCrate = buildCrate('empty', emptyCrateMat, '빈 상자 · 2 kg', false);
  const heavyCrate = buildCrate('heavy', heavyCrateMat, '책 상자 · 10 kg', true);

  // 3D Dynamic Force Vector & Spring Grip Indicator (visible when pushing/pulling a crate)
  const forceRig = group(scene, 0, 0.42, 0);
  forceRig.visible = false;
  const forceShaft = cylinder(forceRig, 0.032, 0.032, 1, 0, 0, 0, arrowMat);
  forceShaft.rotation.z = PI / 2;
  const forceTip = mesh(forceRig, new THREE.ConeGeometry(0.085, 0.22, 20), arrowMat, 0.55, 0, 0);
  forceTip.rotation.z = -PI / 2;
  const gripRing = mesh(forceRig, new THREE.TorusGeometry(0.075, 0.022, 10, 24), springMat, 0, 0, 0);
  gripRing.rotation.x = PI / 2;

  function updateBoard(statusText, forceValue, targetName, moving) {
    const keyStr = `${targetName}|${forceValue.toFixed(1)}|${statusText}|${moving ? 1 : 0}`;
    paintBoard(keyStr, (c, w, h) => {
      c.fillStyle = '#dce8d0';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#47655b';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);

      c.fillStyle = '#24453d';
      c.font = 'bold 34px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(targetName || '산마루 화물 힘 측정판', 24, 46);

      c.fillStyle = moving ? '#1a6b48' : forceValue > 0.2 ? '#9d4822' : '#435b55';
      c.font = 'bold 28px sans-serif';
      c.fillText(statusText, 24, 118);

      c.textAlign = 'right';
      c.fillStyle = '#15322b';
      c.font = 'bold 62px monospace';
      c.fillText(`${forceValue.toFixed(1)} N`, w - 24, 92);
    });
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    frameApparatus(camera, envelope, direction, width / height, 1.07);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  function render(frame) {
    // Update cabinet door & drawer
    doorHinge.rotation.y = frame.doorAngle; // positive rotation swings door inward (-z)!
    drawerGroup.position.z = 0.03 + frame.drawerExt;

    // Update crate positions from Rapier 3D bodies
    emptyCrate.position.set(frame.empty.x, frame.empty.y, frame.empty.z);
    heavyCrate.position.set(frame.heavy.x, frame.heavy.y, frame.heavy.z);

    // Update 3D force arrow when dragging a crate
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

    // Highlight hovered or grabbed interactive part
    for (const [part, mat] of Object.entries(highlightMats)) {
      mat.emissive.setHex(frame.highlight === part ? 0x2a4540 : 0x000000);
      mat.emissiveIntensity = frame.highlight === part ? 0.34 : 0;
    }

    updateBoard(
      frame.boardStatus || '상자·문·서랍을 직접 밀거나 당겨 보세요',
      frame.boardForce || 0,
      frame.boardTarget || '산마루 화물 힘 측정판',
      Boolean(frame.boardMoving),
    );

    renderer.render(scene, camera);
  }

  function dispose() {
    observer.disconnect();
    for (const r of resources) r.dispose();
    for (const t of textures) t.dispose();
    renderer.dispose();
  }

  return {
    canvas,
    camera,
    scene,
    targets,
    emptyCrate,
    heavyCrate,
    doorHinge,
    drawerGroup,
    render,
    dispose,
  };
}
