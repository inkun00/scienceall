import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGasParticles, modelChamberHeight, moveGasParticles, particleInset, particleSpeedRatio, representativeParticleCount,
} from '../app/physics/gasParticles.js';

test('the representative speed follows the square root of absolute temperature', () => {
  assert.equal(particleSpeedRatio(20), 1);
  assert.equal(particleSpeedRatio(55), Math.sqrt(328.15 / 293.15));
  assert.ok(particleSpeedRatio(4) < 1);
});

test('compressing at the same temperature preserves speed on the drawing scale', () => {
  const start = { x: 0.35, y: 0.42, vx: 22, vy: 16 };
  const distances = [80, 50].map((volume) => {
    const current = { ...start };
    moveGasParticles([current], { temperatureC: 20, volume, seconds: 0.25 });
    assert.equal(current.vy, start.vy);
    return (current.y - start.y) * (modelChamberHeight(volume) - 2 * particleInset);
  });
  assert.ok(distances.every((distance) => Math.abs(distance - 4) < 1e-10));
  assert.ok(modelChamberHeight(50) < modelChamberHeight(80));
});

test('wall reflection stays in bounds without losing particles or changing base speeds', () => {
  const boundary = { x: 0.99, y: 0.01, z: 0.99, vx: 24, vy: -14, vz: 22 };
  moveGasParticles([boundary], { temperatureC: 20, volume: 60, seconds: 0.2 });
  assert.equal(boundary.vx, -24);
  assert.equal(boundary.vy, 14);
  assert.equal(boundary.vz, -22);

  const particles = createGasParticles();
  const speeds = particles.map(({ vx, vy, vz }) => Math.hypot(vx, vy, vz));
  for (const [volume, temperatureC] of [[80, 20], [50, 20], [90, 55]]) {
    moveGasParticles(particles, { temperatureC, volume, seconds: 50 });
    assert.equal(particles.length, representativeParticleCount);
    for (const [index, particle] of particles.entries()) {
      assert.ok(particle.x >= 0 && particle.x <= 1 && particle.y >= 0 && particle.y <= 1);
      assert.ok(particle.z >= 0 && particle.z <= 1);
      assert.equal(Math.hypot(particle.vx, particle.vy, particle.vz), speeds[index]);
    }
  }
});
