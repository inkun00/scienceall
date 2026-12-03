import { formatDays, observationDays } from "./frameTime.js";
import React, { useLayoutEffect, useRef, useState } from 'react';
import { animateRampPush } from '../physics/ramp.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { LabScene3D } from './LabScene3D.jsx';
import { rampPose, rampScene, habitatScene, leafScene, leafLensScene, seedsScene } from './grade3NatureScenes.js';
import './grade3-first.css';
import './grade3-scenes.css';
import './observation-pair.css';

const ramps = {
  steep: { label: '짧고 가파른 길', length: 2 },
  long: { label: '길고 완만한 길', length: 5 },
};

function RampLab({ value = {}, change, toolIds = [] }) {
  const motion = useRef(null);
  const latest = useRef(value);
  const [preview, setPreview] = useState(null);
  const [gripForce, setGripForce] = useState(null);
  const [revision, setRevision] = useState(0);
  useLayoutEffect(() => { latest.current = value; }, [value]);
  useLayoutEffect(() => () => motion.current?.abort(), []);

  const rampId = value.rampId ?? 'steep';
  const ramp = ramps[rampId];
  const force = value.force ?? 3;
  const travel = value.travel ?? {};
  const position = travel[rampId] ?? 0;
  const delivered = position === ramp.length;
  const moving = preview !== null;
  const visiblePosition = Math.round((preview ?? position) * 10) / 10;
  const cartGrip = rampPose(ramp.length, position);
  const loadMessage = value.rampNote || '같은 힘으로 두 길에서 먼저 밀어 보면 차이를 알 수 있어요.';

  function forceFromGrip({ x, startX }) {
    const fraction = Math.max(0, Math.min(1, (x - startX - 5) / (376 - startX)));
    return Math.round((1 + fraction * 4) * 10) / 10;
  }

  async function push(applied) {
    if (motion.current || delivered) return;
    const controller = new AbortController();
    motion.current = controller;
    setPreview(position);
    try {
      const nextPosition = await animateRampPush({
        length: ramp.length, start: position, strength: applied,
        signal: controller.signal, onFrame: setPreview,
      });
      if (controller.signal.aborted) return;
      const nextTravel = { ...travel, [rampId]: nextPosition };
      const ready = Object.entries(ramps).every(([key, item]) => nextTravel[key] === item.length);
      const advanced = nextPosition > position + .01;
      const best = latest.current.forceChecks?.[rampId];
      const forceChecks = { ...latest.current.forceChecks };
      if (advanced) forceChecks[rampId] = Math.min(applied, best ?? applied);
      let rampNote;
      if (ready) rampNote = '두 길 모두 도착! 길의 기울기와 미는 힘을 비교해 보세요.';
      else if (nextPosition === ramp.length) rampNote = '이 길의 배송을 마쳤어요. 다른 길에서도 밀어 보세요.';
      else if (nextPosition < position - .01) rampNote = '상자가 아래로 밀렸어요. 조금 더 세게 밀어 보세요.';
      else rampNote = advanced ? '상자가 앞으로 움직였어요.' : '상자가 움직이지 않았어요. 다른 경사로에서도 같은 힘으로 밀어 보세요.';
      change({ ...latest.current, force: applied, travel: nextTravel, forceChecks, ready, rampNote });
    } catch {
      if (!controller.signal.aborted) change({ ...latest.current, rampNote: '모형을 여는 데 문제가 생겼어요. 수레를 다시 밀어 보세요.' });
    } finally {
      motion.current = null;
      if (!controller.signal.aborted) setPreview(null);
    }
  }

  return <div className="g31-lab">
    <div className="g31-controls g31-controls--two" aria-label="경사로 선택">
      {Object.entries(ramps).map(([key, item]) => <button type="button" key={key} aria-pressed={rampId === key} disabled={moving}
        onClick={() => change({ ...value, rampId: key, rampNote: '' })}>
        {item.label}{travel[key] === item.length ? ' ✓' : ''}
      </button>)}
    </div>
    <div className="g3-board">
      <PhysicsBench scene3d={rampScene} sceneState={{length:ramp.length, distance:preview ?? position, ruler:toolIds.includes('ruler'), force:gripForce}} label="경사로 위 화물 수레" hint="수레를 잡고 출입문 쪽으로 밀었다가 놓아요. 멀리 밀면 힘이 커져요."
        resetKey={`${rampId}:${position}:${Number(moving)}:${revision}`}
        items={[{ id: 'cart', label: '수레 손잡이', ...cartGrip, w: 36, h: 39, mass: 1, locked: moving || delivered }]}
        onGrab={() => setGripForce(1)} onMove={(_id, point) => setGripForce(forceFromGrip(point))}
        onCancel={() => setGripForce(null)} onDrop={(_id, _zone, point) => {
          const applied = forceFromGrip(point);
          setGripForce(null);
          setRevision((number) => number + 1);
          if (point.x - point.startX < 6) {
            change({ ...value, rampNote: '출입문 쪽으로 수레를 더 밀어 보세요.' });
          } else push(applied);
        }} />
      <small>마찰이 없는 모형 · 높이 1 m</small>
    </div>
    <div className="g31-readings"><span>이동 거리 <strong>{visiblePosition} / {ramp.length}m</strong></span>
      {value.forceChecks?.[rampId] && <span>움직인 가장 작은 힘 <strong>{value.forceChecks[rampId]}칸</strong></span>}</div>
    {value.forceChecks?.steep && value.forceChecks?.long && <div className="g31-readings g31-pair" aria-label="두 경사로에서 관찰한 힘">
      <span>가파른 길 <strong>{value.forceChecks.steep}칸</strong></span><span>완만한 길 <strong>{value.forceChecks.long}칸</strong></span>
    </div>}
    <div className="g31-actions g31-actions--end">
      <span>미는 힘 <strong>{gripForce ?? force}칸</strong></span>
      <button type="button" className="button light small" disabled={moving} onClick={() => change({ ...value, rampId: 'steep', travel: {}, force: 3, forceChecks: {}, ready: false, rampNote: '' })}>처음부터</button>
    </div>
    <p className="g31-status" role="status">{loadMessage}</p>
  </div>;
}

const habitats = {
  desert: { name: '사막', animal: '사막여우', clue: '뜨거운 한낮에는 굴에서 쉬어요.' },
  mountain: { name: '바위산', animal: '산양', clue: '발굽으로 바위에 발을 딛어요.' },
  ice: { name: '극지방', animal: '북극여우', clue: '두툼한 털이 몸의 열을 지켜 줘요.' },
};
const terrainZones = ['mountain', 'ice', 'desert'].map((id, i) => ({
  id, label: habitats[id].name, x: 70 + i * 130, y: 145, w: 116, h: 68,
}));

function HabitatLab({ value = {}, change }) {
  const [revision, setRevision] = useState(0);
  const placed = value.scouted ?? [];
  const selected = value.scoutAnimal;

  function place(habitatId, animalId) {
    setRevision((number) => number + 1);
    if (!animalId || placed.includes(animalId)) return;
    if (!habitatId) {
      change({ ...value, scoutAnimal: animalId, scoutNote: `${habitats[animalId].animal}을 옮겼어요. 이 동물이 살기 좋은 곳에 놓아 보세요.` });
      return;
    }
    if (animalId !== habitatId) {
      change({ ...value, scoutNote: '이 동물이 쉬거나 이동하는 데 필요한 장소를 다시 찾아보세요.' });
      return;
    }
    const scouted = [...placed, animalId];
    const ready = scouted.length === Object.keys(habitats).length;
    change({ ...value, scouted, scoutAnimal: null, scoutNote: habitats[habitatId].clue, ready });
  }

  return <div className="g31-lab">
    <PhysicsBench scene3d={habitatScene} label="동물과 서식지 지도" hint="동물을 잡고 사막·바위산·극지방 중 잘 살 수 있는 곳으로 옮겨요."
      resetKey={revision} zones={terrainZones}
      items={Object.entries(habitats).map(([id, animal], index) => {
        const target = terrainZones.find((zone) => zone.id === id);
        const arrived = placed.includes(id);
        return { id, label: animal.animal, x: arrived ? target.x : 70 + index * 130,
          y: arrived ? 134 : 55, w: 85, h: 66, locked: arrived };
      })}
      onGrab={(id) => change({ ...value, scoutAnimal: id, scoutNote: '' })}
      onDrop={(id, zone) => place(zone, id)} />
    <div className="g31-actions g31-actions--end">
      <strong>관찰 기록 {placed.length} / 3</strong>
      <button type="button" className="button light small" onClick={() => {
        setRevision((number) => number + 1);
        change({ ...value, scouted: [], scoutAnimal: null, scoutNote: '', ready: false });
      }}>처음부터</button>
    </div>
    <p className="g31-status" role="status">{value.scoutNote || (selected ? `${habitats[selected].animal}에게 알맞은 장소에 놓아 보세요.` : '동물을 잡아서 어울리는 장소로 옮겨 보세요.')}</p>
  </div>;
}

const leaves = [
  { id: 'A', serrated: false },
  { id: 'B', serrated: true },
  { id: 'C', serrated: false },
  { id: 'D', serrated: true },
];
const leafZones = [
  { id: 'smooth', label: '매끈한 가장자리', x: 102, y: 144, w: 174, h: 68 },
  { id: 'teeth', label: '톱니 모양 가장자리', x: 298, y: 144, w: 174, h: 68 },
];

function LeafLab({ value = {}, change, toolIds = [] }) {
  const [revision, setRevision] = useState(0);
  const sorted = value.leavesSorted ?? {};
  const current = leaves.find((leaf) => leaf.id === value.leafId && !sorted[leaf.id]) ?? leaves.find((leaf) => !sorted[leaf.id]);
  const enlarged = Boolean(value.leafId || toolIds.includes('magnifier'));

  function sort(type, leaf) {
    setRevision((number) => number + 1);
    if (!leaf || sorted[leaf.id]) return;
    if (!type) {
      change({ ...value, leafId: leaf.id, leafNote: '잎을 관찰한 뒤 아래 칸 중 하나에 놓아 보세요.' });
      return;
    }
    if (type !== (leaf.serrated ? 'teeth' : 'smooth')) {
      change({ ...value, leafNote: '잎 가장자리를 한 번 더 눈으로 따라가 보세요.' });
      return;
    }
    const leavesSorted = { ...sorted, [leaf.id]: type };
    const ready = leaves.every(({ id }) => leavesSorted[id]);
    change({ ...value, leavesSorted, leafId: null, ready, leafNote: ready ? '잎 네 장을 한 가지 기준으로 모두 나누었어요.' : `${leaf.id} 잎을 놓았어요. 다음 잎을 관찰해 보세요.` });
  }

  return <div className="g31-lab observation-pair">
    <PhysicsBench scene3d={leafScene} label="잎을 놓는 분류 상자" hint="잎을 잡아 가장자리를 살핀 뒤 어울리는 칸에 놓아요."
      resetKey={revision} zones={leafZones}
      items={leaves.map((leaf, index) => {
        const zone = leafZones.find(({ id }) => id === sorted[leaf.id]);
        return { id: leaf.id, label: `${leaf.id} 잎`,
          x: zone ? zone.x + (index < 2 ? -52 : 52) : 54 + index * 96,
          y: zone ? 143 : 53, w: zone ? 39 : 61, h: zone ? 41 : 60, locked: Boolean(zone), color: '#dcecd6' };
      })}
      onGrab={(id) => change({ ...value, leafId: id, leafNote: '' })}
      onDrop={(id, zone) => sort(zone, leaves.find((leaf) => leaf.id === id))} />
    {current && <figure className="g3-leaf-lens" data-observation-view><div className="g3-stage"><LabScene3D factory={leafLensScene} state={{id:current.id,enlarged}} label={current.id + " 잎의 입체 확대 모형"} /></div><figcaption>{current.id} 잎 확대 보기</figcaption></figure>}
    <div className="g31-actions g31-actions--end">
      <strong>분류한 잎 {Object.keys(sorted).length} / 4</strong>
      <button type="button" className="button light small" onClick={() => {
        setRevision((number) => number + 1);
        change({ ...value, leavesSorted: {}, leafId: null, leafNote: '', leafZoom: false, ready: false });
      }}>처음부터</button>
    </div>
    <p className="g31-status" role="status">{value.leafNote || '잎을 집어 확대된 가장자리를 보고 알맞은 칸에 놓아요.'}</p>
  </div>;
}

const seedCounts = [0, 1, 3, 5];
const waterZones = [
  { id: 'left-dish', label: '1번 씨앗 접시', x: 106, y: 142, w: 166, h: 74 },
  { id: 'right-dish', label: '2번 씨앗 접시', x: 294, y: 142, w: 166, h: 74 },
];

function SeedsLab({ value = {}, change }) {
  const [revision, setRevision] = useState(0);
  const [, refresh] = useState(0);
  const days = observationDays(Date.now(), value.seedStartedAt, value.seedDay);
  const day = Math.floor(days);
  const wateredOn = value.seedWateredOn ?? (value.seedWatered ?? [false, false]).map((wet) => wet ? 0 : null);
  const growthDays = wateredOn.map((start) => start === null ? 0 : Math.max(0, Math.min(Math.floor(days - start + 1e-10), 3)));
  const finished = growthDays.every((age) => age === 3);
  const compared = wateredOn.includes(null) && growthDays.includes(3);
  const resume = !finished && wateredOn.some(start => start !== null) && !Number.isFinite(value.seedStartedAt);
  React.useEffect(() => {
    if (!value.seedStartedAt || finished) return;
    const timer = setInterval(() => refresh(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [value.seedStartedAt, finished]);
  React.useEffect(() => {
    if (resume || (compared && !value.ready)) {
      change({ ...value, seedStartedAt: resume ? Date.now() : value.seedStartedAt,
        ready: Boolean(value.ready || compared), seedNote: '' });
    }
  }, [resume, compared, value, change]);
  let guidance = '한쪽에 물을 주면 관찰 시간이 흘러요. 마른 접시에는 다른 날에 물을 줄 수 있어요.';
  if (finished) guidance = '두 접시의 씨가 모두 싹텄어요. 새로 심어 다른 날에 물을 주고 비교해 보세요.';
  else if (wateredOn.every((start) => start !== null)) guidance = '처음 물을 준 날과 오늘 보이는 싹의 수를 비교해 보세요.';
  else if (value.ready) guidance = '두 접시의 싹 수를 비교해 보세요. 마른 접시에도 물을 주고 변화를 이어서 볼 수 있어요.';

  function nextDay() {
    change({ ...value, seedDay: (value.seedDay ?? 0) + 1, seedNote: '' });
  }

  function soak(zone) {
    setRevision((number) => number + 1);
    if (!zone) {
      change({ ...value, seedNote: '스포이트 끝을 접시 안으로 옮겨 보세요.' });
      return;
    }
    const index = zone === 'left-dish' ? 0 : 1;
    if (wateredOn[index] !== null) {
      change({ ...value, seedNote: `${index + 1}번은 이미 촉촉해요. 하루를 넘겨 관찰해 보세요.` });
      return;
    }
    const next = wateredOn.map((start, i) => i === index ? observationDays(Date.now(), value.seedStartedAt, value.seedDay) : start);
    change({ ...value, seedStartedAt: value.seedStartedAt ?? Date.now(), seedWateredOn: next, seedWatered: next.map((start) => start !== null),
      seedNote: `${day}일차에 ${index + 1}번 접시에 처음 물을 줬어요.` });
  }

  return <div className="g31-lab">
    <div className="g31-readings"><span>같은 콩 씨 5알씩 · 같은 온도</span><strong>{value.seedDay ? `미리 보기 +${value.seedDay}일` : "실시간"} · {formatDays(days)}</strong></div>
    <div className="g3-board">
      <PhysicsBench scene3d={seedsScene} sceneState={{wet:wateredOn.map(s=>s!==null), ages:growthDays}} label="스포이트와 콩 씨 접시" hint="물을 줄 날을 정하고 스포이트를 접시 위에 놓아요."
        resetKey={revision} zones={waterZones} items={[{ id: 'dropper', label: '물 스포이트', x: 200, y: 37, w: 49, h: 64 }]} onDrop={(_, zone) => soak(zone)} />
    </div>
    <div className="g31-readings">
      {wateredOn.map((start, index) => <span key={index}>{index + 1}번 · {start === null ? '마름' : `${Math.floor(start)}일차부터 촉촉함`} · <strong>싹 {seedCounts[growthDays[index]]}개</strong></span>)}
    </div>
    <div className="g31-actions">
      <button className="button primary small" type="button" disabled={finished} onClick={nextDay}>하루 앞당겨 보기 (+24시간)</button>
      <button className="button light small" type="button" onClick={() => change({ ...value, seedWateredOn: [null, null], seedWatered: [false, false], seedDay: 0, seedStartedAt: null, ready: false, seedNote: '' })}>새로 심기</button>
    </div>
    <p>싹이 트는 시점은 씨앗과 환경에 따라 달라요. 여기서는 촉촉한 상태에서 하루마다 관찰한 예를 보여줘요.</p>
    <p className="g31-status" role="status">{value.seedNote || guidance}</p>
  </div>;
}

export const firstGrade3Labs = {
  'g3-1-force/ramp': { title: '화물 경사로', prompt: '미는 힘을 바꾸며 상자를 두 길 모두에서 도착시켜요.', Component: RampLab },
  'g3-1-animals/habitats': { title: '동물이 사는 지도', prompt: '동물을 잡아 몸과 생활 방식이 어울리는 장소로 옮겨요.', Component: HabitatLab },
  'g3-1-plants/leaves': { title: '잎 관찰대', prompt: '잎 네 장을 확대해 보고 가장자리 모양으로 나누어요.', Component: LeafLab },
  'g3-1-life-cycles/seeds': { title: '콩 씨 관찰 접시', prompt: '같은 콩 씨를 두 접시에 놓고 물을 준 쪽과 주지 않은 쪽을 비교해요.', Component: SeedsLab },
};
