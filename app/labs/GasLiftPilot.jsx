import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createLiftMotion, equilibrateLift, initializeLift, liftLoads, liftMaxPush, liftMinTrialPush, liftTarget, liftTimestep, measureLift } from '../physics/pilot-lift.js';
import { clampLift } from './gasLiftGesture.js';
import { SceneRetry } from './SceneRetry.jsx';
import './gas-lift-pilot.css';

const emptyPilot = { push: 0, jointFit: 0, sealed: false, cargo: 'light', leak: null, sealedTrial: null, delivered: false };
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const formatHeight = (height) => height.toFixed(1);

function usePistonMotion(sealed, displacement, load) {
  const initial = useRef({ sealed, displacement, load });
  const control = useRef(null);
  const [reading, setReading] = useState(() => ({ ...equilibrateLift(initial.current), steady: true }));

  useEffect(() => {
    let closed = false;
    let model;
    let frame = 0;
    let last = 0;
    let lag = 0;
    let current = initial.current;

    function animate(now) {
      frame = 0;
      lag = Math.min(4 * liftTimestep, lag + (last ? (now - last) / 1000 : liftTimestep));
      last = now;
      let active = true;
      while (lag >= liftTimestep && active) {
        lag -= liftTimestep;
        active = model.advance();
      }
      if (active) {
        const height = model.position();
        setReading({ height, pressure: measureLift(current, height), steady: false });
        frame = requestAnimationFrame(animate);
      } else {
        last = 0;
        lag = 0;
        setReading({ ...equilibrateLift(current), steady: true });
      }
    }

    control.current = (next) => {
      current = next;
      if (!model || reducedMotion()) {
        model?.update(next);
        model?.settle();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
        lag = 0;
        setReading({ ...equilibrateLift(next), steady: true });
        return;
      }
      model.update(next);
      const height = model.position();
      if (!frame && Math.abs(height - equilibrateLift(next).height) < .035) {
        model.settle();
        setReading({ ...equilibrateLift(next), steady: true });
      } else {
        setReading({ height, pressure: measureLift(next, height), steady: false });
        if (!frame) frame = requestAnimationFrame(animate);
      }
    };

    initializeLift().then((rapier) => {
      if (!closed) model = createLiftMotion(rapier, current);
    }).catch(() => { /* Equilibrium measurements remain available. */ });

    return () => {
      closed = true;
      control.current = null;
      if (frame) cancelAnimationFrame(frame);
      model?.free();
    };
  }, []);

  useLayoutEffect(() => {
    const next = { sealed, displacement, load };
    initial.current = next;
    control.current?.(next);
  }, [displacement, load, sealed]);

  return reading;
}

const sleeveIsSealed = (fit) => fit >= .92;
const clampAngle = (angle) => Math.max(-.72, Math.min(.56, angle));

function LiftModel({ live, onFallback, onKeyDown }) {
  const canvas = useRef(null);
  const scene = useRef(null);
  const [loaded, setLoaded] = useState(false);
  useLayoutEffect(() => { scene.current?.redraw(); });

  useEffect(() => {
    const controller = new AbortController();
    const callbacks = {
      settings: () => live.current.settings,
      preview: (grip) => live.current.preview(grip),
      commit: (part, value) => live.current.commit(part, value),
      rotate: (angle) => live.current.rotate(clampAngle(angle)),
      onError: onFallback,
    };
    import('./gasLiftScene.js').then(({ openGasLiftScene }) => {
      if (!controller.signal.aborted) return openGasLiftScene(canvas.current, callbacks, controller.signal);
      return null;
    }).then((view) => {
      if (!view) return;
      if (controller.signal.aborted) { view.dispose(); return; }
      scene.current = view;
      setLoaded(true);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      console.error('Could not open the air lift workbench', error);
      onFallback();
    });
    return () => {
      controller.abort();
      scene.current?.dispose();
      scene.current = null;
    };
  }, [live, onFallback]);

  return <div className="pilot-lift-model">
    <canvas ref={canvas} tabIndex={0} onKeyDown={onKeyDown}
      aria-label="손잡이, 공기 관 이음쇠와 화물 받침대가 놓인 3차원 실험대" />
    {!loaded && <div className="pilot-lift-loading" role="status">3D 실험 기구를 준비하고 있어요.</div>}
  </div>;
}

function GasLiftPilot({ value = {}, change, toolIds = [] }) {
  const current = value.liftPilot ?? emptyPilot;
  const [fallback, setFallback] = useState(false);
  const [angle, setAngle] = useState(0);
  const [grip, setGrip] = useState(null);
  const [keyboard, setKeyboard] = useState('');
  const onFallback = useCallback(() => {
    setGrip(null);
    setFallback(true);
  }, []);
  const live = useRef(null);
  const savedFit = current.jointFit ?? Number(current.sealed);
  const jointFit = grip?.part === 'sleeve' ? grip.value : savedFit;
  const sealed = sleeveIsSealed(jointFit);
  const push = grip?.part === 'handle' ? Math.round(grip.value * liftMaxPush) : current.push;
  const heldWeight = grip?.part === 'weight' ? grip.value : null;
  const cargo = heldWeight ? 'light' : current.cargo;
  const reading = usePistonMotion(sealed, push, liftLoads[cargo]);

  function update(delta) {
    const next = { ...current, ...delta };
    change({ ...value, liftPilot: next, ready: next.delivered });
  }

  function commit(part, amount) {
    setGrip(null);
    if (part === 'handle') {
      const dragged = Math.round(amount * liftMaxPush);
      const previous = current.leak?.push;
      // A small detent models the marked measurement on a physical ruler.
      const target = sealed && !current.sealedTrial && Math.abs(dragged - previous) <= 1 ? previous : dragged;
      update({ push: target });
    } else if (part === 'sleeve') {
      const fit = sleeveIsSealed(amount) ? 1 : amount;
      update({ jointFit: fit, sealed: sleeveIsSealed(fit) });
    } else {
      update({ cargo: amount });
    }
  }

  const settings = { angle, push, maxPush: liftMaxPush, cargo: current.cargo, sealed, height: reading.height, jointFit, heldWeight };
  const latestUpdate = useRef(update);
  latestUpdate.current = update;
  live.current = { settings, preview: setGrip, commit, rotate: setAngle };

  const before = !current.leak && !sealed && push >= liftMinTrialPush;
  const after = Boolean(current.leak && !current.sealedTrial && sealed && push === current.leak.push && cargo === current.leak.cargo);
  const deliver = Boolean(current.sealedTrial && !current.delivered && sealed && cargo === 'light' && reading.height >= liftTarget);
  const observation = before ? 'leak' : after ? 'sealedTrial' : deliver ? 'delivered' : null;
  useEffect(() => {
    if (!observation || grip || !reading.steady) return;
    const sample = { push, cargo, height: reading.height, pressure: reading.pressure };
    const timer = window.setTimeout(() => latestUpdate.current({
      [observation]: observation === 'delivered' ? true : sample,
    }), 320);
    return () => window.clearTimeout(timer);
  }, [observation, grip, reading.steady, reading.height, reading.pressure, push, cargo]);

  function handleKeyboard(event) {
    const parts = { '1': 'handle', '2': 'sleeve', '3': 'weight' };
    if (parts[event.key]) {
      setKeyboard(parts[event.key]);
      return;
    }
    if (!keyboard || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const positive = ['ArrowRight', 'ArrowDown'].includes(event.key);
    if (keyboard === 'handle') commit('handle', clampLift((push + (positive ? 1 : -1)) / liftMaxPush));
    if (keyboard === 'sleeve') commit('sleeve', clampLift(jointFit + (positive ? -.25 : .25)));
    if (keyboard === 'weight') commit('weight', positive ? 'light' : 'heavy');
  }

  let guide;
  if (current.delivered) guide = '화물대가 목표 높이에 도착했어요. 공기가 샐 때와 밀폐했을 때 무엇이 달랐나요?';
  else if (!reading.steady) guide = '받침대가 움직이고 있어요.';
  else if (!current.leak) guide = sealed
    ? '이음쇠를 오른쪽으로 밀어 틈부터 만들어 보세요.'
    : `왼쪽 손잡이를 잡고 ${liftMinTrialPush} mL 이상 밀어 보세요. 높이가 멈추면 기록돼요.`;
  else if (!sealed) guide = '가운데 관의 이음쇠를 잡고 왼쪽으로 밀어 틈을 닫으세요.';
  else if (!current.sealedTrial) guide = `수리 전과 같은 짐을 올리고 손잡이를 ${current.leak.push} mL 눈금에 맞춰 비교하세요.`;
  else guide = current.cargo === 'heavy'
    ? '추를 화물대에서 옆 받침으로 옮겨 보세요.'
    : '손잡이를 밀어 가벼운 짐을 초록색 목표 높이까지 올려 보세요.';

  return <div className="pilot-lift">
    <div className="pilot-lift-stage">
      {fallback ? <SceneRetry onRetry={() => setFallback(false)} />
        : <LiftModel live={live} onFallback={onFallback} onKeyDown={handleKeyboard} />}
    </div>
    <div className="pilot-lift-instruments">
      <div><span>손잡이가 민 부피</span><strong>{push} <small>mL</small></strong></div>
      <div data-target={deliver || current.delivered}>
        <span>받침대 높이</span><strong>{formatHeight(reading.height)} <small>cm</small></strong><small>목표 {liftTarget} cm</small>
      </div>
      <div><span>이음쇠</span><strong data-sealed={sealed}>{sealed ? '밀폐' : '공기 샘'}</strong></div>
    </div>
    {toolIds.includes('pressure') && <p className="instrument-reading">압력계 {Math.round(reading.pressure)} kPa</p>}
    <p className="pilot-lift-guide" role="status">{guide}</p>
    <details className="pilot-lift-instructions">
      <summary>기구 다루는 법</summary>
      <ul>
        <li>왼쪽 손잡이를 아래로 밀거나 위로 당겨 보세요.</li>
        <li>가운데 이음쇠를 왼쪽으로 밀어 닫거나 오른쪽으로 밀어 열어요.</li>
        <li>오른쪽 추를 화물대 위 상자로 옮기거나 원래 받침으로 옮겨요.</li>
        {!fallback && <li>실험대의 빈 곳을 좌우로 끌면 다른 각도에서 볼 수 있어요.</li>}
        <li>키보드로 조작할 때는 실험대를 선택한 뒤 1(손잡이), 2(이음쇠), 3(추)을 누르고 방향키로 움직여요.</li>
      </ul>
    </details>
    {keyboard && <p className="visually-hidden" role="status">{({ handle: '손잡이 선택', sleeve: '이음쇠 선택', weight: '추 선택' })[keyboard]}</p>}
    <dl className="pilot-lift-trials" aria-label="수리 전후 관찰 기록">
      <div><dt>수리 전</dt><dd>{current.leak ? `${formatHeight(current.leak.height)} cm` : '미측정'}</dd>
        {current.leak && <dd className="pilot-lift-trial-settings">{current.leak.push} mL · {current.leak.cargo === 'light' ? '가벼운 짐' : '무거운 짐'}</dd>}</div>
      <div><dt>수리 후</dt><dd>{current.sealedTrial ? `${formatHeight(current.sealedTrial.height)} cm` : '미측정'}</dd>
        {current.sealedTrial && <dd className="pilot-lift-trial-settings">{current.sealedTrial.push} mL · {current.sealedTrial.cargo === 'light' ? '가벼운 짐' : '무거운 짐'}</dd>}</div>
    </dl>
    {(push > 0 || savedFit > 0 || current.leak || current.cargo === 'heavy') && <button type="button" className="text-button pilot-lift-reset"
      onClick={() => { setGrip(null); update(emptyPilot); }}>다시 실험</button>}
  </div>;
}

export const gasLiftLabs = {
  'g4-2-gases/air-powered-device': {
    title: '공기 리프트 수리',
    prompt: '이음쇠 수리 전후에 손잡이를 같은 만큼 밀어 화물대가 얼마나 올라가는지 비교하세요.',
    mode: '3D',
    Component: GasLiftPilot,
  },
};

