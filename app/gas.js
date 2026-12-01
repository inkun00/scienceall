export const startingGas = { temp: 20, weights: 0, trials: [], view: '2d' };
export const gasBaseline = { pressure: 100, volume: 80, kelvin: 293.15, loadPressure: 20 };

export function gasReading({ temp, weights }) {
  const pressure = gasBaseline.pressure + gasBaseline.loadPressure * weights;
  const volume = gasBaseline.volume * ((temp + 273.15) / gasBaseline.kelvin) * (gasBaseline.pressure / pressure);
  return { temp, weights, pressure, volume: Math.round(volume * 10) / 10 };
}

export function hasGasComparison(trials, mode) {
  return trials.some((a, index) => trials.slice(index + 1).some((b) =>
    mode === 'temperature' ? a.weights === b.weights && a.temp !== b.temp : a.temp === b.temp && a.weights !== b.weights,
  ));
}
