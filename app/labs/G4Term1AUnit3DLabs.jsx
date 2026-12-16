import React from 'react';
import { ArrowUpDown, Move } from 'lucide-react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, defaultMagnetGripHeight } from '../physics/g4Term1AUnit3d.js';

const loadRuntime=()=>import('./g4Term1AUnit3dRuntime.js');
const showVapor=[['particles','수증기 모형 켜기·끄기']];
const actions={
  'water-forms':showVapor, 'vapor-route':showVapor, 'collector-design':showVapor,
  'compass-bench':[['rotate','선택한 자석 또는 나침반 돌리기'],['field','나침반 N극 방향 화살표 켜기·끄기']],
  'magnetic-latch':[['wind','바람 시험']],
};
const goals={
  'water-forms':['표본 확대','고체','액체','기체'],
  'freezing-measurement':['눈금 확대','물','얼음','녹인 뒤'],
  'vapor-route':['증발·끓음 확대','기포','젖은 천'],
  'condensation-trail':['표면 확대','찬 컵','따뜻한 수조'],
  'collector-design':['수집기 확대','평평한 판','구멍','경사면'],
  'metal-sort':['부품 확대','클립','나사','캔','단추','나무'],
  'pole-inspection':['양 끝 확대','처음 왼쪽 극','처음 오른쪽 극'],
  'compass-bench':['나침반·자석 확대','당김','밀어냄','자침'],
  'magnetic-latch':['잠금쇠 확대','바람 견디기','손으로 열기'],
};
const extra={
  'metal-sort':'가림막을 그대로 두어도 돼요. 부품 확대의 투시 화면에서 가려진 클립과 나사를 볼 수 있어요. 종이를 넘을 때는 자석을 높이 들고, 바구니 안에서는 낮춰 가장자리에 철 부품을 걸어 보세요.',
  'pole-inspection':'스티커를 자석 위에 놓아 보세요. 붙인 스티커도 다시 집어 옮길 수 있어요. 양 끝을 확대하면 투시 화면에서 스티커 아래 클립도 보여요.',
  'magnetic-latch':'재료를 높이 들어 손잡이 위 받침에 놓아요. 같은 재료로 손잡이와 바람을 어떤 순서로든 시험할 수 있어요. 선풍기의 빨간 다이얼을 좌우로 끌어 풍량을 75% 이상으로 맞춰요. 누르면 켜거나 꺼요.',
  'compass-bench':'노란 화살표는 자침의 N극이 향할 방향이에요. 힘은 두 자석의 중심을 잇는 방향의 모형 값이에요. 도구를 잡고 Shift를 누른 채 좌우로 끌어 돌려요. 회전 버튼을 누르면 자석은 반 바퀴, 나침반은 45°씩 돌릴 수 있어요.',
  'water-forms':'수증기는 눈에 보이지 않아요. 움직이는 점은 수증기의 이동을 나타낸 모형이에요.',
  'freezing-measurement':'주황 손잡이를 왼쪽으로 밀면 냉동, 가운데는 정지, 오른쪽은 해동이에요. 용기의 무게는 뺀 모형 저울이에요. 왼쪽은 100 mL 비교용이에요.',
  'vapor-route':'주황색 탐지기 끝을 잠시 대고 감지 표시가 뜨면 놓아요. 움직이는 점은 보이지 않는 수증기를 나타내요. 가열 시간을 줄였어요.',
  'condensation-trail':'컵과 수조의 앞쪽 벽에 주황색 끝을 잠시 대고 감지 표시가 뜨면 놓아요. 왼쪽 빨간 다이얼을 좌우로 끌어 습도를 조절해요. 차가운 컵 표면에 물방울이 맺히는지 살펴봐요.',
  'collector-design':'오른쪽 빨간 다이얼을 좌우로 끌어 기울기를 바꿔요. 6초 뒤 뚜껑을 다시 앞쪽에 놓고 다른 뚜껑으로 시험해요. 새 시험에는 물을 다시 채워요. 물방울은 확대했고 푸른 점은 수증기 모형이에요.',
};
function GripBar({controls,grip,initial}) {
  const {lift=false,held=false,active=false,carrying=false,goal}=grip??{};
  const height=held?goal:initial;
  const tip=carrying?'이제 원하는 곳으로 옮기고 놓아요.':
    lift?'위아래로 끌어요. 옆으로 꺾으면 옮겨요.':
    held?'휠이나 두 번째 손가락으로 높이를 바꿔요.':
    '위로 올리려면 ‘들기’를 누른 뒤 물체를 위로 끌어요.';
  return <div className="g4-grip">
    <div role="group" aria-label="물체를 끄는 방법" style={{position:'relative'}}>
      <button type="button" disabled={active} aria-pressed={!lift||carrying}
        onClick={()=>controls.current?.setLiftMode(false)}><Move/>옮기기</button>
      <button type="button" disabled={active} aria-pressed={lift&&!carrying}
        onClick={()=>controls.current?.setLiftMode(true)}><ArrowUpDown/>들기</button>
      {active && <button type="button" aria-label="잡기 취소" title="잡기 취소 (Esc)"
        style={{position:'absolute',inset:2,color:'white',background:'#90402e',minHeight:0,touchAction:'none'}}
        onPointerDown={e=>{e.preventDefault();controls.current?.cancelGrip();}}
        onClick={()=>controls.current?.cancelGrip()}>잡기 취소</button>}
    </div>
    <label>{held?'목표 높이':'잡을 높이'}
      <input type="range" min="10" max="90" value={height}
        aria-label="도구를 들 높이" aria-valuetext={height+' cm'}
        onChange={e=>controls.current?.setHeight(Number(e.target.value)/100)}/>
      <span>{height} cm</span>
    </label>
    <span className="g4-grip-tip">{tip}</span>
  </div>;
}
function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  const water=mountName.startsWith('mountG4Water');
  const save=mountName.startsWith('mountG4Mag')
    ? next=>change(current=>({...current,...next}))
    : change;
  return <Matter3DShell studioQuest={quest} {...{value,mountName,loadRuntime}} change={save} ariaLabel={title+' 3D 실험대'}
    loadingText="실험 도구를 준비하고 있어요…" defaultHint={guide}
    research={goals[quest] && {close:goals[quest][0],
      steps:Object.keys(labels).map((id,i)=>[goals[quest][i+1],Boolean(entries[id])])}}
    guideItems={[guide,extra[quest],!water && '한 손으로 들려면 들기를 누른 뒤 물체를 위로 끌어요. 옆으로 꺾어 옮긴 뒤 놓으면 떨어져요. 옮기기에서는 앞뒤와 좌우로 움직여요.',!water && '물체를 잡은 채 휠이나 다른 손가락을 위아래로 움직여도 돼요. Q로 높이고 E로 낮춰요. Esc 또는 잡기 취소로 되돌려요. 종이 외에는 Shift를 누르고 좌우로 끌거나 두 번째 손가락으로 좌우로 돌릴 수 있어요.',water && '잡은 채 휠로 돌리고 Q·E 또는 Shift와 휠로 높이를 바꿔요. 터치할 때는 다른 손가락을 좌우나 위아래로 움직여요. 초록색 고리 위에서 놓으면 떨어져요. Esc로 잡기를 취소해요.'].filter(Boolean)}
    logItems={Object.entries(labels).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
    gripControls={!water && ((controls,grip)=><GripBar controls={controls} grip={grip}
      initial={Math.round((value?.gripHeight??defaultMagnetGripHeight(quest))*100)}/>)}
    toolbar={controls=><div className="story-controls-row">
      {(actions[quest]??[]).map(([id,label])=><button type="button" key={id}
        onClick={()=>controls.current?.action(id)}>{label}</button>)}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export const G4MagMetalSort3DLab = props => <Lab {...props} quest="metal-sort" mountName="mountG4MagMetalSort3D"/>;
export const G4MagPoleInspection3DLab = props => <Lab {...props} quest="pole-inspection" mountName="mountG4MagPoleInspection3D"/>;
export const G4MagCompassBench3DLab = props => <Lab {...props} quest="compass-bench" mountName="mountG4MagCompassBench3D"/>;
export const G4MagLatch3DLab = props => <Lab {...props} quest="magnetic-latch" mountName="mountG4MagLatch3D"/>;
export const G4WaterForms3DLab = props => <Lab {...props} quest="water-forms" mountName="mountG4WaterForms3D"/>;
export const G4WaterFreezing3DLab = props => <Lab {...props} quest="freezing-measurement" mountName="mountG4WaterFreezing3D"/>;
export const G4WaterVapor3DLab = props => <Lab {...props} quest="vapor-route" mountName="mountG4WaterVapor3D"/>;
export const G4WaterCondensation3DLab = props => <Lab {...props} quest="condensation-trail" mountName="mountG4WaterCondensation3D"/>;
export const G4WaterCollector3DLab = props => <Lab {...props} quest="collector-design" mountName="mountG4WaterCollector3D"/>;
