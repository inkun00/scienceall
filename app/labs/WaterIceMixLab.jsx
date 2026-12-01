import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { mixWaterAndIce } from '../physics/water-ice-mixture.js';
import { dropZone } from '../physics/workbench.js';
import { InstrumentDial } from './InstrumentDial.jsx';
import { PhysicsBench } from './PhysicsBench.jsx';
import './water-ice-mix.css';

const startingTemperature = 15;
const pourZone = { id: 'pour', label: '그릇 위', x: 200, y: 66, w: 105, h: 60 };
const drainZone = { id: 'drain', label: '배수대', x: 328, y: 153, w: 110, h: 74 };
const mixZones = [pourZone, drainZone];
const grams = (mass) => mass > 0 && mass < .05 ? '0.1 g 미만' : `${Number(mass.toFixed(1))} g`;
const degrees = (celsius) => `${Number(celsius.toFixed(1))} °C`;
const ingredients = [
  { id: 'water', label: '물 주전자', x: 70, y: 73, w: 76, h: 63 },
  { id: 'ice', label: '얼음 통', x: 330, y: 61, w: 74, h: 63 },
];

function MixtureBowl({ result }) {
  const fill = 96 * Math.min(1, result.liquidMass / 400);
  const remaining = result.remainingIce;
  const cubes = remaining === 0 ? 0 : Math.min(4, Math.ceil(remaining / 35));
  return <div className="mix-glass" data-filled={result.totalMass > 0}
      style={{ '--mix-fill': `${fill}%`, '--mix-ice': `${Math.min(25, 6 + Math.sqrt(remaining) * 1.7)}px` }}>
      <div className="mix-liquid" />
      <div className="mix-ice-pieces">
        {Array.from({ length: cubes }, (_, index) => <i key={index} style={{ '--mix-piece': index }} />)}
      </div>
  </div>;
}

function MixVessel({ kind }) {
  return kind === 'water'
    ? <span className="mix-pitcher"><i /></span>
    : <span className="mix-ice-cup"><i /><i /><i /></span>;
}

function explainMix(result) {
  const mass = grams(result.totalMass);
  if (result.meltedMass === 0) return `물과 얼음이 모두 0°C라서 녹은 얼음은 없어요. 전체 양은 ${mass} 그대로예요.`;
  if (result.remainingIce > 0) return `얼음이 일부만 녹았어요. 물과 남은 얼음은 0°C이고, 전체 양은 ${mass} 그대로예요.`;
  return `얼음이 모두 녹았어요. 처음 넣은 물과 얼음을 합한 ${mass}이 그대로 남았어요.`;
}

export function WaterIceMixLab({ value = {}, change }) {
  const temperature = value.before?.waterTemperature ?? startingTemperature;
  const placed = value.placed ?? {};
  const trials = value.trials ?? [];
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [pouring, setPouring] = useState(null);
  const gesture = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  useEffect(() => () => clearInterval(gesture.current?.timer), []);
  const input = {
    waterMass: placed.water?.mass ?? 0,
    waterTemperature: placed.water?.temperature ?? 0,
    iceMass: placed.ice?.mass ?? 0,
  };
  const result = mixWaterAndIce(input);
  const mixed = Boolean(placed.water && placed.ice);
  const duplicate = trials.some((trial) => Object.keys(input).every((key) => trial[key] === input[key]));

  function save(next) {
    latest.current.value = next;
    latest.current.change(next);
  }

  function add(kind, portion) {
    const current = latest.current.value;
    const ingredients = current.placed ?? {};
    const previous = ingredients[kind];
    const previousMass = previous?.mass ?? 0;
    const addition = Math.min(portion, (kind === 'water' ? 250 : 150) - previousMass);
    if (addition <= 0) {
      setNotice('그릇을 배수대에 옮겨 비운 뒤 다시 시작할 수 있어요.');
      return;
    }
    const mass = previousMass + addition;
    const item = { mass };
    if (kind === 'water') {
      const tap = current.before?.waterTemperature ?? startingTemperature;
      item.temperature = ((previous?.temperature ?? 0) * previousMass + tap * addition) / mass;
    }
    setNotice('');
    save({ ...current, placed: { ...ingredients, [kind]: item } });
    if (gesture.current) gesture.current.poured = true;
  }

  function move(kind, point) {
    const held = gesture.current;
    if (!held || kind === 'bowl') return;
    if (dropZone([pourZone], point) !== pourZone.id) {
      clearInterval(held.timer);
      held.timer = null;
      setPouring(null);
    } else if (!held.timer) {
      setPouring(kind);
      held.timer = setInterval(() => add(kind, kind === 'water' ? 10 : 5), 310);
    }
  }

  function end(kind, zone) {
    const held = gesture.current;
    clearInterval(held?.timer);
    gesture.current = null;
    if (kind === 'bowl' && zone === 'drain') {
      setNotice('그릇을 비웠어요. 새 재료를 넣어 보세요.');
      save({ ...latest.current.value, placed: {} });
    } else if (kind !== 'bowl' && zone === 'pour' && !held?.poured) {
      add(kind, kind === 'water' ? 20 : 5);
    }
    setPouring(null);
    setRevision((n) => n + 1);
  }

  return <div className="water-ice-mix">
    <p className="mix-model"><Icon name="lab" size={17} /> 단열 모형이에요. 얼음은 0°C에서 시작하고 그릇 밖으로 열이 드나들지 않아요.</p>
    <div className="mix-stage" data-pouring={pouring ?? undefined}>
      <div className="mix-stream" aria-hidden="true"><i /></div>
      <PhysicsBench label="주전자, 얼음 통, 단열 그릇과 배수대가 있는 실험대" zones={mixZones}
        resetKey={revision}
        items={[
          ...ingredients.map((item) => ({ ...item, content: <MixVessel kind={item.id} /> })),
          { id: 'bowl', label: '단열 그릇', x: 200, y: 149, w: 116, h: 65, content: <MixtureBowl result={result} /> },
        ]}
        onGrab={() => { gesture.current = { poured: false, timer: null }; }}
        onMove={move} onDrop={end}
        onCancel={() => {
          clearInterval(gesture.current?.timer);
          gesture.current = null;
          setPouring(null);
        }} />
      <div className="mix-thermostat">
        <span aria-hidden="true">{degrees(temperature)}</span>
        <InstrumentDial label="주전자 물 온도 조절 손잡이" valueText={degrees(temperature)}
          min={0} max={60} step={1} value={temperature}
          onChange={(waterTemperature) => {
            const current = latest.current.value;
            save({ ...current, before: { ...current.before, waterTemperature } });
          }} />
      </div>
    </div>
    <p className="mix-instructions">주전자나 얼음 통을 가운데 그릇 위에 가져가요. 기울여 들고 있는 동안 더 들어가요. 왼쪽 손잡이를 돌려 물의 온도를 바꾸고, 그릇을 오른쪽 배수대에 옮겨 비울 수 있어요.</p>
    <dl className="mix-readings" aria-label="모형의 혼합 결과">
      <div><dt>전체 양</dt><dd>{grams(result.totalMass)}</dd></div>
      <div><dt>물</dt><dd>{grams(result.liquidMass)}</dd></div>
      <div><dt>남은 얼음</dt><dd>{grams(result.remainingIce)}</dd></div>
      <div><dt>온도가 같아졌을 때</dt><dd>{result.temperature === null ? '—' : degrees(result.temperature)}</dd></div>
    </dl>
    <p className="g4-observation" role="status">{notice || (mixed
      ? explainMix(result)
      : placed.water ? '물만 넣었어요. 얼음을 넣으면 어떻게 달라질까요?'
        : placed.ice ? '얼음만 넣었어요. 다른 온도의 물을 준비해 넣어 보세요.'
          : '양이나 온도를 다르게 준비해 얼음이 얼마나 녹는지 비교해요.')}</p>
    <div className="lab-actions">
      <button type="button" className="button primary small" disabled={!mixed || duplicate} onClick={() => change({ ...value, trials: [...trials, input] })}>
        <Icon name="notebook" size={17} /> {duplicate ? '기록했어요' : '혼합 결과 기록'}
      </button>
    </div>
    {trials.length > 0 && <div className="mix-history">
      <h4>기록한 혼합 조건 비교</h4>
      <ul className="mix-results">{trials.map((trial, index) => {
        const measured = mixWaterAndIce(trial);
        return <li key={index}>
          <div><strong>{index + 1}.</strong> 물 {grams(trial.waterMass)} · {degrees(trial.waterTemperature)} · 얼음 {grams(trial.iceMass)}</div>
          <div>섞은 뒤 {degrees(measured.temperature)} · 남은 얼음 {grams(measured.remainingIce)} · 전체 {grams(measured.totalMass)}</div>
        </li>;
      })}</ul>
    </div>}
  </div>;
}
