import React from 'react';
import { registerLab, range, reading as r, fmt as f, Caption, overlap } from './Grade4FirstMore.jsx';
import { DAY, YEAR, craterStep, planets, orbit, northSky, skySpectrum, pondStep, climateRecord, carbonStep, impactStep, planStep } from '../physics/microbes-astronomy-climate.js';

import { part, closest } from './Grade4DirectBench.jsx';

const second = {};
function add(unit, id, spec) {
  const key = 'g4-2-' + unit + '/' + id;
  second[key] = registerLab(key, spec);
}

add('night-sky','moon-surface',{
  place:'달 표면 낙하 모형',stations:['어두운 바다','밝은 고지대','충돌 구덩이'],dark:true,
  parts:[part('holder','낙하대',244,37,'grip',[64,340,23,99]),part('lamp','조명',55,62,'flashlight',[24,376,25,119]),
    part('scope','망원경',128,56,'lens')],
  controls:[{key:'mass',label:'다음에 떨어뜨릴 공',unit:'kg',initial:1,choices:[.1,.5,1,2,5]}],
  settings:({holder,lamp,scope})=>{
    const target=scope.y>=125&&scope.x>=35&&scope.x<=365 ? (scope.x<200?0:1):-1;
    const altitude=Math.atan2(130-lamp.y,Math.abs(scope.x-lamp.x));
    return {target,altitude,height:(112-holder.y)*.02};
  },
  onGrab:(s,c,id)=>{
    if(id!=='holder')return s;
    const previous=s.previous??[];
    return {previous:s.diameter>0?[...previous.slice(-39),{x:c.points.holder.x,diameter:s.diameter}]:previous};
  },
  onDrop:(s,c,id)=>id==='holder'?{released:true,mass:c.mass,previous:s.previous}:s,
  step:(s,c,dt)=>({...s,...craterStep(s,{...c,mass:s.mass??c.mass},s.released?dt:0)}),
  read:(s,c)=>[r('높이 / 낙하 시간',f(c.height,2)+' m / '+f(s.fall,2)+' s'),
    r((s.mass??c.mass)+' kg 공 충돌 에너지',f(s.energy,2)+' J'),r('최근 구덩이 지름',f(s.diameter*100)+' cm'),
    r('상대 반사광',c.target<0?'—':f((c.target?16:8)*Math.sin(c.altitude),2))],
  evidence:(s,c)=>[c.target===0,c.target===1,s.diameter>0&&Math.abs(c.points.scope.x-c.points.holder.x)<24&&c.target>=0],
  hint:'조명과 망원경을 옮겨 표면을 살피세요. 낙하대를 옮겼다 놓으면 선택한 공이 달 중력으로 떨어져요. 망원경으로 방금 생긴 구덩이를 찾으세요. 구덩이는 확대했어요.',
  draw:(s,c)=>{
    const {holder,lamp,scope}=c.points;
    const radius=s.diameter*152;
    return <>
      <path d={'M'+lamp.x+' '+lamp.y+' L32 130H368Z'} fill="#ffdd6b24"/>
      {[0,1].map(i=><g key={i}><rect x={34+i*166} y="130" width="166" height="40" fill={i?'#b9b8ac':'#656579'}/>
        <Caption color="white" x={117+i*166} y={191}>{i?'고지대':'바다'}</Caption></g>)}
      {s.previous?.map((hole,i)=><ellipse key={i} cx={hole.x} cy="130" rx={hole.diameter*152} ry={hole.diameter*68.4} fill="#404454"/>)}
      {radius>0&&<ellipse cx={holder.x} cy="130" rx={radius} ry={radius*.45} fill="#273040"/>}
      <circle cx={holder.x} cy={holder.y+12+50*s.depthTravel+radius*.4} r="6" fill="#e39057"/>
      {c.target>=0&&<line x1={lamp.x} y1={lamp.y} x2={scope.x} y2="130" stroke="#ffc955"/>}
    </>;
  }
});

const colors=['#c0b297','#edce94','#4faad4','#cf795d','#d5a887','#dec78e','#93cfcd','#6186d8'];
const sockets=planets.map((_,i)=>[36+i*47,105]);
add('night-sky','planet-map',{
  place:'태양계 궤도판',stations:['여덟 궤도','공전 주기','크기 비교'],dark:true,speeds:[DAY,YEAR],
  parts:planets.map(([name],i)=>part(String(i),name,sockets[(i*3+2)%8][0],165,'none',[21,379,92,169])),
  onGrab:(s,c,id)=>({...s,index:Number(id),seen:{...s.seen,[id]:true}}),
  step:(s,c,dt,t)=>({...s,index:s.index??2,orbits:planets.map(p=>orbit(p[1],t))}),
  read:s=>{
    const [name,a,size]=planets[s.index];
    return [r('선택',name),r('궤도 반지름',a+' AU'),r('공전 주기',f(s.orbits[s.index].period,3)+' 년'),r('지구 대비 지름',size+' 배')];
  },
  evidence:(s,c,t)=>[planets.every((_,i)=>closest(c.points[i],sockets,19)===i),t>0&&!!s.seen,s.seen?.[2]&&s.seen?.[4]],
  hint:'행성 모형을 태양에 가까운 순서대로 1번부터 놓으세요. 지구와 목성의 지름을 비교하세요. 위쪽은 공전 속도를 비교할 수 있게 궤도 간격과 크기를 조정한 원 궤도 모형이에요.',
  draw:(s,{points})=><>
    <circle cx="200" cy="41" r="6" fill="#ffc85e"/>
    {planets.map((p,i)=>{
      const [x,y]=sockets[i], radius=(i+1)*22;
      const {angle}=s.orbits[i];
      return <g key={i}>
        <ellipse cx="200" cy="41" rx={radius} ry={radius/5} fill="none" stroke="#829abb" strokeWidth=".6"/>
        <circle cx={200+radius*Math.cos(angle)} cy={41+radius/5*Math.sin(angle)} r={i===s.index?5:3} fill={colors[i]}/>
        <circle cx={x} cy={y} r="16" fill="none" stroke={closest(points[i],sockets,19)===i?'#76edcf':'#b7c4de'}/>
        <Caption x={x} y={y+4} color="white">{i+1}</Caption>
      </g>;
    })}
    {planets.map((p,i)=><circle key={i} cx={points[i].x} cy={points[i].y} r={4+Math.sqrt(p[2])*2.5} fill={colors[i]}/>)}
  </>
});

const skyTargets=[[49,78],[132,78],[294,97]];
add('night-sky','polaris-route',{
  place:'빛 모형과 북쪽 하늘',stations:['스스로 빛나는 별','빛을 반사하는 행성','북극성'],dark:true,speeds:[3600],
  parts:[part('screen','가림판',88,148,'none',[76,101,33,163]),part('lens','망원경',180,142,'lens')],
  settings:({screen,lens})=>({lamp:Math.max(0,Math.min(1,(Math.abs(screen.y-78)-14)/18)),target:closest(lens,skyTargets,15)}),
  step:(s,c,dt,t)=>({stars:northSky(t*86400/86164).map(([x,y])=>[294+11*x,97+11*y]),spectrum:skySpectrum(c.lamp)}),
  read:(s,c)=>[r('관측 대상',['별','행성','북극성'][c.target]??'—'),
    r('상대 밝기 B / G / R',c.target===0||c.target===1?s.spectrum[c.target?'planet':'star'].map(n=>f(n,2)).join(' / '):'—'),
    r('두 별 간격 기준',c.points.lens.x>=200?f(Math.hypot(c.points.lens.x-s.stars[1][0],c.points.lens.y-s.stars[1][1])/11)+' 배':'—')],
  evidence:(s,c)=>[!c.lamp&&c.target===0,!c.lamp&&c.target===1,closest(c.points.lens,[skyTargets[2]],5)===0],
  hint:'별과 행성 사이를 가림판으로 막고 망원경으로 각각 보세요. 오른쪽 성도에서 주황색 두 별을 화살표 방향으로 다섯 간격 더 연장해 북극성을 찾으세요.',
  draw:(s,c)=>{
    const {screen,lens}=c.points, [a,b]=s.stars, angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    return <>
      <path d="M194 20V180" stroke="#71839e"/>
      <path d="M55 78H127" stroke="#edb864" strokeWidth="17" opacity={c.lamp*.6}/>
      <circle cx="49" cy="78" r="12" fill="#ffdf8e"/>
      <circle cx="132" cy="78" r="10" stroke="white" fill={'hsl(195 40% '+(10+c.lamp*63)+'%)'}/>
      <rect x={screen.x-5} y={screen.y-23} width="10" height="46" fill="#899daa"/>
      <Caption x={49} y={50} color="white">별</Caption><Caption x={132} y={50} color="white">행성</Caption>
      <polyline points={s.stars.map(p=>p.join(',')).join(' ')} stroke="#afc3db" fill="none"/>
      {s.stars.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.5" fill={i<2?'#ffb956':'white'}/>)}
      <path d="M0 0h16m-5 -4l5 4-5 4" transform={'translate('+b.join(' ')+') rotate('+angle*180/Math.PI+')'} fill="none" stroke="#ffb956"/>
      {lens.x>=200&&<line x1={b[0]} y1={b[1]} x2={lens.x} y2={lens.y} stroke="#ffd690" strokeDasharray="2,2"/>}
      <circle cx="294" cy="97" r="3" fill="white"/>
    </>;
  }
});

function PondView({s,c}){
  const water=c.water??90, top=118-water*.42;
  return <><rect x="0" y={top} width="400" height={165-top} fill={'hsl('+ (125+64*s.quality)+' 42% 61%)'}/>
    <circle cx="323" cy="30" r="15" fill="#f0bf55" /><ellipse cx="288" cy="128" rx="28" ry="10" fill="#6f7773"/>
    {Array.from({length:12},(_,i)=><path key={i} d={'M'+(44+i*4)+' 148 q-2 -22 '+(i-6)*2+' -'+Math.min(95,23+s.plant)} stroke="#457e47" fill="none" strokeWidth="3"/>)}
    <g transform={'translate('+s.frogActivity*26+',0)'}><ellipse cx="163" cy={top} rx="14" ry="7" fill="#649543"/><circle cx="173" cy={top-7} r="4" fill="#56833b"/></g>
    <g transform={'translate('+s.snailActivity*32+',0)'}><circle cx="220" cy="131" r={Math.min(15,5+s.animal/2)} fill="#a87748"/><path d="M208 139 h26 l4 -8" fill="none" stroke="#775f42" strokeWidth="4"/></g>
    <ellipse cx="320" cy="149" rx={Math.min(38,s.litter)} ry="5" fill="#805d42"/></>;
}

const pondTargets=(s,c)=>[[323,30],[124,137],[288,128],[68,119],[163+s.frogActivity*26,118-c.water*.42],[220+s.snailActivity*32,131],[320,149]];
function pondModel(s,c,dt){
  const n=Math.max(1,Math.ceil(dt/3600));
  for(let i=0;i<n;i++)s=pondStep(s,c,dt/n);
  return s;
}
function pond(id,roles){
  const targets=roles?[3,5,6]:[0,1,2,3,4,5];
  const names=roles?['갈대 생산','달팽이 섭식','균류 분해']:['햇빛','물','돌','갈대','개구리','달팽이'];
  const target=(s,c)=>closest(c.points.sensor,targets.map(i=>pondTargets(s,c)[i]),23);
  add('ecosystems',id,{
    place:roles?'연못 에너지 이동 모형':'연못 생태 지도',stations:names,speeds:[3600,DAY],
    parts:[part('sensor','센서',214,41,'probe'),part('shade','차광판',165,30,'handle',[48,182,20,61])],
    controls:[range('water','수조 수위 조절기',0,100,90,'%')],
    settings:({shade})=>({light:80-76*overlap(shade,68,47,64,44),path:0,bin:0,bank:0}),
    step:pondModel,
    read:(s,c)=>{
      const i=target(s,c), measurements=roles?[s.production,s.grazed,s.recycled].map(n=>f(n,3)+' g C'):
        [f(c.light)+' %',c.water+' %','비생물',f(s.plant)+' g C',f(s.frogActivity*100)+' %',f(s.snailActivity*100)+' %'];
      return [r('갈대 빛',f(c.light)+' %'),r('측정 대상',i<0?'—':(roles?'':i<3?'비생물 · ':'생물 · ')+names[i]),
        r(!roles&&i>3?'활동 지수':'측정값',measurements[i]??'—')];
    },
    evidence:(s,c)=>targets.map((_,i)=>target(s,c)===i&&(roles?[s.production,s.grazed,s.recycled][i]>.01:i<3||s.production>.01)),
    hint:'차광판을 갈대 위로 옮겨 빛을 바꾸세요. 하루 정도 지난 뒤 센서 끝을 각 대상에 대세요.'+(roles?' 갈색 낙엽층에서 분해량을 재세요.':''),
    draw:(s,c)=><><PondView s={s} c={c}/>
      <rect x={c.points.shade.x-42} y={c.points.shade.y-4} width="84" height="8" fill="#435465"/>
      <ellipse cx="68" cy="108" rx="46" ry="23" fill="#102729" opacity={(80-c.light)/155}/>
      {targets.map(i=>{const [x,y]=pondTargets(s,c)[i];return <circle key={i} cx={x} cy={y} r="16" fill="none" stroke="#13576f" strokeDasharray="1 3"/>;})}
    </>
  });
}
pond('pond-components',false);
pond('pond-roles',true);

const sites=[[71,114],[199,112],[325,114]];
const restoration=['bank','bin','path'];
add('ecosystems','pond-protection',{
  place:'연못 복원 시험장',stations:['관찰길','배수구 관리','자연 물가'],speeds:[DAY,DAY*7],
  parts:[part('bank','수초',292,29),part('bin','거름망',83,29),part('path','나무길',193,29)],
  settings:p=>({water:90,light:80,...Object.fromEntries(restoration.map((key,i)=>[key,overlap(p[key],...sites[i],47,42)]))}),
  step:pondModel,
  read:s=>[r('수질 지수',f(s.quality*100)+' / 100'),r('갈대 생체 탄소',f(s.plant)+' g'),r('소비자 생체 탄소',f(s.animal)+' g')],
  evidence:(s,c)=>restoration.map(key=>c[key]>.5&&s.quality>.38).reverse(),
  hint:'제방, 배수구, 사람들이 다니는 길에 알맞은 구조물을 놓고 며칠 동안 수질의 변화를 관찰하세요.',
  draw:(s,c)=><><PondView s={s} c={c}/>
    {sites.map(([x,y],i)=><g key={i}><rect x={x-29} y={y-16} width="58" height="32" rx="5" fill="#635b50"/>
      <Caption x={x} y={187}>{['제방','배수구','통행로'][i]}</Caption></g>)}
    {restoration.map((key,i)=><rect key={key} x={c.points[key].x-22} y={c.points[key].y-12} width="44" height="24" rx="4" fill={['#73ac53','#78abc9','#c59154'][i]}/>)}
  </>
});

const archive = Array.from({length:60},(_,i)=>climateRecord((i+1)*365*DAY));
add('climate-change','climate-records',{
  place:'60년 가상 기상 기록실',stations:['하루 날씨','앞 30년','뒤 30년'],
  parts:[part('cursor','연도 자',38,140,'ruler',[38,362,140,140])],
  controls:[range('day','일별 기록 탐색',1,365,1,'일')],
  settings:({cursor})=>({index:Math.round((cursor.x-38)*59/324)}),
  step:(s,c)=>({...archive[c.index],weather:climateRecord((c.index*365+c.day-1)*DAY).weather}),
  read:(s,c)=>[r('날짜',(c.index+1)+'년 '+c.day+'일'),r('하루 기온',f(s.weather)+' °C'),
    r('그해까지 30년 평균',s.average===null?'자료 30년 미만':f(s.average,2)+' °C')],
  evidence:(s,c)=>[true,c.index===29,c.index===59],
  hint:'이미 모아 둔 가상 기록이에요. 날짜를 바꾸어 하루 기온을 살핀 뒤 연도 자를 30년과 60년에 맞추어 기후를 비교하세요.',
  draw:(s,c)=><>
    <path d="M38 30V140H362" fill="none" stroke="#334d61"/>
    {[0,29,59].map(i=><Caption key={i} x={38+324*i/59} y={189}>{i+1}년</Caption>)}
    <Caption x={119} y={47}>30년 평균 기온</Caption>
    {[12,13,14,15].map(i=><g key={i}><path d={'M38 '+(130-30*(i-12))+'H362'} stroke="#99b5bd"/>
      <Caption x={18} y={133-30*(i-12)}>{i}°</Caption></g>)}
    <polyline points={archive.slice(29).map((p,i)=>[38+(i+29)*324/59,130-(p.average-12)*30].join(',')).join(' ')}
      stroke="#cb5a46" strokeWidth="3" fill="none"/>
    <path d={'M'+c.points.cursor.x+' 32v108'} stroke="#a76510" strokeWidth="1.5"/>
    {s.average!==null&&<circle cx={c.points.cursor.x} cy={130-(s.average-12)*30} r="4" fill="#b64232"/>}
  </>
});

const carbonSources=['cars','plant','forest'];
add('climate-change','human-activities',{
  place:'탄소 수지 모형',stations:['배출 증가','숲 흡수'],speeds:[YEAR,5*YEAR],
  parts:carbonSources.map((id,i)=>part(id,['교통','산업','숲'][i],92+i*107,149,'none',[48,352,45,153])),
  settings:p=>Object.fromEntries(carbonSources.map((key,i)=>[key,[8,22,10][i]*Math.max(0,Math.min(1,(119-p[key].y)/38))])),
  step:(s,c,dt)=>{
    const n=Math.max(1,Math.ceil(dt/(YEAR/12)));
    for(let i=0;i<n;i++)s=carbonStep(s,c,dt/n);
    return s;
  },
  read:(s,c)=>[r('연간 배출 / 흡수',f(c.cars+c.plant)+' / '+f(c.forest)+' Gt CO₂'),r('대기 CO₂',f(s.ppm,2)+' ppm'),
    r('복사강제력',f(s.flux,3)+' W/m²'),r('기온 편차',f(s.warming,3)+' °C')],
  evidence:(s,c)=>[c.cars+c.plant>c.forest&&s.warming>.005,c.forest>c.cars+c.plant&&s.ppm>180],
  hint:'타일이 초록 구역에 들어간 면적만큼 연간 배출·흡수량이 늘어요. 배출이 클 때와 숲이 더 많이 흡수할 때를 비교하세요. 가상 세계의 단순 모형이에요.',
  draw:(s,c)=><>
    <rect x="25" y="24" width="350" height="76" rx="6" fill="#98cd9c"/>
    <Caption x={200} y={17}>탄소 수지에 포함하는 구역</Caption>
    {carbonSources.map((key,i)=><g key={key} transform={'translate('+c.points[key].x+' '+c.points[key].y+')'}>
      <rect x="-20" y="-19" width="40" height="38" rx="4" fill={['#456481','#76443f','#236a50'][i]}/>
      <Caption x={0} y={3} color="white">{i===2?'−':'+'}{f(c[key],1)}</Caption></g>)}
  </>
});

add('climate-change','climate-impacts',{
  place:'폭염·가뭄·작물 모형',stations:['폭염일수','연못 수심','작물 수확'],speeds:[DAY,30*DAY],
  parts:[part('cloud','비구름',124,36,'none',[54,346,36,36]),part('probe','측정기',346,143,'probe')],
  controls:[range('warming','평균 기온 상승 가정',0,5,0,'°C',.1)],
  settings:({cloud,probe})=>({rain:6*overlap(cloud,103,36,124,20),target:closest(probe,[[345,76],[100,115],[249,112]],43)}),
  step:(s,c,dt)=>{
    const n=Math.max(1,Math.ceil(dt/(DAY/2)));
    for(let i=0;i<n;i++)s=impactStep(s,c,dt/n);
    return s;
  },
  read:(s,c)=>[r('강수 / 증발',f(c.rain)+' / '+f(s.evaporation)+' mm/일'),
    [r('예상 폭염',f(s.hot)+' 일/년'),r('연못 수심',f(s.depth/10)+' cm'),r('수확 지수',f(s.yieldIndex))][c.target]??r('측정기','대상에 대세요')],
  evidence:(s,c)=>[s.hot>67,s.depth<740,s.yieldIndex<96].map((ok,i)=>ok&&c.target===i&&c.warming>=1),
  hint:'평균 기온과 연못 위 구름을 바꾸세요. 기온이 오르고 물이 줄면 어떻게 달라질까요? 기상대, 연못, 작물에 측정기를 대세요.',
  draw:(s,c)=><>
    <rect x="22" y="148" width="358" height="15" fill="#ad9166"/>
    <rect x="31" y={148-s.depth*.075} width="144" height={s.depth*.075} fill="#68a7bd"/>
    <path d="M31 76V148H175V76" fill="none" stroke="#90734e" strokeWidth="3"/>
    <ellipse cx={c.points.cloud.x} cy="36" rx="52" ry="17" fill="#829caf"/>
    <rect x="334" y="66" width="22" height="20" fill="#c1794b"/><Caption x={345} y={121}>기상대</Caption>
    {[216,238,260,282].map(x=><g key={x}><path d={'M'+x+' 148 v-'+s.yieldIndex*.48} stroke="#6c8a48" strokeWidth="3"/>
    <ellipse cx={x} cy={148-s.yieldIndex*.48} rx="5" ry={2+s.yieldIndex*.07} fill="#cfac62"/></g>)}
  </>
});

const recipients=['선택','마지막에 나오는 학생','더운 날의 주민'];
const locations=['선택','빈 교실','마을 산책길'];
const actions=['선택','조명과 기기 끄기','그늘 쉼터 안내'];
function cards(v,save){
  return <fieldset><legend>대상·장소·할 일 실천 카드</legend>{['절전','폭염 대비'].map((name,i)=><div key={name}><strong>{name} </strong>
    {[recipients,locations,actions].map((options,j)=>{const key=i+'-'+j;return <label key={key}>{['대상','장소','할 일'][j]}
      <select value={v.cards?.[key]??0} onChange={e=>save({cards:{...v.cards,[key]:Number(e.target.value)}})}>{options.map((o,k)=><option key={o} value={k}>{o}</option>)}</select></label>;})}</div>)}</fieldset>;
}

const outlets=[[68,63],[149,63]];
add('climate-change','climate-plan',{
  place:'절전과 쉼터 모형',stations:['절전량','그늘 쉼터','실천 카드'],speeds:[3600],extra:cards,
  parts:[part('light','조명',68,63,'plug',[26,181,45,158]),part('device','기기',149,63,'plug',[26,181,45,158]),
    part('roof','차양',347,58,'handle',[226,353,42,113])],
  settings:({light,device,roof})=>{
    const a=closest(light,outlets,10), b=closest(device,outlets,10);
    return {lightOff:a<0,deviceOff:b<0||b===a,shade:Math.max(0,Math.min(1,(68-Math.abs(roof.x-263))/46))};
  },
  step:planStep,
  read:s=>[r('줄인 전력',s.savedPower+' W'),r('줄인 전기에너지',f(s.kwh,4)+' kWh'),r('줄인 CO₂ 추정',f(s.co2,4)+' kg'),r('평균 복사온도',f(s.radiant)+' °C')],
  evidence:(s,c,t,v)=>[s.savedPower===200&&s.kwh>.0001,c.shade>.8&&s.radiant<40,[0,1].every(i=>[0,1,2].every(j=>v.cards?.[i+'-'+j]===i+1))],
  hint:'모형의 두 플러그를 뽑고 절전량을 재세요. 벤치 위로 차양을 옮겨 그늘의 복사온도를 비교하고 실천 카드를 완성하세요.',
  draw:(s,{points:{light,device,roof},lightOff,deviceOff})=><>
    <rect x="22" y="29" width="171" height="147" rx="8" fill="#c7bda6"/>
    {outlets.map(([x,y],i)=><g key={x}><circle cx={x} cy={y} r="13" fill="#fff"/>
      <path d={'M'+(x-6)+' '+(y-7)+'v8m12 0v-8'} stroke="#4b5364" strokeWidth="3"/>
      <line x1={x} y1="136" x2={[light,device][i].x} y2={[light,device][i].y} stroke="#41485a" strokeWidth="2"/></g>)}
    <rect x="130" y="127" width="38" height="26" fill={deviceOff?'#566067':'#83cbd1'}/>
    <circle cx="68" cy="140" r="13" fill={lightOff?'#6d6c61':'#ffdf76'}/>
    <rect x={roof.x-45} y="144" width="90" height="12" rx="6" fill="#809997"/>
    <path d="M240 133h46m-37 0v15m29-15v15" stroke="#794834" strokeWidth="4"/>
    <path d={'M'+(roof.x-45)+' '+roof.y+'l45 -17 45 17Z'} fill="#357461"/>
    <Caption x={263} y={179}>벤치</Caption>
  </>
});
export const secondGrade4MoreLabs = second;
