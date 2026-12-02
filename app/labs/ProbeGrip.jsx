import React, { useRef } from 'react';
import { projectBenchPoint, shiftBenchPoint, toolDepthLimit } from '../physics/bench-depth.js';

export function ProbeGrip({ point, depthMode, onMove, onPlace, onCancel }) {
  const held = useRef(null);
  function coords(e) {
    const b = e.currentTarget.parentElement.getBoundingClientRect();
    return { x: (e.clientX - b.left) * 400 / b.width, y: (e.clientY - b.top) * 200 / b.height };
  }
  function shift(x, y, z) {
    const p = { x: Math.min(385, Math.max(15, x)), y: Math.min(167, Math.max(8, y)),
      z: Math.max(-toolDepthLimit, Math.min(toolDepthLimit, z)) };
    held.current.point = p;
    onMove(p);
    return p;
  }
  function move(e) {
    const grip = held.current;
    if (grip?.id !== e.pointerId) return;
    const p = shiftBenchPoint(grip.origin, grip.cursor, coords(e), grip.depthMode);
    return shift(p.x, p.y, p.z);
  }
  function cancel(id) {
    if (held.current?.id !== id) return;
    held.current = null;
    onCancel();
  }
  const canvasPoint = projectBenchPoint(point);
  return <button type="button" className="appliance-part probe-grip"
    aria-label="탐침 온도계 손잡이" title="온도계를 잡아 탐침 끝을 물에 담그세요. 방향키로 옮기고 Enter로 놓을 수 있어요."
    style={{ left: canvasPoint.x / 4 + '%', top: canvasPoint.y / 2 + '%' }}
    onPointerDown={e => {
      if (e.button !== 0 || held.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current = { id: e.pointerId, cursor: coords(e), origin: point, point, depthMode };
      onMove(point);
    }} onPointerMove={move} onPointerUp={e => {
      const p = move(e);
      if (p) { held.current = null; onPlace(p); }
    }} onPointerCancel={e => cancel(e.pointerId)} onLostPointerCapture={e => cancel(e.pointerId)}
    onKeyDown={e => {
      const directions = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, -1, 0], ArrowDown: [0, 1, 0],
        PageUp: [0, 0, -1], PageDown: [0, 0, 1] };
      if (directions[e.key] && (!held.current || held.current.id === 'key')) {
        e.preventDefault();
        held.current ??= { id: 'key', point };
        const p = held.current.point, [dx, dy, dz] = directions[e.key];
        const step = e.shiftKey ? 1 : 8;
        shift(p.x + dx * step, p.y + dy * step, (p.z ?? 0) + dz * step);
      } else if ((e.key === 'Enter' || e.key === ' ') && held.current?.id === 'key') {
        e.preventDefault();
        const p = held.current.point;
        held.current = null; onPlace(p);
      } else if (e.key === 'Escape' && held.current?.id === 'key') {
        e.preventDefault(); cancel('key');
      }
    }} onBlur={() => cancel('key')} />;
}
