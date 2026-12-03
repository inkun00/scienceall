import React, { useCallback, useRef } from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, labelsFor, record } from '../physics/g4Term2AUnit3d.js';

function Lab({quest,mountName,value,change}) {
  const {title,guide}=lessons[quest];
  const {entries}=record(quest,value);
  const fields=useRef(null);
  const loadRuntime=useCallback(async()=>{
    const runtime=await import('./g4Term2AUnit3dRuntime.js');
    return {[mountName]:(canvas,options)=>runtime[mountName](canvas,{
      ...options,onReset:()=>fields.current?.reset()
    })};
  },[mountName]);
  return <Matter3DShell {...{value,change,mountName,loadRuntime}} ariaLabel={title+' 3D 실험대'}
    loadingText="실험대를 준비하고 있어요…" defaultHint={guide} guideItems={[guide]}
    logItems={Object.entries(labelsFor(quest)).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      {quest==='moon-calendar' && <form ref={fields} onSubmit={e=>e.preventDefault()}>
        <label>모형의 음력 날짜 <input type="range" min="1" max="30" defaultValue="1"
          onChange={e=>controls.current?.action('age',Number(e.target.value)-1)}/></label>
        <label>다음 달 관찰일 <select defaultValue="" disabled={Boolean(entries.Plan)}
          onChange={e=>controls.current?.action('date',e.target.value)}>
          <option value="">날짜 선택</option>
          {Array.from({length:29},(_,i)=><option key={i}>음력 {i+1}일</option>)}
        </select></label>
        <label>관찰 시각 <input type="time" disabled={Boolean(entries.Plan)}
          onChange={e=>controls.current?.action('time',e.target.value)}/></label>
      </form>}
      {quest==='planet-map' && <button type="button" onClick={()=>controls.current?.action('compare')}>지구·목성 지름 재기</button>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G4SkyMoonSurface3DLab=props=><Lab {...props} quest="moon-surface" mountName="mountG4SkyMoonSurface3D"/>;
export const G4SkyMoonCalendar3DLab=props=><Lab {...props} quest="moon-calendar" mountName="mountG4SkyMoonCalendar3D"/>;
export const G4SkyPlanetMap3DLab=props=><Lab {...props} quest="planet-map" mountName="mountG4SkyPlanetMap3D"/>;
export const G4SkyPolaris3DLab=props=><Lab {...props} quest="polaris-route" mountName="mountG4SkyPolaris3D"/>;
export const G4EcoComponents3DLab=props=><Lab {...props} quest="pond-components" mountName="mountG4EcoComponents3D"/>;
export const G4EcoRoles3DLab=props=><Lab {...props} quest="pond-roles" mountName="mountG4EcoRoles3D"/>;
export const G4EcoFoodWeb3DLab=props=><Lab {...props} quest="pond-food-web" mountName="mountG4EcoFoodWeb3D"/>;
export const G4EcoProtection3DLab=props=><Lab {...props} quest="pond-protection" mountName="mountG4EcoProtection3D"/>;
