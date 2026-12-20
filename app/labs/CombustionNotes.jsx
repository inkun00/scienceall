import React,{useState} from 'react';
import {specimens,bell,grid,pairs} from '../physics/combustionReadings.js';

const before=['흰 소금과 갈색설탕의 알갱이가 따로 있어요.','데운 우유는 흰 액체, 식초는 맑은 액체예요.'];
function Mix({mark}){
  const [i,pick]=useState(0);
  const [mixed,set]=useState(false);
  return <>
    <p>화면에서만 비교해요. 실험 재료는 맛보지 않아요.</p>
    <label>재료 <select value={i} onChange={e=>{pick(+e.target.value);set(false);}}>
      {pairs[specimens].map(([name],j)=><option value={j} key={name}>{name}</option>)}
    </select></label>
    <svg viewBox="0 0 300 82" style={{maxWidth:400,width:'100%',display:'block'}} role="img" aria-label={mixed?'섞은 뒤':'섞기 전'}>
      <rect width="300" height="82" rx="10" fill="#233e56"/>
      {i===0?Array.from({length:90},(_,n)=><circle key={n} cx={12+(n*61%128)+(mixed?(n%2)*140:n<45?0:140)} cy={12+n*37%58} r="4" fill={n<45?'white':'#ce8a4e'}/>):
        mixed?<><rect x="50" y="26" width="200" height="48" fill="#d9bf71"/>
          {Array.from({length:37},(_,n)=><ellipse key={n} cx={65+n*53%170} cy={31+n*37%32} rx="11" ry="6" fill="#fffdf5"/>)}</>:
          <><rect x="18" y="26" width="115" height="48" fill="white"/><rect x="170" y="26" width="112" height="48" fill="#d9e6e9"/></>}
    </svg>
    <p>섞기 전 · {before[i]}</p>
    <button type="button" onClick={()=>{if(!mixed)mark(i);set(!mixed);}}>{mixed?'섞기 전 다시 보기':'두 물질 섞기'}</button>
    {mixed&&<p role="status">섞은 뒤 · {pairs[specimens][i][1]}</p>}
  </>;
}

function Flames({mark}){
  const [fuel,choose]=useState(0);
  const [air,supply]=useState(true);
  const [hot,heat]=useState(false);
  const [observed,show]=useState(false);
  const lit=air&&hot&&fuel!==2;
  return <>
    <p>화재와 화상 위험이 있어 화면 속 모형으로만 비교해요. 알코올 불꽃은 밝은 곳에서 거의 보이지 않을 수 있어요.</p>
    <label>탈 물질 <select value={fuel} onChange={e=>{choose(+e.target.value);show(false);}}>
      <option value="0">양초</option><option value="1">알코올</option><option value="2">없음</option>
    </select></label>
    <label><input type="checkbox" checked={air} onChange={e=>{supply(e.target.checked);show(false);}}/> 산소 충분</label>
    <label><input type="checkbox" checked={hot} onChange={e=>{heat(e.target.checked);show(false);}}/> 발화점 이상</label>
    <p>발화점은 물질에 불이 붙기 시작하는 온도예요. 다른 조건은 같고 불을 붙이는 별도 불꽃은 없다고 가정해요.</p>
    <button type="button" onClick={()=>{show(true);if(lit)mark(fuel);}}>가상 관찰</button>
    {observed&&<p role="status">{lit?pairs[bell][fuel][1]:'연소하지 않아요. 탈 물질, 충분한 산소, 발화점 이상의 온도를 모두 갖췄는지 살펴봐요.'}</p>}
  </>;
}

const reports=[
  ['굴의 껍데기','늘어난 이산화 탄소 일부가 바닷물에 녹아 바다가 산성화되면 굴이 껍데기를 만들기 어려워질 수 있어요.','acidification'],
  ['산호 백화','대기 중 이산화 탄소 증가는 지구 온난화에 영향을 줘요. 바닷물 온도가 높아지면 산호가 하얗게 변할 수 있고 오래 지속되면 죽을 수 있어요.','coral_bleach']
];
function Report({entries,ready}){
  const [cases,collect]=useState([]);
  const [cause,analyse]=useState('');
  const [action,propose]=useState('');
  const card=['우리 마을의 발전과 바다',...entries,...cases.map(i=>reports[i].slice(0,2).join(' · ')+' (NOAA)'),
    '원인과 피해 · '+cause.trim(),'해결 방안 · '+action.trim()].join('\n');
  return <>
    <p>화석 연료를 태울 때 나온 이산화 탄소와 관련된 두 사례를 읽고 발표 자료에 넣어요. 같은 조명을 켰을 때의 배출 기록을 근거로 해결책을 제안하고 친구에게 설명해요.</p>
    {reports.map(([name,body,url],i)=><p key={name}>
      <label><input type="checkbox" checked={cases.includes(i)} onChange={e=>collect(e.target.checked?[...cases,i]:cases.filter(j=>j!==i))}/> {name} · {body}</label>
      {' '}<a href={'https://oceanservice.noaa.gov/facts/'+url+'.html'} target="_blank" rel="noreferrer">NOAA 자료</a>
    </p>)}
    <label>원인과 피해 비교 <textarea maxLength={400} value={cause} onChange={e=>analyse(e.target.value)}/></label>
    <label>배출량을 줄이는 방법과 근거 <textarea maxLength={400} value={action} onChange={e=>propose(e.target.value)}/></label>
    {ready&&cases.length===2&&cause.trim()&&action.trim()?<a download="바다와-발전.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(card)}>발표 자료 저장</a>:
      <p>두 발전 기록과 두 사례를 모으고 분석과 제안을 적으면 저장할 수 있어요.</p>}
    <small>비교 기록만 지우면 발표 초안은 남아요. 처음 자리로 돌아가거나 나가기 전에 파일로 저장해요.</small>
  </>;
}

export function CombustionNotes({controls,q,entries,ready}){
  const [trial,clear]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    const live=controls.current;
    live?.connectNotes(clear);
    return ()=>live?.connectNotes(null);
  },[controls]);
  const mark=i=>controls.current?.configure('compare',i);
  if(q===specimens)return <details className="air-scale-guide"><summary>섞기 전과 후 비교 실험</summary><Mix key={trial} mark={mark}/></details>;
  if(q===bell)return <details className="air-scale-guide"><summary>양초와 알코올 비교 실험</summary><Flames key={trial} mark={mark}/></details>;
  if(q===grid)return <details className="air-scale-guide"><summary>생태계 피해 사례와 해결책 발표</summary><Report key={trial} entries={entries} ready={ready}/></details>;
  return <p className="air-scale-guide">같은 온도와 압력에서 같은 부피의 기체를 비교해요. 물방울이 두 병 모두에 있거나 없어도 냉각 전 수증기 비율로 물이 더 많은 쪽을 찾을 수 있어요. 석회수가 뿌옇게 변하면 이산화 탄소가 있음을 알 수 있어요. 양초가 타면 원래 초와 성질이 다른 물과 이산화 탄소가 생겨요. 화면 속 반응 표본만 관찰하고 석회수를 직접 만지지 않아요.</p>;
}
