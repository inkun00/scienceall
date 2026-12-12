import { InstrumentDial } from './InstrumentDial.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import { LEAF_SPECIMENS, POND_PLANTS, leafPhotoPosition } from '../physics/plantUnit3d.js';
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
      defaultHint="네 잎을 하나씩 돋보기로 관찰하고 가장자리에 따라 분류하세요."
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
        '돋보기를 잎 위에 놓아도 관찰창이 열려 있어요. 다이얼을 돌려 같은 부분을 2~5배로 비교하고, 돋보기를 다시 들어 옮겨 보세요.',
        '각 잎을 직접 집어 왼쪽(매끈한 가장자리) 또는 오른쪽(톱니 모양 가장자리) 상자에 넣어 보세요.',
      ]}
      logItems={Object.values(LEAF_SPECIMENS).map((leaf) => ({
        label: leaf.label,
        val: !value.inspectedLeaves?.includes(leaf.id)
          ? '돋보기 관찰 전'
          : sorted[leaf.id] === leaf.tray
          ? (leaf.serrated ? '톱니 모양 ✓' : '매끈함 ✓')
          : sorted[leaf.id] ? '다시 확인 필요' : '분류 전',
      }))}
    />
  );
}

const fieldWindHints = {
  off: '바람이 꺼져 있어요. 바람발생기를 원 안에 놓고 빨간 스위치를 누르세요.',
  moving: '바람발생기가 움직이고 있어요. 두 풍속이 비슷한 곳에 내려놓으세요.',
  weak: '한쪽 또는 양쪽 바람이 너무 약해요. 화단 위 소나무 왼쪽에서 두 줄기 쪽으로 바람을 보내 보세요.',
  uneven: '두 풍속의 차이가 커요. 숫자가 비슷해지도록 바람발생기 위치를 조금씩 바꿔 보세요.',
  matched: '두 풍속이 비슷해요. 잠깐 그대로 두면 기록돼요.',
  recorded: '두 줄기의 휘어짐을 비교할 수 있게 기록했어요.',
};

export function PlantField3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  const [speed, setSpeed] = useState(value.setting ?? 4);
  const [readout, setReadout] = useState({ pine: '0.00', dandelion: '0.00', status: 'off' });
  const recordText = (record) => {
    if (!record) return '관찰 전';
    const label = value.verifiedComparison ? '마지막 비교 기록' : '이전 기록 (풍속 조건 미확인)';
    return `${record.speed} m/s · ${record.bendMm} mm · ${label}`;
  };
  return (
    <Plant3DShell
      mountName="mountField3D"
      ariaLabel="땅속 뿌리가 보이는 단면 화단의 소나무와 민들레, 바람발생기 3차원 시험대"
      loadingText="숲가 길 줄기·뿌리 시험대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="바람발생기를 소나무 왼쪽의 원에 놓고 기구 위 빨간 스위치를 누르세요."
      extraOptions={{ onWindReadout: setReadout }}
      toolbar={(controlsRef) => (
        <>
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
          <div className="field-wind-readout" aria-label="줄기에 닿는 실시간 풍속">
            <dl>
              <div><dt>소나무</dt><dd>{readout.pine} m/s</dd></div>
              <div><dt>민들레</dt><dd>{readout.dandelion} m/s</dd></div>
            </dl>
            <p role="status">{fieldWindHints[readout.status]}</p>
          </div>
        </>
      )}
      guideItems={[
        '앞쪽 유리 단면에서 소나무와 민들레 모두 땅속에 뿌리를 내리고 있음을 먼저 확인해 보세요.',
        '두 줄기에 모두 0.5 m/s 이상의 바람이 닿고, 약한 쪽 풍속이 강한 쪽의 95% 이상이면 비교할 수 있어요.',
        '휘어진 길이와 돌아오는 시간은 모형에서 계산한 값이에요. 실제 식물은 크기나 줄기 두께에 따라 다르게 휘어질 수 있어요.',
      ]}
      logItems={[
        { label: '소나무 (목질 줄기)', val: recordText(records.pine) },
        { label: '민들레 (초본 줄기)', val: recordText(records.dandelion) },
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
      defaultHint="앞쪽 식물을 위로 끌어 유리 벽보다 높이 들어 보세요. 수조 안으로 옮겨지면 놓고 잎과 뿌리를 관찰하세요."
      toolbar={(controlsRef) => (
        <details className="air-scale-guide">
          <summary>끌기 대신 누르기</summary>
          <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            {Object.values(POND_PLANTS).map((p) => (
              <button key={p.id} type="button" className="button light small" onClick={() => controlsRef.current?.dropPlant?.(p.id)}>
                {p.label} 넣기{records[p.id] ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </details>
      )}
      guideItems={[
        '수조 안의 빈 곳을 좌우로 저어 물살을 만드세요. 부레옥잠과 수련이 어디까지 움직이는지 비교해 보세요.',
        '앞쪽 모형은 벽 위까지 들어 수조 안으로 옮기세요. 안쪽 모형을 다시 들어 올리면 앞쪽으로 꺼낼 수 있어요.',
        '부들·나사말은 바닥 흙에 뿌리내린 모습을 보여 주는 모형이에요. 수련의 긴 잎자루는 수면의 잎과 바닥 뿌리를 이어요.',
        '부레옥잠은 잎이 물 위에 뜨고 뿌리는 물속에 늘어져요. 바닥 흙에는 붙어 있지 않아요.',
        '뜨거나 가라앉는 건 모형의 움직임이에요. 실제 식물이 자라거나 뿌리내리는 시간을 재현한 것은 아니에요.',
      ]}
      logItems={Object.values(POND_PLANTS).map((p) => ({
        label: p.label,
        val: records[p.id] ? `${p.zoneLabel} ✓` : '관찰 전',
      }))}
    />
  );
}

export function PlantDesert3DLab({ value = {}, change }) {
  const [humidity, setHumidity] = useState(value.humidity ?? 35);
  const [scales, setScales] = useState([null, null]);
  const preview = value.desertPreviewDay != null;
  const showMass = (mass) => mass == null ? '비어 있음' : `${mass.toFixed(1)} g`;
  const observed = value.desertStartedAt != null;
  const mode = preview ? '미리 보기' : observed ? '실시간 관찰' : '관찰 준비';
  const minutes = Math.floor((value.days ?? 0) * 1440);
  const time = `${Math.floor(minutes / 1440)}일 ${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return (
    <Plant3DShell
      mountName="mountDesert3D"
      ariaLabel="사막 온실 속 이동할 수 있는 선인장과 넓은 잎 식물 모형, 저울 두 대와 수분 눈금"
      loadingText="모래 정원 사막 온실을 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="앞쪽의 두 화분을 뒤쪽의 서로 다른 저울에 끌어 놓으면 실시간 관찰이 시작돼요."
      extraOptions={{ onScaleReadout: setScales }}
      resetLabel="화분 제자리로"
      toolbar={(controlsRef) => (
        <>
          <div className="g31-controls" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
            <InstrumentDial label="공기 습도" valueText={humidity+'%'} value={humidity} min={15} max={85}
              step={5} disabled={observed}
              onChange={h => { setHumidity(h); controlsRef.current?.setHumidity(h); }} />
            <strong>습도 {humidity}% · 25 °C</strong>
            <span>{observed ? '관찰 중에는 습도를 유지해요.' : '화분을 올리기 전에 습도를 정하세요.'}</span>
          </div>
          <dl className="air-scale-log desert-scale-readout" aria-label="저울 표시">
            <div><dt>왼쪽 저울 · 전체 질량</dt><dd>{showMass(scales[0])}</dd></div>
            <div><dt>오른쪽 저울 · 전체 질량</dt><dd>{showMass(scales[1])}</dd></div>
          </dl>
          <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <button type="button" className="button light small"
              disabled={!observed || !value.canCompare || (preview && value.days >= 7)} onClick={() => controlsRef.current?.stepDay?.()}>
              모형 하루 앞당겨 보기
            </button>
            {preview && <button type="button" className="button light small" onClick={() => controlsRef.current?.backToLive?.()}>
              실시간 관찰로 돌아가기
            </button>}
          </div>
          <details className="air-scale-guide">
            <summary>끌기 대신 누르기</summary>
            <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <button type="button" className="button light small" onClick={() => controlsRef.current?.placePotOnScale?.('cactus')}>
                선인장 저울에 올리기
              </button>
              <button type="button" className="button light small" onClick={() => controlsRef.current?.placePotOnScale?.('broad')}>
                넓은 잎 식물 저울에 올리기
              </button>
            </div>
          </details>
        </>
      )}
      guideItems={[
        '화분을 잡고 저울 가운데로 옮겨 놓으세요. 저울은 화분과 식물의 전체 질량을 보여 줘요. 옆의 유리관은 화분 하나를 올렸을 때 그 모형에 남은 물의 양을 보여 줘요.',
        '두 모형 모두 처음 물은 100 g이고, 물을 뺀 질량은 300 g으로 같게 정했어요. 온도는 25 °C로 고정하고 설정한 습도에서 물을 주지 않아요. 화분 두 개를 저울에 올려야 날짜를 바꿀 수 있어요.',
        '실시간 관찰은 화면을 닫아도 이어져요. 미리 보기는 모형의 날짜만 바꾸며 실제 시간을 앞당기지 않아요.',
        '수분이 줄어드는 양과 시드는 모습은 모형의 계산 결과예요. 실제 손실 속도는 식물과 환경에 따라 달라요.',
      ]}
      logItems={[
        { label: '관찰 시간', val: `${mode} · ${time} / 7일` },
        { label: '선인장 모형 · 남은 물', val: `${Number(value.cactusWaterG ?? 100).toFixed(1)} g` },
        { label: '넓은 잎 모형 · 남은 물', val: `${Number(value.broadWaterG ?? 100).toFixed(1)} g` },
      ]}
    />
  );
}

export function PlantDesign3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  const [measure, setMeasure] = useState({ activeHooks: value.hooks ?? 0, stretch: 0, marks: '0.0', peak: 0, detached: false });
  return (
    <Plant3DShell
      mountName="mountDesign3D"
      ariaLabel="갈고리 5개와 15개 패드, 천 썰매, 스프링과 빨간 당김 손잡이가 있는 입체 시험대"
      loadingText="정원 주머니 갈고리 시험대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="앞쪽 갈고리 패드를 왼쪽 받침에 끼우고, 파란 천을 그 위로 밀어 붙이세요. 빨간 손잡이를 오른쪽으로 당겨요."
      extraOptions={{ onMeasure: setMeasure }}
      resetLabel="천 다시 붙이기"
      toolbar={(controlsRef) => (
        <>
          <dl className="air-scale-log fastener-live" aria-label="실시간 힘 눈금">
            <div><dt>장착한 패드</dt><dd>{measure.activeHooks ? '갈고리 '+measure.activeHooks+'개' : '장착 전'}</dd></div>
            <div><dt>당기는 힘</dt><dd>{measure.marks}칸 · 용수철 {measure.stretch.toFixed(1)} mm 늘어남</dd></div>
            <div><dt>천의 상태</dt><dd>{!measure.activeHooks || (measure.detached && !measure.peak) ? '붙이기 전' : measure.detached ? `떨어짐 · 분리 순간 ${measure.peak}칸` : '붙어 있음'}</dd></div>
          </dl>
          <details className="air-scale-guide">
            <summary>끌기 대신 누르기</summary>
            <div className="g31-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <button type="button" className="button light small" onClick={() => controlsRef.current?.selectHooks?.(5)}>
                갈고리 5개 장착
              </button>
              <button type="button" className="button light small" onClick={() => controlsRef.current?.selectHooks?.(15)}>
                갈고리 15개 장착
              </button>
            </div>
          </details>
        </>
      )}
      guideItems={[
        '앞쪽 받침대의 교체용 패드를 왼쪽 시험대 테두리 안으로 끌어 놓으세요. 테두리가 초록색일 때 놓으면 장착돼요.',
        '파란 천을 갈고리 위로 밀어 붙이세요. 천 다시 붙이기를 눌러도 돼요.',
        '빨간 손잡이를 오른쪽으로 당겨 보세요. 키보드로는 실험대에 초점을 맞춘 뒤 좌우 방향키를 누르면 반 칸씩 움직여요.',
        '떨어진 천을 왼쪽으로 밀어 다시 붙일 수 있어요. 분리 순간의 힘은 기록에 남고, 떨어진 뒤에는 당기는 힘이 0으로 돌아와요.',
        '이 모형은 같은 천과 같은 방향에서 갈고리 수만 바꿔요. 힘 눈금은 모형값이며, 실제 잠금장치의 힘은 재료와 당기는 방향에 따라 달라져요.',
      ]}
      logItems={[
        { label: '갈고리 5개', val: records[5] ? `분리 힘 ${records[5].limitMarks}칸 ✓` : '시험 전' },
        { label: '갈고리 15개', val: records[15] ? `분리 힘 ${records[15].limitMarks}칸 ✓` : '시험 전' },
      ]}
    />
  );
}
