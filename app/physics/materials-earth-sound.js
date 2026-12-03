import { DAY, G, cantilever, clamp } from './biology-motion.js';

// Representative classroom coupons, identical rectangular dimensions.
export const materials = [
  { name: '나무', density: 620, modulus: 9e9, transmission: 0, hardness: 2, friction: .42, damping: 10 },
  { name: '유리', density: 2500, modulus: 70e9, transmission: .90, hardness: 5.5, friction: .30, damping: 2 },
  { name: '고무', density: 1120, modulus: 4e6, transmission: 0, hardness: 1, friction: .86, damping: 25 },
  { name: '철', density: 7870, modulus: 200e9, transmission: 0, hardness: 4, friction: .38, damping: 3 }
];
export function materialTest(i, t, force = .05) {
  const m = materials[i], volume = .10 * .025 * .006;
  const frequency = 1.875 ** 2 / (2 * Math.PI * .10 ** 2) * Math.sqrt(m.modulus * .006 ** 2 / (12 * m.density));
  return { ...m, frequency, massG: m.density * volume * 1000, magnetic: i === 3,
    light: 100 * m.transmission, scratch: 5 > m.hardness, buoyancy: (1000 - m.density) * G * volume,
    ringing: Math.exp(-m.damping * t) * Math.cos(2 * Math.PI * frequency * t),
    bend: cantilever(force, .10, m.modulus, .025 * .006 ** 3 / 12) * (1 - Math.exp(-12 * t)) };
}
// Vertical displacement of a released coupon. Linear drag in water, with
// tank bottom and hydrostatic floating-depth limits. Positive points down.
export function couponDepth(i, t, initialDepth = .08) {
  const m = materialTest(i, 0), mass = m.massG / 1000;
  const drag = .32, tau = mass / drag;
  const displacement = -m.buoyancy / drag * (t + tau * Math.expm1(-t / tau));
  return clamp(initialDepth + displacement, .006 * Math.min(1, m.density / 1000), .22);
}
export function incline(i, degrees, t) {
  const angle = degrees * Math.PI / 180, mu = materials[i].friction;
  const sliding = Math.tan(angle) > mu;
  const acceleration = sliding ? G * (Math.sin(angle) - .8 * mu * Math.cos(angle)) : 0;
  return { sliding, distance: Math.min(.8, acceleration * t ** 2 / 2), mu };
}
export function surfaceScan(i, fraction) {
  const elevation = [8000, 1200, 0][i] * fraction;
  return { elevation, pressure: 101.325 * (1 - 2.25577e-5 * elevation) ** 5.25588 };
}
// Equal-area schematic, one cell represents one percent of the surface.
const mapRows = ['0000000000','0111000110','0111101100','0011001100','0001000110',
  '0001100010','0001100010','0001000110','0000000010','0000000001'];
export const landCells = mapRows.join('').split('').map(x => x === '1');
export function areaCount(cells) {
  const unique = [...new Set(cells)].filter(i => Number.isInteger(i) && i >= 0 && i < 100);
  const land = unique.filter(i => landCells[i]).length;
  return { land, sea: unique.length - land, surveyed: unique.length };
}
export function saltDish(salinity, seconds, watts = 2, litres = .1) {
  // Net latent heat input to a warm dish after heat losses. Solute is nonvolatile.
  const salt = salinity * litres, rate = watts / 2260; // g/s
  const water = Math.max(0, 1000 * litres - rate * seconds);
  const dissolved = Math.min(salt, .36 * water);
  return { water, dissolved, crystals: salt - dissolved, salt, rate, dryTime: 1000 * litres / rate };
}
export function coastProfile(i, distance, waveHeight) {
  const energy = 1025 * G * waveHeight ** 2 / 8;
  const slope = [1.4, .08, .008][i];
  const height = i === 0 ? Math.min(8, Math.max(0, distance - 7) * slope) : distance * slope;
  const stress = energy * slope * .02;
  return { height, slope, energy, stress, grain: i === 0 ? '암반' : stress > .12 ? '모래' : '고운 펄' };
}
export function mudflat(i, t) {
  const tide = 1.4 * Math.cos(2 * Math.PI * t / (12.42 * 3600));
  const capacity = [.45, .30, .95][i];
  const habitat = capacity + (.55 - capacity) * Math.exp(-t / (5 * DAY));
  return { tide, habitat, activity: habitat * (.35 + .65 * clamp((1.4 - tide) / 2.8, 0, 1)) };
}
export const soundSpeeds = [3800, 1480, 343, 0];
export function soundPulse(i, t, length = 10) {
  const speed = soundSpeeds[i];
  return { speed, distance: Math.min(length, speed * t), arrived: speed > 0 && t >= length / speed,
    arrival: speed ? length / speed : null };
}
export function noiseMeter(power, felt, windowClosed, t, distance = 2) {
  const speaker = 10 ** (75 / 10) * power / distance ** 2;
  const chair = 10 ** ((72 - (felt ? 15 : 0)) / 10) / distance ** 2;
  const intensity = (speaker + chair) * 10 ** (windowClosed ? -1.8 : 0) + 10 ** 3;
  const reading = 10 * Math.log10(intensity + (1e3 - intensity) * Math.exp(-t / .125));
  return { reading, steady: 10 * Math.log10(intensity) };
}
// Dimensionless teaching models for fictional cases, not clinical estimates.
export function protection(i, t) {
  const antibody = i === 2 ? 1 - Math.exp(-t / (5 * DAY)) : 0;
  return { antibody, probability: i === 0 ? 0 : .35 * (1 - .9 * antibody) };
}
export function community(actions, t) {
  const effective = 1.6 * (actions.rest ? .64 : 1) * (actions.sign ? .82 : 1) * (actions.care ? .87 : 1);
  const cases = 2 * Math.exp(Math.log(effective) * t / (5 * DAY));
  return { effective, cases, safety: clamp(100 - cases, 0, 100) };
}
export const washTimes = [3, 30, 5, 4];
export function handwash(stage, seconds) {
  const rates = [.015, .10, .15, .008];
  const exposure = rates.slice(0, stage).reduce((sum, k, i) => sum + k * washTimes[i], 0);
  return 100 * Math.exp(-exposure - rates[stage] * clamp(seconds, 0, washTimes[stage]));
}
