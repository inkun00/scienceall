import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g5Term1BUnit3d.js';

const loadRuntime=()=>import('./g5Term1BUnit3dRuntime.js');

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

export const G5SolDissolve3DLab=props=><Lab {...props} quest="dissolve" mountName="mountG5SolDissolve3D"/>;
export const G5SolType3DLab=props=><Lab {...props} quest="solute-type" mountName="mountG5SolType3D"/>;
export const G5SolTemp3DLab=props=><Lab {...props} quest="temperature" mountName="mountG5SolTemp3D"/>;
export const G5SolConc3DLab=props=><Lab {...props} quest="concentration" mountName="mountG5SolConc3D"/>;
export const G5SolCompare3DLab=props=><Lab {...props} quest="compare" mountName="mountG5SolCompare3D"/>;
export const G5BodyMuscles3DLab=props=><Lab {...props} quest="muscles" mountName="mountG5BodyMuscles3D"/>;
export const G5BodyDigestion3DLab=props=><Lab {...props} quest="digestion" mountName="mountG5BodyDigestion3D"/>;
export const G5BodyBreathing3DLab=props=><Lab {...props} quest="breathing" mountName="mountG5BodyBreathing3D"/>;
export const G5BodyCirculation3DLab=props=><Lab {...props} quest="circulation" mountName="mountG5BodyCirculation3D"/>;
export const G5BodyExcretion3DLab=props=><Lab {...props} quest="excretion" mountName="mountG5BodyExcretion3D"/>;
