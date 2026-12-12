import { questKey, semesters, unitProgress, units } from './catalog.js';
import { dispatches } from './content/expedition.js';

const regionThemes = [
  ['산마루', 'mountain', '기지의 화물길을 열고 동식물 관찰소의 기록을 되찾아요.'],
  ['푸른 섬', 'waves', '수리점과 관측소를 돕고 섬의 축제 방송을 준비해요.'],
  ['온실 마을', 'sprout', '공방의 부품과 물의 흔적을 찾아 탐사 기지를 다시 열어요.'],
  ['별빛 해안', 'moon', '연못부터 밤하늘까지 조사하고 해안 마을의 미래를 그려요.'],
  ['발굴 계곡', 'search', '발굴지와 전망대의 비밀을 밝혀 마을 전시회를 준비해요.'],
  ['바람길', 'cloud', '날씨와 자원을 조사하고 산장에 보낼 물자를 준비해요.'],
  ['호수 숲', 'leaf', '호숫가 시험로를 점검하고 표본과 밤하늘의 기록을 이어요.'],
  ['미래 도시', 'spark', '한 해의 기록을 되찾고 더 살기 좋은 도시를 설계해요.'],
];

export const regions = semesters.map(([id, semester], i) => {
  const [name, icon, goal] = regionThemes[i];
  return { id, semester, name, icon, goal,
    bases: units.filter(u => u.grade + '-' + u.term === id) };
});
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
