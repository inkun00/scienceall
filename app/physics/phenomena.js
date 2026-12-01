export function lunarIllumination(phaseIndex) {
  return (1 - Math.cos((phaseIndex * Math.PI) / 4)) / 2;
}

export function rulerFrequency(lengthCm) {
  return 370 * (8 / lengthCm) ** 2;
}

export function floodedAt(level, elevations) {
  return elevations.map((elevation) => level > elevation);
}

export function pneumaticLift({ sealed, displacement, load }) {
  const initialVolume = 30; // mL
  const outsidePressure = 100; // kPa
  const outletArea = 2; // cm²
  if (!sealed) return { height: 0, pressure: outsidePressure };
  const requiredPressure = outsidePressure + load / (outletArea * 1e-4) / 1000;
  const availableVolume = initialVolume - displacement;
  const equilibriumVolume = outsidePressure * initialVolume / requiredPressure;
  const height = Math.max(0, Math.min(8, (equilibriumVolume - availableVolume) / outletArea));
  return { height, pressure: outsidePressure * initialVolume / (availableVolume + height * outletArea) };
}
