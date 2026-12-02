import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { mixWaterAndIce, readWaterMixture, stepWaterMixture } from '../physics/water-ice-mixture.js';
import { addKettleWater, createKettle, kettleCutout, kettleHighCutout, kettleRating, kettleVaporRate, stepKettle } from '../physics/kettle.js';
import { kettleRangePosition } from './kettle-boil-control.js';
import { advanceMixPour, cubeMass, iceBinCapacity, mixInputs as inputFor } from '../physics/mix-pouring.js';
import { PowerControls } from './PowerControls.jsx';
import { WaterValve } from './WaterValve.jsx';
import { kettleControls, kettleTaps } from './water-equipment.js';
import { PhysicsBench } from './PhysicsBench.jsx';
import { ProbeGrip } from './ProbeGrip.jsx';
import { advanceProbe, probeContact, probeLength, probePoint, probeVessels } from '../physics/immersion-probe.js';
import { mixingScene } from './grade4WetScenes.js';
import './water-ice-mix.css';

const pourZone = { id: 'pour', label: '그릇 위', x: 200, y: 66, w: 105, h: 60 };
const seats = {
  plate: { id: 'plate', label: '가열판', x: 66, y: 125, w: 92, h: 64 },
  rest: { id: 'rest', label: '주전자 받침', x: 66, y: 43, w: 92, h: 64 },
};
const mixZones = [pourZone, ...Object.values(seats), { id: 'drain', label: '배수대', x: 328, y: 153, w: 110, h: 74 }];
const grams = (mass) => mass > 0 && mass < .05 ? '0.1 g 미만' : Number(mass.toFixed(1)) + ' g';
const degrees = (celsius) => celsius.toFixed(1) + ' °C';
const iceDispenser = { x: 375, y: 32, label: '얼음 보충기' };

function kettleLidOpen(tap, probeDock, probeDrag, pot) {
  if (tap === 'fresh' || tap === 'chilled') return true;
  if (!probeDrag) return probeDock === 'water';
  const tip = probeDrag.y + probeLength;
  return Math.abs(probeDrag.x - pot.x) < 18 && tip >= pot.y - 19 && probeDrag.y < pot.y - 8;
}

function initialState(value) {
  const existing = value.kettle || value.before || value.placed;
  return { ...value, kettle: existing ? createKettle(value.kettle, value.before?.waterTemperature) : createKettle({waterMass: 0}, 20),
    probeDock: ['water', 'bowl'].includes(value.probeDock) ? value.probeDock : 'rack',
    probeTemperature: Number.isFinite(value.probeTemperature) ? value.probeTemperature : 20,
    kettleConnected: value.kettleConnected ?? (value.kettle?.heaterOn === true),
    speed: 1, // Normalize previously saved accelerated sessions on the next write.
    seat: value.seat === 'plate' || value.seat === 'rest' ? value.seat : (existing ? 'plate' : 'rest'),
    iceStock: Math.max(0, Math.min(iceBinCapacity, value.iceStock ?? (iceBinCapacity - (value.placed?.ice?.mass ?? 0)))),
    drainedMass: value.drainedMass ?? 0, spilledMass: value.spilledMass ?? 0,
    placed: value.placed ?? {}, trials: value.trials ?? [],
    meltedMass: value.meltedMass ?? mixWaterAndIce(inputFor(value.placed)).meltedMass };
}

function explainMix(result) {
  if (!result.stable) return '물이 얼음에 열을 주고 있어요. 그릇 속 물 온도와 남은 얼음의 양을 관찰해 보세요.';
  if (result.meltedMass === 0) return '물과 얼음이 모두 0 °C예요. 얼음의 양이 그대로 유지돼요.';
  if (result.remainingIce > 0) return '물이 0 °C까지 식었어요. 그릇 안에 물과 얼음이 함께 남아 있어요.';
  return '얼음이 모두 녹았어요. 물의 전체 질량을 처음 넣은 물과 얼음의 질량과 비교해 보세요.';
}

export function WaterIceMixLab({ value = {}, change }) {
  const [state, setState] = useState(() => initialState(value));
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [pouring, setPouring] = useState(null);
  const [plugPose, setPlugPose] = useState(null);
  const [probeDrag, setProbeDrag] = useState(null);
  const movingProbe = useRef(null);
  const poses = useRef({});
  const [valve, setValve] = useState(null);
  const supply = useRef(null);
  const dispenser = useRef(0);
  const [onBase, setOnBase] = useState(state.seat === 'plate');
  const contact = useRef(onBase);
  const live = useRef(state);
  const write = useRef(change);
  const gesture = useRef(null);
  const dirty = useRef(false);
  write.current = change;

  function update(patch, persist = true) {
    const next = { ...live.current, ...patch };
    live.current = next;
    setState(next);
    dirty.current = !persist;
    if (persist) write.current(next);
  }

  function setContact(yes) {
    if (contact.current === yes) return;
    contact.current = yes;
    setOnBase(yes);
  }

  useEffect(() => {
    let previous = performance.now();
    let checkpoint = previous;
    function flush() {
      if (dirty.current) { write.current(live.current); dirty.current = false; }
    }
    function tick() {
      const now = performance.now();
      const s = live.current;
      const dt = (now - previous) / 1000;
      previous = now;
      if (document.hidden) return;
      const lidOpen = kettleLidOpen(supply.current, s.probeDock, movingProbe.current, poses.current.water ?? seats[s.seat]);
      let kettle = stepKettle(s.kettle, contact.current, dt, s.kettleConnected, lidOpen);
      let iceStock = s.iceStock;
      if (supply.current === 'cubes' && !gesture.current) {
        dispenser.current += dt;
        const cubes = Math.floor(dispenser.current / .35);
        dispenser.current -= cubes * .35;
        iceStock = Math.min(iceBinCapacity, iceStock + cubes * cubeMass);
      } else if (supply.current && s.seat === 'rest' && !gesture.current) {
        kettle = addKettleWater(kettle, supply.current === 'chilled' ? 0 : 15, 60 * dt);
      }
      const meltedMass = stepWaterMixture(inputFor(s.placed), s.meltedMass, dt);
      let patch, tilt;
      if (gesture.current && !gesture.current.released) {
        const transfer = advanceMixPour({ ...s, kettle, meltedMass, iceStock }, gesture.current,
          poses.current.bowl ?? { x: 200, y: 149 }, dt);
        setPouring(transfer.visual);
        patch = transfer.patch;
        tilt = transfer.visual;
      }
      const mixture = readWaterMixture(inputFor(patch?.placed ?? s.placed), patch?.meltedMass ?? meltedMass);
      const vessels = probeVessels(poses.current, patch?.kettle ?? kettle, mixture, s.seat, tilt);
      const touch = probeContact(movingProbe.current ?? probePoint(s.probeDock, vessels), vessels);
      const probeTemperature = advanceProbe(s.probeTemperature, vessels[touch]?.temperature, dt);
      if (patch || iceStock !== s.iceStock || kettle.waterMass !== s.kettle.waterMass || Math.abs(kettle.waterTemperature - s.kettle.waterTemperature) > 1e-8 ||
        Math.abs(kettle.plateTemperature - s.kettle.plateTemperature) > 1e-8 ||
        Math.abs(kettle.potTemperature - s.kettle.potTemperature) > 1e-8 || kettle.poweredSeconds !== s.kettle.poweredSeconds ||
        s.kettle.heaterOn !== kettle.heaterOn ||
        meltedMass !== s.meltedMass || Math.abs(probeTemperature - s.probeTemperature) > .00001) {
        update({ kettle, meltedMass, probeTemperature, iceStock, ...patch }, false);
      }
      if (now - checkpoint > 1200) { flush(); checkpoint = now; }
    }
    function visibilityChanged() {
      previous = performance.now();
      if (document.hidden) flush();
    }
    const timer = window.setInterval(tick, 100);
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  function move(kind, point) {
    const held = gesture.current;
    if (!held || held.released) return;
    held.point = point;
    held.maxY = Math.max(held.maxY ?? point.startY ?? point.y, point.y);
    if (kind === 'water') setContact(held.origin === 'plate' && Math.abs(point.x - seats.plate.x) < 4 && Math.abs(point.y - seats.plate.y) < 2);
  }
  function liftHand(event) {
    const held = gesture.current;
    if (!held || event.target.closest('[data-body-id]')?.dataset.bodyId !== held.kind) return;
    held.released = true;
    setPouring(null);
  }
  function adjustTilt(event) {
    const held = gesture.current;
    if (!held || held.released) return;
    const key = event.key.toLowerCase();
    if (key === 'q' || key === 'e') {
      event.preventDefault();
      held.adjustment = Math.min(90, Math.max(-90, held.adjustment + (key === 'e' ? 5 : -5)));
    } else if (key === 'enter' || key === ' ' || key === 'escape') liftHand(event);
  }
  function end(kind, zone) {
    const held = gesture.current;
    if (kind === 'water') {
      const seat = zone === 'plate' || zone === 'rest' ? zone : zone === 'pour' || zone === 'drain' ? 'rest' : held?.origin ?? 'rest';
      setContact(seat === 'plate');
      update({ seat });
    }
    gesture.current = null;
    setPouring(null);
    setRevision((n) => n + 1);
  }

  const { kettle, placed, trials, seat } = state;
  const input = inputFor(placed);
  const result = readWaterMixture(input, state.meltedMass);
  const mixed = Boolean(placed.water && placed.ice);
  const duplicate = trials.some((t) => t.waterMass === input.waterMass && t.iceMass === input.iceMass
    && Math.abs(t.waterTemperature - input.waterTemperature) < .05);
  const electric = { connected: state.kettleConnected, on: kettle.heaterOn, power: kettle.power, plugPose, restPose: state.kettlePlugRest };
  const vessels = probeVessels(poses.current, kettle, result, seat, pouring);
  const point = probeDrag ?? probePoint(state.probeDock, vessels);
  const source = probeContact(point, vessels);
  const mediumName = { water: '주전자 속 물', bowl: '그릇 속 물' }[source] ?? '공기';
  const probe = { point, dock: state.probeDock, temperature: state.probeTemperature, drag: probeDrag };
  const lidOpen = kettleLidOpen(valve, state.probeDock, probeDrag, vessels.water);
  function moveProbe(point) {
    movingProbe.current = point;
    setProbeDrag(point);
  }
  const thermometerLog = state.thermometerLog ?? [];
  function useValve(id) {
    supply.current = id;
    dispenser.current = 0;
    setValve(id);
    if (id) setNotice('');
    else if (dirty.current) update({});
  }
  function adjust(patch) {
    const s = live.current;
    update({ kettleConnected: patch.connected ?? s.kettleConnected, kettlePlugRest: patch.restPose ?? s.kettlePlugRest, kettle: { ...s.kettle,
      heaterOn: patch.on ?? s.kettle.heaterOn, power: patch.power ?? s.kettle.power } });
  }
  return <div className="water-ice-mix">
    <p className="mix-model"><Icon name="lab" size={17} /> 실험실은 1기압, 20 °C, 상대습도 50%예요. 얼음은 0 °C에서 시작하고 그릇은 단열되어 있어요. 가열판의 선택기를 ‘끓임’으로 옮기면 물이 끓을 때 온도와 질량을 관찰할 수 있어요.</p>
    <div className="grade4-apparatus mix-apparatus"
      onPointerUpCapture={liftHand} onPointerCancelCapture={liftHand} onKeyDownCapture={adjustTilt}>
      <PhysicsBench label="주전자, 가열판, 얼음 통, 단열 그릇과 배수대가 있는 실험대" zones={mixZones} resetKey={revision} scene3d={mixingScene}
        sceneState={{ seat, lidOpen, kettleMass: kettle.waterMass, kettleTemperature: kettle.waterTemperature, heatMode:kettle.heatMode, vaporRate:kettleVaporRate(kettle), electric,
          liquidMass: result.liquidMass, iceMass: result.remainingIce, iceStock: state.iceStock, bowlTemperature: result.temperature,
          meltedMass: result.meltedMass, spilledMass: state.spilledMass, pouring, valve, probe }}
        items={[
          { id: 'water', label: '물 주전자', x: seats[seat].x, y: seats[seat].y, w: 76, h: 63 },
          { id: 'ice', label: '얼음 통', x: 330, y: 61, w: 65, h: 47, seated: true },
          { id: 'bowl', label: '단열 그릇', x: 200, y: 149, w: 77, h: 49, seated: true },
        ]}
        onBodyPosition={(id, position) => { if (id === 'water' || id === 'bowl') poses.current[id] = { x: position.x, y: position.y }; }}
        onGrab={(id) => {
          gesture.current = { kind: id, origin: live.current.seat, point: null, cube: 0, adjustment: 0, released: false };
          if (id === 'water') { useValve(null); setContact(false); }
        }}
        onMove={move} onDrop={end} onCancel={() => {
          gesture.current = null;
          setContact(live.current.seat === 'plate');
          setPouring(null);
        }}>
        <PowerControls layout={kettleControls} state={electric} onChange={adjust} onPreview={setPlugPose} />
        <button type="button" className="appliance-part kettle-range" aria-label="가열판 끓이기 선택기" title="85도 차단과 끓이기 전환"
          aria-pressed={kettle.heatMode === 'boil'} style={{ left: kettleRangePosition.x / 4 + '%', top: kettleRangePosition.y / 2 + '%' }}
          onClick={() => { const pot = live.current.kettle; update({kettle:{...pot,heatMode:pot.heatMode === 'boil' ? 'low' : 'boil'}}); }} />
        <ProbeGrip point={point} onMove={moveProbe} onCancel={() => moveProbe(null)} onPlace={p => {
          update({ probeDock: probeContact(p, vessels, true) ?? 'rack' });
          moveProbe(null);
        }} />
        {Object.entries(kettleTaps).map(([id, tap]) => <WaterValve key={id} tap={tap} disabled={seat !== 'rest' || kettle.waterMass >= 250}
          onOpen={() => useValve(id)} onClose={() => useValve(null)} />)}
        <WaterValve tap={iceDispenser} disabled={state.iceStock >= iceBinCapacity || !!gesture.current}
          onOpen={() => useValve('cubes')} onClose={() => useValve(null)} />
      </PhysicsBench>
    </div>
    <div className="mix-heat-panel" role="group" aria-label="주전자 가열판">
      <span>출력 설정 <strong>{kettle.power}%</strong></span>
      <span>공급 전력 <strong>{state.kettleConnected && kettle.heaterOn ? kettleRating * kettle.power / 100 : 0} W</strong></span>
      <span>가열판 <strong>{degrees(kettle.plateTemperature)}</strong></span>
      <span>누적 가열 시간 <strong>{Math.floor(kettle.poweredSeconds / 60)}분 {Math.floor(kettle.poweredSeconds % 60)}초</strong></span>
      <small>{kettle.heatMode === 'boil' ? '끓이기 · 판 '+kettleHighCutout+' °C 차단' : '저온 · 판 '+kettleCutout+' °C 차단'}{kettle.cutoutTripped && ' · 자동 차단됨'}</small>
    </div>
    <div className="mix-preparation"><span>주전자 속 물 <strong>{grams(kettle.waterMass)}</strong></span>
      <span>얼음 통 <strong>{grams(state.iceStock)}</strong></span><span>배수대에 버린 양 <strong>{grams(state.drainedMass)}</strong></span>
      <span>받침에 흘린 양 <strong>{grams(state.spilledMass)}</strong></span>
      <span>증발한 물 <strong>{grams(kettle.evaporatedMass)}</strong></span>
      {kettle.waterMass === 0 && kettle.potTemperature > 25 && <span>빈 주전자 금속 <strong>{degrees(kettle.potTemperature)}</strong></span>}</div>
    <p className="mix-instructions">{onBase ? '주전자가 가열판에 닿아 있어요.' : '주전자가 가열판에서 떨어져 있어요.'} 받침대에서 급수 손잡이를 눌러 물을 받아요. 가열판에 주전자를 놓고 플러그·스위치·출력 손잡이를 조작해요. 주둥이가 그릇 안을 향하도록 들어 올리면 더 기울어져요. 키보드로 잡은 뒤 E와 Q로 기울기를 바꿀 수 있어요. 배수대 위에서 그릇을 기울여 비우고, 얼음 통은 보충기에서 다시 채워요.</p>
    <dl className="mix-readings" aria-label="현재 그릇 속 측정값">
      <div><dt>전체 양</dt><dd>{grams(result.totalMass)}</dd></div>
      <div><dt>물</dt><dd>{grams(result.liquidMass)}</dd></div>
      <div><dt>남은 얼음</dt><dd>{grams(result.remainingIce)}</dd></div>
    </dl>
    <div className="mix-instrument">
      <output aria-label="탐침 온도계 측정값"><span>탐침 온도계 · {mediumName}</span> <strong>{degrees(state.probeTemperature)}</strong></output>
      <button type="button" className="button light small" onClick={() => update({ thermometerLog: [...thermometerLog,
        { time: Date.now(), medium: mediumName, temperature: Number(state.probeTemperature.toFixed(1)) }] })}>온도계 눈금 기록</button>
    </div>
    <p className="quiet-text">온도계 손잡이를 잡아 탐침 끝을 물에 담가 보세요. 그릇 가장자리에 놓으면 고정되어 눈금 변화를 지켜볼 수 있어요.</p>
    {thermometerLog.length > 0 && <ol className="probe-log" aria-label="온도계 관찰 기록">{thermometerLog.map((reading, i) =>
      <li key={i}>{new Date(reading.time).toLocaleTimeString('ko-KR')} · {reading.medium} · {degrees(reading.temperature)}</li>)}</ol>}
    <p className="g4-observation" role="status">{notice || (mixed ? explainMix(result)
      : placed.water ? '물만 넣었어요. 얼음을 넣으면 어떻게 달라질까요?'
        : placed.ice ? '얼음만 넣었어요. 물을 준비해 넣어 보세요.' : '물을 준비해 붓고, 얼음이 얼마나 녹는지 비교해요.')}</p>
    <div className="lab-actions"><button type="button" className="button primary small" disabled={!mixed || !result.stable || duplicate}
      onClick={() => update({ trials: [...live.current.trials, input] })}><Icon name="notebook" size={17} />{duplicate ? '기록했어요' : '혼합 결과 기록'}</button></div>
    {trials.length > 0 && <div className="mix-history"><h4>기록한 혼합 조건 비교</h4><ul className="mix-results">{trials.map((trial, index) => {
      const recorded = mixWaterAndIce(trial);
      return <li key={index}><div><strong>{index + 1}.</strong> 물 {grams(trial.waterMass)} · {degrees(trial.waterTemperature)} · 얼음 {grams(trial.iceMass)}</div>
        <div>섞은 뒤 {degrees(recorded.temperature)} · 남은 얼음 {grams(recorded.remainingIce)} · 전체 {grams(recorded.totalMass)}</div></li>;
    })}</ul></div>}
  </div>;
}
