import { useCallback, useEffect, useRef, useState } from 'react';
import { advanceWaterBaths, bathReading, basinFloor, initWaterBaths, sourceMass, waterBathIds } from '../physics/gas-water-baths.js';

export function useWaterBathMotion(value, save) {
  const [state, setState] = useState(() => initWaterBaths(value));
  const initialSeat = value.bath ?? 'room';
  const pose = useRef({ id: initialSeat, footY: initialSeat === 'room' ? Infinity : basinFloor });
  const current = useRef(state);
  const wake = useRef(null);
  const latestSave = useRef(save);
  latestSave.current = save;
  const snapshot = useCallback(() => ({ cylinderState: current.current.cylinder, airTemp: current.current.cylinder.temp,
    waterBaths: current.current.bowls }), []);
  const updatePose = useCallback((id, footY) => {
    if (pose.current.id === id && Math.abs(pose.current.footY - footY) < .0001) return;
    pose.current = { id, footY };
    wake.current?.();
  }, []);
  const tap = useCallback((id) => {
    const before = current.current;
    const bowl = before.bowls[id];
    if (!bowl || bowl.mass >= sourceMass) return;
    const next = { ...before, bowls: { ...before.bowls, [id]: { ...bowl, open: !bowl.open } } };
    current.current = next;
    setState(next);
    latestSave.current(snapshot());
    wake.current?.();
  }, [snapshot]);
  useEffect(() => {
    let frame = 0, previous, lastSave = performance.now(), dirty = false;
    function flush() {
      if (!dirty) return;
      dirty = false;
      latestSave.current(snapshot());
    }
    function tick(now) {
      frame = 0;
      const dt = Math.min(.5, (now - previous) / 1000);
      if (dt >= 1 / 22) {
        previous = now;
        const next = advanceWaterBaths(current.current, pose.current, dt);
        const reading = bathReading(next, pose.current);
        const changing = waterBathIds.some(id => next.bowls[id].open || (next.bowls[id].mass > 0 && Math.abs(next.bowls[id].temp - 20) > .01));
        current.current = next;
        setState(next);
        dirty = true;
        if (!changing && reading.stable) { flush(); return; }
        if (now - lastSave >= 1500) { flush(); lastSave = now; }
      }
      frame = requestAnimationFrame(tick);
    }
    function start() {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; flush(); }
      else if (!frame) { previous = performance.now(); frame = requestAnimationFrame(tick); }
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
  }, [snapshot]);
  return { bowls: state.bowls, result: bathReading(state, pose.current), tap, updatePose, snapshot };
}
