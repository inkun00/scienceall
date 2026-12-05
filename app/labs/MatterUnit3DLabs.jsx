import React, { useEffect, useRef, useState } from 'react';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import { DESIGN_FEET, DESIGN_WINDOWS, MATTER_SPECIMENS } from '../physics/matterUnit3d.js';
import './air-scale-lab.css';

const loadMatterRuntime = () => import('./matterUnit3dRuntime.js');

export function Matter3DShell({
  loadRuntime = loadMatterRuntime,
  mountName,
  ariaLabel,
  loadingText,
  value = {},
  change,
  defaultHint,
  guideItems,
  logItems,
  toolbar,
  activityControls,
  resetLabel = '처음 자리로',
  showLiveReading = false,
}) {
  const canvas = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const controlsRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  const [phase, setPhase] = useState('loading');
  const [hint, setHint] = useState('');
  const [liveReading, setLiveReading] = useState('');
  const [handMode, setHandMode] = useState('idle');

  useEffect(() => {
    if (fallback) return;
    const surface = canvas.current;
    let active = true;
    let lost = false;
    let controls;
    setPhase('loading');
    setHint('');
    setLiveReading('');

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
        const runtime = await loadRuntime();
        if (!active || lost) return;
        const mounted = await runtime[mountName](surface, {
          initialValue: latest.current.value,
          onHint: (text) => { if (active) setHint(text); },
          onHandMode: (mode) => { if (active) setHandMode(mode); },
          onLiveReading: showLiveReading ? (text) => { if (active && !lost) setLiveReading(text); } : undefined,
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
  }, [fallback, mountName, loadRuntime, showLiveReading]);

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
              if (e.key === 'r' || e.key === 'R') {
                e.preventDefault();
                controlsRef.current?.resetCamera?.();
              } else if (e.key === ' ' && controlsRef.current?.strikeHammer) {
                e.preventDefault();
                controlsRef.current.strikeHammer();
              }
            }}
          />
          {badge && <span className={`lab-3d-badge is-${handMode}`} aria-hidden="true">{badge}</span>}
          {showLiveReading !== 'below' && phase === 'ready' && liveReading && <p className="lab-3d-live-reading">{liveReading}</p>}
          {phase === 'ready' && (
            <div className="lab-3d-overlay-btns">
              <button type="button" className="lab-3d-reset-cam" onClick={() => controlsRef.current?.resetApparatus?.()}>
                {resetLabel}
              </button>
              <button type="button" className="lab-3d-reset-cam" onClick={() => controlsRef.current?.resetCamera?.()}>
                시점 초기화
              </button>
            </div>
          )}
          {phase !== 'ready' && <div className="air-scale-overlay" role="status">{loadingText}</div>}
        </div>
      )}
      {showLiveReading === 'below' && phase === 'ready' && !fallback &&
        <p className="lab-3d-live-reading" style={{position:'static',maxWidth:'none',marginTop:'.35rem',fontVariantNumeric:'tabular-nums'}}>{liveReading}</p>}
      <p className="air-scale-hint" role="status">{hint || defaultHint}</p>
      {!fallback && phase === 'ready' && activityControls?.(controlsRef)}
      {!fallback && (
        <details className="air-scale-guide">
          <summary>기구 다루는 법</summary>
          <ul>
            {guideItems.map((item) => <li key={item}>{item}</li>)}
            <li><strong>시점 바꾸기</strong>: 빈 곳 왼쪽 드래그로 회전, 오른쪽 드래그로 이동, 휠로 확대·축소, <code>R</code>로 초기화해요.</li>
          </ul>
        </details>
      )}
      {logItems.length > 0 && (
        <dl className="air-scale-log">
          {logItems.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{typeof row.value === 'function' ? row.value(controlsRef) : row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

// 1. 물건 이름과 재료 이름 (g3-2-matter/materials)
export function MatterMaterials3DLab({ value = {}, change }) {
  const selected = value.selectedSpec || 'Wood';
  const clampedKey = value.clampedKey || null;
  const ironClung = Boolean(value.ironClung);
  const evidence = value.evidence || {};
  const classified = value.classified || {};
  const doneCount = value.doneCount ?? 0;
  const specCodes = ['A', 'B', 'C', 'D'];
  const selIdx = Math.max(0, MATTER_SPECIMENS.findIndex((m) => m.id === selected));
  const clampIdx = clampedKey ? MATTER_SPECIMENS.findIndex((m) => m.id === clampedKey) : -1;
  const selEv = evidence[selected] || {};

  return (
    <Matter3DShell
      mountName="mountMaterials3D"
      ariaLabel="물체와 물질 조사 3D 실험대"
      loadingText="3D 물질 조사 실험대를 불러오는 중..."
      value={value}
      change={change}
      defaultHint="시편 4종을 직접 들어 전자저울·고정 시험대에 올리고 막대자석과 망치로 조사한 뒤 알맞은 재료 이름표를 붙여 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {MATTER_SPECIMENS.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={selected === m.id}
              onClick={() => controlsRef.current?.selectSpecimen?.(m.id)}
            >
              표본 {specCodes[idx]}{classified[m.id] ? ` (${m.label} ✓)` : ''}
            </button>
          ))}
          <span style={{ marginLeft: '0.35rem', fontSize: '0.88rem', opacity: 0.8 }}>판별:</span>
          {MATTER_SPECIMENS.map((m) => (
            <button
              key={`guess-${m.id}`}
              type="button"
              className="button light small"
              onClick={() => controlsRef.current?.classifySpecimen?.(selected, m.id)}
            >
              {m.label}
            </button>
          ))}
          <button
            type="button"
            className="button small"
            onClick={() => controlsRef.current?.strikeHammer?.()}
          >
            망치로 내리치기
          </button>
          {ironClung && (
            <button
              type="button"
              className="button light small"
              onClick={() => controlsRef.current?.detachMagnet?.()}
            >
              자석 떼기
            </button>
          )}
        </div>
      )}
      guideItems={[
        '시편(A~D)을 직접 3D 손으로 들어 왼쪽 고정·소리 시험대에 놓으면 나사가 조여지며 단단히 고정돼요.',
        '망치를 들어 고정된 시편(또는 책상 위 시편) 위로 가져가거나 "망치로 내리치기"를 누르면 망치가 아래로 힘차게 내리치며 재료마다 다른 소리와 울림이 나타나요.',
        '시편을 오른쪽 전자저울 접시에 올려놓으면 무게(g)가 표시돼요.',
        '막대자석을 들어 시편 가까이에 가져가면 철 시편만 부드럽게 끌려와 자석 아래에 착 달라붙어 함께 들어 올려져요. (철 시편을 직접 잡거나 "자석 떼기"로 떼어낼 수 있어요)',
        '전자저울과 자석 증거를 모두 모은 뒤 위쪽 재료 버튼으로 표본의 물질 이름을 판별하세요.',
      ]}
      logItems={[
        { label: '판별 완료', value: `${doneCount} / 4종` },
        { label: '고정·소리 시험대', value: clampIdx >= 0 ? `표본 ${specCodes[clampIdx]} 고정됨` : '비어 있음' },
        { label: `표본 ${specCodes[selIdx]} 무게`, value: selEv.mass != null ? `${selEv.mass} g` : '저울 측정 필요' },
        { label: `표본 ${specCodes[selIdx]} 자석`, value: selEv.magnet == null ? '자석 검사 필요' : selEv.magnet ? '붙음 (철)' : '안 붙음' },
        { label: `표본 ${specCodes[selIdx]} 소리`, value: selEv.sound ? '두드림 확인 완료' : '망치로 두드려 보기' },
      ]}
    />
  );
}

// 2. 재료 시험표 (g3-2-matter/properties)
export function MatterProperties3DLab({ value = {}, change }) {
  const tested = value.tested || {};
  const totalChecks = value.totalChecks ?? 0;

  return (
    <Matter3DShell
      mountName="mountProperties3D"
      ariaLabel="재료 성질 4종 비교 3D 실험대"
      loadingText="3D 재료 성질 시험대를 불러오는 중..."
      value={value}
      change={change}
      defaultHint="시편을 왼쪽 시험대에 고정해 손전등(투명도)·황동 추(휘어짐)·쇠못(긁힘)으로 시험하거나, 오른쪽 물 수조에 직접 떨어뜨려 뜨고 가라앉음을 확인해 보세요."
      guideItems={[
        '나무·유리·고무·철 시편을 잡아 왼쪽 클램프 시험대에 놓으면 자동으로 고정돼요.',
        '손전등을 시편 앞에 대면 뒤쪽 "과학" 글씨가 비쳐 보이는지 확인할 수 있어요.',
        '황동 추를 고정된 시편 끝에 올리면 고무가 실제로 휘어지고, 쇠못을 그으면 긁힘 여부를 확인할 수 있어요.',
        '시편을 오른쪽 투명 물 수조 위로 들어 떨어뜨리면 부력 법칙에 따라 나무는 뜨고 나머지는 가라앉아요.',
      ]}
      logItems={MATTER_SPECIMENS.map((m) => {
        const t = tested[m.id] || {};
        return {
          label: `${m.label} 시험 기록`,
          value: `빛 ${t.light ?? '-'} · 굽힘 ${t.bend ?? '-'} · 긁힘 ${t.scratch ?? '-'} · 물 ${t.water ?? '-'}`,
        };
      }).concat([{ label: '완료한 시험 수', value: `${totalChecks}건 (4건 이상 완료 시 다음 단계)` }])}
    />
  );
}

// 3. 용기 바꾸기 검사 (g3-2-matter/solid-liquid)
export function SolidLiquid3DLab({ value = {}, change }) {
  return (
    <Matter3DShell
      mountName="mountSolidLiquid3D"
      ariaLabel="고체와 액체 용기 바꾸기 3D 실험대"
      loadingText="3D 고체·액체 실험대를 불러오는 중..."
      value={value}
      change={change}
      defaultHint="넓은 그릇을 들어 좁은 그릇 입구 위로 가져가 기울여 물을 부어 보고, 빈 곳을 드래그하거나 눈금 정면 보기를 눌러 눈높이에서 눈금을 확인해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="button small" onClick={() => controlsRef.current?.setCameraView?.('front')}>
            눈금 정면 보기 (눈높이)
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.setCameraView?.('wide')}>
            넓은 그릇 눈금
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.setCameraView?.('narrow')}>
            좁은 그릇 눈금
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.setCameraView?.('home')}>
            기본 시점
          </button>
        </div>
      )}
      guideItems={[
        '넓은 그릇(또는 좁은 그릇)을 3D 손으로 잡고 들어 올려 다른 그릇 입구 쪽으로 가까이 가져가면 기울어지며 실제 물줄기가 쏟아져요.',
        '빈 곳을 왼쪽 드래그해 카메라를 아래로 내리거나 "눈금 정면 보기" 버튼을 누르면 그릇 눈금을 눈높이 정면에서 정확히 읽을 수 있어요.',
        '입구 위치가 어긋나면 물이 나무 받침 위로 실제로 흘러 웅덩이가 생겨요.',
        '앞쪽의 단단한 고체 블록을 들어 두 그릇에 넣어 보면 고체는 모양이 변하지 않고 수면 높이를 밀어 올려요.',
      ]}
      logItems={[
        { label: '넓은 그릇 물', value: `${value.wideMl ?? 150} mL (높이 ${value.wideHeightCm ?? 2.3} cm)` },
        { label: '좁은 그릇 물', value: `${value.narrowMl ?? 0} mL (높이 ${value.narrowHeightCm ?? 0.0} cm)` },
        { label: '흘린 물', value: `${value.spilledMl ?? 0} mL` },
        {
          label: '고체 블록 위치',
          value: value.stoneCup === 'wide' ? '넓은 그릇 안' : value.stoneCup === 'narrow' ? '좁은 그릇 안' : '실험판 위',
        },
      ]}
    />
  );
}

// 4. 보이지 않는 자리 (g3-2-matter/air)
export function AirCup3DLab({ value = {}, change }) {
  const angle = value.angle ?? 0;

  return (
    <Matter3DShell
      mountName="mountAirCup3D"
      ariaLabel="거꾸로 세운 컵 속 공기 3D 실험대"
      loadingText="3D 수조와 거꾸로 세운 컵을 불러오는 중..."
      value={value}
      change={change}
      defaultHint="거꾸로 세운 컵을 잡아 수직(0°)으로 물속에 눌러 넣었다 꺼내 종이가 마른 것을 확인한 뒤, 물속에서 컵을 기울여 공기 방울이 빠지는 모습을 관찰해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="story-slider-row" style={{ margin: 0, flex: '1 1 220px' }}>
            <span>컵 기울기</span>
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={angle}
              onChange={(e) => controlsRef.current?.setAngle?.(Number(e.target.value))}
            />
            <output>{angle}°</output>
          </label>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.setAngle?.(0)}>
            수직 맞추기 (0°)
          </button>
          <button type="button" className="button primary small" onClick={() => controlsRef.current?.freshPaper?.()}>
            새 마른 종이 붙이기
          </button>
        </div>
      )}
      guideItems={[
        '투명한 컵을 3D 손으로 잡고 수직(0°) 상태로 수조 물속 끝까지 눌러 넣었다 꺼내 보세요. 갇힌 공기 덕분에 컵 안 종이가 젖지 않아요.',
        '컵을 잡은 채 마우스 휠을 굴리거나 위쪽 기울기 슬라이더로 물속에서 컵을 기울이면 공기 방울이 올라오며 물이 들어차 종이가 젖어요.',
        '종이가 젖으면 "새 마른 종이 붙이기"를 눌러 다시 실험할 수 있어요.',
      ]}
      logItems={[
        { label: '컵 기울기', value: `${angle}°` },
        { label: '컵 속 공기 비율', value: `${value.airPct ?? 100}%` },
        { label: '컵 속 종이 상태', value: value.wet ? '물에 젖음' : '마른 상태' },
        {
          label: '완료한 실험',
          value: `수직 넣기 ${value.seenUpright ? '✓' : '미완료'} / 기울여 빼기 ${value.seenTilted ? '✓' : '미완료'}`,
        },
      ]}
    />
  );
}

// 5. 관찰 상자를 완성해 (g3-2-matter/design)
export function MatterDesign3DLab({ value = {}, change }) {
  const rampDeg = value.rampDeg ?? 0;
  const winLabel = DESIGN_WINDOWS.find((w) => w.id === value.windowId)?.label ?? '미장착';
  const footLabel = DESIGN_FEET.find((f) => f.id === value.footId)?.label ?? '미장착';

  return (
    <Matter3DShell
      mountName="mountDesignBox3D"
      ariaLabel="표본 관찰 상자 설계 및 경사 미끄럼 3D 시험대"
      loadingText="3D 표본 관찰 상자 시험대를 불러오는 중..."
      value={value}
      change={change}
      defaultHint="앞쪽 창문 재료와 바닥 받침을 직접 들어 관찰 상자에 조립한 뒤, 경사판을 30°까지 기울여 안이 잘 보이고 미끄러지지 않는지 시험해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="story-slider-row" style={{ margin: 0, flex: '1 1 220px' }}>
            <span>경사 시험 각도</span>
            <input
              type="range"
              min={0}
              max={35}
              step={1}
              value={rampDeg}
              onChange={(e) => controlsRef.current?.setRampDeg?.(Number(e.target.value))}
            />
            <output>{rampDeg}°</output>
          </label>
          <button type="button" className="button primary small" onClick={() => controlsRef.current?.setRampDeg?.(30)}>
            30° 경사 시험
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.setRampDeg?.(0)}>
            평평하게 (0°)
          </button>
        </div>
      )}
      guideItems={[
        '앞쪽 왼쪽 3가지 창문 판(투명 플라스틱·나무·고무) 중 하나를 들어 상자에 붙이면 안쪽 황금 딱정벌레 표본이 보이는지 바로 확인할 수 있어요.',
        '앞쪽 오른쪽 3가지 받침(고무·나무·유리) 중 하나를 상자 바닥에 붙인 뒤 경사 각도를 올려 보세요.',
        '유리나 나무 받침은 경사에서 미끄러져 내려가지만, 고무 받침은 30° 경사에서도 단단히 버텨요.',
      ]}
      logItems={[
        { label: '장착한 창문', value: `${winLabel}${value.windowId ? (value.transparent ? ' (안이 보임 ✓)' : ' (불투명)') : ''}` },
        { label: '장착한 받침', value: footLabel },
        { label: '경사 시험 결과', value: `${rampDeg}° · ${(value.slidCm ?? 0) > 5 ? `${value.slidCm} cm 미끄러짐` : '안정적으로 고정'}` },
      ]}
    />
  );
}
