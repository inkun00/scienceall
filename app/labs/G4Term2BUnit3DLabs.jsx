import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, observation, flux, annualTemperatures } from '../physics/g4Term2BUnit3d.js';

const loadRuntime=()=>import('./g4Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const {title,guide,rows,zones}=lessons[quest];
  const state=record(quest,value);
  const logItems=rows.map(([id,label])=>{
    const zone=state.entries[id];
    let result=zone?zones[zone]:'관찰 전';
    if (state.measured[id]) result='CO₂ '+(flux[id]>0?'+':'')+flux[id]+' 모형 단위 · '+(zone?zones[zone]:'분류 전');
    if (quest==='climate-records' && zone==='Climate') {
      const start=['Early','Middle','Late'].indexOf(id)*10;
      const decade=annualTemperatures.slice(start,start+10);
      const mean=decade.reduce((sum,p)=>sum+p.temperature,0)/decade.length;
      result+=' · 10년 평균 '+mean.toFixed(1)+' °C';
    }
    return {label,value:result};
  });
  const summary=observation(quest,state);
  if (summary) logItems.push({label:'조사 결과',value:summary});
  return <Matter3DShell {...{value,change,mountName,loadRuntime,logItems}}
    ariaLabel={title+' 3D 실험대'} defaultHint={guide} guideItems={[guide]} loadingText="마을 모형을 준비하고 있어요…"
    toolbar={controls=><div className="story-controls-row">
      {quest==='rising-sea' && <label>모형 해수면 {state.level} cm
        <input type="range" min="0" max="14" step="1" value={state.level}
          onChange={e=>controls.current?.setLevel(e.target.value)}/>
      </label>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G4ClimateRecords3DLab=props=><Lab {...props} quest="climate-records" mountName="mountG4ClimateRecords3D"/>;
export const G4ClimateActivities3DLab=props=><Lab {...props} quest="human-activities" mountName="mountG4ClimateActivities3D"/>;
export const G4ClimateSea3DLab=props=><Lab {...props} quest="rising-sea" mountName="mountG4ClimateSea3D"/>;
export const G4ClimateImpacts3DLab=props=><Lab {...props} quest="climate-impacts" mountName="mountG4ClimateImpacts3D"/>;
export const G4ClimatePlan3DLab=props=><Lab {...props} quest="climate-plan" mountName="mountG4ClimatePlan3D"/>;
