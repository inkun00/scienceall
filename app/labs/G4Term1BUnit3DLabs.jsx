import React, { useRef } from 'react';
import {Microscope} from './Microscope.jsx';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record } from '../physics/g4Term1BUnit3d.js';

const fieldGoals={
  'river-trail':['물길 확대','깎임','운반','쌓임'],
  'volcano-model':['화산 확대','용암','화산재','기체'],
  'rock-samples':['표본 확대','A','B','C','D'],
  'ground-alert':['교실 확대','보호','멎으면 대피','실내','진동'],
};
const fieldGuide={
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
  const setting=quest==='pond-slide'?['focus','현미경 초점']:quest==='ground-alert'?['strength','흔들림 강도']:quest==='volcano-model'?['pressure','분출 세기']:null;
  const goals=fieldGoals[quest];
  return <Matter3DShell studioQuest={quest} showLiveReading={goals?false:'below'}
    research={goals&&{close:goals[0],steps:Object.keys(labels).map((id,i)=>[goals[i+1],Boolean(entries[id])])}} {...{value,change,mountName}} loadRuntime={loader}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 도구를 준비하고 있어요…" defaultHint={guide}
    guideItems={[guide,...(goals?[fieldGuide[quest],'잡고 Q로 높이고 E로 낮춰요. Esc로 놓기 전 상태로 되돌려요.']:[]), "도구를 잡고 휠로 회전하고 Shift와 휠로 높이를 맞춰요. 터치할 때는 두 번째 손가락을 좌우·위아래로 움직여요.", "설치한 물체는 다시 잡아 옮겨요. 화면 빈 곳을 끌면 시점이 바뀌어요."]} logItems={Object.entries(labels).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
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
