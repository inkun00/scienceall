import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g5Term2AUnit3d.js';

const loadRuntime=()=>import('./g5Term2AUnit3dRuntime.js');

const refills={sieve:'시료 다시 담기', layers:'분별 깔때기 다시 채우기',
  'salt-sand':'처음 혼합물로 다시 채우기', 'clean-water':'흙탕물 다시 채우기'};

function Lab({quest,mountName,value,change}) {
  const [title,originalGuide,labels]=lessons[quest];
  const guide=quest==='clean-water'?'여과층을 원하는 순서로 겹쳐 넣고 흙탕물을 부어 보세요.':originalGuide;
  const handling='잡은 채 Alt를 누르고 위아래로 움직이면 높이가 바뀌어요. Q/E 또는 Shift+휠로 통을 기울이거나 꼭지를 조절하세요.';
  const state=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={refills[quest] || quest==='magnet-sort'?[guide,handling]:[guide]}
    logItems={labels.map((label,i)=>({label,value:state.entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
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
