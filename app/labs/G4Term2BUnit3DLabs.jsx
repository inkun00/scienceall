import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, observation, climateHint, basinReadings, transitions, changeChoices } from '../physics/g4Term2BUnit3d.js';

import { incheonClimateSource, incheonDecades } from '../content/incheonClimate.js';
import { floatingCupLevel, TIME_ACCELERATION } from '../physics/g4CoastalBasin3d.js';

import { heatReady } from '../physics/g4Heat.js';
import { planCards } from '../physics/g4Plan.js';
import { gasLog } from '../physics/g4Gas.js';
import { GasControls } from './G4Gas.jsx';
import { HeatControls } from './G4Heat.jsx';
import { PlanControls } from './G4Plan.jsx';
import './g4-climate.css';

const loadRuntime=()=>import('./g4Term2BUnit3dRuntime.js');

function RecordsControls({state,act}) {
  return <fieldset>
    <legend>인천의 관측 자료로 비교하기</legend>
    <p>인천 한 곳의 관측 자료예요. 이웃한 두 기간의 평균 기온 차이를 먼저 예상해 보세요. 두 장을 놓으면 확인할 수 있어요.</p>
    <button type="button" onClick={()=>act({type:'screen'})}>백엽통 문 {state.screenOpen?'닫기':'열기'}</button>
    {transitions.map(({from,to,delta})=>{
      const available=Boolean(state.entries[from.id] && state.entries[to.id]);
      const choice=state.changes[to.id]??state.estimates[to.id];
      return <div key={to.id}>
        <label>{from.years} → {to.years}
          {available && <strong> · {from.mean} °C → {to.mean} °C </strong>}
          <select aria-label={to.years+' 기온 변화'} value={choice??''}
            onChange={e=>act({type:'change',id:to.id,delta:Number(e.target.value)})}>
            <option value="" disabled>변화 고르기</option>
            {changeChoices.map(n=><option key={n} value={n}>{Math.abs(n)/10} °C {n>0?'올랐어요':'내렸어요'}</option>)}
          </select>
        </label>
        <span role="status">{choice!=null && (!available?'예상 · 두 카드를 놓아 확인해요.':choice===delta?'기록했어요.':'어느 쪽이 얼마나 높은지 다시 살펴봐요.')}</span>
      </div>;
    })}
    <a href={incheonClimateSource} target="_blank" rel="noreferrer">기상청 한국기후표 · 인천 관측소(112)</a>
  </fieldset>;
}

const iceLabels=['얼음 1','얼음 2','얼음 3'];

function PlacementControls({quest,state,act}) {
  const {rows,zones}=lessons[quest];
  const sea=state.coastal;
  return <details>
    <summary>끌지 않고 눌러서 놓기</summary>
    {sea && <div className="story-controls-row">
      <button type="button" onClick={()=>act({type:'lamp'})}>전등 {sea.lamp?'끄기':'켜기'}</button>
      <label>얼음 한 개가 받는 열 {sea.watts} W
        <input type="range" min="0" max="15" step="1" value={sea.watts} onChange={e=>act({type:'watts',watts:Number(e.target.value)})}/>
      </label>
      {sea.ice.map((b,index)=><label key={index}>{iceLabels[index]}
        <select value={b.at} disabled={!b.grams} onChange={e=>act({type:'ice',index,at:e.target.value})}>
          <option value="rack">{b.grams?'보관대':'다 녹음'}</option>
          <option value="land" disabled={sea.ice.some((o,i)=>i!==index&&o.at==='land'&&o.grams>0)}>육지 받침</option>
          <option value="floating" disabled={sea.ice.some((o,i)=>i!==index&&o.at==='floating'&&o.grams>0)||b.grams+sea.cupGrams>70.00000001}>민물 컵</option>
        </select>
      </label>)}
    </div>}
    {rows.map(([id,label])=><div className="story-controls-row" key={id}>
      {state.gas && <button type="button" onClick={()=>act({type:'probe',id})}>{label} 옆에 탐침 대기</button>}
      <label>{label}
        <select aria-label={label+' 위치'} value={state.entries[id]??state.pending[id]??''}
          onChange={e=>act({type:'place',id,zone:e.target.value})}>
          <option value="">{state.entries[id]||state.pending[id]?'꺼내기':'놓을 곳 고르기'}</option>
          {Object.entries(zones).map(([zone,title])=><option key={zone} value={zone}>{title}</option>)}
        </select>
      </label>
    </div>)}
  </details>;
}

function goals(state,rows) {
  const n=Object.keys(state.entries).length;
  if(state.gas)return [['숲',state.measured.Forest],['발전소',state.measured.Plant],['1대',state.gas.pair[1]],['4대',state.gas.pair[4]],['분류',n===3]];
  if(state.heat)return [['온도 차',heatReady(state)],['연못',state.entries.Habitat],['지붕',state.entries.Health],['밭',state.entries.Harvest]];
  if(state.coastal)return rows.map(([id],i)=>[[3,7,12][i]+' cm',state.entries[id]]);
  if(state.plan)return [['배출 줄이기',Object.values(state.entries).includes('Energy')],['대비',Object.values(state.entries).includes('Heat')],['주민 의견',state.ready]];
  return [['날씨',state.entries.Diary],['기온 자료',n-Number(!!state.entries.Diary)===3],
    ...transitions.map(({to,delta},i)=>['차이 '+(i+1),state.changes[to.id]===delta])];
}

function Lab({quest,mountName,value,change}) {
  const {title,guide,rows,zones}=lessons[quest];
  const state=record(quest,value);
  const logItems=rows.map(([id,label])=>{
    const zone=state.entries[id];
    let result=zone?zones[zone]:'관찰 전';
    if (state.gas) result=gasLog(state,id);
    if (state.pending[id])result='예상 · '+zones[state.pending[id]]+' / '+(state.gas?'탐침으로 확인해요':'수위를 확인해요');
    if (state.plan) result=zone ? result+' · '+(state.plan[id]===planCards[id].report?'의견 확인':'이유 확인 전') : '고르지 않음';
    if (quest==='climate-records' && zone==='Climate') {
      result='10년 평균 '+incheonDecades.find(p=>p.id===id).mean.toFixed(1)+' °C';
    }
    return {label,value:result};
  });
  if (state.coastal) {
    const s=state.coastal;
    logItems.push({label:'전등과 얼음',value:(s.lamp?s.watts+' W':'꺼짐')+' · 남은 양 '+s.ice.map((b,i)=>iceLabels[i]+' '+b.grams.toFixed(1)+' g').join(' / ')});
    const gauge=basinReadings(s);
    logItems.push({label:'육지에서 마을 수조로 들어온 물',value:gauge.volume+' mL · '+gauge.flow});
    logItems.push({label:'민물 비교 컵 · 얼음을 놓았을 때',value:'모형 수위 '+floatingCupLevel(s).toFixed(1)+' cm · 녹은 물 '+s.cupGrams.toFixed(1)+' mL'});
  }
  const summary=observation(quest,state);
  if (summary) logItems.push({label:'조사 결과',value:summary});
  const guideItems=[guide,'놓은 카드는 앞쪽으로 끌어 꺼내요. 손을 떼기 전에 Esc를 누르면 취소해요.',...(lessons[quest].notes??[])];
  if (state.coastal) guideItems.push('민물 컵에 얼음을 띄운 직후와 다 녹은 뒤의 눈금을 비교해요. 뜬 얼음이 밀어낸 물의 부피와 얼음이 녹아 생긴 물의 부피가 같아요.');
  return <Matter3DShell {...{value,change,mountName,loadRuntime,logItems}}
    research={{steps:goals(state,rows),close:'가까이 보기'}} resetLabel="실험대 초기화" ariaLabel={title+' 3D 활동'} defaultHint={climateHint(quest,state)} guideItems={guideItems} loadingText="마을 모형을 준비하고 있어요…"
    activityControls={controls=>{
      const props={state,act:action=>controls.current?.act(action)};
      return <div className="climate-tools">
        {state.coastal && <p>얼음은 한 개씩 어느 쪽이든 옮겨요. 전등 왼쪽 손잡이를 좌우로 끌어 가열 세기를 바꿔요. 컵에는 얼음과 녹은 물을 합쳐 70 g까지 넣어요. 수조에 들어갈 물이 140 mL가 되면 육지 가열이 멈춰요.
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
