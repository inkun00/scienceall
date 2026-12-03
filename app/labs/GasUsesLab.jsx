import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { balloonFlight, balloonReading, freshBottle, gasNames } from '../physics/gasWorkbench2d.js';
import { balloonGases, bottleReading, oxygenContents } from './gasUseMeasurements.js';
import { SceneRetry } from './SceneRetry.jsx';
import { InstrumentDial } from './InstrumentDial.jsx';
import './gas-exhibit.css';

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
  if (station === 'balloon') {
    if (!Number.isFinite(base.liters) || base.liters <= 0) base.liters = stations.balloon.defaults.liters;
    if (!Number.isFinite(base.payload) || base.payload < 0) base.payload = stations.balloon.defaults.payload;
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
    if (action.type === 'conditions') return { ...state, ...action.settings, flights: {} };
    if (action.type === 'release') {
      const { id, x, meters } = action;
      return { ...state, flights: { ...state.flights, [id]: { x, meters, at: now } } };
    }
    if (action.type !== 'observe') return state;
    const pairKey = conditions(state);
    const reading = balloonReading({ ...state, gas: action.id });
    const direction = Math.abs(reading.acceleration) < 1e-9 ? 'neutral' : reading.floats;
    const pair = { ...state.observations[pairKey], [action.id]: direction };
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
        const direction = sameConditions[gas];
        const motion = direction === 'neutral' ? '높이 유지' : direction ? '떠오름' : '내려감';
        return <div key={gas}><dt>{gasNames[gas]} 풍선 · {state.liters} L</dt>
          <dd>{Object.hasOwn(sameConditions, gas) ? `${motion} · 기체 ${massText(gasMass)}` : '미관찰'}</dd>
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

const weights = [.5, .5, 1, 2, 3, 5];
const totalWeight = mask => weights.reduce((sum, mass, i) => sum + ((mask & (1 << i)) ? mass : 0), 0);

function BalloonWeights({ state, handle }) {
  const held = useRef(null);
  let mask = state.weightMask ?? 0;
  // Restore older trials which recorded only the total weight.
  if (totalWeight(mask) !== state.payload) {
    mask = 0;
    for (let i = weights.length - 1; i >= 0; i--) {
      if (totalWeight(mask) + weights[i] <= state.payload) mask |= 1 << i;
    }
  }
  function toggle(i) {
    const weightMask = mask ^ (1 << i);
    handle({ type: 'conditions', settings: { weightMask, payload: totalWeight(weightMask) } });
  }
  function clear(e) {
    if (held.current?.id !== e.pointerId) return;
    held.current = null;
    e.currentTarget.style.transform = '';
    e.currentTarget.style.zIndex = '';
  }
  return <div className="balloon-weights">
    <strong>추를 끌어 옮겨요 · 키보드는 Enter</strong>
    {[false, true].map(attached => <div className="weight-rack" key={String(attached)}>
      <span>{attached ? `각 풍선의 고리 · ${state.payload} g` : '추 보관함'}</span>
      {weights.map((mass, i) => Boolean(mask & (1 << i)) === attached && <button
        type="button" key={i} data-weight={i} aria-label={`${mass} g 추 ${attached ? '빼기' : '달기'}`}
        onPointerDown={e => {
          if (held.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          e.currentTarget.style.zIndex = 2;
        }}
        onPointerMove={e => {
          if (held.current?.id !== e.pointerId) return;
          const { x, y } = held.current;
          e.currentTarget.style.transform = `translate(${e.clientX - x}px, ${e.clientY - y}px)`;
        }}
        onPointerUp={e => {
          if (held.current?.id !== e.pointerId) return;
          const rack = e.currentTarget.parentElement;
          const dest = attached ? rack.previousElementSibling : rack.nextElementSibling;
          const { left, right, top, bottom } = dest.getBoundingClientRect();
          clear(e);
          if (e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom) toggle(i);
        }}
        onLostPointerCapture={clear}
        onClick={e => {
          if (e.detail !== 0) return;
          const board = e.currentTarget.parentElement.parentElement;
          toggle(i);
          requestAnimationFrame(() => board.querySelector(`[data-weight="${i}"]`)?.focus());
        }}
      >{mass} g</button>)}
    </div>)}
  </div>;
}

function GasStation({ station, state, commit }) {
  const config = stations[station];
  const [failed, setFailed] = useState(false);
  const canvas = useRef(null);
  const scene = useRef(null);
  const latest = useRef({ state, commit });
  latest.current = { state, commit };
  const [hint, setHint] = useState('');
  const [now, setNow] = useState(clock);
  const [phase, setPhase] = useState('loading');
  const [releaseHeight, setReleaseHeight] = useState(.76);

  function handle(action) {
    const time = clock();
    const current = latest.current;
    const next = dispatch(station, current.state, action, time);
    if (next === current.state) return;
    latest.current = { ...current, state: next };
    scene.current?.invalidate();
    setNow(time);
    current.commit(next, isComplete(station, next));
  }
  const act = useRef(handle);
  act.current = handle;
  useEffect(() => { scene.current?.invalidate(); }, [state]);

  useEffect(() => {
    if (failed) return;
    const surface = canvas.current;
    setPhase('loading');
    setHint('');
    let active = true;
    let bench;
    function onContextLost(event) {
      event.preventDefault();
      bench?.dispose();
      bench = null;
      scene.current = null;
      setFailed(true);
    }
    surface.addEventListener('webglcontextlost', onContextLost);
    async function openBench() {
      try {
        const { createGasUseScene } = await import('./gasUseScene.js');
        if (!active) return;
        bench = createGasUseScene(surface, station, {
          getState: () => latest.current.state, onAction: (action) => act.current(action), onHint: setHint,
        });
        scene.current = bench;
        setPhase('ready');
      } catch {
        if (!active) return;
        setFailed(true);
      }
    }
    openBench();
    return () => {
      active = false;
      surface.removeEventListener('webglcontextlost', onContextLost);
      bench?.dispose();
      scene.current = null;
    };
  }, [station, failed]);

  useEffect(() => {
    if (station === 'oxygen') return undefined;
    function tick() {
      const time = clock();
      const current = latest.current.state;
      if (station === 'balloon') {
        for (const [id, flight] of Object.entries(current.flights)) {
          const seconds = (time - flight.at) / 1000;
          if (flight.observed || seconds < .85) continue;
          const reading = balloonFlight(balloonReading({ ...current, gas: id }), seconds, flight.meters);
          if (!reading.flying || Math.abs(reading.meters - flight.meters) >= .02) act.current({ type: 'observe', id });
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

  function operate(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const index = ['1', '2', '3'].indexOf(event.key);
    if (station === 'balloon' && index >= 0) {
      handle({ type: 'release', id: balloonGases[index], x: (index - 1) * 1.9, meters: releaseHeight });
    } else if (station === 'oxygen' && index >= 0) {
      const id = Object.keys(oxygenContents)[index];
      if (state.installed && state.installed !== id) return;
      handle({ type: 'sample', id, x: [-2.45, -1.15, .2][index], installed: state.installed !== id });
    } else if (station === 'bottle' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      if (!state.before) handle({ type: 'inspect' });
      const turn = Math.max(0, Math.min(1, state.turn + (event.key === 'ArrowRight' ? .25 : -.25)));
      handle({ type: 'cap-place', turn, cap: turn === 1 ? { x: -.78 } : null });
    } else return;
    event.preventDefault();
  }

  return <>
    {failed ? <SceneRetry onRetry={() => setFailed(false)} /> : <div className="gas-exhibit-stage">
      <canvas ref={canvas} tabIndex={0} aria-label={config.label} onKeyDown={operate}
        aria-keyshortcuts={station === 'bottle' ? 'ArrowLeft ArrowRight' : '1 2 3'} />
      {phase !== 'ready' && <p className="gas-exhibit-error" role="status">실험 기구를 준비하고 있어요…</p>}
    </div>}
    {station === 'balloon' && <div className="gas-balloon-settings">
      <label>채울 부피 · {state.liters} L
        <InstrumentDial label="기체 주입량 조절" valueText={`${state.liters} L`} value={state.liters} min={2} max={12} step={.5}
          onChange={liters => handle({ type: 'conditions', settings: { liters } })} />
        돌리거나 방향키를 눌러요.</label>
      <BalloonWeights state={state} handle={handle} />
    </div>}
    {!failed && <p className="gas-station-note" role="status">{hint || config.hint}</p>}
    {!failed && <details className="air-scale-guide"><summary>키보드로 조작하기</summary>
      {station === 'balloon' ? <><p>실험대를 선택하고 1(공기), 2(헬륨), 3(이산화 탄소)을 누르면 정한 높이에서 풍선을 놓아요.</p>
        <label>놓는 높이 (m) <input type="number" min=".23" max="1.46" step=".01" defaultValue={.76}
          onChange={e => { if (e.target.value && e.target.validity.valid) setReleaseHeight(e.target.valueAsNumber); }}
          onBlur={e => { e.target.value = releaseHeight; }} /></label></>
        : <p>{station === 'oxygen' ? '실험대를 선택하고 1(공기), 2(산소), 3(이산화 탄소)을 눌러 표본을 넣고 꺼내요.'
          : '실험대를 선택하고 오른쪽 방향키로 병마개를 풀거나 왼쪽 방향키로 닫아요.'}</p>}
    </details>}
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
