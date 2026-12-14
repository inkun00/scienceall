import {
  airPressure, airPerStroke, idealGasMass, maxPumpStrokes, tankLiters, tankReading,
} from './gasWorkbench2d.js';

// Grams, litres, absolute kPa, seconds. A rigid tank holds room-temperature air.
const ambientDensity = idealGasMass('air', airPressure, 1);
const tankAmbientGas = ambientDensity * tankLiters;
const baseMass = tankReading(0).mass;
const barrelSweep = airPerStroke / ambientDensity;
const deadVolume = 0.012;
const maximumAdded = maxPumpStrokes * airPerStroke;
const displayIncrement = 0.1;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const numberOr = (n, fallback) => Number.isFinite(n) ? n : fallback;
const barrelVolume = (handle) => deadVolume + barrelSweep * handle;
const indicated = (grams) => Math.round(grams / displayIncrement) / 10 || 0;

function savedReading(sample) {
  if (!sample || !Number.isFinite(sample.mass) || !Number.isFinite(sample.pressure)) return null;
  return { ...sample };
}

export function createAirScaleState(saved = {}) {
  saved = saved ?? {};
  const addedGrams = clamp(numberOr(saved.addedGrams, numberOr(saved.strokes, 0) * airPerStroke), 0, maximumAdded);
  // The old slider counted progress toward the bottom of an initially raised handle.
  const handle = clamp(numberOr(saved.handle, Number.isFinite(saved.pump) ? 1 - saved.pump / 100 : 0), 0, 1);
  return {
    addedGrams, handle,
    barrelGrams: Math.max(0, numberOr(saved.barrelGrams, ambientDensity * barrelVolume(handle))),
    valve: clamp(Number(saved.valve) || 0, 0, 1),
    connected: Boolean(saved.connected ?? saved.hose),
    onScale: Boolean(saved.onScale),
    zeroed: Boolean(saved.zeroed),
    tareGrams: numberOr(saved.tareGrams, 0),
    before: savedReading(saved.before),
    after: savedReading(saved.after),
  };
}

export function readAirScale(state) {
  const mass = baseMass + state.addedGrams;
  return {
    pressure: airPressure * (1 + state.addedGrams / tankAmbientGas),
    mass,
    displayMass: state.zeroed ? indicated((state.onScale ? mass : 0) - state.tareGrams) : null,
    ready: Boolean(state.before && state.after),
  };
}

// The inlet refills on the upstroke. The outlet admits air only when barrel
// pressure exceeds tank pressure. In this slow-stroke model an open connection
// equilibrates the two volumes, conserving gas across the outlet check valve.
function flow(state) {
  const volume = barrelVolume(state.handle);
  const ambientBarrel = ambientDensity * volume;
  let barrelGrams = Math.max(ambientBarrel, state.barrelGrams);
  let addedGrams = state.addedGrams;
  if (!state.connected) {
    barrelGrams = ambientBarrel;
  } else if (state.valve > 0) {
    const tankGas = tankAmbientGas + addedGrams;
    const transfer = (barrelGrams * tankLiters - tankGas * volume) / (tankLiters + volume);
    const admitted = clamp(transfer, 0, maximumAdded - addedGrams);
    addedGrams += admitted;
    barrelGrams -= admitted;
  }
  return { ...state, addedGrams, barrelGrams };
}

function measure(state) {
  if (!state.onScale || !state.zeroed || state.tareGrams !== 0 || state.connected || state.valve > 0) return state;
  const { pressure, displayMass: mass } = readAirScale(state);
  const sample = { pressure, mass, strokes: state.addedGrams / airPerStroke };
  if (state.addedGrams === 0) return state.before ? state : { ...state, before: sample };
  // Classify the weighed sample by its physical state, not its time of arrival.
  // A sub-division pressure change is not a resolvable mass difference.
  if (mass <= indicated(baseMass) || mass === state.after?.mass) return state;
  return { ...state, after: sample };
}

export function applyAirScaleAction(state, { type, value }) {
  switch (type) {
    case 'handle': {
      const handle = clamp(numberOr(value, state.handle), 0, 1);
      return state.handle === handle ? state : flow({ ...state, handle });
    }
    case 'valve': {
      const valve = clamp(numberOr(value, state.valve), 0, 1);
      return state.valve === valve ? state : flow({ ...state, valve });
    }
    case 'connect': {
      const connected = Boolean(value);
      return connected === state.connected ? state : flow({ ...state, connected });
    }
    case 'support': {
      const onScale = Boolean(value);
      return onScale === state.onScale ? state : { ...state, onScale };
    }
    case 'zero':
      return { ...state, zeroed: true, tareGrams: state.onScale ? baseMass + state.addedGrams : 0 };
    case 'tick': {
      if (state.connected || !state.valve || !state.addedGrams || !(value > 0) || !Number.isFinite(value)) return state;
      const remaining = state.addedGrams * Math.exp(-1.65 * state.valve * value);
      return { ...state, addedGrams: remaining < 0.002 ? 0 : remaining };
    }
    case 'measure':
      return measure(state);
    default:
      return state;
  }
}
