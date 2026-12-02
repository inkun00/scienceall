export const sedimentStepMs = 1000 / 60;
export const riverBanks = 34; // mm from the centreline
export const riverView = { pivot: 110, tilt: .57 };
export const riverBed = [
  { x: 12, y: 49 }, { x: 232, y: 123 }, { x: 252, y: 166 }, { x: 390, y: 166 },
];
const [head, toe, basin, outlet] = riverBed;
const mm = 1000; // SI units in Rapier, millimetres in the scene
const g = 9.81;
const waterDensity = 998;
const grainDensity = 2650; // quartz
const viscosity = 1.004e-6; // m²/s, water near 20 °C
const slopeSpeed = .60; // m/s in the centre of the poured stream
export const riverPourSeconds = 1.35;
const discharge = 112; // mL/s delivered from the jug while tipped
export const riverJugVolume = discharge * riverPourSeconds;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function riverFloor(x) {
  const end = x < toe.x ? 1 : x < basin.x ? 2 : 3;
  const a = riverBed[end - 1], b = riverBed[end];
  const gradient = (b.y - a.y) / (b.x - a.x);
  return { y: a.y + gradient * (x - a.x), gradient };
}

export function riverProjectedFloor(x) {
  return riverView.pivot + (riverFloor(x).y - riverView.pivot) * Math.cos(riverView.tilt);
}

export function riverSource(x, z = 0, basinOnly = false) {
  return { x: basinOnly ? clamp(x, basin.x + 10, outlet.x - 12) : clamp(x, 32, 69),
    z: clamp(z, -19, 19), basinOnly };
}

// A finite pour feeds a shallow stream on the slope and a slower, spreading
// pool beyond the toe. Dimensions/velocities are a flume setup, not a CFD solve.
export function riverWater(x, elapsed, source) {
  const basinDepth = (duration) => discharge * mm * clamp(duration, 0, riverPourSeconds)
    / (2 * riverBanks * (outlet.x - basin.x));
  if (source.basinOnly) {
    return { center: 0, width: riverBanks, depth: x >= basin.x ? basinDepth(elapsed) : 0, axial: 0, lateral: 0 };
  }
  const distance = Math.max(0, x - source.x);
  const travel = distance / (slopeSpeed * mm);
  const age = elapsed - travel;
  const progress = clamp((x - source.x) / (basin.x - source.x), 0, 1);
  const center = source.z * (1 - .46 * progress);
  if (x >= basin.x) {
    const intake = elapsed - (basin.x - source.x) / (slopeSpeed * mm);
    return { center, width: riverBanks, depth: basinDepth(intake), axial: .049 * clamp(1 - (age - .64) / .85, 0, 1), lateral: .18 };
  }
  const active = x >= source.x - 4 && age >= 0 && age < riverPourSeconds;
  const width = 12 + 14 * progress;
  // The depth is parabolic and the axial speed has its square-root shape.
  // Their product integrates to 3π/8 times centre depth × half-width × speed.
  const horizontalSpeed = slopeSpeed / Math.hypot(1, riverFloor(x).gradient);
  const depth = active ? Math.min(18, discharge / (width * horizontalSpeed * (3 * Math.PI / 8))) : 0;
  return { center, width, depth, axial: active ? slopeSpeed : 0, lateral: .18 };
}

function hydrodynamics(x, y, z, radius, elapsed, source) {
  const current = riverWater(x * mm, elapsed, source);
  const floor = riverFloor(x * mm);
  const offset = z * mm - current.center;
  const across = clamp(1 - (offset / current.width) ** 2, 0, 1);
  const depth = current.depth * (x * mm >= basin.x ? 1 : across);
  const surface = (depth - floor.y) / mm;
  const immersion = clamp((surface - y + radius) / (2 * radius), 0, 1);
  const wetted = immersion ** 2 * (3 - 2 * immersion); // volume of a spherical cap
  const tangent = current.axial * Math.sqrt(across) / Math.hypot(1, floor.gradient);
  return { wetted, u: tangent, v: -tangent * floor.gradient, w: current.axial * current.lateral * offset / current.width };
}

export async function createSedimentFlow(sourceX, sourceZ, basinOnly = false) {
  const { loadRapier } = await import('./piston3d.js');
  const rapier = await loadRapier();
  const world = new rapier.World({ x: 0, y: -g, z: 0 });
  const source = riverSource(sourceX, sourceZ, basinOnly);
  world.timestep = 1 / 120;
  world.lengthUnit = .05;
  const bedMaterial = .34;
  for (let i = 1; i < riverBed.length; i++) {
    const a = riverBed[i - 1], b = riverBed[i];
    const ax = a.x / mm, ay = -a.y / mm, bx = b.x / mm, by = -b.y / mm, edge = riverBanks / mm;
    const vertices = Float32Array.of(ax, ay, edge, bx, by, edge, bx, by, -edge, ax, ay, -edge);
    world.createCollider(rapier.ColliderDesc.trimesh(vertices, Uint32Array.of(0, 1, 2, 0, 2, 3)).setFriction(bedMaterial));
    const angle = Math.atan2(by - ay, bx - ax);
    for (const bank of [-1, 1]) {
      world.createCollider(rapier.ColliderDesc.cuboid(Math.hypot(bx - ax, by - ay) / 2 + .005, .020, .003)
        .setRotation({ x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) })
        .setTranslation((ax + bx) / 2, (ay + by) / 2 + .01, bank * (edge + .003)).setFriction(bedMaterial));
    }
  }
  world.createCollider(rapier.ColliderDesc.cuboid(.004, .022, .04)
    .setTranslation((outlet.x + 4) / mm, (17 - outlet.y) / mm, 0).setFriction(bedMaterial));

  const grains = Array.from({ length: 6 }, (_, i) => {
    const x = (basinOnly ? 40 : source.x) + 7 + i * 16;
    const radius = (3 + i % 3 * .55) / mm;
    const { y, gradient } = riverFloor(x);
    const { center } = riverWater(x, 0, source);
    const z = center + [-5, 5, -7, 7, -5, 5][i];
    const body = world.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(
      x / mm, -y / mm + radius * Math.hypot(1, gradient), z / mm).setCcdEnabled(true).setAngularDamping(.9));
    world.createCollider(rapier.ColliderDesc.ball(radius).setDensity(grainDensity).setRestitution(.08).setFriction(bedMaterial), body);
    return { body, radius, released: false };
  });
  let elapsed = 0, calm = 0;
  const positions = () => grains.map(({ body, radius, released }) => {
    const { x, y, z } = body.translation();
    return { x: x * mm, y: -y * mm, z: z * mm, radius: radius * mm, released };
  });

  return {
    positions,
    step() {
      for (let i = 0; i < 2; i++) {
        elapsed += world.timestep;
        for (const grain of grains) {
          const { body, radius } = grain;
          const { x, y, z } = body.translation();
          const { wetted, u, v, w } = hydrodynamics(x, y, z, radius, elapsed, source);
          const diameter = 2 * radius;
          if (!grain.released) {
            // A representative critical Shields stress for loose sand/gravel.
            const shear = .025 * waterDensity * (u * u + v * v + w * w);
            if (wetted < .12 || shear < .035 * (grainDensity - waterDensity) * g * diameter) continue;
            body.setBodyType(rapier.RigidBodyType.Dynamic, true);
            grain.released = true;
          }
          const speed = body.linvel();
          const dx = u - speed.x, dy = v - speed.y, dz = w - speed.z;
          // Linear viscous drag plus rough-grain inertial drag, g = 9.81 m/s²,
          // combined at the current relative velocity (Ferguson & Church 2004).
          const ratio = waterDensity / grainDensity;
          const drag = wetted * ratio * (18 * viscosity / diameter ** 2 + .75 * Math.hypot(dx, dy, dz) / diameter);
          const mass = body.mass();
          // The flat basin has a rough bed. Rotational drag represents rolling
          // resistance of coarse grains and enhances water resistance near it.
          body.setAngularDamping(x * mm >= basin.x && -y * mm > basin.y - radius * mm - 1 ? 16 : .9);
          body.resetForces(false);
          body.addForce({ x: mass * drag * dx, y: mass * (drag * dy + wetted * ratio * g), z: mass * drag * dz }, true);
        }
        world.step();
      }
      const coordinates = positions();
      const deposited = coordinates.every(({ x, y }) => x > basin.x - 1 && y > basin.y - 8);
      const still = deposited && grains.every(({ body }) => {
        const { x, y, z } = body.linvel();
        return Math.hypot(x, y, z) < .022;
      });
      calm = still ? calm + 1 : 0;
      const inflowEnded = elapsed >= riverPourSeconds + (basin.x - source.x) / (slopeSpeed * mm);
      const phase = basinOnly ? 0 : calm >= 8 && inflowEnded ? 3 : coordinates.some(({ x }) => x > 160) ? 2 : 1;
      return { coordinates, elapsed, phase, finished: phase === 3 || elapsed >= (basinOnly ? riverPourSeconds + .15 : 7) };
    },
    free: () => world.free(),
  };
}
