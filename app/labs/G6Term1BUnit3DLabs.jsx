import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term1BUnit3d.js';

const loadRuntime=()=>import('./g6Term1BUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide]}
    logItems={labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G6PlantCells3DLab=props=><Lab {...props} quest="cells" mountName="mountG6PlantCells3D"/>;
export const G6PlantRoots3DLab=props=><Lab {...props} quest="roots" mountName="mountG6PlantRoots3D"/>;
export const G6PlantStems3DLab=props=><Lab {...props} quest="stems" mountName="mountG6PlantStems3D"/>;
export const G6PlantLeaves3DLab=props=><Lab {...props} quest="leaves" mountName="mountG6PlantLeaves3D"/>;
export const G6PlantFlower3DLab=props=><Lab {...props} quest="flower-fruit" mountName="mountG6PlantFlower3D"/>;
export const G6EarthSunPath3DLab=props=><Lab {...props} quest="sun-path" mountName="mountG6EarthSunPath3D"/>;
export const G6EarthStarPath3DLab=props=><Lab {...props} quest="star-path" mountName="mountG6EarthStarPath3D"/>;
export const G6EarthDayNight3DLab=props=><Lab {...props} quest="day-night" mountName="mountG6EarthDayNight3D"/>;
export const G6EarthOrbit3DLab=props=><Lab {...props} quest="orbit" mountName="mountG6EarthOrbit3D"/>;
