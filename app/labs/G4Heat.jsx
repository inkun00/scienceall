import React from 'react';
import { HEAT_MINUTES, heatReading, heatReady, heatRecorded, shadeLabel } from '../physics/g4Heat.js';

function FabricEdge({ shade, preview, disabled, act, helpId }) {
  const drag = React.useRef(null);
  function setShade(value) {
    const next = Math.round(value / 25) * 25;
    if (next !== (drag.current?.start ?? shade)) act({ type: 'heat-shade', shade: next });
  }
  function position(e) {
    const roof = e.currentTarget.parentElement.getBoundingClientRect();
    return Math.max(0, Math.min(100, (e.clientX - roof.left - drag.current.offset) / roof.width * 100));
  }
  const cancel = React.useCallback(() => {
    if (!drag.current) return;
    const { id, handle } = drag.current;
    drag.current = null;
    preview(null);
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
  }, [preview]);
  React.useEffect(() => {
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, [cancel]);
  function finish(e) {
    if (drag.current?.id !== e.pointerId) return;
    // Only a release changes the model. Cancellation also preserves a finished run.
    const rect=e.currentTarget.parentElement.getBoundingClientRect();
    if (e.type === 'pointerup' && e.clientX>=rect.left-24 && e.clientX<=rect.right+24 &&
        e.clientY>=rect.top-24 && e.clientY<=rect.bottom+24) setShade(position(e));
    cancel();
  }
  return <div role="slider" tabIndex={0} aria-label="오른쪽 지붕의 그늘막 손잡이"
    aria-describedby={helpId} aria-disabled={disabled} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={Math.round(shade)} aria-valuetext={`지붕의 ${Math.round(shade)}%를 덮었어요`}
    onPointerDown={e => {
      if (disabled || drag.current || !e.isPrimary || e.button !== 0) return;
      const handle = e.currentTarget;
      const rect = handle.getBoundingClientRect();
      handle.setPointerCapture(e.pointerId);
      handle.focus({ preventScroll: true });
      drag.current = { id: e.pointerId, handle, start: shade, offset: e.clientX - rect.left - rect.width / 2 };
      preview(shade);
    }}
    onPointerMove={e => {
      if (drag.current?.id === e.pointerId) preview(position(e));
    }}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onBlur={cancel}
    onKeyDown={e => {
      if (drag.current) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
        return;
      }
      const next = { ArrowRight: shade + 25, ArrowUp: shade + 25,
        ArrowLeft: shade - 25, ArrowDown: shade - 25, Home: 0, End: 100 }[e.key];
      if (disabled || next === undefined) return;
      e.preventDefault();
      setShade(Math.max(0, Math.min(100, next)));
    }}
    style={{
      position: 'absolute', top: 0, left: shade + '%', transform: 'translateX(-50%)',
      width: 44, height: '100%', display: 'grid', placeItems: 'center', touchAction: 'none',
      userSelect: 'none', cursor: disabled ? 'default' : 'ew-resize',
    }}>
    <span aria-hidden="true" style={{
      height: '100%', width: 8, borderRadius: 4, background: '#15464d',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <span style={{ background: '#15464d', color: 'white', border: '2px solid white',
        borderRadius: 6, padding: '0 4px', fontSize: 18, lineHeight: 1.4 }}>↔</span>
    </span>
  </div>;
}

function Roof({ name, temp, shade, children }) {
  return <div style={{ flex: '1 1 0', minWidth: 0, textAlign: 'center', background: '#fff', borderRadius: 10, padding: '8px 4px' }}>
    <strong>{name}</strong>
    <div style={{
      position: 'relative', height: 52, borderRadius: 4, margin: '6px 18px',
      background: 'repeating-linear-gradient(#f19c59 0 7px,#ab562c 8px 9px)',
    }}>
      <div style={{
        width: shade + '%', height: '100%', borderRadius: '4px 0 0 4px',
        background: 'repeating-linear-gradient(90deg,#216b72 0 12px,#81ced1 12px 24px)',
      }} />
      {children}
    </div>
    <div>그늘 {Math.round(shade)}%</div>
    <strong style={{ fontSize: '1.2rem', fontVariantNumeric: 'tabular-nums' }}>{temp} °C</strong>
  </div>;
}

export function HeatControls({ state, act }) {
  const s = state.heat;
  const helpId = React.useId();
  const [preview, setPreview] = React.useState(null);
  const shade = preview ?? s.shade;
  const minutes = s.minutes;
  const { left, right } = heatReading(s);
  const done = minutes === HEAT_MINUTES;
  const recorded = heatRecorded(s);
  return <section aria-label="그늘막 실험" style={{
    flex: '1 0 100%', minWidth: 0, boxSizing: 'border-box', borderRadius: 12,
    padding: 10, background: '#edf4f6', color: '#1b3847', lineHeight: 1.5, fontSize: '.92rem',
  }}>
    <strong>그늘막을 넓게 펼치면 지붕이 덜 뜨거워질까요?</strong>
    <div>같은 햇빛 아래에 똑같은 지붕 두 개를 놓았어요. 둘 다 32 °C에서 시작해요.</div>
    <div id={helpId}>오른쪽 지붕의 ↔ 손잡이를 끌어 보세요. 지붕을 4분의 1씩 덮거나 걷을 수 있어요. 방향키로도 움직여요. 놓는 순간부터 그늘이 바뀌어요. 비교 중에는 그동안 받은 열이 남아 있어요.</div>
    <div style={{ margin: '8px 0 4px' }}>모형 시간 {Math.floor(minutes)} / {HEAT_MINUTES}분 · 지붕 표면의 평균 온도</div>
    <div style={{ display: 'flex', gap: 6 }}>
      <Roof name="왼쪽 지붕" shade={0} temp={left} />
      <Roof name="오른쪽 지붕" shade={shade} temp={right}>
        <FabricEdge shade={shade} preview={setPreview} disabled={false} act={act} helpId={helpId} />
      </Roof>
    </div>
    <div className="story-controls-row" style={{ marginBlock: 6 }}>
      <button type="button" disabled={preview !== null} onClick={() => act({ type: s.running ? 'heat-pause' : 'heat-start' })} style={{ minHeight: 44 }}>
        {s.running ? '잠시 멈춤' : done ? '다시 비교' : minutes ? '이어서 비교' : '비교 시작'}
      </button>
      <button type="button" disabled={!done || recorded || preview !== null} onClick={() => act({ type: 'heat-record' })} style={{ minHeight: 44 }}>
        {recorded ? '기록 완료' : '온도 기록'}
      </button>
      <button type="button" disabled={preview!==null} onClick={()=>act({type:'heat-reset'})}>지붕만 식히기</button>
    </div>
    <div role="status">
      {done && <>
        {left === right ? '두 지붕의 온도가 같아요. ' : `오른쪽이 햇빛을 덜 받아 왼쪽보다 ${left - right} °C 낮아요. `}
        {left===right && !heatReady(state) ? '그늘막을 펼쳐 다시 비교하고 기록해 보세요.' :
          recorded ? '기록했어요. 그늘막 크기를 바꿔 또 비교하거나 아래 마을에서 카드를 놓아 보세요.' : '온도 기록을 눌러 결과를 남기세요.'}
      </>}
    </div>
    {s.records.length > 0 && <details>
      <summary style={{ cursor: 'pointer', paddingBlock: 6 }}>모형 {HEAT_MINUTES}분 뒤의 기록 {s.records.length}개</summary>
      {s.records.map((row,i) => <div key={i}>
        그늘 {shadeLabel(row)} · 왼쪽 {row.left} °C · 오른쪽 {row.right} °C
      </div>)}
    </details>}
    <small>모형의 30분을 빠르게 보여 줘요. 온도와 데워지는 속도는 모형값이에요. 이 실험만으로 마을의 기후가 변했는지는 알 수 없어요.</small>
  </section>;
}
