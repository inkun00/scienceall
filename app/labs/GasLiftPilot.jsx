import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createLiftMotion, equilibrateLift, initializeLift, liftLoads, liftMaxPush, liftMinTrialPush, liftStroke, liftTarget, liftTimestep, measureLift } from '../physics/pilot-lift.js';
import './gas-lift-pilot.css';

const emptyPilot = { push: 0, sealed: false, cargo: 'light', leak: null, sealedTrial: null, delivered: false };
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

function disposeModel(model) {
  const geometries = new Set();
  const materials = new Set();
  model?.traverse(({ geometry, material }) => {
    if (geometry) geometries.add(geometry);
    for (const surface of Array.isArray(material) ? material : [material]) {
      if (surface) materials.add(surface);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

function LiftModel({ settings, handle, joint, onError }) {
  const surface = useRef(null);
  const latest = useRef(settings);
  const redraw = useRef(null);
  const [loaded, setLoaded] = useState(false);

  useLayoutEffect(() => {
    latest.current = settings;
    redraw.current?.();
  }, [settings]);

  useEffect(() => {
    const host = surface.current;
    let detached = false;
    let renderer;
    let scene;
    let model;
    let frame = 0;
    let resize;
    const onLost = (event) => { event.preventDefault(); onError(); };

    Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]).then(async ([THREE, { GLTFLoader }]) => {
      if (detached) return;
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.36;
      renderer.domElement.addEventListener('webglcontextlost', onLost);
      renderer.domElement.setAttribute('aria-hidden', 'true');
      host.append(renderer.domElement);

      scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-3, 3, 1.7, -1.7, .1, 30);
      const glow = new THREE.HemisphereLight(0xe7f1ff, 0x798796, 2.65);
      const key = new THREE.DirectionalLight(0xfff0d5, 2.8);
      const rim = new THREE.DirectionalLight(0xbdeeff, 1.9);
      key.position.set(-3, 6, 5);
      rim.position.set(5, 4, -3);
      scene.add(glow, key, rim);
      const asset = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/gas-lift.glb`);
      if (detached) { disposeModel(asset.scene); return; }
      model = asset.scene;
      scene.add(model);
      const get = (name) => {
        const item = model.getObjectByName(name);
        if (!item) throw new Error(`Air lift model is missing ${name}`);
        return item;
      };
      const inlet = get('InputPiston');
      const outlet = get('OutputPiston');
      const union = get('TubeUnion');
      const inletAir = get('InletAir');
      const outletAir = get('OutletAir');
      const breach = get('LeakTrail');
      const fault = get('FaultMarker');
      const weight = get('HeavyLoad');
      const view = new THREE.Vector3();
      for (const name of ['InletGlass', 'OutletGlass', 'InletAir', 'OutletAir']) {
        const item = get(name);
        item.material.depthWrite = false;
        item.renderOrder = name.endsWith('Glass') ? 4 : 3;
      }

      function project(element, x, y, z) {
        if (!element) return;
        view.set(x, y, z).project(camera);
        element.style.setProperty('--model-x', `${(view.x + 1) * 50}%`);
        element.style.setProperty('--model-y', `${(1 - view.y) * 50}%`);
      }

      function draw() {
        frame = 0;
        const { angle, push, cargo, sealed, height, jointFit } = latest.current;
        const inputY = 1.46 - push / liftMaxPush * .91;
        const outputY = .52 + height / liftStroke * .78;
        const radius = 8;
        const heading = .31 + angle;
        camera.position.set(radius * Math.sin(heading), 4.15, radius * Math.cos(heading));
        camera.lookAt(0, 1.14, .03);
        camera.updateMatrixWorld();

        inlet.position.y = inputY;
        outlet.position.y = outputY;
        union.position.x = .26 * (1 - jointFit);
        breach.visible = !sealed && push > 0;
        fault.visible = !sealed;
        weight.visible = cargo === 'heavy';
        inletAir.position.y = (.30 + inputY) / 2;
        inletAir.scale.y = inputY - .30;
        outletAir.position.y = (.30 + outputY) / 2;
        outletAir.scale.y = outputY - .30;
        project(handle.current, -1.39, inputY + 1.19, .09);
        project(joint.current, .045 * (1 - jointFit), .35, .76);
        renderer.render(scene, camera);
      }

      function schedule() {
        if (!frame && !detached) frame = requestAnimationFrame(draw);
      }

      function fit() {
        const width = Math.max(host.clientWidth, 1);
        const height = Math.max(host.clientHeight, 1);
        const aspect = width / height;
        const halfHeight = Math.max(1.67, 2.83 / aspect);
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        schedule();
      }

      redraw.current = schedule;
      resize = new ResizeObserver(fit);
      resize.observe(host);
      fit();
      setLoaded(true);
    }).catch(() => { if (!detached) onError(); });

    return () => {
      detached = true;
      redraw.current = null;
      if (frame) cancelAnimationFrame(frame);
      resize?.disconnect();
      disposeModel(model);
      renderer?.domElement.removeEventListener('webglcontextlost', onLost);
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, [handle, joint, onError]);

  return <div className="pilot-lift-model" ref={surface} role="img" aria-label="두 피스톤, 공기 관 이음쇠와 화물 받침대가 보이는 3D 리프트">
    {!loaded && <div className="pilot-lift-loading" role="status">3D 리프트를 열고 있어요.</div>}
  </div>;
}

function LiftSchematic({ push, height, cargo, sealed, jointFit }) {
  return <div className="pilot-lift-schematic" role="img" aria-label={`리프트 단면 관찰, 이음쇠 ${sealed ? '밀폐' : '틈이 있음'}, 화물 받침대 ${formatHeight(height)}cm`}
    data-sealed={sealed} style={{ '--push-fraction': push / liftMaxPush, '--lift-fraction': height / liftStroke, '--joint-fit': jointFit }}>
    <div className="pilot-lift-floor" />
    <div className="pilot-lift-tube pilot-lift-tube--input"><div className="pilot-lift-rod pilot-lift-rod--input" /></div>
    <div className="pilot-lift-tube pilot-lift-tube--output"><div className="pilot-lift-rod pilot-lift-rod--output">
      <i /><span className={cargo === 'heavy' ? 'pilot-lift-cargo is-heavy' : 'pilot-lift-cargo'} />
    </div></div>
    <div className="pilot-lift-pipe"><b /><b /></div>
    {!sealed && push > 0 && <div className="pilot-lift-leak" aria-hidden="true">↑</div>}
    <div className="pilot-lift-dock">목표 6cm</div>
  </div>;
}

function GasLiftPilot({ value = {}, change, toolIds = [] }) {
  const current = value.liftPilot ?? emptyPilot;
  const [mode, setMode] = useState('3D');
  const [angle, setAngle] = useState(0);
  const [dragPush, setDragPush] = useState(null);
  const [slidingJoint, setSlidingJoint] = useState(null);
  const [notice, setNotice] = useState('');
  const handle = useRef(null);
  const joint = useRef(null);
  const box = useRef(null);
  const drag = useRef(null);
  const jointDrag = useRef(null);
  const touchStart = useRef(null);
  const touchActivation = useRef(null);
  const modeError = useCallback(() => setMode('2D'), []);
  const push = dragPush ?? current.push;
  const load = liftLoads[current.cargo];
  const reading = usePistonMotion(current.sealed, push, load);
  const phase = !current.leak ? 'inspect' : !current.sealed ? 'repair' : !current.sealedTrial ? 'compare' : 'deliver';
  const jointFit = current.sealed ? 1 : slidingJoint ?? 0;
  const fitTarget = phase === 'deliver' && reading.steady && reading.height >= liftTarget && current.cargo === 'light';

  function update(delta) {
    const next = { ...current, ...delta };
    change({ ...value, liftPilot: next, ready: next.delivered });
  }

  function setPush(next) {
    setNotice('');
    update({ push: Math.min(liftMaxPush, Math.max(0, next)) });
  }

  function inspectJoint() {
    if (current.sealed) {
      setNotice('이음쇠가 가운데에 들어가 관의 양 끝이 밀폐되었어요.');
    } else if (!current.leak) {
      setNotice('이음쇠가 한쪽으로 밀려 틈이 보여요. 수리하기 전에 손잡이를 밀어 결과를 기록해요.');
    } else {
      update({ sealed: true, push: 0 });
      setNotice('이음쇠를 밀어 연결했어요. 수리 전의 손잡이 눈금에서 같은 짐을 시험해요.');
    }
  }

  function record() {
    if (!reading.steady || dragPush !== null || current.delivered) return;
    const sample = { push, cargo: current.cargo, height: reading.height, pressure: reading.pressure };
    if (phase === 'inspect' && push >= liftMinTrialPush) {
      update({ leak: sample });
      setNotice('누출 상태를 기록했어요. 장치 가운데에서 헐거운 이음쇠를 눌러 맞춰요.');
    } else if (phase === 'compare' && push === current.leak.push && current.cargo === current.leak.cargo) {
      update({ sealedTrial: sample });
      setNotice('같은 조건에서 비교했어요. 이제 가벼운 짐을 초록색 목표 높이까지 올려요.');
    } else if (fitTarget) {
      update({ delivered: true });
      setNotice('화물대가 목표 높이에 도착했어요. 공기가 빠져나갈 때와 밀폐했을 때 무엇이 달랐나요?');
    }
  }

  function tapAction(action) {
    return {
      onPointerDown(event) {
        if (event.pointerType === 'touch') {
          touchStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, target: event.currentTarget };
        }
      },
      onPointerUp(event) {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || start.id !== event.pointerId || start.target !== event.currentTarget
          || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
        touchActivation.current = { time: performance.now(), target: event.currentTarget };
        action();
      },
      onPointerCancel() { touchStart.current = null; },
      onClick(event) {
        const activated = touchActivation.current;
        if (event.detail > 0 && activated?.target === event.currentTarget && performance.now() - activated.time < 600) return;
        action();
      },
    };
  }

  const jointTap = tapAction(inspectJoint);
  const jointEvents = {
    ...jointTap,
    onPointerDown(event) {
      jointTap.onPointerDown(event);
      if (phase !== 'repair' || event.button !== 0 || jointDrag.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      jointDrag.current = { id: event.pointerId, x: event.clientX, fit: 0 };
    },
    onPointerMove(event) {
      const sleeve = jointDrag.current;
      if (sleeve?.id !== event.pointerId) return;
      sleeve.fit = Math.max(0, Math.min(1, (sleeve.x - event.clientX) / 42));
      if (sleeve.fit > .04 || slidingJoint !== null) setSlidingJoint(sleeve.fit);
    },
    onPointerUp(event) {
      const sleeve = jointDrag.current;
      jointDrag.current = null;
      setSlidingJoint(null);
      if (sleeve?.id !== event.pointerId || Math.abs(sleeve.x - event.clientX) < 9) { jointTap.onPointerUp(event); return; }
      touchStart.current = null;
      touchActivation.current = { time: performance.now(), target: event.currentTarget };
      if (sleeve.fit >= .8) inspectJoint();
      else setNotice('이음쇠를 왼쪽으로 더 밀어 틈을 닫아 보세요.');
    },
    onPointerCancel() {
      jointDrag.current = null;
      setSlidingJoint(null);
      jointTap.onPointerCancel();
    },
    onLostPointerCapture(event) {
      if (jointDrag.current?.id !== event.pointerId) return;
      jointDrag.current = null;
      setSlidingJoint(null);
      jointTap.onPointerCancel();
    },
  };

  const recordable = reading.steady && dragPush === null && !current.delivered && (
    phase === 'inspect' && push >= liftMinTrialPush
    || phase === 'compare' && push === current.leak.push && current.cargo === current.leak.cargo
    || fitTarget
  );

  const phaseGuide = {
    inspect: `손잡이를 ${liftMinTrialPush}mL 이상 밀어 화물대가 움직이는지 관찰하고 기록해요.`,
    repair: '장치 가운데의 이음쇠를 잡아 왼쪽으로 밀어 두 관을 연결해요.',
    compare: `손잡이를 수리 전과 같은 ${current.leak?.push ?? 0}mL까지 밀어 결과를 기록해요.`,
    deliver: current.delivered ? '수리와 화물 운반을 마쳤어요.' : '가벼운 짐을 실은 채 화물대 높이가 6cm에 도착하도록 밀어 보세요.',
  };

  const handleEvents = {
    onPointerDown(event) {
      if (current.delivered || event.button !== 0 || drag.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, start: event.clientY, next: push, initial: push };
      setDragPush(push);
    },
    onPointerMove(event) {
      if (drag.current?.id !== event.pointerId) return;
      const distance = (event.clientY - drag.current.start) / Math.max(46, box.current.clientHeight * .25);
      const next = Math.round(drag.current.initial + distance * liftMaxPush);
      const amount = Math.min(liftMaxPush, Math.max(0, next));
      drag.current.next = amount;
      setDragPush(amount);
    },
    onPointerUp(event) {
      if (drag.current?.id !== event.pointerId) return;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      setPush(drag.current.next);
      drag.current = null;
      setDragPush(null);
    },
    onPointerCancel(event) {
      if (drag.current?.id !== event.pointerId) return;
      drag.current = null;
      setDragPush(null);
    },
    onKeyDown(event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!current.delivered) setPush(push + (event.key === 'ArrowDown' ? 1 : -1));
      }
    },
  };

  return <div className="pilot-lift">
    <div className="pilot-lift-bar">
      <span className="pilot-lift-state" data-sealed={current.sealed}><i />{current.sealed ? '연결됨 · 밀폐' : '이음쇠에 틈 · 공기 샘'}</span>
      <div className="segmented" aria-label="실험 장치 보기">
        {['3D', '2D'].map((option) => <button type="button" key={option} aria-pressed={mode === option} onClick={() => setMode(option)}>{option}</button>)}
      </div>
    </div>
    <div className="pilot-lift-stage" ref={box} data-mode={mode} style={{ '--push-fraction': push / liftMaxPush }}>
      <span className="pilot-lift-scene-label pilot-lift-scene-label--left">손잡이</span>
      <span className="pilot-lift-scene-label pilot-lift-scene-label--right">화물 받침대</span>
      {mode === '3D' ? <LiftModel settings={{ angle, push, cargo: current.cargo, sealed: current.sealed, height: reading.height, jointFit }}
        handle={handle} joint={joint} onError={modeError} /> : <LiftSchematic push={push} height={reading.height} cargo={current.cargo} sealed={current.sealed} jointFit={jointFit} />}
      <button type="button" ref={handle} className="pilot-lift-handle" aria-label="장치 손잡이, 위아래로 움직이기" title="아래로 끌어 손잡이를 밀어요"
        disabled={current.delivered} {...handleEvents}><span aria-hidden="true">↕</span></button>
      <button type="button" ref={joint} className="pilot-lift-joint" data-sealed={current.sealed} aria-label="장치 이음쇠 살펴보기 또는 맞추기"
        data-sliding={slidingJoint !== null} title={phase === 'repair' ? '이음쇠를 왼쪽으로 끌거나 눌러요' : '이음쇠 살펴보기'} {...jointEvents}><i /></button>
      {mode === '3D' && <div className="pilot-lift-rotate" aria-label="모형 각도">
        <button className="icon-button" type="button" aria-label="모형을 왼쪽으로 돌리기" onClick={() => setAngle((n) => Math.max(-.59, n - .17))}>↺</button>
        <button className="icon-button" type="button" aria-label="모형을 오른쪽으로 돌리기" onClick={() => setAngle((n) => Math.min(.54, n + .17))}>↻</button>
      </div>}
    </div>
    <div className="pilot-lift-instruments">
      <div><span>손잡이가 민 부피</span><strong>{push} <small>mL</small></strong></div>
      <div data-target={fitTarget || current.delivered}><span>받침대 높이</span><strong>{formatHeight(reading.height)} <small>cm</small></strong></div>
      <div><span>목표 높이</span><strong>{liftTarget} <small>cm</small></strong></div>
    </div>
    {toolIds.includes('pressure') && <p className="instrument-reading">압력계 {Math.round(reading.pressure)} kPa</p>}
    <label className="pilot-lift-slider"><span>손잡이 미세 조절</span>
      <input type="range" min="0" max={liftMaxPush} value={push} disabled={current.delivered}
        onChange={(event) => setPush(Number(event.target.value))} />
    </label>
    <div className="pilot-lift-actions">
      {phase === 'repair' && <button type="button" className="button primary" {...tapAction(inspectJoint)}>헐거운 이음쇠 맞추기</button>}
      {phase !== 'repair' && <button type="button" className="button primary" disabled={!recordable} {...tapAction(record)}>
        {phase === 'deliver' ? (current.delivered ? '화물 운반 완료' : '화물 운반 완료하기') : '움직임 기록'}</button>}
      {(phase === 'compare' || phase === 'deliver') && !current.delivered && <button type="button" className="button light"
        onClick={() => setPush(0)}>손잡이 제자리로</button>}
      {current.sealedTrial && !current.delivered && <button type="button" className="button light"
        onClick={() => { update({ cargo: current.cargo === 'light' ? 'heavy' : 'light' }); setNotice('짐만 바꾸고 같은 손잡이 눈금에서 높이를 비교할 수 있어요.'); }}>
        {current.cargo === 'light' ? '무거운 짐 싣기' : '가벼운 짐 싣기'}</button>}
    </div>
    <div className="pilot-lift-guide" role="status">
      <strong>{phase === 'inspect' ? '고장 확인' : phase === 'repair' ? '연결부 수리' : phase === 'compare' ? '같은 조건으로 재시험' : '화물 운반'}</strong>
      <span>{notice || (reading.steady ? phaseGuide[phase] : '받침대가 움직이고 있어요.')}</span>
      {notice && !current.delivered && <span className="pilot-lift-next">{phaseGuide[phase]}</span>}
    </div>
    {current.leak && <div className="pilot-lift-trials" aria-label="수리 전후 관찰 기록">
      <div><span>수리 전</span><strong>{formatHeight(current.leak.height)} cm</strong><small>{current.leak.push} mL · {current.leak.cargo === 'light' ? '가벼운 짐' : '무거운 짐'}</small></div>
      <div><span>수리 후</span><strong>{current.sealedTrial ? `${formatHeight(current.sealedTrial.height)} cm` : '기록 전'}</strong>
        {current.sealedTrial && <small>{current.sealedTrial.push} mL · {current.sealedTrial.cargo === 'light' ? '가벼운 짐' : '무거운 짐'}</small>}</div>
    </div>}
    {(push > 0 || current.leak) && <button type="button" className="text-button pilot-lift-reset"
      onClick={() => { update(emptyPilot); setDragPush(null); setNotice(''); }}>고장 상태부터 다시 실험</button>}
  </div>;
}

export const gasLiftLabs = {
  'g4-2-gases/air-powered-device': {
    title: '공기 리프트 수리',
    prompt: '손잡이를 아래로 직접 밀어 보고, 이음쇠 수리 전후에 같은 조건에서 화물대가 얼마나 올라가는지 비교하세요.',
    mode: '3D',
    Component: GasLiftPilot,
  },
};
