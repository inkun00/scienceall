import { notes } from '../physics/g5Weather.js';
import React from 'react';
import './g5-mixtures.css';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g5Term2AUnit3d.js';

const loadRuntime=()=>import('./g5Term2AUnit3dRuntime.js');

const refills={sieve:'시료 다시 담기', 'magnet-sort':'조각 다시 담기', layers:'분별 깔때기 다시 채우기',
  'salt-sand':'처음 혼합물로 다시 채우기', 'clean-water':'흙탕물 다시 채우기'};

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const touch=React.useRef(null);
  const mixtures=!!refills[quest];
  const [assist,setAssist]=React.useState(false);
  const pouring=['sieve','salt-sand','clean-water'].includes(quest);
  const handling='기구를 잡고 둘째 손가락을 위아래로 밀거나 PC에서 Alt+드래그, Shift+Q/E로 높이를 바꿔요. 둘째 손가락을 좌우로 밀거나 Shift+드래그, Q/E, Shift+휠로 '+(quest==='magnet-sort'?'안쪽 자석을 올리고 내려요.':'기울기나 손잡이를 조절해요.')+' Esc로 잡기를 취소해요.';
  const details={
    sieve:'알갱이의 크기와 구멍 차이를 크게 보여 줘요. 밀리면 체를 가볍게 흔들어 보세요.',
    'magnet-sort':'당기는 힘은 거리와 접촉에 따라 달라지는 모형이에요. 철을 손으로 옮기면 자석 운반 기록은 남지 않아요.',
    layers:'부피와 액체의 높이로 흐르는 양을 계산해요. 윗마개를 끼우면 공기가 들어가지 못해 흐름이 멈춰요. 공기 방울과 벽에 붙는 작은 방울은 생략했어요.',
    'salt-sand':'물 50 g과 소금 8 g, 모래 12 g을 써요. 가열과 증발을 빠르게 보여 줘요. 물은 100 °C에서 끓고 실온에서도 천천히 증발하는 모형이에요.',
    'clean-water':'통 속 물이 줄면 느리게 나와요. 탁도와 거르는 시간은 비교를 위한 모형 값이에요. 맑아도 마시지 마세요.'
  };
  const state=record(quest,value);
  const weatherSteps={
    station:['나무 그늘','운동장','강가'],
    'dew-fog-cloud':['마른 뚜껑','이슬','안개','구름'],
    'pressure-map':['서쪽 맑음','서쪽 구름','동쪽 맑음','동쪽 구름'],
    'sea-breeze':['해풍','육풍']
  };
  const setting={
    station:'설치한 기구의 높이',
    'dew-fog-cloud':'냉각팩의 세기와 스펀지의 수분',
    'pressure-map':'피스톤의 팽창·압축과 스펀지의 수분',
    'sea-breeze':'열등의 세기'
  }[quest];
  const weatherGuide='기구를 잡고 둘째 손가락을 위아래로 밀어 '+setting+'을 조절해요. PC에서는 잡은 채 Q/E, Shift+휠이나 Shift+드래그를 써요. Esc로 취소해요.';
  const steps=mixtures?labels.map((name,i)=>[name,!!state.entries[i]]):
    weatherSteps[quest].map((name,i)=>[name,!!state.samples[i]]);
  return <Matter3DShell {...{mountName,loadRuntime,value}}
    change={mixtures ? next=>change(current=>({...next,tools:current?.tools})) : change}
    research={{steps,close:'가까이 보기'}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide} guideItems={mixtures?[guide,handling,...(pouring?['입구가 받는 곳 위에 오도록 옮겨요. 한 손으로 부으려면 기울임 도움을 켜세요.']:[]),details[quest]]:[guide,weatherGuide,notes[quest]]}
    activityControls={mixtures?undefined:()=> <div className="weather-note">
      <p>{notes[quest]} 변화 속도와 수치는 학습용 모형이에요. 두 손가락을 벌려 확대해요.</p>
      {state.legacy.some(Boolean) && <details><summary>이전 모형의 기록 · 새 비교에서 제외</summary>
        {state.legacy.map((text,i)=>text && <p key={i}>{quest==='station'?labels[i]+' · ':quest==='pressure-map'?['서쪽 · ','동쪽 · '][i]:''}{text}</p>)}
      </details>}
    </div>}
    logItems={labels.map((label,i)=>({label:quest==='sieve'||quest==='clean-water'?label+' · 비교 기록':label,value:state.entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {pouring && <button type="button" aria-pressed={assist} onClick={()=>{
        setAssist(!assist);controls.current?.setAssist?.(!assist);
      }}>기울임 도움 {assist?'켜짐':'꺼짐'}</button>}
      {mixtures && <button type="button" className="mixtures-adjust"
        onPointerDown={e=>{
          touch.current={x:e.clientX,y:e.clientY};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          controls.current?.adjust(e.clientX-touch.current.x,e.clientY-touch.current.y);
          touch.current={x:e.clientX,y:e.clientY};
        }}>
        다른 손으로 ↕ 높이{quest==='magnet-sort'?' · ↔ 자석':' · ↔ 기울기'}
      </button>}
      {quest==='layers' && <button type="button" onClick={()=>controls.current?.toggleValve?.()}>꼭지 열기 / 닫기</button>}
      {refills[quest] && <button type="button" onClick={()=>controls.current?.refill?.()}>{refills[quest]}</button>}
    </div>}/>;
}

export const G5MixSieve3DLab=props=><Lab {...props} quest="sieve" mountName="mountG5MixSieve3D"/>;
export const G5MixMagnet3DLab=props=><Lab {...props} quest="magnet-sort" mountName="mountG5MixMagnet3D"/>;
export const G5MixLayers3DLab=props=><Lab {...props} quest="layers" mountName="mountG5MixLayers3D"/>;
export const G5MixSaltSand3DLab=props=><Lab {...props} quest="salt-sand" mountName="mountG5MixSaltSand3D"/>;
export const G5MixCleanWater3DLab=props=><Lab {...props} quest="clean-water" mountName="mountG5MixCleanWater3D"/>;
export const G5WxStation3DLab=props=><Lab {...props} quest="station" mountName="mountG5WxStation3D"/>;
export const G5WxDewFogCloud3DLab=props=><Lab {...props} quest="dew-fog-cloud" mountName="mountG5WxDewFogCloud3D"/>;
export const G5WxSeaBreeze3DLab=props=><Lab {...props} quest="sea-breeze" mountName="mountG5WxSeaBreeze3D"/>;
export const G5WxPressureMap3DLab=props=><Lab {...props} quest="pressure-map" mountName="mountG5WxPressureMap3D"/>;
