import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2BUnit3d.js';

const loadRuntime=()=>import('./g6Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide]}
    logItems={labels.map((label,i)=>({label,value:entries[i] || '관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {quest==='series' && <button type="button" onClick={()=>controls.current?.flipCell?.()}>전지 방향 뒤집기 (±)</button>}
      {quest==='electromagnet' && <>
        <button type="button" onClick={()=>controls.current?.togglePower()}>전원 켜기 / 끄기</button>
        <button type="button" onClick={()=>controls.current?.toggleTurns()}>30회 / 60회 전환</button>
        <button type="button" onClick={()=>controls.current?.flipPolarity?.()}>전지 극성 반전 (±)</button>
      </>}
      {quest==='efficient' && <button type="button" onClick={()=>controls.current?.togglePlug()}>TV 플러그 뽑기 / 꽂기</button>}
      {quest==='rain-design' && <button type="button" onClick={()=>controls.current?.startRain()}>비 30 L 내리기</button>}
    </div>}/>;
}

export const G6ElecLoop3DLab=props=><Lab {...props} quest="closed-loop" mountName="mountG6ElecLoop3D"/>;
export const G6ElecConductor3DLab=props=><Lab {...props} quest="conductor" mountName="mountG6ElecConductor3D"/>;
export const G6ElecSeries3DLab=props=><Lab {...props} quest="series" mountName="mountG6ElecSeries3D"/>;
export const G6ElecMagnet3DLab=props=><Lab {...props} quest="electromagnet" mountName="mountG6ElecMagnet3D"/>;
export const G6ElecEfficient3DLab=props=><Lab {...props} quest="efficient" mountName="mountG6ElecEfficient3D"/>;
export const G6CareerHeat3DLab=props=><Lab {...props} quest="heat-survey" mountName="mountG6CareerHeat3D"/>;
export const G6CareerRain3DLab=props=><Lab {...props} quest="rain-design" mountName="mountG6CareerRain3D"/>;
export const G6CareerTools3DLab=props=><Lab {...props} quest="job-tools" mountName="mountG6CareerTools3D"/>;
export const G6CareerPlan3DLab=props=><Lab {...props} quest="career-plan" mountName="mountG6CareerPlan3D"/>;
