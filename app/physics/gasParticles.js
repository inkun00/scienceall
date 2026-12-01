export const representativeParticleCount = 18;
export const modelChamberWidth = 212;
export const particleInset = 4;
const celsiusOffset = 273.15;

export function particleSpeedRatio(temperatureC) {
  return Math.sqrt((temperatureC + celsiusOffset) / (20 + celsiusOffset));
}

export function modelChamberHeight(volume) {
  return 1.46 * volume;
}

const fraction = (number) => number - Math.floor(number);

export function createGasParticles() {
  return Array.from({ length: representativeParticleCount }, (_, index) => {
    const angle = index * 2.399963 + 0.55;
    const speed = 18 + 26 * fraction(index * 0.381966 + 0.53);
    return {
      x: 0.08 + 0.84 * fraction(index * 0.618034 + 0.28),
      y: 0.08 + 0.84 * fraction(index * 0.414214 + 0.37),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
    };
  });
}

function reflect(position, velocity, span, travel) {
  const phase = fraction((position + velocity * travel / span) / 2) * 2;
  if (phase === 0) return [0, Math.abs(velocity)];
  if (phase === 1) return [1, -Math.abs(velocity)];
  return phase < 1 ? [phase, velocity] : [2 - phase, -velocity];
}

export function moveGasParticles(particles, { temperatureC, volume, seconds }) {
  const openWidth = modelChamberWidth - 2 * particleInset;
  const openHeight = modelChamberHeight(volume) - 2 * particleInset;
  const travel = particleSpeedRatio(temperatureC) * seconds;
  // Positions use the chamber's proportions; velocities use the same distance scale at every volume.
  for (const particle of particles) {
    [particle.x, particle.vx] = reflect(particle.x, particle.vx, openWidth, travel);
    [particle.y, particle.vy] = reflect(particle.y, particle.vy, openHeight, travel);
  }
}
