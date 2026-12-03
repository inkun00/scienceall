import { materialTest } from './materials-earth-sound.js';

export const MATERIAL_CLAMP = {x:158,y:100};
export const MATERIAL_SCALE = {x:316,y:117};

export const insideMaterialArea = (point, at, halfWidth, halfHeight) =>
  Math.abs(point.x-at.x)<=halfWidth && Math.abs(point.y-at.y)<=halfHeight;

export function materialFixture(strip) {
  if (insideMaterialArea(strip,MATERIAL_CLAMP,12,10)) return 'clamp';
  if (insideMaterialArea(strip,MATERIAL_SCALE,24,12)) return 'scale';
  return null;
}

export function magnetCloseToStrip(strip, magnet) {
  return insideMaterialArea(magnet,strip,47,18);
}

// Detect the descending hammer tip entering the top face even between two
// relatively far-apart input events; a side swipe cannot register a strike.
export function materialStrike(strip, before, after) {
  if (materialFixture(strip)!=='clamp') return false;
  const surface=strip.y-8;
  const ay=before.y+8, by=after.y+8;
  if (ay>=surface || by<surface) return false;
  const x=before.x+(after.x-before.x)*(surface-ay)/(by-ay)-6;
  return x>=strip.x-33 && x<=strip.x+35;
}

export function labelMaterialSample(sample, selected, evidence) {
  if (evidence?.magnet==null || evidence.mass==null) return 'need-evidence';
  return selected===sample?'correct':'incorrect';
}

export function specimenEvidence(sample) {
  const {magnetic,massG,frequency}=materialTest(sample,0);
  return {magnet:magnetic?'붙음':'붙지 않음',mass:massG,frequency};
}
