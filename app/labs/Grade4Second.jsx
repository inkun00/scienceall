import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { floodedAt, lunarIllumination, pneumaticLift } from '../physics/phenomena.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import './grade4-second.css';

const phaseNames = ['삭', '초승달', '상현달', '차오르는 달', '보름달', '기우는 달', '하현달', '그믐달'];
const majorPhases = [1, 2, 4, 6, 7];
const orbitCenter = { x: 200, y: 100 };

function orbitalPosition(phase) {
  const angle = phase * Math.PI / 4;
  return { x: orbitCenter.x - 125 * Math.cos(angle), y: orbitCenter.y - 68 * Math.sin(angle) };
}

function findPhase({ x, y }, previous) {
  const dx = (orbitCenter.x - x) / 125;
  const dy = (orbitCenter.y - y) / 68;
  if (Math.hypot(dx, dy) < .29) return previous;
  return (Math.round(Math.atan2(dy, dx) * 4 / Math.PI) + 8) % 8;
}

function moonTexture(x, y) {
  const basins = [[-.36, -.24, .26], [.13, -.3, .3], [.35, .26, .23], [-.26, .23, .27], [.63, -.03, .14]];
  let shade = 0;
  for (const [cx, cy, radius] of basins) shade -= 32 * Math.max(0, 1 - Math.hypot(x - cx, y - cy) / radius);
  return shade + 8 * Math.sin(x * 47 + y * 23) * Math.cos(x * 23 - y * 57);
}

function MoonDisc({ phase }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    const size = canvas.width;
    const image = context.createImageData(size, size);
    const angle = phase * Math.PI / 4;
    const radius = size / 2 - 2;
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const x = (col + .5 - size / 2) / radius;
        const y = (row + .5 - size / 2) / radius;
        const radiusSquared = x * x + y * y;
        if (radiusSquared > 1) continue;
        const z = Math.sqrt(1 - radiusSquared);
        const sunlight = x * Math.sin(angle) - z * Math.cos(angle);
        const gray = sunlight > 0 ? 200 + 48 * Math.sqrt(sunlight) + moonTexture(x, y) : 28 + 10 * z;
        const pos = (row * size + col) * 4;
        image.data.set([gray, gray, sunlight > 0 ? gray - 9 : gray + 14, 255], pos);
      }
    }
    context.putImageData(image, 0, 0);
  }, [phase]);
  return <canvas ref={ref} width="216" height="216" className="moon-disc" role="img" aria-label={`${phaseNames[phase]}, 밝은 면 약 ${Math.round(lunarIllumination(phase) * 100)}%`} />;
}

function MoonLab({ value = {}, change }) {
  const committed = value.phase ?? 1;
  const [preview, setPreview] = useState(null);
  const [shift, setShift] = useState(0);
  const phase = preview ?? committed;
  const recorded = value.recorded ?? [];
  return <>
    <div className="moon-orbit">
      <div className="moon-orbit-drawing" aria-hidden="true">
        <div className="moon-path" />
        <span className="moon-sunlight">햇빛 →</span>
        {Array.from({ length: 8 }, (_, index) => {
          const { x, y } = orbitalPosition(index);
          return <i className="moon-orbit-point" key={index} style={{ left: `${x / 4}%`, top: `${y / 2}%` }} />;
        })}
      </div>
      <PhysicsBench label="달을 옮기는 지구 둘레 궤도" resetKey={`${committed}/${shift}`}
        items={[
          { id: 'earth', label: '지구', ...orbitCenter, w: 50, h: 50, shape: 'circle', color: '#8ed2ef', locked: true },
          { id: 'moon', label: '달', ...orbitalPosition(committed), w: 45, h: 45, shape: 'circle', color: '#f6e4a5' },
        ]}
        zones={[]}
        onCancel={() => setPreview(null)}
        onMove={(id, position) => { if (id === 'moon') setPreview(findPhase(position, committed)); }}
        onDrop={(id, _, position) => {
          if (id !== 'moon') return;
          setPreview(null);
          setShift((count) => count + 1);
          change({ ...value, phase: findPhase(position, committed) });
        }} />
    </div>
    <div className="moon-observatory">
      <MoonDisc phase={phase} />
      <div className="moon-caption"><span>지구에서 보면</span><strong>{phaseNames[phase]}</strong><span>밝은 면 약 {Math.round(lunarIllumination(phase) * 100)}%</span></div>
    </div>
    <div className="lab-actions"><button type="button" className="button primary small" disabled={preview !== null || !majorPhases.includes(phase) || recorded.includes(phase)} onClick={() => {
      const next = [...recorded, phase];
      change({ ...value, recorded: next, ready: majorPhases.every((name) => next.includes(name)) });
    }}><Icon name="notebook" size={17} /> 달 모습 기록</button></div>
    <div className="moon-stamps" aria-label="기록할 대표 모습">{majorPhases.map((n) => <span data-current={phase === n} key={n}>
      {recorded.includes(n) ? <Icon name="check" size={14} /> : <span className={`phase-dot phase-${n}`} aria-hidden="true" />}{phaseNames[n]}
    </span>)}</div>
    <p className="quiet-text" role="status">대표 모습 {recorded.length} / {majorPhases.length} 기록</p>
  </>;
}

const pond = {
  grass: { name: '풀', x: 11, y: 57, to: ['grasshopper'] },
  grasshopper: { name: '메뚜기', x: 37, y: 57, to: ['frog', 'sparrow'] },
  frog: { name: '개구리', x: 64, y: 28, to: ['snake'] },
  snake: { name: '뱀', x: 88, y: 28, to: [] },
  sparrow: { name: '작은 새', x: 79, y: 76, to: [] },
};

function PondLines({ edges, link }) {
  const ref = useRef(null);
  const redraw = useRef(null);
  const latest = useRef({ edges, link });
  useLayoutEffect(() => {
    latest.current = { edges, link };
    redraw.current?.();
  }, [edges, link]);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    function draw() {
      const { edges, link } = latest.current;
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(bounds.width));
      const height = Math.max(1, Math.round(bounds.height));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.strokeStyle = '#fff29a';
      context.fillStyle = '#fff29a';
      context.lineWidth = 3;
      context.lineCap = 'round';
      for (const [a, b] of edges) {
        const start = pond[a];
        const end = pond[b];
        const ax = start.x * canvas.width / 100;
        const ay = start.y * canvas.height / 100;
        const bx = end.x * canvas.width / 100;
        const by = end.y * canvas.height / 100;
        const angle = Math.atan2(by - ay, bx - ax);
        const tipX = bx - 23 * Math.cos(angle);
        const tipY = by - 23 * Math.sin(angle);
        context.beginPath();
        context.moveTo(ax + 23 * Math.cos(angle), ay + 23 * Math.sin(angle));
        context.lineTo(tipX, tipY);
        context.stroke();
        context.beginPath();
        context.moveTo(tipX, tipY);
        context.lineTo(tipX - 9 * Math.cos(angle - .55), tipY - 9 * Math.sin(angle - .55));
        context.lineTo(tipX - 9 * Math.cos(angle + .55), tipY - 9 * Math.sin(angle + .55));
        context.closePath();
        context.fill();
      }
      if (link) {
        const origin = pond[link.from];
        context.strokeStyle = '#dff9d8';
        context.setLineDash([5, 5]);
        context.beginPath();
        context.moveTo(origin.x * canvas.width / 100, origin.y * canvas.height / 100);
        context.lineTo(link.x * canvas.width / 400, link.y * canvas.height / 200);
        context.stroke();
        context.setLineDash([]);
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    redraw.current = draw;
    draw();
    return () => {
      redraw.current = null;
      observer.disconnect();
    };
  }, []);
  return <canvas className="pond-lines" aria-hidden="true" ref={ref} />;
}

const pondItems = Object.entries(pond).map(([id, actor]) => ({
  id, label: actor.name, x: actor.x * 4, y: actor.y * 2, w: 62, h: 47, image: `/art/specimens/${id}.webp`, color: '#eef8e8',
}));
const pondZones = pondItems.map(({ id, label, x, y }) => ({ id, label, x, y, w: 67, h: 55 }));

function targetActor(origin, zone, { x, y }) {
  if (zone && zone !== origin) return zone;
  let bestDistance = 1;
  let target = null;
  for (const actor of pondItems) {
    if (actor.id === origin) continue;
    const distance = Math.hypot((actor.x - x) / 72, (actor.y - y) / 53);
    if (distance < bestDistance) {
      bestDistance = distance;
      target = actor.id;
    }
  }
  return target;
}

function FoodWebLab({ value = {}, change }) {
  const active = value.active ?? [];
  const complete = value.complete ?? [];
  const [link, setLink] = useState(null);
  const [shift, setShift] = useState(0);
  const connected = [...complete, active].flatMap((path) => path.slice(1).map((id, i) => [path[i], id]));
  function connect(from, zone, position) {
    setLink(null);
    setShift((count) => count + 1);
    const id = targetActor(from, zone, position);
    if (!id || complete.length === 2) return;
    const source = active.at(-1) ?? 'grass';
    if (from !== source || !pond[source].to.includes(id)) {
      change({ ...value, message: from !== source ? `${pond[source].name}에서 연결을 이어 가요.` : '먼저 고른 생물이 나중에 고른 생물의 먹이가 되는지 확인해요.', checks: (value.checks ?? 0) + 1 });
      return;
    }
    const path = [...(active.length ? active : ['grass']), id];
    if (pond[id].to.length) { change({ ...value, active: path, message: `${pond[id].name}에서 그 생물을 먹는 쪽으로 연결해요.` }); return; }
    const branch = complete.some((record) => record.at(-1) === id) ? complete : [...complete, path];
    change({ ...value, complete: branch, active: [], ready: branch.length === 2,
      message: branch.length === 2 ? '두 먹이사슬이 메뚜기에서 갈라져 하나의 먹이그물이 됐어요.' : '먹이사슬 하나를 만들었어요. 풀에서 시작해 다른 길도 찾아요.' });
  }
  return <>
    <div className="pond-map" data-origin={complete.length < 2 ? active.at(-1) ?? 'grass' : undefined}><PondLines edges={connected} link={link} />
      <PhysicsBench label="연못 생물의 먹이 연결 지도" items={complete.length < 2 ? pondItems : pondItems.map((actor) => ({ ...actor, locked: true }))} zones={pondZones} resetKey={shift}
        onGrab={(from) => { const actor = pond[from]; setLink({ from, x: actor.x * 4, y: actor.y * 2 }); }}
        onMove={(from, { x, y }) => setLink({ from, x, y })} onCancel={() => setLink(null)} onDrop={connect} />
    </div>
    <p className="quiet-text" role="status">{value.message || '풀을 먹는 생물 쪽으로 풀을 끌어 첫 번째 연결을 만들어요.'}</p>
    <div className="lab-actions"><button type="button" className="button light small" disabled={!active.length && !complete.length} onClick={() => {
      setLink(null);
      setShift((count) => count + 1);
      change({ ...value, active: [], complete: [], message: '', ready: false });
    }}><Icon name="reset" size={16} /> 연결 다시 하기</button></div>
  </>;
}

const shoreLevels = [0, 6, 14];
const pointElevations = [3, 12];
const shoreBaseline = 194;
const shoreScale = 9.4;

function waterLevel(y) {
  return Math.max(0, Math.min(14, Math.round((shoreBaseline - y) / shoreScale)));
}

const waterKnobY = (level) => Math.min(177, shoreBaseline - level * shoreScale);

function ShoreLab({ value = {}, change }) {
  const [preview, setPreview] = useState(null);
  const [shift, setShift] = useState(0);
  const committed = value.level ?? 0;
  const level = preview ?? committed;
  const recorded = value.recorded ?? [];
  const flooded = floodedAt(level, pointElevations);
  return <>
    <div className="shore-model">
      <div className="shore-drawing" role="img" aria-label={`모형 물 높이 ${level} cm. ${flooded[0] ? '산책로 잠김' : '산책로 드러남'}, ${flooded[1] ? '마을회관 잠김' : '마을회관 드러남'}`}>
      <div className="shore-land" />
      <div className="shore-building" />
      <span className={`shore-marker low ${flooded[0] ? 'submerged' : ''}`}><i />산책로 · 3 cm</span>
      <span className={`shore-marker high ${flooded[1] ? 'submerged' : ''}`}><i />회관 · 12 cm</span>
      <div className="shore-water" style={{ height: `${3 + level * 4.7}%` }} />
      <span className="shore-reading">물 높이 {level} cm</span>
      </div>
      <PhysicsBench label="수면 표시를 움직이는 해안 모형"
        items={[{ id: 'buoy', label: '수면', x: 83, y: waterKnobY(committed), w: 58, h: 40, color: '#d7f6ff' }]}
        zones={shoreLevels.map((n) => ({ id: `water-${n}`, label: `${n} cm`, x: 83, y: waterKnobY(n), w: 90, h: 42 }))}
        resetKey={`${committed}/${shift}`}
        onCancel={() => setPreview(null)}
        onMove={(id, { y }) => { if (id === 'buoy') setPreview(waterLevel(y)); }}
        onDrop={(id, zone, { y }) => {
          if (id !== 'buoy') return;
          const next = zone ? Number(zone.slice(6)) : shoreLevels.reduce((nearest, n) =>
            Math.abs(waterLevel(y) - n) < Math.abs(waterLevel(y) - nearest) ? n : nearest);
          setPreview(null);
          setShift((count) => count + 1);
          change({ ...value, level: next });
        }} />
    </div>
    <button type="button" className="button primary small" disabled={preview !== null || recorded.includes(level)} onClick={() => {
      const next = [...recorded, level];
      change({ ...value, recorded: next, ready: shoreLevels.every((height) => next.includes(height)) });
    }}><Icon name="notebook" size={16} /> 잠긴 곳 기록</button>
    <div className="shore-log" aria-live="polite">{recorded.map((height) => {
      const status = floodedAt(height, pointElevations);
      return <span key={height}>{height} cm · {status[1] ? '산책로와 회관' : status[0] ? '산책로' : '잠긴 곳 없음'}</span>;
    })}</div>
  </>;
}

function PneumaticLab({ value, change, toolIds }) {
  const sealed = value.sealed ?? false;
  const displacement = value.displacement ?? 0;
  const load = value.load ?? 5;
  const trials = value.trials ?? [];
  const { height, pressure } = pneumaticLift({ sealed, displacement, load });
  function record() {
    const state = `${sealed ? 'closed' : 'open'}/${height > .1 ? 'lift' : 'stay'}`;
    const next = [...new Set([...trials, state])];
    change({ ...value, trials: next, ready: next.includes('open/stay') && next.includes('closed/lift') });
  }
  return <>
    <div className={`air-machine ${sealed ? 'sealed' : ''}`} aria-label={`공기 관 ${sealed ? '연결됨' : '열림'}, 받침대 높이 ${height.toFixed(1)} cm`} role="img" style={{ '--input': `${displacement * 2.4}%`, '--output': `${height * 8}%` }}>
      <div className="air-column input"><div className="air-pin" /></div><div className="air-pipe" /><div className="air-column output"><div className="air-pin"><i className={load === 10 ? 'heavy' : ''} /></div></div>
      <div className="air-machine-label"><span>미는 쪽</span><span>짐 받침대</span></div>
    </div>
    <div className="segments-row"><button type="button" aria-pressed={sealed} onClick={() => change({ ...value, sealed: !sealed })}>{sealed ? '공기 빠지는 구멍 열기' : '공기 빠지는 구멍 막기'}</button><button type="button" aria-pressed={load === 10} onClick={() => change({ ...value, load: load === 5 ? 10 : 5 })}>{load === 5 ? '무거운 짐 싣기' : '가벼운 짐 싣기'}</button></div>
    <label className="lab-slider"><span>피스톤 밀기</span><input type="range" min="0" max="22" value={displacement} onChange={(event) => change({ ...value, displacement: Number(event.target.value) })} /></label>
    <div className="lab-actions"><button type="button" className="button primary small" onClick={record}><Icon name="notebook" size={16} /> 움직임 기록</button><span>받침대 {height.toFixed(1)} cm</span></div>
    {toolIds.includes('pressure') && <p className="instrument-reading">압력계 {Math.round(pressure)} kPa</p>}
    <p className="quiet-text" role="status">{value.ready ? '관이 열린 경우와 닫힌 경우를 비교했어요.' : '관을 열었을 때와 닫았을 때, 피스톤을 밀어 비교해요.'}</p>
  </>;
}

export const secondGrade4Labs = {
  'g4-2-night-sky/moon-calendar': { title: '달 관찰 달력', prompt: '달 모형을 지구 둘레로 옮겨 지구에서 보이는 달 모습을 관찰하고 대표 모습 다섯 개를 기록하세요.', Component: MoonLab },
  'g4-2-ecosystems/pond-food-web': { title: '연못 먹이그물', prompt: '먹이가 되는 생물을 그 생물을 먹는 쪽으로 끌어 두 먹이사슬을 이으세요.', Component: FoodWebLab },
  'g4-2-gases/air-powered-device': { title: '공기로 짐 올리기', prompt: '공기가 빠져나가는 경우와 갇힌 경우, 피스톤을 밀어 받침대가 움직이는지 비교하세요.', Component: PneumaticLab },
  'g4-2-climate-change/rising-sea': { title: '해안 마을 물 높이 실험', prompt: '수면 표식을 위아래로 옮겨 산책로와 마을회관이 언제 잠기는지 기록하세요.', Component: ShoreLab },
};
