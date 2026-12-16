import { captureGrip, releaseGrip, surfacePick } from './surfaceGrip.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../physics/piston3d.js';
import { applyHandCursor } from './handCursor3d.js';

export const STEP = 1 / 60;
export const MAX_STEPS = 8;
const defaultBounds = { xMin: -1.52, xMax: 1.52, zMin: -1.05, zMax: 0.78 };

// Boxes use center coordinates and half extents.
export function addStaticBox(world, x, y, z, hx, hy, hz, rotation) {
  const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9);
  if (rotation) desc.setRotation(rotation);
  return world.createCollider(desc);
}

export function addStaticCylinder(world, x, y, z, radius, height) {
  return world.createCollider(RAPIER.ColliderDesc.cylinder(height / 2, radius)
    .setTranslation(x, y, z).setFriction(0.9));
}

export function addBenchBounds(world, bounds, floorY = 0, railHeight = 0.14) {
  const { xMin, xMax, zMin, zMax } = bounds;
  const x = (xMin + xMax) / 2, z = (zMin + zMax) / 2;
  const hx = (xMax - xMin) / 2, hz = (zMax - zMin) / 2;
  const edge = 0.04, hy = railHeight / 2, y = floorY + hy;
  const floor = addStaticBox(world, x, floorY - edge, z, hx + 2 * edge, edge, hz + 2 * edge);
  const rails = [
    ...[xMin - edge, xMax + edge].map(cx => addStaticBox(world, cx, y, z, edge, hy, hz)),
    ...[zMin - edge, zMax + edge].map(cz => addStaticBox(world, x, y, cz, hx + 2 * edge, hy, edge)),
  ];
  return { floor, rails };
}

// y is the underside. Radius is measured to the outer wall face.
export function addHollowCylinder(world, x, y, z, radius, height, wallThickness, segments = 12) {
  if (!Number.isInteger(segments) || segments < 3 || !(wallThickness > 0 &&
      wallThickness < radius && wallThickness < height)) throw new RangeError('Invalid vessel dimensions');
  const floor = addStaticCylinder(world, x, y + wallThickness / 2, z, radius / Math.cos(Math.PI / segments), wallThickness);
  const distance = radius - wallThickness / 2;
  const halfWidth = radius * Math.tan(Math.PI / segments);
  const walls = Array.from({ length: segments }, (_, i) => {
    const angle = 2 * Math.PI * i / segments;
    return addStaticBox(world, x + distance * Math.sin(angle), y + height / 2,
      z + distance * Math.cos(angle), halfWidth, height / 2, wallThickness / 2,
      { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });
  });
  return { floor, walls };
}

// Positive angle (radians) raises the +X end.
export function addRampCollider(world, x, y, z, length, width, thickness, angle) {
  return addStaticBox(world, x, y, z, length / 2, thickness / 2, width / 2,
    { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) });
}

export async function createPhysicsBenchWorld({
  gravity = -9.81, bounds = defaultBounds, floorY = 0, railHeight = 0.14,
} = {}) {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: gravity, z: 0 });
  world.timestep = STEP;
  const { floor, rails } = addBenchBounds(world, bounds, floorY, railHeight);
  const pulls = new Map();
  const velocity = new THREE.Vector3();
  let accumulator = 0;
  let disposed = false;

  // shape is a fresh ColliderDesc. Axis locks restrict translation.
  function addDynamicBody({ x, y, z, shape, mass, density, friction = 0.75, restitution = 0.06,
    linearDamping = 1.6, angularDamping = 2, lockRotations = false,
    lockAxisX = false, lockAxisZ = false, ccd = true }) {
    const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCcdEnabled(ccd)
      .setLinearDamping(linearDamping).setAngularDamping(angularDamping)
      .enabledTranslations(!lockAxisX, true, !lockAxisZ);
    if (lockRotations) desc.lockRotations();
    shape.setFriction(friction).setRestitution(restitution);
    if (mass != null) shape.setMass(mass);
    else if (density != null) shape.setDensity(density);
    const body = world.createRigidBody(desc);
    return { body, collider: world.createCollider(shape, body) };
  }

  // Pointer events supply targets. Passing null releases immediately.
  function pullBodyToward(body, target, { gain = 19, maxSpeed = 5.5 } = {}) {
    if (target == null) {
      pulls.delete(body);
      body.setGravityScale(1, true);
    } else {
      pulls.set(body, { target: { x: target.x, y: target.y, z: target.z }, gain, maxSpeed });
    }
  }

  function stepFixed(dt, onSubstep, contactSteps) {
    if (!Number.isFinite(dt) || dt <= 0) return 0;
    accumulator = Math.min(accumulator + Math.min(dt, 0.1), MAX_STEPS * STEP);
    let steps = 0;
    while (steps < MAX_STEPS && accumulator + Number.EPSILON >= STEP) {
      world.forEachRigidBody(body => {
        if (!body.isDynamic()) return;
        body.resetForces(true);
        body.resetTorques(true);
      });
      onSubstep?.(STEP);
      for (const [body, { target, gain, maxSpeed }] of pulls) {
        body.setGravityScale(0, true);
        velocity.copy(target).sub(body.translation()).multiplyScalar(gain).clampLength(0, maxSpeed);
        body.setLinvel(velocity, true);
      }
      // Opt-in contact refinement keeps the input clock at 60 Hz. Split
      // integration only, not the user action, force or time accounting.
      const count=contactSteps?.()??1;
      if(count>1){
        world.timestep=STEP/count;
        for(let i=0;i<count;i++)world.step();
        world.timestep=STEP;
      }else world.step();
      accumulator = Math.max(0, accumulator - STEP);
      steps++;
    }
    return steps;
  }

  function hasContact(a, b, accept) {
    let touching = false;
    world.contactPair(a, b, (m, flipped) => {
      if (m.numSolverContacts() > 0 && (!accept || accept(m, flipped))) touching = true;
    });
    return touching;
  }

  function isSupportedOn({ body, collider }, support, maxSpeedSq = 0.0025) {
    const { x, y, z } = body.linvel();
    return x * x + y * y + z * z <= maxSpeedSq && hasContact(support, collider,
      (m, flipped) => (flipped ? -1 : 1) * m.normal().y > 0.01);
  }

  function clampToBounds(point, margin = 0) {
    return new THREE.Vector3(THREE.MathUtils.clamp(point.x, bounds.xMin + margin, bounds.xMax - margin),
      Math.max(floorY + margin, point.y), THREE.MathUtils.clamp(point.z, bounds.zMin + margin, bounds.zMax - margin));
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    pulls.clear();
    world.free();
  }

  return { world, floor, rails, addStaticBox: addStaticBox.bind(null, world),
    addStaticCylinder: addStaticCylinder.bind(null, world), addHollowVessel: addHollowCylinder.bind(null, world),
    addRamp: addRampCollider.bind(null, world), addDynamicBody, pullBodyToward, isSupportedOn, hasContact,
    stepFixed, clampToBounds, dispose };
}

export function createDwellTracker(requiredSeconds = 0.25) {
  let elapsed = 0;
  return {
    update(active, dt) {
      elapsed = active ? elapsed + Math.max(0, dt) : 0;
      return { elapsed, settled: Boolean(active) && elapsed + Number.EPSILON >= requiredSeconds };
    },
    reset() { elapsed = 0; },
  };
}

// offset is the mesh origin in body-local coordinates.
export function syncMeshFromBody(mesh, body, offset) {
  mesh.quaternion.copy(body.rotation());
  if (offset) mesh.position.copy(offset).applyQuaternion(mesh.quaternion).add(body.translation());
  else mesh.position.copy(body.translation());
}

export function createResourceBag() {
  const owned = new Set();
  return {
    track(resource) { owned.add(resource); return resource; },
    dispose() {
      for (const resource of owned) resource.dispose();
      owned.clear();
    },
  };
}

// Once another finger has joined this pickup, the first finger again
// controls the horizontal plane. Keep that role after the second lifts.
// Only a fresh, stationary one-finger press may latch vertical movement.
export function touchLiftGesture(grip,event,paired,delay=1000) {
  return !paired && (grip.vertical===true ||
    (!grip.moved && event.pointerType==='touch' && event.timeStamp-grip.down>=delay));
}

// Same picking and camera conventions as bindPointerController in the matter workshop.
export function bindSafePointerController(canvas, cameraRig, targets, handlers = {}) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const listeners = new AbortController();
  let active = null;
  let hovered = null,second=null;
  function endAdjustment(){
    const id=second?.id;
    second=null;
    if(id!=null && canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  }

  function cursor(mode) {
    applyHandCursor(canvas, mode);
    handlers.onHandMode?.(mode);
  }

  function setRay(e) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height);
    ray.setFromCamera(ndc, cameraRig.camera);
  }

  function pick() {
    return surfacePick(ray.intersectObjects(targets, false));
  }

  function down(e) {
    if(handlers.onItemAdjust && active?.mode==='item' && !second && e.pointerType==='touch' && e.pointerId!==active.id){
      e.preventDefault();
      try{canvas.setPointerCapture(e.pointerId);}catch{return;}
      active.paired=true;
      second={id:e.pointerId,x:e.clientX,y:e.clientY};
      return;
    }
    if (active || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    if(handlers.rollback)canvas.focus?.({preventScroll:true});
    setRay(e);
    const picked = e.button === 0 && (pick() ?? handlers.pickMiss?.(ray, e));
    captureGrip(canvas, picked);
    const result = picked && handlers.onItemDown?.(picked, ray, e);
    const mode = picked ? (result?.mode ?? 'item') : (e.button === 2 ? 'pan' : 'orbit');
    active = { id: e.pointerId, mode, x: e.clientX, y: e.clientY };
    // The parent panel uses a second contact to zoom unless the held
    // instrument explicitly consumes it. Background pinches stay available.
    if(mode==='item' && handlers.onItemAdjust){
      canvas.dataset.apparatusTwist='';
      canvas.dataset.apparatusHeld='';
    }
    try { canvas.setPointerCapture(e.pointerId); } catch { finish(e, true); return; }
    cursor(result?.cursor ?? (mode === 'item' ? 'grab' : mode));
  }

  function move(e) {
    if(second && e.pointerId===second.id){
      const dx=e.clientX-second.x,dy=e.clientY-second.y;
      second.x=e.clientX;second.y=e.clientY;
      handlers.onItemAdjust(dx,dy,e);
      return;
    }
    if (active && active.id !== e.pointerId) return;
    if (!active) {
      setRay(e);
      const picked = pick();
      const part = picked?.part ?? null;
      if (part !== hovered) {
        hovered = part;
        handlers.onHover?.(part, picked);
        cursor(part ? (handlers.hoverCursor?.(part) ?? 'hover') : 'idle');
      }
      return;
    }
    const dx = e.clientX - active.x, dy = e.clientY - active.y;
    active.x = e.clientX;
    active.y = e.clientY;
    if (active.mode === 'orbit') cameraRig.orbitBy(dx, dy);
    if (active.mode === 'pan') cameraRig.panBy(dx, dy);
    if (active.mode === 'item') {
      setRay(e);
      handlers.onItemMove?.(ray, e, dx, dy, !!active.paired);
    }
  }

  // onItemUp(cancelled) is the common place to release the held body's pull.
  function finish(e, cancelled) {
    if(second && e?.pointerId===second.id){
      endAdjustment();
      if(cancelled && handlers.rollback)finish(null,true);
      return;
    }
    if (!active || (e?.pointerId != null && e.pointerId !== active.id)) return;
    releaseGrip(canvas);
    const { id, mode } = active;
    active = null;
    if(mode==='item' && handlers.onItemAdjust){
      delete canvas.dataset.apparatusTwist;
      delete canvas.dataset.apparatusHeld;
    }
    endAdjustment();
    if(handlers.rollback && mode==='item' && e && !cancelled){
      const r=canvas.getBoundingClientRect();
      cancelled=e.clientX<r.left || e.clientY<r.top || e.clientX>r.right || e.clientY>r.bottom;
    }
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    hovered = null;
    cursor('idle');
    if (mode === 'item') handlers.onItemUp?.(cancelled, e);
  }

  function wheel(e) {
    e.preventDefault();
    if (active?.mode === 'item' && (e.shiftKey || handlers.wheelLifts?.()) && handlers.onTilt) handlers.onTilt(Math.sign(e.deltaY), e);
    else cameraRig.zoomBy(e.deltaY);
  }

  function keydown(e) {
    if(handlers.rollback && e.key==='Escape' && active?.mode==='item'){
      e.preventDefault();e.stopImmediatePropagation();
      finish(null,true);
      return;
    }
    if (active?.mode !== 'item' || !handlers.onTilt || !['KeyQ', 'KeyE'].includes(e.code)) return;
    e.preventDefault();
    handlers.onTilt(e.code === 'KeyQ' ? -1 : 1, e);
  }

  const options = { signal: listeners.signal };
  canvas.addEventListener('pointerdown', down, options);
  canvas.addEventListener('pointermove', move, options);
  canvas.addEventListener('pointerup', e => finish(e, false), options);
  canvas.addEventListener('pointercancel', e => finish(e, true), options);
  canvas.addEventListener('lostpointercapture', e => finish(e, true), options);
  canvas.addEventListener('contextmenu', e => e.preventDefault(), options);
  canvas.addEventListener('wheel', wheel, { ...options, passive: false });
  window.addEventListener('blur', () => finish(null, true), options);
  window.addEventListener('keydown', keydown, handlers.rollback?{...options,capture:true}:options);
  if(handlers.rollback)document.addEventListener('visibilitychange',()=>{
    if(document.hidden)finish(null,true);
  },options);
  const dispose = () => {
    listeners.abort();
    finish(null, true);
  };
  dispose.cancel = () => finish(null, true);
  return dispose;
}
