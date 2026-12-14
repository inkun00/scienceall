import { capacity, immersion, brineDensity, concentration } from './g5Term1BUnit3d.js';
import { validStirEvidence } from './g5StirEvidence.js';
import { validBrineEvidence } from './g5BrineEvidence.js';

export const solutionsVersion=1;
export const solutionQuests=['dissolve','solute-type','temperature','concentration','compare'];
export const plateTransfer=.65, airLoss=.012;
// The water exchanges heat with the plate and the room (20 °C).
export const warmWater=(80*plateTransfer+20*airLoss)/(plateTransfer+airLoss);
const near=(a,b,tolerance)=>Number.isFinite(a) && Math.abs(a-b)<tolerance;

export function validTemperature(o,b,i) {
  if (!o || !b || b.salt!==0 || !(b.water>0 && b.sugar>0) ||
      o.water!==b.water || o.sugar!==b.sugar || !near(o.temp,i?warmWater:20,.03)) return false;
  const dissolvedAt=t=>Math.min(b.sugar,capacity('sugar',b.water,t));
  return near(o.dissolved,dissolvedAt(o.temp),.015) &&
    near(o.dissolved,dissolvedAt(i?warmWater:20),.015);
}

export function temperatureDifference([cool,warm]) {
  // Require a clear difference on the 0.1 g display.
  return cool && warm && cool.sugar-cool.dissolved>=1 && warm.dissolved-cool.dissolved>=1;
}

export function validFloat(o,b,i) {
  const pct=i?24:2;
  return o?.beaker===i && b?.sugar===0 && b.salt===b.dissolved?.salt &&
    near(concentration(b.water,b.salt),pct,.001) && near(o.depth,immersion(brineDensity(pct)),.0002);
}

// Check evidence even before the 3D scene mounts. Old text-only completions
// remain in the pupil's history but cannot unlock a new answer.
export function solutionReady(q,saved) {
  if (saved?.overflow>0 || saved?.overflowSalt>0 || saved?.overflowSugar>0 || saved?.quest!==q || saved.solutionsVersion!==solutionsVersion || !saved.ready ||
      saved.comparisonStatus!=='ready' || saved.particles?.length ||
      !Array.isArray(saved.observations) || !saved.beakers?.[0]) return false;
  const {observations,beakers}=saved;
  if (q==='temperature') return [0,1].every(i=>validTemperature(observations[i],beakers[0],i)) &&
    temperatureDifference(observations);
  if (q==='compare') return [0,1].every(i=>validFloat(observations[i],beakers[i],i));
  if (q==='concentration') return validBrineEvidence(saved);
  return validStirEvidence(saved);
}
