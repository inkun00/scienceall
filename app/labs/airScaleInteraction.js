import { surfacePick } from './surfaceGrip.js';
import { elapsedSeconds } from './frameTime.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../physics/piston3d.js';
import { createAirScaleState, applyAirScaleAction, readAirScale } from '../physics/airScale.js';
import { airScaleLayout as layout, getPort } from './airScaleScene.js';

const step = 1 / 60;
const { clamp } = THREE.MathUtils;
const vec = ({ x, y, z }) => new THREE.Vector3(x, y, z);
const xyz = ({ x, y, z }) => ({ x, y, z });
const still = { x: 0, y: 0, z: 0 };
const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(0, 0, 1);
const outlet = () => new THREE.Vector3(layout.pump.x - .15, .16, layout.pump.z + .10);
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function benchPosition(point, margin, minY) {
  const { xMin, xMax, zMin, zMax } = layout.bounds;
  return point.set(clamp(point.x, xMin + margin, xMax - margin),
    clamp(point.y, minY, 2.5), clamp(point.z, zMin + margin, zMax - margin));
}

function restorePosition(saved, fallback, margin, minY) {
  const valid = saved && [saved.x, saved.y, saved.z].every(Number.isFinite);
  return benchPosition(vec(valid ? saved : fallback), margin, minY);
}

function benchPhysics(tankStart, plugStart) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = step;
  const { scale, pump, bounds } = layout;
  const box = (x, y, z, hx, hy, hz) => world.createCollider(
    RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.9));
  const floor = box(0, -.12, 0, 4, .12, 2);
  const pan = box(scale.x, scale.y / 2, scale.z, scale.halfWidth, scale.y / 2, scale.halfDepth);
  box(pump.x, .06, pump.z, .41, .06, .23);
  world.createCollider(RAPIER.ColliderDesc.cylinder(.625, .145).setTranslation(pump.x, .625, pump.z));
  // Low edge rails keep dropped equipment on the work surface.
  for (const x of [bounds.xMin - .08, bounds.xMax + .08]) box(x, .12, 0, .08, .12, 1.5);
  for (const z of [bounds.zMin - .08, bounds.zMax + .08]) box(0, .12, z, 3.3, .12, .08);

  function equipment(point, shape) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(point.x, point.y, point.z).lockRotations()
      .setLinearDamping(2).setCcdEnabled(true));
    const collider = world.createCollider(shape.setFriction(.9).setRestitution(.02), body);
    return { body, collider };
  }
  const tank = equipment(tankStart, RAPIER.ColliderDesc.cylinder(.58, .39).setTranslation(0, .58, 0));
  const plug = equipment(plugStart, RAPIER.ColliderDesc.ball(.08));
  function supported() {
    if (tank.body.linvel().y ** 2 + tank.body.linvel().x ** 2 + tank.body.linvel().z ** 2 > .0025) return false;
    let touching = false;
    world.contactPair(tank.collider, pan, manifold => {
      if (manifold.numSolverContacts() > 0) touching = true;
    });
    return touching && Math.abs(tank.body.translation().y - scale.y) < .035;
  }
  return { world, floor, tank: tank.body, plug: plug.body, supported };
}

// Sweep the free part of a drag immediately. The contact solver handles the
// last millimetres and any pushing, without a large velocity on release.
export function moveScaleGrip({world, floor}, body, destination) {
  const start = vec(body.translation());
  const delta = vec(destination).sub(start);
  const length = delta.length();
  if (length < .004) return;
  world.propagateModifiedBodyPositionsToColliders();
  const shape = body.collider(0);
  let fraction = 1;
  world.forEachCollider(other => {
    if (!fraction || other.handle === shape.handle || !other.isEnabled() ||
        (other.handle === floor.handle && delta.y >= 0)) return;
    const hit = shape.castCollider(delta, other, still, 0, fraction, false);
    if (hit) fraction = Math.min(fraction, hit.time_of_impact);
  });
  const travel = fraction - .002 / length;
  if (travel > 0) body.setTranslation(start.addScaledVector(delta, travel), true);
}

function pullToward(body, destination) {
  const velocity = vec(destination).sub(vec(body.translation())).multiplyScalar(1 / step);
  body.setLinvel(velocity.clampLength(0, 6), true);
}

export async function createAirScaleInteraction(view, { initialState, onChange, onHint } = {}) {
  await initializePhysics();
  const { canvas, camera } = view;
  let state = createAirScaleState(initialState);
  const start = initialState?.onScale ? layout.scale : layout.tank;
  const tankStart = restorePosition(initialState?.tankPose, start, .4, 0);
  const plugStart = restorePosition(initialState?.plugPose, layout.plug, .08, .08);
  const physics = benchPhysics(tankStart, plugStart);
  physics.plug.setEnabled(!state.connected);
  let plugYaw = Number.isFinite(initialState?.plugYaw) ? initialState.plugYaw : 0;
  let held = null, hovered = null, dirty = false, panTime = 0, lastPublish = 0;
  let redraw = true;
  let lastTime = performance.now(), accumulator = 0, frameId, disposed = false;
  function wake() {
    if (frameId != null || disposed) return;
    lastTime = performance.now();
    frameId = requestAnimationFrame(frame);
  }
  const ray = new THREE.Raycaster();
  const touchProbe = new THREE.Raycaster();
  const smallParts = [
    [view.valve, 'valve', 0], [view.targets.find(mesh => mesh.userData.part === 'zero'), 'zero', 0],
    [view.handle, 'handle', 0], [view.plug, 'plug', .195],
  ];
  const plane = new THREE.Plane();
  const tankAt = () => vec(physics.tank.translation());
  const portAt = () => vec(getPort(tankAt()));
  const plugAt = () => state.connected ? portAt() : vec(physics.plug.translation());

  function apply(type, value) {
    const next = applyAirScaleAction(state, { type, value });
    if (next !== state) { state = next; dirty = true; redraw = true; }
  }
  function publish(force = false) {
    if (held) return;
    if ((!dirty && !force) || (!force && performance.now() - lastPublish < 250)) return;
    dirty = false;
    lastPublish = performance.now();
    onChange?.({ ...state, tankPose: xyz(tankAt()), plugPose: xyz(plugAt()), plugYaw }, readAirScale(state));
  }
  function render() {
    const reading = readAirScale(state);
    view.render({ tank: tankAt(), plug: plugAt(), plugYaw, valve: state.valve, handle: state.handle,
      connected: state.connected, mass: reading.displayMass, pressure: reading.pressure,
      highlight: held?.part ?? hovered });
  }

  function setRay(event, caster = ray) {
    const rect = canvas.getBoundingClientRect();
    caster.setFromCamera(new THREE.Vector2(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2), camera);
  }
  function hit(event) {
    const first=surfacePick(ray.intersectObjects(view.targets,false))?.hit;
    if (first) return { part: first.object.userData.part, point: first.point };
    if (event?.pointerType !== 'touch') return null;

    // Give each visible instrument part a fingertip-sized target in CSS pixels.
    // Exact hits above retain priority when the tank and valve are close together.
    let best = null, nearest = 22;
    for (const [mesh, part, offsetX] of smallParts) {
      const center = mesh.localToWorld(new THREE.Vector3(offsetX, 0, 0));
      const p = pixels(center);
      const gap = Math.hypot(event.clientX - p.x, event.clientY - p.y);
      if (gap > nearest) continue;
      setRay({ clientX: p.x, clientY: p.y }, touchProbe);
      const surface = touchProbe.intersectObjects(view.targets, false)[0];
      if (surface?.object.userData.part !== part) continue;
      const occluder = touchProbe.intersectObject(view.scene, true)[0];
      if (occluder && occluder.distance < surface.distance - .035) continue;
      // Anchor against the finger ray at the grip depth to prevent a nozzle jump.
      const point = onPlane(forward, surface.point);
      if (point) { best = { part, point }; nearest = gap; }
    }
    return best;
  }
  function onPlane(normal, anchor) {
    plane.setFromNormalAndCoplanarPoint(normal, anchor);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }
  function pixels(point) {
    const box = canvas.getBoundingClientRect();
    const p = vec(point).project(camera);
    return new THREE.Vector2(box.left + (p.x + 1) * box.width / 2, box.top + (1 - p.y) * box.height / 2);
  }
  function setCursor(part) {
    canvas.style.cursor = !part ? 'default' : part === 'zero' ? 'pointer' : held ? 'grabbing' : 'grab';
  }
  const gestureHints = {
    tank: '통을 옮겨 저울판이나 작업대 위에 놓으세요.',
    plug: '호스 끝을 통의 황동 연결구 오른쪽에서 왼쪽으로 밀어 끼우세요.',
    valve: '밸브 손잡이를 반시계 방향으로 돌려 열고, 반대로 돌려 닫으세요.',
    handle: '손잡이를 위로 당겨 공기를 채우고 아래로 밀어 보세요.',
  };

  function pointerDown(event) {
    if (held || (event.pointerType === 'mouse' && event.button !== 0)) return;
    setRay(event);
    const picked = hit(event);
    if (!picked) return;
    event.preventDefault();
    wake();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    const tank = tankAt(), plug = plugAt();
    held = { ...picked, id: event.pointerId, clientX: event.clientX, clientY: event.clientY,
      original: state, tank, plug, plugYaw, handle: state.handle, wasConnected: state.connected };
    if (picked.part === 'tank') {
      held.vertical = event.shiftKey || canvas.dataset.lift === 'true';
      held.destination = held.vertical ? tank.clone() : tank.clone().addScaledVector(up, .53);
      physics.tank.setGravityScale(0, true);
      moveScaleGrip(physics, physics.tank, held.destination);
      panTime = 0;
      apply('support', false);
    } else if (picked.part === 'plug') {
      held.destination = plug.clone();
      held.gripOffset = picked.point.clone().sub(plug);
      if (!state.connected) physics.plug.setGravityScale(0, true);
    } else if (picked.part === 'valve') {
      const center = tank.clone().addScaledVector(up, 1.54);
      held.center = center;
      // Use the projected rim: a circular gesture stays comfortable on touch
      // even when the perspective view makes the real wheel look elliptical.
      held.wheelCenter = pixels(center);
      held.wheelRadius = Math.max(12, pixels(center.clone().add(new THREE.Vector3(.24, 0, 0))).distanceTo(held.wheelCenter));
      held.lastAngle = null;
      wheelAngle(event);
    }
    onHint?.(state.connected && picked.part === 'plug' ? '호스 끝을 오른쪽으로 당겨 빼세요.' : gestureHints[picked.part] || '');
    setCursor(picked.part);
  }

  function dragTank() {
    const at = onPlane(held.vertical ? forward : up, held.point);
    if (!at) return;
    const destination = held.tank.clone().add(at.sub(held.point));
    if (!held.vertical) destination.y = Math.max(.57, held.tank.y + .45);
    else destination.y = Math.min(1.05, destination.y);
    held.destination = benchPosition(destination, .4, 0);
    moveScaleGrip(physics, physics.tank, held.destination);
  }
  function wheelAngle(event) {
    const x = event.clientX - held.wheelCenter.x, y = held.wheelCenter.y - event.clientY;
    if (Math.hypot(x, y) < held.wheelRadius * .22) { held.lastAngle = null; return; }
    const angle = Math.atan2(y, x);
    if (held.lastAngle !== null) apply('valve', clamp(state.valve + wrap(angle - held.lastAngle) / (Math.PI / 2), 0, 1));
    held.lastAngle = angle;
  }
  function moveHandle(event) {
    const bottom = new THREE.Vector3(layout.pump.x, layout.handleBottom, layout.pump.z);
    const axis = pixels(bottom.clone().addScaledVector(up, layout.handleTravel)).sub(pixels(bottom));
    if (axis.lengthSq() < 1) return;
    const motion = new THREE.Vector2(event.clientX - held.clientX, event.clientY - held.clientY);
    apply('handle', clamp(held.handle + motion.dot(axis) / axis.lengthSq(), 0, 1));
  }
  function dragPlug(event) {
    const socket = portAt();
    const projectedPort = pixels(socket.clone().add(held.gripOffset));
    const gap = Math.hypot(event.clientX - projectedPort.x, event.clientY - projectedPort.y);
    const mouthWidth = Math.max(12, pixels(socket.clone().add(new THREE.Vector3(.22, 0, 0))).distanceTo(pixels(socket)));
    // As the hand reaches the connector it lifts the nozzle into the
    // connector's depth plane. The final insertion still needs a side approach.
    const assist = 1 - THREE.MathUtils.smoothstep(gap, mouthWidth, mouthWidth * 5);
    const anchor = held.plug.clone().lerp(socket, assist).add(held.gripOffset);
    const grasp = onPlane(forward, anchor);
    if (!grasp) return;
    const tip = benchPosition(grasp.sub(held.gripOffset), .08, .08);
    const root = outlet();
    if (tip.distanceTo(root) > 3.9) tip.sub(root).setLength(3.9).add(root);
    const relative = tip.clone().sub(socket);
    if (state.connected) {
      if (relative.x < .20 || Math.abs(relative.y) > relative.x * 1.6) return;
      apply('connect', false);
      physics.plug.setEnabled(true);
      physics.plug.setTranslation(tip, true);
      physics.plug.setGravityScale(0, true);
      held.approached = false;
      onHint?.('호스를 뺐어요.');
    }
    if (relative.x > .08 && relative.x < .55 && Math.abs(relative.y) < .22 && Math.abs(relative.z) < .20) {
      held.approached = true;
      plugYaw = 0;
    } else if (gap > mouthWidth * 3) {
      held.approached = false;
      const travel = tip.clone().sub(held.destination);
      if (Math.hypot(travel.x, travel.z) > .01) plugYaw = Math.atan2(travel.z, -travel.x);
    }
    if (held.approached && relative.x <= .08 && relative.x >= -.13 &&
        Math.abs(relative.y) < .14 && Math.abs(relative.z) < .14 && tip.x < held.destination.x) {
      apply('connect', true);
      physics.plug.setEnabled(false);
      plugYaw = 0;
      held.approached = false;
      onHint?.('호스가 연결됐어요.');
    }
    held.destination = tip;
    if (!state.connected) moveScaleGrip(physics, physics.plug, tip);
    dirty = true;
  }
  function pointerMove(event) {
    if (held && held.id !== event.pointerId) return;
    setRay(event);
    if (!held) {
      const next = hit()?.part ?? null;
      if (next !== hovered) { wake(); hovered = next; redraw = true; }
      setCursor(hovered);
      return;
    }
    event.preventDefault();
    switch (held.part) {
      case 'tank': dragTank(); break;
      case 'plug': dragPlug(event); break;
      case 'valve': wheelAngle(event); break;
      case 'handle': moveHandle(event); break;
    }
  }
  function release(event, cancelled = false) {
    if (!held || (event?.pointerId !== undefined && event.pointerId !== held.id)) return;
    onHint?.('');
    if (!cancelled && event && held.part === 'zero') {
      setRay(event);
      if (hit(event)?.part === 'zero') apply('zero');
    }
    if (cancelled) {
      state = held.original;
      plugYaw = held.plugYaw;
      physics.plug.setEnabled(!state.connected);
      for (const key of ['tank','plug']) {
        physics[key].setGravityScale(1, true);
        physics[key].setTranslation(held[key], true);
        physics[key].setLinvel(still,true);
      }
      panTime = state.onScale ? .36 : 0;
    } else if (held.part === 'tank' || held.part === 'plug') {
      const body = held.part === 'tank' ? physics.tank : physics.plug;
      body.setGravityScale(1, true);
      body.setLinvel(still, true);
    }
    const id = held.id;
    if (!disposed) canvas.dispatchEvent(new CustomEvent('air-preview', {detail:null}));
    held = null;
    hovered = null;
    redraw = true;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    setCursor(null);
    if (!cancelled) weighIsolatedTank();
    publish(true);
  }

  function weighIsolatedTank() {
    if (!held && state.onScale && state.zeroed && !state.connected && state.valve === 0) apply('measure');
  }

  function simulate() {
    if (held?.part === 'tank') pullToward(physics.tank, held.destination);
    if (held?.part === 'plug' && !state.connected) pullToward(physics.plug, held.destination);
    physics.world.step();
    // A finite hose cannot stay attached once the bottle is carried beyond
    // its reach. The loose end falls onto the bench under gravity.
    if (state.connected && portAt().distanceTo(outlet()) > 3.9) {
      const end = portAt().sub(outlet()).setLength(3.8).add(outlet());
      apply('connect', false);
      physics.plug.setEnabled(true);
      physics.plug.setTranslation(end, true);
      physics.plug.setGravityScale(1, true);
      physics.plug.setLinvel(still, true);
      onHint?.('호스가 팽팽해져 연결구에서 빠졌어요.');
    }
    panTime = held?.part !== 'tank' && physics.supported() ? panTime + step : 0;
    const stable = panTime > .35;
    if (stable !== state.onScale) apply('support', stable);
    if (state.valve > 0 && !state.connected && state.addedGrams > 0) apply('tick', step);
    if (stable) weighIsolatedTank();
  }
  let lastTank = tankAt(), lastPlug = plugAt();
  function frame(now) {
    if (disposed) return;
    accumulator += elapsedSeconds(now, lastTime);
    lastTime = now;
    while (accumulator >= step) { simulate(); accumulator -= step; }
    const tank = tankAt(), plug = plugAt();
    if (lastTank.distanceToSquared(tank) > .000004 || lastPlug.distanceToSquared(plug) > .000004) {
      dirty = true;
      lastTank = tank; lastPlug = plug;
    }
    if (held && held.preview !== state && !disposed) {
      held.preview = state;
      canvas.dispatchEvent(new CustomEvent('air-preview', {detail:state}));
    }
    if (redraw || held || !physics.tank.isSleeping() || (!state.connected && !physics.plug.isSleeping())) {
      render();
      redraw = false;
    }
    publish();
    const active = held || dirty || !physics.tank.isSleeping() || (!state.connected && !physics.plug.isSleeping())
      || (!state.connected && state.valve > 0 && state.addedGrams > 0) || (panTime > 0 && panTime <= .35);
    frameId = active ? requestAnimationFrame(frame) : null;
  }

  const cancel = event => release(event, true);
  function leave() { if (!held) { wake(); hovered = null; redraw = true; setCursor(null); } }
  const escape = e => { if (held && e.key === 'Escape') { e.preventDefault(); cancel(); } };
  const listeners = { keydown: escape, pointerdown: pointerDown, pointermove: pointerMove, pointerup: release,
    pointercancel: cancel, lostpointercapture: cancel, pointerleave: leave };
  for (const [name, fn] of Object.entries(listeners)) canvas.addEventListener(name, fn);
  window.addEventListener('blur', cancel);
  const observer = new ResizeObserver(() => {
    if (disposed) return;
    view.resize();
    render();
  });
  observer.observe(canvas);
  render();
  frameId = requestAnimationFrame(frame);
  return {
    operate(key) {
      if (held || disposed) return;
      wake();
      if (key === '1') apply('zero');
      else if (key === '2') {
        const dest = state.onScale ? layout.tank : layout.scale;
        physics.tank.setTranslation({ x: dest.x, y: dest.y + .14, z: dest.z }, true);
        physics.tank.setLinvel(still, true);
        panTime = 0;
        apply('support', false);
      } else if (key === '3') {
        const connect = !state.connected;
        if (connect && portAt().distanceTo(outlet()) > 3.9) { onHint?.('연결하려면 통을 펌프 가까이에 놓으세요.'); return; }
        apply('connect', connect);
        physics.plug.setEnabled(!connect);
        if (!connect) {
          physics.plug.setTranslation(portAt().add(new THREE.Vector3(.22, 0, 0)), true);
          physics.plug.setLinvel(still, true);
        }
        plugYaw = 0;
      } else if (key === '4') apply('valve', state.valve > .01 ? 0 : 1);
      else if (key === 'ArrowUp' || key === 'ArrowDown') apply('handle', clamp(state.handle + (key === 'ArrowUp' ? .25 : -.25), 0, 1));
      // A valve or hose can change without moving the sleeping load. Sample
      // that already stable pan even if the next frame is less than one step.
      weighIsolatedTank();
      redraw = true;
      publish(true);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      for (const [name, fn] of Object.entries(listeners)) canvas.removeEventListener(name, fn);
      window.removeEventListener('blur', cancel);
      cancel();
      if (dirty) publish(true);
      physics.world.free();
    },
  };
}
