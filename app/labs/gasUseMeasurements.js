import { carbonationReading } from '../physics/gasWorkbench2d.js';

export const balloonGases = ['air', 'helium', 'carbonDioxide'];
export const oxygenContents = { air: 21, oxygen: 100, carbonDioxide: 0 };

export function bottleReading(state, now) {
  const elapsed = Math.max(0, Math.min(16, (now - (state.startedAt ?? now)) / 1000));
  return carbonationReading(state, state.opening, elapsed);
}
