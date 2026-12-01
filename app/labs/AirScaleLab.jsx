import React, { useEffect, useRef, useState } from 'react';
import { createAirScaleState, readAirScale } from '../physics/airScale.js';
import './air-scale-lab.css';

const grams = (mass) => `${mass.toFixed(1)} g`;

function observationHint(state) {
  if (state.after && state.before) return '두 번 잰 값을 비교해 보세요. 공기를 빼면 어떻게 달라질까요?';
  if (Math.abs(state.tareGrams || 0) > .05) return '통을 내려놓고 빈 저울의 영점을 다시 맞춰 보세요.';
  if (!state.before && state.addedGrams > .05) return '처음 무게를 재려면 호스를 빼고 밸브를 열어 공기를 먼저 내보내세요.';
  if (!state.zeroed) return '저울 접시를 비우고 저울 앞면의 영점 키를 누르세요.';
  if (state.connected) return state.valve > .01
    ? '펌프 손잡이를 위로 당겼다가 아래로 눌러 보세요.'
    : '통의 밸브를 돌려 열면 펌프로 공기를 넣을 수 있어요.';
  if (state.valve > .01) return '밸브를 닫으면 공기를 통 안에 가둘 수 있어요.';
  if (!state.before || state.addedGrams > .05) return '통을 저울 접시 가운데에 놓고 손을 떼세요. 눈금이 멈추면 무게가 기록돼요.';
  return '호스 끝을 통의 연결구 오른쪽에서 안으로 밀어 끼우세요.';
}

export function AirScaleLab({ value = {}, change, toolIds = [] }) {
  const canvas = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState('loading');
  const [hint, setHint] = useState('');
  const state = createAirScaleState(value.airTank);
  const reading = readAirScale(state);

  useEffect(() => {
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
      controls?.dispose();
      controls = null;
      setPhase('error');
    }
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
            const current = latest.current;
            current.change({ ...current.value, airTank, ready: nextReading.ready });
          },
        });
        if (!active || lost) { nextControls.dispose(); return; }
        controls = nextControls;
        setPhase('ready');
      } catch (error) {
        if (!active) return;
        console.error('Could not open the air scale workbench', error);
        setPhase('error');
      }
    }
    openBench();
    return () => {
      surface.removeEventListener('webglcontextlost', contextLost);
      controls?.dispose();
      active = false;
      view?.dispose();
    };
  }, [attempt]);

  return <div className="air-scale-lab">
    <div className="air-scale-surface">
      <canvas key={attempt} ref={canvas} aria-label="밀폐 통, 전자저울, 밸브와 손펌프가 놓인 3차원 실험대" />
      {phase !== 'ready' && <div className="air-scale-overlay" role="status">
        {phase === 'loading' ? '실험 기구를 준비하고 있어요…' : <>
          <span>3D 실험대를 열 수 없어요. 브라우저의 그래픽 가속 설정을 확인해 주세요.</span>
          <button type="button" className="button light small" onClick={() => setAttempt((n) => n + 1)}>실험대 다시 열기</button>
        </>}
      </div>}
    </div>
    <p className="air-scale-hint" role="status">{hint || observationHint(state)}</p>
    <details className="air-scale-guide"><summary>기구 다루는 법</summary>
      <ul>
        <li>통의 몸통을 잡아 옮기고, 저울 접시 위에서 놓으세요.</li>
        <li>호스 끝을 통의 연결구 오른쪽에서 왼쪽으로 밀어 끼우세요. 뺄 때는 끝을 잡고 오른쪽으로 당겨요.</li>
        <li>밸브를 잡고 반시계 방향으로 돌리면 열려요. 펌프 손잡이를 위로 당겼다가 아래로 밀어 공기를 넣으세요.</li>
        <li>통의 무게를 비교할 때는 밸브를 닫고 호스를 분리하세요.</li>
      </ul>
    </details>
    <dl className="air-scale-log" aria-label="실험 관찰 기록">
      <div><dt>공기를 넣기 전</dt><dd>{state.before ? grams(state.before.mass) : '미측정'}</dd></div>
      <div><dt>공기를 더 넣은 뒤</dt><dd>{state.after ? grams(state.after.mass) : '미측정'}</dd></div>
      {reading.ready && toolIds.includes('balance') && <div><dt>무게 차이</dt><dd>{grams(state.after.mass - state.before.mass)}</dd></div>}
    </dl>
  </div>;
}
