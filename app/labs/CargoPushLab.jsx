import React, { useEffect, useRef, useState } from 'react';
import { createCargoPushState, readCargoPush } from '../physics/cargoPush.js';
import { SceneRetry } from './SceneRetry.jsx';
import './air-scale-lab.css';

const newtons = (n) => `${n.toFixed(1)} N`;

function observationHint(state) {
  if (state.doorMoved && state.drawerMoved && state.emptyStartForce !== null && state.heavyStartForce !== null) {
    return '보관함과 두 상자를 모두 움직여 봤어요. 빈 상자와 책 상자가 출발할 때 든 힘을 비교해 보세요.';
  }
  if (!state.doorMoved) return '왼쪽 보관함의 윗문을 안쪽(위쪽)으로 밀어 내 몸에서 멀어지게 열어 보세요.';
  if (!state.drawerMoved) return '보관함 아래 서랍의 손잡이를 몸쪽(아래쪽)으로 당겨 열어 보세요.';
  if (state.emptyStartForce === null) return '같은 바닥 위의 빈 상자를 직접 잡아 밀거나 당겨 출발시켜 보세요.';
  return '이제 책이 가득 든 상자를 잡아 같은 바닥에서 출발시켜 보세요. 더 큰 힘이 필요해요.';
}

export function CargoPushLab({ value = {}, change, toolIds = [] }) {
  const canvas = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const [fallback, setFallback] = useState(false);
  const [phase, setPhase] = useState('loading');
  const [hint, setHint] = useState('');
  const controlsRef = useRef(null);

  const state = createCargoPushState(value.cargoForce);
  const reading = readCargoPush(state);

  function saveCargo(cargoForce, nextReading) {
    const current = latest.current;
    const next = { ...current.value, cargoForce, ready: nextReading.ready };
    current.value = next;
    current.change(next);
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
      controls?.dispose();
      controls = null;
      setFallback(true);
    }
    surface.addEventListener('webglcontextlost', contextLost);

    async function openWarehouse() {
      try {
        const [{ createCargoPushScene }, { createCargoPushInteraction }] = await Promise.all([
          import('./cargoPushScene.js'),
          import('./cargoPushInteraction.js'),
        ]);
        if (!active || lost) return;
        view = createCargoPushScene(surface);
        const nextControls = await createCargoPushInteraction(view, {
          initialState: latest.current.value.cargoForce,
          onHint(text) { if (active) setHint(text); },
          onChange(cargoForce, nextReading) {
            if (!active) return;
            saveCargo(cargoForce, nextReading);
          },
        });
        if (!active || lost) {
          nextControls.dispose();
          return;
        }
        controls = nextControls;
        controlsRef.current = controls;
        setPhase('ready');
      } catch {
        if (!active) return;
        setFallback(true);
      }
    }
    openWarehouse();

    return () => {
      surface.removeEventListener('webglcontextlost', contextLost);
      controls?.dispose();
      controlsRef.current = null;
      active = false;
      view?.dispose();
    };
  }, [fallback]);

  return (
    <div className="air-scale-lab">
      {fallback ? (
        <SceneRetry onRetry={() => setFallback(false)} />
      ) : (
        <div className="air-scale-surface">
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="보관함 문과 서랍, 빈 상자와 책이 든 상자가 놓인 산마루 기지 3차원 화물창고"
            aria-keyshortcuts="1 2 3 4 ArrowLeft ArrowRight ArrowUp ArrowDown"
            onKeyDown={(e) => {
              if (e.ctrlKey || e.altKey || e.metaKey) return;
              const allowed = ['1', '2', '3', '4', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
              if (!allowed.includes(e.key)) return;
              e.preventDefault();
              controlsRef.current?.operate(e.key);
            }}
          />
          {phase !== 'ready' && (
            <div className="air-scale-overlay" role="status">
              산마루 기지 화물창고를 준비하고 있어요…
            </div>
          )}
        </div>
      )}
      <p className="air-scale-hint" role="status">{hint || observationHint(state)}</p>
      {!fallback && (
        <details className="air-scale-guide">
          <summary>기구 다루는 법</summary>
          <ul>
            <li>왼쪽 보관함의 윗문을 잡고 위쪽(안쪽)으로 밀면 문이 몸에서 멀어지며 열려요.</li>
            <li>보관함 아래 서랍 손잡이를 잡고 아래쪽(몸쪽)으로 당기면 서랍이 다가오며 열려요.</li>
            <li>같은 바닥 위의 빈 상자(2 kg)와 책 상자(10 kg)를 직접 잡고 원하는 방향으로 끌어 보세요.</li>
            <li>정지 마찰력보다 큰 힘을 주어야 상자가 출발해요. 뒤쪽 힘 측정판에서 출발할 때의 힘(N)을 확인하세요.</li>
            <li>키보드로는 1(문 밀기), 2(서랍 당기기), 3(빈 상자 선택), 4(책 상자 선택)과 방향키로 조작해요.</li>
          </ul>
        </details>
      )}
      <dl className="air-scale-log" aria-label="실험 관찰 기록">
        <div><dt>보관함 문 (밀기)</dt><dd>{state.doorMoved ? '안쪽으로 열림' : '조작 전'}</dd></div>
        <div><dt>보관함 서랍 (당기기)</dt><dd>{state.drawerMoved ? '몸쪽으로 열림' : '조작 전'}</dd></div>
        <div><dt>빈 상자 출발 힘</dt><dd>{state.emptyStartForce !== null ? newtons(state.emptyStartForce) : '미측정'}</dd></div>
        <div><dt>책 상자 출발 힘</dt><dd>{state.heavyStartForce !== null ? newtons(state.heavyStartForce) : '미측정'}</dd></div>
        {reading.forceDifference !== null && toolIds.includes('balance') && (
          <div><dt>출발 힘 차이</dt><dd>{newtons(reading.forceDifference)}</dd></div>
        )}
      </dl>
    </div>
  );
}
