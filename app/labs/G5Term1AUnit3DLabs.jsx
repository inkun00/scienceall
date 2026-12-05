import React from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import {
  lessons, record, environments, fossilClues, fossilConclusions, grainDescriptions, rockNames, sediments,
} from '../physics/g5Term1AUnit3d.js';
import { capacity, diameters, floorY, waterY, bedHeight, settlingSpeed } from '../physics/g5Sediment.js';
import './g5-strata.css';

const loadRuntime=()=>import('./g5Term1AUnit3dRuntime.js');

const cm=metres=>(100*metres).toFixed(2)+' cm';
const mudSeconds=(waterY-floorY)/settlingSpeed(diameters[2]);
function elapsedTime(seconds) {
  const tenths=Math.round(seconds*10), minutes=Math.floor(tenths/600);
  return (minutes ? minutes+'분 ' : '')+((tenths%600)/10).toFixed(1)+'초';
}
const depositionGuide=[
  '컵의 오른쪽 가장자리에서 알갱이가 떨어져요. 컵을 앞으로 당기거나 놓으면 붓기를 멈춰요. 한 재료를 전부 수조 밖에 흘렸다면 실험을 초기화하세요.',
  '알갱이가 수조로 떨어지고 물속에서 가라앉는 동안만 모형 시간이 흘러요. 600배로 보면 이 과정만 빨라져요. 층을 누른 뒤 더 부었다면 다시 눌러 보세요.',
  `처음 물 깊이는 ${Math.round((waterY-floorY)*100)} cm예요. 20 ℃의 잔잔한 물에서 석영 알갱이가 가라앉는 속도를 계산해요. 수면 높이는 일정하고, 알갱이가 뭉치거나 쌓인 층이 깎이는 일은 다루지 않아요.`,
  '화면의 점 하나는 알갱이 한 묶음이에요. 컵과 점은 보기 쉽게 크기를 조절했어요. 알갱이가 바닥에 고르게 퍼진다고 가정해요. 층의 두께와 눌리는 정도는 예시이며, 단단한 암석으로 굳는 과정은 다루지 않아요.',
];

function SedimentLog({state}) {
  const moving=[0,0,0], settled=[0,0,0];
  for (const {i} of state.sinking) moving[i]++;
  for (const {i,n} of state.layers) settled[i]+=n;
  return <div className="strata-inventory">
    <table>
      <caption>재료마다 {capacity}묶음씩 시작해요.</caption>
      <thead><tr>{['재료','컵 안','이동 중','쌓임','흘림'].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{sediments.map((name,i)=><tr key={name}>
        <th scope="row">{name} <span>{diameters[i]} mm</span></th>
        <td>{state.remaining[i]}</td><td>{moving[i]}</td><td>{settled[i]}</td><td>{state.spilled[i]}</td>
      </tr>)}</tbody>
    </table>
    <strong>쌓인 순서 (아래 → 위)</strong>
    {state.layers.length ? <ol aria-label="아래에서 위로 쌓인 층" tabIndex={0}>
      {state.layers.map(({i,n,height},j)=><li key={j}>
        {j+1}. {sediments[i]} {n}묶음 · {cm(height)}
      </li>)}
    </ol> : <p>아직 쌓인 층이 없어요.</p>}
    <p>모형 전체 두께 {cm(bedHeight(state))}</p>
    {state.entries[3] && <p>누르기 전 → 후 · {state.entries[3]}</p>}
    <p>뒤집히거나 흐트러지지 않은 지층에서는 아래층일수록 먼저 쌓였어요.</p>
  </div>;
}

function FossilLog({controls,state,label,i}) {
  const [retry,setRetry]=React.useState(false);
  const found=state.dust[i]===1, answer=state.entries[i];
  return <div className="strata-fossil">
    {found ? fossilClues[i] : '붓으로 흙을 털어 내세요.'}
    <select aria-label={label+'의 옛 환경'} disabled={!found || Boolean(answer)} value={answer}
      onChange={e=>{
        setRetry(e.target.value!==environments[i]);
        controls.current?.infer(i,e.target.value);
      }}>
      <option value="">옛 환경 고르기</option>
      {[environments[2],environments[0],environments[1]].map(env=><option key={env}>{env}</option>)}
    </select>
    {answer ? <strong>{fossilConclusions[i]}</strong>
      : found && retry && <span>표본의 단서를 읽고 다시 골라 보세요.</span>}
  </div>;
}

function Lab({quest,mountName,value,change}) {
  const [title,guide,labels]=lessons[quest];
  const state=record(quest,value);
  const deposition=quest==='deposition';
  const strata=mountName.startsWith('mountG5Strata');
  const logItems=deposition ? [{label:'수조 관찰 기록',value:<SedimentLog state={state}/>}]
    : labels.map((label,i)=>{
    let result=state.entries[i] || '관찰 전';
    if (quest==='grains' && state.seen[i]) {
      result=grainDescriptions[i]+' · '+(state.entries[i] ? rockNames[state.tags[i]] : '이름표를 놓으세요');
    }
    if (quest==='mold' && i===0 && state.aligned && state.stage===0) result='껍데기를 아래로 누르세요';
    if (quest==='clues') result=controls=><FossilLog key={state.dust[i]===1} {...{controls,state,label,i}}/>;
    return {label,value:result};
  });
  return <Matter3DShell {...{value,change,mountName,loadRuntime,logItems}} showLiveReading={strata}
    resetLabel={strata ? '기구·기록 초기화' : undefined}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 기구를 준비하고 있어요…"
    defaultHint={guide} guideItems={deposition ? [guide,...depositionGuide] : [guide]}
    toolbar={controls=><div className={strata ? 'story-controls-row strata-toolbar' : 'story-controls-row'}>
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      {deposition && <div className="strata-time" role="group" aria-label="가라앉는 과정 보기">
        <span>모형에서 흐른 시간 <b>{elapsedTime(state.elapsed)}</b></span>
        {[1,600].map(n=><button key={n} type="button" aria-pressed={state.speed===n}
          onClick={()=>controls.current?.setSpeed(n)}>{n}배</button>)}
      </div>}
      {deposition && <small className="strata-time-note">
        처음 물 깊이에서 진흙이 가라앉는 데 약 {Math.round(mudSeconds/60)}분이 걸려요.
        600배로 보면 약 {Math.round(mudSeconds/600)}초예요.
      </small>}
      {quest==='visibility' && <button type="button" aria-pressed={Boolean(value?.translucent)}
        onClick={()=>controls.current?.toggleBlocker?.()}>{value?.translucent?'반투명 가림판':'불투명 가림판'}</button>}
      {quest==='reflection' && <button type="button" aria-pressed={Boolean(value?.diffuse)}
        onClick={()=>controls.current?.toggleSurface?.()}>{value?.diffuse?'거친 마분지 (난반사)':'평면 거울 (정반사)'}</button>}
      {quest==='refraction' && <>
        <button type="button" onClick={()=>controls.current?.cycleMedium?.()}>
          {['물 n=1.33','아크릴 n=1.50','공기 n=1.00'][value?.medium??0]}</button>
        <button type="button" aria-pressed={Boolean(value?.underwater)} onClick={()=>controls.current?.toggleSide?.()}>
          {value?.underwater?'매질 → 공기 (전반사)':'공기 → 매질'}</button>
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
