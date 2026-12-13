import { panDirections, springSample, rampSample, goodLift } from '../physics/forceEvidence.js';
import { ResearchStrip } from './ResearchStrip.jsx';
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
  steps, closeLabel,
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
            latest.current.change(current => ({ ...next, tools: current?.tools }));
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
        <div className="air-scale-surface research-scene">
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
          <ResearchStrip steps={steps} controls={controlsRef} badge={badge} closeLabel={closeLabel} resetLabel={resetLabel}/>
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
  const checks = panDirections(value);
  return (
    <Force3DShell
      mountName="mountBalance3D"
      steps={[['수평',checks.includes(0)],['왼쪽 아래',checks.includes(1)],['오른쪽 아래',checks.includes(-1)]]}
      closeLabel="바늘 확대"
      ariaLabel="받침대와 양팔저울, 추 3개가 놓인 3차원 무게 검사대"
      loadingText="산마루 무게 검사대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="황동 추를 잡아 왼쪽과 오른쪽 접시에 올려 수평, 왼쪽 기울기, 오른쪽 기울기를 모두 관찰해 보세요."
      guideItems={[
        '접시 고리를 2·3·4 중 한 곳에 걸어요. 좌우 방향키로 각 접시의 걸이를 바꾸고 1·2·3으로 추를 옮겨요. Esc로 잡기를 취소해요.',
        '책상 위의 추(1눈금, 2눈금, 1눈금)를 잡아 양팔저울 접시 위로 끌어 놓으세요.',
        '양쪽 접시를 같은 칸에 걸고 두 쪽에 추를 올려 세 가지 결과를 모아요. 빈 접시의 무게를 뺀 모형이에요. 무거운 쪽 접시를 가운데로 옮겨 보세요.',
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
  const lengths = value.springReadings ?? {};
  const measured = (i) => springSample(value,i);
  const both = measured(0) && measured(1);
  return (
    <Force3DShell
      mountName="mountSpring3D"
      steps={[['저울 걸기',value.installed || measured(0) || measured(1)],['천',measured(0)],['쇠',measured(1)]]}
      closeLabel="눈금 확대"
      ariaLabel="용수철저울과 천 꾸러미, 작은 쇠 꾸러미가 놓인 3차원 배송 저울대"
      loadingText="산마루 용수철저울을 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="누워 있는 저울을 스탠드에 걸고 두 꾸러미를 하나씩 달아 보세요."
      guideItems={[
        '저울 몸통을 잡아 왼쪽 스탠드 끝에 걸어요. 키보드는 3으로 저울을 걸고 1, 2로 꾸러미를 걸거나 빼요.',
        '천 꾸러미와 작은 쇠 꾸러미를 잡아 용수철저울 고리에 하나씩 걸어 보세요.',
        '두 꾸러미를 함께 걸어 늘어난 길이가 합쳐지는지도 시험해 볼 수 있어요.',
      ]}
      logItems={[
        { label: '천 꾸러미', val: measured(0) ? `${lengths[0].toFixed(1)} cm` : '미측정' },
        { label: '작은 쇠 꾸러미', val: measured(1) ? `${lengths[1].toFixed(1)} cm` : '미측정' },
        ...(both && toolIds.includes('balance') ? [{ label: '눈금 차이', val: `${(lengths[1]-lengths[0]).toFixed(1)} cm` }] : []),
      ]}
    />
  );
}

export function Lever3DLab({ value = {}, change }) {
  return (
    <Force3DShell
      mountName="mountLever3D"
      steps={[['받침',value.leverSupport || goodLift(value.leverReading)],['막대',value.leverBeam || goodLift(value.leverReading)],['열기',goodLift(value.leverReading)]]}
      closeLabel="접점 확대"
      ariaLabel="무거운 점검 뚜껑과 받침대, 긴 막대가 놓인 3차원 화물 점검구"
      loadingText="산마루 화물 점검구를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="삼각형 받침대를 막대 밑에 놓고, 긴 막대의 왼쪽 끝을 아래로 눌러 무거운 뚜껑을 들어 올려 보세요."
      guideItems={[
        '나무 받침대와 막대를 옮겨 보세요. 키보드 1은 받침, 2는 막대, 아래 방향키는 손잡이 누르기예요. 힘 1칸은 5 N이에요.',
        '긴 막대를 뚜껑 밑으로 끼운 뒤 왼쪽 손잡이를 아래로 꾹 밀어 뚜껑을 들어 올려요.',
        '받침대가 뚜껑에 가까울 때와 멀 때 필요한 힘 눈금(칸)이 어떻게 달라지는지 비교해 보세요.',
      ]}
      logItems={[
        { label: '받침대 놓기', val: value.leverSupport ? '완료' : '준비 전' },
        { label: '막대 끼우기', val: value.leverBeam ? '완료' : '준비 전' },
        { label: '뚜껑 들어 올리기', val: value.ready ? '성공' : '시도 전' },
        ...(value.leverReading ? [{ label: '처음 들렸을 때 각도', val: `${value.leverReading.degrees}°` }] : []),
      ]}
    />
  );
}

export function Ramp3DLab({ value = {}, change }) {
  const checks = Object.fromEntries(['steep','long'].filter(id=>rampSample(value,id)).map(id=>[id,value.forceChecks[id]]));
  return (
    <Force3DShell
      mountName="mountRamp3D"
      steps={[['짧은 판 도착',checks.steep],['긴 판 도착',checks.long]]}
      closeLabel="수레 확대"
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
        </div>
      )}
      guideItems={[
        '바닥에 놓인 짧은 경사판(2 m)과 긴 경사판(5 m)을 직접 3D에서 끌어 출입문에 연결하거나 옮길 수 있어요.',
        '화물 수레를 잡고 출입문 쪽으로 밀어 올려 보세요. 중간에 손을 놓으면 중력으로 굴러 내려와 바닥을 계속 구르거나 넘어질 수 있어요.',
        '판을 바꿀 때는 수레 바로 세우기로 출발점에 되돌리세요. 두 판의 높이는 같아요. 1·2는 판 놓기, 좌우 방향키는 수레 밀기와 당기기예요. 1칸은 5 N이에요.',
        '아래로 끄는 힘은 중력 중 경사면을 따라 작용하는 성분이에요. 손으로 민 최대 힘은 얼마나 빨리 미는지에 따라서도 달라져요.',
      ]}
      logItems={[
        { label: '가파른 길 (2 m) · 아래로 5칸', val: checks.steep ? `최대 ${checks.steep}칸으로 도착` : '미도착' },
        { label: '완만한 길 (5 m) · 아래로 2칸', val: checks.long ? `최대 ${checks.long}칸으로 도착` : '미도착' },
      ]}
    />
  );
}

