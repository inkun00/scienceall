import { cargoSample } from '../physics/forceEvidence.js';
import { ResearchStrip } from './ResearchStrip.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { createCargoPushState, forceToMarks, readCargoPush } from '../physics/cargoPush.js';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import './air-scale-lab.css';

const marksLabel = (newtons) => `${forceToMarks(newtons).toFixed(1)}칸`;

function observationHint(state) {
  if (state.doorMoved && state.drawerMoved && state.emptyStartForce !== null && state.heavyStartForce !== null) {
    return '보관함과 두 상자를 모두 움직여 봤어요. 빈 상자와 책 상자가 출발할 때 든 힘 눈금을 비교해 보세요.';
  }
  if (!state.doorMoved) return '왼쪽 보관함의 윗문을 안쪽(위쪽)으로 밀어 내 몸에서 멀어지게 열어 보세요.';
  if (!state.drawerMoved) return '보관함 아래 서랍의 손잡이를 몸쪽(아래쪽)으로 당겨 열어 보세요.';
  if (!state.booksLoaded) return '앞쪽 책 묶음을 잡아 한 상자 위에 놓으세요.';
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
  const [handMode, setHandMode] = useState('idle');
  const controlsRef = useRef(null);

  const state = createCargoPushState(value.cargoForce);
  for (const id of ['heavy','empty']) {
    if (!cargoSample(state,id) || !['empty','heavy'].includes(state[id+'Bin'])) {
      state[id+'StartForce'] = state[id+'Sample'] = state[id+'Bin'] = null;
    }
  }
  const reading = readCargoPush(state);

  function saveCargo(cargoForce, nextReading) {
    const current = latest.current;
    const next = { ...current.value, cargoForce, ready: nextReading.ready };
    current.value = next;
    current.change(previous => ({ ...next, tools: previous?.tools }));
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
        view = await createCargoPushScene(surface);
        if (!active || lost) {
          view.dispose();
          return;
        }
        const nextControls = await createCargoPushInteraction(view, {
          initialState: latest.current.value.cargoForce,
          onHint(text) { if (active) setHint(text); },
          onHandMode(mode) { if (active) setHandMode(mode); },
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

  const badge = HAND_MODE_LABELS[handMode];

  return (
    <div className="air-scale-lab">
      {fallback ? (
        <SceneRetry onRetry={() => setFallback(false)} />
      ) : (
        <div className="air-scale-surface research-scene">
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="보관함 문과 서랍, 두 상자와 책 묶음이 놓인 산마루 기지 3차원 화물창고"
            aria-keyshortcuts="1 2 3 4 5 r ArrowLeft ArrowRight ArrowUp ArrowDown"
            onKeyDown={(e) => {
              if (e.ctrlKey || e.altKey || e.metaKey) return;
              const allowed = ['1', '2', '3', '4', '5', 'r', 'R', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
              if (!allowed.includes(e.key)) return;
              e.preventDefault();
              controlsRef.current?.operate(e.key);
            }}
          />
          <ResearchStrip steps={[['문',state.doorMoved], ['서랍',state.drawerMoved],
            ['책',state.booksLoaded || state.heavyStartForce !== null], ['빈 상자',state.emptyStartForce !== null],
            ['책 상자',state.heavyStartForce !== null]]}
            controls={controlsRef} badge={badge} closeLabel="상자 확대" resetLabel="기구 제자리" />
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
            <li><strong>밀기와 당기기</strong>: 보관함 윗문은 안쪽(위)으로 밀고, 서랍은 몸쪽(아래)으로 당기세요. 손 모양이 밀기·당기기에 따라 달라져요.</li>
            <li>책을 어느 상자에든 실으세요. 다시 꺼낼 수도 있어요. 힘 1칸은 5 N이에요. 출발에 필요한 최소 힘은 무게와 마찰로 계산해요. 손으로 한꺼번에 세게 밀면 그보다 큰 힘이 기록돼요.</li>
            <li><strong>상자 비교</strong>: 같은 바닥 위의 빈 상자와 책 상자를 직접 잡아 밀거나 당겨, 벽면 힘 눈금판의 칸 수를 비교해 보세요.</li>
            <li><strong>카메라 조작</strong>: 빈 공간을 왼쪽 버튼으로 끌면 시점이 회전하고, 오른쪽 버튼으로 끌면 화면 위치가 이동해요. 휠로 확대·축소할 수 있어요.</li>
            <li>키보드: 1(문 밀기), 2(서랍 당기기), 3(A 상자), 4(B 상자), 5(선택한 상자에 책 싣기·내리기), 방향키(밀고 당기기), R(시점 초기화)</li>
          </ul>
        </details>
      )}
      <dl className="air-scale-log" aria-label="실험 관찰 기록">
        <div><dt>보관함 문 (밀기)</dt><dd>{state.doorMoved ? '밀어서 열어 봄' : '조작 전'}</dd></div>
        <div><dt>보관함 서랍 (당기기)</dt><dd>{state.drawerMoved ? '당겨서 열어 봄' : '조작 전'}</dd></div>
        <div><dt>책 싣기</dt><dd>{state.booksLoaded ? (state.bookBin === 'empty' ? 'A 상자' : 'B 상자') : '탁자'}</dd></div>
        <div><dt>빈 상자 최소 힘(계산)</dt><dd>{state.emptyStartForce !== null ? marksLabel(state.emptyStartForce) : '미측정'}</dd></div>
        <div><dt>책 상자 최소 힘(계산)</dt><dd>{state.heavyStartForce !== null ? marksLabel(state.heavyStartForce) : '미측정'}</dd></div>
        {state.emptySample !== null && <div><dt>빈 {state.emptyBin === 'heavy' ? 'B' : 'A'} 상자에 준 힘</dt><dd>{marksLabel(state.emptySample)}</dd></div>}
        {state.heavySample !== null && <div><dt>책을 실은 {state.heavyBin === 'heavy' ? 'B' : 'A'} 상자에 준 힘</dt><dd>{marksLabel(state.heavySample)}</dd></div>}
        {reading.forceDifference !== null && toolIds.includes('balance') && (
          <div><dt>출발 힘 차이</dt><dd>{marksLabel(reading.forceDifference)}</dd></div>
        )}
      </dl>
    </div>
  );
}
