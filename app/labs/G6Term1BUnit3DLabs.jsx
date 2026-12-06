import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term1BUnit3d.js';

const loadRuntime=()=>import('./g6Term1BUnit3dRuntime.js');

const notes={
  cells:'세포 그림은 특징을 크게 나타낸 모형이에요. 표본마다 초점이 가장 잘 맞는 자리가 달라요.',
  roots:'두 표본이 모두 물에 닿은 뒤의 변화를 5초로 줄였어요. 물의 양은 예시이고, 증발로도 조금 줄어요.',
  stems:'색 물이 줄기 끝까지 오르는 시간을 5초로 줄였어요. 실제 속도는 식물과 환경에 따라 달라요.',
  leaves:'두 덮개를 씌운 뒤 5초 동안 변화를 빠르게 보여 줘요. 물방울의 수는 예시예요.',
  'flower-fruit':'씨방과 밑씨가 자라는 모습을 세 시기의 단면으로 단순하게 나타냈어요.',
  'sun-path':'북위 37도에서 춘분·추분 무렵을 나타냈어요. 막대는 30 cm예요. 태양이 가장 높을 때를 정오로 잡았어요.',
  'star-path':'북극성이 거의 움직이지 않는다고 보고 별이 한 시간에 약 15도씩 도는 모습으로 나타냈어요.',
  'day-night':'마을에 빛이 비치는 정도를 숫자로 나타냈어요. 구름이나 대기의 영향은 생략했어요.',
  orbit:'계절별로 한밤중에 볼 수 있는 별자리의 예예요. 크기와 거리는 실제 비율과 달라요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries,legacyEntries}=record(quest,value);
  const logItems=labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}));
  legacyEntries?.forEach((entry,i)=>{
    if (entry) logItems.push({label:'이전 모형 · '+labels[i],value:entry+' · 바뀐 모형에서 다시 비교해요'});
  });
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide,notes[quest]]}
    logItems={logItems} showLiveReading="below"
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
