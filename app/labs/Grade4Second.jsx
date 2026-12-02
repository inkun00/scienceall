import React, { useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { floodedAt, lunarIllumination } from '../physics/phenomena.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { LabScene3D } from './LabScene3D.jsx';
import { foodWebScene, lunarViewScene, orbitScene, shoreScene } from './grade4NatureScenes.js';
import './grade4-second.css';
import './observation-pair.css';

const phaseNames = ['삭', '초승달', '상현달', '차오르는 달', '보름달', '기우는 달', '하현달', '그믐달'];
const majorPhases = [1, 2, 4, 6, 7];
const orbitCenter = { x: 200, y: 100 };
const orbitDegrees = (phase) => Math.round(phase * 45) % 360;
const brightPercent = (phase) => Math.round(lunarIllumination(phase) * 100);

function markedPhase(phase) {
  const nearest = Math.round(phase);
  return Math.abs(phase - nearest) <= .16 ? nearest % 8 : null;
}

function phaseLabel(phase) {
  const mark = markedPhase(phase);
  if (mark !== null) return phaseNames[mark];
  return `${phaseNames[Math.floor(phase)]}에서 ${phaseNames[Math.ceil(phase) % 8]}로`;
}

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

function MoonLab({ value = {}, change }) {
  const committed = value.phase ?? 1;
  const [preview, setPreview] = useState(null);
  const [shift, setShift] = useState(0);
  const phase = preview ?? committed;
  const recorded = value.recorded ?? [];
  const covered = new Set(recorded.map(markedPhase));
  const duplicate = recorded.some((sample) => orbitDegrees(sample) === orbitDegrees(phase));
  return <div className="g4-lab observation-pair">
    <div className="grade4-apparatus orbit-apparatus">
      <PhysicsBench label="달을 옮기는 지구 둘레 궤도" scene3d={orbitScene} sceneState={{ phase }} resetKey={`${committed}/${shift}`}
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
    <div className="moon-observatory" data-observation-view>
      <div className="grade4-lunar-view"><LabScene3D factory={lunarViewScene} state={{ phase }} label={phaseLabel(phase) + ', 밝은 면 약 ' + brightPercent(phase) + '%'} /></div>
      <div className="moon-caption"><span>지구에서 보면</span><strong>{phaseLabel(phase)}</strong><span>밝은 면 약 {brightPercent(phase)}%</span></div>
    </div>
    <div className="lab-actions"><button type="button" className="button primary small" disabled={preview !== null || duplicate} onClick={() => {
      const next = [...recorded, phase];
      change({ ...value, recorded: next, ready: majorPhases.every((mark) => covered.has(mark) || mark === markedPhase(phase)) });
    }}><Icon name="notebook" size={17} /> 달 모습 기록</button></div>
    <div className="moon-stamps" aria-label="기록할 대표 모습">{majorPhases.map((n) => <span data-current={markedPhase(phase) === n} key={n}>
      {covered.has(n) ? <Icon name="check" size={14} /> : <span className={`phase-dot phase-${n}`} aria-hidden="true" />}{phaseNames[n]}
    </span>)}</div>
    <p className="quiet-text" role="status">대표 모습 {majorPhases.filter((mark) => covered.has(mark)).length} / {majorPhases.length} 기록</p>
    {recorded.length > 0 && <ol className="moon-log" aria-label="달 모습 관찰 기록">{recorded.map((sample) =>
      <li key={sample}>{phaseLabel(sample)} · 공전 위치 {orbitDegrees(sample)}° · 밝은 면 {brightPercent(sample)}%</li>
    )}</ol>}
  </div>;
}

const pond = {
  grass: { name: '풀', x: 11, y: 57, to: ['grasshopper'] },
  grasshopper: { name: '메뚜기', x: 37, y: 57, to: ['frog', 'sparrow'] },
  frog: { name: '개구리', x: 64, y: 28, to: ['snake'] },
  snake: { name: '뱀', x: 88, y: 28, to: [] },
  sparrow: { name: '작은 새', x: 79, y: 76, to: [] },
};

const pondItems = Object.entries(pond).map(([id, actor]) => ({
  id, label: actor.name, x: actor.x * 4, y: actor.y * 2,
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
    <div className="grade4-food-web" ref={board} role="group" aria-label="연못 생물의 먹이 연결 지도">
      <LabScene3D factory={foodWebScene} state={{ edges: [...connections.values()], link, selected: keyboardSource || link?.from }} label="풀, 메뚜기, 개구리, 뱀, 작은 새가 있는 연못" />
      {pondItems.map((actor) => <button key={actor.id} type="button" className="grade4-pond-actor"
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
    <div className="grade4-apparatus shore-apparatus">
      <PhysicsBench label="수면 표시를 움직이는 해안 모형" scene3d={shoreScene} sceneState={{ level }}
        hint="수면의 주황색 부표를 들어 올리거나 내리면서 산책로와 회관을 관찰해요."
        items={[{ id: 'buoy', label: '수면 부표', x: 83, y: waterKnobY(committed), w: 58, h: 40 }]}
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
    <div className="g4-readout" aria-label="해안 마을 관측값">
      <span>수면 <strong>{level} cm</strong></span><span>산책로 · 3 cm <strong>{flooded[0] ? '잠김' : '드러남'}</strong></span>
      <span>회관 · 12 cm <strong>{flooded[1] ? '잠김' : '드러남'}</strong></span>
    </div>
    <button type="button" className="button primary small" disabled={preview !== null || recorded.includes(level)} onClick={() => {
      const next = [...recorded, level];
      const observed = new Set(next.map((height) => floodedAt(height, pointElevations).filter(Boolean).length));
      change({ ...value, recorded: next, ready: observed.size === pointElevations.length + 1 });
    }}><Icon name="notebook" size={16} /> 잠긴 곳 기록</button>
    <div className="shore-log" aria-live="polite">{recorded.map((height) => {
      const status = floodedAt(height, pointElevations);
      return <span key={height}>{height} cm · {status[1] ? '산책로와 회관' : status[0] ? '산책로' : '잠긴 곳 없음'}</span>;
    })}</div>
  </>;
}

export const secondGrade4Labs = {
  'g4-2-night-sky/moon-calendar': { title: '달 관찰 달력', prompt: '달을 궤도의 원하는 위치로 옮겨 밝은 면을 기록해요. 대표 모습 다섯 가지도 찾아보세요.', Component: MoonLab },
  'g4-2-ecosystems/pond-food-web': { title: '연못 먹이그물', prompt: '먹이가 되는 생물을 그 생물을 먹는 쪽으로 끌어 두 먹이사슬을 이으세요.', Component: FoodWebLab },
  'g4-2-climate-change/rising-sea': { title: '해안 마을 물 높이 실험', prompt: '수면 부표를 위아래로 옮겨 두 곳이 모두 드러날 때, 산책로만 잠길 때, 두 곳이 모두 잠길 때를 기록하세요.', Component: ShoreLab },
};
