import assert from 'node:assert/strict';
import test from 'node:test';
import { readSound, stablePitch } from './sound-sensor.js';

const rate = 48000;
const makeSample = (wave, sampleRate = rate) => Float32Array.from({ length: 4096 }, (_, index) => wave(index / sampleRate));
const tone = (hertz, amplitude = .2) => (time) => Math.sin(2 * Math.PI * hertz * time) * amplitude;

test('reports a stable single frequency at more than one audio context sample rate', () => {
  for (const sampleRate of [44100, rate]) {
    for (const frequency of [110, 440, 660, 1450]) {
      const reading = readSound(makeSample(tone(frequency), sampleRate), sampleRate, 'pitch');
      assert.equal(reading.quality, 'readable');
      assert.ok(Math.abs(reading.value - frequency) < 5, `${frequency} read as ${reading.value}`);
    }
  }
});

test('suppresses frequency for silence, noise and a missing fundamental', () => {
  const silence = new Float32Array(4096);
  assert.deepEqual(readSound(silence, rate, 'pitch'), { value: null, quality: 'quiet' });
  assert.deepEqual(readSound(silence, rate, 'volume'), { value: 0, quality: 'quiet' });

  let seed = 17;
  const noise = makeSample(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 31 - 1) * .18;
  });
  assert.deepEqual(readSound(noise, rate, 'pitch'), { value: null, quality: 'unclear' });
  const mixed = makeSample((time) => tone(440)(time) + tone(660)(time));
  assert.deepEqual(readSound(mixed, rate, 'pitch'), { value: null, quality: 'unclear' });
});

test('relative level rises with amplitude while pitch requires three consistent samples', () => {
  const soft = readSound(makeSample(tone(440, .03)), rate, 'volume');
  const loud = readSound(makeSample(tone(440, .25)), rate, 'volume');
  assert.ok(loud.value > soft.value + 20);
  assert.equal(stablePitch([440, 441]), null);
  assert.equal(stablePitch([441, null, 439]), null);
  assert.equal(stablePitch([440, 660, 440]), null);
  assert.equal(stablePitch([440.1, 443, 439]), 440);
});
