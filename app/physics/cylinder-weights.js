import { benchHeight, benchWidth } from './workbench.js';
import { cylinderStrokePerMl } from './gas-cylinder.js';

// All drawing and collision coordinates use the 400 × 200 workbench.
export const rig = {
  pistonX: 142, pistonHalfWidth: 24, boreLeft: 112, boreRight: 172,
  bottom: 169, boreTop: 83, scale: .84, stem: 48, floor: 180, tray: 164, trayLeft: 222,
  discWidth: 40, discHeight: 8, ids: [0, 1, 2],
};
const half = rig.discHeight / 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const unitsPerMetre = rig.scale / cylinderStrokePerMl;
const gravity = 9.81 * unitsPerMetre;
export const bearingHeight = (volume) => rig.bottom - rig.scale * volume - rig.stem;

export function mountedGasWeights(count, savedIds) {
  const stored = Array.isArray(savedIds) ? savedIds.filter((id) => rig.ids.includes(id)) : [];
  return [...new Set([...stored, ...rig.ids])].slice(0, count);
}

export function moveGasWeight(count, savedIds, delta, id) {
  const loads = mountedGasWeights(count, savedIds);
  const selected = id ?? (delta > 0 ? rig.ids.find((candidate) => !loads.includes(candidate)) : loads.at(-1));
  if (!rig.ids.includes(selected)) return loads;
  if (delta < 0) return loads.filter((candidate) => candidate !== selected);
  return loads.includes(selected) ? loads : [...loads, selected];
}

export function clearChangedWeight(count, savedIds, next, savedPositions) {
  const previous = mountedGasWeights(count, savedIds);
  const positions = { ...savedPositions };
  for (const id of rig.ids) {
    if (previous.includes(id) !== next.includes(id)) delete positions[id];
  }
  return positions;
}

export function createWeightWorld(volume, loads, positions = {}) {
  const discs = rig.ids.map((id) => ({ id, x: 252 + id * 51, y: 0, support: null, speed: 0, held: false }));
  loads.forEach((id, n) => {
    const disc = discs[id];
    const x = positions[id]?.x;
    disc.x = Number.isFinite(x) ? x : rig.pistonX;
    let surface = surfaceBelow(discs, disc, volume);
    if (surface.id !== 'piston' && typeof surface.id !== 'number') {
      disc.x = n ? discs[loads[n - 1]].x : rig.pistonX;
      surface = surfaceBelow(discs, disc, volume);
    }
    disc.y = surface.y - half;
    disc.support = surface.id;
  });
  // Rebuild loose stacks from the bottom up. Legacy saves may contain arbitrary
  // release heights, so settle their discs on the first real supporting surface.
  const loose = discs.filter((disc) => !loads.includes(disc.id));
  loose.sort((a, b) => (positions[b.id]?.y ?? 0) - (positions[a.id]?.y ?? 0));
  for (const disc of loose) {
    const savedX = positions[disc.id]?.x;
    if (Number.isFinite(savedX)) disc.x = clamp(savedX, rig.discWidth / 2, benchWidth - rig.discWidth / 2);
    let surface = surfaceBelow(discs, disc, volume);
    // Old saves can contain a release point above the piston before contact.
    // A loose saved disc cannot add an unreported load when we restore it.
    if (surface.id === 'piston' || (typeof surface.id === 'number' && onPiston(discs, discs[surface.id]))) {
      disc.x = 252 + disc.id * 51;
      surface = surfaceBelow(discs, disc, volume);
    }
    disc.y = surface.y - half;
    disc.support = surface.id;
  }
  return discs;
}

export function onPiston(discs, disc) {
  let support = disc.support;
  while (typeof support === 'number') support = discs[support].support;
  return support === 'piston';
}

// Supported discs follow the same geometry as the drawn bearing, including
// while the cylinder moves. Resolve from the bottom so a whole stack follows.
export function followSupports(discs, volume) {
  function height(disc) {
    if (typeof disc.support === 'number') return height(discs[disc.support]) - rig.discHeight;
    switch (disc.support) {
      case 'piston': return bearingHeight(volume) - half;
      case 'rim': return rig.boreTop - half;
      case 'tray': return rig.tray - half;
      case 'floor': return rig.floor - half;
      default: return disc.y;
    }
  }
  for (const disc of discs) disc.y = height(disc);
}

function surfaceBelow(discs, disc, volume) {
  const surface = { id: 'floor', y: rig.floor };
  if (disc.x >= rig.trayLeft && disc.x <= 388) Object.assign(surface, { id: 'tray', y: rig.tray });
  if (Math.abs(disc.x - rig.pistonX) < 30 + rig.discWidth / 2) Object.assign(surface, { id: 'rim', y: rig.boreTop });
  if (Math.abs(disc.x - rig.pistonX) <= rig.pistonHalfWidth) {
    Object.assign(surface, { id: 'piston', y: bearingHeight(volume) });
  }
  for (const other of discs) {
    if (other === disc || other.held || other.support === null) continue;
    if (Math.abs(disc.x - other.x) > rig.discWidth / 2) continue;
    const top = other.y - half;
    if (top < surface.y) Object.assign(surface, { id: other.id, y: top });
  }
  return surface;
}

export function moveHeldDisc(discs, disc, x, y, volume) {
  const previousX = disc.x;
  const minX = rig.discWidth / 2;
  disc.x = clamp(x, minX, benchWidth - minX);
  // A hand moving sideways below the lip meets the outer wall. Sweeping the
  // segment also catches a quick pointer move from one side to the other.
  if (y + half > rig.boreTop && disc.y + half > rig.boreTop) {
    const left = rig.boreLeft - minX;
    const right = rig.boreRight + minX;
    if (previousX >= right && disc.x < right) disc.x = right;
    if (previousX <= left && disc.x > left) disc.x = left;
  }
  const bearing = bearingHeight(volume);
  if (y + half > bearing && disc.y + half > bearing) {
    const left = rig.pistonX - rig.pistonHalfWidth - minX;
    const right = rig.pistonX + rig.pistonHalfWidth + minX;
    if (previousX >= right && disc.x < right) disc.x = right;
    if (previousX <= left && disc.x > left) disc.x = left;
  }
  const support = surfaceBelow(discs, disc, volume);
  disc.y = clamp(y, half, Math.min(benchHeight - half, support.y - half));
  return disc.y + half === support.y ? support.id : null;
}

export function advanceWeights(discs, volume, seconds) {
  followSupports(discs, volume);
  const landed = [];
  // Process lower discs first if two pupils' quick releases meet the same stack.
  const free = discs.filter((disc) => !disc.held && disc.support === null).sort((a, b) => b.y - a.y);
  for (const disc of free) {
    const nextY = disc.y + disc.speed * seconds + .5 * gravity * seconds * seconds;
    disc.speed += gravity * seconds;
    const support = surfaceBelow(discs, disc, volume);
    if (nextY + half < support.y) disc.y = nextY;
    else {
      const fallDistance = Math.max(0, support.y - half - disc.y);
      const initialSpeed = disc.speed - gravity * seconds;
      const speedMps = Math.sqrt(initialSpeed ** 2 + 2 * gravity * fallDistance) / unitsPerMetre;
      disc.y = support.y - half;
      disc.support = support.id;
      disc.speed = 0;
      landed.push({ disc, speedMps });
    }
  }
  return landed;
}
