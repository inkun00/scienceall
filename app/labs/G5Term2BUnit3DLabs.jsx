import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record } from '../physics/g5Term2BUnit3d.js';

const loadRuntime=()=>import('./g5Term2BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,originalGuide,labels]=lessons[quest];
  const guide=({
    thermometer:'온도계를 비커 위로 옮긴 뒤 구부가 바닥에서 조금 뜨도록 잡고 눈금을 읽으세요.',
    conduction:'집게를 원하는 칸에 놓고 다른 칸에 탐침을 대세요. 두 막대의 온도와 밀랍이 떨어지는 순서를 비교하세요.',
    insulation:'오른쪽 컵에 띠나 뚜껑을 끼운 뒤 뜨거운 물을 새로 채우세요. 모형에서는 약 7.5초에 실제 5분에 해당하는 변화를 보여 줘요.',
  })[quest]??originalGuide;
  const heat=mountName.startsWith('mountG5Heat');
  const state=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide,heat?'잡을 높이를 정하고 기구를 끌어 옮기세요. 잡은 채 Q/E 키로 내리거나 올릴 수 있어요.':'기구를 앞쪽 빈자리로 옮겨 분리할 수 있어요.']}
    logItems={labels.map((label,i)=>({label,value:state.entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {heat && <label>잡을 높이 <input type="range" min=".08" max=".90" step=".01" defaultValue=".58"
        onChange={e=>controls.current?.setCarryHeight?.(Number(e.target.value))}/></label>}
      {quest==='contact' && <button type="button" onClick={()=>controls.current?.toggleSpacer?.()}>단열 칸막이 끼우기 / 빼기</button>}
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
