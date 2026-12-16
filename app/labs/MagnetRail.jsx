import { elapsedSeconds } from './frameTime.js';
import React, { useEffect, useRef, useState } from 'react';
import { compassBearing, compassHeight, compassTilt, createMagnetTrial, magnetFootprint, magnetSeparation, magnetSize,
  magnetTray, projectMagnetPoint, startGap, unprojectMagnetPoint } from '../physics/magnets.js';
import './magnet-compass.css';
import { LabScene3D } from './LabScene3D.jsx';
import { magnetRailScene } from './mechanics-scenes.js';

const floor = magnetSize.y / 2;
const lift = 39;
const within = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const centimeters = (distance) => (distance / 10).toFixed(1) + ' cm';
const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const northDirections = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const bearingText = (bearing) => `${northDirections[Math.round(bearing / 45) % 8]}쪽 · ${Math.round(bearing) % 360}°`;
const centimetersApart = (a, b) => centimeters(magnetSeparation(a, b));
const poleAtLeft = ({ northAngle }) => ['S', null, 'N', null][Math.round(northAngle / (Math.PI / 2)) % 4];

function resetBars(gap, northAngle) {
  return [
    { x: -75, y: floor, z: 0, northAngle: 0 },
    { x: -15 + gap, y: floor, z: 0, northAngle },
  ];
}

function savedBars(value) {
  const angle = value.pole === 'S' ? 0 : Math.PI;
  if (value.positions?.bars) return value.positions.bars;
  const pair = resetBars(value.gap ?? startGap(value.far), angle);
  if (!value.positions) return pair;
  const limit = magnetTray.x - magnetSize.x / 2;
  return pair.map((bar, i) => ({ ...bar, x: within(value.positions[i === 0 ? 'left' : 'right'] ?? bar.x, -limit, limit) }));
}

function firstContact(old, moved, other, xRadius, zRadius) {
  let entry = 0, exit = 1;
  for (const [axis, radius] of [['x', xRadius], ['z', zRadius]]) {
    const delta = moved[axis] - old[axis];
    const offset = old[axis] - other[axis];
    if (Math.abs(delta) < 1e-8) {
      if (Math.abs(offset) >= radius) return 1;
    } else {
      const near = (-radius - offset) / delta, far = (radius - offset) / delta;
      entry = Math.max(entry, Math.min(near, far));
      exit = Math.min(exit, Math.max(near, far));
    }
  }
  return entry < exit ? entry : 1;
}

function withBar(bars, index, next) {
  const old = bars[index], other = bars[1 - index];
  const ownSize = magnetFootprint(next.northAngle), otherSize = magnetFootprint(other.northAngle);
  const xLimit = magnetTray.x - ownSize.x / 2 - .2, zLimit = magnetTray.z - ownSize.z / 2 - .2;
  const xClearance = (ownSize.x + otherSize.x) / 2 + .4, zClearance = (ownSize.z + otherSize.z) / 2 + .4;
  const moved = { ...next, x: within(next.x, -xLimit, xLimit), z: within(next.z, -zLimit, zLimit) };
  if (Math.abs(moved.y - other.y) < magnetSize.y && Math.abs(moved.x - other.x) < xClearance &&
      Math.abs(moved.z - other.z) < zClearance) {
    // Keep the carrier on the side from which it approached the obstacle.
    if (Math.abs(old.x - other.x) >= xClearance - .5) {
      moved.x = other.x + (Math.sign(old.x - other.x) || 1) * xClearance;
    } else if (Math.abs(old.z - other.z) >= zClearance - .5) {
      moved.z = other.z + (Math.sign(old.z - other.z) || 1) * zClearance;
    } else return bars;
  }
  if (Math.abs(moved.x) > xLimit || Math.abs(moved.z) > zLimit) return bars;
  if (moved.northAngle === old.northAngle && Math.abs(moved.y - other.y) < magnetSize.y) {
    const time = firstContact(old, moved, other, xClearance, zClearance);
    moved.x = old.x + time * (moved.x - old.x);
    moved.z = old.z + time * (moved.z - old.z);
  }
  return bars.map((bar, i) => i === index ? moved : bar);
}

function compassPosition(point) {
  return { x: within(Math.round(point.x), -160, 160), y: compassHeight, z: within(Math.round(point.z), -56, 56) };
}

function locationText({ x, z }) {
  return `왼쪽 가장자리에서 ${centimeters(x + magnetTray.x)} · 뒤쪽 가장자리에서 ${centimeters(z + magnetTray.z)}`;
}

function buttonPosition(point) {
  const { x, y } = projectMagnetPoint(point);
  return { left: `${x / 4}%`, top: `${y / 2}%` };
}

function dragPosition(event, hand) {
  const { width, height } = event.currentTarget.parentElement.getBoundingClientRect();
  return {
    x: hand.point.x + 400 * (event.clientX - hand.x) / width,
    z: hand.point.z + 200 * (event.clientY - hand.y) / (Math.sin(compassTilt) * height),
  };
}

function RailCompass({ point, bearing, preview, commit }) {
  const hand = useRef(null);
  return <button type="button" className="rail-compass" aria-label={`나침반 옮기기, 바늘 N극 ${bearingText(bearing)}`}
    style={buttonPosition(point)}
    onPointerDown={(event) => {
      if (event.button !== 0 || hand.current) return;
      hand.current = { id: event.pointerId, x: event.clientX, y: event.clientY, point };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={(event) => { if (hand.current?.id === event.pointerId) preview(compassPosition(dragPosition(event, hand.current))); }}
    onPointerUp={(event) => {
      if (hand.current?.id !== event.pointerId) return;
      const next = compassPosition(dragPosition(event, hand.current));
      hand.current = null;
      commit(next);
    }}
    onLostPointerCapture={() => { hand.current = null; preview(null); }}
    onKeyDown={(event) => {
      const move = directions[event.key];
      if (!move) return;
      event.preventDefault();
      const step = event.shiftKey ? 2 : 10;
      commit(compassPosition({ x: point.x + move[0] * step, z: point.z + move[1] * step }));
    }} />;
}

export function MagnetRail({ value = {}, change }) {
  const run = useRef(null);
  const drag = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [lifted, setLifted] = useState(false);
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

  const guided = value.magnetGuided === true;
  const positions = preview ?? savedBars(value);
  const bars = positions.map((bar, i) => lifted && i === 1 ? { ...bar, y: lift } : bar);
  const compass = compassPreview ?? compassPosition(value.compass?.z === undefined
    ? unprojectMagnetPoint(value.compass?.x ?? 345, value.compass?.y ?? 148) : value.compass);
  const magnetsPresent = value.magnetsPresent !== false;
  const bearing = compassBearing(compass, magnetsPresent ? bars : []);
  const observations = value.compassObservations ?? [];
  const sample = { compass, magnetsPresent, bearing: Math.round(bearing) % 360,
    bars: bars.map(bar => ({ ...bar, x: Math.round(bar.x), z: Math.round(bar.z) })) };
  const duplicate = observations.some(row => row.magnetsPresent === magnetsPresent && row.compass?.x === compass.x &&
    row.compass.z === compass.z && (!magnetsPresent || row.bars?.every((bar, i) =>
      ['x', 'y', 'z', 'northAngle'].every(key => bar[key] === sample.bars[i][key]))));

  function savePositions(next) {
    if (lifted) { setPreview(next); return; }
    const [a, b] = next;
    const gap = Math.max(0, b.x - a.x - magnetSize.x);
    change({ ...value, pole: poleAtLeft(b), gap, positions: { left: a.x, right: b.x, gap, bars: next }, outcome: null });
    setMessage('');
  }

  function turn() {
    const right = bars[1];
    const northAngle = (right.northAngle + (guided ? Math.PI : Math.PI / 2)) % (2 * Math.PI);
    savePositions(withBar(bars, 1, { ...right, northAngle }));
  }

  function toggleGuide() {
    const next = !guided;
    setLifted(false);
    setPreview(null);
    setMessage('');
    const alignedAngle = poleAtLeft(bars[1]) === 'S' ? 0 : Math.PI;
    const arranged = next ? resetBars(startGap(value.far), alignedAngle) : bars;
    change({ ...value, magnetGuided: next, positions: { bars: arranged }, outcome: null });
  }

  async function release(initial) {
    if (run.current) return;
    const task = { cancelled: false };
    run.current = task;
    setLifted(false);
    setPreview(initial);
    setBusy(true);
    setMessage('');
    try {
      task.trial = await createMagnetTrial({ bars: initial, guided });
      if (task.cancelled) { task.trial.dispose(); return; }
      let steps = 0, previous = performance.now(), lag = 0;
      const animate = (now) => {
        lag += 1000 * elapsedSeconds(now, previous);
        previous = now;
        let state;
        while (lag >= 1000 / 60 && steps < 96) {
          state = task.trial.step();
          steps++;
          lag -= 1000 / 60;
        }
        if (state) setPreview(state.bars);
        if (steps < 96) { task.frame = requestAnimationFrame(animate); return; }
        const { value: saved, change: write } = latest.current;
        const initialDistance = magnetSeparation(...initial);
        const distance = magnetSeparation(...state.bars);
        const movement = distance - initialDistance;
        const outcome = movement > .5 ? 'repel' : movement < -.5 ? 'attract' : null;
        const facing = poleAtLeft(initial[1]);
        const axisAligned = Math.abs(initial[0].z - initial[1].z) < 3 &&
          Math.abs(initial[0].y - initial[1].y) < 2 && initial[0].x < initial[1].x;
        const tested = new Set(saved.tested ?? []);
        if (axisAligned && ((facing === 'N' && outcome === 'repel') || (facing === 'S' && outcome === 'attract'))) tested.add(facing);
        if (!outcome) setMessage('자석의 거리나 높이, 방향을 바꾸어 다시 놓아 보세요.');
        write({ ...saved, pole: facing, tested: [...tested], positions: state, gap: state.gap,
          initialMagnetDistance: initialDistance, outcome, ready: tested.size === 2 });
        task.trial.dispose();
        run.current = null;
        setPreview(null);
        setBusy(false);
      };
      task.frame = requestAnimationFrame(animate);
    } catch {
      if (!task.cancelled) {
        task.trial?.dispose();
        setMessage('자석을 놓지 못했어요. 다시 놓아 보세요.');
        setBusy(false);
        setPreview(null);
        run.current = null;
      }
    }
  }

  function shift(event) {
    const hand = drag.current;
    if (hand?.id !== event.pointerId) return;
    const next = dragPosition(event, hand);
    hand.next = withBar(hand.next, hand.index, { ...hand.point, x: next.x, z: guided ? hand.point.z : next.z });
    setPreview(hand.next);
  }

  return <>
    <div className="magnet-lab magnet-rail compass-desk" role="group" aria-label="막대자석과 나침반 입체 실험대">
      <LabScene3D factory={magnetRailScene} state={{ bars, guided, compass, bearing, magnetsPresent }}
        label="자유롭게 옮길 수 있는 막대자석 두 개와 나침반" />
      <div className="magnet-stage-actions" aria-label="자석 조작">
        <button type="button" disabled={busy || !magnetsPresent} aria-pressed={guided} onClick={toggleGuide}>한 줄 비교</button>
        <button type="button" disabled={busy || !magnetsPresent} onClick={turn}>오른쪽 {guided ? '뒤집기' : '90°'}</button>
        <button type="button" disabled={busy || guided || !magnetsPresent}
          aria-pressed={lifted} onClick={() => lifted ? release(bars) : setLifted(true)}>{lifted ? '떨어뜨리기' : '오른쪽 들기'}</button>
      </div>
      {magnetsPresent && bars.map((bar, index) => {
        const footprint = magnetFootprint(bar.northAngle);
        const name = index === 0 ? '왼쪽' : '오른쪽';
        const side = index === 1 ? poleAtLeft(bar) : 'N';
        const style = { ...buttonPosition(bar), '--magnet-width': `${footprint.x / 4}%`,
          '--magnet-height': `${(footprint.z * Math.sin(compassTilt) + magnetSize.y * Math.cos(compassTilt)) / 2}%` };
        return <button key={index} type="button" className="magnet-body movable-magnet"
          aria-label={`${name} 자석 옮기기, ${side ? `마주 보는 극 ${side}` : '옆면'}`} style={style} disabled={busy}
          onPointerDown={(event) => {
            if (event.button !== 0 || drag.current || run.current) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, index, x: event.clientX, y: event.clientY, point: bar, next: bars };
          }} onPointerMove={shift} onPointerUp={(event) => {
            if (drag.current?.id !== event.pointerId) return;
            shift(event);
            const { next } = drag.current;
            drag.current = null;
            release(next);
          }} onLostPointerCapture={() => {
            if (drag.current?.index !== index) return;
            drag.current = null;
            setPreview(null);
          }} onKeyDown={(event) => {
            const direction = directions[event.key];
            if (direction) {
              event.preventDefault();
              savePositions(withBar(bars, index, { ...bar, x: bar.x + 5 * direction[0],
                z: bar.z + (guided ? 0 : 5 * direction[1]) }));
            } else if (index === 1 && event.key.toLowerCase() === 'r') {
              event.preventDefault();
              turn();
            }
          }} onClick={(event) => { if (event.detail === 0) release(bars); }} />;
      })}
      <RailCompass point={compass} bearing={bearing} preview={setCompassPreview} commit={(point) => {
        setCompassPreview(null);
        const saved = latest.current;
        saved.change({ ...saved.value, compass: point });
      }} />
    </div>
    <p className="quiet-text">자석을 앞뒤나 좌우로 옮겨 놓으세요. ‘한 줄 비교’를 켜면 같은 극과 다른 극이 마주 볼 때를 비교할 수 있어요.
      <span className="visually-hidden"> 키보드에서는 방향키로 옮기고 R 키로 돌리며 Enter로 놓아요.</span></p>
    <p className="quiet-text" role="status">{magnetsPresent ? message || (busy ? '자석이 움직이고 있어요.' : value.outcome === 'repel' ?
      '놓은 뒤 두 자석의 중심 사이 거리가 늘어났어요.' : value.outcome === 'attract' ? '놓은 뒤 두 자석의 중심 사이 거리가 줄어들었어요.' :
        '마주 보는 방향이나 자석의 위치를 바꾸어 놓아 보세요.') : '실험대에서 자석을 치웠어요.'}
      {magnetsPresent && !busy && value.outcome && Number.isFinite(value.initialMagnetDistance) &&
        ` ${centimeters(value.initialMagnetDistance)} → ${centimetersApart(...bars)}`}</p>
    <p className="quiet-text">나침반을 옮기며 빨간 N극 방향을 살펴보세요. 자석을 치우면 N극은 대체로 북쪽을 가리켜요.
      <span className="visually-hidden"> 나침반에 초점을 두고 방향키로 옮길 수 있어요.</span></p>
    <output className="compass-readout">나침반 N극 {bearingText(bearing)}<small>{locationText(compass)}</small></output>
    <div className="lab-actions">
      <button type="button" className="button light small" disabled={busy} onClick={() => {
        setLifted(false);
        setPreview(null);
        change({ ...value, magnetsPresent: !magnetsPresent });
      }}>{magnetsPresent ? '자석 치우기' : '자석 다시 놓기'}</button>
      <button type="button" className="button primary small" disabled={busy || !!preview || !!compassPreview || duplicate}
        onClick={() => change({ ...value, compassObservations: [...observations, sample] })}>나침반 방향 기록</button>
    </div>
    {observations.length > 0 && <ol className="compass-log" aria-label="나침반 관찰 기록">{observations.map((row, i) =>
      <li key={i}>{locationText(row.compass ?? compassPosition(unprojectMagnetPoint(row.x, row.y)))} · {row.magnetsPresent
        ? row.bars ? `자석 사이 ${centimetersApart(...row.bars)}` : `마주 보는 극 N·${row.pole}, 간격 ${centimeters(Math.max(0, row.right - row.left - 60))}`
        : '자석 치움'} · 바늘 {bearingText(row.bearing)}</li>
    )}</ol>}
  </>;
}
