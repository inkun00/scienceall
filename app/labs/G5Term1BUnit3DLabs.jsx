import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, record, elbowAngle, soluteComparisonTolerance, soluteComparisonMinimum } from '../physics/g5Term1BUnit3d.js';
import { solutionQuests, solutionsVersion } from '../physics/g5SolutionsEvidence.js';

const loadRuntime=()=>import('./g5Term1BUnit3dRuntime.js');

const comparisonNotes={
  dose:`서로 다른 비커에 한 종류씩, 각각 ${soluteComparisonMinimum} g 이상 넣으세요.`,
  mixed:'한 비커에 두 재료가 섞였어요. 비교하려면 처음 자리로 돌아가 한 종류씩 넣으세요.',
  water:'처음 자리로 돌아가 물 100 g씩으로 다시 비교하세요.',
  unequal:`두 재료의 양이 달라요. 차이를 ${soluteComparisonTolerance} g 이하로 맞추세요.`,
  pouring:'붓기를 끝내고 알갱이가 물에 들어갈 때까지 기다리세요.',
  stir:'마지막으로 부은 뒤 각 비커의 물속에서 막대를 좌우로 저으세요. 남는 양이 일정해지면 기록돼요.',
  ready:'같은 조건에서 비교한 결과예요.',
};
const notes={
  dissolve:{
    baseline:'물만 담은 질량을 재지 못했어요. 처음 자리로 돌아가 저울 눈금이 뜬 뒤 부으세요.',
    scale:'비커를 저울 한가운데 놓고 손을 떼세요.',
    dose:'설탕을 10 g 이상 부으세요.',
    before:'알갱이가 남았을 때 재지 못했어요. 비커를 저울에 두고 설탕을 더 부은 뒤 기록을 기다리세요.',
    stir:'막대를 물속에서 좌우로 저으세요. 알갱이가 다 녹을 때까지 비커를 저울에 두세요.',
  },
  temperature:{
    dose:'차가운 물에 설탕이 1 g 이상 남고 따뜻한 물에서 1 g 이상 더 녹아야 기록을 비교해요. 설탕 한 컵(68 g)으로 다시 해 보세요.',
    heat:'비커를 가열판에 두고 손잡이를 빨간 눈금(80 °C)까지 돌리세요. 물은 약 78.9 °C까지 데워져요.',
    cool:'손잡이를 파란 눈금(20 °C)까지 돌리고 설탕 알갱이가 다시 생기는지 살펴보세요.',
    settling:'가열판을 20 °C 또는 80 °C로 설정하고 수온과 알갱이의 양이 일정해질 때까지 기다리세요.',
  },
  concentration:{
    dose:'소금은 15~18 g 정도 넣으면 밀도 구슬이 뜨고 가라앉는 모습을 보기 좋아요.',
    saturated:'녹지 않은 소금이 남아요. 비커 비우기를 누르고 소금을 15~18 g 정도만 넣으세요.',
    restart:'첫 기록 전에 물을 넣었거나 소금 양이 달라졌어요. 비커 비우기를 누르고 다시 비교하세요.',
    overflow:'소금물도 함께 넘쳐 소금 양이 달라질 수 있어요. 비커 비우기를 누르고 다시 비교하세요.',
    bead:'밀도 구슬이 눌리거나 제자리를 벗어났어요. 컵을 쟁반으로 옮기세요.',
    settling:'소금이 다 녹고 밀도 구슬이 멈출 때까지 기다리세요.',
    dilute:'주사기 오른쪽의 청록색 손잡이를 왼쪽 끝까지 한 번 밀어 물 40 mL를 더하세요.',
  },
  compare:{float:'아직 기록이 없는 비커 한가운데에 빨대 비중계를 놓으세요. 벽에 기대지 않고 똑바로 뜨면 기록돼요.'},
};

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const pouring=['dissolve','solute-type','temperature','concentration'].includes(quest);
  const guideItems=[guide];
  if (quest==='excretion') guideItems.push(
    '흰 동그라미가 다음에 살펴볼 곳을 알려 줘요. 한 곳에 대고 놓을 때마다 탐침이 제자리로 돌아와요.',
    '두 콩팥 모두 필요한 물과 영양소를 다시 혈액으로 돌려보내요. 노폐물과 남는 물은 오줌이 되어 각 콩팥에 연결된 오줌관을 따라 방광으로 가요.');
  if (quest==='muscles') guideItems.push(
    '빨간 고무줄은 위팔 앞쪽에서 팔을 굽히는 근육을, 파란 고무줄은 위팔 뒤쪽에서 팔을 펴는 근육을 나타내요.',
    '손잡이와 둥근 축은 모형을 움직이는 장치예요. 우리 몸에서는 근육이 짧아지면서 힘줄로 연결된 아래팔뼈를 당겨요. 아래팔은 팔꿈치 관절을 중심으로 움직여요.');
  if (quest==='circulation') guideItems.push(
    '심박 수와 호흡 수는 각 운동 단계에서 1분 동안 심장이 뛰고 숨을 쉬는 횟수예요. 모형에 미리 정해 놓은 예시예요.',
    '노란 화살표를 따라 심장 → 폐 → 심장 → 온몸 → 심장으로 이어지는 길을 찾아보세요. 화살표는 혈액이 흐르는 방향을 보여 줘요.');
  if (quest==='compare') guideItems.push('비중계는 빨대 밑에 추를 넣고 양 끝을 막아 만들었어요. ‘눈높이에서 보기’를 누르고 수면에 닿는 눈금을 읽으세요. 빨대 바닥부터 잰 길이예요.');
  if (pouring) guideItems.push('컵을 비커 위로 옮기면 기울고 38°를 넘으면 흘러요. Q/E 또는 Shift+휠로 기울기, Alt+드래그로 높이를 조절해요.',
    '‘다시 채우기’는 컵만 채워요. 재료를 더 부으면 바뀐 양으로 다시 관찰하세요.');
  guideItems.push('‘처음 자리로’를 누르면 이 실험의 기구와 관찰 기록이 초기화돼요.');
  if (quest==='digestion') guideItems.push('음식이 지나는 순서대로 네 기관을 나란히 놓았어요. 몸속에서는 삼킨 음식이 식도를 지나 위에 도착해요. 모형의 크기와 간격은 실제와 달라요.');
  if (quest==='breathing') guideItems.push('통 속 공간은 가슴 안, 관은 공기가 드나드는 길, 두 풍선은 폐를 나타내요. 고무막을 내리면 통 속 공간이 넓어지고 관을 통해 풍선에 공기가 들어와요. 올리면 공기가 나가요.',
    '몸에서는 가로막과 갈비뼈가 함께 움직여요. 여기서는 가로막의 움직임만 살펴봐요. 고무막을 맨 위에 두었을 때의 부피를 1배로 정했어요.');
  if (quest==='temperature') guideItems.push('손잡이를 누른 채 반원 눈금을 따라 움직여요. 가열판 앞의 숫자는 설정 온도예요. 비커의 온도계로 물의 온도 변화를 보세요.',
    '수업용 모형은 가열과 냉각 시간을 줄였어요. 설정을 바꾼 뒤 약 15초, 비커를 쟁반에 옮겨 식힐 때는 약 1분 기다리세요. 가열판이 80 °C일 때 물은 약 78.9 °C예요.');
  if (quest==='concentration') guideItems.push('이 모형에서 소금 15~18 g은 보통 10초 안팎이면 첫 기록이 떠요. 양에 따라 더 오래 걸려요.',
    '주황색 밀도 구슬은 속에 물이 들어가지 않게 밀봉한 작은 캡슐이에요. 물을 더하면 구슬의 위치가 어떻게 달라지나요?',
    '주사기의 한 눈금은 2 mL예요. 손잡이를 당기면 왼쪽 급수 비커의 물이 주사기로 들어와요. 밀면 다른 관을 따라 가운데 실험 비커로 나가요. 두 밸브가 물이 거꾸로 흐르는 걸 막아 줘요.',
    '급수 비커가 비면 손잡이를 당겨도 물이 더 들어오지 않아요. 이 모형에서는 주사기의 빈 공간을 공기로 보고, 밀면 남은 물부터 내보내요. 관 속 물의 양은 계산에서 빼요.',
    '물 1 mL를 1 g으로 보고 물의 양으로 수위를 정해요. 175 mL를 넘으면 물과 녹은 소금이 함께 흘러나와요. ‘비커 비우기’를 누르면 실험 비커 100 mL, 급수 비커 160 mL, 주사기 40 mL로 다시 시작해요.');
  if (quest==='dissolve' || quest==='solute-type') guideItems.push('젓지 않아도 천천히 녹아요. 이 모형에서는 수십 초면 변화가 작아져요. 실제로 걸리는 시간은 알갱이 크기와 젓는 속도에 따라 달라요.');
  const solution=solutionQuests.includes(quest);
  const body=solution?null:record(quest,value);
  const entries=solution?(value?.solutionsVersion===solutionsVersion?value.entries:[]):body.entries;
  const readings=quest==='solute-type' ? [0,1].map(i=>{
    const b=value?.beakers?.[i];
    return {label:i?'오른쪽 비커에 들어간 양':'왼쪽 비커에 들어간 양',value:
      `소금 ${(b?.salt??0).toFixed(1)} g · 설탕 ${(b?.sugar??0).toFixed(1)} g`};
  }) : [];
  const b=value?.beakers?.[0];
  if (quest==='muscles') readings.push({label:'팔꿈치 안쪽 각도',value:elbowAngle(body.flex).toFixed(0)+'° (모형 예시)'});
  if (b && quest==='temperature') readings.push({label:'비커에 들어간 양',value:`물 ${b.water.toFixed(1)} g · 설탕 ${b.sugar.toFixed(1)} g`},
    {label:'현재 온도',value:`설정 ${value.setpoint.toFixed(1)} °C · 물 ${value.temp.toFixed(1)} °C`});
  if (b && quest==='concentration') {
    readings.push({label:'비커에 남은 양',value:`물 ${b.water.toFixed(1)} g · 소금 ${b.salt.toFixed(2)} g`});
    if (Number.isFinite(value.sourceWater) && Number.isFinite(value.barrelWater))
      readings.push({label:'급수 장치에 남은 물',value:`급수 비커 ${value.sourceWater.toFixed(1)} mL · 주사기 ${value.barrelWater.toFixed(1)} mL`});
    if (value.overflow>0) readings.push({label:'넘친 양',value:`물 ${value.overflow.toFixed(2)} g · 소금 ${(value.overflowSalt??0).toFixed(2)} g`});
  }
  if (solution) {
    const status=value?.comparisonStatus;
    readings.push({label:'비교 조건',value:notes[quest]?.[status]??comparisonNotes[status]??guide});
  }
  return <Matter3DShell {...{mountName,loadRuntime,value}}
    change={solution?change:next=>change({...value,...next})}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={guideItems} showLiveReading={quest==='breathing'?'below':quest==='excretion'}
    logItems={[...readings,...labels.map((label,i)=>{
      const o=value?.observations?.[i];
      const water=quest==='concentration' && o?` · 물 ${o.water.toFixed(1)} g`:'';
      return {label,value:entries?.[i]?entries[i]+water:'관찰 전'};
    })]}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {pouring && <button type="button" onClick={()=>controls.current?.refill?.()}>다시 채우기</button>}
      {quest==='concentration' && <button type="button" onClick={()=>controls.current?.rinseBeaker?.()}>비커 비우기</button>}
      {quest==='temperature' && [20,80].map(temp=><button key={temp} type="button"
        onClick={()=>controls.current?.setHeat?.(temp)}>가열판 설정 {temp} °C</button>)}
    </div>}/>;
}

export const G5SolDissolve3DLab=props=><Lab {...props} quest="dissolve" mountName="mountG5SolDissolve3D"/>;
export const G5SolType3DLab=props=><Lab {...props} quest="solute-type" mountName="mountG5SolType3D"/>;
export const G5SolTemp3DLab=props=><Lab {...props} quest="temperature" mountName="mountG5SolTemp3D"/>;
export const G5SolConc3DLab=props=><Lab {...props} quest="concentration" mountName="mountG5SolConc3D"/>;
export const G5SolCompare3DLab=props=><Lab {...props} quest="compare" mountName="mountG5SolCompare3D"/>;
export const G5BodyMuscles3DLab=props=><Lab {...props} quest="muscles" mountName="mountG5BodyMuscles3D"/>;
export const G5BodyDigestion3DLab=props=><Lab {...props} quest="digestion" mountName="mountG5BodyDigestion3D"/>;
export const G5BodyBreathing3DLab=props=><Lab {...props} quest="breathing" mountName="mountG5BodyBreathing3D"/>;
export const G5BodyCirculation3DLab=props=><Lab {...props} quest="circulation" mountName="mountG5BodyCirculation3D"/>;
export const G5BodyExcretion3DLab=props=><Lab {...props} quest="excretion" mountName="mountG5BodyExcretion3D"/>;
