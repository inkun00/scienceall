export const startingGas = { temp: 20, weights: 0, heaterOn: false, heaterPower: 0, plugged: false, plugPosition: null, cylinderSeat: 'stand', trials: [], view: '3d' };
export const gasBaseline = { pressure: 100, volume: 80, kelvin: 293.15, loadPressure: 20 };

export function gasReading({ temp, weights }) {
  const pressure = gasBaseline.pressure + gasBaseline.loadPressure * weights;
  const volume = gasBaseline.volume * ((temp + 273.15) / gasBaseline.kelvin) * (gasBaseline.pressure / pressure);
  return { temp, weights, pressure, volume: Math.round(volume * 10) / 10 };
}

export function hasGasComparison(trials, mode) {
  return trials.some((a, index) => trials.slice(index + 1).some((b) =>
    mode === 'temperature' ? a.weights === b.weights && Math.abs(a.temp - b.temp) >= 0.5
      : Math.abs(a.temp - b.temp) < 0.5 && a.weights !== b.weights,
  ));
}

export function hasBathComparison(observations) {
  return observations.some(baseline => baseline.bath === 'room'
    && observations.some(cold => cold.bath === 'cold' && cold.temp < baseline.temp && cold.volume < baseline.volume)
    && observations.some(warm => warm.bath === 'warm' && warm.temp > baseline.temp && warm.volume > baseline.volume));
}
