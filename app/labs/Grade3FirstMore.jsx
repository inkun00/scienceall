import React, { useRef, useState, useEffect } from 'react';
import { StoryLabShell, formatSimTime } from './StoryStage.jsx';
import { limit, useApparatusGrip } from './grade3Apparatus.js';
import './grade3-first.css';
import { DAY, nursery } from '../physics/biology-motion.js';
import { butterflyChambers, warmButterflyPair } from '../physics/grade3-observations.js';
import { advanceSeedlingTrial, createSeedlingTrial, seedlingComparison, seedlingLight, GROWTH_POT_X } from '../physics/seedling-light.js';
import { plantCalendar, plantCalendarMilestones } from '../physics/plant-calendar.js';

export const reading = (label, value, unit = '', digits = 1) =>
  ({ label, value: (typeof value === 'number' ? value.toFixed(digits) : value) + unit });
export function Glyph({ x, y, size = 32, children }) {
  return <text x={x} y={y} fontSize={size} textAnchor="middle" dominantBaseline="central">{children}</text>;
}
export const label = (x,y,text) => <Glyph x={x} y={y} size={11}>{text}</Glyph>;
export const part = (label, icon, x, y) => ({label, icon, x, y});
export const distance = (p,x,y) => Math.hypot(p.x-x,p.y-y);
export const lens = part('관찰경','',38,45);
export const focus = (p, xs, y) => xs.findIndex(x => distance(p,x,y)<39);

// Integrate up to each input with the OLD settings, then apply the input.
// Neither a repaint nor a dropped frame adds a fictitious time step.
export function makeLab(unitId, spec) {
  function Experiment({value = {}, change}) {
    const stage = useRef(null);
    const [s] = useState(() => structuredClone((spec.restore ? spec.restore(value.observation) : value.observation) ?? {
      t:0, sample:0, parts:spec.parts, records:{}, ...spec.initial
    }));
    const [speed, setSpeed] = useState(1);
    const [,paint] = useState(0);
    const clock = useRef({last:null, saved:0, rate:1, held:null}).current;
    const tick = useRef();
    function advance() {
      const now = performance.now();
      if (clock.last !== null && s.active) {
        const dt = Math.min(Math.max(0,(now-clock.last)*clock.rate/1000), (spec.end ?? Infinity)-s.t);
        if (dt > 0) {
          spec.advance?.(s,dt,clock.held);
          s.t += dt;
        }
      }
      clock.last = document.hidden ? null : now;
    }
    function refresh(save = false) {
      const result = spec.read(s,clock.held);
      let fresh = false;
      if (s.active) for (const key of result.keys ?? []) {
        if (!spec.trials[key]) continue;
        if (!s.records[key]) fresh = true;
        if (!s.records[key] || (save && !spec.freezeRecords)) s.records[key] = {
          time: result.trialTimes?.[key] ?? s.t,
          readings: result.trialReadings?.[key] ?? result.readings,
        };
      }
      paint(n=>n+1);
      if (save || fresh || performance.now()-clock.saved>1200) {
        clock.saved=performance.now();
        change({...value, observation:structuredClone(s),
          ready:value.ready || spec.trials.every((_,i)=>s.records[i])});
      }
    }
    tick.current = (force=false) => {
      if (s.active && (force || (!document.hidden && s.t < (spec.end ?? Infinity)))) {
        advance();
        refresh(force);
      }
    };
    useEffect(()=>{
      clock.last = document.hidden ? null : performance.now();
      const loop = setInterval(()=>tick.current(),33);
      const visibility = ()=>tick.current(true);
      document.addEventListener('visibilitychange',visibility);
      return ()=>{clearInterval(loop); document.removeEventListener('visibilitychange',visibility);};
    },[]);
    function release(id, cancelled=false) {
      advance();
      if (spec.startOnRelease && !cancelled) s.active=true;
      clock.held=null;
      spec.release?.(s,id,{cancelled});
      refresh(true);
    }
    const grip = useApparatusGrip(stage, id=>{
      advance(); if (!spec.startOnRelease) s.active=true; clock.held=id;
      clock.origin={...s.parts[id]};
      return clock.origin;
    }, (id, origin, dx,dy)=>{
      advance();
      const before=s.parts[id];
      const p={...before,x:limit(origin.x+4*dx,10,390),y:limit(origin.y+2*dy,10,190)};
      s.parts[id]=p;
      spec.move?.(s,id,before);
      refresh();
      return p;
    }, id=>release(id), ()=>{
      const id=clock.held;
      advance();
      s.parts[id]=clock.origin;
      release(id, true);
    });
    const result = spec.read(s,clock.held);
    const checklist = spec.trials.map((label,i)=>({label,done:!!s.records[i]}));
    const options = spec.fast && [{value:1,label:'실시간 1배'},
      {value:spec.fast,label:'빨리 보기 · 1초 = '+(spec.fast>=DAY ? spec.fast/DAY+'일' : spec.fast/3600+'시간')}];
    return <StoryLabShell unitId={unitId} location={spec.title} readings={result.readings}
      elapsedText={formatSimTime(s.t)} speed={speed} speedOptions={options}
      onSpeedChange={rate=>{advance(); s.active=true; clock.rate=rate; setSpeed(rate); refresh(true);}}
      checklist={checklist} status={spec.note}>
      <div className="g3-investigation g3-stage" ref={stage}>
        <svg viewBox="0 0 400 200" preserveAspectRatio="none" aria-label={spec.title}>
          {spec.draw(s,result)}
          {Object.entries(s.parts).map(([id,p])=><g key={id}>
            {id==='lens' ? <g stroke="#274757"><path d={`M${p.x+18} ${p.y+18}l12 12`} strokeWidth="7"/>
              <circle cx={p.x} cy={p.y} r="26" fill="#9ddde946" strokeWidth="3"/></g>
              : p.icon && <Glyph x={p.x} y={p.y} size={25}>{p.icon}</Glyph>}
          </g>)}
        </svg>
        {Object.entries(s.parts).map(([id,p])=><button key={id} type="button"
          aria-label={p.label} title={p.label} data-tool={id} className="investigation-grip"
          style={{left:p.x/4+'%',top:p.y/2+'%'}} {...grip(id,3,.5)}/>)}
      </div>
      {spec.samples && <div className="investigation-samples" aria-label="시료">
        {spec.samples.map((name,i)=><button key={name} type="button" aria-pressed={i===s.sample}
          onClick={()=>{if(i===s.sample || clock.held) return;
            advance(); s.active=true; s.sample=i; spec.replace?.(s); refresh(true);
          }}>{name}</button>)}
      </div>}
      {spec.evidence?.(result,s)}
      <p>{spec.prompt}</p>
      <details><summary>관찰 수첩 · {Object.keys(s.records).length}/{spec.trials.length}</summary>
        <p>점선 안의 도구를 끌어 움직여요. 키보드로는 방향키로 움직이고 Enter로 놓아요. {spec.startOnRelease ? '도구를 놓거나 시간 배율을 선택하면' : '처음 조작하면'} 시간이 흐르고 창을 숨기면 멈춰요.</p>
        <ul>{Object.entries(s.records).map(([i,record])=><li key={i}>{spec.trials[i]} ({formatSimTime(record.time)}) · {record.readings.map(a=>a.label+' '+a.value).join(' / ')}</li>)}</ul>
        {Object.keys(value.records ?? {}).length>0 && <details><summary>이전 버전의 관찰 기록</summary>
          <ul>{Object.entries(value.records).map(([id,entry])=><li key={id}>
            {entry.readings?.map(a=>a.label+' '+a.value).join(' / ')}
          </li>)}</ul>
        </details>}
      </details>
    </StoryLabShell>;
  }
  return {title:spec.title,prompt:spec.prompt,Component:Experiment};
}

const r = reading;
const stages = ['알','애벌레','번데기','어른벌레'];
const beds=[120,280];
const animals=[95,200,305];
const ground=<rect y="151" width="400" height="49" fill="#b9cf9b"/>;
const names=['닭','개','개구리'];
const estimate='성장 속도와 날짜는 관찰 모형의 예시예요. 종과 환경에 따라 달라요.';
function plant(x,h,fruit=false) {
  return <g key={x}>
    {h>0 && <><path d={`M${x} 148v-${h}`} stroke="#487134" strokeWidth="4"/>
      <Glyph x={x} y={148-h} size={24}>{fruit?'🍎':'🌱'}</Glyph></>}
    <path d={`M${x-21} 144h42l-5 23h-32z`} fill="#ab6239"/>
  </g>;
}
// Small distinct diagrams instead of reusing the same adult icon before and after birth.
function NurseryFigure({animal, stage}) {
  if (animal===0 && stage===0) return <>
    <ellipse cy="1" rx="12" ry="16" fill="#fff1d4" stroke="#a77351"/>
    <path d="M3-5C-4-9-8-1-3 5q4 4 8 0" fill="none" stroke="#9e514b" strokeWidth="2.5"/>
    <circle cx="2" cy="-4" r="1.5" fill="#5c3929"/>
  </>;
  if (animal===0) return <g>
    <path d="M-5 9l-2 7m11-9 2 9" stroke="#966138" strokeWidth="2"/>
    <ellipse cx="-4" cy="5" rx={stage===2?15:11} ry={stage===2?10:8} fill={stage===2?'#cb8e51':'#f1ca58'}/>
    <circle cx="7" cy="-5" r="8" fill={stage===2?'#ba7747':'#f4d86a'}/>
    <path d="M14-5l7 3-7 3Z" fill="#c96938"/><circle cx="9" cy="-7" r="1.6" fill="#3f382a"/>
    {stage===1?<path d="M-14 8l7 4 6-4 6 4 5-4-4 12h-17Z" fill="#f7e9d3" stroke="#b3896b"/>:
      <path d="M-12 3q10-5 17 0Q0 12-12 3Z" fill="#ad683c"/>}
  </g>;
  if (animal===1 && stage===0) return <>
    <ellipse rx="17" ry="15" fill="#f4cbbd" stroke="#9e6c65"/>
    <path d="M1-5c-9-1-11 10-1 11q5 0 5-5l-4 1" fill="none" stroke="#935747" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="0" cy="-5" r="4.4" fill="#bd8170"/>
  </>;
  if (animal===1) return <g>
    {stage===2 && <path d="M-14 4v10m9-7v7m13-7v7" stroke="#744a36" strokeWidth="3.5" strokeLinecap="round"/>}
    <path d="M-12 1q-10 0-11-7" fill="none" stroke="#895439" strokeWidth="3" strokeLinecap="round"/>
    <ellipse cx="-6" cy={stage===1?6:0} rx="13" ry="8" fill="#a56a4b"/>
    <circle cx="9" cy={stage===1?5:-4} r="8" fill="#be8560"/>
    <ellipse cx="5" cy={stage===1?4:-5} rx="4" ry="7" fill="#8a523b"/>
    <circle cx="11" cy={stage===1?4:-6} r="1.4" fill="#3f332b"/>
    <circle cx="16" cy={stage===1?7:0} r="2" fill="#433229"/>
  </g>;
  if (stage===0) return <g fill="#d5eaea" stroke="#65919a">
    {[[0,-7],[-8,4],[8,5]].map(([x,y])=><g key={x}><circle cx={x} cy={y} r="7"/><circle cx={x} cy={y} r="2.2" fill="#405b53"/></g>)}
  </g>;
  if (stage<3) return <g>
    <path d="M3-3q12 7 24-9-5 21-25 15Z" fill="#70924c"/>
    {stage===2 && <path d="M1 3l8 8 8-5M-2 4l5 10 7 0" fill="none" stroke="#577541" strokeWidth="2" strokeLinecap="round"/>}
    <ellipse cx="-5" rx="11" ry="8" fill="#668649"/><circle cx="-10" cy="-2" r="1.7" fill="#333d24"/>
  </g>;
  return <g>
    <path d="M9 2l9 4-9 1Z" fill="#628853"/>
    <path d="M-8 5l-9 7h8m14-7 9 7H6" fill="none" stroke="#486b37" strokeWidth="3" strokeLinecap="round"/>
    <ellipse rx="12" ry="9" fill="#82a95c"/>
    <circle cx="-5" cy="-7" r="4.6" fill="#8eaf68"/><circle cx="5" cy="-7" r="4.6" fill="#8eaf68"/>
    <circle cx="-5" cy="-8" r="1.5" fill="#34432b"/><circle cx="5" cy="-8" r="1.5" fill="#34432b"/>
  </g>;
}

const orchardSpots=[[-17,-47],[1,-59],[18,-48],[-14,-36],[12,-35]];
function CalendarFigure({plant}) {
  const {id,stage,alive,seeds,height}=plant;
  if(id==='콩 A'){
    const leafTop=-Math.max(16,Math.min(55,height*.78));
    return <g>
      <path d="M-22 0h44l-7 19h-30z" fill="#ae674c"/>
      <ellipse rx="22" ry="4" fill="#765338"/>
      {stage==='seed' && <ellipse cx="1" cy="-1" rx="5" ry="2.8" fill="#e1c18b"/>}
      {alive && stage!=='seed' && <>
        <path d={`M0 0Q6 -7 0 ${leafTop}`} fill="none" stroke="#47744d" strokeWidth="3"/>
        {[-1,1].map((side,i)=><ellipse key={side} cx={side*8} cy={leafTop+3+i*8} rx="10" ry="4.7" fill="#5d9a51"/>)}
        {stage==='flower' && <circle cx="-9" cy={leafTop} r="4" fill="#eac5e6" stroke="#9a639a"/>}
        {['pod','ripe'].includes(stage) && <path d={`M8 ${leafTop+5}q14 12 2 24-6-8-2-24Z`} fill={stage==='ripe'?'#bb8a52':'#79a14e'}/>}
      </>}
      {!alive && <path d="M0 0q3-14 0-25m2 9-9-4m8 4 8-6" fill="none" stroke="#9b805b" strokeWidth="2.5"/>}
      {seeds && <g transform="translate(33 9)">
        <rect x="-8" y="-11" width="16" height="19" rx="2" fill="#edcf9e" stroke="#966744"/>
        <ellipse rx="4" ry="2.7" fill="#a86a3b"/>
      </g>}
    </g>;
  }
  const foliage=!['dormant','bud'].includes(stage);
  return <g>
    <path d="M-24 0h48l-6 19h-36z" fill="#996350"/>
    <ellipse rx="24" ry="4" fill="#765338"/>
    <path d="M0 0v-61m0 33-22-15m22 8 23-16m-23 0-12-12m12 11 12-13" fill="none" stroke="#77523b" strokeWidth="4" strokeLinecap="round"/>
    {foliage && orchardSpots.map(([x,y])=><ellipse key={`${x},${y}`} cx={x} cy={y} rx="15" ry="10"
      fill={stage==='autumn'?'#b48137':'#73a462'}/>)}
    {stage==='bud' && [[-22,-43],[23,-51],[-12,-63],[12,-65]].map(([x,y])=>
      <circle key={x} cx={x} cy={y} r="3" fill="#85aa58" stroke="#4d793f"/>)}
    {stage==='flower' && orchardSpots.map(([x,y])=>
      <g key={x}><circle cx={x} cy={y} r="5" fill="#f9e1e6"/><circle cx={x} cy={y} r="1.7" fill="#cf9569"/></g>)}
    {['greenFruit','ripe'].includes(stage) && orchardSpots.map(([x,y])=>
      <circle key={x} cx={x+3} cy={y+3} r={stage==='ripe'?5:3} fill={stage==='ripe'?'#c35047':'#afca66'}/>)}
  </g>;
}

function CalendarEvidence({index, t, current}) {
  const options=plantCalendarMilestones(t,index);
  const [recordDay,select]=useState(null);
  const selected=options.find(row=>row.day===recordDay);
  const visible=selected?.plant ?? current;
  return <section className="calendar-evidence" aria-label={current.id+' 계절 기록'}>
    <details>
      <summary>지나간 계절 다시 보기</summary>
      <p>지나간 날짜를 골라 보세요. 온실 달력의 현재 시각이나 관찰 완료 기록은 바뀌지 않아요.</p>
      <div className="calendar-date-buttons">
        <button type="button" className="button light small" aria-pressed={!selected} onClick={()=>select(null)}>현재</button>
        {options.map(row=><button type="button" className="button light small" key={row.day}
          aria-pressed={recordDay===row.day} onClick={()=>select(row.day)}>{row.day}일</button>)}
      </div>
      <div className="calendar-replay" aria-label="선택한 계절 그림">
        <svg viewBox="-48 -77 96 100" role="img" aria-label={visible.id+' '+visible.label}>
          <CalendarFigure plant={visible}/>
        </svg>
        <p><strong>{selected?.calendar ?? '현재 모습'}</strong><br/>{visible.label}</p>
      </div>
    </details>
  </section>;
}

const cycles={
  butterfly:{title:'배추흰나비 한살이',prompt:'보온 전구를 한쪽 사육장 가까이 옮겨 놓고, 두 사육장에서 알·애벌레·번데기·어른벌레가 나타나는 날짜를 비교해요.',
    note:estimate+' 두 사육장은 같은 날, 같은 먹이 조건으로 시작해요. 전구는 온도만 바꾸는 모형이며, 실제 사육장에 전구를 바짝 대라는 뜻은 아니에요.',
    trials:['왼쪽 사육장','오른쪽 사육장'],parts:{lamp:part('보온 전구','💡',200,45)},fast:DAY,end:60*DAY,
    initial:{chambers:butterflyChambers()}, startOnRelease:true, freezeRecords:true,
    restore(previous){return previous?.chambers?.length===2 ? previous : undefined;},
    advance(s,dt){s.chambers=warmButterflyPair(s.chambers,s.t,dt,s.parts.lamp);},
    read(s){
      const keys=[], trialReadings=[], trialTimes=[];
      for (const [i,chamber] of s.chambers.entries()) {
        const side=i===0?'왼쪽':'오른쪽';
        const phase=stages[chamber.dates.length-1];
        trialReadings[i]=[r(side+' 사육장',phase),r(side+' 온도',chamber.temp,' °C'),
          r(side+' 단계 시작',chamber.dates.map((day,n)=>stages[n]+' '+day.toFixed(1)+'일').join(' / '))];
        if (chamber.dates.length===4) { keys.push(i); trialTimes[i]=chamber.dates[3]*DAY; }
      }
      return {keys,trialTimes,trialReadings,readings:trialReadings.flat()};
    },
    draw(s){return <>{ground}{s.chambers.map((chamber,i)=>{
      const x=i===0?110:290;
      const stage=chamber.dates.length-1;
      return <g key={x}>
        <rect x={x-76} y="64" width="152" height="96" rx="10" fill="#dceee6" stroke="#52776d" />
        {plant(x,33)}
        {label(x,148,i===0?'왼쪽 사육장':'오른쪽 사육장')}
        <g transform={`translate(${x} 99)`}>
          {stage===0 && <><path d="M-23 9Q-7-7 13 5Q0 17-23 9" fill="#5a962f"/><ellipse cy="3" rx="2.7" ry="5.4" fill="#fce49b" stroke="#9e752a"/></>}
          {stage===1 && <path d="M-18 4q4-8 10-2t11 0q4-6 11-7" fill="none" stroke="#638f37" strokeWidth="8" strokeLinecap="round"/>}
          {stage===2 && <path d="M0-16q13 11 5 26L-4 16-8-4Z" fill="#9cb369" stroke="#60764f"/>}
          {stage===3 && <>
            <path d="M0 9C-25 22-29 4-15-3C-29-29-3-24 0-9C3-24 29-29 15-3C29 4 25 22 0 9Z" fill="#fffefa" stroke="#434747"/>
            <path d="M-21-18Q-18-26-8-16L-12-14Z M21-18Q18-26 8-16L12-14Z" fill="#4b4b4b"/>
            <circle cx="-11" cy="-3" r="2" fill="#4b4b4b"/><circle cx="11" cy="-3" r="2" fill="#4b4b4b"/>
            <path d="M0-11v23" stroke="#434747" strokeWidth="2"/>
          </>}
        </g>
      </g>;
    })}</>;}
  },
  animals:{title:'동물의 한살이',prompt:'관찰경을 닭·개·개구리 위에 놓아 보세요. 날짜별 그림을 되짚으며 어떤 모습으로 태어나고 자라는지 비교해요.',
    note:estimate+' 0일은 각 동물이 태어난 날이 아니라, 알이나 어미 몸속에서의 발달을 관찰하기 시작한 때예요. 마지막 그림도 아직 어린 모습이에요.',
    trials:names,parts:{lens},fast:3*DAY,end:84*DAY,startOnRelease:true,freezeRecords:true,
    read(s,held){
      const i=focus(s.parts.lens,animals,120);
      if(i<0)return {i,readings:[r('관찰경','동물 위에 놓아요')]};
      const m=nursery(i,s.t);
      const readings=[r(names[i],m.name),r('0일 기준',m.origin)];
      return {i,m,keys:!held && s.t>=m.end?[i]:[],trialTimes:{[i]:m.day*DAY},readings,
        trialReadings:{[i]:[...readings,r('변화 일지',m.history.join(' / '))]}};
    },
    evidence({i,m},s){
      if(i<0)return null;
      const completed=names.every((_,n)=>Boolean(s.records[n]));
      return <section className="nursery-evidence" aria-label={names[i]+' 날짜별 그림 기록'}>
        <p className="nursery-evidence-title">{names[i]} · 날짜별 그림 기록</p>
        <ol className="nursery-milestones">
          {m.milestones.map(({day,name,stage})=><li key={day}>
            <svg viewBox="-32 -23 64 46" role="img" aria-label={name}><NurseryFigure animal={i} stage={stage}/></svg>
            <strong>{day}일</strong><span>{name}</span>
          </li>)}
        </ol>
        {completed && <p>닭과 개구리는 알에서 나오고, 개는 어미 몸에서 새끼로 태어나요. 태어나는 방식은 달라도 모두 어린 시기를 지나 자라요.</p>}
      </section>;
    },
    draw(s,{i:focused}){return <>{ground}{animals.map((x,i)=>{
      const m=nursery(i,s.t);
      const water=i===2 && m.stage<3;
      return <g key={x}>
        <rect x={x-45} y="85" rx="10" width="90" height="76"
          fill={water?'#d6edf1':'#fff3de'} stroke={i===focused?'#38796b':'#a78a70'} strokeWidth={i===focused?3:1}/>
        <g transform={`translate(${x} 120)`}><NurseryFigure animal={i} stage={m.stage}/></g>
        {label(x,174,names[i])}
      </g>;
    })}</>;}
  },
  growth:{title:'빛과 생장',prompt:'전구를 한 화분 가까이 옮겨 놓고 일주일 동안 비교해요. 키뿐 아니라 잎의 넓이와 줄기의 굵기도 살펴보세요.',
    note:'모형에서는 두 화분 모두 처음 크기·물·흙·온도(22 °C)와 빛을 받는 시간(하루 12시간)을 같게 정했어요. 전구는 빛만 바꾸며, 밝기는 비교용 0~100 눈금이에요. 크기는 관찰 모형의 예시예요.',
    parts:{lamp:part('전구','💡',200,40)},trials:['빛만 다르게 한 7일 비교'],fast:DAY,end:7*DAY,
    initial:{growthTrial:createSeedlingTrial()},startOnRelease:true,freezeRecords:true,
    restore(previous){return previous?.growthTrial ? previous : undefined;},
    move(s){s.parts.lamp.y=limit(s.parts.lamp.y,18,72);},
    advance(s,dt){s.growthTrial=advanceSeedlingTrial(s.growthTrial,s.t,dt,s.parts.lamp);},
    read(s){
      const light=seedlingLight(s.parts.lamp);
      const stats=seedlingComparison(s.growthTrial,s.t/DAY);
      const completed=s.t>=7*DAY;
      const readings=s.growthTrial.pots.flatMap((p,i)=>{
        const side=i?'오른쪽':'왼쪽';
        return [r(side+' 현재 밝기',light[i],' / 100',0),r(side+' 키',p.height,' cm'),
          r(side+' 잎 넓이',p.area,' cm²'),r(side+' 줄기 굵기',p.thickness,' mm')];
      });
      const record=s.growthTrial.pots.flatMap((p,i)=>{
        const side=i?'오른쪽':'왼쪽';
        return [r(side+' 평균 밝기',stats.averages[i],' / 100',0),r(side+' 키',p.height,' cm'),
          r(side+' 잎 넓이',p.area,' cm²'),r(side+' 줄기 굵기',p.thickness,' mm')];
      });
      return {light,stats,completed,readings,keys:completed && stats.result==='contrast'?[0]:[],trialReadings:[record]};
    },
    evidence({stats,completed},s){
      const rows=s.growthTrial.snapshots;
      return <section className="growth-evidence" aria-label="두 화분 날짜별 기록">
        {completed && <p role="status">{stats.result==='changed'
          ? '관찰 중 전구 위치가 바뀌었어요. 빛 조건을 일정하게 비교하려면 초기화하고 전구를 처음 위치에 둔 채 다시 관찰하세요.'
          : stats.result==='similar'
            ? '두 화분이 받은 평균 밝기가 비슷했어요. 한쪽에 전구를 더 가까이 두고 다시 비교해 보세요.'
            : '7일 비교를 기록했어요. 키가 큰 것만으로 더 잘 자랐다고 볼 수 없어요. 잎의 넓이와 줄기의 굵기도 비교해 보세요.'}</p>}
        <details><summary>날짜별 생장 기록</summary>
          <p>숫자는 차례로 키(cm), 잎 넓이(cm²), 줄기 굵기(mm)예요.</p>
          <ul>{rows.map(({day,pots})=><li key={day}><strong>{day}일</strong> · {pots.map((p,i)=>
            `${i?'오른쪽':'왼쪽'} ${p.height.toFixed(1)} / ${p.area.toFixed(1)} / ${p.thickness.toFixed(1)}`).join(' · ')}</li>)}</ul>
        </details>
      </section>;
    },
    draw(s,{light}){
      return <>{ground}{GROWTH_POT_X.map((x,i)=>{
        const p=s.growthTrial.pots[i],y=147-p.height*7.3,leaf=3+Math.sqrt(p.area)*2.9;
        const exposure=s.t>0?p.lightSum/(s.t/DAY):light[i];
        const color=exposure<35?'#92a85b':'#3f8a52';
        return <g key={x}>
          <ellipse cx={x} cy="135" rx="41" ry="25" fill="#ffe98e" opacity={light[i]/185}/>
          <path d={`M${x} 147V${y}`} stroke={color} strokeWidth={1.2+p.thickness}/>
          <ellipse cx={x-leaf*.73} cy={y+1} rx={leaf} ry={leaf*.51} transform={`rotate(23 ${x-leaf*.73} ${y+1})`} fill={color}/>
          <ellipse cx={x+leaf*.73} cy={y-3} rx={leaf} ry={leaf*.51} transform={`rotate(-26 ${x+leaf*.73} ${y-3})`} fill={color}/>
          <path d={`M${x-21} 144h42l-5 23h-32z`} fill="#ab6239"/>
          {label(x,181,i?'오른쪽 화분':'왼쪽 화분')}
        </g>;
      })}</>;
    },
  },
  'plant-cycles':{title:'온실 달력',prompt:'관찰경을 콩 A와 사과나무 B 표지 위에 놓아 보세요. 겨울이 지난 뒤 지난해와 같은 개체가 다시 자라는지 비교해요.',
    note:'온실 달력은 계절을 단순화한 모형이에요. 콩이 남긴 새 씨는 비교를 위해 다시 심지 않았고, 사과나무는 시작할 때 이미 자라 있었어요. 꽃과 열매가 보이는 때는 실제 품종과 기후에 따라 달라요.',
    trials:['콩 A · 첫 포기와 새 씨','사과나무 B · 같은 나무'],parts:{lens},fast:20*DAY,end:730*DAY,
    startOnRelease:true,freezeRecords:true,
    read(s,held){
      const m=plantCalendar(s.t),i=focus(s.parts.lens,beds,145);
      const p=m.plants[i];
      return {m,i,p,keys:i>=0 && !held && s.t>=730*DAY?[i]:[],
        readings:[r('달력',m.calendar),r('기온',m.temperature,' °C'),r('낮 길이',m.daylight,'시간'),
          ...(p?[r('관찰 표지',p.id),r('관찰한 모습',p.label),r('같은 개체가 살아 있나요?',p.alive?'살아 있음':'첫 포기는 죽음')]:[])]};
    },
    evidence({i,p,m},s){
      return <>{p && <CalendarEvidence key={p.id} index={i} t={s.t} current={p}/>}
        {m.day>=730 && s.records[0] && s.records[1] && <p className="calendar-takeaway">
          콩 A는 씨를 남기고 한해살이를 마쳤어요. 남은 씨에서 새로 싹이 나더라도 새 포기예요. 사과나무 B는 같은 줄기와 가지로 겨울을 건너 봄에 다시 자라요.
        </p>}
      </>;
    },
    draw(s,{m,i:focused}){return <>
      <rect width="400" height="151" fill={m.calendar.includes('겨울')&&!m.calendar.includes('봄')?'#e1edf4':'#eaf5e1'}/>
      {ground}
      {m.plants.map((p,i)=><g key={p.id}>
        {i===focused && <rect x={beds[i]-43} y="65" width="88" height="105" rx="10" fill="none" stroke="#438469" strokeDasharray="4 4"/>}
        <g transform={`translate(${beds[i]} 144)`}><CalendarFigure plant={p}/></g>
        {label(beds[i],181,p.id)}
      </g>)}
    </>;}
  }

};
export const firstGrade3MoreLabs = Object.fromEntries(Object.entries(cycles).map(([id,spec])=>
  ['g3-1-life-cycles/'+id, makeLab('g3-1-life-cycles',spec)]));
