import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record,rodReading,resourceNotes } from '../physics/g5Term2BUnit3d.js';

const loadRuntime=()=>import('./g5Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,originalGuide,labels]=lessons[quest];
  const guide=({
    thermometer:'온도계를 비커에 내려놓으세요. 잡을 높이를 낮춘 뒤 다시 잡아 구부가 물에 잠기고 바닥에서 조금 뜬 채 눈금이 멈출 때까지 기다리세요.',
    contact:'두 물통 사이에 단열 칸막이를 끌어 놓고 밀어 보세요. 칸막이를 빼고 물통 옆면을 맞댄 채 온도 변화를 관찰하세요.',
    conduction:'두 막대는 22 °C에서 시작해요. 집게가 닿은 칸은 80 °C로 유지돼요. 왼쪽부터 1~15번이에요. 연속 5초에 자동 기록해요. 늦게 재거나 다시 가열한 값은 탐색 기록에 남아요.',
    insulation:'오른쪽 컵에 띠나 뚜껑을 끼운 뒤 물을 새로 채우세요. 약 7.5초 동안 조건을 유지하면 모형 5분의 온도를 기록해요.',
  })[quest]??originalGuide;
  const heat=mountName.startsWith('mountG5Heat');
  const state=record(quest,value);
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
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={heat?guide:resourceNotes[quest]} guideItems={[guide,heat?'잡을 높이를 정하고 기구를 끌어 옮기세요. 잡은 채 Q/E 키로 내리거나 올릴 수 있어요. 온도와 시간은 모형에서 계산한 값이에요.':'손가락이나 마우스를 놓을 자리 위에서 떼세요. 앞줄로 옮기면 분리돼요. 두 손가락으로 벌려 확대해요. 처음 자리로 돌아가면 관찰 기록도 지워져요.']}
    showLiveReading="below" logItems={logItems}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {['resource-stocks','renewable-site'].includes(quest) && <button type="button" onClick={()=>controls.current?.changeSky()}>낮 / 밤 바꾸기</button>}
      {quest==='renewable-site' && <button type="button" onClick={()=>controls.current?.turnPanel()}>발전판 반 바퀴 돌리기</button>}
      {quest==='reuse' && <button type="button" onClick={()=>controls.current?.newOrder()}>기록을 두고 새 주문</button>}
      {quest==='efficient-home' && <button type="button" onClick={()=>controls.current?.switchLights()}>두 전구 전원 켜기 / 끄기</button>}
      {heat && <label>잡을 높이 <input type="range" min=".08" max=".90" step=".01" defaultValue=".58"
        onChange={e=>controls.current?.setCarryHeight?.(Number(e.target.value))}/></label>}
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
