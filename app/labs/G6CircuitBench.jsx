import {ElectricalNotes} from './ElectricalNotes.jsx';
import React from 'react';
import './g6-second.css';
import {Matter3DShell} from './MatterUnit3DLabs.jsx';
import {Measurement} from './G6SkyConsole.jsx';
import {lessons,toolLabels,toolsByQuest} from '../physics/g6Term2BUnit3d.js';
import {circuit,samples,cells,magnet,meter,lamps,upper,circuitRecord,hasRheostat,circuitObservation} from '../physics/electricalReadings.js';

const loadRuntime=()=>import('./g6Electricity3dRuntime.js');
const sun='#ffd272',sea='#72e7da',mist='#b4d2de',flame='#ff9963';
const caption=(s,x,y,color=mist,anchor='middle')=>
  <text x={x} y={y} fill={color} fontWeight="600" fontSize="12" textAnchor={anchor}>{s}</text>;
const sites={
  [circuit]:['옆 단자 32, −4','아래 단자 98, −4'],
  [samples]:['두 접점 중앙 0, 0','나란히 놓기 0, −9와 0, 9'],
  [cells]:['직렬 접점 0, 0'],
  [magnet]:['철심 0, −17','나침반 −36, 45'],
  [meter]:['LED −86, 13','백열전구 0, 13','TV 86, 13','플러그 121, −32'],
};
const hints={
  [circuit]:['전지의 (+)극과 (−)극을 전구 아래의 꼭지와 옆의 꼭지쇠에 각각 이어요. 같은 단자에 연결하면 전구를 거치지 않는 합선이 생겨 위험해요.',
    '집게가 서로 닿으면 전지가 뜨거워질 수 있어요. 경고는 모형 속 변화예요.'],
  [samples]:['도체는 전기가 잘 통하는 물질이고 부도체는 전기가 잘 통하지 않는 물질이에요. 도체인 부분끼리 끊어짐 없이 닿게 해요.',
    '시료를 바꿀 때는 다른 조건을 같게 해요. 여러 시료를 한꺼번에 놓으면 어떤 시료로 전기가 흐르는지 알기 어려워요.'],
  [cells]:['두 전지의 서로 다른 극을 이어야 해요. 두 번째 전지의 +극을 왼쪽에 놓으세요. 전지를 들고 R을 누르면 극이 바뀌어요.',
    '가운데 도선을 전지로 바꾸면 전지 두 개가 직렬로 연결돼요. 전구의 밝기를 비교하세요.'],
  [magnet]:['전원과 전지 방향, 감은 수를 바꾸는 스위치를 눌러요. 다이얼을 끌어 돌리고 철 조각을 옮겨 보세요.',
    '같은 위치에서 전원을 켜고 끄며 철 조각과 나침반을 살펴요. 전지 방향을 바꾸면 나침반 바늘은 어떻게 움직일까요?'],
  [meter]:['전력계의 금속 발 두 개를 나뉜 금속판에 각각 대세요. 두 전등이 같은 밝기일 때의 값을 비교해요.',
    '등기구별 대표 소비 전력과 TV 대기 전력 4 W를 가정한 모형이에요. 전력계는 교육용 접점에서만 읽어요. 실제 제품의 표시값은 달라요.'],
};
function bars(rows){
  return <svg viewBox="0 0 312 115" role="img" aria-label={rows.map(([s,v])=>s+' '+v).join(', ')}>
    {rows.map(([s,v,r,c],i)=><g key={s} transform={'translate(0,'+(13+36*i)+')'}>
      {caption(s,7,8,mist,'start')}
      <rect x="86" y="-3" width="126" height="12" rx="6" fill="#264659"/>
      <rect x="86" y="-3" width={126*Math.min(1,r)} height="12" rx="5" fill={c}/>
      {caption(v,305,8,c,'end')}
    </g>)}
  </svg>;
}
function CircuitDisplay({q,p}){
  const text=q===cells?(p.polarity>0?'두 번째 전지 +극 왼쪽':'두 번째 전지 +극 오른쪽'):
  q===circuit?(p.shorted?'합선 경고':'모형 전지')+' · '+p.temperature.toFixed(1)+' °C':
    Object.entries(p.contacts).filter(([,v])=>v.some(Boolean)).map(([id,[l,r]])=>
      toolLabels[id]+' '+(l&&r?'양 끝':l?'왼쪽':'오른쪽')).join(' · ')||'닿은 시료 없음';
  return <figure>
    {bars([['전구 밝기',p.lampPower>0?'켜짐':'꺼짐',p.lampPower/.5,sun]])}
    <figcaption>{text}</figcaption>
  </figure>;
}
function Compass({p,notes}){
  return <figure>
    <svg viewBox="0 0 312 123" role="img" aria-label={'나침반 '+p.compass+'도, 철 조각 '+p.count+'개'}>
      <circle cx="58" cy="62" r="40" fill="#183640" stroke={mist}/>
      {caption('북',58,15,sun)}{caption('남',58,118)}{caption('서',9,66)}{caption('동',107,66)}
      <g transform={'translate(58,62) rotate('+p.compass+')'}>
        <path d="M0-35L7 0H-7Z" fill={flame}/><path d="M0 35L7 0H-7Z" fill={mist}/>
      </g>
      <circle cx="58" cy="62" r="3" fill="#fff"/>
      {caption('2초 동안 최대',203,18)}
      {[30,60].map((n,i)=><g transform={'translate(125,'+(43+i*27)+')'} key={n}>
        {caption(n+'회',0,4,p.turns===n?sun:mist,'start')}
        {[0,1,2].map(j=><rect key={j} x={45+j*29} y="-10" width="25" height="16" rx="3"
          fill={notes[i]?.count>j?sea:'#345363'}/>)}
        {caption(notes[i]?notes[i].count+'개':'–',159,4,sea)}
      </g>)}
      {caption(p.trial?'측정 중 '+p.elapsed.toFixed(1)+' 초':'지금 붙은 철 '+p.count+'개',211,107,sun)}
    </svg>
    <figcaption>{p.turns}회 · {p.power?'전원 켜짐':'전원 꺼짐'} · {p.polarity>0?'정방향':'반대 방향'} · 바늘 {p.compass}°</figcaption>
  </figure>;
}
function Energy({p}){
  const {led,incandescent}=lamps[p.index],ratio=p.hours;
  return <figure>
    {bars([['LED',led*ratio+' Wh',led/100,sea],['백열전구',incandescent*ratio+' Wh',incandescent/100,sun],
      ['TV 대기',(p.plugged?4*ratio:0)+' Wh',p.plugged?.04:0,flame]])}
    <figcaption>밝기 {p.index+1}단계 · {ratio}시간 예상 전력량 · 조명 차이 {(incandescent-led)*ratio} Wh</figcaption>
    <small>전력계 {p.slot<0?'미접촉':p.watts+' W'} · 실제 접촉 시간 동안 모형 누적 {p.energyWh.toFixed(4)} Wh</small>
  </figure>;
}

function Console({controls,q,notes}){
  const [p,set]=React.useState(null);
  React.useLayoutEffect(()=>{
    const api=controls.current;api.connectAnalysis(set);
    return ()=>api.connectAnalysis(null);
  },[controls]);
  if(!p)return null;
  const go=(key,v)=>controls.current?.configure(key,v);
  const slider=(setting,label,value,min,max,formatted)=>
    <Measurement {...{controls,setting,label,value,min,max,formatted}}/>;
  const ids=q===meter?['Meter','Plug']:toolsByQuest[q];
  const name=toolLabels[p.selected];
  return <section className="sky-console season-console" aria-label="전기 탐사 수첩">
    {q===circuit&&<small>전구의 아래 꼭지와 옆 꼭지쇠를 구별해요. 두 집게가 같은 단자에 닿으면 전구를 거치지 않는 합선이 생겨 위험해요.</small>}
    {q===samples&&<small>이 회로에서 구리와 흑연은 전기가 통하는 도체, 플라스틱은 전기가 잘 통하지 않는 부도체예요.</small>}
    {q===cells&&<small>이 전지 수에 맞는 전구를 써요. 다이얼을 같게 하고 (+)극과 (−)극이 이어지게 연결해요.</small>}
    {q===meter&&<small>플러그와 소켓은 모형이에요. 실제 콘센트와 전기 기구로 따라 하지 않아요.</small>}
    {q===magnet?<Compass {...{p,notes}}/>:q===meter?<Energy p={p}/>:<CircuitDisplay {...{q,p}}/>}
    {hasRheostat(q)&&slider('load','비교 다이얼',p.load,0,upper,p.load+'칸')}
    {q===magnet&&<>
      {slider('drive','전원 세기',p.drive,0,100,p.drive+'%')}
      <div className="sky-switch">{[30,60].map((n,i)=>
        <button key={i} type="button" disabled={!notes[i]} onClick={()=>go('replay',i)}>{n}회 출발 배치 복원</button>)}</div>
      <small>복원은 전원을 끄고 해당 배치와 전원 세기·전지 방향만 가져와요. 감은 수를 바꿔 비교하세요. 두 번 다 붙지 않으면 전원 세기나 위치를 바꿔 보세요.</small>
    </>}
    {q===meter&&<>
      <div className="sky-switch">{lamps.map((_,i)=>
        <button key={i} type="button" aria-pressed={i===p.index} onClick={()=>go('index',i)}>밝기 {i+1}단계</button>)}</div>
      {slider('hours','예상 사용 시간',p.hours,1,24,p.hours+' 시간')}
    </>}
    <div className="sky-switch">{ids.map(id=>
      <button type="button" key={id} aria-pressed={id===p.selected} onClick={()=>go('select',id)}>{toolLabels[id]} 선택</button>)}</div>
    {slider('x',name+' 좌우',p.x,-p.mx,p.mx,p.x+' mm')}
    {slider('z',name+' 앞뒤',p.z,-p.mz,p.mz,p.z+' mm')}
    {slider('y',name+' 높이',p.y,p.selected==='Plug'?4:0,127,p.y+' mm')}
    <div className="sky-switch">
      <button type="button" onClick={()=>go(p.held?'drop':'hold')}>{p.held?'기구 놓기':'기구 들기'}</button>
      <button type="button" disabled={!p.held} onClick={()=>go('cancel')}>잡기 취소</button>
      {q!==magnet&&<button type="button" onClick={()=>go('observe')}>현재 측정값 기록</button>}
      <button type="button" onClick={()=>go('clear')}>비교 기록만 지우기</button>
    </div>
    <small>좌우·앞뒤 기준은 판 중앙이에요. 아래는 기구 중심을 놓을 좌표예요. 눈금을 조절한 뒤 기구 놓기를 눌러요.</small>
    <div className="season-snapshot">{sites[q].map(v=><span key={v}>{v} mm</span>)}</div>
    {hasRheostat(q)&&<small>비교할 때 다이얼을 같은 눈금에 맞춰요. 눈금이 커지면 전구가 어두워져요. 막대는 모형에서 밝기 차이를 보여 줘요.</small>}
    <small>{hints[q][1]}</small>
  </section>;
}

function Lab({quest:q,mountName,value,change}){
  const [title,guide,labels]=lessons[q];
  const {notes,entries,mixed,previous,ready}=circuitRecord(q,value);
  const steps=labels.map((label,i)=>[label,!!entries[i]]);
  const logItems=labels.map((label,i)=>({label,value:circuitObservation(entries[i],ready)||(
    q===magnet&&notes[i]?.count===0?'0개 관찰 · 비교할 배치와 전원 세기를 확인해요.':'관찰 전')}));
  if(mixed){
    const match=q===magnet?'철 조각의 처음 위치와 전원 세기':q===meter?'두 전등의 밝기':'비교 다이얼';
    steps.push(['같은 조건',false]);logItems.push({label:'비교 조건',value:match+(hasRheostat(q)?'을':'를')+' 맞춰 다시 재요.'});
  }
  previous?.forEach((item,i)=>{if(item)logItems.push({label:'이전 기록 '+(i+1),value:circuitObservation(item)+' · 다시 관찰해요.'});});
  const guideItems=[guide,...hints[q],
    '몸통을 끌면 좌우와 앞뒤로 움직여요. 잡은 뒤 두 번째 손가락, 길게 눌러 위아래로 끌기, Alt와 드래그 또는 Q·E와 Shift 휠로 높이를 조절해요.',
    '숫자 키로 기구를 고르고 스페이스로 들어요. 방향키와 Q·E로 10 mm씩, Shift와 함께 1 mm씩 옮겨요. Enter로 놓아요.',
    'Esc나 화면 밖에서 놓기로 취소해요. 시점 초기화는 카메라만, 재배치는 기구만, 처음 자리로는 기구와 수첩을 함께 초기화해요.'];
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value,logItems,guideItems}} change={save}
    ariaLabel={title+' 3D 실험대'} loadingText="전기 실험 기구를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide} research={{steps,close:'가까이 보기'}}
    activityControls={controls=><>
      <ElectricalNotes q={q} controls={controls} records={logItems.map(item=>item.label+' · '+item.value)} ready={ready}/>
      <Console {...{controls,q,notes}}/>
    </>}
    toolbar={controls=>{
      const cmd=(key,text)=><button type="button" onClick={()=>controls.current?.configure(key)}>{text}</button>;
      return <div className="story-controls-row g6-second-toolbar">
        {q===cells&&cmd('flip','전지 방향 뒤집기 (±)')}
        {q===magnet&&<>
          {cmd('power','전원 켜기 / 끄기')}{cmd('iron','철 다시 놓기 · 전원 끄기')}
          {cmd('turns','30회 / 60회 전환')}{cmd('reverse','전지 극성 반전 (±)')}
        </>}
        {q===meter&&cmd('plug','TV 플러그 뽑기 / 꽂기')}
        {q!==magnet&&<button type="button" onClick={()=>controls.current?.newTrial()}>기록을 두고 재배치</button>}
        <button type="button" onClick={()=>controls.current?.topView()}>위에서 보기</button>
        <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      </div>;
    }}/>;
}

export const G6ElecLoop3DLab=props=><Lab {...props} quest="closed-loop" mountName="mountG6ElecLoop3D"/>;
export const G6ElecConductor3DLab=props=><Lab {...props} quest="conductor" mountName="mountG6ElecConductor3D"/>;
export const G6ElecSeries3DLab=props=><Lab {...props} quest="series" mountName="mountG6ElecSeries3D"/>;
export const G6ElecMagnet3DLab=props=><Lab {...props} quest="electromagnet" mountName="mountG6ElecMagnet3D"/>;
export const G6ElecEfficient3DLab=props=><Lab {...props} quest="efficient" mountName="mountG6ElecEfficient3D"/>;
