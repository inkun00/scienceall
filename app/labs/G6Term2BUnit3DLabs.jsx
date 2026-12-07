import React from 'react';
import './g6-second.css';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2BUnit3d.js';

const loadRuntime=()=>import('./g6Term2BUnit3dRuntime.js');

const notes={
  'closed-loop':'집게의 은색 끝을 단자에 놓아요. 합선은 위험해요. 실제 전지로 따라 하지 마세요. 전류와 전지 온도는 모형 값이에요.',
  conductor:'같은 전지와 전구를 써요. 구리와 흑연을 서로 닿게 이어 보거나 나란히 놓아 보세요. 끝이 가까우면 내려놓을 때 나란히 맞춰 줘요. 접촉 위치와 무관하게 각 시험편의 저항을 구리 1 Ω, 흑연 17 Ω으로 정했어요. 플라스틱은 전류가 흐르지 않는 모형이에요.',
  series:'빨간 끝이 +극이에요. 받침 아래의 두 접점을 슬롯 중앙에 맞추세요. 병렬 비교는 중앙에 도선을 놓고 두 번째 전지를 왼쪽 병렬 접점에 놓아요. 전지를 잡고 Shift+휠로 높이를 바꾸고 Q/E로 뒤집어요. 같은 1.5 V 전지와 저항이 일정한 전구 모형이에요. 전력이 4배여도 눈에 보이는 밝기가 꼭 4배가 되지는 않아요.',
  electromagnet:'전원 스위치를 눌러 켜고 끄거나 좌우로 끌어 전류 설정(0~100%)을 바꿔요. 감은 수 스위치를 누르면 감은 수가 바뀌고 좌우로 끌면 전류 방향이 뒤집혀요. 철이나 전류를 바꾸면 자유 관찰이에요. 철 다시 놓기는 전류도 100%로 돌려요. 끌어당기는 힘에는 상한이 있어요. 나침반은 코일과 지구 자기장을 합친 방향을 보여 주는 모형이에요. 비교할 때는 철을 다시 놓고 전원을 켜세요. 같은 전류를 흘려 2초 동안 한꺼번에 가장 많이 붙은 개수를 기록해요. 개수와 시간은 모형 값이에요.',
  efficient:'같은 밝기의 조명 두 개와 TV의 예예요. W는 지금 재는 기기의 전력이에요. 누적 Wh는 기기를 바꿔도 이어서 더한 전기 에너지예요. 각 기기를 잰 시간만 포함해요. 플러그를 TV 옆 자리에서 끌어 빼 보세요.',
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
      {quest==='series' && <button type="button" onClick={()=>controls.current?.flipCell?.()}>전지 방향 뒤집기 (±)</button>}
      {quest==='electromagnet' && <>
        <button type="button" onClick={()=>controls.current?.togglePower()}>전원 켜기 / 끄기</button>
        <button type="button" onClick={()=>controls.current?.restoreIron()}>철 다시 놓기 · 전원 끄기</button>
        <button type="button" onClick={()=>controls.current?.toggleTurns()}>30회 / 60회 전환</button>
        <button type="button" onClick={()=>controls.current?.flipPolarity?.()}>전지 극성 반전 (±)</button>
      </>}
      {quest==='efficient' && <button type="button" onClick={()=>controls.current?.togglePlug()}>TV 플러그 뽑기 / 꽂기</button>}
      {quest==='rain-design' && [30,15,60].map(amount=>
        <button type="button" key={amount} onClick={()=>controls.current?.startRain(amount)}>비 {amount} L 내리기</button>)}
    </div>}/>;
}

export const G6ElecLoop3DLab=props=><Lab {...props} quest="closed-loop" mountName="mountG6ElecLoop3D"/>;
export const G6ElecConductor3DLab=props=><Lab {...props} quest="conductor" mountName="mountG6ElecConductor3D"/>;
export const G6ElecSeries3DLab=props=><Lab {...props} quest="series" mountName="mountG6ElecSeries3D"/>;
export const G6ElecMagnet3DLab=props=><Lab {...props} quest="electromagnet" mountName="mountG6ElecMagnet3D"/>;
export const G6ElecEfficient3DLab=props=><Lab {...props} quest="efficient" mountName="mountG6ElecEfficient3D"/>;
export const G6CareerHeat3DLab=props=><Lab {...props} quest="heat-survey" mountName="mountG6CareerHeat3D"/>;
export const G6CareerRain3DLab=props=><Lab {...props} quest="rain-design" mountName="mountG6CareerRain3D"/>;
export const G6CareerTools3DLab=props=><Lab {...props} quest="job-tools" mountName="mountG6CareerTools3D"/>;
export const G6CareerPlan3DLab=props=><Lab {...props} quest="career-plan" mountName="mountG6CareerPlan3D"/>;
