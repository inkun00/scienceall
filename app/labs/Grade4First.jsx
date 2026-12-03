import { elapsedSeconds } from './frameTime.js';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { createSedimentFlow, riverProjectedFloor, riverSource, riverView, sedimentStepMs } from '../physics/river-sediment.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { InstrumentDial } from './InstrumentDial.jsx';
import { WaterIceMixLab } from './WaterIceMixLab.jsx';
import { createFreezingSample, emptyBeakerMass, measureFreezingSample, resizeWaterSample, stepFreezingSample } from '../physics/freezing-sample.js';
import { advanceProbe, fixedProbeMedium } from '../physics/immersion-probe.js';
import { freezingScene, microscopeScene, riverScene } from './grade4WetScenes.js';
import { eyepieceScene } from './grade4NatureScenes.js';
import { LabScene3D } from './LabScene3D.jsx';
import { PowerControls } from './PowerControls.jsx';
import { WaterValve } from './WaterValve.jsx';
import { coldControls, warmControls, sampleTaps } from './water-equipment.js';
import './grade4-first.css';
import './observation-pair.css';

const phaseNames = { empty: '빈', water: '액체 물', ice: '얼음', mixed: '물과 얼음' };
const sampleVolume = (mass, phase) => Math.round(mass / (phase === 'ice' ? .917 : 1));
const temperatureStations = [
  { id: 'ice', label: '냉각판', x: 65, y: 113, w: 105, h: 116, hideLabel: true },
  { id: 'scale', label: '저울', x: 200, y: 113, w: 105, h: 116, hideLabel: true },
  { id: 'water', label: '온열판', x: 335, y: 113, w: 105, h: 116, hideLabel: true },
];
const beakerHeight = 85;
const surfaceY = 134;
const restingY = surfaceY - beakerHeight / 2;
const stands = temperatureStations.map(({ id, x, w, label }) => ({
  id: 'stand-' + id, label, x, y: surfaceY + 10, w, h: 20, locked: true,
}));

function FreezingExercise({ value, commit, toolIds = [] }) {
  const previousSample = value.freezingSample || value.phase || value.recorded || value.sampleMass != null;
  const sampleMass = value.sampleMass ?? value.freezingSample?.mass ?? (previousSample ? 100 : 0);
  const [sample, setSample] = useState(() => {
    const initial = createFreezingSample(sampleMass, value.phase, value.freezingSample);
    const reading = value.freezingSample?.probeTemperature;
    return { ...initial, probeTemperature: Number.isFinite(reading) ? reading : fixedProbeMedium(measureFreezingSample(initial)) ?? 20 };
  });
  const model = useRef(sample);
  const dirty = useRef(false);
  const [dock, setDock] = useState(value.beakerDock === undefined ? value.temperatureStation ?? 'scale' : value.beakerDock);
  const contact = useRef(dock);
  const initialPose = useRef(null);
  if (!initialPose.current) {
    const station = temperatureStations.find(({ id }) => id === dock);
    initialPose.current = station ? { x: station.x, y: restingY } : value.beakerPose ?? { x: 200, y: restingY };
  }
  const pose = useRef(initialPose.current);
  const measured = measureFreezingSample(sample);
  const { phase, volume, ice, liquid } = measured;
  const probeInSample = fixedProbeMedium(measured) !== null;
  const title = phaseNames[phase];
  const [plugPose, setPlugPose] = useState({});
  const [valve, setValve] = useState(null);
  const flowing = useRef({ id: null, pending: 0 });
  const appliance = (type) => ({
    connected: value[type + 'PlateConnected'] ?? (value[type + 'PlateOn'] === true),
    on: value[type + 'PlateOn'] === true,
    power: value[type + 'PlatePower'] ?? 100,
    plugPose: plugPose[type], restPose: value[type + 'PlateRestPose'],
  });
  const cold = appliance('cold'), hot = appliance('hot');
  const coldOn = cold.connected && cold.on;
  const hotOn = hot.connected && hot.on;
  const controls = useRef({});
  const trials = value.freezeTrials ?? (value.recorded ?? []).map((state) => ({ mass: 100, phase: state }));
  const currentTrials = trials.filter((trial) => trial.mass === sample.mass);
  const onScale = dock === 'scale';
  const gross = onScale ? emptyBeakerMass + sample.mass : 0;
  const tare = value.beakerTare ?? (previousSample ? emptyBeakerMass : 0);
  const net = gross - tare;
  const alreadyRecorded = currentTrials.some((trial) => trial.phase === phase);
  const canRecord = onScale && tare === emptyBeakerMass && sample.mass > 0 && phase !== 'mixed' && !alreadyRecorded;
  controls.current = { coldOn, hotOn, coldPower: cold.power, hotPower: hot.power, commit, tare };
  const showScale = toolIds.includes('ruler');

  function checkpoint(patch = {}) {
    const state = model.current;
    dirty.current = false;
    controls.current.commit({ freezingSample: state, freezeSpeed: 1, sampleMass: state.mass, beakerTare: controls.current.tare, phase: measureFreezingSample(state).phase,
      beakerDock: contact.current, beakerPose: pose.current, ...patch });
  }
  function setPower(type, patch) {
    const fields = { connected: 'Connected', on: 'On', power: 'Power', restPose: 'RestPose' };
    checkpoint({ [type + 'PlateConnected']: appliance(type).connected,
      ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [type + 'Plate' + fields[k], v])) });
  }
  function useValve(id) {
    flowing.current = { id, pending: 0 };
    setValve(id);
    if (!id && dirty.current) checkpoint();
  }

  useEffect(() => {
    let previous = performance.now();
    let lastSave = previous;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - previous) / 1000;
      previous = now;
      if (document.hidden) return;
      const old = model.current;
      let next = stepFreezingSample(old, { ...controls.current, dock: contact.current }, dt);
      const tap = flowing.current;
      if (tap.id && contact.current === 'scale' && ['empty', 'water'].includes(measureFreezingSample(next).phase)) {
        tap.pending += dt * (tap.id === 'fill' ? 18 : 12);
        const grams = Math.floor(tap.pending);
        tap.pending -= grams;
        const mass = Math.max(0, Math.min(120, next.mass + (tap.id === 'fill' ? grams : -grams)));
        if (mass !== next.mass) next = resizeWaterSample(next, mass);
      }
      next.probeTemperature = advanceProbe(old.probeTemperature, fixedProbeMedium(measureFreezingSample(next)), dt);
      if (next.mass === old.mass && Math.max(Math.abs(next.probeTemperature - old.probeTemperature), Math.abs(next.energy - old.energy), Math.abs(next.glassTemperature - old.glassTemperature), Math.abs(next.coldPlate - old.coldPlate),
        Math.abs(next.hotPlate - old.hotPlate)) < 1e-10) return;
      model.current = next;
      dirty.current = true;
      setSample(next);
      if (now - lastSave >= 1300) { checkpoint(); lastSave = now; }
    }, 80);
    function flush() { if (dirty.current) checkpoint(); }
    function visibility() { previous = performance.now(); if (document.hidden) flush(); }
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibility); flush(); };
  }, []);

  function changeDock(next) {
    if (next === contact.current) return;
    contact.current = next;
    setDock(next);
    checkpoint();
  }

  function locate(_, point, held, touching) {
    pose.current = { x: point.x, y: point.y };
    if (held) return;
    const station = Math.abs(point.y - restingY) <= 1
      && temperatureStations.find((s) => touching('stand-' + s.id));
    changeDock(station?.id ?? null);
  }

  function record() {
    if (!canRecord) return;
    const next = [...trials, { mass: sample.mass, phase, volume: Number(volume.toFixed(1)), temperature: Number(sample.probeTemperature.toFixed(1)), probeInSample }];
    checkpoint({ freezeTrials: next, ready: Boolean(value.ready || currentTrials.some((trial) => trial.phase !== phase)) });
  }

  return <div className="g4-lab">
    <div className="freeze-sample-control">
      <span>저울 <strong>{net} g</strong><small>빈 비커를 저울에 놓고 영점을 맞춘 뒤 물을 받아요. 흡입 펌프로 물을 덜어 낼 수 있어요. 얼거나 녹는 데 걸리는 시간은 물의 양과 판의 온도에 따라 달라져요.</small></span>
    </div>
    <div className="grade4-apparatus freeze-apparatus"
      data-converting={dock === 'ice' && coldOn || dock === 'water' && hotOn ? dock : undefined}>
      <PhysicsBench label="냉각판, 디지털저울, 온열판이 있는 작업대" gravity={1} scene3d={freezingScene}
        sceneState={{ volume, iceVolume: ice / .917, cold, hot, onScale, showScale, valve, probeTemperature: sample.probeTemperature, net }}
        hint="비커를 판에 놓고 그 판의 플러그를 콘센트에 꽂아요. 본체의 스위치를 누르고 손잡이를 돌려 출력을 맞춰요."
        items={[...stands, { id: 'beaker', label: title + ' 비커 · ' + volume.toFixed(1) + ' mL',
          ...initialPose.current, w: 62, h: beakerHeight }]} zones={temperatureStations}
        onBodyPosition={locate} onGrab={() => changeDock(null)}
        onDrop={(_, zone, point) => { pose.current = { x: point.x, y: point.y }; checkpoint(); }}>
        {Object.entries(sampleTaps).map(([id, tap]) => <WaterValve key={id} tap={tap}
          disabled={!onScale || !['empty', 'water'].includes(phase) || (id === 'fill' ? sample.mass >= 120 : sample.mass <= 0)}
          onOpen={() => useValve(id)} onClose={() => useValve(null)} />)}
        <button type="button" className="water-valve-hit" style={{left: '59.5%', top: '73%'}}
          aria-label="저울 영점 단추" title="현재 표시값을 영점으로 맞춰요" onClick={() => checkpoint({ beakerTare: gross })} />
        <PowerControls layout={coldControls} state={cold} onChange={(patch) => setPower('cold', patch)}
          onPreview={(p) => setPlugPose(v => ({ ...v, cold: p }))} />
        <PowerControls layout={warmControls} state={hot} onChange={(patch) => setPower('hot', patch)}
          onPreview={(p) => setPlugPose(v => ({ ...v, hot: p }))} />
      </PhysicsBench>
    </div>
    <div className="freeze-power-controls" role="group" aria-label="열판 전원과 온도">
      <span>냉각판 <strong>{sample.coldPlate.toFixed(1)} °C</strong> · 출력 {coldOn ? cold.power : 0}%</span>
      <span>온열판 <strong>{sample.hotPlate.toFixed(1)} °C</strong> · 출력 {hotOn ? hot.power : 0}%</span>
    </div>
    <dl className="g4-readout"><div><dt>비커 온도계 · {probeInSample ? title : '공기'}</dt><dd>{sample.probeTemperature.toFixed(1)} °C</dd></div>
      <div><dt>{title} 부피</dt><dd>{volume.toFixed(1)} mL</dd></div>
      <div><dt>얼음 / 액체 물</dt><dd>{ice.toFixed(1)} / {liquid.toFixed(1)} g</dd></div>
      <div><dt>저울</dt><dd>{net} g</dd></div></dl>
    <div className="lab-actions g4-record"><button type="button" className="button primary" disabled={!canRecord} onClick={record}>
      <Icon name="notebook" size={17} /> 현재 관찰 기록</button></div>
    <p className="g4-observation" role="status">{currentTrials.length >= 2 ? '같은 양을 얼리기 전후로 기록했어요. 무게와 부피 중 어떤 값이 달라졌나요?'
      : phase === 'empty' ? (tare === emptyBeakerMass ? '영점을 맞췄어요. 급수 밸브를 눌러 물을 받아 보세요.' : '빈 비커의 질량은 48 g이에요. 저울에서 영점 단추를 눌러요.')
      : phase === 'mixed' ? '물과 얼음이 함께 있을 때는 온도가 0 °C에 머물고 얼음의 양이 달라져요.'
      : onScale && tare !== emptyBeakerMass ? '물의 질량을 기록하려면 먼저 빈 비커를 저울에 올려 영점을 맞춰요.'
      : !onScale ? '비커를 저울 위에 놓으면 질량과 부피를 기록할 수 있어요.' : '물과 얼음의 질량을 같은 저울에서 비교해요.'}</p>
    {trials.length > 0 && <ul className="g4-trial-list" aria-label="물의 상태 관찰 기록">
      {trials.map((trial) => <li key={trial.mass + '-' + trial.phase}><strong>{phaseNames[trial.phase]}</strong><span>{trial.volume ?? sampleVolume(trial.mass, trial.phase)} mL</span><span>{trial.mass} g</span></li>)}
    </ul>}
  </div>;
}

function FreezingLab({ value = {}, change, toolIds = [] }) {
  const mixing = value.waterExperiment === 'mixing';
  const current = useRef(value);
  const writer = useRef(change);
  current.current = value;
  writer.current = change;
  function commit(patch) {
    const next = { ...current.current, ...patch };
    current.current = next;
    writer.current(next);
  }
  return <>
    <div className="segments-row mix-mode-picker" role="group" aria-label="물의 상태 변화 실험">
      <button type="button" aria-pressed={!mixing} onClick={() => commit({ waterExperiment: 'freezing' })}>얼리고 녹이기</button>
      <button type="button" aria-pressed={mixing} onClick={() => commit({ waterExperiment: 'mixing' })}>물과 얼음 섞기</button>
    </div>
    {mixing ? <WaterIceMixLab value={value.waterMixture} change={(waterMixture) => commit({ waterMixture })} />
      : <FreezingExercise {...{ value, commit, toolIds }} />}
  </>;
}

const riverSteps = [
  '물통을 비탈 위에 놓으면 물이 흘러요. 비탈의 앞쪽과 뒤쪽에 부어 흙이 어디로 가는지 비교해요.',
  '비탈을 타고 내려온 물이 언덕에서 흙 알갱이를 떼어 냈어요.',
  '떨어져 나온 흙 알갱이가 물과 함께 아래로 이동해요.',
  '넓은 물받이에서 흐름이 느려지자 흙 알갱이가 바닥에 쌓였어요.',
];
const riverZones = [
  { id: 'headwater', label: '비탈 위', x: 56, y: 57, w: 82, h: 72 },
  { id: 'basin', label: '물받이', x: 329, y: 147, w: 111, h: 80 },
];
const settledSediment = Array.from({ length: 6 }, (_, index) => ({ x: 278 + index * 8, y: 165, radius: 3.4 + index % 2 * .6 }));

function RiverLab({ value = {}, change, toolIds = [] }) {
  const [snapshot, setSnapshot] = useState(null);
  const [source, setSource] = useState(null);
  const [notice, setNotice] = useState('');
  const [benchReset, resetBench] = useState(0);
  const latest = useRef(value);
  const job = useRef(null);
  const step = snapshot?.phase ?? value.step ?? 0;
  const particles = snapshot?.coordinates ?? value.sediment ?? (step === 3 ? settledSediment : []);
  const pouring = Boolean(source && snapshot && !snapshot.finished);
  const deposit = step === 3 && particles.every(({ z }) => Number.isFinite(z));
  const nearBank = deposit ? particles.filter(({ z }) => z >= 0).length : 0;

  useLayoutEffect(() => { latest.current = value; }, [value]);
  useEffect(() => () => {
    const active = job.current;
    job.current = null;
    if (active?.frame) cancelAnimationFrame(active.frame);
    active?.simulation?.free();
  }, []);

  async function release(id, zone, where) {
    if (id !== 'water-tank' || job.current || step === 3) return;
    if (zone !== 'headwater' && zone !== 'basin') return;
    const basinOnly = zone === 'basin';
    const inlet = riverSource(where.x, (where.y - riverProjectedFloor(where.x)) / Math.sin(riverView.tilt), basinOnly);
    const active = { frame: 0, simulation: null };
    job.current = active;
    setSource(inlet);
    setSnapshot({ phase: basinOnly ? 0 : 1, coordinates: [], elapsed: 0, finished: false });
    setNotice(basinOnly ? '물받이에 바로 부으면 물이 흙 언덕을 지나지 않아요.' : '');
    try {
      const simulation = await createSedimentFlow(inlet.x, inlet.z, basinOnly);
      if (job.current !== active) { simulation.free(); return; }
      active.simulation = simulation;
      setSnapshot({ phase: basinOnly ? 0 : 1, coordinates: simulation.positions(), elapsed: 0, finished: false });
      let previous = 0;
      let lag = 0;
      function draw(now) {
        lag += previous ? 1000 * elapsedSeconds(now, previous) : sedimentStepMs;
        previous = now;
        let next;
        while (lag >= sedimentStepMs && !next?.finished) {
          next = simulation.step();
          lag -= sedimentStepMs;
        }
        if (next) setSnapshot(next);
        if (!next?.finished) { active.frame = requestAnimationFrame(draw); return; }
        job.current = null;
        simulation.free();
        if (next.phase === 3) change({ ...latest.current, step: 3, sediment: next.coordinates, ready: true });
        else if (!basinOnly) setNotice('흙 알갱이가 아직 모이지 않았어요. 다시 물을 부어 관찰해요.');
      }
      active.frame = requestAnimationFrame(draw);
    } catch {
      job.current = null;
      setSnapshot(null);
      setSource(null);
      setNotice('물길을 열지 못했어요. 물통을 비탈 위에 다시 놓아 보세요.');
    }
  }

  return <div className="g4-lab">
    <div className="grade4-apparatus river-apparatus">
      <PhysicsBench label="흙 언덕과 넓은 물받이 모형" scene3d={riverScene}
        sceneState={{ step, source, elapsed: snapshot?.elapsed ?? (step === 3 ? 7 : 0), particles, magnify: toolIds.includes('magnifier') }}
        items={[{ id: 'water-tank', label: '물통', x: 178, y: 36, w: 64, h: 55, locked: pouring || step === 3 }]}
        zones={riverZones} resetKey={`${benchReset}/${step === 3}`} onDrop={release}
        onGrab={() => {
          if (job.current) return;
          setSource(null);
          setSnapshot(null);
          setNotice('');
        }} />
    </div>
    {step === 3 && <div className="lab-actions g4-record"><button type="button" className="button light" onClick={() => {
      setSnapshot(null);
      setSource(null);
      setNotice('');
      resetBench((count) => count + 1);
      change({ ...value, step: 0, sediment: null, ready: false });
    }}><Icon name="reset" size={17} /> 다시 관찰</button></div>}
    <p className="g4-observation" role="status">{notice || riverSteps[step]}
      {deposit && ` 앞쪽 ${nearBank}개 · 뒤쪽 ${particles.length - nearBank}개`}</p>
  </div>;
}

const specimenNames = { algae: '표본 A', swimmers: '표본 B' };
const specimenDescriptions = {
  algae: '초록빛 줄이 길게 이어져 보여요.',
  swimmers: '타원형 몸이 각각 움직이는 모습이 보여요.',
};

function MicroscopeLab({ value = {}, change, toolIds = [] }) {
  const specimen = value.specimen ?? 'algae';
  const placed = value.slideDock ?? (value.enlarged ? specimen : null);
  const focus = value.slideFocus ?? (value.enlarged ? 2 : 0);
  const focusError = Math.abs(2 - focus);
  const enlarged = Boolean(placed) && focusError <= .15;
  const recorded = value.recorded ?? [];
  const hasScope = toolIds.includes('magnifier');
  const [slideMove, setSlideMove] = useState(0);

  function record() {
    const next = [...new Set([...recorded, specimen])];
    change({ ...value, specimen, enlarged, recorded: next, ready: next.length === 2 });
  }

  return <div className="g4-lab observation-pair observation-pair--microscope">
    <div className="grade4-apparatus microscope-apparatus">
      <PhysicsBench label="표본을 옮기는 현미경 받침대" scene3d={microscopeScene} sceneState={{ focus }} hint="표본을 렌즈 아래에 넣고, 현미경 옆 돌림 손잡이를 잡아 돌려요. 키보드로는 손잡이를 선택한 뒤 방향키를 눌러요."
        zones={[{ id: 'lens', label: '재물대', x: 200, y: 115, w: 108, h: 40 }]}
        items={Object.entries(specimenNames).map(([id, label], index) => ({
          id, label, x: id === placed ? 200 : 63 + 274 * index, y: id === placed ? 115 : 150, w: 79, h: 34,
        }))}
        resetKey={slideMove}
        onDrop={(id, zone) => {
          setSlideMove((n) => n + 1);
          if (zone === 'lens' && !placed) change({ ...value, specimen: id, slideDock: id, slideFocus: focus, enlarged: focusError <= .15 });
          else if (zone !== 'lens' && id === placed) change({ ...value, slideDock: null, slideFocus: focus, enlarged: false });
        }} />
      <div className="grade4-focus-control">
        <span>초점 조절 나사</span><InstrumentDial label="현미경 초점 조절 나사" value={focus} valueText={enlarged ? '또렷함' : '초점 조절 중'}
          min={0} max={3} step={.1} onChange={(next) => change({ ...value, slideFocus: next, enlarged: Boolean(placed) && Math.abs(2 - next) <= .15 })} />
      </div>
    </div>
    <div className="grade4-scope-observation" data-observation-view>
      <div className="grade4-eyepiece" style={{ '--focus-blur': (placed ? Math.min(4,focusError*2) : 0) + 'px' }}>
        <LabScene3D factory={eyepieceScene} state={{ placed, enlarged, hasScope }}
          label={placed ? specimenNames[specimen] + (enlarged ? ' 초점을 맞춘 확대 상' : ' 확대 상') : '빈 현미경 시야'} />
      </div>
      <span>{placed ? specimenNames[specimen] : '빈 받침대'}</span>
    </div>
    <div className="lab-actions g4-record">
      <button type="button" className="button primary" disabled={!enlarged || recorded.includes(specimen)} onClick={record}><Icon name="notebook" size={17} /> 관찰한 표본 기록</button>
    </div>
    <p className="g4-observation" role="status">{enlarged ? `${specimenDescriptions[specimen]} 다른 표본을 보려면 재물대를 비워요.` : placed ? '상이 흐려요. 현미경 옆 손잡이를 돌려 또렷하게 맞춰요.' : '표본을 먼저 렌즈 아래 받침대로 옮겨요.'}</p>
    {recorded.length > 0 && <ul className="g4-trial-list g4-slide-record" aria-label="현미경 관찰 기록">
      {recorded.map((entry) => <li key={entry}><strong>{specimenNames[entry]}</strong><span>{specimenDescriptions[entry]}</span></li>)}
    </ul>}
  </div>;
}

export const firstGrade4Labs = {
  'g4-1-water-states/freezing-measurement': {
    title: '물 얼리기 실험',
    prompt: '비커를 얼리거나 녹인 다음 저울에 올려 부피와 무게를 비교해요.',
    Component: FreezingLab,
  },
  'g4-1-land-change/river-trail': {
    title: '흐르는 물과 흙 언덕',
    prompt: '물통을 들어 다른 곳에 물을 붓고, 흙이 떨어져 이동해 쌓이는 모습을 관찰해요.',
    Component: RiverLab,
  },
  'g4-1-small-living-things/pond-slide': {
    title: '연못 현미경',
    prompt: '두 표본을 하나씩 렌즈 아래로 옮겨 초점을 맞추고 기록해요.',
    Component: MicroscopeLab,
  },
};
