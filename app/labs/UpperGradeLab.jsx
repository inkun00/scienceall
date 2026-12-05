import React, { useEffect, useReducer, useRef, useState } from 'react';
import { formatSimTime } from './StoryStage.jsx';
import { LabScene3D } from './LabScene3D.jsx';
import { boardPoint, initialParts, movePart, partSize, snapPart, signedAngle, createUpperExperiment } from './upperLabModel.js';
import { upperColor, upperLabScene } from './upperLabScene.js';
import './upper-grade-lab.css';

const arrows = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

function ReadingList({ rows }) {
  return <dl className="upper-lab-readings">{rows.map(([label, value, unit], index) => <div key={label + '-' + index}>
    <dt>{label}</dt><dd>{typeof value === 'number' ? Number(value.toFixed(2)) : value}{unit ? ' ' + unit.trim() : ''}</dd>
  </div>)}</dl>;
}

function FlatApparatus({ pieces }) {
  return <svg viewBox="0 0 400 200" preserveAspectRatio="none" className="upper-lab-flat" aria-hidden="true">
    {pieces.map((piece, index) => {
      const [x, y] = boardPoint(piece.x, piece.y);
      const [width, height] = partSize(piece);
      const fill = upperColor(piece);
      const key = piece.id ?? index;
      if (piece.to) {
        const [endX, endY] = boardPoint(...piece.to);
        return <line key={key} x1={x} y1={y} x2={endX} y2={endY} stroke={fill}
          strokeWidth={piece.height == null ? 2.5 : height} opacity={piece.opacity} strokeLinecap="round" />;
      }
      return <g key={key} transform={'translate(' + x + ' ' + y + ') rotate(' + (piece.rotation ?? 0) + ')'} opacity={piece.opacity}>
        {['ball', 'lens', 'lamp', 'wheel'].includes(piece.kind)
          ? <ellipse rx={width / 2} ry={height / 2} fill={fill} stroke="#3b5965" />
          : <rect x={-width / 2} y={-height / 2} width={width} height={height} rx="2"
            fill={fill} fillOpacity={piece.kind === 'container' ? .3 : 1} stroke="#3b5965" />}
      </g>;
    })}
  </svg>;
}

// The clock and readings may change even when the apparatus is perfectly
// still. Avoid rebuilding the SVG and repainting WebGL just for the clock.
const Apparatus = React.memo(function Apparatus({ pieces }) {
  return <>
    <FlatApparatus pieces={pieces} />
    <LabScene3D factory={upperLabScene} label="실험 기구와 관찰 결과" state={{ pieces }} />
  </>;
}, (a, b) => a.pieces.length === b.pieces.length && a.pieces.every((p, index) => {
  const q = b.pieces[index];
  return p === q || (
    p.id === q.id && p.kind === q.kind && p.label === q.label && p.color === q.color &&
    p.x === q.x && p.y === q.y && p.depth === q.depth && p.rotation === q.rotation &&
    p.width === q.width && p.height === q.height && p.opacity === q.opacity &&
    p.to?.[0] === q.to?.[0] && p.to?.[1] === q.to?.[1]
  );
}));

export function UpperGradeLab({ lab, value, change }) {
  const board = useRef(null);
  const gesture = useRef(null);
  const [experiment] = useState(() => createUpperExperiment(lab, value));
  const [, redraw] = useReducer((n) => n + 1, 0);
  const timing = useRef({ last: null, checkpoint: 0, scale: 1 });
  const publish = useRef(change);
  publish.current = change;
  const [failure, setFailure] = useState(null);
  const [selected, select] = useState(null);

  function tick(now) {
    const clock = timing.current;
    if (clock.last !== null && now > clock.last) {
      experiment.advance((now - clock.last) / 1000, clock.scale);
    }
    clock.last = Math.max(clock.last ?? now, now);
  }

  function save(extra = {}) {
    const snapshot = experiment.snapshot();
    timing.current.checkpoint = performance.now();
    publish.current((previous) => ({ ...previous, ...snapshot, ...extra }));
  }

  function finish(cancelled = false) {
    if (!gesture.current) return;
    tick(performance.now());
    experiment.release(performance.now(), cancelled);
    gesture.current = null;
    save();
    redraw();
  }

  useEffect(() => {
    let frame;
    let lastDraw = performance.now();
    function update(now) {
      try {
        tick(now);
        if (experiment.active && now - lastDraw >= 30) {
          redraw();
          lastDraw = now;
          if (now - timing.current.checkpoint >= 10_000 && !gesture.current) save();
        }
        frame = requestAnimationFrame(update);
      } catch (error) {
        timing.current.last = null;
        setFailure(error);
      }
    }
    function pause() {
      cancelAnimationFrame(frame);
      if (timing.current.last === null) return;
      tick(performance.now());
      if (gesture.current) {
        experiment.release(performance.now(), true);
        gesture.current = null;
      }
      if (experiment.active) save();
      timing.current.last = null;
    }
    function visibility() {
      if (document.hidden) return pause();
      if (timing.current.last !== null) return;
      timing.current.last = timing.current.checkpoint = performance.now();
      frame = requestAnimationFrame(update);
    }
    visibility();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', visibility);
      pause();
    };
  }, [experiment]);

  if (failure) throw failure;
  const input = experiment.input();
  const { parts, time, held } = input;
  const { positions } = experiment;
  const readings = lab.read(input);
  const observations = value.upperObservations ?? [];
  const pieces = [...(lab.output?.(input) ?? []), ...Object.values(parts)]
    .sort((a, b) => (a.depth ?? (a.id ? 4 : 0)) - (b.depth ?? (b.id ? 4 : 0)));
  const hasMoved = Object.keys(positions).length > 0;
  const setupReady = hasMoved && (lab.ready?.(input)
    ?? JSON.stringify(lab.read({ parts: initialParts(lab), time })) !== JSON.stringify(readings));
  const latest = observations.at(-1);
  const repeated = latest && (!setupReady || value.ready) && JSON.stringify(latest.position) === JSON.stringify(positions)
    && JSON.stringify(latest.readings) === JSON.stringify(readings);

  function mousePoint(event) {
    const rect = board.current.getBoundingClientRect();
    return [(event.clientX - rect.left) * 100 / rect.width, (event.clientY - rect.top) * 100 / rect.height];
  }

  function angleAt(x, y, center) {
    return Math.atan2(y - center.y, 2 * (x - center.x)) * 180 / Math.PI;
  }

  // Keep the first finger on the body and twist around it with the second.
  function beginTwist(event) {
    const grip = gesture.current;
    if (event.pointerType !== 'touch' || !grip?.start?.rotatable || grip.turn || grip.twist) return;
    const [x, y] = mousePoint(event);
    const part = experiment.input().parts[grip.id];
    grip.twist = { pointer: event.pointerId, x, y, offset: part.rotation - angleAt(x, y, part) };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.stopPropagation();
    event.preventDefault();
  }

  function twist(event) {
    const grip = gesture.current;
    if (grip?.twist?.pointer !== event.pointerId) return;
    const now = performance.now();
    tick(now);
    const [x, y] = mousePoint(event);
    Object.assign(grip.twist, { x, y });
    const part = experiment.input().parts[grip.id];
    experiment.move(grip.id, { ...part, rotation: grip.twist.offset + angleAt(x, y, part) }, now);
    redraw();
  }

  useEffect(() => {
    const element = board.current;
    function rotateHeld(event) {
      const grip = gesture.current;
      if (!grip?.start?.rotatable || grip.turn || grip.twist || event.ctrlKey) return;
      event.preventDefault();
      const now = performance.now();
      tick(now);
      const part = experiment.input().parts[grip.id];
      const units = [1, 32, 100][event.deltaMode] ?? 1;
      const delta = event.deltaY * units * (event.shiftKey ? .01 : .15);
      experiment.move(grip.id, { ...part, rotation: part.rotation + delta }, now);
      redraw();
    }
    element.addEventListener('wheel', rotateHeld, { passive: false });
    return () => element.removeEventListener('wheel', rotateHeld);
  }, [experiment]);

  function grab(event, id, turn) {
    if (event.button !== 0 || gesture.current) return;
    tick(performance.now());
    const part = experiment.input().parts[id];
    const [x, y] = mousePoint(event);
    gesture.current = { id, pointer: event.pointerId, turn, start: part, angle: angleAt(x, y, part),
      xOffset: part.x - x, yOffset: part.y - y };
    experiment.grab(id, performance.now());
    event.currentTarget.setPointerCapture(event.pointerId);
    select(id);
    redraw();
  }

  function point(event, drop = false) {
    const grip = gesture.current;
    if (grip?.pointer !== event.pointerId) return;
    const now = performance.now();
    tick(now);
    const [x, y] = mousePoint(event);
    const part = experiment.input().parts[grip.id];
    let position;
    if (grip.turn) {
      const delta = signedAngle(angleAt(x, y, grip.start) - grip.angle);
      position = { x: part.x, y: part.y, rotation: grip.start.rotation + delta };
    } else {
      position = movePart(part, x + grip.xOffset, y + grip.yOffset);
      if (grip.twist) position.rotation = grip.twist.offset + angleAt(grip.twist.x, grip.twist.y, position);
      if (drop) position = snapPart(part, position, lab.zones);
    }
    experiment.move(grip.id, position, now);
    if (drop) finish();
    else redraw();
  }

  function nudge(event, id, turn) {
    const direction = arrows[event.key];
    const place = event.key === 'Enter' || event.key === ' ';
    if ((!direction && !place) || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (gesture.current && (gesture.current.id !== id || gesture.current.pointer !== 'key')) return;
    const now = performance.now();
    tick(now);
    if (!gesture.current) {
      gesture.current = { id, pointer: 'key' };
      experiment.grab(id, now);
    }
    const part = experiment.input().parts[id];
    const pose = { x: part.x, y: part.y, rotation: part.rotation };
    if (place) {
      experiment.move(id, snapPart(part, pose, lab.zones), now);
      finish();
      return;
    }
    const [dx, dy] = direction;
    if (turn) pose.rotation += (dx - dy) * (event.shiftKey ? 15 : 1);
    else {
      pose.x += dx * (event.shiftKey ? 5 : 1);
      pose.y += dy * (event.shiftKey ? 5 : 1);
    }
    experiment.move(id, pose, now);
    redraw();
  }

  function controls(id, turn = false) {
    return {
      onPointerDown: (event) => grab(event, id, turn),
      onPointerMove: (event) => point(event),
      onPointerUp: (event) => point(event, true),
      onLostPointerCapture: (event) => {
        if (gesture.current?.pointer === event.pointerId) finish(true);
      },
      onKeyDown: (event) => nudge(event, id, turn),
      onKeyUp: (event) => {
        if (arrows[event.key] && gesture.current?.pointer === 'key') finish();
      },
      onFocus: () => select(id),
      onBlur: () => {
        if (gesture.current?.pointer === 'key') finish(true);
      },
    };
  }

  function record() {
    const entry = structuredClone({ readings, position: positions, time, scale: timing.current.scale });
    save({ upperObservations: [...observations.slice(-7), entry], ready: Boolean(value.ready || setupReady) });
  }

  const rotatable = lab.parts.some((part) => part.rotatable);
  const scales = lab.timeScales ?? [];
  return <div className="upper-lab" data-lab={lab.instructionsId}>
    <p className="upper-lab-instructions" id={lab.instructionsId}>
      기구를 잡아 옮겨 보세요. {rotatable && '둥근 손잡이로 기구를 기울여 보세요. 옮기면서 마우스 휠이나 두 번째 손가락으로도 돌릴 수 있어요. '}
      키보드로는 방향키를 사용하세요.
      {lab.parts.filter((p) => !p.fixed || p.rotatable).length > 1 && <label className="upper-lab-picker">
        겹친 기구 꺼내 잡기 <select value={selected ?? ''} onChange={(event) => {
          const id = event.target.value;
          select(id);
          [...board.current.querySelectorAll('[data-part]')].find((node) => node.dataset.part === id)?.focus();
        }}>
          <option value="">기구 선택</option>
          {lab.parts.filter((p) => !p.fixed || p.rotatable).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>}
    </p>
    <div ref={board} className="upper-lab-stage" role="group" aria-label="실험 기구 배치"
      onPointerDownCapture={beginTwist} onPointerMove={twist} onPointerUp={twist}
      onLostPointerCapture={(event) => {
        if (gesture.current?.twist?.pointer === event.pointerId) gesture.current.twist = null;
      }}>
      {timing.current.scale !== 1 && <span className="upper-lab-rate">{timing.current.scale.toLocaleString()}배 · {formatSimTime(time)}</span>}
      <Apparatus pieces={pieces} />
      {(lab.zones ?? []).map((zone) => <span key={zone.id} className="upper-lab-zone"
        style={{ left: zone.x + '%', top: zone.y + '%', '--zone-diameter': 2 * (zone.radius ?? 8) + '%' }}>
        {zone.label}
      </span>)}
      {Object.values(parts).map((part) => {
        const [width, height] = partSize(part);
        const style = { left: part.x + '%', top: part.y + '%', '--grip-width': width / 4 + '%', '--grip-height': height / 2 + '%' };
        if (part.fixed && !part.rotatable) return <span key={part.id} className="upper-lab-fixed" style={style}>{part.label}</span>;
        return <React.Fragment key={part.id}>
          <button type="button" className="upper-lab-grip" aria-describedby={lab.instructionsId}
            data-part={part.id} data-apparatus-twist={part.rotatable ? '' : undefined} data-x={part.x} data-y={part.y} data-axis={part.axis}
            data-rotation={part.rotation} data-selected={selected === part.id ? '' : undefined}
            data-held={held === part.id ? '' : undefined}
            style={style} {...controls(part.id)}>
            <span>{part.label}{part.rotatable && ' · ' + Math.round(part.rotation) + '°'}</span>
          </button>
          {part.rotatable && selected === part.id && <button type="button" className="upper-lab-turn"
            data-turn={part.id} aria-label={part.label + ' 돌리기'} aria-describedby={lab.instructionsId}
            style={turnHandleStyle(part, width, height)} {...controls(part.id, true)}>⟳</button>}
        </React.Fragment>;
      })}
    </div>
    <section className="upper-lab-measure" aria-label="실험 관찰">
      <header className="upper-lab-clock">
        <h4>현재 관찰값</h4>
        <span>{experiment.active ? '경과 ' + formatSimTime(time) : '기구를 잡으면 관찰이 시작돼요'}</span>
        {scales.length > 1 && <label>관찰 배속 <select value={timing.current.scale} onChange={(event) => {
          tick(performance.now());
          timing.current.scale = Number(event.target.value);
          redraw();
        }}>{scales.map((scale) => <option value={scale} key={scale}>{scale === 1 ? '실시간' : scale.toLocaleString() + '배'}</option>)}</select></label>}
      </header>
      <ReadingList rows={readings} />
      {lab.note && <p className="quiet-text">{lab.note}</p>}
      <div className="upper-lab-actions">
        <button type="button" className="button primary small" onClick={record} disabled={!!held || repeated}>관찰 기록</button>
      </div>
      {hasMoved && !setupReady && !value.ready && <p className="quiet-text">이 조건도 기록할 수 있어요. 퀘스트의 관찰 조건을 맞춘 뒤 결과를 한 번 더 기록하세요.</p>}
      {observations.length > 0 && <details className="upper-lab-log">
        <summary>저장한 관찰 {observations.length}회</summary>
        {observations.map(({ readings: saved, time: at, scale }, index) => <div key={index} className="upper-lab-observation">
          <h5>{index + 1}차 관찰 · 경과 {formatSimTime(at)}{scale > 1 && ' · ' + scale + '배'}</h5>
          <ReadingList rows={saved} />
        </div>)}
      </details>}
      {observations.length > 0 && <p className="quiet-text" role="status">{value.ready
        ? '관찰을 저장했어요. 다른 조건에서도 다시 실험하거나 퀘스트에 답할 수 있어요.'
        : '관찰을 저장했어요. 기구를 움직여 달라진 결과도 기록하세요.'}</p>}
    </section>
  </div>;
}

function turnHandleStyle(part, width, height) {
  const radians = ((part.x > 75 ? 180 : 0) + part.rotation) * Math.PI / 180;
  const radius = Math.max(40, Math.max(width, height) / 2 + 14);
  return {
    left: Math.max(4, Math.min(96, part.x + Math.cos(radians) * radius / 4)) + '%',
    top: Math.max(7, Math.min(93, part.y + Math.sin(radians) * radius / 2)) + '%',
  };
}
