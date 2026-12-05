import React, { useEffect, useId, useRef, useState } from 'react';
import { CarFront, Warehouse } from 'lucide-react';
import { gasSettled, gasSources } from '../physics/g4Gas.js';

function CarRow({ cars, act }) {
  const helpId = useId();
  const track = useRef(null);
  const drag = useRef(null);
  const [position, setPosition] = useState(null);
  const onRoad = cars === 4;

  function cancel() {
    drag.current = null;
    setPosition(null);
  }
  useEffect(() => {
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, []);

  function moveTo(road) {
    cancel();
    if (road !== onRoad) act({ cars: road ? 4 : 1 });
  }
  function start(e) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    setPosition(Number(onRoad));
  }
  function move(e) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (Math.hypot(dx, e.clientY - d.y) > 6) d.moved = true;
    const half = track.current.getBoundingClientRect().width / 2;
    setPosition(Math.max(0, Math.min(1, Number(onRoad) + dx / half)));
  }
  function drop(e) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const { left, right, top, bottom } = track.current.getBoundingClientRect();
    const { clientX: x, clientY: y } = e;
    if (x < left || x > right || y < top || y > bottom) return cancel();
    const tapped = !d.moved && Math.hypot(x - d.x, y - d.y) <= 6;
    moveTo(tapped ? !onRoad : x >= (left + right) / 2);
  }
  function key(e) {
    if (e.key === 'Escape' && drag.current) cancel();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') moveTo(e.key === 'ArrowRight');
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const bay = { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '4px 0 54px' };
  return <>
    <p id={helpId}>한 대는 도로에서 계속 달려요. 나머지 세 대를 함께 끌어 옮겨 보세요. 차를 누르거나 좌우 방향키로도 옮길 수 있어요.</p>
    <div ref={track} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', position: 'relative', maxWidth: '24rem', margin: '.4rem 0' }}>
      <div style={{ ...bay, background: '#deedf2', borderRadius: '.65rem 0 0 .65rem' }}>
        <Warehouse aria-hidden="true" size={21} /> 차고
      </div>
      <div style={{ ...bay, color: 'white', background: '#375568', borderRadius: '0 .65rem .65rem 0' }}>
        <CarFront aria-hidden="true" size={21} /> 도로
      </div>
      <button type="button" aria-label={onRoad ? '자동차 세 대를 차고로 옮기기' : '자동차 세 대를 도로로 옮기기'}
        aria-describedby={helpId} onKeyDown={key} onBlur={cancel}
        onPointerDown={start} onPointerMove={move} onPointerUp={drop}
        onPointerCancel={cancel} onLostPointerCapture={cancel}
        onClick={e => { if (!e.detail) moveTo(!onRoad); }}
        style={{ position: 'absolute', left: ((position ?? Number(onRoad)) * 50 + 2) + '%', bottom: 5, width: '46%',
          height: 44, display: 'flex', justifyContent: 'space-evenly', alignItems: 'center', padding: 2,
          background: 'white', border: '1px solid #598296', borderRadius: '.55rem',
          touchAction: 'none', userSelect: 'none', cursor: position === null ? 'grab' : 'grabbing' }}>
        {['#136a9e', '#b04f21', '#18735d'].map(color =>
          <CarFront key={color} aria-hidden="true" color={color} size={30} style={{ maxWidth: '31%' }} />)}
      </button>
    </div>
  </>;
}

export function GasControls({ state: { gas }, act }) {
  const { Car, Plant, Forest } = gasSources(gas.cars);
  return <fieldset>
    <legend>연료를 태우며 달리는 자동차</legend>
    <CarRow cars={gas.cars} act={act} />
    <div className="story-controls-row">
      <strong role="status">도로에서 달리는 차 {gas.cars}대</strong>
      <span>자동차 옆 CO₂ 농도 {gas.air.Car.toFixed(1)}</span>
      <meter aria-label="자동차 옆 CO₂ 농도" min={0} max={20} value={gas.air.Car} />
      <span role="status">{gasSettled(gas) ? '농도가 일정해요' : '공기가 섞이며 농도가 바뀌어요'}</span>
    </div>
    <div>같은 시간 동안 CO₂를 자동차가 {Car}, 발전소가 {Plant}만큼 내보내고 숲이 {-Forest}만큼 흡수해요.
      {' '}내보낸 양이 {Car+Plant+Forest}만큼 더 많아요.</div>
    <div>자동차 옆 탐침 기록 · 1대 {gas.pair[1]?.toFixed(1) ?? '측정 전'} · 4대 {gas.pair[4]?.toFixed(1) ?? '측정 전'}</div>
    <small>수치와 변화 속도는 비교를 위해 정한 모형값이에요.</small>
  </fieldset>;
}
