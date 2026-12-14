import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, chemistryEntry } from '../physics/g6Term1AUnit3d.js';

const loadRuntime=()=>import('./g6Term1AUnit3dRuntime.js');

const chemistryTips = {
  indicator:'왼쪽 병을 누르면 지시약을 골라 1 mL를 채워요. 자동으로 두면 비커 위에서 멈출 때마다 한 방울(약 0.05 mL)씩 나와요. 오염되면 팁을 오른쪽 헹굼 물에 담그세요. 같은 지시약으로 세 용액을 비교해요.',
  carbonate:'2 g 조각이 모두 잠기면 약 18초에 반응하는 시간 모형이에요. 가운데 주황 단추로 두 비커의 풍선 덮개를 열고 닫아요. 조각을 넣은 다음 덮어야 기체가 모여요.',
  mixing:'각 주사기에는 25 mL가 들어 있어요. 검은 고무 아래는 남은 용액이고 표시창은 꺼낸 양이에요. 피스톤을 잡고 위아래로 끌거나 Q / E로 한 눈금(1 mL)씩 조절해요. 합이 40 mL를 넘으면 기록이 멈춰요. 비커 헹구기는 관찰 기록을 남겨요.',
  'daily-use':'식초는 물때와 반응하고 주방 세제의 계면활성제는 기름을 물로 씻어 내도록 도와요. 한 번에 약 0.05 mL가 나와요. 액체가 닿으면 타일이 젖고 솔이 스친 곳부터 닦여요. 주방 세제는 염기성인 제품을 가정했어요.',
  acidification:'밸브를 누르면 흐름이 바뀌어요. 처음 유입관을 들 때 열리고, 관을 잡고 둘째 손가락을 좌우로 밀거나 방향키로 유량을 바꿔요. 유량 100%에서 1초를 1시간으로 계산해요. 석회석을 직접 넣으면 산성화가 완화돼요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,lessonGuide,labels]=lessons[quest];
  const guide=quest==='acidification' ? '두 호수 중 하나에 유입관을 놓고 탐침으로 두 호수의 pH를 비교하세요.' : lessonGuide;
  const handling='바로 끌어 옮겨요. 잡고 둘째 손가락을 위아래로 밀거나 터치로 1초 누른 뒤 세로로 끌면 높이가 바뀌어요. 마우스로는 잡고 Q / E, Alt+드래그 또는 Shift+휠을 써요.';
  const guideItems=[guide];
  if (quest==='indicator') guideItems.push('오래 머물수록 방울 수가 늘어요. 색은 진하기를 생략한 대표색이에요. 지시약을 바꾸면 새 표본을 써요.');
  if (quest==='mixing') guideItems.push('되당겨도 용액이 돌아오지 않아요. 더 깊이 눌러야 나와요. 같은 농도(0.01 M)인 강산과 강염기의 모형이에요. 같은 양을 섞으면 BTB는 초록색이 돼요. pH와 온도는 계산값이에요.');
  if (quest==='carbonate') guideItems.push('잠긴 만큼 반응해요. 조각을 들어 물에 담그면 밀어낸 물의 무게만큼, 바닥에 놓으면 조각의 무게만큼 저울에 더해져요. 바닥에 대고 더 누르면 가상 손의 추가 힘까지 저울에 반영돼요. 높이 조절로 손잡이의 스프링이 눌리는 정도를 계산하며 실제 기기에서 누르는 힘을 재지는 않아요. 용기와 덮개는 영점 처리했어요. 기체는 22 °C, 1기압에서 모두 모이거나 빠져나간다고 보아요.');
  if (quest==='carbonate') guideItems.push('다른 예도 있어요. 염기성인 묽은 수산화 나트륨 용액은 삶은 달걀흰자 속 단백질과 반응해 표면을 물러지게 해요.');
  if (quest==='braking') guideItems.push('노면을 바꾸면 비교 기록을 비워요. 마찰과 제동 거리는 모형 값이고, 운전자가 반응하는 시간은 생략했어요.');
  if (quest==='braking') guideItems.push('차를 비탈 중간으로 끌어 놓으면 그 지점에서 정지한 상태로 출발해요. 평지 시작부터 차 중심이 멈춘 곳까지 재요. 노면을 비교할 때는 진입 속력도 맞춰요. 젖은 길에서 시험로가 짧다면 마른 길로 돌아가 안전선을 확인하세요.');
  if (quest==='position-time') guideItems.push('왼쪽으로 가면 위치 값이 작아져요. 평균 속력은 되튄 길이까지 더한 이동 거리를 0.5초로 나눠요.');
  if (quest==='compare') guideItems.push('각 모터의 목표 속력은 10~80 cm/s예요. 가속 시간이 있고 완주 시간 차가 0.01초보다 작으면 같은 빠르기로 보아요.');
  if (quest==='speed-gates') guideItems.push('문을 궤도 한가운데에서 잠시 멈춘 뒤 놓으세요. 수레가 기둥에 부딪히면 다시 문을 맞춰요.');
  if (chemistryTips[quest]) {
    guideItems.push(chemistryTips[quest]);
    if (quest!=='mixing') guideItems.push(handling);
    if (quest==='indicator'||quest==='daily-use') guideItems.push('수동 분주를 선택하고 도구를 잡은 채 둘째 손가락을 오른쪽으로 밀거나 스페이스 키로 한 번씩 눌러요.');
    if (quest==='acidification') guideItems.push('탐침은 끝이 물에 잠겨 안정되면 값을 읽어요. 유입이 없었던 호수와 산성수가 들어온 호수를 비교하세요. 모형 활력은 pH에 따른 예시예요. 실제 물고기는 종류와 환경에 따라 달라요.');
    guideItems.push('도구를 잡고 Esc를 누르거나 실험대 밖에서 놓으면 위치가 돌아와요. 이미 나온 액체와 일어난 반응은 남아요. 처음부터 다시 하려면 초기화하세요.');
  }
  const {entries,legacyEntries,previousControl,previousVerdict,flatBrake,previousBrake,ready}=record(quest,value);
  const steps=labels.map((l,i)=>[l,chemistryEntry(quest,i,entries[i])]);
  if(quest==='indicator')steps.push(['같은 지시약',ready]);
  const logItems=labels.map((label,i)=>({label:chemistryTips[quest]&&entries[i]&&!steps[i][1]?label+' · 재측정':label,value:entries[i]?.replace(/ · pH [\d.]+$/, '').replace('활력 지수','모형 활력')||'관찰 전'}));
  if (previousControl) logItems.push({label:'이전 기록 · 물',value:previousControl+' · 새 조각으로 다시 비교해요'});
  if (previousVerdict) logItems.push({label:'이전 판정 · 같은 표시 시간으로 재판정',value:previousVerdict});
  if (flatBrake===false) guideItems.push('이전 제동 모형의 기록이에요. 새 측정을 하면 이전 기록은 따로 두고 평지에서 제동한 결과끼리 비교해요.');
  previousBrake?.forEach((v,i)=>{
    if(v && (flatBrake || v!==entries[i])) logItems.push({label:'이전 제동 모형 · '+labels[i],value:v});
  });
  if (quest==='indicator' && !ready && entries.every(Boolean))
    logItems.push({label:'다시 비교하기',value:'세 용액에 같은 지시약을 사용하세요.'});
  legacyEntries?.forEach((entry,i)=>{
    const doses=/^산 (\d+) · 염기 (\d+) mL/.exec(entry);
    if (doses && Number(doses[1])+Number(doses[2])>40)
      logItems.push({label:'이전 기록 · '+labels[i],value:doses[0]+' · 넘쳐서 색 비교에서 제외했어요'});
  });
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value}} change={save}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems}
    research={chemistryTips[quest]?{steps,close:'가까이 보기'}:undefined}
    logItems={logItems} showLiveReading="below"
    toolbar={controls=><div className="story-controls-row">
      {(quest==='indicator'||quest==='daily-use')&&<button type="button"
        aria-pressed={value?.auto===false} onClick={()=>controls.current?.toggleAuto?.()}>
        {value?.auto===false?'자동 분주로 전환':'수동 분주로 전환'}</button>}
      {quest==='indicator' && <>
        <button type="button" onClick={()=>controls.current?.cycleIndicator?.()}>지시약 · {value?.indicatorName || 'BTB'}</button>
        <button type="button" onClick={()=>controls.current?.squeezeDropper?.()}>방울 떨어뜨리기</button>
        <button type="button" onClick={()=>controls.current?.rinseDropper?.()}>스포이트 헹구기</button>
      </>}
      {quest==='carbonate' && <button type="button" aria-pressed={Boolean(value?.capped)}
        onClick={()=>controls.current?.toggleCap?.()}>풍선 덮개 {value?.capped?'열기':'씌우기'}</button>}
      {quest==='mixing' && <button type="button" onClick={()=>controls.current?.rinseBeaker?.()}>비커 헹구기</button>}
      {quest==='acidification' && <>
        <button type="button" onClick={()=>controls.current?.toggleValve?.()}>유입 밸브 {value?.flow?'닫기':'열기'}</button>
        <button type="button" onClick={()=>controls.current?.addLimestone?.()}>석회석 완충제</button>
      </>}
      {chemistryTips[quest] && quest!=='mixing' && <button type="button" onClick={()=>controls.current?.newTrial?.()}>기록을 두고 새로 시작</button>}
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
