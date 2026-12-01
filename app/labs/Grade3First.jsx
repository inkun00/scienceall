import React, { useLayoutEffect, useRef, useState } from 'react';
import { animateRampPush, rampHeight } from '../physics/ramp.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import './grade3-first.css';

function CanvasScene({ label, width, height, paint }) {
  const canvas = useRef(null);

  useLayoutEffect(() => {
    const ctx = canvas.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    paint(ctx);
  }, [height, paint, width]);

  return <canvas ref={canvas} role="img" aria-label={label} width={width} height={height} />;
}

function ellipse(ctx, color, x, y, width, height) {
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.ellipse(x, y, width, height, 0, 0, 2 * Math.PI);
  ctx.fill();
}

function polygon(ctx, color, points) {
  ctx.beginPath();
  ctx.fillStyle = color;
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function line(ctx, color, width, points) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke();
}

const ramps = {
  steep: { label: '짧고 가파른 길', length: 2, color: '#a95828' },
  long: { label: '길고 완만한 길', length: 5, color: '#3e6d57' },
};

function rampLayout(key, position) {
  const { length } = ramps[key];
  const end = 414;
  const ground = 206;
  const pixelsPerMeter = 70;
  const landing = ground - rampHeight * pixelsPerMeter;
  const start = end - Math.sqrt(length ** 2 - rampHeight ** 2) * pixelsPerMeter;
  const delivered = position === length;
  const fraction = position / length;
  const cart = { x: delivered ? end + 18 : start + (end - start) * fraction,
    y: ground + (landing - ground) * fraction, angle: delivered ? 0 : Math.atan2(landing - ground, end - start) };
  return { end, ground, landing, start, cart };
}

function paintRamp(ctx, key, position, ruler, gripForce) {
  const { length, color } = ramps[key];
  const { end, ground, landing, start, cart } = rampLayout(key, position);
  ctx.fillStyle = '#7e9e77';
  ctx.fillRect(0, ground, 540, 26);
  polygon(ctx, '#e2c3a0', [[start, ground], [end, landing], [end, ground]]);
  line(ctx, color, 7, [[start, ground], [end, landing]]);
  ctx.fillStyle = '#536182';
  ctx.fillRect(end, landing - 6, 110, ground - landing + 6);
  ctx.fillStyle = '#6f81a7';
  ctx.fillRect(end + 8, landing + 4, 96, 13);
  ctx.fillStyle = '#e9edc7';
  ctx.fillRect(end + 25, landing - 65, 55, 59);
  ctx.fillStyle = '#516387';
  ctx.fillRect(end + 30, landing - 59, 45, 53);
  if (ruler) {
    for (let i = 0; i <= length; i++) {
      const x = start + (end - start) * i / length;
      const y = ground + (landing - ground) * i / length;
      line(ctx, '#3e4a61', 2, [[x, y + 5], [x + 3, y + 15]]);
    }
  }

  ctx.save();
  ctx.translate(cart.x, cart.y);
  ctx.rotate(cart.angle);
  ctx.fillStyle = '#334165';
  ctx.fillRect(-18, -15, 36, 9);
  ctx.fillStyle = '#f4ae48';
  ctx.fillRect(-13, -38, 26, 23);
  line(ctx, '#a9632a', 2, [[-10, -35], [10, -18]]);
  line(ctx, '#fbe1aa', 2, [[-11, -34], [-11, -20], [11, -20]]);
  ellipse(ctx, '#28344e', -10, -5, 5, 5);
  ellipse(ctx, '#28344e', 10, -5, 5, 5);
  if (gripForce !== null) {
    const tip = 16 + 11 * gripForce;
    line(ctx, '#703916', 5, [[14, -23], [tip, -23]]);
    polygon(ctx, '#703916', [[tip + 3, -23], [tip - 9, -30], [tip - 9, -16]]);
  }
  ctx.restore();
}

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
  const { cart } = rampLayout(rampId, position);
  const cartGrip = { x: (cart.x + Math.sin(cart.angle) * 19) * 400 / 540,
    y: (cart.y - Math.cos(cart.angle) * 19) * 200 / 232 };
  const loadMessage = value.rampNote || '같은 힘으로 두 길에서 먼저 밀어 보면 차이를 알 수 있어요.';

  function forceFromGrip({ x, startX }) {
    const fraction = Math.max(0, Math.min(1, (x - startX - 5) / (376 - startX)));
    return Math.round((1 + fraction * 4) * 10) / 10;
  }

  async function push(applied = force) {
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
      if (!controller.signal.aborted) change({ ...latest.current, rampNote: '모형을 여는 데 문제가 생겼어요. 상자 밀기를 다시 눌러 보세요.' });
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
    <div className="g31-frame g31-frame--ramp">
      <CanvasScene width={540} height={232} label={`${ramp.label}, 화물 상자 ${visiblePosition}미터 이동`}
        paint={(ctx) => paintRamp(ctx, rampId, preview ?? position, toolIds.includes('ruler'), gripForce)} />
      <PhysicsBench label="경사로 위 화물 수레" hint="그림의 수레를 잡고 출입문 쪽으로 밀었다가 놓아요. 멀리 밀면 힘이 커져요."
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
      <span className="g31-scene-tag">마찰이 없는 모형 · 높이 1m</span>
    </div>
    <div className="g31-readings"><span>이동 거리 <strong>{visiblePosition} / {ramp.length}m</strong></span>
      {value.forceChecks?.[rampId] && <span>움직인 가장 작은 힘 <strong>{value.forceChecks[rampId]}칸</strong></span>}</div>
    {value.forceChecks?.steep && value.forceChecks?.long && <div className="g31-readings g31-pair" aria-label="두 경사로에서 관찰한 힘">
      <span>가파른 길 <strong>{value.forceChecks.steep}칸</strong></span><span>완만한 길 <strong>{value.forceChecks.long}칸</strong></span>
    </div>}
    <label className="g31-slider">미는 힘 <strong>{gripForce ?? force}칸</strong>
      <input type="range" min="1" max="5" step="0.1" value={force} disabled={moving || gripForce !== null} onChange={(event) => change({ ...value, force: Number(event.target.value) })} />
    </label>
    <div className="g31-actions">
      <button type="button" className="button primary small" onClick={() => push()} disabled={delivered || moving}>{moving ? '밀고 있어요…' : '상자 밀기'}</button>
      <button type="button" className="button light small" disabled={moving} onClick={() => change({ ...value, rampId: 'steep', travel: {}, force: 3, forceChecks: {}, ready: false, rampNote: '' })}>처음부터</button>
    </div>
    <p className="g31-status" role="status">{loadMessage}</p>
  </div>;
}

const habitats = {
  desert: { name: '사막', animal: '사막여우', sprite: 'fennec', clue: '뜨거운 한낮에는 굴에서 쉬어요.' },
  mountain: { name: '바위산', animal: '산양', sprite: 'goral', clue: '발굽으로 바위에 발을 딛어요.' },
  ice: { name: '극지방', animal: '북극여우', sprite: 'arctic-fox', clue: '두툼한 털이 몸의 열을 지켜 줘요.' },
};
const terrainZones = ['mountain', 'ice', 'desert'].map((id, i) => ({
  id, label: habitats[id].name, x: 70 + i * 130, y: 145, w: 116, h: 68,
}));

function Specimen({ name, alt = '' }) {
  return <img src={`/art/specimens/${name}.webp`} alt={alt} draggable="false" decoding="async" />;
}

function HabitatLab({ value = {}, change }) {
  const placed = value.scouted ?? [];
  const selected = value.scoutAnimal;

  function place(habitatId, animalId = selected) {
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
    <PhysicsBench label="동물과 서식지 지도" hint="동물을 잡고 사막·바위산·극지방 중 잘 살 수 있는 곳으로 옮겨요."
      resetKey={placed.join(',')} zones={terrainZones}
      items={Object.entries(habitats).map(([id, animal], index) => {
        const target = terrainZones.find((zone) => zone.id === id);
        const arrived = placed.includes(id);
        return { id, label: animal.animal, image: `/art/specimens/${animal.sprite}.webp`, x: arrived ? target.x : 70 + index * 130,
          y: arrived ? 140 : 55, w: 76, h: 67, locked: arrived, color: '#d9e8d5' };
      })}
      onGrab={(id) => change({ ...value, scoutAnimal: id, scoutNote: '' })}
      onDrop={(id, zone) => place(zone, id)} />
    <div className="g31-animal-row" aria-label="동물 선택">
      {Object.entries(habitats).map(([key, habitat]) => <button className="g31-animal" type="button" key={key} disabled={placed.includes(key)}
        aria-pressed={selected === key} onClick={() => change({ ...value, scoutAnimal: key, scoutNote: '' })}>
        <Specimen name={habitat.sprite} />
        <span>{habitat.animal}{placed.includes(key) ? ' ✓' : ''}</span>
      </button>)}
    </div>
    <div className="g31-map" aria-label="서식지 선택">
      {['mountain', 'ice', 'desert'].map((key) => {
        const habitat = habitats[key];
        return <button className="g31-terrain" type="button" key={key}
          disabled={!selected || placed.includes(key)} onClick={() => place(key)}>
          <div className="g31-terrain-view" data-habitat={key}>
            {placed.includes(key) && <Specimen name={habitat.sprite} alt={habitat.animal} />}
          </div>
          <span>{habitat.name}{placed.includes(key) ? ' ✓' : ''}</span>
        </button>;
      })}
    </div>
    <div className="g31-actions g31-actions--end">
      <strong>관찰 기록 {placed.length} / 3</strong>
      <button type="button" className="button light small" onClick={() => change({ ...value, scouted: [], scoutAnimal: null, scoutNote: '', ready: false })}>처음부터</button>
    </div>
    <p className="g31-status" role="status">{value.scoutNote || (selected ? `${habitats[selected].animal}에게 알맞은 장소를 골라 보세요.` : '동물을 먼저 고르고 어울리는 장소를 눌러 보세요.')}</p>
  </div>;
}

const leaves = [
  { id: 'A', sprite: 'leaf-smooth-round', serrated: false },
  { id: 'B', sprite: 'leaf-serrated-oval', serrated: true },
  { id: 'C', sprite: 'elliptic', serrated: false },
  { id: 'D', sprite: 'maple', serrated: true },
];
const leafZones = [
  { id: 'smooth', label: '매끈한 가장자리', x: 102, y: 144, w: 174, h: 68 },
  { id: 'teeth', label: '톱니 모양 가장자리', x: 298, y: 144, w: 174, h: 68 },
];

function LeafLab({ value = {}, change, toolIds = [] }) {
  const sorted = value.leavesSorted ?? {};
  const current = leaves.find((leaf) => leaf.id === value.leafId && !sorted[leaf.id]) ?? leaves.find((leaf) => !sorted[leaf.id]);
  const enlarged = Boolean(value.leafZoom || toolIds.includes('magnifier'));

  function sort(type, leaf = current) {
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

  return <div className="g31-lab">
    <PhysicsBench label="잎을 놓는 분류 상자" hint="잎을 잡아 가장자리를 살핀 뒤 어울리는 칸에 놓아요."
      resetKey={Object.keys(sorted).sort().join(',')} zones={leafZones}
      items={leaves.map((leaf, index) => {
        const zone = leafZones.find(({ id }) => id === sorted[leaf.id]);
        return { id: leaf.id, label: `${leaf.id} 잎`, image: `/art/specimens/${leaf.sprite}.webp`,
          x: zone ? zone.x + (index - 1.5) * 30 : 54 + index * 96,
          y: zone ? 143 : 53, w: zone ? 39 : 61, h: zone ? 41 : 60, locked: Boolean(zone), color: '#dcecd6' };
      })}
      onGrab={(id) => change({ ...value, leafId: id, leafNote: '' })}
      onDrop={(id, zone) => sort(zone, leaves.find((leaf) => leaf.id === id))} />
    <div className="g31-leaf-row" aria-label="관찰할 잎">
      {leaves.map((leaf) => <button type="button" key={leaf.id} disabled={Boolean(sorted[leaf.id])} aria-pressed={current?.id === leaf.id}
        onClick={() => change({ ...value, leafId: leaf.id, leafNote: '' })}>
        <Specimen name={leaf.sprite} />
        {leaf.id}{sorted[leaf.id] ? ' ✓' : ''}
      </button>)}
    </div>
    {current && <div className="g31-frame g31-specimen" data-enlarged={enlarged}>
      <Specimen name={current.sprite} alt={`${current.id} 잎은 가장자리가 ${current.serrated ? '작은 톱니 모양' : '매끈한 곡선'}입니다.`} />
      <button type="button" className="button light small g31-enlarge" aria-pressed={enlarged}
        disabled={toolIds.includes('magnifier')} onClick={() => change({ ...value, leafZoom: !enlarged })}>{enlarged ? '확대됨' : '잎 확대'}</button>
    </div>}
    <div className="g31-controls g31-controls--two g31-sort">
      {[['smooth', '매끈한 가장자리'], ['teeth', '톱니 모양 가장자리']].map(([type, label]) => <button type="button" key={type}
        disabled={!current} onClick={() => sort(type)}>
        <span className={`g31-edge g31-edge--${type}`} aria-hidden="true" />
        <strong>{label}</strong>
        <span className="g31-sorted-leaves">
          {leaves.some(({ id }) => sorted[id] === type)
            ? leaves.filter(({ id }) => sorted[id] === type).map(({ id, sprite }) => <Specimen key={id} name={sprite} alt={`${id} 잎`} />)
            : '아직 없음'}
        </span>
      </button>)}
    </div>
    <div className="g31-actions g31-actions--end">
      <strong>분류한 잎 {Object.keys(sorted).length} / 4</strong>
      <button type="button" className="button light small" onClick={() => change({ ...value, leavesSorted: {}, leafId: null, leafNote: '', leafZoom: false, ready: false })}>처음부터</button>
    </div>
    <p className="g31-status" role="status">{value.leafNote || '확대해서 본 잎의 가장자리에 맞는 칸을 골라 보세요.'}</p>
  </div>;
}

const seeds = [[75, 61], [130, 48], [181, 70], [88, 110], [149, 109]];
const seedCounts = [0, 1, 3, 5];
const waterZones = [
  { id: 'left-dish', label: '1번 씨앗 접시', x: 106, y: 142, w: 166, h: 74 },
  { id: 'right-dish', label: '2번 씨앗 접시', x: 294, y: 142, w: 166, h: 74 },
];

function paintDish(ctx, wet, day) {
  ellipse(ctx, '#b8c9d8', 130, 89, 109, 68);
  ellipse(ctx, '#f0f6f9', 130, 84, 104, 66);
  ellipse(ctx, wet ? '#a8dfe5' : '#f2e3c4', 130, 84, 94, 58);
  ellipse(ctx, wet ? '#d0edf0' : '#f9edd5', 130, 79, 85, 50);
  const count = wet ? seedCounts[day] : 0;
  seeds.forEach(([x, y], index) => {
    if (index < count) line(ctx, '#638756', 3, [[x + 4, y + 2], [x + 10, y + 5], [x + 13, y + 13], [x + 18, y + 10 + day * 5]]);
    ellipse(ctx, '#9e6338', x, y, 9, 7);
    ellipse(ctx, '#b9824b', x - 1, y - 1, 7.3, 5.3);
    if (index < count) ellipse(ctx, '#e5eb8d', x + 5, y, 4, 3.3);
  });
  if (wet) {
    ellipse(ctx, '#73bdc9', 55, 83, 4, 3);
    ellipse(ctx, '#73bdc9', 185, 109, 4, 3);
    ellipse(ctx, '#73bdc9', 108, 130, 4, 3);
  }
}

function SeedsLab({ value = {}, change }) {
  const day = value.seedDay ?? 0;
  const watered = value.seedWatered ?? [false, false];
  const fair = watered[0] !== watered[1];

  function nextDay() {
    if (day >= 3) return;
    change({ ...value, seedDay: day + 1, ready: fair && day + 1 === 3, seedNote: '' });
  }

  function soak(index, wet) {
    if (day > 0) return;
    change({ ...value, seedWatered: watered.map((previous, i) => index === i ? wet : previous), ready: false,
      seedNote: `${index + 1}번 접시의 종이가 ${wet ? '촉촉해졌어요.' : '마른 상태가 됐어요.'}` });
  }

  return <div className="g31-lab">
    <div className="g31-readings"><span>같은 콩 씨 5알씩 · 같은 온도</span><strong>가상 관찰 {day}일차</strong></div>
    {day === 0 && <PhysicsBench label="씨앗 접시에 물 더하기" hint="물방울을 접시 한쪽에 옮겨 놓으면 그쪽 종이가 촉촉해져요."
      zones={waterZones} items={[{ id: 'water', label: '물', x: 200, y: 50, w: 47, h: 47, shape: 'circle', color: '#9ed7eb' }]}
      onDrop={(_, zone) => {
        if (zone) soak(zone === 'left-dish' ? 0 : 1, true);
        else change({ ...value, seedNote: '물방울이 접시 밖에 있어요. 촉촉해지는 쪽을 보려면 접시 안에 놓아 보세요.' });
      }} />}
    <div className="g31-dishes">
      {watered.map((wet, index) => <div className="g31-dish" key={index}>
        <CanvasScene width={260} height={166} label={`${index + 1}번 접시, ${wet ? '촉촉함' : '마름'}, 싹 ${wet ? seedCounts[day] : 0}개`}
          paint={(ctx) => paintDish(ctx, wet, day)} />
        <span>{index + 1}번 · {wet ? '촉촉한 종이' : '마른 종이'}</span>
        <strong>싹 {wet ? seedCounts[day] : 0}개</strong>
        <button className="button light small" type="button" aria-pressed={wet} disabled={day > 0}
          onClick={() => soak(index, !wet)}>
          {wet ? '마른 종이로 바꾸기' : '물 주기'}
        </button>
      </div>)}
    </div>
    <div className="g31-actions">
      <button className="button primary small" type="button" disabled={day === 3} onClick={nextDay}>하루 지나기</button>
      <button className="button light small" type="button" onClick={() => change({ ...value, seedWatered: [false, false], seedDay: 0, ready: false, seedNote: '' })}>새로 심기</button>
    </div>
    <p className="g31-status" role="status">{day === 3
      ? fair ? '관찰을 마쳤어요. 두 접시에서 싹이 튼 수를 비교해 보세요.' : '두 접시의 물 조건이 같아요. 새로 심어 한쪽에만 물을 주고 비교해 보세요.'
      : day === 0 ? value.seedNote || '한쪽만 촉촉하게 만들고 날짜를 넘기면 물의 영향을 볼 수 있어요.' : `${day}일이 지났어요. 앞으로 어떤 변화가 생길지 살펴보세요.`}</p>
  </div>;
}

export const firstGrade3Labs = {
  'g3-1-force/ramp': { title: '화물 경사로', prompt: '미는 힘을 바꾸며 상자를 두 길 모두에서 도착시켜요.', Component: RampLab },
  'g3-1-animals/habitats': { title: '동물이 사는 지도', prompt: '동물을 고르고, 몸과 생활 방식이 어울리는 장소로 보내요.', Component: HabitatLab },
  'g3-1-plants/leaves': { title: '잎 관찰대', prompt: '잎 네 장을 확대해 보고 가장자리 모양으로 나누어요.', Component: LeafLab },
  'g3-1-life-cycles/seeds': { title: '콩 씨 관찰 접시', prompt: '같은 콩 씨를 두 접시에 놓고 물을 준 쪽과 주지 않은 쪽을 비교해요.', Component: SeedsLab },
};
