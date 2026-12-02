import { loadMatter } from './matter.js';

const bodyWidth = 60;

export function compassBearing(point, bars) {
  // Screen north is up. Add a uniform background field and both poles of each bar.
  let east = 0;
  let south = -1;
  for (const { x, y, northAngle } of bars) {
    for (const sign of [-1, 1]) {
      const dx = point.x - (x + sign * 25 * Math.cos(northAngle));
      const dy = point.y - (y + sign * 25 * Math.sin(northAngle));
      const strength = sign * 5000 / (dx * dx + dy * dy + 100) ** 1.5;
      east += strength * dx;
      south += strength * dy;
    }
  }
  return (Math.atan2(east, -south) * 180 / Math.PI + 360) % 360;
}

export function startGap(far) { return far ? 76 : 34; }

export async function createMagnetTrial({ samePoles, far = false, gap = startGap(far), center = 0, wall = 116 }) {
  const { Bodies, Body, Composite, Engine } = await loadMatter();
  const engine = Engine.create({ gravity: { x: 0, y: 0, scale: 0 } });
  const halfDistance = (bodyWidth + gap) / 2;
  const properties = { frictionAir: .075, friction: 0, restitution: 0 };
  const left = Bodies.rectangle(center - halfDistance, 0, bodyWidth, 18, properties);
  const right = Bodies.rectangle(center + halfDistance, 0, bodyWidth, 18, properties);
  for (const body of [left, right]) { Body.setMass(body, 1); Body.setInertia(body, Infinity); }
  Composite.add(engine.world, [left, right, Bodies.rectangle(-wall, 0, 18, 70, { isStatic: true }), Bodies.rectangle(wall, 0, 18, 70, { isStatic: true })]);
  return {
    step() {
      const distance = Math.max(bodyWidth, right.position.x - left.position.x);
      // A softened axial dipole model makes the interaction weaker at greater separation.
      const force = (samePoles ? 1 : -1) * .00032 * (80 / distance) ** 4;
      Body.applyForce(left, left.position, { x: -force, y: 0 });
      Body.applyForce(right, right.position, { x: force, y: 0 });
      Engine.update(engine, 1000 / 60);
      return { left: left.position.x, right: right.position.x, gap: Math.max(0, right.position.x - left.position.x - bodyWidth) };
    },
    dispose() { Composite.clear(engine.world, false, true); Engine.clear(engine); },
  };
}

export async function magnetMotion(options) {
  const trial = await createMagnetTrial(options);
  try {
    let state;
    for (let i = 0; i < 55; i++) state = trial.step();
    return Math.round(state.gap);
  } finally {
    trial.dispose();
  }
}
