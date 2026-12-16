import React, { useEffect, useRef, useState } from 'react';
import { Mission, TemperatureTrace } from './G4Mission.jsx';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import { DESIGN_FEET, DESIGN_WINDOWS, MATTER_SPECIMENS } from '../physics/matterUnit3d.js';
import { ResearchStrip } from './ResearchStrip.jsx';
import { matterGoals } from '../physics/matterEvidence.js';
import './air-scale-lab.css';

const stations = {
  mountMaterials3D:['materials','저울·도구 확대'],
  mountProperties3D:['properties','시험대 확대'],
  mountSolidLiquid3D:['solid-liquid','그릇 확대'],
  mountAirCup3D:['air','컵·종이 확대'],
  mountDesignBox3D:['design','상자·경사판 확대'],
};

const loadMatterRuntime = () => import('./matterUnit3dRuntime.js');

export function Matter3DShell({
  loadRuntime = loadMatterRuntime,
  mountName,
  studioQuest,
  ariaLabel,
  loadingText,
  value = {},
  change,
  defaultHint,
  guideItems,
  logItems,
  toolbar,
  gripControls,
  focusStatus,
  activityControls,
  resetLabel = '처음 자리로',
  showLiveReading = false,
  research,
}) {
  const station = stations[mountName];
  const objectives = research ?? (station && {steps:matterGoals(station[0],value), close:station[1]});
  const canvas = useRef(null);
  const latest = useRef({ value, change });
  latest.current = { value, change };
  const controlsRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  const [phase, setPhase] = useState('loading');
  const [hint, setHint] = useState('');
  const [trace,setTrace]=useState([]);
  const [liveReading, setLiveReading] = useState('');
  const [grip,setGrip] = useState(null);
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
          onGrip: next => { if(active && !lost)setGrip(next); },
          onHandMode: (mode) => { if (active) setHandMode(mode); },
          onTrace:next=>{if(active)setTrace(next);},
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
    <div className={studioQuest?'air-scale-lab g4-studio':'air-scale-lab'}>
      {focusStatus && <div className="focus-status" role="status">{focusStatus}</div>}
      {toolbar && toolbar(controlsRef)}
      {studioQuest && !fallback && <Mission quest={studioQuest} value={value} rows={logItems} canvas={canvas} ready={phase==='ready'} embedded={Boolean(objectives)}/>}
      {gripControls && phase==='ready' && !fallback && gripControls(controlsRef,grip)}
      {fallback ? (
        <SceneRetry onRetry={() => setFallback(false)} />
      ) : (
        <div className={objectives?'air-scale-surface research-scene':'air-scale-surface'}>
          <canvas
            ref={canvas}
            data-station={station?.[0]}
            data-studio={studioQuest}
            data-semester-lab={/^mount(Materials|Properties|SolidLiquid|AirCup|DesignBox|Earth|SaltWater|CoastTerrain|Tides|Mudflat|Sound|Health|G4(?:Mag|Water|Bio|Land|Sky|Eco)|G5Strata|G5Light|G5Sol)/.test(mountName) ? 'second' : undefined}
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
          {studioQuest && <span className="studio-pin" aria-hidden="true" hidden>!</span>}
          {!objectives && badge && <span className={`lab-3d-badge is-${handMode}`} aria-hidden="true">{grip?.held && handMode==='grab' ? badge+' · '+grip.cm+' cm' : badge}</span>}
          {showLiveReading !== 'below' && phase === 'ready' && liveReading && <p className="lab-3d-live-reading">{liveReading}</p>}
          {objectives && <ResearchStrip steps={objectives.steps} controls={controlsRef}
            closeLabel={objectives.close} resetLabel={resetLabel} badge={badge}
            resetTitle={objectives.resetTitle??'지금 실험의 기구와 측정 기록을 처음으로 되돌려요'}/>}
          {!objectives && phase === 'ready' && (
            <div className="lab-3d-overlay-btns">
              <button type="button" className="lab-3d-reset-cam" onClick={() => {controlsRef.current?.resetApparatus?.();if(studioQuest){setTrace([]);controlsRef.current?.resetCamera?.();canvas.current?.dispatchEvent(new Event('studio-reset'));}}}>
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
      {studioQuest==='freezing-measurement' && (trace.length>1||value?.waterSetup?.trace?.length>1) &&
        <TemperatureTrace samples={trace.length?trace:value.waterSetup.trace}/>}
      <p className="air-scale-hint" role="status">{hint || defaultHint}</p>
      {!fallback && phase === 'ready' && activityControls?.(controlsRef)}
      {!fallback && (
        <details className="air-scale-guide">
          <summary>기구 다루는 법</summary>
          <ul>
            {guideItems.map((item) => <li key={item}>{item}</li>)}
            {station && <li>기구를 잡은 채 <code>Esc</code>를 누르면 잡기 전으로 돌아가요. 확대를 여러 번 누르면 다음 부분이 보여요. 처음 자리로를 누르면 이번 실험의 기구와 기록이 초기화돼요.</li>}
            {['mountDesignBox3D','mountProperties3D'].includes(mountName) && <li>잡은 부품을 휠로 돌리고 Shift와 휠로 높이를 조절해요. 두 번째 손가락을 좌우나 위아래로 끌어도 돼요.</li>}
            {['mountSolidLiquid3D','mountAirCup3D'].includes(mountName) && <li>그릇 몸통을 잡고 Shift와 휠로 앞뒤 위치를 맞춰요. 두 번째 손가락으로도 좌우로 기울이고 앞뒤로 움직일 수 있어요.</li>}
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
        '시편을 턱 사이에 놓고 금색 손잡이를 오른쪽으로 끌어 나사를 조이세요. 왼쪽으로 풀면 꺼낼 수 있어요.',
        '저울에는 한 번에 하나씩 놓아요. 자석을 시편에 직접 대세요. 노란 단추는 현재 질량을 0으로 맞춰요. 망치 머리가 표본에 닿아야 울려요. 망치를 잡고 휠 아래로 치고 위로 올려요. Alt와 휠로 돌리고 Shift와 휠로 높이를 바꾸세요. 두 번째 손가락으로도 좌우 회전과 높이 조절이 돼요.',
        '시편 한 개를 전자저울 접시 위에 놓고 질량(g) 표시가 멈출 때까지 기다리세요.',
        '막대자석을 들어 시편 가까이에 가져가면 철 시편만 부드럽게 끌려와 자석 아래에 착 달라붙어 함께 들어 올려져요. (철 시편을 직접 잡거나 "자석 떼기"로 떼어낼 수 있어요)',
        '전자저울과 자석 증거를 모두 모은 뒤 위쪽 재료 버튼으로 표본의 물질 이름을 판별하세요.',
      ]}
      logItems={[
        { label: '전자저울 영점', value: value.tareGrams ? `기준 ${value.tareGrams} g · 빈 저울의 노란 단추를 누르세요` : '0 g' },
        { label: '판별 완료', value: `${doneCount} / 4종` },
        { label: '고정·소리 시험대', value: clampIdx >= 0 ? `표본 ${specCodes[clampIdx]} ${value.tightened?'고정됨':value.screwTravel>.1?'조이는 중':'나사 풀림'}` : '비어 있음' },
        { label: `표본 ${specCodes[selIdx]} 질량`, value: selEv.mass != null ? `${selEv.mass} g` : '저울 측정 필요' },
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
        '황동 추를 고정한 쪽과 시편 끝에 번갈아 놓고 휘는 정도를 비교해요. 추를 치운 뒤 쇠못 끝을 시편 위에 대고 좌우로 그어 보세요.',
        '시편을 오른쪽 투명 물 수조 위로 들어 떨어뜨리면 부력 법칙에 따라 나무는 뜨고 나머지는 가라앉아요.',
      ]}
      logItems={MATTER_SPECIMENS.map((m) => {
        const t = tested[m.id] || {};
        return {
          label: `${m.label} 시험 기록`,
          value: `빛 ${t.light ?? '-'} · 굽힘 ${t.bend ?? '-'} · ${t.scratch ?? '긁힘 미측정'} · 물 ${t.water ?? '-'}`,
        };
      }).concat([{ label: '완료한 시험 수', value: `${totalChecks}건 (두 재료 이상으로 네 가지 시험을 모두 해 보세요)` }])}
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
      defaultHint="금색 손잡이를 잡고 좁은 그릇 곁으로 들어 150 mL를 모두 옮기세요. 고체 블록도 그릇에 넣어 보세요."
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
        '금색 손잡이를 잡고 상대 그릇보다 높이 들어 올린 뒤, 더 올리면 기울고 조금 내리면 멈춰요. 몸통을 잡으면 휠로 기울기를 조절해요.',
        '빈 곳을 왼쪽 드래그해 카메라를 아래로 내리거나 "눈금 정면 보기" 버튼을 누르면 그릇 눈금을 눈높이 정면에서 정확히 읽을 수 있어요.',
        '입구 위치가 어긋나면 물이 나무 받침 위로 실제로 흘러 웅덩이가 생겨요.',
        '앞쪽의 단단한 고체 블록을 들어 두 그릇에 넣어 보면 고체는 모양이 변하지 않고 수면 높이를 밀어 올려요.',
      ]}
      logItems={[
        { label: '넓은 그릇 물', value: `${value.wideMl ?? 150} mL (높이 ${value.wideHeightCm ?? 3.2} cm)` },
        { label: '좁은 그릇 물', value: `${value.narrowMl ?? 0} mL (높이 ${value.narrowHeightCm ?? 0.0} cm)` },
        { label: '150 mL 모두 옮기기', value: value.observedPoured ? '완료' : value.spilledMl>0 ? '처음 자리로 되돌려 다시 도전' : '남은 물까지 옮겨 보세요' },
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
      defaultHint="빈 컵도 담가 보세요. 기록하려면 종이를 수조 위로 들어 컵 아래에서 넣고, 똑바로 담글 때와 기울일 때를 비교해요."
      toolbar={(controlsRef) => (
        <div className="story-controls-row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="story-slider-row" style={{ margin: 0, flex: '1 1 220px' }}>
            <span>컵 기울기</span>
            <input
              type="range"
              min={-48}
              max={48}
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
            새 종이 꺼내기
          </button>
        </div>
      )}
      guideItems={[
        '빈 컵도 자유롭게 담가 기포를 관찰할 수 있어요. 종이를 넣을 때는 컵 입구를 물 밖으로 올린 뒤 아래에서 밀어 넣으세요.',
        '마른 종이를 넣은 뒤 똑바로 담그거나 기울이고 물 밖으로 꺼내면 한 번의 관찰이 끝나요. 순서는 자유예요.',
        '금색 손잡이를 위아래로 끌어 보세요. 컵을 잡은 채 마우스 휠을 굴리거나 위쪽 기울기 슬라이더로 물속에서 컵을 기울이면 공기 방울이 올라오며 물이 들어차 종이가 젖어요.',
        '종이가 젖으면 "새 종이 꺼내기"를 누르고 종이를 직접 넣어 다시 실험하세요.',
      ]}
      logItems={[
        { label: '컵 기울기', value: `${angle}°` },
        { label: '컵 속 공기 부피 비율', value: `${value.airPct ?? 100}%` },
        { label: '관찰한 가장 작은 공기 부피', value: value.minimumAirPct==null ? '물속에 담가 보세요' : value.minimumAirPct+'% (처음 100%)' },
        { label: '컵 속 종이 상태', value: value.spoiled ? '젖음 · 새 종이 필요' : !value.paperInstalled ? '넣기 전' : value.wet ? '물에 젖음' : '마른 상태' },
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
      defaultHint="창은 앞쪽 금색 틀에, 받침은 상자 중심의 바닥 홈에 맞춰 초록색이 되면 놓으세요. 판 왼쪽의 금색 손잡이를 30°까지 올린 뒤 상자가 움직이는지 관찰하세요."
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
        '장착한 부품을 다시 집어 앞쪽에 놓으면 분리돼요. 상자의 뚜껑이나 양옆을 잡으면 상자를 옮길 수 있어요.',
        '유리나 나무 받침은 경사에서 미끄러져 내려가지만, 고무 받침은 30° 경사에서도 단단히 버텨요.',
      ]}
      logItems={[
        { label: '장착한 창문', value: `${winLabel}${value.windowId ? (value.transparent ? ' (안이 보임 ✓)' : ' (불투명)') : ''}` },
        { label: '장착한 받침', value: footLabel },
        { label: '미끄러지기 시작하는 각도', value:value.footId ? '약 '+value.criticalDeg+'° (마찰 모형)' : '받침을 끼워 보세요' },
        { label: '경사 시험 결과', value: `${rampDeg}° · ${(value.displacementCm ?? value.slidCm ?? 0) > 5 ? `출발점에서 ${value.displacementCm ?? value.slidCm} cm 이동` : value.testedSlide ? '안정적으로 고정' : '시험 전 또는 관찰 중'}` },
      ]}
    />
  );
}
