import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { initialRecord, recordLines, shores, waterNames, samples } from '../physics/earthSeaUnit3d.js';

const loadRuntime = () => import('./earthSeaUnit3dRuntime.js');
const lessons = {
  surface: ['mountEarthSurface3D','지구를 둘러싼 것','바람개비를 앞쪽에서 같은 색의 육지와 바다 관측대로 옮기세요.',
    '두 곳 모두에서 날개가 도는지 살펴보세요. 지구를 둘러싼 공기를 대기라고 해요.'],
  area: ['mountEarthArea3D','푸른 칸을 세어 봐','돋보기 가운데로 비교판을 훑어 100칸을 모두 조사하세요.',
    '왼쪽 위 확대 화면으로 칸을 확인하세요. 이미 센 칸은 밝아져요. 왼쪽의 두 블록도 들어 비교하세요. 꽉 찬 한 층은 10칸이에요.'],
  salt: ['mountSaltWater3D','물방울이 남긴 흔적','스포이트를 비커 위에서 놓아 20 mL를 뜨고 같은 쪽 접시로 옮겨 놓으세요.',
    '두 접시를 가열해 남은 결정을 비교하세요. 두 비커 속 달걀을 각각 들어 놓아 보세요. 옆에 뜬 비중계의 줄무늬가 물 밖으로 얼마나 나왔나요?'],
  coast: ['mountCoastTerrain3D','바닷가 사진의 자리','드론을 지형 위로 옮겨 바위와 모래의 모습을 관찰하세요.',
    '각 지형 바로 앞에 놓인 색깔 핀을 들어 관찰한 자리에 꽂으세요. 네 곳을 모두 표시해 보세요.'],
  tides: ['mountTides3D','물이 물러난 뒤','시간을 바꾸며 눈금과 계단에 닿는 물높이를 비교하세요.',
    '물이 높아지는 때와 낮아지는 때를 각각 기록하세요. 떠 있는 배를 들어 놓으면 다시 수면에 떠요.'],
  mudflat: ['mountMudflat3D','갯벌에 남긴 관찰 발자국','관찰경으로 조개, 게, 갯지렁이의 집을 찾아보세요.',
    '쓰레기 세 개를 하나씩 집어서 오른쪽 수거함에 떨어뜨리세요. 철새와 생물의 굴은 그대로 두세요.'],
};

function EarthSeaLab({ quest, value, change }) {
  const state = initialRecord(quest,value);
  const [mountName,title,instruction,guide] = lessons[quest];
  const rows = recordLines(quest,state).map((line,i)=>({label:['관찰 기록','비교 기록'][i],value:line}));
  if (quest==='salt') {
    rows.push({label:'스포이트',value:state.load ? waterNames[state.load]+' 20 mL' : '비어 있음'});
    rows.push({label:'놓아 본 달걀',value:samples.filter(k=>state.seen.includes('Egg'+k)).map(k=>waterNames[k]).join(' · ') || '관찰 전'});
  }
  if (quest==='coast') for (const [key,[name,feature]] of Object.entries(shores)) {
    rows.push({label:name,value:state.seen.includes(key)?feature+(state.seen.includes('Pin'+key)?' · 핀 표시':''):'관찰 전'});
  }
  if (quest==='tides') for (const r of state.readings) {
    rows.push({label:r.hour+'시 관측',value:r.cm+' cm · '+r.direction});
  }
  return <Matter3DShell loadRuntime={loadRuntime} mountName={mountName} ariaLabel={title+' 3D 관측대'}
    loadingText={title+' 관측대를 불러오는 중…'} value={value} change={change} defaultHint={instruction}
    guideItems={[instruction,guide]} logItems={rows} toolbar={controls=>(
      <div className="story-controls-row">
        {quest==='surface' && <label>바람 세기 <select value={state.breeze} onChange={e=>controls.current?.setBreeze(Number(e.target.value))}>
          <option value={0}>멈춤</option><option value={1}>약한 바람</option><option value={2}>센 바람</option>
        </select></label>}
        {quest==='tides' && <>
          <label className="story-slider-row">관측 시간
            <input type="range" min="0" max="24" step="1" value={state.hour}
              onChange={e=>controls.current?.setHour(Number(e.target.value))}/>
            <output>{state.hour}시</output>
          </label>
          <button type="button" onClick={()=>controls.current?.recordTide()}>물높이 기록</button>
        </>}
        {quest==='coast' && <label>파도 흔들림 <select value={state.waveCm} onChange={e=>controls.current?.setWave(Number(e.target.value))}>
          {[0,1,2].map(cm=><option key={cm} value={cm}>{cm} cm</option>)}
        </select></label>}
        {quest==='salt' && <button type="button" disabled={samples.some(k=>state.progress[k]!==0) || state.heating}
          onClick={()=>controls.current?.heat()}>두 접시 가열</button>}
        {['area','surface'].includes(quest) && <button type="button" onClick={()=>controls.current?.turnGlobe()}>지구본 돌리기</button>}
        {['area','coast','mudflat'].includes(quest) && <button type="button" onClick={()=>controls.current?.overhead()}>위에서 보기</button>}
        <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      </div>
    )}/>;
}

export const EarthSurface3DLab = props => <EarthSeaLab {...props} quest="surface"/>;
export const EarthArea3DLab = props => <EarthSeaLab {...props} quest="area"/>;
export const SaltWater3DLab = props => <EarthSeaLab {...props} quest="salt"/>;
export const CoastTerrain3DLab = props => <EarthSeaLab {...props} quest="coast"/>;
export const Tides3DLab = props => <EarthSeaLab {...props} quest="tides"/>;
export const Mudflat3DLab = props => <EarthSeaLab {...props} quest="mudflat"/>;
