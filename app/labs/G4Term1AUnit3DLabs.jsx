import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g4Term1AUnit3d.js';

const loadRuntime=()=>import('./g4Term1AUnit3dRuntime.js');
const actions={
  'compass-bench':[['rotate','선택한 자석 또는 나침반 돌리기']],
  'magnetic-latch':[['wind','바람 시험']],
  'freezing-measurement':[['freeze','냉동'],['thaw','해동']],
};
const extra={
  'compass-bench':'도구를 눌러 선택해요. 자석은 반 바퀴, 나침반은 45°씩 돌릴 수 있어요.',
  'water-forms':'수증기는 눈에 보이지 않아요. 움직이는 점은 수증기의 이동을 나타낸 모형이에요.',
  'vapor-route':'움직이는 점은 수증기의 이동을 나타내요. 비커 안에서는 끓을 때 기포도 생겨요.',
  'collector-design':'뚜껑을 바꿀 때마다 새 물로 다시 시험해요. 결과가 기록될 때까지 기다려요.',
};
function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  return <Matter3DShell {...{value,change,mountName,loadRuntime}} ariaLabel={title+' 3D 실험대'}
    loadingText="실험 도구를 준비하고 있어요…" defaultHint={guide}
    guideItems={[guide,extra[quest]].filter(Boolean)}
    logItems={Object.entries(labels).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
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
