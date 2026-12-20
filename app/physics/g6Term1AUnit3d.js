export const lessons = {
  indicator: ['지시약으로 세 용액 비교하기', 'BTB나 붉은 양배추 지시약으로 세 비커의 색을 비교해요. 스포이트를 잡고 둘째 손가락을 오른쪽으로 움직이면 한 방울씩 나와요.', ['물','식초','베이킹소다 물']],
  carbonate: ['탄산칼슘의 반응', '같은 크기의 조각을 식초와 물에 하나씩 넣고 기포와 질량을 비교하세요.', ['식초','물']],
  mixing: ['두 용액을 섞어 BTB 색 비교하기', '한쪽 피스톤을 밀고 잠시 멈춰 색을 봐요. 그 양은 그대로 두고 다른 쪽만 더 넣어 색 변화를 비교해요.', ['노란색','초록색','파란색']],
  'daily-use': ['얼룩에 맞는 세정제', '식초 솔과 주방 세제 솔을 옮겨 물때와 기름 얼룩을 닦아요. 젖은 얼룩 위에서 솔을 여러 방향으로 문지르세요.', ['물때','기름 얼룩']],
  acidification: ['두 호수의 산성화 비교', '유입관을 한쪽 호수에 놓고 탐침으로 두 호수를 측정하세요.', ['비교 호수','산성 유입 뒤 시험 호수']],
  'position-time': ['시간에 따른 수레 위치', '수레를 궤도 방향으로 밀면서 놓으세요. 0.25초 간격으로 위치를 기록해요.', ['출발 위치','0.25초 위치','0.50초 위치 · 처음 0.50초 동안의 속력']],
  'speed-gates': ['광센서로 속력 재기', '두 문을 궤도에 떨어뜨려 놓고 바깥쪽에서 수레를 밀어 두 문을 통과시키세요.', ['센서 사이 거리','통과 시간 차','속력']],
  compare: ['두 수레의 빠르기', '두 다이얼로 속력을 정하고 출발판을 들어 올려요. 두 수레가 빠져나갈 때까지 기다려요.', ['0.5초 이동 거리','완주 시간','판정']],
  braking: ['높이와 제동 거리', '안전선을 옮겨 두 비탈에서 차를 놓으세요. 높은 받침 꼭대기에서 출발해도 원뿔을 쓰러뜨리지 않는 위치를 찾아요.', ['낮은 받침','높은 받침','안전선']],
};

const between=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const pairTimes=/^A (\d+\.\d{2}) s \/ B (\d+\.\d{2}) s$/;
const pairDistances=/^A (\d+\.\d) cm \/ B (\d+\.\d) cm$/;
const brakeEntry=/^높이 (\d+\.\d) cm · 진입 (\d+\.\d{2}) m\/s · 정지 (\d+\.\d{2}) m$/;
export function motionEntry(q,i,v){
  if(typeof v!=='string'||!v)return false;
  switch(q){
    case 'position-time': {
      const m=(i<2?/^(-?\d+\.\d) cm$/:/^(-?\d+\.\d) cm · (\d+\.\d) cm\/s$/).exec(v);
      return !!m && between(+m[1],-1,101) && (i<2 || between(+m[2],.1,110));
    }
    case 'speed-gates': {
      const m=[/^(\d+\.\d) cm$/, /^(\d+\.\d{3}) s$/, /^(\d+\.\d) cm\/s$/][i]?.exec(v);
      return !!m&&between(+m[1],[.1,.001,.1][i],[101,180,110][i]);
    }
    case 'compare': {
      if(i===2)return ['같은 빠르기','A가 더 빠름','B가 더 빠름'].includes(v);
      const m=(i===0?pairDistances:pairTimes).exec(v);
      return !!m && m.slice(1).every(n=>between(+n,0.01,i===0?41:15));
    }
    case 'braking': {
      if(i===2){
        const m=/^안전선까지 (\d+\.\d{2}) m 여유$/.exec(v);
        return !!m&&between(+m[1],0,1.6);
      }
      const m=brakeEntry.exec(v);
      return !!m&&between(+m[1],.1,i===0?14.6:32.6)&&between(+m[2],.01,2.6)&&between(+m[3],0,1.66);
    }
    default: return false;
  }
}

// Rounded display readings reopened from a notebook must still agree within
// their last significant digits. Keep the text visible if the set is incomplete.
export function motionEvidence(q,entries){
  if(!entries.every((v,i)=>motionEntry(q,i,v)))return false;
  if(q==='speed-gates'){
    const [d,t,v]=entries.map(parseFloat);
    return Math.abs(d-t*v)<=.051+t*.05+v*.0005;
  }
  if(q==='position-time'){
    const [x0,x1,x2]=entries.map(parseFloat),v=parseFloat(entries[2].split(' · ')[1]);
    const a=Math.abs(x1-x0),b=Math.abs(x2-x1),path=.5*v;
    // Up to 2.5 scene units per second. In one half-second at most
    // one bumper can be reached. Only a reversal can hide extra distance.
    if(a>26.3||b>26.3||path>52.2||path+.226<a+b)return false;
    if(Math.abs(path-(a+b))<=.226 && (x1-x0)*(x2-x1)>=0)return true;
    return [-.21,100.21].some(x=>{
      const first=Math.abs(x-x0)+Math.abs(x-x1),second=Math.abs(x-x1)+Math.abs(x-x2);
      // At 60 Hz the contact turn can fall within one sample interval.
      return (first<26.7&&Math.abs(first+b-path)<3.8) ||
        (second<26.7&&Math.abs(second+a-path)<3.8);
    });
  }
  if(q==='compare'){
    const [,a,b]=pairTimes.exec(entries[1]);
    const travel=pairDistances.exec(entries[0]).slice(1).map(Number);
    const finishes=[+a,+b];
    for(const [i,d] of travel.entries()){
      // Once the motor has accelerated (under 0.2 s), it covers the
      // remaining track at the selected multiple of 10 cm/s.
      const v=(98.6-d)/(finishes[i]-.5);
      const setpoint=Math.round(v/10)*10;
      if(!between(setpoint,10,80)||!between(v,setpoint-2.5,setpoint+2.5)||
        !between(d,setpoint*.5-9,setpoint*.5+.6))return false;
    }
    if((travel[0]-travel[1])*(a-b)>.04)return false;
    if(entries[2]==='같은 빠르기')return Math.abs(a-b)<.010001;
    return entries[2]===(+a<+b?'A가 더 빠름':'B가 더 빠름')&&+a!==+b;
  }
  const [[low,v0,d0],[high,v1,d1]]=entries.slice(0,2).map(e=>brakeEntry.exec(e).slice(1).map(Number));
  if(high<30.8||high<=low||v1<=v0||d1<=d0||d1+parseFloat(entries[2].slice(6))>=1.61)return false;
  // Bound entry by available gravitational energy, allowing a small
  // height error at the joint. Compare stops under one surface only.
  if(v0>Math.sqrt(2*gravity*(low+.6)/100)+.02 ||
     v1>Math.sqrt(2*gravity*(high+.6)/100)+.02 || v1<1.8)return false;
  return [.25,.12].some(mu=>Math.abs(d0-v0*v0/(2*mu*gravity))<.105 &&
    Math.abs(d1-v1*v1/(2*mu*gravity))<.105);
}

export function record(q, value) {
  const entries = lessons[q][2].map((_, i) => typeof value?.entries?.[i] === 'string' ? value.entries[i] : '');
  if (q==='compare') {
    const times=/^A ([\d.]+) s \/ B ([\d.]+) s$/.exec(entries[1]);
    let previousVerdict=value?.previousVerdict;
    if (times && times[1]===times[2] && entries[2] && entries[2]!=='같은 빠르기') {
      previousVerdict=entries[2];entries[2]='같은 빠르기';
    }
    return {entries,ready:motionEvidence(q,entries),...(previousVerdict && {previousVerdict})};
  }
  if (q==='braking') {
    const previousBrake=value?.previousBrake;
    const flatBrake=value?.flatBrake??!entries.some(Boolean);
    return {entries,ready:flatBrake&&motionEvidence(q,entries),flatBrake,
      ...(previousBrake && {previousBrake})};
  }
  if(q==='speed-gates'||q==='position-time')return {entries,ready:motionEvidence(q,entries)};
  const comparable=()=>entries.every((text,i)=>chemistryEntry(q,i,text));
  if (q === 'carbonate') {
    const mass=/^([\d.]+) g/.exec(entries[1]);
    const used=mass && Number(mass[1])<2;
    const previousControl=used?entries[1]:value?.previousControl;
    if (used) entries[1]='';
    return {entries,ready:comparable(),...(previousControl&&{previousControl})};
  }
  if (q === 'indicator') {
    const agents=entries.map(e=>/^(페놀프탈레인|붉은 양배추) · /.exec(e)?.[1] ?? 'BTB');
    return {entries,ready:comparable() && agents[0]!=='페놀프탈레인' && new Set(agents).size===1};
  }
  if (q === 'mixing') {
    // Keep the original readings, but do not count an old overflow as a color.
    const legacyEntries = value?.legacyEntries ?? (entries.some(e=>e.includes('pH')) ? [...entries] : undefined);
    for (const [i,e] of entries.entries()) {
      const doses = /^산 (\d+) · 염기 (\d+) mL · pH /.exec(e);
      if (!doses) continue;
      const a=Number(doses[1]), b=Number(doses[2]);
      entries[i]=a+b>40 ? '' : mixingVolumes(a,b);
    }
    // Compare two different colours at a fixed, nonzero dose of one solution.
    // Keep a completed comparison when more observations replace a colour slot.
    const match = mixingPair(entries) ?? mixingPair(value?.comparison);
    return {entries,ready:Boolean(match),...(match && {comparison:match}),...(legacyEntries && {legacyEntries})};
  }
  return {entries, ready: comparable()};
}

export function mixingPair(entries) {
  if(!Array.isArray(entries)||entries.length!==3)return null;
  const amounts=entries.map((text,i)=>chemistryEntry('mixing',i,text) ? text.match(/\d+/g).map(Number) : null);
  for(let i=0;i<2;i++)for(let j=i+1;j<3;j++){
    if(amounts[i]?.some((v,k)=>v>0 && v===amounts[j]?.[k]))
      return entries.map((text,k)=>k===i||k===j ? text : '');
  }
  return null;
}

export const indicatorRetry=entries=>entries.every(t=>t.startsWith('페놀프탈레인 · ')) ?
  '물과 식초가 모두 무색이라 구별할 수 없어요. BTB나 붉은 양배추 지시약으로 세 용액을 다시 비교해요.' :
  'BTB 또는 붉은 양배추 중 같은 지시약으로 세 용액을 다시 비교해요.';

// Saved evidence must describe the measured condition, including in old
// sessions. Old notes can still be shown without making a comparison valid.
export function chemistryEntry(q,i,text){
  if(typeof text!=='string'||!text)return false;
  switch(q){
    case 'indicator': {
      const [agent,shade]=text.split(' · ');
      if(agent==='페놀프탈레인')return text==='페놀프탈레인 · '+(i===2?'연분홍색':'무색')||
        (i===2 && text==='페놀프탈레인 · 분홍색');
      if(agent==='붉은 양배추')return shade===['보라색','분홍색','청록색'][i]&&text===agent+' · '+shade;
      const expected=indicator(samples[i]).name;
      return text===expected || (agent===expected && /^pH \d+(\.\d+)?$/.test(shade)&&
        text===agent+' · '+shade&&Number(shade.slice(3))===samples[i]);
    }
    case 'carbonate':
      return i?/^2(?:\.0)? g · 기포 없음$/.test(text):/^1\.8 g · CO₂ 발생$/.test(text);
    case 'mixing': {
      const values=/^산성 (\d+) mL · 염기성 (\d+) mL$/.exec(text);
      if(!values)return false;
      const a=Number(values[1]),b=Number(values[2]);
      return a<=25 && b<=25 && a+b>0 && a+b<=40 && indicator(mixingPH(a,b)).index===i;
    }
    case 'daily-use': return text===(i?'주방 세제':'식초')+'로 제거';
    case 'acidification': {
      const pair=/^pH (\d+\.\d\d) · (?:모형 활력|활력 지수) (\d+)$/.exec(text);
      if(!pair)return false;
      const ph=Number(pair[1]),activity=Number(pair[2]);
      return i?ph>=4.69 && ph<=6.50 && Math.abs(activity-(ph-4)*100/3)<1:
        ph===7 && activity===100;
    }
    default:return true;
  }
}

// One graduated pipette charge dispenses twenty nominal 50 µL drops.
export const dropCount=20,dropMl=.05,brushCapacity=1000;
export const indicatorBottles=[-1.211,-.845,-.479];
export const rinseCenter=[1.083,.466];
export const capRest=[0,.108,.382];
export const acidValve=[-.512,.078,.49];
export const limestoneHome=[.432,.13,.495];
export const pipetteAgent=['BTB','페놀프탈레인','붉은 양배추'];
export const dropVolume=count=>count*dropMl;
// Axial compliance of the simulated handle. The first 10 mm take up
// travel in the grip. Contact beyond that compresses a 2 N/m spring.
// The reading is an estimate from the model, never a device pressure.
export const gripForce=(contactY,goalY)=>Math.round(2000*Math.max(0,contactY-goalY-.01))/1000;
export const gasMl=grams=>Math.max(0,grams)*.082057*295.15*1000/44.01;
export const usedVolume=(acid,base)=>({cup:Math.min(40,acid+base),spill:Math.max(0,acid+base-40)});
// A submerged piece held by a hand displaces water but its full weight
// loads the balance only on contact with the pan through the cup.
export function apparentLoad(grams,wet,supported){
  return grams*(supported?1:clamp(wet,0,1)/2.71);
}
// Local brush contact, including the wet fringe around the bristles.
// A wet mark is an elliptical grid of material, not a global progress bar.
export function stainCells() {
  const cells=[];
  for(let x=-6;x<=6;x++)for(let z=-4;z<=4;z++)if((x/6)**2+(z/4)**2<=1)
    cells.push({x:x*.038,z:z*.031,remaining:1});
  return cells;
}
export function scrub(cells,x,z,distance) {
  let total=0;
  for(const cell of cells){
    const reach=Math.hypot(x-cell.x,z-cell.z);
    if(reach<.173)cell.remaining=Math.max(0,cell.remaining-distance*5*clamp((.173-reach)/.055,0,1));
    total+=cell.remaining;
  }
  return total/cells.length;
}
export const transition=(pH,pKa)=>1/(1+10**(pKa-pH));
export const mixingVolumes = (a,b) => `산성 ${a} mL · 염기성 ${b} mL`;
export const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
export const samples = [7,3.1,8.4];
// The probe and historical evidence store quantitative readings. In class
// compare changes in the lake and the model fish's movement.
export function lakeObservation(ph, compact=false) {
  if (ph >= 6.995) return compact?'처음과 비슷':'처음 물과 비슷해요';
  if (ph <= 6.5) return compact?'산성':'산성이 뚜렷해요';
  return compact?'조금 변함':'산성 쪽으로 조금 변했어요';
}
export function chemistryObservation(text) {
  if (!text) return '';
  return text.replace(/^pH ([\d.]+) · (?:모형 활력|활력 지수) (\d+)$/, (_,ph,activity) =>
    lakeObservation(+ph)+' · 물고기 움직임 '+(Number(activity)===100?'처음과 비슷함':'줄어듦'))
    .replace(/ · pH [\d.]+$/, '').replace('CO₂ 발생','기포 발생');
}
export function indicator(pH) {
  if (pH < 6) return {index:0, name:'노란색', color:'#f4ce35'};
  if (pH > 7.6) return {index:2, name:'파란색', color:'#287cdb'};
  return {index:1, name:'초록색', color:'#45ae6a'};
}
// Surface recedes at constant speed. One mole of CaCO3 releases one mole of CO2.
export function carbonate(acidSeconds) {
  const radius = clamp(1-acidSeconds/18,0,1);
  const grams = 2*radius**3;
  return {radius, grams, co2Grams:(2-grams)*44.01/100.09};
}
// Equal 0.01 M strong acid/base at 25 °C, including water autoionization.
function excessPH(excess) {
  const magnitude = -Math.log10((Math.abs(excess)+Math.hypot(excess,2e-7))/2);
  return excess >= 0 ? magnitude : 14-magnitude;
}
export function mixingPH(acidMl,baseMl) {
  const total = acidMl+baseMl;
  return total ? excessPH(.01*(acidMl-baseMl)/total) : null;
}
export const cleans = (tool,stain) => (tool==='vinegar' && stain==='scale') || (tool==='detergent' && stain==='oil');
// Approximate the chalk by its vertical extent and the stain by an ellipse.
export const immersed = (y,half) => clamp((.372-y+half)/(2*half),0,1);
export function wipeSpeed(dx,dz,y,remaining,vx,vz) {
  const scale=Math.sqrt(remaining);
  if (y>.231 || Math.hypot(dx/(.264*scale+.09),dz/(.176*scale+.09))>1) return 0;
  return Math.hypot(vx,vz);
}
export function lake(hours) {
  const pH = excessPH(2e-5 * -Math.expm1(-Math.max(0,hours)/24));
  return {pH, activity:clamp((pH-4)/3,0,1)};
}
export const trackCm = x => (x+1.2)*100/2.4;
export const speed = (start,end,seconds) => seconds>0 ? Math.abs(end-start)/seconds : null;
export function crossing(before,after,gate,startTime,dt) {
  if (before===after) return null;
  const fraction = (gate-before)/(after-before);
  return fraction>0 && fraction<=1 ? startTime+fraction*dt : null;
}
export function gateResult(xA,xB,tA,tB) {
  const distance = Math.abs(trackCm(xA)-trackCm(xB)), seconds=Math.abs(tB-tA);
  return {distance, seconds, speed:speed(0,distance,seconds)};
}
export const faster = (a,b) => Math.abs(a-b)<.01 ? '같은 빠르기' : a<b ? 'A가 더 빠름' : 'B가 더 빠름';
export const gravity=9.81, friction=.25, heights=[.14,.32];
export const braking = (height,mu=friction) => ({speed:Math.sqrt(2*gravity*height), distance:height/mu});
// Integrate a constant braking acceleration, including the fractional final step.
export function brakeStep(v,dt) {
  const moving = Math.min(dt,v/(friction*gravity));
  const next = Math.max(0,v-friction*gravity*moving);
  return {next, average:(v+next)*moving/(2*dt)};
}
