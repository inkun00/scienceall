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
