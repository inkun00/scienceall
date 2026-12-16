import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { shoreGoals } from '../physics/earthEvidence.js';
import { pinwheelAt, initialRecord, recordLines, shores, waterNames, samples, tideAt, drawnMl, pinwheelAngularSpeed } from '../physics/earthSeaUnit3d.js';

const loadRuntime = () => import('./earthSeaUnit3dRuntime.js');
const lessons = {
  surface: ['mountEarthSurface3D','지구를 둘러싼 것','바람개비를 육지와 바다의 흰 고리에 세우세요. 바람을 바꾸며 어느 쪽이 도는지 보세요.',
    '바람개비를 잡고 휠로 방향을 바꿔 보세요. 지구본을 끌어 돌려 보고, 바람이 멈추면 두 곳의 날개가 어떻게 되는지 관찰하세요. 흰 점이 가리키는 곳은 관찰 기록에 표시돼요. 지구를 둘러싼 공기를 대기라고 해요.'],
  area: ['mountEarthArea3D','푸른 칸을 세어 봐','돋보기 가운데로 비교판을 훑어 100칸을 모두 조사하세요.',
    '왼쪽 위 확대 화면으로 칸을 확인하세요. 이미 센 칸은 밝아져요. 왼쪽 두 블록을 오른쪽의 같은 색 비교대에 놓으세요. 꽉 찬 한 층은 10칸이에요.'],
  salt: ['mountSaltWater3D','물방울이 남긴 흔적','스포이트로 같은 쪽 접시에 물을 옮겨 보세요. 가열판의 금색 손잡이를 눌러 한쪽씩 가열할 수도 있어요.',
    '가열판에 올리기 전에도 접시에 물을 옮길 수 있어요. 적은 양으로 시작했다면 한쪽씩 가열한 뒤 더 담아 모두 20 mL씩 증발시키세요. 접시가 가열판에서 벗어날수록 물이 늦게 줄어요. 두 접시를 가열해 결정을 비교하세요. 달걀을 민물과 바닷물에 넣고 움직임이 잦아들면 눈높이에서 달걀과 비중계를 보세요. 민물은 순수한 물로 가정하고 증발 시간은 240배 빠르게 보여 줘요.'],
  coast: ['mountCoastTerrain3D','바닷가 사진의 자리','핀을 맞는 지형에 꽂고 드론으로 관찰하세요. 어느 쪽을 먼저 해도 좋아요.',
    '각 지형 바로 앞의 색깔 핀을 땅에 꽂고 드론 카메라로 특징을 확인해요. 네 곳을 모두 표시해 보세요.'],
  tides: ['mountTides3D','물이 물러난 뒤','왼쪽 앞 줄무늬 눈금자를 노란 고리에 세우세요. 오른쪽 시계의 바늘을 끌어 시간을 바꾸며 물에 잠긴 계단과 눈금을 비교하세요.',
    '물이 높아지는 때와 낮아지는 때를 각각 기록하세요. 배를 낮은 계단 위에 놓고 물이 차오를 때 다시 뜨는지 보세요. 이 항구는 약 12시간 25분마다 물높이가 되풀이되는 모형이에요.'],
  mudflat: ['mountMudflat3D','갯벌에 남긴 관찰 발자국','관찰경으로 조개, 게, 갯지렁이의 집을 찾아보세요.',
    '쓰레기 세 개를 하나씩 집어서 오른쪽 수거함에 떨어뜨리세요. 철새와 생물의 굴은 그대로 두세요.'],
};

function EarthSeaLab({ quest, value, change }) {
  const state = initialRecord(quest,value);
  const [mountName,title,instruction,guide] = lessons[quest];
  const rows = recordLines(quest,state).map((line,i)=>({label:['관찰 기록','비교 기록'][i],value:line}));
  if(state.atlas && ['surface','area'].includes(quest)) rows.push({label:'지구본의 흰 점',value:state.atlas});
  if (quest==='surface') for(const [k,label] of [['Land','육지'],['Sea','바다']]) {
    const id=pinwheelAt(state,k), installed=!!id;
    const speed=pinwheelAngularSpeed(k,state.breeze,state.rotation[id]);
    rows.push({label:label+' 날개',value:installed?(speed<0?'반대 방향 ':'')+(Math.abs(speed)*60/(2*Math.PI)).toFixed(0)+' 회/분 예상':'설치 전'});
  }
  if (quest==='salt') {
    rows.push({label:'스포이트',value:state.load ? waterNames[state.load]+' '+(state.loadedMl??20)+' mL' : '비어 있음'});
    for(const k of samples) if(drawnMl(state,k)>0) rows.push({label:waterNames[k]+' 가열',value:(state.activePlates.includes(k)?'가열 중 · ':state.progress[k]===1?'건조 · ':'')+drawnMl(state,k)+' / 20 mL · '+Math.round(state.temperatures[k])+' °C 모형값'});
    rows.push({label:'달걀을 넣어 본 물',value:samples.filter(k=>state.seen.includes('Egg'+k)).map(k=>waterNames[k]).join(' · ') || '관찰 전'});
  }
  if (quest==='tides') rows.push({label:'눈금자',value:state.gauge?'설치함':'노란 고리에 끼우기'});
  if (quest==='coast') rows.push({label:'방파제 앞 · 뒤 물이 오르내리는 크기',value:state.waveCm+' cm · 약 '+(state.waveCm*.22).toFixed(2)+' cm 모형값'});
  if (quest==='coast') for (const [key,[name,feature]] of Object.entries(shores)) {
    rows.push({label:name,value:state.seen.includes(key)?feature+(state.seen.includes('Pin'+key)?' · 핀 표시':' · 핀 없음'):state.seen.includes('Pin'+key)?'핀 표시 · 관찰 전':'관찰 전'});
  }
  if (quest==='tides') for (const r of state.readings) {
    rows.push({label:r.hour+'시 관측',value:r.cm+' cm · '+r.direction});
  }
  return <Matter3DShell loadRuntime={loadRuntime} mountName={mountName} ariaLabel={title+' 3D 관측대'}
    loadingText={title+' 관측대를 불러오는 중…'} value={value} change={change} defaultHint={instruction}
    research={{steps:shoreGoals(quest,state),close:({surface:'지구본·날개',area:'지구본·비교판',salt:'접시·수면',tides:'눈금·시계',coast:'지형',mudflat:'생물'})[quest]+' 확대'}}
    guideItems={[instruction,guide,'도구를 잡은 채 휠로 돌리고 Shift와 휠로 높이를 바꾸세요. 두 번째 손가락으로 좌우로 돌리거나 위아래로 드세요. 취소하려면 Esc, 시점 초기화로 전체를 다시 보세요.']} logItems={rows} toolbar={controls=>(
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
          {state.readings.length>0 && <button type="button" onClick={()=>controls.current?.undoTide()}>마지막 기록 지우기</button>}
          {state.readings.length>0 && <svg width="182" height="65" viewBox="0 0 182 65" role="img" aria-label="기록한 시각별 물높이">
            <path d="M8 2V48H175" fill="none" stroke="#4b696b"/>
            {[0,6,12,18,24].map(h=><text key={h} x={8+6.7*h} y={61} fontSize="10" textAnchor="middle" fill="#1b494e">{h}시</text>)}
            {state.readings.map(r=><circle key={r.hour} cx={8+6.7*r.hour} cy={48-.62*r.cm} r="3.25"
              fill={r.hour===state.hour?'#c04613':'#08788e'}><title>{r.hour}시 {r.cm} cm</title></circle>)}
            {state.gauge && <circle cx={8+6.7*state.hour} cy={48-.62*tideAt(state.hour).cm} r="5" fill="none" stroke="#c04613"/>}
          </svg>}
        </>}
        {quest==='coast' && <label>파도 흔들림 <select value={state.waveCm} onChange={e=>controls.current?.setWave(Number(e.target.value))}>
          {[0,1,2].map(cm=><option key={cm} value={cm}>{cm} cm</option>)}
        </select></label>}
        {quest==='salt' && <>
          <label className="story-slider-row">한 번에 뜰 양
            <input type="range" min="5" max="20" step="5" value={state.dose} disabled={!!state.load}
              onChange={e=>controls.current?.setDose(Number(e.target.value))}/>
            <output>{state.dose} mL</output>
          </label>
          <label>가열 세기 <select value={state.power} onChange={e=>controls.current?.setPower(Number(e.target.value))}>
            <option value={20}>약하게 · 20 W</option><option value={40}>세게 · 40 W</option>
          </select></label>
          <button type="button" disabled={samples.every(k=>state.progress[k]===1&&drawnMl(state,k)===20)}
            onClick={()=>controls.current?.heat()}>{state.heating?'가열 멈추기':'두 접시 가열'}</button>
        </>}
        {['area','surface'].includes(quest) && <button type="button" onClick={()=>controls.current?.turnGlobe()}>지구본 돌리기</button>}
        <button type="button" onClick={()=>controls.current?.overhead()}>위에서 보기</button>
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
