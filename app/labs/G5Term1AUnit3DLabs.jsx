import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import {
  lessons, record, fossils, fossilClues, fossilConclusions, sediments, lightPath, media, lightObservation,
} from '../physics/g5Term1AUnit3d.js';
import { capacity, classroomSpeed, sandDensities, speedOptions, diameters, floorY, waterY, cellIndex, cellHeight, bedHeight, settlingSpeed, soilColors } from '../physics/g5Sediment.js';
import './g5-strata.css';

const loadStrata=()=>import('./g5Term1AUnit3dRuntime.js');
const loadLight=()=>import('./g5Light3dRuntime.js');

const cm=metres=>(100*metres).toFixed(2)+' cm';
const mudSeconds=(waterY-floorY)/settlingSpeed(diameters[2]);
function elapsedTime(seconds) {
  const tenths=Math.round(seconds*10), minutes=Math.floor(tenths/600);
  return (minutes ? minutes+'분 ' : '')+((tenths%600)/10).toFixed(1)+'초';
}
const depositionGuide=[
  '컵을 더 기울일수록 흙이 빨리 나와요. 컵을 잡은 채 마우스 휠을 굴려도 기울기를 바꿀 수 있어요. 흙을 흘리면 왼쪽 흙삽을 그 위로 끌어 컵으로 돌려보내세요.',
  '흙이 모두 가라앉으면 ‘위에서 보기’를 눌러 보세요. 흙을 톡 짚으면 그곳의 층을 볼 수 있어요. 높은 곳에서 낮은 쪽으로 여러 번 밀어 보세요. 손을 뗀 뒤 한곳을 1초쯤 꾹 누르면 흙이 다져져요.',
  '어떤 재료든 막대로 저어서 띄울 수 있어요. 세 재료의 속도를 비교하려면 같은 곳에 원하는 순서로 모은 뒤 저어 보세요. 도착 순서를 관찰한 뒤 흙을 다져요. 더 부었다면 새로 쌓인 곳을 다시 다져 보세요. ‘시점 초기화’를 누르면 컵까지 모두 보여요.',
  `처음 물 깊이는 ${Math.round((waterY-floorY)*100)} cm예요. 1배에서는 20 ℃의 잔잔한 물에서 크기가 다른 석영 알갱이가 가라앉는 속도를 사용해요. 모래를 붓기 전에는 알갱이 크기가 같고 더 무거운 모래로 바꾸어 비교할 수 있어요. 600배에서는 물속 속도를 모두 600배로 높여요.`,
  '‘수업용 빠르게’에서는 세 재료의 물속 속도에 같은 값을 더해요. 자갈, 모래, 진흙 순으로 빠르지만 실제 속도의 비율은 달라져요. 수조 안에서 알갱이가 떨어지는 동안 수업용 관찰 시간과 1배·600배의 모형 시간을 따로 재요.',
  '한곳에 많이 부어 흙이 수면 가까이 쌓이면 새로 들어온 흙이 옆으로 퍼져요. 이 수조의 수면 높이는 일정해요.',
  '흙은 한 묶음을 여덟 등분해서 부어요. 바닥을 작은 칸으로 나누어 쌓인 양과 빈틈으로 두께를 계산해요. 흙이 흘러나오고 퍼지고 다져지는 정도는 수업용 예시예요. 물살, 알갱이의 뭉침, 암석으로 굳는 과정은 다루지 않아요.',
];

function SedimentLog({state}) {
  const moving=[0,0,0];
  for (const {i,n} of state.sinking) moving[i]+=n;
  const heights=state.cells.map((_,k)=>cellHeight(state,k));
  const high=Math.max(...heights), low=Math.min(...heights);
  const k=state.hand ? cellIndex(state.hand.x,state.hand.z) : heights.indexOf(high);
  const comparison=state.comparison;
  const layers=[];
  for (const {i,height} of state.cells[k]) {
    if (layers.at(-1)?.i===i) layers.at(-1).height+=height;
    else layers.push({i,height});
  }
  return <div className="strata-inventory">
    <table>
      <caption>재료마다 {capacity}묶음씩 시작해요.</caption>
      <thead><tr>{['재료','컵 안','이동 중','쌓임','흘림'].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{sediments.map((name,i)=><tr key={name}>
        <th scope="row">{name} <span>{diameters[i]} mm</span></th>
        <td>{state.remaining[i]}</td><td>{moving[i]}</td><td>{capacity-state.remaining[i]-moving[i]-state.spilled[i]}</td><td>{state.spilled[i]}</td>
      </tr>)}</tbody>
    </table>
    <strong>손 아래 {cm(heights[k])} · 아래층 → 위층</strong>
    {layers.length ? <div className="strata-detail">
      <div className="strata-section" aria-hidden="true">
        {layers.map(({i,height},j)=><span key={j}
          style={{background:soilColors[i],height:100*height/heights[k]+'%'}}/>)}
      </div>
      <ol aria-label="손 아래 쌓인 층" tabIndex={0}>
        {layers.map(({i,height},j)=><li key={j} style={{borderColor:soilColors[i]}}>
          {j+1}. {sediments[i]} · {cm(height)}
        </li>)}
      </ol>
    </div> : <p>이곳에는 쌓인 층이 없어요.</p>}
    <p>수조 전체 · 가장 높은 곳 {cm(high)} · 가장 낮은 곳 {cm(low)} · 높이 차 {cm(high-low)}</p>
    {comparison && <div className="strata-compare">
      <strong>마지막 {comparison.kind==='tamp'?'다지기':'밀기'} 전 → 후</strong>
      <p>{comparison.kind==='tamp'?'누른':'출발한'} 곳의 두께 {cm(comparison.before)} → {cm(heights[comparison.k])}</p>
      <p>수조 전체 높이 차 {cm(comparison.range)} → {cm(high-low)}</p>
    </div>}
    {state.swirl && <p>최근에 저은 시료 · 화면에서 잰 시간<br/>
      {state.swirl.materials.map(i=>{
        const at=state.swirl.arrivals.find(a=>a.i===i);
        return sediments[i]+' '+(at?at.t.toFixed(3)+'초':'이동 중');
      }).join(' · ')}</p>}
    <p>혼합 시료 도착 순서 · {state.sortArrival.map(i=>sediments[i]).join(' → ') || '관찰 전'}</p>
    <p>수조 전체 평균 두께 {cm(bedHeight(state))}</p>
    {state.entries[3] && <p>다지기 전 → 후 평균 두께 · {state.entries[3]}</p>}
    <p>뒤집히거나 흐트러지지 않은 지층에서는 아래층일수록 먼저 쌓였어요.</p>
  </div>;
}

function FossilLog({state,i}) {
  return <div className="strata-fossil">{state.dust[i]===1 ? <>
    <strong>{fossils[i]}</strong><p>{fossilClues[i]}</p>
    {state.matches[i]>=0 ? fossilConclusions[i] : '표본을 알맞은 앞줄 자료 위로 옮기세요.'}
  </> : (state.guesses[i]>=0?'예상한 자료를 확인하세요 · ':'')+'흙을 털어 낸 면적 '+Math.floor(state.dust[i]*100)+'%'}</div>;
}

function LightTools({quest,controls}) {
  const [mode,setMode]=React.useState('move');
  const modes=[['move','옮기기'],['turn','돌리기']];
  if (quest!=='refraction') modes.push(['height','높이']);
  if (quest==='straight') modes.push(['pitch','기울기']);
  return <div className="story-controls-row" role="group" aria-label="기구 끌기 방식" style={{width:'100%'}}>
    {modes.map(([key,label])=><button key={key} type="button" aria-pressed={mode===key}
      onClick={()=>controls.current?.setDragMode(key,setMode)}>{label}</button>)}
  </div>;
}

const goals={
  deposition:['자갈','모래','진흙','다지기','도착 순서'],
  layers:['경계 1','경계 2','경계 3','단층','습곡'],
  grains:['이암','사암','역암','산 반응'],
  mold:['누르기','꺼내기','채우기','굳히기','분리'],
  clues:['왼쪽 표본','가운데 표본','오른쪽 표본'],
  visibility:['눈에 도달','빛길 차단'],straight:['세 구멍 통과'],
  reflection:['빛받이에 닿음'],refraction:['조금 비스듬히','더 비스듬히'],lens:['초점 찾기']
};
function Lab({quest,mountName,value,change}) {
  const [title,guide,labels,details=[]]=lessons[quest];
  const state=record(quest,value);
  const deposition=quest==='deposition';
  const strata=mountName.startsWith('mountG5Strata');
  const loadRuntime=strata ? loadStrata : loadLight;
  const logItems=deposition ? [{label:'수조 관찰 기록',value:<SedimentLog state={state}/>}]
    : labels.map((label,i)=>{
    let result=state.entries[i] ? lightObservation(quest,state.entries[i]) : '관찰 전';
    if (quest==='mold' && i===0 && state.aligned && state.stage===0) result='껍데기를 아래로 누르세요';
    if (quest==='clues') result=<FossilLog state={state} i={i}/>;
    return {label,value:result};
  });
  if(!strata && state.recent.length)logItems.push({label:'최근 관찰 · 최신순',
    value:<ol className="optical-records">{state.recent.map((v,i)=><li key={i}>{lightObservation(quest,v)}</li>)}</ol>});
  const lightGuide=['광원 위 전원 스위치를 눌러 끄고 켜세요. 기구가 멈추면 빗나간 경우까지 최근 4회를 남겨요. 끌던 중 Esc나 화면 밖에서 놓으면 취소해요.',
    ...(quest==='lens'?[]:['‘돌리기’를 누르고 광원이나 거울을 좌우로 끌어요. 잡은 채 둘째 손가락을 좌우로 움직이거나 Q/E, Shift+휠로도 돌려요.']),
    ...(['visibility','straight','reflection'].includes(quest)?['‘높이’에서 위아래로 끌면 깊이는 그대로예요. 잡은 채 둘째 손가락을 위아래로 움직이거나 Alt+드래그로도 높이를 바꿔요.']:[]),
    ...(quest==='straight'?['‘기울기’에서 손전등을 위아래로 끌거나 잡고 Shift+Q/E로 빛을 올리고 내려요.']:[]),
    ...(quest==='refraction'?['광원은 수조 앞면에서 같은 높이로 비춰요. 방향을 바꾸면 수조를 넘어 반대편으로 옮겨요.']:[]),
    ...(quest==='lens'?['기구는 레일을 따라 움직여요. 잡은 채 둘째 손가락을 좌우로 움직여 조금씩 밀거나 Q/E, Shift+휠로 0.5 cm씩 옮겨요.']:[]),
    ...details];
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{value,mountName,loadRuntime,logItems}} change={save} research={{steps:goals[quest].map((l,i)=>[l,!!state.entries[i]]),close:'가까이 보기'}}
    resetLabel="기구·기록 초기화"
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={[guide,...(strata ? [...(deposition ? depositionGuide : details),'기구를 잡고 Q/E, Shift+휠 또는 둘째 손가락을 위아래로 움직여 높이를 조절해요. 컵은 휠이나 둘째 손가락 좌우로 기울여요. Esc 또는 화면 밖에서 놓으면 이번 동작을 취소해요.'] : lightGuide)]}
    toolbar={controls=><div className={strata ? 'story-controls-row strata-toolbar' : 'story-controls-row'}>
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {(deposition || !strata) && <button type="button" onClick={()=>controls.current?.overhead()}>위에서 보기</button>}
      {!strata && <button type="button" aria-pressed={state.powered}
        onClick={()=>controls.current?.togglePower()}>광원 {state.powered?'켜짐':'꺼짐'}</button>}
      {!strata && quest!=='lens' && <LightTools key={quest} {...{quest,controls}}/>}
      {deposition && <div className="strata-time" role="group" aria-label="가라앉는 과정 보기">
        <label>모래 종류 <select value={state.sandDensity} disabled={state.remaining[1]!==capacity}
          onChange={e=>controls.current?.setSandDensity(Number(e.target.value))}>
          {sandDensities.map(d=><option key={d} value={d}>{d===sandDensities[0]?'보통 모래':'더 무거운 모래'}</option>)}
        </select></label>
        <span>{state.speed===classroomSpeed
          ? <>관찰 시간 <b>{elapsedTime(state.classroomElapsed)}</b></>
          : <>모형 시간 <b>{elapsedTime(state.elapsed)}</b></>}</span>
        {speedOptions.map(n=><button key={n} type="button" aria-pressed={state.speed===n}
          onClick={()=>controls.current?.setSpeed(n)}>{n===classroomSpeed?'수업용 빠르게':n+'배'}</button>)}
      </div>}
      {deposition && <small className="strata-time-note">
        수면에서 빈 바닥까지 진흙은 1배에서 약 {Math.round(mudSeconds/60)}분, 600배에서 {(mudSeconds/600).toFixed(1)}초 걸려요.
        {' '}‘수업용 빠르게’는 진흙을 {classroomSpeed}배로 보여 줘서 {(mudSeconds/classroomSpeed).toFixed(1)}초 걸려요. 자갈과 모래는 움직임이 보이도록 배율을 낮췄어요. 물속에서만 빨라져요.
        <strong className="strata-gesture">세 재료를 같은 자리에 모아 저어 보세요. 흘린 흙은 흙삽으로 주워요. 다 가라앉으면 흙이나 손을 잡아요. 낮은 쪽으로 밀어 펴고, 손을 뗐다 꾹 눌러 다져요.</strong>
        {state.migrated && <span>예전 기록에는 위치가 없어 재료를 바닥에 나누어 놓았어요. 재료의 양과 순서는 유지하고 평균 두께는 새 모형에 맞춰 ⅛로 바꿨어요. 처음부터 붓고 싶으면 기구·기록을 초기화하세요.</span>}
      </small>}
      {quest==='visibility' && <button type="button" aria-pressed={Boolean(value?.translucent)}
        onClick={()=>controls.current?.toggleBlocker?.()}>{value?.translucent?'반투명 가림판':'불투명 가림판'}</button>}
      {quest==='reflection' && <button type="button" aria-pressed={Boolean(value?.diffuse)}
        onClick={()=>controls.current?.toggleSurface?.()}>{value?.diffuse?'거친 마분지':'평면거울'}</button>}
      {quest==='refraction' && <>
        <button type="button" onClick={()=>controls.current?.cycleMedium?.()}>
          물질 바꾸기 · {media[state.medium].name}</button>
        <button type="button" aria-pressed={state.underwater} onClick={()=>controls.current?.toggleSide?.()}>
          방향 바꾸기 · {lightPath(state.medium,state.underwater)}</button>
        {(state.medium!==0 || state.underwater) && <small>자유 관찰 중이에요. 미션에는 공기에서 물로 들어간 빛만 기록해요.</small>}
        {state.rereadWater && <small>예전 기록에 빛의 방향이 없어요. 빈칸에 표시된 방향으로 다시 비춰 보세요.</small>}
      </>}
      {quest==='lens' && <button type="button" aria-pressed={Boolean(value?.concave)}
        onClick={()=>controls.current?.toggleLens?.()}>{value?.concave?'오목 렌즈 (f=-84 cm)':'볼록 렌즈 (f=+84 cm)'}</button>}
    </div>}/>;
}
export const G5StrataDeposition3DLab=props=><Lab {...props} quest="deposition" mountName="mountG5StrataDeposition3D"/>;
export const G5StrataLayers3DLab=props=><Lab {...props} quest="layers" mountName="mountG5StrataLayers3D"/>;
export const G5StrataGrains3DLab=props=><Lab {...props} quest="grains" mountName="mountG5StrataGrains3D"/>;
export const G5StrataMold3DLab=props=><Lab {...props} quest="mold" mountName="mountG5StrataMold3D"/>;
export const G5StrataClues3DLab=props=><Lab {...props} quest="clues" mountName="mountG5StrataClues3D"/>;
export const G5LightVisibility3DLab=props=><Lab {...props} quest="visibility" mountName="mountG5LightVisibility3D"/>;
export const G5LightStraight3DLab=props=><Lab {...props} quest="straight" mountName="mountG5LightStraight3D"/>;
export const G5LightReflection3DLab=props=><Lab {...props} quest="reflection" mountName="mountG5LightReflection3D"/>;
export const G5LightRefraction3DLab=props=><Lab {...props} quest="refraction" mountName="mountG5LightRefraction3D"/>;
export const G5LightLens3DLab=props=><Lab {...props} quest="lens" mountName="mountG5LightLens3D"/>;
