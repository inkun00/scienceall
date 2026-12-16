export const gasLesson = {
  model: 'human-activities', title: '마을의 이산화 탄소 조사',
  guide: '도로와 주차장 사이로 차를 옮겨요. 1대와 4대일 때 일정해진 농도와 숲·발전소의 값을 재요. 분류는 먼저 해도 돼요.',
  notes: [
    '파란 곳을 누르거나 탐침 끝을 대고 표시가 차면 놓으세요. 탐침은 같은 크기의 공기 속에 이산화 탄소(CO₂)가 얼마나 있는지 보여 줘요.',
    '세 곳의 공기가 서로 섞이고 마을 밖의 공기도 드나들어요. 숲이 CO₂를 흡수해도 다른 곳에서 흘러와 숲의 농도가 높아질 수 있어요.',
    '카드는 각 활동이 CO₂를 내보내는지, 흡수하는지에 따라 나눠요. 수치와 변화 속도는 비교를 위해 정한 모형값이에요.'
  ],
  zones: { Increase: 'CO₂ 내보냄', Decrease: 'CO₂ 흡수' },
  rows: [['Car', '연료 자동차', 'Increase'], ['Forest', '자라는 숲', 'Decrease'], ['Plant', '석탄 발전소', 'Increase']]
};

const sites = gasLesson.rows.map(([id]) => id);
const settings = [1, 2, 3, 4];
// One normalized increment = 5 ppm in 5,000 m³ of dry air at 20 °C, 101.3 kPa.
// The 420 ppm boundary, activity levels and exchange times are scenario choices.
export const gasPPM = value => 420 + 5 * (value - 10);
// A classroom scale with the outdoor reference at 10. Keep ppm in the model only.
export const gasScale = value => value.toFixed(1) + '칸';
export const gasMassRate = rate => rate * 5e-6 * 101300 * 5000 / (8.314462618 * 293.15) * 44.01;
const count = mask => 1 + [1,2,4].filter(bit => mask & bit).length;
const validMask = (mask, cars) => Number.isInteger(mask) && mask>=0 && mask<=7 && count(mask)===cars;
const names = { Car: '자동차 옆', Forest: '숲', Plant: '발전소 옆' };
export const gasSources = cars => ({ Car: 2 * cars, Plant: 6, Forest: -3 });
const mean = values => sites.reduce((n, id) => n + values[id], 0) / sites.length;
const mapSites = fn => Object.fromEntries(sites.map(id => [id, fn(id)]));

// Three equal air volumes exchange with outside air and mix with each other.
// In model time: dC_i/dt = source_i + (outside - C_i) + mix * (mean(C) - C_i).
// The internal exchange sums to zero. Outside exchange lets the village reach
// a steady concentration even when emissions exceed uptake.
const outside = 10, mix = 1.5;
const equilibria = Object.fromEntries(settings.map(cars => {
  const rates = gasSources(cars);
  const air = mapSites(id => outside + (rates[id] + mix * mean(rates)) / (1 + mix));
  return [cars, Object.freeze(air)];
}));
const plausible = (id, v) => Number.isFinite(v) &&
  v >= equilibria[1][id] - 1e-9 && v <= equilibria[4][id] + 1e-9;
export const gasSettled = gas => sites.every(id => gas.air[id] === equilibria[gas.cars][id]);

export function stepGas(state, seconds) {
  const { gas } = state;
  if (!gas || gasSettled(gas) || !Number.isFinite(seconds) || seconds <= 0) return state;
  // Exact solution: the mean relaxes by ventilation, differences between sites
  // relax faster by mixing as well. The pacing is for the screen only.
  const t = seconds / 1.4;
  const target = equilibria[gas.cars];
  const offset = mean(gas.air) - mean(target);
  const common = offset * Math.exp(-t), local = Math.exp(-(1 + mix) * t);
  let air = mapSites(id => target[id] + common + (gas.air[id] - target[id] - offset) * local);
  if (sites.every(id => Math.abs(target[id] - air[id]) < .025)) air = target;
  return { ...state, gas: { ...gas, air } };
}

export function gasAction(state, action) {
  if (!state.gas) return state;
  const bit = action?.car;
  const single = [1,2,4].includes(bit);
  const mask = single ? state.gas.mask ^ bit : (1 << (action?.cars-1)) - 1;
  const cars = single ? count(mask) : action?.cars;
  if (!settings.includes(cars) || cars === state.gas.cars) return state;
  return { ...state, gas: { ...state.gas, cars, mask } };
}

// Only called on release after the runtime checks tip alignment and dwell.
export function gasSample(state, site) {
  if (!sites.includes(site) || !state.gas) return state;
  const { gas } = state;
  const sample = { cars: gas.cars, value: gas.air[site], settled: gasSettled(gas) };
  const samples = { ...gas.samples, [site]: sample };
  const pair = site === 'Car' && sample.settled ? { ...gas.pair, [gas.cars]: sample.value } : gas.pair;
  return { ...state, measured: { ...state.measured, [site]: true }, gas: { ...gas, samples, pair } };
}

// Rebuild evidence from readings. Old Boolean-only saves cannot substitute
// for measurements, and transient samples never erase a settled comparison.
export function gasState(saved) {
  const g = saved?.gas;
  const cars = settings.includes(g?.cars) ? g.cars : 1;
  const air = sites.every(id => plausible(id, g?.air?.[id])) ? mapSites(id => g.air[id]) : equilibria[cars];
  const samples = {}, pair = {}, measured = {};
  for (const id of sites) {
    const sample = g?.samples?.[id];
    if (!settings.includes(sample?.cars) || !plausible(id, sample.value)) continue;
    const settled = sample.settled === true && sample.value === equilibria[sample.cars][id];
    samples[id] = { cars: sample.cars, value: sample.value, settled };
    measured[id] = true;
  }
  if (measured.Car) for (const n of settings) {
    if (g.pair?.[n] === equilibria[n].Car) pair[n] = g.pair[n];
  }
  const mask = validMask(g?.mask,cars) ? g.mask : (1 << (cars-1)) - 1;
  return { gas: { cars, air, samples, pair, mask }, measured };
}

const compared = gas => [1,4].every(n => gas.pair[n] === equilibria[n].Car);
export const gasReady = state => Boolean(state.gas && compared(state.gas) &&
  gasLesson.rows.every(([id,,zone]) => state.measured[id] && state.entries?.[id] === zone));

export function gasReading({ gas }, site) {
  return names[site] + ' CO₂ 농도 ' + gasScale(gas.air[site]) + ' (모형 · 차 ' + gas.cars + '대)';
}

export function gasLog({ gas, entries }, id) {
  const sample = gas.samples[id];
  if (!sample) return '측정 전';
  const reading = '차 ' + sample.cars + '대 · 농도 ' + gasScale(sample.value) + (sample.settled ? '' : ' (변화 중)');
  return reading + ' · ' + (gasLesson.zones[entries[id]] || '분류 전');
}

export function gasObservation({ gas }) {
  if (!gas || !Object.keys(gas.samples).length) return '';
  if (!compared(gas)) {
    const n = [1,4].find(n => gas.pair[n] === undefined);
    return '차 ' + n + '대일 때 농도가 일정해지면 자동차 옆에서 재세요.';
  }
  return '자동차 옆 CO₂ 농도는 1대일 때 ' + gasScale(gas.pair[1]) +
    ', 4대일 때 ' + gasScale(gas.pair[4]) + '으로 더 높았어요.';
}
