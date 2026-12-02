import { gasBaseline } from '../gas.js';

// SI inside the solver. Display and saved state use °C, mL, mL/s and kPa.
// A sealed 80 mL air sample is at 100 kPa under the bare piston at 20 °C.
const room = 20;
const kelvinOffset = 273.15;
const mlPerCubicMeter = 1e6;
const gravity = 9.81;
const area = 4e-4; // m², 4 cm² piston face
export const cylinderStrokePerMl = 1 / (area * mlPerCubicMeter);
const pistonMass = .12; // kg
const loadMass = gasBaseline.loadPressure * 1000 * area / gravity;
const atmosphere = gasBaseline.pressure * 1000 - pistonMass * gravity / area;
const pistonDrag = 112; // N s/m, seal damping; dissipated heat goes to the surroundings
const gasNR = gasBaseline.pressure * 1000 * gasBaseline.volume / mlPerCubicMeter / gasBaseline.kelvin;
const gasCv = 2.5 * gasNR; // J/K for the sealed sample of diatomic ideal gas
const gammaMinusOne = gasNR / gasCv;
const minVolume = 20;
const maxVolume = 100;
// Dimensions of this modeled apparatus, not calibration to a particular product.
// SCHOTT borosilicate 3.3: 2230 kg/m³, cp ~830 J/(kg K); NIST Al cp ~897 J/(kg K).
// https://www.schott.com/en-us/products/borofloat-p1000314/technical-details
// https://webbook.nist.gov/cgi/cbook.cgi?ID=C7429905&Mask=2
const aluminiumDensity = 2700; // kg/m³
const aluminiumCp = 897;
const plateMass = Math.PI * .030 ** 2 * .008 * aluminiumDensity; // 60 × 8 mm disk
const baseMass = Math.PI * .020 ** 2 * .009 * aluminiumDensity; // 40 × 9 mm disk
const plateCapacity = plateMass * aluminiumCp;
const baseCapacity = baseMass * aluminiumCp;
const innerRadius = Math.sqrt(area / Math.PI);
const outerRadius = innerRadius + .0015;
const wallLength = maxVolume * cylinderStrokePerMl;
const wallMass = Math.PI * (outerRadius ** 2 - innerRadius ** 2) * wallLength * 2230;
const wallCapacity = wallMass * 830;
const outsideArea = 2 * Math.PI * outerRadius * wallLength;
const ratedPower = 24; // W
export const cylinderApparatus = {
  pistonAreaCm2: area * 1e4,
  weightGrams: loadMass * 1000,
  maximumWatts: ratedPower,
  plateGrams: Math.round(plateMass * 1000), baseGrams: Math.round(baseMass * 1000), glassGrams: Math.round(wallMass * 1000),
};
// Effective film/contact coefficients are apparatus assumptions. Long-wave
// radiation and natural convection of dry surfaces are linearized near room temperature.
const plateToBase = .75; // W/K, seated dry contact
const baseToWall = .065; // W/K, aluminum support rails and collar
const plateToRoom = .50; // W/K, including conduction into the heater housing
const baseToRoom = .020; // W/K, dry metal
const baseWater = 180 * (2 * Math.PI * .020 * .009); // W/K, immersed side of the base
const wallWater = outsideArea / (1 / 180 + .00075 / 1.2); // water film + half the glass thickness
const wallToRoom = 9 * outsideArea; // W/K
const baseToAir = 7 * area; // W/K, inner bottom face
const shellToAirPerMl = 5 * 2 * Math.PI * innerRadius * cylinderStrokePerMl; // W/(K mL)
const maxStep = 1 / 240;
const bound = (value, min, max) => Math.max(min, Math.min(max, value));
const valid = (value, fallback) => Number.isFinite(value) ? value : fallback;

function conditions({ weights = 0, heaterOn = false, power = 0, bathTemp, bathContact = 1, baseWet = bathContact, wallWet = bathContact, onPlate = true } = {}) {
  const count = bound(Math.round(valid(weights, 0)), 0, 3);
  const mass = pistonMass + count * loadMass;
  const bath = Number.isFinite(bathTemp) ? bound(bathTemp, 0, 100) : null;
  const plate = onPlate && bath === null;
  return {
    weights: count, mass, bath, plate,
    baseWet: bath === null ? 0 : bound(valid(baseWet, 0), 0, 1),
    wallWet: bath === null ? 0 : bound(valid(wallWet, 0), 0, 1),
    outside: atmosphere + mass * gravity / area,
    // The heating element also consumes power when the cylinder is on the bench.
    watts: heaterOn ? ratedPower * bound(valid(power, 0), 0, 100) / 100 : 0,
  };
}

function pressurePa(temp, volume) {
  return gasNR * (temp + kelvinOffset) * mlPerCubicMeter / volume;
}

function heatFlows(temp, plateTemp, baseTemp, wallTemp, volume, setup) {
  const intoBase = setup.plate ? plateToBase * (plateTemp - baseTemp) : 0;
  const intoWall = baseToWall * (baseTemp - wallTemp);
  const bottomGas = baseToAir * (baseTemp - temp);
  const wallGas = shellToAirPerMl * volume * (wallTemp - temp);
  const waterTemp = setup.bath ?? room;
  const bathBase = setup.baseWet * baseWater * (waterTemp - baseTemp);
  const bathWall = setup.wallWet * wallWater * (waterTemp - wallTemp);
  return {
    plate: setup.watts - intoBase + plateToRoom * (room - plateTemp),
    base: intoBase - intoWall - bottomGas + bathBase + (1 - setup.baseWet) * baseToRoom * (room - baseTemp),
    wall: intoWall - wallGas + bathWall + (1 - setup.wallWet) * wallToRoom * (room - wallTemp),
    gas: bottomGas + wallGas, bath: -bathBase - bathWall,
  };
}

export function createCylinderState({ temp = room, weights = 0, snapshot } = {}) {
  const gasTemp = bound(valid(snapshot?.temp, valid(temp, room)), -150, 350);
  const initialVolume = gasNR * (gasTemp + kelvinOffset) * mlPerCubicMeter / conditions({ weights }).outside;
  return {
    temp: gasTemp,
    plateTemp: bound(valid(snapshot?.plateTemp, room), -150, 350),
    baseTemp: bound(valid(snapshot?.baseTemp, gasTemp), -150, 350),
    wallTemp: bound(valid(snapshot?.wallTemp, gasTemp), -150, 350),
    volume: bound(valid(snapshot?.volume, initialVolume), minVolume, maxVolume),
    velocity: bound(valid(snapshot?.velocity, 0), -5000, 5000),
  };
}

// A landing weight moves with the piston after contact. Momentum is conserved
// through this short inelastic impact; its kinetic energy loss stays in the solids.
export function landCylinderWeight(state, previousWeights, downwardSpeed = 0) {
  const oldMass = conditions({ weights: previousWeights }).mass;
  const addedSpeed = Math.max(0, valid(downwardSpeed, 0));
  const velocity = (oldMass * state.velocity - loadMass * addedSpeed / cylinderStrokePerMl) / (oldMass + loadMass);
  return { ...state, velocity };
}

export function stepCylinder(state, controls, seconds) {
  return advanceCylinder(state, controls, seconds).cylinder;
}

// The same internal heat flow is removed from a finite water bath, including
// heat stored in the metal and glass. The optional bath capacity is in J/K.
export function advanceCylinder(state, controls, seconds, bathCapacity = Infinity) {
  const setup = conditions(controls);
  if (!Number.isFinite(seconds) || seconds <= 0) return { cylinder: state, bathTemp: setup.bath };
  const steps = Math.ceil(seconds / maxStep);
  const dt = seconds / steps;
  const inertiaTime = setup.mass / pistonDrag;
  const response = -Math.expm1(-dt / inertiaTime);
  let { temp, plateTemp, baseTemp, wallTemp, volume, velocity } = state;
  for (let i = 0; i < steps; i++) {
    // F = A(Pinside − Patmosphere) − mg − b v. Integrate the viscous
    // term analytically over each small step (important for the bare piston).
    const force = (pressurePa(temp, volume) - setup.outside) * area;
    const terminal = force / pistonDrag * area * mlPerCubicMeter;
    const displacement = terminal * dt + (velocity - terminal) * inertiaTime * response;
    const reached = volume + displacement;
    const nextVolume = bound(reached, minVolume, maxVolume);
    velocity = nextVolume === reached ? velocity + (terminal - velocity) * response : 0;

    // PV^gamma is constant during the brief mechanical substep. This
    // accounts for compression heating / expansion cooling (dU = −P dV).
    const compressed = (temp + kelvinOffset) * (volume / nextVolume) ** gammaMinusOne - kelvinOffset;
    const flow = heatFlows(compressed, plateTemp, baseTemp, wallTemp, nextVolume, setup);
    temp = compressed + flow.gas * dt / gasCv;
    plateTemp += flow.plate * dt / plateCapacity;
    baseTemp += flow.base * dt / baseCapacity;
    wallTemp += flow.wall * dt / wallCapacity;
    if (Number.isFinite(bathCapacity)) setup.bath += flow.bath * dt / bathCapacity;
    volume = nextVolume;
  }
  return { cylinder: { temp, plateTemp, baseTemp, wallTemp, volume, velocity }, bathTemp: setup.bath };
}

export function readCylinder(state, controls) {
  const setup = conditions(controls);
  const { temp, plateTemp, baseTemp, wallTemp, volume, velocity } = state;
  const pressure = pressurePa(temp, volume) / 1000;
  const externalPressure = setup.outside / 1000;
  // At a hard stop the wall can carry the residual pressure difference.
  const atStop = (volume === maxVolume && pressure >= externalPressure)
    || (volume === minVolume && pressure <= externalPressure);
  const flow = heatFlows(temp, plateTemp, baseTemp, wallTemp, volume, setup);
  const gasRate = flow.gas / gasCv
    - gammaMinusOne * (temp + kelvinOffset) * velocity / volume;
  const plateRate = flow.plate / plateCapacity;
  return {
    ...state, pressure, externalPressure, weights: setup.weights, heaterWatts: setup.watts, plateSteady: Math.abs(plateRate) < .04,
    stable: Math.abs(velocity) < .10 && (atStop || Math.abs(pressure - externalPressure) < .10)
      && Math.abs(gasRate) < .04 && Math.abs(flow.base / baseCapacity) < .04
      && Math.abs(flow.wall / wallCapacity) < .04 && (!setup.plate || Math.abs(plateRate) < .04),
  };
}
