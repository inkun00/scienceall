import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createLiftMotion, equilibrateLift, initializeLift, liftLoads, liftMaxPush, liftMinTrialPush, liftTarget, liftTimestep, measureLift } from '../physics/pilot-lift.js';
import { bindLiftGesture, clampLift } from './gasLiftGesture.js';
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

const liftGrip = (fraction) => ({ x: 150, y: 54 + 73 * fraction });
const liftSleeve = (fit) => ({ x: 281 + 31 * (1 - fit), y: 253 });
const liftWeight = (cargo, height) => cargo === 'heavy'
  ? { x: 409, y: 164 - height * 8 }
  : { x: 492, y: 237 };

function LiftDrawing({ live, settings, onKeyDown }) {
  const graphic = useRef(null);
  const localPoint = (svg, point) => new DOMPoint(point.x, point.y).matrixTransform(svg.getScreenCTM().inverse());

  useEffect(() => {
    const svg = graphic.current;
    function project(part, value) {
      const point = part === 'handle' ? liftGrip(value) : part === 'sleeve' ? liftSleeve(value) : liftWeight(value, live.current.settings.height);
      return new DOMPoint(point.x, point.y).matrixTransform(svg.getScreenCTM());
    }
    function hit(point, pointerType) {
      const exact = document.elementFromPoint(point.x, point.y)?.closest('[data-lift-part]');
      if (exact && svg.contains(exact)) return exact.dataset.liftPart;
      if (pointerType !== 'touch') return null;
      const { push, jointFit, cargo } = live.current.settings;
      const parts = [['handle', push / liftMaxPush], ['sleeve', jointFit], ['weight', cargo]];
      return parts.find(([part, value]) => {
        const target = project(part, value);
        return Math.hypot(target.x - point.x, target.y - point.y) < 22;
      })?.[0];
    }
    return bindLiftGesture(svg, {
      hit, project,
      settings: () => live.current.settings,
      preview: (grip) => live.current.preview(grip),
      commit: (part, value) => live.current.commit(part, value),
    });
  }, [live]);

  const { push, jointFit, cargo, height, sealed, heldWeight } = settings;
  const handle = liftGrip(push / liftMaxPush);
  const sleeve = liftSleeve(jointFit);
  const outputY = 200 - height * 8;
  const weight = heldWeight && graphic.current?.getScreenCTM()
    ? localPoint(graphic.current, heldWeight)
    : liftWeight(cargo, height);
  return <svg ref={graphic} className="pilot-lift-drawing" viewBox="0 0 560 320" tabIndex={0}
    onKeyDown={onKeyDown} aria-label="손잡이, 공기 관 이음쇠와 화물 받침대가 놓인 실험대">
    <rect x="65" y="271" width="460" height="17" rx="5" fill="#25445b" />
    <path d="M151 232 V253 H269 M293 253 H409 V232" fill="none" stroke="#92604c" strokeWidth="13" strokeLinejoin="round" />
    <path d="M151 232 V253 H269 M293 253 H409 V232" fill="none" stroke="#d4a47b" strokeWidth="5" strokeLinejoin="round" />
    <g fill="#d3ecf5" stroke="#577e95" strokeWidth="4">
      <rect x="106" y="100" width="88" height="143" rx="8" />
      <rect x="372" y="143" width="74" height="98" rx="7" />
    </g>
    <path d={`M114 ${handle.y + 99} H186 V234 H114Z M379 ${outputY} H439 V232 H379Z`} fill="#a4d6e7" />
    <path d={`M150 ${handle.y} V${handle.y + 99} M114 ${handle.y + 99} H186 M409 ${outputY - 2} V${outputY - 58}`}
      fill="none" stroke="#436078" strokeWidth="8" />
    <path d="M448 145 H478 V268" fill="none" stroke="#5e8976" strokeWidth="4" />
    <text x="481" y="145" fill="#265c44" fontSize="13" fontWeight="700">6 cm</text>
    <rect x="359" y={outputY - 7} width="100" height="9" rx="3" fill="#3e8c78" />
    <rect x="384" y={outputY - 33} width="50" height="26" rx="4" fill="#cf9956" stroke="#996a36" strokeWidth="3" />
    <rect x="475" y="249" width="34" height="7" rx="2" fill="#6e8d87" />
    {!sealed && push > 0 && <path d="M278 242 Q257 225 276 215 Q284 206 271 194" fill="none" stroke="#51a8cd" strokeWidth="4" strokeDasharray="5 6" />}
    <rect data-lift-part="handle" x="114" y={handle.y - 10} width="72" height="20" rx="5" fill="#e2a253" stroke="#88582c" strokeWidth="4" />
    <rect data-lift-part="sleeve" x={sleeve.x - 19} y={sleeve.y - 11} width="38" height="22" rx="5"
      fill={sealed ? '#6a947b' : '#ecb87c'} stroke="#694c33" strokeWidth="3" />
    <g data-lift-part="weight" transform={`translate(${weight.x} ${weight.y})`}>
      <rect x="-23" y="-8" width="46" height="16" rx="3" fill="#4e6477" stroke="#2b455c" strokeWidth="3" />
      <path d="M-13 -3H13" stroke="#9db3bd" strokeWidth="2" />
    </g>
  </svg>;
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
      {fallback ? <LiftDrawing live={live} settings={settings} onKeyDown={handleKeyboard} />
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

