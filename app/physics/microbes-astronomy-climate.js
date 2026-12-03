import { clamp } from './magnet-water-geology.js';

export const DAY = 86400, YEAR = 365.25 * DAY;
const approach = (a, b, rate, dt) => a + (b - a) * -Math.expm1(-rate * dt);
const consumed = (amount, rate, dt) => amount * -Math.expm1(-rate * dt);

// Phenomenological classroom models. Parameters describe the virtual samples.
export function fungiStep(s, c, dt) {
  const activity = Math.exp(-((c.temp - 22) ** 2) / 180) * clamp((c.humidity - 45) / 50, 0, 1);
  const coverage = s.coverage ?? .02;
  return { coverage: 1 / (1 + (1 / coverage - 1) * Math.exp(-activity * 2 * dt / DAY)),
    height: approach(s.height ?? 1, 48, activity / (3 * DAY), dt),
    sharpness: Math.exp(-((c.focus - 50) ** 2) / (4000 / c.zoom)) };
}
export function microbeStep(s, c, dt) {
  const h = dt / 3600, activity = 2 ** ((c.temp - 22) / 10);
  const sugar = s.sugar ?? 2;
  const used = consumed(sugar, .12 * activity, h);
  const gas = (s.gas ?? 0) + used * 2 / 180.16 * 24000; // glucose -> 2 CO2, mL
  const plankton = s.plankton ?? 10, eaten = consumed(plankton, .08, h);
  return { sugar: sugar - used, gas, volume: 100 + .35 * gas,
    ph: approach(s.ph ?? 6.7, 4.5, .14 * activity, h),
    organic: (s.organic ?? 50) * Math.exp(-.009 * activity * h),
    bod: (s.bod ?? 18) * Math.exp(-.016 * activity * h),
    surface: (s.surface ?? 1) * Math.exp(-.23 * c.wash * dt),
    plankton: plankton - eaten, grazed: (s.grazed ?? 0) + eaten };
}

export function craterStep(s, c, dt) {
  const energy = c.height === undefined ? c.mass * c.speed ** 2 / 2 : c.mass * 1.62 * c.height;
  const diameter = .08 * energy ** (1 / 3.4);
  const fall = c.height === undefined ? .6 / c.speed : Math.sqrt(2 * c.height / 1.62);
  const age = (s.age ?? 0) + dt;
  const depthTravel = c.height === undefined ? Math.min(.6, c.speed * age) : Math.min(c.height, .81 * age ** 2);
  return { age, energy, fall, depthTravel,
    diameter: diameter ? diameter * clamp((age - fall) / Math.sqrt(diameter / 1.62), 0, 1) : 0 };
}
export const planets = [
  ['수성', .387, .383], ['금성', .723, .949], ['지구', 1, 1], ['화성', 1.524, .532],
  ['목성', 5.203, 11.2], ['토성', 9.537, 9.45], ['천왕성', 19.19, 4.01], ['해왕성', 30.07, 3.88],
];
export function orbit(a, seconds) {
  const period = a ** 1.5;
  const angle = 2 * Math.PI * ((seconds / YEAR / period) % 1);
  return { period, angle, x: a * Math.cos(angle), y: a * Math.sin(angle) };
}
// Relative optical power in blue, green and red channels of the teaching spectroscope.
export function skySpectrum(lamp) {
  return { star: [.72, .98, .86], planet: [.12, .3, .45].map(a => a * lamp) };
}
export function northSky(seconds) {
  const angle = seconds / 3600 * Math.PI / 12;
  // Outer bowl stars in a schematic tangent plane centred on Polaris.
  return [[6, 0], [5, 0], [4.8, .9], [5.8, 1.1], [6.2, 1.8], [6.3, 2.6], [6.9, 3]]
    .map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);
}

export function pondStep(s, c, dt) {
  // Stocks in g carbon. External photosynthesis, respiratory loss and detritus recycling.
  const d = dt / DAY;
  const plant = s.plant ?? 35, animal = s.animal ?? 5, litter = s.litter ?? 12;
  const quality = approach(s.quality ?? .22, .22 + .25 * c.path + .25 * c.bin + .25 * c.bank, .16, d);
  const habitat = (c.water / 100) * (.5 + .5 * quality);
  const frogActivity = approach(s.frogActivity ?? .55, habitat, 4, d);
  const snailActivity = approach(s.snailActivity ?? .45, habitat * (.4 + .6 * c.light / 100), 2, d);
  const production = 4 * c.light / 100 * c.water / 100 * quality * d;
  const turnover = consumed(plant, .045, d), grazing = turnover * .75;
  const death = consumed(animal, .045, d), decay = consumed(litter, .12 * quality, d);
  return { frogActivity, snailActivity, plant: plant + production - turnover, animal: animal + grazing * .3 - death,
    litter: litter + turnover - grazing + death - decay, quality, production: (s.production ?? 0) + production,
    grazed: (s.grazed ?? 0) + grazing, recycled: (s.recycled ?? 0) + decay,
    respired: (s.respired ?? 0) + grazing * .7 + decay };
}

const annual = i => 12.6 + (i - 14.5) * 1.6 / 30 + .24 * Math.sin(i * Math.PI / 3);
export function climateRecord(seconds) {
  const days = clamp(seconds / DAY, 0, 60 * 365);
  const n = Math.floor(days / 365), day = Math.min(Math.floor(days), 60 * 365 - 1);
  const mean = (end) => Array.from({ length: 30 }, (_, i) => annual(end - 30 + i)).reduce((a, b) => a + b, 0) / 30;
  // Zero-mean seasonal and daily components within each 365-day record.
  const phase = 2 * Math.PI * (day % 365) / 365;
  // A permutation of 0..364 supplies reproducible zero-mean daily variability.
  const noise = ((day % 365 * 137 + 53 * Math.floor(day / 365)) % 365 - 182) / 182;
  return { years: n, weather: annual(Math.floor(day / 365)) + 10 * Math.sin(phase) + 2.1 * noise,
    average: n >= 30 ? mean(n) : null, first: n >= 30 ? mean(30) : null, last: n === 60 ? mean(60) : null };
}
export const forcing = ppm => 5.35 * Math.log(ppm / 280);
export function carbonStep(s, c, dt) {
  const before = s.ppm ?? 280;
  const ppm = Math.max(180, before + (c.cars + c.plant - c.forest) * dt / YEAR / 7.81);
  const flux = forcing(ppm), capacity = 3.1e8, feedback = 1.25;
  const warming = approach(s.warming ?? 0, forcing((before + ppm) / 2) / feedback, feedback / capacity, dt);
  return { ppm, flux, warming };
}
export function impactStep(s, c, dt) {
  const days = dt / DAY, background = c.warming;
  const hot = 365 / Math.PI * Math.acos(clamp((33 - 22 - background) / 13, -1, 1));
  const evaporation = 3 * Math.exp(.065 * background);
  const depth = clamp((s.depth ?? 750) + (c.rain - evaporation) * days, 0, 1000);
  const yieldIndex = approach(s.yieldIndex ?? 100, 100 * Math.exp(-.07 * background) * Math.min(1, depth / 500), 1 / 60, days);
  return { hot, evaporation, depth, yieldIndex };
}
export function planStep(s, c, dt) {
  const savedPower = 60 * c.lightOff + 140 * c.deviceOff;
  const kwh = (s.kwh ?? 0) + savedPower * dt / 3.6e6;
  const radiant = ((303.15 ** 4) + (1 - .85 * c.shade) * 160 / (5.67e-8 * .95)) ** .25 - 273.15;
  return { savedPower, kwh, co2: .42 * kwh, radiant };
}
