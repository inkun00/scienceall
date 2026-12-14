import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GasConsole } from './GasConsole.jsx';
import { Icon } from '../icons.jsx';
import { hasBathComparison } from '../gas.js';
import { clearChangedWeight, mountedGasWeights, moveGasWeight } from '../physics/cylinder-weights.js';
import { GasParticleViewer } from './GasParticleViewer.jsx';
import { SceneRetry } from './SceneRetry.jsx';
import { useCylinderMotion } from './useCylinderMotion.js';
import { useWaterBathMotion } from './useWaterBathMotion.js';
import { sourceMass, sourceTemperatures, waterBathIds } from '../physics/gas-water-baths.js';
import { waterVolume } from '../physics/water-density.js';
import './gas-cylinder-pilot.css';

const GasScene = lazy(() => import('../GasScene.jsx'));
const baths = {
  room: { name: '실내 받침대', temp: 20 },
  cold: { name: '찬물 욕조', temp: 4 },
  warm: { name: '따뜻한 물 욕조', temp: 55 },
};

function measured(value) {
  return Math.round(value * 10) / 10;
}

function observation(reading) {
  return { temp: measured(reading.temp), weights: reading.weights, pressure: measured(reading.externalPressure), volume: measured(reading.volume) };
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

function PilotStage({ variant, reading, bath = 'room', bathApparatus, value, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onInteractionChange }) {
  const [error, setError] = useState(false);
  const [angle, rotate] = useState(0);
  const [gestureHint, setGestureHint] = useState('');
  const buttonTitle = variant === 'pressure' ? '추 받침과 피스톤' : baths[bath].name;

  const trials = value.pressureObservations ?? [];
  const thermal = value.thermalObservations ?? [];
  const has = key => thermal.some(r => r.bath === key);
  const loads = trials.filter(t => t.weights > 0);
  const steps = variant === 'pressure'
    ? [['빈 받침',trials.some(t=>!t.weights)],['추 한 조건',loads.length >= 1],['다른 무게',loads.length >= 2]]
    : [['실내',has('room')],['찬물',has('cold')],['온수',has('warm')],['비교',hasBathComparison(thermal)]];
  return <>
    {!error && <GasConsole steps={steps} views={3} label={variant === 'pressure' ? '눈금·추·받침' : '눈금·냉수·온수'} reset={() => rotate(0)}>
      {`${reading.temp.toFixed(1)} °C · ${reading.volume.toFixed(1)} mL · ${variant === 'pressure' ? '안 ' + reading.pressure.toFixed(1) + ' kPa' : '접촉 ' + Math.round(reading.immersion * 100) + '%'}`}
    </GasConsole>}
    <div className="pilot-stage-tools">
      <span><Icon name={variant === 'pressure' ? 'scale' : 'thermometer'} size={18} />{buttonTitle}</span>
    </div>
    <div className={`lab-vessel pilot-vessel pilot-${variant} pilot-${bath}`}>
      {!error ? <Suspense fallback={<span>3D 실험대를 여는 중…</span>}>
        <GasScene variant={variant} bath={bath} volume={reading.volume} liveVolume={reading.volume} weights={reading.weights}
          temp={reading.temp} angle={angle} onError={(failed) => { setError(failed); onCylinderHold?.(false); onInteractionChange?.(false); }}
          onInteractionChange={onInteractionChange} onWeightDrop={onWeightDrop}
          loadedWeightIds={mountedGasWeights(reading.weights, value.weightIds)}
          looseWeightPositions={value.looseWeightPositions} onLooseWeightPlace={onLooseWeightPlace}
          bathApparatus={bathApparatus} onBathDrop={onBathDrop} onCylinderHold={onCylinderHold} onManipulationHint={setGestureHint} />
      </Suspense> : <SceneRetry onRetry={() => setError(false)} />}
      {!error && <div className="orbit-buttons" role="group" aria-label="실험대 회전">
        <button type="button" className="icon-button" aria-label="왼쪽으로 돌리기" onClick={() => rotate((previous) => previous - 0.35)}><Icon name="left" size={18} /></button>
        <button type="button" className="icon-button" aria-label="오른쪽으로 돌리기" onClick={() => rotate((previous) => previous + 0.35)}><Icon name="right" size={18} /></button>
      </div>}
    </div>
    {!error && (onBathDrop || gestureHint) && <p className="pilot-drag-hint" role="status">{gestureHint ||
      '보온 물통의 꼭지를 눌러 물을 받고, 다시 눌러 잠가요. 실린더를 들어 욕조 가장자리를 넘긴 뒤 천천히 담가 보세요. 키보드는 Q·E로 찬물·온수 꼭지를 열고 닫고, 1·2·3으로 실린더를 옮겨요.'}</p>}
    <GasParticleViewer temperatureC={measured(reading.temp)} volume={measured(reading.volume)} mode={variant} />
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
      // Thin dashed reference traced from PV/T = constant. The measured
      // points below come from the dynamic piston and heat exchange, not this curve.
      context.strokeStyle = '#63768c';
      context.lineWidth = 1.4;
      context.setLineDash([4,4]);
      context.beginPath();
      for (let i=0;i<=60;i++) {
        const v = xMin + (xMax - xMin)*i/60;
        const ideal = temperature ? 80*(v+273.15)/293.15 : 8000/v;
        if (i) context.lineTo(x(v),y(ideal));
        else context.moveTo(x(v),y(ideal));
      }
      context.stroke();
      context.setLineDash([]);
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
    <figcaption>점은 모의 측정값 · 점선은 {temperature ? '같은 압력' : '20 °C'}에서의 계산값</figcaption>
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
      <thead><tr><th>{temperature ? '놓은 곳' : '추'}</th>{temperature && <th>담근 시간</th>}<th>{temperature ? '공기 온도' : '바깥 압력'}</th><th>부피</th></tr></thead>
      <tbody>{observations.map((item, index) => <tr key={temperature ? index : item.weights}>
        <th scope="row">{temperature ? baths[item.bath].name : `${item.weights}개`}</th>
        {temperature && <td>{item.bath !== 'room' && Number.isFinite(item.seconds) ? item.seconds + '초' : '—'}</td>}
        <td>{temperature ? `${item.temp.toFixed(1)} °C` : `${item.pressure} kPa`}</td><td>{item.volume} mL</td>
      </tr>)}</tbody>
    </table>
    <ObservationGraph observations={observations} variant={variant} />
  </div>;
}

function TemperaturePilot({ value = {}, change }) {
  const [, commit] = usePilotState(value, change);
  const [held, setHeld] = useState(false);
  const bath = value.bath ?? 'room';
  const exposure = useRef(value.exposure ?? 0);
  const [elapsedSeconds, setElapsedSeconds] = useState(Math.floor(exposure.current));
  const { result, snapshot, bowls, tap, updatePose } = useWaterBathMotion(value,
    (state) => commit({ ...state, exposure: exposure.current }));
  const observations = value.thermalObservations ?? [];
  const baseline = observations.find((record) => record.bath === 'room');

  useEffect(() => {
    if (held || bath === 'room' || !result.immersion) return undefined;
    let previous = performance.now();
    let visible = !document.hidden;
    function tick() {
      const now = performance.now();
      if (visible) exposure.current += (now - previous) / 1000;
      previous = now;
      visible = !document.hidden;
      setElapsedSeconds(Math.floor(exposure.current));
    }
    const timer = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [held, bath, Boolean(result.immersion)]);

  const last = observations.at(-1);
  const sameReading = last?.bath === bath && last.temp === measured(result.temp) && last.volume === measured(result.volume);
  const prepared = bath === 'room' || result.immersion > 0;
  const canRecord = !held && prepared && !sameReading;

  function placeCylinder(nextBath) {
    exposure.current = 0;
    setElapsedSeconds(0);
    commit({ ...snapshot(), exposure: 0, bath: nextBath });
  }

  function record() {
    if (!canRecord) return;
    const next = [...observations, { ...observation(result), bath, contact:result.immersion, waterTemp:bowls[bath]?.temp, seconds: Math.floor(exposure.current) }];
    commit({ ...snapshot(), exposure: exposure.current, thermalObservations: next, ready: value.ready || hasBathComparison(next) });
  }

  return <div className="gas-pilot thermal-pilot">
    <p className="pilot-condition"><Icon name="lock" size={16} /> 같은 양의 밀폐된 공기 · 바깥 압력 100 kPa</p>
    <PilotStage variant="temperature" reading={result} bath={bath} value={value}
      bathApparatus={{ bowls, tap, updatePose }}
      onBathDrop={placeCylinder} onCylinderHold={setHeld} />
    <div className="pilot-instruments" role="group" aria-label="현재 실험값">
      <div><small>공기 온도</small><strong>{result.temp.toFixed(1)} <span>°C</span></strong></div>
      <div><small>공기가 차지하는 부피</small><strong>{result.volume.toFixed(1)} <span>mL</span></strong></div>
      {waterBathIds.map(id => <div key={id} data-water-bath={id}><small>{baths[id].name} · {bowls[id].open ? '꼭지 열림' : '꼭지 닫힘'}</small>
        <strong>{Math.round(waterVolume(bowls[id].mass, bowls[id].temp))} <span>mL</span></strong><small>{bowls[id].mass > .05 ? bowls[id].temp.toFixed(1) + ' °C' : '빈 욕조'} · 물통 잔량 {Math.round(waterVolume(sourceMass - bowls[id].mass, sourceTemperatures[id]))} mL</small></div>)}
      {!held && bath !== 'room' && <div><small>물에 담근 시간</small><strong>{elapsedSeconds} <span>초</span></strong></div>}
    </div>
    <div className="lab-actions">
      <button type="button" className="button primary" disabled={!canRecord} onClick={record}>
        <Icon name="notebook" size={18} /> {bath === 'room' ? '실내 기준값 기록' : '공기 온도와 부피 기록'}
      </button>
    </div>
    <p className="pilot-feedback" role="status">{held ? result.immersion > 0 ? '실린더가 물에 닿아 열을 주고받고 있어요.' : '실린더를 들고 있어요. 물에 닿는 높이까지 내려 보세요.'
      : !prepared ? '물통 꼭지를 눌러 물을 받아요. 실린더 밑면에 물이 닿으면 채우면서도 기록할 수 있어요.'
      : value.ready ? '세 곳에서 얻은 점을 이었어요. 공기의 온도와 부피가 어떻게 달라졌나요?'
      : ['room','cold','warm'].every(id => observations.some(row => row.bath === id)) ? '눈금이 같으면 비교하기 어려워요. 찬물에서 실내보다 부피가 작아지고 온수에서 커질 때 다시 재요.'
      : !baseline && bath === 'room' ? '실내에 놓인 실린더의 온도와 부피도 기록해요.'
        : sameReading ? '이 눈금을 기록했어요. 눈금이 달라지면 다시 기록하거나 다른 욕조로 옮겨 보세요.'
          : '현재 공기 온도와 부피를 기록해요. 찬물과 따뜻한 물에서 실내 기준값과 비교해 보세요.'}</p>
    <Observations observations={observations} variant="temperature" />
  </div>;
}

function PressurePilot({ value = {}, change }) {
  const [latest, commit] = usePilotState(value, change);
  const [busy, setBusy] = useState(false);
  const weights = value.pilotWeights ?? 0;
  const { reading: result, snapshot, impact } = useCylinderMotion({
    initialTemp: 20, snapshot: value.cylinderState, weights, onPlate: false,
    onSave: (state) => commit({ cylinderState: state }),
  });
  const settled = !busy && result.stable && Math.abs(result.temp - 20) <= .3;
  const observations = value.pressureObservations ?? [];
  const transients = value.compressionTrace ?? [];
  const existing = observations.some((item) => item.weights === weights);
  const baseline = observations.some((item) => item.weights === 0);
  function moveWeight(amount, id, position, impactSpeedMps) {
    const state = latest.current;
    const previous = state.pilotWeights ?? 0;
    const next = moveGasWeight(previous, state.weightIds, amount, id);
    if (next.length === previous) return;
    if (amount > 0) impact(previous, impactSpeedMps);
    const looseWeightPositions = clearChangedWeight(previous, state.weightIds, next, state.looseWeightPositions);
    commit({ cylinderState: snapshot(), pilotWeights: next.length, weightIds: next, looseWeightPositions, weightPositions: position ? { ...state.weightPositions, [id]: position } : state.weightPositions });
  }


  function record() {
    if (busy) return;
    if (!settled || existing) return;
    const next = [...observations, observation(result)].sort((a, b) => a.weights - b.weights);
    commit({ cylinderState: snapshot(), pressureObservations: next, ready: next.length >= 3 && next[0].weights === 0 });
  }

  function captureInstant() {
    if (!busy && !settled) {
      const sample = { ...observation(result), inside: measured(result.pressure) };
      commit({ cylinderState:snapshot(), compressionTrace:[...transients.slice(-5),sample] });
      return;
    }
  }

  return <div className="gas-pilot pressure-pilot">
    <p className="pilot-condition"><Icon name="lock" size={16} /> 실내 20 °C · 추 1개 8 N · 피스톤 4 cm²</p>
    <PilotStage variant="pressure" reading={result} value={value} onWeightDrop={moveWeight}
      onInteractionChange={setBusy}
      onLooseWeightPlace={(id, point) => commit({ looseWeightPositions: { ...latest.current.looseWeightPositions, [id]: point } })} />
    <div className="pilot-instruments" role="group" aria-label="현재 실험값">
      <div><small>피스톤 위 추</small><strong>{weights} <span>개</span></strong></div>
      <div><small>바깥 압력</small><strong>{measured(result.externalPressure)} <span>kPa</span></strong></div>
      <div><small>실린더 안 압력</small><strong>{result.pressure.toFixed(1)} <span>kPa</span></strong></div>
      <div><small>공기 온도</small><strong>{result.temp.toFixed(1)} <span>°C</span></strong></div>
      <div><small>공기가 차지하는 부피</small><strong>{result.volume.toFixed(1)} <span>mL</span></strong></div>
    </div>
    <p className="pilot-drag-hint">추를 피스톤 위에 올리거나 내려놓으세요. 키보드로는 실험대를 선택하고 숫자 1~3을 눌러 해당 추를 옮겨요.</p>
    <div className="lab-actions">
      <button type="button" className="button primary" disabled={!settled || existing} onClick={record}><Icon name="notebook" size={18} /> 압력과 부피 기록</button>
      <button type="button" className="button" disabled={busy || settled} onClick={captureInstant}>변하는 중의 눈금 저장</button>
    </div>
    <p className="pilot-feedback" role="status">{busy ? '추를 놓고 움직임을 관찰해요.'
      : !settled ? '지금은 변화 중인 눈금을 남길 수 있어요. 실온으로 돌아와 눈금이 멈추면 비교용으로 기록해요.'
      : value.ready ? '세 가지 압력 기록을 비교해요. 압력이 커질수록 부피는 어떻게 되었나요?'
        : !baseline ? '추를 모두 내린 상태의 기준값을 기록해요.'
          : existing ? '추 개수를 바꿔 아직 기록하지 않은 상태를 찾아요.'
            : '피스톤이 멈췄어요. 이 압력에서의 부피를 기록할 수 있어요.'}</p>
    {!!transients.length && <details className="air-scale-guide"><summary>변화 중에 남긴 눈금 · 최근 {transients.length}개</summary>
      <p>온도가 달라서 실온 비교에서는 따로 두었어요.</p>
      <ul>{transients.map((s,i) => <li key={i}>추 {s.weights}개 · 안 {s.inside} kPa · {s.temp} °C · {s.volume} mL</li>)}</ul>
    </details>}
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
    prompt: '추를 옮기면서 피스톤과 온도계를 관찰하고, 다시 실내 온도가 되었을 때의 부피를 비교해요.',
    mode: '3D',
    Component: PressurePilot,
  },
};
