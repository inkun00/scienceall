// Liquid water at atmospheric pressure, kg/m³ (OpenStax, Table E1).
// Through the normal boiling point; NBS Circular 19, 2nd ed., table 34.
const densities = [[0, 999.84], [4, 999.97], [10, 999.70], [20, 998.21], [30, 995.65],
  [40, 992.2], [60, 983.2], [80, 971.8], [90, 965.3], [100, 958.4]];

export function waterDensity(temperature) {
  const t = Math.min(100, Math.max(0, temperature));
  for (let i = 1; i < densities.length; i++) {
    const [upper, density] = densities[i];
    if (t <= upper) {
      const [lower, start] = densities[i - 1];
      return (start + (density - start) * (t - lower) / (upper - lower)) / 1000; // g/mL
    }
  }
}

export const waterVolume = (mass, temperature) => mass / waterDensity(temperature); // mL
