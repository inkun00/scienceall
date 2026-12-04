import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g5Term2AUnit3d.js';

const loadRuntime=()=>import('./g5Term2AUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const state=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide]}
    logItems={labels.map((label,i)=>({label,value:state.entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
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
