import React, { useEffect, useRef, useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
import { springScene, transferScene, clipScene } from './comparison-scenes.js';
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
    const combined = loads.length === 2;
    function show(cm) {
      current.current = cm;
      setReading(cm);
    }
    function finish() {
      show(extension);
      const { value: saved, change: write } = store.current;
      if ((saved.loads ?? []).join(',') !== loadKey) return;
      if (combined && saved.combinedExtension !== extension) {
        write({ ...saved, combinedExtension: extension });
      } else if (sample !== null && !saved.selected?.includes(sample)) {
        write(recordSample(saved, sample, {}));
      }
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
    <div className="spring-experiment">
      <PhysicsBench scene3d={springScene} sceneState={{reading}} label="용수철저울에 꾸러미 달기" hint="꾸러미를 고리에 걸어 보세요. 두 개를 함께 걸거나 각각 내려놓을 수 있어요." resetKey={loads.join(',')}
        items={activity.labels.map((label, i) => ({ id: String(i), label, color: i ? '#d6e1ec' : '#eddbc0', mass: i ? 2.5 : 1,
          w: i ? 58 : 72, h: 40, x: loads.includes(i) ? 110 + (loads.length === 2 ? (i === 0 ? -35 : 35) : 0) : 265 + 83 * i,
          y: loads.includes(i) ? 72 + reading * 8 : 145, seated: loads.includes(i) }))}
        zones={[{ id: 'hook', label: '저울 고리', x: 110, y: 116, w: 145, h: 135 }, { id: 'tray', label: '꾸러미 받침', x: 304, y: 150, w: 170, h: 75 }]}
        onDrop={(id, zone) => { const i = Number(id); place(zone === 'hook' ? [...new Set([...loads, i])] : loads.filter((item) => item !== i)); }} />
    </div>
  </>;
}

const transferCups = [
  { id: 'wide', label: '넓은 그릇', x: 90, w: 104, h: 74, radius: 46, baseArea: 20 },
  { id: 'narrow', label: '좁은 그릇', x: 310, w: 66, h: 96, radius: 30, baseArea: 10 },
];

function waterDepth(volume, baseArea, hasStone) {
  if (!hasStone) return volume / baseArea;
  return volume < 2 * (baseArea - 5) ? volume / (baseArea - 5) : (volume + 10) / baseArea;
}

// Integrate upright columns of the circular vessel up to its lowest tilted rim.
function retainedWater(cup, degrees) {
  if (degrees >= 90) return 0;
  const slope = Math.tan(degrees * Math.PI / 180);
  const radiusCm = 10 * cup.radius / (cup.h - 5);
  let area = 0, volume = 0;
  for (let i = 0; i < 24; i++) {
    const x = (i + .5) / 12 - 1;
    const width = Math.sqrt(1 - x * x);
    volume += width * Math.max(0, 10 - (1 - x) * radiusCm * slope);
    area += width;
  }
  return cup.baseArea * volume / area;
}

function WaterTransfer({ activity, value, change }) {
  const total = activity.values[0];
  const narrow = Math.min(total, Math.max(0, Number(value.narrow) || 0));
  const stone = value.stone ?? null;
  const [tilted, setTilted] = useState(null);
  const [placement, setPlacement] = useState(0);
  const hand = useRef(null);
  const latest = useRef(null);
  latest.current = { value, change };
  const amounts = [Number((total - narrow).toFixed(1)), Number(narrow.toFixed(1))];

  function save(grip) {
    const rounded = Math.round(grip.volume * 10) / 10;
    const next = grip.volume > 0 && grip.volume < total ? Math.max(.1, Math.min(total - .1, rounded)) : rounded;
    if (next === grip.savedVolume) return;
    const { value: saved, change: write } = latest.current;
    const initial = grip.savedVolume === 0 ? recordSample(saved, 0, {}) : saved;
    grip.savedVolume = next;
    write(recordSample(initial, next === total ? 1 : next === 0 ? 0 : null, { narrow: next }));
  }
  function stop() {
    const grip = hand.current;
    if (!grip) return;
    hand.current = null;
    cancelAnimationFrame(grip.frame);
    save(grip);
    setTilted(null);
  }
  useEffect(() => () => {
    if (hand.current) cancelAnimationFrame(hand.current.frame);
    hand.current = null;
  }, []);
  function grab(id) {
    if (id === 'stone') return;
    const now = performance.now();
    const grip = { id, volume: narrow, savedVolume: narrow, retained: total, last: now, nextSave: now, frame: 0 };
    hand.current = grip;
    function advance(now) {
      if (hand.current !== grip) return;
      const dt = Math.min(.12, (now - grip.last) / 1000);
      grip.last = now;
      const wide = id === 'wide';
      const cup = transferCups[wide ? 0 : 1];
      const available = wide ? total - grip.volume : grip.volume;
      const overflow = Math.max(0, available - grip.retained);
      if (overflow > 0) {
        const head = overflow / cup.baseArea;
        // Torricelli flow with an effective spout area of 0.46 cm².
        const flow = .62 * .46 * Math.sqrt(2 * 981 * head);
        const delta = Math.min(overflow, flow * dt);
        grip.volume = Math.min(total, Math.max(0, grip.volume + (wide ? delta : -delta)));
        if (now >= grip.nextSave || delta === overflow) {
          save(grip);
          grip.nextSave = now + 80;
        }
      }
      grip.frame = requestAnimationFrame(advance);
    }
    grip.frame = requestAnimationFrame(advance);
  }
  function move(id, point, opening) {
    const grip = hand.current;
    if (!grip || grip.id !== id) return;
    const cup = transferCups[id === 'wide' ? 0 : 1];
    const destination = transferCups[id === 'wide' ? 1 : 0];
    const lift = opening ? Math.min(1, Math.max(0, (opening.y + opening.h / 2 - point.y) / 40)) : 0;
    const inset = opening ? Math.max(0, 1 - Math.abs(point.x - opening.x) / (opening.w / 2)) : 0;
    const angle = 91 * lift * Math.min(1, 2.3 * inset);
    const direction = id === 'wide' ? 1 : -1;
    const radians = angle * Math.PI / 180;
    const rimOffset = direction * (cup.radius * Math.cos(radians) + (cup.h - 5) / 2 * Math.sin(radians));
    // Support the tilted rim over the mouth, even when the handle crosses its centre.
    const lipX = point.x + rimOffset;
    const mouthX = Math.max(destination.x - destination.radius * .74, Math.min(destination.x + destination.radius * .74, lipX));
    const offset = (mouthX - lipX) * Math.min(1, angle / 50);
    const lipY = point.y + cup.radius * Math.sin(radians) - (cup.h - 5) / 2 * Math.cos(radians);
    const receivingRim = 186 - destination.h;
    const rise = Math.max(0, Math.min(10, lipY - receivingRim + 2)) * Math.min(1, angle / 60);
    const aligned = Math.abs(lipX + offset - destination.x) < destination.radius && lipY - rise < receivingRim;
    const capacity = retainedWater(cup, angle);
    const displacement = stone === id ? Math.min(10, capacity * 5 / cup.baseArea) : 0;
    grip.retained = aligned ? Math.max(0, capacity - displacement) : total;
    setTilted({ id, angle: direction * angle, offset, rise, retained: grip.retained });
  }
  return <div className="transfer-bench" onPointerUpCapture={stop} onPointerCancelCapture={stop}
    onKeyDownCapture={(event) => { if (['Enter', ' ', 'Escape'].includes(event.key) && !event.repeat) stop(); }}>
    <PhysicsBench scene3d={transferScene} sceneState={{ tilted, stone }} label="돌과 물을 옮기는 실험대"
      hint="그릇을 들어 다른 그릇의 입구 위로 옮기고 잡고 있어 보세요. 더 높이 들면 더 기울어지고, 손을 떼면 물줄기가 멈춰요."
      resetKey={placement}
      items={[...transferCups.map(({ id, label, x, w, h, baseArea }, i) => ({
        id, label: label + ', 물 ' + amounts[i] + ' 밀리리터', x, y: 186 - h / 2, w, h, collisionFilter: { category: 2, mask: 3 },
        fill: waterDepth(amounts[i], baseArea, stone === id) / 10, volume: amounts[i], seated: true,
      })), { id: 'stone', label: '돌', x: transferCups.find((cup) => cup.id === stone)?.x ?? 200, y: stone ? 174 : 154, w: 28, h: 19, seated: true, collisionFilter: { category: 4, mask: 1 } }]}
      zones={transferCups.map(({ id, label, w, h }) => ({ id, label: label + ' 입구', anchor: id, x: 0, y: -h / 2 - 42, w, h: 84 }))}
      onGrab={grab} onMove={move} onCancel={stop} onDrop={(id, zone) => {
        stop();
        if (id === 'stone') change({ ...value, stone: zone });
        setPlacement((previous) => previous + 1);
      }} />
    <p className="apparatus-reading">넓은 그릇 {amounts[0]} mL · 좁은 그릇 {amounts[1]} mL</p>
  </div>;
}

function ClipProbe({ activity, value, change }) {
  const position = value.clipPosition ?? null;
  const [preview, setPreview] = useState(null);
  const percentAt = (x) => Math.round(Math.min(100, Math.max(0, (x - 50) / 3)));
  const readings = value.clipReadings ?? (position === null ? [] : [percentAt(position)]);
  const clipCount = (x) => Math.round(activity.values[1] + (activity.values[0] - activity.values[1]) * (Math.min(1, Math.abs(x - 200) / 122)) ** 2);
  const percent = preview ?? (position === null ? null : percentAt(position));
  const measuredCount = percent === null ? null : clipCount(50 + 3 * percent);
  function probe(x) {
    const placement = percentAt(x);
    const clipPosition = 50 + 3 * placement;
    const count = clipCount(clipPosition);
    change(recordSample(value, count === activity.values[0] ? 0 : count === activity.values[1] ? 1 : null, {
      clipPosition, clipReadings: readings.includes(placement) ? readings : [...readings, placement],
    }));
  }
  return <>
    <div className="apparatus-reading"><span>막대자석에 붙은 클립 · 실험 모형</span><strong>{measuredCount === null ? '—' : `${measuredCount}개`}</strong></div>
    <div className="clip-experiment"><PhysicsBench scene3d={clipScene} sceneState={{count:measuredCount ?? activity.values[0]}} label="클립을 막대자석에 대어 보기" resetKey={position} hint="자석을 따라 클립을 옮겨 보세요. 놓은 위치와 붙은 개수가 기록돼요."
      items={[{ id: 'clips', label: '철 클립', x: position ?? 200, y: position === null ? 45 : 126, w: 55, h: 36 }]}
      zones={[{ id: 'bar', label: '막대자석', hideLabel: true, x: 200, y: 130, w: 300, h: 63 }]}
      onMove={(_, point, zone) => setPreview(zone ? percentAt(point.x) : null)}
      onCancel={() => setPreview(null)}
      onDrop={(_, zone, point) => { setPreview(null); if (zone) probe(point.x); }} /></div>
    {readings.length > 0 && <div>
      <h4>측정 위치 · S극 0%에서 N극 100%까지</h4>
      <ul className="comparison-log" aria-label="클립 위치별 기록">{readings.map((p) =>
        <li key={p}>{p}% · <strong>{clipCount(50 + 3 * p)}개</strong></li>)}</ul>
    </div>}
  </>;
}

export function EquipmentComparison(props) {
  const { activity, value, toolIds } = props;
  const Model = { spring: SpringScale, transfer: WaterTransfer, clips: ClipProbe }[activity.apparatus];
  const combined = value.combinedExtension;
  return <><Model {...props} /><ul className="comparison-log" aria-label="비교 관찰 기록" aria-live="polite">
    {activity.labels.map((label, index) => <li key={label}>{label} <strong>{value.selected?.includes(index) ? `${activity.values[index]} ${activity.unit}` : '관찰 전'}</strong></li>)}
    {activity.apparatus === 'spring' && <li>두 꾸러미 함께 <strong>{combined == null ? '관찰 전' : `${combined} ${activity.unit}`}</strong></li>}
  </ul>
    {value.ready && toolIds.includes('balance') && <p className="instrument-reading">두 값의 차이 {Math.abs(activity.values[0] - activity.values[1])} {activity.unit}</p>}
  </>;
}
