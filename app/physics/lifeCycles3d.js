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

export function evaluateSeedDishes({ leftWet = false, rightWet = false, tempC = 22, days = 0 } = {}) {
  const clampedDays = clamp(days, 0, 7);
  const warmEnough = tempC >= 16;

  function dishGrowth(wet) {
    if (!wet || !warmEnough || clampedDays < 1.2) {
      return { sproutedCount: 0, growth: 0, perSeed: [0, 0, 0, 0, 0] };
    }
    const thresholds = [1.5, 2.3, 3.1, 4.0, 4.9];
    const perSeed = thresholds.map((start) => clamp((clampedDays - start) / 2.0, 0, 1));
    const sproutedCount = perSeed.filter((g) => g >= 0.35).length;
    const growth = perSeed.reduce((a, b) => a + b, 0) / perSeed.length;
    return { sproutedCount, growth, perSeed };
  }

  const left = dishGrowth(leftWet);
  const right = dishGrowth(rightWet);
  const isFairWaterTest = leftWet !== rightWet && warmEnough;

  return {
    days: clampedDays,
    tempC,
    warmEnough,
    leftWet,
    rightWet,
    left,
    right,
    isFairWaterTest,
    completed: isFairWaterTest && clampedDays >= 6.95,
  };
}

export function evaluateGrowthChamber({ leftWatered = false, rightWatered = false, rightShaded = false, days = 0 } = {}) {
  const clampedDays = clamp(days, 0, 7);
  const leftLight = 450;
  const rightLight = rightShaded ? 0 : 450;

  // Unwatered seedlings barely grow above initial 3.0 cm and droop
  const leftCm = leftWatered
    ? seedling(clampedDays * DAY, leftLight)
    : 3.0 + 0.25 * (1 - Math.exp(-clampedDays));
  const rightCm = rightWatered
    ? seedling(clampedDays * DAY, rightLight)
    : 3.0 + 0.25 * (1 - Math.exp(-clampedDays));

  const isFairLightTest = leftWatered && rightWatered && rightShaded;
  return {
    days: clampedDays,
    tempC: 22,
    leftWatered,
    rightWatered,
    rightShaded,
    leftCm,
    rightCm,
    diffCm: Math.max(0, leftCm - rightCm),
    isFairLightTest,
    completed: isFairLightTest && clampedDays >= 6.95,
  };
}

export const SEASON_NAMES = ['봄', '여름', '가을', '겨울'];

export function evaluateGreenhouseSeasons(days = 0) {
  const clampedDays = clamp(days, 0, 730);
  const res = seasons(clampedDays * DAY);
  const year = clampedDays >= 365 ? 2 : 1;
  const dayOfYear = clampedDays >= 730 ? 364 : clampedDays % 365;
  const seasonIndex = Math.min(3, Math.floor(dayOfYear / 91.25));
  const beanAlive = year === 1 && dayOfYear < 255;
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
    completed: clampedDays >= 725,
  };
}
