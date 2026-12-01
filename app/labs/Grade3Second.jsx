import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { rulerFrequency } from '../physics/phenomena.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { SoundSensor, useSoundSensor } from './SoundSensor.jsx';
import { limit, useApparatusGrip } from './grade3Apparatus.js';
import { VibrationBench } from './VibrationBench.jsx';
import './grade3-second.css';

function Observation({ children, checked }) {
  return <li className={checked ? 'observed' : undefined}>
    <span aria-hidden="true">{checked ? '✓' : '○'}</span>{children}<span className="visually-hidden">{checked ? ' 기록함' : ' 기록 전'}</span>
  </li>;
}

const restCup = { x: 50, y: 22, angle: 0 };
const sparePaper = { x: 86, y: 20 };
const submergedCup = ({ x, y }) => x >= 24 && x <= 76 && y >= 55;

function AirInCup({ value = {}, change, toolIds = [] }) {
  const stage = useRef(null);
  const [preview, setPreview] = useState(null);
  const [paperPreview, setPaperPreview] = useState(null);
  const dipped = useRef(null);
  const seen = value.cupObservations ?? [];
  const legacy = value.cupPosition;
  const cup = value.cupPose ?? (legacy === 'upright' || legacy === 'tilted'
    ? { x: 50, y: 63, angle: legacy === 'tilted' ? -32 : 0 } : restCup);
  const wet = Boolean(value.cupWet ?? (legacy === 'tilted'));
  const pose = preview?.pose ?? cup;
  const showingWet = preview?.wet ?? wet;
  const submerged = submergedCup(pose);
  const paper = paperPreview ?? sparePaper;

  const grip = useApparatusGrip(stage, (part) => {
    dipped.current = { wet, upright: false, previous: cup };
    return part === 'paper' ? sparePaper : cup;
  }, (part, from, dx, dy) => {
    if (part === 'paper') {
      const next = { x: limit(from.x + dx, 7, 93), y: limit(from.y + dy, 7, 92) };
      setPaperPreview(next);
      return next;
    }
    const next = part === 'rim'
      ? { ...from, angle: limit(from.angle + dx * 3.3 - dy * .5, -62, 62) }
      : { ...from, x: limit(from.x + dx, 15, 85), y: limit(from.y + dy, 16, 71) };
    const condition = dipped.current;
    if (next.y >= 39 && (next.x < 24 || next.x > 76)) {
      if (condition.previous.y >= 39) next.x = limit(next.x, 24, 76);
      else next.y = 38;
    }
    condition.previous = next;
    if (submergedCup(next)) {
      if (Math.abs(next.angle) > 23) condition.wet = true;
      if (Math.abs(next.angle) < 10 && !condition.wet) condition.upright = true;
    }
    setPreview({ pose: next, wet: condition.wet });
    return next;
  }, (part, next) => {
    setPreview(null);
    if (part === 'paper') {
      setPaperPreview(null);
      if (cup.y < 38 && Math.abs(next.x - cup.x) < 14 && Math.abs(next.y - cup.y) < 17) {
        change({ ...value, cupWet: false, cupNote: '컵 안에 새 종이를 끼웠어요.' });
      }
      return;
    }
    const condition = dipped.current;
    const observations = new Set(seen);
    if (condition.upright) observations.add('upright');
    if (condition.wet && !wet) observations.add('tilted');
    change({ ...value, cupPose: next, cupWet: condition.wet, cupNote: '',
      cupPosition: submergedCup(next) ? (Math.abs(next.angle) > 23 ? 'tilted' : 'upright') : 'above',
      cupObservations: [...observations], ready: observations.has('upright') && observations.has('tilted') });
  }, () => { setPreview(null); setPaperPreview(null); });

  return <div className="grade3-observation">
    <div ref={stage} className="air-test" data-submerged={submerged} data-wet={showingWet} data-large={toolIds.includes('magnifier')}>
      <div className="air-test-tank" aria-hidden="true"><div className="air-test-water" /></div>
      <div className="air-test-cup" style={{ '--cup-x': `${pose.x}%`, '--cup-y': `${pose.y}%`, '--cup-angle': `${pose.angle}deg` }}>
        <button type="button" aria-label="컵 몸통, 화살표로 움직이고 Enter로 놓기" className="air-test-glass apparatus-grip" {...grip('body')}>
          <span className="air-test-paper" aria-hidden="true" />
        </button>
        <button type="button" aria-label="컵 가장자리, 좌우 화살표로 기울이고 Enter로 놓기" className="air-test-rim apparatus-grip" {...grip('rim')} />
      </div>
      {submerged && showingWet && <div className="air-test-bubbles" aria-hidden="true" style={{ left: `${pose.x + 6}%` }}><i /><i /><i /><i /></div>}
      {wet && <button type="button" aria-label="새 종이, 물 밖의 컵으로 옮기기" className="air-test-spare apparatus-grip"
        style={{ left: `${paper.x}%`, top: `${paper.y}%` }} {...grip('paper')} />}
      <span className="observation-label air-test-label">{showingWet ? '젖은 종이' : '마른 종이'}</span>
    </div>
    <p className="observation-result" role="status">{value.cupNote || (showingWet
      ? submerged ? '공기 방울이 나오고, 물이 컵 안으로 들어가 종이가 젖었어요.' : '다시 관찰하려면 컵을 물 위로 들어 올리고, 옆의 새 종이를 컵으로 옮기세요.'
      : submerged ? '물에 잠겼지만 컵 속 종이는 아직 말라 있어요. 입구 가장자리를 잡아 옆으로 기울여 보세요.'
        : '컵 몸통을 잡아 곧게 물속에 내려 보세요.')}</p>
    <ul className="observation-checks" aria-label="컵 관찰 기록">
      <Observation checked={seen.includes('upright')}>곧게 넣었을 때</Observation>
      <Observation checked={seen.includes('tilted')}>물속에서 기울였을 때</Observation>
    </ul>
  </div>;
}

const shoreMarks = [69, 61, 53, 45, 37];
const tideDirections = { rise: '높아진 때', fall: '낮아진 때' };
const shoreX = (y) => (92 - y) * 86 / 68;
const surfaceAt = (level) => 81 - 9 * level;
const exposedAt = (level) => shoreMarks.filter((mark) => mark < surfaceAt(level)).length;

function TidePool({ value = {}, change, toolIds = [] }) {
  const stage = useRef(null);
  const [preview, setPreview] = useState(null);
  const level = value.tideLevel ?? 3;
  const direction = value.tideDirection ?? null;
  const readings = value.tideReadings ?? {};
  const shown = preview ?? level;
  const surface = surfaceAt(shown);
  const dryMarks = exposedAt(shown);
  const grip = useApparatusGrip(stage, () => level, (_part, from, _dx, dy) => {
    const reached = limit(from - dy / 9, 1, 5);
    setPreview(reached);
    return reached;
  }, (_part, next) => { setPreview(null); move(Math.round(next)); }, () => setPreview(null));

  function move(next) {
    if (next === level || next < 1 || next > 5) return;
    change({ ...value, tideLevel: next, tideFrom: level, tideDirection: next > level ? 'rise' : 'fall' });
  }

  function record() {
    if (!direction) return;
    const from = value.tideFrom;
    const tideReadings = { ...readings, [direction]: { from, level, previouslyDry: exposedAt(from), dryMarks } };
    change({ ...value, tideReadings, ready: Boolean(tideReadings.rise && tideReadings.fall) });
  }

  return <div className="grade3-observation">
    <div ref={stage} className="tide-test" data-ruler={toolIds.includes('ruler')} data-drag={preview !== null}
      style={{ '--tide-y': `${surface}%`, '--tide-x': `${shoreX(surface)}%` }}>
      <div className="tide-test-ground" />
      <div className="tide-test-water" />
      <div className="tide-test-gauge" />
      <div className="tide-test-surface" />
      <button type="button" className="tide-test-float apparatus-grip" aria-label={`수면의 부표, 현재 ${level} 눈금. 화살표로 높이 조절하고 Enter로 놓기`}
        {...grip('float')} />
      {shoreMarks.map((mark) => <span key={mark} className="tide-test-shell" data-dry={mark < surface} style={{ top: `${mark}%`, left: `${shoreX(mark) + 2}%` }} />)}
      <span className="observation-label tide-test-label">드러난 갯벌 {dryMarks}칸</span>
    </div>
    <p className="observation-result" role="status">{direction === 'rise' ? `밀물처럼 물이 들어오며 높아져요. 지금은 갯벌 ${dryMarks}칸이 드러나요.`
      : direction === 'fall' ? `썰물처럼 물이 빠지며 낮아져요. 지금은 갯벌 ${dryMarks}칸이 드러나요.` : '수면에 떠 있는 부표를 잡아 물을 올리거나 내리고, 갯벌이 얼마나 보이는지 살펴봐요.'}</p>
    <button type="button" className="button primary small" onClick={record} disabled={!direction || preview !== null}><Icon name="notebook" size={17} /> 지금 물높이 기록</button>
    <ul className="observation-checks" aria-label="밀물과 썰물 관찰 기록">
      {Object.entries(tideDirections).map(([id, label]) => <Observation key={id} checked={Boolean(readings[id])}>
        {label}{readings[id] ? ` · ${readings[id].from}→${readings[id].level} 눈금, 갯벌 ${readings[id].previouslyDry}→${readings[id].dryMarks}칸` : ''}
      </Observation>)}
    </ul>
  </div>;
}

const preventionScenes = {
  contact: {
    title: '간식 먹기 전',
    objects: [['block', '공용 블록'], ['hand', '손'], ['apple', '간식']],
    open: '모형의 표시가 블록에서 손으로, 손에서 간식으로 이어졌어요.',
    protected: '모형에서 손을 씻으니 손의 표시가 줄어 간식으로 이어지지 않았어요.',
  },
  cough: {
    title: '기침이 나올 때',
    objects: [['face', '기침'], ['drops', '침방울'], ['seat', '가까운 자리']],
    open: '모형의 침방울 표시가 가까운 자리 쪽으로 튀었어요.',
    protected: '모형의 침방울 표시가 옷소매에 가려져 가까운 자리까지 직접 튀지 않았어요.',
  },
};

function PreventionRoutes({ value = {}, change }) {
  const [revision, setRevision] = useState(0);
  const selected = value.preventionScene ?? 'contact';
  const scene = preventionScenes[selected];
  const protectedPath = Boolean(value.preventionBarrier);
  const history = value.preventionHistory ?? {};
  const matchingRun = value.preventionRun?.scene === selected && value.preventionRun?.protectedPath === protectedPath;

  function run(applied) {
    const preventionHistory = {
      ...history,
      [selected]: { ...history[selected], [applied ? 'protected' : 'open']: true },
    };
    change({ ...value, preventionBarrier: applied, preventionHistory, preventionRun: { scene: selected, protectedPath: applied, count: (value.preventionRun?.count ?? 0) + 1 },
      ready: Object.keys(preventionScenes).every((id) => preventionHistory[id]?.open && preventionHistory[id]?.protected) });
  }

  return <div className="grade3-observation">
    <div className="segments-row" aria-label="살펴볼 예방 장면">
      {Object.entries(preventionScenes).map(([id, entry]) => <button type="button" key={id} aria-pressed={id === selected}
        onClick={() => change({ ...value, preventionScene: id, preventionBarrier: false })}>{entry.title}</button>)}
    </div>
    <div className="route-test" data-scene={selected} data-barrier={protectedPath} data-run={matchingRun}>
      <div className="route-test-track" aria-hidden="true">
        {matchingRun && <i className="route-test-dot" key={value.preventionRun.count} />}
      </div>
      {scene.objects.map(([id, label], index) => <div className="route-test-node" key={id}
        style={{ left: `${(index + .5) * 100 / 3}%` }}>
        <span className={`route-test-object ${id}`}><i /></span><span>{label}</span>
      </div>)}
      <PhysicsBench label="장면 속 예방 도구 놓기" hint="도구를 사용할 자리에 두거나 받침대로 옮겨 표시가 가는 길을 비교해요."
        resetKey={`${selected}:${revision}`}
        zones={[
          { id: 'bench', label: '받침대', x: 325, y: 153, w: 100, h: 64 },
          { id: 'guard', label: selected === 'contact' ? '손 위' : '입과 코 앞',
            x: selected === 'contact' ? 200 : 93, y: 51, w: 79, h: 85 },
        ]}
        items={[{ id: 'barrier', label: selected === 'contact' ? '비누' : '옷소매',
          x: protectedPath ? (selected === 'contact' ? 200 : 93) : 325, y: protectedPath ? 60 : 148, w: 59, h: 54,
          content: <span className={`route-test-prop ${selected === 'contact' ? 'soap' : 'sleeve'}`} /> }]}
        onDrop={(_, zone, point) => {
          setRevision((number) => number + 1);
          if (zone && Math.hypot(point.x - point.startX, point.y - point.startY) > 7) run(zone === 'guard');
        }} />
    </div>
    <p className="observation-result" role="status">{matchingRun ? protectedPath ? scene.protected : scene.open
      : selected === 'contact' ? '비누를 손 위에서 놓거나 받침대로 옮겨, 표시가 어디까지 이어지는지 비교해요.'
        : '옷소매를 입과 코 앞에서 놓거나 받침대로 옮겨, 침방울 표시가 어디까지 가는지 비교해요.'}</p>
    <ul className="observation-checks" aria-label="장면별 비교 기록">
      {Object.entries(preventionScenes).map(([id, entry]) => <Observation key={id} checked={Boolean(history[id]?.open && history[id]?.protected)}>
        {entry.title}{history[id]?.open || history[id]?.protected ? ` · ${Number(Boolean(history[id]?.open)) + Number(Boolean(history[id]?.protected))}/2` : ''}
      </Observation>)}
    </ul>
  </div>;
}

const rulers = {
  pitch: {
    outcomes: ['빠른 떨림 · 높은 소리', '중간 빠르기 · 중간 높이', '느린 떨림 · 낮은 소리'],
    values: [5, 8, 12],
  },
  volume: {
    outcomes: ['작은 떨림 · 작은 소리', '중간 떨림 · 중간 크기', '큰 떨림 · 큰 소리'],
    values: [3, 8, 16],
  },
};

const rulerAnchor = 133;
const rulerRest = 104;
const pullPerUnit = .31;
const tipAt = (length) => rulerAnchor + 15 * length;
const tenth = (number) => Math.round(number * 10) / 10;
const lengthAt = (x) => tenth(Math.max(5, Math.min(12, (x - rulerAnchor) / 15)));
const pullAt = (y, startY) => Math.max(-18, Math.min(18, (y - startY) * pullPerUnit));

export function RulerBench({ value = {}, change, toolIds = [], activity, mode = activity?.mode }) {
  const soundContext = useRef(null);
  const level = value.level ?? 0;
  const heard = value.heard ?? [];
  const isPitch = mode === 'pitch';
  const data = isPitch ? rulers.pitch : rulers.volume;
  const length = isPitch ? value.rulerLength ?? data.values[level] : 8;
  const pull = isPitch ? 8 : value.rulerPull ?? data.values[level];
  const history = value.rulerTrials ?? heard.map((index) => data.values[index]).filter(Number.isFinite);
  const [grip, setGrip] = useState(null);
  const [revision, setRevision] = useState(0);
  const visibleLength = grip?.length ?? length;
  const visiblePull = grip?.pull ?? 0;
  const frequency = rulerFrequency(length);
  function silenceVirtual() {
    const context = soundContext.current;
    soundContext.current = null;
    context?.close().catch(() => {});
  }
  const sensor = useSoundSensor(isPitch ? 'pitch' : 'volume', silenceVirtual);
  const nearPreset = (number) => data.values.reduce((nearest, current, index) => (
    Math.abs(number - current) < Math.abs(number - data.values[nearest]) ? index : nearest
  ), 0);

  useEffect(() => silenceVirtual, []);

  function pluck(sampleLength = length, samplePull = pull) {
    const gain = 0.011 + 0.0073 * samplePull;
    try {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if (Audio && !sensor.hasInput()) {
        soundContext.current ??= new Audio();
        const context = soundContext.current;
        context.resume().catch(() => {});
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.value = rulerFrequency(sampleLength);
        volume.gain.setValueAtTime(gain, context.currentTime);
        volume.gain.exponentialRampToValueAtTime(.001, context.currentTime + .45);
        oscillator.connect(volume).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + .46);
        oscillator.onended = () => { oscillator.disconnect(); volume.disconnect(); };
      }
    } catch { /* The visual vibration remains readable when sound is unavailable. */ }
    const amount = isPitch ? sampleLength : samplePull;
    const next = nearPreset(amount);
    const conditions = [...new Set([...history, amount])];
    const variation = tenth(Math.max(...conditions) - Math.min(...conditions));
    change({ ...value, current: data.outcomes[next], level: next, heard: [...new Set([...heard, next])],
      rulerLength: sampleLength, rulerPull: samplePull, rulerTrials: conditions, ready: variation >= (isPitch ? .4 : 1),
      plucks: (value.plucks ?? 0) + 1, motionNote: '' });
  }

  function release(_, _zone, { x, y, startY }) {
    setGrip(null);
    setRevision((number) => number + 1);
    if (isPitch) {
      if (Math.abs(y - startY) >= 6) pluck(length, 8);
      else change({ ...value, rulerLength: lengthAt(x), motionNote: '이제 자 끝을 위아래로 튕겨 소리를 들어 보세요.', current: null });
      return;
    }
    const stretch = tenth(Math.abs(pullAt(y, startY)));
    if (stretch < 1) {
      change({ ...value, motionNote: '자 끝을 위나 아래로 더 움직였다가 놓으면 떨림을 볼 수 있어요.' });
      return;
    }
    pluck(8, stretch);
  }

  return <div className="grade3-observation g32-ruler">
    <div className="g32-ruler-scene" data-measure={toolIds.includes('ruler')} style={{
      '--ruler-length': `${(tipAt(visibleLength) - rulerAnchor) / 4}%`, '--ruler-bend': `${Math.atan2(visiblePull / pullPerUnit, tipAt(visibleLength) - rulerAnchor) * 180 / Math.PI}deg`,
      '--ruler-amplitude': `${Math.atan2(pull * 1.8, tipAt(length) - rulerAnchor) * 180 / Math.PI}deg`, '--ruler-beat': `${320 * Math.sqrt(370 / frequency)}ms`,
    }}>
      <div className="g32-ruler-desk" aria-hidden="true" />
      <div className="g32-ruler-fixed" aria-hidden="true" />
      <div className="g32-ruler-clamp" aria-hidden="true" />
      <div key={value.plucks ?? 0} className="g32-ruler-arm" aria-hidden="true" data-vibrate={!grip && Boolean(value.current)} />
      <span className="g32-ruler-scale" aria-hidden="true">{isPitch ? `${visibleLength} cm` : `${grip ? tenth(Math.abs(visiblePull)) : pull} mm`}</span>
      <PhysicsBench label={isPitch ? '책상 끝에 걸친 자의 길이 바꾸기' : '책상 끝에 걸친 자 튕기기'}
        hint={isPitch ? '자 끝을 좌우로 밀어 길이를 바꾼 뒤, 위나 아래로 당겼다가 놓아요.' : '그림의 자 끝을 위나 아래로 당겼다가 놓아요.'}
        resetKey={`${mode}:${length}:${revision}`}
        items={[{ id: 'ruler', label: '그림 속 자 끝', x: tipAt(length), y: rulerRest, w: 42, h: 46, mass: .25 }]}
        onGrab={() => setGrip({ length, pull: 0 })} onMove={(_, point) => setGrip(isPitch && Math.abs(point.y - point.startY) < 6
          ? { length: lengthAt(point.x), pull: 0 } : { length, pull: pullAt(point.y, point.startY) })}
        onCancel={() => setGrip(null)} onDrop={release} />
    </div>
    <p className="observation-result" role="status">{value.motionNote || (value.current
      ? `살펴본 조건 ${history.length}개 · ${value.current}`
      : isPitch ? '자 끝을 좌우로 밀어 길이를 바꾸고, 위아래로 당겼다가 놓아 소리 높이를 비교해요.'
        : '자 끝을 위아래로 다른 거리만큼 당겼다가 놓아, 떨림과 소리를 비교해요.')}</p>
    {(sensor.status === 'asking' || sensor.status === 'listening') && <p className="sound-sensor-quiet-model">마이크를 켠 동안 가상 자는 소리 없이 떨려요.</p>}
    <SoundSensor mode={isPitch ? 'pitch' : 'volume'} sensor={sensor} />
  </div>;
}

const PitchLab = (props) => <RulerBench {...props} mode="pitch" />;
const VolumeLab = (props) => <RulerBench {...props} mode="volume" />;

export const secondGrade3Labs = {
  'g3-2-matter/air': { title: '물속에 들어간 컵', prompt: '컵을 곧게 넣을 때와 기울일 때 종이의 모습을 비교해요.', Component: AirInCup },
  'g3-2-earth-sea/tides': { title: '해안 관측대', prompt: '바닷물 높이를 바꾸고, 물에 잠기는 갯벌을 관찰해요.', Component: TidePool },
  'g3-2-sound/vibrate': { title: '악기의 떨림 관찰대', prompt: '북을 치고, 기타 줄을 튕기고, 종을 쳐서 무엇이 떨리는지 살펴봐요.', Component: VibrationBench },
  'g3-2-sound/pitch': { title: '자의 길이와 소리 높이', prompt: '자를 옮겨 떨리는 길이를 바꾸고, 같은 힘으로 튕긴 소리를 비교해요.', Component: PitchLab },
  'g3-2-sound/volume': { title: '자의 떨림과 소리 크기', prompt: '같은 자 끝을 다른 거리만큼 당겨 놓고, 떨림과 소리를 비교해요.', Component: VolumeLab },
  'g3-2-health/routes': { title: '축제의 예방 안내소', prompt: '두 장면에서 예방 행동 전후에 모형의 표시가 얼마나 멀리 가는지 비교해요.', Component: PreventionRoutes },
};
