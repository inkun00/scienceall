import { InstrumentDial } from './InstrumentDial.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import { LEAF_SPECIMENS, POND_PLANTS } from '../physics/plantUnit3d.js';
import './air-scale-lab.css';

function Plant3DShell({
  mountName,
  ariaLabel,
  loadingText,
  value = {},
  change,
  defaultHint,
  guideItems,
  logItems,
  toolbar,
  extraOptions,
  overlay,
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
        const runtime = await import('./plantUnit3dRuntime.js');
        if (!active || lost) return;
        const mounted = await runtime[mountName](surface, {
          initialValue: latest.current.value,
          ...(extraOptions || {}),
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
              if (controlsRef.current?.moveGrip && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                controlsRef.current.moveGrip(e.key === 'ArrowRight' ? 1 : -1);
              }
              if (e.key === 'r' || e.key === 'R') {
                e.preventDefault();
                controlsRef.current?.resetCamera?.();
              }
            }}
          />
          {overlay}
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

function leafPhotoPosition(info) {
  // Keep C's photographed margin in view while the magnifier pans.
  const pan = info.id === 'C' ? 12 : 36;
  return `${(50 + info.offsetX * pan).toFixed(1)}% ${(50 + info.offsetY * pan).toFixed(1)}%`;
}

export function PlantLeaves3DLab({ value = {}, change }) {
  const sorted = value.leavesSorted ?? {};
  const [mag, setMag] = useState(value.setting ?? 3);
  const [inspect, setInspect] = useState(null);
  const loupeLensRef = useRef(null);
  const lastIdRef = useRef(null);
  const lastMagRef = useRef(mag);

  const handleInspect = useRef((info) => {
    if (!info) {
      if (lastIdRef.current !== null) {
        lastIdRef.current = null;
        setInspect(null);
      }
      return;
    }
    if (loupeLensRef.current) {
      loupeLensRef.current.style.backgroundSize = `${info.magnification * 100}%`;
      loupeLensRef.current.style.backgroundPosition = leafPhotoPosition(info);
    }
    if (info.id !== lastIdRef.current || info.magnification !== lastMagRef.current) {
      lastIdRef.current = info.id;
      lastMagRef.current = info.magnification;
      setInspect(info);
    }
  });

  return (
    <Plant3DShell
      mountName="mountLeaves3D"
      ariaLabel="네 종류의 잎과 돋보기, 매끈한 가장자리와 톱니 모양 가장자리 분류 상자"
      loadingText="물길 정원 잎 분류대를 준비하고 있어요…"
      value={value}
      change={change}
      extraOptions={{ onInspect: handleInspect.current }}
      overlay={inspect && (
        <div className="animal-photo-loupe" role="region" aria-label={`${inspect.label} 실제 사진 ${inspect.magnification}배 확대`}>
          <div
            ref={loupeLensRef}
            className="animal-photo-loupe-lens"
            style={{
              backgroundImage: `url('${inspect.photoUrl}')`,
              backgroundSize: `${inspect.magnification * 100}%`,
              backgroundPosition: leafPhotoPosition(inspect),
            }}
          >
            <span className="animal-photo-loupe-cross" aria-hidden="true" />
          </div>
          <div className={`animal-photo-loupe-tag${inspect.photoCredit ? ' plant-photo-loupe-credited' : ''}`}>
            <strong>🔍 {inspect.label} 실제 사진 ({inspect.magnification}배)</strong>
            <span>{inspect.serrated ? '톱니 모양 가장자리' : '매끈한 가장자리'}</span>
            {inspect.photoCredit && (
              <small>
                <a href={inspect.photoSource} target="_blank" rel="noreferrer" className="plant-photo-credit-link">{inspect.photoCredit}</a>
                {' · '}
                <a href={inspect.photoLicense} target="_blank" rel="noreferrer" className="plant-photo-credit-link">이용 조건</a>
              </small>
            )}
          </div>
        </div>
      )}
      defaultHint="돋보기를 들어 잎 위에 올리면 실제 잎 사진이 가운데에 확대되어 보여요. 가장자리 모양에 따라 분류해 보세요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
            <span>돋보기 배율 · 돌리기</span>
            <InstrumentDial
              label="돋보기 배율 조절" valueText={`${mag}배`}
              min={2}
              max={5}
              step={1}
              value={mag}
              onChange={(next) => {
                setMag(next);
                controlsRef.current?.setMagnification?.(next);
              }}
            />
            <strong>{mag}배</strong>
          </label>
        </div>
      )}
      guideItems={[
        '3D 돋보기를 잎 위로 가져가면 실제 식물 잎 사진이 배율과 렌즈 위치에 따라 화면 가운데에 확대돼요.',
        '각 잎을 직접 집어 왼쪽(매끈한 가장자리) 또는 오른쪽(톱니 모양 가장자리) 상자에 넣어 보세요.',
      ]}
      logItems={Object.values(LEAF_SPECIMENS).map((leaf) => ({
        label: leaf.label,
        val: sorted[leaf.id] === leaf.tray
          ? (leaf.serrated ? '톱니 모양 ✓' : '매끈함 ✓')
          : sorted[leaf.id] ? '다시 확인 필요' : '분류 전',
      }))}
    />
  );
}

export function PlantField3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  const [speed, setSpeed] = useState(value.setting ?? 4);
  return (
    <Plant3DShell
      mountName="mountField3D"
      ariaLabel="땅속 뿌리가 보이는 단면 화단의 소나무와 민들레, 바람발생기 3차원 시험대"
      loadingText="숲가 길 줄기·뿌리 시험대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="소나무 왼쪽 화단에 바람발생기를 놓으면 켜져요. 두 줄기에 바람이 닿도록 위치를 바꿔 보세요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600 }}>
            <span>바람 세기 · 돌리기</span>
            <InstrumentDial
              label="바람 세기 조절" valueText={`${speed} m/s`}
              min={1}
              max={6}
              step={1}
              value={speed}
              onChange={(next) => {
                setSpeed(next);
                controlsRef.current?.setWindSpeed?.(next);
              }}
            />
            <strong>{speed} m/s</strong>
          </label>
          <button type="button" className="button primary small" onClick={() => controlsRef.current?.startWindTest?.()}>
            바람 켜기
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.stopWind?.()}>바람 끄기</button>
        </div>
      )}
      guideItems={[
        '앞쪽 유리 단면에서 소나무와 민들레 모두 땅속에 뿌리를 내리고 있음을 먼저 확인해 보세요.',
        '줄기마다 도달하는 풍속이 달라요. 풍속이 비슷할 때 두 줄기의 휘어짐을 비교해 보세요.',
      ]}
      logItems={[
        { label: '소나무 (목질 줄기)', val: records.pine ? `${records.pine.speed} m/s · ${records.pine.bendMm} mm ✓` : '관찰 전' },
        { label: '민들레 (초본 줄기)', val: records.dandelion ? `${records.dandelion.speed} m/s · ${records.dandelion.bendMm} mm ✓` : '관찰 전' },
      ]}
    />
  );
}

export function PlantPond3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  return (
    <Plant3DShell
      mountName="mountPond3D"
      ariaLabel="유리 연못 수조와 부들, 수련, 부레옥잠, 나사말 3차원 수생식물 관찰대"
      loadingText="정원의 세 층 연못 수조를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="앞쪽 식물을 유리 벽보다 높이 들어 연못 안에 놓아 보세요. 뿌리와 공기주머니에 따라 자라는 층이 달라져요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          {Object.values(POND_PLANTS).map((p) => (
            <button key={p.id} type="button" className="button light small" onClick={() => controlsRef.current?.dropPlant?.(p.id)}>
              {p.label} 넣기{records[p.id] ? ' ✓' : ''}
            </button>
          ))}
        </div>
      )}
      guideItems={[
        '식물을 유리 벽보다 높이 들어 물 위에 놓으세요. 가라앉는 식물은 뿌리 쪽에 흙이 붙어 있는 모형이에요.',
        '부레옥잠은 볼록한 공기주머니 덕분에 뿌리까지 물 위에 뜨고, 수련은 바닥에 뿌리를 둔 채 잎만 수면에 떠요.',
      ]}
      logItems={Object.values(POND_PLANTS).map((p) => ({
        label: p.label,
        val: records[p.id] ? `${p.zoneLabel} ✓` : '관찰 전',
      }))}
    />
  );
}

export function PlantDesert3DLab({ value = {}, change }) {
  return (
    <Plant3DShell
      mountName="mountDesert3D"
      ariaLabel="사막 온실 속 저울 위 선인장과 넓은 잎 식물, 수분 눈금 실린더 3차원 비교대"
      loadingText="모래 정원 사막 온실을 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="화분을 눌러 관찰을 시작하세요. 같은 물 100 g에서 선인장과 넓은 잎 식물이 잃는 물의 양과 잎 시듦을 비교해 보세요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <button type="button" className="button primary small" onClick={() => controlsRef.current?.startSim?.()}>
            실시간 관찰 시작
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.stepDay?.()}>
            하루 앞당겨 보기 (+24시간)
          </button>
        </div>
      )}
      guideItems={[
        '닫아도 시간이 흘러요. 이 모형은 25 °C, 습도 35%, 처음 물 100 g으로 계산해요. 실제 수분 손실은 식물과 환경마다 달라요.',
        '날짜가 지남에 따라 유리관의 남은 물 높이와 넓은 잎 식물의 잎이 처지는 모습을 선인장과 비교해 보세요.',
      ]}
      logItems={[
        { label: value.desertOffset ? `미리 보기 +${value.desertOffset}일` : '실시간 관찰', val: `${Number(value.days ?? 0).toFixed(1)} / 7.0일` },
        { label: '선인장 남은 물', val: value.cactusWaterG != null ? `${value.cactusWaterG} g` : '100.0 g' },
        { label: '넓은 잎 남은 물', val: value.broadWaterG != null ? `${value.broadWaterG} g` : '100.0 g' },
      ]}
    />
  );
}

export function PlantDesign3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  return (
    <Plant3DShell
      mountName="mountDesign3D"
      ariaLabel="도꼬마리 갈고리 5개와 15개 패드, 천 썰매, 인장 용수철 손잡이 3차원 시험대"
      loadingText="정원 주머니 갈고리 시험대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="빨간 손잡이를 오른쪽으로 직접 당겨 갈고리 5개와 15개에서 천이 떨어지는 힘 눈금을 비교해 보세요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.selectHooks?.(5)}>
            갈고리 5개 장착{records[5] ? ' ✓' : ''}
          </button>
          <button type="button" className="button light small" onClick={() => controlsRef.current?.selectHooks?.(15)}>
            갈고리 15개 장착{records[15] ? ' ✓' : ''}
          </button>
        </div>
      )}
      guideItems={[
        '앞쪽 갈고리 5개/15개 패드를 눌러 교체한 뒤, 빨간 손잡이를 오른쪽으로 당기세요. 실험대에 초점을 맞추고 좌우 방향키로 반 칸씩 움직일 수도 있어요.',
        '도꼬마리 열매처럼 갈고리가 많을수록 천에 더 단단히 걸려 떼어 내는 데 더 큰 힘 눈금이 필요해요.',
      ]}
      logItems={[
        { label: '갈고리 5개', val: records[5] ? `분리 힘 ${records[5].limitMarks}칸 ✓` : '시험 전' },
        { label: '갈고리 15개', val: records[15] ? `분리 힘 ${records[15].limitMarks}칸 ✓` : '시험 전' },
      ]}
    />
  );
}
