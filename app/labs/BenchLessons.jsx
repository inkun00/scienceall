import React, { useEffect, useId, useRef, useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
import { CargoPushLab } from './CargoPushLab.jsx';
import { LabScene3D } from './LabScene3D.jsx';
import { doorAndDrawer, balanceScene, leverScene, materialsScene } from './mechanics-scenes.js';
import { limit, useApparatusGrip } from './grade3Apparatus.js';
import './bench-lessons.css';

const masses = [1, 2, 1];
const panX = { left: 91, right: 309 };

function PushPullBench({ value, change }) {
  const grab = useRef(null);
  const [live, setLive] = useState(null);
  const positions = value.forcePositions ?? { door: 0, drawer: 0 };
  function finish(part, position) {
    const visited = new Set(value.forceVisits ?? []);
    if (position >= .6) visited.add(part);
    change({ ...value, forcePositions: { ...positions, [part]: position },
      forceVisits: [...visited], ready: value.ready || visited.size === 2 });
  }
  function grip(part) {
    const direction = part === 'door' ? -1 : 1;
    const displacement = (held, event) => limit(held.position + direction * (event.clientY - held.y) / held.distance, 0, 1);
    return {
      onPointerDown(event) {
        if (event.button !== 0 || grab.current) return;
        const distance = event.currentTarget.closest('.push-pull-stage').clientHeight * .35;
        grab.current = { id: event.pointerId, y: event.clientY, position: positions[part], distance };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove(event) {
        const held = grab.current;
        if (held?.id !== event.pointerId) return;
        setLive({ part, position: displacement(held, event) });
      },
      onPointerUp(event) {
        const held = grab.current;
        if (held?.id === event.pointerId) finish(part, displacement(held, event));
      },
      onLostPointerCapture() { grab.current = null; setLive(null); },
      onKeyDown(event) {
        if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const step = (event.key === 'ArrowUp' ? -1 : 1) * direction * .2;
        finish(part, Math.max(0, Math.min(1, positions[part] + step)));
      },
    };
  }
  return <>
    <div className="push-pull-stage" role="group" aria-label="문과 서랍이 있는 작업실">
      <LabScene3D factory={doorAndDrawer} state={{...positions, ...(live && { [live.part]: live.position })}} label="경첩이 달린 문과 당겨 여는 서랍" />
      <button type="button" className="door-handle-3d scene-hit" aria-label="문, 위로 밀거나 아래로 당기기" {...grip('door')} />
      <button type="button" className="drawer-handle-3d scene-hit" aria-label="서랍 손잡이, 아래로 당기거나 위로 밀기" {...grip('drawer')} />
    </div>
    <p className="quiet-text">문을 위로 밀어 내 몸에서 멀어지게 하고, 서랍 손잡이를 아래로 당겨 내 몸 가까이 옮겨 보세요.</p>
    <p className="quiet-text" role="status">조작한 물체 {(value.forceVisits ?? []).length} / 2</p>
  </>;
}

// A damped beam rotates about its central pivot under the difference in pan loads.
function useBeamAngle(difference) {
  const target = Math.max(-.17, Math.min(.17, difference * .075));
  const motion = useRef({ angle: target, velocity: 0 });
  const [angle, show] = useState(target);
  useEffect(() => {
    const m = motion.current;
    let frame;
    let previous = performance.now();
    function step(now) {
      const elapsed = Math.min(.1, (now - previous) / 1000);
      previous = now;
      const count = Math.max(1, Math.ceil(elapsed * 120));
      const dt = elapsed / count;
      for (let i = 0; i < count; i++) {
        m.velocity += (32 * (target - m.angle) - 6 * m.velocity) * dt;
        m.angle += m.velocity * dt;
      }
      if (Math.abs(m.angle - target) < .0002 && Math.abs(m.velocity) < .002) {
        m.angle = target; m.velocity = 0; show(target);
      } else { show(m.angle); frame = requestAnimationFrame(step); }
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return angle;
}

function PanBalance({ value, change }) {
  const loads = value.panLoads ?? {};
  const panMass = (pan, arrangement) => masses.reduce((sum, mass, id) => sum + (arrangement[id] === pan ? mass : 0), 0);
  const difference = panMass('left', loads) - panMass('right', loads);
  const direction = Math.sign(difference);
  const angle = useBeamAngle(difference);
  const panY = (pan) => 113 + (pan === 'left' ? 1 : -1) * 109 * Math.sin(angle);
  const pans = Object.keys(panX);
  const items = masses.map((mass, id) => {
    const pan = loads[id];
    const peers = masses.map((_, i) => i).filter((i) => loads[i] === pan);
    const x = pan ? panX[pan] + (peers.indexOf(id) - (peers.length - 1) / 2) * 31 : 155 + 45 * id;
    const h = 18 + mass * 7;
    return { id: String(id), label: `추 ${id + 1}, ${mass} 눈금`, x, y: pan ? panY(pan) + 10 - h / 2 : 172, w: 27, h, seated: Boolean(pan) };
  });
  function place(id, pan) {
    const next = { ...loads, [id]: pan };
    const left = panMass('left', next), right = panMass('right', next);
    const checks = value.panChecks ?? [];
    const visited = left && right ? [...new Set([...checks, Math.sign(left - right)])] : checks;
    change({ ...value, panLoads: next, panChecks: visited, ready: value.ready || visited.length === 3 });
  }
  return <div className="pan-balance">
    <PhysicsBench scene3d={balanceScene} sceneState={{angle}} label="양팔저울" items={items} resetKey={JSON.stringify(loads)}
      hint="두 접시에 추를 놓고 수평일 때, 왼쪽이 내려갈 때, 오른쪽이 내려갈 때를 모두 관찰하세요."
      zones={pans.map((pan) => ({ id: pan, label: pan === 'left' ? '왼쪽 접시' : '오른쪽 접시',
        x: panX[pan], y: panY(pan), w: 106, h: 42 }))} onDrop={place} />
    <p className="quiet-text" role="status">{
      direction > 0 ? '왼쪽 접시가 내려갔어요.' : direction < 0 ? '오른쪽 접시가 내려갔어요.' : '양팔저울이 수평이에요.'
    } 관찰한 모습 {(value.panChecks ?? []).length} / 3</p>
  </div>;
}

const samples = [
  { id: 'iron', label: '철 고리', x: 90 },
  { id: 'aluminum', label: '알루미늄 판', x: 200 },
  { id: 'paper', label: '종이 카드', x: 310 },
];
function MagneticMaterials({ value, change }) {
  const touched = useRef(new Set());
  const [attracted, setAttracted] = useState(null);
  function observe(point) {
    for (const sample of samples) {
      if (Math.hypot(sample.x - point.x, 130 - point.y) > 48) continue;
      touched.current.add(sample.id);
      if (sample.id === 'iron') setAttracted({ x: (point.x - sample.x) / 4, y: (point.y - 130) / 2 });
    }
  }
  function finish(_, _zone, point) {
    observe(point);
    const tested = [...new Set([...(value.magnetSamples ?? []), ...touched.current])];
    touched.current.clear();
    setAttracted(null);
    change({ ...value, magnetSamples: tested, magnetHome: { x: point.x, y: point.y },
      ready: value.ready || tested.length === samples.length });
  }
  return <div className="magnetic-materials">
    <PhysicsBench scene3d={materialsScene} sceneState={{attracted}} label="자석으로 재료 검사하기" hint="막대자석을 각 재료 가까이 가져가 보세요. 어떤 재료가 자석을 따라 움직이나요?"
      resetKey={value.magnetHome ? `${value.magnetHome.x}/${value.magnetHome.y}` : 'start'}
      items={[{ id: 'magnet', label: '막대자석', x: value.magnetHome?.x ?? 200, y: value.magnetHome?.y ?? 47, w: 72, h: 27 }]}
      zones={samples.map((sample) => ({ ...sample, y: 130, w: 94, h: 58 }))}
      onMove={(_, point) => {
        setAttracted(null);
        observe(point);
      }}
      onCancel={() => { setAttracted(null); touched.current.clear(); }}
      onDrop={finish} />
    <ul className="comparison-log" aria-label="재료 관찰 기록">
      {samples.map(({ id, label }) => <li key={id}>{label} <strong>{
        value.magnetSamples?.includes(id) ? id === 'iron' ? '끌려옴' : '그대로 있음' : '관찰 전'
      }</strong></li>)}
    </ul>
  </div>;
}

// A 30 cm beam lifts a closed lid once the applied moment exceeds the resisting moment.
const liftsLid = (arm, force, load) => force * arm > load * (30 - arm);

function LeverBench({ value, change }) {
  const beamMounted = Boolean(value.leverBeam);
  const supportMounted = Boolean(value.leverSupport);
  const arm = value.leverArm ?? 21;
  const load = value.leverLoad ?? 4;
  const savedForce = value.leverForce ?? 0;
  const stage = useRef(null);
  const helpId = useId();
  const [preview, setPreview] = useState(null);
  const force = preview ?? savedForce;
  const trials = value.leverTrials ?? [];
  const assembled = beamMounted && supportMounted;
  // In board coordinates the hand is at x=120 and the lid is at x=300 (6 units/cm).
  const loadArm = 30 - arm;
  const lifted = assembled && liftsLid(arm, force, load);
  const angle = lifted ? Math.min(18, 180 / Math.PI * Math.asin(2.5 / arm)) : 0;
  const lidAngle = 180 / Math.PI * Math.asin(loadArm * 6 * Math.sin(angle * Math.PI / 180) / 84);
  const recorded = trials.some((trial) => trial.arm === arm && trial.force === force && trial.load === load);
  function update(patch) {
    const next = { ...value, ...patch };
    const nextArm = next.leverArm ?? 21;
    const opened = next.leverBeam && next.leverSupport && liftsLid(nextArm, next.leverForce ?? 0, next.leverLoad ?? 4);
    change({ ...next, ready: Boolean(next.ready || opened) });
  }
  const grip = useApparatusGrip(stage, () => savedForce, (_part, initial, _dx, dy) => {
    const next = Math.round(limit(initial + dy, 0, 24) * 2) / 2;
    setPreview(next);
    return next;
  }, (_part, next) => {
    setPreview(null);
    update({ leverForce: next });
  }, () => setPreview(null));
  return <div className="lever-bench" style={{ '--beam-pivot': `${arm / 30 * 100}%`, '--lever-angle': `${-angle}deg`, '--lid-angle': `${lidAngle}deg` }}>
    <div className="lever-stage" ref={stage}>
      <PhysicsBench scene3d={leverScene} sceneState={{arm,beamMounted,supportMounted,angle,lidAngle}} label="지레로 상자 뚜껑 열기"
        hint="받침대를 막대 아래 띠에 놓고 막대를 뚜껑 밑에 끼워요. 손잡이를 아래로 눌러 힘을 정한 뒤 받침대를 옮겨 비교해요."
        resetKey={`${beamMounted}/${supportMounted}/${arm}`}
        items={[
          { id: 'support', label: '받침대', x: supportMounted ? 120 + arm * 6 : 96, y: supportMounted ? 127 : 158, w: 45, h: 38 },
          ...(!beamMounted ? [{ id: 'beam', label: '긴 막대', x: 146, y: 52, w: 184, h: 17 }] : []),
        ]}
        zones={[
          { id: 'support', label: '받침대 놓는 곳', x: 210, y: 132, w: 126, h: 32 },
          { id: 'beam', label: '뚜껑 밑으로 막대 넣기', x: 220, y: 100, w: 73, h: 37 },
        ]}
        onDrop={(id, slot, point) => {
          if (id === 'support') update({ leverSupport: slot === 'support',
            leverArm: slot === 'support' ? limit(Math.round((point.x - 120) / 6), 5, 25) : arm });
          else if (slot === 'beam') update({ leverBeam: true });
        }} />
      {beamMounted && <div className="mounted-lever">
        <button type="button" className="lever-handle" aria-label="지레의 왼쪽 손잡이"
          disabled={!assembled} aria-describedby={helpId} {...grip('handle', 1, .5)} />
      </div>}
    </div>
    <label className="lever-load">뚜껑의 저항 <strong>{load} N</strong>
      <input type="range" min="2" max="8" value={load} aria-label="뚜껑의 저항" aria-valuetext={`${load} 뉴턴`}
        onChange={(event) => update({ leverLoad: Number(event.target.value) })} />
    </label>
    {assembled && <p className="quiet-text">받침대에서 손잡이까지 {arm} cm · 뚜껑까지 {loadArm} cm</p>}
    <p className="quiet-text" id={helpId}>손잡이를 아래로 끌면 힘이 커져요. 키보드로는 위아래 화살표로 힘을 바꾸고 Enter로 정해요.</p>
    <p className="apparatus-reading" role="status">{assembled ? `누르는 힘 ${force} N · ${lifted ? '뚜껑이 들렸어요' : '뚜껑이 닫혀 있어요'}` : '막대와 받침대를 놓아 지레를 만들어요.'}</p>
    <button type="button" className="button primary small" disabled={!assembled || preview !== null || recorded}
      onClick={() => update({ leverTrials: [...trials, { arm, force, load, lifted }] })}>지레 관찰 기록</button>
    {trials.length > 0 && <ol className="lever-history" aria-label="지레 관찰 기록">{trials.map((trial, i) => <li key={i}>
      손잡이 쪽 {trial.arm} cm · 뚜껑 쪽 {30 - trial.arm} cm · 저항 {trial.load} N · 누르는 힘 {trial.force} N · {trial.lifted ? '들림' : '닫힘'}
    </li>)}</ol>}
  </div>;
}

export const benchLessons = {
  'g3-1-force/move': {
    title: '산마루 화물창고 실험대',
    prompt: '보관함 문을 밀고 서랍을 당긴 뒤, 같은 바닥에서 빈 상자와 책 상자를 직접 출발시켜 보세요.',
    mode: '3D',
    Component: CargoPushLab,
  },
  'g3-1-force/level': { title: '양팔저울', prompt: '추를 두 접시에 올려 저울의 기울기를 비교해요.', Component: PanBalance },
  'g3-1-force/lever': { title: '지레와 뚜껑', prompt: '같은 힘으로 누를 때 받침대를 어디에 두면 뚜껑이 들릴까요?', Component: LeverBench },
  'g4-1-magnets/metal-sort': { title: '자석으로 재료 검사하기', prompt: '막대자석을 재료에 가까이 가져가 어떤 것이 움직이는지 확인해요.', Component: MagneticMaterials },
};
