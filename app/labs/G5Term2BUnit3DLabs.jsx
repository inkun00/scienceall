import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record } from '../physics/g5Term2BUnit3d.js';

const loadRuntime=()=>import('./g5Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const state=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide,'기구를 앞쪽 빈자리로 옮겨 분리할 수 있어요.']}
    logItems={labels.map((label,i)=>({label,value:state.entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G5HeatThermometer3DLab=props=><Lab {...props} quest="thermometer" mountName="mountG5HeatThermometer3D"/>;
export const G5HeatContact3DLab=props=><Lab {...props} quest="contact" mountName="mountG5HeatContact3D"/>;
export const G5HeatConduction3DLab=props=><Lab {...props} quest="conduction" mountName="mountG5HeatConduction3D"/>;
export const G5HeatPaths3DLab=props=><Lab {...props} quest="heat-paths" mountName="mountG5HeatPaths3D"/>;
export const G5HeatInsulation3DLab=props=><Lab {...props} quest="insulation" mountName="mountG5HeatInsulation3D"/>;
export const G5ResStocks3DLab=props=><Lab {...props} quest="resource-stocks" mountName="mountG5ResStocks3D"/>;
export const G5ResSite3DLab=props=><Lab {...props} quest="renewable-site" mountName="mountG5ResSite3D"/>;
export const G5ResReuse3DLab=props=><Lab {...props} quest="reuse" mountName="mountG5ResReuse3D"/>;
export const G5ResEfficient3DLab=props=><Lab {...props} quest="efficient-home" mountName="mountG5ResEfficient3D"/>;
