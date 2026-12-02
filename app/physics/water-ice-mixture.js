export const liquidWaterHeatCapacity = 4.184; // J / (g °C)
export const iceFusionHeat = 333.5; // J / g at 0 °C
export const iceCubeMass = 5; // g per cube in the dispenser

// The ice begins at 0 °C. The vessel and the surrounding air exchange no heat.
export function mixWaterAndIce({ waterMass, iceMass, waterTemperature }) {
  const totalMass = waterMass + iceMass;
  const availableHeat = waterMass * liquidWaterHeatCapacity * waterTemperature;
  const additionalHeat = availableHeat - iceMass * iceFusionHeat;
  const meltedMass = Math.min(iceMass, availableHeat / iceFusionHeat);
  return {
    totalMass,
    meltedMass,
    liquidMass: waterMass + meltedMass,
    remainingIce: iceMass - meltedMass,
    temperature: totalMass ? Math.max(0, additionalHeat) / (totalMass * liquidWaterHeatCapacity) : null,
  };
}

// Ice enters at 0 °C. In this insulated bowl the initial sensible heat is
// either still in the liquid or has been spent melting ice at its surface.
export function readWaterMixture(input, meltedMass = 0) {
  const { waterMass, iceMass, waterTemperature } = input;
  const equilibrium = mixWaterAndIce(input);
  const melted = Math.min(equilibrium.meltedMass, Math.max(0, meltedMass));
  const liquidMass = waterMass + melted;
  const heat = waterMass * liquidWaterHeatCapacity * waterTemperature - melted * iceFusionHeat;
  return {
    totalMass: equilibrium.totalMass, meltedMass: melted, liquidMass, remainingIce: iceMass - melted,
    temperature: liquidMass ? Math.max(0, heat) / (liquidMass * liquidWaterHeatCapacity)
      : iceMass ? 0 : null,
    stable: melted === equilibrium.meltedMass,
  };
}

export function stepWaterMixture(input, meltedMass, seconds) {
  const limit = mixWaterAndIce(input).meltedMass;
  let melted = Math.min(limit, Math.max(0, meltedMass));
  if (!Number.isFinite(seconds) || seconds <= 0 || melted >= limit) return melted;
  const initialHeat = input.waterMass * liquidWaterHeatCapacity * input.waterTemperature;
  // Model the poured ice as dispenser cubes, with surface area
  // shrinking as they melt. The effective water/ice coefficient is in W/(m² K).
  const cubeCount = Math.max(1, Math.ceil(input.iceMass / iceCubeMass));
  let remaining = Math.min(seconds, 3600);
  while (remaining > 0 && melted < limit) {
    const dt = Math.min(remaining, .25);
    const cubeVolume = (input.iceMass - melted) / (cubeCount * 917000); // m³
    const conductance = 500 * 6 * cubeCount * Math.cbrt(cubeVolume) ** 2;
    const capacity = (input.waterMass + melted) * liquidWaterHeatCapacity;
    const heat = initialHeat - melted * iceFusionHeat;
    const transfer = heat * -Math.expm1(-conductance * dt / capacity);
    melted = Math.min(limit, melted + transfer / iceFusionHeat);
    // Below one milligram the remaining energy is < 0.34 J, well below the
    // scale and thermometer resolution. Account for it in the final melt.
    if (limit - melted < .001) melted = limit;
    remaining -= dt;
  }
  return melted;
}
