import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, environments, fossils, grainSizes } from '../physics/g5Term1AUnit3d.js';

const loadRuntime=()=>import('./g5Term1AUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const state=record(quest,value);
  const logItems=labels.map((label,i)=>{
    let result=state.entries[i] || '관찰 전';
    if (!state.entries[i] && quest==='grains' && state.seen[i]) result=grainSizes[i]+' mm · 이름표를 놓으세요';
    if (!state.entries[i] && quest==='clues' && state.dust[i]>=1) result='발굴 완료 · 환경을 선택하세요';
    return {label,value:result};
  });
  return <Matter3DShell {...{value,change,mountName,loadRuntime,logItems}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide]}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {quest==='visibility' && <button type="button" aria-pressed={Boolean(value?.translucent)}
        onClick={()=>controls.current?.toggleBlocker?.()}>{value?.translucent?'반투명 가림판':'불투명 가림판'}</button>}
      {quest==='reflection' && <button type="button" aria-pressed={Boolean(value?.diffuse)}
        onClick={()=>controls.current?.toggleSurface?.()}>{value?.diffuse?'거친 마분지 (난반사)':'평면 거울 (정반사)'}</button>}
      {quest==='refraction' && <>
        <button type="button" onClick={()=>controls.current?.cycleMedium?.()}>
          {['물 n=1.33','아크릴 n=1.50','공기 n=1.00'][value?.medium??0]}</button>
        <button type="button" aria-pressed={Boolean(value?.underwater)} onClick={()=>controls.current?.toggleSide?.()}>
          {value?.underwater?'매질 → 공기 (전반사)':'공기 → 매질'}</button>
      </>}
      {quest==='lens' && <button type="button" aria-pressed={Boolean(value?.concave)}
        onClick={()=>controls.current?.toggleLens?.()}>{value?.concave?'오목 렌즈 (f=-84 cm)':'볼록 렌즈 (f=+84 cm)'}</button>}
      {quest==='clues' && fossils.map((name,i)=><label key={name}>{name}
        <select disabled={state.dust[i]<1 || Boolean(state.entries[i])} value={state.entries[i]}
          onChange={e=>controls.current?.infer(i,e.target.value)}>
          <option value="">옛 환경 추리</option>
          {[environments[2],environments[0],environments[1]].map(env=><option key={env}>{env}</option>)}
        </select>
      </label>)}
    </div>}/>;
}
export const G5StrataDeposition3DLab=props=><Lab {...props} quest="deposition" mountName="mountG5StrataDeposition3D"/>;
export const G5StrataLayers3DLab=props=><Lab {...props} quest="layers" mountName="mountG5StrataLayers3D"/>;
export const G5StrataGrains3DLab=props=><Lab {...props} quest="grains" mountName="mountG5StrataGrains3D"/>;
export const G5StrataMold3DLab=props=><Lab {...props} quest="mold" mountName="mountG5StrataMold3D"/>;
export const G5StrataClues3DLab=props=><Lab {...props} quest="clues" mountName="mountG5StrataClues3D"/>;
export const G5LightVisibility3DLab=props=><Lab {...props} quest="visibility" mountName="mountG5LightVisibility3D"/>;
export const G5LightStraight3DLab=props=><Lab {...props} quest="straight" mountName="mountG5LightStraight3D"/>;
export const G5LightReflection3DLab=props=><Lab {...props} quest="reflection" mountName="mountG5LightReflection3D"/>;
export const G5LightRefraction3DLab=props=><Lab {...props} quest="refraction" mountName="mountG5LightRefraction3D"/>;
export const G5LightLens3DLab=props=><Lab {...props} quest="lens" mountName="mountG5LightLens3D"/>;
