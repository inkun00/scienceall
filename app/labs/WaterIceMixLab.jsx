import React, { useState } from 'react';
import { Icon } from '../icons.jsx';
import { mixWaterAndIce } from '../physics/water-ice-mixture.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import './water-ice-mix.css';

const starter = { waterMass: 100, iceMass: 35, waterTemperature: 15 };
const bowl = { id: 'bowl', label: '섞는 용기', x: 200, y: 124, w: 124, h: 119 };
const grams = (mass) => mass > 0 && mass < .05 ? '0.1 g 미만' : `${Number(mass.toFixed(1))} g`;
const degrees = (celsius) => `${Number(celsius.toFixed(1))} °C`;
const substances = {
  water: { name: '물', label: '물 붓기', x: 62 },
  ice: { name: '얼음', label: '얼음 넣기', x: 338 },
};

function MixtureBowl({ result }) {
  const fill = 96 * Math.min(1, result.liquidMass / 400);
  const remaining = result.remainingIce;
  const cubes = remaining === 0 ? 0 : Math.min(4, Math.ceil(remaining / 35));
  return <div className="mix-drawing" aria-hidden="true">
    <div className="mix-glass" data-filled={result.totalMass > 0}
      style={{ '--mix-fill': `${fill}%`, '--mix-ice': `${Math.min(25, 6 + Math.sqrt(remaining) * 1.7)}px` }}>
      <div className="mix-liquid" />
      <div className="mix-ice-pieces">
        {Array.from({ length: cubes }, (_, index) => <i key={index} style={{ '--mix-piece': index }} />)}
      </div>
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
  const before = { ...starter, ...value.before };
  const placed = value.placed ?? {};
  const trials = value.trials ?? [];
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const input = {
    waterMass: placed.water?.mass ?? 0,
    waterTemperature: placed.water?.temperature ?? 0,
    iceMass: placed.ice?.mass ?? 0,
  };
  const result = mixWaterAndIce(input);
  const mixed = Boolean(placed.water && placed.ice);
  const duplicate = trials.some((trial) => Object.keys(input).every((key) => trial[key] === input[key]));

  function add(kind) {
    if (placed[kind]) return;
    setNotice('');
    const amount = kind === 'water' ? { mass: before.waterMass, temperature: before.waterTemperature } : { mass: before.iceMass };
    change({ ...value, placed: { ...placed, [kind]: amount } });
  }

  function update(key, next) {
    change({ ...value, before: { ...before, [key]: next } });
  }

  return <div className="water-ice-mix">
    <p className="mix-model"><Icon name="lab" size={17} /> 단열 모형이에요. 얼음은 0°C에서 시작하고 그릇 밖으로 열이 드나들지 않아요.</p>
    <fieldset className="field mix-conditions">
      <legend>넣을 재료 준비하기</legend>
      <label className="lab-slider"><span>물의 양 <strong>{grams(before.waterMass)}</strong></span>
        <input type="range" min="20" max="250" step="1" value={before.waterMass} disabled={Boolean(placed.water)}
          onChange={(event) => update('waterMass', Number(event.target.value))} /></label>
      <label className="lab-slider"><span>물의 온도 <strong>{degrees(before.waterTemperature)}</strong></span>
        <input type="range" min="0" max="60" step="1" value={before.waterTemperature} disabled={Boolean(placed.water)}
          onChange={(event) => update('waterTemperature', Number(event.target.value))} /></label>
      <label className="lab-slider"><span>얼음의 양 <strong>{grams(before.iceMass)}</strong></span>
        <input type="range" min="5" max="150" step="1" value={before.iceMass} disabled={Boolean(placed.ice)}
          onChange={(event) => update('iceMass', Number(event.target.value))} /></label>
    </fieldset>
    <div className="mix-stage">
      <MixtureBowl result={result} />
      <PhysicsBench label="물 주전자와 얼음 통을 놓는 실험대" zones={[bowl]}
        hint="주전자나 얼음 통을 잡아 가운데 섞는 용기에 놓으세요."
        resetKey={`${revision}/${Boolean(placed.water)}/${Boolean(placed.ice)}`}
        items={Object.entries(substances).filter(([kind]) => !placed[kind]).map(([kind, item]) => ({
          id: kind, label: kind === 'water' ? '물 주전자' : '얼음 통', x: item.x, y: 91, w: 76, h: 69,
          content: <MixVessel kind={kind} />,
        }))}
        onDrop={(kind, zone) => {
          if (zone === 'bowl') add(kind);
          else {
            setNotice('재료가 용기 밖에 있어요. 가운데 용기 안에 놓아 보세요.');
            setRevision((n) => n + 1);
          }
        }} />
    </div>
    <div className="lab-actions mix-add">
      {Object.entries(substances).map(([kind, item]) => <button key={kind} type="button" className="button light small"
        disabled={Boolean(placed[kind])} onClick={() => add(kind)}>{placed[kind] ? `${item.name} 넣음` : item.label}</button>)}
    </div>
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
      <button type="button" className="button light small" disabled={!result.totalMass} onClick={() => {
        setNotice('');
        change({ ...value, placed: {} });
      }}><Icon name="reset" size={17} /> 비우고 새 조건 준비</button>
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
