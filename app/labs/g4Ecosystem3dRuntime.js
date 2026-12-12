import { dress } from './wildlife.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLabCameraRig } from './labCamera3d.js';
import {
  ecoLessons,
  ecoLabelsFor,
  ecoRecord,
  initialEcoState,
  computeEnvironment,
  stepEcosystem,
  classifyComponent,
  classifyRole,
  validateFoodLink,
  validateProtectionPlacement,
} from '../physics/g4Ecosystem.js';

const MODEL_URL = '/models/g4-eco-pond-world.glb';

const INSPECT_DESCRIPTIONS = {
  Water: '연못의 물 — 살아 있지 않지만 개구리·달팽이·물풀이 살아가는 공간과 수분을 제공해요.',
  Stone: '물가 돌 — 살아 있지 않지만 개구리와 달팽이가 쉬거나 숨는 서식 환경을 이루어요.',
  Grass: '물가 풀·갈대 — 햇빛과 물로 스스로 자라며 곤충과 달팽이의 먹이가 되는 생물이에요.',
  Reed: '갈대 — 햇빛을 받아 광합성으로 스스로 양분을 만들고 산소를 내보내요.',
  Frog: '참개구리 — 숨을 쉬고 뛰며 메뚜기와 나방을 잡아먹고 살아가는 생물이에요.',
  Snail: '연못 달팽이 — 물가 돌과 갈대를 기어 다니며 물풀을 갉아 먹는 생물이에요.',
  Grasshopper: '벼메뚜기 — 뒷다리로 뛰며 물가 풀잎을 갉아 먹는 1차 소비자예요.',
  Moth: '연못 나방 — 날개를 퍼덕이며 갈대 사이를 날아다니고 개구리의 먹이가 돼요.',
  Snake: '물뱀(유혈목이) — 물가를 기어 다니며 개구리를 잡아먹는 상위 소비자예요.',
  Fungus: '버섯(균류) — 썩은 통나무와 떨어진 낙엽을 분해해 흙의 양분으로 되돌려요.',
};

const PROTECTION_ZONES = {
  Bank: { pos: new THREE.Vector3(0.78, 0.08, 0.50), radius: 0.42, label: '짓밟힌 물가' },
  Drain: { pos: new THREE.Vector3(0.62, 0.11, -0.76), radius: 0.42, label: '배수구 앞' },
  Gate: { pos: new THREE.Vector3(1.26, 0.14, 0.62), radius: 0.42, label: '산책길 입구' },
};

const PROTECTION_HOMES = {
  Deck: new THREE.Vector3(-1.08, 0.16, 0.88),
  Bin: new THREE.Vector3(-0.48, 0.16, 0.92),
  Sign: new THREE.Vector3(0.14, 0.16, 0.92),
};

function terrainHeight(x, z) {
  const nx = x / 1.8;
  const nz = z / 1.25;
  const dist = Math.hypot((nx + 0.14) / 0.74, (nz - 0.04) / 0.62);
  let y;
  if (dist < 0.72) {
    y = -0.22 * (1 - (dist / 0.72) ** 2.2) - 0.03;
  } else {
    const bank = Math.min(1, (dist - 0.72) / 0.55);
    y = -0.03 + 0.23 * (bank ** 0.85);
  }
  y += 0.016 * Math.sin(x * 3.1 + z * 2.4) * Math.min(1, Math.max(0, dist - 0.55));
  return y;
}

function makeArrowCurve(fromPos, toPos) {
  const mid = fromPos.clone().lerp(toPos, 0.5);
  mid.y = Math.max(fromPos.y, toPos.y) + 0.34;
  const curve = new THREE.QuadraticBezierCurve3(
    fromPos.clone().add(new THREE.Vector3(0, 0.10, 0)),
    mid,
    toPos.clone().add(new THREE.Vector3(0, 0.10, 0)),
  );
  const group = new THREE.Group();
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, 0.016, 8, false),
    new THREE.MeshStandardMaterial({ color: 0xffb32c, emissive: 0xff8800, emissiveIntensity: 0.45, roughness: 0.35 }),
  );
  group.add(tube);
  const tipPos = curve.getPoint(0.95);
  const tangent = curve.getTangent(0.95).normalize();
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.048, 0.11, 10),
    new THREE.MeshStandardMaterial({ color: 0xff9900, emissive: 0xff6600, emissiveIntensity: 0.5, roughness: 0.3 }),
  );
  cone.position.copy(tipPos);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
  group.add(cone);
  return group;
}

export async function mountG4Ecosystem3D(canvas, quest, options = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcde7f7);
  scene.fog = new THREE.Fog(0xcde7f7, 7.5, 16.0);

  const bounds = new THREE.Box3(new THREE.Vector3(-1.48, -0.15, -1.05), new THREE.Vector3(1.48, 0.72, 1.05));
  const cameraRig = createLabCameraRig(canvas, bounds, {
    direction: new THREE.Vector3(0.32, 2.35, 3.15),
    fov: 38,
    padding: 0.94,
    minZoom: 0.16,
    maxZoom: 2.2,
    maxPolar: 1.48,
    minPolar: 0.24,
    minAzimuth: -Math.PI,
    maxAzimuth: Math.PI,
  });
  const { camera } = cameraRig;
  const outside = canvas.closest('[data-field-site]') ? await import('./fieldLandscape.js') : null;
  const leaveField = await outside?.fieldSurroundings(canvas,scene,null,null,terrainHeight);

  // Natural outdoor pond lighting
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x567048, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff5dc, 1.85);
  sun.position.set(2.8, 4.6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 14;
  sun.shadow.camera.left = -2.4;
  sun.shadow.camera.right = 2.4;
  sun.shadow.camera.top = 2.0;
  sun.shadow.camera.bottom = -2.0;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
  const world = gltf.scene;
  world.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = obj.name !== 'WaterSurfaceMesh' && obj.name !== 'PondTerrainMesh';
      obj.receiveShadow = true;
      obj.material = obj.material.clone();
    }
  });
  scene.add(world);

  const node = (name) => world.getObjectByName(name);
  const waterMesh = node('WaterSurface');
  const waterGeom = waterMesh?.geometry;
  const waterBasePos = waterGeom ? waterGeom.attributes.position.array.slice() : null;

  const frog = node('Frog');
  const frogThroat = node('FrogThroat');
  const snail = node('Snail');
  const hopper = node('Grasshopper');
  const moth = node('Moth');
  const mothWingL = node('MothWingL');
  const mothWingR = node('MothWingR');
  const snake = node('Snake');
  const fungus = node('Fungus');
  const reed = node('Reed');
  const reedBack = node('ReedBack');
  const bankReeds = node('BankReeds');
  const grass = node('Grass');
  const grass2 = node('Grass2');
  const fallenLog = node('FallenLog');
  const stone = node('Stone');
  if(outside)node('PondTerrain').visible=false;
  const frogPose=dress(frog,'frog',-Math.PI/2);
  const snailPose=dress(snail,'snail',-Math.PI/2);
  const hopperPose=dress(hopper,'hopper',-Math.PI/2);
  // Bend the existing textured snake along the spine, from neck to tail.
  const spine=[];
  snake?.traverse(obj=>{
    if(obj.isMesh)spine.push([obj.geometry.attributes.position,obj.geometry.attributes.position.array.slice()]);
  });
  const lilies = [node('WaterLily0'), node('WaterLily1'), node('WaterLily2')].filter(Boolean);
  const culvert = node('Culvert');
  const litter = node('Litter');
  const deck = node('Deck');
  const bin = node('Bin');
  const sign = node('Sign');

  // Show conservation props only in pond-protection
  const isProtection = quest === 'pond-protection';
  if (culvert) culvert.visible = isProtection;
  if (litter) litter.visible = isProtection;
  for (const [id, mesh] of [['Deck', deck], ['Bin', bin], ['Sign', sign]]) {
    if (!mesh) continue;
    mesh.visible = isProtection;
    if (isProtection) mesh.position.copy(PROTECTION_HOMES[id]);
  }

  // Highlight selection ring
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.175, 32),
    new THREE.MeshBasicMaterial({ color: 0xffcc22, side: THREE.DoubleSide, transparent: true, opacity: 0.86, depthTest: false }),
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.renderOrder = 5;
  ringMesh.visible = false;
  scene.add(ringMesh);

  // Zone rings for pond-protection
  const zoneRings = {};
  if (isProtection) {
    for (const [zid, info] of Object.entries(PROTECTION_ZONES)) {
      const zr = new THREE.Mesh(
        new THREE.RingGeometry(0.20, 0.25, 28),
        new THREE.MeshBasicMaterial({ color: 0xef6c4d, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthTest: false }),
      );
      zr.rotation.x = -Math.PI / 2;
      zr.renderOrder = 4;
      zr.position.set(info.pos.x, info.pos.y + 0.03, info.pos.z);
      scene.add(zr);
      zoneRings[zid] = zr;
    }
  }

  // Fallen leaves & oxygen / nutrient particles
  const leafGroup = new THREE.Group();
  const leafMeshes = [];
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xb8682c, roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 10; i++) {
    const lf = new THREE.Mesh(new THREE.CircleGeometry(0.032, 7), leafMat);
    lf.rotation.x = -Math.PI / 2 + (i % 3 - 1) * 0.2;
    lf.position.set(0.84 + (i % 5) * 0.045, 0.22 + (i % 2) * 0.015, -0.73 + Math.floor(i / 5) * 0.08);
    lf.visible = false;
    leafGroup.add(lf);
    leafMeshes.push(lf);
  }
  scene.add(leafGroup);

  const bubbleGroup = new THREE.Group();
  const bubbles = [];
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), bubbleMat);
    b.position.set(-0.95 + (i % 4) * 0.14, 0.02 + (i % 3) * 0.08, -0.52 + Math.floor(i / 4) * 0.12);
    bubbleGroup.add(b);
    bubbles.push({ mesh: b, phase: i * 0.6 });
  }
  scene.add(bubbleGroup);

  // Food-web 3D arrows group
  const arrowGroup = new THREE.Group();
  scene.add(arrowGroup);
  const arrowMap = new Map();

  // Pickable registry
  const pickables = [];
  const registerPickable = (rootObj, partId) => {
    if (!rootObj) return;
    rootObj.traverse((m) => {
      if (m.isMesh) {
        m.userData.ecoPart = partId;
        pickables.push(m);
      }
    });
  };
  if (isProtection) {
    registerPickable(deck, 'Deck');
    registerPickable(bin, 'Bin');
    registerPickable(sign, 'Sign');
    registerPickable(culvert, 'Drain');
    registerPickable(bankReeds, 'Bank');
  } else {
    registerPickable(frog, 'Frog');
    registerPickable(snail, 'Snail');
    registerPickable(hopper, 'Grasshopper');
    registerPickable(moth, 'Moth');
    registerPickable(snake, 'Snake');
    registerPickable(fungus, 'Fungus');
    registerPickable(fallenLog, 'Fungus');
    registerPickable(reed, 'Reed');
    registerPickable(reedBack, 'Reed');
    registerPickable(grass, 'Grass');
    registerPickable(grass2, 'Grass');
    registerPickable(stone, 'Stone');
    registerPickable(waterMesh, 'Water');
  }

  // Runtime state
  let eco = initialEcoState(quest);
  let saved = ecoRecord(quest, options.initialValue);
  let selectedId = null;
  let linkFromId = null;
  let heldProp = null;
  let animTime = 0;
  let lastFrame = performance.now();
  let rafId = 0;
  let disposed = false;

  const anchors = {
    Water: waterMesh,
    Stone: stone,
    Grass: grass,
    Reed: reed,
    Frog: frog,
    Snail: snail,
    Grasshopper: hopper,
    Moth: moth,
    Snake: snake,
    Fungus: fungus,
    Deck: deck,
    Bin: bin,
    Sign: sign,
  };
  const anchorNode = id => anchors[id];

  function freeMeshes(root) {
    const resources = new Set();
    root.traverse(node => {
      if(node.geometry)resources.add(node.geometry);
      if(node.material)resources.add(node.material);
    });
    for(const resource of resources)resource.dispose();
  }

  function syncArrows() {
    if (quest !== 'pond-food-web') return;
    for (const [k, obj] of arrowMap) {
      if (!saved.entries[k]) {
        arrowGroup.remove(obj);
        freeMeshes(obj);
        arrowMap.delete(k);
      }
    }
    for (const link of ecoLessons['pond-food-web'].links) {
      if (saved.entries[link.id] && !arrowMap.has(link.id)) {
        const a = anchorNode(link.from);
        const b = anchorNode(link.to);
        if (a && b) {
          const arr = makeArrowCurve(a.position, b.position);
          arrowGroup.add(arr);
          arrowMap.set(link.id, arr);
        }
      }
    }
  }

  let lastReading;
  function emitSnapshot(hintText, refreshControls = true) {
    const env = computeEnvironment(eco);
    const readingParts = [
      `햇빛 ${Math.round(eco.sunlight * 100)}%`,
      `수위 ${Math.round(eco.waterLevel * 100)}%`,
      `수온 ${env.temp.toFixed(1)} °C`,
      `용존산소 ${env.dissolvedO2.toFixed(1)} mg/L`,
      `생태 건강도 ${env.health}%`,
    ];
    if (quest === 'pond-roles') {
      readingParts.push(`광합성 ${Math.round(env.photoRate * 100)}%`, `흙 양분 ${Math.round(eco.soilNutrients * 100)}%`);
    } else if (quest === 'pond-food-web') {
      readingParts.push(
        `풀 ${Math.round(eco.grass)}`,
        `메뚜기 ${Math.round(eco.grasshopper)}`,
        `나방 ${Math.round(eco.moth)}`,
        `개구리 ${Math.round(eco.frog)}`,
        `뱀 ${Math.round(eco.snake)}`,
      );
    } else if (quest === 'pond-protection') {
      readingParts.push(`물 맑기 ${env.clarity}%`, `개구리 활동 ${env.frogActivity}%`);
    }
    const reading = readingParts.join(' · ');
    if (reading !== lastReading) {
      lastReading = reading;
      options.onLiveReading?.(reading);
    }
    // Only direct actions and new observations change the React controls.
    // Periodic population readings belong to the live readout.
    if (refreshControls) options.onEcoState?.({
      selectedId,
      linkFromId,
      sunlight: Math.round(eco.sunlight * 100),
      waterLevel: Math.round(eco.waterLevel * 100),
      soilNutrients: Math.round(eco.soilNutrients * 100),
      detritusAdded: eco.detritusAdded,
      decompositionObserved: eco.decompositionObserved,
      perturbed: eco.perturbed,
      env,
      populations: {
        grass: Math.round(eco.grass),
        grasshopper: Math.round(eco.grasshopper),
        moth: Math.round(eco.moth),
        frog: Math.round(eco.frog),
        snake: Math.round(eco.snake),
      },
      inspected: { ...eco.inspected },
      placed: { ...eco.placed },
    });
    if (hintText) options.onHint?.(hintText);
  }

  function emitChange() {
    options.onChange?.({
      ecoVersion: saved.ecoVersion,
      entries: saved.entries,
      ready: saved.ready,
    });
  }

  function markEntry(id, value, message) {
    if (saved.entries[id] === value) {
      // A repeated link still clears the pending selection in the controls.
      emitSnapshot(quest === 'pond-food-web' ? `이미 연결했어요 · ${value}` : message);
      return;
    }
    saved = ecoRecord(quest, { ecoVersion: saved.ecoVersion, entries: { ...saved.entries, [id]: value } });
    syncArrows();
    emitSnapshot(message);
    emitChange();
  }

  function restoreFromSaved(initialVal, notifyChange = false) {
    cancelPointer();
    eco = initialEcoState(quest);
    saved = ecoRecord(quest, initialVal);
    selectedId = null;
    linkFromId = null;
    heldProp = null;
    ringMesh.visible = false;
    if (isProtection) {
      for (const m of ecoLessons['pond-protection'].measures) {
        const done = Boolean(saved.entries[m.id]);
        eco.placed[m.id] = done;
        const mesh = anchorNode(m.id);
        if (mesh) mesh.position.copy(done ? PROTECTION_ZONES[m.zone].pos : PROTECTION_HOMES[m.id]);
      }
      if (saved.entries.Recovery) eco.recoveryWeeks = 6;
    }
    syncArrows();
    emitSnapshot(saved.ready ? '모든 관찰을 기록했어요.' : ecoLessons[quest].guide);
    if (notifyChange) emitChange();
  }

  // Pointer & Camera Interaction
  const raycaster = new THREE.Raycaster();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.18);
  const hitPt = new THREE.Vector3();
  let pointerMode = null, pointerId = null;
  function cancelPointer(e) {
    if (pointerId === null || (e && e.pointerId !== pointerId)) return;
    if (heldProp) heldProp.mesh.position.copy(PROTECTION_HOMES[heldProp.id]);
    heldProp = null;
    pointerMode = null;
    const id = pointerId;
    pointerId = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.style.cursor = 'grab';
  }
  let dragMoved = false;
  let downPos = { x: 0, y: 0 };
  let prevPos = { x: 0, y: 0 };

  function setRay(e) {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = -((e.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera({ x, y }, camera);
  }

  function pickPart(e) {
    setRay(e);
    const hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return null;
    // Prefer organisms/props over WaterSurface when overlapping
    const nonWater = hits.find((h) => h.object.userData.ecoPart && h.object.userData.ecoPart !== 'Water');
    const chosen = nonWater || hits[0];
    return { part: chosen.object.userData.ecoPart, point: chosen.point };
  }

  function handleSelectPart(partId) {
    if (!partId) return;
    if (quest === 'pond-components') {
      const normalized = partId === 'Reed' ? 'Grass' : partId;
      selectedId = normalized;
      eco.inspected[normalized] = true;
      emitSnapshot(INSPECT_DESCRIPTIONS[normalized] || ecoLessons[quest].guide);
      return;
    }
    if (quest === 'pond-roles') {
      selectedId = partId;
      eco.inspected[partId] = true;
      emitSnapshot(INSPECT_DESCRIPTIONS[partId] || ecoLessons[quest].guide);
      return;
    }
    if (quest === 'pond-food-web') {
      const foodSpecies = ['Grass', 'Grasshopper', 'Moth', 'Frog', 'Snake'];
      const mapped = partId === 'Reed' ? 'Grass' : partId;
      if (!foodSpecies.includes(mapped)) return;
      selectedId = mapped;
      eco.inspected[mapped] = true;
      if (!linkFromId) {
        linkFromId = mapped;
        emitSnapshot(`${INSPECT_DESCRIPTIONS[mapped]} (먹이 출발 선택됨 → 이제 이 생물을 먹는 포식자를 누르세요)`);
      } else if (linkFromId === mapped) {
        linkFromId = null;
        emitSnapshot('선택을 취소했어요. 먹이가 되는 생물부터 다시 누르세요.');
      } else {
        const res = validateFoodLink(linkFromId, mapped);
        linkFromId = null;
        if (!res.ok) {
          emitSnapshot(res.message);
        } else {
          markEntry(res.id, res.value, `먹이그물 연결 완료 · ${res.value}`);
        }
      }
      return;
    }
    if (quest === 'pond-protection') {
      selectedId = partId;
      emitSnapshot(ecoLessons[quest].guide);
    }
  }

  function onPointerDown(e) {
    if (pointerId !== null || (e.button !== 0 && e.button !== 2)) return;
    pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    downPos = { x: e.clientX, y: e.clientY };
    prevPos = { ...downPos };
    dragMoved = false;
    const hit = pickPart(e);
    if (e.button === 0 && isProtection && hit && ['Deck', 'Bin', 'Sign'].includes(hit.part) && !eco.placed[hit.part]) {
      heldProp = { id: hit.part, mesh: anchorNode(hit.part) };
      pointerMode = 'drag';
      canvas.style.cursor = 'grabbing';
      return;
    }
    pointerMode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
    canvas.style.cursor = 'grabbing';
  }

  function onPointerMove(e) {
    if (pointerId !== null && e.pointerId !== pointerId) return;
    if (!pointerMode) {
      const hit = pickPart(e);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      return;
    }
    const dx = e.clientX - prevPos.x;
    const dy = e.clientY - prevPos.y;
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 4) dragMoved = true;
    prevPos = { x: e.clientX, y: e.clientY };

    if (pointerMode === 'drag' && heldProp) {
      setRay(e);
      if (raycaster.ray.intersectPlane(dragPlane, hitPt)) {
        heldProp.mesh.position.set(
          THREE.MathUtils.clamp(hitPt.x, -1.65, 1.65),
          0.22,
          THREE.MathUtils.clamp(hitPt.z, -1.10, 1.10),
        );
      }
    } else if (pointerMode === 'orbit') {
      cameraRig.orbitBy(dx, dy);
    } else if (pointerMode === 'pan') {
      cameraRig.panBy(dx, dy);
    }
  }

  function onPointerUp(e) {
    if (!pointerMode || e.pointerId !== pointerId) return;
    pointerId = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (pointerMode === 'drag' && heldProp) {
      const { id, mesh } = heldProp;
      let nearestZone = null;
      let bestDist = Infinity;
      for (const [zid, info] of Object.entries(PROTECTION_ZONES)) {
        const d = Math.hypot(mesh.position.x - info.pos.x, mesh.position.z - info.pos.z);
        if (d < bestDist) { bestDist = d; nearestZone = zid; }
      }
      if (nearestZone && bestDist <= PROTECTION_ZONES[nearestZone].radius) {
        const res = validateProtectionPlacement(id, nearestZone);
        if (res.ok) {
          eco.placed[id] = true;
          mesh.position.copy(PROTECTION_ZONES[nearestZone].pos);
          markEntry(id, res.value, `${ecoLessons['pond-protection'].measures.find((m) => m.id === id).label} 설치 완료!`);
        } else {
          mesh.position.copy(PROTECTION_HOMES[id]);
          emitSnapshot(res.message);
        }
      } else {
        mesh.position.copy(PROTECTION_HOMES[id]);
        emitSnapshot('훼손된 구역 표시(붉은 원) 위에 시설을 놓아 주세요.');
      }
      heldProp = null;
    } else if (!dragMoved) {
      const hit = pickPart(e);
      if (hit) handleSelectPart(hit.part);
    }
    pointerMode = null;
    canvas.style.cursor = 'grab';
  }

  function onWheel(e) {
    e.preventDefault();
    cameraRig.zoomBy(e.deltaY);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  const preventMenu = e => e.preventDefault();
  canvas.addEventListener('contextmenu', preventMenu);

  let lastW = 0;
  let lastH = 0;
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    if (lastW !== w || lastH !== h) {
      lastW = w;
      lastH = h;
      renderer.setSize(w, h, false);
      cameraRig.resize();
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  // Expose live animation & ecological updates
  function updateVisuals(dt) {
    animTime += dt;
    eco = stepEcosystem(eco, dt);
    const env = computeEnvironment(eco);

    // 1. Lighting & Sky respond to sunlight
    const sunMix = 0.25 + 0.75 * eco.sunlight;
    sun.intensity = 0.35 + 1.65 * eco.sunlight;
    hemi.intensity = 0.35 + 0.65 * eco.sunlight;
    scene.background.setRGB(0.42 + 0.38 * sunMix, 0.56 + 0.35 * sunMix, 0.68 + 0.29 * sunMix);
    scene.fog.color.copy(scene.background);

    // 2. Water level, color (clarity/pollution), and gentle surface ripples
    const waterY = -0.11 + 0.11 * eco.waterLevel;
    if (waterMesh && waterGeom && waterBasePos) {
      waterMesh.position.y = waterY;
      const poll = env.pollution;
      waterMesh.material.color.setRGB(
        0.13 + 0.24 * poll,
        0.48 - 0.16 * poll,
        0.58 - 0.38 * poll,
      );
      waterMesh.material.opacity = 0.62 + 0.24 * poll;
      const posArr = waterGeom.attributes.position.array;
      for (let i = 0; i < posArr.length; i += 3) {
        const bx = waterBasePos[i];
        const bz = waterBasePos[i + 2];
        posArr[i + 1] = 0.008 * Math.sin(bx * 5.2 + animTime * 2.1) * Math.cos(bz * 4.8 + animTime * 1.6);
      }
      waterGeom.attributes.position.needsUpdate = true;
    }

    // 3. Water lilies bob on water surface
    lilies.forEach((lily, idx) => {
      lily.position.y = waterY + 0.003 + 0.004 * Math.sin(animTime * 1.9 + idx * 1.4);
      lily.rotation.y = 0.2 * Math.sin(animTime * 0.5 + idx);
    });

    // 4. Reeds & Grass sway + growth/trampling scale
    const plantScale = 0.55 + 0.50 * (eco.reed / 85);
    if (reed) {
      reed.scale.y = plantScale;
      reed.rotation.z = 0.04 * Math.sin(animTime * 1.7);
    }
    if (reedBack) {
      reedBack.scale.y = plantScale * 1.05;
      reedBack.rotation.z = 0.035 * Math.sin(animTime * 1.5 + 1.1);
    }
    if (bankReeds) {
      const bankH = isProtection ? (0.28 + 0.80 * (1 - eco.trampling)) : plantScale * 0.95;
      bankReeds.scale.y = bankH;
      bankReeds.rotation.z = 0.03 * Math.sin(animTime * 1.8 + 0.6);
    }
    if (grass) grass.scale.y = 0.5 + 0.55 * (eco.grass / 85);
    if (grass2) grass2.scale.y = 0.5 + 0.55 * (eco.grass / 85);

    // 5. Frog living animation (throat pulse + natural hopping between lily pads)
    if (frog) {
      const act = env.frogActivity / 100;
      if (frogThroat) {
        const pulse = 1.0 + 0.26 * act * (0.5 + 0.5 * Math.sin(animTime * 5.2));
        frogThroat.scale.set(pulse, pulse, pulse);
      }
      const hopPhase = (animTime * (0.45 + 0.45 * act)) % 4.0;
      const stride=hopPhase%2;
      const hopArc=stride<.7?Math.sin(stride/.7*Math.PI)*.14*act:0;
      frogPose(animTime,hopArc/.14);
      const padA = { x: -0.18, z: 0.28 };
      const padB = { x: 0.12, z: -0.18 };
      const mix = hopPhase < 0.7 ? hopPhase / 0.7 : hopPhase < 2.0 ? 1 : hopPhase < 2.7 ? 1 - (hopPhase - 2.0) / 0.7 : 0;
      const smooth = mix * mix * (3 - 2 * mix);
      frog.position.set(
        THREE.MathUtils.lerp(padA.x, padB.x, smooth),
        waterY + 0.012 + hopArc,
        THREE.MathUtils.lerp(padA.z, padB.z, smooth),
      );
      frog.rotation.y = (hopPhase < 2.0 ? 2.55 : -0.58) + 0.08 * Math.sin(animTime * 1.3);
      frog.scale.setScalar(isProtection ? 0.65 + 0.40 * act : 1.0);
    }

    // 6. Snail gliding gently along bank edge
    if (snail) {
      snailPose(animTime);
      const t = animTime * 0.16;
      const sx = -0.78 + 0.14 * Math.sin(t);
      const sz = 0.50 + 0.07 * Math.cos(t);
      snail.position.set(sx, Math.max(waterY + 0.01, terrainHeight(sx, sz) + 0.004), sz);
      snail.rotation.y = Math.atan2(0.14 * Math.cos(t), -0.07 * Math.sin(t));
    }

    // 7. Grasshopper hopping between grass tufts
    if (hopper) {
      const hp = (animTime * 0.7) % 3.2;
      const phase=hp%1.6;
      const jump=phase<.45?Math.sin(phase/.45*Math.PI)*.16:0;
      hopperPose(animTime,jump/.16);
      const u = hp < 0.45 ? hp / 0.45 : hp < 1.6 ? 1 : hp < 2.05 ? 1 - (hp - 1.6) / 0.45 : 0;
      const hx = THREE.MathUtils.lerp(0.68, 0.96, u);
      const hz = THREE.MathUtils.lerp(0.38, 0.22, u);
      hopper.position.set(hx, terrainHeight(hx, hz) + 0.012 + jump, hz);
      hopper.rotation.y = hp < 1.6 ? 0.92 : -2.22;
      hopper.visible = eco.grasshopper > 10;
    }

    // 8. Moth fluttering in 3D figure-8 above reeds
    if (moth) {
      const mt = animTime * 0.85;
      const mx = 0.25 + 0.42 * Math.sin(mt);
      const mz = -0.28 + 0.26 * Math.sin(mt * 2.0);
      const my = 0.44 + 0.07 * Math.sin(mt * 3.1);
      moth.position.set(mx, my, mz);
      moth.rotation.y = Math.atan2(0.42 * Math.cos(mt), 0.52 * Math.cos(mt * 2.0));
      const flap = 0.68 * Math.sin(animTime * 22.0);
      if (mothWingL) mothWingL.rotation.z = flap;
      if (mothWingR) mothWingR.rotation.z = -flap;
    }

    // 9. Snake slithering smoothly along back bank (flush on terrain)
    if (snake) {
      const st = animTime * 0.28;
      const nx = 1.06 + 0.14 * Math.sin(st);
      const nz = -0.28 + 0.18 * Math.cos(st);
      for(const [pos,rest] of spine){
        for(let j=0;j<pos.count;j++){
          const u=THREE.MathUtils.clamp((.25-rest[3*j+2])/.53,0,1);
          pos.setX(j,rest[j*3]+.045*u*Math.sin(u*8-animTime*4));
        }
        pos.needsUpdate=true;
      }
      snake.position.set(nx, terrainHeight(nx, nz) + 0.014, nz);
      snake.rotation.y = Math.atan2(0.14 * Math.cos(st), -0.18 * Math.sin(st)) + 0.12 * Math.sin(animTime * 3.6);
    }

    // 10. Fungus & decomposing fallen leaves on FallenLog
    if (fungus) {
      const fScale = 0.88 + 0.28 * eco.fungusActivity;
      fungus.scale.setScalar(fScale);
    }
    leafMeshes.forEach((lf, i) => {
      const showLeaf = eco.detritus > (i + 0.5) / leafMeshes.length;
      lf.visible = showLeaf;
      lf.scale.setScalar(0.5 + 0.5 * eco.detritus);
    });

    // 11. Oxygen bubbles rising from reeds proportional to photosynthesis
    bubbles.forEach(({ mesh, phase }) => {
      const rate = env.photoRate;
      mesh.visible = rate > 0.15;
      const cycle = (animTime * (0.4 + 0.9 * rate) + phase) % 1.0;
      mesh.position.y = waterY - 0.10 + cycle * 0.12;
      mesh.scale.setScalar(0.6 + 0.6 * rate);
    });

    // 12. Litter visibility & zone rings in pond-protection
    if (isProtection) {
      if (litter) litter.visible = eco.litterRunoff > 0.18;
      for (const m of ecoLessons['pond-protection'].measures) {
        const zr = zoneRings[m.zone];
        if (zr) zr.visible = !eco.placed[m.id];
      }
      if (eco.placed.Deck && eco.placed.Bin && eco.placed.Sign && eco.recoveryWeeks >= 2.2 && !saved.entries.Recovery) {
        markEntry('Recovery', `생태 건강도 ${env.health}% · 용존산소 ${env.dissolvedO2.toFixed(1)} mg/L`,
          `연못이 회복되었어요! (건강도 ${env.health}%, 용존산소 ${env.dissolvedO2.toFixed(1)} mg/L)`);
      }
    }

    // 13. Selection ring tracks inspected organism/element
    if (selectedId && anchorNode(selectedId)) {
      const p = anchorNode(selectedId).position;
      ringMesh.visible = true;
      ringMesh.position.set(p.x, Math.max(waterY + 0.02, p.y + 0.02), p.z);
    } else {
      ringMesh.visible = false;
    }

    // 14. Auto-record perturbation observation after model days elapse
    if (quest === 'pond-food-web' && eco.perturbed && eco.perturbationDays >= 3.2 && !saved.entries.Perturb) {
      markEntry(
        'Perturb',
        `메뚜기 감소 → 개구리 ${Math.round(eco.frog)} (나방으로 먹이 전환)`,
        `메뚜기가 줄었지만 개구리가 나방도 먹어 급감을 일부 완화했어요 (개구리 ${Math.round(eco.frog)}, 나방 ${Math.round(eco.moth)}).`,
      );
    }
  }

  let uiTimer = 0;
  function animate(now) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    updateVisuals(dt);
    uiTimer += dt;
    if (uiTimer >= 0.25) {
      uiTimer = 0;
      emitSnapshot(undefined, false);
    }
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  restoreFromSaved(options.initialValue);
  rafId = requestAnimationFrame(animate);

  return {
    action(type, payload) {
      if (type === 'inspect') {
        handleSelectPart(payload);
        return;
      }
      if (type === 'focus') {
        const node = anchorNode(payload);
        if (node) {
          const wp = new THREE.Vector3();
          node.getWorldPosition(wp);
          const close = ['Frog', 'Snail', 'Grasshopper', 'Moth', 'Snake', 'Fungus'].includes(payload);
          cameraRig.setView({
            azimuth: 0.25,
            polar: 1.05,
            distanceRatio: close ? 0.22 : 0.45,
            targetWorld: { x: wp.x, y: wp.y + 0.06, z: wp.z },
          });
          handleSelectPart(payload);
        }
        return;
      }
      if (type === 'sunlight') {
        eco.sunlight = THREE.MathUtils.clamp(Number(payload) / 100, 0.1, 1.0);
        if (quest === 'pond-components' && eco.sunlight <= 0.45 && !saved.entries.AbioticEffect) {
          eco.abioticTested = true;
          const env = computeEnvironment(eco);
          markEntry('AbioticEffect', `햇빛 ${Math.round(eco.sunlight * 100)}% → 광합성 ${Math.round(env.photoRate * 100)}%`,
            '햇빛이 줄어들자 수온과 물풀의 광합성이 함께 줄어드는 것을 관찰했어요!');
        } else {
          emitSnapshot(`햇빛 세기를 ${Math.round(eco.sunlight * 100)}%로 조절했어요.`);
        }
        return;
      }
      if (type === 'waterLevel') {
        eco.waterLevel = THREE.MathUtils.clamp(Number(payload) / 100, 0.2, 1.0);
        if (quest === 'pond-components' && eco.waterLevel <= 0.45 && !saved.entries.AbioticEffect) {
          eco.abioticTested = true;
          const env = computeEnvironment(eco);
          markEntry('AbioticEffect', `수위 ${Math.round(eco.waterLevel * 100)}% → 개구리 활동 ${env.frogActivity}%`,
            '연못 수위가 낮아지자 개구리 활동과 서식 공간이 줄어드는 것을 관찰했어요!');
        } else {
          emitSnapshot(`연못 수위를 ${Math.round(eco.waterLevel * 100)}%로 조절했어요.`);
        }
        return;
      }
      if (type === 'classifyComponent') {
        const res = classifyComponent(eco, selectedId, payload);
        if (!res.ok) emitSnapshot(res.message);
        else markEntry(selectedId, res.value, `${ecoLabelsFor(quest)[selectedId]} → ${res.value} 분류 완료!`);
        return;
      }
      if (type === 'addDetritus') {
        eco.detritus = 0.95;
        eco.detritusAdded = true;
        selectedId = 'Fungus';
        eco.inspected.Fungus = true;
        emitSnapshot('썩은 통나무에 낙엽을 떨어뜨렸어요. 버섯이 낙엽을 분해해 흙 양분이 늘어나는 모습을 살펴보세요.');
        return;
      }
      if (type === 'classifyRole') {
        const res = classifyRole(eco, selectedId, payload);
        if (!res.ok) emitSnapshot(res.message);
        else markEntry(selectedId, res.value, `${ecoLabelsFor(quest)[selectedId]} → ${res.value} 분류 완료!`);
        return;
      }
      if (type === 'connectFood') {
        const [fromId, toId] = payload;
        const res = validateFoodLink(fromId, toId);
        if (!res.ok) emitSnapshot(res.message);
        else markEntry(res.id, res.value, `먹이그물 연결 완료 · ${res.value}`);
        return;
      }
      if (type === 'perturb') {
        eco.perturbed = true;
        eco.perturbationBaselineFrog = eco.frog;
        eco.perturbationDays = 0;
        eco.grasshopper = 12;
        emitSnapshot('메뚜기 개체 수를 줄였어요. 개구리가 나방으로 먹이를 전환하며 연못 개체 수가 어떻게 변하는지 관찰하세요.');
        return;
      }
      if (type === 'placeMeasure') {
        if (heldProp) return;
        const [measureId, zoneId] = payload;
        if (eco.placed[measureId]) return;
        const res = validateProtectionPlacement(measureId, zoneId);
        const mesh = anchorNode(measureId);
        if (!res.ok) {
          if (mesh) mesh.position.copy(PROTECTION_HOMES[measureId]);
          emitSnapshot(res.message);
        } else {
          eco.placed[measureId] = true;
          if (mesh) mesh.position.copy(PROTECTION_ZONES[zoneId].pos);
          markEntry(measureId, res.value, `${ecoLessons['pond-protection'].measures.find((m) => m.id === measureId).label} 설치 완료!`);
        }
        return;
      }
    },
    resetCamera: () => cameraRig.reset(),
    eyeLevel: () => cameraRig.setView({ azimuth: 0.12, polar: 1.38, distanceRatio: 0.72, targetWorld: { x: 0.1, y: 0.16, z: 0.0 } }),
    resetApparatus: () => {
      restoreFromSaved({}, true);
      options.onReset?.();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelPointer();
      resizeObserver.disconnect();
      cameraRig.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', cancelPointer);
      canvas.removeEventListener('lostpointercapture', cancelPointer);
      canvas.removeEventListener('contextmenu', preventMenu);
      canvas.removeEventListener('wheel', onWheel);
      leaveField?.();
      freeMeshes(scene);
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}

export const mountG4EcoComponents3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-components', options);
export const mountG4EcoRoles3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-roles', options);
export const mountG4EcoFoodWeb3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-food-web', options);
export const mountG4EcoProtection3D = (canvas, options) => mountG4Ecosystem3D(canvas, 'pond-protection', options);
