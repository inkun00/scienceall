import React, { useEffect, useRef, useState } from 'react';
import { createAirScaleState, readAirScale } from '../physics/airScale.js';
import { SceneRetry } from './SceneRetry.jsx';
import { GasConsole } from './GasConsole.jsx';
import './air-scale-lab.css';

const grams = (mass) => `${mass.toFixed(1)} g`;

function observationHint(state) {
  if (state.after && state.before) return '두 번 잰 값을 비교해 보세요. 공기를 빼면 어떻게 달라질까요?';
  if (Math.abs(state.tareGrams || 0) > .05) return '통을 내려놓고 빈 저울의 영점을 다시 맞춰 보세요.';
  if (state.after && !state.before && !state.connected && state.addedGrams > 0) return '가압한 무게를 기록했어요. 호스를 뺀 채 밸브를 열고 압력이 101.3 kPa로 돌아오면 닫아 재세요.';
  if (!state.zeroed) return '저울 접시를 비우고 저울 앞면의 영점 키를 누르세요.';
  if (state.connected) return state.valve > .01
    ? '펌프 손잡이를 위로 당겼다가 아래로 눌러 보세요.'
    : '통의 밸브를 돌려 열면 펌프로 공기를 넣을 수 있어요.';
  if (state.valve > 0 && !state.addedGrams) return '바깥과 압력이 같아요. 밸브를 닫고 통을 저울에 놓으세요.';
  if (state.valve > 0) return '밸브를 닫으면 공기를 통 안에 가둘 수 있어요.';
  if (state.before && state.onScale && state.addedGrams < .05) return '통을 저울에서 내려 호스에 연결하고 공기를 더 넣어 보세요.';
  if (!state.before || state.addedGrams >= .05) return '통을 저울 접시 가운데에 놓고 손을 떼세요. 눈금이 멈추면 무게가 기록돼요.';
  return '호스 끝을 통의 연결구 오른쪽에서 안으로 밀어 끼우세요.';
}

export function AirScaleLab({ value = {}, change }) {
  const canvas = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const [fallback, setFallback] = useState(false);
  const [phase, setPhase] = useState('loading');
  const [hint, setHint] = useState('');
  const [lift, setLift] = useState(false);
  const [preview, setPreview] = useState(null);
  const state = preview ?? createAirScaleState(value.airTank);
  const reading = readAirScale(state);
  const controlsRef = useRef(null);
  function save(patch) {
    const current = latest.current;
    const next = { ...current.value, ...patch };
    current.value = next;
    current.change(next);
  }
  function saveTank(airTank, nextReading) {
    save({ airTank, ready: nextReading.ready });
  }

  useEffect(() => {
    if (fallback) return;
    const surface = canvas.current;
    let active = true;
    let lost = false;
    let view;
    let controls;
    setHint('');
    setPhase('loading');

    function contextLost(event) {
      event.preventDefault();
      lost = true;
      setPreview(null);
      controls?.dispose();
      controls = null;
      setFallback(true);
    }
    const previewTank = event => setPreview(event.detail);
    surface.addEventListener('air-preview', previewTank);
    surface.addEventListener('webglcontextlost', contextLost);
    async function openBench() {
      try {
        const [{ createAirScaleScene }, { createAirScaleInteraction }] = await Promise.all([
          import('./airScaleScene.js'), import('./airScaleInteraction.js'),
        ]);
        if (!active || lost) return;
        view = createAirScaleScene(surface);
        const nextControls = await createAirScaleInteraction(view, {
          initialState: latest.current.value.airTank,
          onHint(text) { if (active) setHint(text); },
          onChange(airTank, nextReading) {
            if (!active) return;
            saveTank(airTank, nextReading);
          },
        });
        if (!active || lost) { nextControls.dispose(); return; }
        controls = nextControls;
        controlsRef.current = controls;
        setPhase('ready');
      } catch {
        if (!active) return;
        setFallback(true);
      }
    }
    openBench();
    return () => {
      surface.removeEventListener('air-preview', previewTank);
      surface.removeEventListener('webglcontextlost', contextLost);
      controls?.dispose();
      controlsRef.current = null;
      active = false;
      view?.dispose();
    };
  }, [fallback]);

  return <div className="air-scale-lab">
    {!fallback && <GasConsole steps={[['대기압',state.before],['공기 주입',state.after]]} views={3} label="압력계·저울·펌프">
      {`통 ${reading.pressure.toFixed(1)} kPa · ${state.connected ? '연결' : '분리'} · 밸브 ${Math.round(state.valve*100)}% · ${reading.displayMass == null ? '영점 대기' : grams(reading.displayMass)}`}
    </GasConsole>}
    {fallback ? <SceneRetry onRetry={() => setFallback(false)} /> : <div className="air-scale-surface">
      <canvas data-lift={lift} ref={canvas} tabIndex={0} aria-label="밀폐 통, 전자저울, 밸브와 손펌프가 놓인 3차원 실험대"
        aria-keyshortcuts="1 2 3 4 ArrowUp ArrowDown" onKeyDown={(e) => {
          if (e.ctrlKey || e.altKey || e.metaKey || !['1', '2', '3', '4', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
          e.preventDefault();
          if (!e.repeat || e.key.startsWith('Arrow')) controlsRef.current?.operate(e.key);
        }} />
      {phase !== 'ready' && <div className="air-scale-overlay" role="status">실험 기구를 준비하고 있어요…</div>}
    </div>}
    {!fallback && <button type="button" className="button" aria-pressed={lift} onClick={() => setLift(!lift)}>
      {lift ? '통 이동 ↕ 높이 · 앞뒤로 전환' : '통 이동 ↔ 앞뒤 · 높이로 전환'}
    </button>}
    <p className="air-scale-hint" role="status">{hint || observationHint(state)}</p>
    {!fallback && <details className="air-scale-guide"><summary>기구 다루는 법</summary>
      <ul>
        <li>통을 끌면 가볍게 들어 앞뒤로 옮겨요. 높이로 전환하거나 Shift를 누르고 끌면 손으로 높이도 정할 수 있어요. 손을 놓으면 중력으로 떨어져요.</li>
        <li>호스 끝을 통의 연결구 오른쪽에서 왼쪽으로 밀어 끼우세요. 뺄 때는 끝을 잡고 오른쪽으로 당겨요.</li>
        <li>밸브를 잡고 반시계 방향으로 돌리면 열려요. 펌프 손잡이를 위로 당겼다가 아래로 밀어 공기를 넣으세요.</li>
        <li>호스를 빼고 밸브를 닫은 같은 통으로 재요. 공기를 더 넣은 쪽부터 재도 돼요. 20 °C, 부피 2 L, 눈금 0.1 g인 모형이에요.</li>
        <li>키보드로는 실험대를 선택하고 1로 영점, 2로 통의 위치, 3으로 호스, 4로 밸브를 조작해요. 위·아래 방향키로 펌프를 움직여요.</li>
      </ul>
    </details>}
    <dl className="air-scale-log" aria-label="실험 관찰 기록">
      <div><dt>대기압일 때</dt><dd>{state.before ? grams(state.before.mass) : '미측정'}</dd></div>
      <div><dt>공기를 더 넣었을 때</dt><dd>{state.after ? grams(state.after.mass) : '미측정'}</dd></div>
      {reading.ready && <div><dt>무게 차이</dt><dd>{grams(state.after.mass - state.before.mass)}</dd></div>}
    </dl>
  </div>;
}
