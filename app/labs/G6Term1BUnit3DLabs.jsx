import React from 'react';
import {Microscope} from './Microscope.jsx';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, isPlant, plantEntry } from '../physics/g6Term1BUnit3d.js';

const loadRuntime=()=>import('./g6Term1BUnit3dRuntime.js');

const notes={
  cells:'재물대에서 슬라이드를 빼고 다른 표본으로 바꿔요. 회전판은 누르거나 끌어서 대물렌즈를 바꿔요. 접안렌즈 10배와 함께 40·100·400배로 봐요. 관찰한 것 중 가장 높은 배율의 기록을 남겨요. 염색한 양파와 잎 뒷면을 확대한 모형이에요.',
  roots:'두 컵에 표본을 바꿔 넣을 수 있어요. 컵마다 100 mL에서 시작해요. 5초를 6시간으로 보고 뿌리가 드러나면 흡수로 35 mL, 양쪽 모두 증발로 1 mL씩 줄어드는 예예요. 물에 넣은 동안만 재요. 표본의 부피는 제외했어요.',
  stems:'색소가 든 물에서 꺼내면 멈춰요. 5초를 1시간으로 보고, 모세관에서 액체의 높이가 시간의 제곱근에 따라 커지는 예를 써요. 잘라 낸 60 cm 줄기에서 중력의 영향과 잎에서 일어나는 증산은 생략했어요.',
  leaves:'밀봉한 화분에 덮개를 씌우면 5초 동안 1시간이 흘러요. 잎 있는 가지에서 수증기가 100 mg, 잎 없는 가지에서 1 mg 나온다고 가정해요. 0.65 L 안에 처음 7.5 mg이 있고, 찬 벽에서 11.3 mg을 넘는 양이 맺혀요. 3 mg마다 한 방울로 표시하고 나머지는 물막으로 봐요. 화분 옆 계기는 지금 씌운 덮개의 값을 보여요. 벗기면 시계를 멈추고 다시 마르는 과정은 생략해요.',
  'flower-fruit':'관찰대와 표본을 각각 돌릴 수 있어요. 세 칸인 토마토 예시예요. 단면을 같은 크기로 확대해서 씨방벽과 밑씨가 무엇으로 변했는지 살펴보세요.',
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
    <canvas ref={ref} width={1536} height={634} role="img" hidden
      style={{marginTop:8,width:'100%',height:'auto',borderRadius:10}} />
    <figcaption style={{fontSize:'.94rem',lineHeight:1.55}}/>
  </figure>;
}

function Lab({quest,mountName,value,change}) {
  const opener=React.useRef(null);
  const [title,guide,labels]=lessons[quest];
  const {entries,legacyEntries}=record(quest,value);
  const plant=isPlant(quest), timed=['roots','leaves','stems'].includes(quest);
  const steps=labels.map((label,i)=>[label,plant?plantEntry(quest,i,entries[i]):!!entries[i]]);
  const guideItems=[guide,notes[quest]];
  if(plant){
    guideItems.push('한 손으로 끌어서 옮겨요. 도구는 똑바로 잡고, 민트색 테두리가 보이면 중심에 맞아요. 잡은 채 둘째 손가락을 위아래로 움직이거나 1초간 누른 뒤 세로로 밀면 높이를 바꿔요. PC는 Q / E나 Alt+드래그, Shift+휠을 써요.');
    if(quest!=='cells')guideItems.push('잡고 둘째 손가락을 좌우로 밀거나 좌우 방향키, Shift+드래그로 돌려요.');
    guideItems.push('실험대 밖에서 놓거나 Esc로 이동을 취소해요. 새 시료는 관찰 기록을 남기고 기구를 정리해요. 처음 자리로 돌리면 관찰 기록까지 지워요.');
    if(quest==='roots'||quest==='leaves')guideItems.push('한 번의 측정에 두 조건이 섞이면 비교 기록에서 빠져요. 완료된 측정기는 값을 보관해요. 같은 쪽을 다시 재려면 새 시료를 써요.');
  }
  const logItems=labels.map((label,i)=>({label,value:steps[i][1]?entries[i]:'관찰 전'}));
  if(plant)entries.forEach((v,i)=>{
    if(v&&!steps[i][1])logItems.push({label:'이전 기록 · '+labels[i],value:v+' · 다시 관찰해요.'});
  });
  legacyEntries?.forEach((entry,i)=>{
    if (entry) logItems.push({label:'이전 모형 · '+labels[i],value:entry+' · 바뀐 모형에서 다시 비교해요'});
  });
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value}} change={plant?save:change}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems}
    research={plant?{steps,close:'가까이 보기'}:undefined}
    logItems={logItems} showLiveReading="below"
    activityControls={quest==='cells'?controls=><Microscope controls={controls} opener={opener}/>:['stems','flower-fruit'].includes(quest)
      ? controls=><SectionView controls={controls}/> : undefined}
    toolbar={controls=><div className="story-controls-row">
      {quest==='cells'&&<button type="button" onClick={()=>opener.current?.()}>접안렌즈 보기</button>}
      {timed&&[0,.5,1,2].map(rate=><button key={rate} type="button"
        aria-pressed={(value?.setup?.rate??1)===rate} onClick={()=>controls.current?.setRate(rate)}>{rate?rate+'배속':'일시 정지'}</button>)}
      {plant&&<button type="button" onClick={()=>controls.current?.newTrial()}>기록을 두고 새 시료</button>}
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
