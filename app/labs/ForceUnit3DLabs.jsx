import React, { useEffect, useRef, useState } from 'react';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import './air-scale-lab.css';

function Force3DShell({
  mountName,
  ariaLabel,
  loadingText,
  value = {},
  change,
  extraProps = {},
  defaultHint,
  guideItems,
  logItems,
  toolbar,
  showResetApparatus = true,
  resetLabel = '기구 제자리',
}) {
  const canvas = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const controlsRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  const [phase, setPhase] = useState('loading');
  const [hint, setHint] = useState('');
  const [handMode, setHandMode] = useState('idle');

  useEffect(() => {
    if (fallback) return;
    const surface = canvas.current;
    let active = true;
    let lost = false;
    let controls;
    setPhase('loading');
    setHint('');

    function contextLost(e) {
      e.preventDefault();
      lost = true;
      controls?.dispose();
      controls = null;
      setFallback(true);
    }
    surface.addEventListener('webglcontextlost', contextLost);

    async function boot() {
      try {
        const runtime = await import('./forceUnit3dRuntime.js');
        if (!active || lost) return;
        const mounted = await runtime[mountName](surface, {
          initialValue: latest.current.value,
          ...extraProps,
          onHint: (text) => { if (active) setHint(text); },
          onHandMode: (mode) => { if (active) setHandMode(mode); },
          onChange: (next) => {
            if (!active) return;
            latest.current.value = next;
            latest.current.change(next);
          },
        });
        if (!active || lost) { mounted.dispose(); return; }
        controls = mounted;
        controlsRef.current = mounted;
        setPhase('ready');
      } catch {
        if (active) setFallback(true);
      }
    }
    boot();

    return () => {
      surface.removeEventListener('webglcontextlost', contextLost);
      controls?.dispose();
      controlsRef.current = null;
      active = false;
    };
  }, [fallback, mountName]);

  const badge = HAND_MODE_LABELS[handMode];

  return (
    <div className="air-scale-lab">
      {toolbar && toolbar(controlsRef)}
      {fallback ? (
        <SceneRetry onRetry={() => setFallback(false)} />
      ) : (
        <div className="air-scale-surface">
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label={ariaLabel}
            onKeyDown={(e) => {
              if (e.ctrlKey || e.altKey || e.metaKey) return;
              const allowed = ['1', '2', '3', 'r', 'R', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
              if (!allowed.includes(e.key)) return;
              e.preventDefault();
              controlsRef.current?.operate?.(e.key);
            }}
          />
          {badge && <span className={`lab-3d-badge is-${handMode}`} aria-hidden="true">{badge}</span>}
          {phase === 'ready' && (
            <div className="lab-3d-overlay-btns">
              {showResetApparatus && (
                <button type="button" className="lab-3d-reset-cam" onClick={() => controlsRef.current?.resetApparatus?.()}>
                  {resetLabel}
                </button>
              )}
              <button type="button" className="lab-3d-reset-cam" onClick={() => controlsRef.current?.resetCamera?.()}>
                시점 초기화
              </button>
            </div>
          )}
          {phase !== 'ready' && <div className="air-scale-overlay" role="status">{loadingText}</div>}
        </div>
      )}
      <p className="air-scale-hint" role="status">{hint || defaultHint}</p>
      {!fallback && (
        <details className="air-scale-guide">
          <summary>기구 다루는 법</summary>
          <ul>
            {guideItems.map((item) => <li key={item}>{item}</li>)}
            <li><strong>카메라 조작</strong>: 빈 공간을 왼쪽 버튼으로 끌면 시점이 회전하고, 오른쪽 버튼으로 끌면 위치가 이동해요. 휠로 확대·축소할 수 있어요.</li>
          </ul>
        </details>
      )}
      <dl className="air-scale-log" aria-label="실험 관찰 기록">
        {logItems.map(({ label, val }) => (
          <div key={label}><dt>{label}</dt><dd>{val}</dd></div>
        ))}
      </dl>
    </div>
  );
}

export function Balance3DLab({ value = {}, change }) {
  const checks = value.panChecks ?? [];
  return (
    <Force3DShell
      mountName="mountBalance3D"
      ariaLabel="받침대와 양팔저울, 추 3개가 놓인 3차원 무게 검사대"
      loadingText="산마루 무게 검사대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="황동 추를 잡아 왼쪽과 오른쪽 접시에 올려 수평, 왼쪽 기울기, 오른쪽 기울기를 모두 관찰해 보세요."
      guideItems={[
        '책상 위의 추(1눈금, 2눈금, 1눈금)를 잡아 양팔저울 접시 위로 끌어 놓으세요.',
        '양쪽 접시에 모두 추를 올린 상태에서 수평일 때, 왼쪽이 내려갈 때, 오른쪽이 내려갈 때 3가지를 모두 확인해요.',
      ]}
      logItems={[
        { label: '수평 관찰', val: checks.includes(0) ? '확인함' : '관찰 전' },
        { label: '왼쪽이 내려감', val: checks.includes(1) ? '확인함' : '관찰 전' },
        { label: '오른쪽이 내려감', val: checks.includes(-1) ? '확인함' : '관찰 전' },
      ]}
    />
  );
}

export function Spring3DLab({ value = {}, change, toolIds = [] }) {
  const selected = value.selected ?? [];
  const both = selected.includes(0) && selected.includes(1);
  return (
    <Force3DShell
      mountName="mountSpring3D"
      ariaLabel="용수철저울과 천 꾸러미, 작은 쇠 꾸러미가 놓인 3차원 배송 저울대"
      loadingText="산마루 용수철저울을 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="큰 천 꾸러미와 작은 쇠 꾸러미를 각각 용수철저울 고리에 걸어 늘어난 길이를 비교해 보세요."
      guideItems={[
        '천 꾸러미와 작은 쇠 꾸러미를 잡아 용수철저울 고리에 하나씩 걸어 보세요.',
        '두 꾸러미를 함께 걸어 늘어난 길이가 합쳐지는지도 시험해 볼 수 있어요.',
      ]}
      logItems={[
        { label: '천 꾸러미', val: selected.includes(0) ? '2.0 cm' : '미측정' },
        { label: '작은 쇠 꾸러미', val: selected.includes(1) ? '5.0 cm' : '미측정' },
        ...(both && toolIds.includes('balance') ? [{ label: '눈금 차이', val: '3.0 cm' }] : []),
      ]}
    />
  );
}

export function Lever3DLab({ value = {}, change }) {
  return (
    <Force3DShell
      mountName="mountLever3D"
      ariaLabel="무거운 점검 뚜껑과 받침대, 긴 막대가 놓인 3차원 화물 점검구"
      loadingText="산마루 화물 점검구를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="삼각형 받침대를 막대 밑에 놓고, 긴 막대의 왼쪽 끝을 아래로 눌러 무거운 뚜껑을 들어 올려 보세요."
      guideItems={[
        '나무 받침대를 잡아 뚜껑 가까이나 멀리 옮겨 보세요.',
        '긴 막대를 뚜껑 밑으로 끼운 뒤 왼쪽 손잡이를 아래로 꾹 밀어 뚜껑을 들어 올려요.',
        '받침대가 뚜껑에 가까울 때와 멀 때 필요한 힘 눈금(칸)이 어떻게 달라지는지 비교해 보세요.',
      ]}
      logItems={[
        { label: '받침대 놓기', val: value.leverSupport ? '완료' : '준비 전' },
        { label: '막대 끼우기', val: value.leverBeam ? '완료' : '준비 전' },
        { label: '뚜껑 들어 올리기', val: value.ready ? '성공' : '시도 전' },
      ]}
    />
  );
}

export function Ramp3DLab({ value = {}, change }) {
  const checks = value.forceChecks ?? {};
  return (
    <Force3DShell
      mountName="mountRamp3D"
      ariaLabel="높이 1미터 출입문과 두 경사판, 6자유도 화물 수레가 놓인 3차원 산마루 기지"
      loadingText="산마루 경사로 실험대를 준비하고 있어요…"
      value={value}
      change={change}
      resetLabel="수레 바로 세우기"
      defaultHint="짧은 경사판(2 m)과 긴 경사판(5 m)을 직접 끌어 출입문에 놓고, 화물 수레를 밀어 올려 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ marginBottom: 8 }} role="group" aria-label="경사판 빠른 배치">
          <button type="button" onClick={() => controlsRef.current?.swapPlank?.('steep')}>짧은 판(2 m) 놓기{checks.steep ? ' ✓' : ''}</button>
          <button type="button" onClick={() => controlsRef.current?.swapPlank?.('long')}>긴 판(5 m) 놓기{checks.long ? ' ✓' : ''}</button>
          <button type="button" onClick={() => controlsRef.current?.resetApparatus?.()}>수레 바로 세우기</button>
        </div>
      )}
      guideItems={[
        '바닥에 놓인 짧은 경사판(2 m)과 긴 경사판(5 m)을 직접 3D에서 끌어 출입문에 연결하거나 옮길 수 있어요.',
        '화물 수레를 잡고 출입문 쪽으로 밀어 올려 보세요. 중간에 손을 놓으면 중력으로 굴러 내려와 바닥을 계속 구르거나 넘어질 수 있어요.',
        '수레가 넘어지면 수레를 다시 잡거나 위쪽 [수레 바로 세우기]를 눌러 세울 수 있어요.',
      ]}
      logItems={[
        { label: '가파른 길 (2 m)', val: checks.steep ? `${checks.steep}칸으로 도착` : '미도착' },
        { label: '완만한 길 (5 m)', val: checks.long ? `${checks.long}칸으로 도착` : '미도착' },
      ]}
    />
  );
}

