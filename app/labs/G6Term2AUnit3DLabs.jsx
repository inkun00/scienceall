import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2AUnit3d.js';

const loadRuntime=()=>import('./g6Term2AUnit3dRuntime.js');

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  const isHeating=quest==='heating-angle';
  const heat=value?.heat, chosen=heat?.selected??0;
  const angles=heat?.angles??[55,55], temperatures=heat?.temperatures??[20,20];
  const guides=isHeating?[guide,
    '램프를 곡선 레일에서 끌어 놓아 각도를 정해요. 판을 눌러 비출 곳을 고르고 전원 스위치를 눌러요.',
    '판이 20°C에 가까울 때 같은 각도로 2초 이상 비춰요. 전원을 끄면 첫 시간이 정해져요. 다른 판을 다른 각도로 같은 시간까지 비추고 전원을 꺼요.',
    '두 온도계 모두 지표 한가운데의 같은 크기 부분을 재요.',
    '키보드: ↑·↓ 각도, 1·2 지표, P 전원. 화면의 버튼으로도 조작할 수 있어요.']: [guide];
  return <Matter3DShell {...{mountName,loadRuntime,value,change}}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guides}
    logItems={labels.map((label,i)=>({label,value:entries[i] || '관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {isHeating && <details className="air-scale-guide">
        <summary>버튼으로 조작하기</summary>
        <div className="story-controls-row">
        <button type="button" aria-pressed={chosen===0} onClick={()=>controls.current?.selectHeatPlate(0)}>왼쪽 지표 선택</button>
        <button type="button" aria-pressed={chosen===1} onClick={()=>controls.current?.selectHeatPlate(1)}>오른쪽 지표 선택</button>
        <button type="button" onClick={()=>controls.current?.nudgeHeatAngle(-5)}>각도 5° 낮추기</button>
        <button type="button" onClick={()=>controls.current?.nudgeHeatAngle(5)}>각도 5° 높이기</button>
        <button type="button" aria-pressed={heat?.power??false} onClick={()=>controls.current?.toggleHeatPower()}>램프 전원 {heat?.power?'끄기':'켜기'}</button>
        </div>
      </details>}
      {isHeating && <p className="quiet-text">
          모형 중심 온도: 왼쪽 {temperatures[0].toFixed(1)} °C · 오른쪽 {temperatures[1].toFixed(1)} °C
          {' / '}빛 각도 {angles[chosen].toFixed(1)}°
          {' / '}{heat?.power?(heat.aligned?'비추는 중':'정렬 안 됨'):'전원 꺼짐'}
          {heat?.power&&heat.comparable?(' '+heat.elapsed.toFixed(1)+'초'):''}
          {heat?.reference?(' / 비교 시간 '+heat.reference.elapsed.toFixed(1)+'초'):''}
          {heat?.sampleReady?' / 같은 시간에 도달했어요. 지금 전원을 꺼 보세요.':''}
        </p>}
      {quest==='oxygen-cover' && <>
        <button type="button" onClick={()=>controls.current?.toggleGap()}>덮개 살짝 들기 / 내리기</button>
        <button type="button" onClick={()=>controls.current?.freshTrial()}>새 촛불로 다시 관찰</button>
      </>}
    </div>}/>;
}

export const G6SeasonShadow3DLab=props=><Lab {...props} quest="solar-shadow" mountName="mountG6SeasonShadow3D"/>;
export const G6SeasonDaylength3DLab=props=><Lab {...props} quest="daylength" mountName="mountG6SeasonDaylength3D"/>;
export const G6SeasonHeating3DLab=props=><Lab {...props} quest="heating-angle" mountName="mountG6SeasonHeating3D"/>;
export const G6SeasonAxis3DLab=props=><Lab {...props} quest="axis-tilt" mountName="mountG6SeasonAxis3D"/>;
export const G6CombChange3DLab=props=><Lab {...props} quest="material-change" mountName="mountG6CombChange3D"/>;
export const G6CombOxygen3DLab=props=><Lab {...props} quest="oxygen-cover" mountName="mountG6CombOxygen3D"/>;
export const G6CombProducts3DLab=props=><Lab {...props} quest="products" mountName="mountG6CombProducts3D"/>;
export const G6CombImpact3DLab=props=><Lab {...props} quest="air-impact" mountName="mountG6CombImpact3D"/>;
