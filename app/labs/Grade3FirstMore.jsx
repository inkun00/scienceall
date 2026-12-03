import React, { useRef, useState, useEffect } from 'react';
import { StoryLabShell, formatSimTime } from './StoryStage.jsx';
import { limit, useApparatusGrip } from './grade3Apparatus.js';
import './grade3-first.css';
import { DAY, nursery, seasons } from '../physics/biology-motion.js';
import { butterflyChambers, warmButterflyPair, growPair } from '../physics/grade3-observations.js';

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
      spec.release?.(s,id);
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
      <p>{spec.prompt}</p>
      <details><summary>관찰 수첩 · {Object.keys(s.records).length}/{spec.trials.length}</summary>
        <p>점선 안의 도구를 끌어 움직여요. 키보드로는 방향키로 움직이고 Enter로 놓아요. {spec.startOnRelease ? '전구를 놓거나 시간 배율을 선택하면' : '처음 조작하면'} 시간이 흐르고 창을 숨기면 멈춰요.</p>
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
const names=['병아리','강아지','개구리'];
const estimate='성장 속도와 날짜는 관찰 모형의 예시예요. 종과 환경에 따라 달라요.';
function plant(x,h,fruit=false) {
  return <g key={x}>
    {h>0 && <><path d={`M${x} 148v-${h}`} stroke="#487134" strokeWidth="4"/>
      <Glyph x={x} y={148-h} size={24}>{fruit?'🍎':'🌱'}</Glyph></>}
    <path d={`M${x-21} 144h42l-5 23h-32z`} fill="#ab6239"/>
  </g>;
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
  animals:{title:'동물의 한살이',prompt:'관찰경을 동물 위로 옮겨요. 84일 동안 함께 자란 세 동물의 변화 일지를 읽어 보세요.',
    note:estimate,trials:names,parts:{lens},fast:3*DAY,end:84*DAY,
    read(s){const i=focus(s.parts.lens,animals,120);
      if(i<0)return {readings:[r('관찰경','동물 위에 놓아요')]};
      const m=nursery(i,s.t);
      return {keys:s.t>=m.end?[i]:[],readings:[r(names[i],m.name),r('변화 일지',m.history.join(' / '))]};},
    draw(s){return <>{ground}{animals.map((x,i)=>{
      const m=nursery(i,s.t);
      return <g key={x}>{label(x,174,names[i])}{i===2 && [1,2].includes(m.stage)
        ? <g fill="#63724b"><ellipse cx={x} cy="120" rx="10" ry="7"/><path d="M304 118q28 14 34 -6q0 22 -34 10"/>
          {m.stage===2 && <path d="M309 120l8 9 -9 7" fill="none" stroke="#63724b" strokeWidth="3"/>}</g>
        :<Glyph x={x} y={120}>{[['🥚','🐣','🐥'],['🐕','🐶','🐕'],['🥚','','','🐸']][i][m.stage]}</Glyph>}</g>;
    })}</>;}
  },
  growth:{title:'빛과 생장',prompt:'두 화분에 같은 양의 물을 공급해요. 전구를 옮겨 어떤 화분이 더 많이 자라는지 일주일간 비교해요.',
    note:estimate+' 22 °C에서 물이 충분한 조건이에요.',parts:{lamp:part('전구','💡',120,40)},
    trials:['7일 비교'],fast:DAY,end:7*DAY,initial:{heights:[3,3]},
    advance(s,dt){growPair(s,dt,beds.map(x=>450/(1+(distance(s.parts.lamp,x,98)/70)**2)));},
    read(s){return {keys:s.t>=7*DAY?[0]:[],readings:s.heights.map((h,i)=>r(i?'오른쪽':'왼쪽',h,' cm',2))};},
    draw(s){return <>{ground}{beds.map((x,i)=>plant(x,s.heights[i]*9))}</>;}
  },
  'plant-cycles':{title:'온실 달력',prompt:'화분에 관찰경을 대고 콩과 나무를 비교해요. 두 번째 겨울 뒤 각각 다시 살펴요.',
    note:estimate,trials:['콩','나무'],parts:{lens},fast:20*DAY,end:730*DAY,
    read(s){const m=seasons(s.t),i=focus(s.parts.lens,beds,145);
      return {m,keys:s.t>=730*DAY?[i]:[],readings:[r('달력',m.calendar),r('기온',m.temperature,' °C'),r('낮',m.daylight,'시간'),
        ...(i<0?[]:[r(i?'나무':'콩',i?m.tree:m.bean,' cm'),r('열매',(i?m.treeFruit:m.beanFruit)?'있음':'없음')])]};},
    draw(s,{m}){return <>{ground}{plant(120,m.bean*.72)}{m.beanFruit && <Glyph x={137} y={111} size={17}>🫛</Glyph>}
      {plant(280,m.tree*.72,m.treeFruit)}{label(120,181,'콩')}{label(280,181,'나무')}</>;}
  }
};
export const firstGrade3MoreLabs = Object.fromEntries(Object.entries(cycles).map(([id,spec])=>
  ['g3-1-life-cycles/'+id, makeLab('g3-1-life-cycles',spec)]));
