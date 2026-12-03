import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { initialRecord, lengths, observationLabel, panels, noiseReading } from '../physics/soundUnit3d.js';

const loadRuntime = () => import('./soundUnit3dRuntime.js');
const lessons = {
  vibrate: ['mountSoundVibrate3D','움직임으로 소리 찾기','빨간 북채를 들어 동그란 머리를 악기 위에 놓으세요.',
    '북, 철금, 고무줄 상자를 차례로 두드려 보세요. 북의 막이 떨릴 때 쌀알은 어떻게 움직이나요?'],
  volume: ['mountSoundVolume3D','작게 울리는 방송 신호','파란 자의 오른쪽 끝을 살짝 눌렀다 놓으세요.',
    '이번에는 자 끝을 화면 아래로 더 끌어내려 놓으세요. 같은 길이에서 소리 크기와 불이 켜지는 칸 수를 비교하세요.'],
  pitch: ['mountSoundPitch3D','높은 음의 암호','자의 길이를 고른 뒤 파란 자의 오른쪽 끝을 눌렀다 놓으세요.',
    '세 길이에서 같은 세기로 튕겨요. 짧은 자와 긴 자의 소리를 듣고 뒤쪽 철금 막대도 하나씩 눌러 보세요.'],
  medium: ['mountSoundMedium3D','소리가 건넌 길','앞쪽 측정기를 들고 둥근 끝을 나무, 물, 공기 통로에 차례로 대고 놓으세요.',
    '세 스피커가 같은 소리를 내요. 이 실험대에서는 어디에서 소리가 가장 또렷하게 들리나요?'],
  noise: ['mountSoundNoise3D','옆방을 위해 볼륨 내리기','앞줄의 빈 판을 들어 스피커와 측정기 사이 홈에 끼우세요.',
    '다른 판을 같은 홈에 끼우세요. 옆방에서 들리는 소리가 작아지면 초록 막대가 짧아지고 측정값도 낮아져요.'],
};

function SoundLab({quest,value,change}) {
  const state=initialRecord(quest,value);
  const [mountName,title,instruction,guide]=lessons[quest];
  const rows=state.seen.map((key,i)=>({label:'관찰 '+(i+1),value:observationLabel(quest,key)}));
  if (!rows.length) rows.push({label:'관찰 기록',value:'첫 소리를 기다려요'});
  if (quest==='noise') rows.push({label:'지금 옆방',value:(state.panel ? panels[state.panel].name : '열린 홈')+
    ' · '+Math.round(noiseReading(state.panel ?? 'Empty').db)+' dB'});
  return <Matter3DShell loadRuntime={loadRuntime} mountName={mountName} ariaLabel={title+' 3D 실험대'}
    loadingText={title+' 실험대를 불러오는 중…'} value={value} change={change} defaultHint={instruction}
    guideItems={[instruction,guide]} logItems={rows} toolbar={controls=>(
      <div className="story-controls-row">
        {quest==='pitch' && <label>밖으로 나온 길이 <select value={state.length}
          onChange={e=>controls.current?.setLength(Number(e.target.value))}>
          {lengths.map(cm=><option key={cm} value={cm}>{cm} cm</option>)}
        </select></label>}
        {quest==='noise' && <>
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
