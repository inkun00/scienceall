import React from 'react';
import { makeLab, part, lens, focus, label, distance, Glyph, reading as r } from './Grade3FirstMore.jsx';
import { DAY, clamp } from '../physics/biology-motion.js';
import { materials, materialTest, couponDepth, surfaceScan, landCells, areaCount, saltDish, coastProfile,
  mudflat, soundPulse, washTimes } from '../physics/materials-earth-sound.js';
import { heatDish, meterIntensity, scanGrid, slideBox } from '../physics/grade3-observations.js';

const names = materials.map(m=>m.name);
const colors = ['#ab7848','#a6dbe0','#575967','#8395a2'];
const objects = ['주걱','병','지우개','집게'];
const water='#a6dfe7';
const example='같은 크기의 시편에 재료별 대표 물성값을 적용해요.';
const rect=(x,y,w,h,fill)=><rect x={x} y={y} width={w} height={h} fill={fill} stroke="#466062" rx="3"/>;
const hit=(a,b,w,h)=>Math.abs(a.x-b.x)<=w && Math.abs(a.y-b.y)<=h;
const marked=(flags,offset=0)=>flags.flatMap((flag,i)=>flag?[offset+i]:[]);
const anchor={x:158,y:100};
const inTank=p=>p.x>=275 && p.y>=68;
const strip=part('시편','',158,100);
const samples=(names,tests)=>names.flatMap(n=>tests.map(t=>n+' · '+t));
function boxPosition(s) {
  const cos=Math.cos(s.angle),sin=Math.sin(s.angle), d=170-180*s.x;
  Object.assign(s.parts.tip,{x:355-195*cos,y:172-195*sin});
  Object.assign(s.parts.box,{x:355-d*cos+16*sin,y:172-d*sin-16*cos});
}
const matter = {
  materials:{title:'부품 분해대',prompt:'시편을 저울에 올려 밀도를 재고 자석을 대 보세요. 물림대에 시편을 놓고 망치로 두드려요.',
    note:example+' 한쪽 끝을 고정한 막대의 진동수와 감쇠를 계산해요.',
    samples:objects,trials:samples(objects,['자석','밀도','두드림']),
    parts:{strip,magnet:part('자석','🧲',47,48),hammer:part('망치','🔨',234,48)},
    replace(s){
      s.struck=null; s.parts.strip={...strip};
      s.attached=s.sample===3 && hit(s.parts.magnet,strip,44,16);
    },
    move(s,id,before){
      const p=s.parts,attached=p.magnet;
      if(id==='magnet' && s.attached) {
        p.strip.x+=attached.x-before.x; p.strip.y+=attached.y-before.y;
        p.strip.x=clamp(p.strip.x,36,364);p.strip.y=clamp(p.strip.y,10,190);
      }
      s.attached=s.sample===3 && hit(attached,p.strip,44,16);
      if(id==='hammer' && hit(p.strip,anchor,10,10) && hit(p.hammer,p.strip,44,16)
         && !hit(before,p.strip,44,16)) s.struck=s.t;
    },
    read(s,held){
      const p=s.parts,m=materialTest(s.sample,0);
      const weigh=held!=='strip' && !s.attached && hit(p.strip,{x:316,y:117},27,14);
      const ring=s.struck!=null,mag=hit(p.strip,p.magnet,44,16);
      return {keys:marked([mag,weigh,ring],3*s.sample),readings:[r('재료',m.name),
        r('자석',mag?(m.magnetic?'붙음':'붙지 않음'):'멀리 있음'),
        ...(weigh?[r('시편 15 cm³',m.massG,' g',2),r('밀도',m.density/1000,' g/cm³',2)]:[]),
        ...(ring?[r('진동수',m.frequency,' Hz',0),r('진폭',100*Math.exp(-m.damping*(s.t-s.struck)),' %')]:[])]};},
    draw(s){const p=s.parts.strip; return <>{rect(111,84,20,46,'#638793')}{label(158,146,'물림대')}
      {rect(269,124,94,28,'#dbcfb5')}{label(316,138,'저울')}
      {rect(p.x-36,p.y-8,72,16,colors[s.sample])}</>;}
  },
  properties:{title:'재료 시험대',prompt:'시편에 빛을 비추고 못 끝으로 문질러요. 물림대에 놓고 오른쪽 끝에 추를 올려요. 수조 안에서 놓고 관찰해요.',
    note:example+' 물속에서는 중력·부력과 속도에 비례하는 저항을 적용해요.',
    samples:names,trials:samples(names,['빛 통과','굽힘','뜨고 가라앉기','긁힘']),
    parts:{strip,lamp:part('손전등','🔦',47,43),load:part('추','⚓',126,43),nail:part('못','🔩',201,43)},
    replace(s){s.released=null; s.scratch=false; s.parts.strip={...strip};},
    move(s,id,before){const p=s.parts;
      if(id==='strip')s.released=null;
      if(id==='nail' && hit(p.nail,p.strip,36,12) && hit(before,p.strip,36,12)
        && p.nail.x!==before.x)s.scratch=true;
    },
    release(s,id){const p=s.parts.strip;
      if(id==='strip' && inTank(p)){
        p.x=clamp(p.x,302,351); s.released=s.t;
        s.depth=clamp((p.y-68)/500,.006,.22);
        p.y=68+s.depth*500;
      }
    },
    advance(s,dt,held){if(s.released!=null && held!=='strip')
      s.parts.strip.y=68+500*couponDepth(s.sample,s.t+dt-s.released,s.depth);},
    read(s){
      const p=s.parts,a=p.strip,m=materialTest(s.sample,4);
      const light=distance(p.lamp,a.x,a.y)<45;
      const load=hit(a,anchor,10,10) && hit(p.load,a,36,16);
      const arm=clamp((p.load.x-a.x+36)/72,0,1);
      const bend=load ? m.bend*arm**2*(3-arm)/2 : 0;
      const wet=s.released!=null;
      const settled=wet && Math.abs(couponDepth(s.sample,100)-((a.y-68)/500))<.0001;
      return {bend,light,keys:marked([light,load&&arm>.5,settled,s.scratch],4*s.sample),
        readings:[r('시편',m.name),r('빛 통과',light?m.light+' %':'—'),
          r('끝의 휨',bend*1e3,' mm',5),r('못 자국',s.scratch?(m.scratch?'있음':'없음'):'—'),
          ...(wet?[r('깊이',(a.y-68)/5,' cm'),r('물속 움직임',settled?(m.buoyancy>0?'뜸':'가라앉음'):'이동 중')]:[])]};
    },
    draw(s,{bend,light}){const p=s.parts.strip;
      return <>{rect(264,68,125,116,water)}{label(327,46,'수조')}{label(158,148,'물림대 · 추 0.05 N')}
        {rect(111,84,20,45,'#638793')}
        {light && <circle cx={p.x} cy={p.y} r="43" fill="#ffe37a88"/>}
        <path d={`M${p.x-36} ${p.y}q36 0 72 ${720*bend}`} stroke={colors[s.sample]} strokeWidth="10" fill="none"/>
        {s.scratch && materialTest(s.sample,0).scratch && <path d={`M${p.x-19} ${p.y}h16`} stroke="white"/>}</>;}
  },
  design:{title:'표본 상자 조립과 경사 시험',prompt:'유리와 나무 조각을 창과 틀 자리에 놓아요. 판 왼쪽 끝을 들고 상자를 판 위로 끌어 놓아요. 같은 경사에서 받침을 바꾸어 보세요.',
    note:example+' 판을 천천히 기울이는 조건이에요. 판을 따라 중력과 마찰이 작용해요.',
    samples:names.map(n=>n+' 받침'), trials:['투명창','단단한 틀','나무 받침 이동','고무 받침 정지'],
    parts:{pane:part('유리판','',37,48),wood:part('나무판','',100,48),
      tip:part('경사판 끝','',160,172),box:part('표본 상자','',194,156)},
    initial:{x:.05,v:0,angle:0},
    replace(s){s.v=0; s.x=.05; boxPosition(s);},
    move(s,id){
      const p=s.parts[id];
      if(id==='tip') s.angle=clamp(Math.atan2(172-p.y,355-p.x),0,.9);
      if(id==='box'){s.v=0;s.x=clamp((170-(355-p.x)*Math.cos(s.angle)-(172-p.y)*Math.sin(s.angle))/180,0,.8);}
      boxPosition(s);
    },
    release(s){boxPosition(s);},
    advance(s,dt,held){if(held!=='box')slideBox(s,dt,s.angle);boxPosition(s);},
    read(s,held){const pane=distance(s.parts.pane,37,118)<25, wood=distance(s.parts.wood,100,118)<25;
      const trial=held!=='box' && Math.tan(s.angle)>.42 && Math.tan(s.angle)<=.86;
      return {pane,wood,keys:marked([pane,wood,trial&&s.sample===0&&s.v>0,trial&&s.sample===2&&!s.v&&s.x<.79]),
        readings:[r('경사',s.angle*180/Math.PI,'°'),r('판 위 위치',s.x*100,' cm'),r('속력',s.v,' m/s',2),
          r('마찰 계수',materials[s.sample].friction,'',2),r('창',pane?'빛 90% 통과':'비어 있음'),r('틀',wood?'나무':'비어 있음')]};},
    draw(s,{pane,wood}){const p=s.parts;
      return <>{[37,100].map((x,i)=><g key={x}>{rect(x-25,95,50,46,'#fff')}{label(x,159,i?'틀':'창')}</g>)}
        {rect(p.pane.x-18,p.pane.y-15,36,30,colors[1])}{rect(p.wood.x-18,p.wood.y-15,36,30,colors[0])}
        <line x1={355} y1={172} x2={p.tip.x} y2={p.tip.y} stroke="#4d6170" strokeWidth="6"/>
        <g transform={`translate(${p.box.x} ${p.box.y}) rotate(${s.angle*180/Math.PI})`}>
          {rect(-16,-13,32,26,wood?colors[0]:'#fff')}{pane&&rect(-10,-8,20,12,colors[1])}
          {rect(-16,9,32,4,colors[s.sample])}
        </g></>;}
  }
};

const habitats=['해안 절벽','모래 해변','갯벌'];
const cases=['굴착한 곳','쓰레기가 있는 곳','탐방로 옆'];
const dishes=[118,282], saltNames=['바닷물','개울물'];
const heat=(s,i)=>{
  const p=s.parts.heater,dx=Math.abs(p.x-dishes[i]),dy=Math.abs(p.y-122);
  return 35*clamp((70-dx)/40,0,1)*clamp((18-dy)/14,0,1);
};
const terrainY=x=>168-24*Math.max(0,1-Math.abs(x-113)/113);
const wave=s=>2*(150-s.parts.float.y)/14;
const shore=(s,x)=>coastProfile(s.sample,Math.max(0,x-118)/14,wave(s));
const columns=[90,200,310];
const earth={
  surface:{title:'기압 탐사선',prompt:'탐사선을 하늘 높이 올린 뒤 산과 바다의 표면까지 내려 기압을 비교해요.',
    note:'고도에 따른 표준 대기의 기압이에요.',trials:['대기권','육지','바다'],
    parts:{probe:part('탐사선','🛰️',48,40)},
    move(s){const p=s.parts.probe;p.y=Math.min(p.y,terrainY(p.x));},
    read(s){const p=s.parts.probe, m=surfaceScan(0,(168-p.y)/160);
      const zone=terrainY(p.x)-p.y>1?0:p.x<226?1:2;
      return {keys:zone===0&&m.elevation<1200?[]:[zone],
        readings:[r('탐사 위치',['대기','육지','바다'][zone]),r('고도',m.elevation,' m',0),r('기압',m.pressure,' kPa',2)]};},
    draw(s){return <><path d="M0 200V168L113 144L226 168V200Z" fill="#99bd8c"/>
      <rect x="226" y="168" width="174" height="32" fill={water}/>
      <path d={`M0 ${s.parts.probe.y}h400`} stroke="#8cacba" strokeDasharray="4 3"/>
      {label(113,182,'산')}{label(310,182,'바다')}</>;}
  },
  area:{title:'같은 넓이로 나눈 지구',prompt:'탐사침의 가운데 점으로 칸을 훑어 땅과 바다의 넓이를 비교해요. 같은 칸은 한 번만 세어요.',
    note:'실제 해안선은 단순화했어요. 한 칸은 지표면의 1%예요.',
    trials:['100칸 조사'],parts:{pin:part('탐사침','',65,35)},initial:{cells:{}},
    move(s,id,before){scanGrid(s.cells,before,s.parts.pin);},
    read(s){const m=areaCount(Object.keys(s.cells).map(Number));
      return {keys:m.surveyed===100?[0]:[],readings:[r('육지',m.land,'칸',0),r('바다',m.sea,'칸',0),r('남은 칸',100-m.surveyed,'칸',0)]};},
    draw(s){const p=s.parts.pin;return <>{landCells.map((land,i)=><rect key={i} x={115+i%10*17} y={15+17*Math.floor(i/10)}
      width="17" height="17" stroke="#fff" fill={land?'#56845d':'#307799'} opacity={s.cells[i]?1:.32}/>)}
      {label(329,74,'초록 · 육지')}{label(329,98,'파랑 · 바다')}
      <circle cx={p.x} cy={p.y} r="4" fill="#db5716" stroke="#fff"/></>;}
  },
  salt:{title:'두 증발 접시',prompt:'가열기를 각 접시 바닥에 대요. 온도가 오르다가 물이 끓기 시작하면 수면이 내려가요. 물이 마른 뒤 남은 결정을 비교해요.',
    note:'물 100 g과 실온 20 °C를 가정해요. 접촉 면적으로 가열량을 계산해요. 끓기 전의 증발과 끓는점 변화는 생략했어요.',
    parts:{heater:part('가열기','♨️',200,159)},fast:3600,trials:saltNames,
    initial:{dishes:dishes.map(()=>({temp:20,energy:0}))},
    advance(s,dt){s.dishes.forEach((dish,i)=>heatDish(dish,dt,heat(s,i)));},
    read(s){const results=s.dishes.map((dish,i)=>saltDish(i ? .2 : 35,dish.energy,1));
      return {results,keys:marked(results.map(m=>m.water<1e-6)),readings:results.flatMap((m,i)=>[
        r(saltNames[i]+' 온도',m.water<1e-6?'마름':s.dishes[i].temp.toFixed(1)+' °C'),
        r(saltNames[i]+' 열전달',heat(s,i),' W'),r('물 '+(i+1),m.water,' g',3),r('결정 '+(i+1),m.crystals,' g',3)])};},
    draw(s,{results}){const p=s.parts.heater;return <>{dishes.map((x,i)=>{const m=results[i];return <g key={i}>
      {label(x,42,saltNames[i])}{rect(x-56,60,112,56,'#e6eef1')}
      <rect x={x-54} y={114-m.water/2} height={m.water/2} width="108" fill={water}/>
      <rect x={x-54} y={114-m.crystals*2} height={m.crystals*2} width="108" fill="#fff"/>
      {rect(x-50,115,100,14,heat(s,i)?'#e88843':'#597381')}</g>;})}
      {rect(p.x-20,p.y-11,40,22,'#fceaac')}</>;}
  },
  coast:{title:'해안 단면 측량',prompt:'높이 측량선을 좌우로 움직여 세 지형을 비교해요. 파도 꼭대기의 부표를 움직여 파고도 바꾸어 보세요.',
    note:'지형을 단순화한 단면이에요. 일정한 주기의 규칙적인 파도를 가정해요.',
    samples:habitats,trials:habitats,parts:{rod:part('높이 측량선','🔻',145,40),float:part('파도 꼭대기','',56,143)},
    move(s,id){const p=s.parts[id];if(id==='float'){p.x=56;p.y=clamp(p.y,129,150);}else p.y=clamp(p.y,16,160);},
    read(s){const x=s.parts.rod.x,m=shore(s,x);
      return {keys:x>=234?[s.sample]:[],readings:[r('해안에서 거리',(x-118)/14,' m'),r('지면 높이',m.height,' m',2),
        r('파고',wave(s),' m',2),r('파도 에너지',m.energy,' J/m²',0)]};},
    draw(s){const x=s.parts.rod.x,dy=s.parts.float.y-150;
      return <><path d={`M0 150q14 ${-2*dy} 28 0Q56 ${150+2*dy} 84 150q17 ${-2*dy} 34 0v50H0Z`} fill={water}/>
        <path d={'M118 200'+Array.from({length:142},(_,i)=>'L'+(118+i*2)+' '+(150-14*shore(s,118+i*2).height)).join('')+'V200Z'}
          fill={['#987c6a','#e1c480','#b7a391'][s.sample]}/>
        <path d={`M${x} 0v175`} stroke="#703e26" strokeDasharray="3 2"/>
        <circle cx={56} cy={150+dy} r="6" fill="#eb6728"/>{label(56,178,'부표')}{label(295,182,habitats[s.sample])}</>;}
  },
  mudflat:{title:'갯벌 관찰',prompt:'관찰경을 세 구역으로 옮기며 밀물과 썰물을 살펴요. 일주일 뒤 세 곳을 다시 비교해요.',
    note:'가상의 세 구역이에요. 조석 주기 12.42시간과 예시 생물 활동 모형을 사용해요.',
    parts:{lens},trials:cases,fast:6*3600,end:7*DAY,
    read(s){const i=focus(s.parts.lens,columns,135),m=mudflat(Math.max(0,i),s.t);
      return {m,keys:s.t>=7*DAY?[i]:[],readings:[r('평균 대비 수위',m.tide,' m',2),
        r('구역',cases[i]??'—'),r('활동 지수',i<0?'—':m.activity.toFixed(2))]};},
    draw(s,{m}){return <>{rect(0,132,400,68,'#c2ab87')}
      {columns.map((x,i)=><g key={x}><Glyph x={x} y={125}>{['⛏️','🥤','🪧'][i]}</Glyph>
        <Glyph x={x-32} y={136} size={18}>🦀</Glyph>{label(x,179,cases[i])}</g>)}
      <rect x="0" y={120-24*m.tide} width="400" height={34+24*m.tide} fill="#6dc5e081"/></>;}
  }
};

const media=['나무','물','공기','진공'];
const noiseSetup=s=>{
  const p=s.parts, dx=p.meter.x-44, f=(p.wall.x-44)/dx;
  return {felt:distance(p.felt,44,141)<24, closed:f>0 && f<1 && Math.abs(p.wall.y-103-f*(p.meter.y-103))<50,
    d:Math.max(.5,distance(p.meter,44,103)/40)};
};
const sound = {
  medium:{title:'음파 도달 시간',prompt:'받는 센서를 옮겨 거리를 바꿔요. 망치를 발신기에 부딪쳐 네 환경에서 도달 시간을 비교해요.',
    note:'일정한 음속을 가정해요. 도달이 화면 한 프레임보다 빨라도 충돌 순간의 거리로 시간을 계산해요.',
    samples:media,trials:media,parts:{sensor:part('센서','🎙️',340,105),hammer:part('망치','🔨',66,43)},
    replace(s){s.struck=null;},
    move(s,id,before){const p=s.parts;
      if(id==='sensor'){p.sensor.y=105;p.sensor.x=Math.max(92,p.sensor.x);s.struck=null;}
      if(id==='hammer' && distance(before,58,105)>=26 && distance(p.hammer,58,105)<26)s.struck=s.t;
    },
    read(s){
      const active=s.struck!=null,length=(s.parts.sensor.x-58)/24;
      const m=soundPulse(s.sample,active?s.t-s.struck:0,length);
      return {m,keys:active&&(m.arrived||!m.speed)?[s.sample]:[],readings:[
        r('거리',length,' m',2),r('음속',m.speed?m.speed+' m/s':'—'),
        r('도달 시간',!active?'—':!m.speed?'전달되지 않음':m.arrived?(1000*m.arrival).toFixed(2)+' ms':'이동 중')]};
    },
    draw(s,{m}){return <>{rect(58,75,332,60,[colors[0],water,'#d6e3e6','#454e60'][s.sample])}
      <path d={`M58 105h${m.distance*24}`} stroke="#eb9e16" strokeWidth="6"/>
      <Glyph x={58} y={105}>🔔</Glyph>{label(58,156,'발신기')}{label(215,156,media[s.sample])}</>;}
  },
  noise:{title:'소음 측정 부스',prompt:'소음계를 옮겨요. 펠트를 의자 아래 놓고 방음판으로 점선을 가려 차이를 측정해요.',
    note:'소리가 퍼지는 야외를 가정해요. 두 소음원을 한 위치로 보고 펠트와 방음판에 예시 감쇠값을 적용해요.',
    trials:['기본','펠트','펠트와 방음판'],initial:{intensity:1e3,lastMove:0},
    parts:{meter:part('소음계','🎙️',267,103),felt:part('펠트','',146,47),wall:part('방음판','',351,98)},
    move(s){s.lastMove=s.t;},
    advance(s,dt){const {felt,closed,d}=noiseSetup(s);
      s.intensity=meterIntensity(s.intensity,dt,felt,closed,d);},
    read(s){const {felt,closed,d}=noiseSetup(s);
      return {keys:s.t-s.lastMove>.8 ? marked([!felt&&!closed,felt&&!closed,felt&&closed]):[],
        readings:[r('거리',d,' m',2),r('소음',10*Math.log10(s.intensity),' dB'),
          r('의자 아래 펠트',felt?'있음':'없음'),r('방음판',closed?'가림':'열림')]};},
    draw(s){const p=s.parts;
      return <><Glyph x={44} y={84}>📢</Glyph><Glyph x={44} y={118}>🪑</Glyph>
        <line x1="44" y1="103" x2={p.meter.x} y2={p.meter.y} stroke="#8c6950" strokeDasharray="4 3"/>
        {rect(p.felt.x-23,p.felt.y-6,46,12,'#a57770')}{label(p.felt.x,p.felt.y+18,'펠트')}
        {rect(p.wall.x-8,p.wall.y-50,16,100,'#84b1bf')}{label(p.wall.x,p.wall.y+63,'방음판')}</>;}
  }
};

const washSteps=['물 묻히기','비누로 문지르기','헹구기','말리기'];
const stories=['부딪힌 뒤 생긴 멍','병원체 노출','백신 접종'];
const signs=['휴식','안내','도움'];
const health = {
  infection:{title:'건강 사례 관찰',prompt:'관찰경으로 사례 카드를 하나씩 살펴요. 접종 카드는 시간이 지났을 때 다시 읽어요.',
    note:'가상 사례를 읽는 활동이에요. 면역 반응의 시점과 크기는 개인과 백신에 따라 달라요.',
    parts:{lens},trials:stories,fast:DAY,end:21*DAY,
    read(s){const i=focus(s.parts.lens,columns,105);
      const text=['충격으로 생긴 외상','감염될 수 있는 상황',s.t<DAY?'접종 당일':'몸이 병원체에 대비하는 반응을 익혀요'];
      return {keys:i===2&&s.t<DAY?[]:[i],readings:[r('사례',stories[i]??'—'),r('관찰',text[i]??'카드 위로 옮겨요')]};},
    draw(){return columns.map((x,i)=><g key={x}>{rect(x-51,71,102,80,'#fff')}
      <Glyph x={x} y={101}>{['🩹','🤧','💉'][i]}</Glyph>{label(x,136,stories[i])}</g>);}
  },
  'community-impact':{title:'축제장 도움 지도',prompt:'휴식 공간은 아픈 친구 가까이, 예방 안내는 입구 가까이, 도움 표지는 도움이 필요한 친구 가까이 놓아요.',
    note:'시설까지의 직선거리를 비교하는 활동이에요. 감염률이나 질병의 경과를 예측하지 않아요.',
    trials:['세 장소 모두 3 m 이내'],parts:{rest:part('휴식 공간','🛋️',200,40),sign:part('예방 안내','📋',310,40),care:part('도움 표지','🤝',90,40)},
    read(s){const d=Object.values(s.parts).map((p,i)=>distance(p,columns[i],127)/12);
      return {keys:d.every(x=>x<=3)?[0]:[],readings:d.map((x,i)=>r(signs[i]+'까지',x,' m'))};},
    draw(s){return Object.values(s.parts).map((p,i)=><g key={i}>
      <line x1={p.x} y1={p.y} x2={columns[i]} y2="127" stroke="#84b1bf" strokeDasharray="3 3"/>
      <Glyph x={columns[i]} y={127}>{['🤒','🚪','🙋'][i]}</Glyph>{label(p.x,p.y+22,signs[i])}
      {label(columns[i],172,['쉬고 싶어요','입구','도와주세요'][i])}</g>);}
  },
  habits:{title:'세면대',prompt:'손을 물줄기에 대고 비누 옆에서 좌우로 30초간 문질러요. 물로 헹군 뒤 수건에 대요.',
    note:'손을 움직인 시간과 물·수건에 닿은 시간을 재는 연습이에요.',
    parts:{hand:part('손','🤲',187,51)},trials:washSteps,initial:{step:0,contact:0,rubUntil:0},
    move(s,id,before){const p=s.parts.hand;
      if(s.step===1 && distance(p,200,120)<38 && distance(before,200,120)<38 && distance(p,before.x,before.y)>.01)
        s.rubUntil=s.t+.2;},
    advance(s,dt,held){const p=s.parts.hand,i=s.step;
      if(i>=4)return;
      const on=[hit(p,{x:83,y:121},18,33),held==='hand'&&distance(p,200,120)<38,hit(p,{x:83,y:121},18,33),hit(p,{x:316,y:120},32,29)];
      if(!on[i])return;
      s.contact+=i===1?clamp(s.rubUntil-s.t,0,dt):dt;
      if(s.contact>=washTimes[i]){s.step++;s.contact=0;}
    },
    read(s){return {keys:s.step?[s.step-1]:[],readings:[r('순서',washSteps[s.step]??'마침'),
      r('동작 시간',s.step===4?'완료':s.contact.toFixed(1)+' / '+washTimes[s.step]+'초')]};},
    draw(s){return <>{rect(77,71,12,84,water)}<Glyph x={80} y={68}>🚰</Glyph><Glyph x={200} y={120}>🧼</Glyph>
      {rect(288,95,56,50,'#f3d493')}{label(83,174,'물')}{label(200,174,'비누')}{label(316,174,'수건')}
      {s.step===1&&s.contact>0&&<Glyph x={s.parts.hand.x+12} y={s.parts.hand.y-12} size={19}>🫧</Glyph>}</>;}
  }
};

export const secondGrade3MoreLabs=Object.fromEntries(
  Object.entries({matter,'earth-sea':earth,sound,health}).flatMap(([unit,labs])=>
    Object.entries(labs).map(([id,spec])=>['g3-2-'+unit+'/'+id,makeLab('g3-2-'+unit,spec)]))
);
