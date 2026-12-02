import RAPIER from '@dimforge/rapier3d-compat';
import { gasBaseline } from '../gas.js';

const gravity = 9.81;
const pistonMass = 0.55;
const forcePerPressure = 0.4;
const { pressure, volume, kelvin, loadPressure } = gasBaseline;
export const chamberFloor = -0.95;
export const chamberSpan = 2.04;
export const pistonTimestep = 1 / 60;

let physicsReady;

export function initializePhysics() {
  physicsReady ??= RAPIER.init().catch((error) => {
    physicsReady = undefined;
    throw error;
  });
  return physicsReady;
}

export async function loadRapier() {
  await initializePhysics();
  return RAPIER;
}

export function pistonSetting({ temp, volume: measuredVolume, weights }) {
  const totalPressure = pressure + weights * loadPressure;
  const kelvinRatio = Number.isFinite(temp) ? (temp + 273.15) / kelvin : measuredVolume * totalPressure / (pressure * volume);
  const fill = (volume / 100) * kelvinRatio * (pressure / totalPressure);
  return { kelvinRatio, weights, target: chamberFloor + chamberSpan * fill };
}

export function createPiston(setting) {
  const physics = new RAPIER.World({ x: 0, y: -gravity, z: 0 });
  physics.timestep = pistonTimestep;
  const ambientForce = pressure * forcePerPressure - pistonMass * gravity;
  const mass = (weights) => pistonMass + loadPressure * forcePerPressure * weights / gravity;
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(0, setting.target, 0)
    .setAdditionalMass(mass(setting.weights))
    .enabledTranslations(false, true, false)
    .lockRotations()
    .setLinearDamping(7.5)
    .setCanSleep(false));
  let current = setting;
  let steps = 0;

  function settle() {
    body.setTranslation({ x: 0, y: current.target, z: 0 }, false);
    body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    body.resetForces(false);
  }

  return {
    position: () => body.translation().y,
    update(next) {
      current = next;
      steps = 0;
      body.setAdditionalMass(mass(next.weights), true);
    },
    settle,
    advance() {
      // The sealed gas follows P × V / T = constant. Ambient force and gravity on the
      // piston and added weights give the total outside pressure in the activity.
      const fill = 100 * (body.translation().y - chamberFloor) / chamberSpan;
      const internalPressure = pressure * volume * current.kelvinRatio / Math.max(fill, 5);
      body.resetForces(false);
      body.addForce({ x: 0, y: internalPressure * forcePerPressure - ambientForce, z: 0 }, false);
      physics.step();
      steps += 1;
      const resting = Math.abs(body.translation().y - current.target) < 0.001 && Math.abs(body.linvel().y) < 0.01;
      if (resting || steps === 240) { settle(); return false; }
      return true;
    },
    free: () => physics.free(),
  };
}
