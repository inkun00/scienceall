import React, { useEffect, useRef, useState } from 'react';
import { createMagnetTrial, startGap } from '../physics/magnets.js';

const setup = (gap) => ({ left: -75, right: -15 + gap, gap });
const within = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function MagnetRail({ value, change }) {
  const track = useRef(null);
  const run = useRef(null);
  const drag = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [raised, setRaised] = useState(null);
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
  async function release(initial, facing = pole) {
    if (run.current) return;
    const task = { cancelled: false };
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
    <div className="magnet-lab magnet-rail" ref={track} role="group" aria-label="수평 자석 레일">
      <div className="magnet-body" style={{ left: `${50 + positions.left / 4}%` }}><span className="magnet-s">S</span><span className="magnet-n">N</span></div>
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
            prepare({ pole: pole === 'N' ? 'S' : 'N', gap: positions.gap });
          }
        }} onClick={(event) => { if (event.detail === 0) release(positions); }}>
        <span className={`magnet-${pole.toLowerCase()}`}>{pole}</span><span className={pole === 'N' ? 'magnet-s' : 'magnet-n'}>{pole === 'N' ? 'S' : 'N'}</span>
      </button>
    </div>
    <p className="quiet-text">오른쪽 자석을 레일을 따라 옮겼다가 놓으세요. 뒤집으려면 자석을 위로 들고 옆으로 끌어 반 바퀴 돌리세요.
      <span className="visually-hidden"> 키보드에서는 방향키로 옮기고 R 키로 돌리고 Enter로 놓아요.</span></p>
    <p className="quiet-text" role="status">{message || (busy ? '레일에서 자석이 움직여요.' : value.outcome === 'repel' ? '서로 밀어내요.' : value.outcome === 'attract' ? '서로 끌어당겨요.' : '서로 마주 보는 극을 바꾸어 비교해요.')}
      {typeof value.releasedGap === 'number' && value.outcome && !busy && ` 놓기 전 간격 ${(value.releasedGap / 10).toFixed(1)}눈금 → 놓은 뒤 ${(positions.gap / 10).toFixed(1)}눈금`}</p>
  </>;
}
