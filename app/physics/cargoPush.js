// True 3D mechanics for the Mountain-Ridge Cargo Warehouse ("상자를 출발시켜").
// SI units throughout: meters (m), kilograms (kg), Newtons (N), seconds (s).

export const GRAVITY = 9.81;
export const STATIC_FRICTION = 0.45;
export const KINETIC_FRICTION = 0.32;
export const HAND_SPRING_K = 46; // N/m virtual hand-grip stiffness
export const MAX_HAND_FORCE = 68; // N upper bound for a student push/pull
// Grade 3 curriculum measures force with relative scale marks ("힘 눈금 · 칸"),
// not middle-school Newtons (N). 1 mark = 5 N internally.
export const NEWTONS_PER_MARK = 5;

export function forceToMarks(newtons) {
  return Math.max(0, newtons / NEWTONS_PER_MARK);
}

export const CRATES = {
  empty: {
    id: 'empty',
    label: '빈 상자',
    mass: 2.0, // kg
    halfSize: { x: 0.42, y: 0.34, z: 0.42 },
    start: { x: 0.45, y: 0.34, z: -0.35 },
  },
  heavy: {
    id: 'heavy',
    label: '책 상자',
    mass: 10.0, // kg
    halfSize: { x: 0.42, y: 0.34, z: 0.42 },
    start: { x: 1.85, y: 0.34, z: -0.35 },
  },
};

export const WAREHOUSE_BOUNDS = {
  xMin: -2.95,
  xMax: 2.95,
  zMin: -1.35,
  zMax: 1.35,
};

export const CABINET = {
  x: -1.95,
  z: -0.58,
  halfW: 0.72,
  height: 1.56,
  halfD: 0.46,
  doorMaxAngle: 1.38, // rad (~79 deg pushed inward/away)
  doorOpenThreshold: 0.78, // rad (~45 deg)
  drawerMaxExt: 0.56, // m pulled outward toward body (+z)
  drawerOpenThreshold: 0.32, // m
};

export const SLIDE_RECORD_DISTANCE = 0.24; // m required displacement to confirm motion

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const finite = (n, fallback) => (Number.isFinite(n) ? n : fallback);

export function staticFrictionLimit(mass, muStatic = STATIC_FRICTION) {
  return muStatic * mass * GRAVITY;
}

export function kineticFrictionForce(mass, muKinetic = KINETIC_FRICTION) {
  return muKinetic * mass * GRAVITY;
}

export function handForceVector(cratePos, handTarget) {
  const dx = handTarget.x - cratePos.x;
  const dz = handTarget.z - cratePos.z;
  const rawFx = dx * HAND_SPRING_K;
  const rawFz = dz * HAND_SPRING_K;
  const mag = Math.hypot(rawFx, rawFz);
  if (mag <= MAX_HAND_FORCE || mag === 0) {
    return { fx: rawFx, fz: rawFz, magnitude: mag };
  }
  const scale = MAX_HAND_FORCE / mag;
  return { fx: rawFx * scale, fz: rawFz * scale, magnitude: MAX_HAND_FORCE };
}

// Coulomb static + kinetic friction integrator for a crate resting on the warehouse floor.
export function stepCrateMotion({
  mass,
  vx,
  vz,
  fx = 0,
  fz = 0,
  dt = 1 / 60,
  muStatic = STATIC_FRICTION,
  muKinetic = KINETIC_FRICTION,
}) {
  const speed = Math.hypot(vx, vz);
  const fMag = Math.hypot(fx, fz);
  const fStaticMax = staticFrictionLimit(mass, muStatic);
  const fKinetic = kineticFrictionForce(mass, muKinetic);

  // Static friction holds the crate at rest until applied force exceeds mu_s * m * g.
  if (speed < 0.015) {
    if (fMag <= fStaticMax) {
      return { vx: 0, vz: 0, moving: false, brokeStatic: false, netForce: 0 };
    }
    const dirX = fx / fMag;
    const dirZ = fz / fMag;
    const net = Math.max(0, fMag - fKinetic);
    const accel = net / mass;
    return {
      vx: dirX * accel * dt,
      vz: dirZ * accel * dt,
      moving: true,
      brokeStatic: true,
      netForce: net,
    };
  }

  // In motion: kinetic friction opposes current velocity vector.
  const vDirX = vx / speed;
  const vDirZ = vz / speed;
  const fricX = -vDirX * fKinetic;
  const fricZ = -vDirZ * fKinetic;

  const nextVx = vx + ((fx + fricX) / mass) * dt;
  const nextVz = vz + ((fz + fricZ) / mass) * dt;

  // If friction reversed velocity while no forward drive holds it, stop cleanly at rest.
  const reversed = nextVx * vx + nextVz * vz <= 0 && fMag <= fStaticMax;
  if (reversed) {
    return { vx: 0, vz: 0, moving: false, brokeStatic: false, netForce: 0 };
  }

  const nextSpeed = Math.hypot(nextVx, nextVz);
  return {
    vx: nextVx,
    vz: nextVz,
    moving: nextSpeed >= 0.015,
    brokeStatic: false,
    netForce: Math.hypot(fx + fricX, fz + fricZ),
  };
}

// Rotational dynamics for the cabinet's hinged door pushed away from the body (-z).
export function stepDoorHinge({ angle, omega, appliedTorque = 0, dt = 1 / 60 }) {
  const inertia = 0.28;
  const damping = 1.85;
  const friction = 0.42;
  let torque = appliedTorque - damping * omega;
  if (Math.abs(omega) < 0.02) {
    if (Math.abs(appliedTorque) <= friction) {
      return { angle, omega: 0 };
    }
    torque -= Math.sign(appliedTorque) * friction;
  } else {
    torque -= Math.sign(omega) * friction;
  }
  let nextOmega = omega + (torque / inertia) * dt;
  let nextAngle = angle + nextOmega * dt;
  if (nextAngle <= 0) {
    nextAngle = 0;
    nextOmega = Math.max(0, nextOmega);
  } else if (nextAngle >= CABINET.doorMaxAngle) {
    nextAngle = CABINET.doorMaxAngle;
    nextOmega = Math.min(0, nextOmega);
  }
  return { angle: nextAngle, omega: nextOmega };
}

// Prismatic slide dynamics for the cabinet drawer pulled toward the body (+z).
export function stepDrawerSlide({ ext, vel, appliedForce = 0, dt = 1 / 60 }) {
  const mass = 1.6;
  const damping = 7.5;
  const friction = 2.0;
  let force = appliedForce - damping * vel;
  if (Math.abs(vel) < 0.01) {
    if (Math.abs(appliedForce) <= friction) {
      return { ext, vel: 0 };
    }
    force -= Math.sign(appliedForce) * friction;
  } else {
    force -= Math.sign(vel) * friction;
  }
  let nextVel = vel + (force / mass) * dt;
  let nextExt = ext + nextVel * dt;
  if (nextExt <= 0) {
    nextExt = 0;
    nextVel = Math.max(0, nextVel);
  } else if (nextExt >= CABINET.drawerMaxExt) {
    nextExt = CABINET.drawerMaxExt;
    nextVel = Math.min(0, nextVel);
  }
  return { ext: nextExt, vel: nextVel };
}

function restorePose(saved, fallback) {
  if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.z)) return { ...fallback };
  return {
    x: clamp(saved.x, WAREHOUSE_BOUNDS.xMin + 0.45, WAREHOUSE_BOUNDS.xMax - 0.45),
    y: fallback.y,
    z: clamp(saved.z, WAREHOUSE_BOUNDS.zMin + 0.45, WAREHOUSE_BOUNDS.zMax - 0.45),
  };
}

export function createCargoPushState(saved = {}) {
  const s = saved ?? {};
  const doorAngle = clamp(finite(s.doorAngle, 0), 0, CABINET.doorMaxAngle);
  const drawerExt = clamp(finite(s.drawerExt, 0), 0, CABINET.drawerMaxExt);
  const emptyStartForce = Number.isFinite(s.emptyStartForce) ? s.emptyStartForce : null;
  const heavyStartForce = Number.isFinite(s.heavyStartForce) ? s.heavyStartForce : null;
  return {
    cargoTrials: {...s.cargoTrials},
    emptyBin: s.emptyBin,
    heavyBin: s.heavyBin,
    emptySample: finite(s.emptySample,null),
    heavySample: finite(s.heavySample,null),
    booksLoaded: s.booksLoaded ?? (heavyStartForce !== null),
    bookBin: s.bookBin === 'empty' ? 'empty' : 'heavy',
    doorAngle,
    drawerExt,
    doorMoved: Boolean(s.doorMoved || doorAngle >= CABINET.doorOpenThreshold),
    drawerMoved: Boolean(s.drawerMoved || drawerExt >= CABINET.drawerOpenThreshold),
    emptyPose: restorePose(s.emptyPose, CRATES.empty.start),
    heavyPose: restorePose(s.heavyPose, CRATES.heavy.start),
    emptyStartForce,
    heavyStartForce,
  };
}

export function readCargoPush(state) {
  const doneCount = [
    state.doorMoved,
    state.drawerMoved,
    state.emptyStartForce !== null,
    state.heavyStartForce !== null,
  ].filter(Boolean).length;
  return {
    doneCount,
    totalCount: 4,
    ready: doneCount === 4 && (!state.emptyBin && !state.heavyBin || state.emptyBin !== state.heavyBin),
    forceDifference: state.emptyStartForce !== null && state.heavyStartForce !== null
      ? Math.max(0, state.heavyStartForce - state.emptyStartForce)
      : null,
  };
}

