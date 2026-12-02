import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { grade4 } from '../content/grade4.js';
import { StoryLabShell, useSimulationClock, formatSimTime } from './StoryStage.jsx';
import { PhysicsBench } from './PhysicsBench.jsx';
import { clamp, latchStep, waterStep, vaporStep, condensationStep, collectorStep, volcanoStep, rockStep, seismicWave, ashFlight } from '../physics/magnet-water-geology.js';
import { fungiStep, microbeStep } from '../physics/microbes-astronomy-climate.js';

export const fmt = (n, digits = 1) => Number(n).toFixed(digits);
export const reading = (label, value) => ({ label, value });
export const range = (key, label, min, max, initial, unit = '', step = 1) => ({ key, label, min, max, initial, unit, step });
const tools = { magnifier: '돋보기', ruler: '자', balance: '저울', thermometer: '온도계', pressure: '압력계', notebook: '관찰 수첩' };
export function registerLab(key, spec) {
  const [unitId, questId] = key.split('/');
  const unit = grade4.find(u => u.id === unitId);
  const quest = unit.quests.find(q => q.id === questId);
  function Component({ value = {}, change, toolIds = [] }) {
    return <Experiment unitId={unitId} spec={spec} value={value} change={change} toolIds={toolIds} />;
  }
  return { title: quest.title, prompt: quest.mission, Component };
}

function Experiment({ unitId, spec, value: stored, change, toolIds }) {
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState({});
  const value = { ...stored, ...draft };
  const latest = useRef(value);
  const pendingSeconds = useRef(0);
  const writer = useRef(change);
  writer.current = change;
  latest.current = value;
  useEffect(() => () => {
    if (pendingSeconds.current > 0) writer.current(latest.current);
  }, []);
  const mode = value.mode ?? 0;
  const settings = { ...Object.fromEntries(spec.controls.map(p => [p.key, p.initial])), ...value.settings, mode };
  const initial = () => spec.step({}, settings, 0, 0);
  const state = value.sample ?? initial(), time = value.time ?? 0;
  const records = value.records ?? {}, speed = value.speed ?? 1;
  function save(patch, persist = true) {
    if (patch.settings || patch.mode !== undefined) {
      const controls = { ...settings, ...patch.settings, mode: patch.mode ?? mode };
      const elapsed = patch.time ?? latest.current.time ?? 0;
      const sample = patch.sample === null ? {} : latest.current.sample ?? {};
      patch = { ...patch, sample: spec.step(sample, controls, 0, elapsed) };
    }
    latest.current = { ...latest.current, ...patch };
    setDraft(previous => ({ ...previous, ...patch }));
    if (persist) {
      pendingSeconds.current = 0;
      change(latest.current);
    }
  }
  useSimulationClock({ running, speed, onTick(dt, realSeconds) {
    const old = latest.current;
    const t = old.time ?? 0;
    const next = spec.limit ? Math.min(spec.limit, t + dt) : t + dt;
    const sample = spec.step(old.sample ?? initial(), settings, next - t, next);
    pendingSeconds.current += realSeconds;
    save({ time: next, sample }, pendingSeconds.current >= 1 || next === spec.limit);
    if (spec.limit && next >= spec.limit) setRunning(false);
  } });
  function reset(patch = {}) {
    setRunning(false);
    save({ sample: null, time: 0, ...patch });
  }
  function select(index) {
    if (spec.resetMode && mode !== index) reset({ mode: index });
    else save({ mode: index });
  }
  const readings = spec.read(state, settings, time);
  const evidence = spec.check(state, settings, time, value);
  function record() {
    const next = { ...records, [mode]: { time, settings: { ...settings }, readings } };
    save({ records: next, ready: spec.stations.every((_, i) => !!next[i]) });
  }
  const total = spec.stations.length;
  const zones = spec.stations.map((label, i) => ({ id: String(i), label, x: 20 + (i + .5) * 360 / total, y: 65, w: 350 / total, h: 62 }));
  const names = spec.instrument.split(' · ');
  const instrument = names.map((label, i) => {
    const icon = /온도/.test(label) ? 'thermometer' : /저울/.test(label) ? 'scale'
      : /현미경/.test(label) ? 'lab' : /루페|망원경/.test(label) ? 'search' : /수질|물|수집/.test(label) ? 'droplet' : 'gauge';
    return { id: label, label, x: 200 + (i - (names.length - 1) / 2) * 126, y: 154, w: 106, h: 42,
      content: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#eef3ef', border: '1px solid #627a78', borderRadius: 8, padding: '4px 7px' }}>
        <Icon name={icon} size={18}/>{label}</span> };
  });
  const bench = spec.bench?.(settings, value, save) ?? { items: instrument, zones,
    onDrop: (_, zone) => { if (zone != null) select(Number(zone)); } };
  const extras = toolIds.filter(id => tools[id]);
  const formatSpeedLabel = (n) => {
    if (n === 60) return '1초 = 1분';
    if (n === 3600) return '1초 = 1시간';
    if (n === 86400) return '1초 = 1일';
    if (n === 604800) return '1초 = 1주';
    if (n === 2592000) return '1초 = 30일';
    if (n === 31557600) return '1초 = 1년';
    if (n === 157788000) return '1초 = 5년';
    return `${n.toLocaleString('ko-KR')}× 관찰`;
  };
  return <StoryLabShell unitId={unitId} location={spec.place} elapsedText={formatSimTime(time)}
    speed={speed} onSpeedChange={n => save({ speed: n })}
    speedOptions={spec.speeds?.length ? [{ value: 1, label: '1× 실시간' }, ...spec.speeds.map(n => ({ value: n, label: formatSpeedLabel(n) }))] : []}
    readings={readings} toolNote={extras.length ? extras.map(id => tools[id]).join(' · ') + ' | ' + readings.map(r => r.label + ' ' + r.value).join(' / ') : null}
    checklist={spec.stations.map((label, i) => ({ label, done: !!records[i], detail: records[i] ? formatSimTime(records[i].time) : '' }))}
    status={spec.hint}
    actions={<><button type="button" className="button primary small" onClick={() => { if (running) save({}); setRunning(!running); }}>{running ? '일시 정지' : '실험 진행'}</button>
      <button type="button" className="button light small" onClick={() => reset()}>조건 유지하고 다시 시험</button>
      <button type="button" className="button primary small" disabled={!evidence || time <= 0} onClick={record}>{spec.stations[mode]} 기록</button></>}>
    <svg viewBox="0 0 400 165" role="img" aria-label={spec.place + ' · ' + spec.stations[mode]} style={{ display: 'block', width: '100%', background: spec.dark ? '#111f39' : '#edf4ef', borderRadius: 12 }}>
      {spec.draw(state, settings, time, value)}
    </svg>
    <PhysicsBench label={spec.place} hint={spec.benchHint ?? (spec.instrument + ' 도구를 관찰 위치로 옮기세요. 아래 버튼으로도 선택할 수 있어요.')} {...bench} />
    <div className="story-controls-row">{spec.stations.map((name, i) => <button key={name} type="button" aria-pressed={mode === i} onClick={() => select(i)}>{name}</button>)}</div>
    {spec.controls.map(p => <label key={p.key} className="story-slider-row"><span>{p.label}</span>
      <input type="range" min={p.min} max={p.max} step={p.step} value={settings[p.key]} onChange={e => {
        const update = { settings: { ...latest.current.settings, [p.key]: Number(e.target.value) } };
        if (spec.resetKeys?.includes(p.key)) reset(update);
        else save(update);
      }} /><strong>{settings[p.key]} {p.unit}</strong></label>)}
    {spec.extra?.(value, save, settings)}
    {Object.keys(records).length > 0 && <details><summary>기록한 측정값</summary>
      {Object.entries(records).map(([i, entry]) => <p key={i}><strong>{spec.stations[i]} · {formatSimTime(entry.time)}</strong><br/>
        {entry.readings.map(item => item.label + ' ' + item.value).join(' / ')}</p>)}</details>}
  </StoryLabShell>;
}

export function Caption({ x, y, children, color = '#203c47' }) {
  return <text x={x} y={y} fill={color} fontSize="12" textAnchor="middle">{children}</text>;
}
export function Vessel({ x, level, color = '#4ab4d4', label, children }) {
  const height = 84 * clamp(level, 0, 1);
  return <g transform={'translate(' + x + ',0)'}>
    <rect x="-37" y={122 - height} width="74" height={height} fill={color} />
    <path d="M-39 30 V124 H39 V30" fill="none" stroke="#356073" strokeWidth="4" />
    {children}<Caption x={0} y={149}>{label}</Caption></g>;
}
const dots = (n, render) => Array.from({ length: n }, (_, i) => render(i));
const r = reading, f = fmt;
const power = range('power', '가열판 출력', 0, 2000, 1000, 'W');
const humidity = range('humidity', '상대 습도', 10, 100, 65, '%');
const temp = range('temp', '온도', 10, 35, 24, '°C');
const modeTest = (mode, ...results) => results[mode];
const first = {};
function add(unit, id, spec) {
  const key = 'g4-1-' + unit + '/' + id;
  first[key] = registerLab(key, spec);
}

add('magnets', 'magnetic-latch', {
  place: '문틀 조립대', instrument: '풍속기 · 용수철 당김계', stations: ['바람 버팀', '손으로 열기'], resetMode: true,
  controls: [range('gap', '자석과 철판 간격', 0, 12, 1, 'mm'), range('offset', '부착 높이 차', 0, 20, 0, 'mm'),
    range('wind', '풍속', 1, 15, 6, 'm/s'), range('pull', '당김계', 1, 40, 25, 'N')],
  benchHint: '자석과 철판을 좌우로 옮겨 간격을 조절하고 위아래로 움직여 높이를 맞추세요.',
  bench: (c, v, save) => {
    const positions = v.positions ?? { magnet: { x: 150, y: 95 }, plate: { x: 190, y: 95 } };
    return { items: Object.entries(positions).map(([id, p]) => ({ id, ...p, w: 36, h: 45, label: id === 'magnet' ? '자석' : '철판' })),
      onDrop: (id, zone, { x, y }) => {
        const next = { ...positions, [id]: { x, y } };
        save({ positions: next, settings: { ...v.settings, gap: clamp(Math.round((Math.abs(next.plate.x-next.magnet.x)-36)/4),0,12),
          offset: clamp(Math.round(Math.abs(next.plate.y-next.magnet.y)/4),0,20) } });
      } };
  },
  step: latchStep, read: s => [r('자석 인력', f(s.magnetic, 2) + ' N'), r('시험 힘', f(s.load) + ' N'), r('열린 거리', f(s.opening * 100) + ' cm')],
  check: (s, c, t) => t > 1 && (c.mode ? s.opening > .08 : s.opening === 0),
  hint: '철판을 자석 높이에 맞춘 뒤 바람을 견디는지, 손으로는 열 수 있는지 차례로 시험하세요.',
  draw: (s, c) => <><rect x="90" y="22" width="18" height="112" fill="#875f46"/><rect x="108" y="72" width="19" height="19" fill="#df5951"/>
    <g transform={'translate(' + (c.gap + s.opening * 650) + ',' + c.offset + ')'}><rect x="129" y="31" width="63" height="98" fill="#bd8e61"/><rect x="127" y="71" width="8" height="19" fill="#617788"/></g>
    <Caption x={230} y={151}>{c.mode ? '용수철 당김계 →' : '바람 →'}</Caption></>,
});
add('water-states', 'water-forms', {
  place: '밀폐 피스톤 물 표본실', instrument: '전자저울', stations: ['얼음', '액체 물', '수증기'], speeds: [30, 120],
  controls: [range('power', '냉각판 / 가열판', -2000, 2000, 1000, 'W', 50)], step: waterStep,
  read: s => [r('온도', f(s.temperature) + ' °C'), r('얼음 / 물 / 수증기', [s.ice,s.water,s.steam].map(n=>f(n)).join(' / ') + ' g'), r('밀폐 표본 질량', f(s.ice+s.water+s.steam) + ' g')],
  check: (s,c) => [s.ice,s.water,s.steam][c.mode] > 99,
  hint: '움직이는 피스톤이 1기압을 유지해요. 가열하거나 냉각하며 세 상태와 저울값을 기록하세요.',
  draw: s => <><Vessel x={85} level={s.ice/100} color="#a6d9ee" label="얼음"/><Vessel x={200} level={s.water/100} label="물"/>
    <Vessel x={315} level={0} label="수증기">{dots(Math.ceil(s.steam/3),i=><circle key={i} cx={-32+(i*19)%64} cy={38+(i*23)%78} r="2" fill="#79959b"/>)}</Vessel></>,
});
add('water-states','vapor-route',{
  place:'증발·끓음 실험대', instrument:'가열판 · 전자저울', stations:['천 표면','비커 내부'], speeds:[30,600], controls:[temp,humidity,power],step:vaporStep,
  read:s=>[r('천에 남은 물',f(s.wet,3)+' g'),r('비커',f(s.temperature)+' °C'),r('액체 + 포집 수증기',f(s.beaker+s.wet)+' + '+f(s.vapor)+' g')],
  check:(s,c)=>c.mode ? s.bubbling : s.wet<19.99, hint:'천의 물이 줄어드는 동안 비커를 가열해요. 기포가 액체 안에서 생기는 때를 찾으세요.',
  draw:(s,c,t)=><><path d="M36 59 Q76 108 126 59 L124 85 Q75 130 38 85Z" fill={'hsl(196 48% '+(70-s.wet)+'%)'}/>
    <Caption x={81} y={148}>젖은 천</Caption><Vessel x={267} level={s.beaker/100} label="가열 비커">{s.bubbling && dots(12,i=><circle key={i} cx={-29+i*17%59} cy={117-(t*34+i*9)%70} r="3" fill="#d9faff"/>)}</Vessel></>,
});
add('water-states','condensation-trail',{
  place:'차가운 금속판 응결실',instrument:'표면 온도계 · 습도계',stations:['마른 판','판 바깥 물방울'],controls:[range('plate','판 온도',0,30,24,'°C'),humidity],step:condensationStep,
  read:s=>[r('공기의 이슬점',f(s.dew)+' °C'),r('바깥 응결수',f(s.outside,3)+' g'),r('내부 물',f(s.inside)+' g')],
  check:(s,c)=>c.mode ? c.plate<s.dew && s.outside>.01 : c.plate>=s.dew && s.outside<.001,
  hint:'마른 판을 먼저 재고 표면을 이슬점 아래로 식혀요. 밀폐 용기 안팎의 물을 따로 재세요.',
  draw:s=><><Vessel x={185} level={.8} label="밀폐 용기"/><rect x="142" y="27" width="88" height="8" fill="#647d89"/>
    {dots(Math.min(30,Math.ceil(s.outside*120)),i=><ellipse key={i} cx={232+i%3*3} cy={36+(i*23)%84} rx="3" ry="4" fill="#399aca"/>)}</>,
});
add('water-states','collector-design',{
  place:'물방울 수집기 조립대',instrument:'경사 뚜껑 · 수집 컵',stations:['증발·응결','미끄러져 모인 물'],
  controls:[range('base','바닥 온도',25,80,60,'°C'),range('lid','뚜껑 온도',0,60,15,'°C'),range('tilt','경사각',0,45,0,'°')],step:collectorStep,
  read:s=>[r('바닥 물',f(s.pool,3)+' g'),r('뚜껑 물',f(s.film+s.drop,3)+' g'),r('경사 방향 가속도',f(s.acceleration,2)+' m/s²'),r('컵',f(s.cup,3)+' g')],
  check:(s,c)=>c.mode?s.cup>=.025:s.film+s.drop>.01,hint:'평평한 찬 뚜껑에 맺힌 물을 보고 뚜껑을 기울여 컵으로 보내세요.',
  draw:(s,c)=>{const angle=c.tilt*Math.PI/180, end=30+105*Math.sin(angle), edge=166+105*Math.cos(angle);const u=Math.min(1,s.path/.12);
    return <><Vessel x={92} level={s.pool/25} label="따뜻한 바닥"/>
      <path d="M230 129 V150 H296 V129" fill="none" stroke="#356073" strokeWidth="3"/>
      <rect x="232" y={148-Math.min(17,s.cup*12)} width="62" height={Math.min(17,s.cup*12)} fill="#4ab4d4"/>
      <path d={'M166 30 L'+edge+' '+end} stroke="#507687" strokeWidth="7"/><circle cx={166+(edge-166)*u} cy={34+(end-30)*u+Math.max(0,s.path-.12)/.1*(145-end)} r={s.drop?4:Math.min(4,s.film*90)} fill="#268fbf"/></>;},
});
add('land-change','volcano-model',{
  place:'화산 모형실',instrument:'압력펌프 · 풍속기',stations:['마그마실','용암과 기체','내려앉은 화산재'],
  controls:[range('pump','압력 증가율',1,60,20,'kPa/s'),range('viscosity','용암 점도',60,1000,180,'Pa·s'),range('wind','풍속',0,8,3,'m/s')],
  step:volcanoStep,read:s=>[r('초과 압력',f(s.pressure)+' kPa'),r('용암 이동',f(s.lava,2)+' m'),r('재의 풍하 거리',f(s.ash.x)+' m'),r('기체 상승',f(s.gas)+' m')],
  check:(s,c)=>modeTest(c.mode,s.pressure>10&&!s.vent,s.lava>.05&&s.gas>0,s.vent&&s.ash.landed),
  hint:'펌프로 압력을 높인 뒤 분화구가 열리는 순간과 용암·재·기체의 이동을 각각 관찰하세요.',
  draw:s=><><path d="M40 140 L168 77 L189 78 L308 140Z" fill="#87644d"/>
    <path d="M179 114 V77" stroke={s.vent?'#e8753f':'#715541'} strokeWidth="8"/>
    <ellipse cx="178" cy="121" rx={18+s.pressure/8} ry="12" fill="#e7673d"/>
    {s.vent&&<><path d={'M179 78 l'+Math.min(115,s.lava*22)+' '+Math.min(60,s.lava*11.5)} stroke="#ea692e" strokeWidth="6"/>
    <circle cx={183+s.ash.x*15} cy={77-s.ash.y*17} r="4" fill="#4d4942"/><circle cx="171" cy={77-Math.min(74,s.gas*10)} r="7" fill="#a4b7b9"/></>}</>,
});
add('land-change','rock-samples',{
  place:'암석 보관함', instrument:'루페 · 반사광 측정기', stations:['현무암','화강암'], resetMode:true,speeds:[3600,31557600000],
  controls:[range('light','조명 세기',10,100,80,'%'),range('zoom','루페 배율',1,10,4,'×')],
  step:(s,c,dt)=>rockStep(s,{cooling:c.mode ? 4e-9 : .4},dt),
  read:(s,c)=>[r('온도',f(s.temperature)+' °C'),r('결정 지름',f(s.grain,2)+' mm'),r('반사광 / 입사광',f(c.light*(c.mode ? .63 : .16))+' / '+c.light)],
  check:(s,c)=>s.temperature<580&&c.light>=30&&c.zoom>=3,
  hint:'두 암석의 조성이 달라 밝기가 달라요. 빠르게 식는 얇은 용암층과 땅속에서 수천 년에 걸쳐 식는 마그마를 같은 배율과 조명으로 비교하세요.',
  draw:(s,c)=><><ellipse cx="200" cy="80" rx="98" ry="56" fill={c.mode?'#b4a79c':'#43464b'}/>
    {dots(80,i=>{const a=i*2.4,d=Math.sqrt(i/80);return <circle key={i} cx={200+90*d*Math.cos(a)} cy={80+48*d*Math.sin(a)} r={clamp(s.grain*c.zoom,.6,7)} fill={i%3?'#dcd5c2':'#424650'} opacity={c.light/100}/>;})}
    <Caption x={200} y={154}>루페 시야 · 알갱이 지름 {f(s.grain,2)} mm</Caption></>,
});
add('land-change','ground-alert',{
  place:'지진 진동대와 마을 모형',instrument:'지진계 · 지열 온도계',stations:['P파와 S파','화산재','온천','책상 아래 대피'],
  controls:[range('distance','진원 거리',6,60,18,'km'),range('depth','지하 순환 깊이',0,2,1,'km',.1),range('shelter','머리 보호 (0 해제 · 1 보호)',0,1,0)],
  resetKeys:['distance'],step:(s,c,dt,t)=>({...seismicWave(t,c.distance),ash:ashFlight(t,2),spring:14+26*c.depth}),
  read:s=>[r('P / S 도착',f(s.p)+' / '+f(s.s)+' s'),r('진동',f(s.displacement,3)),r('지열수',f(s.spring)+' °C')],
  check:(s,c,t)=>modeTest(c.mode,t>=s.s,s.ash.landed,s.spring>34,!!c.shelter&&t>=s.p&&t<s.s+5),
  hint:'지진계를 놓고 두 파의 도착 시각을 읽어요. 다시 시험해 흔들리는 동안 책상 아래에서 머리를 보호하세요.',
  draw:(s,c,t)=><><polyline fill="none" stroke="#317482" strokeWidth="2" points={dots(161,i=>[12+i*1.55,70-21*seismicWave(t-(160-i)/22,c.distance).displacement].join(',')).join(' ')}/>
    <path d="M274 93 H374 M282 94 V133 M366 94 V133" stroke="#925f40" strokeWidth="6" fill="none"/>
    <circle cx={c.shelter?319:266} cy={c.shelter?110:80} r="9" fill="#ca885b"/><circle cx={280+14*s.ash.x} cy={55-11*s.ash.y} r="3" fill="#555"/>
    <Caption x={134} y={145}>지진계 · 최근 7초</Caption></>,
});
add('small-living-things','fungi-cabinet',{
  place:'균류 배양·현미경실',instrument:'광학현미경',stations:['곰팡이 균사','버섯 자실체'],speeds:[3600,86400],
  controls:[temp,humidity,range('zoom','대물·접안 총배율',40,400,40,'×',10),range('focus','초점 나사',0,100,35)],step:fungiStep,
  read:(s,c)=>[r('균사 면적률',f(s.coverage*100)+' %'),r('버섯 높이',f(s.height)+' mm'),r('초점 선명도',f(s.sharpness*100)+' %')],
  check:(s,c)=>s.sharpness>.8&&(c.mode?s.height>5:s.coverage>.04),hint:'배양기의 온도와 습도를 조절하고, 확대 후 초점 나사를 돌려 균사와 버섯을 관찰하세요.',
  draw:(s,c)=><g style={{filter:'blur('+((1-s.sharpness)*3)+'px)'}}><circle cx="200" cy="80" r="72" fill="#283d44"/>
    {c.mode?<g transform={'translate(200,138) scale('+Math.min(2,.4+s.height*c.zoom/5000)+')'}><path d="M-5 0 L-4 -33 H4 L6 0" fill="#e5d7ab"/><path d="M-25 -30 Q0 -70 25 -30Z" fill="#c78a60"/></g>:
    dots(25,i=>{const len=clamp(s.coverage*c.zoom*5,6,60);return <path key={i} transform={'translate(200 80) rotate('+i*137+')'} d={'M0 0 q10 -5 '+len+' 0 m-'+len/3+' 0 l8 9'} fill="none" stroke="#d9e6bf"/>;})}</g>,
});
const microControls=[temp,range('wash','손 씻기 (0 중지 · 1 씻기)',0,1,0)];
const samples={
  milk:{name:'우유 pH',measure:s=>r('우유 pH',f(s.ph,2)),ok:s=>s.ph<4.65,level:s=>(6.7-s.ph)/2.2,color:'#f4e8b9'},
  soil:{name:'흙 유기물',measure:s=>r('남은 유기물',f(s.organic)+' g'),ok:s=>s.organic<45,level:s=>s.organic/50,color:'#89694e'},
  wash:{name:'위생 차단',measure:s=>r('표면 잔류 비율',f(100*s.surface,3)+' %'),ok:s=>s.surface<=.01,level:s=>s.surface,color:'#8c9f68'},
  yeast:{name:'효모 반죽',measure:s=>r('CO₂ / 반죽 부피',f(s.gas)+' / '+f(s.volume)+' mL'),ok:s=>s.gas>10,level:s=>s.volume/300,color:'#d9ae76'},
  sea:{name:'플랑크톤 먹이',measure:s=>r('소비자에게 이동',f(s.grazed,2)+' g'),ok:s=>s.grazed>1,level:s=>s.plankton/10,color:'#6ba48d'},
  bod:{name:'정화 수조',measure:s=>r('생물화학적 산소 요구량',f(s.bod)+' mg/L'),ok:s=>s.bod<12,level:s=>s.bod/18,color:'#76b8ac'},
};
function microbes(id,place,instrument,keys,hint){
  const entries=keys.map(key=>samples[key]);
  add('small-living-things',id,{place,instrument,stations:entries.map(e=>e.name),controls:keys.includes('wash')?microControls:[temp],
    speeds:[3600,86400],step:(s,c,dt)=>microbeStep(s,{...c,wash:c.wash??0},dt),read:s=>entries.map(e=>e.measure(s)),
    check:(s,c)=>entries[c.mode].ok(s),hint,draw:s=><>{entries.map((e,i)=><Vessel key={e.name} x={72+i*128} level={e.level(s)} color={e.color} label={e.name}>
      {keys[i]==='yeast'&&dots(Math.min(18,Math.floor(s.gas/6)),j=><circle key={j} cx={-28+j*17%56} cy={116-j*7%28} r="2" fill="white"/>)}
      {keys[i]==='milk'&&s.ph<4.65&&dots(12,j=><ellipse key={j} cx={-29+j*11%58} cy={86+j*13%29} rx="5" ry="3" fill="white"/>)}</Vessel>)}</>});
}
microbes('bacteria-cards','세균 역할 실험실','pH미터 · 잔류량 센서',['milk','soil','wash'],'우유가 응고하는 pH, 흙 유기물의 감소, 손 씻기 전후 표면의 잔류 비율을 기록하세요.');
microbes('microbe-impacts','세 현장 생물반응대','부피계 · pH미터',['yeast','sea','milk'],'반죽 팽창, 플랑크톤에서 소비자로 이동한 먹이, 유제품의 산도 변화를 비교하세요.');
microbes('science-exhibit','생명과학 활용 실험실','기체 부피계 · 수질계',['yeast','bod','wash'],'기체를 포집하고 수질계로 정화 과정을 재세요. 손 씻기로 표면 잔류량을 100분의 1까지 줄여 보세요.');
export const firstGrade4MoreLabs = first;
