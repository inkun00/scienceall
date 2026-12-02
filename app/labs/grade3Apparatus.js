import { useRef } from 'react';

export const limit = (n, min, max) => Math.min(max, Math.max(min, n));
const directionKeys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function useApparatusGrip(stage, start, move, finish, cancel) {
  const drag = useRef(null);
  const point = (event) => {
    const rect = stage.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * 100 / rect.width, y: (event.clientY - rect.top) * 100 / rect.height };
  };
  function preview(event) {
    const { part, original, origin } = drag.current;
    const next = point(event);
    return move(part, original, next.x - origin.x, next.y - origin.y);
  }
  return (part, keyStep = 7, fineStep = 2) => ({
    onPointerDown(event) {
      if (drag.current || event.button !== 0) return;
      drag.current = { part, id: event.pointerId, origin: point(event), original: start(part) };
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event) {
      if (drag.current?.id === event.pointerId) preview(event);
    },
    onPointerUp(event) {
      if (drag.current?.id !== event.pointerId) return;
      const next = preview(event);
      drag.current = null;
      finish(part, next);
    },
    onLostPointerCapture(event) {
      if (drag.current?.id !== event.pointerId) return;
      drag.current = null;
      cancel();
    },
    onKeyDown(event) {
      const direction = directionKeys[event.key];
      if (direction && !drag.current) drag.current = { part, id: 'keyboard', original: start(part), dx: 0, dy: 0 };
      const grip = drag.current;
      if (grip?.id !== 'keyboard' || grip.part !== part) return;
      if (direction) {
        event.preventDefault();
        const step = event.shiftKey ? fineStep : keyStep;
        grip.dx += direction[0] * step;
        grip.dy += direction[1] * step;
        grip.next = move(part, grip.original, grip.dx, grip.dy);
      } else if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        drag.current = null;
        if (event.key === 'Enter') finish(part, grip.next);
        else cancel();
      }
    },
    onBlur() {
      if (drag.current?.id !== 'keyboard') return;
      drag.current = null;
      cancel();
    },
  });
}
