import React from 'react';
import { registerLab, range, reading as r, fmt as f, Caption } from './Grade4FirstMore.jsx';
import { DAY, YEAR, craterStep, planets, orbit, northSky, skySpectrum, pondStep, climateRecord, carbonStep, impactStep, planStep } from '../physics/microbes-astronomy-climate.js';

const second = {};
function add(unit, id, spec) {
  const key = 'g4-2-' + unit + '/' + id;
  second[key] = registerLab(key, spec);
}
const dial = (key, label, initial = 0) => range(key, label, 0, 1, initial);
add('night-sky','moon-surface',{
  place:'망원경·달 충돌 실험대',instrument:'망원경 · 충돌체 발사기',stations:['어두운 바다','밝은 고지대','충돌 구덩이'],dark:true,
  controls:[range('mass','충돌체 질량',.1,5,1,'kg',.1),range('speed','충돌 속도',1,30,8,'m/s'),range('sun','햇빛 고도',5,80,45,'°')],resetKeys:['mass','speed'],
  step:craterStep,read:(s,c)=>[r('운동 에너지',f(s.energy)+' J'),r('구덩이 지름',f(s.diameter*100)+' cm'),
    r('상대 반사광',f([.08,.18,.13][c.mode]*Math.sin(c.sun*Math.PI/180)*100,2)+' %')],
  check:(s,c)=>c.mode===2?s.diameter>0&&c.sun<30:s.age>0,
  hint:'망원경으로 바다와 고지대의 반사광을 비교해요. 충돌 후 햇빛을 낮춰 구덩이의 그림자를 찾으세요.',
  draw:(s,c)=><><ellipse cx="202" cy="100" rx="172" ry="53" fill="#c1bdad"/><ellipse cx="106" cy="98" rx="50" ry="26" fill="#626474"/>
    <ellipse cx="254" cy="95" rx={s.diameter*58} ry={s.diameter*29} fill="#ece2ce"/><ellipse cx="254" cy="95" rx={s.diameter*52} ry={s.diameter*25} fill={'hsl(227 9% '+(23+c.sun/2)+'%)'}/>
    {s.age<s.fall&&<circle cx="254" cy={12+s.depthTravel*138} r="5" fill="#f1aa6c"/>}<Caption x={105} y={99} color="white">바다</Caption><Caption x={174} y={126}>고지대</Caption></>,
});
const orbitItems = planets.map(([name], i) => ({ id:String(i),label:name,x:25+50*((i*3+2)%8),y:158,w:40,h:30 }));
const slots = planets.map((_,i)=>({id:String(i),label:String(i+1),x:25+50*i,y:61,w:47,h:46}));
add('night-sky','planet-map',{
  place:'태양계 궤도 모형실',instrument:'궤도판',stations:['여덟 궤도','공전 주기','크기 비교'],dark:true,speeds:[86400,31557600],
  controls:[range('planet','행성 번호',1,8,3)],benchHint:'행성을 태양에서 가까운 순서로 1~8번 궤도에 끌어 놓으세요.',
  bench:(c,v,save)=>({zones:slots,items:orbitItems.map((item,i)=>({...item,x:v.placed?.[i]?slots[i].x:item.x,y:v.placed?.[i]?61:158})),resetKey:v.placementCount??0,
    onDrop:(id,zone)=>save({placed:{...v.placed,[id]:id===zone},placementCount:(v.placementCount??0)+1})}),
  step:(s,c,dt,t)=>orbit(planets[c.planet-1][1],t),read:(s,c,t)=>{const [name,a,size]=planets[c.planet-1];return [r('선택',name),r('반장축',a+' AU'),r('공전 주기',f(orbit(a,t).period,3)+' 년'),r('지구 대비 지름',size+' 배')];},
  check:(s,c,t,v)=>[orbitItems.every(i=>v.placed?.[i.id]),t>0,c.planet===5][c.mode],
  hint:'궤도 간격은 읽기 쉽게 줄여 그렸어요. 선택한 행성의 주기와 지름을 확인하세요.',
  draw:(s,c,t,v)=>c.mode===2?<><circle cx="85" cy="77" r="5" fill="#5faee1"/><circle cx="268" cy="77" r={5*planets[c.planet-1][2]} fill="#bc966d"/>
    <Caption x={85} y={151} color="white">지구</Caption><Caption x={268} y={151} color="white">{planets[c.planet-1][0]}</Caption></>:
    <><circle cx="200" cy="81" r="7" fill="#ffd56c"/>{planets.map(([name,a],i)=>{const rad=20+i*21,angle=orbit(a,t).angle;
      return <g key={name}><ellipse cx="200" cy="81" rx={rad} ry={rad*.43} fill="none" stroke="#506177"/>
        {(c.mode!==0||v.placed?.[i])&&<circle cx={200+rad*Math.cos(angle)} cy={81+rad*.43*Math.sin(angle)} r={i===c.planet-1?5:3} fill={i===c.planet-1?'#ffc67b':'#98b6ce'}/>}</g>;})}</>,
});
add('night-sky','polaris-route',{
  place:'북쪽 하늘 성도 나침반',instrument:'망원경 · 조명',stations:['스스로 빛나는 별','빛을 반사하는 행성','북극성'],dark:true,speeds:[3600],
  controls:[dial('lamp','비추는 빛 (0 끔 · 1 켬)',1),range('extension','국자 끝 두 별 간격의 연장',1,7,1,'배')],
  step:(s,c,dt,t)=>({turn:t/240,stars:northSky(t),spectrum:skySpectrum(c.lamp)}),read:(s,c)=>[r('자전 누적각',f(s.turn,3)+' °'),r('별 분광 B/G/R',s.spectrum.star.map(n=>f(n,2)).join(' / ')),r('행성 분광 B/G/R',s.spectrum.planet.map(n=>f(n,2)).join(' / '))],
  check:(s,c)=>[!c.lamp,!c.lamp,c.extension===5&&s.turn>0][c.mode],
  hint:'조명을 끄고 별과 행성을 비교하세요. 국자 바깥 두 별 중 두 번째 별에서 간격의 다섯 배를 연장해요.',
  draw:(s,c)=>{const pts=s.stars.map(([x,y])=>[198+x*11,83-y*11]);const [a,b]=pts;
    return <><polyline points={[2,1,0,3,2,3,4,5,6].map(i=>pts[i].join(',')).join(' ')} fill="none" stroke="#92a6b8"/>
      {pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.4" fill="white"/>)}<circle cx="198" cy="83" r="3" fill="#ffe3a1"/>
      <line x1={b[0]} y1={b[1]} x2={b[0]+(b[0]-a[0])*c.extension} y2={b[1]+(b[1]-a[1])*c.extension} stroke="#e8b97d" strokeDasharray="3 2"/>
      {s.spectrum[c.mode===1?'planet':'star'].map((intensity,i)=><rect key={i} x={36+18*i} y={62-intensity*40} width="13" height={intensity*40} fill={['#799ddf','#83c4a6','#e8a49c'][i]}/>)}
      <circle cx="61" cy="92" r="9" fill={c.lamp?'#dba677':'#182734'}/><Caption x={61} y={143} color="white">반사 행성</Caption>
      <Caption x={199} y={147} color="white">북쪽 ↑</Caption></>;},
});
const pondControls=[range('light','일사량',0,100,80,'%'),range('water','수분 공급',0,100,90,'%')];
const protection=[dial('path','지정 관찰길'),dial('bin','배수구 쓰레기 관리'),dial('bank','자연 물가 복원')];
const pondModel=(s,c,dt)=>pondStep(s,{path:0,bin:0,bank:0,light:80,water:90,...c},dt);
function PondView({s,c}){
  const water=c.water??90, top=118-water*.42;
  return <><rect x="0" y={top} width="400" height={165-top} fill={'hsl('+ (125+64*s.quality)+' 42% 61%)'}/>
    <circle cx="323" cy="30" r="15" fill="#f0bf55" opacity={(c.light??80)/100}/><ellipse cx="288" cy="128" rx="28" ry="10" fill="#6f7773"/>
    {Array.from({length:12},(_,i)=><path key={i} d={'M'+(44+i*4)+' 148 q-2 -22 '+(i-6)*2+' -'+Math.min(95,23+s.plant)} stroke="#457e47" fill="none" strokeWidth="3"/>)}
    <g transform={'translate('+s.frogActivity*26+',0)'}><ellipse cx="163" cy={top} rx="14" ry="7" fill="#649543"/><circle cx="173" cy={top-7} r="4" fill="#56833b"/></g>
    <g transform={'translate('+s.snailActivity*32+',0)'}><circle cx="220" cy="131" r={Math.min(15,5+s.animal/2)} fill="#a87748"/><path d="M208 139 h26 l4 -8" fill="none" stroke="#775f42" strokeWidth="4"/></g>
    <ellipse cx="320" cy="149" rx={Math.min(38,s.litter)} ry="5" fill="#805d42"/></>;
}
const pondDraw=(s,c)=><PondView s={s} c={c}/>;
add('ecosystems','pond-components',{
  place:'생태 센서 지도',instrument:'생태 센서',stations:['햇빛','물','돌','갈대','개구리','달팽이'],speeds:[86400],controls:pondControls,step:pondModel,
  read:(s,c)=>[r('센서 탐지',['비생물 · 일사량','비생물 · 수분','비생물 · 암석','생물 · 갈대','생물 · 개구리','생물 · 달팽이'][c.mode]),
    r('대상 측정값',[c.light+' % 일사',c.water+' % 수분','고정 표식 · 0 mm',f(s.plant,2)+' g C',f(s.frogActivity*100)+' % 활동도',f(s.snailActivity*100)+' % 활동도'][c.mode]),r('생산된 유기물',f(s.production,3)+' g C')],
  check:(s,c)=>c.mode<3 || (s.production>.01 && (c.light!==80||c.water!==90)),
  hint:'센서를 여섯 대상에 대고 생물과 비생물을 구분하세요. 빛이나 물 공급을 바꾼 뒤 생물의 반응을 기록해요.',draw:pondDraw,
});
add('ecosystems','pond-roles',{
  place:'에너지·분해 순환 수조',instrument:'광합성 센서 · 분해 측정기',stations:['갈대 생산','달팽이 섭식','균류 분해'],speeds:[3600,86400],
  controls:pondControls,step:pondModel,read:s=>[r('생산',f(s.production,3)+' g C'),r('섭식',f(s.grazed,3)+' g C'),r('분해·무기화',f(s.recycled,3)+' g C')],
  check:(s,c)=>[s.production,s.grazed,s.recycled][c.mode]>.01,hint:'햇빛과 물을 공급한 수조에서 유기물에 저장된 에너지가 먹이 관계를 따라 이동하는 과정을 재세요.',draw:pondDraw,
});
add('ecosystems','pond-protection',{
  place:'연못 복원 시험장',instrument:'수질계 · 생물 센서',stations:['관찰길','배수구 관리','자연 물가'],speeds:[86400,604800],controls:protection,step:pondModel,
  read:s=>[r('수질 지수',f(s.quality*100)+' / 100'),r('갈대 생체 탄소',f(s.plant)+' g'),r('소비자 생체 탄소',f(s.animal)+' g')],
  check:(s,c)=>!![c.path,c.bin,c.bank][c.mode]&&s.quality>.38,
  hint:'발에 밟힌 물가, 막힌 배수구, 콘크리트 제방의 복원 조치를 적용하고 며칠 동안 회복을 추적하세요.',draw:pondDraw,
});
const yearSpeeds=[YEAR,5*YEAR];
add('climate-change','climate-records',{
  place:'60년 기상 기록실',instrument:'기상관측계 · 기간 비교기',stations:['하루 날씨','앞 30년','뒤 30년'],speeds:yearSpeeds,limit:60*365*DAY,
  controls:[range('day','비교할 관측일 (올해)',1,365,1,'일')],step:(s,c,dt,t)=>climateRecord(t),
  read:(s,c,t)=>[r('관측 완료',s.years+' 년'),r('선택일 기온',f(climateRecord(Math.min(t,(Math.min(s.years,59)*365+c.day-1)*DAY)).weather)+' °C'),
    r('최근 30년 평균',s.average===null?'자료 수집 중':f(s.average,2)+' °C'),r('선택 기간 평균',[null,s.first,s.last][c.mode]==null?'—':f([null,s.first,s.last][c.mode],2)+' °C')],
  check:(s,c)=>[true,s.first!==null,s.last!==null][c.mode],hint:'하루 기온의 출렁임을 보고, 30년씩 모은 평균을 비교하세요. 가상 관측 자료를 재생합니다.',
  draw:(s,c,t)=>{const n=Math.min(360,Math.floor(t/(60*365*DAY)*360));
    const samples=Array.from({length:n+1},(_,i)=>climateRecord(i/360*60*365*DAY));
    return <><path d="M20 16 V130 H381" fill="none" stroke="#50616b"/>
      <polyline fill="none" stroke="#8db6cc" points={samples.map((v,i)=>[20+i,131-v.weather*3.7].join(',')).join(' ')}/>
      <polyline fill="none" stroke="#ae542e" strokeWidth="3" points={samples.flatMap((v,i)=>v.average===null?[]:[[20+i,131-v.average*3.7].join(',')]).join(' ')}/>
      <Caption x={200} y={151}>0년　　　　　30년　　　　　60년</Caption></>;},
});
add('climate-change','human-activities',{
  place:'탄소·복사평형 실험실',instrument:'탄소수지판 · 복사계',stations:['배출 증가','숲 흡수'],speeds:yearSpeeds,
  controls:[range('cars','자동차 배출',0,12,5,'Gt CO₂/년'),range('plant','발전소 배출',0,25,12,'Gt CO₂/년'),range('forest','숲 흡수',0,30,3,'Gt CO₂/년')],
  step:carbonStep,read:(s,c)=>[r('순배출',f(c.cars+c.plant-c.forest)+' Gt/년'),r('대기 CO₂',f(s.ppm,2)+' ppm'),r('복사강제력',f(s.flux,3)+' W/m²'),r('기온 편차',f(s.warming,3)+' °C')],
  check:(s,c)=>c.mode?c.forest>c.cars+c.plant&&s.ppm>180:c.cars+c.plant>c.forest&&s.warming>.005,
  hint:'배출이 흡수보다 클 때 기온의 반응을 재세요. 숲 흡수를 순배출이 음수가 될 만큼 늘려 두 조건을 비교해요.',
  draw:(s,c,t)=><><rect x="44" y="86" width="65" height="46" fill="#697786"/><rect x="56" y="58" width="10" height="38" fill="#697786"/>
    {Array.from({length:Math.ceil((c.cars+c.plant)/3)},(_,i)=><circle key={i} cx={60+i*4} cy={58-(i*7+t/YEAR*10)%47} r="4" fill="#929ba0"/>)}
    <circle cx="202" cy="83" r="40" fill="#63a6bd"/><ellipse cx="196" cy="75" rx="19" ry="11" fill="#72936a"/>
    <circle cx="202" cy="83" r={43+Math.min(12,Math.max(0,s.flux))} fill="none" stroke="#e1ae76" strokeWidth="3"/>
    <rect x="310" y="77" width="9" height="52" fill="#816347"/><circle cx="315" cy="67" r={15+c.forest*.65} fill="#619968"/>
    <Caption x={200} y={151}>대기와 표층 바다의 열용량 모형</Caption></>,
});
add('climate-change','climate-impacts',{
  place:'폭염·가뭄·작물 관측장',instrument:'수심계 · 작물 센서',stations:['폭염일수','연못 수심','작물 수확'],speeds:[DAY,30*DAY],
  controls:[range('warming','장기 평균기온 상승',0,6,0,'°C',.5),range('rain','평균 강수',0,6,3,'mm/일',.25)],step:impactStep,
  read:s=>[r('예상 폭염',f(s.hot)+' 일/년'),r('증발',f(s.evaporation,2)+' mm/일'),r('연못 수심',f(s.depth/10)+' cm'),r('수확 지수',f(s.yieldIndex))],
  check:(s,c)=>c.warming>=1&&[s.hot>67,s.depth<740,s.yieldIndex<96][c.mode],
  hint:'장기 평균기온을 높이고 강수를 조절해 야외 활동, 연못 서식 공간, 작물 수확에 미치는 영향을 살피세요.',
  draw:(s,c)=><><circle cx="311" cy="35" r={15+c.warming*2} fill="#e6ac58"/><rect x="22" y="122" width="356" height="19" fill="#ad9166"/>
    <rect x="26" y={123-s.depth*.09} width="148" height={s.depth*.09} fill="#68a7bd"/>
    {[210,235,260,285].map(x=><g key={x}><path d={'M'+x+' 125 v-'+s.yieldIndex*.48} stroke="#6c8a48" strokeWidth="3"/>
    <ellipse cx={x} cy={123-s.yieldIndex*.48} rx="5" ry={2+s.yieldIndex*.07} fill="#cfac62"/></g>)}</>,
});
const recipients=['선택','마지막에 나오는 학생','더운 날의 주민'];
const locations=['선택','빈 교실','마을 산책길'];
const actions=['선택','조명과 기기 끄기','그늘 쉼터 안내'];
function cards(v,save){
  return <fieldset><legend>대상·장소·할 일 실천 카드</legend>{['절전','폭염 대비'].map((name,i)=><div key={name}><strong>{name} </strong>
    {[recipients,locations,actions].map((options,j)=>{const key=i+'-'+j;return <label key={key}>{['대상','장소','할 일'][j]}
      <select value={v.cards?.[key]??0} onChange={e=>save({cards:{...v.cards,[key]:Number(e.target.value)}})}>{options.map((o,k)=><option key={o} value={k}>{o}</option>)}</select></label>;})}</div>)}</fieldset>;
}
add('climate-change','climate-plan',{
  place:'절전과 그늘 쉼터 시험장',instrument:'전력계 · 복사온도계',stations:['절전량','그늘 쉼터','실천 카드'],speeds:[3600],
  controls:[dial('lightOff','빈 방 소등'),dial('deviceOff','기기 차단'),dial('shade','그늘 설치')],step:planStep,extra:cards,
  read:s=>[r('줄인 전력',s.savedPower+' W'),r('줄인 전기에너지',f(s.kwh,4)+' kWh'),r('줄인 CO₂',f(s.co2,4)+' kg'),r('평균 복사온도',f(s.radiant)+' °C')],
  check:(s,c,t,v)=>[s.savedPower===200&&s.kwh>.0001,!!c.shade&&s.radiant<40,[0,1].every(i=>[0,1,2].every(j=>v.cards?.[i+'-'+j]===i+1))][c.mode],
  hint:'빈 교실의 두 스위치를 끄고, 그늘 설치 전후 복사온도를 재세요. 각 행동을 실행할 사람과 장소를 카드에 적으세요.',
  draw:(s,c)=><><path d="M34 129 V55 L99 21 L160 55 V129Z" fill="#c6b697"/><rect x="70" y="66" width="38" height="36" fill={c.lightOff?'#586778':'#ffdf79'}/>
    <rect x="114" y="94" width="23" height="14" fill={c.deviceOff?'#566067':'#83cbd1'}/><circle cx="331" cy="30" r="17" fill="#ebb358"/>
    {c.shade&&<><path d="M213 73 L268 38 L321 73Z" fill="#568d79"/><path d="M268 67 V129" stroke="#735f49" strokeWidth="5"/><ellipse cx="274" cy="132" rx="56" ry="7" fill="#96aaa3"/></>}
    <Caption x={97} y={153}>빈 교실</Caption><Caption x={269} y={155}>마을 산책길</Caption></>,
});
export const secondGrade4MoreLabs = second;
