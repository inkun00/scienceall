import { loadMatter } from './matter.js';

export const benchWidth = 400;
export const benchHeight = 200;
export const tickMs = 1000 / 60;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function dropZone(zones, point) {
  return zones.find((z) => Math.abs(point.x - z.x) <= z.w / 2 && Math.abs(point.y - z.y) <= z.h / 2)?.id ?? null;
}

export async function createWorkbench(items, gravity = 0) {
  const { Bodies, Body, Composite, Engine, Sleeping } = await loadMatter();
  const engine = Engine.create({ enableSleeping: true, gravity: { x: 0, y: gravity } });
  const walls = [
    [-12, 100, 24, 248], [412, 100, 24, 248], [200, -12, 400, 24], [200, 212, 400, 24],
  ].map(([x, y, w, h]) => Bodies.rectangle(x, y, w, h, { isStatic: true }));
  Composite.add(engine.world, walls);
  const bodies = new Map();
  for (const item of items) {
    const { id, x, y, shape, w = 58, h = 42 } = item;
    const options = { frictionAir: .14, friction: .48, restitution: .1, angle: item.angle ?? 0, isStatic: !!item.locked };
    if (item.collisionFilter) options.collisionFilter = item.collisionFilter;
    const body = shape === 'circle' ? Bodies.circle(x, y, Math.min(w, h) / 2, options) : Bodies.rectangle(x, y, w, h, options);
    if (!item.locked) {
      Body.setMass(body, item.mass ?? 1);
      Body.setInertia(body, Infinity);
    }
    Composite.add(engine.world, body);
    bodies.set(id, body);
  }
  let grip;
  function release() {
    if (!grip) return;
    const { id, origin } = grip;
    const body = bodies.get(id);
    grip = null;
    // A tool which is placed on the table is released from rest.
    Body.setVelocity(body, { x: 0, y: 0 });
    return { ...body.position, angle: body.angle, startX: origin.x, startY: origin.y };
  }
  return {
    bodies,
    seat(id, x, y) {
      const body = bodies.get(id);
      if (!body || id === grip?.id || (body.position.x === x && body.position.y === y)) return false;
      Body.setPosition(body, { x, y });
      Body.setVelocity(body, { x: 0, y: 0 });
      return true;
    },
    grab(id) {
      const body = bodies.get(id);
      if (!body || body.isStatic || grip) return false;
      Sleeping.set(body, false);
      const origin = { ...body.position };
      grip = { id, origin, target: { ...origin } };
      return true;
    },
    move(x, y) {
      if (!grip) return;
      const body = bodies.get(grip.id);
      const halfW = (body.bounds.max.x - body.bounds.min.x) / 2;
      const halfH = (body.bounds.max.y - body.bounds.min.y) / 2;
      grip.target.x = clamp(x, halfW, benchWidth - halfW);
      grip.target.y = clamp(y, halfH, benchHeight - halfH);
      Sleeping.set(body, false);
    },
    release,
    cancel() {
      if (!grip) return;
      const { id, origin } = grip;
      release();
      Body.setPosition(bodies.get(id), origin);
    },
    step() {
      if (grip) {
        const body = bodies.get(grip.id);
        const dx = grip.target.x - body.position.x;
        const dy = grip.target.y - body.position.y;
        const fraction = Math.min(1, 24 / (Math.hypot(dx, dy) || 1));
        const scale = body.mass / (tickMs * tickMs);
        // Model the hand as a damped spring. The collision solver gets the
        // final position, even while a pupil is pulling through a solid wall.
        Body.applyForce(body, body.position, {
          x: scale * (.42 * dx * fraction - .76 * body.velocity.x),
          y: scale * (.42 * dy * fraction - .76 * body.velocity.y),
        });
      }
      Engine.update(engine, tickMs);
    },
    moving() { return [...bodies.values()].some((b) => !b.isStatic && !b.isSleeping); },
    dispose() { Composite.clear(engine.world, false, true); Engine.clear(engine); },
  };
}
