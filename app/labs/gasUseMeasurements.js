import { carbonationReading } from '../physics/gasWorkbench2d.js';

export const balloonGases = ['air', 'helium', 'carbonDioxide'];
export const oxygenContents = { air: 21, oxygen: 100, carbonDioxide: 0 };

export function oxygenReading(state, now) {
  if (!state.installed) return null;
  const target = oxygenContents[state.installed];
  const elapsed = Math.max(0, now - (state.installedAt ?? 0));
  const fraction = Math.exp(-elapsed / 150);
  return { percent: target + (21-target) * fraction, stable:elapsed >= 1000 };
}

// Park cylinders on the open side of the receiving cradle, with at least
// one cylinder diameter of clearance. Measured gas always belongs to the
// cylinder in the cradle, including after a rejected swap.
export function sampleRackX(state,id,x) {
  const occupied = Object.keys(oxygenContents).flatMap((name,index) =>
    name === id || state.installed === name ? [] : [state.poses?.[name]?.x ?? [-2.45,-1.15,.2][index]]);
  const desired = Math.min(.44,Math.max(-2.94,x));
  return [desired,-2.94,.44,...occupied.flatMap(v => [v-.46,v+.46])]
    .filter(v => v >= -2.94 && v <= .44 && occupied.every(pos => Math.abs(v-pos) > .45))
    .sort((a,b) => Math.abs(a-desired)-Math.abs(b-desired))[0];
}

export function bottleReading(state, now) {
  const elapsed = Math.max(0, Math.min(3600, (now - (state.startedAt ?? now)) / 1000));
  return carbonationReading(state, state.opening, elapsed);
}
