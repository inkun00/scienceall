import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { createSedimentFlow, sedimentStepMs } from '../physics/river-sediment.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { WaterIceMixLab } from './WaterIceMixLab.jsx';
import './grade4-first.css';

const sampleMass = 100;
const phases = {
  water: { title: '액체 물', volume: Math.round(sampleMass / 1) },
  ice: { title: '얼음', volume: Math.round(sampleMass / .917) },
};

const temperatureStations = [
  { id: 'ice', label: '냉각판', x: 92, y: 110, w: 134, h: 100 },
  { id: 'water', label: '온열판', x: 308, y: 110, w: 134, h: 100 },
];

function FreezingExercise({ value = {}, change, toolIds = [] }) {
  const phase = value.phase ?? 'water';
  const recorded = value.recorded ?? [];
  const { title, volume } = phases[phase];
  const showScale = toolIds.includes('ruler');
  const station = temperatureStations.find(({ id }) => id === value.temperatureStation);

  function record() {
    const next = [...new Set([...recorded, phase])];
    change({ ...value, phase, recorded: next, ready: next.length === 2 });
  }

  return <div className="g4-lab">
    <div className="g4-temperature-station">
      <PhysicsBench label="비커를 옮기는 냉각판과 온열판" hint="같은 비커를 냉각판과 온열판으로 옮겨요."
        items={[{ id: 'beaker', label: '물 비커', x: station?.x ?? 200, y: station?.y ?? 41, w: 59, h: 59, color: '#c5eaf4' }]}
        zones={temperatureStations}
        resetKey={station?.id ?? 'desk'}
        onDrop={(itemId, zoneId) => {
          if (itemId === 'beaker' && zoneId in phases) change({ ...value, phase: zoneId, temperatureStation: zoneId });
        }} />
    </div>
    <div className={`g4-scene g4-freeze ${phase}`}>
      <div className="g4-scene-tag">{title}</div>
      <div className="g4-beaker" aria-hidden="true">
        <div className="g4-beaker-content" style={{ '--liquid-level': `${volume / 1.2}%` }}>
          <div className="g4-ice-veins" />
        </div>
        <div className={`g4-beaker-scale ${showScale ? 'ruler-on' : ''}`}>
          {[120, 100, 80, 60, 40, 20].map((mark) => <span key={mark} style={{ bottom: `${mark / 1.2}%` }}>{mark}</span>)}
        </div>
      </div>
      <dl className="g4-readout">
        <div><dt>부피</dt><dd>{volume} mL</dd></div>
        <div><dt>무게</dt><dd>{sampleMass} g</dd></div>
      </dl>
    </div>
    <div className="lab-actions g4-record">
      <button type="button" className="button primary" disabled={recorded.includes(phase)} onClick={record}><Icon name="notebook" size={17} /> 현재 관찰 기록</button>
    </div>
    <p className="g4-observation" role="status">
      {recorded.length === 2 ? '두 상태를 기록했어요. 무게와 부피 중 어떤 값이 달라졌나요?'
        : recorded.length === 1 ? `${phases[recorded[0]].title} 기록을 남겼어요. 다른 상태도 관찰해요.`
          : '같은 물을 얼리거나 녹여 두 상태의 눈금을 기록해요.'}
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
  '물통을 비탈이나 물받이에 옮겨 물이 어디로 흐를지 살펴봐요.',
  '비탈을 타고 내려온 물이 언덕에서 흙 알갱이를 떼어 냈어요.',
  '떨어져 나온 흙 알갱이가 물과 함께 아래로 이동해요.',
  '넓은 물받이에서 흐름이 느려지자 흙 알갱이가 바닥에 쌓였어요.',
];
const riverZones = [
  { id: 'headwater', label: '비탈 위', x: 56, y: 40, w: 82, h: 69 },
  { id: 'basin', label: '물받이', x: 329, y: 132, w: 111, h: 68 },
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
        {pourLocation === 'basin' && <div className="g4-river-ripple" />}
        <div className="g4-river-delta" />
        {particles.map(({ x, y, radius }, index) => <i className="g4-sediment" key={index} style={{ left: `${x / 4}%`, top: `${y / 2}%`, '--grain-size': `${radius * 2}px` }} />)}
      </div>
      <PhysicsBench label="흙 언덕과 넓은 물받이 모형"
        items={[{ id: 'water-tank', label: '물통', x: 178, y: 28, w: 59, h: 41, color: '#d3f6ff', locked: step === 3 }]}
        zones={riverZones} resetKey={`${benchReset}/${step === 3}`} onDrop={release} />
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
  const enlarged = Boolean(placed) && focus === 2;
  const recorded = value.recorded ?? [];
  const hasScope = toolIds.includes('magnifier');

  function record() {
    const next = [...new Set([...recorded, specimen])];
    change({ ...value, specimen, enlarged, recorded: next, ready: next.length === 2 });
  }

  return <div className="g4-lab">
    <div className="g4-slide-station">
      <PhysicsBench label="표본을 옮기는 현미경 받침대" hint="두 표본 중 하나를 렌즈 아래에 올려요."
        zones={[{ id: 'lens', label: '렌즈 아래', x: 200, y: 83, w: 119, h: 86 }]}
        items={Object.entries(specimenNames).map(([id, label], index) => ({
          id, label, x: id === placed ? 200 : 72 + 256 * index, y: id === placed ? 83 : 143,
          w: 94, h: 39, color: index === 0 ? '#c8efc0' : '#dcede4',
        }))}
        resetKey={placed ?? 'pool'}
        onDrop={(id, zone) => {
          if (zone === 'lens' && id !== placed) change({ ...value, specimen: id, slideDock: id, slideFocus: 0, enlarged: false });
          else if (zone !== 'lens' && id === placed) change({ ...value, slideDock: null, slideFocus: 0, enlarged: false });
        }} />
    </div>
    <div className="g4-scene g4-microscope">
      <div className="g4-scene-tag">{placed ? specimenNames[specimen] : '빈 받침대'}</div>
      <div className={`g4-lens ${enlarged ? 'focused' : ''} ${hasScope ? 'with-scope' : ''}`} aria-hidden="true" data-focus={focus}>
        {placed && <div className={`g4-sample ${specimen}`}>
          {[0, 1, 2, 3].map((organism) => <img className="g4-organism" alt="" key={organism} style={{ '--organism': organism }}
            src={`/art/specimens/${specimen === 'algae' ? 'spirogyra' : 'paramecium'}.webp`} />)}
        </div>}
      </div>
    </div>
    <label className="lab-slider g4-focus-slider"><span>렌즈 초점 맞추기</span>
      <input type="range" min="0" max="3" value={focus} disabled={!placed} onChange={(event) => {
        const next = Number(event.target.value);
        change({ ...value, slideFocus: next, enlarged: next === 2 });
      }} />
    </label>
    <div className="lab-actions g4-record">
      <button type="button" className="button primary" disabled={!enlarged || recorded.includes(specimen)} onClick={record}><Icon name="notebook" size={17} /> 관찰한 표본 기록</button>
    </div>
    <p className="g4-observation" role="status">{enlarged ? specimenDescriptions[specimen] : placed ? '상이 흐려요. 초점을 움직여 또렷하게 맞춰요.' : '표본을 먼저 렌즈 아래 받침대로 옮겨요.'}</p>
    {recorded.length > 0 && <ul className="g4-trial-list g4-slide-record" aria-label="현미경 관찰 기록">
      {recorded.map((entry) => <li key={entry}><strong>{specimenNames[entry]}</strong><span>{specimenDescriptions[entry]}</span></li>)}
    </ul>}
  </div>;
}

export const firstGrade4Labs = {
  'g4-1-water-states/freezing-measurement': {
    title: '물 얼리기 실험',
    prompt: '물 비커를 냉각판과 온열판으로 옮겨 부피와 무게를 비교해요.',
    Component: FreezingLab,
  },
  'g4-1-land-change/river-trail': {
    title: '흐르는 물과 흙 언덕',
    prompt: '물통을 놓을 곳을 골라 흙이 떼어지고 이동해 쌓이는 모습을 관찰해요.',
    Component: RiverLab,
  },
  'g4-1-small-living-things/pond-slide': {
    title: '연못 현미경',
    prompt: '두 표본을 하나씩 렌즈 아래로 옮겨 초점을 맞추고 기록해요.',
    Component: MicroscopeLab,
  },
};
