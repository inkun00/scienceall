import React, { useEffect, useRef, useState } from 'react';
import { createMagnetTrial, startGap } from '../physics/magnets.js';
import { Icon } from '../icons.jsx';

const setup = (gap) => ({ left: -75, right: -15 + gap, gap });
const within = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function MagnetRail({ value, change }) {
  const track = useRef(null);
  const run = useRef(null);
  const drag = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const latest = useRef();
  latest.current = { value, change };
  useEffect(() => () => {
    if (run.current) {
      run.current.cancelled = true;
      cancelAnimationFrame(run.current.frame);
      run.current.trial?.dispose();
    }
  }, []);
  const pole = value.pole ?? 'N';
  const positions = preview ?? value.positions ?? setup(value.gap ?? startGap(value.far));
  function prepare(patch) {
    const gap = within(patch.gap ?? startGap(patch.far ?? value.far), 1, 170);
    setPreview(null);
    setMessage('');
    change({ ...value, ...patch, gap, positions: setup(gap), outcome: null });
  }
  async function release(initial) {
    if (run.current) return;
    const task = { cancelled: false };
    run.current = task;
    setBusy(true);
    setMessage('');
    try {
      task.trial = await createMagnetTrial({ samePoles: pole === 'N', gap: initial.gap, center: (initial.left + initial.right) / 2, wall: 199 });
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
        const tested = moved ? [...new Set([...(saved.tested ?? []), pole])] : saved.tested ?? [];
        if (!moved) setMessage('눈금의 변화가 잘 보이지 않아요. 두 자석 사이에 조금 간격을 두고 다시 놓아 보세요.');
        write({ ...saved, tested, gap: state.gap, positions: state, releasedGap: initial.gap,
          outcome: moved ? (pole === 'N' ? 'repel' : 'attract') : null, ready: tested.length === 2 });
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
    const { initial, x } = drag.current;
    const dx = 400 * (event.clientX - x) / track.current.clientWidth;
    const right = within(initial.right + dx, initial.left + 61, 158);
    const next = { left: initial.left, right, gap: right - initial.left - 60 };
    drag.current.next = next;
    setPreview(next);
  }
  return <>
    <div className="magnet-lab magnet-rail" ref={track} role="group" aria-label="수평 자석 레일">
      <div className="magnet-body" style={{ left: `${50 + positions.left / 4}%` }}><span className="magnet-s">S</span><span className="magnet-n">N</span></div>
      <button type="button" className="magnet-body movable-magnet" aria-label="오른쪽 자석을 옮겨 놓기" style={{ left: `${50 + positions.right / 4}%` }} disabled={busy}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current || run.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, initial: positions, next: positions };
        }} onPointerMove={shift} onPointerUp={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          shift(event);
          const next = drag.current.next;
          drag.current = null;
          release(next);
        }} onLostPointerCapture={() => { if (drag.current) { drag.current = null; setPreview(null); } }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            prepare({ gap: within(positions.gap + (event.key === 'ArrowRight' ? 5 : -5), 1, 165) });
          }
        }} onClick={(event) => { if (event.detail === 0) release(positions); }}>
        <span className={`magnet-${pole.toLowerCase()}`}>{pole}</span><span className={pole === 'N' ? 'magnet-s' : 'magnet-n'}>{pole === 'N' ? 'S' : 'N'}</span>
      </button>
    </div>
    <p className="quiet-text">오른쪽 자석을 원하는 거리로 끌었다가 놓아 보세요. 눈금으로 놓기 전후의 간격을 비교할 수 있어요.</p>
    <div className="lab-actions">
      <button type="button" className="button light small" disabled={busy} onClick={() => prepare({ pole: pole === 'N' ? 'S' : 'N', gap: value.releasedGap ?? positions.gap })}><Icon name="reset" size={17} /> 오른쪽 자석 돌리기</button>
      <button type="button" className="button light small" disabled={busy} onClick={() => prepare({ far: !value.far })}>{value.far ? '가까운 곳에 놓기' : '먼 곳에 놓기'}</button>
      <button type="button" className="button primary small" disabled={busy} onClick={() => release(positions)}>자석 놓아 보기</button>
    </div>
    <p className="quiet-text" role="status">{message || (busy ? '레일에서 자석이 움직여요.' : value.outcome === 'repel' ? '서로 밀어내요.' : value.outcome === 'attract' ? '서로 끌어당겨요.' : '서로 마주 보는 극을 바꾸어 비교해요.')}
      {typeof value.releasedGap === 'number' && value.outcome && !busy && ` 놓기 전 간격 ${(value.releasedGap / 10).toFixed(1)}눈금 → 놓은 뒤 ${(positions.gap / 10).toFixed(1)}눈금`}</p>
  </>;
}
