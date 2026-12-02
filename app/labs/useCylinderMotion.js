import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createCylinderState, landCylinderWeight, readCylinder, stepCylinder } from '../physics/gas-cylinder.js';

// Both views sample the same moving piston and gas. Only the measuring
// instruments round the readings; the next step always uses full precision.
export function useCylinderMotion({ initialTemp, snapshot: saved, weights = 0, heaterOn = false, power = 0, bathTemp, onPlate = true, onSave }) {
  const [state, setState] = useState(() => createCylinderState({ temp: initialTemp, weights, snapshot: saved }));
  const [revision, setRevision] = useState(0);
  const current = useRef(state);
  const save = useRef(onSave);
  const dirty = useRef(false);
  const controls = useRef({ weights, heaterOn, power, bathTemp, onPlate });
  const wake = useRef(null);
  save.current = onSave;

  useLayoutEffect(() => {
    controls.current = { weights, heaterOn, power, bathTemp, onPlate };
    wake.current?.();
  }, [weights, heaterOn, power, bathTemp, onPlate, revision]);

  const flush = useCallback(() => {
    if (dirty.current) {
      dirty.current = false;
      save.current?.(current.current);
    }
  }, []);

  useEffect(() => {
    let frame = null;
    let last;
    let lastSave = performance.now();
    function tick(now) {
      frame = null;
      if (last === undefined) last = now;
      const elapsed = (now - last) / 1000;
      if (elapsed >= 1 / 35) {
        const previous = current.current;
        const next = stepCylinder(previous, controls.current, elapsed);
        current.current = next;
        last = now;
        const rate = Math.max(Math.abs(next.temp - previous.temp), Math.abs(next.plateTemp - previous.plateTemp),
          Math.abs(next.baseTemp - previous.baseTemp), Math.abs(next.wallTemp - previous.wallTemp),
          Math.abs(next.volume - previous.volume), Math.abs(next.velocity - previous.velocity)) / elapsed;
        if (rate > 0) {
          dirty.current = true;
          setState(next);
        }
        if (rate < .0001 && readCylinder(next, controls.current).stable) { flush(); return; }
        if (now - lastSave >= 1500) { flush(); lastSave = now; }
      }
      frame = requestAnimationFrame(tick);
    }
    function start() {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = null;
        flush();
      } else if (frame === null) {
        last = undefined;
        frame = requestAnimationFrame(tick);
      }
    }
    wake.current = start;
    start();
    document.addEventListener('visibilitychange', start);
    window.addEventListener('pagehide', flush);
    return () => {
      wake.current = null;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', start);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const snapshot = useCallback(() => current.current, []);
  const impact = useCallback((previousWeights, downwardSpeed) => {
    current.current = landCylinderWeight(current.current, previousWeights, downwardSpeed);
    dirty.current = true;
    setState(current.current);
  }, []);
  const reset = useCallback((options = {}) => {
    const next = createCylinderState(options);
    dirty.current = false;
    current.current = next;
    setState(next);
    setRevision((n) => n + 1);
    return next;
  }, []);
  return { reading: readCylinder(state, { weights, heaterOn, power, bathTemp, onPlate }), snapshot, reset, impact };
}
