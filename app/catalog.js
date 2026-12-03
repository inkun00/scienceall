import { units } from './content/index.js';
import { connections } from './content/connections.js';

export { units };
export const semesters = [...new Map(units.map(({ grade, term }) => [`${grade}-${term}`, `${grade}학년 ${term}학기`]))];
export const featured = units.find((unit) => unit.title === '여러 가지 기체');

export const tools = {
  ruler: { name: '눈금 자', icon: 'ruler', detail: '실험대에 눈금을 겹쳐 거리나 크기를 비교해요.' },
  thermometer: { name: '온도계', icon: 'thermometer', detail: '공기 실린더에 연결하면 현재 온도를 확인해요.' },
  pressure: { name: '압력계', icon: 'gauge', detail: '공기 실린더에 연결하면 추에 따라 달라지는 압력을 읽어요.' },
  magnifier: { name: '확대경', icon: 'search', detail: '관찰대에 올린 자료를 크게 봐요.' },
  notebook: { name: '관찰 수첩', icon: 'notebook', detail: '지금 관찰한 내용을 적어 다른 탐험에서도 다시 열어요.' },
  balance: { name: '비교 저울', icon: 'scale', detail: '비교 활동에서 두 측정값의 차이를 확인해요.' },
};

const themes = [
  ['힘과 우리 생활', 'scale', 'sun'], ['동물의 생활', 'paw', 'sage'],
  ['식물의 생활', 'leaf', 'mint'], ['생물의 한살이', 'sprout', 'rose'],
  ['물체와 물질', 'box', 'violet'], ['지구와 바다', 'waves', 'blue'],
  ['소리의 성질', 'audio', 'sun'], ['감염병과 건강한 생활', 'heart', 'rose'],
  ['자석의 이용', 'magnet', 'rose'], ['물의 상태 변화', 'droplet', 'blue'],
  ['땅의 변화', 'mountain', 'sun'], ['다양한 생물과 우리 생활', 'leaf', 'sage'],
  ['밤하늘 관찰', 'moon', 'violet'], ['생물과 환경', 'sprout', 'sage'],
  ['여러 가지 기체', 'flask', 'blue'], ['기후변화와 우리 생활', 'cloud', 'mint'],
  ['지층과 화석', 'mountain', 'sun', 'g4-1-land-change'], ['빛의 성질', 'spark', 'violet', 'g3-2-matter'],
  ['용해와 용액', 'flask', 'blue', 'g4-1-water-states'], ['우리 몸의 구조와 기능', 'heart', 'rose', 'g3-2-health'],
  ['혼합물의 분리', 'flask', 'mint', 'g3-2-matter'], ['날씨와 우리 생활', 'cloud', 'blue', 'g4-2-climate-change'],
  ['열과 우리 생활', 'thermometer', 'sun', 'g4-1-water-states'], ['자원과 에너지', 'cloud', 'sage', 'g4-2-climate-change'],
  ['산과 염기', 'flask', 'rose', 'g4-1-small-living-things'], ['물체의 운동', 'gauge', 'sun', 'g3-1-force'],
  ['식물의 구조와 기능', 'sprout', 'mint', 'g3-1-plants'], ['지구의 운동', 'moon', 'violet', 'g4-2-night-sky'],
  ['계절의 변화', 'cloud', 'sun', 'g3-1-life-cycles'], ['물질의 연소', 'thermometer', 'rose', 'g4-1-water-states'],
  ['전기의 이용', 'spark', 'sun', 'g4-1-magnets'], ['과학과 나의 진로', 'compass', 'violet', 'g4-2-gases'],
];

export function themeFor(title) {
  const [, icon, tone] = themes.find(([name]) => name === title) ?? ['', 'compass', 'violet'];
  return { icon, tone };
}

export function unitArtFor(unitId) {
  const unit = units.find(({ id }) => id === unitId);
  const artId = unit?.grade <= 4 ? unitId : themes.find(([title]) => title === unit?.title)?.[3];
  return artId ? `/art/units/${artId}.webp` : undefined;
}

export const questKey = (unit, quest) => `${unit.id}/${quest.id}`;
export const topicsFor = (quest) => quest.topics?.length ? quest.topics : [quest.concept];
const guideLessonId = /^\d+(?:-\d+)?$/u;
export const lessonLabel = (lesson) => guideLessonId.test(lesson.id) ? `${lesson.id.replace('-', '~')}차시 ${lesson.title}` : lesson.title;
export const hasGuideLessons = (unit) => unit.lessons.some((lesson) => guideLessonId.test(lesson.id));

export function prerequisiteFor(unit, quest) {
  const link = connections[questKey(unit, quest)];
  if (!link) return undefined;
  const [unitId, questId, cue] = link;
  const source = units.find((entry) => entry.id === unitId);
  const prior = source?.quests.find((entry) => entry.id === questId);
  return prior && { unit: source, quest: prior, cue };
}

export function unitProgress(unit, records) {
  return unit.quests.filter((quest) => records[questKey(unit, quest)]?.stage === 'confirmed').length;
}

export function earnedTools(records) {
  const earned = new Set();
  for (const unit of units) {
    for (const quest of unit.quests) {
      if (quest.reward && records[questKey(unit, quest)]?.stage === 'confirmed') earned.add(quest.reward);
    }
  }
  return [...earned];
}
