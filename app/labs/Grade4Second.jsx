import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { floodedAt, lunarIllumination } from '../physics/phenomena.js';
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
  return (Math.atan2(dy, dx) * 4 / Math.PI + 8) % 8;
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
  return <canvas ref={ref} width="216" height="216" className="moon-disc" role="img" aria-label={`${phaseNames[Math.round(phase) % 8]}, 밝은 면 약 ${Math.round(lunarIllumination(phase) * 100)}%`} />;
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
          change({ ...value, phase: Math.round(findPhase(position, committed)) % 8 });
        }} />
    </div>
    <div className="moon-observatory">
      <MoonDisc phase={phase} />
      <div className="moon-caption"><span>지구에서 보면</span><strong>{phaseNames[Math.round(phase) % 8]}</strong><span>밝은 면 약 {Math.round(lunarIllumination(phase) * 100)}%</span></div>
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
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const clearance = 3 + Math.min(Math.max(22, width * .08) / Math.abs(dx), Math.max(22, height * .14) / Math.abs(dy));
        const tipX = bx - clearance * dx;
        const tipY = by - clearance * dy;
        context.beginPath();
        context.moveTo(ax + clearance * dx, ay + clearance * dy);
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
  id, label: actor.name, x: actor.x * 4, y: actor.y * 2, image: `/art/specimens/${id}.webp`,
}));
const foodChains = [['grass', 'grasshopper', 'frog', 'snake'], ['grass', 'grasshopper', 'sparrow']];
const linksIn = (path) => path.slice(1).map((id, index) => [path[index], id]);
const edgeKey = ([from, to]) => `${from}/${to}`;

function targetActor(origin, { x, y }) {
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
  const [link, setLink] = useState(null);
  const [keyboardSource, setKeyboardSource] = useState(null);
  const board = useRef(null);
  const held = useRef(null);
  const connections = new Map(
    (value.edges ?? [...(value.complete ?? []), value.active ?? []].flatMap(linksIn))
      .map((edge) => [edgeKey(edge), edge]),
  );
  function connect(from, id) {
    if (!id) return;
    if (!pond[from].to.includes(id)) {
      change({ ...value, message: '화살표의 출발점에 있는 생물을 도착점의 생물이 먹는지 확인해요.', checks: (value.checks ?? 0) + 1 });
      return;
    }
    connections.set(edgeKey([from, id]), [from, id]);
    const complete = foodChains.filter((chain) => linksIn(chain).every((edge) => connections.has(edgeKey(edge))));
    change({ ...value, edges: [...connections.values()], complete, active: [], ready: complete.length === 2,
      message: complete.length === 2 ? '두 먹이사슬이 메뚜기에서 갈라져 하나의 먹이그물이 됐어요.' : '먹이가 되는 생물과 그 생물을 먹는 생물을 더 찾아 이어 보세요.' });
  }

  function point(event) {
    const { x, y, width, height } = board.current.getBoundingClientRect();
    return { x: (event.clientX - x) * 400 / width, y: (event.clientY - y) * 200 / height };
  }

  function release(event, from, cancelled = false) {
    if (held.current !== event.pointerId) return;
    held.current = null;
    setLink(null);
    if (!cancelled) connect(from, targetActor(from, point(event)));
  }

  return <>
    <div className="pond-map" ref={board} role="group" aria-label="연못 생물의 먹이 연결 지도">
      <PondLines edges={[...connections.values()]} link={link} />
      {pondItems.map((actor) => <button key={actor.id} type="button" className="pond-actor"
        style={{ left: `${actor.x / 4}%`, top: `${actor.y / 2}%` }}
        aria-pressed={keyboardSource === actor.id || link?.from === actor.id}
        onPointerDown={(event) => {
          if (event.button !== 0 || held.current !== null) return;
          held.current = event.pointerId;
          setKeyboardSource(null);
          event.currentTarget.setPointerCapture(event.pointerId);
          setLink({ from: actor.id, ...point(event) });
        }}
        onPointerMove={(event) => {
          if (held.current === event.pointerId) setLink({ from: actor.id, ...point(event) });
        }}
        onPointerUp={(event) => release(event, actor.id)}
        onLostPointerCapture={(event) => release(event, actor.id, true)}
        onPointerCancel={(event) => release(event, actor.id, true)}
        onClick={(event) => {
          if (event.detail !== 0) return;
          if (keyboardSource && keyboardSource !== actor.id) connect(keyboardSource, actor.id);
          setKeyboardSource(keyboardSource ? null : actor.id);
        }}>
        <img src={actor.image} alt="" draggable="false" />
        <span>{actor.label}</span>
      </button>)}
    </div>
    <p className="quiet-text" role="status">{value.message || '먹이가 되는 생물을 잡아 그 생물을 먹는 쪽으로 끌어 화살표를 이어요.'}
      <span className="visually-hidden"> 키보드에서는 화살표의 시작과 끝에서 차례로 Enter를 눌러요.</span>
    </p>
    <div className="lab-actions"><button type="button" className="button light small" disabled={!connections.size} onClick={() => {
      setLink(null);
      setKeyboardSource(null);
      change({ ...value, edges: [], active: [], complete: [], message: '', ready: false });
    }}><Icon name="reset" size={16} /> 연결 다시 하기</button></div>
  </>;
}

const shoreLevels = [0, 6, 14];
const pointElevations = [3, 12];
const shoreBaseline = 179;
const shoreScale = 8.8;

function waterLevel(y) {
  return Math.max(0, Math.min(14, Math.round((shoreBaseline - y) / shoreScale)));
}

const waterKnobY = (level) => shoreBaseline - level * shoreScale;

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
      <div className="shore-water" style={{ height: `${(200 - waterKnobY(level)) / 2}%` }} />
      <div className="shore-tide-staff">{shoreLevels.map((height) =>
        <span key={height} style={{ top: `${waterKnobY(height) / 2}%` }}>{height} cm</span>
      )}</div>
      <span className="shore-reading">물 높이 {level} cm</span>
      </div>
      <PhysicsBench label="수면 표시를 움직이는 해안 모형"
        hint="수면의 주황색 부표를 들어 올리거나 내리면서 산책로와 회관을 관찰해요."
        items={[{ id: 'buoy', label: '수면 부표', x: 83, y: waterKnobY(committed), w: 58, h: 40,
          content: <span className="shore-buoy"><i /></span> }]}
        resetKey={`${committed}/${shift}`}
        onCancel={() => setPreview(null)}
        onMove={(id, { y }) => { if (id === 'buoy') setPreview(waterLevel(y)); }}
        onDrop={(id, _, { y }) => {
          if (id !== 'buoy') return;
          setPreview(null);
          setShift((count) => count + 1);
          change({ ...value, level: waterLevel(y) });
        }} />
    </div>
    <button type="button" className="button primary small" disabled={preview !== null || !shoreLevels.includes(level) || recorded.includes(level)} onClick={() => {
      const next = [...recorded, level];
      change({ ...value, recorded: next, ready: shoreLevels.every((height) => next.includes(height)) });
    }}><Icon name="notebook" size={16} /> 잠긴 곳 기록</button>
    <div className="shore-log" aria-live="polite">{recorded.map((height) => {
      const status = floodedAt(height, pointElevations);
      return <span key={height}>{height} cm · {status[1] ? '산책로와 회관' : status[0] ? '산책로' : '잠긴 곳 없음'}</span>;
    })}</div>
  </>;
}

export const secondGrade4Labs = {
  'g4-2-night-sky/moon-calendar': { title: '달 관찰 달력', prompt: '달 모형을 지구 둘레로 옮겨 지구에서 보이는 달 모습을 관찰하고 대표 모습 다섯 개를 기록하세요.', Component: MoonLab },
  'g4-2-ecosystems/pond-food-web': { title: '연못 먹이그물', prompt: '먹이가 되는 생물을 그 생물을 먹는 쪽으로 끌어 두 먹이사슬을 이으세요.', Component: FoodWebLab },
  'g4-2-climate-change/rising-sea': { title: '해안 마을 물 높이 실험', prompt: '수면 부표를 위아래로 옮겨 산책로와 마을회관이 언제 잠기는지 기록하세요.', Component: ShoreLab },
};
