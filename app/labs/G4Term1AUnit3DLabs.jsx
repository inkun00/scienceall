import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, defaultMagnetGripHeight } from '../physics/g4Term1AUnit3d.js';

const loadRuntime=()=>import('./g4Term1AUnit3dRuntime.js');
const actions={
  'compass-bench':[['rotate','선택한 자석 또는 나침반 돌리기']],
  'magnetic-latch':[['wind','바람 시험']],
  'freezing-measurement':[['freeze','냉동'],['thaw','해동']],
};
const extra={
  'metal-sort':'종이를 넘을 때는 자석을 높이 들고, 바구니 안에서는 낮춰 가장자리에 철 부품을 걸어 보세요.',
  'pole-inspection':'스티커를 자석 위에 놓아 보세요. 붙인 스티커도 다시 집어 옮길 수 있어요.',
  'magnetic-latch':'재료를 높이 들어 손잡이 위 받침에 놓아요. 바람 시험을 다시 누르면 바람이 멈춰요.',
  'compass-bench':'도구를 잡고 Shift를 누른 채 좌우로 끌어 돌려요. 회전 버튼을 누르면 자석은 반 바퀴, 나침반은 45°씩 돌릴 수 있어요.',
  'water-forms':'수증기는 눈에 보이지 않아요. 움직이는 점은 수증기의 이동을 나타낸 모형이에요.',
  'vapor-route':'움직이는 점은 수증기의 이동을 나타내요. 비커 안에서는 끓을 때 기포도 생겨요.',
  'collector-design':'뚜껑을 바꿀 때마다 새 물로 다시 시험해요. 결과가 기록될 때까지 기다려요.',
};
function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  const save=mountName.startsWith('mountG4Mag')
    ? next=>change(current=>({...current,...next}))
    : change;
  return <Matter3DShell {...{value,mountName,loadRuntime}} change={save} ariaLabel={title+' 3D 실험대'}
    loadingText="실험 도구를 준비하고 있어요…" defaultHint={guide}
    guideItems={[guide,extra[quest]].filter(Boolean)}
    logItems={Object.entries(labels).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      {mountName.startsWith('mountG4Mag') && <label>도구를 들 높이
        <input type="range" min="10" max="90" value={Math.round((value?.gripHeight??defaultMagnetGripHeight(quest))*100)}
          aria-label="도구를 들 높이" onChange={e=>controls.current?.setHeight(Number(e.target.value)/100)}/>
        <small>잡은 채 Q로 높이고 E로 낮춰요.</small>
      </label>}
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
