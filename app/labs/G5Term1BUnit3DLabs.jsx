import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, soluteComparisonTolerance, soluteComparisonMinimum } from '../physics/g5Term1BUnit3d.js';

const loadRuntime=()=>import('./g5Term1BUnit3dRuntime.js');

const comparisonNotes={
  dose:`서로 다른 비커에 한 종류씩, 각각 ${soluteComparisonMinimum} g 이상 넣으세요.`,
  mixed:'한 비커에 두 재료가 섞였어요. 비교하려면 처음 자리로 돌아가 한 종류씩 넣으세요.',
  water:'두 비커의 물의 양을 같게 맞추세요.',
  unequal:`두 재료의 양이 달라요. 차이를 ${soluteComparisonTolerance} g 이하로 맞추세요.`,
  pouring:'붓기를 끝내고 알갱이가 물에 들어갈 때까지 기다리세요.',
  stir:'두 비커를 각각 저어 남은 알갱이의 양이 더 이상 변하지 않는지 살펴보세요.',
  ready:'같은 조건에서 비교한 결과예요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,originalGuide,labels]=lessons[quest];
  const pouring=['dissolve','solute-type','temperature','concentration'].includes(quest);
  const guide=quest==='concentration'?'소금을 넣고 주사기로 물을 더해 작은 부표가 뜨는 높이를 비교하세요.':originalGuide;
  const guideItems=[guide];
  if (pouring) guideItems.push('컵을 잡고 Q/E 또는 Shift+휠로 기울이세요. 비커 위로 옮겨도 기울어요. Alt+드래그로 높이를 조절해요.');
  if (quest==='temperature') guideItems.push('비커를 가열판에서 쟁반으로 옮겨 식을 때 생기는 결정을 관찰하세요.');
  const state=record(quest,value);
  const readings=quest==='solute-type' ? [0,1].map(i=>{
    const b=value?.beakers?.[i];
    return {label:i?'오른쪽 비커에 들어간 양':'왼쪽 비커에 들어간 양',value:
      `소금 ${(b?.salt??0).toFixed(1)} g · 설탕 ${(b?.sugar??0).toFixed(1)} g`};
  }).concat({label:'비교 조건',value:comparisonNotes[value?.comparisonStatus]??comparisonNotes.dose}) : [];
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems}
    logItems={[...readings,...labels.map((label,i)=>({label,value:state.entries[i]||'관찰 전'}))]}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {pouring && <button type="button" onClick={()=>controls.current?.refill?.()}>다시 채우기</button>}
      {quest==='concentration' && <button type="button" onClick={()=>controls.current?.rinseBeaker?.()}>비커 비우기</button>}
      {quest==='temperature' && [20,80].map(temp=><button key={temp} type="button"
        onClick={()=>controls.current?.setHeat?.(temp)}>가열판 온도 {temp} °C</button>)}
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
