import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { rulerFrequency } from '../physics/phenomena.js';
import { advanceAirCup, clampCupAgainstRim, createAirCup, cupProfile,
  CUP_REST, CUP_WATERLINE } from '../physics/inverted-cup.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { SoundSensor, useSoundSensor } from './SoundSensor.jsx';
import { limit, useApparatusGrip } from './grade3Apparatus.js';
import { VibrationBench } from './VibrationBench.jsx';
import { LabScene3D } from './LabScene3D.jsx';
import { airCupScene, tideScene, preventionScene, rulerScene } from './grade3ObservationScenes.js';
import './grade3-second.css';
import './grade3-scenes.css';

function Observation({ children, checked }) {
  return <li className={checked ? 'observed' : undefined}>
    <span aria-hidden="true">{checked ? '✓' : '○'}</span>{children}<span className="visually-hidden">{checked ? ' 기록함' : ' 기록 전'}</span>
  </li>;
}

const sparePaper = { x: 86, y: 20 };

function AirInCup({ value = {}, change }) {
  const stage=useRef(null);
  const [shown,setShown]=useState(()=>advanceAirCup(createAirCup(value.cupAir??{}),value.cupAir?.pose??CUP_REST,0));
  const [paperPreview,setPaperPreview]=useState(null);
  const [note,setNote]=useState('');
  const simulation=useRef(shown);
  const dragging=useRef(null);
  const last=useRef(null);
  const recent=useRef({air:shown.air,at:0});
  const latest=useRef();
  latest.current={value,change};
  const {pose,wet,seen}=shown;
  const paper=paperPreview??sparePaper;

  function publish(){
    const {value:saved,change:write}=latest.current;
    const {pose,wet,seen,air,trial}=simulation.current;
    recent.current={air,at:performance.now()};
    write({...saved,cupAir:{pose,wet,seen,air,trial},cupObservations:seen,
      ready:Boolean(saved.ready||(seen.includes('upright')&&seen.includes('tilted')))});
  }
  function update(nextPose=null){
    const now=performance.now();
    const previous=simulation.current;
    const dt=last.current===null||document.hidden?0:Math.min(.15,Math.max(0,(now-last.current)/1000));
    last.current=document.hidden?null:now;
    let model=advanceAirCup(previous,previous.pose,dt);
    if(nextPose)model=advanceAirCup(model,nextPose,0);
    simulation.current=model;
    if(nextPose||Math.abs(model.airFraction-previous.airFraction)>.00005||model.wet!==previous.wet
      ||model.bubbles.length>0||previous.bubbles.length>0||model.seen!==previous.seen)setShown(model);
    if(!dragging.current && (model.wet!==previous.wet||model.seen!==previous.seen
      ||(now-recent.current.at>500&&Math.abs(model.air-recent.current.air)>.04)))publish();
  }
  const ticking=useRef(update);
  ticking.current=update;
  useEffect(()=>{
    const timer=setInterval(()=>ticking.current(),32);
    const visibility=()=>{last.current=null;};
    document.addEventListener('visibilitychange',visibility);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);};
  },[]);

  const grip=useApparatusGrip(stage,part=>{
    update();
    dragging.current={before:simulation.current,part};
    setNote('');
    return part==='paper'?sparePaper:simulation.current.pose;
  },(part,from,dx,dy)=>{
    if(part==='paper'){
      const next={x:limit(from.x+dx,7,93),y:limit(from.y+dy,7,92)};
      setPaperPreview(next);
      return next;
    }
    const raw=part==='rim'
      ? {...from,angle:limit(from.angle+dx*3.3-dy*.5,-86,86)}
      : {...from,x:limit(from.x+dx,15,85),y:limit(from.y+dy,16,72)};
    const next=clampCupAgainstRim(simulation.current.pose,raw);
    update(next);
    return next;
  },(part,next)=>{
    dragging.current=null;
    if(part==='paper'){
      setPaperPreview(null);
      const current=simulation.current;
      if(cupProfile(current.pose).low<CUP_WATERLINE && Math.abs(next.x-current.pose.x)<14 && Math.abs(next.y-current.pose.y)<17){
        simulation.current={...current,wet:false};
        setShown(simulation.current);
        setNote('컵 안에 새 마른 종이를 끼웠어요.');
        publish();
      }else setNote('컵을 물 밖으로 완전히 들어 올린 뒤 새 종이를 안쪽에 놓으세요.');
      return;
    }
    update();
    publish();
  },()=>{
    if(dragging.current){
      simulation.current=dragging.current.before;
      setShown(simulation.current);
    }
    dragging.current=null;
    setPaperPreview(null);
  });

  const out=cupProfile(pose).low<=CUP_WATERLINE;
  const status=note||(out
    ? wet?'컵을 들어 올렸어요. 젖은 종이를 확인하고, 다시 비교하려면 옆의 새 종이로 바꾸세요.'
      : seen.includes('upright')?'마른 종이를 확인했어요. 다음에는 다시 물에 넣고 입구를 크게 기울여 보세요.'
        :'컵 몸통을 잡고 똑바로 물속에 내려 보세요. 입구가 물 밖으로 완전히 나오면 종이를 확인해요.'
    : wet?'물이 종이에 닿았어요. 컵을 다시 세워도 종이는 젖은 채예요. 들어 올려 기록하세요.'
      : shown.bubbles.length?'컵에서 공기 방울이 빠져나가고 있어요. 컵 안으로 물이 올라오는지 보세요.'
        : shown.fullyIn?'컵 속 공기가 자리를 차지해 종이는 아직 말라 있어요. 입구 가장자리를 옆으로 더 기울여 보세요.'
          :'입구를 물속으로 더 내려 보세요.');

  return <div className="grade3-observation air-cup-observation">
    <div ref={stage} className="g3-stage">
      <LabScene3D factory={airCupScene}
        state={{pose,wet,airFraction:shown.airFraction,waterline:shown.waterline,paper,spare:wet&&out,particles:shown.bubbles}}
        label="뒤집은 컵과 물이 든 수조" />
      <button type="button" className="g3-control-target" aria-label="컵 몸통, 화살표로 움직이고 Enter로 놓기"
        style={{left:pose.x+'%',top:pose.y+'%',width:'11%',height:'17%'}} {...grip('body')} />
      <button type="button" className="g3-control-target" aria-label="컵 입구, 좌우 화살표로 기울이고 Enter로 놓기"
        style={{left:(pose.x-Math.sin(pose.angle*Math.PI/180)*6)+'%',top:(pose.y+Math.cos(pose.angle*Math.PI/180)*12)+'%',width:'9%',height:'6%'}} {...grip('rim')} />
      {wet&&out&&<button type="button" className="g3-control-target" aria-label="새 종이, 물 밖의 컵으로 옮기기"
        style={{left:paper.x+'%',top:paper.y+'%',width:'9%',height:'10%'}} {...grip('paper')} />}
      <span className="observation-label">{wet?'젖은 종이':'마른 종이'}</span>
    </div>
    <dl className="air-cup-readings" aria-label="컵 속 관찰값">
      <div><dt>컵 속 공기가 차지한 공간</dt><dd>{Math.round(shown.airFraction*100)}%</dd></div>
      <div><dt>컵의 기울기</dt><dd>{Math.round(Math.abs(pose.angle))}°</dd></div>
    </dl>
    <p className="observation-result" role="status">{status}</p>
    <ul className="observation-checks" aria-label="컵 관찰 기록">
      <Observation checked={seen.includes('upright')}>곧게 넣었다 꺼냄 · 종이 마름</Observation>
      <Observation checked={seen.includes('tilted')}>기울여 공기를 빼고 꺼냄 · 종이 젖음</Observation>
    </ul>
    <p className="physics-bench-hint">컵 속 공기의 양과 물이 올라오는 속도는 모형으로 계산해요.</p>
  </div>;
}

const shoreMarks = [69, 61, 53, 45, 37];
const tideDirections = { rise: '높아진 때', fall: '낮아진 때' };
const surfaceAt = (level) => 81 - 9 * level;
const exposedAt = (level) => shoreMarks.filter((mark) => mark < surfaceAt(level)).length;

function TidePool({ value = {}, change, toolIds = [] }) {
  const stage = useRef(null);
  const [preview, setPreview] = useState(null);
  const level = value.tideLevel ?? 3;
  const direction = value.tideDirection ?? null;
  const readings = value.tideReadings ?? {};
  const history = value.tideHistory ?? Object.values(readings);
  const last = history.at(-1);
  const recorded = last?.level === level && last.from === value.tideFrom;
  const shown = preview ?? level;
  const shownDirection = shown === level ? direction : shown > level ? 'rise' : 'fall';
  const surface = surfaceAt(shown);
  const dryMarks = exposedAt(shown);
  const grip = useApparatusGrip(stage, () => level, (_part, from, _dx, dy) => {
    const reached = Math.round(limit(from - dy / 9, 1, 5) * 10) / 10;
    setPreview(reached);
    return reached;
  }, (_part, next) => { setPreview(null); move(next); }, () => setPreview(null));

  function move(next) {
    if (next === level || next < 1 || next > 5) return;
    change({ ...value, tideLevel: next, tideFrom: level, tideDirection: next > level ? 'rise' : 'fall' });
  }

  function record() {
    if (!direction || recorded || preview !== null) return;
    const from = value.tideFrom;
    const reading = { from, level, previouslyDry: exposedAt(from), dryMarks };
    const tideReadings = { ...readings, [direction]: reading };
    change({ ...value, tideReadings, tideHistory: [...history, reading], ready: Boolean(tideReadings.rise && tideReadings.fall) });
  }

  return <div className="grade3-observation">
    <div ref={stage} className="g3-stage">
      <LabScene3D factory={tideScene} state={{surface,ruler:toolIds.includes('ruler')}} label="해안 경사면과 수면에 뜬 부표" />
      <button type="button" className="g3-control-target" style={{left:'16.25%',top:(177-(92-surface)*130/68-5)/2+'%',width:'10%',height:'16%'}}
        aria-label={`수면의 부표, 현재 ${shown} 눈금. 위아래 화살표로 0.5씩, Shift와 함께 0.1씩 조절하고 Enter로 놓기`} {...grip('float',4.5,.9)} />
      <span className="observation-label">수면 {shown}눈금 · 드러난 갯벌 {dryMarks}칸</span>
    </div>
    <p className="observation-result" role="status">{shownDirection === 'rise' ? `밀물처럼 물이 들어오며 높아져요. 지금은 갯벌 ${dryMarks}칸이 드러나요.`
      : shownDirection === 'fall' ? `썰물처럼 물이 빠지며 낮아져요. 지금은 갯벌 ${dryMarks}칸이 드러나요.` : '수면에 떠 있는 부표를 잡아 물을 올리거나 내리고, 갯벌이 얼마나 보이는지 살펴봐요.'}</p>
    <button type="button" className="button primary small" onClick={record} disabled={!direction || recorded || preview !== null}><Icon name="notebook" size={17} /> 지금 물높이 기록</button>
    <ul className="observation-checks" aria-label="관찰한 물높이 변화">
      {Object.entries(tideDirections).map(([id, label]) => <Observation key={id} checked={Boolean(readings[id])}>
        {label}
      </Observation>)}
    </ul>
    {history.length > 0 && <ol className="tide-history" aria-label="밀물과 썰물 관찰 기록">{history.map((entry, i) => <li key={i}>
      {entry.level > entry.from ? '밀물' : '썰물'} · {entry.from} → {entry.level}눈금 · 드러난 갯벌 {entry.previouslyDry} → {entry.dryMarks}칸
    </li>)}</ol>}
  </div>;
}

const preventionScenes = {
  contact: {
    title: '간식 먹기 전',
    open: '모형의 표시가 블록에서 손으로, 손에서 간식으로 이어졌어요.',
    protected: '모형에서 손을 씻으니 손의 표시가 줄어 간식으로 이어지지 않았어요.',
  },
  cough: {
    title: '기침이 나올 때',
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
    <div className="g3-board">
      <PhysicsBench scene3d={preventionScene} sceneState={{selected,protectedPath,count:value.preventionRun?.count ?? 0,run:matchingRun}} label="장면 속 예방 도구 놓기" hint="도구를 사용할 자리에 두거나 받침대로 옮겨 표시가 가는 길을 비교해요."
        resetKey={`${selected}:${revision}`}
        zones={[
          { id: 'bench', label: '받침대', x: 325, y: 153, w: 100, h: 64 },
          { id: 'guard', label: selected === 'contact' ? '손 위' : '입과 코 앞',
            x: selected === 'contact' ? 200 : 93, y: 51, w: 79, h: 85 },
        ]}
        items={[{ id: 'barrier', label: selected === 'contact' ? '비누' : '옷소매',
          x: protectedPath ? (selected === 'contact' ? 200 : 93) : 325, y: protectedPath ? 60 : 148, w: 59, h: 54 }]}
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
    <div className="g3-board">
      <PhysicsBench scene3d={rulerScene} sceneState={{length:visibleLength,deflection:visiblePull/pullPerUnit,pull,
        beat:.32*Math.sqrt(370/frequency),plucks:value.plucks ?? 0,ringing:Boolean(value.current),held:Boolean(grip)}} label={isPitch ? '책상 끝에 걸친 자의 길이 바꾸기' : '책상 끝에 걸친 자 튕기기'}
        hint={isPitch ? '자 끝을 좌우로 밀어 길이를 바꾼 뒤, 위나 아래로 당겼다가 놓아요.' : '자의 끝을 위나 아래로 당겼다가 놓아요.'}
        resetKey={`${mode}:${length}:${revision}`}
        items={[{ id: 'ruler', label: '자의 끝', x: tipAt(length), y: rulerRest, w: 42, h: 46, mass: .25 }]}
        onGrab={() => setGrip({ length, pull: 0 })} onMove={(_, point) => setGrip(isPitch && Math.abs(point.y - point.startY) < 6
          ? { length: lengthAt(point.x), pull: 0 } : { length, pull: pullAt(point.y, point.startY) })}
        onCancel={() => setGrip(null)} onDrop={release} />
    </div>
    <p className="g31-readings">{isPitch
      ? <span>책상 밖으로 나온 길이 <strong>{visibleLength} cm</strong></span>
      : <span>자 끝을 당긴 거리 <strong>{grip ? tenth(Math.abs(visiblePull)) : pull} mm</strong></span>}</p>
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
