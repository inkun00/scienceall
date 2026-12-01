import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { AirScaleLab } from './AirScaleLab.jsx';
import { loadMatter } from '../physics/matter.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import {
  balloonHeight, balloonReading, balloonTimestep, carbonationReading, createBalloonMotion, freshBottle, gasNames,
} from '../physics/gasWorkbench2d.js';
import './gas-workbench-2d.css';

const grams = (mass) => `${mass.toFixed(1)} g`;
const kilopascals = (pressure) => `${pressure.toFixed(1)} kPa`;

function Gauge({ label, children }) {
  return <div className="gas-station-reading"><span>{label}</span><strong>{children}</strong></div>;
}

function useElapsed(startedAt, limit) {
  const [clock, setClock] = useState({ startedAt: null, elapsed: 0 });
  useEffect(() => {
    if (!startedAt) return undefined;
    let timer;
    const tick = () => {
      const elapsed = Math.max(0, Math.min(limit, (Date.now() - startedAt) / 1000));
      setClock({ startedAt, elapsed });
      if (elapsed < limit) timer = setTimeout(tick, 42);
    };
    tick();
    return () => clearTimeout(timer);
  }, [startedAt, limit]);
  return clock.startedAt === startedAt ? clock.elapsed : 0;
}

const balloonGases = ['air', 'helium', 'carbonDioxide'];
const initialBalloon = { gas: 'air', liters: 6, payload: 1, startedAt: null, observations: {} };

function useBalloonFlight(startedAt, acceleration, liters, startHeight) {
  const beforeRelease = { startedAt, seconds: 0, height: startHeight };
  const [reading, setReading] = useState(beforeRelease);
  useEffect(() => {
    if (!startedAt) return undefined;
    let cancelled = false;
    let timer;
    let motion;
    let timeSimulated = 0;
    let height = startHeight;

    function tick() {
      if (cancelled) return;
      const seconds = Math.min(2.2, Math.max(0, (Date.now() - startedAt) / 1000));
      if (motion) {
        while (timeSimulated + balloonTimestep <= seconds * 1000) {
          height = motion.step();
          timeSimulated += balloonTimestep;
        }
      } else height = balloonHeight(acceleration, seconds, startHeight);
      setReading({ startedAt, seconds, height });
      if (seconds < 2.2) timer = setTimeout(tick, 34);
    }

    loadMatter().then((Matter) => {
      if (cancelled) return;
      motion = createBalloonMotion(Matter, acceleration, liters, startHeight);
      tick();
    }).catch(tick);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      motion?.free();
    };
  }, [startedAt, acceleration, liters, startHeight]);
  return startedAt && reading.startedAt === startedAt ? reading : beforeRelease;
}

function BalloonDisplay({ value, update }) {
  const state = { ...initialBalloon, ...value };
  const { gas, liters, payload, startedAt, observations } = state;
  const origin = state.startHeight ?? .55;
  const hold = useRef(null);
  const [heldHeight, setHeldHeight] = useState(null);
  const reading = balloonReading(state);
  const { seconds: elapsed, height } = useBalloonFlight(startedAt, reading.acceleration, liters, origin);
  const canRecord = heldHeight === null && elapsed >= 0.9;
  const pairKey = origin === .55 ? `${liters}/${payload}` : `${liters}/${payload}/${origin}`;
  const records = observations[pairKey] ?? {};

  function adjust(patch) {
    update({ ...state, ...patch, startedAt: null });
  }

  function record() {
    if (!canRecord) return;
    const pair = { ...records, [gas]: reading.floats };
    update({ ...state, observations: { ...observations, [pairKey]: pair } }, pair.air === false && pair.helium === true);
  }

  const clipHeight = (meters) => Math.round(100 * Math.max(.35, Math.min(1.25, meters))) / 100;
  function holdAt(event) {
    if (hold.current?.id !== event.pointerId) return null;
    const meters = clipHeight(hold.current.meters - (event.clientY - hold.current.y) / 55);
    setHeldHeight(meters);
    return meters;
  }
  function release(meters) {
    hold.current = null;
    setHeldHeight(null);
    update({ ...state, startHeight: meters, startedAt: Date.now() });
  }

  return <>
    <div className="gas-stage gas-uses-stage gas-balloon-stage" role="group" aria-label={`${gasNames[gas]} 풍선의 부력 실험`}>
      <div className="gas-balloon-line" aria-hidden="true" />
      <button type="button" className="gas-balloon-model" aria-label="풍선을 잡아 높이를 바꾸고 놓기" style={{ '--flight': `${(heldHeight ?? height) * 55}px`, '--balloon-size': `${32 + 42 * Math.cbrt(liters / 8)}px` }}
        onPointerDown={(event) => {
          if (event.button !== 0 || hold.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          hold.current = { id: event.pointerId, y: event.clientY, meters: height };
          setHeldHeight(clipHeight(height));
        }} onPointerMove={holdAt} onPointerUp={(event) => {
          const meters = holdAt(event);
          if (meters !== null) release(meters);
        }} onLostPointerCapture={() => { hold.current = null; setHeldHeight(null); }}
        onKeyDown={(event) => {
          if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          adjust({ startHeight: clipHeight(origin + (event.key === 'ArrowUp' ? .05 : -.05)) });
        }} onClick={(event) => { if (!event.detail) release(origin); }}><span /><i /></button>
      <span className="gas-stage-mark balloon-display" aria-hidden="true">{gasNames[gas]} · {liters} L</span>
    </div>
    <p className="quiet-text">풍선을 원하는 높이까지 들어 놓아요. 놓은 높이 <strong>{(heldHeight ?? origin).toFixed(2)} m</strong></p>
    <div className="gas-station-meters">
      <Gauge label="풍선 속 기체">{grams(reading.gasMass)}</Gauge>
      <Gauge label="같은 부피의 공기">{grams(reading.displacedAir)}</Gauge>
      <Gauge label="풍선 껍질과 추">{grams(reading.envelopeMass + payload)}</Gauge>
    </div>
    <fieldset className="field gas-station-field"><legend>풍선에 넣는 기체</legend><div className="segments-row">
      {balloonGases.map((kind) => <button key={kind} type="button" aria-pressed={kind === gas} onClick={() => adjust({ gas: kind })}>{gasNames[kind]}</button>)}
    </div></fieldset>
    <div className="gas-station-controls gas-station-controls-pair">
      <label className="gas-station-slider"><span>풍선 부피 <strong>{liters} L</strong></span><input type="range" min="2" max="8" value={liters} onChange={(event) => adjust({ liters: Number(event.target.value) })} /></label>
      <label className="gas-station-slider"><span>매단 추 <strong>{payload} g</strong></span><input type="range" min="0" max="8" value={payload} onChange={(event) => adjust({ payload: Number(event.target.value) })} /></label>
    </div>
    <div className="lab-actions">
      <button type="button" className="button primary small" onClick={() => release(origin)}>풍선 줄 놓기</button>
      {origin !== .55 && <button type="button" className="button light small" onClick={() => adjust({ startHeight: .55 })}>처음 높이에 걸기</button>}
      <button type="button" className="button light small" disabled={!canRecord} onClick={record}><Icon name="notebook" size={17} /> 움직임 기록</button>
    </div>
    <p className="gas-station-note" role="status">{elapsed >= .5 ? `${gasNames[gas]} 풍선이 ${reading.floats ? '떠올랐어요' : '아래로 내려갔어요'}. 같은 부피와 추로 다른 기체를 시험해요.` : '풍선의 부피와 추를 그대로 두고 공기와 헬륨을 하나씩 넣어 비교해요.'}</p>
    {Object.keys(records).length > 0 && <dl className="gas-observation-log">{Object.entries(records).map(([kind, floats]) => <div key={kind}><dt>{gasNames[kind]} 풍선</dt><dd>{floats ? '떠오름' : '내려감'}</dd></div>)}</dl>}
    {records.air === false && records.helium === false && <p className="quiet-text">추를 조금 빼거나 풍선을 키운 뒤, 같은 조건으로 두 기체를 다시 비교해요.</p>}
  </>;
}

const initialBottle = { ...freshBottle, opening: 0, startedAt: null, before: null, after: null };
const capDestinations = [{ id: 'open', label: '뚜껑을 빼는 자리', x: 200, y: 12, w: 98, h: 24 }];

function SodaBottle({ value, update }) {
  const state = { ...initialBottle, ...value };
  const { opening, startedAt, before, after } = state;
  const elapsed = useElapsed(startedAt, 16);
  const current = carbonationReading(state, opening, elapsed);
  const bubbleCount = Math.min(9, Math.ceil(current.bubbleRate * 12));
  const vented = Boolean(before && opening && before.pressure - current.pressure > 3 && before.dissolved - current.dissolved > .02);
  const [capRevision, setCapRevision] = useState(0);

  function turn(next) {
    const currentAtTurn = carbonationReading(state, opening, !startedAt ? 0 : Math.min(16, (Date.now() - startedAt) / 1000));
    update({ ...state, ...currentAtTurn, opening: next, startedAt: Date.now() });
  }

  return <>
    <div className="gas-stage gas-uses-stage gas-bottle-stage">
      <div className="gas-bottle-model" aria-hidden="true"><div className="gas-bottle-water" />
        {Array.from({ length: bubbleCount }, (_, index) => <i key={index} style={{ '--bubble-offset': `${13 + ((index * 23) % 73)}%`, '--bubble-delay': `${-index * .17}s` }} />)}
        <span className="gas-bottle-label">탄산수</span>
      </div>
      <PhysicsBench label="탄산수 병에서 위로 움직이는 뚜껑" items={[{ id: 'cap', label: '병 뚜껑', x: 200, y: 39 - 24 * opening,
        w: 39, h: 23, mass: .12, angle: opening * .4, locked: !before || opening === 1 }]} zones={capDestinations}
        resetKey={`${capRevision}/${opening}`} onDrop={(_, destination, motion) => {
          setCapRevision((number) => number + 1);
          if (destination === 'open' || motion?.startY - motion?.y > 21) turn(1);
        }} />
      <span className="gas-stage-mark bottle-display" aria-hidden="true">{opening ? '뚜껑 열림' : '뚜껑 닫힘'}</span>
    </div>
    <div className="gas-station-meters">
      <Gauge label="병 안의 압력">{kilopascals(current.pressure)}</Gauge>
      <Gauge label="물에 녹은 이산화 탄소">{grams(current.dissolved)}</Gauge>
    </div>
    <label className="gas-station-slider"><span>뚜껑 돌리기 <strong>{opening ? `${Math.round(opening * 100)}% 열림` : '밀폐'}</strong></span>
      <input type="range" min={opening ? '.25' : '0'} max="1" step=".25" value={opening} disabled={!before} onChange={(event) => turn(Number(event.target.value))} />
    </label>
    <div className="lab-actions">
      <button type="button" className="button light small" disabled={!before || opening === 1} onClick={() => turn(Math.min(1, opening + .25))}>병 뚜껑 조금 돌리기</button>
      <button type="button" className="button light small" disabled={!before || opening === 1} onClick={() => turn(1)}>뚜껑 열기</button>
      <button type="button" className="button primary small" disabled={Boolean(before && !vented)} onClick={() => update({ ...state, [before ? 'after' : 'before']: current }, Boolean(before))}>
        <Icon name="notebook" size={17} /> {before ? '열린 병 기록' : '닫힌 병 기록'}
      </button>
      {opening > 0 && <button type="button" className="button ghost small" onClick={() => update(initialBottle)}>새 병으로 관찰</button>}
    </div>
    <p className="gas-station-note" role="status">{after ? '뚜껑을 열면 압력이 내려가고 물에 녹아 있던 이산화 탄소가 기포가 되어 나와요.'
      : opening ? '압력이 내려가면서 물속에서 생기는 기포에 주목하세요.' : before ? '뚜껑을 위로 당겨 열고 병의 변화를 보세요.' : '뚜껑을 열기 전의 압력과 물속 모습을 살펴보고 기록해요.'}</p>
    {(before || after) && <dl className="gas-observation-log">
      {before && <div><dt>닫힌 병</dt><dd>{kilopascals(before.pressure)}</dd></div>}
      {after && <div><dt>열린 병</dt><dd>{kilopascals(after.pressure)}</dd></div>}
    </dl>}
  </>;
}

const oxygenContents = { air: 21, oxygen: 100, carbonDioxide: 0 };
const oxygenSymbols = { air: '공기', oxygen: 'O₂', carbonDioxide: 'CO₂' };
const oxygenSlot = { id: 'analyzer', label: '표본을 넣는 곳', x: 105, y: 58, w: 155, h: 99 };

function OxygenExhibit({ value, update }) {
  const selected = value?.selected ?? 'air';
  const samples = value?.samples ?? {};
  const legacySample = Object.hasOwn(samples, selected) ? selected : null;
  const installed = Object.hasOwn(value ?? {}, 'installed') ? value.installed : legacySample;
  const percent = oxygenContents[installed];
  const oxygenDots = installed ? Math.round(percent / 5) : 0;

  function insert(gas) {
    update({ selected: gas ?? selected, installed: gas, samples });
  }

  function compare() {
    if (!installed) return;
    const next = { ...samples, [installed]: percent };
    update({ selected: installed, installed, samples: next }, Object.hasOwn(next, 'air') && Object.hasOwn(next, 'oxygen'));
  }

  return <>
    <div className="gas-stage gas-uses-stage gas-oxygen-stage">
      <div className="gas-oxygen-panel" aria-hidden="true"><span>{installed ? `${gasNames[installed]} 표본` : '산소 분석기'}</span><div className="gas-oxygen-window">
        {Array.from({ length: 20 }, (_, index) => <i key={index} data-oxygen={index < oxygenDots} />)}
      </div><strong>{installed ? `산소 약 ${percent}%` : '표본을 기다려요'}</strong></div>
      <PhysicsBench label="기체 표본과 산소 분석기" resetKey={installed ?? 'empty'} zones={[oxygenSlot]}
        hint="밀폐된 기체 표본 통을 잡아 빈 장치에 넣어요. 장치에서 다시 꺼낼 수도 있어요."
        items={Object.keys(oxygenContents).map((gas, index) => ({
          id: gas, label: `${gasNames[gas]} 표본 통`, x: gas === installed ? oxygenSlot.x : 74 + index * 126,
          y: gas === installed ? 58 : 151, w: 53, h: 56,
          content: <span className={`gas-oxygen-capsule ${gas}`}><b>{oxygenSymbols[gas]}</b></span>,
        }))}
        onDrop={(gas, zone) => {
          if (zone === 'analyzer') insert(gas);
          else if (gas === installed) insert(null);
        }} />
    </div>
    <fieldset className="field gas-station-field"><legend>장치에서 살펴볼 기체</legend><div className="segments-row">
      {Object.keys(oxygenContents).map((gas) => <button key={gas} type="button" aria-pressed={installed === gas} onClick={() => insert(gas)}>{gasNames[gas]} 넣기</button>)}
    </div></fieldset>
    <div className="lab-actions">
      <button type="button" className="button primary small" disabled={!installed} onClick={compare}><Icon name="search" size={17} /> 산소 표시 관찰</button>
      <button type="button" className="button light small" disabled={!installed} onClick={() => insert(null)}>표본 빼기</button>
    </div>
    <p className="gas-station-note" role="status">{installed ? `${gasNames[installed]} 표본에는 산소가 약 ${percent}% 들어 있어요. 의료진은 필요할 때 산소를 호흡을 돕는 데 써요.` : '전시 장치에 공기와 산소 표본을 넣고, 산소가 들어 있는 비율을 비교해요.'}</p>
    {Object.keys(samples).length > 0 && <dl className="gas-observation-log">{Object.entries(samples).map(([gas, amount]) => <div key={gas}><dt>{gasNames[gas]} 표본</dt><dd>산소 약 {amount}%</dd></div>)}</dl>}
  </>;
}

const useStations = {
  balloon: { label: '부력 전시', Component: BalloonDisplay },
  bottle: { label: '탄산수', Component: SodaBottle },
  oxygen: { label: '산소 설명대', Component: OxygenExhibit },
};

function GasUses({ value = {}, change }) {
  const station = value.useStation ?? 'balloon';
  const complete = value.useComplete ?? {};
  const Station = useStations[station].Component;

  function update(next, recorded) {
    const useComplete = recorded ? { ...complete, [station]: true } : complete;
    change({ ...value, [station]: next, useComplete, ready: Object.keys(useStations).every((id) => useComplete[id]) });
  }

  return <div className="gas-station">
    <div className="segments-row gas-station-tabs" aria-label="기체가 쓰이는 곳">
      {Object.entries(useStations).map(([id, entry]) => <button type="button" key={id} aria-pressed={station === id} onClick={() => change({ ...value, useStation: id })}>
        {complete[id] && <Icon name="check" size={15} />}{entry.label}
      </button>)}
    </div>
    <Station key={station} value={value[station]} update={update} />
    <p className="quiet-text">관찰을 마친 전시 {Object.keys(complete).length} / 3</p>
  </div>;
}

export const gasWorkbenchLabs = {
  'g4-2-gases/weigh-air': { title: '공기의 무게 실험대', prompt: '같은 밀폐 통을 공기를 더 넣기 전과 후에 재어요.', mode: '3D', Component: AirScaleLab },
  'g4-2-gases/gas-uses': { title: '기체의 쓰임 전시장', prompt: '풍선과 탄산수, 산소 표본을 직접 움직여 세 기체의 성질을 찾아요.', mode: '2D', Component: GasUses },
};
