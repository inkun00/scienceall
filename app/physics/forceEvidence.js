import { CRATES, MAX_HAND_FORCE, staticFrictionLimit } from './cargoPush.js';
import { balanceTorque, RAMP_SPECS, targetSpringExtension } from './forceUnit3d.js';

// Projected position within a 35 cm radius dish. Existing objects move with
// the beam, so calculate clearance relative to their current x AND z. Never
// rescue an off-rim drop or move the objects already resting on the pan.
export function panDropOffset(x, side, radius, occupied) {
  const free = {x,z:0};
  if (Math.abs(x) > .225) return free;
  const max = .34 - radius - .029;
  const preferred = Math.abs(x) > .06 ? Math.sign(x) : side === 'left' ? -1 : 1;
  if (!occupied.length) return {x:preferred * Math.min(.176,max), z:0};
  let best = free, bestScore = -Infinity;
  for (let i=0; i<32; i++) {
    const a = i * Math.PI / 16;
    const dx = max*Math.cos(a), dz = max*Math.sin(a);
    const clearance = Math.min(...occupied.map(p=>Math.hypot(p.x-dx,p.z-dz)-p.r-radius));
    if (clearance < .006) continue;
    const score = Math.min(.070,clearance) - .12*Math.hypot(x-dx,dz);
    if (score > bestScore) { bestScore = score; best = {x:dx,z:dz}; }
  }
  return best;
}

export const notches = [2, 3, 4];
export const validNotch = n => notches.includes(n) ? n : 4;
export const validRamp = id => id === 'steep' || id === 'long';
export const goodLift = r => Number.isInteger(r?.degrees) && r.degrees >= 4 && r.degrees <= 110 &&
  Number.isFinite(r.pivotX) && r.pivotX > -.4 && r.pivotX <= .63;

export function cargoSample(s, id) {
  const min = staticFrictionLimit(CRATES[id].mass);
  const sample = s?.[id + 'Sample'];
  const estimate = s?.[id + 'StartForce'];
  return Number.isFinite(estimate) && Math.abs(estimate - min) < .001 &&
    Number.isFinite(sample) && sample > min && sample <= MAX_HAND_FORCE + .001;
}

export function springSample(s, i) {
  return Array.isArray(s?.selected) && s.selected.includes(i) &&
    s.springReadings?.[i] === targetSpringExtension([i === 0 ? 'cloth' : 'iron']);
}

export function rampSample(s, id) {
  const peak = s?.forceChecks?.[id];
  return validRamp(id) && s?.travel?.[id] === RAMP_SPECS[id].lengthM &&
    Number.isFinite(peak) && peak > 0 && peak <= 9.6;
}

// Keep evidence separate from the live apparatus. Only matched lengths isolate weight.
export function panDirections(s) {
  return [0, 1, -1].filter(sign => {
    const trial = s?.panTrials?.[sign];
    if (!trial || !notches.includes(trial.notch) || !trial.loads) return false;
    const { leftMass, rightMass, direction } = balanceTorque(trial.loads, trial.notch, trial.notch);
    return leftMass > 0 && rightMass > 0 && sign === direction;
  });
}

export function recordCargo(s, kind, part, sample) {
  const cargoTrials = {...s.cargoTrials, [part + ':' + kind]:sample};
  const otherKind = kind === 'empty' ? 'heavy' : 'empty';
  const otherBin = part === 'empty' ? 'heavy' : 'empty';
  const paired = cargoTrials[otherBin + ':' + otherKind];
  const next = {...s,cargoTrials};
  const add = (k,b,f) => {
    next[k+'Bin'] = b;
    next[k+'Sample'] = f;
    next[k+'StartForce'] = staticFrictionLimit(CRATES[k].mass);
  };
  if (Number.isFinite(paired) && paired > staticFrictionLimit(CRATES[otherKind].mass) && paired <= MAX_HAND_FORCE + .001) {
    add(otherKind,otherBin,paired);
    add(kind,part,sample);
  } else if (s[otherKind+'Bin'] !== part) add(kind,part,sample);
  return next;
}

export function differentBins(s) {
  const valid = id => id === 'empty' || id === 'heavy';
  return valid(s?.emptyBin) && valid(s?.heavyBin) && s.emptyBin !== s.heavyBin;
}

// Each board may be placed or removed only when the cart is clear of its path.
// Its horizontal projection ends at the dock edge at x=1.43. A wheelset and
// carriage extend .34 m forward/backwards from the tracked cart centre.
export function plankClear(cartX, proposed, installed) {
  const foot = id => 1.43 - Math.sqrt(RAMP_SPECS[id].lengthM ** 2 - 1);
  return [proposed,installed].every(id=>!validRamp(id) || cartX + .34 < foot(id) || cartX - .34 > 1.43);
}

export const forceReady = {
  move: s => s?.cargoForce?.doorMoved === true && s.cargoForce.drawerMoved === true &&
    differentBins(s.cargoForce) && cargoSample(s.cargoForce, 'empty') && cargoSample(s.cargoForce, 'heavy'),
  level: s => panDirections(s).length === 3,
  spring: s => springSample(s, 0) && springSample(s, 1),
  lever: s => goodLift(s?.leverReading),
  ramp: s => rampSample(s, 'steep') && rampSample(s, 'long'),
};

export function atDock(p) {
  return p.x > 1.66 && p.y > 1.16 && Math.abs(p.z) < .42;
}

export function completedRun(p, id, run) {
  return Boolean(validRamp(id) && run?.id === id && run.crossed &&
    run.peak > 0 && run.peak <= 9.6 && atDock(p));
}
