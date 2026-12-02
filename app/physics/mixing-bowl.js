import { waterDensity, waterVolume } from './water-density.js';

export const bowlCapacity = 400; // mL at the top graduation
export const bowlDepth = 39; // projected board units between the base and top graduation
export const insideRadius = 33.5;
const unitsPerCm = Math.cbrt(Math.PI * insideRadius ** 2 * bowlDepth / bowlCapacity);
const area = Math.PI * (insideRadius / unitsPerCm) ** 2;
const iceDensity = .917; // g/mL at 0 °C
export const cubesPerLayer = 12;
export const iceCubeMass = 5; // g per cube in the dispenser
export const bowlRimHeight = 43; // projected height above the inner floor

// Columns of cubes sit on the bowl floor until their submerged ice displaces
// their weight in water. Short columns may rise before an adjacent tall one.
export function bowlContents({ liquidMass, remainingIce = 0, meltedMass = 0, temperature = 20 }) {
  const liquid = waterVolume(liquidMass, temperature ?? 20);
  if (!(remainingIce > 0)) return { level: liquid / bowlCapacity, count: 0, side: 0, columnBases: [], iceTop: 0, wetArea: 0 };
  const count = Math.max(1, Math.ceil((remainingIce + meltedMass) / iceCubeMass - 1e-10));
  const side = Math.cbrt(remainingIce / (iceDensity * count)); // cm
  const columns = Math.min(count, cubesPerLayer);
  const tallColumns = count % columns;
  const shortHeight = Math.floor(count / columns);
  const draftPerCube = side * iceDensity / waterDensity(temperature ?? 20);
  let freeArea = area - columns * side ** 2;
  let depth = 0, waterLeft = liquid;
  for (const [n, height] of [[columns - tallColumns, shortHeight], [tallColumns, shortHeight + 1]]) {
    if (!n) continue;
    const threshold = height * draftPerCube;
    const interval = Math.min(waterLeft / freeArea, threshold - depth);
    depth += interval;
    waterLeft = Math.max(0, waterLeft - interval * freeArea);
    freeArea += n * side ** 2;
  }
  depth += waterLeft / area;
  const columnBases = [];
  let wetCm2 = 0, iceTop = 0;
  for (let i = 0; i < columns; i++) {
    const cubes = shortHeight + Number(i < tallColumns);
    const draft = draftPerCube * cubes;
    const clearance = Math.max(0, depth - draft);
    columnBases.push(clearance * unitsPerCm);
    iceTop = Math.max(iceTop, (clearance + cubes * side) * unitsPerCm);
    // Water reaches the four vertical faces and the underside only after lift-off.
    wetCm2 += 4 * side * Math.min(depth, draft) + (clearance > 0 ? side ** 2 : 0);
  }
  return { level: depth * area / bowlCapacity, count, side: side * unitsPerCm, columnBases, iceTop, wetArea: wetCm2 * 1e-4 };
}
