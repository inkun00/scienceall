import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { rulerFrequency } from '../physics/phenomena.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { SoundSensor, useSoundSensor } from './SoundSensor.jsx';
import './grade3-second.css';

function Observation({ children, checked }) {
  return <li className={checked ? 'observed' : undefined}>
    <span aria-hidden="true">{checked ? '✓' : '○'}</span>{children}<span className="visually-hidden">{checked ? ' 기록함' : ' 기록 전'}</span>
  </li>;
}

function AirInCup({ value = {}, change, toolIds = [] }) {
  const position = value.cupPosition ?? 'above';
  const seen = value.cupObservations ?? [];
  const upright = position === 'upright';
  const tilted = position === 'tilted';
  const benchCupPositions = { above: { x: 200, y: 49 }, upright: { x: 103, y: 145 }, tilted: { x: 297, y: 144, angle: -.42 } };

  function observe(next) {
    if (!next) {
      change({ ...value, cupNote: '물을 만나는 위치에 컵을 놓으면 종이가 어떻게 되는지 확인할 수 있어요.' });
      return;
    }
    if (tilted && next === 'upright') {
      change({ ...value, cupNote: '이미 젖은 종이는 마르지 않아요. 새 종이로 바꾼 뒤 다시 세워 넣어 보세요.' });
      return;
    }
    const cupObservations = next === 'above' ? seen : [...new Set([...seen, next])];
    change({ ...value, cupPosition: next, cupNote: '', cupObservations, ready: cupObservations.length === 2 });
  }

  return <div className="grade3-observation">
    <PhysicsBench label="거꾸로 든 컵과 물통" hint="종이가 든 컵을 잡고 물속에 곧게 내리거나 비스듬히 넣어 보세요."
      resetKey={position}
      items={[{ id: 'cup', label: '컵', w: 65, h: 48, color: '#b7deed', ...benchCupPositions[position] }]}
      zones={[
        { id: 'upright', label: '곧게 담그기', x: 103, y: 146, w: 174, h: 71 },
        { id: 'tilted', label: '비스듬히 담그기', x: 297, y: 146, w: 174, h: 71 },
      ]}
      onDrop={(_, zone) => observe(zone)} />
    <div className="air-test" data-position={position} data-large={toolIds.includes('magnifier')} aria-hidden="true">
      <div className="air-test-tank"><div className="air-test-water" /></div>
      <div className="air-test-cup"><div className="air-test-cup-inside"><span /></div><div className="air-test-paper" /></div>
      {tilted && <div className="air-test-bubbles"><i /><i /><i /><i /></div>}
      <span className="observation-label air-test-label">{tilted ? '젖은 종이' : '마른 종이'}</span>
    </div>
    <div className="lab-actions">
      <button type="button" className="button primary small" disabled={position !== 'above'} onClick={() => observe('upright')}>
        <Icon name="droplet" size={17} /> 컵을 세워 넣기
      </button>
      <button type="button" className="button light small" disabled={!upright} onClick={() => observe('tilted')}>컵을 기울이기</button>
      <button type="button" className="button ghost small" disabled={position === 'above'} onClick={() => observe('above')}>새 종이로 다시</button>
    </div>
    <p className="observation-result" role="status">{value.cupNote || (tilted ? '공기 방울이 나왔어요. 물이 컵 안으로 들어가 종이가 젖었어요.'
      : upright ? '물에 잠겼지만 컵 속 종이는 아직 말라 있어요.' : '컵 안쪽에 마른 종이가 있어요. 입구가 아래를 향하게 컵을 넣어 봐요.')}</p>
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
  const [preview, setPreview] = useState(null);
  const level = value.tideLevel ?? 3;
  const direction = value.tideDirection ?? null;
  const readings = value.tideReadings ?? {};
  const shown = preview ?? level;
  const surface = surfaceAt(shown);
  const dryMarks = exposedAt(shown);
  const levelFromY = (y) => Math.max(1, Math.min(5, Math.round((81 - y / 2) / 9)));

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
    <PhysicsBench label="바닷물 높이 눈금" hint="파란 표시를 잡고 위아래로 옮겨요. 옮기는 동안 바닷물과 갯벌을 함께 보세요."
      resetKey={level}
      items={[{ id: 'tide', label: '수면', x: 91, y: surfaceAt(level) * 2, w: 54, h: 38, color: '#9cdaed' }]}
      zones={[5, 4, 3, 2, 1].map((item) => ({ id: String(item), label: `${item} 눈금`, x: 260, y: surfaceAt(item) * 2, w: 196, h: 16 }))}
      onMove={(_, { y }) => setPreview(levelFromY(y))}
      onCancel={() => setPreview(null)}
      onDrop={(_id, _zone, { y }) => { setPreview(null); move(levelFromY(y)); }} />
    <div className="tide-test" data-ruler={toolIds.includes('ruler')} style={{ '--tide-y': `${surface}%`, '--tide-x': `${shoreX(surface)}%` }} aria-hidden="true">
      <div className="tide-test-ground" />
      <div className="tide-test-water" />
      <div className="tide-test-gauge" />
      <div className="tide-test-surface" />
      {shoreMarks.map((mark) => <span key={mark} className="tide-test-shell" data-dry={mark < surface} style={{ top: `${mark}%`, left: `${shoreX(mark) + 2}%` }} />)}
      <span className="observation-label tide-test-label">드러난 갯벌 {dryMarks}칸</span>
    </div>
    <div className="observation-slider">
      <div className="stepper"><button type="button" aria-label="물높이 낮추기" disabled={level === 1} onClick={() => move(level - 1)}>−</button></div>
      <label><span>바닷물 높이 <strong>{level} 눈금</strong></span><input type="range" min="1" max="5" step="1" value={level} aria-valuetext={`${level} 눈금`} onChange={(event) => move(Number(event.target.value))} /></label>
      <div className="stepper"><button type="button" aria-label="물높이 높이기" disabled={level === 5} onClick={() => move(level + 1)}>+</button></div>
    </div>
    <p className="observation-result" role="status">{direction === 'rise' ? `밀물처럼 물이 들어오며 높아져요. 지금은 갯벌 ${dryMarks}칸이 드러나요.`
      : direction === 'fall' ? `썰물처럼 물이 빠지며 낮아져요. 지금은 갯벌 ${dryMarks}칸이 드러나요.` : '같은 해안이에요. 물을 올리거나 내려 갯벌이 얼마나 보이는지 살펴봐요.'}</p>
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
    barrier: '비누로 손 씻기',
    open: '모형의 표시가 블록에서 손으로, 손에서 간식으로 이어졌어요.',
    protected: '모형에서 손을 씻으니 손의 표시가 줄어 간식으로 이어지지 않았어요.',
  },
  cough: {
    title: '기침이 나올 때',
    objects: [['face', '기침'], ['drops', '침방울'], ['seat', '가까운 자리']],
    barrier: '옷소매로 입과 코 가리기',
    open: '모형의 침방울 표시가 가까운 자리 쪽으로 튀었어요.',
    protected: '모형의 침방울 표시가 옷소매에 가려져 가까운 자리까지 직접 튀지 않았어요.',
  },
};

function PreventionRoutes({ value = {}, change }) {
  const selected = value.preventionScene ?? 'contact';
  const scene = preventionScenes[selected];
  const protectedPath = Boolean(value.preventionBarrier);
  const history = value.preventionHistory ?? {};
  const matchingRun = value.preventionRun?.scene === selected && value.preventionRun?.protectedPath === protectedPath;

  function run(applied = protectedPath) {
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
    <PhysicsBench label="예방 도구 놓기" hint={selected === 'contact'
      ? '비누를 손이 있는 쪽에 놓거나 옆으로 치워 표시가 가는 길을 비교해요.'
      : '옷소매를 입과 코 앞에 놓거나 옆으로 치워 표시가 가는 길을 비교해요.'}
      resetKey={`${selected}:${protectedPath}`}
      items={[{ id: 'barrier', label: selected === 'contact' ? '비누' : '옷소매',
        x: protectedPath ? 289 : 91, y: 98, w: 63, h: 48,
        color: selected === 'contact' ? '#9cddd4' : '#e8b09c', shape: selected === 'contact' ? 'circle' : undefined }]}
      zones={[
        { id: 'bench', label: '도구를 둔 자리', x: 91, y: 99, w: 130, h: 94 },
        { id: 'guard', label: selected === 'contact' ? '손 씻는 곳' : '입과 코를 가리는 곳', x: 289, y: 100, w: 158, h: 94 },
      ]}
      onDrop={(_, zone) => run(zone === 'guard')} />
    <div className="route-test" data-scene={selected} data-barrier={protectedPath} data-run={matchingRun} aria-hidden="true">
      <div className="route-test-track">
        {matchingRun && <i className="route-test-dot" key={value.preventionRun.count} />}
      </div>
      {scene.objects.map(([id, label]) => <div className="route-test-node" key={id}>
        <span className={`route-test-object ${id}`}><i /></span><span>{label}</span>
      </div>)}
      {protectedPath && <span className="route-test-shield">✓</span>}
    </div>
    <div className="lab-actions">
      <button className="button light small" type="button" aria-pressed={protectedPath}
        onClick={() => change({ ...value, preventionBarrier: !protectedPath })}>{scene.barrier}</button>
      <button className="button primary small" type="button" onClick={() => run()}>표시의 움직임 보기</button>
    </div>
    <p className="observation-result" role="status">{matchingRun ? protectedPath ? scene.protected : scene.open
      : protectedPath ? '예방 행동을 적용했어요. 모형의 표시가 어디까지 움직이는지 살펴봐요.' : '주황색 점은 모형 속 표시예요. 예방 행동을 적용하기 전과 후를 비교해요.'}</p>
    <ul className="observation-checks" aria-label="장면별 비교 기록">
      {Object.entries(preventionScenes).map(([id, entry]) => <Observation key={id} checked={Boolean(history[id]?.open && history[id]?.protected)}>
        {entry.title}{history[id]?.open || history[id]?.protected ? ` · ${Number(Boolean(history[id]?.open)) + Number(Boolean(history[id]?.protected))}/2` : ''}
      </Observation>)}
    </ul>
  </div>;
}

const rulers = {
  pitch: {
    labels: ['5 cm', '8 cm', '12 cm'],
    outcomes: ['빠른 떨림 · 높은 소리', '중간 빠르기 · 중간 높이', '느린 떨림 · 낮은 소리'],
    values: [5, 8, 12],
  },
  volume: {
    labels: ['약하게', '보통', '세게'],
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
      pluck(lengthAt(x), 8);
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
        hint={isPitch ? '그림의 자 끝을 왼쪽이나 오른쪽으로 밀어 나온 길이를 바꿔요.' : '그림의 자 끝을 위나 아래로 당겼다가 놓아요.'}
        resetKey={`${mode}:${length}:${revision}`}
        items={[{ id: 'ruler', label: '그림 속 자 끝', x: tipAt(length), y: rulerRest, w: 42, h: 46, mass: .25 }]}
        onGrab={() => setGrip({ length, pull: 0 })} onMove={(_, point) => setGrip(isPitch
          ? { length: lengthAt(point.x), pull: 0 } : { length: 8, pull: pullAt(point.y, point.startY) })}
        onCancel={() => setGrip(null)} onDrop={release} />
    </div>
    <fieldset className="field">
      <legend>{isPitch ? '자의 나온 길이' : '튕기는 세기'}</legend>
      <div className="segments-row">{data.labels.map((label, id) => <button type="button" key={label}
        aria-pressed={(isPitch ? length : pull) === data.values[id]} onClick={() => change({ ...value, level: id,
          [isPitch ? 'rulerLength' : 'rulerPull']: data.values[id], current: null, motionNote: '' })}>{label}</button>)}</div>
    </fieldset>
    <button className="button light small" type="button" onClick={() => pluck()}><Icon name="audio" size={17} /> 자를 튕겨 보기</button>
    <p className="observation-result" role="status">{value.motionNote || (value.current
      ? `살펴본 조건 ${history.length}개 · ${value.current}`
      : '조건 두 가지에서 자를 튕겨 어떻게 떨리는지 비교해요.')}</p>
    {(sensor.status === 'asking' || sensor.status === 'listening') && <p className="sound-sensor-quiet-model">마이크를 켠 동안 가상 자는 소리 없이 떨려요.</p>}
    <SoundSensor mode={isPitch ? 'pitch' : 'volume'} sensor={sensor} />
  </div>;
}

const PitchLab = (props) => <RulerBench {...props} mode="pitch" />;
const VolumeLab = (props) => <RulerBench {...props} mode="volume" />;

export const secondGrade3Labs = {
  'g3-2-matter/air': { title: '물속에 들어간 컵', prompt: '컵을 곧게 넣을 때와 기울일 때 종이의 모습을 비교해요.', Component: AirInCup },
  'g3-2-earth-sea/tides': { title: '해안 관측대', prompt: '바닷물 높이를 바꾸고, 물에 잠기는 갯벌을 관찰해요.', Component: TidePool },
  'g3-2-sound/pitch': { title: '자의 길이와 소리 높이', prompt: '자를 옮겨 떨리는 길이를 바꾸고, 같은 힘으로 튕긴 소리를 비교해요.', Component: PitchLab },
  'g3-2-sound/volume': { title: '자의 떨림과 소리 크기', prompt: '같은 자 끝을 다른 거리만큼 당겨 놓고, 떨림과 소리를 비교해요.', Component: VolumeLab },
  'g3-2-health/routes': { title: '축제의 예방 안내소', prompt: '두 장면에서 예방 행동 전후에 모형의 표시가 얼마나 멀리 가는지 비교해요.', Component: PreventionRoutes },
};
