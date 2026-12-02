import { firstGrade3Labs } from './Grade3First.jsx';
import { firstGrade3MoreLabs } from './Grade3FirstMore.jsx';
import { secondGrade3Labs } from './Grade3Second.jsx';
import { secondGrade3MoreLabs } from './Grade3SecondMore.jsx';
import { firstGrade4Labs } from './Grade4First.jsx';
import { firstGrade4MoreLabs } from './Grade4FirstMore.jsx';
import { secondGrade4Labs } from './Grade4Second.jsx';
import { secondGrade4MoreLabs } from './Grade4SecondMore.jsx';
import { gasWorkbenchLabs } from './GasWorkbenchLabs.jsx';
import { gasCylinderLabs } from './GasCylinderPilot.jsx';
import { gasLiftLabs } from './GasLiftPilot.jsx';
import { benchLessons } from './BenchLessons.jsx';
import { CargoPushLab } from './CargoPushLab.jsx';
import { Balance3DLab, Lever3DLab, Ramp3DLab, Spring3DLab } from './ForceUnit3DLabs.jsx';

const forceUnit3DLabs = {
  'g3-1-force/move': {
    title: '산마루 화물창고 실험대',
    prompt: '보관함 문을 밀고 서랍을 당긴 뒤, 같은 바닥에서 빈 상자와 책 상자를 직접 출발시켜 보세요.',
    mode: '3D',
    Component: CargoPushLab,
  },
  'g3-1-force/level': {
    title: '산마루 무게 검사대',
    prompt: '추를 두 접시에 올려 수평과 기울기를 직접 비교해 보세요.',
    mode: '3D',
    Component: Balance3DLab,
  },
  'g3-1-force/spring': {
    title: '산마루 용수철저울',
    prompt: '천 꾸러미와 작은 쇠 꾸러미를 용수철저울 고리에 걸어 눈금을 비교해 보세요.',
    mode: '3D',
    Component: Spring3DLab,
  },
  'g3-1-force/lever': {
    title: '산마루 화물 점검구',
    prompt: '받침대와 긴 막대를 놓고 반대쪽 손잡이를 눌러 무거운 뚜껑을 들어 올려 보세요.',
    mode: '3D',
    Component: Lever3DLab,
  },
  'g3-1-force/ramp': {
    title: '산마루 경사로 출입문',
    prompt: '가파른 길과 완만한 길에서 화물 수레를 직접 밀어 올려 필요한 힘을 비교해 보세요.',
    mode: '3D',
    Component: Ramp3DLab,
  },
};

const pilotArtwork = { 'weigh-air': 'scale', 'gas-uses': 'uses' };
const gasPilot = Object.fromEntries(Object.entries({ ...gasWorkbenchLabs, ...gasCylinderLabs, ...gasLiftLabs }).map(([key, lab]) => {
  const id = key.split('/').at(-1);
  return [key, { ...lab, version: 'gas-pilot', art: `/art/gas-pilot/${pilotArtwork[id] ?? `thumb-${id}`}.webp` }];
}));

const labs = {
  ...firstGrade3Labs,
  ...firstGrade3MoreLabs,
  ...secondGrade3Labs,
  ...secondGrade3MoreLabs,
  ...firstGrade4Labs,
  ...firstGrade4MoreLabs,
  ...secondGrade4Labs,
  ...secondGrade4MoreLabs,
  ...benchLessons,
  ...forceUnit3DLabs,
  ...gasPilot,
};

export const labFor = (unit, quest) => labs[`${unit?.id}/${quest?.id}`];
export const hasExperiment = (unit, quest) => Boolean(labFor(unit, quest)) || ['magnet', 'sound', 'compare', 'gas'].includes(quest?.activity?.kind);

export function activityKeyFor(profile, unit, quest) {
  const lab = labFor(unit, quest);
  if (lab?.version === 'gas-pilot') return `lab/${unit.id}/${quest.id}`;
  const key = `${profile}/${unit.id}/${quest.id}`;
  if (quest.activity?.kind === 'sound' || benchLessons[`${unit.id}/${quest.id}`]) return key;
  return lab ? `${key}/${lab.version ?? 'visual'}` : key;
}
