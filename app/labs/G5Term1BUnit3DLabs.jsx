import React from 'react';
import { volumes } from '../physics/g5SolutionVolume.js';
import BodyLab from './G5BodyLab.jsx';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, soluteComparisonTolerance, soluteComparisonMinimum } from '../physics/g5Term1BUnit3d.js';
import { solutionQuests, solutionsVersion } from '../physics/g5SolutionsEvidence.js';

const loadRuntime=()=>import('./g5Solutions3dRuntime.js');

const goals={
  dissolve:['물','알갱이','녹인 뒤'],
  'solute-type':['소금','설탕'],temperature:['낮은 수온','높은 수온'],
  concentration:['처음 진하기','물 추가'],compare:['묽은 용액','진한 용액']
};
const tips={
  dissolve:'알갱이가 남았을 때와 다 녹은 뒤 저울의 질량을 비교하세요.',
  'solute-type':'물의 양과 온도가 같을 때 바닥에 남은 두 물질의 양을 비교하세요.',
  temperature:'설탕의 양을 유지한 채 남은 알갱이가 수온에 따라 어떻게 달라졌는지 말해 보세요.',
  concentration:'소금의 양은 같은데 물을 더하면 진하기와 캡슐의 위치가 어떻게 달라지나요?',
  compare:'더 진한 소금물에서 빨대가 얼마나 잠겼는지 비교하세요.'
};
const comparisonNotes={
  dose:`서로 다른 비커에 한 종류씩, 각각 ${soluteComparisonMinimum} g 이상 넣으세요.`,
  mixed:'두 재료가 섞였어요. 섞인 쪽의 시료만 교체하고 한 종류씩 비교해 보세요.',
  water:'처음 자리로 돌아가 물 100 g씩으로 다시 비교하세요.',
  unequal:`두 재료의 양이 달라요. 차이를 ${soluteComparisonTolerance} g 이하로 맞추세요.`,
  pouring:'붓기를 끝내고 알갱이가 물에 들어갈 때까지 기다리세요.',
  stir:'마지막으로 부은 뒤 각 비커의 물속에서 막대를 좌우로 저으세요. 남는 양이 일정해지면 기록돼요.',
  ready:'같은 조건에서 비교한 결과예요.',
};
const notes={
  dissolve:{
    obstructed:'막대나 컵이 무게에 영향을 줘요. 비커와 저울에서 떼면 잴 수 있어요.',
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

function temperatureHelp(value,guide){
  const status=value?.comparisonStatus, b=value?.beakers?.[0];
  if(!b?.sugar && !value?.particles?.length)return guide;
  if(status==='heat' && value.setpoint>79.99){
    return value.plateContact?'가열 중이에요. 수온과 남은 알갱이의 양이 안정되면 기록돼요.':'설정은 80 °C예요. 비커를 가열판 위에 올려놓으세요.';
  }
  if(status==='cool' && (value.setpoint<20.01 || !value.plateContact))
    return '식는 중이에요. 수온이 20 °C에 가까워지면 다시 생기는 결정을 관찰하세요.';
  if(status==='settling' && value.setpoint>79.99 && value.plateContact)
    return '가열판은 80 °C로 설정했어요. 실제 물의 온도와 남은 결정을 살펴보세요.';
  return null;
}
function Assist({controls}){
  const [auto,setAuto]=React.useState(true);
  return <button type="button" aria-pressed={auto} onClick={()=>{
    controls.current?.setAssist(!auto);setAuto(!auto);
  }}>기울임 도움 {auto?'켜짐':'꺼짐'}</button>;
}
function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const pouring=['dissolve','solute-type','temperature','concentration'].includes(quest);
  const guideItems=[guide,'기구를 잡은 채 둘째 손가락을 위아래로 끌거나 Alt+드래그로 높이를 바꿔요. Shift+Q/E로도 높이를 조절할 수 있어요.',
    '끌다가 Esc를 누르거나 실험 화면 밖에서 놓으면 위치를 되돌려요. 이미 옮긴 물과 재료, 온도 변화는 남아요.'];
  if(quest==='dissolve')guideItems.push('저울은 빈 비커를 뺀 질량을 나타내요. 막대 끝이 용액 속에 있거나 도구가 비커를 누르면 질량 기록을 잠시 멈춰요.');
  if(quest==='solute-type')guideItems.push('A와 B는 비커에 붙어 있어요. 위치를 바꾸어도 재료는 같은 비커 안에 남아요. 시료를 교체하면 그 비커만 물 100 g으로 바꿔요. 계량 컵은 따로 다시 채우세요.');
  if (quest==='compare') guideItems.push('비중계는 빨대 밑에 추를 넣고 양 끝을 막아 만들었어요. ‘눈높이에서 보기’를 누르고 수면에 닿는 눈금을 읽으세요. 빨대 바닥부터 잰 길이예요.');
  if (pouring) guideItems.push('기울임 도움을 끄면 비커 위에서도 컵이 바로 서 있어요. 컵을 잡고 둘째 손가락을 좌우로 끌거나 Shift+드래그, Q/E, Shift+휠로 기울이세요. 38°를 넘으면 알갱이가 흘러요.',
    '‘다시 채우기’는 컵만 채워요. 재료를 더 부으면 바뀐 양으로 다시 관찰하세요.');
  guideItems.push('‘처음 자리로’를 누르면 이 실험의 기구와 관찰 기록이 초기화돼요.');
  if (quest==='temperature') guideItems.push('손잡이를 누른 채 반원 눈금을 따라 움직여요. 가열판 앞의 숫자는 설정 온도예요. 비커의 온도계로 물의 온도 변화를 보세요.',
    '수업용 모형은 가열과 냉각 시간을 줄였어요. 설정을 바꾼 뒤 약 15초, 비커를 쟁반에 옮겨 식힐 때는 약 1분 기다리세요. 가열판이 80 °C일 때 물은 약 78.9 °C예요.');
  if (quest==='concentration') guideItems.push('이 모형에서 소금 15~18 g은 보통 10초 안팎이면 첫 기록이 떠요. 양에 따라 더 오래 걸려요.',
    '주황색 밀도 구슬은 속에 물이 들어가지 않게 밀봉한 작은 캡슐이에요. 물을 더하면 구슬의 위치가 어떻게 달라지나요?',
    '주사기의 한 눈금은 2 mL예요. 손잡이를 당기면 왼쪽 급수 비커의 물이 주사기로 들어와요. 밀면 다른 관을 따라 가운데 실험 비커로 나가요. 두 밸브가 물이 거꾸로 흐르는 걸 막아 줘요.',
    '급수 비커가 비면 손잡이를 당겨도 물이 더 들어오지 않아요. 이 모형에서는 주사기의 빈 공간을 공기로 보고, 밀면 남은 물부터 내보내요. 관 속 물의 양은 계산에서 빼요.',
    '주사기 눈금은 물 1 mL를 약 1 g으로 봐요. 녹은 소금과 바닥의 결정까지 합친 부피가 175 mL를 넘으면 소금물이 흘러나와요. ‘비커 비우기’를 누르면 실험 비커 100 mL, 급수 비커 160 mL, 주사기 40 mL로 다시 시작해요.');
  if (quest==='dissolve' || quest==='solute-type') guideItems.push('젓지 않아도 천천히 녹아요. 이 모형에서는 수십 초면 변화가 작아져요. 실제로 걸리는 시간은 알갱이 크기와 젓는 속도에 따라 달라요.');
  if(pouring)guideItems.push('부피는 밀도 표와 바닥에 남은 결정으로 추정해요. 유리 막대와 구슬이 밀어내는 부피는 생략해요. 온도에 따른 부피 변화는 물의 팽창률로 어림해요.');
  const solution=solutionQuests.includes(quest);
  const entries=value?.solutionsVersion===solutionsVersion?value.entries:[];
  const readings=quest==='solute-type' ? [0,1].map(i=>{
    const b=value?.beakers?.[i];
    return {label:i?'B 비커에 들어간 양':'A 비커에 들어간 양',value:
      `소금 ${(b?.salt??0).toFixed(1)} g · 설탕 ${(b?.sugar??0).toFixed(1)} g`};
  }) : [];
  const b=value?.beakers?.[0];
  if (b && quest==='temperature') readings.push({label:'비커에 들어간 양',value:`물 ${b.water.toFixed(1)} g · 설탕 ${b.sugar.toFixed(1)} g`},
    {label:'현재 온도',value:`설정 ${value.setpoint.toFixed(1)} °C · 물 ${value.temp.toFixed(1)} °C`});
  if (b && quest==='concentration') {
    readings.push({label:'비커에 남은 양',value:`물 ${b.water.toFixed(1)} g · 소금 ${b.salt.toFixed(2)} g`});
    if (Number.isFinite(value.sourceWater) && Number.isFinite(value.barrelWater))
      readings.push({label:'급수 장치에 남은 물',value:`급수 비커 ${value.sourceWater.toFixed(1)} mL · 주사기 ${value.barrelWater.toFixed(1)} mL`});
    if (value.overflow>0) readings.push({label:'넘친 양',value:`물 ${value.overflow.toFixed(2)} g · 소금 ${(value.overflowSalt??0).toFixed(2)} g`});
  }
  const status=value?.comparisonStatus;
  const suggested=quest==='temperature'?temperatureHelp(value,guide):null;
  const feedback=suggested? suggested:status==='ready'?tips[quest]:status==='overflow' && quest!=='concentration'?
    (quest==='solute-type'?'시료가 넘쳤어요. 넘친 비커의 시료를 교체하세요.':'비커가 넘쳤어요. 처음 자리로 돌아가 다시 준비하세요.'):
    notes[quest]?.[status]??comparisonNotes[status]??guide;
  if (solution) {
    for(const [i,sample] of (value?.beakers??[]).entries()){
      if(!pouring || !sample?.dissolved)continue;
      const {liquid,solid,total}=volumes(sample,value.temp);
      readings.push({label:(quest==='solute-type'?(i?'B · ':'A · '):'')+'부피 추정',
        value:total.toFixed(1)+' mL · 용액 '+liquid.toFixed(1)+' mL · 남은 결정 '+solid.toFixed(1)+' mL'});
    }
    if(value?.spilledGrams>.001)readings.push({label:'쟁반에 흘린 알갱이',value:value.spilledGrams.toFixed(2)+' g'});
    if(quest!=='concentration' && value?.overflow>0)readings.push({label:'넘친 시료',
      value:'물 '+value.overflow.toFixed(2)+' g · 소금 '+value.overflowSalt.toFixed(2)+' g · 설탕 '+value.overflowSugar.toFixed(2)+' g'});
    readings.push({label:'비교 조건',value:feedback});
  }
  return <Matter3DShell {...{mountName,loadRuntime,value}}
    change={next=>change(current=>({...next,tools:current?.tools}))}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={feedback} guideItems={guideItems}
    research={{steps:goals[quest].map((label,i)=>[label,!!entries?.[i]]),close:'가까이 보기'}}
    logItems={[...readings,...labels.map((label,i)=>{
      const o=value?.observations?.[i];
      const water=quest==='concentration' && o?` · 물 ${o.water.toFixed(1)} g`:'';
      return {label,value:entries?.[i]?entries[i]+water:'관찰 전'};
    })]}
    toolbar={controls=><div className="story-controls-row">
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {pouring && <>
        <Assist controls={controls} key={quest}/>
        <button type="button" onClick={()=>controls.current?.refill?.()}>다시 채우기</button>
      </>}
      {quest==='solute-type' && ['A','B'].map((label,i)=><button type="button" key={label}
        onClick={()=>controls.current?.replaceSample?.(i)}>{label} 시료 교체</button>)}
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
function bodyLab(quest) {
  return props=><BodyLab {...props} key={quest} quest={quest}/>;
}
export const G5BodyMuscles3DLab=bodyLab('muscles');
export const G5BodyDigestion3DLab=bodyLab('digestion');
export const G5BodyBreathing3DLab=bodyLab('breathing');
export const G5BodyCirculation3DLab=bodyLab('circulation');
export const G5BodyExcretion3DLab=bodyLab('excretion');
