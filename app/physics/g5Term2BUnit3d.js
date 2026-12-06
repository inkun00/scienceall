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
  'resource-stocks':['같은 출력으로 발전하기','전선 플러그를 두 발전기 단자에 번갈아 꽂고 10분 발전 후의 자원량을 비교하세요.',['화석연료','태양광']],
  'renewable-site':['발전기를 놓을 자리','태양광 발전판과 풍력 발전기를 세 지형에 놓고 각각의 출력을 읽으세요.', ['태양광','풍력'].flatMap(k=>terrains.map(t=>k+' · '+t.name))],
  reuse:['상자 열 개 준비하기','새 목재 통을 투입구에 놓고 열 개를 만드세요. 다음에는 재사용 상자 통을 넣어 목재 사용량을 비교하세요.',['모두 새 목재','상자 6개 재사용']],
  'efficient-home':['같은 밝기의 두 전구','두 전구를 서로 다른 소켓에 끼우세요. 동시에 켜서 1시간 동안의 전력량을 비교해요.',['LED','백열전구']],
};
export function record(quest,saved) {
  const entries=lessons[quest][2].map((_,i)=>typeof saved?.entries?.[i]==='string' ? saved.entries[i] : '');
  if (quest==='conduction') return conductionRecord(saved,entries);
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
export const cupSeat={x:.65,z:-.24,top:.48,half:[.18,.015,.18]};
export const terrainSeats=terrains.map(({x,top})=>({x,top,z:-.24,half:[.415,.025,.27]}));
export const feet={Lid:[.17,.014,.17],Solar:[.096,.014,.085],Wind:[.074,.014,.074]};
