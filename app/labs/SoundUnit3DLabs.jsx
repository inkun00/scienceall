import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { soundRecord, soundGoals, sampleLabel } from '../physics/soundEvidence.js';
import { lengths, panels, noiseReading } from '../physics/soundUnit3d.js';

const loadRuntime = () => import('./soundUnit3dRuntime.js');
const rulerSetup='앞줄 자의 눈금을 받침 오른쪽 모서리에 맞추고 금색 나사를 조이세요.';
const lessons = {
  vibrate: ['mountSoundVibrate3D','움직임으로 소리 찾기','빨간 북채 머리를 끌어 북, 철금, 고무줄 위에서 놓으세요.',
    '북채를 잡고 휠 아래로 내리치고 위로 올려요. 북 가운데와 가장자리를 쳐서 쌀알이 뛰는 높이를 비교하세요. 악기를 직접 두드리거나 고무줄을 당겨 보세요. 울리는 악기를 누르면 떨림이 멎어요.'],
  volume: ['mountSoundVolume3D','작게 울리는 방송 신호',rulerSetup,
    '오른쪽 끝을 살짝 눌렀다 놓으세요. 이번에는 아래로 깊이 누르거나 위로 당겨 놓으세요. 같은 길이에서 불이 켜진 칸 수를 비교해요. 8~16 cm 사이에서 길이도 바꿀 수 있어요.'],
  pitch: ['mountSoundPitch3D','높은 음의 암호',rulerSetup,
    '끝을 당기면 세기가 달라져요. 짧게 누르면 70 %로 다시 튕길 수 있어요. 나사를 풀고 밀어서 8~16 cm 사이를 탐색하세요. 8, 12, 16 cm 세 눈금을 모두 비교해요. 뒤쪽 철금도 눌러 보세요.'],
  medium: ['mountSoundMedium3D','소리가 건넌 길','스피커의 노란 단추와 앞쪽 측정기를 사용해 세 통로에서 소리를 받아 보세요.',
    '스피커를 길게 누르면 소리가 반복돼요. 다시 누르면 멈춰요. 측정기를 먼저 놓고 짧게 눌러도 돼요. 통로와 거리를 바꿔 걸린 시간을 비교하세요. 소리의 이동은 불빛으로 1,200배 느리게 보이고, ms는 1초의 1,000분의 1이에요.'],
  noise: ['mountSoundNoise3D','옆방을 위해 볼륨 내리기','옆방 소리 듣기를 켜고, 판을 하나씩 스피커와 측정기 사이 홈에 끼우세요.',
    '같은 음량에서 빈 판과 다른 판을 비교해요. dB는 소리의 크기를 나타내며 이 실험의 수치는 가정한 값이에요. 판을 꺼낼 땐 앞줄로 당기세요. 스피커를 위아래로 끌어 소리 자체를 줄일 수도 있어요.'],
};

function SoundLab({quest,value,change}) {
  const state=soundRecord(quest,value);
  const [mountName,title,instruction,guide]=lessons[quest];
  const rows=state.seen.map((key,i)=>({label:'관찰 '+(i+1)+(quest==='noise' ? ' · 스피커 '+state.heard[key]+' dB' : ''),value:sampleLabel(quest,state,key)}));
  if(quest==='pitch') {
    const extra=state.trials.filter(cm=>!lengths.includes(cm));
    if(extra.length) rows.push({label:'다른 길이',value:extra.map(cm=>cm+' cm · '+(cm<12?'12 cm보다 높은 소리':'12 cm보다 낮은 소리')).join(' / ')});
  }
  if (!rows.length) rows.push({label:'관찰 기록',value:'첫 소리를 기다려요'});
  if (quest==='noise') rows.push({label:'옆방 예상값',value:(state.panel ? panels[state.panel].name : '열린 홈')+
    ' · '+Math.round(noiseReading(state.panel ?? 'Empty',state.sourceDb).db)+' dB'});
  return <Matter3DShell loadRuntime={loadRuntime} mountName={mountName} ariaLabel={title+' 3D 실험대'}
    loadingText={title+' 실험대를 불러오는 중…'} value={value} change={change} showLiveReading="below" defaultHint={state.mount==='locked' ? '오른쪽 끝을 눌러 튕기세요. 노란 나사를 누르면 풀려요.' :
      state.mount==='loose' ? '노란 나사를 눌러 조이세요.' : instruction}
    research={{steps:soundGoals(quest,state),close:({vibrate:'악기',volume:'자·세기',pitch:'자·철금',medium:'측정 통로',noise:'소음계·판'})[quest]+' 확대'}}
    guideItems={[instruction,guide,
      ...(['volume','pitch'].includes(quest) ? ['자를 든 채 휠로 돌리고 Shift와 휠로 양쪽 끝을 기울여요. 터치할 때는 두 번째 손가락을 좌우로 밀어 돌리고 위아래로 밀어 기울여요.', '수평으로 맞춰 끼우고 나사를 오른쪽으로 밀어 조이세요. 왼쪽으로 풀고 앞으로 끌어 빼세요. 떨림은 크게, 느리게 보여 줘요.'] : []),
      (quest==='vibrate'?'북채는 휠 아래로 치고 위로 올려요. Alt와 휠로 높이를 조금씩 바꾸고 Shift와 휠로 돌려요. ':'도구를 잡고 휠로 돌려요. ')+'터치에서는 두 번째 손가락으로 위아래나 좌우로 움직이세요. Esc로 취소할 수 있어요. 수치는 실험 모형에서 계산한 값이에요.']} logItems={rows} toolbar={controls=>(
      <div className="story-controls-row">
        {(quest==='pitch'||quest==='volume') && <>
          <label>{state.mount==='tray'?'자 미장착':'나온 길이 '+state.length+' cm'} <input type="range" min="8" max="16" step="0.1"
            disabled={state.mount!=='loose'} value={state.length}
            onChange={e=>controls.current?.setLength(Number(e.target.value))}/></label>
          <label>비교 눈금 <select disabled={state.mount!=='loose'}
            value={state.mount!=='tray'&&lengths.includes(state.length) ? state.length : ''}
            onChange={e=>controls.current?.setLength(Number(e.target.value))}>
            <option disabled value="">길이 선택</option>
            {lengths.map(cm=><option key={cm} value={cm}>{cm} cm</option>)}
          </select></label>
        </>}
        {quest==='noise' && <>
          <label>스피커 {state.sourceDb} dB <input type="range" min="54" max="72" value={state.sourceDb}
            onChange={e=>controls.current?.setSource(Number(e.target.value))}/></label>
          <button type="button" onClick={()=>controls.current?.setListening(true)}>옆방 소리 듣기</button>
          <button type="button" onClick={()=>controls.current?.setListening(false)}>듣기 멈추기</button>
        </>}
        <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      </div>
    )}/>;
}

export const SoundVibrate3DLab = props=><SoundLab {...props} quest="vibrate"/>;
export const SoundVolume3DLab = props=><SoundLab {...props} quest="volume"/>;
export const SoundPitch3DLab = props=><SoundLab {...props} quest="pitch"/>;
export const SoundMedium3DLab = props=><SoundLab {...props} quest="medium"/>;
export const SoundNoise3DLab = props=><SoundLab {...props} quest="noise"/>;
