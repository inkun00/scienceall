import React from 'react';
import {Microscope} from './Microscope.jsx';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term1BUnit3d.js';

const loadRuntime=()=>import('./g6Term1BUnit3dRuntime.js');

const notes={
  cells:'세포 그림은 특징을 크게 나타낸 모형이에요. 표본마다 초점이 가장 잘 맞는 자리가 달라요.',
  roots:'각 표본을 담근 시간을 따로 더해 5초씩 비교해요. 꺼내면 그쪽 관찰만 멈춰요. 흡수와 증발로 줄어드는 양은 빠르게 보여 주는 예시예요.',
  stems:'담근 시간만 더해 5초에 60 cm를 오르는 예시예요. 물관 속 물의 이동을 보여 주며 실제 속도는 식물과 환경에 따라 달라요.',
  leaves:'잎에서 나온 수증기가 덮개 안쪽에 물방울로 맺혀요. 각 덮개를 씌운 시간을 따로 더해 5초씩 비교해요. 물방울 수는 예시이고 마르는 과정은 생략했어요.',
  'flower-fruit':'씨방과 밑씨가 자라는 모습을 세 시기의 단면으로 단순하게 나타냈어요.',
  'sun-path':'북위 37도에서 춘분·추분 무렵을 나타냈어요. 막대는 30 cm예요. 태양이 가장 높을 때를 정오로 잡았어요.',
  'star-path':'북극성이 거의 움직이지 않는다고 보고 별이 한 시간에 약 15도씩 도는 모습으로 나타냈어요.',
  'day-night':'적도의 마을에 나란한 햇빛이 비친다고 보았어요. 정면에서 받을 때가 100%예요. 오른쪽으로 끌면 서쪽에서 동쪽으로 자전하고 왼쪽은 되감기예요. 지축 기울기와 대기는 생략했어요.',
  orbit:'북쪽 위에서 본 모형이에요. 궤도를 따라 끌면 한밤중에 태양 반대쪽을 향하는 화살표가 돌아요. 받침의 별자리는 우리나라에서 그 계절 밤에 보기 좋은 예예요. 별의 정확한 방향이나 거리를 표시한 것은 아니에요.',
};

function SectionView({controls}){
  const ref=React.useRef(null);
  React.useLayoutEffect(()=>{
    const scene=controls.current;
    scene?.connectSection(ref.current);
    return ()=>scene?.connectSection(null);
  },[controls]);
  return <figure style={{margin:'12px 0',padding:'12px',border:'1px solid var(--line)',borderRadius:14,background:'#f7f9ef'}}>
    <strong>확대 관찰 · 모형</strong>
    <canvas ref={ref} width={1536} height={448} role="img" hidden
      style={{marginTop:8,width:'100%',height:'auto',borderRadius:10}} />
    <figcaption style={{fontSize:'.94rem',lineHeight:1.55}}/>
  </figure>;
}

function Lab({quest,mountName,value,change}) {
  const opener=React.useRef(null);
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
    activityControls={quest==='cells'?controls=><Microscope controls={controls} opener={opener}/>:['stems','flower-fruit'].includes(quest)
      ? controls=><SectionView controls={controls}/> : undefined}
    toolbar={controls=><div className="story-controls-row">
      {quest==='cells'&&<button type="button" onClick={()=>opener.current?.()}>접안렌즈 보기</button>}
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
