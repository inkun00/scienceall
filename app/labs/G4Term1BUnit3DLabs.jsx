import React, { useRef } from 'react';
import {Microscope} from './Microscope.jsx';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record,chronicles } from '../physics/g4Term1BUnit3d.js';

const fieldGoals={
  'fungi-cabinet':['균류 확대','버섯','곰팡이','숲','비교'],
  'pond-slide':['현미경 확대','해캄','짚신벌레'],
  'bacteria-cards':['현장 확대','분해','씻기','발효','비교'],
  'microbe-impacts':['생물 확대','세균','효모','먹이','비교'],
  'science-exhibit':['부스 확대','분해','기체','연구','비누','빵','수조','비교'],
  'river-trail':['물길 확대','깎임','운반','쌓임'],
  'volcano-model':['화산 확대','용암','화산재','기체'],
  'rock-samples':['표본 확대','A','B','C','D'],
  'ground-alert':['교실 확대','보호','멎으면 대피','실내','진동'],
};
const fieldGuide={
  'fungi-cabinet':'표본을 옮긴 뒤에 돋보기를 대도 돼요. 숲에는 두 환경 기록을 번갈아 놓고 버섯을 비교해요. 빵 관찰은 별개의 기록이에요.',
  'pond-slide':'본체의 대물렌즈를 누르거나 좌우로 돌리고 은색 손잡이로 조명을 바꿔요. 접안렌즈를 열어 시야를 끌거나 미동으로 초점을 맞춰요.',
  'bacteria-cards':'세균의 종류와 역할이 다양해요. 흙 속에는 낙엽을 분해하는 세균과 균류가 있어요. 세면대의 색점은 씻기 전후를 비교하는 형광 물감이에요.',
  'microbe-impacts':'반죽에 갇힌 기체가 늘면 부피가 커져요. 수조에서는 아주 작은 생물에서 작은 동물과 물고기로 이어지는 먹이 관계를 관찰해요.',
  'science-exhibit':'부스의 모형과 자료판은 어느 쪽을 먼저 설치해도 돼요. 정화조에서 줄어드는 것은 일부 유기물이에요. 물이 맑아져도 마실 수 있다는 뜻은 아니에요.',
  'river-trail':'물뿌리개를 잡고 D로 기울이거나 A로 세워요. 물을 더 받으려면 오른쪽 수도 아래에 놓고 파란 손잡이를 누르세요. 흙은 그대로 남아요. 물뿌리개를 놓으면 관찰이 기록돼요.',
  'volcano-model':'표지를 먼저 꽂아도 돼요. 왼쪽 은색 다이얼을 좌우로 끌어 바람을 바꿔요. 회색 알갱이는 재, 흰 구름은 기체 흐름을 보여 주는 모형이에요.',
  'rock-samples':'돋보기는 보관함에 넣기 전이나 후에 써도 돼요. 렌즈가 표본 위 적당한 높이에 있으면 그 부분이 보여요. 구멍만으로 암석을 정할 수 없어요.',
  'ground-alert':'책을 두 책상에 번갈아 올려 봐요. 진동이 시작되면 보호 표지, 완전히 멈추면 대피 표지가 기록돼요. 모형의 진동 세기는 지진 규모가 아니에요.',
};
function Lab({quest,mountName,value,change}){
  const opener=React.useRef(null);
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  const slider=useRef(null);
  const loader=React.useCallback(async()=>{
    const runtime=await import('./g4Term1BUnit3dRuntime.js');
    return {[mountName]:(canvas,options)=>runtime[mountName](canvas,{...options,
      onDial(value){if(slider.current)slider.current.value=Math.round(value*100);}
    })};
  },[mountName]);
  const setting=chronicles[quest]?['time','관찰 시점']:quest==='pond-slide'?['focus','현미경 초점']:quest==='ground-alert'?['strength','흔들림 강도']:quest==='volcano-model'?['pressure','분출 세기']:null;
  const goals=fieldGoals[quest];
  return <Matter3DShell studioQuest={quest} showLiveReading={goals?false:'below'}
    research={goals&&{close:goals[0],steps:Object.keys(labels).map((id,i)=>[goals[i+1],Boolean(entries[id])])}} {...{value,change,mountName}} loadRuntime={loader}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 도구를 준비하고 있어요…" defaultHint={guide}
    guideItems={[guide,...(chronicles[quest]?['왼쪽 다이얼을 끌어 0~20%와 80~100%에서 한 번씩 놓아요. 시간은 각 장면마다 다르게 줄인 모형이에요.']:[]),...(goals?[fieldGuide[quest],'잡고 Q로 높이고 E로 낮춰요. Esc로 놓기 전 상태로 되돌려요.']:[]), "도구를 잡고 휠로 회전하고 Shift와 휠로 높이를 맞춰요. 터치할 때는 두 번째 손가락을 좌우·위아래로 움직여요.", "설치한 물체는 다시 잡아 옮겨요. 화면 빈 곳을 끌면 시점이 바뀌어요."]} logItems={Object.entries(labels).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
    activityControls={quest==='pond-slide'?controls=><Microscope controls={controls} opener={opener}/>:undefined}
    toolbar={controls=><div className="story-controls-row">
      {quest==='pond-slide'&&<button type="button" onClick={()=>opener.current?.()}>접안렌즈 보기</button>}
      {setting && <label>{setting[1]} <input ref={slider} type="range" min="0" max="100" defaultValue="0"
        onChange={e=>controls.current?.action(setting[0],Number(e.target.value)/100)}/></label>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}
export const G4LandRiver3DLab=props=><Lab {...props} quest="river-trail" mountName="mountG4LandRiver3D"/>;
export const G4LandVolcano3DLab=props=><Lab {...props} quest="volcano-model" mountName="mountG4LandVolcano3D"/>;
export const G4LandRocks3DLab=props=><Lab {...props} quest="rock-samples" mountName="mountG4LandRocks3D"/>;
export const G4LandAlert3DLab=props=><Lab {...props} quest="ground-alert" mountName="mountG4LandAlert3D"/>;
export const G4BioFungi3DLab=props=><Lab {...props} quest="fungi-cabinet" mountName="mountG4BioFungi3D"/>;
export const G4BioPond3DLab=props=><Lab {...props} quest="pond-slide" mountName="mountG4BioPond3D"/>;
export const G4BioBacteria3DLab=props=><Lab {...props} quest="bacteria-cards" mountName="mountG4BioBacteria3D"/>;
export const G4BioImpacts3DLab=props=><Lab {...props} quest="microbe-impacts" mountName="mountG4BioImpacts3D"/>;
export const G4BioExhibit3DLab=props=><Lab {...props} quest="science-exhibit" mountName="mountG4BioExhibit3D"/>;
