import React,{useState} from 'react';
import {magnet,meter} from '../physics/electricalReadings.js';

const example=[
  ['고철 운반기','전원을 켜서 철을 들어 올리고 목적지에서 전원을 꺼서 내려놓아요.'],
  ['전기종','전자석이 쇠붙이를 당겨 망치가 종을 치게 해요.']
];
function MagnetStudy(){
  const [wound,wind]=useState(false);
  const [count,install]=useState(0);
  const [reverse,flip]=useState(false);
  const [closed,toggle]=useState(false);
  const [notes,write]=useState([]);
  const [use,pick]=useState(0);
  const active=wound&&count>0&&closed;
  const poles=reverse?['N','S']:['S','N'];
  const force=count===2?'더 세게 끌어당김':'끌어당김';
  const observation=count+'개 · '+(reverse?'반대 방향':'정방향')+' · '+(closed?'스위치 닫힘':'스위치 열림')+
    (active?' · 왼쪽 '+poles[0]+'극 · '+force:' · 끌어당기지 않음');
  const card=['전자석 탐구','영구 자석 · 전지 없이 철을 끌어당김 · 왼쪽 N극',...notes,...example[use]].join('\n');
  return <>
    <p>위의 30회·60회 장치와 별도로 조립하는 모형이에요. 철심에 피복 전선을 감고 양 끝을 스위치와 전지에 이어요. 화면에서만 시험해요. 실제 전지로 따라 하면 전선이 뜨거워질 수 있어요.</p>
    <label><input type="checkbox" checked={wound} onChange={e=>wind(e.target.checked)}/> 철심에 전선 감아 연결</label>
    <label>전지 <select value={count} onChange={e=>install(+e.target.value)}>
      <option value="0">없음</option><option value="1">1개</option><option value="2">2개 직렬</option>
    </select></label>
    <label><input type="checkbox" checked={reverse} onChange={e=>flip(e.target.checked)}/> 전지 연결 방향 반전</label>
    <label><input type="checkbox" checked={closed} onChange={e=>toggle(e.target.checked)}/> 스위치 닫기</label>
    <svg viewBox="0 0 352 161" role="img" aria-label="전자석과 영구 자석의 극 및 철 조각 비교" style={{display:'block',width:'100%',maxWidth:540}}>
      <rect width="352" height="161" rx="12" fill="#193345"/>
      {[true,false].map((electric,i)=>{
        const on=!electric||active;
        const ends=electric?poles:['N','S'];
        return <g key={i} transform={'translate('+(12+i*174)+' 0)'}>
          <text x="74" y="22" fill="white" textAnchor="middle" fontSize="14">{electric?'전자석':'영구 자석'}</text>
          {ends.map((sign,j)=><g key={j}>
            <rect x={j*75} y="65" width="75" height="28" fill={on?(sign==='N'?'#cf5344':'#367ab5'):'#81909c'}/>
            <text x={j?137:12} y="84" textAnchor="middle" fill="white">{on?sign:'–'}</text>
          </g>)}
          {electric&&wound&&Array.from({length:10},(_,j)=><path key={j} d={'M'+(30+10*j)+' 61l-6 35'} stroke="#ffb764" strokeWidth="4"/>)}
          {electric&&wound&&<path d={'M30 61V40H65M65 40L88 '+(closed?40:29)+'M88 40H92M116 40H120V61'} fill="none" stroke="#ffb764" strokeWidth="2"/>}
          {electric&&count>0&&<g stroke="white" strokeWidth="2">
            {Array.from({length:count},(_,k)=>{
              const x=104+(count===2?12*k-6:0);
              const a=x+(reverse?2:-2),b=2*x-a;
              return <path key={k} d={'M'+(x-(12/count))+' 40H'+(x-2)+'M'+a+' 32V48M'+b+' 35V45M'+(x+2)+' 40H'+(x+12/count)}/>;
            })}
          </g>}
          <rect x="4" y={on?93:117} width="18" height="11" rx="2" fill="#bacad1"/>
          <text x="74" y="148" fill="white" fontSize="13" textAnchor="middle">{on?electric?force:'전원 없이 붙음':'철이 떨어짐'}</text>
        </g>;
      })}
    </svg>
    <p role="status">{!wound?'코일을 연결해요.':observation}</p>
    <p>그림은 연결과 극을 간단히 나타내며 코일의 뒷면은 생략했어요. 같은 코일과 철심에서 전지 개수만 바꿔 봐요. 철심에 남는 자석의 성질과 전선의 발열은 생략했어요. 전지 연결 방향을 바꾸면 전자석의 두 극이 바뀌고, 위 장치의 나침반 바늘도 돌아가요.</p>
    <button type="button" disabled={!wound} onClick={()=>write([...new Set([...notes,observation])])}>자석 비교 기록</button>
    <ul>{notes.map(line=><li key={line}>{line}</li>)}</ul>
    <label>쓰임 조사 <select value={use} onChange={e=>pick(+e.target.value)}>
      {example.map(([name],i)=><option key={name} value={i}>{name}</option>)}
    </select></label>
    <p>{example[use][1]}</p>
    {notes.length>0&&<a download="자석-비교.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(card)}>비교와 쓰임 저장</a>}
  </>;
}

function ActionPlan({records,ready}){
  const [action,write]=useState('');
  const [safe,choose]=useState('');
  const [check,log]=useState('');
  const card=['우리 집 전기 실천표',...records,'절약 계획 · '+action.trim(),'안전 약속 · '+safe,'실천 점검 · '+(check.trim()||'실천 뒤 적기')].join('\n');
  return <>
    <p>전력계와 플러그는 화면 속 실험용이에요. 실제 콘센트로 실험하지 않아요. 젖은 손으로 전기 기구를 만지지 말고 손상된 전선은 건드리지 않고 어른에게 알려요. 플러그는 줄 대신 몸통을 잡아야 해요.</p>
    <p>전력 W는 기기가 전기를 쓰는 빠르기예요. 같은 시간 사용한다면 전력이 작을수록 소비 전력량 Wh도 작아요. 사용하지 않는 조명을 끄는 방법도 있어요.</p>
    <label>언제 어디에서 어떻게 절약할까요? <textarea maxLength={300} value={action} onChange={e=>write(e.target.value)}/></label>
    <label>생활 속 안전 약속 <select value={safe} onChange={e=>choose(e.target.value)}>
      <option value="">하나 고르기</option><option>젖은 손으로 스위치를 만지지 않기</option><option>손상된 전선을 발견하면 어른에게 알리기</option><option>한 콘센트에 여러 전열 기구를 함께 꽂지 않기</option>
    </select></label>
    <label>실천한 날짜와 결과 · 나중에 작성 가능 <textarea maxLength={300} value={check} onChange={e=>log(e.target.value)}/></label>
    {ready&&safe&&action.trim()?<a download="전기-실천표.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(card)}>전기 실천표 저장</a>:
      <p>측정 네 가지를 마치고 절약 계획과 안전 약속을 채우면 저장할 수 있어요.</p>}
  </>;
}

export function ElectricalNotes({q,controls,records,ready}){
  const [trial,reset]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    const live=controls.current;
    live?.connectWorksheet(reset);
    return ()=>live?.connectWorksheet(null);
  },[controls]);
  if(q!==magnet&&q!==meter)return null;
  return <details className="air-scale-guide">
    <summary>{q===magnet?'전자석 만들기 · 영구 자석 비교와 쓰임 조사':'전기 안전과 절약 실천표 만들기'}</summary>
    {q===magnet?<MagnetStudy key={trial}/>:<ActionPlan key={trial} records={records} ready={ready}/>}
    <small>비교 기록만 지우면 이 활동지는 남아요. 처음 자리로 돌아가거나 나가기 전에 파일로 저장해요.</small>
  </details>;
}
