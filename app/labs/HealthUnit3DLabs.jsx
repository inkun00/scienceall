import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { initialRecord, lessons, readings } from '../physics/healthUnit3d.js';

const loadRuntime = () => import('./healthUnit3dRuntime.js');

function HealthLab({ quest, value, change }) {
  const lesson = lessons[quest];
  const state = initialRecord(quest,value);
  const rows = Object.entries(lesson.items).map(([id,[label,site]]) => ({
    label, value: state.placed.includes(id) ? '✓ '+lesson.sites[site] : '아직 해 보지 않았어요',
  }));
  for (const line of readings(quest,state)) {
    const split = line.search(/\d/);
    rows.push({ label:line.slice(0,split).trim(), value:line.slice(split) });
  }
  return <Matter3DShell loadRuntime={loadRuntime} mountName={lesson.mount}
    ariaLabel={lesson.title+' 3D 실험대'} loadingText="보건 실험대를 준비하고 있어요…"
    value={value} change={change} defaultHint={lesson.guide} guideItems={[lesson.guide,lesson.next]}
    logItems={rows} toolbar={controls => <div className="story-controls-row">
      {quest === 'infection' && <button type="button" disabled={state.vaccinated}
        onClick={() => controls.current?.vaccinate()}>{state.vaccinated ? '예방접종 뒤' : '모형 예방접종 해 보기'}</button>}
      <button type="button" onClick={() => controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const HealthInfection3DLab = props => <HealthLab {...props} quest="infection"/>;
export const HealthCommunity3DLab = props => <HealthLab {...props} quest="community-impact"/>;
export const HealthRoutes3DLab = props => <HealthLab {...props} quest="routes"/>;
export const HealthHabits3DLab = props => <HealthLab {...props} quest="habits"/>;
