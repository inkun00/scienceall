/**
 * Grade 4 Term 2: 생물과 환경 (g4-2-ecosystems)
 * Living 3D Pond Ecosystem Simulation Engine & Evidence Validator.
 *
 * Model basis & educational scope:
 * - Abiotic-biotic coupling: sunlight (0..1) and water level (0..1) drive water temperature,
 *   dissolved oxygen (mg/L), producer photosynthesis, and amphibian activity index.
 * - Nutrient cycling: producers fix light into biomass, primary consumers graze producers,
 *   and decomposers mineralize fallen detritus into soil nutrients that feed back to producers.
 * - Food web dynamics: bounded relaxation model (Grass -> Grasshopper / Moth -> Frog -> Snake)
 *   with carrying capacity and prey-switching so reducing one prey species shows partial buffering.
 * - Habitat restoration: trampling, stormwater litter runoff, and unmanaged foot traffic degrade
 *   bank vegetation, water clarity, and dissolved oxygen; placing each measure at its matching
 *   site allows measurable multi-week ecological recovery.
 */

export const ECO_VERSION = 'g4-eco-living-1';

export const ecoLessons = {
  'pond-components': {
    title: '연못 생태계 구성 요소 관찰',
    guide: '물·돌·풀·개구리를 찾아 분류해요. 수위표의 손잡이를 내리거나 햇빛을 바꿔 생물의 반응을 비교해요.',
    items: [
      { id: 'Water', label: '연못의 물', expected: 'Abiotic', kindLabel: '비생물 요소' },
      { id: 'Stone', label: '물가 돌', expected: 'Abiotic', kindLabel: '비생물 요소' },
      { id: 'Grass', label: '물가 풀·갈대', expected: 'Biotic', kindLabel: '생물 요소' },
      { id: 'Frog', label: '참개구리', expected: 'Biotic', kindLabel: '생물 요소' },
    ],
  },
  'pond-roles': {
    title: '연못 생물의 역할 탐구',
    guide: '갈대와 달팽이, 균류가 양분을 얻는 방법을 찾아요. 물가의 마른 잎을 통나무로 옮겨 낙엽과 흙의 변화를 비교해요.',
    items: [
      { id: 'Reed', label: '갈대', expected: 'Producer', kindLabel: '생산자' },
      { id: 'Snail', label: '연못 달팽이', expected: 'Consumer', kindLabel: '소비자' },
      { id: 'Fungus', label: '버섯(균류)', expected: 'Decomposer', kindLabel: '분해자' },
    ],
  },
  'pond-food-web': {
    title: '연못 먹이그물과 개체 수 변화',
    guide: '먹이에서 먹는 동물로 화살표 4개를 이어요. 메뚜기 감소율을 바꿔 개구리와 나방의 변화를 살펴요.',
    links: [
      { id: 'Grass->Grasshopper', from: 'Grass', to: 'Grasshopper', label: '풀 → 메뚜기' },
      { id: 'Grasshopper->Frog', from: 'Grasshopper', to: 'Frog', label: '메뚜기 → 개구리' },
      { id: 'Moth->Frog', from: 'Moth', to: 'Frog', label: '나방 → 개구리' },
      { id: 'Frog->Snake', from: 'Frog', to: 'Snake', label: '개구리 → 뱀' },
    ],
  },
  'pond-protection': {
    title: '훼손된 연못 생태계 복원',
    guide: '짓밟힌 물가, 배수구, 산책길 입구를 찾아요. 시설을 옮기고 물 맑기와 개구리 활동을 비교해요.',
    measures: [
      { id: 'Deck', label: '목재 관찰 데크', zone: 'Bank', zoneLabel: '짓밟힌 물가' },
      { id: 'Bin', label: '분리수거함', zone: 'Drain', zoneLabel: '배수구 앞' },
      { id: 'Sign', label: '보전 안내판', zone: 'Gate', zoneLabel: '산책길 입구' },
    ],
  },
};

export const ecoQuests = Object.keys(ecoLessons);

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export function initialEcoState(quest) {
  const degraded = quest === 'pond-protection';
  return {
    quest,
    sunlight: 0.85,
    waterLevel: 0.85,
    detritus: quest === 'pond-roles' ? 0.0 : 0.25,
    soilNutrients: 0.45,
    // Ecological populations / indices (0..100 scale for clear elementary comparison)
    grass: degraded ? 32 : 82,
    reed: degraded ? 28 : 80,
    grasshopper: degraded ? 34 : 58,
    moth: degraded ? 36 : 52,
    snail: degraded ? 30 : 60,
    frog: degraded ? 18 : 42,
    snake: degraded ? 16 : 24,
    fungusActivity: 0.35,
    // Protection state
    placed: { Deck: false, Bin: false, Sign: false },
    trampling: degraded ? 0.88 : 0.0,
    litterRunoff: degraded ? 0.88 : 0.0,
    unmanagedAccess: degraded ? 0.85 : 0.0,
    // Interactive observation & experiment flags
    inspected: {},
    abioticTested: false,
    detritusAdded: false,
    decomposed: 0,
    leafStart: 0,
    nutrientsStart: 0.45,
    fungusPending: false,
    reduction: 80,
    decompositionObserved: false,
    perturbed: false,
    perturbationBaselineFrog: null,
    perturbationDays: 0,
    recoveryWeeks: 0,
    simDays: 0,
  };
}

// Air-saturated fresh water at one atmosphere, mg/L. Benson & Krause,
// EPA WQEM §2.7.7. This is an equilibrium reference, not the pond reading.
export function oxygenAtSaturation(celsius) {
  const K = 273.15 + clamp(celsius, 0, 40);
  return Math.exp(-139.34411 + 1.575701e5/K - 6.642308e7/K**2 + 1.2438e10/K**3 - 8.621949e11/K**4);
}

export function computeEnvironment(s) {
  const pollution = clamp(s.litterRunoff * 0.75 + s.trampling * 0.25);
  const temp = 12 + 16 * s.sunlight; // 12..28 °C
  const clarity = clamp((1 - pollution * 0.82) * (0.45 + 0.55 * s.waterLevel));
  const photoRate = clamp(s.sunlight * clarity * (0.55 + 0.45 * s.soilNutrients) * (0.35 + 0.65 * s.waterLevel));
  // Simplified daytime balance. Respiration and decomposition consume oxygen.
  // Use a dimensionless fraction to separate ambient pressure from biology.
  const saturation = oxygenAtSaturation(temp);
  const fraction = .34 + photoRate * (1 - pollution * .55) * (.4 + .6 * s.waterLevel)
    - .11 * pollution - .13 * s.detritus;
  const dissolvedO2 = saturation * clamp(fraction, .12, 1.15);
  const frogActivity = clamp((0.25 + 0.75 * s.waterLevel) * (0.3 + 0.7 * clarity) * (1 - s.trampling * 0.72));
  const health = Math.round(clamp((clarity * 0.35 + (dissolvedO2 / 9.2) * 0.25 + (s.reed / 90) * 0.20 + frogActivity * 0.20)) * 100);
  return {
    pollution,
    temp: Number(temp.toFixed(1)),
    saturation: Number(saturation.toFixed(1)),
    clarity: Math.round(clarity * 100),
    photoRate: Number(photoRate.toFixed(2)),
    dissolvedO2: Number(dissolvedO2.toFixed(1)),
    frogActivity: Math.round(frogActivity * 100),
    health,
  };
}

export function stepEcosystem(s, dt) {
  const stepDt = Math.min(0.1, Math.max(0, dt));
  if (stepDt <= 0) return s;
  const next = { ...s };
  next.simDays += stepDt * (s.quest==='pond-protection'?7:s.quest==='pond-food-web'?2.4:0.6);

  // Restoration decay of human disturbance when measures are placed
  const targetTramp = s.quest === 'pond-protection'
    ? (s.placed.Deck ? (s.placed.Sign ? 0.04 : 0.22) : 0.88)
    : 0.0;
  const targetLitter = s.quest === 'pond-protection'
    ? (s.placed.Bin ? 0.04 : 0.88)
    : 0.0;
  const targetAccess = s.quest === 'pond-protection'
    ? (s.placed.Sign ? 0.05 : 0.85)
    : 0.0;

  next.trampling += (targetTramp - next.trampling) * Math.min(1, stepDt * 1.4);
  next.litterRunoff += (targetLitter - next.litterRunoff) * Math.min(1, stepDt * 1.4);
  next.unmanagedAccess += (targetAccess - next.unmanagedAccess) * Math.min(1, stepDt * 1.4);

  if (s.quest === 'pond-protection' && s.placed.Deck && s.placed.Bin && s.placed.Sign) {
    next.recoveryWeeks = Math.min(8, next.recoveryWeeks + stepDt);
  }

  // Decomposer nutrient cycle
  // First order decay. The pool is normalized to a 100 g sample.
  const k = 0.18 + 0.35 * next.waterLevel;
  const broken = -next.detritus * Math.expm1(-k * stepDt);
  next.decomposed += broken;
  next.detritus = clamp(next.detritus - broken, 0, 1);
  next.soilNutrients = clamp(next.soilNutrients + broken * 0.85 - 0.015 * stepDt, 0.2, 1.0);
  next.fungusActivity = clamp(.22 + k * next.detritus * 1.5, .2, 1);
  if (next.detritusAdded && next.decomposed >= .16) {
    next.decompositionObserved = true;
  }

  const env = computeEnvironment(next);
  // Target carrying capacities coupled to environment
  const grassTarget = clamp(18 + 78 * env.photoRate * (1 - next.trampling * 0.55), 10, 96);
  const reedTarget = clamp(16 + 80 * env.photoRate * (1 - next.trampling * 0.65), 10, 96);

  // Trophic coupling with bounded targets, not fitted population forecasts.
  const grazePressure = (next.grasshopper * 0.16 + next.snail * 0.10);
  next.grass = clamp(next.grass + ((grassTarget - grazePressure * 0.35) - next.grass) * stepDt * 0.75, 8, 98);
  next.reed = clamp(next.reed + ((reedTarget - next.snail * 0.08) - next.reed) * stepDt * 0.75, 8, 98);

  // A reduction is an initial condition only. Every rate, including
  // regrowth from the available grass, is shared with the control.
  const hopperTarget = clamp(next.grass * .72 * (1-next.litterRunoff*.45),10,78);
  next.grasshopper = clamp(next.grasshopper + (hopperTarget - next.grasshopper) * stepDt * 0.85, 1, 85);

  // Prey-switching: when grasshoppers drop, frogs rely more on moths
  const preySwitch = .08 + .29 * clamp(1-next.grasshopper/65);
  const mothTarget = clamp(next.reed * 0.64 * (1 - preySwitch) * (1 - next.litterRunoff * 0.35), 10, 70);
  next.moth = clamp(next.moth + (mothTarget - next.moth) * stepDt * 0.85, 8, 75);

  const snailTarget = clamp(next.reed * 0.72 * (env.clarity / 100), 8, 76);
  next.snail = clamp(next.snail + (snailTarget - next.snail) * stepDt * 0.8, 6, 80);

  const frogFood = next.grasshopper * (.5 - preySwitch * .6) + next.moth * (.5 + preySwitch * .6);
  const frogTarget = clamp(frogFood * 0.82 * (env.frogActivity / 100), 6, 62);
  next.frog = clamp(next.frog + (frogTarget - next.frog) * stepDt * 0.9, 5, 68);

  const snakeTarget = clamp(next.frog * 0.56 * (1 - next.trampling * 0.4), 4, 38);
  next.snake = clamp(next.snake + (snakeTarget - next.snake) * stepDt * 0.7, 4, 42);

  if (next.perturbed) {
    next.perturbationDays = Math.min(12, next.perturbationDays + stepDt * 2.4);
  }
  return next;
}

export function addLeaves(state){
  const mass = Math.min(1,state.detritus + .58);
  return {...state,detritus:mass,leafStart:mass,nutrientsStart:state.soilNutrients,
    decomposed:0,detritusAdded:true,decompositionObserved:false};
}

// Organisms and facility models use different scales for visibility.
// Each jump uses local metres and constant gravity.
export function leap(elapsed, duration, start, end, metresPerUnit=.45){
  const u = clamp(elapsed/duration);
  return {u, y:start+(end-start)*u + .5*(9.81/metresPerUnit)*duration**2*u*(1-u)};
}
export function reduceHoppers(start, percent){
  const reduction=clamp(Math.round(percent),10,95);
  const preyAfter=start.grasshopper*(1-reduction/100);
  return {...start,perturbationBaselineFrog:start.frog,perturbationDays:0,
    perturbed:true,reduction,grasshopper:preyAfter};
}

export function ecoLabelsFor(quest) {
  if (quest === 'pond-components') {
    return {
      Water: '연못의 물',
      Stone: '물가 돌',
      Grass: '물가 풀·갈대',
      Frog: '참개구리',
      AbioticEffect: '환경 변화 관찰',
    };
  }
  if (quest === 'pond-roles') {
    return {
      Reed: '갈대 역할',
      Snail: '달팽이 역할',
      Fungus: '버섯 역할',
    };
  }
  if (quest === 'pond-food-web') {
    return {
      'Grass->Grasshopper': '풀 → 메뚜기',
      'Grasshopper->Frog': '메뚜기 → 개구리',
      'Moth->Frog': '나방 → 개구리',
      'Frog->Snake': '개구리 → 뱀',
      Perturb: '먹이 감소 변화 관찰',
    };
  }
  if (quest === 'pond-protection') {
    return {
      Deck: '짓밟힌 물가 복원',
      Bin: '배수구 앞 쓰레기 예방',
      Sign: '산책길 입구 안내',
      Recovery: '생태계 회복 확인',
    };
  }
  return {};
}

export function classifyComponent(state, itemId, chosenCategory) {
  const row = ecoLessons['pond-components'].items.find((it) => it.id === itemId);
  if (!row) return { ok: false, message: '연못 속 구성 요소를 먼저 선택하세요.' };
  if (!state.inspected[itemId]) {
    return { ok: false, message: `연못에서 ‘${row.label}’ 부분을 눌러 관찰한 뒤 분류해요.` };
  }
  if (row.expected !== chosenCategory) {
    const hint = row.expected === 'Biotic'
      ? `${row.label} · 스스로 자라고 활동하는 살아 있는 생물 요소예요.`
      : `${row.label} · 살아 있지 않지만 생물이 살아가는 데 영향을 주는 비생물 요소예요.`;
    return { ok: false, message: hint };
  }
  return { ok: true, value: row.kindLabel };
}

export function classifyRole(state, itemId, chosenRole) {
  const row = ecoLessons['pond-roles'].items.find((it) => it.id === itemId);
  if (!row) return { ok: false, message: '연못 생물을 먼저 선택하세요.' };
  if (!state.inspected[itemId]) {
    return { ok: false, message: `연못에서 ‘${row.label}’ 부분을 눌러 살아가는 모습을 관찰해요.` };
  }
  if (row.expected !== chosenRole) {
    const hint = row.expected === 'Producer'
      ? '갈대는 햇빛을 이용해 스스로 양분을 만드는 생산자예요.'
      : row.expected === 'Consumer'
        ? '달팽이는 물풀이나 돌에 자란 조류를 먹어 양분을 얻는 소비자예요.'
        : '버섯은 죽은 낙엽과 나무를 분해해 양분으로 되돌리는 분해자예요.';
    return { ok: false, message: hint };
  }
  if (itemId === 'Fungus' && !state.decompositionObserved) {
    return { ok: false, pending: true, message: '분해자로 예상했어요. 낙엽이 줄고 흙으로 양분이 돌아가면 이 예상과 대조해요.' };
  }
  return { ok: true, value: row.kindLabel };
}

export function validateFoodLink(fromId, toId) {
  const id = `${fromId}->${toId}`;
  const found = ecoLessons['pond-food-web'].links.find((l) => l.id === id);
  if (!found) {
    const reverse = ecoLessons['pond-food-web'].links.find((l) => l.from === toId && l.to === fromId);
    if (reverse) {
      return { ok: false, message: '화살표 방향이 반대예요. 먹이가 되는 생물에서 먹는 생물 쪽으로 연결하세요.' };
    }
    return { ok: false, message: '서로 직접 먹고 먹히는 관계가 아니에요. 연못에서 먹이 행동을 다시 살펴보세요.' };
  }
  return { ok: true, id: found.id, value: found.label };
}

export function validateProtectionPlacement(measureId, zoneId) {
  const row = ecoLessons['pond-protection'].measures.find((m) => m.id === measureId);
  if (!row) return { ok: false, message: '설치할 보전 시설을 선택하세요.' };
  if (row.zone !== zoneId) {
    return { ok: false, message: `${row.label} 설치 위치를 다시 확인해요. ${row.zoneLabel}에 두면 훼손 원인을 줄일 수 있어요.` };
  }
  return { ok: true, value: `${row.zoneLabel}에 설치` };
}

export function ecoRecord(quest, saved) {
  const labels = ecoLabelsFor(quest);
  const validVersion = saved?.ecoVersion === ECO_VERSION;
  const entries = validVersion
    ? Object.fromEntries(
        Object.keys(labels)
          .filter((id) => typeof saved?.entries?.[id] === 'string' && saved.entries[id].trim())
          .map((id) => [id, saved.entries[id]]),
      )
    : {};
  return {
    ecoVersion: ECO_VERSION,
    entries,
    ready: Object.keys(entries).length === Object.keys(labels).length,
  };
}
