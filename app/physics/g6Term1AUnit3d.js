export const lessons = {
  indicator: ['지시약으로 세 용액 비교하기', '스포이트 끝을 각 비커 위에 대고 한 방울이 퍼지는 색을 비교하세요.', ['물','식초','베이킹소다 물']],
  carbonate: ['탄산칼슘의 반응', '같은 크기의 조각을 식초와 물에 하나씩 넣고 기포와 질량을 비교하세요.', ['식초','물']],
  mixing: ['두 용액을 섞어 BTB 색 비교하기', '피스톤을 밀어 산성 용액과 염기성 용액을 조금씩 넣으세요. 색이 바뀌면 잠시 멈춰 세 가지 색을 기록하세요.', ['노란색','초록색','파란색']],
  'daily-use': ['얼룩에 맞는 세정제', '왼쪽 식초와 오른쪽 모형 염기성 세제를 옮겨 물때와 기름 얼룩을 닦으세요.', ['물때','기름 얼룩']],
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
  if (q === 'carbonate') {
    const mass=/^([\d.]+) g/.exec(entries[1]);
    const used=mass && Number(mass[1])<2;
    const previousControl=used?entries[1]:value?.previousControl;
    if (used) entries[1]='';
    if (previousControl) return {entries,ready:entries.every(Boolean),previousControl};
  }
  if (q === 'indicator') {
    const agents=entries.map(e=>/^(페놀프탈레인|붉은 양배추) · /.exec(e)?.[1] ?? 'BTB');
    return {entries,ready:entries.every(Boolean) && new Set(agents).size===1};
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
    return {entries,ready:entries.every(Boolean),...(legacyEntries && {legacyEntries})};
  }
  return {entries, ready: entries.every(Boolean)};
}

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
