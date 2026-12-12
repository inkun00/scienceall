export const terrains = [
  {name:'남향 평지', x:-.94, top:.16, sunlight:850, wind:4},
  {name:'해안 언덕', x:0, top:.29, sunlight:720, wind:9},
  {name:'그늘 계곡', x:.94, top:.135, sunlight:130, wind:2},
];
export const baths = [10, 25, 55];
export const lessons = {
  thermometer:['세 비커의 온도 재기','온도계를 각 비커에 담그고 눈높이에서 액체 기둥이 멈추는 눈금을 읽으세요.',['찬물','미지근한 물','따뜻한 물']],
  contact:['두 물통을 붙이면 온도는 어떻게 변할까?','잡을 높이를 낮춰 붉은 물통을 파란 물통 옆면에 밀어 붙이세요. 두 온도의 차이가 1.5 °C보다 작아지면 마지막 관찰을 기록해요.',['처음 온도','접촉 후','온도가 가까워졌을 때']],
  conduction:['막대를 따라가는 열','탐침을 먼저 놓고 다른 칸에 집게를 놓으세요. 두 막대에서 집게와 탐침의 칸 번호를 각각 맞춰 모형 5초 뒤의 온도를 비교해요.',['구리 · 비교','나무 · 비교']],
  'heat-paths':['대류와 복사','수조 아래에 가열판을 놓으세요. 열등 스위치를 눌러 가림판이 없을 때와 불투명 가림판으로 완전히 가렸을 때의 온도를 비교하세요. 두 번 모두 검은 판을 충분히 식힌 뒤 시작하세요.',['대류','복사 · 열린 길','복사 · 가린 길']],
  insulation:['컵의 보온 성능','오른쪽 컵에 띠와 뚜껑을 하나씩 끼우세요. 놓을 때마다 두 컵에 같은 온도의 물을 새로 채워 5분간 비교해요.',['그대로','단열 띠','뚜껑','띠와 뚜껑']],
  'resource-stocks':['같은 출력으로 발전하기','빨간 플러그를 왼쪽 연료 단자와 오른쪽 햇빛 단자에 번갈아 꽂으세요. 20 W로 모형 10분간 발전하면 멈춰요. 밤에도 발전할까요?',['화석연료','태양광']],
  'renewable-site':['발전기를 놓을 자리','두 장치를 세 지형에 놓으세요. 낮에 발전판이 해를 향할 때의 출력을 비교해요. 판을 돌리거나 밤 날씨로 바꾸면 어떨까요?', ['태양광','풍력'].flatMap(k=>terrains.map(t=>k+' · '+t.name))],
  reuse:['상자 열 개 준비하기','왼쪽 투입구에 갈색 목재 통을 올려 열 개를 만드세요. 새 주문에서는 초록 통의 상자 여섯 개를 다시 쓰고 목재 통으로 모자란 만큼 만드세요.',['모두 새 목재','상자 6개 재사용']],
  'efficient-home':['같은 밝기의 두 전구','흰 LED와 노란 백열전구를 서로 다른 소켓에 끼우고 가운데 전원 단추를 누르세요. 두 전구가 함께 빛낸 시간이 모형 1시간이 되면 멈춰요.',['LED','백열전구']],
};
export const resourceNotes={
  'resource-stocks':'실험 1초는 모형 2분이에요. 연료 1 g으로 전기 10,000 J을 얻는다고 가정해요. 연료는 이 시간 안에 새로 생기지 않아요. 햇빛은 저장된 양이 아니라 낮에 들어오는 빛이에요. 중간에 끊으면 다음 비교는 0분부터 시작하고 누적 발전량은 남아요.',
  'renewable-site':'햇빛을 전기로 바꾸는 판의 넓이는 0.4 m², 효율은 18%예요. 그늘과 방향에 따라 판에 닿는 빛이 달라져요. 풍력은 이 모형에서 풍속의 세제곱에 비례해요. 낮과 밤의 풍속은 예시예요. 실제 위치를 정하려면 여러 날 조사해야 해요.',
  reuse:'멀쩡한 상자를 그대로 다시 쓰는 것은 재사용이에요. 재활용은 물건을 원료로 가공해 다시 쓰는 방법도 포함해요. 주문마다 목재 20단위와 상자 6개로 시작해요. 새 상자 한 개에 목재 2단위를 써요. 제작 시간과 비용은 비교하지 않아요.',
  'efficient-home':'실험 1초는 모형 12분이에요. 전구가 내는 빛의 양(광속)을 각각 800 lm으로 정했어요. 소비 전력(W)에 켠 시간(h)을 곱하면 전력량(Wh)이 나와요. 전원은 그대로 두고 한 전구씩 끼워도 돼요. 누적 전력량과 두 전구를 함께 켠 1시간의 비교 기록은 달라요. 실제 제품마다 값이 달라요.',
};
export function record(quest,saved) {
  const entries=lessons[quest][2].map((_,i)=>typeof saved?.entries?.[i]==='string' ? saved.entries[i] : '');
  if (quest==='heat-paths') {
    if (saved?.radiationProtocol!==1) entries.fill('',1);
    return {entries,ready:entries.every(Boolean),radiationProtocol:1};
  }
  if (quest==='conduction') return conductionRecord(saved,entries);
  if (resourceNotes[quest]) return resourceRecord(quest,saved,entries);
  return {entries,ready:entries.every(Boolean)};
}
const validCell=i=>Number.isInteger(i)&&i>=0&&i<15;
const comparable=a=>a.fresh===true && a.heating===true && a.seconds===5 &&
  a.initial===22 && a.input===80 && validCell(a.source) && a.source!==a.probe;
export function rodReading(a) {
  const heat=a.source===null?'가열 전':(a.heating?'집게 ':'마지막 집게 ')+(a.source+1)+'번 · 연속 '+
    a.seconds.toFixed(2)+'초'+(a.heating?'':' 후 분리')+(a.fresh?'':' · 재가열');
  return heat+' · 탐침 '+(a.probe+1)+'번 · '+a.temperature.toFixed(1)+'\u00a0°C';
}
function conductionRecord(saved,entries) {
  const legacy=(Array.isArray(saved?.legacy)?saved.legacy:entries).filter(x=>typeof x==='string'&&x);
  const samples=(Array.isArray(saved?.samples)?saved.samples:[]).filter(a=>
    (a?.row===0||a?.row===1) && validCell(a.probe) && (a.source===null||validCell(a.source)) &&
    Number.isFinite(a.seconds) && a.seconds>=0 && Number.isFinite(a.temperature));
  const candidates=samples.filter(comparable);
  const pair=[null,null];
  // Keep a completed comparison even when the learner goes on exploring.
  for (const a of candidates) {
    pair[a.row]=a;
    const match=candidates.find(b=>b.row!==a.row && b.source===a.source && b.probe===a.probe);
    if (match) {pair[1-a.row]=match;break;}
  }
  const ready=!!pair[0] && !!pair[1] && pair[0].source===pair[1].source && pair[0].probe===pair[1].probe;
  return {samples,legacy,entries:pair.map(a=>a?rodReading(a):''),ready};
}
export function equilibrate(initial,target,rate,seconds) {
  return target+(initial-target)*Math.exp(-rate*seconds);
}
export function contact(hot,cold,seconds) {
  const mean=(hot+cold)/2, next=equilibrate(hot,mean,.95,seconds);
  return [next,2*mean-next];
}
// Explicit 1D diffusion, insulated far end and a fixed-temperature heat source.
export function conduct(profile,metal,heated,seconds) {
  const rate=metal ? 18 : .24;
  const steps=Math.max(1,Math.ceil(seconds*rate/.45)), ratio=seconds*rate/steps;
  let cells=profile;
  for(let j=0;j<steps;j++) {
    cells=cells.map((t,i)=>i===0 && heated ? 80 :
      t+ratio*((cells[i-1]??t)+(cells[i+1]??t)-2*t));
  }
  return cells;
}
export function heatPaths(seconds,shield,heating) {
  const blocked=shield ? .92 : 0;
  return {blocked,speed:heating ? .8*(1-Math.exp(-seconds)) : 0,
    plate:equilibrate(22,22+38*(1-blocked),.55,seconds)};
}
export function cooling(minutes,wrap,lid) {
  return equilibrate(70,22,.1*(wrap ? .58 : 1)*(lid ? .57 : 1),minutes);
}
export function generator(fossil,seconds,initialFuel=40) {
  const joules=fossil ? Math.min(20*seconds,initialFuel*10000) : 20*seconds;
  const fuel=initialFuel-(fossil ? joules/10000 : 0);
  return {fuel,watts:fossil && fuel<=0 ? 0 : 20,wh:joules/3600};
}
export function sitePower(site,wind) {
  return wind ? 56*(site.wind/9)**3 : site.sunlight*.4*.18;
}
export function packing(count,reuse) {
  const boxes=Math.min(10,Math.max(0,Math.floor(count))),old=reuse ? Math.min(6,boxes) : 0;
  return {boxes,old,wood:2*(boxes-old),saved:2*old};
}
export function lighting(led,seconds) {
  const watts=led ? 9 : 60;
  return {watts,lumens:800,wh:watts*seconds/3600};
}

export function resourceTrial() {
  return {seconds:0,total:0,mg:40000,source:-1,night:false,turned:false,power:false,old:0,made:0};
}

// 20 J per model second consumes exactly 2 mg. Keep partial runs in the total.
export const generationWh=seconds=>20*seconds/3600;
export function generate(t,source,seconds) {
  if(source===1 && t.night) source=-1;
  if(source!==t.source) {t.source=source;t.seconds=0;}
  if(source<0) return 0;
  const step=Math.max(0,Math.min(seconds,600-t.seconds,source===0?t.mg/2:Infinity));
  t.seconds+=step;
  t.total+=step;
  if(source===0) t.mg-=2*step;
  return t.seconds<600 && (source===1 || t.mg>0)?20:0;
}
export function generatorEntry(t) {
  if(t.seconds!==600 || t.source<0) return null;
  const change=t.source?'햇빛 공급 · 연료 사용 0 g':
    '연료 '+((t.mg+1200)/1000).toFixed(3)+' → '+(t.mg/1000).toFixed(3)+' g';
  return '10분 · '+generationWh(t.seconds).toFixed(2)+' Wh · '+change;
}

// The panel tilts by 0.38 rad. Turning it away doubles the incidence angle.
export function siteReading(i,wind,t) {
  const site=terrains[i];
  const sunlight=t.night?0:site.sunlight*(t.turned?Math.cos(.76):1);
  const speed=t.night?[6,3,4][i]:site.wind;
  const watts=sitePower({sunlight,wind:speed},wind);
  const input=wind?speed:sunlight;
  return {input,watts,compare:!t.night && (wind||!t.turned),
    label:input.toFixed(0)+(wind?' m/s':' W/m²')+' → '+watts.toFixed(1)+' W'};
}

export function feedBox(t,id) {
  if(t.old+t.made>=10) return;
  if(id==='Used' && t.old<6) t.old++;
  if(id==='Timber') t.made++;
}
export function boxEntry({old,made}) {
  if(old+made!==10 || (old!==0 && old!==6)) return null;
  return '재사용 '+old+'개 + 새 상자 '+made+'개 · 목재 '+2*made+'단위';
}
export function lightTime(t,connected,seconds) {
  const slots=Array.isArray(connected)?connected:[connected,connected];
  if(!t.power)return;
  const step=Math.max(0,Math.min(3600-t.seconds,seconds));
  t.lampTime??=[0,0];
  slots.forEach((installed,i)=>{if(installed)t.lampTime[i]+=step;});
  if(slots.every(Boolean))t.seconds+=step;
  if(t.seconds===3600) t.power=false;
}
export function lampEntry(led) {
  const m=lighting(led,3600);
  return '1시간 · '+m.lumens+' lm · '+m.watts+' W · '+m.wh+' Wh';
}

// Keep comparable v1 readings. The former mixed order never checked timber input.
function approvedReading(q,i,text) {
  if(q==='resource-stocks') {
    if(i) return [generatorEntry({source:1,seconds:600}),'10분 · 3.33 Wh · 햇빛 계속 공급'].includes(text);
    const m=/^10분 · 3\.33 Wh · 연료 (\d+\.\d+) → (\d+\.\d+) g$/.exec(text);
    return m && Number(m[1])<=40 && Math.abs(Number(m[1])-Number(m[2])-1.2)<1e-8;
  }
  if(q==='renewable-site') {
    const r=siteReading(i%3,i>=3,{});
    return text===r.label || text===r.watts.toFixed(1)+' W';
  }
  if(q==='reuse') return text===boxEntry({old:i*6,made:10-i*6}) ||
    (!i && text==='상자 10/10개 · 새 목재 20단위 · 절약 0단위');
  return text===lampEntry(!i) || '1시간 · '+text===lampEntry(!i);
}
function resourceRecord(q,saved,entries) {
  const legacy=new Set((Array.isArray(saved?.legacy)?saved.legacy:[]).filter(x=>typeof x==='string'&&x));
  entries.forEach((text,i)=>{
    if(text && !approvedReading(q,i,text)) {legacy.add(text);entries[i]='';}
  });
  return {entries,legacy:[...legacy],ready:entries.every(Boolean)};
}
export const cupSeat={x:.65,z:-.24,top:.48,half:[.18,.015,.18]};
export const terrainSeats=terrains.map(({x,top})=>({x,top,z:-.24,half:[.415,.025,.27]}));
export const feet={Lid:[.17,.014,.17],Solar:[.096,.014,.085],Wind:[.074,.014,.074]};
