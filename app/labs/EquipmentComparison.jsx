import React, { useEffect, useRef, useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
import { createSpringScale } from '../physics/spring-scale.js';

function recordSample(value, index, patch) {
  const selected = index == null ? value.selected ?? [] : [...new Set([...(value.selected ?? []), index])];
  return { ...value, ...patch, selected, ready: selected.length === 2 };
}

function SpringScale({ activity, value, change }) {
  const loads = value.loads ?? [];
  // For this calibrated spring, Hooke's law makes the extensions additive.
  const extension = loads.reduce((cm, i) => cm + activity.values[i], 0);
  const [reading, setReading] = useState(extension);
  const current = useRef(extension);
  const store = useRef();
  store.current = { value, change };
  const loadKey = loads.join(',');
  useEffect(() => {
    let closed = false;
    let frame;
    let simulation;
    const sample = loads.length === 1 ? loads[0] : null;
    function show(cm) {
      current.current = cm;
      setReading(cm);
    }
    function finish() {
      show(extension);
      const { value: saved, change: write } = store.current;
      if ((saved.loads ?? []).join(',') !== loadKey || sample === null || saved.selected?.includes(sample)) return;
      write(recordSample(saved, sample, {}));
    }
    if (current.current === extension || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    createSpringScale(current.current, extension).then((model) => {
      if (closed) { model.free(); return; }
      simulation = model;
      let last = performance.now();
      let lag = 0;
      function advance(now) {
        lag += Math.min(80, now - last);
        last = now;
        let result;
        while (lag >= 1000 / 60) {
          result = model.step();
          lag -= 1000 / 60;
          if (result.steady) { finish(); return; }
        }
        if (result) show(result.extension);
        frame = requestAnimationFrame(advance);
      }
      frame = requestAnimationFrame(advance);
    }).catch(() => { if (!closed) finish(); });
    return () => { closed = true; cancelAnimationFrame(frame); simulation?.free(); };
  }, [loadKey, extension]);
  function place(next) {
    change({ ...value, loads: next });
  }
  return <>
    <div className="apparatus-reading"><span>용수철이 늘어난 길이</span><strong>{Math.max(0, Math.round(reading * 10) / 10)} cm</strong></div>
    <div className="spring-experiment" data-loads={loads.join(' ')} style={{ '--extension': `${reading * 4}%`, '--spring-motion': `${2 * (reading - extension)}cqw` }}>
      <i className="experiment-coil" aria-hidden="true" />
      <PhysicsBench label="용수철저울에 꾸러미 달기" hint="꾸러미를 고리에 걸어 보세요. 두 개를 함께 걸거나 각각 내려놓을 수 있어요." resetKey={loads.join(',')}
        items={activity.labels.map((label, i) => ({ id: String(i), label, color: i ? '#d6e1ec' : '#eddbc0', mass: i ? 2.5 : 1,
          w: i ? 58 : 72, h: 40, x: loads.includes(i) ? 110 + (loads.length === 2 ? (i === 0 ? -35 : 35) : 0) : 265 + 83 * i,
          y: loads.includes(i) ? 72 + extension * 8 : 145 }))}
        zones={[{ id: 'hook', label: '저울 고리', x: 110, y: 116, w: 145, h: 135 }, { id: 'tray', label: '꾸러미 받침', x: 304, y: 150, w: 170, h: 75 }]}
        onDrop={(id, zone) => { const i = Number(id); place(zone === 'hook' ? [...new Set([...loads, i])] : loads.filter((item) => item !== i)); }} />
    </div>
    <div className="segments-row">{activity.labels.map((label, i) => <button key={label} type="button" onClick={() => place([i])}>{label}만 달기</button>)}<button type="button" onClick={() => place([])}>모두 내리기</button></div>
  </>;
}

function WaterTransfer({ activity, value, change }) {
  const total = activity.values[0];
  const narrow = value.narrow ?? 0;
  const stone = value.stone ?? null;
  const [portion, setPortion] = useState(total);
  const amounts = [total - narrow, narrow];
  function pour(i) {
    const amount = Math.min(amounts[i], portion);
    if (!amount) return;
    const next = narrow + (i === 0 ? amount : -amount);
    // Vertical sides: water-column height is volume divided by cross-sectional area.
    const initial = narrow === 0 ? recordSample(value, 0, {}) : value;
    change(recordSample(initial, next === total ? 1 : next === 0 ? 0 : null, { narrow: next }));
  }
  return <>
    <div className="water-transfer-figures">{['넓은 그릇', '좁은 그릇'].map((label, i) => {
      const inside = stone === (i === 0 ? 'wide' : 'narrow');
      const base = i === 0 ? 20 : 10;
      // The solid occupies 5 cm² of the base up to a height of 2 cm.
      const level = inside && amounts[i] < 2 * (base - 5) ? amounts[i] / (base - 5) : (amounts[i] + (inside ? 10 : 0)) / base;
      return <div key={label}><div className="transfer-glass" style={{ width: i ? '40%' : '78%' }}>
        <i style={{ height: `${level * 10}%` }} />{inside && <b className="transfer-stone" aria-label="돌 조각" />}</div>
        <span>{label} · 물 <strong>{amounts[i]} mL</strong></span></div>;
    })}</div>
    <PhysicsBench label="돌과 물을 옮겨 담는 실험대" hint="돌이나 물이 담긴 그릇을 잡아, 옮겨 담을 그릇 위에 놓아요." resetKey={`${narrow}/${stone}`}
      items={[{ id: 'wide', label: '넓은 그릇', x: 94, y: 140, w: 85, h: 39 }, { id: 'narrow', label: '좁은 그릇', x: 304, y: 140, w: 63, h: 52 },
        { id: 'stone', label: '돌', x: stone === 'wide' ? 94 : stone === 'narrow' ? 304 : 200, y: stone ? 45 : 93, w: 37, h: 32, color: '#c9c3af' }]}
      zones={[{ id: 'wide', label: '넓은 그릇에 담기', x: 94, y: 54, w: 144, h: 74 }, { id: 'narrow', label: '좁은 그릇에 담기', x: 304, y: 54, w: 144, h: 74 }]}
      onDrop={(id, zone) => { if (id === 'stone') change({ ...value, stone: zone }); else if (zone && zone !== id) pour(id === 'wide' ? 0 : 1); }} />
    <label className="lab-slider"><span>한 번에 따를 양 · {portion} mL</span><input type="range" min="1" max={total} value={portion} onChange={(e) => setPortion(Number(e.target.value))} /></label>
    <div className="segments-row"><button type="button" disabled={!amounts[0]} onClick={() => pour(0)}>좁은 그릇에 따르기</button><button type="button" disabled={!narrow} onClick={() => pour(1)}>넓은 그릇에 따르기</button></div>
  </>;
}

function ClipProbe({ activity, value, change }) {
  const position = value.clipPosition ?? null;
  const clipCount = (x) => Math.round(activity.values[1] + (activity.values[0] - activity.values[1]) * (Math.min(1, Math.abs(x - 200) / 122)) ** 2);
  function probe(x) {
    const count = clipCount(x);
    change(recordSample(value, count === activity.values[0] ? 0 : count === activity.values[1] ? 1 : null, { clipPosition: x }));
  }
  return <>
    <div className="apparatus-reading"><span>막대자석에 붙은 클립 · 실험 모형</span><strong>{position == null ? '—' : clipCount(position)}개</strong></div>
    <div className="clip-experiment"><PhysicsBench label="클립을 막대자석에 대어 보기" resetKey={position} hint="같은 클립 묶음을 자석의 양 끝과 가운데에 대어 보세요."
      items={[{ id: 'clips', label: '철 클립', x: position ?? 200, y: position === null ? 45 : 126, w: 55, h: 36 }]}
      zones={[{ id: 'bar', label: 'S　　　　　　　　　N', x: 200, y: 130, w: 300, h: 63 }]}
      onDrop={(_, zone, point) => { if (zone) probe(point.x); }} /></div>
    <div className="segments-row">{activity.labels.map((label, i) => <button type="button" key={label} onClick={() => probe(i ? 200 : 63)}>{label}에 대기</button>)}</div>
  </>;
}

export function EquipmentComparison(props) {
  const { activity, value, toolIds } = props;
  const Model = { spring: SpringScale, transfer: WaterTransfer, clips: ClipProbe }[activity.apparatus];
  return <><Model {...props} /><ul className="comparison-log" aria-label="비교 관찰 기록" aria-live="polite">
    {activity.labels.map((label, index) => <li key={label}>{label} <strong>{value.selected?.includes(index) ? `${activity.values[index]} ${activity.unit}` : '관찰 전'}</strong></li>)}</ul>
    {value.ready && toolIds.includes('balance') && <p className="instrument-reading">두 값의 차이 {Math.abs(activity.values[0] - activity.values[1])} {activity.unit}</p>}
  </>;
}
