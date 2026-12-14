import React, { useLayoutEffect, useRef } from 'react';
import { ResearchStrip } from './ResearchStrip.jsx';
import './gas-console.css';

// The optics act on the actual scene camera; all direct manipulations stay live.
export function GasConsole({ steps, label, views, children, reset }) {
  const bar = useRef(null);
  const cursor = useRef(-1);
  const controls = useRef({});
  useLayoutEffect(() => {
    const meter = bar.current.querySelector('[data-instrument]');
    meter.textContent = children;
  }, [children]);
  function focus(index) {
    const surface = bar.current?.parentElement.querySelector('canvas');
    if (!surface) return;
    if (index < 0) reset?.();
    cursor.current = index;
    surface.dispatchEvent(new CustomEvent('instrument-focus', { detail: index }));
  }
  controls.current.closeView = () => focus((cursor.current + 1) % views);
  controls.current.resetCamera = () => focus(-1);
  return <div className="gas-console" ref={bar}>
    <ResearchStrip steps={steps} controls={controls} closeLabel={label} />

  </div>;
}
