import { LEAF_SPECIMENS, POND_PLANTS, evaluateDesertWater, evaluateFastenerPull, evaluateStemWindPair } from './plantUnit3d.js';

// At fixed temperature and coefficients the loss rate is affine in humidity.
// Integrate each interval instead of applying the latest setting to past days.
export function meanHumidity(days, history) {
  let humidity=history[0].humidity;
  if (days<=0) return humidity;
  let total=0, start=0;
  for(const segment of history) {
    if(segment.day>=days) break;
    total+=(segment.day-start)*humidity;
    start=segment.day;
    humidity=segment.humidity;
  }
  return (total+(days-start)*humidity)/days;
}

export function waterRecordValid(record) {
  if (!record || record.days!==7 || !Number.isFinite(record.humidity) ||
      record.humidity<15-1e-6 || record.humidity>85+1e-6) return false;
  const model=evaluateDesertWater(7, record.humidity);
  return record.cactusWaterG===model.cactusWaterG && record.broadWaterG===model.broadWaterG;
}

export function windRecordValid(s) {
  const {pine,dandelion}=s?.records??{};
  if (!s?.verifiedComparison || !pine || !dandelion) return false;
  // The sensor saves local speed to .01 m/s. Allow half a division on each reading.
  const low=Math.min(pine.speed,dandelion.speed), high=Math.max(pine.speed,dandelion.speed);
  if(low<.5 || high>6 || low+.005<(high-.005)*.95) return false;
  return [pine,dandelion].every(({speed,bendMm},i)=>{
    if(!Number.isFinite(speed)||!Number.isFinite(bendMm)||bendMm<0) return false;
    const key=i?'dandelionBendMm':'pineBendMm';
    return bendMm>=evaluateStemWindPair(speed-.005,1.5)[key]-.015 &&
      bendMm<=evaluateStemWindPair(speed+.005,5)[key]+.015;
  });
}

export function pondObservation(id, r) {
  const p=POND_PLANTS[id];
  return !!p && r?.id===id && r.zone===p.zone && Number.isFinite(r.heightCm) &&
    r.heightCm>0 && r.heightCm<100;
}

export function plantGoals(q,s={}) {
  if(q==='leaves') return Object.values(LEAF_SPECIMENS).map(({id,tray})=>
    [id,Array.isArray(s?.inspectedLeaves) && s.inspectedLeaves.includes(id) && s.leavesSorted?.[id]===tray]);
  if(q==='field') return [['소나무',windRecordValid(s)],['민들레',windRecordValid(s)]];
  if(q==='pond') return Object.values(POND_PLANTS).map(({id,label})=>[label,pondObservation(id,s?.records?.[id])]);
  if(q==='desert') {
    const measured=waterRecordValid(s?.desertRecord);
    return [['두 저울',measured || Number.isFinite(s?.desertStartedAt)],['7일 비교',measured]];
  }
  return [5,15].map(hooks=>{
    const r=s?.records?.[hooks];
    return [hooks+'개 패드',r?.hooks===hooks && r.limitMarks===evaluateFastenerPull(hooks,8).limitMarks];
  });
}

export const plantReady=(q,s)=>plantGoals(q,s).every(([,observed])=>observed);
