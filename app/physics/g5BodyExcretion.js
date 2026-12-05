export const title = '콩팥에서 걸러진 물의 두 길';
export const guideItems = [
  '노란 덮개를 왼쪽이나 오른쪽으로 밀고 놓으세요. 오른쪽으로 갈수록 물이 혈액으로 돌아가는 길이 넓어져요.',
  '빨간 원반은 혈구(혈액 속 세포)예요. 혈구는 혈관에 남고, 파란 물과 노란 노폐물은 콩팥에서 걸러져요.',
  '물 일부는 다시 혈액으로 돌아가요. 남은 물과 노폐물은 오줌이 되어 각 콩팥의 오줌관을 따라 방광에 모여요. 나중에 요도를 통해 몸 밖으로 나가요.',
  '매번 물 8개와 작은 노폐물 4개가 걸러져요. 결과를 기록하고 덮개를 반대쪽 끝까지 밀어 보세요. 조금만 움직이면 구슬 수가 같을 수 있어요.',
  '콩팥 속 가느다란 관(세뇨관)에서 물이 혈액으로 돌아가요. 덮개는 이 작용만 바꿔요. 약 8초 뒤 방광을 누르면 2초 동안 요도를 통해 나가요.',
  '같은 색 구슬 하나는 같은 양을 뜻해요. 노폐물은 다시 흡수되지 않는 작은 물질 한 종류로 정했어요.',
  '걸러질 물과 노폐물 일부만 구슬로 나타냈어요. 실제 콩팥에서는 걸러진 물 대부분과 영양소 등도 혈액으로 돌아가요. 모형의 덮개, 구슬 수와 이동 속도는 우리 몸과 달라요.',
];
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
  if (s?.drain !== 1 || s.time !== duration || !resumable(s)) return null;
  const {filteredWater,filteredWaste,returned,cells,bladderWater,bladderWaste} = counts({...s,drain:null});
  const {outWater,outWaste} = counts(s);
  const result = {gate:s.gate,filteredWater,filteredWaste,returned,cells,bladderWater,bladderWaste,outWater,outWaste};
  return valid(result) ? result : null;
}

export const compare = (a,b) => valid(a) && valid(b) && a.returned !== b.returned;
export const describe = o => `물길 ${Math.round(aperture(o.gate)*100)}% 열림 · 혈액에 혈구 4, 물 ${o.returned} · 방광을 거쳐 몸 밖으로 물 ${o.outWater}, 노폐물 ${o.outWaste}개`;

export function reading(s) {
  if (s.time === null) return '모형 구슬 · 물 8개 · 노폐물 4개 · 혈구 4개';
  const n = counts(s);
  return `물 / 노폐물(개) · 걸러짐 ${n.filteredWater} / ${n.filteredWaste} · 혈액으로 ${n.returned} / 0 · 방광 ${n.bladderWater} / ${n.bladderWaste} · 몸 밖 ${n.outWater} / ${n.outWaste}`;
}

export function hint(s) {
  if (s.time === null) return guideItems[0];
  if (s.time < duration) return '파란 물 구슬이 두 길로 나뉘어요. 빨간 혈구와 노란 노폐물도 따라가 보세요.';
  if (s.drain == null) return '방광의 물과 노폐물을 세고 방광을 눌러 오줌을 내보내세요.';
  return s.drain < 1 ? '요도를 지나 몸 밖으로 나가요.' : '방광을 거쳐 나간 물과 노폐물을 기록하세요.';
}
