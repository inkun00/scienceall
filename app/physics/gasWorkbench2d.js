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
  const acceleration = 9.81 * netMass / (gasMass + envelopeMass + payload + displacedAir * 0.5);
  return { displacedAir, gasMass, envelopeMass, netMass, acceleration, floats: netMass > 0 };
}

export function balloonHeight(acceleration, seconds, startHeight = .55) {
  const drag = 2.5;
  const displacement = acceleration / drag * (seconds - (1 - Math.exp(-drag * seconds)) / drag);
  return Math.max(0.18, Math.min(1.56, startHeight + displacement));
}

export const balloonTimestep = 1000 / 60;

export function createBalloonMotion(Matter, acceleration, liters, startHeight = .55) {
  const pixelsPerMeter = 68;
  const ceilingHeight = 1.56;
  const floorHeight = .18;
  const radius = 15 + 8 * Math.cbrt(liters / 8);
  const ceiling = Matter.Bodies.rectangle(100, -(ceilingHeight + .15) * pixelsPerMeter - radius, 180, .3 * pixelsPerMeter, { isStatic: true });
  const floor = Matter.Bodies.rectangle(100, -(floorHeight - .15) * pixelsPerMeter + radius, 180, .3 * pixelsPerMeter, { isStatic: true });
  const balloon = Matter.Bodies.circle(100, -startHeight * pixelsPerMeter, radius, { frictionAir: .042, restitution: 0 });
  const engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } });
  Matter.Composite.add(engine.world, [floor, ceiling, balloon]);

  return {
    step() {
      const force = -balloon.mass * acceleration * pixelsPerMeter / 1e6;
      Matter.Body.applyForce(balloon, balloon.position, { x: 0, y: force });
      Matter.Engine.update(engine, balloonTimestep);
      return Math.max(floorHeight, Math.min(ceilingHeight, -balloon.position.y / pixelsPerMeter));
    },
    free() {
      Matter.Composite.clear(engine.world, false);
      Matter.Engine.clear(engine);
    },
  };
}

const co2InAir = airPressure * 0.0004;
const liquidLiters = 0.5;
const henryConcentration = 0.034;
const dissolvedAt = (co2Pressure) => henryConcentration * (co2Pressure / airPressure) * liquidLiters * molarMass.carbonDioxide;
const sealedPressure = airPressure * 2.3;
export const freshBottle = { pressure: sealedPressure, co2Pressure: sealedPressure, dissolved: dissolvedAt(sealedPressure) };

export function carbonationReading(bottle, opening, seconds) {
  const ventTime = Math.max(0, seconds) * opening;
  if (!ventTime) return { pressure: bottle.pressure, co2Pressure: bottle.co2Pressure, dissolved: bottle.dissolved, bubbleRate: 0 };
  const pressureDecay = Math.exp(-3.1 * ventTime);
  const pressure = airPressure + (bottle.pressure - airPressure) * pressureDecay;
  const co2Pressure = co2InAir + (bottle.co2Pressure - co2InAir) * pressureDecay;
  const flatSoda = dissolvedAt(co2InAir);
  const dissolved = flatSoda + (bottle.dissolved - flatSoda) * Math.exp(-0.32 * ventTime);
  const bubbleRate = Math.max(0, dissolved - dissolvedAt(co2Pressure)) * opening;
  return { pressure, co2Pressure, dissolved, bubbleRate };
}
