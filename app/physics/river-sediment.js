import { loadMatter } from './matter.js';

export const sedimentStepMs = 1000 / 60;
const hillStart = { x: 26, y: 53 };
const hillEnd = { x: 251, y: 132 };
const hillAngle = Math.atan2(hillEnd.y - hillStart.y, hillEnd.x - hillStart.x);

export async function createSedimentFlow(sourceX) {
  const { Body, Bodies, Composite, Engine } = await loadMatter();
  const world = Engine.create({ gravity: { x: 0, y: 1, scale: .001 } });
  const slopes = [
    Bodies.rectangle((hillStart.x + hillEnd.x) / 2, (hillStart.y + hillEnd.y) / 2,
      Math.hypot(hillEnd.x - hillStart.x, hillEnd.y - hillStart.y), 12, { angle: hillAngle, isStatic: true, friction: .008 }),
    Bodies.rectangle(324, 174, 153, 12, { isStatic: true, friction: .14 }),
    Bodies.rectangle(394, 153, 10, 54, { isStatic: true }),
    Bodies.rectangle(247, 159, 8, 23, { isStatic: true }),
  ];
  const particles = Array.from({ length: 6 }, (_, index) => {
    const x = Math.max(32, Math.min(69, sourceX)) + index * 17;
    const y = hillStart.y + (x - hillStart.x) * Math.tan(hillAngle) - 17;
    return Bodies.circle(x, y, 3.2 + index % 3 * .6, { friction: .006, restitution: .08, frictionAir: .01 });
  });
  Composite.add(world.world, [...slopes, ...particles]);
  let elapsed = 0;

  const positions = () => particles.map(({ position: { x, y }, circleRadius: radius }) => ({ x, y, radius }));
  return {
    positions,
    step() {
      for (const body of particles) {
        if (body.position.x < 247) {
          Body.applyForce(body, body.position, { x: body.mass * .00031, y: 0 });
        } else {
          Body.setVelocity(body, { x: body.velocity.x * .92, y: body.velocity.y });
        }
      }
      Engine.update(world, sedimentStepMs);
      elapsed++;
      const coordinates = positions();
      const hasTravelled = coordinates.some(({ x }) => x > 158);
      const deposited = coordinates.every(({ x, y }) => x >= 249 && y > 157);
      const still = deposited && particles.every(({ speed }) => speed < .4);
      return { coordinates, phase: still ? 3 : hasTravelled ? 2 : 1, finished: still || elapsed >= 270 };
    },
    free() {
      Composite.clear(world.world, false, true);
      Engine.clear(world);
    },
  };
}
