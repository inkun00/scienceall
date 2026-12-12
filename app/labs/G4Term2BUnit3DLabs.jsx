import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, observation, transitions, changeChoices } from '../physics/g4Term2BUnit3d.js';

import { incheonClimateSource, incheonDecades } from '../content/incheonClimate.js';
import { floatingCupLevel, TIME_ACCELERATION } from '../physics/g4CoastalBasin3d.js';

import { gasLog } from '../physics/g4Gas.js';
import { GasControls } from './G4Gas.jsx';
import { HeatControls } from './G4Heat.jsx';
import { PlanControls } from './G4Plan.jsx';
import './g4-climate.css';

const loadRuntime=()=>import('./g4Term2BUnit3dRuntime.js');

function RecordsControls({state,act}) {
  return <fieldset>
    <legend>인천의 관측 자료로 비교하기</legend>
    <p>이웃한 두 기간의 카드를 놓고 평균 기온이 얼마나 달라졌는지 골라요. 인천 한 곳의 기록이에요.</p>
    {transitions.map(({from,to,delta})=>{
      const available=Boolean(state.entries[from.id] && state.entries[to.id]);
      const choice=state.changes[to.id];
      return <div key={to.id}>
        <label>{from.years} → {to.years}
          {available && <strong> · {from.mean} °C → {to.mean} °C </strong>}
          <select disabled={!available} value={choice??''}
            onChange={e=>act({type:'change',id:to.id,delta:Number(e.target.value)})}>
            <option value="" disabled>변화 고르기</option>
            {changeChoices.map(n=><option key={n} value={n}>{Math.abs(n)/10} °C {n>0?'올랐어요':'내렸어요'}</option>)}
          </select>
        </label>
        <span role="status">{choice!=null && (choice===delta?'기록했어요.':'어느 쪽이 얼마나 높은지 다시 살펴봐요.')}</span>
      </div>;
    })}
    <a href={incheonClimateSource} target="_blank" rel="noreferrer">기상청 한국기후표 · 인천 관측소(112)</a>
  </fieldset>;
}

const iceLabels=['육지 얼음 1','육지 얼음 2','컵 비교 얼음'];

function PlacementControls({quest,state,act}) {
  const {rows,zones}=lessons[quest];
  const sea=state.coastal;
  return <details>
    <summary>끌지 않고 눌러서 놓기</summary>
    {sea && <div className="story-controls-row">
      <button type="button" onClick={()=>act({type:'lamp'})}>전등 {sea.lamp?'끄기':'켜기'}</button>
      {sea.ice.map((b,index)=>{
        const at=index===2?'floating':'land';
        const remove=b.at===at;
        return <button type="button" key={index}
          disabled={!b.grams || (!remove && sea.ice.some(other=>other.at===at && other.grams>0))}
          onClick={()=>act({type:'ice',index,at:remove?'rack':at})}>
          {iceLabels[index]} {remove?'꺼내기':index===2?'띄우기':'올리기'}
        </button>;
      })}
    </div>}
    {rows.map(([id,label])=><div className="story-controls-row" key={id}>
      {state.gas && <button type="button" onClick={()=>act({type:'probe',id})}>{label} 옆에 탐침 대기</button>}
      <label>{label}
        <select value={state.entries[id]??''} disabled={(!sea && Boolean(state.entries[id])) || (state.gas && !state.measured[id])}
          onChange={e=>act({type:'place',id,zone:e.target.value})}>
          <option value="" disabled={!sea||!state.entries[id]}>{sea&&state.entries[id]?'깃발 꺼내기':'놓을 곳 고르기'}</option>
          {Object.entries(zones).map(([zone,title])=><option key={zone} value={zone}>{title}</option>)}
        </select>
      </label>
    </div>)}
  </details>;
}

function Lab({quest,mountName,value,change}) {
  const {title,guide,rows,zones}=lessons[quest];
  const state=record(quest,value);
  const logItems=rows.map(([id,label])=>{
    const zone=state.entries[id];
    let result=zone?zones[zone]:'관찰 전';
    if (state.gas) result=gasLog(state,id);
    if (state.plan && !zone) result='고르지 않음';
    if (quest==='climate-records' && zone==='Climate') {
      result='10년 평균 '+incheonDecades.find(p=>p.id===id).mean.toFixed(1)+' °C';
    }
    return {label,value:result};
  });
  if (state.coastal) {
    const s=state.coastal;
    logItems.push({label:'전등과 얼음',value:(s.lamp?'켜짐':'꺼짐')+' · 남은 얼음 '+s.ice.map((b,i)=>iceLabels[i]+' '+b.grams.toFixed(1)+' g').join(' / ')});
    logItems.push({label:'육지에서 마을 수조로 들어온 물',value:s.seaGrams.toFixed(1)+' mL'});
    logItems.push({label:'민물 비교 컵 · 얼음을 놓았을 때',value:'모형 수위 '+floatingCupLevel(s).toFixed(1)+' cm · 녹은 물 '+s.cupGrams.toFixed(1)+' mL'});
  }
  const summary=observation(quest,state);
  if (summary) logItems.push({label:'조사 결과',value:summary});
  const guideItems=[guide,...(lessons[quest].notes??[])];
  if (state.coastal) guideItems.push('민물 컵에 얼음을 띄운 직후와 다 녹은 뒤의 눈금을 비교해요. 뜬 얼음이 밀어낸 물의 부피와 얼음이 녹아 생긴 물의 부피가 같아요.');
  return <Matter3DShell {...{value,change,mountName,loadRuntime,logItems}}
    showLiveReading={Boolean(state.coastal||state.gas)} ariaLabel={title+' 3D 활동'} defaultHint={guide} guideItems={guideItems} loadingText="마을 모형을 준비하고 있어요…"
    activityControls={controls=>{
      const props={state,act:action=>controls.current?.act(action)};
      return <div className="climate-tools">
        {state.coastal && <p>육지 얼음은 받침에, 비교 얼음은 민물 컵에 놓아요. 컵의 물은 마을로 흐르지 않아요.
          {' '}모형 시간을 {TIME_ACCELERATION}배 빠르게 보여 줘요. 실제 녹는 시간이나 바다 높이를 나타내지는 않아요.</p>}
        {state.gas && <GasControls {...props}/>}
        {state.heat && <HeatControls {...props}/>}
        {state.plan ? <PlanControls {...props}/> : <PlacementControls quest={quest} {...props}/>}
        {state.changes && <RecordsControls {...props}/>}
        <div className="story-controls-row">
          <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
        </div>
      </div>;
    }}/>;
}

export const G4ClimateRecords3DLab=props=><Lab {...props} quest="climate-records" mountName="mountG4ClimateRecords3D"/>;
export const G4ClimateActivities3DLab=props=><Lab {...props} quest="human-activities" mountName="mountG4ClimateActivities3D"/>;
export const G4ClimateSea3DLab=props=><Lab {...props} quest="rising-sea" mountName="mountG4ClimateSea3D"/>;
export const G4ClimateImpacts3DLab=props=><Lab {...props} quest="climate-impacts" mountName="mountG4ClimateImpacts3D"/>;
export const G4ClimatePlan3DLab=props=><Lab {...props} quest="climate-plan" mountName="mountG4ClimatePlan3D"/>;
