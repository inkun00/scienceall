const gravity = 9.81;
const springRate = 49.05; // N/m; each 50 g mass adds one centimetre
const unloadedMass = .12; // kg, hook and pan
const springLength = .12; // m, unloaded natural length before taring
const origin = { x: 0, y: 0, z: 0 };

// The rail permits only vertical motion. The zero on the scale already includes
// the extension from the pan's weight, while the spring joint uses its true length.
export async function createSpringScale(startCm, loadedCm) {
  const { loadRapier } = await import('./piston3d.js');
  const rapier = await loadRapier();
  const world = new rapier.World({ x: 0, y: -gravity, z: 0 });
  world.timestep = 1 / 60;
  const loadedMass = unloadedMass + (loadedCm / 100) * springRate / gravity;
  const damping = 2 * .55 * Math.sqrt(loadedMass * springRate); // N s/m, about 55% of critical
  const tare = unloadedMass * gravity / springRate;
  const anchor = world.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(0, springLength + tare, 0));
  const pan = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(0, -startCm / 100, 0)
    .enabledTranslations(false, true, false).lockRotations().setAdditionalMass(loadedMass).setCanSleep(false));
  world.createImpulseJoint(rapier.JointData.spring(springLength, springRate, damping, origin, origin), anchor, pan, true);
  return {
    step() {
      world.step();
      const extension = -pan.translation().y * 100;
      const steady = Math.abs(pan.linvel().y) < .0042 && Math.abs(extension - loadedCm) < .025;
      return { extension: steady ? loadedCm : extension, steady };
    },
    free: () => world.free(),
  };
}
