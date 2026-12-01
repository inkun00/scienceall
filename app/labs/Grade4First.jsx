import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { createSedimentFlow, sedimentStepMs } from '../physics/river-sediment.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { InstrumentDial } from './InstrumentDial.jsx';
import { WaterIceMixLab } from './WaterIceMixLab.jsx';
import './grade4-first.css';

const sampleMass = 100;
const phases = {
  water: { title: '액체 물', volume: Math.round(sampleMass / 1) },
  ice: { title: '얼음', volume: Math.round(sampleMass / .917) },
};

const temperatureStations = [
  { id: 'ice', label: '냉각판', x: 65, y: 113, w: 105, h: 116 },
  { id: 'scale', label: '저울', x: 200, y: 113, w: 105, h: 116 },
  { id: 'water', label: '온열판', x: 335, y: 113, w: 105, h: 116 },
];

function FreezingExercise({ value = {}, change, toolIds = [] }) {
  const phase = value.phase ?? 'water';
  const recorded = value.recorded ?? [];
  const { title, volume } = phases[phase];
  const showScale = toolIds.includes('ruler');
  const dock = value.beakerDock === undefined ? value.temperatureStation ?? 'scale' : value.beakerDock;
  const station = temperatureStations.find(({ id }) => id === dock);
  const [held, setHeld] = useState(false);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const converting = !held && (dock === 'ice' || dock === 'water') && dock !== phase;
  const onScale = !held && dock === 'scale';

  useEffect(() => {
    if (!converting) return;
    const timer = setTimeout(() => latest.current.change({ ...latest.current.value, phase: dock }), 1400);
    return () => clearTimeout(timer);
  }, [converting, dock]);

  function record() {
    const next = [...new Set([...recorded, phase])];
    change({ ...value, phase, recorded: next, ready: next.length === 2 });
  }

  return <div className="g4-lab">
    <div className={`g4-temperature-station ${phase}`} data-converting={converting ? dock : undefined}>
      <PhysicsBench label="냉각판, 디지털저울, 온열판이 있는 작업대" hint="비커를 집어 냉각판과 온열판에 놓고, 변화한 뒤 저울에 올려요."
        items={[{ id: 'beaker', label: `${title} 비커 · ${volume} mL`,
          x: station?.x ?? value.beakerPose?.x ?? 200, y: station?.y ?? value.beakerPose?.y ?? 113, w: 62, h: 85,
          content: <span className="g4-beaker">
            <span className="g4-beaker-content" style={{ '--liquid-level': `${volume / 1.35}%` }}><i className="g4-ice-veins" /></span>
            <span className={`g4-beaker-scale ${showScale ? 'ruler-on' : ''}`}>
              {[120, 100, 80, 60, 40, 20].map((mark) => <span key={mark} style={{ bottom: `${mark / 1.35}%` }}>{mark}</span>)}
            </span>
          </span>,
        }]}
        zones={temperatureStations} resetKey={dock ?? 'desk'}
        onGrab={() => setHeld(true)} onCancel={() => setHeld(false)}
        onDrop={(_, zoneId, { x, y }) => {
          setHeld(false);
          change({ ...value, beakerDock: zoneId, beakerPose: { x, y } });
        }} />
      <div className="g4-station-overlay" aria-hidden="true">
        <span className="g4-station-display">{onScale ? sampleMass.toFixed(1) : '0.0'} g</span>
      </div>
    </div>
    <dl className="g4-readout"><div><dt>{title}</dt><dd>{volume} mL</dd></div>
      <div><dt>저울</dt><dd>{onScale ? `${sampleMass} g` : '0 g'}</dd></div></dl>
    <div className="lab-actions g4-record">
      <button type="button" className="button primary" disabled={!onScale || recorded.includes(phase)} onClick={record}><Icon name="notebook" size={17} /> 현재 관찰 기록</button>
    </div>
    <p className="g4-observation" role="status">
      {recorded.length === 2 ? '두 상태를 기록했어요. 무게와 부피 중 어떤 값이 달라졌나요?'
        : converting ? (dock === 'ice' ? '냉각판에서 물이 얼고 있어요.' : '온열판에서 얼음이 녹고 있어요.')
          : !onScale ? '비커를 저울에 올려 무게를 읽어요.'
            : recorded.length ? `${phases[recorded[0]].title} 기록을 남겼어요. 다른 상태도 관찰해요.`
              : '저울과 비커 눈금을 함께 읽고 기록해요.'}
    </p>
    {recorded.length > 0 && <ul className="g4-trial-list" aria-label="물의 상태 관찰 기록">
      {recorded.map((record) => <li key={record}><strong>{phases[record].title}</strong><span>{phases[record].volume} mL</span><span>{sampleMass} g</span></li>)}
    </ul>}
  </div>;
}

function FreezingLab({ value = {}, change, toolIds = [] }) {
  const mixing = value.waterExperiment === 'mixing';
  return <>
    <div className="segments-row mix-mode-picker" role="group" aria-label="물의 상태 변화 실험">
      <button type="button" aria-pressed={!mixing} onClick={() => change({ ...value, waterExperiment: 'freezing' })}>얼리고 녹이기</button>
      <button type="button" aria-pressed={mixing} onClick={() => change({ ...value, waterExperiment: 'mixing' })}>물과 얼음 섞기</button>
    </div>
    {mixing
      ? <WaterIceMixLab value={value.waterMixture} change={(waterMixture) => change({ ...value, waterMixture })} />
      : <FreezingExercise {...{ value, change, toolIds }} />}
  </>;
}

const riverSteps = [
  '손잡이가 달린 물통을 들어 비탈 위나 물받이에 부어요.',
  '비탈을 타고 내려온 물이 언덕에서 흙 알갱이를 떼어 냈어요.',
  '떨어져 나온 흙 알갱이가 물과 함께 아래로 이동해요.',
  '넓은 물받이에서 흐름이 느려지자 흙 알갱이가 바닥에 쌓였어요.',
];
const riverZones = [
  { id: 'headwater', label: '비탈 위', x: 56, y: 40, w: 82, h: 69 },
  { id: 'basin', label: '물받이', x: 329, y: 115, w: 111, h: 68 },
];
const settledSediment = Array.from({ length: 6 }, (_, index) => ({ x: 278 + index * 8, y: 165, radius: 3.4 + index % 2 * .6 }));

function RiverLab({ value = {}, change, toolIds = [] }) {
  const [snapshot, setSnapshot] = useState(null);
  const [pourLocation, setPourLocation] = useState(null);
  const [notice, setNotice] = useState('');
  const [benchReset, resetBench] = useState(0);
  const latest = useRef(value);
  const job = useRef(null);
  const step = snapshot?.phase ?? value.step ?? 0;
  const particles = snapshot?.coordinates ?? value.sediment ?? (step === 3 ? settledSediment : []);

  useLayoutEffect(() => { latest.current = value; }, [value]);
  useEffect(() => () => {
    const active = job.current;
    job.current = null;
    if (active?.frame) cancelAnimationFrame(active.frame);
    active?.simulation?.free();
  }, []);

  async function release(id, zone, where) {
    if (id !== 'water-tank' || job.current || step === 3) return;
    if (zone === 'basin') {
      setPourLocation('basin');
      setNotice('물받이에 바로 부으면 물이 비탈을 지나지 않아요. 비탈 위에 물을 흘려 흙 알갱이를 관찰해요.');
      return;
    }
    if (zone !== 'headwater') return;
    const active = { frame: 0, simulation: null };
    job.current = active;
    setPourLocation('headwater');
    setNotice('');
    try {
      const simulation = await createSedimentFlow(where.x);
      if (job.current !== active) { simulation.free(); return; }
      active.simulation = simulation;
      setSnapshot({ phase: 1, coordinates: simulation.positions() });
      let previous = 0;
      let lag = 0;
      function draw(now) {
        lag = Math.min(5 * sedimentStepMs, lag + (previous ? now - previous : sedimentStepMs));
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
        else setNotice('흙 알갱이가 아직 모이지 않았어요. 다시 물을 부어 관찰해요.');
      }
      active.frame = requestAnimationFrame(draw);
    } catch {
      job.current = null;
      setNotice('물길을 열지 못했어요. 물통을 비탈 위에 다시 놓아 보세요.');
    }
  }

  return <div className="g4-lab">
    <div className={`g4-river river-step-${step} ${toolIds.includes('magnifier') ? 'larger-sediment' : ''}`} data-pour={pourLocation}>
      <div className="g4-river-drawing" aria-hidden="true">
        <div className="g4-river-land" />
        <div className="g4-river-water" />
        <div className="g4-river-cut" />
        <div className="g4-river-basin" />
        {pourLocation && <div className="g4-river-pour" />}
        {pourLocation === 'basin' && <div className="g4-river-ripple" />}
        <div className="g4-river-delta" />
        {particles.map(({ x, y, radius }, index) => <i className="g4-sediment" key={index} style={{ left: `${x / 4}%`, top: `${y / 2}%`, '--grain-size': `${radius * 2}px` }} />)}
      </div>
      <PhysicsBench label="흙 언덕과 넓은 물받이 모형"
        items={[{ id: 'water-tank', label: '물통', x: 178, y: 36, w: 64, h: 55, locked: step === 3,
          content: <span className="g4-river-jug" /> }]}
        zones={riverZones} resetKey={`${benchReset}/${step === 3}`} onDrop={release}
        onGrab={() => {
          if (job.current) return;
          setPourLocation(null);
          setNotice('');
        }} />
    </div>
    {step === 3 && <div className="lab-actions g4-record"><button type="button" className="button light" onClick={() => {
      setSnapshot(null);
      setPourLocation(null);
      setNotice('');
      resetBench((count) => count + 1);
      change({ ...value, step: 0, sediment: null, ready: false });
    }}><Icon name="reset" size={17} /> 다시 관찰</button></div>}
    <p className="g4-observation" role="status">{notice || riverSteps[step]}</p>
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

  return <div className="g4-lab">
    <div className="g4-slide-station">
      <div className="g4-scope-drawing" aria-hidden="true">
        <i className="g4-scope-arm" /><i className="g4-scope-base" />
        <i className="g4-scope-stage" /><i className="g4-scope-head" />
        <i className="g4-scope-objective" />
      </div>
      <PhysicsBench label="표본을 옮기는 현미경 받침대" hint="표본을 렌즈 아래에 넣고, 현미경 옆 돌림 손잡이를 잡아 돌려요. 키보드로는 손잡이를 선택한 뒤 방향키를 눌러요."
        zones={[{ id: 'lens', label: '재물대', x: 200, y: 115, w: 108, h: 40 }]}
        items={Object.entries(specimenNames).map(([id, label], index) => ({
          id, label, x: id === placed ? 200 : 63 + 274 * index, y: id === placed ? 115 : 150, w: 79, h: 34,
          content: <span className={`g4-specimen-slide ${id}`}><i /><b>{index ? 'B' : 'A'}</b></span>,
        }))}
        resetKey={slideMove}
        onDrop={(id, zone) => {
          setSlideMove((n) => n + 1);
          if (zone === 'lens' && !placed) change({ ...value, specimen: id, slideDock: id, slideFocus: focus, enlarged: focusError <= .15 });
          else if (zone !== 'lens' && id === placed) change({ ...value, slideDock: null, slideFocus: focus, enlarged: false });
        }} />
      <div className="g4-scope-focus">
        <InstrumentDial label="현미경 초점 조절 나사" value={focus} valueText={enlarged ? '또렷함' : '초점 조절 중'}
          min={0} max={3} step={.1} onChange={(next) => change({ ...value, slideFocus: next, enlarged: Boolean(placed) && Math.abs(2 - next) <= .15 })} />
      </div>
    </div>
    <div className="g4-scene g4-microscope">
      <div className="g4-scene-tag">{placed ? specimenNames[specimen] : '빈 받침대'}</div>
      <div className={`g4-lens ${enlarged ? 'focused' : ''} ${hasScope ? 'with-scope' : ''}`} aria-hidden="true"
        style={{ '--focus-blur': `${Math.min(5, focusError * 3)}px` }}>
        {placed && <div className={`g4-sample ${specimen}`}>
          {[0, 1, 2, 3].map((organism) => <img className="g4-organism" alt="" key={organism} style={{ '--organism': organism }}
            src={`/art/specimens/${specimen === 'algae' ? 'spirogyra' : 'paramecium'}.webp`} />)}
        </div>}
      </div>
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
