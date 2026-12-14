const gasConstant = 8.314462618;
export const airPressure = 101.325;
export const roomTemperature = 293.15;
export const gasNames = { air: '공기', helium: '헬륨', carbonDioxide: '이산화 탄소', oxygen: '산소' };
const molarMass = { air: 28.97, helium: 4.0026, carbonDioxide: 44.01, oxygen: 32.00 };

export function idealGasMass(gas, pressure, liters, temperature = roomTemperature) {
  return pressure * liters * molarMass[gas] / (gasConstant * temperature);
}

export const tankLiters = 2;
export const airPerStroke = 0.5;
export const maxPumpStrokes = 8;
const emptyTankMass = 184 - idealGasMass('air', airPressure, tankLiters);
const pressurePerStroke = airPerStroke * gasConstant * roomTemperature / (tankLiters * molarMass.air);

export function tankReading(strokes) {
  const pressure = airPressure + Math.max(0, Math.min(strokes, maxPumpStrokes)) * pressurePerStroke;
  return { pressure, mass: emptyTankMass + idealGasMass('air', pressure, tankLiters) };
}

export function balloonReading({ gas, liters, payload }) {
  const displacedAir = idealGasMass('air', airPressure, liters);
  const gasMass = idealGasMass(gas, airPressure, liters);
  const envelopeMass = 2;
  const netMass = displacedAir - gasMass - envelopeMass - payload;
  const effectiveMass = (gasMass + envelopeMass + payload + .5 * displacedAir) / 1000; // kg, includes displaced-air inertia
  const acceleration = 9.81 * (netMass / 1000) / effectiveMass;
  const radius = Math.cbrt(3 * liters / (4000 * Math.PI)); // m, sphere with the measured volume
  const density = displacedAir / liters; // kg/m³
  // D = ½ ρ Cd A v², with Cd ≈ 0.47 for this spherical balloon model.
  // https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/
  const dragPerMass = .5 * density * .47 * Math.PI * radius ** 2 / effectiveMass;
  return { displacedAir, gasMass, envelopeMass, netMass, acceleration, dragPerMass, floats: netMass > 0 };
}

export function balloonFlight({ acceleration, dragPerMass }, seconds, startHeight = .55) {
  const floor = .18, ceiling = 1.56;
  const initial = Math.max(floor, Math.min(ceiling, startHeight));
  const magnitude = Math.abs(acceleration);
  if (magnitude < 1e-9) return { meters: initial, velocity: 0, flying: false };
  const direction = Math.sign(acceleration);
  const phase = Math.max(0, seconds) * Math.sqrt(magnitude * dragPerMass);
  // From rest under constant buoyancy and quadratic drag: v = vt tanh(phase).
  // Stable evaluation of log(cosh(phase)) avoids overflow after a saved flight.
  const logCosh = phase > 20 ? phase - Math.LN2 : Math.log1p(2 * Math.sinh(phase / 2) ** 2);
  const height = initial + direction * logCosh / dragPerMass;
  const stopped = direction > 0 ? height >= ceiling : height <= floor;
  return { meters: Math.max(floor, Math.min(ceiling, height)), flying: !stopped,
    velocity: stopped ? 0 : direction * Math.sqrt(magnitude / dragPerMass) * Math.tanh(phase) };
}

const co2InAir = airPressure * 0.0004;
const liquidLiters = 0.5;
const henryConcentration = 0.034;
const dissolvedAt = (co2Pressure) => henryConcentration * (co2Pressure / airPressure) * liquidLiters * molarMass.carbonDioxide;
const sealedPressure = airPressure * 2.3;
export const freshBottle = { pressure: sealedPressure, co2Pressure: sealedPressure, dissolved: dissolvedAt(sealedPressure) };

export function carbonationReading(bottle, opening, seconds) {
  // 25 °C, 100 mL headspace. D = dissolved CO₂ (g), P = partial pressure.
  // D' = -k(D - bP), aP' = -D' - aλ(P - Pout). Solve exactly per cap
  // position, including the pressure rebound and constant total CO₂ on reseal.
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const leak = 90 * Math.max(0, Math.min(1, opening));
  const a = idealGasMass('carbonDioxide', 1, .100, 298.15);
  const b = dissolvedAt(1);
  const k = .32;
  const d = bottle.dissolved - dissolvedAt(co2InAir);
  const p = bottle.co2Pressure - co2InAir;
  const flux = k * (d - b * p);
  const trace = k * (1 + b / a) + leak;
  const fast = (trace + Math.sqrt(trace ** 2 - 4 * k * leak)) / 2;
  const slow = k * leak / fast;
  const s = Math.exp(-slow * t), f = Math.exp(-fast * t);
  const evolve = (x, rate) => x * s + (rate + slow * x) * (s - f) / (fast - slow);
  const co2Pressure = co2InAir + evolve(p, flux / a - leak * p);
  const dissolved = dissolvedAt(co2InAir) + evolve(d, -flux);
  const other = airPressure - co2InAir;
  const pressure = t === 0 ? bottle.pressure : co2Pressure + other + (bottle.pressure - bottle.co2Pressure - other) * Math.exp(-leak * t);
  const bubbleRate = Math.max(0, dissolved - dissolvedAt(co2Pressure));
  return { pressure, co2Pressure, dissolved, bubbleRate };
}
