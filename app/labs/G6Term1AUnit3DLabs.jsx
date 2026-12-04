import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term1AUnit3d.js';

const loadRuntime=()=>import('./g6Term1AUnit3dRuntime.js');

const chemistryTips = {
  indicator:'비커 위에서 잠시 멈추거나 스페이스 키를 눌러 방울을 떨어뜨리세요. 끝이 용액에 잠기면 꺼내서 헹구세요.',
  carbonate:'조각을 넣은 뒤 풍선 덮개를 씌우고, 덮개를 열 때 저울 눈금이 어떻게 달라지는지 보세요.',
  mixing:'피스톤을 올려 다시 채울 수 있어요. 비커에 들어간 용액을 비우려면 비커 헹구기를 누르세요.',
  'daily-use':'얼룩 위에 세정제를 뿌리고 병을 낮게 잡아 좌우로 문지르세요.',
  acidification:'산성화된 호수에 탐침을 담그고 석회석을 넣어 pH와 물고기의 변화를 살펴보세요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,lessonGuide,labels]=lessons[quest];
  const guide=quest==='acidification' ? '두 호수 중 하나에 유입관을 놓고 탐침으로 두 호수의 pH를 비교하세요.' : lessonGuide;
  const handling='기구를 잡고 옮기세요. 잡은 채 Q/E 또는 Shift+휠로 높이를 바꿀 수 있어요. 놓으면 중력에 따라 떨어져요.';
  const guideItems=[guide];
  if (chemistryTips[quest]) {
    guideItems.push(chemistryTips[quest]);
    if (quest!=='mixing') guideItems.push(handling);
  }
  const {entries}=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems}
    logItems={labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      {quest==='indicator' && <>
        <button type="button" onClick={()=>controls.current?.cycleIndicator?.()}>지시약 · {value?.indicatorName || 'BTB'}</button>
        <button type="button" onClick={()=>controls.current?.squeezeDropper?.()}>방울 떨어뜨리기</button>
        <button type="button" onClick={()=>controls.current?.rinseDropper?.()}>스포이트 헹구기</button>
      </>}
      {quest==='carbonate' && <button type="button" aria-pressed={Boolean(value?.capped)}
        onClick={()=>controls.current?.toggleCap?.()}>풍선 덮개 {value?.capped?'열기':'씌우기'}</button>}
      {quest==='mixing' && <button type="button" onClick={()=>controls.current?.rinseBeaker?.()}>비커 헹구기</button>}
      {quest==='acidification' && <button type="button" onClick={()=>controls.current?.addLimestone?.()}>석회석 완충제</button>}
      {(quest==='position-time' || quest==='speed-gates') &&
        <button type="button" onClick={()=>controls.current?.pushCart?.()}>수레 밀기</button>}
      {quest==='compare' && ['A','B'].map((name,i)=><React.Fragment key={name}>
        {[-10,10].map(delta=><button type="button" key={delta}
          onClick={()=>controls.current?.adjustSpeed(i,delta)}>{name} {delta>0?'+':''}{delta} cm/s</button>)}
      </React.Fragment>)}
      {quest==='braking' && <>
        <button type="button" onClick={()=>controls.current?.chooseHeight(0)}>낮은 받침 14 cm</button>
        <button type="button" onClick={()=>controls.current?.chooseHeight(1)}>높은 받침 32 cm</button>
        <button type="button" aria-pressed={Boolean(value?.wet)}
          onClick={()=>controls.current?.toggleSurface?.()}>{value?.wet?'젖은 노면 (μ=0.12)':'마른 노면 (μ=0.25)'}</button>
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
