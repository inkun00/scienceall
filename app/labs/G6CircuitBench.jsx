import React from 'react';
import './g6-second.css';
import {Matter3DShell} from './MatterUnit3DLabs.jsx';
import {Measurement} from './G6SkyConsole.jsx';
import {lessons,toolLabels,toolsByQuest} from '../physics/g6Term2BUnit3d.js';
import {circuit,samples,cells,magnet,meter,lamps,upper,circuitRecord,hasRheostat,mA} from '../physics/electricalReadings.js';

const loadRuntime=()=>import('./g6Electricity3dRuntime.js');
const sun='#ffd272',sea='#72e7da',mist='#b4d2de',flame='#ff9963';
const caption=(s,x,y,color=mist,anchor='middle')=>
  <text x={x} y={y} fill={color} fontWeight="600" fontSize="12" textAnchor={anchor}>{s}</text>;
const sites={
  [circuit]:['옆 단자 32, −4','아래 단자 98, −4'],
  [samples]:['두 접점 중앙 0, 0','나란히 놓기 0, −9와 0, 9'],
  [cells]:['직렬 0, 0','병렬 −85, 32'],
  [magnet]:['철심 0, −17','나침반 −36, 45'],
  [meter]:['LED −86, 13','백열전구 0, 13','TV 86, 13','플러그 121, −32'],
};
const hints={
  [circuit]:['금속 턱과 단자의 접촉을 확인해요. 전선은 피복으로 싸여 있어요. 합선 경고가 뜨면 집게를 떼요.',
    '모형은 단락 시 0.5 Ω의 내부 저항과 가열·냉각 시간을 가정해요. 실제 전지의 온도 예측에는 쓸 수 없어요.'],
  [samples]:['시료가 한쪽에만 닿으면 회로가 열려요. 구리와 흑연을 맞대거나 나란히 놓아 전류를 비교해 보세요.',
    '시료와 양 끝의 접촉 저항을 합쳐 구리 1 Ω, 흑연 17 Ω, 플라스틱은 절연으로 가정해요. 재료의 고유한 값은 아니에요.'],
  [cells]:['전지의 +극을 왼쪽에 놓으면 두 전압이 더해져요. 전지를 들고 R을 누르면 극이 바뀌어요.',
    '같은 전압의 이상적인 전지와 역극성 보호 장치를 가정해요. 병렬 자리는 가운데 접점이 이어져야 전류가 흘러요.'],
  [magnet]:['전원, 극성과 감은 수 스위치를 직접 눌러요. 전류 다이얼은 끌어서 돌려요. 눈금이 있는 철 조각을 각각 옮겨 보세요.',
    '전류와 감은 수가 클수록, 거리가 가까울수록 더 세게 끌어당기는 모형이에요. 나침반은 지구와 코일의 자기장을 합친 방향으로 돌아요. 실제 철심의 포화와 잔류 자기는 생략했어요.'],
  [meter]:['전력계의 금속 발 두 개를 나뉜 금속판에 각각 대세요. 두 전등이 같은 광속일 때의 값을 비교해요.',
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
  const lamp=p.shorted?0:p.amps;
  const source=p.parallel&&p.polarity>0?p.amps/2:p.amps;
  const text=q===cells?p.parallel?(p.polarity>0?'병렬 · 전지당 '+mA(source):'병렬 보호 · 주 전지만 연결'):
    (p.polarity>0?'두 번째 전지 +극 왼쪽':'두 번째 전지 +극 오른쪽')+' · 합성 전압 '+p.volts.toFixed(1)+' V':
    q===circuit?(p.shorted?'단락 · 전구 우회':'모형 전지')+' · '+p.temperature.toFixed(1)+' °C':
    Object.entries(p.contacts).filter(([,v])=>v.some(Boolean)).map(([id,[l,r]])=>
      toolLabels[id]+' '+(l&&r?'양 끝':l?'왼쪽':'오른쪽')).join(' · ')||'닿은 시료 없음';
  return <figure>
    {bars([['전지 전류',mA(source),source/.2,p.shorted?flame:sea],
      ['전구 전압',(18*lamp).toFixed(2)+' V',18*lamp/3,mist],
      ['전구 전력',p.lampPower.toFixed(3)+' W',p.lampPower/.5,sun]])}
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
  const {led,incandescent,lumens}=lamps[p.index],ratio=p.hours;
  return <figure>
    {bars([['LED',led*ratio+' Wh',led/100,sea],['백열전구',incandescent*ratio+' Wh',incandescent/100,sun],
      ['TV 대기',(p.plugged?4*ratio:0)+' Wh',p.plugged?.04:0,flame]])}
    <figcaption>광속 {lumens.toLocaleString('ko-KR')} lm · {ratio}시간 예상 전력량 · 조명 차이 {(incandescent-led)*ratio} Wh</figcaption>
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
    {q===magnet?<Compass {...{p,notes}}/>:q===meter?<Energy p={p}/>:<CircuitDisplay {...{q,p}}/>}
    {hasRheostat(q)&&slider('load','가변 저항',p.load,0,upper,p.load+' Ω')}
    {q===magnet&&<>
      {slider('drive','전류 설정',p.drive,0,100,p.drive+'%')}
      <div className="sky-switch">{[30,60].map((n,i)=>
        <button key={i} type="button" disabled={!notes[i]} onClick={()=>go('replay',i)}>{n}회 출발 배치 복원</button>)}</div>
      <small>복원은 전원을 끄고 해당 배치와 전류·극성만 가져와요. 감은 수를 바꿔 비교하세요. 두 번 다 붙지 않으면 전류나 위치를 바꿔 보세요.</small>
    </>}
    {q===meter&&<>
      <div className="sky-switch">{lamps.map(({lumens},i)=>
        <button key={i} type="button" aria-pressed={i===p.index} onClick={()=>go('index',i)}>{lumens} lm</button>)}</div>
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
    <small>{hints[q][1]}</small>
    {hasRheostat(q)&&<small>전구의 저항을 18 Ω으로 고정해 전력을 계산하고, 밝기는 그 차이를 알아보기 쉽게 표현했어요. 전류계 범위는 0~200 mA로, 초과하면 OL이 떠요.</small>}
  </section>;
}

function Lab({quest:q,mountName,value,change}){
  const [title,guide,labels]=lessons[q];
  const {notes,entries,mixed,previous}=circuitRecord(q,value);
  const steps=labels.map((label,i)=>[label,!!entries[i]]);
  const logItems=labels.map((label,i)=>({label,value:entries[i]||(
    q===magnet&&notes[i]?.count===0?'0개 관찰 · 비교할 배치와 전류를 확인해요.':'관찰 전')}));
  if(mixed){
    const match=q===magnet?'철 조각의 처음 위치와 전류':q===meter?'두 전등의 광속':'가변 저항';
    steps.push(['같은 조건',false]);logItems.push({label:'비교 조건',value:match+(q===magnet?'를':'을')+' 맞춰 다시 재요.'});
  }
  previous?.forEach((item,i)=>{if(item)logItems.push({label:'이전 기록 '+(i+1),value:item+' · 다시 관찰해요.'});});
  const guideItems=[guide,...hints[q],
    '몸통을 끌면 좌우와 앞뒤로 움직여요. 잡은 뒤 두 번째 손가락, 길게 눌러 위아래로 끌기, Alt와 드래그 또는 Q·E와 Shift 휠로 높이를 조절해요.',
    '숫자 키로 기구를 고르고 스페이스로 들어요. 방향키와 Q·E로 10 mm씩, Shift와 함께 1 mm씩 옮겨요. Enter로 놓아요.',
    'Esc나 화면 밖에서 놓기로 취소해요. 시점 초기화는 카메라만, 재배치는 기구만, 처음 자리로는 기구와 수첩을 함께 초기화해요.'];
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value,logItems,guideItems}} change={save}
    ariaLabel={title+' 3D 실험대'} loadingText="전기 실험 기구를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide} research={{steps,close:'가까이 보기'}}
    activityControls={controls=><Console {...{controls,q,notes}}/>}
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
