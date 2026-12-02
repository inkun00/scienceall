import React from 'react';
import { makeLab, Glyph, Scale, reading as r } from './Grade3FirstMore.jsx';
import { DAY, clamp } from '../physics/biology-motion.js';
import { materials, materialTest, couponDepth, incline, surfaceScan, landCells, areaCount, saltDish, coastProfile,
  mudflat, soundPulse, noiseMeter, protection, community, handwash, washTimes } from '../physics/materials-earth-sound.js';

const fixed = seconds => () => seconds;
const colors = ['#ab7848','#a6dbe0','#575967','#8395a2'];
const objects = ['주걱','병','지우개','집게'];
const instruments = ['손전등','굽힘 추','수조 집게','긁힘 못'];
const tests = ['빛 통과','굽힘','뜨고 가라앉기','긁힘'];
function strip(x,y,i) {
  return <rect x={x} y={y} width="115" height="18" rx="3" fill={colors[i]} stroke="#49595d"/>;
}
const matter = {
  materials:{title:'부품 분해대',prompt:'각 물체를 자석으로 검사하고 밀도와 두드림 소리를 재어 재료표를 붙여요.',
    trials:objects.flatMap(name=>['자석','밀도','두드림'].map(test=>name+' · '+test)),
    tool:i=>['막대자석','밀도 저울','두드림 망치'][i%3],requiresPrevious:i=>i%3!==0,
    duration:fixed(1),sample(i,s,t){
      const m=materialTest(Math.floor(i/3),t), k=i%3;
      const readings=k===0?[r('자석 반응',t<.5?'접근 중':m.magnetic?'붙음':'붙지 않음')]:
        k===1?[r('같은 재료 시편 질량',m.massG,' g',2),r('시편 부피',15,' cm³',0),r('밀도',m.density/1000,' g/cm³',2)]:
        [r('시편 진동수',m.frequency,' Hz',0),r('남은 진동 크기',Math.exp(-m.damping*t)*100,' %',2)];
      return {...m,readings};},
    draw(i,m,t){const k=i%3;return <><Glyph x={210+(k===0&&m.magnetic?-30*t:0)} y={84} size={68}>{['🥄','🍶','▰','✂'][Math.floor(i/3)]}</Glyph>
      <Glyph x={95+60*t} y={68} size={42}>{['🧲','⚖️','🔨'][k]}</Glyph>
      {k===2&&<path d={'M270 86 '+Array.from({length:80},(_,n)=>'L'+(270+n*2)+' '+(86+Math.sin(n*.38)*28*m.ringing)).join(' ')} stroke="#437785" fill="none"/>}</>;},
    answers:i=>i%3===2?{options:materials.map(m=>m.name),correct:Math.floor(i/3)}:null},
  properties:{title:'네 재료 물성 시험대',prompt:'똑같은 크기의 시편에 같은 도구를 대어 시험표를 채워요.',
    trials:materials.flatMap(m=>tests.map(k=>m.name+' · '+k)),tool:i=>instruments[i%4],duration:fixed(1.5),
    sample(i,s,t){const n=Math.floor(i/4), m=materialTest(n,t);return {...m,depth:couponDepth(n,t),readings:[
      [r('통과한 빛',m.light,' %',0),r('끝 변위',m.bend*1000,' mm',5),r('부력 − 무게',m.buoyancy,' N',3),r('긁힌 자국',t>=1&&m.scratch?'있음':'없음')][i%4],
      r('시편 크기','100 × 25 × 6 mm')]};},
    draw(i,m,t){const n=Math.floor(i/4), k=i%4;
      if(k===0)return <><Glyph x={68} y={80}>🔦</Glyph><path d="M100 80h120" stroke="#e4b730" strokeWidth="12"/>{strip(210,73,n)}
        <path d="M325 80h105" stroke="#e4b730" strokeWidth="12" opacity={m.transmission}/></>;
      if(k===1)return <><rect x="70" y="84" width="50" height="55" fill="#7a8880"/><path d={`M90 78Q210 78 325 ${78+m.bend*4000}`} stroke={colors[n]} strokeWidth="10"/>
        <Glyph x={325} y={54+m.bend*4000} size={32}>⚖️</Glyph></>;
      if(k===2)return <><rect y="53" width="480" height="110" fill="#a5dde3"/>{strip(180,53+m.depth*410-9,n)}</>;
      return <>{strip(160,89,n)}<Glyph x={175+45*t} y={70}>🔩</Glyph>{m.scratch&&<path d={`M175 96h${45*t}`} stroke="#ede4d4" strokeWidth="2"/>}</>;}},
  design:{sharedSetting:true,title:'표본 상자 조립·경사 시험대',prompt:'창과 틀을 검사해 재료를 정하고, 같은 경사에서 맨바닥과 고무 받침을 비교해요.',
    trials:['투명창 끼우기','단단한 틀 끼우기','나무 바닥 시험','고무 받침 시험'],tool:i=>['투과 측정기','굽힘 추','경사판','경사판'][i],
    duration:fixed(2),control:{label:'시험 경사',min:24,max:39,initial:30,unit:'°'},
    sample(i,s,t){const m=materialTest(i===0?1:0,t),slide=incline(i===3?2:0,s,t);
      return {...slide,readings:i===0?[r('창 투과율',m.light,' %')]:i===1?[r('틀의 휨',m.bend*1e6,' μm')]:
        [r('정지 마찰 계수',slide.mu,'',2),r('이동',slide.distance*100,' cm')]};},
    draw(i,m,t,s){if(i<2)return <>{strip(165,85,i===0?1:0)}<Glyph x={100} y={84}>{i?'⚖️':'🔦'}</Glyph></>;
      return <g transform={`translate(85 38) rotate(${s})`}><path d="M0 0h210" stroke="#926f4a" strokeWidth="8"/>
        <rect x={m.distance*200} y="-27" width="40" height="25" fill={i===3?'#4b6155':'#bb8a58'}/></g>;},
    answers:i=>i<2?{options:['유리창','나무 틀','고무 패드'],correct:i}:{options:['미끄러짐','제자리에 있음'],correct:i===2?0:1}}
};

const habitats = ['해안 절벽','모래 해변','갯벌'];
const earth = {
  surface:{title:'지구본·대기층 탐색대',prompt:'탐사선을 보내 공기의 압력과 지표 높이를 기록해요.',
    trials:['대기권','육지','바다'],tool:'고도·기압 탐사선',duration:fixed(2),
    sample(i,s,t){const m=surfaceScan(i,t/2);return {...m,readings:[r('고도',m.elevation,' m',0),r('기압',m.pressure,' kPa'),r('표면',['지표 위 공기','산지','해수면'][i])]};},
    draw(i,m){return <><circle cx="242" cy="213" r="155" fill="#b8e4ee"/><circle cx="242" cy="213" r="126" fill="#5199c2"/>
      <path d="M133 150q30 -60 96 -59l32 25 -37 16 -29 -7 -22 31z" fill="#709e68"/>
      <Glyph x={[242,201,320][i]} y={i===1?97-m.elevation/200:i===2?110:87-m.elevation/130} size={32}>🛰️</Glyph></>;}},
  area:{targetGrid:true,title:'100칸 격자 면적 계측대',prompt:'탐사 자를 각 줄에 놓아 같은 넓이의 열 칸씩 훑고 육지와 바다를 세어요.',
    trials:Array.from({length:10},(_,i)=>(i+1)+'번째 줄'),tool:'격자 탐사 자',duration:fixed(2),
    sample(i,s,t){const cells=Array.from({length:Math.min(10,Math.floor(t*5))},(_,n)=>10*i+n);
      const m=areaCount(cells);return {...m,readings:[r('이 줄 바다',m.sea,'칸',0),r('이 줄 육지',m.land,'칸',0)]};},
    draw(i,m,t,s,aim,records={}){const scanned = landCells.map((_,n)=>n).filter(n=>Math.floor(n/10)===i?n%10<m.surveyed:!!records[Math.floor(n/10)]);
      const sum=areaCount(scanned);return <>{landCells.map((land,n)=><rect key={n} x={62+n%10*21} y={8+Math.floor(n/10)*15} width="20" height="14"
        fill={land?'#b29457':'#479dc5'} opacity={scanned.includes(n)?1:.36}/>)}
        <rect x={61+m.surveyed*21} y={8+i*15} width="3" height="14" fill="#372c30"/>
        <text x="300" y="65">바다 {sum.sea} / 100</text><text x="300" y="95">육지 {sum.land} / 100</text>
        {sum.surveyed===100 && <text x="300" y="125">바다 {sum.sea}%</text>}</>;}},
  salt:{title:'두 증발접시의 잔류 결정',prompt:'각각 100 mL를 취한 두 접시를 같은 열로 말리고 남은 결정을 저울로 비교해요.',
    trials:['바닷물과 개울물'],tool:'증발접시 가열기',speed:3600,duration:()=>saltDish(35,0,10).dryTime,
    sample(i,s,t){const dishes=[35,.2].map(c=>saltDish(c,t,10));return {dishes,readings:[r('남은 물',dishes[0].water,' g'),
      r('바닷물 결정',dishes[0].crystals,' g',3),r('개울물 결정',dishes[1].crystals,' g',3),r('접시당 순열량','10 J/s')]};},
    draw(i,m){return <>{m.dishes.map((d,n)=><g key={n} transform={`translate(${125+n*225} 100)`}>
      <path d="M-75 -35Q-65 22 0 22Q65 22 75 -35" fill="#e6e4d7" stroke="#536b76" strokeWidth="4"/>
      <ellipse cy={12-d.water*.25} rx={8+d.water*.57} ry={d.water*.12} fill="#69bccf"/>
      {Array.from({length:Math.ceil(d.crystals*8)},(_,j)=><rect key={j} x={-16+j%8*4} y={8-Math.floor(j/8)*4} width="4" height="4" fill="#fff" stroke="#9cadac" strokeWidth=".6"/>)}
      <text y="52" textAnchor="middle">{n?'개울물':'바닷물'}</text></g>)}</>;}},
  coast:{title:'해안 지형 탐사대',prompt:'측량 막대로 바다에서 육지 쪽으로 단면을 훑어 높이와 바닥을 기록해요.',
    trials:habitats,tool:'측량 막대',duration:fixed(3),control:{label:'파고',min:.3,max:1.5,step:.1,initial:.8,unit:' m'},
    sample(i,s,t){const x=t*7,m=coastProfile(i,x,s);return {...m,x,readings:[r('높이',m.height,' m',2),r('경사',m.slope,'',3),
      r('파도 에너지',m.energy,' J/m²'),r('바닥',m.grain)]};},
    draw(i,m,t,s){const profile=Array.from({length:43},(_,n)=>(30+n*10)+' '+(125-12*coastProfile(i,n/2,s).height)).join(' L');
      return <><rect y="114" width="480" height="56" fill="#8dcddb"/><path d={'M'+profile+'V160H30Z'} fill="#bd9b6a"/>
        <path d={`M${30+20*m.x} ${125-12*m.height}v-60`} stroke="#9e4b2f" strokeWidth="4"/></>;}},
  mudflat:{title:'서남해 갯벌 현장 탐사대',prompt:'같은 조석 주기에서 굴착, 쓰레기 방치, 탐방로 보전 뒤의 생물 활동을 비교해요.',
    trials:['갯벌 굴착','쓰레기 방치','탐방로로 걷기'],tool:'저서생물 관찰경',duration:fixed(7*DAY),speed:DAY,
    sample(i,s,t){const m=mudflat(i,t);return {...m,readings:[r('조위',m.tide,' m'),r('서식지 회복도',100*m.habitat,' %'),r('활동 지수',100*m.activity,' / 100')]};},
    draw(i,m,t){return <><rect y="90" width="480" height="80" fill="#ab9475"/><rect y={88-m.tide*26} width="480" height={45+m.tide*26} fill="#7abaca" opacity=".7"/>
      {Array.from({length:Math.round(14*m.activity)},(_,n)=><Glyph key={n} x={42+30*n+4*Math.sin(t/3600+n)} y={127+n%2*13} size={23}>🦀</Glyph>)}</>;}}
};

const media = ['나무판','물','공기','진공'];
const sound = {
  medium:{title:'매질 전파 실험실',prompt:'발신기를 놓고 수신기에 처음 도착한 시간을 비교해요. 빠른 펄스는 마지막 위치에 흔적을 남겨요.',
    trials:media,tool:'음파 발신기',duration:fixed(.45),
    sample(i,s,t){const m=soundPulse(i,t,100);return {...m,readings:[r('통로 길이',100,' m',0),r('음속',m.speed,' m/s',0),
      r('첫 신호',m.arrived?(1000*m.arrival).toFixed(2)+' ms':i===3?'전달되지 않음':'이동 중')]};},
    draw(i,m,t){const x=65+3.45*m.distance;return <><rect x="60" y="63" width="355" height="48" fill={['#c2a17b','#9bd5e2','#dce9e5','#404d60'][i]}/>
      <Glyph x={40} y={86} size={30}>📢</Glyph><Glyph x={437} y={86} size={32}>{m.arrived?'🟢':'🎙️'}</Glyph>
      {i!==3&&t>0&&<path d={`M65 88H${x-5}q4 -38 8 0t7 0`} stroke="#24796f" fill="none" strokeWidth="3"/>}<Scale x={65} width={345}/></>;}},
  noise:{sharedSetting:true,title:'방음 부스 소음계 시험실',prompt:'확성기 출력과 의자 패드, 방음창을 바꾸며 2 m 떨어진 옆방의 소음계를 읽어요.',
    trials:['기본 부스','펠트 패드','패드와 방음창'],tool:'소음계',control:{label:'확성기 상대 출력',min:1,max:5,initial:2,unit:'배'},
    duration:fixed(1.5),sample(i,s,t){const m=noiseMeter(s,i>0,i===2,t);return {...m,readings:[r('옆방 소음',m.reading,' dB'),
      r('기본 부스 대비',noiseMeter(s,false,false,t).reading-m.reading,' dB 감소')]};},
    draw(i,m){return <><Glyph x={65} y={90}>📢</Glyph><Glyph x={144} y={98}>🪑</Glyph>
      {i>0&&<rect x="124" y="118" width="43" height="6" fill="#5c7261"/>}{i===2&&<rect x="219" y="20" width="15" height="125" fill="#87b5c5"/>}
      <rect x="277" y="65" width="156" height="30" fill="#dbe3dd"/><rect x="277" y="65" width={clamp((m.reading-30)*3,0,156)} height="30" fill="#56876c"/>
      <text x="278" y="125">{m.reading.toFixed(1)} dB</text></>;}}
};
const washSteps=['물 적시기','비누 거품 문지르기','헹구기','말리기'];
const health = {
  infection:{title:'현미경·백신 모델실',prompt:'상처와 병원체 노출을 구별하고 접종 후 시간이 지나며 모형의 보호 효과가 어떻게 달라지는지 살펴요.',
    trials:['넘어져 생긴 멍','병원체 노출','백신 접종 뒤 노출'],tool:i=>i===2?'항체 관찰경':'현미경',speed:DAY,duration:i=>i===2?21*DAY:1,
    sample(i,s,t){const m=protection(i,t);return {...m,readings:[r('항체 형성 지수',100*m.antibody,' / 100'),
      r('모형 감염 확률',100*m.probability,' %'),r('단서',['부딪힌 부위에 멍','병원체 유입','접종 후 항체 형성'][i])]};},
    draw(i,m){return <><circle cx="240" cy="84" r="74" fill="#f4ddcf" stroke="#64797d" strokeWidth="7"/>
      {i===0?<ellipse cx="240" cy="84" rx="36" ry="19" fill="#a77b99"/>:[0,1,2,3].map(n=><Glyph key={n} x={202+n*24} y={74+n%2*17} size={22}>🦠</Glyph>)}
      {Array.from({length:Math.round(8*m.antibody)},(_,n)=><path key={n} d={`M${197+n*12} 104l4 6 4 -6m-4 6v8`} fill="none" stroke="#406893" strokeWidth="2"/>)}</>;},
    answers:i=>({options:['다쳐서 생긴 외상','감염될 수 있는 상황','항체가 생겨 위험이 줄어듦'],correct:i})},
  'community-impact':{title:'축제장 보건 관리실',prompt:'같은 축제 모형에서 휴식 공간, 예방 안내판, 도움 요청을 존중하는 대응을 차례로 더해요.',
    trials:['지원 전','증상자 휴식 지원','휴식과 안내판','휴식·안내·배려'],tool:i=>['상황 기록판','휴식 공간 표지','예방 안내판','배려 안내 카드'][i],
    duration:fixed(10*DAY),speed:DAY,
    sample(i,s,t){const m=community({rest:i>=1,sign:i>=2,care:i>=3},t);return {...m,readings:[r('유효 재생산수',m.effective,'',2),
      r('모형 예상 증상자',m.cases,'명'),r('공동체 안전 지수',m.safety,' / 100')]};},
    draw(i,m){return <><Glyph x={64} y={68}>🎪</Glyph>
      {Array.from({length:100},(_,n)=><circle key={n} cx={133+n%20*15} cy={50+Math.floor(n/20)*14} r="5"
        fill={n<Math.round(m.cases)?'#b16e47':'#559082'}/>)}<text x="130" y="145">초록 · 건강하게 참여하는 사람</text></>;}},
  habits:{title:'축제장 세면대',prompt:'물을 묻히고 비누로 30초간 문지른 뒤 헹구고 말려요. 손에 남은 모형 입자 수를 관찰해요.',
    trials:washSteps,ordered:true,tool:i=>['수도꼭지','비누','헹굼 수도꼭지','깨끗한 수건'][i],duration:i=>washTimes[i],
    sample(i,s,t){const remaining=handwash(i,t);return {remaining,readings:[r('남은 입자 비율',remaining,' %',2),
      r('단계 시간',t,' / '+washTimes[i]+'초')]};},
    draw(i,m,t){return <><path d="M60 109q35 65 150 20t200 -20" fill="#bfd9df" stroke="#7398a6" strokeWidth="5"/>
      <Glyph x={203+(i===1?6*Math.sin(t*10):0)} y={80} size={72}>✋</Glyph>
      <Glyph x={105} y={47} size={42}>{['🚰','🧼','🚰','▧'][i]}</Glyph>
      {(i===0||i===2)&&<path d="M118 62l15 45m-7 -45 18 45" stroke="#70bdd4" strokeWidth="4"/>}
      {Array.from({length:Math.ceil(35*m.remaining/100)},(_,n)=><circle key={n} cx={190+n%6*5} cy={69+Math.floor(n/6)*5} r="2" fill="#876b5d"/>)}
      {i===1&&Array.from({length:Math.min(17,Math.floor(t))},(_,n)=><circle key={n} cx={220+n%4*7} cy={60+Math.floor(n/4)*9} r="6" fill="white" opacity=".8"/>)}</>;}}
};
export const secondGrade3MoreLabs = {
  'g3-2-matter/materials': makeLab('g3-2-matter', matter.materials),
  'g3-2-matter/properties': makeLab('g3-2-matter', matter.properties),
  'g3-2-matter/design': makeLab('g3-2-matter', matter.design),
  'g3-2-earth-sea/surface': makeLab('g3-2-earth-sea', earth.surface),
  'g3-2-earth-sea/area': makeLab('g3-2-earth-sea', earth.area),
  'g3-2-earth-sea/salt': makeLab('g3-2-earth-sea', earth.salt),
  'g3-2-earth-sea/coast': makeLab('g3-2-earth-sea', earth.coast),
  'g3-2-earth-sea/mudflat': makeLab('g3-2-earth-sea', earth.mudflat),
  'g3-2-sound/medium': makeLab('g3-2-sound', sound.medium),
  'g3-2-sound/noise': makeLab('g3-2-sound', sound.noise),
  'g3-2-health/infection': makeLab('g3-2-health', health.infection),
  'g3-2-health/community-impact': makeLab('g3-2-health', health['community-impact']),
  'g3-2-health/habits': makeLab('g3-2-health', health.habits),
};
