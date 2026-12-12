import React, { useEffect, useRef, useState } from 'react';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import { BUTTERFLY_STAGES, NURSERY_ANIMALS } from '../physics/lifeCycles3d.js';
import './air-scale-lab.css';

function LifeCycles3DShell({
  mountName,
  ariaLabel,
  loadingText,
  value = {},
  change,
  defaultHint,
  guideItems,
  logItems,
  toolbar,
  resetLabel = '처음 자리로',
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
        const runtime = await import('./lifeCycles3dRuntime.js');
        if (!active || lost) return;
        const mounted = await runtime[mountName](surface, {
          initialValue: latest.current.value,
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
              }
            }}
          />
          {badge && <span className={`lab-3d-badge is-${handMode}`} aria-hidden="true">{badge}</span>}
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
      <p className="air-scale-hint" role="status">{hint || defaultHint}</p>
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
            <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
          ))}
        </dl>
      )}
    </div>
  );
}

// 1. 나비 달력 복구 (g3-1-life-cycles/butterfly)
export function Butterfly3DLab({ value = {}, change }) {
  const tempC = value.tempC ?? 20;
  const days = value.days ?? 0;
  const stageIdx = value.stageIndex ?? 0;
  const running = Boolean(value.running);
  const dates = Array.isArray(value.dates) ? value.dates : [0];
  const observed = Array.isArray(value.observedStages) ? value.observedStages : [];

  return (
    <LifeCycles3DShell
      mountName="mountButterfly3D"
      ariaLabel="배추흰나비 사육장 3D 실험대"
      loadingText="3D 배추흰나비 사육장을 불러오는 중..."
      value={value}
      change={change}
      defaultHint="돋보기를 사육장에 붙이고 온도계 눈금을 끌어 사육 온도를 맞추세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="button primary small"
            onClick={() => controlsRef.current?.toggleRun?.()}
          >
            {running ? '잠시 멈춤' : stageIdx === 3 ? '다시 관찰' : days > 0 ? '이어서 관찰' : '관찰 시작'}
          </button>
          <label className="story-slider-row" style={{ margin: 0, flex: '1 1 200px' }}>
            <span>사육 온도</span>
            <input
              type="range"
              min={15}
              max={25}
              step={1}
              value={tempC}
              onChange={(e) => controlsRef.current?.setTemperature?.(Number(e.target.value))}
            />
            <output>{tempC} °C</output>
          </label>
          <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
            {BUTTERFLY_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                aria-pressed={stageIdx === idx}
                onClick={() => controlsRef.current?.jumpStage?.(idx)}
              >
                {idx + 1}. {st.label}
              </button>
            ))}
          </div>
        </div>
      )}
      guideItems={[
        '돋보기를 사육장 앞에 붙이지 않아도 관찰 시작을 누르면 사육 온도에 맞춰 배추흰나비가 알 → 애벌레 → 번데기 → 어른벌레로 자라요.',
        '사육 온도를 높이거나 낮추면 온도계 눈금이 움직이고 자라는 기간이 달라져요.',
        '원하는 단계로 바로 이동할 수 있어요. 돋보기를 붙이면 그 단계가 기록돼요. 지난 단계로 돌아가면 그 뒤 날짜를 다시 계산해요.',
      ]}
      logItems={[
        { label: '사육 온도', value: `${tempC} °C` },
        { label: '경과 날짜', value: `${days}일째` },
        { label: '현재 단계', value: `${BUTTERFLY_STAGES[stageIdx]?.label ?? '알'} (${observed.length}/4 관찰)` },
        {
          label: '단계별 시작 날짜',
          value: dates.map((d, i) => `${BUTTERFLY_STAGES[i]?.label ?? ''} ${d}일`).join(' → '),
        },
      ]}
    />
  );
}

// 2. 세 동물의 시작 사진 (g3-1-life-cycles/animals)
export function NurseryAnimals3DLab({ value = {}, change }) {
  const activeAnimal = value.activeAnimal ?? 0;
  const daysByAnimal = Array.isArray(value.daysByAnimal) ? value.daysByAnimal : [0, 0, 0];
  const classified = value.classified || {};
  const running = Boolean(value.running);
  const doneCount = value.doneCount ?? 0;
  const currentMeta = NURSERY_ANIMALS[activeAnimal] ?? NURSERY_ANIMALS[0];

  return (
    <LifeCycles3DShell
      mountName="mountNursery3D"
      ariaLabel="사계절 관찰소 보육실 3D 실험대"
      loadingText="3D 동물 보육실을 불러오는 중..."
      value={value}
      change={change}
      defaultHint="관찰경을 병아리·강아지·개구리 칸 위로 자유롭게 옮겨 자라는 모습을 관찰하고 분류해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {NURSERY_ANIMALS.map((a, idx) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={activeAnimal === idx}
              onClick={() => controlsRef.current?.selectAnimal?.(idx)}
            >
              {a.name}{classified[a.id] ? ' ✓' : ''}
            </button>
          ))}
          <button
            type="button"
            className="button primary small"
            onClick={() => controlsRef.current?.startObserve?.()}
          >
            {running ? '잠시 멈춤' : `${currentMeta.name} 자람 관찰`}
          </button>
          <button
            type="button"
            className="button light small"
            onClick={() => controlsRef.current?.classifyActive?.('egg')}
          >
            알에서 깨어나요
          </button>
          <button
            type="button"
            className="button light small"
            onClick={() => controlsRef.current?.classifyActive?.('live')}
          >
            어미 몸에서 새끼로 태어나요
          </button>
        </div>
      )}
      guideItems={[
        '앞쪽 3D 관찰경을 잡아 병아리·강아지·개구리 칸 위에 올려놓으면 그 동물의 한살이 관찰이 시작돼요.',
        '각 동물이 처음에 알에서 나오는지, 어미 몸에서 새끼로 태어나는지 확인한 뒤 알맞은 분류 버튼을 누르세요.',
      ]}
      logItems={[
        { label: '선택한 동물', value: `${currentMeta.name} (${Math.floor(daysByAnimal[activeAnimal] ?? 0)}일째)` },
        { label: '현재 모습', value: value.stageName ?? '관찰 준비' },
        { label: '분류 완료', value: `${doneCount} / 3종` },
        ...(Array.isArray(value.history) && value.history.length
          ? [{ label: '변화 일지', value: value.history.join(' → ') }]
          : []),
      ]}
    />
  );
}

function SampleControls({value,controlsRef}) {
  return ['왼쪽','오른쪽'].map((name,i) => (
    <button
      type="button" key={name}
      disabled={!value.doses?.[i]}
      onClick={() => controlsRef.current?.refresh(i)}
    >
      {name} {value.placed?.[i] ? '물 '+value.doses[i]+'/2 · 새 시료' : '설치 전'}
    </button>
  ));
}

// 3. 젖은 접시, 마른 접시 (g3-1-life-cycles/seeds)
export function SeedsGermination3DLab({ value = {}, change }) {
  const leftWet = Boolean(value.leftWet);
  const rightWet = Boolean(value.rightWet);
  const tempC = value.tempC ?? 22;
  const days = value.days ?? 0;
  const running = Boolean(value.running);

  return (
    <LifeCycles3DShell
      mountName="mountSeeds3D"
      ariaLabel="콩 씨 발아 비교 3D 실험대"
      loadingText="3D 발아 비교 실험대를 불러오는 중..."
      value={value}
      change={change}
      defaultHint="스포이트로 한쪽 접시 솜만 촉촉하게 적신 뒤 발아 관찰을 시작해 물이 싹 트기에 미치는 영향을 비교해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <SampleControls value={value} controlsRef={controlsRef} />
          <button
            type="button"
            aria-pressed={tempC === 22}
            onClick={() => controlsRef.current?.setTemp?.(tempC === 22 ? 5 : 22)}
          >
            온도: {tempC} °C ({tempC >= 18 ? '따뜻함' : '차가움'})
          </button>
          <button
            type="button"
            className="button primary small"
            onClick={() => controlsRef.current?.startObserve?.()}
          >
            {running ? '잠시 멈춤' : '7일 발아 관찰'}
          </button>
        </div>
      )}
      guideItems={[
        '콩 5알을 올린 솜 두 장을 각각 같은 쪽 유리 접시에 놓아요. 스포이트를 끌어 초록색 고리가 보일 때 놓으면 물 한 방울이 떨어져요.',
        '물의 영향을 공정하게 비교하려면 온도는 22 °C로 같게 두고 한쪽 접시만 촉촉하게 설정하세요.',
        '7일 발아 관찰을 누르면 조건이 맞은 콩 씨에서 하얀 어린 뿌리와 초록 새싹이 자라요.',
      ]}
      logItems={[
        { label: '관찰 기간', value: `${days}일 / 7일` },
        { label: '실험 온도', value: `${tempC} °C` },
        { label: '왼쪽 접시 싹틈', value: `${value.leftSprouted ?? 0} / 5알 (${leftWet ? '촉촉함' : value.doses?.[0] ? '조금 젖음' : '마름'})` },
        { label: '오른쪽 접시 싹틈', value: `${value.rightSprouted ?? 0} / 5알 (${rightWet ? '촉촉함' : value.doses?.[1] ? '조금 젖음' : '마름'})` },
      ]}
    />
  );
}

// 4. 싹이 난 뒤의 화분 (g3-1-life-cycles/growth)
export function PlantGrowth3DLab({ value = {}, change }) {
  const leftWatered = Boolean(value.leftWatered);
  const rightWatered = Boolean(value.rightWatered);
  const rightShaded = value.rightShaded ?? false;
  const days = value.days ?? 0;
  const running = Boolean(value.running);

  return (
    <LifeCycles3DShell
      mountName="mountGrowth3D"
      ariaLabel="빛과 물 생장실 3D 실험대"
      loadingText="3D 빛·물 생장실을 불러오는 중..."
      value={value}
      change={change}
      defaultHint="물뿌리개로 두 화분에 똑같이 물을 주고 차광 상자로 햇빛만 다르게 하여 7일 동안 자람을 비교해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <SampleControls value={value} controlsRef={controlsRef} />
          <button
            type="button"
            aria-pressed={rightShaded}
            onClick={() => controlsRef.current?.toggleShade?.()}
          >
            오른쪽 차광 상자: {rightShaded ? '덮음' : '열림'}
          </button>
          <button
            type="button"
            className="button primary small"
            onClick={() => controlsRef.current?.startObserve?.()}
          >
            {running ? '잠시 멈춤' : '7일 자람 관찰'}
          </button>
        </div>
      )}
      guideItems={[
        '먼저 화분을 같은 쪽 받침 위로 옮기세요. 물뿌리개를 흙으로 끌어 초록색 고리가 보일 때 놓으세요. 두 화분에 두 번씩 물을 주세요.',
        '검은 차광 상자를 아래로 끌어 오른쪽만 가리세요. 물이나 빛을 바꾸면 첫날부터 다시 비교해요.',
        '화분 옆 3D 자(cm)와 잎 색깔을 비교해 햇빛이 어린 식물의 자람에 주는 영향을 확인해 보세요.',
      ]}
      logItems={[
        { label: '관찰 기간', value: `${days}일 / 7일 (22 °C)` },
        { label: '햇빛 화분 키', value: `${value.leftCm ?? 3.0} cm (${leftWatered ? '물 줌' : value.doses?.[0] ? '물 부족' : '물 안 줌'})` },
        { label: '오른쪽 화분 키', value: `${value.rightCm ?? 3.0} cm (${rightShaded ? '차광' : '햇빛'} · ${rightWatered ? '물 줌' : value.doses?.[1] ? '물 부족' : '물 안 줌'})` },
      ]}
    />
  );
}

// 5. 계절을 건너는 식물 (g3-1-life-cycles/plant-cycles)
export function PlantSeasons3DLab({ value = {}, change }) {
  const days = value.days ?? 0;
  const running = Boolean(value.running);

  return (
    <LifeCycles3DShell
      mountName="mountSeasons3D"
      ariaLabel="사계절 온실 두 해 관찰 3D 실험대"
      loadingText="3D 사계절 온실을 불러오는 중..."
      value={value}
      change={change}
      defaultHint="기록계를 두 화단에 한 번씩 대고 한해살이 콩과 여러해살이 나무가 겨울을 어떻게 건너는지 비교해 보세요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="button primary small"
            onClick={() => controlsRef.current?.toggleRun?.()}
          >
            {running ? '잠시 멈춤' : days >= 730 ? '다시 2년 관찰' : '2년 사계절 관찰'}
          </button>
          <label className="story-slider-row" style={{ margin: 0, flex: '1 1 220px' }}>
            <span>온실 날짜</span>
            <input
              type="range"
              min={0}
              max={730}
              step={5}
              value={days}
              onChange={(e) => controlsRef.current?.setDays?.(Number(e.target.value))}
            />
            <output>{value.calendar ?? '1년째 봄'}</output>
          </label>
        </div>
      )}
      guideItems={[
        '기록계를 두 화단에 한 번씩 대세요. 2년 사계절 관찰을 누르거나 해를 좌우로 끌어 1년째와 2년째의 변화를 비교해 보세요.',
        '앞쪽 3D 온실 기록계를 콩 화단이나 나무 화단 위로 옮기면 각 식물의 계절 기록을 확인할 수 있어요.',
        '씨를 다시 뿌리지 않았을 때 2년째 봄에 다시 자라는 식물이 어느 쪽인지 살펴보세요.',
      ]}
      logItems={[
        { label: '설치한 센서', value: (value.sensors?.length || 0) + ' / 2개' },
        { label: '온실 달력', value: value.calendar ?? '1년째 봄' },
        { label: '기온 / 낮 길이', value: `${value.temperatureC ?? 12.0} °C · ${value.daylightHours ?? 12.0}시간` },
        { label: '콩 (한해살이)', value: `${value.beanCm ?? 0} cm${value.beanFruit ? ' · 열매 맺힘' : ''}` },
        { label: '나무 (여러해살이)', value: `${value.treeCm ?? 80} cm${value.treeFruit ? ' · 열매 맺힘' : ''}` },
      ]}
    />
  );
}
