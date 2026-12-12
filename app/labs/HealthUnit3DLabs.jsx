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
    value={value} change={change} defaultHint={lesson.guide} guideItems={[lesson.guide,lesson.next,'들고 휠을 굴리면 돌아가요. 놓은 도구를 다시 집어 옮기거나 앞으로 꺼낼 수 있어요.']}
    logItems={rows} toolbar={controls => <div className="story-controls-row">
      {quest === 'habits' && <span>{state.rinsed ? '헹구기 완료' : state.seconds>=30 ? '수도꼭지를 눌러 헹구기' : state.wetHands ? '비누로 문지르기' : '수도꼭지를 눌러 손 적시기'}</span>}
      {quest === 'infection' && <span>{state.vaccinated ? '접종 후 모형' : '접종 전 모형'} · 실제 예방 효과를 나타내는 수치가 아니에요.</span>}
      <button type="button" onClick={()=>controls.current?.overhead()}>위에서 보기</button>
      <button type="button" onClick={() => controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const HealthInfection3DLab = props => <HealthLab {...props} quest="infection"/>;
export const HealthCommunity3DLab = props => <HealthLab {...props} quest="community-impact"/>;
export const HealthRoutes3DLab = props => <HealthLab {...props} quest="routes"/>;
export const HealthHabits3DLab = props => <HealthLab {...props} quest="habits"/>;
