import { bowlContents, bowlCapacity, bowlDepth, bowlRimHeight, iceCubeMass, insideRadius } from './mixing-bowl.js';
import { readWaterMixture } from './water-ice-mixture.js';
import { waterDensity } from './water-density.js';
import { planarDistance } from './bench-depth.js';

// Geometry is in board units, with positive y downward. Hydraulic head is
// converted to cm using each vessel's measured capacity (1 g water ≈ 1 cm³).
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const g = 981; // cm/s²
export const cubeMass = iceCubeMass;
export const iceBinCapacity = 150;
export const catchHeight = 174;
const kettle = { bottom: -16, top: 11, r0: 22.2, r1: 17.6, capacity: 262, lip: [-29.5, 11], axis: .75, area: .62 };
const bowl = { bottom: -21, top: -21 + bowlDepth, r0: insideRadius, r1: insideRadius, capacity: bowlCapacity, lip: [-insideRadius, 22], axis: .65, area: 1.4 };
export function liquidShape(kind) { return kind === 'bowl' ? bowl : kettle; }

export function tiltedSurface(kind, angle, volumeMl) {
  if (!(volumeMl > 0)) return -Infinity;
  const shape = liquidShape(kind);
  const amount = Math.min(volumeMl, shape.capacity);
  const sin = Math.abs(Math.sin(angle)), cos = Math.cos(angle);
  if (sin < .00001) {
    const fill = cos > 0 ? amount / shape.capacity : 1 - amount / shape.capacity;
    const fraction = shape.r0 === shape.r1 ? fill :
      (Math.cbrt(shape.r0 ** 3 + fill * (shape.r1 ** 3 - shape.r0 ** 3)) - shape.r0) / (shape.r1 - shape.r0);
    return cos * (shape.bottom + (shape.top - shape.bottom) * fraction);
  }
  if (amount >= shape.capacity) return Math.max(shape.bottom * cos + sin * shape.r0, shape.top * cos + sin * shape.r1);
  let low = -65, high = 65;
  // Fraction of a circular cross-section below a horizontal free surface.
  for (let j = 0; j < 13; j++) {
    const h = (low + high) / 2;
    let wet = 0, all = 0;
    for (let i = 0; i < 12; i++) {
      const f = (i + .5) / 12;
      const r = shape.r0 + (shape.r1 - shape.r0) * f;
      const y = shape.bottom + (shape.top - shape.bottom) * f;
      const t = clamp((h - cos * y) / Math.max(.00001, sin * r), -1, 1);
      wet += r * r * (.5 + (Math.asin(t) + t * Math.sqrt(1 - t * t)) / Math.PI);
      all += r * r;
    }
    if (wet * shape.capacity < amount * all) low = h;
    else high = h;
  }
  return (low + high) / 2;
}

export function mixInputs(placed = {}) {
  return { waterMass: placed.water?.mass ?? 0, waterTemperature: placed.water?.temperature ?? 0, iceMass: placed.ice?.mass ?? 0 };
}

export function advanceMixPour(s, grip, bowlPosition, dt) {
  const { kind, point } = grip;
  if (!point || grip.released) return { visual: null };
  const input = mixInputs(s.placed);
  const mix = readWaterMixture(input, s.meltedMass);
  const drain = { id: 'drain', x: 328, z: 0, rim: 163, radius: 35, surface: 166 };
  const target = kind === 'bowl' || (point.y >= 82 || grip.armed === 'drain') && Math.abs(point.x - drain.x) < Math.abs(point.x - bowlPosition.x)
    ? drain : { id: 'bowl', x: bowlPosition.x, z: bowlPosition.z ?? 0, radius: insideRadius, rim: bowlPosition.y - 22,
      surface: bowlPosition.y + 21 - bowlDepth * bowlContents(mix).level };
  const looseIce = kind === 'ice' || kind === 'bowl' && mix.liquidMass < .001 && mix.remainingIce > 0;
  const source = kind === 'water' ? s.kettle.waterMass : kind === 'ice' ? s.iceStock : looseIce ? mix.remainingIce : mix.liquidMass;
  const volume = kind === 'bowl' ? bowlContents(mix).level * bowlCapacity : source / waterDensity(s.kettle.waterTemperature);
  const pose = pouringPose(kind, point, target, looseIce ? source : volume, grip.adjustment, looseIce);
  if (!pose) { grip.cube = 0; grip.armed = null; return { visual: null }; }
  if (grip.armed !== target.id) {
    grip.armed = null;
    const raised = (grip.maxY ?? point.startY ?? point.y) - point.y >= 8;
    const overRim = Math.abs(point.x - target.x) <= target.radius - 4 && point.y <= target.rim - 18;
    if (!grip.adjustment && !(raised && overRim)) return { visual: null };
    grip.armed = target.id;
  }
  const visual = { ...pose, kind, solid: looseIce, rate: 0, progress: 0 };
  if (!pose.rate) { grip.cube = 0; return { visual }; }
  const liquidVolume = mix.liquidMass / waterDensity(mix.temperature ?? 20);
  const space = Math.max(0, bowlCapacity - liquidVolume - mix.remainingIce / .917);
  const room = space * (looseIce ? .917 : waterDensity(s.kettle.waterTemperature));
  visual.rate = pose.rate;
  const density = looseIce ? 1 : waterDensity(kind === 'water' ? s.kettle.waterTemperature : mix.temperature);
  let moved = Math.min(pose.rate * density * dt, source);
  if (looseIce) {
    const portion = Math.min(cubeMass, source);
    grip.cube += moved;
    visual.progress = Math.min(1, grip.cube / portion);
    if (grip.cube < portion) return { visual };
    moved = portion;
    grip.cube -= portion;
  }
  if (!moved) return { visual };
  const patch = {};
  if (kind === 'water') patch.kettle = { ...s.kettle, waterMass: Math.max(0, s.kettle.waterMass - moved) };
  if (kind === 'ice') patch.iceStock = Math.max(0, s.iceStock - moved);
  if (kind === 'bowl') {
    const liquid = Math.max(0, mix.liquidMass - (looseIce ? 0 : moved));
    const ice = Math.max(0, mix.remainingIce - (looseIce ? moved : 0));
    patch.placed = {};
    if (liquid) patch.placed.water = { mass: liquid, temperature: mix.temperature };
    if (ice) patch.placed.ice = { mass: ice };
    patch.meltedMass = 0;
  }
  let accepted = pose.enters ? moved : 0;
  if (accepted && target.id === 'bowl') {
    if (looseIce) {
      const after = bowlContents({ ...mix, remainingIce: mix.remainingIce + moved, meltedMass: mix.remainingIce > 0 ? mix.meltedMass : 0 });
      if (moved > room || after.iceTop > bowlRimHeight) accepted = 0;
    } else accepted = Math.min(moved, room);
  }
  if (moved > accepted) {
    patch.spilledMass = (s.spilledMass ?? 0) + moved - accepted;
    visual.overflow = pose.enters;
  }
  if (accepted && target.id === 'drain') patch.drainedMass = (s.drainedMass ?? 0) + accepted;
  else if (accepted && kind === 'water') {
    const mass = input.waterMass + accepted;
    const temperature = (input.waterMass * input.waterTemperature + accepted * s.kettle.waterTemperature) / mass;
    patch.placed = { ...s.placed, water: { mass, temperature } };
  } else if (accepted && !mix.remainingIce && mix.meltedMass) {
    // Once a batch has fully melted it is liquid when the next cube arrives.
    patch.placed = { water: { mass: mix.liquidMass, temperature: mix.temperature }, ice: { mass: accepted } };
    patch.meltedMass = 0;
  } else if (accepted) {
    patch.placed = { ...s.placed, ice: { mass: input.iceMass + accepted } };
  }
  return { visual, patch };
}

export function streamPoint(stream, seconds) {
  return { x: stream.lip.x + stream.vx * seconds,
    y: stream.lip.y + stream.vy * seconds + .5 * stream.gravity * seconds * seconds,
    z: (stream.lip.z ?? 0) + (stream.vz ?? 0) * seconds };
}

export function pouringPose(kind, point, target, amount, adjustment = 0, solid = false) {
  if (!target || Math.abs(point.x - target.x) > target.radius + 39 || point.y < target.rim - 117 || point.y > target.rim + 1) return null;
  const degrees = clamp((target.rim - point.y - 10) * 1.95 + adjustment, 0, 108);
  const angle = degrees * Math.PI / 180;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const ice = kind === 'ice' || solid;
  const shape = kind === 'bowl' ? bowl : kettle;
  const [x, y] = kind === 'ice' ? [-22, 9] : shape.lip;
  const lipHeight = x * sin + y * cos;
  const lip = { x: point.x + x * cos - y * sin, y: point.y - lipHeight, z: point.z ?? 0 };
  const scale = Math.cbrt(Math.PI * (shape.top - shape.bottom) * (shape.r0 ** 2 + shape.r0 * shape.r1 + shape.r1 ** 2) / (3 * shape.capacity));
  const head = amount > 0 && !ice ? Math.max(0, tiltedSurface(kind, angle, amount) - lipHeight) / scale : 0;
  const speed = ice ? Math.sqrt(2 * g * Math.max(0, sin - .58) * 2.4) : Math.sqrt(2 * g * head);
  const direction = shape.axis + angle;
  const stream = { lip, vx: -Math.sin(direction) * speed * scale, vy: -Math.cos(direction) * speed * scale, gravity: g * scale };
  const flightTime = (toY) => (Math.sqrt(stream.vy ** 2 + 2 * stream.gravity * Math.max(0, toY - lip.y)) - stream.vy) / stream.gravity;
  const atRim = streamPoint(stream, flightTime(target.rim));
  const enters = lip.y < target.rim - 1 && planarDistance(atRim, target) < target.radius - (ice ? 3 : 1);
  const rate = amount > 0 ? (ice ? (degrees > 42 ? 8 + 18 * sin : 0) : .64 * shape.area * speed) : 0;
  // Clip the falling stream to the inside of the vessel or to its liquid surface.
  let duration = flightTime(enters ? Math.max(target.rim, target.surface) : catchHeight);
  if (enters && stream.vx < 0) {
    const dz = lip.z - (target.z ?? 0);
    const side = Math.sqrt(target.radius ** 2 - dz ** 2);
    duration = Math.min(duration, Math.max(0, (target.x - side - lip.x) / stream.vx));
  }
  return { kind, angle, target: enters ? target.id : 'spill', enters, rate, duration, ...stream };
}
