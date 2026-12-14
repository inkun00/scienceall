import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { healthGoals, handLabel, sideMarks, washCue } from '../physics/healthEvidence.js';
import { initialRecord, lessons, readings } from '../physics/healthUnit3d.js';

const loadRuntime = () => import('./healthUnit3dRuntime.js');

function HealthLab({ quest, value, change }) {
  const lesson = lessons[quest];
  const state = initialRecord(quest,value);
  const rows = Object.entries(lesson.items).map(([id,[label,site]]) => ({
    label, value: state.placed.includes(id) ? '✓ '+lesson.sites[site] : state.wrong?.[id] ? lesson.sites[state.wrong[id]]+'에 있어요 · 위치 확인' : '아직 해 보지 않았어요',
  }));
  for (const line of readings(quest,state)) {
    const split = line.search(/\d/);
    rows.push({ label:line.slice(0,split).trim(), value:line.slice(split) });
  }
  if(quest==='habits')rows.push(...[false,true].map(back=>({
    label:back?'손등':'손바닥',value:'남은 표시 '+sideMarks(state,back)+' / 12',
  })));
  return <Matter3DShell loadRuntime={loadRuntime} mountName={lesson.mount}
    ariaLabel={lesson.title+' 3D 실험대'} loadingText="보건 실험대를 준비하고 있어요…"
    research={{steps:healthGoals(quest,state),close:({'community-impact':'행사장',infection:'모형',routes:'예방 도구',habits:'손·위생용품'})[quest]+' 확대'}}
    value={value} change={change} defaultHint={lesson.guide} guideItems={[lesson.guide,lesson.next,
      ...(quest==='habits'?['연습용 손 모형의 형광 표시는 세균 수와 달라요. 손바닥·손등·손가락 사이·두 엄지·손톱 밑까지 골고루 씻어요. 손목 띠로 뒤집어 다른 쪽 표시를 확인해요.']:[]),
      ...(quest==='routes'?['모기의 날갯짓과 날아온 침방울은 확대하고 느리게 보여 줘요. 예방 도구로 위험을 줄일 수 있지만 완전히 없어지는 것은 아니에요.']:[]),
      '확대를 반복해 다른 곳도 살펴봐요. Esc를 누르면 지금 조작을 취소해요. 처음 자리로를 누르면 도구와 기록을 초기화해요.','잡은 채 휠로 돌리고 Shift와 휠로 높이를 바꿔요. 두 번째 손가락을 좌우로 끌면 회전하고 위아래로 끌면 높이가 달라져요. 놓은 도구를 다시 집어 옮기거나 앞으로 꺼낼 수 있어요.']}
    logItems={rows} toolbar={controls => <div className="story-controls-row">
      {quest === 'habits' && <>
        <button type="button" onClick={()=>controls.current?.flip()}>손 뒤집기 · 지금은 {handLabel(state)}</button>
        <span>{washCue(state)}</span>
      </>}
      {quest === 'infection' && <span>{state.vaccinated ? '접종 후 모형' : '접종 전 모형'} · 방패는 보호를 뜻해요. 접종 뒤 보호가 생기기까지는 시간이 걸려요.</span>}
      <button type="button" onClick={()=>controls.current?.overhead()}>위에서 보기</button>
      <button type="button" onClick={() => controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const HealthInfection3DLab = props => <HealthLab {...props} quest="infection"/>;
export const HealthCommunity3DLab = props => <HealthLab {...props} quest="community-impact"/>;
export const HealthRoutes3DLab = props => <HealthLab {...props} quest="routes"/>;
export const HealthHabits3DLab = props => <HealthLab {...props} quest="habits"/>;
