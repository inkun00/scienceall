export const pitchRange = [90, 1800];
const silenceDb = -64;

function signalStats(samples) {
  let sum = 0;
  let energy = 0;
  let clipped = 0;
  for (const sample of samples) {
    sum += sample;
    energy += sample * sample;
    if (Math.abs(sample) > .985) clipped++;
  }
  const mean = sum / samples.length;
  const power = Math.max(0, energy / samples.length - mean * mean);
  return { mean, power, clipped: clipped / samples.length > .025 };
}

function powerAtPeriod(samples, period) {
  const angle = 2 * Math.PI / period;
  const stepCos = Math.cos(angle);
  const stepSin = Math.sin(angle);
  let cos = 1;
  let sin = 0;
  let real = 0;
  let imaginary = 0;
  for (const x of samples) {
    real += cos * x;
    imaginary += sin * x;
    [cos, sin] = [cos * stepCos - sin * stepSin, sin * stepCos + cos * stepSin];
  }
  return 2 * (real ** 2 + imaginary ** 2) / samples.length ** 2;
}

function refinePeriod(samples, estimate, stride) {
  const lower = Math.max(2, Math.round(estimate) - stride);
  const upper = Math.round(estimate) + stride;
  const compared = samples.length - upper - 1;
  function difference(period) {
    let distance = 0;
    for (let index = 0; index < compared; index++) {
      const delta = samples[index] - samples[index + period];
      distance += delta * delta;
    }
    return distance;
  }
  let best = lower;
  let smallest = difference(lower);
  for (let period = lower + 1; period <= upper; period++) {
    const current = difference(period);
    if (current < smallest) {
      best = period;
      smallest = current;
    }
  }
  const before = difference(best - 1);
  const after = difference(best + 1);
  const bend = before - 2 * smallest + after;
  return bend > 0 ? best + (before - after) / (2 * bend) : best;
}

function findPitch(samples, sampleRate, stats) {
  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const rate = sampleRate / stride;
  const signal = new Float32Array(Math.floor(samples.length / stride));
  for (let index = 0; index < signal.length; index++) {
    let sum = 0;
    for (let offset = 0; offset < stride; offset++) sum += samples[index * stride + offset];
    signal[index] = sum / stride - stats.mean;
  }

  const first = Math.floor(rate / pitchRange[1]);
  const last = Math.min(Math.ceil(rate / pitchRange[0]) + 1, Math.floor(signal.length / 3));
  if (last <= first + 2) return null;
  const differences = new Float32Array(last + 1);
  const compared = signal.length - last;
  let runningSum = 0;
  for (let period = 1; period <= last; period++) {
    let difference = 0;
    for (let index = 0; index < compared; index++) {
      const delta = signal[index] - signal[index + period];
      difference += delta * delta;
    }
    runningSum += difference;
    differences[period] = runningSum > 0 ? difference * period / runningSum : 1;
  }

  for (let period = Math.max(first, 2); period < last; period++) {
    const before = differences[period - 1];
    const at = differences[period];
    const after = differences[period + 1];
    if (at >= .16 || at > before || at > after) continue;
    const bend = before - 2 * at + after;
    const corrected = bend > 0 ? period + (before - after) / (2 * bend) : period;
    const refined = refinePeriod(samples, corrected * stride, stride);
    const frequency = sampleRate / refined;
    if (frequency < pitchRange[0] || frequency > pitchRange[1]) continue;
    // Reject common periods that are absent from the signal, such as a lower
    // difference frequency suggested by two separate notes played together.
    if (powerAtPeriod(signal, refined / stride) < stats.power * .16) return null;
    return frequency;
  }
  return null;
}

export function readSound(samples, sampleRate, mode) {
  const stats = signalStats(samples);
  const db = 10 * Math.log10(stats.power);
  if (!Number.isFinite(db) || db <= silenceDb) return { value: mode === 'volume' ? 0 : null, quality: 'quiet' };
  if (mode === 'volume') {
    const value = Math.max(0, Math.min(100, (db - silenceDb) * 100 / 64));
    return { value: Math.round(value), quality: 'readable' };
  }
  const frequency = stats.clipped ? null : findPitch(samples, sampleRate, stats);
  return { value: frequency, quality: frequency == null ? 'unclear' : 'readable' };
}

export function stablePitch(samples) {
  if (samples.length < 3 || samples.some((sample) => sample == null)) return null;
  const ordered = [...samples].sort((left, right) => left - right);
  const center = ordered[Math.floor(ordered.length / 2)];
  return (ordered.at(-1) - ordered[0]) / center <= .065 ? Math.round(center) : null;
}
