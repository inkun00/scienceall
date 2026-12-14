import React from 'react';
import {Matter3DShell} from './MatterUnit3DLabs.jsx';
import {Measurement} from './G6SkyConsole.jsx';
import {lessons,heatModes,heatDistance,heatAngle,record} from '../physics/g6Term2AUnit3d.js';
import {gnomon,lighting,daylight,measure,solarReading,which,dayText} from '../physics/seasonBench.js';
import {clockLabel,latitudeName,degree} from '../physics/earthMotion.js';
import './g6-second.css';

const loadRuntime=()=>import('./g6SeasonRuntime.js');
const sun='#ffcf6a',sea='#74e6d9',mist='#96bcca';
const label=(value,x,y,color,anchor='middle')=>
  <text x={x} y={y} fill={color||'#e9f7ff'} textAnchor={anchor} fontSize={21} fontWeight={700}>{value}</text>;
function Triangle({p}){
  const m=measure(p),k=Math.min(330/p.radius,129/p.parameter),X=82+p.radius*k,Y=173-p.parameter*k;
  const a=m.calculated*degree,R=Math.min(69,(X-82)*.74);
  const x=X-R*Math.cos(a),y=173-R*Math.sin(a);
  return <figure>
    <strong>{m.aligned?'그림자와 막대가 만든 직각삼각형':'자를 놓은 위치에서 본 각도'}</strong>
    <svg viewBox="0 0 480 227" role="img" aria-label="수직 막대와 자 끝, 각도기">
      <path d={'M82 173 V'+Y+' L'+X+' 173 Z'} fill="#164659"/>
      <path d={'M82 '+Y+' L'+X+' 173'} stroke={sun} strokeWidth="3"/>
      <path d={'M82 '+Y+' V173 H'+X} stroke={sea} strokeWidth="5" fill="none"/>
      <path d="M82 152 H103 V173" fill="none" stroke={mist} strokeWidth="2"/>
      <path d={'M'+(X-R)+' 173 A'+R+' '+R+' 0 0 1 '+x+' '+y} stroke={sun} strokeWidth="3" fill="none"/>
      <circle cx={X} cy="173" r="7" stroke={m.aligned?sea:sun} strokeWidth="4" fill="#143047"/>
      {label(p.parameter+' cm',74,(Y+173)/2+6,sea,'end')}
      {label(p.radius.toFixed(1)+' cm',(82+X)/2,208,sea)}
      {label(m.calculated.toFixed(1)+'°',Math.min(X+8,394),146,sun,'start')}
      {label('각도기',447,35,mist,'end')}
    </svg>
    <figcaption>{m.aligned?'붉은 실을 따라 읽은 고도와 태양 고도가 일치해요.':
      '자의 방향과 길이를 바꿔 고리 중심을 그림자 끝에 겹치세요. 고리가 초록색으로 바뀌어요.'}</figcaption>
  </figure>;
}

function Horizon({p}){
  const g=p.items[p.selected],s=solarReading(p);
  if(!s)return <p>{p.lit?'고리 위에 지구본을 놓으면 하루 동안 태양의 높이가 보여요.':'전등을 켜면 태양의 높이가 보여요.'}</p>;
  const x=t=>40+t/1440*400;
  const pts=Array.from({length:97},(_,j)=>x(j*15)+','+(111-daylight(p.latitude,g.tilt,s.toward,j*15).elevation)).join(' ');
  return <figure>
    <strong>{latitudeName(p.latitude)} · 낮 {dayText(s.minutes)}</strong>
    <svg viewBox="0 0 480 244" role="img" aria-label="태양시별 태양 고도와 지평선">
      <rect x="40" y="20" width="400" height="182" rx="8" fill="#0a182e"/>
      <rect x={x(s.rise)} y="20" width={x(s.set)-x(s.rise)} height="91" fill="#674d29"/>
      <path d="M40 111H440" stroke={mist} strokeDasharray="7 4" strokeWidth="2"/>
      <polyline points={pts} stroke={sun} strokeWidth="4" strokeLinejoin="round" fill="none"/>
      <line x1={x(p.minute)} x2={x(p.minute)} y1="13" y2="202" stroke={sea} strokeWidth="2"/>
      <circle cx={x(p.minute)} cy={111-s.elevation} r="8" fill={sun} stroke="#152536" strokeWidth="2"/>
      {[0,6,12,18,24].map(t=><g key={t}>{label(t+'시',x(t*60),230,mist)}</g>)}
      {label('0°',32,118,mist,'end')}{label('하늘',51,41,sea,'start')}{label('지평선 아래',428,186,mist,'end')}
    </svg>
    <figcaption>{s.phase||'일출 약 '+clockLabel(s.riseMinute)+' · 일몰 약 '+clockLabel(s.setMinute)}
      {' · '+clockLabel(p.minute)+' 고도 '+s.elevation.toFixed(1)+'°'}</figcaption>
    <small>청록색 선은 고른 시각이에요. 점선보다 높은 동안이 낮이에요. 밝은 칸의 폭으로 낮의 길이를 비교하세요.</small>
  </figure>;
}

function Thermal({p}){
  const {temperatures:t,selected:i,arm,reading}=p;
  const spot=arm.distance*13;
  return <figure>
    <strong>현재 온도와 빛이 닿는 면적</strong>
    <svg viewBox="0 0 480 210" role="img" aria-label="왼쪽 판과 오른쪽 판의 온도와 빛 무늬">
      {t.map((v,j)=><g transform={'translate('+(120+j*240)+' 0)'} key={j}>
        <rect x="-101" y="12" width="202" height="116" rx="12" stroke={i===j?sea:mist} fill="#0a1824" strokeWidth={i===j?4:2}/>
        {i===j&&arm.aligned&&<ellipse cx="0" cy="70" rx={spot/reading.projection} ry={spot} fill={p.power?sun:'none'} stroke={sun} strokeDasharray={p.power?'':'6 4'}/>}
        <rect x="-99" y="144" width="198" height="9" rx="4" fill="#2f5265"/>
        <rect x="-99" y="144" width={Math.max(0,(v-20)*198/24)} height="9" rx="4" fill={sun}/>
        {label(which(j)+'  '+v.toFixed(2)+' °C',0,186)}
      </g>)}
    </svg>
    <figcaption>{arm.aligned?(p.power?'가열 중':'예상 빛 무늬')+' · 면적 '+reading.area.toFixed(2)+'배 · 중심 '+reading.irradiance.toFixed(1)+' W/m²':'램프가 눈금 밖에 있어요.'}</figcaption>
    <small>{p.comparable?'이번에 비춘 시간 '+p.elapsed.toFixed(2)+'초':'가열 중 조건이 바뀌어 비교에서 빠져요.'}
      {p.reference&&' · 기준 '+p.reference.elapsed.toFixed(2)+'초'}
      {p.sampleReady&&' · 전원을 끄고 기록하세요.'}</small>
    {p.matched&&p.reference&&<div className="season-snapshot">
      <strong>저장한 온도 · 같은 {p.reference.elapsed.toFixed(2)}초 뒤</strong>
      {[p.reference,p.matched].sort((a,b)=>a.plate-b.plate).map(t=><span key={t.plate}>
        {which(t.plate)} 판 · {t.angle.toFixed(1)}° · {t.start.toFixed(2)} → {t.end.toFixed(2)} °C
      </span>)}
    </div>}
    <small>막대는 20 °C에서 44 °C까지 온도를 나타내요. 빛 무늬의 기준은 거리 1배, 각도 90°예요.</small>
  </figure>;
}

function Console({controls,q}){
  const [p,set]=React.useState(null);
  React.useLayoutEffect(()=>{
    const api=controls.current;
    api.connectSeason(set);
    return ()=>api.connectSeason(null);
  },[controls]);
  if(!p)return null;
  const go=(key,v)=>controls.current?.configure(key,v);
  const slider=(setting,label,value,min,max,step,formatted)=>
    <Measurement {...{controls,setting,label,value,min,max,step,formatted}}/>;
  const on=q===lighting,solar=q===gnomon;
  const tilt=p.items?.[p.selected].tilt;
  return <section className="sky-console season-console" aria-label="태양 관측 수첩">
    {solar?<><Triangle p={p}/>
      {slider('value','관측 태양시',p.value,480,960,1,clockLabel(p.value))}
      {slider('parameter','막대 높이',p.parameter,10,40,1,p.parameter+' cm')}
      {slider('azimuth','자의 방향',p.azimuth,0,359.9,.1,p.azimuth.toFixed(1)+'°')}
      {slider('radius','자의 길이',p.radius,5,94,.1,p.radius.toFixed(1)+' cm')}
      <small>북쪽을 0°로 두고 시계 방향으로 재요. 고리 중심과 그림자 끝 차이가 0.34 cm 이내일 때 기록해요.</small>
    </>:on?<><Thermal p={p}/>
      {slider('angle','빛의 각도',p.arm.angle,7,111,
        p.arm.angle===Number(p.arm.angle.toFixed(1)) ? .1 : 'any',heatAngle(p.arm.angle)+'°')}
      {slider('distance','램프 거리',p.arm.distance,.6,1.56,
        p.arm.distance===Number(p.arm.distance.toFixed(2)) ? .01 : 'any',heatDistance(p.arm.distance)+'배')}
      <div className="sky-switch">
        {heatModes.map(v=><button key={v} type="button" aria-pressed={p.rate===v} onClick={()=>go('rate',v)}>{v?v+'배속':'일시 정지'}</button>)}
      </div>
      <div className="sky-switch">
        <button type="button" onClick={()=>go('match')}>첫 거리로 맞추기</button>
        <button type="button" onClick={()=>go('clear')}>비교 기록만 지우기</button>
      </div>
    </>:<>
      <Horizon p={p}/>
      {p.items.length>1&&<div className="sky-switch">
        {p.items.map((g,i)=><button key={i} type="button" aria-pressed={i===p.selected} onClick={()=>go('select',i)}>
          지구본 {which(i)} · {g.tilt}°</button>)}
      </div>}
      {slider('tilt','축 기울기',tilt,-35,35,.5,tilt+'°')}
      {slider('latitude','관측 위도',p.latitude,-80,80,.5,latitudeName(p.latitude))}
      {slider('minute','관측 태양시',p.minute,0,1439,1,clockLabel(p.minute))}
      <div className="sky-switch">
        <button type="button" onClick={()=>go('latitude',37.5)}>북위 37.5°로</button>
        <button type="button" onClick={()=>go('resetAxes')}>기본 기울기 복원</button>
      </div>
      <small>지구와 구름은 <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">Solar System Scope</a>의
        {' '}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> 지도를 지구본에 맞춘 모형이에요.</small>
    </>}
  </section>;
}

const guides={
  'solar-shadow':[
    '태양이나 앞쪽 시간 손잡이를 옮겨요. 자의 고리를 끌어 방향과 길이를 바꿔요. 노란 고리가 그림자 끝에 맞으면 초록색으로 바뀌어요.',
    '막대는 위아래로 끌어 높이를 조절해요. 같은 높이에서 비교해요. 자로 잰 길이와 막대 높이로 각도기 값을 구했어요.',
    '북위 37° 춘분에 태양이 가장 높을 때를 12시로 두었어요. 화살표 키 ← →로 시각을 맞추고 Enter로 기록할 수도 있어요.',
  ],
  wheel:[
    '지구본의 몸통을 잡아 옮겨요. 한 손으로 누른 채 둘째 손가락을 위아래로 밀거나, 1초간 누른 뒤 세로로 끌면 들어 올려요. PC는 Q·E, Alt와 끌기, Shift와 휠을 써요.',
    '붉은 꼭지를 좌우로 끌어 축을 기울이고, 노란 표식을 위아래로 밀어 위도를 바꿔요. 지구본 A와 B가 있으면 어느 쪽이든 같은 조건에서 비교할 수 있어요.',
    '우리나라의 계절 이름이에요. 북반구가 태양 쪽으로 가장 기울어진 위치를 여름으로 표시했어요. 축 방향은 옮겨도 같아요. 궤도와 크기는 비교용이고 빛은 나란하다고 보았어요.',
    '태양이 가장 높을 때를 12시로 정했어요. 태양 중심이 평평한 지평선을 지나는 때를 계산해 분 단위로 반올림해요. 산과 대기 굴절, 태양의 겉보기 크기 때문에 실제 일출·일몰과 달라요.',
  ],
  'heating-angle':[
    '판을 눌러 비출 곳을 골라요. 램프를 끌어 각도와 거리를 바꿔요. 주황 손잡이로 거리만 조절하고 빨간 스위치를 눌러요. 각도 15~90°, 거리 1~1.4배에서 빛이 닿아요.',
    '20 °C인 판 한쪽에 2초 이상 같은 조건으로 비춘 뒤 전원을 꺼요. 다른 판을 같은 거리에서 5° 이상 다른 각도로 비춰요. 전원을 늦게 꺼도 같은 시각의 온도를 남겨요.',
    '처음과 온도가 0.05 °C 이내여야 해요. 거리가 1배보다 크면 0.04 °C 이내예요. 판을 새것으로 바꾸면 기록은 유지돼요. 실험에 다시 들어오면 전원은 꺼져요.',
    '판 중앙에 들어오는 빛은 각도에 따른 투영과 거리 제곱에 따라 달라져요. 열이 주위로 빠져나가는 속도는 온도 차에 비례한다고 가정해요. 빛 무늬와 온도는 모형 값이고 판 내부의 열전도는 생략했어요.',
    '가까이 보기를 두 번 누르면 뒤쪽 각도기와 시계가 보여요. 주황색 바늘을 끌면 램프 거리를 유지하며 각도를 바꿔요.',
    '키보드는 1·2로 판 선택, ↑·↓로 각도 조절, P로 전원 조작이 가능해요.',
  ],
};
function Lab({quest:q,mountName,value,change}){
  const [title,guide,labels]=lessons[q];
  const {entries,mixed,previous}=record(q,value);
  const heat=q===lighting,solar=q===gnomon,p=value?.seasonSetup;
  const logItems=labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}));
  const steps=labels.map((l,i)=>[heat?(i?'B 판':'A 판'):l,!!entries[i]]);
  if(mixed){steps.push(['같은 막대',false]);logItems.push({label:'비교 조건',value:'같은 높이의 막대로 다시 재요.'});}
  if(Array.isArray(previous))previous.forEach((x,i)=>{
    if(typeof x==='string'&&x&&labels[i])logItems.push({label:'이전 기록 · '+labels[i],value:x+' · 지금 조건에서 다시 확인해요.'});
  });
  const save=next=>change(current=>({...next,tools:current?.tools}));
  return <Matter3DShell {...{mountName,loadRuntime,value,logItems}} change={save}
    ariaLabel={title+' 3D 관측대'} loadingText="관측 기구를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide}
    guideItems={[guide,...(guides[q]??guides.wheel),'화면 밖에서 놓거나 Esc를 누르면 취소해요. 처음 자리로 돌리면 실험 기록과 기구를 초기화해요.']}
    research={{steps,close:'가까이 보기'}}
    activityControls={controls=><Console controls={controls} q={q}/>}
    toolbar={controls=>{
      const go=(key,v)=>controls.current?.configure(key,v);
      return <div className="story-controls-row">
        {heat?<>{[0,1].map(i=>
          <button type="button" key={i} aria-pressed={i===(value?.heat?.selected??0)}
            onClick={()=>go('plate',i)}>{i?'오른쪽':'왼쪽'} 지표 선택</button>)}
          <button type="button" aria-pressed={!!value?.heat?.power} onClick={()=>go('power')}>램프 전원 {value?.heat?.power?'끄기':'켜기'}</button>
        </>:<>
          {!solar&&<button type="button" aria-pressed={p?.lit!==false} onClick={()=>go('light')}>태양 전등</button>}
          <button type="button" onClick={()=>go('observe')}>현재 측정값 기록</button>
        </>}
        <button type="button" onClick={()=>controls.current?.newTrial()}>{heat?'기록을 두고 새 판':'기록을 두고 재배치'}</button>
        <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
      </div>;
    }}/>;
}

export const G6SeasonShadow3DLab=props=><Lab {...props} quest="solar-shadow" mountName="mountG6SeasonShadow3D"/>;
export const G6SeasonDaylength3DLab=props=><Lab {...props} quest="daylength" mountName="mountG6SeasonDaylength3D"/>;
export const G6SeasonHeating3DLab=props=><Lab {...props} quest="heating-angle" mountName="mountG6SeasonHeating3D"/>;
export const G6SeasonAxis3DLab=props=><Lab {...props} quest="axis-tilt" mountName="mountG6SeasonAxis3D"/>;
