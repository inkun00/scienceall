export const rampHeight = 1;
const timestep = 1 / 60;
const pushSteps = 99; // 1.65 seconds at 60 Hz
const gravity = 9.81;
const halfCart = .06;
const halfStop = .1;
const origin = { x: 0, y: 0, z: 0 };

export async function createRampSimulation({ length, start, strength }) {
  const { loadRapier } = await import('./piston3d.js');
  const Rapier = await loadRapier();
  const world = new Rapier.World({ x: 0, y: -gravity, z: 0 });
  world.timestep = timestep;
  world.maxCcdSubsteps = 4;
  const angle = Math.asin(rampHeight / length);
  const axis = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
  const rotation = { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) };
  const track = world.createRigidBody(Rapier.RigidBodyDesc.fixed());
  const cart = world.createRigidBody(Rapier.RigidBodyDesc.dynamic()
    .setTranslation(axis.x * start, axis.y * start, 0).setCcdEnabled(true).setCanSleep(false));
  // The track guides the wheels along the incline, so the world gravity
  // vector itself supplies the load both along and against the track.
  world.createImpulseJoint(Rapier.JointData.prismatic(origin, origin, axis), track, cart, true);
  world.createCollider(Rapier.ColliderDesc.cuboid(halfCart, halfCart, .1)
    .setRotation(rotation).setMass(1).setFriction(0).setRestitution(0), cart);
  for (const distance of [-halfStop - halfCart, length + halfStop + halfCart]) {
    world.createCollider(Rapier.ColliderDesc.cuboid(halfStop, .2, .2)
      .setTranslation(axis.x * distance, axis.y * distance, 0).setRotation(rotation)
      .setFriction(0).setRestitution(0));
  }
  const newtons = strength * 1.4;
  cart.addForce({ x: axis.x * newtons, y: axis.y * newtons, z: 0 }, true);
  return {
    step() {
      world.step();
      const position = cart.translation();
      const distance = Math.max(0, Math.min(length, position.x * axis.x + position.y * axis.y));
      return length - distance < .009 ? length : distance;
    },
    dispose() { world.free(); },
  };
}

export async function animateRampPush({ length, start, strength, signal, onFrame }) {
  const simulation = await createRampSimulation({ length, start, strength });
  if (signal.aborted) {
    simulation.dispose();
    return start;
  }

  return new Promise((resolve, reject) => {
    let frame;
    let lastTime = performance.now();
    let accumulator = 0;
    let steps = 0;
    let position = start;

    function cleanup() {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', stop);
      simulation.dispose();
    }

    function stop() {
      cleanup();
      resolve(position);
    }

    function update(now) {
      try {
        accumulator += Math.min(.1, (now - lastTime) / 1000);
        lastTime = now;
        while (accumulator >= timestep && steps < pushSteps && position < length) {
          position = simulation.step();
          accumulator -= timestep;
          steps++;
        }
        onFrame(position);
        if (steps === pushSteps || position === length) stop();
        else frame = requestAnimationFrame(update);
      } catch (error) {
        cleanup();
        reject(error);
      }
    }

    signal.addEventListener('abort', stop, { once: true });
    frame = requestAnimationFrame(update);
  });
}

