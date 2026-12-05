import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, observation, flux } from '../physics/g4Term2BUnit3d.js';

import { incheonClimateSource, incheonDecades } from '../content/incheonClimate.js';
import { floatingCupLevel, TIME_ACCELERATION } from '../physics/g4CoastalBasin3d.js';

const loadRuntime=()=>import('./g4Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const {title,guide,rows,zones}=lessons[quest];
  const state=record(quest,value);
  const logItems=rows.map(([id,label])=>{
    const zone=state.entries[id];
    let result=zone?zones[zone]:'관찰 전';
    if (state.measured[id]) result='CO₂ '+(flux[id]>0?'+':'')+flux[id]+' 모형 단위 · '+(zone?zones[zone]:'분류 전');
    if (quest==='climate-records' && zone==='Climate') {
      result='10년 평균 '+incheonDecades.find(p=>p.id===id).mean.toFixed(1)+' °C';
    }
    return {label,value:result};
  });
  if (state.coastal) {
    const s=state.coastal;
    logItems.push({label:'전등과 얼음',value:(s.lamp?'켜짐':'꺼짐')+' · 남은 얼음 '+s.ice.map(b=>b.grams.toFixed(1)+' g').join(' / ')});
    logItems.push({label:'육지에서 마을 수조로 들어온 물',value:s.seaGrams.toFixed(1)+' mL'});
    logItems.push({label:'민물 비교 컵 · 얼음을 놓았을 때',value:'모형 수위 '+floatingCupLevel(s).toFixed(1)+' cm · 녹은 물 '+s.cupGrams.toFixed(1)+' mL'});
  }
  const summary=observation(quest,state);
  if (summary) logItems.push({label:'조사 결과',value:summary});
  const guideItems=state.coastal?[guide,
    '받침이 비면 새 얼음을 올리세요. 비교 컵에 띄운 얼음은 마을 수조에 물을 더하지 않아요.',
    '시간을 '+TIME_ACCELERATION+'배 빠르게 나타낸 모형이며 실제 바다의 높이와 녹는 속도는 아니에요.']:quest==='human-activities'?[guide,
    '화면의 수치는 가상의 배출·흡수량이며, 실제 센서가 읽은 농도가 아니에요.',
    '세 곳의 모형값을 더한 결과는 실제 마을 전체의 온실가스 수지가 아니에요.']:[guide];
  return <Matter3DShell {...{value,change,mountName,loadRuntime,logItems}}
    showLiveReading={quest==='rising-sea'||quest==='human-activities'} ariaLabel={title+' 3D 실험대'} defaultHint={guide} guideItems={guideItems} loadingText="마을 모형을 준비하고 있어요…"
    toolbar={controls=><div className="story-controls-row">
      {quest==='climate-records' && <a href={incheonClimateSource} target="_blank" rel="noreferrer">자료: 기상청 한국기후표 · 인천 관측소(112)</a>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G4ClimateRecords3DLab=props=><Lab {...props} quest="climate-records" mountName="mountG4ClimateRecords3D"/>;
export const G4ClimateActivities3DLab=props=><Lab {...props} quest="human-activities" mountName="mountG4ClimateActivities3D"/>;
export const G4ClimateSea3DLab=props=><Lab {...props} quest="rising-sea" mountName="mountG4ClimateSea3D"/>;
export const G4ClimateImpacts3DLab=props=><Lab {...props} quest="climate-impacts" mountName="mountG4ClimateImpacts3D"/>;
export const G4ClimatePlan3DLab=props=><Lab {...props} quest="climate-plan" mountName="mountG4ClimatePlan3D"/>;
