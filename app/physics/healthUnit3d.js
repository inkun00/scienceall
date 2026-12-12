export const lessons = {
  infection: {
    title: '안내 카드의 첫 줄', mount: 'mountHealthInfection3D',
    guide: '독감과 꽃가루 알레르기 모형을 알맞은 상자에 넣어 보세요.',
    next: '분류한 뒤 초록 접종 카드를 노란 방패로 옮겨 보세요. 카드를 다시 꺼내 두 모습을 비교하세요.',
    sites: { Infectious: '감염병', Other: '비감염병' },
    items: { Allergy: ['꽃가루 알레르기', 'Other'], Flu: ['독감', 'Infectious'] },
  },
  'community-impact': {
    title: '함께 돌보는 행사', mount: 'mountHealthCommunity3D',
    guide: '축제에 온 사람들이 도움을 받을 수 있게 표지판을 세워요.',
    next: '몸이 불편한 친구는 쉼터로 안내하고, 모두가 손 소독제와 마스크를 쓸 수 있게 도와주세요.',
    sites: { Rest: '보건 쉼터', Pump: '손 소독대', Booth: '마스크 나눔대' },
    items: { Share: ['마스크 나눠요', 'Booth'], Help: ['편히 쉬어요', 'Rest'], Clean: ['함께 손 닦아요', 'Pump'] },
  },
  routes: {
    title: '예방 표지판 세우기', mount: 'mountHealthRoutes3D',
    guide: '도구를 들어 감염병이 퍼지는 길에 놓아 보세요.',
    next: '기침할 때 튀는 침방울, 함께 만지는 손잡이, 음식과 물, 모기를 차례로 살펴보세요.',
    sites: { Breath: '기침 침방울', Touch: '공용 손잡이', Food: '음식과 물', Insect: '모기' },
    items: { Net: ['모기장', 'Insect'], Mask: ['마스크', 'Breath'], SafeWater: ['끓인 물', 'Food'], Soap: ['비누', 'Touch'] },
  },
  habits: {
    title: '예방 습관 실천표', mount: 'mountHealthHabits3D',
    guide: '수도꼭지의 파란 손잡이를 눌러 손을 적시고 비누로 30초간 문지르세요. 다시 물을 틀어 헹구세요.',
    next: '기침할 때 쓸 옷소매와 나만 쓸 수건도 알맞은 자리에 놓아 보세요.',
    sites: { Sink: '손 씻기', Cough: '기침 예절', Shelf: '내 위생용품' },
    items: { Towel: ['내 수건', 'Shelf'], Soap: ['비누', 'Sink'], Sleeve: ['옷소매', 'Cough'] },
  },
};

const bounded = (value, max) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;

// Illustrative classroom scales, independent of real disease statistics.
export function immunity(vaccinated) {
  const defense = vaccinated ? 75 : 25;
  return { defense, spread: (100 - defense) * 0.8 };
}

export function community(placed) {
  const has = id => Number(placed.includes(id));
  return { care: 2 * has('Help') + has('Clean') + has('Share'),
    spread: 6 - 2 * has('Clean') - 2 * has('Share') - has('Help') };
}

export function residue(seconds, strokes) {
  return Math.exp(-0.075 * bounded(seconds, 30) - 0.055 * bounded(strokes, 40));
}

export function initialRecord(quest, saved = {}) {
  const { items } = lessons[quest];
  const placed = Object.keys(items).filter(id => Array.isArray(saved?.placed) && saved.placed.includes(id)
    && !(quest === 'habits' && id === 'Soap'));
  const seconds = quest === 'habits' ? bounded(saved?.seconds, 30) : 0;
  const strokes = quest === 'habits' ? Math.floor(bounded(saved?.strokes, 1000)) : 0;
  const scrubbed = seconds >= 30 && strokes >= 2;
  // Old completed records predate the faucet. A new experiment always starts dry.
  const legacyFinished = saved?.manualWash === undefined && saved?.rinsed === undefined &&
    saved?.placed?.includes?.('Soap') === true && scrubbed;
  const manualWash = quest === 'habits';
  const wetHands = manualWash && (saved?.wetHands === true || seconds > 0);
  const rinsed = scrubbed && (legacyFinished || saved?.rinsed === true);
  if (rinsed) placed.push('Soap');
  const vaccinated = quest === 'infection' && saved?.vaccinated === true;
  const locations = {};
  for (const id of placed) {
    const spot = saved?.locations?.[id];
    if (spot && fitsStation(spot.x,spot.z) && Number.isFinite(spot.angle))
      locations[id] = { x:spot.x, z:spot.z, angle:spot.angle };
  }
  return { placed, seconds, strokes, vaccinated, manualWash, wetHands, rinsed, locations,
    ready: placed.length === Object.keys(items).length && (quest !== 'infection' || vaccinated) };
}

export function fitsStation(x,z) {
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x)<=.19 && Math.abs(z)<=.115;
}

export function pickUp(quest, state, id) {
  return initialRecord(quest,{...state,placed:state.placed.filter(key=>key!==id),
    vaccinated:state.vaccinated && id!=='VaccinePass'});
}

export function turnWater(state) {
  return initialRecord('habits',{...state, manualWash:true, wetHands:true, rinsed:state.seconds>=30 && state.strokes>=2});
}

export function placeTool(quest, state, id, site) {
  if (!site || lessons[quest].items[id]?.[1] !== site) return state;
  return initialRecord(quest, { ...state, placed: [...state.placed, id] });
}

export function rub(state, seconds, strokes) {
  if (!state.wetHands || state.rinsed) return state;
  return initialRecord('habits', { ...state, seconds: state.seconds + bounded(seconds, 30),
    strokes: state.strokes + bounded(strokes, 1000) });
}

export function readings(quest, state) {
  if (quest === 'infection') {
    const { defense } = immunity(state.vaccinated);
    return [`모형 방어력 25 → ${defense}점`, `접종 카드 ${Number(state.vaccinated)} / 1`];
  }
  if (quest === 'community-impact') {
    const { care, spread } = community(state.placed);
    return [`배려 점수 ${care} / 4`, `모형 위험 눈금 6 → ${spread}`];
  }
  if (quest === 'routes') return [`막은 길 ${state.placed.length} / 4`];
  return [`문지른 시간 ${Math.floor(state.seconds)} / 30초`,
    `남은 형광 표시 ${Math.round(100 * residue(state.seconds, state.strokes))}%`];
}
