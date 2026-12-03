import React, { useRef, useState } from 'react';
import { StoryLabShell, useSimulationClock, formatSimTime } from './StoryStage.jsx';
import { InstrumentDial } from './InstrumentDial.jsx';
import { clamp } from '../physics/magnet-water-geology.js';
import './grade4-direct.css';

export const part = (id, label, x, y, shape = 'grip', bounds = [20, 380, 18, 169]) =>
  ({ id, label, x, y, shape, bounds });

export function closest(point, positions, radius = 25) {
  let nearest = -1;
  positions.forEach(([x, y], i) => {
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance <= radius) {
      radius = distance;
      nearest = i;
    }
  });
  return nearest;
}

function ToolShape({ kind }) {
  switch (kind) {
    case 'probe':
      return <><path d="M0 0 L11 -12" stroke="#283e46" strokeWidth="3"/>
        <rect x="7" y="-24" width="15" height="15" rx="4" fill="#167e88" stroke="#1c3945"/>
        <rect x="10" y="-21" width="9" height="6" rx="1" fill="#dff1c5"/>
        <circle r="2.5" fill="#cf563e"/></>;
    case 'lens':
      return <><path d="M10 10 l11 11" stroke="#203347" strokeWidth="6" strokeLinecap="round"/>
        <circle r="14" stroke="#334555" strokeWidth="3" fill="#8adae133"/>
        <path d="M-10 0 A10 10 0 0 1 -4 -9" fill="none" stroke="white" strokeWidth="2"/></>;
    case 'flashlight':
      return <><path d="M-13 -14 h8 l3 9 v5 h-14 v-5z" transform="translate(9 0)" fill="#e6a345" stroke="#613d21"/>
        <path d="M-7 0 H7" stroke="#ffd35a" strokeWidth="3"/></>;
    case 'plug':
      return <><path d="M-6 -13v8m12 0v-8" stroke="#495961" strokeWidth="3"/>
        <rect x="-10" y="-6" width="20" height="15" rx="4" fill="#46647c" stroke="#22313d"/>
        <path d="M-5 0 h10" stroke="#d4e1e1" strokeWidth="2"/></>;
    case 'handle':
      return <><rect x="-17" y="-5" width="34" height="10" rx="4" fill="#355165" stroke="#192e41"/>
        <path d="M-8 -1h16" stroke="#bfdcde" strokeWidth="2"/></>;
    case 'ruler':
      return <><path d="M0 -15V15" stroke="#9a5b0c" strokeWidth="5"/>
        <path d="M-5 0h10" stroke="white" strokeWidth="2"/></>;
    case 'none': return null;
    default: return <circle r="6" fill="#f4b357" stroke="#6d421b" strokeWidth="1.5"/>;
  }
}

const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function Handle({ tool, position, offset = 0, adjust, finish, begin }) {
  const grip = useRef(null);
  function move(x, y) {
    const [left, right, top, bottom] = tool.bounds;
    adjust(tool.id, { x: clamp(x, left, right), y: clamp(y, top, bottom) });
  }
  function point(event) {
    const box = event.currentTarget.ownerSVGElement.getBoundingClientRect();
    return { x: 400 * (event.clientX - box.left) / box.width, y: 200 * (event.clientY - box.top) / box.height };
  }
  function drag(event) {
    if (grip.current?.id !== event.pointerId) return;
    const { x, y } = point(event);
    move(x + grip.current.dx - offset, y + grip.current.dy);
  }
  function release() {
    if (!grip.current) return;
    grip.current = null;
    finish(tool.id);
  }
  return <g className="g4-direct-handle" data-grip={tool.id} transform={'translate(' + (position.x + offset) + ',' + position.y + ')'}
    role="button" tabIndex={0} aria-label={tool.label}
    onPointerDown={event => {
      if (event.button !== 0 || grip.current) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const start = point(event);
      grip.current = { id: event.pointerId, dx: position.x + offset - start.x, dy: position.y - start.y };
      begin(tool.id);
    }}
    onPointerMove={drag}
    onPointerUp={event => { if (grip.current?.id === event.pointerId) { drag(event); release(); } }}
    onLostPointerCapture={release} onPointerCancel={release}
    onKeyDown={event => {
      const direction = directions[event.key];
      if (direction) {
        event.preventDefault();
        if (!grip.current) { grip.current = { id: 'keyboard' }; begin(tool.id); }
        const step = event.shiftKey ? 1 : 5;
        move(position.x + step * direction[0], position.y + step * direction[1]);
      } else if (['Enter', ' '].includes(event.key)) { event.preventDefault(); release(); }
    }}
    onBlur={() => { if (grip.current?.id === 'keyboard') release(); }}>
    <rect className="g4-grip-hit" x="-18" y="-18" width="36" height="36" rx="10"/>
    <ToolShape kind={tool.shape}/>
    <text x="0"
      y={tool.labelOffset ?? 25} textAnchor={position.x < 33 ? 'start' : position.x > 367 ? 'end' : 'middle'}>{tool.label}</text>
  </g>;
}

function speedLabel(n) {
  if (n === 1) return '1× 실시간';
  const unit = new Map([[3600, '1시간'], [86400, '1일'], [604800, '1주'], [2592000, '30일'],
    [31557600, '1년'], [157788000, '5년'], [31557600000, '1,000년']]);
  return '1초 = ' + (unit.get(n) ?? n + '초');
}

export function conditions(spec, value) {
  const points = Object.fromEntries(spec.parts.map(item => [item.id, value.points?.[item.id] ?? item]));
  const dials = Object.fromEntries((spec.controls ?? []).map(p => [p.key, value.settings?.[p.key] ?? p.initial]));
  return { points, ...dials, ...spec.settings?.(points, dials, value) };
}

// Unlatched vessels and cold packs fall after release. One drawing unit is
// 2 mm. Split the heat step at contact, so a dropped vessel never heats in air.
export function advanceBench(spec, old, dt, realSeconds, held = new Set()) {
  const c = conditions(spec, old);
  const start = old.time ?? 0;
  const time = start + dt;
  let sample = old.sample ?? spec.step({}, c, 0, start, 0);
  const tool = spec.parts.find(item => item.floor != null && !held.has(item.id) && c.points[item.id].y < item.floor);
  if (!tool) return { time, sample: spec.step(sample, c, dt, time, realSeconds) };

  const { x, y, vy = 0 } = c.points[tool.id];
  const gravity = 9.81 / .002;
  const untilContact = (Math.sqrt(vy * vy + 2 * gravity * (tool.floor - y)) - vy) / gravity;
  const air = Math.min(dt, untilContact);
  const position = dt >= untilContact ? { x, y: tool.floor } :
    { x, y: y + vy * air + .5 * gravity * air ** 2, vy: vy + gravity * air };
  const points = { ...old.points, [tool.id]: position };
  sample = spec.step(sample, c, air, start + air, air);
  sample = spec.step(sample, conditions(spec, { ...old, points }), dt - air, time, dt - air);
  return { points, time, sample };
}

export function Grade4DirectBench({ unitId, spec, value: stored, change }) {
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [draft, setDraft] = useState({ started: false });
  // Legacy records remain readable. Their sample coordinates described a different set of instruments.
  const original = stored.direct ? stored : { ...stored, settings: {}, sample: undefined, time: 0 };
  const value = { ...original, ...draft };
  const latest = useRef(value);
  const sinceSave = useRef(0);
  const held = useRef(new Set());
  latest.current = value;
  const settings = conditions(spec, value);
  const time = value.time ?? 0;
  const state = value.sample ?? spec.step({}, settings, 0, 0, 0);
  const records = value.records ?? {};

  function update(patch, persist = true) {
    latest.current = { ...latest.current, ...patch, direct: true };
    setDraft(old => ({ ...old, ...patch, direct: true }));
    if (persist) {
      sinceSave.current = 0;
      change(latest.current);
    }
  }

  function manipulate(patch, effect, id, persist = false) {
    const old = latest.current;
    const next = conditions(spec, { ...old, ...patch });
    const before = old.sample ?? spec.step({}, conditions(spec, old), 0, 0, 0);
    const sample = effect?.(before, next, id, conditions(spec, old)) ?? before;
    update({ ...patch, sample: spec.step(sample, next, 0, old.time ?? 0, 0) }, persist);
    if (!old.started) {
      update({ started: true }, false);
      setRunning(true);
    }
  }

  const flushElapsed = useSimulationClock({ running, speed, onTick(dt, realSeconds) {
    const old = latest.current;
    const next = advanceBench(spec, old, dt, realSeconds, held.current);
    sinceSave.current += realSeconds;
    update(next, sinceSave.current >= 1);
  } });

  const evidence = spec.evidence(state, settings, time, value);
  const readings = spec.read(state, settings, time);
  function record() {
    const next = { ...records };
    evidence.forEach((ok, i) => {
      if (ok) next[i] = { time, readings, settings: value.settings, points: value.points };
    });
    update({ records: next, ready: spec.stations.every((_, i) => !!next[i]) });
  }
  function toggleClock() {
    flushElapsed();
    update({ started: true });
    setRunning(!running);
  }

  function setInstrument(key, number) {
    flushElapsed();
    manipulate({ settings: { ...latest.current.settings, [key]: number } }, null, key, true);
  }

  return <StoryLabShell unitId={unitId} location={spec.place} elapsedText={formatSimTime(time)}
    speed={speed} onSpeedChange={n => { flushElapsed(); setSpeed(n); if (!running) toggleClock(); }}
    speedOptions={spec.speeds?.length ? [1, ...spec.speeds].map(n => ({ value: n, label: speedLabel(n) })) : []}
    readings={readings}
    checklist={spec.stations.map((label, i) => ({ label, done: !!records[i],
      detail: evidence[i] ? '지금 관찰' : records[i] ? formatSimTime(records[i].time) : '' }))}
    actions={<>
      <button type="button" className="button light small" onClick={toggleClock}>{running ? '일시 정지' : '시간 진행'}</button>
      <button type="button" className="button light small" onClick={() => {
        setRunning(false);
        update({ sample: spec.step({}, settings, 0, 0, 0), time: 0, started: false });
      }}>같은 배치로 다시 관찰</button>
      <button type="button" className="button primary small" disabled={!evidence.some(Boolean)} onClick={record}>관찰 기록</button>
    </>}>
    <p className="g4-direct-instructions">{spec.hint}
      <small> 점선 도구를 끌거나 방향키로 옮긴 뒤 Enter로 놓으세요. Shift를 누르면 조금씩 움직여요.</small></p>
    <div className="g4-direct-board">
      <svg viewBox="0 0 400 200" preserveAspectRatio="none" role="group" aria-label={spec.place} data-dark={spec.dark || undefined}>
        {spec.draw(state, settings, time, value)}
        {spec.parts.map(item => <Handle key={item.id} tool={item} position={settings.points[item.id]} offset={item.offset?.(state)}
          begin={id => { flushElapsed(); held.current.add(id); manipulate({}, spec.onGrab, id); }}
          adjust={(id, point) => {
            flushElapsed();
            manipulate({ points: { ...latest.current.points, [id]: point } }, spec.onMove, id);
          }}
          finish={id => { flushElapsed(); held.current.delete(id); manipulate({}, spec.onDrop, id, true); }} />)}
      </svg>
    </div>
    {!!spec.controls?.length && <div className="g4-direct-dials">{spec.controls.map(p => {
      const valueText = settings[p.key] + ' ' + p.unit;
      if (p.choices) return <label key={p.key}>{p.label} <select value={settings[p.key]} disabled={p.disabled?.(state)}
        onChange={event => setInstrument(p.key, Number(event.target.value))}>
        {p.choices.map(choice => <option key={choice} value={choice}>{choice} {p.unit}</option>)}
      </select></label>;
      return <div key={p.key}><InstrumentDial min={p.min} max={p.max} step={p.step} label={p.label} value={settings[p.key]} valueText={valueText}
        onChange={number => setInstrument(p.key, number)} />
        <span>{p.label}<strong>{valueText}</strong></span></div>;
    })}</div>}
    {spec.extra?.(value, update)}
    {Object.keys(records).length > 0 && <details><summary>기록한 측정값</summary>
      {Object.entries(records).map(([i, entry]) => <p key={i}><strong>{spec.stations[i]} · {formatSimTime(entry.time)}</strong><br/>
        {entry.readings.map(item => item.label + ' ' + item.value).join(' / ')}</p>)}</details>}
  </StoryLabShell>;
}
