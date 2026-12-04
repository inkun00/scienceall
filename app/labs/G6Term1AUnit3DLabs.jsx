import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term1AUnit3d.js';

const loadRuntime=()=>import('./g6Term1AUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide]}
    logItems={labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      {quest==='compare' && ['A','B'].map((name,i)=><React.Fragment key={name}>
        {[-10,10].map(delta=><button type="button" key={delta}
          onClick={()=>controls.current?.adjustSpeed(i,delta)}>{name} {delta>0?'+':''}{delta} cm/s</button>)}
      </React.Fragment>)}
      {quest==='braking' && <>
        <button type="button" onClick={()=>controls.current?.chooseHeight(0)}>낮은 받침 14 cm</button>
        <button type="button" onClick={()=>controls.current?.chooseHeight(1)}>높은 받침 32 cm</button>
        <button type="button" onClick={()=>controls.current?.launchBrake()}>차 놓기</button>
      </>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G6AcidIndicator3DLab=props=><Lab {...props} quest="indicator" mountName="mountG6AcidIndicator3D"/>;
export const G6AcidCarbonate3DLab=props=><Lab {...props} quest="carbonate" mountName="mountG6AcidCarbonate3D"/>;
export const G6AcidMixing3DLab=props=><Lab {...props} quest="mixing" mountName="mountG6AcidMixing3D"/>;
export const G6AcidDailyUse3DLab=props=><Lab {...props} quest="daily-use" mountName="mountG6AcidDailyUse3D"/>;
export const G6AcidLake3DLab=props=><Lab {...props} quest="acidification" mountName="mountG6AcidLake3D"/>;
export const G6MotionPosTime3DLab=props=><Lab {...props} quest="position-time" mountName="mountG6MotionPosTime3D"/>;
export const G6MotionGates3DLab=props=><Lab {...props} quest="speed-gates" mountName="mountG6MotionGates3D"/>;
export const G6MotionCompare3DLab=props=><Lab {...props} quest="compare" mountName="mountG6MotionCompare3D"/>;
export const G6MotionBraking3DLab=props=><Lab {...props} quest="braking" mountName="mountG6MotionBraking3D"/>;
