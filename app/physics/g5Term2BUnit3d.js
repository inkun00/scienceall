export const terrains = [
  {name:'남향 평지', x:-.94, top:.16, sunlight:850, wind:4},
  {name:'해안 언덕', x:0, top:.29, sunlight:720, wind:9},
  {name:'그늘 계곡', x:.94, top:.135, sunlight:130, wind:2},
];
export const baths = [10, 25, 55];
export const lessons = {
  thermometer:['세 비커의 온도 재기','온도계를 각 비커에 담그고 눈높이에서 액체 기둥이 멈추는 눈금을 읽으세요.',['찬물','미지근한 물','따뜻한 물']],
  contact:['두 물통을 붙이면 온도는 어떻게 변할까?','잡을 높이를 낮춰 붉은 물통을 파란 물통 옆면에 밀어 붙이세요. 두 온도의 차이가 1.5 °C보다 작아지면 마지막 관찰을 기록해요.',['처음 온도','접촉 후','온도가 가까워졌을 때']],
  conduction:['막대를 따라가는 열','집게와 탐침을 서로 다른 칸에 놓으세요. 두 막대에서 집게와 탐침의 칸 번호를 각각 맞춰 모형 5초 뒤의 온도를 비교해요.',['구리 · 비교','나무 · 비교']],
  'heat-paths':['대류와 복사','수조 아래에 가열판을 놓으세요. 열등 스위치를 눌러 가림판이 없을 때와 불투명 가림판으로 완전히 가렸을 때의 온도를 비교하세요. 두 번 모두 검은 판을 충분히 식힌 뒤 시작하세요.',['대류','복사 · 열린 길','복사 · 가린 길']],
  insulation:['컵의 보온 성능','오른쪽 컵에 띠와 뚜껑을 하나씩 끼우세요. 펌프를 눌러 두 컵에 같은 온도의 물을 새로 채워 5분간 비교해요.',['그대로','단열 띠','뚜껑','띠와 뚜껑']],
  'resource-stocks':['같은 출력으로 발전하기','빨간 플러그를 두 단자에 번갈아 꽂아요. 다이얼을 20 W에 맞춰 각각 모형 10분간 발전해요. 낮과 밤에 차이가 있나요?',['화석연료','태양광']],
  'renewable-site':['발전기를 놓을 자리','세 지형에 두 발전기를 놓아요. 낮에 기본 풍속과 해를 향한 판으로 비교해요. 다이얼로 풍속을 바꾸거나 발전판을 돌려 보세요.', ['태양광','풍력'].flatMap(k=>terrains.map(t=>k+' · '+t.name))],
  reuse:['상자 열 개 준비하기','왼쪽 투입대에 통을 올려요. 한 주문은 새 목재로만, 다른 주문은 상자 여섯 개를 다시 써서 채워요. 통을 바꾸려면 먼저 들어 내요.',['모두 새 목재','상자 6개 재사용']],
  'efficient-home':['같은 밝기의 두 전구','두 전구를 소켓에 놓고, 전구를 잡고 오른쪽으로 돌려 끝까지 조여요. 가운데 전원 단추를 눌러 두 전구가 함께 빛낸 모형 한 시간을 비교해요.',['LED','백열전구']],
};
export const resourceNotes={
  'resource-stocks':'실험 1초는 모형 2분이에요. 연료 1 g으로 전기 10,000 J을 얻는다고 가정해요. 연료는 이 시간 안에 새로 생기지 않아요. 햇빛은 저장된 양이 아니라 낮에 들어오는 빛이에요. 다이얼을 좌우로 밀어 부하를 바꿔요. 전원을 바꾸거나 출력을 바꾸면 10분 측정은 다시 시작하고 누적 발전량은 남아요.',
  'renewable-site':'햇빛을 전기로 바꾸는 판의 넓이는 0.4 m², 효율은 18%예요. 그늘과 방향에 따라 판에 닿는 빛이 달라져요. 정면풍을 받는 풍력 모형은 2 m/s부터 발전하고 10 m/s까지 풍속의 세제곱에 비례해요. 이후 출력이 일정하고 25 m/s부터 멈춰요. 낮과 밤의 풍속은 예시예요. 실제 위치를 정하려면 여러 날 조사해야 해요.',
  reuse:'멀쩡한 상자를 그대로 다시 쓰는 것은 재사용이에요. 재활용은 물건을 원료로 가공해 다시 쓰는 방법도 포함해요. 주문마다 목재 20단위와 상자 6개로 시작해요. 새 상자 한 개에 목재 2단위를 써요. 제작 시간과 비용은 비교하지 않아요.',
  'efficient-home':'실험 1초는 모형 12분이에요. 전구가 내는 빛의 양(광속)을 각각 800 lm으로 정했어요. 소비 전력(W)에 켠 시간(h)을 곱하면 전력량(Wh)이 나와요. 회로가 각각 연결된 모형이에요. 실제 전구 교체는 보호자에게 맡겨요. 누적 전력량과 두 전구를 함께 켠 1시간의 비교 기록은 달라요. 실제 제품마다 값이 달라요.',
};
// Heat experiment scales. r is the tracer's fraction of the tank's
// cross-sectional AREA. In r = (radius / R)^2 and height / H the stream
// function sin(pi*r) sin(pi*h) has divergence-free velocities and no flow
// through the walls. Expose the components for flux and boundary checks.
export function circulation(r,h) {
  return [-Math.sin(Math.PI*r)*Math.cos(Math.PI*h), Math.cos(Math.PI*r)*Math.sin(Math.PI*h)];
}
const fraction=n=>Math.max(0,Math.min(1,n));
export function heaterInput(offset,height,power){
  const coupling=fraction((.304-offset)/.209)*fraction((.166-height)/.067);
  return coupling*fraction(power);
}
// A spherical sensor's wetted area is proportional to cap height.
// The three water baths are reservoirs. For this trial, the glass at
// their bottom is set 2.5 K closer to room temperature than the liquid.
export const immersion=(bulbY,level=.39,r=.035)=>fraction((level-bulbY+r)/(2*r));
export function sensorStep(current,water,wet,bottom,seconds) {
  const liquid=.95*fraction(wet), air=.82*(1-fraction(wet));
  const target=bottom?water+2.5*Math.sign(22-water):(water*liquid+22*air)/(liquid+air);
  return equilibrate(current,target,liquid+air,seconds);
}
// Rectangular water layers, 0.29 tall. Project their common wetted
// face and normalise by the area of a fully aligned side. A solver
// contact is still required in addition to this geometric bound.
export function commonFace(a,b) {
  const dx=Math.abs(a.x-b.x),dz=Math.abs(a.z-b.z),dy=Math.abs(a.y-b.y);
  if(dx>.480001||dz>.460001||dy>=.29)return 0;
  const width=dx/.48>=dz/.46?.46-dz:.48-dx;
  return Math.max(width-.03,0)*(.29-dy)/(.43*.29);
}
export const fullFace=.43*.29*Math.cbrt(200/(.45*.43*.29))**2; // cm² with 200 mL filling the water layer
export const heatCapacity=200*4.184; // J/K per 200 g tank
// At 1 cm per interval, each clock tick spans 16 times as much
// conduction time. Representative bulk diffusivities (m²/s), not
// conductivities: copper k/(rho*cp) ≈ 1.125e-4, wood ≈ 1.6e-7.
export const rodRate=metal=>(metal?1.125e-4:1.6e-7)*16/.01**2;
export function nextRod(cells,metal,cell,input,seconds,loss=.014) {
  const rate=rodRate(metal);
  return cells.map((t,i)=>{
    if(i===cell)return input;
    const laplacian=(cells[i-1]??t)+(cells[i+1]??t)-2*t;
    return t+seconds*(rate*laplacian-loss*(t-22));
  });
}
export const lossPerMinute=(wrap,lid)=>.057*(wrap?.32:1)+(lid?0:.043);
export const cupVolume=200;
export const latentEstimate=2350; // J/g at warm cup temperatures
export function heatEntry(q,i,label) {
  if(!label)return false;
  if(q==='thermometer')return label===baths[i].toFixed(1)+' °C';
  if(q==='contact'){
    if(i===0)return label==='60.0 °C / 15.0 °C';
    const match=/^(\d+\.\d) °C \/ (\d+\.\d) °C · 접촉 · 총 접촉 (\d+\.\d\d)초/.exec(label);
    if(!match)return false;
    const [,hot,cold,seconds]=match.map(Number);
    return seconds>0&&hot<=60&&cold>=20&&hot>=cold&&hot+cold<=75.1&&cold<=37.6&&
      (i===1||hot-cold<=1.6000001);
  }
  if(q==='insulation'){
    const sample=/^(.*?) · 모형 5\.0분 · 기준 (\d+\.\d) °C \/ 실험 (\d+\.\d) °C$/.exec(label);
    return sample&&sample[1]===lessons.insulation[2][i]&&Math.abs(Number(sample[2])-cooling(5,false,false))<.08&&
      Math.abs(Number(sample[3])-cooling(5,i&1,i&2))<.08;
  }
  if(q==='heat-paths'){
    if(!i)return label==='대류'||label==='중심에서 상승 · 벽을 따라 하강';
    const sample=/^(\d+\.\d) °C · 모형 4초$/.exec(label);
    // The start is within 0.1 K of ambient. The screen can be one percent
    // off the edge, so compare to the limits of the same ray bundle.
    const reference=equilibrate(22,22+(i===1?38:38*.08),.55,4);
    return sample&&Math.abs(Number(sample[1])-reference)<.42;
  }
  return false;
}
export const heatNotes={
  thermometer:'빨간 구부가 일부만 잠겨도 눈금이 움직여요. 비커 바닥 유리에는 물보다 실온에 2.5 °C 가까운 값을 설정했어요. 바닥에 닿으면 그 온도의 영향을 받아요.',
  contact:'각 통의 물은 200 g이에요. 맞닿은 면이 넓을수록 열이 빠르게 전달돼요. 열량은 접촉면을 건너간 에너지만 더한 값이고 각 통에서 실내로도 열이 조금 이동해요.',
  conduction:'칸 간격은 1 cm, 시계 1초는 열이 퍼지는 시간 16초예요. 주황빛은 온도 표시예요. 왁스가 46 °C에서 녹는다고 정했어요. 같은 위치의 80 °C 집게와 같은 위치의 탐침으로 비교해요.',
  'heat-paths':'빨간 점과 파란 점은 수조 속 따뜻한 물과 차가운 물을 따라가요. 불투명 판은 가시광선을 막지만 가열된 판에서 전달되는 열을 포함해 에너지 8%, 유리는 80%가 도달한다고 정했어요.',
  insulation:'펌프로 두 컵에 70 °C 물 200 mL씩을 다시 넣어요. 냉각은 물이 찬 순간부터 모형 5분을 약 7.5초에 보여 줘요. 물의 양이 조금 줄어도 열용량은 일정하다고 가정해요.'
};

export function record(quest,saved) {
  const entries=lessons[quest][2].map((_,i)=>typeof saved?.entries?.[i]==='string' ? saved.entries[i] : '');
  if (heatNotes[quest]&&quest!=='conduction')entries.forEach((value,i)=>{
    if(!heatEntry(quest,i,value))entries[i]='';
  });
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
    Number.isFinite(a.seconds) && a.seconds>=0 && Number.isFinite(a.temperature) && a.temperature>=22 && a.temperature<=80);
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
export function contact(hot,cold,seconds,area=1) {
  const mean=(hot+cold)/2, next=equilibrate(hot,mean,.95*area,seconds);
  return [next,2*mean-next];
}
// Explicit 1D diffusion, insulated far end and a fixed-temperature heat source.
export function conduct(profile,metal,heated,seconds) {
  const rate=rodRate(metal);
  const steps=Math.max(1,Math.ceil(seconds*rate/.45));
  let cells=profile;
  for(let j=0;j<steps;j++) {
    cells=nextRod(cells,metal,heated?0:null,80,seconds/steps,0);
  }
  return cells;
}
export function heatPaths(seconds,shield,heating) {
  const blocked=shield ? .92 : 0;
  return {blocked,speed:heating ? .8*(1-Math.exp(-seconds)) : 0,
    plate:equilibrate(22,22+38*(1-blocked),.55,seconds)};
}
export function cooling(minutes,wrap,lid) {
  return equilibrate(70,22,lossPerMinute(wrap,lid),minutes);
}
export function generator(fossil,seconds,initialFuel=40) {
  seconds=Math.max(0,seconds);
  const joules=fossil ? Math.min(20*seconds,initialFuel*10000) : 20*seconds;
  const fuel=initialFuel-(fossil ? joules/10000 : 0);
  return {fuel,watts:fossil && fuel<=0 ? 0 : 20,wh:joules/3600};
}
// Model microturbine. Solve for the net power coefficient at the
// reference operating point (9 m/s, 56 W). Startup, rated speed and
// safety shutdown are design assumptions, not universal thresholds.
export const rotor={rho:1.2,area:.4,cp:56/(.5*1.2*.4*9**3),start:2,rated:10,stop:25};
export function sitePower(site,wind) {
  if(!wind)return Math.max(0,site.sunlight)*.4*.18;
  const v=site.wind;
  if(v<rotor.start||v>=rotor.stop)return 0;
  return Math.round(1e9*.5*rotor.rho*rotor.area*rotor.cp*Math.min(v,rotor.rated)**3)/1e9;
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
  return {seconds:0,total:0,workJ:0,energyJ:0,load:20,mg:40000,source:-1,
    night:false,turned:false,yaw:0,offset:0,power:false,old:0,made:0};
}

// Energy is conserved across a change of source or load. "total" counts
// active seconds only. At the comparison load each second consumes 2 mg.
export const generationWh=seconds=>20*seconds/3600;
export function generate(t,source,seconds,watts=t.load??20) {
  if(source!==0 && (source!==1 || t.night))source=-1;
  const load=Math.max(5,Math.min(20,Math.round(watts)));
  if(source!==t.source || load!==t.load) {
    t.source=source;t.load=load;t.seconds=0;t.workJ=0;
  }
  if(source<0)return 0;
  const available=source===0?Math.round(t.mg*1e7)*1e-6/load:Infinity;
  const step=Math.max(0,Math.min(seconds,600-t.seconds,available));
  t.seconds+=step;
  t.total+=step;
  t.energyJ+=step*load;
  t.workJ+=step*load;
  if(source===0) {
    t.mg=Math.max(0,t.mg-step*load/10);
    if(t.mg<1e-7)t.mg=0;
  }
  return t.seconds<600 && (source===1 || t.mg>0)?load:0;
}
export function generatorEntry(t) {
  if(t.seconds!==600 || t.source<0 || (t.load??20)!==20)return null;
  const change=t.source?'햇빛 공급 · 연료 사용 0 g':
    '연료 '+((t.mg+1200)/1000).toFixed(3)+' → '+(t.mg/1000).toFixed(3)+' g';
  return '10분 · '+generationWh(t.seconds).toFixed(2)+' Wh · '+change;
}

// The normal and sunlight have the same inclination from zenith at yaw=0.
// Dot product handles every intermediate turn, not only front and back.
export function panelFactor(degrees) {
  const tilt=.38;
  return fraction(Math.cos(tilt)**2+Math.sin(tilt)**2*Math.cos(degrees*Math.PI/180));
}
export function siteReading(i,wind,t) {
  const site=terrains[i], yaw=t.turned?180:t.yaw??0;
  const sunlight=t.night?0:site.sunlight*panelFactor(yaw);
  const speed=Math.max(0,(t.night?[6,3,4][i]:site.wind)+(t.offset??0));
  const watts=sitePower({sunlight,wind:speed},wind);
  const input=wind?speed:sunlight;
  return {input,watts,compare:!t.night && (wind?!(t.offset??0):yaw%360===0),
    label:input.toFixed(0)+(wind?' m/s':' W/m²')+' → '+watts.toFixed(1)+' W'};
}
// Model rotor inertia with a first-order speed response. Display angular
// speeds are slowed for observation. Shut down out of range.
export function rotorStep(previous,speed,seconds) {
  const running=speed>=rotor.start&&speed<rotor.stop;
  return equilibrate(previous,running?1.6*Math.min(rotor.rated,speed):0,running?4:5,seconds);
}
export const threadTurns=2;
export function socketContact(seat,turns) {
  return (seat===0||seat===1)&&turns>=threadTurns;
}
export const socketHeight=turns=>.226-.022*Math.min(threadTurns,Math.max(0,turns));
export function boxSupply({old,made},id) {
  return id==='Used'?6-old:id==='Timber'?10-made:0;
}

export function feedBox(t,id) {
  if(t.old+t.made>=10 || boxSupply(t,id)<=0) return;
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
