export const lessons = {
  indicator: ['세 용액과 BTB 지시약', '스포이트 끝을 각 비커 위에 대고 한 방울이 퍼지는 색을 비교하세요.', ['물','식초','베이킹소다 물']],
  carbonate: ['탄산칼슘의 반응', '같은 크기의 조각을 식초와 물에 하나씩 넣고 기포와 질량을 비교하세요.', ['식초','물']],
  mixing: ['피스톤으로 중화시키기', '손잡이를 아래로 밀어 같은 농도의 산과 염기를 넣으세요. 세 가지 색을 만들어 보세요.', ['산성','중성','염기성']],
  'daily-use': ['얼룩에 맞는 세정제', '왼쪽 식초와 오른쪽 모형 염기성 세제를 옮겨 물때와 기름 얼룩을 닦으세요.', ['물때','기름 얼룩']],
  acidification: ['두 호수의 산성화 비교', '유입관을 오른쪽 시험 호수에 놓고 탐침으로 두 호수를 측정하세요.', ['비교 호수','산성 유입 뒤 시험 호수']],
  'position-time': ['시간에 따른 수레 위치', '수레를 궤도 방향으로 밀면서 놓으세요. 0.25초 간격으로 위치를 기록해요.', ['출발 위치','0.25초 위치','0.50초 위치와 평균 속력']],
  'speed-gates': ['광센서로 속력 재기', '두 문을 궤도에 떨어뜨려 놓고 바깥쪽에서 수레를 밀어 두 문을 통과시키세요.', ['센서 사이 거리','통과 시간 차','평균 속력']],
  compare: ['두 수레의 빠르기', '두 속력을 정하고 출발판을 위로 올리세요. 판을 내리면 다시 준비해요.', ['0.5초 이동 거리','완주 시간','판정']],
  braking: ['높이와 제동 거리', '출발 높이를 골라 차를 놓으세요. 두 정지 위치를 비교하고 안전선을 옮기세요.', ['낮은 받침','높은 받침','안전선']],
};

export function record(q, value) {
  const entries = lessons[q][2].map((_, i) => typeof value?.entries?.[i] === 'string' ? value.entries[i] : '');
  return {entries, ready: entries.every(Boolean)};
}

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
export const faster = (a,b) => Math.abs(a-b)<.0001 ? '같은 빠르기' : a<b ? 'A가 더 빠름' : 'B가 더 빠름';
export const gravity=9.81, friction=.25, heights=[.14,.32];
export const braking = (height,mu=friction) => ({speed:Math.sqrt(2*gravity*height), distance:height/mu});
// Integrate a constant braking acceleration, including the fractional final step.
export function brakeStep(v,dt) {
  const moving = Math.min(dt,v/(friction*gravity));
  const next = Math.max(0,v-friction*gravity*moving);
  return {next, average:(v+next)*moving/(2*dt)};
}
