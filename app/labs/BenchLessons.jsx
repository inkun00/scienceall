import React, { useRef, useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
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
        setLive({ part, position: Math.max(0, Math.min(1, held.position + direction * (event.clientY - held.y) / held.distance)) });
      },
      onPointerUp(event) {
        const held = grab.current;
        if (held?.id === event.pointerId && live?.part === part) finish(part, live.position);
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
    <div className="push-pull-stage" role="group" aria-label="문과 서랍이 있는 작업실" style={{
      '--door-open': live?.part === 'door' ? live.position : positions.door,
      '--drawer-open': live?.part === 'drawer' ? live.position : positions.drawer,
    }}>
      <div className="force-door-frame">
        <button type="button" className="force-door apparatus-grip" aria-label="문, 위로 밀거나 아래로 당기기" {...grip('door')}><i /></button>
      </div>
      <div className="force-cabinet">
        <button type="button" className="force-drawer apparatus-grip" aria-label="서랍 손잡이, 아래로 당기거나 위로 밀기" {...grip('drawer')}><i /></button>
      </div>
    </div>
    <p className="quiet-text">문을 위로 밀어 내 몸에서 멀어지게 하고, 서랍 손잡이를 아래로 당겨 내 몸 가까이 옮겨 보세요.</p>
    <p className="quiet-text" role="status">조작한 물체 {(value.forceVisits ?? []).length} / 2</p>
  </>;
}

function PanBalance({ value, change }) {
  const loads = value.panLoads ?? {};
  const panMass = (pan, arrangement) => masses.reduce((sum, mass, id) => sum + (arrangement[id] === pan ? mass : 0), 0);
  const direction = Math.sign(panMass('left', loads) - panMass('right', loads));
  const panY = (pan) => 113 + (pan === 'left' ? direction : -direction) * 14;
  const pans = Object.keys(panX);
  const items = masses.map((mass, id) => {
    const pan = loads[id];
    const peers = masses.map((_, i) => i).filter((i) => loads[i] === pan);
    const x = pan ? panX[pan] + (peers.indexOf(id) - (peers.length - 1) / 2) * 31 : 155 + 45 * id;
    const h = 18 + mass * 7;
    return { id: String(id), label: `추 ${id + 1}, ${mass} 눈금`, x, y: pan ? panY(pan) + 10 - h / 2 : 172, w: 27, h,
      content: <span className="balance-weight">{mass}</span> };
  });
  function place(id, pan) {
    const next = { ...loads, [id]: pan };
    const left = panMass('left', next), right = panMass('right', next);
    const checks = value.panChecks ?? [];
    const visited = left && right ? [...new Set([...checks, Math.sign(left - right)])] : checks;
    change({ ...value, panLoads: next, panChecks: visited, ready: value.ready || visited.length === 3 });
  }
  return <div className="pan-balance" style={{ '--beam-angle': `${-direction * 7.5}deg` }}>
    <PhysicsBench label="양팔저울" items={items} resetKey={JSON.stringify(loads)}
      hint="두 접시에 추를 놓고 수평일 때, 왼쪽이 내려갈 때, 오른쪽이 내려갈 때를 모두 관찰하세요."
      zones={pans.map((pan) => ({ id: pan, label: pan === 'left' ? '왼쪽 접시' : '오른쪽 접시',
        x: panX[pan], y: panY(pan), w: 106, h: 42 }))} onDrop={place} />
    <p className="quiet-text" role="status">{
      direction > 0 ? '왼쪽 접시가 내려갔어요.' : direction < 0 ? '오른쪽 접시가 내려갔어요.' : '양팔저울이 수평이에요.'
    } 관찰한 모습 {(value.panChecks ?? []).length} / 3</p>
  </div>;
}

const samples = [
  { id: 'iron', label: '철 고리', x: 90, className: 'iron-ring' },
  { id: 'aluminum', label: '알루미늄 판', x: 200, className: 'aluminum-plate' },
  { id: 'paper', label: '종이 카드', x: 310, className: 'paper-card' },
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
    <PhysicsBench label="자석으로 재료 검사하기" hint="막대자석을 각 재료 가까이 가져가 보세요. 어떤 재료가 자석을 따라 움직이나요?"
      resetKey={value.magnetHome ? `${value.magnetHome.x}/${value.magnetHome.y}` : 'start'}
      items={[{ id: 'magnet', label: '막대자석', x: value.magnetHome?.x ?? 200, y: value.magnetHome?.y ?? 47, w: 72, h: 27,
        content: <span className="material-magnet"><b>N</b><b>S</b></span> }]}
      zones={samples.map((sample) => ({ ...sample, y: 130, w: 94, h: 58 }))}
      onMove={(_, point) => {
        setAttracted(null);
        observe(point);
      }}
      onCancel={() => { setAttracted(null); touched.current.clear(); }}
      onDrop={finish} />
    <div className="material-objects" aria-hidden="true">
      {samples.map(({ id, x, className }) => <i key={id} className={className} style={{
        left: `${x / 4 + (id === 'iron' ? attracted?.x ?? 0 : 0)}%`,
        top: `${65 + (id === 'iron' ? attracted?.y ?? 0 : 0)}%`,
      }} />)}
    </div>
    <ul className="comparison-log" aria-label="재료 관찰 기록">
      {samples.map(({ id, label }) => <li key={id}>{label} <strong>{
        value.magnetSamples?.includes(id) ? id === 'iron' ? '끌려옴' : '그대로 있음' : '관찰 전'
      }</strong></li>)}
    </ul>
  </div>;
}

function LeverBench({ value, change }) {
  const beamMounted = Boolean(value.leverBeam);
  const supportMounted = Boolean(value.leverSupport);
  const gesture = useRef(null);
  const [stroke, setStroke] = useState(0);
  const assembled = beamMounted && supportMounted;
  function press(next) {
    setStroke(next);
    if (next >= 0.65 && !value.ready) change({ ...value, ready: true });
  }
  return <div className="lever-bench" style={{ '--press': stroke }}>
    <div className="lever-stage">
      <PhysicsBench label="지레로 상자 뚜껑 열기"
        hint="받침대를 홈에 놓고 막대의 오른쪽 끝을 뚜껑 아래에 넣으세요. 막대의 왼쪽 끝을 아래로 누르세요."
        resetKey={`${beamMounted}/${supportMounted}`}
        items={[
          { id: 'support', label: '받침대', x: supportMounted ? 245 : 96, y: supportMounted ? 134 : 158, w: 45, h: 38,
            content: <span className="lever-support" /> },
          ...(!beamMounted ? [{ id: 'beam', label: '긴 막대', x: 146, y: 52, w: 184, h: 17,
            content: <span className="lever-beam" /> }] : []),
        ]}
        zones={[
          { id: 'support', label: '받침대 홈', x: 245, y: 134, w: 49, h: 42 },
          { id: 'beam', label: '뚜껑 밑으로 막대 넣기', x: 220, y: 100, w: 73, h: 37 },
        ]}
        onDrop={(id, slot) => {
          if (id === 'support') change({ ...value, leverSupport: slot === 'support' });
          else if (slot === 'beam') change({ ...value, leverBeam: true });
        }} />
      <div className="lever-box" aria-hidden="true"><i /></div>
      {beamMounted && <button type="button" className="mounted-lever lever-beam" aria-label="지레의 왼쪽 손잡이"
        onPointerDown={(event) => {
          if (event.button || gesture.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          gesture.current = { id: event.pointerId, y: event.clientY };
        }} onPointerMove={(event) => {
          const hand = gesture.current;
          if (hand?.id === event.pointerId && assembled) {
            press(Math.max(0, Math.min(1, (event.clientY - hand.y) / (event.currentTarget.parentElement.clientHeight * .16))));
          }
        }}
        onLostPointerCapture={() => { gesture.current = null; setStroke(0); }}
        onKeyDown={(event) => {
          if (!assembled || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
          event.preventDefault();
          press(Math.max(0, Math.min(1, stroke + (event.key === 'ArrowDown' ? .24 : -.24))));
        }} />}
    </div>
    <p className="quiet-text" role="status">{
      stroke >= .65 ? '막대의 반대쪽 끝이 올라가 뚜껑이 들렸어요.' : !assembled ? '막대 밑에 받침대를 놓아 지레를 만들어요.' : '막대 왼쪽 끝을 아래로 눌러 보세요.'
    }</p>
  </div>;
}

export const benchLessons = {
  'g3-1-force/move': { title: '문과 서랍', prompt: '문을 밀고 서랍을 당겨 힘을 준 방향과 움직이는 방향을 비교해요.', Component: PushPullBench },
  'g3-1-force/level': { title: '양팔저울', prompt: '추를 두 접시에 올려 저울의 기울기를 비교해요.', Component: PanBalance },
  'g3-1-force/lever': { title: '지레와 뚜껑', prompt: '막대와 받침대를 놓고 반대쪽 끝을 눌러요.', Component: LeverBench },
  'g4-1-magnets/metal-sort': { title: '자석으로 재료 검사하기', prompt: '막대자석을 재료에 가까이 가져가 어떤 것이 움직이는지 확인해요.', Component: MagneticMaterials },
};
