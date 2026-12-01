import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { balloonReading, freshBottle, gasNames } from '../physics/gasWorkbench2d.js';
import { balloonGases, bottleReading, oxygenContents } from './gasUseMeasurements.js';
import './gas-workbench-2d.css';

const pressureText = (reading) => `${reading.pressure.toFixed(1)} kPa`;
const massText = (mass) => `${mass.toFixed(1)} g`;
const clock = () => Date.now();
const conditions = ({ liters, payload }) => `${liters}/${payload}`;

const stations = {
  balloon: {
    title: '풍선',
    label: '같은 크기의 공기, 헬륨, 이산화 탄소 풍선',
    hint: '같은 크기의 공기 풍선과 헬륨 풍선을 차례로 들어 같은 높이에서 놓아 보세요.',
    defaults: { liters: 6, payload: 1, flights: {}, observations: {} },
  },
  bottle: {
    title: '탄산수',
    label: '돌려서 여는 뚜껑이 있는 탄산수 병과 압력계',
    hint: '뚜껑을 잡고 오른쪽으로 밀어 돌린 뒤 위로 들어 보세요. 압력계와 기포를 함께 살펴봐요.',
    defaults: { ...freshBottle, opening: 0, turn: 0, cap: null, startedAt: null, before: null, after: null },
  },
  oxygen: {
    title: '산소 분석',
    label: '공기, 산소, 이산화 탄소 표본 통과 산소 분석기',
    hint: '공기 표본 통을 분석기의 빈 받침에 놓으세요. 수치를 읽고 나서 표본을 꺼내 산소 표본과 비교해요.',
    defaults: { installed: null, samples: {}, poses: {} },
  },
};

function loadStation(station, saved) {
  const base = { ...stations[station].defaults, ...saved };
  if (station === 'balloon' && !balloonReading({ ...base, gas: 'helium' }).floats) {
    base.liters = stations.balloon.defaults.liters;
    base.payload = stations.balloon.defaults.payload;
  }
  if (station === 'bottle' && saved && saved.turn == null) {
    base.turn = base.opening;
    if (base.opening >= 1) base.cap = { x: -.78 };
  }
  if (station === 'oxygen' && saved && !Object.hasOwn(saved, 'installed') && Object.hasOwn(base.samples, saved.selected)) {
    base.installed = saved.selected;
  }
  return base;
}

function dispatch(station, state, action, now) {
  if (station === 'balloon') {
    if (action.type === 'release') {
      const { id, x, meters } = action;
      return { ...state, flights: { ...state.flights, [id]: { x, meters, at: now } } };
    }
    if (action.type !== 'observe') return state;
    const pairKey = conditions(state);
    const pair = { ...state.observations[pairKey], [action.id]: balloonReading({ ...state, gas: action.id }).floats };
    const flight = { ...state.flights[action.id], observed: true };
    return { ...state, observations: { ...state.observations, [pairKey]: pair },
      flights: { ...state.flights, [action.id]: flight } };
  }
  if (station === 'bottle') {
    const current = bottleReading(state, now);
    if (action.type === 'inspect') return state.before ? state : { ...state, before: current };
    if (action.type === 'observe') return state.after ? state : { ...state, after: current };
    const turn = action.turn;
    const opening = action.type === 'cap-loosen' || action.cap ? 1 : Math.max(0, (turn - .28) / .72);
    return { ...state, ...current, startedAt: now, opening, turn,
      cap: action.type === 'cap-place' ? action.cap : state.cap };
  }
  const { id, x, installed } = action;
  return { ...state, selected: id,
    installed: installed ? id : state.installed === id ? null : state.installed,
    poses: { ...state.poses, [id]: { x: x > 1 ? .45 : x } },
    samples: installed ? { ...state.samples, [id]: oxygenContents[id] } : state.samples };
}

function isComplete(station, state) {
  if (station === 'balloon') return Object.values(state.observations).some((pair) => pair.air === false && pair.helium === true);
  if (station === 'bottle') return Boolean(state.before && state.after);
  return Object.hasOwn(state.samples, 'air') && Object.hasOwn(state.samples, 'oxygen');
}

function StationReadings({ station, state, now }) {
  if (station === 'balloon') {
    const trials = Object.entries(state.observations).filter(([key]) => key.split('/').slice(0, 2).join('/') === conditions(state));
    const sameConditions = Object.assign({}, ...trials.map(([, pair]) => pair));
    return <dl className="gas-observation-log" aria-label="풍선 관찰 기록">
      {balloonGases.map((gas) => {
        const { gasMass } = balloonReading({ ...state, gas });
        return <div key={gas}><dt>{gasNames[gas]} 풍선 · {state.liters} L</dt>
          <dd>{Object.hasOwn(sameConditions, gas) ? `${sameConditions[gas] ? '떠오름' : '내려감'} · 기체 ${massText(gasMass)}` : '미관찰'}</dd>
        </div>;
      })}
    </dl>;
  }
  if (station === 'bottle') {
    const current = bottleReading(state, now);
    return <>
      <dl className="gas-observation-log" aria-label="탄산수 관찰 기록">
        <div><dt>밀폐 상태 압력</dt><dd>{state.before ? pressureText(state.before) : '미관찰'}</dd></div>
        <div><dt>현재 압력</dt><dd>{pressureText(current)}</dd></div>
        <div><dt>물에 녹은 이산화 탄소</dt><dd>{massText(current.dissolved)}</dd></div>
      </dl>
      {state.after && <p className="gas-station-note">압력이 내려가면 물에 녹아 있던 이산화 탄소가 기포로 나와요.</p>}
    </>;
  }
  return <>
    <dl className="gas-observation-log" aria-label="표본 산소 비율">
      {Object.keys(oxygenContents).map((gas) => <div key={gas}><dt>{gasNames[gas]} 표본</dt>
        <dd>{Object.hasOwn(state.samples, gas) ? `산소 약 ${state.samples[gas]}%` : '미관찰'}</dd></div>)}
    </dl>
    {isComplete(station, state) && <p className="gas-station-note">의료진은 필요한 사람의 호흡을 돕는 데 산소를 써요.</p>}
  </>;
}

function GasStation({ station, state, commit }) {
  const config = stations[station];
  const canvas = useRef(null);
  const latest = useRef({ state, commit });
  latest.current = { state, commit };
  const [hint, setHint] = useState('');
  const [now, setNow] = useState(clock);
  const [phase, setPhase] = useState('loading');

  function handle(action) {
    const time = clock();
    const current = latest.current;
    const next = dispatch(station, current.state, action, time);
    if (next === current.state) return;
    latest.current = { ...current, state: next };
    setNow(time);
    current.commit(next, isComplete(station, next));
  }
  const act = useRef(handle);
  act.current = handle;

  useEffect(() => {
    const surface = canvas.current;
    let active = true;
    let bench;
    function onContextLost(event) {
      event.preventDefault();
      bench?.dispose();
      bench = null;
      setPhase('failed');
    }
    surface.addEventListener('webglcontextlost', onContextLost);
    async function openBench() {
      try {
        const { createGasUseScene } = await import('./gasUseScene.js');
        if (!active) return;
        bench = createGasUseScene(surface, station, {
          getState: () => latest.current.state, onAction: (action) => act.current(action), onHint: setHint,
        });
        setPhase('ready');
      } catch (error) {
        if (!active) return;
        console.error('Could not open the gas exhibit', error);
        setPhase('failed');
      }
    }
    openBench();
    return () => {
      active = false;
      surface.removeEventListener('webglcontextlost', onContextLost);
      bench?.dispose();
    };
  }, [station]);

  useEffect(() => {
    if (station === 'oxygen') return undefined;
    function tick() {
      const time = clock();
      const current = latest.current.state;
      if (station === 'balloon') {
        for (const [id, flight] of Object.entries(current.flights)) {
          if (time - flight.at >= 850 && !flight.observed) act.current({ type: 'observe', id });
        }
      }
      if (station === 'bottle' && current.opening) {
        setNow(Math.min(time, (current.startedAt ?? time) + 16000));
        if (current.before && !current.after) {
          const reading = bottleReading(current, time);
          if (current.before.pressure - reading.pressure > 4 && current.before.dissolved - reading.dissolved > .025) {
            act.current({ type: 'observe' });
          }
        }
      }
    }
    const timer = setInterval(tick, 160);
    return () => clearInterval(timer);
  }, [station]);

  return <>
    <div className="gas-exhibit-stage">
      <canvas ref={canvas} aria-label={config.label} />
      {phase !== 'ready' && <p className="gas-exhibit-error" role="status">{phase === 'loading'
        ? '실험 기구를 준비하고 있어요…'
        : '이 브라우저에서 3D 전시를 열 수 없어요. 브라우저의 그래픽 가속을 확인해 주세요.'}</p>}
    </div>
    <p className="gas-station-note" role="status">{hint || config.hint}</p>
    <StationReadings {...{ station, state, now }} />
  </>;
}

export function GasUses({ value = {}, change }) {
  const latest = useRef(value);
  latest.current = value;
  const station = Object.hasOwn(stations, value.useStation) ? value.useStation : 'balloon';
  const complete = value.useComplete ?? {};
  const state = loadStation(station, value[station]);

  function save(next, observed) {
    const current = latest.current;
    const useComplete = observed ? { ...current.useComplete, [station]: true } : current.useComplete ?? {};
    const updated = { ...current, [station]: next, useComplete, ready: Object.keys(stations).every((id) => useComplete[id]) };
    latest.current = updated;
    change(updated);
  }

  return <div className="gas-station">
    <div className="segments-row gas-station-tabs" aria-label="기체가 쓰이는 곳">
      {Object.entries(stations).map(([id, entry]) => <button type="button" key={id} aria-pressed={station === id} onClick={() => change({ ...latest.current, useStation: id })}>
        {complete[id] && <Icon name="check" size={15} />}{entry.title}
      </button>)}
    </div>
    <GasStation key={station} {...{ station, state }} commit={save} />
  </div>;
}
