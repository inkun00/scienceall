export const rampHeight = 1;
const timestep = 1 / 60;
const pushDuration = 1.65;
const pixelsPerMeter = 100;
const accelerationScale = pixelsPerMeter / 1e6;
export async function createRampSimulation({ length, start, strength }) {
  const { Engine, Body, Bodies, Composite } = await loadMatter();
  // The physics world's x axis is distance along the track.
  const gravityAlongTrack = -9.81 * rampHeight / length;
  const motion = Engine.create({ gravity: { x: gravityAlongTrack, y: 0, scale: accelerationScale } });
  const cart = Bodies.rectangle(start * pixelsPerMeter, 0, 12, 12, { friction: 0, frictionAir: 0, restitution: 0 });
  Body.setMass(cart, 1);
  Body.setInertia(cart, Infinity);
  const lowerStop = Bodies.rectangle(-16, 0, 20, 40, { isStatic: true });
  const upperStop = Bodies.rectangle(length * pixelsPerMeter + 16, 0, 20, 40, { isStatic: true });
  Composite.add(motion.world, [cart, lowerStop, upperStop]);
  const appliedForce = strength * 1.4 * accelerationScale;
  return {
    step() {
      Body.applyForce(cart, cart.position, { x: appliedForce, y: 0 });
      Engine.update(motion, timestep * 1000);
      const distance = Math.max(0, Math.min(length, cart.position.x / pixelsPerMeter));
      return length - distance < .009 ? length : distance;
    },
    dispose() {
      Composite.clear(motion.world, false, true);
      Engine.clear(motion);
    },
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
    let elapsed = 0;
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
        accumulator += Math.min(.05, (now - lastTime) / 1000) * 2.2;
        lastTime = now;
        while (accumulator >= timestep && elapsed < pushDuration && position < length) {
          position = simulation.step();
          accumulator -= timestep;
          elapsed += timestep;
        }
        onFrame(position);
        if (elapsed >= pushDuration || position === length) stop();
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
import { loadMatter } from './matter.js';

