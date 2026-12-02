// Oblique display of forward depth, in the same 400 × 200 board units as
// the solver. Projection never changes the coordinates used for contacts.
const horizontal = .42;
const vertical = .36;
export const toolDepthLimit = 48;

export function projectBenchPoint({ x, y, z = 0 }) {
  return { x: x + horizontal * z, y: y + vertical * z };
}

export function shiftBenchPoint(origin, start, cursor, depthOnly) {
  const dx = cursor.x - start.x, dy = cursor.y - start.y;
  const z = origin.z ?? 0;
  if (depthOnly) {
    return { x: origin.x, y: origin.y, z: Math.max(-toolDepthLimit, Math.min(toolDepthLimit, z + 1.8 * dy)) };
  }
  return { x: origin.x + dx, y: origin.y + dy, z };
}

export function planarDistance(a, b) {
  return Math.hypot(a.x - b.x, (a.z ?? 0) - (b.z ?? 0));
}
