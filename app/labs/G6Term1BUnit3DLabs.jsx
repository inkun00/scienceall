import {PlantNotes} from './PlantNotes.jsx';
import React from 'react';
import { SkyActions, SkyConsole } from './G6SkyConsole.jsx';
import {Microscope} from './Microscope.jsx';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, isPlant, plantEntry } from '../physics/g6Term1BUnit3d.js';

const loadRuntime=()=>import('./g6Term1BUnit3dRuntime.js');

const notes={
  cells:'재물대에서 슬라이드를 빼고 다른 표본으로 바꿔요. 회전판은 누르거나 끌어서 대물렌즈를 바꿔요. 접안렌즈 10배와 함께 40·100·400배로 봐요. 관찰한 것 중 가장 높은 배율의 기록을 남겨요. 염색한 양파와 잎 뒷면을 확대한 모형이에요.',
  roots:'두 컵에 표본을 바꿔 넣을 수 있어요. 컵마다 100 mL에서 시작해요. 5초를 6시간으로 보고 뿌리가 드러나면 흡수로 35 mL, 양쪽 모두 증발로 1 mL씩 줄어드는 예예요. 물에 넣은 동안만 재요. 표본의 부피는 제외했어요.',
  stems:'색소가 든 물에서 꺼내면 멈춰요. 5초를 1시간으로 보고, 줄기를 따라 색소가 든 물이 올라가는 모습을 보여 줘요. 잘라 낸 60 cm 줄기에서 중력의 영향과 잎에서 일어나는 증산은 생략했어요.',
  leaves:'밀봉한 화분에 덮개를 씌우면 5초 동안 1시간이 흘러요. 잎 있는 가지에서 수증기가 100 mg, 잎 없는 가지에서 1 mg 나온다고 가정해요. 0.65 L 안에 처음 7.5 mg이 있고, 찬 벽에서 11.3 mg을 넘는 양이 맺혀요. 3 mg마다 한 방울로 표시하고 나머지는 물막으로 봐요. 화분 옆 계기는 지금 씌운 덮개의 값을 보여요. 벗기면 시계를 멈추고 다시 마르는 과정은 생략해요.',
  'flower-fruit':'관찰대와 표본을 각각 돌릴 수 있어요. 세 칸인 토마토 예시예요. 단면을 같은 크기로 확대해서 꽃의 어느 부분에서 열매와 씨가 자라는지 살펴보세요.',
  'sun-path':'우리나라에서 봄이나 가을에 태양이 가장 높아지는 시각을 12시로 놓은 모형이에요. 고정된 막대를 위아래로 잡아 10~40 cm로 조절해요. 원 눈금은 10 cm 간격이고 방위는 북쪽에서 시계 방향으로 재요. 태양 공의 위치는 햇빛이 오는 방향을 나타내요.',
  'star-path':'북쪽을 바라본 별판이에요. 시간을 바꾸면서 북극성 가까이에 있는 별과 멀리 있는 별이 어떻게 움직여 보이는지 비교해요.',
  'day-night':'춘분 무렵의 나란한 빛을 가정했어요. 지구본을 오른쪽으로 밀면 동쪽으로 자전하고 왼쪽은 되감기예요. 주황색 마을을 위아래로 끌어 위도를 바꿔요. 동경 127°에서 정면으로 받는 빛이 100%예요. 경계에서 조금 더 돌려 낮과 밤을 기록해요.',
  orbit:'지구가 태양 주위를 도는 길을 위에서 본 모형이에요. 손으로 지구를 움직여 관찰 날짜를 바꿔요. 화살표는 지구에서 태양 반대쪽을 가리켜요. 봄·여름·가을·겨울 표시 가까이에 지구를 놓고 같은 시각에 보이는 별자리를 비교해요.',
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
  const {entries,legacyEntries,mixed,starch}=record(quest,value);
  const plant=isPlant(quest), timed=['roots','leaves','stems'].includes(quest);
  const steps=labels.map((label,i)=>[label,plant?plantEntry(quest,i,entries[i]):!!entries[i]]);
  const guideItems=[guide,notes[quest]];
  if(!plant){
    guideItems.push('시간을 거꾸로 돌려도 돼요. 기구를 놓으면 알맞은 위치에서 기록해요. 처음 위치도 바로 관찰할 수 있어요. 시간 손잡이는 비교 시각 가까이에서 표시된 눈금에 맞춰지고 아래 조절기로 더 세밀하게 움직여요.');
    guideItems.push('기구를 잡고 Esc를 누르거나 화면 밖에서 놓으면 취소해요. 재배치는 기록을 남기고, 처음 자리로 돌리면 이번 관측 기록도 지워요.');
    if(quest==='orbit')guideItems.push('실험대에서는 지구의를 들어 고리 밖에 놓을 수도 있어요. 높이는 둘째 손가락, 터치 1초 뒤 세로 끌기, Q / E, Shift+휠, Alt+끌기로 바꿔요. 우주에서 실제 비율로 확대할 때는 지구를 좌우로 끌어 시간을 조절해요.');
    if(quest==='star-path')guideItems.push('별판의 바깥쪽을 잡고 반시계로 돌려요. 아래 관측창에서 별을 짚어 고도와 회전 중심까지의 각도를 살펴요.');
  }
  if(plant){
    guideItems.push('한 손으로 끌어서 옮겨요. 도구는 똑바로 잡고, 민트색 테두리가 보이면 중심에 맞아요. 잡은 채 둘째 손가락을 위아래로 움직이거나 1초간 누른 뒤 세로로 밀면 높이를 바꿔요. PC는 Q / E나 Alt+드래그, Shift+휠을 써요.');
    if(quest!=='cells')guideItems.push('잡고 둘째 손가락을 좌우로 밀거나 좌우 방향키, Shift+드래그로 돌려요.');
    guideItems.push('실험대 밖에서 놓거나 Esc로 이동을 취소해요. 새 시료는 관찰 기록을 남기고 기구를 정리해요. 처음 자리로 돌리면 관찰 기록까지 지워요.');
    if(quest==='roots'||quest==='leaves')guideItems.push('한 번의 측정에 두 조건이 섞이면 비교 기록에서 빠져요. 완료된 측정기는 값을 보관해요. 같은 쪽을 다시 재려면 새 시료를 써요.');
  }
  const observed = text=>text?.replace(/ · [\d.]+ AU$/,'').replace('씨방 속','암술 속');
  const logItems=labels.map((label,i)=>({label,value:steps[i][1]?observed(entries[i]):'관찰 전'}));
  if(quest==='leaves'){
    steps.push(['빛과 녹말 비교',!!starch]);
    logItems.push({label:'빛과 녹말 · 가 / 나',value:starch||'한 잎만 가려 비교해요'});
  }
  if(quest==='cells')steps.push(['양파 100배 이상',steps[0][1]&&parseInt(entries[0],10)>=100]);
  if(mixed){
    steps.push(['같은 조건',false]);
    logItems.push({label:'비교 조건',value:(quest==='sun-path'?'막대 높이를':quest==='day-night'?'마을의 위도를':'관측 시각을')+' 같게 두고 다시 관찰해요.'});
  }
  if(plant)entries.forEach((v,i)=>{
    if(v&&!steps[i][1])logItems.push({label:'이전 기록 · '+labels[i],value:observed(v)+' · 다시 관찰해요.'});
  });
  legacyEntries?.forEach((entry,i)=>{
    if (entry) logItems.push({label:'이전 모형 · '+labels[i],value:observed(entry)+' · 바뀐 모형에서 다시 비교해요'});
  });
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value}} change={save}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems}
    research={{steps,close:'가까이 보기'}}
    logItems={logItems} showLiveReading="below"
    activityControls={plant?controls=><>
      {quest==='cells'&&<Microscope controls={controls} opener={opener}/>}
      {['stems','flower-fruit'].includes(quest)&&<SectionView controls={controls}/>}
      <PlantNotes controls={controls} quest={quest} onCompare={litA=>controls.current?.noteStarch(litA)} entries={entries.map((entry,i)=>steps[i][1]?entry:'')} key={quest}/>
    </>:controls=><SkyConsole controls={controls} q={quest}/>}
    toolbar={controls=><div className="story-controls-row">
      {!plant&&<SkyActions controls={controls} q={quest} p={value?.skySetup}/>}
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
