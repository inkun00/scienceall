import Rapier from '@dimforge/rapier3d-compat';
import { pistonTimestep } from './piston3d.js';

export const pressureBench = { left: -1.52, right: 2.40, back: -1.02, front: 1.16, top: -1.294 };
export const pressureWeightIds = [0, 1, 2];
export const parkingPosition = (id) => ({ x: 1 + .41 * id, y: -1.101, z: .13 });
const radius = .198;
const halfHeight = .057;
const colliderOffset = .015;
const trayTop = -1.146;
const minY = pressureBench.top + halfHeight - colliderOffset;

export function reconcileWeightStack(previous, count, heldId, requested) {
  if (Array.isArray(requested) && requested.length === count
    && new Set(requested).size === count && requested.every((id) => pressureWeightIds.includes(id))) {
    return {
      stack: [...requested],
      removed: previous.filter((id) => !requested.includes(id)).reverse(),
      added: requested.filter((id) => !previous.includes(id)),
    };
  }
  const stack = previous.slice(0, count);
  const removed = previous.slice(count).reverse();
  const available = pressureWeightIds.filter((id) => !stack.includes(id) && id !== heldId);
  if (heldId != null && !stack.includes(heldId)) available.push(heldId);
  const added = available.slice(0, Math.max(0, count - stack.length));
  return { stack: [...stack, ...added], removed, added };
}

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

export function limitWeightPosition(point) {
  return {
    x: clamp(point.x, pressureBench.left + radius, pressureBench.right - radius),
    y: clamp(point.y, minY, 2.2),
    z: clamp(point.z, pressureBench.back + radius, pressureBench.front - radius),
  };
}

export function restoreWeightPosition(point) {
  if (!point || ![point.x, point.y, point.z].every(Number.isFinite)) return null;
  return limitWeightPosition(point);
}

export function onPressureBench({ x, z }) {
  return x >= pressureBench.left && x <= pressureBench.right && z >= pressureBench.back && z <= pressureBench.front;
}

export function createPressureWeights(stack, savedPositions) {
  const world = new Rapier.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = pistonTimestep;
  const { left, right, back, front, top } = pressureBench;
  const xMid = (left + right) / 2;
  const zMid = (back + front) / 2;
  const width = right - left;
  const depth = front - back;
  const support = (x, y, z, halfWidth, height, halfDepth) =>
    world.createCollider(Rapier.ColliderDesc.cuboid(halfWidth, height / 2, halfDepth)
      .setTranslation(x, y - height / 2, z).setFriction(.78));

  support(xMid, top, zMid, width / 2, .12, depth / 2);
  support(1.41, trayTop, .13, .67, .12, .32);
  for (const x of [left - .045, right + .045]) support(x, top + .15, zMid, .045, .20, depth / 2);
  for (const z of [back - .045, front + .045]) support(xMid, top + .15, z, width / 2, .20, .045);
  world.createCollider(Rapier.ColliderDesc.cylinder(.145, .89).setTranslation(0, -1.15, 0).setFriction(.65));
  world.createCollider(Rapier.ColliderDesc.cylinder(1.01, .674).setTranslation(0, .10, 0).setFriction(.65));

  const bodies = pressureWeightIds.map((id) => {
    const attached = stack.includes(id);
    const saved = !attached && restoreWeightPosition(savedPositions?.[id]);
    const { x, y, z } = saved || parkingPosition(id);
    const body = world.createRigidBody(Rapier.RigidBodyDesc.dynamic().setTranslation(x, y, z).lockRotations()
      .setLinearDamping(.24).setCcdEnabled(true).setSleeping(!saved).setEnabled(!attached));
    world.createCollider(Rapier.ColliderDesc.cylinder(halfHeight, radius).setTranslation(0, colliderOffset, 0)
      .setMass(1).setRestitution(.13).setFriction(.72), body);
    return body;
  });

  return {
    position: (id) => bodies[id].translation(),
    hold: (id) => bodies[id].setEnabled(false),
    resume(id) {
      bodies[id].setEnabled(true);
      bodies[id].wakeUp();
    },
    drop(id, point, settle = false) {
      const body = bodies[id];
      const location = limitWeightPosition(point);
      body.setTranslation(location, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setEnabled(true);
      body.wakeUp();
      if (settle) {
        for (let i = 0; i < 110 && !body.isSleeping(); i++) world.step();
      }
    },
    step: () => world.step(),
    moving: () => bodies.some((body) => body.isEnabled() && !body.isSleeping()),
    free: () => world.free(),
  };
}
