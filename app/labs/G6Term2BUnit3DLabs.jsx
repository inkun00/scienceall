import React from 'react';
import './g6-second.css';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2BUnit3d.js';

const loadRuntime=()=>import('./g6Term2BUnit3dRuntime.js');

const notes={
  'heat-survey':'맑은 날 오후 2시, 가상 마을의 땅 표면 온도 자료예요. 온도계를 표면에 놓고 값이 안정될 때까지 기다려요. 공기는 25 °C, 온도계 반응 속도는 모형 값이에요. 어디에 그늘을 만들면 좋을까요?',
  'rain-design':'정원의 주황색 경계를 좌우로 끌어 포장과 나눠 보세요. 전체 넓이는 일정해요. 30 L로 정원 전체와 포장 블록을 비교하면 기록돼요. 이 마을에서는 정원에 80%, 포장에 10%가 스며들고 나머지는 흘러가요. 실제 비율은 흙과 날씨에 따라 달라요.',
  'job-tools':'가상 마을의 조사 자료예요. 하천 물의 온도만으로 물이 깨끗한지 알 수 있을까요?',
  'career-plan':'기구로 직접 얻을 수 있는 자료를 고르세요. 어느 전문가와도 협력할 수 있어요. 내가 맡고 싶은 일과 이 자료를 어디에 쓸지 설명해 보세요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries,previous}=record(quest,value);
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value}} change={save}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    showLiveReading="below" resetLabel="기구·기록 초기화"
    activityControls={()=><>
      <p className="quiet-text">{notes[quest]}</p>
      {previous && <p className="quiet-text">이전 기록 · {previous.filter(Boolean).join(' / ')}. 비교 조건이 바뀌었어요. 빈칸을 다시 관찰해 보세요.</p>}
    </>}
    defaultHint={guide} guideItems={[guide,'기구나 이름표가 작으면 두 손가락을 벌리거나 마우스 휠로 확대해요. 시점 초기화를 눌러도 기록은 남아요.']}
    logItems={labels.map((label,i)=>({label,value:entries[i] || '관찰 전'}))}
    toolbar={controls=><div className="story-controls-row g6-second-toolbar">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {quest==='rain-design' && [30,15,60].map(amount=>
        <button type="button" key={amount} onClick={()=>controls.current?.startRain(amount)}>비 {amount} L 내리기</button>)}
    </div>}/>;
}

export {G6ElecLoop3DLab,G6ElecConductor3DLab,G6ElecSeries3DLab,G6ElecMagnet3DLab,G6ElecEfficient3DLab} from './G6CircuitBench.jsx';
export const G6CareerHeat3DLab=props=><Lab {...props} quest="heat-survey" mountName="mountG6CareerHeat3D"/>;
export const G6CareerRain3DLab=props=><Lab {...props} quest="rain-design" mountName="mountG6CareerRain3D"/>;
export const G6CareerTools3DLab=props=><Lab {...props} quest="job-tools" mountName="mountG6CareerTools3D"/>;
export const G6CareerPlan3DLab=props=><Lab {...props} quest="career-plan" mountName="mountG6CareerPlan3D"/>;
