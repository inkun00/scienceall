export const PLAN_BUDGET = 5;

// Fictional village reports and planning costs. No change in temperature or emissions is simulated.
export const planReports = {
  hall: '회관의 빈방에 불이 켜져요.',
  homes: '집 안이 더워도 쉴 곳이 없어요.',
  road: '같은 길을 각자 차로 다녀요.',
  square: '광장에 그늘이 없어요.',
};

export const planCards = {
  Bus: {
    name: '버스 타기', zone: 'Energy', cost: 3, report: 'road',
    purpose: '버스를 함께 타면 차에서 태우는 휘발유가 줄어 온실기체를 덜 내보낼 수 있어요.',
  },
  Shade: {
    name: '그늘막 설치', zone: 'Heat', cost: 2, report: 'square',
    purpose: '광장에 그늘막을 세워 뜨거운 햇볕을 피하려 해요.',
  },
  Power: {
    name: '빈방 불 끄기', zone: 'Energy', cost: 1, report: 'hall',
    purpose: '이 마을은 석탄을 태워 전기를 만들어요. 빈방의 불을 끄면 전기를 아끼고 온실기체 배출을 줄일 수 있어요.',
  },
  Shelter: {
    name: '무더위 쉼터', zone: 'Heat', cost: 3, report: 'homes',
    purpose: '집 안이 더울 때 주민들이 시원한 회관에서 쉴 수 있게 하려 해요.',
  },
};

export const planLesson = {
  model: 'plan',
  title: '마을 기후 행동 회의',
  guide: '동전 5개로 두 칸에 하나씩 놓고 이유를 골라요.',
  zones: { Energy: '온실기체 배출 줄이기', Heat: '폭염 대비' },
  rows: Object.entries(planCards).map(([id, {name, cost, zone}]) =>
    [id, name+' · '+cost+'개', zone]),
};

const hasCard = id => typeof id === 'string' && Object.hasOwn(planCards, id);
const hasReport = key => typeof key === 'string' && Object.hasOwn(planReports, key);

export function planCost(entries) {
  return Object.keys(entries).reduce((sum, id) =>
    sum + (hasCard(id) && entries[id] === planCards[id].zone ? planCards[id].cost : Infinity), 0);
}

export function planAccepts(id, entries = {}) {
  return hasCard(id) && planCost({...entries, [id]: planCards[id].zone}) <= PLAN_BUDGET;
}

// Keep only report keys for cards still on the board. An incorrect choice stays editable.
export function planState(saved, entries) {
  const plan = {};
  for (const [id,, zone] of planLesson.rows) {
    const report = saved?.plan?.[id];
    if (entries[id] === zone && hasReport(report)) plan[id] = report;
  }
  return {plan};
}

export function planReady({entries = {}, plan}) {
  const zones = Object.values(entries);
  return zones.length === 2 && zones.includes('Energy') && zones.includes('Heat')
    && planCost(entries) <= PLAN_BUDGET
    && Object.keys(entries).every(id => plan?.[id] === planCards[id].report);
}

export function planObservation(state) {
  const zones = Object.values(state.entries);
  const budget = '사용 '+planCost(state.entries)+' / '+PLAN_BUDGET+'개 · ';
  if (planReady(state)) return budget+'두 가지 선택의 이유를 찾았어요.';
  if (zones.length === 2 && zones[0] === zones[1]) return budget+'하나를 빼고 다른 칸을 채워요.';
  if (zones.length < 2) return budget+'두 칸에 하나씩 골라요.';
  return budget+'카드에 맞는 주민의 말을 골라요.';
}

export function planAction(state, action) {
  const {type, id, evidence} = action ?? {};
  if (!hasCard(id)) return state;
  const entries = {...state.entries};
  const {plan} = planState(state, entries);
  if (type === 'add' && !entries[id] && planAccepts(id, entries)) {
    entries[id] = planCards[id].zone;
  } else if (type === 'remove' && entries[id]) {
    delete entries[id];
    delete plan[id];
  } else if (type === 'evidence' && entries[id] && hasReport(evidence)) {
    plan[id] = evidence;
  } else {
    return state;
  }
  return {...state, entries, plan, ready: planReady({entries, plan})};
}
