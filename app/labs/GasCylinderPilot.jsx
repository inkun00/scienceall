import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { gasReading } from '../gas.js';
import { Icon } from '../icons.jsx';
import { GasWeightTable, clearChangedWeight, mountedGasWeights, moveGasWeight } from './GasWeightTable.jsx';
import { GasParticleViewer } from './GasParticleViewer.jsx';
import { PhysicsBench } from './PhysicsBench.jsx';
import './gas-cylinder-pilot.css';

const GasScene = lazy(() => import('../GasScene.jsx'));
const baths = {
  room: { name: '실내 받침대', temp: 20, exchange: 1.72 },
  cold: { name: '찬물 욕조', temp: 4, exchange: 1.55 },
  warm: { name: '따뜻한 물 욕조', temp: 55, exchange: 1.67 },
};

function heatExchange(temp, bath, elapsed) {
  const { temp: target, exchange } = baths[bath];
  const next = target + (temp - target) * Math.exp(-elapsed / exchange);
  return Math.abs(target - next) < 0.45 ? target : next;
}

function usePilotState(value, change) {
  const latest = useRef(value);
  const write = useRef(change);
  latest.current = value;
  write.current = change;
  const commit = useRef((patch) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    write.current(next);
  });
  return [latest, commit.current];
}

function CylinderDrawing({ reading, showWeights = true }) {
  return <span className="pilot-cylinder-outline" aria-hidden="true" style={{ '--fill': `${reading.volume}%` }}>
    <span className="pilot-gas-column" />
    <span className="pilot-piston-shaft" />
    <span className="pilot-piston-face" />
    <span className="pilot-weight-stack">
      {showWeights && Array.from({ length: reading.weights }, (_, index) => <i key={index} />)}
    </span>
    <span className="pilot-cylinder-scale" />
  </span>;
}

function CrossSection({ reading, bath, variant, showWeights = true }) {
  return <div className={`pilot-section ${bath}`} role="img"
    aria-label={`실린더 단면도. 부피 ${reading.volume} 밀리리터, 추 ${reading.weights}개`}>
    <CylinderDrawing reading={reading} showWeights={showWeights} />
    {variant === 'temperature' && bath !== 'room' && <div className="pilot-bath-picture" />}
    {variant === 'pressure' && showWeights && <div className="pilot-tray-picture">
      {Array.from({ length: 3 - reading.weights }, (_, index) => <i key={index} />)}
    </div>}
  </div>;
}

const bathZones = ['cold', 'room', 'warm'].map((id, index) => ({
  id, label: baths[id].name, x: 69 + index * 131, y: 103, w: 119, h: 162,
}));

function BathTable({ reading, bath, onBathDrop }) {
  const [revision, setRevision] = useState(0);
  const [hint, setHint] = useState('');
  const seat = bathZones.find(({ id }) => id === bath);
  return <div className="pilot-bath-table">
    <PhysicsBench label="실내 받침대와 두 물 욕조" resetKey={`${bath}/${revision}`}
      hint={hint || '실린더를 잡아 다른 받침대나 물 욕조 안에 놓아 보세요.'}
      items={[{ id: 'cylinder', label: '공기 실린더', x: seat.x, y: 92, w: 79, h: 117,
        mass: 2, content: <CylinderDrawing reading={reading} /> }]} zones={bathZones}
      onDrop={(_, zone) => {
        if (zone && zone !== bath) { setHint(''); onBathDrop(zone); }
        else {
          setRevision((n) => n + 1);
          if (!zone) setHint('실린더를 다른 물 욕조나 실내 받침대 안에 놓아요.');
        }
      }} />
  </div>;
}

function PilotStage({ variant, reading, bath = 'room', value, commit, onWeightDrop, onWeightPlace, onLooseWeightPlace, onBathDrop, onStable }) {
  const [error, setError] = useState(false);
  const [angle, rotate] = useState(0);
  const [gestureHint, setGestureHint] = useState('');
  const view = error ? '2d' : value.pilotView ?? '3d';
  const isThree = view === '3d';
  const buttonTitle = variant === 'pressure' ? '추 받침과 피스톤' : baths[bath].name;

  useEffect(() => {
    if (isThree || !onStable) return undefined;
    const timer = window.setTimeout(() => onStable(true, reading), 480);
    return () => window.clearTimeout(timer);
  }, [isThree, onStable, reading.temp, reading.weights]);

  const crossSection = <CrossSection reading={reading} bath={bath} variant={variant} />;
  return <>
    <div className="pilot-stage-tools">
      <span><Icon name={variant === 'pressure' ? 'scale' : 'thermometer'} size={18} />{buttonTitle}</span>
      <div className="segmented" role="group" aria-label="실험대 보기">
        <button type="button" aria-pressed={!isThree} onClick={() => commit({ pilotView: '2d' })}>단면</button>
        <button type="button" aria-pressed={isThree} disabled={error} onClick={() => {
          onStable?.(false);
          commit({ pilotView: '3d' });
        }}>3D</button>
      </div>
    </div>
    <div className={`lab-vessel pilot-vessel pilot-${variant} pilot-${bath}${isThree ? '' : ' pilot-direct-section'}`}>
      {isThree ? <Suspense fallback={crossSection}>
        <GasScene variant={variant} bath={bath} volume={reading.volume} weights={reading.weights}
          temp={reading.temp} angle={angle} onError={setError} onStable={onStable} onWeightDrop={onWeightDrop}
          loadedWeightIds={mountedGasWeights(reading.weights, value.weightIds)}
          looseWeightPositions={value.looseWeightPositions} onLooseWeightPlace={onLooseWeightPlace}
          onBathDrop={onBathDrop} onManipulationHint={setGestureHint} />
      </Suspense> : variant === 'pressure' ? <>
        <CrossSection reading={reading} bath={bath} variant={variant} showWeights={false} />
        <GasWeightTable reading={reading} weightIds={value.weightIds} positions={value.weightPositions}
          onWeightDrop={onWeightDrop} onWeightPlace={onWeightPlace} />
      </> : <BathTable reading={reading} bath={bath} onBathDrop={onBathDrop} />}
      {isThree && onBathDrop && <div className="pilot-bath-targets" aria-hidden="true">
        {['cold', 'room', 'warm'].map((id) => <span key={id} data-bath={id}>{id === 'room' ? '실내' : id === 'cold' ? '찬물' : '따뜻한 물'}</span>)}
      </div>}
      {isThree && <div className="orbit-buttons" role="group" aria-label="실험대 회전">
        <button type="button" className="icon-button" aria-label="왼쪽으로 돌리기" onClick={() => rotate((previous) => previous - 0.35)}><Icon name="left" size={18} /></button>
        <button type="button" className="icon-button" aria-label="오른쪽으로 돌리기" onClick={() => rotate((previous) => previous + 0.35)}><Icon name="right" size={18} /></button>
      </div>}
    </div>
    {isThree && onBathDrop && !gestureHint && <p className="pilot-drag-hint">3D 화면의 실린더를 잡아 아래에 표시된 곳으로 옮길 수도 있어요.</p>}
    {isThree && gestureHint && <p className="pilot-drag-hint" role="status">{gestureHint}</p>}
    {error && <p className="quiet-text" role="status">실험을 단면으로 이어가요.</p>}
    <GasParticleViewer temperatureC={reading.temp} volume={reading.volume} mode={variant} />
  </>;
}

function ObservationGraph({ observations, variant }) {
  const canvas = useRef(null);
  const temperature = variant === 'temperature';
  useEffect(() => {
    const surface = canvas.current;
    const context = surface.getContext('2d');
    if (!context) return undefined;

    function draw() {
      const { width, height } = surface.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = width * ratio;
      surface.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const inset = { x: 30, y: 13, right: 12, bottom: 24 };
      const field = { width: width - inset.x - inset.right, height: height - inset.y - inset.bottom };
      const xMin = temperature ? 0 : 100;
      const xMax = temperature ? 60 : 160;
      const yMin = temperature ? 70 : 45;
      const yMax = temperature ? 95 : 85;
      const x = (v) => inset.x + field.width * (v - xMin) / (xMax - xMin);
      const y = (v) => inset.y + field.height * (yMax - v) / (yMax - yMin);
      context.font = '11px system-ui, sans-serif';
      context.textBaseline = 'middle';
      context.textAlign = 'right';
      context.strokeStyle = '#d9e5e6';
      context.fillStyle = '#3b5661';
      for (const tick of temperature ? [70, 80, 90] : [45, 55, 65, 75, 85]) {
        context.beginPath();
        context.moveTo(inset.x, y(tick));
        context.lineTo(width - inset.right, y(tick));
        context.stroke();
        context.fillText(tick, inset.x - 5, y(tick));
      }
      context.textAlign = 'center';
      for (const tick of temperature ? [0, 20, 40, 60] : [100, 120, 140, 160]) {
        context.fillText(tick, x(tick), height - 9);
      }
      const points = observations
        .map((point) => ({ x: x(temperature ? point.temp : point.pressure), y: y(point.volume) }))
        .sort((a, b) => a.x - b.x);
      if (points.length === 0) return;
      context.lineWidth = 2.5;
      context.strokeStyle = temperature ? '#007d92' : '#81550b';
      context.fillStyle = context.strokeStyle;
      context.beginPath();
      for (const [index, point] of points.entries()) {
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      }
      context.stroke();
      for (const point of points) {
        context.beginPath();
        context.arc(point.x, point.y, 4, 0, 2 * Math.PI);
        context.fill();
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(surface);
    draw();
    return () => observer.disconnect();
  }, [observations, temperature]);

  if (!observations.length) return null;
  return <figure className="pilot-chart">
    <figcaption>기록한 부피의 변화</figcaption>
    <span className="pilot-axis-title">부피 (mL)</span>
    <canvas ref={canvas} aria-hidden="true" />
    <span className="pilot-axis-title horizontal">{temperature ? '공기 온도 (°C)' : '바깥 압력 (kPa)'}</span>
  </figure>;
}

function Observations({ observations, variant }) {
  if (!observations.length) return null;
  const temperature = variant === 'temperature';
  return <div className="pilot-results">
    <table className="trial-table">
      <caption className="visually-hidden">공기 실린더 실험 기록</caption>
      <thead><tr><th>{temperature ? '놓은 곳' : '추'}</th><th>{temperature ? '공기 온도' : '바깥 압력'}</th><th>부피</th></tr></thead>
      <tbody>{observations.map((item) => <tr key={temperature ? item.bath : item.weights}>
        <th scope="row">{temperature ? baths[item.bath].name : `${item.weights}개`}</th>
        <td>{temperature ? `${item.temp.toFixed(1)} °C` : `${item.pressure} kPa`}</td><td>{item.volume} mL</td>
      </tr>)}</tbody>
    </table>
    <ObservationGraph observations={observations} variant={variant} />
  </div>;
}

function TemperaturePilot({ value = {}, change }) {
  const [, commit] = usePilotState(value, change);
  const [stableTemp, setStableTemp] = useState(null);
  const [display, setDisplay] = useState(() => ({ airTemp: value.airTemp ?? 20, exposure: value.exposure ?? 0 }));
  const latestDisplay = useRef(display);
  const bath = value.bath ?? 'room';
  const { airTemp: temp, exposure } = display;
  const settled = stableTemp === temp;
  const observations = value.thermalObservations ?? [];
  const baseline = observations.find((record) => record.bath === 'room');
  const result = gasReading({ temp, weights: 0 });
  const adjusting = temp !== baths[bath].temp;
  const reportMotion = useCallback((stable, input) => setStableTemp(stable ? input?.temp ?? null : null), []);

  useEffect(() => {
    if (!adjusting) return undefined;
    let previous = performance.now();
    let saved = previous;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - previous) / 1000;
      previous = now;
      const state = latestDisplay.current;
      const airTemp = heatExchange(state.airTemp, bath, dt);
      const next = { airTemp, exposure: state.exposure + dt };
      latestDisplay.current = next;
      setDisplay(next);
      if (now - saved >= 1000 || airTemp === baths[bath].temp) {
        commit(next);
        saved = now;
      }
    }, 210);
    return () => window.clearInterval(timer);
  }, [adjusting, bath, commit]);

  const alreadyRecorded = observations.some((item) => item.bath === bath);
  const canRecord = !alreadyRecorded && !adjusting && settled;

  function placeCylinder(nextBath) {
    if (bath === nextBath) return;
    const next = { ...latestDisplay.current, exposure: 0 };
    if (next.airTemp !== baths[nextBath].temp) setStableTemp(null);
    latestDisplay.current = next;
    setDisplay(next);
    commit({ ...next, bath: nextBath });
  }

  function record() {
    const next = [...observations, { ...result, bath }];
    commit({ ...latestDisplay.current, thermalObservations: next, ready: next.length === 3 });
  }

  return <div className="gas-pilot thermal-pilot">
    <p className="pilot-condition"><Icon name="lock" size={16} /> 같은 양의 밀폐된 공기 · 바깥 압력 100 kPa</p>
    <PilotStage variant="temperature" reading={result} bath={bath} value={value} commit={commit}
      onStable={reportMotion} onBathDrop={placeCylinder} />
    <div className="pilot-instruments" role="group" aria-label="현재 실험값">
      <div><small>공기 온도</small><strong>{temp.toFixed(1)} <span>°C</span></strong></div>
      <div><small>공기가 차지하는 부피</small><strong>{settled ? result.volume : '변하는 중'} {settled && <span>mL</span>}</strong></div>
      {bath !== 'room' && <div><small>욕조에 놓은 시간</small><strong>{Math.floor(exposure)} <span>초</span></strong></div>}
    </div>
    <fieldset className="field pilot-baths">
      <legend>실린더 놓을 곳</legend>
      <div className="pilot-buttons">
        {Object.entries(baths).map(([id, target]) => <button type="button" key={id} className={`button light bath-choice ${id}`}
          aria-pressed={bath === id}
          onClick={() => placeCylinder(id)}>
          <span>{target.name}</span><small>{target.temp} °C</small>
        </button>)}
      </div>
    </fieldset>
    <div className="lab-actions">
      <button type="button" className="button primary" disabled={!canRecord} onClick={record}>
        <Icon name="notebook" size={18} /> {bath === 'room' ? '실내 기준값 기록' : '공기 온도와 부피 기록'}
      </button>
    </div>
    <p className="pilot-feedback" role="status">{value.ready ? '세 곳에서 얻은 점을 이었어요. 공기의 온도와 부피가 어떻게 달라졌나요?'
      : !baseline && bath === 'room' ? '실내에 놓인 실린더의 온도와 부피도 기록해요.'
        : alreadyRecorded ? '아직 기록하지 않은 욕조에 실린더를 놓아 보세요.'
          : canRecord ? '공기 온도와 피스톤이 안정됐어요. 이제 값을 기록해요.'
            : '욕조에 놓아 둔 동안 공기 온도와 피스톤의 움직임을 살펴봐요.'}</p>
    <Observations observations={observations} variant="temperature" />
  </div>;
}

function PressurePilot({ value = {}, change }) {
  const [latest, commit] = usePilotState(value, change);
  const [stableWeights, setStableWeights] = useState(null);
  const weights = value.pilotWeights ?? 0;
  const settled = stableWeights === weights;
  const result = gasReading({ temp: 20, weights });
  const observations = value.pressureObservations ?? [];
  const existing = observations.some((item) => item.weights === weights);
  const baseline = observations.some((item) => item.weights === 0);
  const reportMotion = useCallback((stable, input) => setStableWeights(stable ? input?.weights ?? null : null), []);

  function moveWeight(amount, id, position) {
    const state = latest.current;
    const previous = state.pilotWeights ?? 0;
    const next = moveGasWeight(previous, state.weightIds, amount, id);
    if (next.length === previous) return;
    setStableWeights(null);
    const looseWeightPositions = clearChangedWeight(previous, state.weightIds, next, state.looseWeightPositions);
    commit({ pilotWeights: next.length, weightIds: next, looseWeightPositions, weightPositions: position ? { ...state.weightPositions, [id]: position } : state.weightPositions });
  }

  function setWeightPosition(id, position) {
    commit({ weightPositions: { ...latest.current.weightPositions, [id]: position } });
  }

  function record() {
    const next = [...observations, result].sort((a, b) => a.weights - b.weights);
    commit({ pressureObservations: next, ready: next.length >= 3 && next[0].weights === 0 });
  }

  return <div className="gas-pilot pressure-pilot">
    <p className="pilot-condition"><Icon name="lock" size={16} /> 같은 양의 밀폐된 공기 · 공기 온도 20 °C</p>
    <PilotStage variant="pressure" reading={result} value={value} commit={commit} onWeightDrop={moveWeight}
      onWeightPlace={setWeightPosition} onStable={reportMotion}
      onLooseWeightPlace={(id, point) => commit({ looseWeightPositions: { ...latest.current.looseWeightPositions, [id]: point } })} />
    <div className="pilot-instruments" role="group" aria-label="현재 실험값">
      <div><small>피스톤 위 추</small><strong>{weights} <span>개</span></strong></div>
      <div><small>바깥 압력</small><strong>{result.pressure} <span>kPa</span></strong></div>
      <div><small>공기가 차지하는 부피</small><strong>{settled ? result.volume : '측정 중'} {settled && <span>mL</span>}</strong></div>
    </div>
    <p className="pilot-drag-hint">번호가 붙은 추를 피스톤에 올려 보세요. 실험대의 빈자리에 내려놓은 추도 다시 집을 수 있어요.</p>
    <div className="pilot-buttons" role="group" aria-label="추 옮기기">
      <button type="button" className="button light" disabled={weights === 0} onClick={() => moveWeight(-1)}><Icon name="minus" size={18} /> 추 한 개 내리기</button>
      <button type="button" className="button light" disabled={weights === 3} onClick={() => moveWeight(1)}><Icon name="plus" size={18} /> 추 한 개 올리기</button>
    </div>
    <div className="lab-actions">
      <button type="button" className="button primary" disabled={!settled || existing} onClick={record}><Icon name="notebook" size={18} /> 압력과 부피 기록</button>
    </div>
    <p className="pilot-feedback" role="status">{!settled ? '피스톤이 움직이는 동안 공기가 차지하는 공간을 보세요.'
      : value.ready ? '세 가지 압력 기록을 비교해요. 압력이 커질수록 부피는 어떻게 되었나요?'
        : !baseline ? '추를 모두 내린 상태의 기준값을 기록해요.'
          : existing ? '추 개수를 바꿔 아직 기록하지 않은 상태를 찾아요.'
            : '피스톤이 멈췄어요. 이 압력에서의 부피를 기록할 수 있어요.'}</p>
    <Observations observations={observations} variant="pressure" />
  </div>;
}

export const gasCylinderLabs = {
  'g4-2-gases/temperature': {
    title: '물 욕조와 공기 실린더',
    prompt: '실린더를 실내와 두 욕조 사이에서 옮기고, 세 장소에서 공기의 온도와 부피를 기록해요.',
    mode: '3D',
    Component: TemperaturePilot,
  },
  'g4-2-gases/pressure': {
    title: '추가 누르는 공기 실린더',
    prompt: '온도는 그대로 두고 추를 옮겨 피스톤의 움직임과 부피를 비교해요.',
    mode: '3D',
    Component: PressurePilot,
  },
};
