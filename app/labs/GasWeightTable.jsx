import React, { useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
import './gas-weight-table.css';

const loadZones = [
  { id: 'piston', label: '피스톤', x: 142, y: 86, w: 76, h: 155 },
  { id: 'tray', label: '추 받침', x: 301, y: 145, w: 156, h: 62 },
];
const availableIds = [0, 1, 2];

export function mountedGasWeights(count, savedIds) {
  const stored = Array.isArray(savedIds) ? savedIds.filter((id) => availableIds.includes(id)) : [];
  return [...new Set([...stored, ...availableIds])].slice(0, count);
}

export function moveGasWeight(count, savedIds, delta, id) {
  const loads = mountedGasWeights(count, savedIds);
  const selected = id ?? (delta > 0 ? availableIds.find((candidate) => !loads.includes(candidate)) : loads.at(-1));
  if (!availableIds.includes(selected)) return loads;
  if (delta < 0) return loads.filter((candidate) => candidate !== selected);
  return loads.includes(selected) ? loads : [...loads, selected];
}

export function clearChangedWeight(count, savedIds, next, savedPositions) {
  const previous = mountedGasWeights(count, savedIds);
  const positions = { ...savedPositions };
  for (const id of availableIds) {
    if (previous.includes(id) !== next.includes(id)) delete positions[id];
  }
  return positions;
}

export function GasWeightTable({ reading, weightIds, positions = {}, onWeightDrop, onWeightPlace }) {
  const { temp, weights, volume } = reading;
  const [epoch, setEpoch] = useState(0);
  const loads = mountedGasWeights(weights, weightIds);
  const items = availableIds.map((id) => {
    const order = loads.indexOf(id);
    const freePlace = positions[id];
    return {
      id: String(id), label: `추 ${id + 1}`, w: 42, h: 15, mass: 1,
      x: order >= 0 ? 142 : freePlace?.x ?? 251 + id * 48,
      y: order >= 0 ? 148 - volume * 1.23 - order * 15 : freePlace?.y ?? 146,
      content: <span className="gas-table-weight"><b>{id + 1}</b></span>,
    };
  });

  function place(key, zone, { x, y }) {
    const id = Number(key);
    const loaded = loads.includes(id);
    const position = { x, y };
    if (zone === 'piston' && !loaded) onWeightDrop(1, id);
    else if (zone !== 'piston' && loaded) onWeightDrop(-1, id, position);
    else if (loaded) setEpoch((n) => n + 1);
    else onWeightPlace(id, position);
  }

  return <div className="gas-weight-table">
    <PhysicsBench label="공기 실린더와 추 받침" resetKey={JSON.stringify([temp, loads, positions, epoch])}
      hint="추를 피스톤에 올리거나 받침대로 내려 보세요." items={items} zones={loadZones} onDrop={place} />
  </div>;
}
