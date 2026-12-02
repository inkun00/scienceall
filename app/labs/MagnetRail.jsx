import React, { useEffect, useRef, useState } from 'react';
import { compassBearing, createMagnetTrial, startGap } from '../physics/magnets.js';
import './magnet-compass.css';
import { LabScene3D } from './LabScene3D.jsx';
import { magnetRailScene } from './mechanics-scenes.js';

const setup = (gap) => ({ left: -75, right: -15 + gap, gap });
const within = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const northDirections = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const bearingText = (bearing) => `${northDirections[Math.round(bearing / 45) % 8]}쪽 · ${Math.round(bearing) % 360}°`;
const locationText = ({ x, y }) => `왼쪽에서 ${Math.round(x / 4)}%, 위에서 ${Math.round(y / 2)}%`;

function RailCompass({ point, bearing, preview, commit }) {
  const hand = useRef(null);
  function bounded(x, y) {
    return { x: within(Math.round(x), 25, 375), y: within(Math.round(y), 25, 175) };
  }
  function location(event) {
    const { width, height } = event.currentTarget.parentElement.getBoundingClientRect();
    const start = hand.current;
    return bounded(start.point.x + 400 * (event.clientX - start.x) / width,
      start.point.y + 200 * (event.clientY - start.y) / height);
  }
  return <button type="button" className="rail-compass" aria-label={`나침반 옮기기, 바늘 N극 ${bearingText(bearing)}`}
    style={{ left: `${point.x / 4}%`, top: `${point.y / 2}%`, '--bearing': `${bearing}deg` }}
    onPointerDown={(event) => {
      if (event.button !== 0 || hand.current) return;
      hand.current = { id: event.pointerId, x: event.clientX, y: event.clientY, point };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={(event) => { if (hand.current?.id === event.pointerId) preview(location(event)); }}
    onPointerUp={(event) => {
      if (hand.current?.id !== event.pointerId) return;
      const next = location(event);
      hand.current = null;
      commit(next);
    }}
    onLostPointerCapture={() => { hand.current = null; preview(null); }}
    onKeyDown={(event) => {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!move) return;
      event.preventDefault();
      const step = event.shiftKey ? 2 : 10;
      commit(bounded(point.x + move[0] * step, point.y + move[1] * step));
    }}>
  </button>;
}

export function MagnetRail({ value, change }) {
  const track = useRef(null);
  const run = useRef(null);
  const drag = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [raised, setRaised] = useState(null);
  const [compassPreview, setCompassPreview] = useState(null);
  const latest = useRef();
  latest.current = { value, change };
  useEffect(() => () => {
    if (run.current) {
      run.current.cancelled = true;
      cancelAnimationFrame(run.current.frame);
      run.current.trial?.dispose();
    }
  }, []);
  const pole = run.current?.facing ?? value.pole ?? 'N';
  const positions = preview ?? value.positions ?? setup(value.gap ?? startGap(value.far));
  const compass = compassPreview ?? value.compass ?? { x: 345, y: 148 };
  const magnetsPresent = value.magnetsPresent !== false;
  const bars = magnetsPresent ? [
    { x: positions.left + 200, y: 96, northAngle: 0 },
    { x: positions.right + 200, y: 96 - (raised?.lift ?? 0) * 200,
      northAngle: (pole === 'N' ? Math.PI : 0) + Math.PI * (raised?.turn ?? 0) },
  ] : [];
  const bearing = compassBearing(compass, bars);
  const observations = value.compassObservations ?? [];
  const sample = { x: compass.x, y: compass.y, magnetsPresent, pole, bearing: Math.round(bearing) % 360,
    left: Math.round(positions.left), right: Math.round(positions.right) };
  const duplicate = observations.some((row) => row.x === sample.x && row.y === sample.y && row.magnetsPresent === magnetsPresent &&
    (!magnetsPresent || (row.pole === pole && row.left === sample.left && row.right === sample.right)));
  function flipMagnet() {
    change({ ...value, pole: pole === 'N' ? 'S' : 'N', outcome: null });
  }
  function prepare(patch) {
    const gap = within(patch.gap ?? startGap(patch.far ?? value.far), 1, 170);
    setPreview(null);
    setMessage('');
    change({ ...value, ...patch, gap, positions: setup(gap), outcome: null });
  }
  async function release(initial, facing = pole) {
    if (run.current) return;
    const task = { cancelled: false, facing };
    run.current = task;
    setBusy(true);
    setMessage('');
    try {
      task.trial = await createMagnetTrial({ samePoles: facing === 'N', gap: initial.gap, center: (initial.left + initial.right) / 2, wall: 199 });
      if (task.cancelled) { task.trial.dispose(); return; }
      let steps = 0;
      let previous = performance.now();
      let lag = 0;
      const animate = (now) => {
        lag += Math.min(75, now - previous);
        previous = now;
        let state;
        while (lag >= 1000 / 60 && steps < 55) {
          state = task.trial.step();
          steps++;
          lag -= 1000 / 60;
        }
        if (state) setPreview(state);
        if (steps < 55) { task.frame = requestAnimationFrame(animate); return; }
        const { value: saved, change: write } = latest.current;
        const moved = Math.abs(state.gap - initial.gap) >= .5;
        const tested = moved ? [...new Set([...(saved.tested ?? []), facing])] : saved.tested ?? [];
        if (!moved) setMessage('눈금의 변화가 잘 보이지 않아요. 두 자석 사이에 조금 간격을 두고 다시 놓아 보세요.');
        write({ ...saved, pole: facing, tested, gap: state.gap, positions: state, releasedGap: initial.gap,
          outcome: moved ? (facing === 'N' ? 'repel' : 'attract') : null, ready: tested.length === 2 });
        task.trial.dispose();
        run.current = null;
        setPreview(null);
        setBusy(false);
      };
      task.frame = requestAnimationFrame(animate);
    } catch {
      if (!task.cancelled) {
        setMessage('자석을 놓지 못했어요. 다시 놓아 보세요.');
        setBusy(false);
        setPreview(null);
        run.current = null;
      }
    }
  }
  function shift(event) {
    if (!drag.current || drag.current.id !== event.pointerId) return;
    const hand = drag.current;
    const { initial, x, y } = hand;
    const dx = 400 * (event.clientX - x) / track.current.clientWidth;
    const lift = within((y - event.clientY) / track.current.clientHeight, 0, .34);
    if (lift > .12) hand.turnFrom ??= event.clientX;
    if (hand.turnFrom !== undefined && lift > .06) {
      const turn = within((event.clientX - hand.turnFrom) / Math.max(18, track.current.clientWidth * .12), -1, 1);
      hand.flipped = Math.abs(turn) >= .60;
      setRaised({ lift, turn });
      return;
    }
    setRaised(null);
    const right = within(initial.right + dx, initial.left + 61, 158);
    const next = { left: initial.left, right, gap: right - initial.left - 60 };
    drag.current.next = next;
    setPreview(next);
  }
  return <>
    <div className="magnet-lab magnet-rail compass-desk" ref={track} role="group" aria-label="수평 자석 레일">
      <LabScene3D factory={magnetRailScene} state={{positions,pole,raised,compass,bearing,magnetsPresent}} label="극을 돌릴 수 있는 두 막대자석과 나침반" />
      {magnetsPresent &&
      <button type="button" className="magnet-body movable-magnet" aria-label={`오른쪽 자석, 마주 보는 극 ${pole}`}
        style={{ left: `${50 + positions.right / 4}%`, top: `${48 - (raised?.lift ?? 0) * 100}%`,
          rotate: `${180 * (raised?.turn ?? 0)}deg` }} disabled={busy}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current || run.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, initial: positions, next: positions };
        }} onPointerMove={shift} onPointerUp={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          shift(event);
          const { next, flipped } = drag.current;
          drag.current = null;
          setRaised(null);
          release(next, flipped ? (pole === 'N' ? 'S' : 'N') : pole);
        }} onLostPointerCapture={() => { if (drag.current) { drag.current = null; setPreview(null); setRaised(null); } }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            prepare({ gap: within(positions.gap + (event.key === 'ArrowRight' ? 5 : -5), 1, 165) });
          } else if (event.key.toLowerCase() === 'r') {
            event.preventDefault();
            flipMagnet();
          }
        }} onClick={(event) => { if (event.detail === 0) release(positions); }} />}
      <RailCompass point={compass} bearing={bearing} preview={setCompassPreview} commit={(point) => {
        setCompassPreview(null);
        const saved = latest.current;
        saved.change({ ...saved.value, compass: point });
      }} />
    </div>
    <p className="quiet-text">오른쪽 자석을 레일을 따라 옮겼다가 놓으세요. 뒤집으려면 자석을 위로 들고 옆으로 끌어 반 바퀴 돌리세요.
      <span className="visually-hidden"> 키보드에서는 방향키로 옮기고 R 키로 돌리고 Enter로 놓아요.</span></p>
    <p className="quiet-text" role="status">{magnetsPresent ? message || (busy ? '레일에서 자석이 움직여요.' : value.outcome === 'repel' ? '서로 밀어내요.' : value.outcome === 'attract' ? '서로 끌어당겨요.' : '서로 마주 보는 극을 바꾸어 비교해요.') : '레일에서 자석을 치웠어요.'}
      {magnetsPresent && typeof value.releasedGap === 'number' && value.outcome && !busy && ` 놓기 전 간격 ${(value.releasedGap / 10).toFixed(1)}눈금 → 놓은 뒤 ${(positions.gap / 10).toFixed(1)}눈금`}</p>
    <p className="quiet-text">나침반을 다른 위치로 옮겨 바늘의 빨간 N극이 가리키는 방향을 비교해요. 자석을 치우면 지구 자기장의 방향을 볼 수 있어요.
      <span className="visually-hidden"> 나침반에 초점을 두고 방향키로 옮길 수 있어요.</span></p>
    <output className="compass-readout">나침반 N극 {bearingText(bearing)}<small>{locationText(compass)}</small></output>
    <div className="lab-actions">
      {magnetsPresent && <button type="button" className="button light small" disabled={busy} onClick={flipMagnet}>오른쪽 자석 뒤집기</button>}
      <button type="button" className="button light small" disabled={busy} onClick={() => change({ ...value, magnetsPresent: !magnetsPresent })}>
        {magnetsPresent ? '자석 치우기' : '자석 다시 놓기'}</button>
      <button type="button" className="button primary small" disabled={busy || !!preview || !!raised || !!compassPreview || duplicate}
        onClick={() => change({ ...value, compassObservations: [...observations, sample] })}>나침반 방향 기록</button>
    </div>
    {observations.length > 0 && <ol className="compass-log" aria-label="나침반 관찰 기록">{observations.map((row, i) =>
      <li key={i}>{locationText(row)} · {row.magnetsPresent
        ? `마주 보는 극 N·${row.pole}, 간격 ${(Math.max(0, row.right - row.left - 60) / 10).toFixed(1)}눈금`
        : '자석 치움'} · 바늘 {bearingText(row.bearing)}</li>
    )}</ol>}
  </>;
}
