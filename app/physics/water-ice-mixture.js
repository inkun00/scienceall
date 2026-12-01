const liquidWaterHeatCapacity = 4.184; // J / (g °C)
const iceFusionHeat = 333.5; // J / g at 0 °C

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
