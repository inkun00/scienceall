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
const plateCapacity = 3.6; // J/K, effective thermal mass of the heating element
const ratedPower = 24; // W
export const cylinderApparatus = {
  pistonAreaCm2: area * 1e4,
  weightGrams: loadMass * 1000,
  maximumWatts: ratedPower,
};
const plateToGas = .05; // W/K, effective conductance through the cylinder wall
const plateToRoom = .55; // W/K
const gasToRoom = .004; // W/K
const dryCylinderToRoom = .030; // W/K, exposed walls and base of the unmounted cylinder
const bathToGas = .062; // W/K at the working immersion depth
const minVolume = 20;
const maxVolume = 100;
const maxStep = 1 / 240;
const bound = (value, min, max) => Math.max(min, Math.min(max, value));
const valid = (value, fallback) => Number.isFinite(value) ? value : fallback;

function conditions({ weights = 0, heaterOn = false, power = 0, bathTemp, bathContact = 1, onPlate = true } = {}) {
  const count = bound(Math.round(valid(weights, 0)), 0, 3);
  const mass = pistonMass + count * loadMass;
  const bath = Number.isFinite(bathTemp) ? bound(bathTemp, 0, 100) : null;
  const plate = onPlate && bath === null;
  return {
    weights: count, mass, bath, plate, bathContact: bound(valid(bathContact, 1), 0, 1),
    outside: atmosphere + mass * gravity / area,
    // The heating element also consumes power when the cylinder is on the bench.
    watts: heaterOn ? ratedPower * bound(valid(power, 0), 0, 100) / 100 : 0,
  };
}

function pressurePa(temp, volume) {
  return gasNR * (temp + kelvinOffset) * mlPerCubicMeter / volume;
}

export function bathHeatWatts(bath, gas, contact) {
  return bathToGas * contact * (bath - gas);
}

function gasHeatRate(temp, plateTemp, { bath, bathContact, plate }) {
  if (bath !== null) return bathHeatWatts(bath, temp, bathContact) + (1 - bathContact) * dryCylinderToRoom * (room - temp);
  if (!plate) return dryCylinderToRoom * (room - temp);
  return plateToGas * (plateTemp - temp) + gasToRoom * (room - temp);
}

function plateHeatRate(temp, plateTemp, { watts, plate }) {
  const intoGas = plate ? plateToGas * (plateTemp - temp) : 0;
  return watts - intoGas - plateToRoom * (plateTemp - room);
}

export function createCylinderState({ temp = room, weights = 0, snapshot } = {}) {
  const gasTemp = bound(valid(snapshot?.temp, valid(temp, room)), -150, 350);
  const initialVolume = gasNR * (gasTemp + kelvinOffset) * mlPerCubicMeter / conditions({ weights }).outside;
  return {
    temp: gasTemp,
    plateTemp: bound(valid(snapshot?.plateTemp, gasTemp), -150, 350),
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
  if (!Number.isFinite(seconds) || seconds <= 0) return state;
  const setup = conditions(controls);
  // After ten minutes under constant inputs these small components have long
  // since converged. This also bounds catch-up work for a suspended browser.
  const elapsed = Math.min(seconds, 600);
  const steps = Math.ceil(elapsed / maxStep);
  const dt = elapsed / steps;
  const inertiaTime = setup.mass / pistonDrag;
  const response = -Math.expm1(-dt / inertiaTime);
  let { temp, plateTemp, volume, velocity } = state;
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
    const intoGas = gasHeatRate(compressed, plateTemp, setup);
    const intoPlate = plateHeatRate(compressed, plateTemp, setup);
    temp = compressed + intoGas * dt / gasCv;
    plateTemp += intoPlate * dt / plateCapacity;
    volume = nextVolume;
  }
  return { temp, plateTemp, volume, velocity };
}

export function readCylinder(state, controls) {
  const setup = conditions(controls);
  const { temp, plateTemp, volume, velocity } = state;
  const pressure = pressurePa(temp, volume) / 1000;
  const externalPressure = setup.outside / 1000;
  // At a hard stop the wall can carry the residual pressure difference.
  const atStop = (volume === maxVolume && pressure >= externalPressure)
    || (volume === minVolume && pressure <= externalPressure);
  const gasRate = gasHeatRate(temp, plateTemp, setup) / gasCv
    - gammaMinusOne * (temp + kelvinOffset) * velocity / volume;
  const plateRate = plateHeatRate(temp, plateTemp, setup) / plateCapacity;
  return {
    ...state, pressure, externalPressure, weights: setup.weights, heaterWatts: setup.watts, plateSteady: Math.abs(plateRate) < .04,
    stable: Math.abs(velocity) < .10 && (atStop || Math.abs(pressure - externalPressure) < .10)
      && Math.abs(gasRate) < .04 && (!setup.plate || Math.abs(plateRate) < .04),
  };
}
