import {CombustionNotes} from './CombustionNotes.jsx';
import React from 'react';
import './g6-second.css';
import {Matter3DShell} from './MatterUnit3DLabs.jsx';
import {Measurement} from './G6SkyConsole.jsx';
import {pairs,specimens,bell,products,grid,lessons,limits,names,modules,rates,assay,
  pads,bottles,candle,terminals,mmPerUnit,gfmt,massLabel,probeDelay,combustionRecord,wattLabel,percentLabel,oxygenLabel} from '../physics/combustionReadings.js';
import {analyse,heldPos} from '../physics/combustionBench.js';

const loadRuntime=()=>import('./g6Term2AUnit3dRuntime.js');
const sun='#ffd272',sea='#72e7da',mist='#afcdd8',flame='#ff9963';
const text=(message,x,y,color=mist,anchor='middle')=>
  <text x={x} y={y} fill={color} fontWeight="600" fontSize="12" textAnchor={anchor}>{message}</text>;
function Oxygen({p}){
  const points=p.lines.map((n,i)=>[38+i*5.52,12+(21-n)*14]);
  const {oxygen,lit,fuel}=p.fire;
  return <figure>
    <svg viewBox="0 0 312 126" aria-label="최근 산소 부피 비율" role="img">
      {[21,19,17,15].map(n=><g key={n} transform={'translate(0,'+(12+(21-n)*14)+')'}>
        {text(n+'%',30,4,mist,'end')}<path d="M38 0H299" stroke={n===15?flame:'#3b5f6f'} strokeDasharray="3 4"/>
      </g>)}
      <polyline stroke={sea} strokeWidth="2.7" fill="none" points={points.map(x=>x.join(',')).join(' ')}/>
      <circle r="4" cx={points.at(-1)[0]} cy={12+(21-oxygen)*14} fill={sun}/>
      {text('← 이전',38,117,mist,'start')}{text('최근 약 12초',169,117)}
      {text('현재',300,117,sun,'end')}
    </svg>
    <figcaption>산소 {oxygenLabel(p.fire)}% · {lit?'불꽃 있음':'꺼짐'} · 남은 연료 {gfmt(fuel/1.8)}%<br/>
      {p.gap==='open'?'공기 중':p.gap===0?'밀폐':'틈 '+gfmt(p.items.Cover.y*200)+' mm'} · 이 상태에서 {gfmt(p.seconds)}초</figcaption>
  </figure>;
}
function Cold({p,m}){
  const s=assay(m.i,p.temperature);
  return <figure>
    <svg viewBox="0 0 312 110" aria-label="시료를 식히면 물방울이 맺히는 온도" role="img">
      {text('냉각판 '+p.temperature+' °C',151,14,sun)}
      {[0,1].map(i=>{
        const recorded=m.i===i&&m.ready;
        return <g key={i} transform={'translate(0,'+(36+i*30)+')'}>
          {text(i?'연소 후':'연소 전',4,3,recorded?sea:mist,'start')}
          <path d="M59 0H298" stroke="#495d6b" strokeWidth="9" strokeLinecap="round"/>
          {recorded&&<>
            <path d={'M59 0h'+6.82*s.point} stroke={sea} strokeWidth="9" strokeLinecap="round"/>
            <circle cx={59+6.82*s.point} cy="0" r="6" fill="#ecfffd"/>
          </>}
        </g>;
      })}
      <path d={'M'+(59+6.82*p.temperature)+' 24v54'} stroke={sun} strokeWidth="3"/>
      {[0,10,20,30,35].map(v=><g key={v}>{text(v+'°',59+v*6.82,99)}</g>)}
    </svg>
    <figcaption>{m.ready?'물방울이 맺히기 시작하는 온도 '+gfmt(m.point)+' °C · '+(s.mg>0?'물방울이 맺혀요':'아직 물방울이 없어요'):
      m.i>=0?'탐침 안정화 '+Math.round(m.seconds/probeDelay*100)+'%':'입구를 지나 감지 구멍까지 넣어요.'}
      <br/>흰 점은 물방울이 맺히기 시작하는 온도예요. 노란 선을 왼쪽으로 옮겨 보세요.</figcaption>
  </figure>;
}
function Power({m}){
  const bars=[m.coal,m.photovoltaic,m.turbine];
  return <figure>
    <svg viewBox="0 0 312 136" aria-label="발전기 출력과 조명 공급 전력" role="img">
      {[...bars,m.watts].map((v,i)=><g key={i} transform={'translate(0,'+(15+i*28)+')'}>
        {text(['석탄','태양광','풍력','조명'][i],5,4,mist,'start')}
        <path d="M58 0h176" stroke="#364f5c" strokeWidth="10" strokeLinecap="round"/>
        {v>0&&<path d={'M58 0h'+v*17.6} stroke={[flame,sun,sea,'#fafbd0'][i]} strokeWidth="10" strokeLinecap="round"/>}
        {text((i===3?wattLabel(m):v.toFixed(2))+' W',306,4,i===3?sun:mist,'end')}
      </g>)}
      <path d="M234 2v112" stroke={sun} strokeDasharray="3 3" strokeWidth="2"/>
      {text('목표 10 W',234,129,sun)}
    </svg>
    <figcaption>조명 {percentLabel(m)}% · 1시간 운전 중 CO₂ {m.emissions.toFixed(2)} g · {m.target?'전력 충족':'전력 부족'}<br/>
      {m.slots.map((s,j)=>'접점 '+(j+1)+' '+(names[s]||'비었음')).join(' · ')}</figcaption>
  </figure>;
}
function Optical({m}){
  const sample=pads[m.i];
  return <figure>
    <svg viewBox="0 0 312 112" aria-label="얇은 볼록 렌즈와 표본 사이의 거리" role="img">
      {text('돋보기',15,17,sea,'start')}{text('초점 거리 80 mm',292,17,mist,'end')}
      <path d="M38 30Q152 8 266 30Q152 53 38 30" fill="#5497ae" stroke={sea}/>
      <path d="M152 25v79M37 94H266" stroke={mist} strokeDasharray="4 4"/>
      <circle cx="152" cy="94" r="3" fill={flame}/>
      <path d={'M86 '+(30+.8*m.u)+'h132'} strokeWidth="5" stroke={sun}/>
      {text(gfmt(m.u)+' mm',302,53,sun,'end')}
    </svg>
    <figcaption>{sample?.label??'표본 사이'} · {m.zoom>0&&m.zoom<=10?gfmt(m.zoom)+'배':'초점 범위 밖'}<br/>
      {m.centred&&m.sharp?sample.detail:'표본 중심에서 26~64 mm 높이를 맞춰요.'}</figcaption>
  </figure>;
}

const hints={
  [specimens]:['표본을 담은 접시는 이미 변화가 끝난 상태예요. 앞뒤 같은 열에서 차이를 보세요.',
    '손잡이로 돋보기를 옮기고 주황 꼭지를 위아래로 움직여요. 가까이 보기에서 렌즈, 표본, 전체 순으로 살펴볼 수 있어요.',
    '돋보기로 보면 작은 부분이 크게 보여요. 돋보기를 표본 가까이 옮기며 비교해요.'],
  [bell]:['초 받침의 고리와 유리의 아래 고리를 맞춰요. 몸통을 끌기 전에 둥근 꼭지로 높이를 124 mm 이상 올려요.',
    '틈 7.2~123 mm에서 1초 이상 켜진 불꽃, 0 mm에서 꺼진 순간과 다시 연 뒤를 비교하세요. 작은 틈에서도 꺼질 수 있어요.',
    '화면에서만 관찰해요. 이 모형은 밀폐하면 산소가 초당 1.2%p씩 줄고 15%에서 꺼져요. 틈은 36 mm까지 커질수록 공기가 더 많이 섞여요. 실제 값은 용기와 불꽃에 따라 달라요. 새 촛불의 연료는 최대 180초 분량이에요.'],
  [products]:['주황색 꼭지를 위로 끌어 125 mm 이상 올려요. 몸통을 잡아 입구로 옮기고 58~79 mm까지 내려요. 감지 구멍이 들어가면 1.2초 동안 값을 읽어요.',
    '앞쪽 작은 판은 각각 같은 기체를 따로 식힌 결과예요. 뒤쪽 병은 보관한 석회수 반응 표본이에요. 맑아도 이산화 탄소가 있을 수 있어요.',
    '초가 타기 전과 후의 시료를 같은 조건에서 식혀요. 물방울이 맺히는 모습과 석회수의 변화를 비교하세요. 물방울은 보기 좋게 확대했어요.'],
  [grid]:['발전기의 받침을 원형 접점으로 옮겨요. 다른 발전기를 올리려면 먼저 빈 곳으로 옮기세요. 주황색 축을 끌면 발전판이 기울어요.',
    '접점 두 곳에 서로 다른 발전기를 두고 10 W 조명을 유지해요. 석탄 발전은 모자라는 전력을 5 W까지 보충해요.',
    '태양광은 판에 수직으로 빛이 들 때 가장 커요. 풍력은 3 m/s를 넘으면 커지고 12 m/s부터 6 W, 25 m/s 이상에서는 멈춰요. 두 발전기의 남는 전력은 제한해요.',
    '한 시간 동안 작동할 때를 계산해요. 석탄 발전은 미국 에너지정보청의 2023년 평균 약 1.05 g/Wh를 적용해요. 생산·설치와 먼지 배출은 제외해요.'],
};
function Console({controls,q}){
  const [p,set]=React.useState(null);
  React.useLayoutEffect(()=>{
    const api=controls.current;
    api.connectAnalysis(set);
    return ()=>api.connectAnalysis(null);
  },[controls]);
  if(!p)return null;
  const go=(key,v)=>controls.current?.configure(key,v);
  const slider=(setting,label,value,min,max,step,formatted)=>
    <Measurement {...{controls,setting,label,value,min,max,step,formatted}}/>;
  const pos=heldPos(p),m=analyse(q,p),L=limits[q],ratio=mmPerUnit(q);
  const coord=(k,label,min,max)=>{
    const v=pos[k]*ratio;
    return slider(k,label,Math.round(v),Math.ceil(min*ratio),Math.floor(max*ratio),1,gfmt(v)+' mm');
  };
  const sites=q===specimens?pads:q===bell?[candle]:q===grid?terminals:bottles;
  return <section className="sky-console season-console" aria-label="분석소 수첩">
    {q===bell?<Oxygen p={p}/>:q===products?<Cold p={p} m={m}/>:q===grid?<Power m={m}/>:<Optical m={m}/>}
    {q===grid?<div className="sky-switch">{modules.map(id=>
      <button key={id} type="button" aria-pressed={p.selected===id} onClick={()=>go('select',id)}>{names[id]} 선택</button>
    )}</div>:coord('y',names[p.selected]+' 높이',L[3],L[4])}
    {q===products&&slider('temperature','냉각판 온도',p.temperature,0,35,1,p.temperature+' °C')}
    {q===grid&&<>
      {slider('wind','풍속',p.wind,0,30,1,p.wind+' m/s')}
      {slider('light','햇빛의 세기',p.light,0,1000,10,p.light/10+'%')}
      {slider('tilt','발전판 기울기',p.tilt,0,90,1,p.tilt+'°')}
    </>}
    {q!==specimens&&<div className="sky-switch">
      {(q===grid?[0,1]:rates).map(v=><button key={v} type="button" aria-pressed={p.speed===v}
        onClick={()=>go('speed',v)}>{q===grid?(v?'회전 재생':'회전 멈춤'):v?v+'배속':'일시 정지'}</button>)}
    </div>}
    {coord('x',names[p.selected]+' 좌우',-L[0],L[0])}
    {coord('z',names[p.selected]+' 앞뒤',L[1],L[2])}
    <small>판 중앙을 기준으로 오른쪽과 앞쪽이 +예요. 좌우와 앞뒤 눈금은 mm예요.</small>
    <div className="season-snapshot">
      {sites.map(({x,z,label},i)=><span key={i}>
        {label??(q===bell?'심지':q===grid?'접점 '+(i+1):lessons[q][2][i])}
        {' · 좌우 '+Math.round(x*ratio)+' · 앞뒤 '+Math.round(z*ratio)}
      </span>)}
    </div>
    <div className="sky-switch">
      <button type="button" onClick={()=>go('clear')}>비교 기록만 지우기</button>
    </div>
    <small>{hints[q].at(-1)}</small>
    {q===specimens&&<small>녹 표면 사진 <a href="https://polyhaven.com/a/rust_coarse_01" target="_blank" rel="noreferrer">Poly Haven · CC0</a></small>}
  </section>;
}

function Lab({quest:q,mountName,value,change}){
  const [title,guide,labels]=lessons[q];
  const {entries,mixed,previous,comparisons,ready}=combustionRecord(q,value);
  const logItems=labels.map((label,i)=>({label,value:entries[i]||'관찰 전'}));
  const steps=labels.map((label,i)=>[label,!!entries[i]]);
  comparisons.forEach((result,i)=>{
    const label=pairs[q][i][0];
    steps.push([label,!!result]);
    logItems.push({label,value:result||'관찰 전'});
  });
  if(mixed){
    const condition=q===grid?'바람과 햇빛의 세기와 두 구성에 공통인 발전판의 각도':'냉각판 온도';
    steps.push(['같은 조건',false]);logItems.push({label:'비교 조건',value:condition+'를 맞춰 다시 재요.'});
  }
  previous?.forEach((entry,i)=>logItems.push({label:'이전 기록 '+(i+1),value:entry+' · 다시 측정해요.'}));
  const save=next=>change(current=>({...next,tools:current?.tools}));
  const guideItems=[guide,...hints[q],
    '몸통을 끌면 앞뒤와 좌우로 움직여요. 잡고 두 번째 손가락을 위아래로 움직이거나 Q와 E, Shift와 휠로 높이를 조절해요.',
    '실험대에서 화살표와 Q·E로 10 mm씩 옮겨요. Shift를 함께 누르면 1 mm씩 움직여요. Enter로 기록해요.',
    '화면 밖에 놓거나 Esc를 누르면 취소해요. 재배치는 수첩을 남기고 처음 자리로 돌리기는 기구와 기록을 함께 지워요.'];
  return <Matter3DShell {...{mountName,loadRuntime,value,logItems,guideItems}} change={save}
    ariaLabel={title+' 3D 실험대'} loadingText="분석 기구를 준비하고 있어요…"
    showLiveReading="below" defaultHint={guide} research={{steps,close:'가까이 보기'}}
    activityControls={controls=><><CombustionNotes {...{controls,q,entries,ready}}/><Console controls={controls} q={q}/></>}
    toolbar={controls=><div className="story-controls-row">
      {q===bell&&<button type="button" onClick={()=>controls.current?.configure('fresh')}>새 촛불로 다시 관찰</button>}
      <button type="button" onClick={()=>controls.current?.configure('observe')}>현재 측정값 기록</button>
      <button type="button" onClick={()=>controls.current?.newTrial()}>기록을 두고 재배치</button>
      <button type="button" onClick={()=>controls.current?.topView()}>위에서 보기</button>
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}

export { G6SeasonShadow3DLab,G6SeasonDaylength3DLab,G6SeasonHeating3DLab,G6SeasonAxis3DLab } from './G6SeasonBench.jsx';
export const G6CombChange3DLab=props=><Lab {...props} quest="material-change" mountName="mountG6CombChange3D"/>;
export const G6CombOxygen3DLab=props=><Lab {...props} quest="oxygen-cover" mountName="mountG6CombOxygen3D"/>;
export const G6CombProducts3DLab=props=><Lab {...props} quest="products" mountName="mountG6CombProducts3D"/>;
export const G6CombImpact3DLab=props=><Lab {...props} quest="air-impact" mountName="mountG6CombImpact3D"/>;
