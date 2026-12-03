// SI units unless indicated. Each trial starts at rest and uses elapsed seconds.
export const DAY = 86400;
export const G = 9.81;
export const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
export const animalTraits = [
  { name: '잠자리', legs: 6, wings: 4 }, { name: '달팽이', legs: 0, wings: 0 },
  { name: '개구리', legs: 4, wings: 0 }
];
export function lensScan(i, scale) {
  return { ...animalTraits[i], scale, fieldMm: 60 / scale };
}
export function landMotion(i, t, effort = 1) {
  if (i === 1) {
    const vy = 2.8 * effort, flight = 2 * vy / G, air = Math.min(t, flight);
    return { x: 1.1 * air, y: Math.max(0, vy * air - G * air ** 2 / 2), peak: vy ** 2 / (2 * G), flight };
  }
  if (i === 0) {
    const force = 3 * effort;
    return { x: Math.max(0, force - 1.4) / 45 * t, force };
  }
  return { x: .008 * effort * t, segments: Array.from({ length: 10 },
    (_, n) => .006 * n + .002 * Math.sin(2 * Math.PI * effort * t - .7 * n)) };
}
export const fluidForce = (rho, coefficient, area, speed) => .5 * rho * coefficient * area * speed ** 2;
export function fluidMotion(i, t, stroke = 1, handArea = .012) {
  const [rho, area, dragArea, mass] = [
    [1000, .002, .006, .5], [1000, .004, .012, 1.2], [1.2, .002, .0008, .0004],
    [1000, handArea, .12, 55]
  ][i];
  const thrust = fluidForce(rho, 1, area, stroke), k = .5 * rho * dragArea;
  const terminal = Math.sqrt(thrust / k), u = t * terminal * k / mass;
  // Exact solution of m v' = thrust - k v², with stable log(cosh(u)).
  const x = mass / k * (u + Math.log1p(Math.exp(-2 * u)) - Math.LN2);
  const lift = i === 2 ? fluidForce(rho, .9, area, 2 * stroke) : 0;
  // Linear vertical drag on a climbing butterfly. Other trials use level swimming.
  const verticalDrag = .002, tau = mass / verticalDrag;
  const rise = i === 2 ? (lift - mass * G) / verticalDrag * (t + tau * Math.expm1(-t / tau)) : 0;
  return { thrust, x, velocity: terminal * Math.tanh(u), lift, rise, weight: mass * G };
}
export const cantilever = (force, length, modulus, inertia) => force * length ** 3 / (3 * modulus * inertia);
export function stemWind(i, speed, t) {
  const [length, radius, modulus, foliage] = [[.5, .009, 8e9, .025], [.18, .0025, 5e7, .003]][i];
  const force = fluidForce(1.2, 1, foliage, speed);
  return { force, bend: cantilever(force, length, modulus, Math.PI * radius ** 4 / 4) * (1 - Math.exp(-8 * t)) };
}
export function pondPlant(i, t) {
  const surface = .7, height = [.15, .025, .06, .12][i], area = .002;
  const mass = [650, 700, 450, 1050][i] * area * height;
  let z = .23, v = 0;
  const buoyancy = () => 1000 * G * area * clamp(surface - z, 0, height);
  for (let remaining = clamp(t, 0, 10); remaining > 1e-10; remaining -= .005) {
    const h = Math.min(.005, remaining);
    const anchor = i === 0 ? Math.max(0, z - .09) * 18 : 0;
    v += (buoyancy() - mass * G - anchor - .6 * v) / mass * h;
    z = Math.max(.03, z + h * v);
    if (z === .03 && v < 0) v = 0;
  }
  return { z, buoyancy: buoyancy(), weight: mass * G };
}
export function storedWater(i, t, humidity = 35) {
  const vpd = 3.17 * (1 - humidity / 100); // kPa at 25 °C
  const rate = [1.2, 3][i] * [.008, .05][i] * vpd; // g/h
  const water = Math.max(0, 100 - rate * t / 3600);
  return { water, evaporated: 100 - water, rate: water ? rate : 0, vpd };
}
export function fastener(hooks, pull, t) {
  const limit = hooks * .16, force = Math.min(1, t) * pull;
  return { limit, force, detached: force >= limit, extension: Math.min(limit, force) / 250 };
}
export function butterfly(t, temperature = 20) {
  const rate = Math.max(0, temperature - 10), dd = t / DAY * rate;
  const dates = [0, 40, 180, 280].filter(x => dd + 1e-9 >= x).map(x => x ? x / rate : 0);
  return { dd, index: dates.length - 1, dates };
}
const nurseryExamples = [
  { origin: '알을 품기 시작한 날', dates: [0, 21, 42],
    names: ['알 속에서 자라는 배아', '알에서 나온 병아리', '깃털이 자라는 어린 닭'] },
  { origin: '어미 몸속에서 발달을 시작한 시기', dates: [0, 63, 84],
    names: ['어미 배 속에서 자라는 새끼', '어미 몸에서 태어난 강아지', '태어난 뒤 걸음마를 하는 강아지'] },
  { origin: '수정된 알에서 발달을 시작한 날', dates: [0, 7, 42, 84],
    names: ['물속의 알', '알에서 나온 올챙이', '뒷다리가 난 올챙이', '꼬리가 짧아진 어린 개구리'] },
];

export function nursery(i, t) {
  const {origin, dates, names} = nurseryExamples[i];
  const stage = dates.filter(d => t >= d * DAY).length - 1;
  const milestones = dates.slice(0, stage + 1).map((day, n) => ({day, name: names[n], stage: n}));
  return { stage, name: names[stage], day: dates[stage], end: dates.at(-1) * DAY, origin, milestones,
    history: milestones.map(({day,name}) => day + '일 ' + name) };
}
export function seedling(t, light) {
  const days = t / DAY;
  return 3 + .5 * (1 - Math.exp(-days)) + 1.4 * light / (light + 150) * days;
}
function seasonalGrowth(n) {
  let sum = 0;
  for (let d = 0; d < n; d++) {
    const sun = Math.sin(2 * Math.PI * (d - 18) / 365);
    sum += Math.max(0, 2 + 13 * sun) * (12 + 2.8 * sun) / 14 * Math.min(1, n - d);
  }
  return sum;
}
export function seasons(t) {
  const days = t / DAY, year = Math.floor(days / 365), day = days % 365;
  const sun = Math.sin(2 * Math.PI * (day - 18) / 365);
  const annual = year === 0 && day < 245, growth = seasonalGrowth(day);
  const calendar = days >= 730 ? '두 번째 겨울을 지남' : (year+1)+'년째 '+['봄','여름','가을','겨울'][Math.floor(day/91.25)];
  return { calendar, temperature: 12 + 13 * sun, daylight: 12 + 2.8 * sun,
    bean: annual ? Math.min(65, .055 * growth) : 0,
    tree: 80 + .012 * (year * seasonalGrowth(365) + growth), beanFruit: annual && day >= 155,
    treeFruit: day >= 155 && day < 235 };
}
