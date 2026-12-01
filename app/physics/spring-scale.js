import { loadMatter } from './matter.js';

// Coordinates are centimetres below the unloaded, tared hook.
export async function createSpringScale(startCm, loadedCm) {
  const { Engine, Bodies, Body, Composite } = await loadMatter();
  const engine = Engine.create({ gravity: { x: 0, y: 0 } });
  const rate = 49.05; // N/m
  const kg = .12 + (loadedCm / 100) * rate / 9.81; // pan and suspended loads
  const damping = 2 * .55 * Math.sqrt(kg * rate);
  const dt = 1000 / 60;
  const pan = Bodies.circle(0, startCm, 1, { frictionAir: 0 });
  Body.setMass(pan, kg);
  Composite.add(engine.world, pan);
  return {
    step() {
      const speed = pan.velocity.y * 60 / 100;
      const force = rate * (loadedCm - pan.position.y) / 100 - damping * speed;
      Body.applyForce(pan, pan.position, { x: 0, y: force * 100 / 1e6 });
      Engine.update(engine, dt);
      const steady = Math.abs(pan.velocity.y) < .007 && Math.abs(pan.position.y - loadedCm) < .025;
      return { extension: steady ? loadedCm : pan.position.y, steady };
    },
    free() { Composite.clear(engine.world, false); Engine.clear(engine); },
  };
}
