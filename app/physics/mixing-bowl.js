import { waterDensity, waterVolume } from './water-density.js';

export const bowlCapacity = 400; // mL at the top graduation
export const bowlDepth = 39; // projected board units between the base and top graduation
export const insideRadius = 33.5;
const unitsPerCm = Math.cbrt(Math.PI * insideRadius ** 2 * bowlDepth / bowlCapacity);
const area = Math.PI * (insideRadius / unitsPerCm) ** 2;
const iceDensity = .917; // g/mL at 0 °C
export const cubesPerLayer = 12;

// The cubes rise once buoyancy can support their weight. Before lift-off they
// rest on the bottom, and liquid occupies the space between them.
export function bowlContents({ liquidMass, remainingIce = 0, meltedMass = 0, temperature = 20 }) {
  const liquid = waterVolume(liquidMass, temperature ?? 20);
  if (!(remainingIce > 0)) return { level: liquid / bowlCapacity, count: 0, side: 0, lowerFace: 0 };
  const count = Math.min(30, Math.ceil((remainingIce + meltedMass) / 5));
  const iceVolume = remainingIce / iceDensity;
  const sideCm = Math.cbrt(iceVolume / count);
  const footprint = Math.min(count, cubesPerLayer) * sideCm ** 2;
  const draft = remainingIce / waterDensity(temperature ?? 20) / footprint;
  const depth = Math.min((liquid + draft * footprint) / area, liquid / (area - footprint));
  return { level: depth * area / bowlCapacity, count, side: sideCm * unitsPerCm,
    lowerFace: Math.max(0, depth - draft) * unitsPerCm };
}
