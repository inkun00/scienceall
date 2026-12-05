export const title = '콩팥에서 걸러진 물의 두 길';
export const guideItems = [
  '노란 꼭지를 아래로 끌어 열고 체와 비커에 남은 구슬을 비교하세요.',
  '체는 크기에 따른 여과를 보여 줘요. 큰 빨간 구슬은 혈구, 작은 파란 구슬은 물, 노란 구슬은 작은 노폐물을 나타내요.',
  '체와 꼭지는 물을 골라낼 수 없어요. 다음 단계에서는 콩팥의 세뇨관에서 물이 혈액으로 돌아가는 비율만 바꿔 계산해요.',
  '실제로 걸러진 물 대부분과 영양소 등도 혈액으로 돌아가요. 여기서는 물 8개 중 일부만 돌아가고 노폐물 4개는 모두 오줌에 남는다고 정했어요.',
  '양쪽 콩팥에서 나온 오줌은 각각 오줌관을 따라 방광에 모여요. 나중에 요도를 거쳐 몸 밖으로 나가요.',
]
export function turnTap(s,d) {
  return s.filter==null && s.time===null && Number.isFinite(d) ? {...s,turn:Math.max(0,Math.min(1,d))}:s
}
export const startFilter=s=>s.turn===1 && s.filter==null?{...s,filter:0}:s
export const simulate=(s,gate)=>s.filter===1 && s.time===null ? {...s,...release(drag(s,gate))}:s
export const question = '혈액으로 돌아간 물이 많을수록 방광에 모인 물은 어떻게 달라졌나요? 두 기록의 물 구슬 수로 설명해 보세요.';

export const travel = .54;
const interval = .6;
const transit = 3.8;
export const duration = 7 * interval + transit;
const packet = ['cell', 'water', 'waste', 'water', 'cell', 'water', 'waste', 'water'];
export const particles = [-1, 1].flatMap(side => packet.map((kind, slot) => ({
  side, slot, kind, index: packet.slice(0, slot).filter(k => k === kind).length,
})));

export const initial = () => ({ gate: 0, time: null });
const minimum = travel * .24;
export const aperture = gate => .5 + .25 * gate / travel;
export const resumable = s => Number.isFinite(s?.gate) && Math.abs(s.gate) <= travel &&
  (s.time === null ? s.gate === 0 :
    Math.abs(s.gate) >= minimum && Number.isFinite(s.time) && s.time >= 0 && s.time <= duration);

export function drag(s, offset) {
  if (s.time !== null || !Number.isFinite(offset)) return s;
  return {gate: Math.max(-travel, Math.min(travel, offset)), time: null};
}

export function release(s) {
  if (s.time !== null) return s;
  if (Math.abs(s.gate) < minimum) return initial();
  return { gate: s.gate, time: 0 };
}

export function tick(s, dt) {
  if(s.filter<1 && dt>0 && Number.isFinite(dt))return {...s,filter:Math.min(1,s.filter+dt/3)}
  if (s.time === null || (s.time >= duration && s.drain == null) || !Number.isFinite(dt) || dt <= 0) return s;
  if (s.drain != null) return s.drain === 1 ? s : {...s, drain:Math.min(1,s.drain+dt/2)};
  return {...s, time: Math.min(duration, s.time + dt)};
}

// One packet enters each kidney. The valve changes only how many filtered
// water beads take the return path. Progress along each segment drives the
// actual bead positions and the counts, including during transit.
export const empty = s => s.time === duration && s.drain == null ? {...s,drain:0} : s;

export function route(gate, {kind,index}) {
  if (kind === 'cell') return {path:'vessel', place:index};
  if (kind === 'waste') return {path:'ureter', place:index};
  // Round cumulative flow per kidney, carrying the remainder forward.
  const fraction = aperture(gate);
  const prior = Math.round(index * fraction);
  return Math.round((index+1) * fraction) > prior ?
    {path:'return', place:2+prior} : {path:'ureter', place:2+index-prior};
}

export function locate({ time, gate, drain }, particle) {
  const { slot, kind } = particle;
  const age = time - interval * slot;
  const cell = kind === 'cell';
  const {path} = route(gate, particle);
  if (time === null || age <= 0) return {path, stage:'source', fraction:0};
  if (age < 1) return {path, stage:'inlet', fraction:age};
  if (age < 2 && !cell) return {path, stage:'filter', fraction:age-1};
  const start = cell ? 1 : 2;
  const end = cell ? 2.3 : transit;
  if (age < end) return {path, stage:path, fraction:(age-start)/(end-start)};
  if (path === 'ureter' && drain != null) {
    const fraction = Math.max(0, Math.min(1, 2*drain - (slot*2 + Number(particle.side>0))/16));
    if (fraction>0) return {path,stage:fraction===1?'outside':'urethra',fraction};
  }
  return {path, stage:path === 'ureter' ? 'bladder' : 'blood', fraction:1};
}

export function counts(s) {
  const n = {filteredWater:0, filteredWaste:0, returned:0, cells:0, bladderWater:0, bladderWaste:0, outWater:0, outWaste:0, movingWater:0, movingWaste:0};
  for (const p of particles) {
    const {stage} = locate(s,p);
    if (stage === 'source' || stage === 'inlet') continue;
    if (p.kind === 'water') n.filteredWater++;
    if (p.kind === 'waste') n.filteredWaste++;
    if (stage === 'blood') n[p.kind === 'cell' ? 'cells' : 'returned']++;
    if (stage === 'outside') n[p.kind === 'water' ? 'outWater' : 'outWaste']++;
    if (stage === 'urethra') n[p.kind === 'water' ? 'movingWater' : 'movingWaste']++;
    if (stage === 'bladder') n[p.kind === 'water' ? 'bladderWater' : 'bladderWaste']++;
  }
  return n;
}

export function valid(o) {
  return resumable({gate:o?.gate, time:duration}) &&
    o.filteredWater === 8 && o.filteredWaste === 4 && o.cells === 4 &&
    o.returned === 2*Math.round(4*aperture(o.gate)) &&
    o.bladderWater === o.filteredWater - o.returned && o.bladderWaste === o.filteredWaste &&
    o.outWater === o.bladderWater && o.outWaste === o.bladderWaste;
}

export function save(s) {
  if (s?.filter!=null && (s.filter!==1 || s.turn!==1))return null
  if (s?.drain !== 1 || s.time !== duration || !resumable(s)) return null;
  const {filteredWater,filteredWaste,returned,cells,bladderWater,bladderWaste} = counts({...s,drain:null});
  const {outWater,outWaste} = counts(s);
  const result = {gate:s.gate,filteredWater,filteredWaste,returned,cells,bladderWater,bladderWaste,outWater,outWaste};
  return valid(result) ? result : null;
}

export const compare = (a,b) => valid(a) && valid(b) && a.returned !== b.returned;
export const describe = o => `재흡수 모의 계산 · 혈액에 혈구 4, 물 ${o.returned} · 방광을 거쳐 몸 밖으로 물 ${o.outWater}, 노폐물 ${o.outWaste}개`;

export function reading(s) {
  if(s.filter===1 && s.time===null)return '체에 혈구 4개 · 비커에 물 8개와 노폐물 4개'
  if (s.time === null) return '모형 구슬 · 물 8개 · 노폐물 4개 · 혈구 4개';
  const n = counts(s);
  return `모의 계산 · 물 / 노폐물(개) · 걸러짐 ${n.filteredWater} / ${n.filteredWaste} · 혈액으로 ${n.returned} / 0 · 방광 ${n.bladderWater} / ${n.bladderWaste} · 몸 밖 ${n.outWater} / ${n.outWaste}`;
}

export function hint(s) {
  if(s.filter===1 && s.time===null)return '비커 안에 두 색이 섞여 있어요. 다음은 재흡수 모의 계산이에요. 물이 돌아갈 비율을 고르세요.'
  if(s.filter<1)return '어떤 크기의 구슬이 체를 통과하나요?'
  if (s.time === null) return guideItems[0];
  if (s.time < duration) return '콩팥에서 혈액으로 돌아간 물과 오줌관을 지나 방광에 모이는 물의 수를 보세요.';
  if (s.drain == null) return '방광의 물과 노폐물을 세고 방광 비우기를 누르세요.';
  return s.drain < 1 ? '요도를 지나 몸 밖으로 나가요.' : '방광을 거쳐 나간 물과 노폐물을 기록하세요.';
}
