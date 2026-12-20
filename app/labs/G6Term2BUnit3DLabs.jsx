import {CareerSheet} from './CareerSheet.jsx';
import React from 'react';
import './g6-second.css';
import {Matter3DShell} from './MatterUnit3DLabs.jsx';
import {Measurement} from './G6SkyConsole.jsx';
import {lessons,record} from '../physics/g6Term2BUnit3d.js';
import {town,rain,river,plan,materials,questions,roles,inventories,zones,round} from '../physics/fieldEvidence.js';

const loadRuntime=()=>import('./g6Term2BUnit3dRuntime.js');
const sun='#ffd071',sea='#65e6cf',sky='#86ccff',mist='#cae1ee',flame='#ff9974';
const words=(s,x,y,c=mist,anchor='middle',size=12)=>
  <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight="650" fill={c}>{s}</text>;
const sites={
  [town]:['나무 그늘 −96, −18','풀밭 0, −18','아스팔트 96, −18'],
  [rain]:['시험 틀과 강우 장치 0, −32','바닥 보관 −64, 68 또는 64, 68'],
  [river]:['측량 터 −96, −9','발자국 0, −22','하천 96, −22 · 높이 −12'],
  [plan]:['기구 −96, −69','자료 0, −69','동료 96, −69'],
};
const notes={
  [town]:['가운데 원 전체가 한 표면에 있어야 기록돼요. 표시가 안정된 뒤 시각과 거리가 같은 자료를 비교하세요.',
    '맑은 날의 표면 온도를 시간대별로 정한 마을 모형이에요. 기온은 25 °C로 가정했어요. 측정 원의 지름은 거리의 1/10이고 온도 차이가 0.5초에 약 95% 줄어요.'],
  [rain]:['강우 장치 아래 틀에는 한 번에 바닥 하나가 들어가요. 정원판 앞쪽의 주황 손잡이를 끌어 흙의 비율을 바꿔요.',
    '면적 1 m²에 내린 비 1 mm를 1 L로 환산한 축소 실험이에요. 정원에 80%, 포장에 10%가 스며든다고 가정해요. 경사·흙과 비의 세기에 따라 실제 값은 달라져요.'],
  [river]:['삼각대를 네모난 터에 세우고 A와 B를 누르거나 주황 나사를 돌려요. 돋보기를 모래 위로 옮기고, 물 위에서는 탐침 끝을 내려요.',
    '측량용 지형과 작은 도구를 서로 다른 축척으로 보여 줘요. 수온은 마을의 예시 값이에요. 저은 물에서 온도 차이가 20초에 90% 줄어드는 탐침을 가정해 시간을 10배로 보여 줘요.'],
  [plan]:['물건을 위쪽 칸으로 직접 끌어요. 바꾸려면 먼저 빈 자리로 빼거나, 겹쳐진 것 중 하나를 골라 옮겨요.',
    '우량계로는 이미 내린 비의 깊이를 재요. 한 번의 기록으로 앞으로 비가 얼마나 올지 예보할 수 없어요. 땅에서 흘러나온 물의 양은 따로 재야 해요. 발자국은 모래밭을 향한 생태 카메라로 일정한 간격마다 찍어 비교해요.'],
};

function SurfaceView({p,records}){
  return <figure>
    <svg viewBox="0 0 312 133" role="img" aria-label="조사 지점별 표면 온도 지도">
      {zones.map((z,i)=>{
        const v=records[i]?.temperature;
        const fill=v==null?'#284657':v>=38?'#bc5239':v>=30?'#936327':'#207b67';
        return <g key={z} transform={'translate('+(3+103*i)+',4)'}>
          <rect width="99" height="108" fill={fill} rx="9" stroke={p.ir.zone===i?'#ffdf81':'#203342'} strokeWidth="2"/>
          {words(z,49,21,'#f8f9f1')}
          {words(v==null?'—':v.toFixed(1)+'°',49,51,'white','middle',19)}
          {words(v==null?'미측정':records[i].hour+'시',49,75,'#fff6e5')}
          {v!=null&&words(round(records[i].point.y*50,1)+' cm',49,95,'#fff6e5')}
        </g>;
      })}
      <path d="M4 124 H308" stroke="#4c7590" strokeWidth="3"/>
      <circle cx={156+p.x*1.06} cy="124" r="5" fill={sun}/>
    </svg>
    <figcaption>{p.hour}시 · 지면에서 {p.ir.height} cm · 측정 원 지름 {p.ir.diameter} cm</figcaption>
  </figure>;
}
function RainView({p,records}){
  const f=p.flow;
  const amount=p.run?.amount??p.amount;
  const values=[['침투',f?.infiltrated??0,sea],['눈금통',f?.collected??0,sky],
    ['흐르는 중',f?.routing??0,sun],['낙하 중',f?.airborne??0,mist],['틀 밖',f?.missed??0,flame]];
  let offset=0;
  const compared=records.every(Boolean)&&records[0].amount===records[1].amount;
  return <figure>
    <svg viewBox="0 0 312 155" role="img" aria-label={'내린 물의 양과 이동 '+values.map(([k,v])=>k+' '+round(v)+' L').join(' ')}>
      <rect x="5" y="10" width="300" height="15" rx="5" fill="#2d4c5f"/>
      {values.map(([label,n,c])=>{
        const x=5+offset;offset+=n/amount*300;
        return <rect key={label} x={x} y="10" width={Math.max(0,n/amount*300)} height="15" fill={c}/>;
      })}
      {values.map(([label,n,c],i)=><g key={label}>
        {words(label+' '+round(n)+' L',i%2?164:6,44+18*Math.floor(i/2),c,'start')}
      </g>)}
      {records.map((d,i)=><g key={i} transform={'translate(4,'+(103+28*i)+')'}>
        {words(d?'정원 '+d.percent+'%':'설계 '+(i?'B':'A'),0,7,mist,'start')}
        <rect x="76" y="-4" width="148" height="12" rx="5" fill="#294857"/>
        <rect x="76" y="-4" width={d?148*d.collected/60:0} height="12" rx="5" fill={i?sky:sea}/>
        {words(d?round(d.collected)+' L':'미측정',297,7,'white','end')}
      </g>)}
    </svg>
    <figcaption>{compared?'같은 비에서 정원이 넓은 쪽의 유출량이 '+round(records[1].collected-records[0].collected)+' L 적어요.':
      '눈금통에 모인 양을 비교해요. 한 칸은 2 L예요.'}</figcaption>
  </figure>;
}

function LevelView({p,records}){
  const i=p.scope.index,m=p.scope.metres;
  const label=i<0?'표척을 겨냥해요':'표척 '+(i?'B':'A')+' · '+m.toFixed(3)+' m';
  const difference=records[0]&&records[1]&&['x','z','y'].every(k=>records[0].point[k]===records[1].point[k]);
  return <figure>
    <svg viewBox="0 0 312 144" role="img" aria-label={label}>
      <circle cx="78" cy="72" r="69" fill="#537760" stroke={mist} strokeWidth="3"/>
      {i>=0&&<g>
        <rect x="48" y="13" width="60" height="119" fill="#eee6cc"/>
        {Array.from({length:31},(_,j)=>{
          const cm=Math.floor(m*100)+j-15;
          const y=72+(m*100-cm)*4;
          const c=cm%100<50?'#ad3328':'#172c35';
          if(y<15||y>129||cm<0)return null;
          return <g key={cm}>
            {cm%2===0&&<rect x="80" y={y-3.8} width={cm%10===0?27:20} height="3.8" fill={c}/>}
            {cm%10===0&&words(cm,76,y+4,c,'end')}
          </g>;
        })}
        <path d="M80 13 V132" stroke="#423426" strokeWidth="2"/>
      </g>}
      <path d="M12 72 H144 M78 5 V139" stroke="#1a2330" strokeWidth="1.5"/>
      {words('수평 조준선',229,31,sea)}
      {words(label,229,56,sun)}
      {words('망원경 '+p.angle+'°',229,83)}
      {words('표척 단위 cm',229,106)}
    </svg>
    <figcaption>{difference?'A 눈금 − B 눈금 = '+(records[0].metres-records[1].metres).toFixed(2)+' m · B 지점이 더 높아요.':
      '삼각대를 한자리에 둔 채 두 눈금을 읽어요. 더 높은 곳의 표척은 어느 쪽일까요?'}</figcaption>
  </figure>;
}

function Proposal({p,go}){
  const a=p.proposal;
  const choice=(k,list)=><div className="sky-switch">{list.map((s,i)=>
    <button type="button" key={s} aria-pressed={p[k]===i} onClick={()=>go(k,p[k]===i?-1:i)}>{s}</button>)}</div>;
  return <>
    <strong>마을에 필요한 조사</strong>
    <small>우량계는 이미 내린 비를 재요. 예보에는 대기의 변화 등 더 많은 자료가 필요해요.</small>
    {choice('topic',questions)}
    <strong>내가 맡을 일</strong>
    {choice('role',roles)}
    <div className="season-snapshot">
      {a.entries.slice(1,4).map((s,i)=><span key={i}>{['기구','자료','동료'][i]} · {s||'조사대에 놓기'}</span>)}
      {a.mixed?<strong>이 문제를 조사할 기구와 그 기구로 모을 자료가 연결되는지 확인해요.</strong>:
        a.message?<strong>{a.message}</strong>:a.task&&<span>{a.task}</span>}
    </div>
  </>;
}
function Console({q,controls,records}){
  const [p,set]=React.useState(null);
  React.useLayoutEffect(()=>{
    const api=controls.current;
    api.connectAnalysis(set);
    return ()=>api.connectAnalysis(null);
  },[controls]);
  if(!p)return null;
  const go=(k,v)=>controls.current?.configure(k,v);
  const slider=(setting,label,min,max,formatted)=>
    <Measurement {...{controls,setting,label,min,max,formatted}} value={p[setting]}/>;
  const name=materials[p.selected],run=p.run,active=!!run&&!run.stopped&&!p.flow.done;
  const rear=q===river?-56:p.selected==='Sprayer'?-66:-p.mz;
  return <section className="sky-console season-console" aria-label="미래 마을 현장 수첩">
    {q===town&&<>
      <SurfaceView {...{p,records}}/>
      {slider('hour','조사할 시각',9,17,p.hour+'시')}
    </>}
    {q===rain&&<>
      <RainView {...{p,records}}/>
      {slider('amount','내릴 물의 양',5,60,p.amount+' L · 1 m²에 '+p.amount+' mm')}
      {slider('garden','정원판의 흙 넓이',0,100,p.garden+'%')}
      <div className="sky-switch">
        <button type="button" onClick={()=>go('start')}>설정한 비 내리기</button>
        <button type="button" disabled={!active} onClick={()=>go('pause')}>{run?.paused?'강우 이어서':'강우 일시 정지'}</button>
        <button type="button" disabled={!active} onClick={()=>go('stop')}>시험 중단</button>
      </div>
    </>}
    {q===river&&<>
      <LevelView {...{p,records}}/>
      <div className="sky-switch">
        {['A','B'].map((a,i)=><button type="button" key={i} onClick={()=>go('aim',i)}>표척 {a} 겨냥</button>)}
      </div>
      {slider('angle','망원경 방향',-180,180,p.angle+'°')}
      <div className="season-snapshot">
        <span>모래와 렌즈 간격 {p.lens.height} cm · {p.lens.focused?'가상 상 '+p.lens.gain.toFixed(2)+'배':'관찰 거리 조절'}</span>
        <span>탐침 {p.temperature.toFixed(1)} °C · 잠긴 길이 {p.probe.cm} cm</span>
      </div>
    </>}
    {q===plan&&<Proposal {...{p,go}}/>}
    <div className="sky-switch">{inventories[q].map(id=>
      <button type="button" key={id} aria-pressed={id===p.selected} onClick={()=>go('select',id)}>{materials[id]} 선택</button>)}</div>
    {slider('x',name+' 좌우',-p.mx,p.mx,p.x+' 칸')}
    {slider('z',name+' 앞뒤',rear,p.selected==='Sprayer'?5:p.mz,p.z+' 칸')}
    {slider('y',name+' 높이',p.min,p.max,p.y+' 칸')}
    <div className="sky-switch">
      <button type="button" onClick={()=>go(p.held?'drop':'hold')}>{p.held?'기구 놓기':'기구 들기'}</button>
      <button type="button" disabled={!p.held} onClick={()=>go('cancel')}>잡기 취소</button>
      {q!==plan&&<button type="button" onClick={()=>go('observe')}>현재 측정값 기록</button>}
      <button type="button" onClick={()=>go('clear')}>{q===plan?'문제와 역할 지우기':'비교 기록만 지우기'}</button>
    </div>
    <small>좌우와 앞뒤는 화면을 처음 열었을 때의 중앙에서 센 조작 칸 수예요. 조절한 뒤 기구 놓기를 눌러요.</small>
    <div className="season-snapshot">{sites[q].map(s=><span key={s}>{s}</span>)}</div>
    <small>{notes[q][1]}</small>
  </section>;
}

function Lab({quest:q,mountName,value,change}){
  const [title,guide,labels]=lessons[q];
  const save=next=>change(current=>({...next,tools:current?.tools}));
  const {notes:records,entries,mixed,previous,ready}=record(q,value);
  const steps=labels.map((s,i)=>[s,!!entries[i]]);
  const logItems=labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}));
  if(mixed){
    const help=q===rain?'강우량을 맞춰요.':q===river?'삼각대 위치와 높이를 맞춰요.':
      q===town?'시각과 측정 거리를 맞춰요.':'문제·기구·자료를 다시 연결해요.';
    steps.push([q===plan?'연결 확인':'같은 조건',false]);
    logItems.push({label:'다시 확인',value:help});
  }
  previous?.forEach((v,i)=>{if(v)logItems.push({label:'이전 기록 '+(i+1),value:v+' · 다시 관찰해요.'});});
  const guideItems=[guide,...notes[q],
    '기구를 끌면 좌우·앞뒤로 움직여요. 높이는 잡은 뒤 둘째 손가락, 한 손으로 길게 누른 뒤 위아래, Alt와 드래그, Q·E 또는 Shift와 휠로 조절해요.',
    '숫자 키로 기구를 고르고 스페이스로 들어요. 방향키와 Q·E로 10칸, Shift와 함께 1칸씩 옮겨요. Enter로 놓아요.',
    'Esc나 화면 밖에서 놓기는 취소예요. 시점 초기화는 보기만 바꾸고 처음 자리로는 기구와 수첩을 함께 초기화해요.'];
  return <Matter3DShell {...{mountName,loadRuntime,value,logItems,guideItems}} change={save}
    ariaLabel={title+' 3D 조사 현장'} loadingText="마을 조사 장비를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide} research={{steps,close:'가까이 보기'}}
    activityControls={controls=><>
      <CareerSheet {...{q,controls,labels,entries,ready}}/>
      <Console {...{q,controls,records}}/>
    </>}
    toolbar={controls=><div className="story-controls-row g6-second-toolbar">
      {q===rain&&[30,15,60].map(n=><button type="button" key={n}
        onClick={()=>controls.current?.startRain(n)}>비 {n} L 내리기</button>)}
      <button type="button" onClick={()=>controls.current?.newTrial()}>{q===plan?'보드 비우기':'기록을 두고 재배치'}</button>
      <button type="button" onClick={()=>controls.current?.topView()}>위에서 보기</button>
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export {G6ElecLoop3DLab,G6ElecConductor3DLab,G6ElecSeries3DLab,G6ElecMagnet3DLab,G6ElecEfficient3DLab} from './G6CircuitBench.jsx';
export const G6CareerHeat3DLab=props=><Lab {...props} quest="heat-survey" mountName="mountG6CareerHeat3D"/>;
export const G6CareerRain3DLab=props=><Lab {...props} quest="rain-design" mountName="mountG6CareerRain3D"/>;
export const G6CareerTools3DLab=props=><Lab {...props} quest="job-tools" mountName="mountG6CareerTools3D"/>;
export const G6CareerPlan3DLab=props=><Lab {...props} quest="career-plan" mountName="mountG6CareerPlan3D"/>;
