
export const magnetSize = { x: 60, y: 14, z: 18 }; // millimetres
export const magnetTray = { x: 190, z: 78 };
export const compassTilt = 0.96;
export const compassScreenOrigin = 106;
export const compassHeight = 19;
const halfPoleSpan = 25;
const poleCoreSquared = 100;
const poleCoupling = 80_000; // kg mm³/s², equivalent-pole model
const magnetMass = .092; // kg, including its low-friction carrier
const zero = () => ({ x: 0, y: 0, z: 0 });

// Positive board depth points towards the observer (south).
export function projectMagnetPoint({ x, y, z }) {
  return { x: 200 + x, y: compassScreenOrigin - y * Math.cos(compassTilt) + z * Math.sin(compassTilt) };
}

export function unprojectMagnetPoint(x, y, height = compassHeight) {
  return { x: x - 200, y: height, z: (y - compassScreenOrigin + height * Math.cos(compassTilt)) / Math.sin(compassTilt) };
}

function poles({ x, y, z, northAngle }) {
  return [-1, 1].map(sign => ({ sign, y,
    x: x + sign * halfPoleSpan * Math.cos(northAngle),
    z: z + sign * halfPoleSpan * Math.sin(northAngle),
  }));
}

function addPoleField(vector, target, source, scale) {
  const dx = target.x - source.x, dy = target.y - source.y, dz = target.z - source.z;
  const strength = source.sign * scale / (dx * dx + dy * dy + dz * dz + poleCoreSquared) ** 1.5;
  vector.x += strength * dx;
  vector.y += strength * dy;
  vector.z += strength * dz;
}

// Opposite effective poles reproduce the exterior field of a finite bar.
// Softening accounts for spread of the field at the faces and bounds contact forces.
export function magnetForce(target, source) {
  const result = zero();
  for (const targetPole of poles(target)) {
    for (const sourcePole of poles(source)) addPoleField(result, targetPole, sourcePole, poleCoupling * targetPole.sign);
  }
  return result;
}

export function compassBearing(point, bars) {
  // Old records and callers used a flat drawing with y positive towards the south.
  const spatial = p => p.z === undefined ? { ...p, z: p.y, y: 0 } : p;
  const probe = spatial(point);
  const field = { x: 0, y: 0, z: -1 };
  for (const bar of bars) {
    for (const pole of poles(spatial(bar))) addPoleField(field, probe, pole, 5000);
  }
  // The needle is pivoted horizontally, so vertical field does not turn it.
  return (Math.atan2(field.x, -field.z) * 180 / Math.PI + 360) % 360;
}

export function startGap(far) { return far ? 76 : 34; }

export function magnetSeparation(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

// The carrier has four quarter-turn detents, so each footprint is aligned with
// the tray and can be checked in the same units as the collision box.
export function magnetFootprint(northAngle) {
  return Math.abs(Math.sin(northAngle)) > .5
    ? { x: magnetSize.z, z: magnetSize.x } : { x: magnetSize.x, z: magnetSize.z };
}

export async function createMagnetTrial({ samePoles, far = false, gap = startGap(far), center = 0, wall = 116,
  bars, guided = !bars }) {
  const { loadRapier } = await import('./piston3d.js');
  const Rapier = await loadRapier();
  const world = new Rapier.World({ x: 0, y: -9810, z: 0 });
  world.timestep = 1 / 120;
  world.lengthUnit = magnetSize.y;
  const half = (magnetSize.x + gap) / 2;
  const start = bars ?? [
    { x: center - half, y: magnetSize.y / 2, z: 0, northAngle: 0 },
    { x: center + half, y: magnetSize.y / 2, z: 0, northAngle: samePoles ? Math.PI : 0 },
  ];
  const limitX = bars ? magnetTray.x : wall;
  function surface(x, y, z, w, h, d) {
    const body = world.createRigidBody(Rapier.RigidBodyDesc.fixed().setTranslation(x, y, z));
    world.createCollider(Rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setFriction(.025), body);
  }
  surface(0, -3, 0, 2 * limitX + 6, 6, 2 * magnetTray.z + 6);
  for (const sign of [-1, 1]) {
    surface(sign * (limitX + 2), 12, 0, 4, 24, 2 * magnetTray.z + 8);
    surface(0, 12, sign * (magnetTray.z + 2), 2 * limitX + 8, 24, 4);
  }

  const bodies = start.map(({ x, y, z, northAngle }) => {
    // A carrier holds the direction set by the learner. The comparison guide
    // additionally locks the depth so only aligned-pole motion is compared.
    const body = world.createRigidBody(Rapier.RigidBodyDesc.dynamic().setTranslation(x, y, z)
      .setRotation({ x: 0, y: -Math.sin(northAngle / 2), z: 0, w: Math.cos(northAngle / 2) })
      .enabledTranslations(true, true, !guided).lockRotations()
      .setLinearDamping(3.7).setCcdEnabled(true).setCanSleep(false));
    world.createCollider(Rapier.ColliderDesc.cuboid(magnetSize.x / 2, magnetSize.y / 2, magnetSize.z / 2)
      .setMass(magnetMass).setRestitution(.15).setFriction(.025), body);
    return body;
  });
  const pose = (i) => ({ ...bodies[i].translation(), northAngle: start[i].northAngle });
  function stepWorld() {
    const force = magnetForce(pose(1), pose(0));
    bodies[0].resetForces(false);
    bodies[1].resetForces(false);
    bodies[0].addForce({ x: -force.x, y: -force.y, z: -force.z }, true);
    bodies[1].addForce(force, true);
    world.step();
  }
  return {
    step() {
      stepWorld();
      stepWorld();
      const [a, b] = [pose(0), pose(1)];
      return { left: a.x, right: b.x, gap: Math.max(0, b.x - a.x - magnetSize.x), bars: [a, b] };
    },
    dispose() { world.free(); },
  };
}

export async function magnetMotion(options) {
  const trial = await createMagnetTrial(options);
  try {
    let state;
    for (let i = 0; i < 55; i++) state = trial.step();
    return Math.round(state.gap);
  } finally {
    trial.dispose();
  }
}
