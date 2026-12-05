import { capacity, soluteComparisonMinimum, soluteComparisonTolerance } from './g5Term1BUnit3d.js';

const close=(a,b)=>Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<1e-6;
const settled=(a,b)=>Number.isFinite(a) && a>=0 && Math.abs(a-b)<.045;
export const stirSample=({water,salt,sugar})=>({water,salt,sugar});
export const sameStirSample=(a,b)=>a && b && a.water===b.water && a.salt===b.salt && a.sugar===b.sugar;

export function validScaleReading(b,reading,index) {
  const sugar=index===0?0:b.sugar;
  if (!reading || b.water<=0 || reading.water!==b.water || reading.sugar!==sugar ||
      !close(reading.mass,b.water+sugar) || !Number.isFinite(reading.residue)) return false;
  if (index===0) return reading.residue===0;
  if (b.salt!==0 || sugar<10) return false;
  if (index===1) return reading.residue>=.05 && reading.residue<=sugar;
  return sameStirSample(b,b.stirSample) && b.stirred>.05 &&
    settled(reading.residue,0) && settled(b.sugar-b.dissolved?.sugar,0);
}

export function soluteSampleStatus(beakers) {
  if (beakers.some(b=>b.salt>0 && b.sugar>0)) return 'mixed';
  const salt=beakers.find(b=>b.salt>0 && b.sugar===0);
  const sugar=beakers.find(b=>b.sugar>0 && b.salt===0);
  if (!salt || !sugar || Math.min(salt.salt,sugar.sugar)+1e-6<soluteComparisonMinimum) return 'dose';
  if (!close(salt.water,100) || !close(sugar.water,salt.water)) return 'water';
  if (Math.abs(salt.salt-sugar.sugar)>soluteComparisonTolerance+1e-6) return 'unequal';
  return 'ready';
}

export function validSoluteReading(b,k,reading,temp) {
  const expected=Math.max(0,b[k]-capacity(k,b.water,temp));
  return sameStirSample(b,reading) && sameStirSample(b,b.stirSample) && b.mixed?.[k]>.1 &&
    settled(b[k]-b.dissolved?.[k],expected) && settled(reading.residue,expected);
}

export function validStirEvidence(saved) {
  const {quest,beakers,observations,particles,temp}=saved;
  if (!beakers?.[0] || !observations || particles?.length) return false;
  if (quest==='dissolve') return [0,1,2].every(i=>validScaleReading(beakers[0],observations[i],i));
  return quest==='solute-type' && beakers.length===2 && !!beakers[1] &&
    soluteSampleStatus(beakers)==='ready' && ['salt','sugar'].every((k,i)=>
      validSoluteReading(beakers.find(b=>b[k]>0),k,observations[i],temp));
}
