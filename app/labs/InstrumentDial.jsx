import React, { useRef } from 'react';
import './instrument-dial.css';

const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
const turnSweep = 240;

export function InstrumentDial({ label, value, valueText, min, max, step = 1, disabled, onChange, className = '' }) {
  const grasp = useRef(null);

  function bearing(event) {
    const { x, y, width, height } = event.currentTarget.getBoundingClientRect();
    const offsetX = event.clientX - x - width / 2;
    const offsetY = event.clientY - y - height / 2;
    return Math.hypot(offsetX, offsetY) < width * .12 ? null : Math.atan2(offsetY, offsetX);
  }

  return <button type="button" className={`instrument-dial ${className}`} aria-label={`${label} · ${valueText}`}
    aria-keyshortcuts="ArrowLeft ArrowRight" disabled={disabled} style={{ '--dial-angle': `${(value - min) * turnSweep / (max - min) - turnSweep / 2}deg` }}
    onPointerDown={(event) => {
      if (event.button !== 0 || grasp.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      grasp.current = { id: event.pointerId, angle: bearing(event), amount: value };
    }}
    onPointerMove={(event) => {
      const held = grasp.current;
      if (held?.id !== event.pointerId) return;
      const angle = bearing(event);
      const previous = held.angle;
      held.angle = angle;
      if (previous === null || angle === null) return;
      const delta = angle - previous;
      const degrees = Math.atan2(Math.sin(delta), Math.cos(delta)) * 180 / Math.PI;
      held.amount = clamp(held.amount + degrees * (max - min) / turnSweep, min, max);
      const next = clamp(Number((min + Math.round((held.amount - min) / step) * step).toFixed(3)), min, max);
      if (next !== value) onChange(next);
    }}
    onLostPointerCapture={(event) => { if (grasp.current?.id === event.pointerId) grasp.current = null; }}
    onKeyDown={(event) => {
      const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1
        : ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : 0;
      if (!direction) return;
      event.preventDefault();
      onChange(clamp(Number((value + direction * step).toFixed(3)), min, max));
    }}>
    <i aria-hidden="true" />
  </button>;
}
