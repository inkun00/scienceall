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

export function measureLift({ sealed, displacement }, height) {
  if (!sealed) return externalPressure;
  const volume = initialVolume - displacement + height * areaInSquareCentimeters;
  return externalPressure * initialVolume / volume;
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
