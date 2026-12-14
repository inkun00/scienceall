import { areaCount, landCells } from './materials-earth-sound.js';

export { areaCount, landCells };
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export const shores = {
  Cliff: ['해식 절벽', '파도가 닿는 가파른 바위 벽', 0.60],
  Beach: ['모래사장', '고운 모래가 넓게 쌓인 곳', 0.20],
  Rocks: ['갯바위', '물가에 울퉁불퉁 드러난 바위', 0.20],
  Pier: ['방파제', '사람이 돌을 쌓아 파도를 막은 곳', 0.22],
};
export const species = { Clam: '조개', Crab: '게', Worm: '갯지렁이' };
export const samples = ['Fresh', 'Salt'];
export const waterNames = { Fresh: '민물', Salt: '바닷물' };
export const surfaceNames = { Land: '육지', Sea: '바다' };

export function nearestSite(x, z, sites, radius) {
  let nearest = null;
  let best = radius;
  for (const [id, px, pz] of sites) {
    const distance = Math.hypot(x - px, z - pz);
    if (distance <= best) { best = distance; nearest = id; }
  }
  return nearest;
}

export function pinwheelAngularSpeed(site, breeze = 1, heading = 0) {
  if (!surfaceNames[site]) return 0;
  // Identical probes in the same breeze. Convert blade-tip speed to radians/s.
  const normal=Math.cos(heading);
  return Math.abs(normal)<1e-6 ? 0 : .60 * clamp(breeze, 0, 2) * normal / .12;
}

export function scanTiles(x, z, radius = 0.15) {
  return landCells.flatMap((_, i) =>
    Math.hypot(x - (0.28 + (i % 10 - 4.5) * 0.12), z - (Math.floor(i / 10) - 4.5) * 0.12) <= radius ? [i] : []);
}

export const sampleMl = 20;
export const density = (sample) => sample === 'Salt' ? 1025 : 1000; // kg/m³

export function evaporate(sample, fraction, ml=sampleMl) {
  const mass = ml * density(sample) / 1000;
  const solute = sample === 'Salt' ? mass * 0.035 : 0;
  const water = (mass - solute) * (1 - clamp(fraction, 0, 1));
  return { water, crystals: Math.max(0, solute - water * 0.36) };
}

// Uniform cross-section approximation. For the egg, use the exact submerged
// fraction of an ellipsoid cut by a horizontal plane.
export function buoyancy(centerY, surfaceY, height, volume, fluidDensity, egg = false) {
  const depth = clamp((surfaceY - centerY) / height + 0.5, 0, 1);
  const fraction = egg ? depth * depth * (3 - 2 * depth) : depth;
  return 9.81 * fluidDensity * volume * fraction;
}

export const hull = { height: 0.17, volume: 0.009, mass: 4.6 };
export const eggModel = { height: 0.20, volume: 4 * Math.PI / 3 * .077 ** 2 * .10, density: 1010 };

export const hydrometerMass = .466;
export function hydrometerLift(y, level, fluidDensity) {
  const bulbHeight = .13;
  const bulbVolume = 4 * Math.PI / 3 * .04 ** 2 * bulbHeight / 2;
  const stemDepth = clamp(level - y - bulbHeight / 2, 0, .22);
  return buoyancy(y, level, bulbHeight, bulbVolume, fluidDensity, true)
    + 9.81 * fluidDensity * Math.PI * .012 ** 2 * stemDepth;
}

export function tideAt(hour) {
  const phase = clamp(hour, 0, 24) * 2 * Math.PI / 12.42;
  const slope = Math.sin(phase);
  const level = 0.42 - 0.26 * Math.cos(phase);
  return { level, cm: Math.round(level * 100), direction: Math.abs(slope) < 1e-5 ? '멈춤' : slope > 0 ? '밀물' : '썰물',
    boatY: level + hull.height * (0.5 - hull.mass / (density('Salt') * hull.volume)) };
}

export function mudflatScore(seen, collected) {
  const biodiversity = Object.keys(species).filter(id => seen.includes(id)).length;
  const cleaned = [0, 1, 2].filter(i => collected.includes(i)).length;
  return { biodiversity, cleaned, ready: biodiversity === 3 && cleaned === 3 };
}

// Fixed volumes, constant effective heating power. Energy is supplied to the
// water alone. Classroom animation compresses 240 seconds to one second.
export function advanceEvaporation(sample, fraction, watts, seconds, ml=sampleMl) {
  if (fraction < 0 || watts <= 0 || seconds <= 0) return fraction;
  if(!(ml>0))return fraction;
  const latentJoules = evaporate(sample,0,ml).water*2257;
  return Math.min(1, fraction + watts * 240 * seconds / latentJoules);
}

// Effective heating neglects the heat capacity of the dish. A displaced
// dish intercepts only the area shared by its base and the circular plate.
export function heatingContact(offset, r=.195, plate=.25) {
  if(offset<=plate-r) return 1;
  if(offset>=plate+r) return 0;
  const a=Math.acos(clamp((offset**2+r*r-plate*plate)/(2*offset*r),-1,1));
  const b=Math.acos(clamp((offset**2+plate*plate-r*r)/(2*offset*plate),-1,1));
  const segment=t=>t-Math.sin(2*t)/2;
  return (r*r*segment(a)+plate*plate*segment(b))/(Math.PI*r*r);
}

export function heatSample(k, temp, fraction, watts, seconds, ml=sampleMl) {
  if(fraction<0 || fraction>=1 || watts<=0 || seconds<=0) return {temp,fraction};
  if(!(ml>0))return {temp,fraction};
  const capacity=(ml*density(k)/1000-evaporate(k,0,ml).water*fraction)*4.18;
  const warmup=capacity*(100-temp), input=watts*240*seconds;
  if(input<warmup) return { temp:temp+input/capacity, fraction };
  return {temp:100,fraction:advanceEvaporation(k,fraction,watts,(input-warmup)/(watts*240),ml)};
}

export function drawnMl(s,k) {
  const v=s.filled?.[k];
  return v>0 ? clamp(v,0,sampleMl) : s.progress[k]>=0 ? sampleMl : 0;
}

// When topping up, the amount already evaporated stays out of the dish.
// Temperature is the heat-capacity weighted average, ignoring the porcelain.
export function addToDish(s,k,ml) {
  const before=drawnMl(s,k), volume=clamp(before+ml,before,sampleMl);
  if(volume===before)return;
  const removed=before*clamp(s.progress[k],0,1);
  const heldMass=evaporate(k,s.progress[k],before).water+
    (k==='Salt'?before*density(k)/1000*.035:0);
  const incoming=(volume-before)*density(k)/1000;
  const mix=(heldMass*s.temperatures[k]+incoming*20)/(heldMass+incoming);
  s.filled={...s.filled,[k]:volume};
  s.temperatures={...s.temperatures,[k]:mix};
  s.progress={...s.progress,[k]:removed/volume};
}

export function dishHasWater(s,k) {
  return s.installed.includes(k) && drawnMl(s,k)>0 && s.progress[k]<1;
}

export function pinwheelAt(s,k) {
  return ['ProbeLand','ProbeSea'].find(id=>{
    const p=s.positions[id];
    return p && Math.hypot(p[0]-(k==='Land'?-.87:.87),p[2]+.1)<.27;
  });
}

export function dialHour(dx,dy) {
  if(Math.hypot(dx,dy)<.04) return null;
  return Math.round((Math.atan2(dx,dy)*12/Math.PI+24)%24);
}

export function collectionSpot(x,z,others) {
  // A central drop in an empty bin would block all four corners for the
  // large bottle. Let it roll to the nearer half so later drops can fit.
  const center=Math.abs(z-.28)<.08 && Math.abs(x-1.03)<.085;
  const requested=[clamp(x,.92,1.14),center?(z<.28?.18:.38):clamp(z,.18,.38)];
  const free=([px,pz])=>others.every(o=>Math.hypot(px-o.x,pz-o.z)>.188);
  if(free(requested)) return requested;
  return [[.92,.18],[1.14,.18],[.92,.38],[1.14,.38]]
    .sort(([a,b],[c,d])=>Math.hypot(a-x,b-z)-Math.hypot(c-x,d-z)).find(free);
}

// Wave height behind the breakwater is approximated as 22% of the
// incident amplitude, with a smooth transition at its sides.
export function breakwaterFactor(x,z) {
  const shadow=clamp((.27-Math.abs(x-1.02))/.16,0,1);
  const behind=clamp((-.27-z)/.16,0,1);
  return 1-.78*shadow*behind;
}

export function eggSettled(k, y, water, vy, floorContact) {
  if(Math.abs(vy)>.018) return false;
  if(k==='Fresh') return floorContact;
  const force=buoyancy(y,water,eggModel.height,eggModel.volume,density(k),true);
  return !floorContact && Math.abs(force-9.81*eggModel.density*eggModel.volume)<.14;
}

export function canHeat(s) {
  return samples.every(k => s.installed.includes(k) && drawnMl(s,k)===sampleMl)
    && samples.some(k => s.progress[k] < 1);
}

export const sideX = k => k === 'Fresh' ? -.64 : .64;
export const dishZ = .40;
export const gaugeSocket = { x: -.12, z: -.28 };

export function dockFor(id, x, z) {
  const near = (cx, cz, r) => Math.hypot(x - cx,z - cz) <= r;
  if (id === 'Gauge') return near(gaugeSocket.x, gaugeSocket.z, .082);
  if (id.startsWith('Block')) return near(1.15, id === 'BlockLand' ? -.33 : .33, .14);
  if (id.startsWith('Dish')) return near(sideX(id.slice(4)), dishZ, .12);
  return false;
}

// A block on top of another block can have the right x/z but does not
// represent an equal-baseline comparison. Require settled base contact.
export function blockSupported(id, p, vy, contact) {
  return contact && dockFor(id,p.x,p.z) && Math.abs(p.y-.034)<.008 && Math.abs(vy)<.06;
}

export function tideReading(s) {
  if (!s.gauge) return { hint:'앞쪽의 줄무늬 눈금자를 노란 고리에 세워 보세요.' };
  if (s.readings.some(r => r.hour === s.hour)) return { hint:'이미 기록한 시각이에요. 시간을 바꿔 보세요.' };
  const { cm, direction } = tideAt(s.hour);
  return { reading: { hour:s.hour, cm, direction }, hint:direction === '멈춤'
    ? '물높이가 가장 낮아 잠시 멈췄어요. 시간을 바꿔 보세요.'
    : s.hour+'시 · '+cm+' cm · '+direction+'을 기록했어요.' };
}

export function initialRecord(quest, saved = {}) {
  const base = { seen: [], cells: [], collected: [], readings: [], progress: { Fresh: -1, Salt: -1 },
    hour: 0, breeze: 1, waveCm: 1, load: null, ready: false, installed: [], heating:false,
    activePlates:[], power:40, dose:20, filled:{Fresh:0,Salt:0}, temperatures:{Fresh:20,Salt:20}, gauge:false, positions:{}, rotation:{}, globe:[0,0], containers:{} };
  // Previous 2D labs used a different state shape.
  return saved?.exhibit === quest
    ? { ...base, installed:saved.installed ?? samples.filter(k => saved.progress?.[k] >= 0),
        gauge:saved.gauge ?? Boolean(saved.readings?.length), ...saved, progress: { ...base.progress, ...saved.progress },
        activePlates:saved.heating?(saved.activePlates??[...samples]):[] }
    : { ...base, exhibit: quest };
}

export function isComplete(q, s) {
  switch (q) {
    case 'surface': return ['Land','Sea'].every(k => s.seen.includes(k));
    case 'area': return areaCount(s.cells).surveyed === 100 && ['BlockLand','BlockSea'].every(k => s.seen.includes(k));
    case 'salt': return samples.every(k => drawnMl(s,k)===20 && s.progress[k] === 1 && s.seen.includes('Egg'+k));
    case 'coast': return Object.keys(shores).every(k => s.seen.includes(k) && s.seen.includes('Pin'+k));
    case 'tides': return ['밀물','썰물'].every(d => s.readings.some(r => r.direction === d));
    case 'mudflat': return mudflatScore(s.seen,s.collected).ready;
    default: return false;
  }
}

export function recordLines(q, s) {
  if (q === 'area') {
    const counts = areaCount(s.cells);
    return [`바다 ${counts.sea}칸 · 육지 ${counts.land}칸`, `남은 칸 ${100-counts.surveyed}칸 · 비교대 블록 ${s.seen.length}/2`];
  }
  if (q === 'salt') return samples.map(k => {
    const p = s.progress[k];
    const ml=drawnMl(s,k);
    const label=waterNames[k]+(s.installed.includes(k)?'':' · 판 밖');
    if (!ml) return label+' · 접시 비어 있음';
    const m=evaporate(k,p,ml);
    const left=m.water>0 && m.water<.05?'<0.1':m.water.toFixed(1);
    return label+' '+ml+' mL · 남은 물 '+left+' g · 결정 '+m.crystals.toFixed(2)+' g';
  });
  if (q === 'tides') {
    const t = tideAt(s.hour);
    if (!s.gauge) return ['줄무늬 눈금자를 노란 고리에 세우세요.', '같은 자리에서 물높이를 재요.'];
    return [`${s.hour}시 · 수위 ${t.cm} cm · ${t.direction}`, ...s.readings.slice(-1).map(r => `기록 ${r.hour}시 · ${r.cm} cm · ${r.direction}`)];
  }
  if (q === 'coast') return [`드론으로 본 지형 ${s.seen.filter(k=>shores[k]).length}/4 · 꽂은 핀 ${s.seen.filter(k=>k.startsWith('Pin')).length}/4`,
    shores[s.lastSite]?.[1] ?? '절벽과 모래사장을 찾아보세요.'];
  if (q === 'mudflat') {
    const m = mudflatScore(s.seen,s.collected);
    return [`관찰한 생물 ${m.biodiversity}/3 · 수거한 쓰레기 ${m.cleaned}/3`, s.seen.map(k=>species[k]).join(' · ') || '서해안과 남해안의 갯벌'];
  }
  return ['육지 위 바람개비 · '+(s.seen.includes('Land')?'회전 관찰':'관찰 전'),
    '바다 위 바람개비 · '+(s.seen.includes('Sea')?'회전 관찰':'관찰 전')];
}
