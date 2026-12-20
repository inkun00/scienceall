import React, {useState} from 'react';

const examples = [
  ['과속 방지턱','운전자가 지나가기 전에 속력을 줄이도록 해요.'],
  ['안전띠','차가 갑자기 멈출 때 몸이 앞으로 튀어 나가는 것을 줄여 줘요.'],
  ['어린이 보호 구역 표지','어린이가 다니는 곳임을 알려 운전자가 속력을 줄이고 주의하도록 해요.']
];

export function RoadSafety({entries,ready}){
  const [pick,choose]=useState(0);
  const [decision,decide]=useState('');
  const [pledge,write]=useState('');
  const [device,role]=examples[pick];
  const card=['학교 앞 교통안전 소식 · 모형 실험',...entries,device+' — '+role,'내가 실천할 안전 수칙 — '+pledge.trim()].join('\n');
  return <details className="air-scale-guide">
    <summary>학교 앞 안전장치 조사와 횡단보도 실천 약속</summary>
    <p>횡단보도 앞에서 멈춰요. 신호가 있는 곳에서는 보행자 신호를 지키고, 양쪽을 살펴 차가 멈춘 것을 확인한 뒤 차를 보며 걸어서 건너요.</p>
    <label>주변에서 본 장치나 표지를 조사해 한 가지를 골라요.{' '}
      <select value={pick} onChange={e=>choose(Number(e.target.value))}>
        {examples.map(([name],i)=><option key={name} value={i}>{name}</option>)}
      </select>
    </label>
    <p aria-live="polite">{role}</p>
    <p>보행자 신호가 초록색으로 바뀌었는데 차가 다가와요. 어떻게 할까요?</p>
    <div className="story-controls-row">{['바로 뛰어간다','차가 멈출 때까지 기다린다'].map(action=>
      <button type="button" key={action} aria-pressed={decision===action} onClick={()=>decide(action)}>{action}</button>)}</div>
    {decision&&<p role="status">{decision==='바로 뛰어간다'?'다시 생각해 봐요. 차는 제동을 시작해도 더 나아가요.':'맞아요. 차가 멈췄는지 양쪽을 살피고 신호를 지키며 걸어요.'}</p>}
    <label>제동 거리와 연결해 내가 지킬 안전 수칙을 써 보세요.
      <textarea rows="2" style={{display:'block',width:'100%'}} maxLength={180} value={pledge}
        onChange={e=>write(e.target.value)} placeholder="나의 교통안전 약속"/>
    </label>
    {ready ? <>
      <p style={{whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{card}</p>
      {pledge.trim()&&<a className="button primary" download="교통안전-약속.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(card)}>발표 자료 저장</a>}
      <p>자료를 친구에게 소개하고 다음 등하굣길에 약속을 실천해요.</p>
    </> : <p>두 높이에서 제동 거리와 안전선을 확인하면 결과를 담은 발표 자료를 만들 수 있어요.</p>}
  </details>;
}
