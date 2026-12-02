import React, { useEffect, useRef, useState } from 'react';

const windowSeconds = 30;
const x = (age) => 39 + (windowSeconds - age) * 8;
const y = (t, low, high) => 79 - 65 * (t - low) / (high - low);

export function GasThermalHistory({ reading }) {
  const live = useRef(reading);
  live.current = reading;
  const samples = useRef([]);
  const [open, setOpen] = useState(false);
  const [points, setPoints] = useState([]);
  useEffect(() => {
    function sample() {
      if (document.hidden) return;
      const at = performance.now() / 1000;
      const last = samples.current.at(-1);
      if (last && at - last.at > 2) samples.current = [];
      if (!last || at - last.at > 0.2) {
        const { temp, plateTemp } = live.current;
        samples.current = [...samples.current.filter((s) => at - s.at < windowSeconds), { at, temp, plateTemp }];
      }
      if (open) setPoints(samples.current);
    }
    sample();
    const timer = window.setInterval(sample, 500);
    return () => window.clearInterval(timer);
  }, [open]);

  const now = points.at(-1)?.at ?? 0;
  const low = Math.floor(Math.min(20, ...points.map((p) => Math.min(p.temp, p.plateTemp))) / 5) * 5 - 5;
  const high = Math.ceil(Math.max(25, ...points.map((p) => Math.max(p.temp, p.plateTemp))) / 5) * 5 + 5;
  const line = (key) => points.map((p) => [x(now - p.at), y(p[key], low, high)].join(',')).join(' ');
  return <details className="gas-thermal-history" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>온도 변화 그래프</summary>
    {open && <figure><figcaption><span>가열판</span><span>공기</span></figcaption>
      <svg viewBox="0 0 300 102" role="img" aria-label="최근 30초 동안 가열판과 공기의 온도 변화. 단위는 섭씨 도.">
        {[high, (low + high) / 2, low].map((t) => <g key={t}>
          <line x1="39" x2="279" y1={y(t, low, high)} y2={y(t, low, high)} stroke="#d9e1e5" />
          <text x="36" y={y(t, low, high) + 3} textAnchor="end">{t}°</text></g>)}
        <text x="39" y="96">30초 전</text><text x="279" y="96" textAnchor="end">현재</text>
        <polyline points={line('plateTemp')} fill="none" stroke="#b85622" strokeWidth="2.5" />
        <polyline points={line('temp')} fill="none" stroke="#167796" strokeWidth="2" strokeDasharray="4 2" />
      </svg></figure>}
  </details>;
}
