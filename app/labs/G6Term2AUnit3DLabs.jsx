import React from 'react';
import './g6-second.css';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2AUnit3d.js';

const loadRuntime=()=>import('./g6Term2AUnit3dRuntime.js');

const notes={
  'material-change':'렌즈로 변화 전후를 그린 표본을 봐요. 철에 녹이 슬고 종이가 타면 처음과 어떤 점이 달라질까요?',
  'oxygen-cover':'화면에서만 관찰해요. 산소 판독값은 반올림해요. 작은 틈에서는 산소 공급이 부족해 꺼질 수 있어요. 틈 %는 최대 높이에 대한 비율이에요. 산소가 15%에 이르면 꺼지도록 정한 모형이에요. 연료가 줄거나 내부 온도가 변하는 과정은 생략했어요. 덮개를 놓으면 시간이 흘러요. 새 촛불을 쓰면 앞 기록은 남아요.',
  products:'초가 충분한 산소에서 탄 경우예요. 두 시료를 같은 조건에서 식히고 석회수로 검사한 예예요. 미리 정한 시료 자료예요. 물방울과 뿌연 정도는 검사 조건에 따라 달라져요. 맑아도 이산화 탄소가 있을 수 있어요.',
  'air-impact':'각 장치가 같은 시간에 같은 양의 전기를 만든다고 정했어요. 밝기와 작동 중 이산화 탄소 배출량은 모형 값이에요. 생산과 설치는 제외했어요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    showLiveReading="below" resetLabel="기구·기록 초기화"
    activityControls={()=><>
      <p className="quiet-text">{notes[quest]}</p>
    </>}
    defaultHint={guide} guideItems={[guide]}
    logItems={labels.map((label,i)=>({label,value:entries[i] || '관찰 전'}))}
    toolbar={controls=><div className="story-controls-row g6-second-toolbar">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {quest==='oxygen-cover' && <>
        <button type="button" onClick={()=>controls.current?.toggleGap()}>덮개 살짝 들기 / 내리기</button>
        <button type="button" onClick={()=>controls.current?.freshTrial()}>새 촛불로 다시 관찰</button>
      </>}
    </div>}/>;
}

export { G6SeasonShadow3DLab,G6SeasonDaylength3DLab,G6SeasonHeating3DLab,G6SeasonAxis3DLab } from './G6SeasonBench.jsx';
export const G6CombChange3DLab=props=><Lab {...props} quest="material-change" mountName="mountG6CombChange3D"/>;
export const G6CombOxygen3DLab=props=><Lab {...props} quest="oxygen-cover" mountName="mountG6CombOxygen3D"/>;
export const G6CombProducts3DLab=props=><Lab {...props} quest="products" mountName="mountG6CombProducts3D"/>;
export const G6CombImpact3DLab=props=><Lab {...props} quest="air-impact" mountName="mountG6CombImpact3D"/>;
