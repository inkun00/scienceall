import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record,rodReading,resourceNotes,heatNotes } from '../physics/g5Term2BUnit3d.js';

const loadRuntime=()=>import('./g5Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,originalGuide,labels]=lessons[quest];
  const guide=({
    thermometer:'온도계를 비커 위로 옮기고 잡은 채 Q 또는 둘째 손가락으로 내려요. 빨간 구부가 바닥에 닿지 않게 물속에 담근 뒤 눈금이 멈출 때까지 들고 있어요.',
    contact:'두 물통을 낮게 잡고 옆면을 밀어 붙이세요. 가장자리에서 눌러 유지하면 어떻게 될까요? 단열 칸막이를 끼운 조건도 살펴요.',
    conduction:'22 °C 막대에서 집게와 탐침을 다른 칸에 놓아요. 두 막대에서 각각 같은 칸을 쓰세요. 집게를 댄 지 5초에 비교하고, 다른 때도 직접 기록할 수 있어요.',
    insulation:'중앙 펌프의 주황 단추로 물을 넣고 5분을 관찰해요. 작동 중 다시 누르면 멈추고 이어서 채울 수 있어요. 오른쪽 컵에 띠나 뚜껑을 끼운 조건과 그대로 둔 조건을 각각 새 물로 비교해요.',
  })[quest]??originalGuide;
  const heat=mountName.startsWith('mountG5Heat');
  const state=record(quest,value);
  const steps=labels.map((l,i)=>[l,!!state.entries[i]]);
  if(quest==='conduction')steps.push(['칸 일치',state.ready]);
  const heatGuide='잡고 둘째 손가락을 위아래로 움직여 높이를 바꿔요. PC에서는 Q/E, Alt+드래그 또는 Shift+휠을 써요. Esc로 위치를 되돌려도 이미 전해진 열은 남아요.';
  const setting=quest==='conduction'?'집게 온도':quest==='heat-paths'?'가열판 세기':null;
  const resourceGuide={
    'resource-stocks':'다이얼을 좌우로 밀어 5~20 W로 바꿔요. 플러그를 뽑아 다시 꽂으면 남은 연료로 출력을 다시 비교할 수 있어요.',
    'renewable-site':'발전판을 잡고 둘째 손가락을 좌우로 밀거나 PC에서 Shift+Q/E로 돌려요. 주황 다이얼을 좌우로 밀면 풍속을 바꿀 수 있어요.',
    reuse:'작동 단추를 눌러 연속 투입을 멈추고 옆 단추로 한 상자씩 만들 수 있어요. 목재 통에 든 막대 한 쌍이 상자 한 개 분량이에요.',
    'efficient-home':'소켓 위의 전구를 누를 때마다 반 바퀴씩 조여요. 잡고 둘째 손가락을 좌우로 밀거나 Shift+Q/E로 조이고 풀 수 있어요. 다 풀어야 빼낼 수 있어요.',
  }[quest];
  const detailed=heat?[guide,heatGuide,...(setting?['잡고 둘째 손가락을 좌우로 밀거나 Shift+Q/E로 '+setting+'를 바꿔요.']:[]),
    heatNotes[quest],'표시한 수치와 시간은 비교용 모형 값이에요.']:[guide,resourceGuide,
    '잡은 채 둘째 손가락을 위아래로 움직이거나 PC에서 Q/E, Alt+드래그, Shift+휠로 높이를 바꿔요. 놓기 전에는 시간이 멈춰요. Esc로 취소하고 앞줄로 옮겨 분리해요.',
    resourceNotes[quest],'처음 자리로 돌아가면 기구·시점과 이 활동의 관찰 기록이 초기화돼요.'];
  const logItems=labels.map((label,i)=>({label,value:state.entries[i]||'관찰 전'}));
  if (!heat) state.legacy.forEach((entry,i)=>logItems.push({label:'이전 기록 '+(i+1)+' · 조건 미확인',value:entry}));
  if (quest==='conduction') {
    if (!state.ready && state.entries.every(Boolean))
      logItems.push({label:'비교 보류',value:'집게와 탐침의 칸을 각각 맞춰 다시 재세요.'});
    state.samples.forEach((a,i)=>{
      const reading=rodReading(a);
      if (reading!==state.entries[a.row])
        logItems.push({label:'탐색 '+(i+1)+' · '+(a.row?'나무':'구리'),value:reading});
    });
    state.legacy.forEach((entry,i)=>logItems.push({label:'이전 기록 '+(i+1)+' · 시간 미확인',value:entry}));
  }
  return <Matter3DShell {...{mountName,loadRuntime,value}}
    change={heat ? next=>change(current=>({...next,tools:current?.tools})) : change}
    research={{steps,close:'가까이 보기'}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={detailed}
    showLiveReading="below" logItems={logItems}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {['resource-stocks','renewable-site'].includes(quest) && <button type="button" onClick={()=>controls.current?.changeSky()}>낮 / 밤 바꾸기</button>}
      {quest==='renewable-site' && <button type="button" onClick={()=>controls.current?.turnPanel()}>발전판 반 바퀴 돌리기</button>}
      {quest==='reuse' && <button type="button" onClick={()=>controls.current?.newOrder()}>기록을 두고 새 주문</button>}
      {quest==='efficient-home' && <button type="button" onClick={()=>controls.current?.switchLights()}>두 전구 전원 켜기 / 끄기</button>}
      {!heat && ['renewable-site','resource-stocks'].includes(quest) &&
        <button type="button" onClick={()=>controls.current?.reference()}>기준 조건으로</button>}
      {quest==='reuse' && <>
        <button type="button" onClick={()=>controls.current?.runFeed()}>연속 투입 / 멈춤</button>
        <button type="button" onClick={()=>controls.current?.singleFeed()}>한 상자 투입</button>
      </>}
      <label>잡을 높이 <input type="range" min=".08" max=".90" step=".01" defaultValue=".58"
        onChange={e=>controls.current?.setCarryHeight?.(Number(e.target.value))}/></label>
      {quest==='conduction' && <>
        <button type="button" onClick={()=>controls.current?.saveReading?.()}>지금 온도 기록</button>
        <button type="button" onClick={()=>controls.current?.restartRods?.()}>기록을 두고 막대 식히기</button>
      </>}
      {quest==='heat-paths' && <>
        <button type="button" aria-pressed={Boolean(value?.lampPowered)} onClick={()=>controls.current?.toggleLamp?.()}>열등 전원</button>
        <button type="button" onClick={()=>controls.current?.toggleShieldType?.()}>가림판 · 불투명 / 유리</button>
      </>}
      {quest==='insulation' && <button type="button" onClick={()=>controls.current?.refillHotWater?.()}>70 °C 뜨거운 물 새로 채우기</button>}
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
