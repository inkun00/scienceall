// Pure physical models for Grade 3 Term 1 Unit 1 (힘과 우리 생활):
// - Pan balance torque & damped beam oscillation (g3-1-force/level)
// - Hooke's law damped spring oscillator (g3-1-force/spring)
// - First-class lever mechanical advantage & lid lift (g3-1-force/lever)
// - Inclined plane gravitational force & cart kinematics (g3-1-force/ramp)

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// ---------------------------------------------------------------------------
// 1. Pan Balance (흔들리는 무게 검사대)
// ---------------------------------------------------------------------------
export const BALANCE_WEIGHTS = [
  { id: '0', label: '추 A (1눈금)', mass: 1 },
  { id: '1', label: '추 B (2눈금)', mass: 2 },
  { id: '2', label: '추 C (1눈금)', mass: 1 },
];

export function balanceTorque(loads, leftNotch = 4, rightNotch = 4) {
  let leftMass = 0;
  let rightMass = 0;
  for (const w of BALANCE_WEIGHTS) {
    if (loads[w.id] === 'left') leftMass += w.mass;
    else if (loads[w.id] === 'right') rightMass += w.mass;
  }
  // Positive torque tilts left pan down (CCW in Three.js Z).
  const torque = leftMass * leftNotch - rightMass * rightNotch;
  return { leftMass, rightMass, torque, direction: Math.sign(torque) };
}

// A loose weight rolling on the bench cannot affect a reading. Include
// approaching weights and the rim (outer radius + radius of the weight).
export function canLoadDish(point, radius, pan) {
  return point.y + radius >= pan.y - .812 &&
    Math.hypot(point.x-pan.x, point.z-pan.z) < .39 + radius;
}

// The hand uprights a gripped weight in WORLD space. A yawed cylinder's
// local Euler angles are not the axes about which Rapier takes angular speeds.
export function gripAngularVelocity({x,y,z,w}, spin) {
  const ux = 2*(x*y-z*w), uy = 1-2*(x*x+z*z), uz = 2*(y*z+x*w);
  const s = Math.hypot(ux,uz);
  if (s < 1e-7) return {x:uy < 0 ? 14 : 0, y:spin*.45, z:0};
  const rate = Math.min(14, 26*Math.atan2(s,uy)) / s;
  return {x:-uz*rate, y:spin*.45, z:ux*rate};
}

export function stepBalanceBeam({ angle, omega, torque, dt = 1 / 60 }) {
  const maxAngle = 0.24;
  const target = clamp(torque * 0.048, -maxAngle, maxAngle);
  // Damped beam with a limited initial angular acceleration. At the outer
  // notch (1.52 m) the descending dish must not outrun its free-falling load.
  const alpha = clamp(25 * (target - angle) - 8.4 * omega, -3.65, 3.65);
  const nextOmega = omega + alpha * dt;
  const nextAngle = clamp(angle + nextOmega * dt, -maxAngle, maxAngle);
  return {
    angle: nextAngle,
    omega: Math.abs(nextAngle) >= maxAngle ? 0 : nextOmega,
    settled: Math.abs(nextAngle - target) < 0.002 && Math.abs(nextOmega) < 0.01,
  };
}

// ---------------------------------------------------------------------------
// 2. Spring Scale (수상한 두 꾸러미)
// ---------------------------------------------------------------------------
export const PARCELS = {
  cloth: { id: 'cloth', label: '천 꾸러미', massKg: 0.4 },
  iron: { id: 'iron', label: '작은 쇠 꾸러미', massKg: 1.0 },
};

// Calibrated to extend 5 cm under 1 kg. Empty hanger is zeroed.
const GRAVITY = 9.81;
const SPRING_K = GRAVITY / 0.05;
export function targetSpringExtension(hungIds) {
  const kg = [...new Set(hungIds)].reduce((sum, id) => sum + (PARCELS[id]?.massKg ?? 0), 0);
  return Number((100 * kg * GRAVITY / SPRING_K).toFixed(6));
}

export function stepSpringOscillator({ extensionCm, velocityCm, targetCm, dt = 1 / 60 }) {
  // Damped Hooke oscillator. Include a 100 g hanger in inertia only.
  const mass = 0.1 + targetCm * SPRING_K / (100 * GRAVITY);
  const omega0Sq = SPRING_K / mass;
  const zeta2 = 10 / mass;
  const accel = omega0Sq * (targetCm - extensionCm) - zeta2 * velocityCm;
  const nextVel = velocityCm + accel * dt;
  const nextExt = Math.max(0, extensionCm + nextVel * dt);
  const steady = Math.abs(nextExt - targetCm) < 0.025 && Math.abs(nextVel) < 0.05;
  return {
    extensionCm: steady ? targetCm : nextExt,
    velocityCm: steady ? 0 : nextVel,
    steady,
  };
}

// ---------------------------------------------------------------------------
// 3. First-Class Lever (끼인 뚜껑 들어 올리기)
// ---------------------------------------------------------------------------
// Lid pry edge is at x = 0.88 m, left handle grip is at x = -1.32 m (total bar 2.2 m).
// Fulcrum slides along x in [-0.55, 0.55] m.
export const LEVER_GEOMETRY = {
  lidEdgeX: 0.88,
  handGripX: -1.32,
  fulcrumMinX: -0.55,
  fulcrumMaxX: 0.55,
  lidWeightMarks: 12.0, // equivalent force marks to lift lid directly without lever
};

export function leverMechanicalAdvantage(fulcrumX) {
  const fx = clamp(fulcrumX, LEVER_GEOMETRY.fulcrumMinX, LEVER_GEOMETRY.fulcrumMaxX);
  const dLoad = Math.max(0.18, LEVER_GEOMETRY.lidEdgeX - fx);
  const dEffort = Math.max(0.35, fx - LEVER_GEOMETRY.handGripX);
  const advantage = dEffort / dLoad;
  const requiredMarks = LEVER_GEOMETRY.lidWeightMarks / advantage;
  return { fulcrumX: fx, dLoad, dEffort, advantage, requiredMarks };
}

export function leverContact(centerX, angle, pivotX, localGripX) {
  const tipX = centerX + 1.2 * Math.cos(angle);
  const gripX = centerX + localGripX * Math.cos(angle);
  return {
    inserted: tipX >= 0.86 && tipX < 1.86,
    effortArm: Math.max(0, pivotX - gripX),
    loadArm: Math.max(0, Math.min(tipX, 0.88) - pivotX),
  };
}

export function stepLeverLift({ lift, velocity, appliedMarks, fulcrumX, assembled, dt = 1 / 60 }) {
  const { requiredMarks } = leverMechanicalAdvantage(fulcrumX);
  if (!assembled) return { lift: 0, velocity: 0, lifted: false, requiredMarks };
  // Net upward lift drive once effort exceeds mechanical advantage threshold
  const drive = appliedMarks > requiredMarks
    ? (appliedMarks - requiredMarks) * 2.4
    : -5.5 * lift;
  const damping = 5.2;
  const nextVel = velocity + (drive - damping * velocity) * dt;
  const nextLift = clamp(lift + nextVel * dt, 0, 1);
  return {
    lift: nextLift,
    velocity: nextLift === 0 || nextLift === 1 ? 0 : nextVel,
    lifted: nextLift >= 0.72,
    requiredMarks,
  };
}

// ---------------------------------------------------------------------------
// 4. Inclined Plane / Ramp (경사로 놓기)
// ---------------------------------------------------------------------------
export const RAMP_SPECS = {
  steep: { id: 'steep', label: '짧고 가파른 길', lengthM: 2.0, heightM: 1.0 },
  long: { id: 'long', label: '길고 완만한 길', lengthM: 5.0, heightM: 1.0 },
};

// Cart weight = 10.0 force marks vertically -> downhill component = 10 * (h / L) marks!
// Steep (2 m): 5.0 marks; Long (5 m): 2.0 marks.
export const RAMP_CART_WEIGHT_MARKS = 10.0;

export function rampGravityMarks(rampId) {
  const spec = RAMP_SPECS[rampId] ?? RAMP_SPECS.steep;
  const sinTheta = spec.heightM / spec.lengthM;
  return { sinTheta, minMarks: RAMP_CART_WEIGHT_MARKS * sinTheta, spec };
}

export function rampPose(id) {
  const { spec, sinTheta } = rampGravityMarks(id);
  const angleZ = Math.asin(sinTheta);
  // The contact surface, not the centreline, joins the floor and dock.
  return {
    x: 1.43 - spec.lengthM * Math.cos(angleZ) / 2 + 0.035 * sinTheta,
    y: spec.heightM / 2 - 0.035 * Math.cos(angleZ),
    z: 0, angleZ, seated: true,
  };
}

export function stepRampCart({ rampId, positionM, velocityM, pushMarks = 0, dt = 1 / 60 }) {
  const { minMarks, spec } = rampGravityMarks(rampId);
  const rollingResistance = 0.25; // light wheel rolling resistance in force marks
  let netMarks = pushMarks - minMarks;
  if (Math.abs(velocityM) < 0.015) {
    if (Math.abs(netMarks) <= rollingResistance) {
      netMarks = 0;
    } else {
      netMarks -= Math.sign(netMarks) * rollingResistance;
    }
  } else {
    netMarks -= Math.sign(velocityM) * rollingResistance;
  }
  // Effective mass scaling (1 mark = 0.55 m/s^2 acceleration)
  const accel = netMarks * 0.55 - 0.65 * velocityM;
  let nextVel = velocityM + accel * dt;
  let nextPos = positionM + nextVel * dt;
  if (nextPos <= 0) {
    nextPos = 0;
    nextVel = Math.max(0, nextVel);
  } else if (nextPos >= spec.lengthM) {
    nextPos = spec.lengthM;
    nextVel = Math.min(0, nextVel);
  }
  return {
    positionM: nextPos,
    velocityM: nextVel,
    delivered: nextPos >= spec.lengthM - 0.02,
    minMarks,
  };
}
