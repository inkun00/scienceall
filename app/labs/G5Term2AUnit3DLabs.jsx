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
  const handling='통을 붓는 곳 옆에 대면 자동으로 기울어요. 기구를 잡은 채 다른 손으로 높이·기울기 칸을 밀어 직접 조절해요. 컴퓨터에서는 Alt를 누르고 위아래로 움직이면 높이가 바뀌어요. Q/E 또는 Shift+휠로 통을 기울이거나 꼭지를 조절하세요.';
  const state=record(quest,value);
  const accepted=state.entries.filter(Boolean).length;
  return <Matter3DShell {...{mountName,loadRuntime,value}}
    change={mixtures ? next=>change(current=>({...next,tools:current?.tools})) : change}
    focusStatus={quest==='magnet-sort' && <>
      <b>현재 인정 {accepted}/{labels.length}</b>
      <span>{accepted===labels.length?'철을 모두 모았어요. 관찰 결과를 설명해요.':'자석에 철을 붙여 오른쪽 수거함 위에 놓아요.'}</span>
    </>}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide} guideItems={mixtures?[guide,handling]:[guide]}
    activityControls={mixtures?undefined:()=> <div className="weather-note">
      <p>{notes[quest]} 변화 속도와 수치는 학습용 모형이에요. 두 손가락을 벌려 확대해요.</p>
      {state.legacy.some(Boolean) && <details><summary>이전 모형의 기록 · 새 비교에서 제외</summary>
        {state.legacy.map((text,i)=>text && <p key={i}>{quest==='station'?labels[i]+' · ':quest==='pressure-map'?['서쪽 · ','동쪽 · '][i]:''}{text}</p>)}
      </details>}
    </div>}
    logItems={labels.map((label,i)=>({label:quest==='sieve'||quest==='clean-water'?label+' · 비교 기록':label,value:state.entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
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
        다른 손으로 ↕ 높이{quest!=='magnet-sort' && ' · ↔ 기울기'}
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
