import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2AUnit3d.js';

const loadRuntime=()=>import('./g6Term2AUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide]}
    logItems={labels.map((label,i)=>({label,value:entries[i] || '관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {quest==='oxygen-cover' && <>
        <button type="button" onClick={()=>controls.current?.toggleGap()}>덮개 살짝 들기 / 내리기</button>
        <button type="button" onClick={()=>controls.current?.freshTrial()}>새 촛불로 다시 관찰</button>
      </>}
    </div>}/>;
}

export const G6SeasonShadow3DLab=props=><Lab {...props} quest="solar-shadow" mountName="mountG6SeasonShadow3D"/>;
export const G6SeasonDaylength3DLab=props=><Lab {...props} quest="daylength" mountName="mountG6SeasonDaylength3D"/>;
export const G6SeasonHeating3DLab=props=><Lab {...props} quest="heating-angle" mountName="mountG6SeasonHeating3D"/>;
export const G6SeasonAxis3DLab=props=><Lab {...props} quest="axis-tilt" mountName="mountG6SeasonAxis3D"/>;
export const G6CombChange3DLab=props=><Lab {...props} quest="material-change" mountName="mountG6CombChange3D"/>;
export const G6CombOxygen3DLab=props=><Lab {...props} quest="oxygen-cover" mountName="mountG6CombOxygen3D"/>;
export const G6CombProducts3DLab=props=><Lab {...props} quest="products" mountName="mountG6CombProducts3D"/>;
export const G6CombImpact3DLab=props=><Lab {...props} quest="air-impact" mountName="mountG6CombImpact3D"/>;
