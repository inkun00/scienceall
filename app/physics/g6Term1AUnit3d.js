export const lessons = {
  indicator: ['지시약으로 세 용액 비교하기', '지시약 병을 고르고 같은 지시약을 세 비커에 떨어뜨려요. 스포이트를 잡고 둘째 손가락을 오른쪽으로 움직이면 한 방울씩 나와요.', ['물','식초','베이킹소다 물']],
  carbonate: ['탄산칼슘의 반응', '같은 크기의 조각을 식초와 물에 하나씩 넣고 기포와 질량을 비교하세요.', ['식초','물']],
  mixing: ['두 용액을 섞어 BTB 색 비교하기', '피스톤을 밀어 산성 용액과 염기성 용액을 조금씩 넣으세요. 색이 바뀌면 잠시 멈춰 세 가지 색을 기록하세요.', ['노란색','초록색','파란색']],
  'daily-use': ['얼룩에 맞는 세정제', '식초 솔과 주방 세제 솔을 옮겨 물때와 기름 얼룩을 닦아요. 젖은 얼룩 위에서 솔을 여러 방향으로 문지르세요.', ['물때','기름 얼룩']],
  acidification: ['두 호수의 산성화 비교', '유입관을 한쪽 호수에 놓고 탐침으로 두 호수를 측정하세요.', ['비교 호수','산성 유입 뒤 시험 호수']],
  'position-time': ['시간에 따른 수레 위치', '수레를 궤도 방향으로 밀면서 놓으세요. 0.25초 간격으로 위치를 기록해요.', ['출발 위치','0.25초 위치','0.50초 위치와 평균 속력']],
  'speed-gates': ['광센서로 속력 재기', '두 문을 궤도에 떨어뜨려 놓고 바깥쪽에서 수레를 밀어 두 문을 통과시키세요.', ['센서 사이 거리','통과 시간 차','평균 속력']],
  compare: ['두 수레의 빠르기', '두 속력을 정하고 출발판을 위로 올리세요. 다시 달리려면 처음 자리로 돌리세요.', ['0.5초 이동 거리','완주 시간','판정']],
  braking: ['높이와 제동 거리', '출발 높이를 골라 차를 놓으세요. 두 정지 위치를 비교하고 안전선을 옮기세요.', ['낮은 받침','높은 받침','안전선']],
};

export function record(q, value) {
  const entries = lessons[q][2].map((_, i) => typeof value?.entries?.[i] === 'string' ? value.entries[i] : '');
  if (q==='compare') {
    const times=/^A ([\d.]+) s \/ B ([\d.]+) s$/.exec(entries[1]);
    let previousVerdict=value?.previousVerdict;
    if (times && times[1]===times[2] && entries[2] && entries[2]!=='같은 빠르기') {
      previousVerdict=entries[2];entries[2]='같은 빠르기';
    }
    if (previousVerdict) return {entries,ready:entries.every(Boolean),previousVerdict};
  }
  if (q==='braking') {
    const previousBrake=value?.previousBrake;
    return {entries,ready:entries.every(Boolean),flatBrake:value?.flatBrake??!entries.some(Boolean),
      ...(previousBrake && {previousBrake})};
  }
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
    return {entries,ready:comparable() && new Set(agents).size===1};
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
    return {entries,ready:comparable(),...(legacyEntries && {legacyEntries})};
  }
  return {entries, ready: comparable()};
}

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
