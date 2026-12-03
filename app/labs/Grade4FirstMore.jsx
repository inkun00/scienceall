import React from 'react';
import { grade4 } from '../content/grade4.js';
import { Grade4DirectBench, part, closest } from './Grade4DirectBench.jsx';
import { clamp, latchStep, waterStep, vaporStep, condensationStep, collectorStep, volcanoStep, rockStep, seismicWave, ashFlight } from '../physics/magnet-water-geology.js';
import { microbeStep } from '../physics/microbes-astronomy-climate.js';

export const fmt = (n, digits = 1) => Number(n).toFixed(digits);
export const reading = (label, value) => ({ label, value });
export const range = (key, label, min, max, initial, unit = '', step = 1) => ({ key, label, min, max, initial, unit, step });

export function registerLab(key, spec) {
  const [unitId, questId] = key.split('/');
  const unit = grade4.find(u => u.id === unitId);
  const quest = unit.quests.find(q => q.id === questId);
  function Component({ value = {}, change }) {
    return <Grade4DirectBench key={key} unitId={unitId} spec={spec} value={value} change={change} />;
  }
  return { title: quest.title, prompt: quest.mission, Component, spec };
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
const first = {};
function add(unit, id, spec) {
  const key = 'g4-1-' + unit + '/' + id;
  first[key] = registerLab(key, spec);
}


// Substep friction, heat and falling drops independently of screen refresh rate.
function integrate(step) {
  return (s,c,dt) => {
    const n = Math.max(1,Math.ceil(dt/.01));
    for(let i=0;i<n;i++) s=step(s,c,dt/n);
    return s;
  };
}

export const overlap = (p,x,y,width,height) => Math.max(0,1-Math.abs(x-p.x)/width)*Math.max(0,1-Math.abs(y-p.y)/height);

add('magnets','magnetic-latch',{
  place:'미닫이문 조립대', stations:['바람 버팀','손으로 열기'],
  parts:[part('magnet','자석',89,91,'none',[34,108,56,122]),{...part('plate','철판',147,95,'grip',[144,183,56,122]),offset:s=>500*s.opening},
    part('spring','당김계',235,80,'handle',[215,375,80,80])],
  controls:[range('wind','송풍기 풍속',0,15,6,'m/s')],
  settings:({magnet,plate,spring})=>({gap:(plate.x-magnet.x-36)/4,offset:(plate.y-magnet.y)/4,extension:(spring.x-235)/500}),
  step:integrate(latchStep),
  read:(s,c)=>[r('문을 닫았을 때 틈',f(c.gap)+' mm'),r('자석 인력',f(s.magnetic,2)+' N'),r('바람 + 당김',f(s.load)+' N'),r('열린 거리',f(s.opening*100)+' cm')],
  evidence:(s,c,t)=>[t>1&&s.opening===0&&c.wind>=3&&c.extension>=0,s.opening>.08&&c.extension>.08],
  hint:'자석과 철판의 높이와 틈을 맞추세요. 문을 닫고 바람을 견디면 기록한 뒤 당김계를 오른쪽으로 당겨 보세요. 왼쪽으로 밀면 닫혀요. 틈은 확대했어요.',
  draw:(s,{points:{magnet,plate,spring}})=>{
    const offset=s.opening*500;
    return <>
      <path d="M23 147H379" stroke="#615848" strokeWidth="6"/>
      <rect x={125+offset} y="32" width="74" height="111" fill="#c69965"/>
      <rect x={magnet.x-18} y={magnet.y-12} width="36" height="24" fill="#c45456"/>
      <rect x={plate.x+offset-18} y={plate.y-12} width="36" height="24" fill="#647888"/>
      <polyline stroke="#403d43" fill="none" strokeWidth="2" points={dots(21,i=>[199+offset+(spring.x-199-offset)*i/20,80+(i%2)*8].join(',')).join(' ')}/>
    </>;
  }
});

function Pad({x,cold}) {
  return <><rect x={x-39} y="131" width="78" height="15" rx="3" fill={cold?'#2b7593':'#d3643b'}/>
    <Caption x={x} y={163}>{cold?'냉각판':'가열판'}</Caption></>;
}
const vesselTool = x=>({...part('jar','용기',x,103,'handle',[43,357,65,103]),floor:103});
const contact=(p,x)=>p.y>=103 ? overlap(p,x,103,78,1) : 0;
add('water-states','water-forms',{
  place:'1기압 밀폐 피스톤',stations:['얼음','액체 물','수증기'],parts:[vesselTool(201)],
  controls:[range('power','가열·냉각 출력',0,2000,1000,'W',10)],
  settings:({jar},{power})=>({heat:power*(contact(jar,303)-contact(jar,97))}),
  step:(s,c,dt)=>waterStep(s,{power:c.heat},dt),
  read:(s,c)=>[r('전달 열량',f(c.heat,0)+' J/s'),r('온도',f(s.temperature)+' °C'),r('얼음 / 물 / 수증기',[s.ice,s.water,s.steam].map(n=>f(n)).join(' / ')+' g'),r('전체 질량','100 g')],
  evidence:s=>[s.ice,s.water,s.steam].map(n=>n>99),
  hint:'얼음을 기록한 뒤 용기 바닥을 가열판에 닿게 놓으세요. 냉각판으로 되돌릴 수도 있어요. 열 손실이 없는 모형이며 색은 질량 비율이에요.',
  draw:(s,{points:{jar}})=><><Pad x={97} cold/><Pad x={303}/>
    <g transform={'translate('+jar.x+' '+jar.y+')'}>
      <rect x="-38" y="-46" width="76" height="74" fill="#e8f4f2" stroke="#45657a" strokeWidth="2"/>
      <rect x="-37" y={27-s.water*.72} width="74" height={s.water*.72} fill="#46aed5"/>
      <rect x="-37" y={-45+s.steam*.72} width="74" height={s.ice*.72} fill="#b3dceb"/>
      <path d="M-37 -46H37 M0 -46V-62" stroke="#455968" strokeWidth="5"/>
    </g></>
});

add('water-states','vapor-route',{
  place:'증발·끓음 실험대',stations:['천 표면','비커 내부'],
  parts:[{...vesselTool(211),bounds:[174,357,65,103]}],controls:[temp,humidity,power],
  settings:({jar},{power})=>({heat:power*contact(jar,310)}),
  step:integrate((s,c,dt)=>vaporStep(s,{...c,power:c.heat,loss:.5,glass:25,evaporation:9e-8},dt)),
  read:(s,c)=>[r('천에 남은 물',f(s.wet,3)+' g'),r('비커 속 물',s.beaker?f(s.temperature)+' °C · '+f(s.beaker,3)+' g':'비었어요'),r('가열판 전달',f(c.heat,0)+' W'),r('액체 + 증발한 물',f(s.beaker+s.wet)+' + '+f(s.vapor)+' g')],
  evidence:s=>[s.wet<19.99,s.bubbling],
  hint:'공기 온도와 습도를 바꾸고 젖은 천의 질량을 재세요. 비커 바닥을 가열판에 대고 내부에서 기포가 생길 때를 찾으세요.',
  draw:(s,{points:{jar}},t)=><><Pad x={310}/>
    <rect x="25" y="60" width="104" height="50" fill="#dbb781"/>
    <rect x="25" y="60" width={104*s.wet/20} height="50" fill="#5faab8"/>
    <Caption x={77} y={138}>젖은 천</Caption>
    <g transform={'translate('+jar.x+' '+jar.y+')'}>
      <rect x="-37" y={26-s.beaker*.55} width="74" height={s.beaker*.55} fill="#58b7d0"/>
      <path d="M-39 -48V27H39V-48" fill="none" stroke="#406273" strokeWidth="3"/>
      {s.bubbling&&dots(15,i=><circle key={i} cx={i*19%68-34} cy={26-((t*1.6+i*.39)%1)*s.beaker*.55} r="2" fill="#fff"/>)}
    </g></>
});

add('water-states','condensation-trail',{
  place:'밀폐 용기와 냉각팩',stations:['마른 판','판 바깥 물방울'],controls:[humidity],
  parts:[{...part('pack','냉각팩',87,56,'handle',[47,353,20,56]),floor:56}],
  step:integrate((s,c,dt)=>{
    const p=c.points.pack;
    const coverage=p.y>=56 ? overlap(p,250,56,99,2):0;
    const k=1/180+coverage/24, equilibrium=(24/180+2*coverage/24)/k;
    const plate=equilibrium+((s.plate??24)-equilibrium)*Math.exp(-dt*k);
    return {...condensationStep(s,{...c,plate},dt),plate};
  }),
  read:s=>[r('판 온도',f(s.plate)+' °C'),r('이슬점',f(s.dew)+' °C'),r('바깥 물',f(s.outside,3)+' g'),r('내부 물',s.inside+' g')],
  evidence:s=>[s.plate>=s.dew&&s.outside<.001,s.plate<s.dew&&s.outside>.01],
  hint:'마른 판을 기록하고 냉각팩을 판 위에 내려놓으세요. 판이 이슬점보다 차가워지면 바깥에 물이 맺혀요.',
  draw:(s,{points:{pack}})=><><rect x="196" y="76" width="108" height="76" fill="#80c8d9" stroke="#477081"/>
    <path d="M196 76H304" stroke="#617b87" strokeWidth="10"/>
    <rect x={pack.x-45} y={pack.y-15} width="90" height="30" rx="7" fill="#5b91d5"/>
    {dots(Math.min(36,Math.floor(s.outside*200)),i=><circle key={i} cx={201+i*19%98} cy={84+i*9%58} r="3" fill="#e7faff"/>)}
    <Caption x={250} y={176}>밀폐 용기</Caption></>
});

add('water-states','collector-design',{
  place:'물방울 수집기',stations:['증발·응결','미끄러져 모인 물'],
  parts:[part('lid','뚜껑',132,98,'grip',[132,132,20,98]),part('cup','컵',336,164,'handle',[220,367,164,164])],
  controls:[range('base','바닥 설정 온도',25,80,60,'°C'),range('lid','뚜껑 설정 온도',0,60,15,'°C')],
  settings:({lid,cup})=>({tilt:Math.atan2(98-lid.y,120)*180/Math.PI,catches:Math.abs(cup.x-252)<22}),
  step:integrate((s,c,dt)=>{
    const base=c.base+((s.base??60)-c.base)*Math.exp(-dt/30);
    const lid=c.lid+((s.lid??15)-c.lid)*Math.exp(-dt/18);
    return {...collectorStep(s,{...c,base,lid},dt),base,lid};
  }),
  read:(s,c)=>[r('바닥 / 뚜껑',f(s.base)+' / '+f(s.lid)+' °C'),r('기울기',f(c.tilt)+'°'),r('맺힌 물',f(s.film+s.drop,3)+' g'),r('컵 / 흘린 물',f(s.cup,3)+' / '+f(s.spill,3)+' g')],
  evidence:s=>[s.film+s.drop>.01,s.cup>=.025],
  hint:'찬 뚜껑에 맺힌 물을 기록하세요. 뚜껑 왼쪽 끝을 올리고 떨어지는 물을 컵으로 받으세요. 빗나간 물은 바닥에 남아요.',
  draw:(s,{points:{lid,cup}})=>{
    const u=Math.min(1,s.path/.12);
    return <>
      <rect x="84" y={162-s.pool} width="110" height={s.pool} fill="#49b0d3"/>
      <path d="M83 132V164H195V132" stroke="#a54e32" fill="none" strokeWidth="4"/>
      <line x1={132} y1={lid.y} x2={252} y2={98} stroke="#4f7183" strokeWidth="6"/>
      {dots(Math.min(12,Math.floor(s.film*300)),i=><circle key={i} cx={135+10*i} cy={lid.y+5+(98-lid.y)*(3+i*10)/120} r="2" fill="#4c9edb"/>)}
      {!!s.drop&&<circle cx={132+120*u} cy={5+lid.y+(98-lid.y)*u+Math.max(0,s.path-.12)*380} r="4" fill="#178ed4"/>}
      {!!s.spill&&<ellipse cx="252" cy="172" rx="27" ry="3" fill="#67abc9"/>}
      <rect x={cup.x-21} y={168-Math.min(23,s.cup*32)} width="42" height={Math.min(23,s.cup*32)} fill="#3da4c9"/>
      <path d={'M'+(cup.x-22)+' 141v29h44v-29'} stroke="#34485e" fill="none" strokeWidth="3"/>
    </>;
  }
});

add('land-change','volcano-model',{
  place:'소형 화산 모형',stations:['마그마실','용암과 기체','내려앉은 화산재'],
  parts:[part('pump','펌프',53,28,'handle',[53,53,28,88])],
  controls:[range('wind','송풍기 풍속',0,7,4,'m/s',.1),
    {key:'viscosity',label:'모형 용암 점도',initial:180,unit:'Pa·s',choices:[60,180,400,1000],disabled:s=>s.vent}],
  settings:()=>({pump:0}),
  onMove:(s,c,id,prev)=>s.vent?s:{...s,pressure:s.pressure+.5*Math.max(0,c.points.pump.y-prev.points.pump.y)},
  step:volcanoStep,
  read:s=>[r('압력',f(s.pressure)+' kPa'),r('용암 이동',f(s.lava,2)+' m'),r('재 이동',f(s.ash.x)+' m'),r('기체 상승',f(s.gas)+' m')],
  evidence:s=>[s.pressure>10&&!s.vent,s.lava>.05&&s.gas>0,s.vent&&s.ash.landed],
  hint:'펌프를 눌러 압력을 기록하고 위아래로 움직여 분출시키세요. 이 모형은 80 kPa에서 열려요. 바람에 날리는 재와 용암을 비교하세요.',
  draw:(s,{points:{pump}})=><>
    <path d={'M53 '+pump.y+' V116H178'} fill="none" stroke="#345666" strokeWidth="6"/>
    <rect x="32" y="92" width="42" height="57" rx="5" fill="#7899ab"/>
    <path d="M40 140 L168 77 L189 78 L308 140Z" fill="#87644d"/>
    <path d="M179 114 V77" stroke={s.vent?'#e8753f':'#715541'} strokeWidth="8"/>
    <ellipse cx="178" cy="121" rx={18+s.pressure/8} ry="12" fill="#e7673d"/>
    {s.vent&&<><path d={'M179 78 l'+Math.min(115,s.lava*22)+' '+Math.min(60,s.lava*11.5)} stroke="#ea692e" strokeWidth="6"/>
    <circle cx={183+s.ash.x*14} cy={77-s.ash.y*17} r="4" fill="#4d4942"/><circle cx="171" cy={77-Math.min(74,s.gas*10)} r="7" fill="#a4b7b9"/></>}</>,
});

const rocks=[[109,108],[287,108]];
add('land-change','rock-samples',{
  place:'암석 형성 모형과 루페',stations:['현무암','화강암'],speeds:[3600,31557600000],
  parts:[part('lens','루페',200,145,'lens'),part('lamp','조명',202,28,'flashlight')],
  controls:[range('zoom','루페 배율',1,10,4,'×')],
  settings:({lens,lamp})=>({target:closest(lens,rocks,46),lights:rocks.map(([x,y])=>overlap(lamp,x,y-54,95,60))}),
  step:(s,c,dt)=>[.4,4e-9].map((cooling,i)=>rockStep(s[i]??{},{cooling},dt)),
  read:(s,c)=>[r('지표 / 지하',s.map(a=>f(a.temperature)).join(' / ')+' °C'),
    r('알갱이 지름',c.target>=0?f(s[c.target].grain,2)+' mm':'—'),
    r('반사광 / 입사광',c.target>=0?f((c.target?63:16)*c.lights[c.target])+' / '+f(100*c.lights[c.target]):'—')],
  evidence:(s,c)=>s.map((a,i)=>a.temperature<580&&c.target===i&&c.lights[i]>.3&&c.zoom>=3),
  hint:'지하 암석이 식기까지 수천 년이 걸려요. 시간을 빨리 진행한 뒤 각 암석 위에서 조명을 비추고 루페로 비교하세요.',
  draw:(s,c)=>rocks.map(([x,y],i)=><g key={i}>
    <circle cx={x} cy={y} r="48" fill={s[i].temperature>580?'#ab5740':i?'#b4a79c':'#43464b'}/>
    {dots(65,j=>{const a=j*2.4,d=41*Math.sqrt(j/65);return <circle key={j} cx={x+d*Math.cos(a)} cy={y+d*Math.sin(a)}
      r={clamp(s[i].grain*(c.target===i?c.zoom:1),.55,6)} fill={j%3?'#e8dbbc':'#424650'} opacity={c.lights[i]}/>;})}
    <Caption x={x} y={180}>{i?'지하 · 화강암':'지표 · 현무암'}</Caption></g>)
});

add('land-change','ground-alert',{
  place:'지진 진동대와 마을 모형',stations:['P파와 S파','화산재','온천','책상 아래 대피'],
  parts:[part('meter','지진계',96,93,'probe',[57,219,93,93]),part('thermo','온도계',56,133,'probe',[36,210,130,169]),
    part('person','사람',256,109,'none',[249,375,55,142])],
  settings:({meter,thermo,person})=>({distance:(meter.x-39)/3,depth:(thermo.y-130)/20,
    shelter:person.x>=296&&person.x<=352&&person.y>=106&&person.y<=124}),
  step:(s,c,dt,t)=>{
    const wave=seismicWave(t,c.distance);
    const protectedDuringWave=s.protectedDuringWave||(c.shelter&&t>=wave.p&&t-dt<=wave.s+5);
    return {...wave,protectedDuringWave,ash:ashFlight(t,2),spring:14+26*c.depth};
  },
  read:(s,c)=>[r('진원 거리',f(c.distance)+' km'),r('P / S 도착',f(s.p)+' / '+f(s.s)+' s'),
    r('지하 '+f(c.depth)+' km',f(s.spring)+' °C'),r('대피',s.protectedDuringWave?'진동 중 보호':c.shelter?'책상 아래':'책상 밖')],
  evidence:(s,c,t)=>[t>=s.s,s.ash.landed,s.spring>34,s.protectedDuringWave],
  hint:'사람을 책상 아래로 옮기고 지진계 위치를 바꾸어 파가 지나가는 때를 비교하세요. 온도계를 땅속 깊이 내려 물의 온도를 재세요.',
  draw:(s,c,t)=><><rect x="20" y="130" width="216" height="48" fill="#d4af82"/>
    <path d="M39 93H224" stroke="#967657" strokeWidth="5"/><circle cx="39" cy="93" r="5" fill="#c64d36"/>
    <polyline fill="none" stroke="#317482" strokeWidth="2" points={dots(161,i=>[12+i*1.5,49-15*seismicWave(t-(160-i)/22,c.distance).displacement].join(',')).join(' ')}/>
    <path d="M274 93H374 M282 94V136 M366 94V136" stroke="#925f40" strokeWidth="6" fill="none"/>
    <circle cx={c.points.person.x} cy={c.points.person.y} r="10" fill={c.shelter?'#269c74':'#ca885b'}/>
    <circle cx={280+14*s.ash.x} cy={55-11*s.ash.y} r="4" fill="#555"/><Caption x={326} y={76}>화산재</Caption></>
});

const slides=[[72,44],[72,128]];
add('small-living-things','fungi-cabinet',{
  place:'균류 표본 관찰실',stations:['곰팡이 균사','버섯 자실체'],
  parts:[part('lens','렌즈',154,77,'lens',[28,180,25,160])],
  controls:[range('zoom','확대 배율',1,10,5,'×'),range('focus','초점 나사',0,100,48)],
  settings:({lens})=>({target:closest(lens,slides,27)}),
  step:(s,c)=>({sharpness:c.target<0?0:Math.exp(-((c.focus-(c.target?61:40))**2)*c.zoom/620)}),
  read:(s,c)=>[r('표본',['균사','자실체'][c.target]??'—'),r('선명도',f(s.sharpness*100)+' %')],
  evidence:(s,c)=>slides.map((_,i)=>c.target===i&&s.sharpness>.8),
  hint:'고정 표본에 렌즈를 올리고 초점 나사를 돌리세요. 렌즈를 움직이면 보이는 부분이 달라져요.',
  draw:(s,c)=><>
    {slides.map(([x,y],i)=><g key={i}><rect x={x-45} y={y-25} width="90" height="50" fill="#b3d4d5"/>
      <circle cx={x} cy={y} r="15" fill={i?'#b68456':'#687957'}/><Caption x={x} y={y+44}>{i?'버섯':'곰팡이'}</Caption></g>)}
    <circle cx="285" cy="98" r="85" fill="#243847"/>
    <clipPath id="fungi-field"><circle cx="285" cy="98" r="83"/></clipPath>
    {c.target>=0&&<g clipPath="url(#fungi-field)"><g style={{filter:'blur('+((1-s.sharpness)*6)+'px)'}}
      transform={'translate(285 98) scale('+(.4+c.zoom/6)+') translate('+(72-c.points.lens.x)+' '+(slides[c.target][1]-c.points.lens.y)+')'}>
      {c.target?<><path d="M-5 37L-4 -8H4L6 37" fill="#efdba7"/><path d="M-39 -4Q0 -70 39 -4Z" fill="#c78a60"/></>:
      dots(19,i=><path key={i} transform={'rotate('+i*137+')'} d="M0 0q20 -5 65 0m-23 -2l24 16m-34 -16l13 -12" fill="none" stroke="#d9e6bf"/>)}</g></g>}
  </>
});

const samples={
  milk:{name:'우유 pH',measure:s=>r('우유 pH',f(s.ph,2)),ok:s=>s.ph<6,level:s=>(6.7-s.ph)/2.2,color:'#f4e8b9'},
  soil:{name:'흙 유기물',measure:s=>r('남은 유기물',f(s.organic)+' g'),ok:s=>s.organic<45,level:s=>s.organic/50,color:'#89694e'},
  wash:{name:'손 모형',measure:s=>r('모형 얼룩',f(100*s.surface,3)+' %'),ok:s=>s.surface<.3,level:s=>s.surface,color:'#8c9f68'},
  yeast:{name:'효모 반죽',measure:s=>r('CO₂ / 반죽 부피',f(s.gas)+' / '+f(s.volume)+' mL'),ok:s=>s.gas>10,level:s=>s.volume/300,color:'#d9ae76'},
  sea:{name:'플랑크톤 먹이',measure:s=>r('소비자에게 이동',f(s.grazed,2)+' g'),ok:s=>s.grazed>1,level:s=>s.plankton/10,color:'#6ba48d'},
  bod:{name:'정화 수조',measure:s=>r('생물화학적 산소 요구량',f(s.bod)+' mg/L'),ok:s=>s.bod<12,level:s=>s.bod/18,color:'#76b8ac'},
};

function microbes(id,keys){
  const entries=keys.map(key=>samples[key]);
  const targets=entries.map((_,i)=>[72+i*128,80]);
  const washing=keys.includes('wash');
  add('small-living-things',id,{
    place:'생물의 역할과 생활 모형',stations:entries.map(e=>e.name),speeds:[3600,86400],
    parts:[part('meter','측정기',135,160,'probe'),...(washing?[part('pad','수건',258,160,'handle')]:[])],
    settings:({meter})=>({target:closest(meter,targets,40)}),
    step:(s,c,dt)=>microbeStep(s,{temp:22,wash:0},dt),
    onMove:(s,c,id,prev)=>{
      if(id!=='pad'||closest(c.points.pad,targets,41)!==2)return s;
      const distance=Math.hypot(prev.points.pad.x-c.points.pad.x,prev.points.pad.y-c.points.pad.y);
      return {...s,surface:s.surface*Math.exp(-Math.min(82,distance)/270)};
    },
    read:(s,c)=>c.target<0?[r('측정기','표본 위에 놓으세요')]:[entries[c.target].measure(s)],
    evidence:(s,c)=>entries.map((e,i)=>c.target===i&&e.ok(s)),
    hint:'가상 표본의 변화를 하루 단위로 살펴보고 각 표본에 측정기 끝을 대세요.'+(washing?' 손 모형의 얼룩은 수건을 문질러 지우세요.':''),
    draw:s=>entries.map((e,i)=>keys[i]==='wash'
      ?<g key={i}><rect x="295" y="43" width="65" height="74" rx="21" fill="#d59c77"/>
        {dots(20,j=><circle key={j} cx={303+j*11%48} cy={53+j*13%52} opacity={s.surface} r="3" fill="#493725"/>)}
        <Caption x={328} y={149}>손 모형</Caption></g>
      :<Vessel key={i} x={targets[i][0]} level={e.level(s)} color={e.color} label={e.name}/>)
  });
}
microbes('bacteria-cards',['milk','soil','wash']);
microbes('microbe-impacts',['yeast','sea','milk']);
microbes('science-exhibit',['yeast','bod','wash']);
export const firstGrade4MoreLabs = first;
