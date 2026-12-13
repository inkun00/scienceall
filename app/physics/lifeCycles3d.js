import { DAY, clamp, butterfly, nursery, seedling, seasons } from './biology-motion.js';

export const BUTTERFLY_STAGES = [
  { id: 'egg', label: '알', summary: '양배추 잎 위의 작고 노란 알' },
  { id: 'larva', label: '애벌레', summary: '잎을 갉아 먹으며 몸이 자라는 애벌레' },
  { id: 'pupa', label: '번데기', summary: '줄기에 붙어 움직이지 않고 변하는 번데기' },
  { id: 'adult', label: '어른벌레', summary: '날개를 펴고 날아다니는 배추흰나비' },
];

export function butterflyTotalDays(tempC = 20) {
  const rate = Math.max(1, tempC - 10);
  return 280 / rate;
}

export function evaluateButterflyTerrarium(days = 0, tempC = 20) {
  const safeTemp = clamp(tempC, 15, 25);
  const totalDays = butterflyTotalDays(safeTemp);
  const clampedDays = clamp(days, 0, totalDays);
  const res = butterfly(clampedDays * DAY, safeTemp);
  const thresholds = [0, 40, 180, 280];
  const stageIdx = res.index;
  const stageStartDD = thresholds[stageIdx];
  const stageEndDD = thresholds[Math.min(3, stageIdx + 1)];
  const stageProgress = stageIdx === 3
    ? 1
    : clamp((res.dd - stageStartDD) / Math.max(1, stageEndDD - stageStartDD), 0, 1);
  return {
    days: clampedDays,
    totalDays,
    tempC: safeTemp,
    stageIndex: stageIdx,
    stage: BUTTERFLY_STAGES[stageIdx],
    stageProgress,
    dates: res.dates,
    completed: clampedDays >= totalDays - 1e-4,
  };
}

// Degree-days accumulate piecewise. Interpolate a transition within a single time step.
export function advanceTerrarium({ days = 0, degreeDays = 0, dates = [0] }, elapsed, tempC) {
  const rate = clamp(tempC, 15, 25) - 10;
  const next = Math.min(280, degreeDays + Math.max(0, elapsed) * rate);
  const transitionDays = [...dates];
  for (const threshold of [40, 180, 280]) {
    if (degreeDays < threshold && next >= threshold) {
      transitionDays.push(days + (threshold - degreeDays) / rate);
    }
  }
  return {
    ...evaluateButterflyTerrarium(next / rate, tempC),
    degreeDays: next,
    dates: transitionDays,
    days: days + (next - degreeDays) / rate,
    totalDays: days + (280 - degreeDays) / rate,
  };
}

export function findBed({x, z}, centers, radius, centerZ) {
  return centers.findIndex(cx => Math.hypot(x - cx, z - centerZ) <= radius);
}

export function fallHeight(startY, elapsed) {
  return startY - 9.81 * elapsed ** 2 / 2;
}

export function canClassify(index, days, choice) {
  const meta = NURSERY_ANIMALS[index];
  return days >= meta.endDays && choice === meta.birthType;
}

export function seasonRecordsReady(days, sensors) {
  return days >= 730 && ['bean', 'tree'].every(name => sensors.includes(name));
}

export const NURSERY_ANIMALS = [
  { id: 'chick', name: '병아리', birthType: 'egg', birthLabel: '알에서 깨어나요', endDays: 42 },
  { id: 'puppy', name: '강아지', birthType: 'live', birthLabel: '어미 몸에서 새끼로 태어나요', endDays: 84 },
  { id: 'frog', name: '개구리', birthType: 'egg', birthLabel: '알에서 깨어나요', endDays: 84 },
];

export function evaluateNurseryAnimal(animalIndex = 0, days = 0) {
  const idx = clamp(Math.floor(animalIndex), 0, NURSERY_ANIMALS.length - 1);
  const meta = NURSERY_ANIMALS[idx];
  const clampedDays = clamp(days, 0, meta.endDays);
  const res = nursery(idx, clampedDays * DAY);
  return {
    animalIndex: idx,
    id: meta.id,
    animalName: meta.name,
    birthType: meta.birthType,
    days: clampedDays,
    endDays: meta.endDays,
    stage: res.stage,
    stageName: res.name,
    stageStartDay: res.day,
    history: res.history,
    completed: clampedDays >= meta.endDays - 1e-4,
  };
}

export function evaluateSeedDishes({ leftWet = false, rightWet = false, leftDose = leftWet ? 2 : 0, rightDose = rightWet ? 2 : 0, tempC = 22, days = 0, exposure } = {}) {
  const clampedDays = clamp(days, 0, 7);
  const warmEnough = tempC >= 16;

  function dishGrowth(dose, i) {
    const effectiveDays=exposure?.warmWet[i] ?? (warmEnough ? clampedDays * clamp(dose/2,0,1) : 0);
    if (effectiveDays < 1.2) {
      return { sproutedCount: 0, growth: 0, perSeed: [0, 0, 0, 0, 0] };
    }
    const thresholds = [1.5, 2.3, 3.1, 4.0, 4.9];
    const perSeed = thresholds.map((start) => clamp((effectiveDays - start) / 2.0, 0, 1));
    const sproutedCount = perSeed.filter((g) => g >= 0.35).length;
    const growth = perSeed.reduce((a, b) => a + b, 0) / perSeed.length;
    return { sproutedCount, growth, perSeed };
  }

  leftWet = leftDose >= 2;
  rightWet = rightDose >= 2;
  const left = dishGrowth(leftDose,0);
  const right = dishGrowth(rightDose,1);
  const isFairWaterTest = leftWet !== rightWet && Math.min(leftDose, rightDose) === 0 && warmEnough;

  return {
    days: clampedDays,
    tempC,
    warmEnough,
    leftWet,
    rightWet,
    left,
    right,
    isFairWaterTest,
    completed: isFairWaterTest && clampedDays >= 7,
  };
}

export function evaluateGrowthChamber({ leftWatered = false, rightWatered = false, leftDose = leftWatered ? 2 : 0, rightDose = rightWatered ? 2 : 0, rightShaded = false, days = 0, exposure } = {}) {
  const clampedDays = clamp(days, 0, 7);
  // First-week bean model. Stored reserves let etiolated shoots elongate
  // while the blades expand little and remain pale. All rates are illustrative.
  const plants=[leftDose,rightDose].map((dose,i)=>{
    const wet=exposure?.wet[i] ?? clampedDays * clamp(dose/2,0,1);
    const dark=exposure?.dark[i] ?? (i && rightShaded ? wet:0);
    const light=wet-dark;
    const dry=Math.max(0,clampedDays-wet);
    const height=seedling(wet*DAY,450) + (10/7-1.05)*dark + .25*(1-Math.exp(-dry));
    return {
      height, leafArea:1.6+1.14*light+.042*dark, thickness:1.5+.19*light+.026*dark,
      pale:clamp((dark+.64*dry)/7,0,1), wilt:dry/7,
    };
  });
  const [leftCm,rightCm]=plants.map(p=>p.height);
  leftWatered = leftDose >= 2;
  rightWatered = rightDose >= 2;
  const isFairLightTest = leftWatered && rightWatered && leftDose === rightDose && rightShaded;
  return {
    days: clampedDays,
    tempC: 22,
    leftWatered,
    rightWatered,
    rightShaded,
    leftCm,
    rightCm,
    plants,
    diffCm: Math.abs(leftCm - rightCm),
    isFairLightTest,
    completed: isFairLightTest && clampedDays >= 7,
  };
}

// Store only boundaries at which a condition changed. Reading a new light,
// temperature or moisture level never overwrites past growth.
export function readLifeTrial(seeds,{days=0, doses=[0,0], tempC=22, rightShaded=false, placed=[true,true], spans=[]}={}) {
  const end=clamp(days,0,7);
  const exposure={warmWet:[0,0],wet:[0,0],dark:[0,0]};
  let from=0;
  const config={doses,tempC,rightShaded,placed};
  const comparable = placed.every(Boolean) && spans.every(s=>
    !s.moved && s.placed.every(Boolean) && s.doses.every((v,i)=>v===doses[i]) && (seeds?s.tempC===tempC:s.rightShaded===rightShaded));
  for(const step of [...spans,{...config,until:end}]) {
    const to=clamp(step.until,from,end);
    for(let i=0;i<2;i++){
      const wet=(to-from)*clamp(step.doses[i]/2,0,1);
      exposure.wet[i]+=wet;
      if(step.tempC>=16) exposure.warmWet[i]+=wet;
      if(step.darkBeforeSwap?.[i] ?? (i===1 && step.placed[1] && step.rightShaded)) exposure.dark[i]+=wet;
    }
    from=to;
  }
  const result=(seeds?evaluateSeedDishes:evaluateGrowthChamber)({
    leftDose:doses[0],rightDose:doses[1],days:end,tempC,rightShaded:rightShaded && !!placed[1],exposure,
  });
  return {...result,comparable,completed:result.completed && comparable};
}

export const SEASON_NAMES = ['봄', '여름', '가을', '겨울'];

export function evaluateGreenhouseSeasons(days = 0) {
  const clampedDays = clamp(days, 0, 730);
  const res = seasons(clampedDays * DAY);
  const year = clampedDays >= 365 ? 2 : 1;
  const dayOfYear = clampedDays >= 730 ? 364 : clampedDays % 365;
  const seasonIndex = Math.min(3, Math.floor(dayOfYear / 91.25));
  const beanAlive = year === 1 && dayOfYear < 245;
  const beanFlowering = year === 1 && dayOfYear >= 105 && dayOfYear < 165;
  const treeFoliage = dayOfYear >= 18 && dayOfYear < 285
    ? clamp(Math.sin(Math.PI * (dayOfYear - 18) / 267) * 1.25, 0.25, 1.0)
    : 0;
  const treeBlossom = dayOfYear >= 0 && dayOfYear < 88;
  const snowAmount = dayOfYear >= 285 ? 1 : 0;

  return {
    days: clampedDays,
    year,
    dayOfYear,
    seasonIndex,
    seasonName: SEASON_NAMES[seasonIndex],
    calendar: res.calendar,
    temperatureC: res.temperature,
    daylightHours: res.daylight,
    beanCm: res.bean,
    treeCm: res.tree,
    beanAlive,
    beanFlowering,
    beanFruit: res.beanFruit,
    treeFoliage,
    treeBlossom,
    treeFruit: res.treeFruit,
    snowAmount,
    completed: clampedDays >= 730,
  };
}
