import { brineDensity, capacity, concentration } from './g5Term1BUnit3d.js';

export const beadDensity=1090, beadHeight=.14;
import { graduatedHeight } from './g5SolutionVolume.js';
export const brineLevel=(water,percent=0)=>graduatedHeight('concentration',water*998.2/(1-percent/100)/brineDensity(percent));
const same=(a,b)=>Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<1e-6;
export const initialWater=water=>Number.isFinite(water) && Math.abs(water-100)<.001;
export const brineReading=o=>o.percent.toFixed(1)+' %';

// A stationary bead can still be pinned underwater. Check its center against
// the vessel floor for sinking beads and the displacement required to float.
export function beadAtRest(water,percent,height) {
  const rho=brineDensity(percent);
  const bottom=.02+beadHeight/2;
  const floating=brineLevel(water,percent)+beadHeight/2-beadHeight*beadDensity/rho;
  if (same(rho,beadDensity)) return height>=bottom-.002 && height<=floating+.002;
  return Math.abs(height-(rho<beadDensity?bottom:floating))<.002;
}

function validReading(o) {
  return o && [o.water,o.salt,o.dissolved,o.percent,o.height].every(Number.isFinite) &&
    o.water>=100 && o.water<=175 && o.salt>.1 && o.salt<=capacity('salt',o.water) &&
    same(o.salt,o.dissolved) && same(o.percent,concentration(o.water,o.dissolved)) &&
    beadAtRest(o.water,o.percent,o.height);
}

export function validBrineBaseline(before,b) {
  return Boolean(validReading(before) && initialWater(before.water) && b?.sugar===0 &&
    same(before.salt,b.salt) && same(before.dissolved,b.dissolved?.salt));
}

export function validDilution(before,after,b) {
  return Boolean(validBrineBaseline(before,b) && validReading(after) &&
    same(after.salt,b.salt) && same(after.water,b.water) && after.water>before.water+1 &&
    after.percent<before.percent && brineReading(after)!==brineReading(before));
}

export function validBrineEvidence(saved) {
  const [before,after]=Array.isArray(saved?.observations) ? saved.observations : [];
  return Boolean(saved?.overflow===0 && saved.overflowSalt===0 && !saved.particles?.length &&
    validDilution(before,after,saved.beakers?.[0]) && same(after.water-100,saved.injected) &&
    saved.entries?.[0]===brineReading(before) && saved.entries?.[1]===brineReading(after));
}
