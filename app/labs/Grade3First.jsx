import { formatDays } from "./frameTime.js";
import React, { useLayoutEffect, useRef, useState } from 'react';
import { animateRampPush } from '../physics/ramp.js';
import { observeSeedDishes, seedExperimentFromLegacy, seedExperimentView, seedExperimentNextDay,
  seedExperimentWater } from '../physics/seed-germination.js';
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

const waterZones = [
  { id: 'left-dish', label: '1번 씨앗 접시', x: 106, y: 142, w: 122, h: 76, shape: 'ellipse' },
  { id: 'right-dish', label: '2번 씨앗 접시', x: 294, y: 142, w: 122, h: 76, shape: 'ellipse' },
];
const seedDropper = [{ id: 'dropper', label: '물 스포이트', x: 200, y: 37, w: 49, h: 64,
  dropOffset: {x:-10.4,y:20} }];
const seedConditions = {dry:'마름',moist:'촉촉함',puddle:'물이 고임'};

function SeedsLab({ value = {}, change }) {
  const [revision, setRevision] = useState(0);
  const [migration] = useState(() => seedExperimentFromLegacy(value,Date.now()));
  const [note, setNote] = useState('');
  const [, refresh] = useState(0);
  const now = Date.now();
  const state = value.seedExperiment ?? migration;
  const view = seedExperimentView(state,now);
  const day = Math.floor(view.day);
  const dishes = observeSeedDishes(view.events,view.day);
  const compared = dishes.some((dish,i)=>dish.count===5 && dishes[1-i].firstWater===null);

  React.useEffect(() => {
    if (state.liveSince===null || state.preview) return;
    const timer = setInterval(() => refresh(Date.now()),1000);
    return () => clearInterval(timer);
  }, [state.liveSince,state.preview]);
  React.useEffect(() => {
    if (compared && !value.ready) change({...value,seedExperiment:state,ready:true});
  }, [compared,state,value,change]);

  function save(nextState, message='') {
    const nextView=seedExperimentView(nextState,Date.now());
    const nextDishes=observeSeedDishes(nextView.events,nextView.day);
    const evidence=nextDishes.some((dish,i)=>dish.count===5 && nextDishes[1-i].firstWater===null);
    change({...value,seedExperiment:nextState,ready:Boolean(value.ready || compared || evidence)});
    setNote(message);
  }
  function water(zone) {
    setRevision(n=>n+1);
    if (!zone) {setNote('스포이트 끝이 접시 안에 있을 때 놓아 주세요.');return;}
    const index=zone==='left-dish'?0:1;
    const at=Date.now();
    const next=seedExperimentWater(state,index,at);
    const nextView=seedExperimentView(next,at);
    const condition=observeSeedDishes(nextView.events,nextView.day)[index].condition;
    save(next,condition==='puddle' ? `${index+1}번 접시에 물이 고였어요. 물이 줄어들 때까지 관찰해 보세요.`
      : `${index+1}번 접시의 종이가 촉촉해졌어요.`);
  }
  function resetSeeds() {
    change({...value,seedExperiment:{liveSince:null,liveEvents:[],preview:null},ready:false});
    setRevision(n=>n+1);
    setNote('두 접시에 마른 종이와 새 콩 씨를 준비했어요.');
  }

  return <div className="g31-lab g31-seed-lab">
    <div className="g31-readings"><span>같은 콩 씨 5알씩 · 같은 온도</span><strong>{state.preview?'모형 미리 보기':'실시간 관찰'} · {formatDays(view.day)}</strong></div>
    <div className="g3-board">
      <PhysicsBench scene3d={seedsScene} sceneState={{dishes}} label="스포이트와 콩 씨 접시"
        hint="스포이트 끝을 접시 안에 맞추고 놓으면 물을 한 번 줘요. 물을 주지 않은 접시를 하나 남겨 비교해 보세요."
        resetKey={revision} zones={waterZones} items={seedDropper} onDrop={(_,zone)=>water(zone)} />
    </div>
    <div className="g31-readings seed-dishes" aria-label="접시 관찰 결과">
      {dishes.map((dish,index)=><span key={index}>{index+1}번 · {seedConditions[dish.condition]}
        {dish.firstWater!==null && <small> (첫 물: {Math.floor(dish.firstWater)}일)</small>}
        {' · '}<strong>뿌리가 나온 씨 {dish.count}알</strong></span>)}
    </div>
    <div className="g31-actions">
      <button className="button primary small" type="button" onClick={()=>save(seedExperimentNextDay(state,Date.now()))}>다음 날짜 미리 보기</button>
      {state.preview && <button className="button light small" type="button"
        onClick={()=>save({...state,preview:null},'실시간 관찰로 돌아왔어요. 미리 보기에서 준 물과 날짜는 실제 기록에 섞이지 않아요.')}>실시간 관찰로 돌아가기</button>}
      <button className="button light small" type="button" onClick={resetSeeds}>새로 심기</button>
    </div>
    <details className="seed-notebook">
      <summary>날짜별 관찰 기록</summary>
      <ul>{Array.from({length:Math.min(4,day+1)},(_,i)=>{
        const date=day-Math.min(3,day)+i;
        const sample=observeSeedDishes(view.events,date===day?view.day:date);
        return <li key={date}>{date}일 · {sample.map((d,j)=>`${j+1}번 ${d.count}알 (${seedConditions[d.condition]})`).join(' / ')}</li>;
      })}</ul>
    </details>
    <p>콩은 뿌리가 먼저 나와요. 물이 고이면 공기가 부족해 발아가 늦어질 수 있어요. 모형 날짜는 관찰 예시이고, 실제 발아 속도는 씨앗과 환경에 따라 달라요.</p>
    <p className="g31-status" role="status">{note || (compared?'물을 준 접시와 주지 않은 접시의 뿌리 수를 비교했어요.':'날짜가 지나며 두 접시에서 뿌리가 나온 씨의 수를 비교해 보세요.')}</p>
  </div>;
}

export const firstGrade3Labs = {
  'g3-1-force/ramp': { title: '화물 경사로', prompt: '미는 힘을 바꾸며 상자를 두 길 모두에서 도착시켜요.', Component: RampLab },
  'g3-1-animals/habitats': { title: '동물이 사는 지도', prompt: '동물을 잡아 몸과 생활 방식이 어울리는 장소로 옮겨요.', Component: HabitatLab },
  'g3-1-plants/leaves': { title: '잎 관찰대', prompt: '잎 네 장을 확대해 보고 가장자리 모양으로 나누어요.', Component: LeafLab },
  'g3-1-life-cycles/seeds': { title: '콩 씨 관찰 접시', prompt: '같은 콩 씨를 두 접시에 놓고 물을 준 쪽과 주지 않은 쪽을 비교해요.', Component: SeedsLab },
};
