import { pneumaticLift } from './phenomena.js';

export const liftTarget = 6;
export const liftStroke = 8;
export const liftMaxPush = 22;
export const liftMinTrialPush = 12;
export const liftLoads = { light: 5, heavy: 12 };
export const liftTimestep = 1 / 60;
export const equilibrateLift = pneumaticLift;

const gravity = 9.81;
const toMeters = 0.01;
const initialVolume = 30;
const externalPressure = 100;
const areaInSquareCentimeters = 2;
const newtonsPerKpa = areaInSquareCentimeters * 0.1;

// Charge in equivalent mL at atmospheric pressure (nRT / P0). A wide
// coupling vents the working chamber. An intake check valve admits fresh
// air on the return stroke, without restoring gas that has already escaped.
export function liftCharge(current, sealed, push) {
  const deadAndInlet = initialVolume - push;
  if (!sealed || !current.sealed) return deadAndInlet;
  return Math.max(deadAndInlet, current.charge ?? initialVolume);
}

export function liftEvidence(current, reading) {
  const { sealed, push, cargo } = current;
  if (push < liftMinTrialPush || !reading.steady || current.delivered) return null;
  if (sealed && (current.charge ?? initialVolume) < initialVolume) return null;
  const key = cargo + '/' + push;
  const kind = sealed ? 'sealedTrial' : 'leak';
  const opposite = sealed ? 'leak' : 'sealedTrial';
  const match = current.trials?.[key]?.[opposite] ??
    (current[opposite]?.cargo === cargo && current[opposite]?.push === push ? current[opposite] : null);
  const reached = current.reached || (sealed && cargo === 'light' && reading.height >= liftTarget);
  if (current.trials?.[key]?.[kind] && !(!current.reached && reached)) return null;
  const sample = { push, cargo, height: reading.height, pressure: reading.pressure };
  const paired = Boolean(current.paired || match);
  const trials = { ...current.trials, [key]: { ...current.trials?.[key], [kind]: sample } };
  return { trials, reached, paired, delivered: paired && reached,
    ...(!current.paired ? { [kind]: sample, ...(match ? { [opposite]: match } : {}) } : {}) };
}

export function measureLift({ sealed, displacement, charge = initialVolume }, height) {
  if (!sealed) return externalPressure;
  const volume = initialVolume - displacement + height * areaInSquareCentimeters;
  return externalPressure * charge / volume;
}

export async function initializeLift() {
  const [{ default: Rapier }, { initializePhysics }] = await Promise.all([
    import('@dimforge/rapier3d-compat'),
    import('./piston3d.js'),
  ]);
  await initializePhysics();
  return Rapier;
}

export function createLiftMotion(Rapier, settings) {
  const world = new Rapier.World({ x: 0, y: -gravity, z: 0 });
  world.timestep = liftTimestep;
  let current = settings;
  let target = equilibrateLift(settings).height;
  let steps = 0;
  const body = world.createRigidBody(Rapier.RigidBodyDesc.dynamic()
    .setTranslation(0, target * toMeters, 0)
    .setAdditionalMass(settings.load / gravity)
    .enabledTranslations(false, true, false)
    .lockRotations()
    .setLinearDamping(18)
    .setCanSleep(false));

  function position() {
    return Math.max(0, Math.min(liftStroke, body.translation().y / toMeters));
  }

  function place(height) {
    body.setTranslation({ x: 0, y: height * toMeters, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  return {
    position,
    update(next) {
      current = next;
      target = equilibrateLift(next).height;
      body.setAdditionalMass(next.load / gravity, true);
      steps = 0;
    },
    settle() {
      place(target);
    },
    advance() {
      const pressure = measureLift(current, position());
      // Gauge pressure pushes the piston up. The world applies the cargo's weight.
      body.resetForces(false);
      body.addForce({ x: 0, y: (pressure - externalPressure) * newtonsPerKpa, z: 0 }, true);
      world.step();
      steps++;
      const height = body.translation().y / toMeters;
      if (height < 0 || height > liftStroke) place(position());
      const resting = Math.abs(position() - target) < 0.045 && Math.abs(body.linvel().y) < 0.018;
      if (resting || steps === 125) {
        place(target);
        return false;
      }
      return true;
    },
    free: () => world.free(),
  };
}
