import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gasReading, hasGasComparison, startingGas } from './gas.js';
import { Icon } from './icons.jsx';
import { Workbench } from './labs/Workbench.jsx';
import { GasWeightTable, clearChangedWeight, mountedGasWeights, moveGasWeight } from './labs/GasWeightTable.jsx';
import { GasParticleViewer } from './labs/GasParticleViewer.jsx';

const GasScene = lazy(() => import('./GasScene.jsx'));

function Cylinder({ volume, weights, ruler }) {
  return <div className="cylinder-figure" aria-hidden="true">
    <div className="cylinder-base" />
    <div className="cylinder-tube" style={{ '--fill': `${volume}%` }}>
      <div className="cylinder-gas" />
      <div className="cylinder-piston">
        <div className="cylinder-loads">{Array.from({ length: weights }, (_, i) => <i key={i} />)}</div>
      </div>
    </div>
    <div className={`cylinder-ticks ${ruler ? 'with-ruler' : ''}`}><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div>
  </div>;
}

export function GasLab({ value, change, mode, toolIds = [], free = false, practice = false }) {
  const state = { ...startingGas, ...value };
  const latest = useRef(state);
  latest.current = state;
  const { temp, weights, trials, view, weightIds, weightPositions } = state;
  const reading = gasReading(state);
  const [sceneError, setSceneError] = useState(false);
  const [stableAt, setStableAt] = useState(null);
  const [note, setNote] = useState('');
  const [angle, setAngle] = useState(0);
  const [sceneRevision, setSceneRevision] = useState(0);
  const allowTemp = free || mode === 'temperature';
  const allowWeight = free || mode === 'pressure';
  const condition = `${temp}/${weights}`;
  const settling = view === '3d' && !sceneError && stableAt !== condition;
  const canRecord = !trials.some((trial) => trial.temp === temp && trial.weights === weights);
  const ready = !free && hasGasComparison(trials, mode);
  useEffect(() => { if (sceneError) change({ ...state, view: '2d' }); }, [sceneError]);

  function apply(patch) {
    const previous = latest.current;
    const next = { ...previous, ...patch };
    latest.current = next;
    if (next.view === '3d' && (previous.view !== next.view || previous.temp !== next.temp || previous.weights !== next.weights)) setStableAt(null);
    change(next);
  }

  function moveWeight(delta, id, position) {
    const previous = latest.current;
    const next = moveGasWeight(previous.weights, previous.weightIds, delta, id);
    if (next.length === previous.weights) return;
    const positions = position ? { ...previous.weightPositions, [id]: position } : previous.weightPositions;
    const looseWeightPositions = clearChangedWeight(previous.weights, previous.weightIds, next, previous.looseWeightPositions);
    apply({ weights: next.length, weightIds: next, weightPositions: positions, looseWeightPositions });
  }

  function setWeightPosition(id, position) {
    apply({ weightPositions: { ...latest.current.weightPositions, [id]: position } });
  }

  const showTable = allowWeight && (view === '2d' || sceneError);

  function recordTrial() {
    if (!canRecord) {
      apply({ checks: (state.checks ?? 0) + 1 });
      setNote('이미 기록한 조건이에요. 값 하나를 바꿔 다시 비교해 봐요.');
      return;
    }
    const next = [...trials, reading].slice(-8);
    apply({ trials: next, ready: !free && hasGasComparison(next, mode) });
    if (next.length === 1) setNote('첫 관찰을 기록했어요. 조건 하나를 바꿔 다시 기록해요.');
    else if (!free && hasGasComparison(next, mode)) setNote('두 관찰을 비교할 수 있어요. 부피가 어떻게 달라졌나요?');
    else setNote('관찰값을 기록했어요. 무엇을 바꾸었는지 비교해 봐요.');
  }

  function reset() {
    apply({ ...startingGas, view, weightIds: [], weightPositions: {}, looseWeightPositions: {}, ready: false, checks: 0 });
    setStableAt(null);
    setSceneRevision((n) => n + 1);
    setNote('처음 조건으로 돌아왔어요.');
  }

  return <Workbench className="gas-workbench" label="공기 실린더 실험대" headingClassName="workbench-heading" heading={<>
      <div><span className="workbench-label"><Icon name="lab" size={16} /> 관찰대</span><h3>공기 실린더</h3></div>
      <div className="segmented" aria-label="실험 화면">
        {['2d', '3d'].map((item) => <button key={item} type="button" aria-pressed={view === item} disabled={item === '3d' && sceneError} onClick={() => apply({ view: item })}>{item.toUpperCase()}</button>)}
      </div>
    </>}>
    <p className="condition"><Icon name="lock" size={15} /> {free ? '공기는 새지 않아요. 두 조건을 자유롭게 바꿔요.' : mode === 'temperature' ? '밀폐된 공기 · 바깥 압력 고정' : '밀폐된 공기 · 온도 고정'}</p>
    <div className={`lab-vessel${showTable ? ' lab-vessel-table' : ''}`}>
      {view === '3d' && !sceneError ? <Suspense fallback={<Cylinder {...reading} ruler={toolIds.includes('ruler')} />}><GasScene key={sceneRevision} volume={reading.volume} temp={temp} weights={weights} angle={angle}
        variant={allowWeight ? 'pressure' : 'classic'} loadedWeightIds={mountedGasWeights(weights, weightIds)} onWeightDrop={moveWeight} onError={setSceneError}
        looseWeightPositions={state.looseWeightPositions} onLooseWeightPlace={(id, point) => apply({ looseWeightPositions: { ...latest.current.looseWeightPositions, [id]: point } })}
        onStable={(yes, applied) => setStableAt(yes ? applied ? `${applied.temp}/${applied.weights}` : condition : null)} /></Suspense> : <Cylinder {...reading} weights={showTable ? 0 : weights} ruler={toolIds.includes('ruler')} />}
      {showTable && <GasWeightTable reading={reading} weightIds={weightIds} positions={weightPositions}
        onWeightDrop={moveWeight} onWeightPlace={setWeightPosition} />}
      <div className="volume-chip" aria-live="polite"><span>부피</span>{settling ? <strong>변화 중</strong> : <strong>{reading.volume}<small> mL</small></strong>}</div>
      {view === '3d' && !sceneError && <div className="orbit-buttons"><button type="button" className="icon-button" aria-label="왼쪽으로 돌리기" onClick={() => setAngle((n) => n - 0.4)}><Icon name="left" size={18} /></button><button type="button" className="icon-button" aria-label="오른쪽으로 돌리기" onClick={() => setAngle((n) => n + 0.4)}><Icon name="right" size={18} /></button></div>}
    </div>
    {allowWeight && <p className="quiet-text">추를 잡아 피스톤에 올려 보세요. 실험대의 빈자리에 내려놓았다가 다시 집을 수 있어요.</p>}
    {sceneError && <p className="quiet-text">이 브라우저에서 2D 관찰대로 이어가요.</p>}
    <div className="lab-controls">
      <div className="control-row">
        <div><Icon name="thermometer" size={18} /><span>온도</span><strong>{temp} °C</strong></div>
        {allowTemp && <div className="stepper"><button type="button" aria-label="온도 낮추기" disabled={temp <= 0} onClick={() => apply({ temp: Math.max(0, temp - 10) })}><Icon name="minus" size={18} /></button><button type="button" aria-label="온도 높이기" disabled={temp >= 60} onClick={() => apply({ temp: Math.min(60, temp + 10) })}><Icon name="plus" size={18} /></button></div>}
      </div>
      <div className="control-row">
        <div><Icon name="scale" size={18} /><span>추</span><strong>{weights}개</strong></div>
        {allowWeight && <div className="stepper"><button type="button" aria-label="추 빼기" disabled={weights === 0} onClick={() => moveWeight(-1)}><Icon name="minus" size={18} /></button><button type="button" aria-label="추 올리기" disabled={weights === 3} onClick={() => moveWeight(1)}><Icon name="plus" size={18} /></button></div>}
      </div>
    </div>
    {allowTemp && <label className="lab-slider"><span>공기 온도 조절 · {temp} °C</span><input aria-label="공기 온도 조절" type="range" min="0" max="60" value={temp} onChange={(e) => apply({ temp: Number(e.target.value) })} /></label>}
    <GasParticleViewer temperatureC={temp} volume={reading.volume} mode={free ? 'free' : mode} />
    {toolIds.includes('pressure') && <p className="instrument-reading"><Icon name="gauge" size={17} /> 압력계 {reading.pressure} kPa</p>}
    {toolIds.includes('thermometer') && <p className="instrument-reading"><Icon name="thermometer" size={17} /> 온도계 {reading.temp} °C</p>}
    <div className="lab-actions"><button type="button" className="button primary small" disabled={settling} onClick={recordTrial}><Icon name="notebook" size={17} /> 관찰값 기록</button><button type="button" className="button ghost small" onClick={reset}><Icon name="reset" size={17} /> 초기화</button></div>
    {note && <p className="feedback inline" role="status">{note}</p>}
    {trials.length > 0 && <table className="trial-table"><caption className="visually-hidden">기록한 실험값</caption><thead><tr><th>관찰</th><th>온도</th><th>추</th><th>부피</th></tr></thead><tbody>{trials.map((trial, i) => <tr key={`${trial.temp}/${trial.weights}`}><td>{i + 1}</td><td>{trial.temp} °C</td><td>{trial.weights}개</td><td>{trial.volume} mL</td></tr>)}</tbody></table>}
    {!free && !ready && !note && <p className="quiet-text">{practice ? '두 관찰에서 무엇이 달라졌는지 확인해요.' : '값을 바꾸기 전과 바꾼 뒤를 각각 기록해요.'}</p>}
  </Workbench>;
}
