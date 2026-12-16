import { questKey, semesters, unitProgress, units } from './catalog.js';
import { dispatches } from './content/expedition.js';

// A semester owns its cast and ending. XP is shared, access never depends on it.
const cases = {
  '3-1': {
    name: '산마루', icon: 'mountain', title: '빈 나비 사진', client: '하람', role: '자연 사진반',
    request: '작년과 같은 말뚝 앞에서 찍었는데 나비가 한 마리도 안 보여요. 내일 전시할 사진에 정말 ‘나비 없음’이라고 써야 할까요?',
    report: '탐정님 덕분에 잎 뒷면까지 살필 수 있겠어요. 같은 자리에서 날짜별로 다시 찍어 볼게요.',
  },
  '3-2': {
    name: '푸른 섬', icon: 'waves', title: '잠기는 방송국', client: '다빈', role: '섬 방송 진행자',
    request: '어제 네 시엔 잘 들린 축제 예고가 오늘은 건너 마을에만 안 들렸대요. 갯벌의 새들을 놀라게 하지 않고 방송할 수 있을까요?',
    report: '소리를 더 키우기 전에 물때마다 두 마을에서 어떻게 들리는지 확인할게요.',
  },
  '4-1': {
    name: '온실 마을', icon: 'sprout', title: '온실에 내린 비', client: '누리', role: '온실 지킴이',
    request: '비가 한 방울도 안 왔는데 아침마다 온실 안의 씨앗 편지가 젖어요. 내일 지붕을 뜯기로 했는데 잠깐 멈춰도 될까요?',
    report: '지붕 공사를 잠시 미뤘어요. 물이 맺힌 곳과 물이 흘러간 길을 따로 표시해 볼게요.',
  },
  '4-2': {
    name: '별빛 해안', icon: 'moon', title: '사라진 계단', client: '유진', role: '별자리 안내원',
    request: '북쪽을 세 번이나 확인했는데 사진 속 계단이 없어요. 별을 보러 올 친구들을 어디로 안내해야 갈대밭을 지킬 수 있을까요?',
    report: '새 계단을 놓기 전에 물이 높아져도 별과 갈대밭이 함께 보이는 자리를 찾아볼게요.',
  },
  '5-1': {
    name: '발굴 계곡', icon: 'search', title: '거인의 발자국', client: '태오', role: '어린이 해설사',
    request: '제가 ‘거인의 발자국’이라고 소개했더니 한 친구가 왜 어제보다 발가락이 더 길어졌냐고 물었어요. 전시 제목을 바꿔야 할까요?',
    report: '관람객이 직접 조건을 바꿔 보게 할래요. 크기를 재는 일과 주인을 알아내는 일을 구분해서요.',
  },
  '5-2': {
    name: '바람길', icon: 'cloud', title: '쌍둥이 산장', client: '보리', role: '산장지기',
    request: '두 산장에 똑같은 전시 상자를 보냈는데 한쪽만 유리에 김이 서리고 불까지 꺼졌어요. 새 상자를 살 돈은 한 대 값뿐이에요.',
    report: '재료를 버리기 전에 두 산장의 날씨를 바꿔 가며 같은 상자를 시험할게요.',
  },
  '6-1': {
    name: '호수 숲', icon: 'leaf', title: '두 장의 시각', client: '해준', role: '호수 기록원',
    request: '그림자가 길게 드리운 사진과 별이 뜬 사진에 똑같이 밤 열 시라고 찍혔어요. 둘 중 하나를 지워야 기록을 인정받을 수 있대요.',
    report: '사진을 둘 다 남겨 뒀어요. 찍힌 때와 기록소에 들어온 때를 따로 확인할게요.',
  },
  '6-2': {
    name: '미래 도시', icon: 'spark', title: '겨울을 가린 지붕', client: '지안', role: '학생 건축가',
    request: '여름에 인기였던 제 그늘막 때문에 겨울엔 학교 뜰에 햇볕이 안 들어요. 철거 투표 전에 두 계절 모두 쓸 방법을 찾아 주세요.',
    report: '철거 투표에 새 안을 더했어요. 친구들이 직접 햇빛과 그늘을 재며 고칠 수 있는 뜰이에요.',
  },
};

export const regions = semesters.map(([id, semester]) => ({
  id, semester, ...cases[id],
  bases: units.filter(u => u.grade + '-' + u.term === id),
}));

export function resumeCase(records, last) {
  const region = regions.find(r => r.bases.some(u =>
    u.id === last?.unit && u.quests.some(q => q.id === last.quest)));
  return region ? {region, mission: nextMission(records, last, region.bases)} : {};
}

export function evidenceCount(region, records) {
  const found = region.bases.reduce((sum, u) => sum + unitProgress(u, records), 0);
  const total = region.bases.reduce((sum, u) => sum + u.quests.length, 0);
  return { found, total };
}

export const clueFor = (unit, quest) => dispatches[unit.id].clues[quest.id];
export const regionFor = unit => regions.find(region => region.id === unit.grade + '-' + unit.term);
export const questXP = 100;
export const baseXP = 50;
export const xpStep = 300;
export const totalQuests = units.reduce((n, unit) => n + unit.quests.length, 0);

export function resolveLevel(xp) {
  const level = 1 + Math.floor(xp / xpStep);
  const title = xp === totalQuests * questXP + units.length * baseXP ? '탐사대장'
    : level >= 36 ? '수석 연구원' : level >= 18 ? '현장 연구원'
      : level >= 7 ? '선임 탐사원' : level >= 2 ? '길잡이' : '새싹 탐사원';
  return { level, title, current: xp % xpStep, remaining: xpStep - xp % xpStep };
}

// Completion is the only reward ledger. Replays, old records, restored
// browser sessions and concurrent writes all use the same unique keys.
export function campaign(records = {}) {
  const counts = {};
  let clues = 0, bases = 0;
  for (const unit of units) {
    const n = unitProgress(unit, records);
    counts[unit.id] = n;
    clues += n;
    if (n === unit.quests.length) bases++;
  }
  const xp = clues * questXP + bases * baseXP;
  return { ...resolveLevel(xp), xp, clues, counts, bases, complete: bases === units.length };
}

export function nextMission(records = {}, last, choices = units) {
  const previous = choices.find(unit => unit.id === last?.unit);
  const i = choices.indexOf(previous);
  const order = i > 0 ? [...choices.slice(i), ...choices.slice(0,i)] : choices;
  for (const unit of order) {
    const open = unit.quests.filter(q => records[questKey(unit, q)]?.stage !== 'confirmed');
    const quest = (unit === previous && open.find(q => q.id === last.quest)) || open[0];
    if (quest) return { unit, quest };
  }
  return null;
}

// A stale draft from another tab must never overwrite a confirmed answer.
export function updateQuestRecord(progress, mode, key, patch) {
  const record = progress[mode][key] ?? {};
  if (record.stage === 'confirmed') return progress;
  const next = patch(record);
  return next === record ? progress : { ...progress, [mode]: { ...progress[mode], [key]: next } };
}
