import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term1AUnit3d.js';

const loadRuntime=()=>import('./g6Term1AUnit3dRuntime.js');

const chemistryTips = {
  indicator:'같은 지시약으로 비교해요. 비커 위에서 잠시 멈추거나 스페이스 키를 눌러 방울을 떨어뜨리세요. 끝이 용액에 잠기면 꺼내서 헹구세요.',
  carbonate:'2 g 조각이 약 18초에 반응하는 모형이에요. 조각을 넣은 뒤 풍선 덮개를 씌우고, 덮개를 열 때 저울 눈금이 어떻게 달라지는지 보세요.',
  mixing:'각 용액은 25 mL씩 있어요. 합이 40 mL를 넘으면 회색으로 표시하고 기록을 멈춰요. 비커 헹구기는 용액만 새로 준비해요. 같은 양일 때 초록색이 되는 것은 이 모형의 예예요.',
  'daily-use':'얼룩 위에 세정제를 뿌리고 병을 낮게 잡아 좌우로 문지르세요.',
  acidification:'실험대의 1초는 유입 1시간이에요. 물고기의 활력은 물의 pH로 계산한 예시예요. 실제 생물은 종류와 환경에 따라 다르게 반응해요. 산성화된 호수에 탐침을 담그고 석회석을 넣어 pH와 물고기의 변화를 살펴보세요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,lessonGuide,labels]=lessons[quest];
  const guide=quest==='acidification' ? '두 호수 중 하나에 유입관을 놓고 탐침으로 두 호수의 pH를 비교하세요.' : lessonGuide;
  const handling='기구를 잡고 옮기세요. 잡은 채 Q/E 또는 Shift+휠로 높이를 바꿀 수 있어요. 놓으면 중력에 따라 떨어져요.';
  const guideItems=[guide];
  if (quest==='carbonate') guideItems.push('다른 예도 있어요. 염기성인 묽은 수산화 나트륨 용액은 삶은 달걀흰자 속 단백질과 반응해 표면을 물러지게 해요.');
  if (quest==='braking') guideItems.push('노면을 바꾸면 비교 기록을 비워요. 마찰과 제동 거리는 모형 값이고, 운전자가 반응하는 시간은 생략했어요.');
  if (quest==='speed-gates') guideItems.push('문을 궤도 한가운데에서 잠시 멈춘 뒤 놓으세요. 수레가 기둥에 부딪히면 다시 문을 맞춰요.');
  if (chemistryTips[quest]) {
    guideItems.push(chemistryTips[quest]);
    if (quest!=='mixing') guideItems.push(handling);
  }
  const {entries,legacyEntries,previousControl,ready}=record(quest,value);
  const logItems=labels.map((label,i)=>({label,value:entries[i]?.replace(/ · pH [\d.]+$/, '').replace('활력 지수','모형 활력')||'관찰 전'}));
  if (previousControl) logItems.push({label:'이전 기록 · 물',value:previousControl+' · 새 조각으로 다시 비교해요'});
  if (quest==='indicator' && !ready && entries.every(Boolean))
    logItems.push({label:'다시 비교하기',value:'세 용액에 같은 지시약을 사용하세요.'});
  legacyEntries?.forEach((entry,i)=>{
    const doses=/^산 (\d+) · 염기 (\d+) mL/.exec(entry);
    if (doses && Number(doses[1])+Number(doses[2])>40)
      logItems.push({label:'이전 기록 · '+labels[i],value:doses[0]+' · 넘쳐서 색 비교에서 제외했어요'});
  });
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems}
    logItems={logItems} showLiveReading="below"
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
