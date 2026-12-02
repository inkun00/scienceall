import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../physics/piston3d.js';
import {
  CABINET,
  CRATES,
  SLIDE_RECORD_DISTANCE,
  WAREHOUSE_BOUNDS,
  createCargoPushState,
  handForceVector,
  readCargoPush,
  staticFrictionLimit,
  stepCrateMotion,
  stepDoorHinge,
  stepDrawerSlide,
} from '../physics/cargoPush.js';

const STEP = 1 / 60;
const { clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);

function createWarehousePhysics(emptyStart, heavyStart) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;

  const wall = (x, y, z, hx, hy, hz) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0).setRestitution(0.05));

  // Floor (horizontal friction is solved explicitly with exact Coulomb static/kinetic law)
  wall(0, -0.12, 0, 4.2, 0.12, 2.2);
  // Perimeter curbs
  wall(WAREHOUSE_BOUNDS.xMin - 0.08, 0.45, 0, 0.08, 0.45, 1.8);
  wall(WAREHOUSE_BOUNDS.xMax + 0.08, 0.45, 0, 0.08, 0.45, 1.8);
  wall(0, 0.45, WAREHOUSE_BOUNDS.zMin - 0.08, 3.4, 0.45, 0.08);
  wall(0, 0.45, WAREHOUSE_BOUNDS.zMax + 0.08, 3.4, 0.45, 0.08);
  // Solid storage cabinet footprint so crates physically collide with the cabinet!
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

export async function createCargoPushInteraction(view, { initialState, onChange, onHint } = {}) {
  await initializePhysics();
  const { canvas, camera } = view;

  let state = createCargoPushState(initialState);
  const physics = createWarehousePhysics(state.emptyPose, state.heavyPose);

  let doorAngle = state.doorAngle;
  let doorOmega = 0;
  let drawerExt = state.drawerExt;
  let drawerVel = 0;

  let held = null;
  let hovered = null;
  let dirty = false;
  let lastPublish = 0;
  let lastTime = performance.now();
  let accumulator = 0;
  let frameId = 0;
  let disposed = false;

  // Live telemetry for the 3D wallboard & force arrow
  let boardTarget = '산마루 화물 힘 측정판';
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
    const hit = ray.intersectObjects(view.targets, false)[0];
    return hit ? { part: hit.object.userData.part, point: hit.point.clone() } : null;
  }

  function intersectFloor(heightY) {
    dragPlane.setFromNormalAndCoplanarPoint(UP, new THREE.Vector3(0, heightY, 0));
    return ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
  }

  function setCursor(part) {
    canvas.style.cursor = !part ? 'default' : held ? 'grabbing' : 'grab';
  }

  function publish(force = false) {
    if ((!dirty && !force) || (!force && performance.now() - lastPublish < 240)) return;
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
    onChange?.(nextState, readCargoPush(nextState));
  }

  const gestureHints = {
    door: '보관함 문을 안쪽(위쪽)으로 밀어 내 몸에서 멀어지게 열어 보세요.',
    drawer: '서랍 손잡이를 몸쪽(아래쪽)으로 당겨 열어 보세요.',
    empty: '빈 상자를 잡고 앞·뒤·옆으로 천천히 밀거나 당겨 출발하는 힘을 확인하세요.',
    heavy: '책이 가득 든 상자를 같은 바닥에서 밀거나 당겨 빈 상자와 출발 힘을 비교하세요.',
  };

  function pointerDown(event) {
    if (held || (event.pointerType === 'mouse' && event.button !== 0)) return;
    setRay(event);
    const picked = pickPart();
    if (!picked) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    const { part, point } = picked;
    if (part === 'empty' || part === 'heavy') {
      const origin = bodyPos(part);
      const floorHit = intersectFloor(origin.y) ?? point;
      held = {
        part,
        id: event.pointerId,
        startPose: { ...origin },
        grabOffset: { x: floorHit.x - origin.x, z: floorHit.z - origin.z },
        target: { x: origin.x, z: origin.z },
        peakForce: 0,
        brokeOnce: false,
      };
    } else if (part === 'door') {
      held = {
        part,
        id: event.pointerId,
        startClientY: event.clientY,
        startClientX: event.clientX,
        startAngle: doorAngle,
        targetAngle: doorAngle,
      };
    } else if (part === 'drawer') {
      held = {
        part,
        id: event.pointerId,
        startClientY: event.clientY,
        startExt: drawerExt,
        targetExt: drawerExt,
      };
    }
    onHint?.(gestureHints[part] || '');
    setCursor(part);
  }

  function pointerMove(event) {
    if (held && held.id !== event.pointerId) return;
    setRay(event);
    if (!held) {
      const next = pickPart()?.part ?? null;
      if (next !== hovered) {
        hovered = next;
        setCursor(hovered);
      }
      return;
    }

    if (held.part === 'empty' || held.part === 'heavy') {
      const hitPt = intersectFloor(CRATES[held.part].halfSize.y);
      if (!hitPt) return;
      held.target = {
        x: clamp(hitPt.x - held.grabOffset.x, WAREHOUSE_BOUNDS.xMin - 1.4, WAREHOUSE_BOUNDS.xMax + 1.4),
        z: clamp(hitPt.z - held.grabOffset.z, WAREHOUSE_BOUNDS.zMin - 1.4, WAREHOUSE_BOUNDS.zMax + 1.4),
      };
    } else if (held.part === 'door') {
      // Pushing upward / away (-clientY) swings the door open into the cabinet (-z).
      const scale = Math.max(85, canvas.clientHeight * 0.28);
      const delta = (held.startClientY - event.clientY) / scale;
      held.targetAngle = clamp(held.startAngle + delta * CABINET.doorMaxAngle, 0, CABINET.doorMaxAngle);
    } else if (held.part === 'drawer') {
      // Pulling downward / toward body (+clientY) slides the drawer out (+z).
      const scale = Math.max(80, canvas.clientHeight * 0.26);
      const delta = (event.clientY - held.startClientY) / scale;
      held.targetExt = clamp(held.startExt + delta * CABINET.drawerMaxExt, 0, CABINET.drawerMaxExt);
    }
  }

  function release(event) {
    if (!held || (event && held.id !== event.pointerId)) return;
    if (event && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    held = null;
    activeForceArrow = null;
    setCursor(hovered);
    publish(true);
  }

  // Keyboard accessibility matching weigh-air: 1=door push, 2=drawer pull, 3=empty box, 4=heavy box, Arrows=push/pull
  let kbTarget = 'empty';
  function operate(key) {
    if (key === '1') {
      doorOmega = 3.2;
      boardTarget = '보관함 문';
      boardForce = 6.5;
      boardStatus = '안쪽으로 밀어 여는 중';
      boardMoving = true;
      onHint?.('문을 몸에서 멀어지는 쪽으로 밀었어요.');
      dirty = true;
      return;
    }
    if (key === '2') {
      drawerVel = 1.6;
      boardTarget = '보관함 서랍';
      boardForce = 5.2;
      boardStatus = '몸쪽으로 당겨 여는 중';
      boardMoving = true;
      onHint?.('서랍을 내 몸에 가까워지는 쪽으로 당겼어요.');
      dirty = true;
      return;
    }
    if (key === '3' || key === '4') {
      kbTarget = key === '3' ? 'empty' : 'heavy';
      onHint?.(`${CRATES[kbTarget].label}를 선택했어요. 방향키로 밀거나 당겨 보세요.`);
      return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (!dir) return;
    const spec = CRATES[kbTarget];
    const body = physics[kbTarget];
    const impulseSpeed = kbTarget === 'empty' ? 1.25 : 0.65;
    const fBreak = staticFrictionLimit(spec.mass) + 0.8;
    body.setLinvel({ x: dir[0] * impulseSpeed, y: 0, z: dir[1] * impulseSpeed }, true);
    if (kbTarget === 'empty' && state.emptyStartForce === null) {
      state = { ...state, emptyStartForce: Number(fBreak.toFixed(1)) };
    } else if (kbTarget === 'heavy' && state.heavyStartForce === null) {
      state = { ...state, heavyStartForce: Number(fBreak.toFixed(1)) };
    }
    boardTarget = spec.label;
    boardForce = fBreak;
    boardStatus = '출발함! (미끄러지는 중)';
    boardMoving = true;
    dirty = true;
    publish(true);
  }

  function stepPhysics() {
    // 1. Cabinet hinged door dynamics
    let doorTorque = 0;
    if (held?.part === 'door') {
      doorTorque = (held.targetAngle - doorAngle) * 14;
      boardTarget = '보관함 문 (밀기)';
      boardForce = Math.min(18, Math.abs(doorTorque) * 1.4);
      boardStatus = doorAngle >= CABINET.doorOpenThreshold ? '안쪽으로 열림!' : '안쪽으로 미는 중';
      boardMoving = Math.abs(doorOmega) > 0.04;
    }
    const nextDoor = stepDoorHinge({ angle: doorAngle, omega: doorOmega, appliedTorque: doorTorque, dt: STEP });
    if (Math.abs(nextDoor.angle - doorAngle) > 1e-4) dirty = true;
    doorAngle = nextDoor.angle;
    doorOmega = nextDoor.omega;
    if (!state.doorMoved && doorAngle >= CABINET.doorOpenThreshold) {
      state = { ...state, doorMoved: true };
      dirty = true;
      onHint?.('보관함 문을 밀어 내 몸에서 멀어지는 쪽으로 열었어요!');
    }

    // 2. Cabinet sliding drawer dynamics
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

    // 3. Crate Coulomb friction + hand spring forces in Rapier 3D world
    activeForceArrow = null;
    for (const part of ['empty', 'heavy']) {
      const spec = CRATES[part];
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
        held.peakForce = Math.max(held.peakForce, fMag);
      }

      const result = stepCrateMotion({
        mass: spec.mass,
        vx: vel.x,
        vz: vel.z,
        fx,
        fz,
        dt: STEP,
      });

      body.setLinvel({ x: result.vx, y: vel.y, z: result.vz }, true);

      if (held?.part === part) {
        if (result.brokeStatic) held.brokeOnce = true;
        const displaced = Math.hypot(pos.x - held.startPose.x, pos.z - held.startPose.z);
        const fLimit = staticFrictionLimit(spec.mass);
        boardTarget = `${spec.label} (${spec.mass} kg)`;
        boardForce = fMag;
        boardMoving = result.moving;
        boardStatus = result.moving
          ? '출발함! 바닥을 미끄러지는 중'
          : fMag > 0.5
            ? '정지 마찰이 버티는 중 · 더 세게 밀어 보세요'
            : '상자를 원하는 쪽으로 끌어 밀어 보세요';

        activeForceArrow = {
          origin: { x: pos.x, y: pos.y, z: pos.z },
          fx,
          fz,
          magnitude: fMag,
          broke: result.moving,
        };

        if (displaced >= SLIDE_RECORD_DISTANCE) {
          const recordedForce = Number(Math.max(fLimit + 0.2, Math.min(held.peakForce, fLimit + 4.5)).toFixed(1));
          if (part === 'empty' && state.emptyStartForce === null) {
            state = { ...state, emptyStartForce: recordedForce };
            dirty = true;
            onHint?.(`빈 상자는 약 ${recordedForce} N의 작은 힘으로도 출발했어요! 이제 책 상자를 밀어 비교해 보세요.`);
          } else if (part === 'heavy' && state.heavyStartForce === null) {
            state = { ...state, heavyStartForce: recordedForce };
            dirty = true;
            onHint?.(`책 상자는 약 ${recordedForce} N의 훨씬 큰 힘을 주어야 출발했어요!`);
          }
        }
      }

      if (result.moving) dirty = true;
    }

    physics.world.step();

    // Keep crates flat at floor height after contact solving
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
    const dt = Math.min(0.08, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += dt;
    while (accumulator >= STEP) {
      stepPhysics();
      accumulator -= STEP;
    }

    if (!held && Math.hypot(physics.empty.linvel().x, physics.empty.linvel().z, physics.heavy.linvel().x, physics.heavy.linvel().z) < 0.01 && Math.abs(doorOmega) < 0.01 && Math.abs(drawerVel) < 0.01) {
      boardForce = 0;
      boardMoving = false;
    }

    view.render({
      doorAngle,
      drawerExt,
      empty: bodyPos('empty'),
      heavy: bodyPos('heavy'),
      forceArrow: activeForceArrow,
      highlight: held?.part ?? hovered,
      boardTarget,
      boardForce,
      boardStatus,
      boardMoving,
    });
    publish(false);
  }

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);

  frameId = requestAnimationFrame(tick);

  return {
    operate,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', release);
      canvas.removeEventListener('pointercancel', release);
      canvas.removeEventListener('lostpointercapture', release);
      publish(true);
      physics.world.free();
    },
  };
}
