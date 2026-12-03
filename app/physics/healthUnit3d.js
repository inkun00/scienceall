export const lessons = {
  infection: {
    title: '안내 카드의 첫 줄', mount: 'mountHealthInfection3D',
    guide: '독감과 꽃가루 알레르기 모형을 알맞은 상자에 넣어 보세요.',
    next: '예방접종 버튼을 눌러 이 병원체를 막는 방패가 어떻게 달라지는지 보세요.',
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
    guide: '비누를 잡고 세면대의 손 위에서 30초 동안 앞뒤로 문질러 보세요.',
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
  if (quest === 'habits' && seconds >= 30 && strokes >= 2) placed.push('Soap');
  const vaccinated = quest === 'infection' && saved?.vaccinated === true;
  return { placed, seconds, strokes, vaccinated,
    ready: placed.length === Object.keys(items).length && (quest !== 'infection' || vaccinated) };
}

export function placeTool(quest, state, id, site) {
  if (!site || lessons[quest].items[id]?.[1] !== site) return state;
  return initialRecord(quest, { ...state, placed: [...state.placed, id] });
}

export function rub(state, seconds, strokes) {
  return initialRecord('habits', { ...state, seconds: state.seconds + bounded(seconds, 30),
    strokes: state.strokes + bounded(strokes, 1000) });
}

export function readings(quest, state) {
  if (quest === 'infection') {
    const { defense, spread } = immunity(state.vaccinated);
    return [`모형 방어력 25 → ${defense}점`, `모형에서 퍼질 가능성 60 → ${spread}%`];
  }
  if (quest === 'community-impact') {
    const { care, spread } = community(state.placed);
    return [`배려 점수 ${care} / 4`, `퍼질 위험 눈금 6 → ${spread}`];
  }
  if (quest === 'routes') return [`막은 길 ${state.placed.length} / 4`];
  return [`문지른 시간 ${Math.floor(state.seconds)} / 30초`,
    `모형에 남은 세균 ${Math.round(100 * residue(state.seconds, state.strokes))}%`];
}
