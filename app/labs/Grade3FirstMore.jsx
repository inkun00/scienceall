import React, { useRef, useState } from 'react';
import { StoryLabShell, formatSimTime, useSimulationClock } from './StoryStage.jsx';
import { PhysicsBench } from './PhysicsBench.jsx';
import './grade3-first.css';
import { DAY, animalTraits, lensScan, landMotion, fluidMotion, stemWind, pondPlant,
  storedWater, fastener, butterfly, nursery, seedling, seasons } from '../physics/biology-motion.js';

// Each protocol describes a fresh trial under fixed conditions. Snapshots retain
// instrument settings and final readings so comparisons survive navigation.
export const reading = (label, value, unit = '', digits = 1) =>
  ({ label, value: (typeof value === 'number' ? value.toFixed(digits) : value) + unit });
export function Scene({ label, children }) {
  return <svg role="img" aria-label={label} viewBox="0 0 480 170" width="100%" style={{maxHeight:240,background:'#ecf5ee',borderRadius:12}}>
    {children}
  </svg>;
}
export function Glyph({ x, y, size = 40, children }) {
  return <text x={x} y={y} fontSize={size} textAnchor="middle" dominantBaseline="central">{children}</text>;
}
export function Scale({ x = 30, y = 145, width = 420 }) {
  return <g stroke="#41615c" fill="none"><path d={`M${x} ${y}h${width}`}/>
    {Array.from({length:21}, (_,i) => <path key={i} d={`M${x+i*width/20} ${y}v${i%5 ? 4 : 9}`}/>)}</g>;
}
const toolIcons = [
  [/돋보기|관찰경|현미경/, '🔍'], [/온도|기압/, '🌡️'], [/저울|굽힘 추/, '⚖️'],
  [/자석/, '🧲'], [/망치/, '🔨'], [/못/, '🔩'], [/측량|추적자|탐사 자/, '📏'],
  [/물뿌리개|수도꼭지/, '🚰'], [/가열기/, '♨️'], [/수건/, '▧'], [/비누/, '🧼'],
  [/빛|손전등|투과/, '🔦'], [/바람/, '🌬️'], [/발신기/, '📢'], [/소음계/, '🎙️'],
  [/표지|안내|기록/, '📋'], [/집게/, '✂'], [/용수철/, '🌀'], [/경사판/, '◢'],
  [/손잡이/, '🧤'], [/유속계/, '◴']
];
function BenchInstrument({ name }) {
  const symbol = toolIcons.find(([pattern])=>pattern.test(name))?.[1] ?? '◴';
  return <svg width="100%" height="100%" viewBox="0 0 104 58">
    <rect x="1" y="1" width="102" height="56" rx="9" stroke="#827762" fill="#fff5de"/>
    <Glyph x={52} y={20} size={23}>{symbol}</Glyph>
    <text x="52" y="46" textAnchor="middle" fontSize="10" fill="#344640">{name}</text>
  </svg>;
}
const toolNames = { magnifier:'돋보기', ruler:'자', balance:'저울', thermometer:'온도계', pressure:'압력계', notebook:'관찰 수첩' };

export function makeLab(unitId, spec) {
  function Experiment({ value = {}, change, toolIds = [] }) {
    const index = value.trial ?? 0;
    const trial = spec.trials[index];
    const control = spec.control;
    const setting = value.setting ?? control?.initial ?? 1;
    const total = spec.duration(index, setting);
    const answers = spec.answers?.(index);
    const speed = value.speed ?? 1;
    const [running, setRunning] = useState(false);
    const [frame, setFrame] = useState(null);
    const [revision, setRevision] = useState(0);
    const [aim, setAim] = useState(null);
    const clock = useRef(0), sinceSave = useRef(0);
    const elapsed = running && frame !== null ? frame : (value.elapsed ?? 0);
    const result = spec.sample(index, setting, elapsed);
    const records = value.records ?? {};
    const measured = !!value.measured;
    function save(patch) { change({ ...value, ...patch }); }
    function stop() { setRunning(false); setFrame(null); setAim(null); }
    function record(time) {
      const observed = spec.sample(index, setting, time);
      const next = { ...records, [index]: { setting, time, readings: observed.readings } };
      save({ records:next, measured:true, elapsed:time, note:'관찰 수첩에 기록했어요.',
        ready:spec.trials.every((_, i) => !!next[i]) });
    }
    useSimulationClock({ running, speed:total >= 3600 ? speed : 1, onTick(dt, real) {
      const time = Math.min(total, clock.current + dt);
      clock.current = time;
      sinceSave.current += real;
      setFrame(time);
      if (time >= total) {
        stop();
        if (answers) save({elapsed:time, measured:true, note:'측정값을 보고 알맞은 결과를 골라요.'});
        else record(time);
      } else if (sinceSave.current >= .25) {
        sinceSave.current = 0;
        save({elapsed:time});
      }
    } });
    function start(selected = index) {
      if (running) return;
      clock.current = measured || selected !== index ? 0 : elapsed;
      sinceSave.current = 0;
      setFrame(clock.current);
      save({trial:selected, elapsed:clock.current, measured:false, note:''});
      setRunning(true);
    }
    const tool = typeof spec.tool === 'function' ? spec.tool(index) : spec.tool;
    const enabled = toolIds.filter(id => toolNames[id]);
    const orderLocked = i => (spec.ordered || spec.requiresPrevious?.(i)) && i > 0 && !records[i-1];
    const zones = spec.targetGrid ? spec.trials.map((label,i) => {
      const columns = spec.trials.length > 5 ? 5 : 2;
      return {id:String(i),label,x:158+(i%columns)*(235/columns),y:66+Math.floor(i/columns)*72,
        w:220/columns,h:59};
    }) : [{id:String(index),label:trial,x:292,y:100,w:174,h:115}];
    const speeds = spec.speed && total >= 3600 ? [{value:1,label:'1× 실시간'}, {value:spec.speed,label:
      spec.speed === DAY ? '1초 = 1일' : spec.speed === 3600 ? '1초 = 1시간' : '1초 = 10일'}] : [];
    return <StoryLabShell unitId={unitId} location={spec.title} elapsedText={formatSimTime(elapsed)}
      speed={speed} speedOptions={speeds} onSpeedChange={s => save({speed:s})}
      readings={result.readings} status={value.note || spec.prompt}
      toolNote={enabled.length ? enabled.map(id => toolNames[id]).join(' · ') + ' 사용 중 · ' + result.readings.map(r => r.label+' '+r.value).join(' / ') : ''}
      checklist={spec.trials.map((label,i) => ({label, done:!!records[i]}))}
      actions={<>
        <button type="button" className="button primary small" disabled={running} onClick={() => start()}>{tool} {elapsed > 0 && !measured ? '이어서 사용' : '사용'}</button>
        {running && <button type="button" className="button light small" onClick={() => {stop(); save({elapsed:clock.current});}}>잠시 멈춤</button>}
        {measured && answers && answers.options.map((option,i) => <button type="button" className="button light small" key={option}
          onClick={() => i === answers.correct ? record(elapsed) : save({note:'측정값과 생김새를 다시 살펴보세요.'})}>{option}</button>)}
      </>}>
      <div className="story-controls-row">{spec.trials.map((name,i) => <button type="button" key={name}
        disabled={running || orderLocked(i)} aria-pressed={index === i} onClick={() => {
          stop(); setRevision(n => n+1); save({trial:i, elapsed:0, measured:false, note:''});
        }}>{name}</button>)}</div>
      {control && <label className="story-slider-row"><span>{control.label}</span><input type="range" min={control.min} max={control.max} step={control.step ?? 1}
        disabled={running} value={setting} onChange={e => save({setting:Number(e.target.value), elapsed:0, measured:false, note:'',
          ...(spec.sharedSetting ? {records:{}, ready:false} : {})})}/>
        <output>{setting}{control.unit}</output></label>}
      <Scene label={trial+' · '+result.readings.map(r=>r.label+' '+r.value).join(', ')}>
        {spec.draw(index, result, elapsed, setting, aim, records)}
        {toolIds.includes('ruler') && <Scale/>}
      </Scene>
      <PhysicsBench label={tool+' 실험대'} resetKey={revision} hint={tool+' 도구를 잡아 '+(spec.targetGrid?'관찰할 표본':trial)+' 칸에 놓으면 측정을 시작해요.'}
        items={[{id:'probe',label:tool,x:62,y:92,w:100,h:58,locked:running,content:<BenchInstrument name={tool}/>}]}
        zones={zones}
        onMove={(_,p) => { if (spec.aim) setAim(p.x/400); }} onCancel={()=>setAim(null)}
        onDrop={(_,zone) => { setRevision(n=>n+1); setAim(null); if(zone != null && !orderLocked(Number(zone))) start(Number(zone)); }}/>
      {Object.keys(records).length > 0 && <details><summary>조건별 관찰 기록</summary>
        <ul>{Object.entries(records).map(([i,r]) => <li key={i}><strong>{spec.trials[i]}</strong> · {formatSimTime(r.time)}
          {control && ' · '+control.label+' '+r.setting+control.unit} · {r.readings.map(a=>a.label+' '+a.value).join(' / ')}</li>)}</ul>
      </details>}
    </StoryLabShell>;
  }
  return { title:spec.title, prompt:spec.prompt, Component:Experiment };
}

const r = reading;
const fixed = seconds => () => seconds;
const microscope = ['잠자리','달팽이','개구리'];
const stages = ['알','애벌레','번데기','어른벌레'];
const water = <rect x="0" y="68" width="480" height="102" fill="#a6dfe7"/>;
const soil = <rect x="0" y="127" width="480" height="43" fill="#ac8663"/>;
function specimen(i) {
  if (i === 0) return <g stroke="#355d55" strokeWidth="2">
    {[-1,1].map(sign => <g key={sign} transform={`scale(1 ${sign})`}>
      <ellipse cx="-7" cy="10" rx="18" ry="5" fill="#b9e5ed" transform="rotate(-18)"/>
      <ellipse cx="6" cy="14" rx="16" ry="4" fill="#c4eff1" transform="rotate(18)"/>
      {[0,5,10].map(n=><path key={n} d={`M${n} 1l5 8 4 1`} fill="none"/>)}</g>)}
    <path d="M-30 0H14" strokeWidth="5"/><circle cx="15" r="5" fill="#689542"/></g>;
  if (i === 2) return <image href="/art/specimens/frog.webp" x="-28" y="-22" width="56" height="44"/>;
  return <g stroke="#5b5141" strokeWidth="1.6"><path d="M-26 12q3 -8 16 -8h15l9 -10 5 3 -5 15h-40z" fill="#b9ad73"/>
    <circle cx="-7" cy="-1" r="13" fill="#d8a365"/><path d="M-7 -1q-4 -2 -4 2t7 2q8 -6 -1 -11" fill="none"/>
    <path d="M15 -3l-2 -10m5 12 7 -11"/><circle cx="13" cy="-13" r="1.5"/><circle cx="25" cy="-12" r="1.5"/></g>;
}
const animals = {
  classify:{targetGrid:true,title:'동물 관찰실 분류대',prompt:'돋보기로 날개를 찾아 같은 기준으로 세 동물을 분류해요.',
    trials:microscope,tool:'돋보기',aim:true,control:{label:'렌즈 배율',min:2,max:5,initial:3,unit:'배'},duration:fixed(1),
    sample(i,s){const m=lensScan(i,s);return {...m,readings:[r('시야 지름',m.fieldMm,' mm'),r('날개',m.wings,'장',0)]};},
    draw(i,m,t,s,aim){const x=160+100*(aim ?? .5);return <><g transform="translate(72 84)">{specimen(i)}</g>
      <path d={`M${x+49} 119l42 35`} stroke="#885a32" strokeWidth="13"/><circle cx={x} cy="80" r="65" fill="#fff" stroke="#437d82" strokeWidth="5"/>
      <svg x={x-59} y="25" width="118" height="110" viewBox={`${-60/s+(aim==null?0:(aim-.5)*28)} ${-55/s} ${120/s} ${110/s}`} overflow="hidden">{specimen(i)}</svg></>;},
    answers:i=>({options:['날개가 있어요','날개가 없어요'],correct:i===0?0:1})},
  land:{title:'숲길과 땅속 단면',prompt:'운동 추적자로 굴을 파는 거리, 도약 높이, 체절의 움직임을 재요.',
    trials:['두더지','토끼','지렁이'],tool:'운동 추적자',duration:i=>i===1?1:4,
    sample(i,s,t){const m=landMotion(i,t);return {...m,readings:[r('이동',m.x*100,' cm'),i===0?r('굴착력',m.force,' N'):i===1?r('최고점',m.peak*100,' cm'):r('체절 간격',(m.segments[5]-m.segments[4])*1000,' mm')]};},
    draw(i,m){return <>{soil}{i===2?m.segments.map((x,n)=><ellipse key={n} cx={60+1500*(x+m.x)} cy="142" rx="7" ry="5" fill="#bb615c"/>):
      (i===1?<Glyph x={50+470*m.x} y={110-190*m.y}>🐇</Glyph>:<g transform={`translate(${52+1800*m.x} 141)`}>
      <path d={`M${-1800*m.x} 0H0`} stroke="#75563d" strokeWidth="18"/><ellipse rx="22" ry="12" fill="#655047"/>
      <circle cx="17" cy="-3" r="9" fill="#765c50"/><circle cx="20" cy="-6" r="1.4"/><ellipse cx="26" cy="-2" rx="4" ry="2" fill="#d99185"/>
      <path d="M9 7l10 5 6 -3" stroke="#d59a86" fill="none" strokeWidth="4"/></g>)}</>;}},
  'water-air':{targetGrid:true,title:'수면 위·아래 유체 운동 수조',prompt:'같은 시간 동안 지느러미, 물갈퀴, 날갯짓으로 생기는 힘을 비교해요.',
    trials:['물고기','오리','나비'],tool:'유속계',duration:fixed(2),
    sample(i,s,t){const m=fluidMotion(i,t);return {...m,readings:[r('추진력',m.thrust,' N',4),r('속력',m.velocity,' m/s'),...(i===2?[r('날개 양력',m.lift,' N',4)]:[])]};},
    draw(i,m){const x=35+115*m.x;return <>{water}{i<2?<image href={'/art/specimens/'+['fish','duck'][i]+'.webp'} x={x-24} y={i===0?89:34} width="58" height="49"/>:<Glyph x={x} y={45-65*m.rise}>🦋</Glyph>}</>;}},
  invention:{title:'생체모방 공작실 수조',prompt:'같은 물 젓기 속도로 맨손과 직접 폭을 정한 장갑을 시험해요.',
    trials:['맨손','물갈퀴 장갑'],tool:'수영 시험 손잡이',control:{label:'장갑 면적',min:150,max:350,initial:250,unit:' cm²'},duration:fixed(5),
    sample(i,s,t){const area=i?s:100,m=fluidMotion(3,t,1,area/10000);return {...m,area,readings:[r('면적',area,' cm²',0),r('추진력',m.thrust,' N'),r('속력',m.velocity,' m/s',3),r('전진',m.x,' m')]};},
    draw(i,m){return <>{water}<Glyph x={55+160*m.x} y={96} size={30+m.area/12}>{i?'🧤':'✋'}</Glyph></>;}}
};

function plant(x, height, color, fruit = false, bend = 0) {
  const tip = x + bend, y = 130-height;
  return <g><path d={`M${x} 130Q${x} ${130-height*.6} ${tip} ${y}`} fill="none" stroke={color} strokeWidth="5"/>
    {height>0 && <><ellipse cx={tip-9} cy={y+4} rx="13" ry="5" fill={color} transform={`rotate(25 ${tip-9} ${y+4})`}/>
    <ellipse cx={tip+8} cy={y} rx="12" ry="5" fill={color}/>{fruit && <Glyph x={tip} y={y+12} size={20}>🫘</Glyph>}</>}</g>;
}
const plants = {
  field:{sharedSetting:true,title:'물길 정원 숲가 길',prompt:'바람발생기의 풍속을 맞추고 두 줄기의 끝이 움직인 거리를 재요.',
    trials:['소나무 목질 줄기','민들레 초본 줄기'],tool:'바람발생기',control:{label:'풍속',min:1,max:6,initial:4,unit:' m/s'},duration:fixed(1.5),
    sample(i,s,t){const m=stemWind(i,s,t);return {...m,readings:[r('바람 하중',m.force,' N',3),r('끝 변위',m.bend*1000,' mm',2)]};},
    draw(i,m){return <>{soil}<Glyph x={60} y={72}>🌬️</Glyph>{plant(265,95,i?'#48954a':'#815b38',false,m.bend*2200)}<Scale/></>;}},
  pond:{targetGrid:true,title:'정원의 세 층 연못',prompt:'수조에 표본을 놓아 뿌리와 공기주머니가 식물 위치에 미치는 영향을 관찰해요.',
    trials:['부들','수련','부레옥잠','나사말'],tool:'수조 집게',duration:fixed(8),
    sample(i,s,t){const m=pondPlant(i,t);return {...m,readings:[r('부력',m.buoyancy,' N',3),r('무게',m.weight,' N',3),r('표본 아랫면 높이',100*m.z,' cm')]};},
    draw(i,m){const y=147-m.z*150;return <><rect y="42" width="480" height="110" fill="#9ddde6"/><rect y="151" width="480" height="19" fill="#a17e61"/>
      {(i===0||i===1||i===3)&&<path d={`M235 151Q228 105 240 ${y}`} stroke="#558856" fill="none" strokeWidth="3"/>}
      {i===0?<path d={`M240 ${y}L243 31`} stroke="#6d8539" strokeWidth="7"/>:
      <Glyph x={240} y={y-5}>{['','🪷','🌿','🌱'][i]}</Glyph>}{i===2 && <ellipse cx="240" cy={y-1} rx="12" ry="5" fill="#c9da81"/>}</>;},
    answers:i=>({options:['얕은 물에 뿌리내려 물 밖으로 자람','잎이 수면에 뜸','몸 전체가 떠다님','물속에 잠겨 자람'],correct:i})},
  desert:{title:'모래 정원 사막 온실',prompt:'처음 물 100 g, 같은 온도와 습도에서 두 식물이 잃는 물의 양을 비교해요.',
    trials:['가시와 두꺼운 줄기','넓은 잎 식물'],tool:'수분 저울',duration:fixed(7*DAY),speed:DAY,
    sample(i,s,t){const m=storedWater(i,t);return {...m,readings:[r('남은 물',m.water,' g'),r('증산 속도',m.rate,' g/h',3),r('수증기압 부족분',m.vpd,' kPa')]};},
    draw(i,m){return <>{soil}<Glyph x={150} y={85} size={76}>{i?'🌿':'🌵'}</Glyph><rect x="270" y="28" width="54" height="100" fill="#dae4dd"/>
      <rect x="270" y={128-m.water} width="54" height={m.water} fill="#399eaf"/><text x="335" y="74">줄기·잎의 물</text></>;}},
  design:{title:'정원 주머니 잠금장치 시험대',prompt:'갈고리를 붙인 뒤 용수철로 당겨 적은 갈고리와 많은 갈고리의 분리력을 재요.',
    trials:['갈고리 5개','갈고리 15개'],tool:'인장 용수철',duration:fixed(1.4),
    sample(i,s,t){const m=fastener(i?15:5,3,t);return {...m,readings:[r('분리력',m.limit,' N'),r('상태',m.detached?'분리':'결합')]};},
    draw(i,m){const x=205+2000*m.extension+(m.detached?55:0);return <><rect x="85" y="87" width="145" height="23" fill="#956d47"/>
      {Array.from({length:i?15:5},(_,n)=><path key={n} d={`M${104+n*7} 87v-9q4 -7 5 0`} stroke="#673b29" fill="none"/>)}
      <rect x={x-95} y={m.detached?49:69} width="112" height="15" fill="#647d81"/><path d={`M${x+17} 75l8 -8 8 16 8 -16 8 16 8 -8h40`} stroke="#4e6173" fill="none"/></>;}}
};
const cycles = {
  butterfly:{title:'나비 사육장',prompt:'사육 온도를 정하고 배추흰나비의 네 단계가 시작된 날짜를 기록해요.',
    trials:['배추흰나비 한살이'],tool:'사육장 온도계',speed:DAY,control:{label:'사육 온도',min:15,max:25,initial:20,unit:' °C'},
    duration:(i,s)=>280/(s-10)*DAY,
    sample(i,s,t){const m=butterfly(t,s);return {...m,readings:[r('단계',stages[m.index]),r('적산온도',m.dd,' °C·일'),
      r('관찰 일지',m.dates.map((d,n)=>stages[n]+' '+d.toFixed(1)+'일').join(' / '))]};},
    draw(i,m){return <>{plant(240,55,'#589358')}{m.index===2?<g><path d="M240 35q16 14 5 40l-8 8 -7 -23z" fill="#a4ba71" stroke="#60764f"/>
      <path d="M238 38l7 35" stroke="#748753"/></g>:<Glyph x={240} y={58} size={m.index===0?20:65}>{['🥚','🐛','','🦋'][m.index]}</Glyph>}</>;}},
  animals:{title:'사계절 관찰소 보육실',prompt:'태어나기 전부터 자라는 과정을 따라가며 알과 새끼의 차이를 찾아요.',
    trials:['병아리','강아지','개구리'],tool:'보육실 관찰경',speed:DAY,duration:i=>nursery(i,0).end,
    sample(i,s,t){const m=nursery(i,t);return {...m,readings:[r('관찰 단계',m.name),r('단계 시작',m.day,'일',0),r('변화 일지',m.history.join(' → '))]};},
    draw(i,m){return <>{i===2 && (m.stage===1||m.stage===2)?<g fill="#626940"><ellipse cx="225" cy="78" rx="20" ry="13"/>
      <path d="M237 72q29 -12 47 0 -20 -2 -47 15z"/>{m.stage===2&&<path d="M222 85l-12 14 14 -6m8 -9 10 9 -3 -10" fill="none" stroke="#626940" strokeWidth="5"/>}
      <circle cx="216" cy="76" r="2" fill="#172e28"/></g>:<Glyph x={240} y={80} size={78}>{[['🥚','🐣','🐥'],['🐕','🐶','🐕'],['🥚','','','🐸']][i][m.stage]}</Glyph>}
      <text x="240" y="150" textAnchor="middle">{m.name}</text></>;},
    answers:i=>({options:['알에서 깨어나요','어미 몸 밖으로 새끼가 태어나요'],correct:i===1?1:0})},
  growth:{title:'빛·물 생장실',prompt:'두 화분에 같은 양의 물을 주고 22 °C에서 빛만 다르게 하여 일주일을 관찰해요.',
    trials:['햇빛 화분과 차광 화분'],tool:'두 갈래 물뿌리개',speed:DAY,duration:fixed(7*DAY),
    sample(i,s,t){const light=seedling(t,450),dark=seedling(t,0);return {light,dark,readings:[r('햇빛 화분',light,' cm'),r('차광 화분',dark,' cm'),r('두 화분 온도',22,' °C',0)]};},
    draw(i,m){return <>{soil}<rect x="250" width="230" height="127" fill="#c0cacf"/><Glyph x={72} y={25} size={28}>☀️</Glyph>
      {plant(140,m.light*9,'#448848')}{plant(335,m.dark*9,'#949854')}{[140,335].map(x=><path key={x} d={`M${x-20} 122h40l-5 28h-30z`} fill="#bc7959"/>)}</>;}},
  'plant-cycles':{title:'온실 달력',prompt:'다시 씨를 뿌리지 않고 두 해를 보내며 콩의 결실과 나무의 겨울나기를 살펴요.',
    trials:['콩과 나무의 두 해'],tool:'온실 기록계',speed:10*DAY,duration:fixed(730*DAY),
    sample(i,s,t){const m=seasons(t);return {...m,readings:[r('온실 달력',m.calendar),r('기온',m.temperature,' °C'),r('낮 길이',m.daylight,'시간'),r('콩',m.bean,' cm'),r('나무',m.tree,' cm'),
      r('열매',[m.beanFruit?'콩':'',m.treeFruit?'나무':''].filter(Boolean).join(' · ')||'없음')]};},
    draw(i,m){return <>{soil}{plant(145,m.bean,'#668e3d',m.beanFruit)}{plant(330,m.tree*.88,'#597945',m.treeFruit)}</>;}}
};
export const firstGrade3MoreLabs = {
  'g3-1-animals/classify': makeLab('g3-1-animals', animals.classify),
  'g3-1-animals/land': makeLab('g3-1-animals', animals.land),
  'g3-1-animals/water-air': makeLab('g3-1-animals', animals['water-air']),
  'g3-1-animals/invention': makeLab('g3-1-animals', animals.invention),
  'g3-1-plants/field': makeLab('g3-1-plants', plants.field),
  'g3-1-plants/pond': makeLab('g3-1-plants', plants.pond),
  'g3-1-plants/desert': makeLab('g3-1-plants', plants.desert),
  'g3-1-plants/design': makeLab('g3-1-plants', plants.design),
  'g3-1-life-cycles/butterfly': makeLab('g3-1-life-cycles', cycles.butterfly),
  'g3-1-life-cycles/animals': makeLab('g3-1-life-cycles', cycles.animals),
  'g3-1-life-cycles/growth': makeLab('g3-1-life-cycles', cycles.growth),
  'g3-1-life-cycles/plant-cycles': makeLab('g3-1-life-cycles', cycles['plant-cycles']),
};
