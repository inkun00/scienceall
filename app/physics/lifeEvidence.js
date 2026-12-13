import { BUTTERFLY_STAGES, NURSERY_ANIMALS, canClassify, readLifeTrial, evaluateGreenhouseSeasons } from './lifeCycles3d.js';

// Rebuild each badge from the actual observation, not from the UI's ready flag.
export function seasonalEvidence(previous,days,sensors) {
  const result={...previous};
  if (!['bean','tree'].every(id=>sensors.includes(id))) return result;
  const ev=evaluateGreenhouseSeasons(days);
  if(ev.year===1 && ev.beanFruit && ev.treeFruit) result.fruit=days;
  if(ev.completed) result.winter=days;
  return result;
}

function validPair(seeds,sample) {
  if(!sample || sample.days!==7 || !sample.placed?.[0] || !sample.placed?.[1]
    || !Array.isArray(sample.doses) || sample.doses.length!==2
    || !sample.doses.every(d=>Number.isInteger(d) && d>=0 && d<=2) || sample.tempC!==22) return false;
  const trial=readLifeTrial(seeds,{...sample,spans:[]});
  return trial.completed && (seeds
    ? trial.left.sproutedCount===sample.counts?.[0] && trial.right.sproutedCount===sample.counts?.[1]
    : trial.plants.every((p,i)=>+p.height.toFixed(1)===sample.heights?.[i]) && trial.rightShaded===true);
}

export function lifeGoals(id,v={}) {
  if (id==='butterfly') return BUTTERFLY_STAGES.map((s,i)=>[s.label,Array.isArray(v.observedStages) && v.observedStages.includes(i)]);
  if (id==='animals') return NURSERY_ANIMALS.map((a,i)=>[a.name,
    v.began?.[i]===true && canClassify(i,v.inspected?.[i] ?? -1,v.classified?.[a.id])]);
  if (id==='plant-cycles'){
    const {fruit,winter}=v.comparisons||{};
    const a=Number.isFinite(fruit) && evaluateGreenhouseSeasons(fruit);
    return [['첫해 열매',!!(a?.beanFruit && a?.treeFruit && a.year===1)],['둘째 겨울',winter===730]];
  }
  if (id==='seeds' || id==='growth') {
    const seeds=id==='seeds';
    const measured=validPair(seeds,v.comparison);
    const mounted=v.placed?.length===2 && v.placed.every(x=>x===true);
    const [a,b]=v.doses || [];
    const fair=mounted && (seeds ? a+b===2 && a!==b && v.tempC===22 : a===2 && b===2 && v.rightShaded);
    return [[seeds?'두 접시':'두 화분',measured||mounted],[seeds?'물 비교':'빛 비교',measured||!!fair],['7일 기록',measured]];
  }
  return [];
}
export function lifeReady(id,value) {
  const goals=lifeGoals(id,value || {});
  return goals.length>0 && goals.every(([,done])=>done);
}
