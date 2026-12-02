import React, { lazy, Suspense, useRef, useState } from 'react';
import { hasGasComparison, startingGas } from './gas.js';
import { cylinderApparatus } from './physics/gas-cylinder.js';
import { Icon } from './icons.jsx';
import { Workbench } from './labs/Workbench.jsx';
import { clearChangedWeight, mountedGasWeights, moveGasWeight } from './physics/cylinder-weights.js';
import { SceneRetry } from './labs/SceneRetry.jsx';
import { GasParticleViewer } from './labs/GasParticleViewer.jsx';
import { useCylinderMotion } from './labs/useCylinderMotion.js';
import { GasThermalHistory } from './labs/GasThermalHistory.jsx';
import './labs/gas-heater.css';

const GasScene = lazy(() => import('./GasScene.jsx'));
const measured = (n) => Number(n.toFixed(1));

export function GasLab({ value, change, mode, toolIds = [], free = false, practice = false }) {
  // Earlier saved experiments had a permanently attached cylinder and power lead.
  const oldSetup = value && !('cylinderSeat' in value) && (value.cylinderState || value.heaterOn || value.trials?.length);
  const state = { ...startingGas, ...(oldSetup ? {plugged: true, cylinderSeat: 'plate', heaterPower:60} : {}), ...value, view: '3d' };
  const latest = useRef(state);
  latest.current = state;
  const { weights, trials, weightIds, heaterOn, heaterPower } = state;
  const [sceneError, setSceneError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [angle, setAngle] = useState(0);
  const [sceneRevision, setSceneRevision] = useState(0);
  const [lifted, setLifted] = useState(false);
  const allowTemp = free || mode === 'temperature';
  const allowWeight = free || mode === 'pressure';

  function commit(patch) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    change(next);
  }

  const motion = useCylinderMotion({
    initialTemp: state.temp, snapshot: state.cylinderState, weights,
    heaterOn: allowTemp && state.plugged && heaterOn, power: heaterPower, onPlate: allowTemp && state.cylinderSeat === 'plate' && !lifted,
    onSave: (cylinderState) => commit({ cylinderState, temp: cylinderState.temp }),
  });
  const { reading } = motion;
  const stable = reading.stable && (!allowTemp || reading.plateSteady) && !busy;
  const trial = { temp: measured(reading.temp), volume: measured(reading.volume), pressure: measured(reading.pressure),
    weights, stable, plateTemp: measured(reading.plateTemp), heaterWatts: measured(reading.heaterWatts),
    cylinderSeat: lifted ? 'held' : state.cylinderSeat, plugged: state.plugged, heaterPower, heaterOn };
  const ready = !free && hasGasComparison(trials, mode);

  function apply(patch) {
    const cylinderState = motion.snapshot();
    commit({ cylinderState, temp: cylinderState.temp, ...patch });
  }

  function moveWeight(delta, id, position, impactSpeed) {
    const previous = latest.current;
    const next = moveGasWeight(previous.weights, previous.weightIds, delta, id);
    if (next.length === previous.weights) return;
    if (delta > 0) motion.impact(previous.weights, impactSpeed);
    const positions = position ? { ...previous.weightPositions, [id]: position } : previous.weightPositions;
    const looseWeightPositions = clearChangedWeight(previous.weights, previous.weightIds, next, previous.looseWeightPositions);
    apply({ weights: next.length, weightIds: next, weightPositions: positions, looseWeightPositions });
  }

  function recordTrial() {
    if (trials.some((item) => item.temp === trial.temp && item.volume === trial.volume && item.weights === weights
      && (!allowTemp || (item.cylinderSeat ?? 'plate') === trial.cylinderSeat && (item.plugged ?? true) === trial.plugged
        && (item.heaterPower ?? heaterPower) === heaterPower && (item.heaterOn ?? heaterOn) === heaterOn)
      && (item.heaterWatts ?? 0) === trial.heaterWatts && (item.plateTemp ?? item.temp) === trial.plateTemp)) {
      setNote('이미 기록한 값이에요. 온도나 부피가 달라지면 다시 기록해 보세요.');
      return;
    }
    const next = [...trials, trial].slice(-8);
    apply({ trials: next, ready: !free && hasGasComparison(next, mode) });
    setNote(stable ? '안정된 상태의 측정값을 기록했어요.' : '변화 중인 순간의 측정값을 기록했어요.');
  }

  function reset() {
    const cylinderState = motion.reset();
    commit({ ...startingGas, cylinderState, weightIds: [], weightPositions: {}, looseWeightPositions: {}, ready: false, checks: 0 });
    setBusy(false);
    setLifted(false);
    setSceneRevision((n) => n + 1);
    setNote('실린더와 가열판을 실온으로 초기화했어요.');
  }

  return <Workbench className="gas-workbench" label="공기 실린더 실험대" headingClassName="workbench-heading" heading={<>
      <div><span className="workbench-label"><Icon name="lab" size={16} /> 관찰대</span><h3>공기 실린더</h3></div>
    </>}>
    <p className="condition"><Icon name="lock" size={15} /> {free ? '밀폐된 공기 · 주변 온도 20 °C' : mode === 'temperature' ? '밀폐된 공기 · 바깥 압력 100 kPa' : '밀폐된 공기 · 주변 온도 20 °C'}</p>
    <div className={'lab-vessel' + (allowTemp ? ' cylinder-workstation' : '')}>
      {!sceneError ? <Suspense fallback={<span>3D 실험대를 여는 중…</span>}><GasScene key={sceneRevision} volume={reading.volume} liveVolume={reading.volume}
        temp={reading.temp} weights={weights} angle={angle} heaterOn={allowTemp && heaterOn} plateTemperature={allowTemp ? reading.plateTemp : undefined}
        heaterApparatus={allowTemp ? { cylinderSeat:state.cylinderSeat, plugged:state.plugged, plugPosition:state.plugPosition, heaterOn, power:heaterPower,
          plateTemp:reading.plateTemp, change:apply, hold:setLifted } : undefined}
        onManipulationHint={setNote}
        variant={allowWeight ? 'pressure' : 'classic'} loadedWeightIds={mountedGasWeights(weights, weightIds)} onWeightDrop={moveWeight}
        onError={(failed) => { setSceneError(failed); if (failed) setBusy(false); }} onInteractionChange={setBusy}
        looseWeightPositions={state.looseWeightPositions} onLooseWeightPlace={(id, point) => apply({ looseWeightPositions: { ...latest.current.looseWeightPositions, [id]: point } })} /></Suspense>
        : <SceneRetry onRetry={() => setSceneError(false)} />}
      <div className="volume-chip"><span>부피</span><strong>{reading.volume.toFixed(1)}<small> mL</small></strong></div>
      {!sceneError && <div className="orbit-buttons"><button type="button" className="icon-button" aria-label="왼쪽으로 돌리기" onClick={() => setAngle((n) => n - 0.4)}><Icon name="left" size={18} /></button><button type="button" className="icon-button" aria-label="오른쪽으로 돌리기" onClick={() => setAngle((n) => n + 0.4)}><Icon name="right" size={18} /></button></div>}
    </div>
    {allowTemp && <>
      <p className="apparatus-procedure">주황색 플러그를 콘센트에 꽂으세요. 실린더를 가열판에 올리고, 가열기 앞의 빨간 스위치를 누른 뒤 둥근 손잡이를 돌려 보세요.</p>
      <div className="thermal-plate" role="group" aria-label="가열기 계기판">
        <div className="plate-meter"><span>전원선 · 스위치</span><strong>{state.plugged ? '연결' : '분리'} · {heaterOn ? '켜짐' : '꺼짐'}</strong></div>
        <div className="plate-meter"><span>실린더 위치</span><strong>{lifted ? '이동 중' : state.cylinderSeat === 'plate' ? '가열판 위' : '받침대 위'}</strong></div>
        <div className="plate-meter"><span>출력 · 공급 전력</span><strong>{heaterPower}% · {measured(reading.heaterWatts)} W</strong></div>
        <div className="plate-meter"><span>가열판 온도</span><strong>{reading.plateTemp.toFixed(1)} °C</strong></div>
      </div>
      <details className="gas-apparatus-info"><summary>키보드로 기구 조작하기</summary><p>Tab으로 기구를 고르세요. Enter로 플러그를 꽂거나 빼고, 스위치를 누르거나 실린더를 옮길 수 있어요. 출력 손잡이는 방향키로 돌려요.</p></details>
    </>}
    {allowWeight && <p className="quiet-text">추를 잡아 피스톤 위에서 놓으세요. 키보드로는 실험대를 선택하고 숫자 1~3을 눌러 해당 추를 옮겨요.</p>}
    <div className="lab-controls" role="group" aria-label="현재 실험값">
      <div className="control-row"><div><Icon name="thermometer" size={18} /><span>공기 온도</span><strong>{reading.temp.toFixed(1)} °C</strong></div></div>
      <div className="control-row"><div><Icon name="scale" size={18} /><span>피스톤 위 추</span><strong>{weights}개</strong></div></div>
      <div className="control-row"><div><Icon name="gauge" size={18} /><span>공기 압력</span><strong>{reading.pressure.toFixed(1)} kPa</strong></div></div>
      <div className="control-row"><div><Icon name="gauge" size={18} /><span>바깥 압력</span><strong>{reading.externalPressure.toFixed(1)} kPa</strong></div></div>
    </div>
    {allowTemp && <GasThermalHistory key={sceneRevision} reading={reading} />}
    <details className="gas-apparatus-info"><summary>실험 장치의 조건</summary>
      <p>피스톤 단면적은 {cylinderApparatus.pistonAreaCm2} cm²이고 실린더는 밀폐되어 있어요.
        {allowWeight && ' 추 한 개의 질량은 약 ' + Math.round(cylinderApparatus.weightGrams) + ' g이에요.'}
        {allowTemp && ' 가열판은 알루미늄 ' + cylinderApparatus.plateGrams + ' g, 최대 ' + cylinderApparatus.maximumWatts + ' W로 설정했어요. 가열판의 열이 실린더의 금속 바닥(' + cylinderApparatus.baseGrams + ' g)과 유리벽(' + cylinderApparatus.glassGrams + ' g)을 거쳐 공기로 전달돼요.'}
        {' '}실제 교구의 마찰이나 재질에 따라 움직이거나 데워지는 시간은 달라질 수 있어요.</p>
    </details>
    <GasParticleViewer temperatureC={trial.temp} volume={trial.volume} mode={free ? 'free' : mode} />
    {toolIds.includes('pressure') && <p className="instrument-reading"><Icon name="gauge" size={17} /> 실린더 압력계 {trial.pressure} kPa</p>}
    {toolIds.includes('thermometer') && <p className="instrument-reading"><Icon name="thermometer" size={17} /> 공기 온도계 {trial.temp} °C</p>}
    <div className="lab-actions"><button type="button" className="button primary small" disabled={!free && !stable} onClick={recordTrial}><Icon name="notebook" size={17} /> 관찰값 기록</button><button type="button" className="button ghost small" onClick={reset}><Icon name="reset" size={17} /> 초기화</button></div>
    {note && <p className="feedback inline" role="status">{note}</p>}
    {trials.length > 0 && <div className="gas-records"><table className="trial-table">
      <caption className="visually-hidden">기록한 실험값</caption>
      <thead><tr><th>관찰</th><th>공기 온도</th><th>추</th><th>부피</th><th>공기 압력</th>{allowTemp && <th>가열 조건</th>}</tr></thead>
      <tbody>{trials.map((entry, i) => <tr key={i}>
        <td>{i + 1}</td><td>{entry.temp} °C</td><td>{entry.weights}개</td><td>{entry.volume} mL</td><td>{entry.pressure} kPa</td>
        {allowTemp && <td>{entry.cylinderSeat === 'held' ? '이동 중' : entry.cylinderSeat === 'stand' ? '받침대 위' : '가열판 위'}
          {Number.isFinite(entry.heaterWatts) && ' · '+entry.heaterWatts+' W'}</td>}
      </tr>)}</tbody></table></div>}
    {!free && !ready && !note && <p className="quiet-text">{practice ? '두 관찰에서 무엇이 달라졌는지 확인해요.' : '공기와 피스톤이 안정되면 값을 기록해 비교해요.'}</p>}
  </Workbench>;
}
