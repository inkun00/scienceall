import React, { useEffect, useRef } from 'react';

// A spring-return valve flows only while a hand keeps the lever open.
export function WaterValve({ tap, onOpen, onClose, disabled = false }) {
  const open = useRef(false);
  const hand = useRef(null);
  const stop = useRef(onClose);
  stop.current = onClose;
  function close() {
    if (!open.current) return;
    open.current = false;
    hand.current = null;
    stop.current();
  }
  function start() {
    if (disabled || open.current) return;
    open.current = true;
    onOpen();
  }
  useEffect(() => {
    function visibility() { if (document.hidden) close(); }
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', close);
      close();
    };
  }, []);
  useEffect(() => { if (disabled) close(); }, [disabled]);
  return <button type="button" className="water-valve-hit" disabled={disabled} aria-label={tap.label + ' 손잡이, 누르는 동안 작동'}
    style={{ left: tap.x / 4 + '%', top: tap.y / 2 + '%' }}
    onPointerDown={e => {
      if (e.button !== 0 || open.current) return;
      hand.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      start();
    }}
    onPointerUp={e => { if (hand.current === e.pointerId) close(); }}
    onPointerCancel={e => { if (hand.current === e.pointerId) close(); }}
    onLostPointerCapture={e => { if (hand.current === e.pointerId) close(); }} onBlur={close}
    onKeyDown={e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }}
    onKeyUp={e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); close(); } }} />;
}
