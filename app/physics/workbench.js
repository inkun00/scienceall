export const benchWidth = 400;
export const benchHeight = 200;
export const benchDepth = 200;
export const tickMs = 1000 / 60;

// Convert the apparatus board's centimetres to metres for the physics solver.
// Board y increases down and positive z points out of the screen.
const metresPerUnit = .01;
const contactTolerance = .001; // one millimetre, matching the solver's linear tolerance
const toWorld = ({ x, y, z }) => ({ x: x * metresPerUnit, y: y * metresPerUnit, z: z * metresPerUnit });
const toBoard = ({ x, y, z }) => ({ x: x / metresPerUnit, y: y / metresPerUnit, z: z / metresPerUnit });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const stopped = { x: 0, y: 0, z: 0 };
const collisionGroups = ({ category = 1, mask = 0xffff } = {}) => (((category & 0xffff) << 16) | (mask & 0xffff)) >>> 0;

export function dropZone(zones, point) {
  return zones.find((zone) => Math.abs(point.x - zone.x) <= zone.w / 2
    && Math.abs(point.y - zone.y) <= zone.h / 2
    && (zone.shape !== 'ellipse' || ((point.x-zone.x)/(zone.w/2))**2 + ((point.y-zone.y)/(zone.h/2))**2 <= 1)
    && (zone.depth === undefined || Math.abs((point.z ?? 0) - (zone.z ?? 0)) <= zone.depth / 2))?.id ?? null;
}

export async function createWorkbench(items, gravity = 0) {
  const { loadRapier } = await import('./piston3d.js');
  const Rapier = await loadRapier();
  const world = new Rapier.World({ x: 0, y: gravity * 9.81, z: 0 });
  world.timestep = tickMs / 1000;
  world.maxCcdSubsteps = 4;
  world.numSolverIterations = 8;
  const bodies = new Map();
  const halfDepth = benchDepth / 2;
  const halfWidth = benchWidth / 2, halfHeight = benchHeight / 2;
  const thickness = 12;
  function box(x, y, z) {
    return Rapier.ColliderDesc.cuboid(x * metresPerUnit, y * metresPerUnit, z * metresPerUnit);
  }
  for (const [x, y, z, w, h, d] of [
    [-thickness, halfHeight, 0, thickness, halfHeight + thickness, halfDepth + thickness],
    [benchWidth + thickness, halfHeight, 0, thickness, halfHeight + thickness, halfDepth + thickness],
    [halfWidth, -thickness, 0, halfWidth, thickness, halfDepth + thickness],
    [halfWidth, benchHeight + thickness, 0, halfWidth, thickness, halfDepth + thickness],
    [halfWidth, halfHeight, -halfDepth - thickness, halfWidth, halfHeight, thickness],
    [halfWidth, halfHeight, halfDepth + thickness, halfWidth, halfHeight, thickness],
  ]) {
    world.createCollider(box(w, h, d).setTranslation(x * metresPerUnit, y * metresPerUnit, z * metresPerUnit)
      .setFriction(.48).setRestitution(.1).setCollisionGroups(collisionGroups()));
  }

  function updatePose(body) {
    body.position = toBoard(body.rigid.translation());
  }
  for (const item of items) {
    const { id, x, y, z = 0, w = 58, h = 42, depth = 20, angle = 0, mass = item.liveMass ?? 1,
      colliderWidth = w, colliderHeight = h, restitution = .1, friction = .48, locked = false, freeDepth = false } = item;
    const desc = locked ? Rapier.RigidBodyDesc.fixed() : Rapier.RigidBodyDesc.dynamic()
      .enabledTranslations(true, true, freeDepth).lockRotations().setCcdEnabled(true).setLinearDamping(8.4);
    const rigid = world.createRigidBody(desc.setTranslation(x * metresPerUnit, y * metresPerUnit, z * metresPerUnit)
      .setRotation({ x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) }));
    const radius = Math.min(colliderWidth, colliderHeight) / 2;
    const circle = item.shape === 'circle';
    const collider = circle ? Rapier.ColliderDesc.cylinder(depth * metresPerUnit / 2, radius * metresPerUnit)
      .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }) : box(colliderWidth / 2, colliderHeight / 2, depth / 2);
    const solid = world.createCollider(collider.setMass(mass).setFriction(friction).setRestitution(restitution)
      .setCollisionGroups(collisionGroups(item.collisionFilter)), rigid);
    // A flat lesson keeps tools in guides. An open apparatus may opt in to
    // front/back translation with the same solid colliders and contact forces.
    const halfW = circle ? radius : (Math.abs(colliderWidth * Math.cos(angle)) + Math.abs(colliderHeight * Math.sin(angle))) / 2;
    const halfH = circle ? radius : (Math.abs(colliderWidth * Math.sin(angle)) + Math.abs(colliderHeight * Math.cos(angle))) / 2;
    const body = { rigid, solid, mass, position: { x, y, z }, angle, isStatic: locked, freeDepth, halfW, halfH, halfD: depth / 2 };
    bodies.set(id, body);
  }

  let grip;
  let manifoldsCurrent = false;
  function positionTool(body, position) {
    body.rigid.setTranslation(toWorld(position), true);
    body.rigid.setLinvel(stopped, true);
    world.propagateModifiedBodyPositionsToColliders();
    manifoldsCurrent = false;
    body.position = { ...position };
  }
  function release() {
    if (!grip) return;
    const { id, origin } = grip;
    const body = bodies.get(id);
    grip = null;
    // Placing a fixture withdraws the hand after stopping the tool.
    body.rigid.resetForces(false);
    body.rigid.setLinvel(stopped, true);
    return { ...body.position, angle: body.angle, startX: origin.x, startY: origin.y, startZ: origin.z };
  }
  return {
    bodies,
    setMass(id, kilograms) {
      const body = bodies.get(id);
      if (!body || body.isStatic || !(kilograms > 0) || Math.abs(kilograms - body.mass) < .0005) return;
      body.solid.setMass(kilograms);
      body.rigid.recomputeMassPropertiesFromColliders();
      body.mass = kilograms;
    },
    touching(id, otherId, fromAbove = false) {
      const first = bodies.get(id)?.solid, second = bodies.get(otherId)?.solid;
      if (!first || !second || first === second) return false;
      let touching = false;
      if (manifoldsCurrent) {
        world.contactPair(first, second, (manifold, flipped) => {
          if (fromAbove && manifold.normal().y * (flipped ? -1 : 1) < .7) return;
          for (let i = 0; i < manifold.numContacts(); i++) {
            if (manifold.contactDist(i) <= contactTolerance) { touching = true; break; }
          }
        });
      }
      if (touching) return true;
      // Continuous collision detection can stop a held tool at a surface
      // before the pair enters the persistent contact graph.
      const a = first.collisionGroups(), b = second.collisionGroups();
      if (!(a >>> 16 & b) || !(b >>> 16 & a)) return false;
      const contact = first.contactCollider(second, contactTolerance);
      return Boolean(contact && (!fromAbove || contact.normal1.y >= .7));
    },
    seat(id, x, y, z) {
      const body = bodies.get(id);
      if (!body || id === grip?.id) return false;
      const position = { x, y, z: z ?? body.position.z };
      const p = body.position;
      if (Math.hypot(position.x - p.x, position.y - p.y, position.z - p.z) < .0001) return false;
      positionTool(body, position);
      return true;
    },
    grab(id) {
      const body = bodies.get(id);
      if (!body || body.isStatic || grip) return false;
      body.rigid.wakeUp();
      const origin = { ...body.position };
      grip = { id, origin, target: { ...origin } };
      return true;
    },
    move(x, y, z) {
      if (!grip) return;
      const { halfW, halfH, halfD, freeDepth, rigid } = bodies.get(grip.id);
      grip.target.x = clamp(x, halfW, benchWidth - halfW);
      grip.target.y = clamp(y, halfH, benchHeight - halfH);
      if (freeDepth && Number.isFinite(z)) grip.target.z = clamp(z, halfD - halfDepth, halfDepth - halfD);
      rigid.wakeUp();
    },
    release,
    cancel() {
      if (!grip) return;
      const { id, origin } = grip;
      release();
      positionTool(bodies.get(id), origin);
    },
    step() {
      if (grip) {
        const { rigid } = bodies.get(grip.id);
        const position = rigid.translation(), velocity = rigid.linvel(), target = toWorld(grip.target);
        const dx = target.x - position.x, dy = target.y - position.y, dz = target.z - position.z;
        const reach = Math.min(1, .24 / (Math.hypot(dx, dy, dz) || 1));
        const strength = 1500 * rigid.mass() * reach;
        const damping = 46 * rigid.mass();
        // The hand applies a spring and damper force. The solver still stops
        // the tool on another body's surface when the target lies beyond it.
        rigid.resetForces(false);
        rigid.addForce({ x: strength * dx - damping * velocity.x, y: strength * dy - damping * velocity.y,
          z: strength * dz - damping * velocity.z }, true);
      }
      world.step();
      manifoldsCurrent = true;
      for (const body of bodies.values()) if (!body.isStatic) updatePose(body);
    },
    moving() {
      for (const body of bodies.values()) if (!body.isStatic && !body.rigid.isSleeping()) return true;
      return false;
    },
    dispose() { world.free(); },
  };
}
