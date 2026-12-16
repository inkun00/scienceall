import { surfacePick, captureGrip, releaseGrip, planarGrip } from './surfaceGrip.js';
import { checkpointBodies, touchPick, closeView } from './benchTools.js';
import { cargoSample, differentBins, recordCargo } from '../physics/forceEvidence.js';
import { elapsedSeconds } from './frameTime.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../physics/piston3d.js';
import {
  CABINET,
  CRATES,
  SLIDE_RECORD_DISTANCE,
  WAREHOUSE_BOUNDS,
  createCargoPushState,
  forceToMarks,
  handForceVector,
  readCargoPush,
  staticFrictionLimit,
  stepCrateMotion,
  stepDoorHinge,
  stepDrawerSlide,
} from '../physics/cargoPush.js';
import { applyHandCursor, classifyPushPull } from './handCursor3d.js';

const STEP = 1 / 60;
const { clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);

function createWarehousePhysics(emptyStart, heavyStart) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;

  const wall = (x, y, z, hx, hy, hz) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0).setRestitution(0.05));

  wall(0, -0.12, 0, 4.2, 0.12, 2.2);
  wall(WAREHOUSE_BOUNDS.xMin - 0.08, 0.45, 0, 0.08, 0.45, 1.8);
  wall(WAREHOUSE_BOUNDS.xMax + 0.08, 0.45, 0, 0.08, 0.45, 1.8);
  wall(0, 0.45, WAREHOUSE_BOUNDS.zMin - 0.08, 3.4, 0.45, 0.08);
  wall(0, 0.45, WAREHOUSE_BOUNDS.zMax + 0.08, 3.4, 0.45, 0.08);
  wall(CABINET.x, CABINET.height / 2, CABINET.z, CABINET.halfW + 0.04, CABINET.height / 2, CABINET.halfD + 0.04);

  function makeCrateBody(spec, start) {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(start.x, spec.halfSize.y, start.z)
        .lockRotations()
        .setCcdEnabled(true),
    );
    const { x: hx, y: hy, z: hz } = spec.halfSize;
    const density = spec.mass / (8 * hx * hy * hz);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setDensity(density)
        .setFriction(0)
        .setRestitution(0.08),
      body,
    );
    return body;
  }

  return {
    world,
    empty: makeCrateBody(CRATES.empty, emptyStart),
    heavy: makeCrateBody(CRATES.heavy, heavyStart),
  };
}

export async function createCargoPushInteraction(view, { initialState, onChange, onHint, onHandMode } = {}) {
  await initializePhysics();
  const { canvas, camera, cameraRig } = view;

  let state = createCargoPushState(initialState);
  for (const id of ['heavy','empty']) {
    if (!cargoSample(state,id) || !['empty','heavy'].includes(state[id+'Bin'])) {
      state[id+'StartForce'] = state[id+'Sample'] = state[id+'Bin'] = null;
    }
  }
  const physics = createWarehousePhysics(state.emptyPose, state.heavyPose);

  const bundleRest = {x:-.59,y:.3,z:.61};
  const bundleStop = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(.34,.3,.34)
    .setTranslation(bundleRest.x,bundleRest.y,bundleRest.z));
  function syncBooks() {
    bundleStop.setEnabled(!state.booksLoaded);
    for (const id of ['empty','heavy']) {
      physics[id].collider(0).setMass(loadKind(id) === 'heavy' ? CRATES.heavy.mass : CRATES.empty.mass);
      physics[id].recomputeMassPropertiesFromColliders();
    }
  }
  syncBooks();
  let doorAngle = state.doorAngle;
  let doorOmega = 0;
  let drawerExt = state.drawerExt;
  let drawerVel = 0;

  let held = null;
  let restore;
  function loadKind(part) {
    return state.booksLoaded && state.bookBin === part ? 'heavy' : 'empty';
  }
  function setBundle(bin) {
    state = {...state, booksLoaded:Boolean(bin), bookBin:bin || state.bookBin};
    syncBooks();
    onHint?.(bin ? `${bin === 'heavy' ? 'B' : 'A'} 상자에 책을 실었어요. 두 상자의 출발 힘을 비교하세요.`
      : '책 묶음을 탁자에 내려놓았어요. 어느 쪽에도 다시 실을 수 있어요.');
  }
  let hovered = null;
  let handMode = 'idle';
  let dirty = false;
  let lastPublish = 0;
  let lastTime = performance.now();
  let accumulator = 0;
  let frameId = 0;
  let disposed = false;

  let boardTarget = '산마루 힘 눈금판';
  let boardForce = 0;
  let boardStatus = '상자·문·서랍을 직접 밀거나 당겨 보세요';
  let boardMoving = false;
  let activeForceArrow = null;

  const ray = new THREE.Raycaster();
  const dragPlane = new THREE.Plane();

  const bodyPos = (part) => {
    const t = physics[part].translation();
    return { x: t.x, y: t.y, z: t.z };
  };

  function setHandMode(next) {
    if (handMode === next) return;
    handMode = next;
    applyHandCursor(canvas, next);
    onHandMode?.(next);
  }

  function setRay(event) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    );
  }

  function pickPart() {
    return surfacePick(ray.intersectObjects(view.targets, false)) ?? null;
  }

  function intersectFloor(heightY) {
    dragPlane.setFromNormalAndCoplanarPoint(UP, new THREE.Vector3(0, heightY, 0));
    return ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
  }

  function publish(force = false) {
    if (restore || (!dirty && !force) || (!force && performance.now() - lastPublish < 240)) return;
    dirty = false;
    lastPublish = performance.now();
    const nextState = {
      ...state,
      doorAngle,
      drawerExt,
      emptyPose: bodyPos('empty'),
      heavyPose: bodyPos('heavy'),
    };
    state = nextState;
    const reading = readCargoPush(nextState);
    onChange?.(nextState, reading);
    if (differentBins(state) && !held && force && reading.ready) explainComparison();
  }

  function explainComparison() {
    const min = n => forceToMarks(n).toFixed(1);
    const name = id => id === 'empty' ? 'A' : 'B';
    const bins = `빈 ${name(state.emptyBin)} · 책을 실은 ${name(state.heavyBin)}`;
    onHint?.(`${bins} 비교 완료! 최소 힘(계산)은 ${min(state.emptyStartForce)}·${min(state.heavyStartForce)}칸, 출발 때 준 힘은 ${min(state.emptySample)}·${min(state.heavySample)}칸이에요.`);
  }
  const gestureHints = {
    door: '손바닥으로 보관함 윗문을 안쪽(위쪽)으로 밀어 내 몸에서 멀어지게 열어 보세요.',
    drawer: '서랍 손잡이를 잡아 몸쪽(아래쪽)으로 당겨 열어 보세요.',
    empty: '빈 상자를 밀거나 당겨 출발할 때 힘 눈금(칸)을 확인해 보세요.',
    heavy: '책이 가득 든 상자를 같은 바닥에서 밀거나 당겨 빈 상자와 비교해 보세요.',
  };

  function contextMenu(event) {
    event.preventDefault();
  }

  function wheel(event) {
    event.preventDefault();
    cameraRig.zoomBy(event.deltaY);
  }

  function doubleClick(event) {
    setRay(event);
    if (!pickPart()) {
      cameraRig.reset();
      onHint?.('카메라 시점을 처음 위치로 되돌렸어요.');
    }
  }

  function pointerDown(event) {
    if (held) return;

    // Right mouse button anywhere on canvas -> Pan camera position!
    if (event.pointerType === 'mouse' && event.button === 2) {
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      held = { part: 'pan', id: event.pointerId, lastX: event.clientX, lastY: event.clientY };
      setHandMode('pan');
      return;
    }

    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const picked = touchPick(event,setRay,pickPart);

    // Left button on empty space -> Orbit camera viewing angle!
    if (!picked) {
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      held = { part: 'orbit', id: event.pointerId, lastX: event.clientX, lastY: event.clientY };
      setHandMode('orbit');
      return;
    }

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    captureGrip(canvas,picked);
    let { part, point } = picked;
    const rewind = checkpointBodies([physics.empty,physics.heavy]);
    const before = { ...state, doorAngle, drawerExt };
    const velocities = [doorOmega,drawerVel];
    restore = () => {
      state = before;
      doorAngle = before.doorAngle;
      drawerExt = before.drawerExt;
      [doorOmega,drawerVel] = velocities;
      rewind();
      syncBooks();
    };
    if (part === 'books') {
      const start=state.booksLoaded?bodyPos(state.bookBin):bundleRest;
      held={part,id:event.pointerId,target:{...start},height:point.y,offset:planarGrip(point,start)};
      setHandMode('grab');
      onHint?.('책 묶음을 A 또는 B 상자 위로 옮겨 보세요. 밖에 놓으면 다시 내릴 수 있어요.');
      return;
    }
    if (part === 'empty' || part === 'heavy') {
      const origin = bodyPos(part);
      const floorHit=point;
      held = {
        part,
        id: event.pointerId,
        startPose: { ...origin },
        height:point.y,grabOffset:{x:floorHit.x-origin.x,z:floorHit.z-origin.z},
        target: { x: origin.x, z: origin.z },
      };
      setHandMode('grab');
    } else if (part === 'door') {
      held = {
        part,
        id: event.pointerId,
        startClientY: event.clientY,
        lastClientY: event.clientY,
        startAngle: doorAngle,
        targetAngle: doorAngle,
      };
      setHandMode('push');
    } else if (part === 'drawer') {
      held = {
        part,
        id: event.pointerId,
        startClientY: event.clientY,
        lastClientY: event.clientY,
        startExt: drawerExt,
        targetExt: drawerExt,
      };
      setHandMode('pull');
    }
    onHint?.(gestureHints[part in CRATES ? loadKind(part) : part] || '');
  }

  function pointerMove(event) {
    if (held && held.id !== event.pointerId) return;

    if (held?.part === 'orbit') {
      cameraRig.orbitBy(event.clientX - held.lastX, event.clientY - held.lastY);
      held.lastX = event.clientX;
      held.lastY = event.clientY;
      return;
    }
    if (held?.part === 'pan') {
      cameraRig.panBy(event.clientX - held.lastX, event.clientY - held.lastY);
      held.lastX = event.clientX;
      held.lastY = event.clientY;
      return;
    }

    setRay(event);
    if (!held) {
      const next = pickPart()?.part ?? null;
      if (next !== hovered) {
        hovered = next;
        setHandMode(hovered ? 'ready' : 'idle');
      }
      return;
    }

    if (held.part === 'books') {
      const hit = intersectFloor(held.height);
      if (hit) {
        hit.add(held.offset);
        held.moved = true;
        held.above = ['empty','heavy'].find(id => {
          const pos = bodyPos(id);
          return Math.abs(hit.x-pos.x)<.46 && Math.abs(hit.z-pos.z)<.53;
        });
        const bin = held.above && bodyPos(held.above);
        held.target = {x:bin ? bin.x : clamp(hit.x,-2.52,2.52),
          y:1.02,z:bin ? bin.z : clamp(hit.z,-1,1)};
      }
      return;
    }
    if (held.part === 'empty' || held.part === 'heavy') {
      const hitPt = intersectFloor(held.height);
      if (!hitPt) return;
      held.target = {
        x: clamp(hitPt.x - held.grabOffset.x, WAREHOUSE_BOUNDS.xMin - 1.4, WAREHOUSE_BOUNDS.xMax + 1.4),
        z: clamp(hitPt.z - held.grabOffset.z, WAREHOUSE_BOUNDS.zMin - 1.4, WAREHOUSE_BOUNDS.zMax + 1.4),
      };
      const pos = bodyPos(held.part);
      setHandMode(classifyPushPull(camera, held.target.x - pos.x, held.target.z - pos.z));
    } else if (held.part === 'door') {
      const dy = event.clientY - held.lastClientY;
      held.lastClientY = event.clientY;
      const scale = Math.max(85, canvas.clientHeight * 0.28);
      const delta = (held.startClientY - event.clientY) / scale;
      held.targetAngle = clamp(held.startAngle + delta * CABINET.doorMaxAngle, 0, CABINET.doorMaxAngle);
      if (Math.abs(dy) > 0.5) setHandMode(dy < 0 ? 'push' : 'pull');
    } else if (held.part === 'drawer') {
      const dy = event.clientY - held.lastClientY;
      held.lastClientY = event.clientY;
      const scale = Math.max(80, canvas.clientHeight * 0.26);
      const delta = (event.clientY - held.startClientY) / scale;
      held.targetExt = clamp(held.startExt + delta * CABINET.drawerMaxExt, 0, CABINET.drawerMaxExt);
      if (Math.abs(dy) > 0.5) setHandMode(dy > 0 ? 'pull' : 'push');
    }
  }

  function release(event) {
    if (!held || (event && held.id !== event.pointerId)) return;
    releaseGrip(canvas);
    if (event && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (event && event.type !== 'pointerup') {
      restore?.();
      onHint?.('조작을 취소했어요. 물체와 기록을 원래대로 돌렸어요.');
    } else if (held.part === 'books' && held.moved) setBundle(held.above);
    else if (held.part in CRATES && !held.breakForce) onHint?.('상자를 더 멀리 밀거나 당겨 출발시켜 보세요.');
    restore = null;
    held = null;
    boardTarget = '현재 손으로 준 힘';
    boardStatus = '손을 놓았어요 · 출발 힘은 아래에 기록해요';
    boardForce = 0;
    activeForceArrow = null;
    setHandMode(hovered ? 'ready' : 'idle');
    publish(true);
  }

  const cancel = () => { if (held) release({type:'abort',pointerId:held.id}); };
  const escape = e => { if (e.key === 'Escape' && held) { e.stopPropagation(); cancel(); } };
  let kbTarget = 'heavy';
  function operate(key) {
    if (key === 'r' || key === 'R') {
      cameraRig.reset();
      onHint?.('카메라 시점을 처음 위치로 되돌렸어요.');
      return;
    }
    if (held && !held.keyboard) return;
    if (key === '1') {
      doorOmega = doorAngle >= CABINET.doorOpenThreshold ? -10 : 10;
      boardTarget = '보관함 문 (밀기)';
      boardForce = 6.5;
      boardStatus = '안쪽으로 밀어 여는 중';
      boardMoving = true;
      onHint?.('문을 몸에서 멀어지는 쪽으로 밀었어요.');
      dirty = true;
      return;
    }
    if (key === '2') {
      drawerVel = drawerExt >= CABINET.drawerOpenThreshold ? -4.5 : 4.5;
      boardTarget = '보관함 서랍 (당기기)';
      boardForce = 5.2;
      boardStatus = '몸쪽으로 당겨 여는 중';
      boardMoving = true;
      onHint?.('서랍을 내 몸에 가까워지는 쪽으로 당겼어요.');
      dirty = true;
      return;
    }
    if (key === '5' && !held) {
      setBundle(state.booksLoaded && state.bookBin === kbTarget ? null : kbTarget);
      publish(true);
      return;
    }
    if (key === '3' || key === '4') {
      kbTarget = key === '3' ? 'empty' : 'heavy';
      onHint?.(`${kbTarget === 'heavy' ? 'B' : 'A'} 상자를 선택했어요. 방향키로 밀거나 당겨 보세요.`);
      return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (!dir) return;
    const pos = bodyPos(kbTarget);
    held = {part:kbTarget,keyboard:true,remaining:30,startPose:pos,
      target:{x:pos.x+dir[0]*1.4,z:pos.z+dir[1]*1.4}};
  }

  function stepPhysics() {
    let doorTorque = 0;
    if (held?.part === 'door') {
      doorTorque = (held.targetAngle - doorAngle) * 14;
      boardTarget = '보관함 문 (밀기)';
      boardForce = Math.min(18, Math.abs(doorTorque) * 1.4);
      boardStatus = doorAngle >= CABINET.doorOpenThreshold ? '안쪽으로 열림!' : '손바닥으로 안쪽으로 미는 중';
      boardMoving = Math.abs(doorOmega) > 0.04;
    }
    if (held?.keyboard && --held.remaining<=0) release();
    const nextDoor = stepDoorHinge({ angle: doorAngle, omega: doorOmega, appliedTorque: doorTorque, dt: STEP });
    if (Math.abs(nextDoor.angle - doorAngle) > 1e-4) dirty = true;
    doorAngle = nextDoor.angle;
    doorOmega = nextDoor.omega;
    if (!state.doorMoved && doorAngle >= CABINET.doorOpenThreshold) {
      state = { ...state, doorMoved: true };
      dirty = true;
      onHint?.('보관함 문을 밀어 내 몸에서 멀어지는 쪽으로 열었어요!');
    }

    let drawerForce = 0;
    if (held?.part === 'drawer') {
      drawerForce = (held.targetExt - drawerExt) * 42;
      boardTarget = '보관함 서랍 (당기기)';
      boardForce = Math.min(18, Math.abs(drawerForce));
      boardStatus = drawerExt >= CABINET.drawerOpenThreshold ? '몸쪽으로 열림!' : '몸쪽으로 당기는 중';
      boardMoving = Math.abs(drawerVel) > 0.02;
    }
    const nextDrawer = stepDrawerSlide({ ext: drawerExt, vel: drawerVel, appliedForce: drawerForce, dt: STEP });
    if (Math.abs(nextDrawer.ext - drawerExt) > 1e-4) dirty = true;
    drawerExt = nextDrawer.ext;
    drawerVel = nextDrawer.vel;
    if (!state.drawerMoved && drawerExt >= CABINET.drawerOpenThreshold) {
      state = { ...state, drawerMoved: true };
      dirty = true;
      onHint?.('서랍을 당겨 내 몸에 가까워지는 쪽으로 열었어요!');
    }

    activeForceArrow = null;
    for (const part of ['empty', 'heavy']) {
      const kind = loadKind(part);
      const spec = CRATES[kind];
      const body = physics[part];
      const pos = body.translation();
      const vel = body.linvel();

      let fx = 0;
      let fz = 0;
      let fMag = 0;
      if (held?.part === part) {
        const vec = handForceVector(pos, held.target);
        fx = vec.fx;
        fz = vec.fz;
        fMag = vec.magnitude;
      }

      const result = stepCrateMotion({
        mass: spec.mass,
        vx: vel.x,
        vz: vel.z,
        fx,
        fz,
        dt: STEP,
      });

      if (result.brokeStatic && held?.part===part) held.breakForce ??= fMag;
      body.setLinvel({ x: result.vx, y: vel.y, z: result.vz }, true);

      if (held?.part === part) {
        const displaced = Math.hypot(pos.x - held.startPose.x, pos.z - held.startPose.z);
        const fLimit = staticFrictionLimit(spec.mass);
        const actionWord = handMode === 'pull' ? '당기는 중' : '미는 중';
        boardTarget = `${spec.label} (${actionWord})`;
        boardForce = fMag;
        boardMoving = result.moving;
        boardStatus = result.moving
          ? '출발함! 바닥을 미끄러지는 중'
          : fMag > 0.5
            ? '아직 멈춰 있어요 · 더 큰 힘으로 움직여 보세요'
            : '상자를 원하는 쪽으로 밀거나 당겨 보세요';

        activeForceArrow = {
          origin: { x: pos.x, y: pos.y, z: pos.z },
          fx,
          fz,
          magnitude: fMag,
          broke: result.moving,
        };

        if (displaced >= SLIDE_RECORD_DISTANCE && held.breakForce && !held.recorded && !differentBins(state)) {
          held.recorded = true;
          const other = kind === 'empty' ? 'heavy' : 'empty';
          state = recordCargo(state,kind,part,held.breakForce);
          dirty = true;
          if (state[other+'Bin'] === part) {
            onHint?.('같은 상자에 책을 싣고 내린 결과예요. 비교 기록에는 다른 상자도 움직여 보세요.');
          } else {
            if (differentBins(state)) explainComparison();
            else onHint?.(`${spec.label}의 최소 힘은 계산하면 ${forceToMarks(fLimit).toFixed(1)}칸, 출발할 때 준 힘은 ${forceToMarks(held.breakForce).toFixed(1)}칸이에요. 다른 상자도 비교해 보세요.`);
          }
        }
      }

      if (result.moving) dirty = true;
    }

    physics.world.step();

    for (const part of ['empty', 'heavy']) {
      const body = physics[part];
      const p = body.translation();
      if (Math.abs(p.y - CRATES[part].halfSize.y) > 0.02) {
        body.setTranslation({ x: p.x, y: CRATES[part].halfSize.y, z: p.z }, true);
      }
    }
  }

  function tick(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(tick);
    const dt = elapsedSeconds(now, lastTime);
    lastTime = now;
    accumulator += dt;
    while (accumulator >= STEP) {
      stepPhysics();
      accumulator -= STEP;
    }

    if (
      !held
      && Math.hypot(physics.empty.linvel().x, physics.empty.linvel().z, physics.heavy.linvel().x, physics.heavy.linvel().z) < 0.01
      && Math.abs(doorOmega) < 0.01
      && Math.abs(drawerVel) < 0.01
    ) {
      boardForce = 0;
      boardMoving = false;
      boardTarget = '현재 손으로 준 힘';
      boardStatus = state.booksLoaded ? `${state.bookBin === 'heavy' ? 'B' : 'A'} 상자에 책을 실었어요` : '두 상자가 모두 비어 있어요';
    }

    // Compute physical 3D hand contact pose on door push plate, drawer bar, or crate side
    let hand3d = null;
    if (held?.part === 'books') {
      const p = held.target;
      hand3d = {pose:'grab', x:p.x, y:p.y+.34, z:p.z};
    } else if (held?.part === 'door') {
      // Door hinge world pivot at (CABINET.x - 0.63, 1.07, CABINET.z + 0.44), push plate at local +1.08 along door
      const hx = CABINET.x - 0.63;
      const hz = CABINET.z + 0.44;
      const r = 1.04;
      const px = hx + r * Math.cos(doorAngle) + 0.08 * Math.sin(doorAngle);
      const pz = hz - r * Math.sin(doorAngle) + 0.08 * Math.cos(doorAngle);
      hand3d = { pose: handMode === 'pull' ? 'pull' : 'push', x: px, y: 1.04, z: pz, yaw: doorAngle };
    } else if (held?.part === 'drawer') {
      // Drawer brushed steel pull bar world center
      hand3d = {
        pose: handMode === 'push' ? 'push' : 'pull',
        x: CABINET.x,
        y: 0.35,
        z: CABINET.z + 0.48 + drawerExt,
        yaw: 0,
      };
    } else if (held?.part === 'empty' || held?.part === 'heavy') {
      const pos = bodyPos(held.part);
      const fx = activeForceArrow?.fx ?? 0;
      const fz = activeForceArrow?.fz ?? 0;
      const fMag = Math.hypot(fx, fz);
      const dirX = fMag > 0.2 ? fx / fMag : 0;
      const dirZ = fMag > 0.2 ? fz / fMag : -1;
      const half = CRATES[held.part].halfSize.x;
      if (handMode === 'pull') {
        // Hooked fingers gripping the leading edge facing the pull direction
        hand3d = {
          pose: 'pull',
          x: pos.x + dirX * (half + 0.01),
          y: pos.y + 0.14,
          z: pos.z + dirZ * (half + 0.01),
          yaw: Math.atan2(dirX, dirZ),
        };
      } else {
        // Flat open palm pressed firmly against the rear face pushing the crate forward!
        const press = Math.min(0.03, fMag * 0.0005);
        hand3d = {
          pose: 'push',
          x: pos.x - dirX * (half + 0.03 - press),
          y: pos.y + 0.06,
          z: pos.z - dirZ * (half + 0.03 - press),
          yaw: Math.atan2(-dirX, -dirZ),
        };
      }
    }

    view.render({
      doorAngle,
      drawerExt,
      bookPose: held?.part==='books' ? held.target : state.booksLoaded ? bodyPos(state.bookBin) : bundleRest,
      empty: bodyPos('empty'),
      heavy: bodyPos('heavy'),
      forceArrow: activeForceArrow,
      hand3d,
      highlight: held?.part ?? hovered,
      boardTarget,
      boardForce,
      boardStatus,
      boardMoving,
    });
    publish(false);
  }

  canvas.addEventListener('contextmenu', contextMenu);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('dblclick', doubleClick);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', release);
  window.addEventListener('blur',cancel);
  window.addEventListener('keydown',escape,true);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);

  frameId = requestAnimationFrame(tick);

  return {
    operate,
    resetCamera: () => cameraRig.reset(),
    closeView: () => closeView(cameraRig, 1.05,.52,0,.58,1.04),
    resetApparatus() {
      cancel();
      doorAngle = drawerExt = drawerVel = doorOmega = 0;
      for (const id of ['empty','heavy']) {
        physics[id].setTranslation(CRATES[id].start,true);
        physics[id].setLinvel({x:0,y:0,z:0},true);
      }
      setBundle(null);
      publish(true);
      onHint?.('문과 서랍, 책과 두 상자를 제자리에 놓았어요. 관찰한 기록은 남겨 두었어요.');
    },
    dispose() {
      releaseGrip(canvas);
      disposed = true;
      cancelAnimationFrame(frameId);
      canvas.removeEventListener('contextmenu', contextMenu);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('dblclick', doubleClick);
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', release);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('keydown',escape,true);
      canvas.removeEventListener('pointercancel', release);
      canvas.removeEventListener('lostpointercapture', release);
      applyHandCursor(canvas, 'idle');
      publish(true);
      physics.world.free();
    },
  };
}
