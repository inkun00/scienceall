import { useEffect, useRef } from 'react';

// Follow a real hand even when it releases outside a switch/valve hit target.
export function useHandsAtBench() {
  const pointers = useRef(new Set());
  useEffect(() => {
    const release = event => pointers.current.delete(event.pointerId);
    const clear = () => pointers.current.clear();
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
      window.removeEventListener('blur', clear);
    };
  }, []);
  return { pointers, touch: event => pointers.current.add(event.pointerId) };
}
