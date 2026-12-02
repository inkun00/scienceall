import { bowlCapacity, bowlContents } from './mixing-bowl.js';
import { tiltedSurface } from './mix-pouring.js';
import { waterVolume } from './water-density.js';

export const probeRack = { x: 210, y: 32 };
export const probeLength = 31;
const air = 20;

// Probe and vessel positions are in the same board coordinates as their models.
// A clipped probe ends just above the vessel bottom. A dry probe reads the room.
export function probePoint(dock, vessels) {
  if (!vessels[dock]) return probeRack;
  const v = vessels[dock];
  const x = dock === 'bowl' ? 15 : 6, y = v.floor - 1 - probeLength;
  const angle = v.angle ?? 0, sin = Math.sin(angle), cos = Math.cos(angle);
  return { x: v.x + cos * x + sin * y, y: v.y - sin * x + cos * y, angle };
}

export function probeVessels(poses, kettle, mixture, seat, held) {
  const waterAngle = held?.kind === 'water' ? held.angle : 0;
  const bowlAngle = held?.kind === 'bowl' ? held.angle : 0;
  const bowl = bowlContents(mixture);
  return {
    water: { ...(poses.water ?? { x: 66, y: seat === 'plate' ? 125 : 43 }),
      angle: waterAngle, surface: tiltedSurface('water', waterAngle, waterVolume(kettle.waterMass, kettle.waterTemperature ?? air)),
      floor: 16, rim: -12, radius: 16, temperature: kettle.waterTemperature },
    bowl: { ...(poses.bowl ?? { x: 200, y: 149 }), floor: 21,
      angle: bowlAngle, surface: tiltedSurface('bowl', bowlAngle, bowlCapacity * bowl.level),
      rim: -22, radius: 29, temperature: mixture.temperature },
  };
}

export function probeContact(point, vessels, atRim = false) {
  const tipX = point.x + probeLength * Math.sin(point.angle ?? 0);
  const tipY = point.y + probeLength * Math.cos(point.angle ?? 0);
  for (const [id, v] of Object.entries(vessels)) {
    const dx = tipX - v.x, dy = tipY - v.y;
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const localX = cos * dx - sin * dy, localY = sin * dx + cos * dy;
    if (Math.abs(localX) > v.radius || localY < v.rim - 3 || localY > v.floor + (atRim ? 5 : 0)) continue;
    if (atRim || dy >= -v.surface) return id;
  }
  return null;
}

// Newton's law of cooling for a low-mass sensor. Model response times differ in air and stirred water.
export function advanceProbe(temperature, medium, seconds) {
  if (!(seconds > 0)) return temperature;
  const target = Number.isFinite(medium) ? medium : air;
  const tau = Number.isFinite(medium) ? 2.8 : 14;
  return target + (temperature - target) * Math.exp(-seconds / tau);
}
