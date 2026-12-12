import React from 'react';
import './g6-second.css';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record } from '../physics/g6Term2AUnit3d.js';

const loadRuntime=()=>import('./g6Term2AUnit3dRuntime.js');

const notes={
  'solar-shadow':'북위 37°의 춘분에 30 cm 막대를 세운 하루의 예예요. 태양의 길을 단순하게 그렸어요. 태양시 12시에 해가 가장 높아요.',
  daylength:'북위 37.5°에서 춘분·하지·추분·동지 하루씩 비교해요. 산과 대기의 영향은 생략했어요.',
  'axis-tilt':'북위 37.5°에서 하지와 동지의 두 위치를 비교해요. 기울기가 0°인 지구는 상상한 모형이에요.',
  'heating-angle':'램프를 판에서 멀리 끌면 두 레일이 함께 늘어나요(1~1.4배). 퍼지는 빛을 단순화해 거리가 늘면 중심에서 받는 빛이 줄어요. 비교할 때는 거리를 맞춰요. 가운데 온도가 변하는 속도는 모형에서 정했어요. 각도는 5° 이상 다르게 하고, 판이 20 °C로 식으면 비교해요.',
  'material-change':'렌즈로 변화 전후를 그린 표본을 봐요. 철에 녹이 슬고 종이가 타면 처음과 어떤 점이 달라질까요?',
  'oxygen-cover':'화면에서만 관찰해요. 산소 판독값은 반올림해요. 작은 틈에서는 산소 공급이 부족해 꺼질 수 있어요. 틈 %는 최대 높이에 대한 비율이에요. 산소가 15%에 이르면 꺼지도록 정한 모형이에요. 연료가 줄거나 내부 온도가 변하는 과정은 생략했어요. 덮개를 놓으면 시간이 흘러요. 새 촛불을 쓰면 앞 기록은 남아요.',
  products:'초가 충분한 산소에서 탄 경우예요. 두 시료를 같은 조건에서 식히고 석회수로 검사한 예예요. 미리 정한 시료 자료예요. 물방울과 뿌연 정도는 검사 조건에 따라 달라져요. 맑아도 이산화 탄소가 있을 수 있어요.',
  'air-impact':'각 장치가 같은 시간에 같은 양의 전기를 만든다고 정했어요. 밝기와 작동 중 이산화 탄소 배출량은 모형 값이에요. 생산과 설치는 제외했어요.',
};

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const {entries,previous}=record(quest,value);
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
    showLiveReading={isHeating?false:'below'} resetLabel="기구·기록 초기화"
    activityControls={()=><>
      <p className="quiet-text">{notes[quest]}</p>
      {previous && <p className="quiet-text">이전 기록 · {previous.filter(Boolean).join(' / ')}. 두 판의 비교 조건을 다시 확인해 보세요.</p>}
    </>}
    defaultHint={guide} guideItems={guides}
    logItems={labels.map((label,i)=>({label,value:entries[i] || '관찰 전'}))}
    toolbar={controls=><div className="story-controls-row g6-second-toolbar">
      {quest==='solar-shadow' && <span className="quiet-text">실험대에서 ← → 시각 이동 · Enter 또는 스페이스로 관찰 기록</span>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {['axis-tilt','daylength'].includes(quest) && <>
        <p className="quiet-text">지구본을 궤도 중간에도 놓아 보세요. 빨간 북극 손잡이를 좌우로 끌면 축이 −35°~35° 기울어요. 궤도에서는 축 방향을 유지해요. 계절 이름과 기록은 기본 기울기와 받침 기준이에요.</p>
        <button type="button" onClick={()=>controls.current?.restoreTilt()}>기본 기울기 복원</button>
      </>}
      {isHeating && <button type="button" onClick={()=>controls.current?.matchDistance()}>첫 거리로 맞추기</button>}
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
          {' / '}거리 {(heat?.distance??1).toFixed(2)}배 · 빛 각도 {angles[chosen].toFixed(1)}°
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
