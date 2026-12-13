import { ResearchStrip } from './ResearchStrip.jsx';
import { animalGoals } from '../physics/animalEvidence.js';
import { InstrumentDial } from './InstrumentDial.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { HAND_MODE_LABELS } from './handCursor3d.js';
import { SceneRetry } from './SceneRetry.jsx';
import { CLASSIFY_SPECIMENS, HABITAT_SPECS, LAND_ANIMALS, WATER_AIR_ANIMALS } from '../physics/animalUnit3d.js';
import './air-scale-lab.css';

function Animal3DShell({
  mountName, quest, closeLabel, resetTitle,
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
        const runtime = await import('./animalUnit3dRuntime.js');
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
        <div className="air-scale-surface research-scene animal-lab">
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
          {overlay}
          <ResearchStrip controls={controlsRef} steps={animalGoals(quest,value)}
            badge={badge} closeLabel={closeLabel} resetLabel={resetLabel} resetTitle={resetTitle}/>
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

// Keep the actual specimen under the crosshair. The image aspect ratio
// and the offset of the animal in each source photograph are different.
function photoPosition(info) {
  const [x,y,aspect]={dragonfly:[.558,.415,1181/1280],snail:[.508,.515,.75],
    frog:[.485,.613,.75]}[info.id];
  const center=(v,scale)=>Math.min(100,Math.max(0,(scale*v-.5)*100/(scale-1))).toFixed(1)+'%';
  const m=info.magnification;
  return center(x+info.offsetX*.34,m)+' '+center(y+info.offsetY*.32,m*aspect);
}

export function AnimalClassify3DLab({ value = {}, change }) {
  const sorted = value.sorted ?? {};
  const [mag, setMag] = useState(value.setting ?? 3);
  const [inspect, setInspect] = useState(null);
  const loupeLensRef = useRef(null);
  const lastInspectIdRef = useRef(null);
  const lastMagRef = useRef(mag);

  const handleInspect = useRef((info) => {
    if (!info) {
      if (lastInspectIdRef.current !== null) {
        lastInspectIdRef.current = null;
        setInspect(null);
      }
      return;
    }
    if (loupeLensRef.current) {
      loupeLensRef.current.style.backgroundSize = `${info.magnification * 100}%`;
      loupeLensRef.current.style.backgroundPosition = photoPosition(info);
    }
    if (info.id !== lastInspectIdRef.current || info.magnification !== lastMagRef.current) {
      lastInspectIdRef.current = info.id;
      lastMagRef.current = info.magnification;
      setInspect(info);
    }
  });

  return (
    <Animal3DShell
      mountName="mountClassify3D" quest="classify" closeLabel="표본 확대" resetTitle="분류를 다시 해요. 돋보기 관찰은 남아요."
      ariaLabel="잠자리, 달팽이, 개구리 표본과 돋보기, 두 분류 상자가 놓인 3차원 관찰대"
      loadingText="동물 관찰실 분류대를 준비하고 있어요…"
      value={value}
      change={change}
      extraOptions={{ onInspect: handleInspect.current }}
      overlay={inspect && (
        <div className="animal-photo-loupe" role="region" aria-label={`${inspect.label} 실제 사진 ${inspect.magnification}배 확대`}>
          <div className="photo-pair">
            <div ref={loupeLensRef} className="animal-photo-loupe-lens"
              style={{
                backgroundImage: `url('${inspect.photoUrl}')`,
                backgroundSize: `${inspect.magnification * 100}%`,
                backgroundPosition: photoPosition(inspect),
              }}>
              <span className="animal-photo-loupe-cross" aria-hidden="true" />
            </div>
            <figure>
              <img alt={inspect.label+' 전체 모습'} src={inspect.photoUrl} />
              <figcaption>전체 모습</figcaption>
            </figure>
          </div>
          <div className="animal-photo-loupe-tag">
            <strong>{inspect.label} 실사진 {inspect.magnification}배</strong>
            <span>날개 {inspect.wings}장 · 다리 {inspect.legs}개</span>
          </div>
        </div>
      )}
      defaultHint="돋보기를 들어 동물 위에 대면 실제 동물 사진이 배율과 위치에 따라 확대되어 보여요!"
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
        '3D 돋보기를 마우스로 들어 잠자리·달팽이·개구리 위에 올려놓으면 날개와 다리 수를 자세히 확인할 수 있어요.',
        '각 동물 모형을 직접 들어 왼쪽(날개가 있어요) 또는 오른쪽(날개가 없어요) 나무 상자에 떨어뜨려 분류해요.',
      ]}
      logItems={Object.values(CLASSIFY_SPECIMENS).map((s) => ({
        label: s.label,
        val: !value.inspected?.[s.id] ? (sorted[s.id] && sorted[s.id] !== s.tray ? '다시 확인 필요' : '돋보기 관찰 전') : sorted[s.id] === s.tray
          ? (s.hasWings ? '날개 있음 ✓' : '날개 없음 ✓')
          : sorted[s.id]
            ? '다시 확인 필요'
            : '관찰함 · 분류 전',
      }))}
    />
  );
}

function EffortDial({ value, controls }) {
  const percent = Math.round((value.effort ?? 1) * 100);
  return <label style={{display:'flex', gap:6, alignItems:'center'}}>
    움직임 세기
    <InstrumentDial label="다음 측정의 움직임 세기" valueText={percent+'%'} value={percent}
      min={80} max={100} step={5} onChange={v => controls.current?.setEffort(v/100)} />
    {percent}%
  </label>;
}

export function LandAnimals3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  return (
    <Animal3DShell
      mountName="mountLand3D" quest="land" closeLabel="동물 확대"
      ariaLabel="숲길과 땅속 단면 수조 속 두더지, 토끼, 지렁이와 관찰 카메라 3차원 관찰대"
      loadingText="숲길과 땅속 단면 관찰대를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="동물을 누르면 움직여요. 기록하려면 카메라를 동물 위로 끌어 놓고 다시 누르세요. 지렁이 모형은 5배예요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" aria-label="관찰할 땅 동물 선택" style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <EffortDial controls={controlsRef} value={value} />
          {Object.values(LAND_ANIMALS).map((a) => (
            <button
              key={a.id}
              type="button"
              className="button light small"
              onClick={() => controlsRef.current?.triggerAnimal?.(a.id)}
            >
              {a.label} 관찰{records[a.id] ? ' ✓' : ''}
            </button>
          ))}
        </div>
      )}
      guideItems={[
        '세기를 바꿔도 촬영 중인 움직임은 그대로예요. 다음 움직임부터 달라져요.',
        '앞쪽의 카메라를 동물 위에서 놓으면 고정대에 걸리고 그 동물을 추적해요. 지렁이의 이동 거리는 확대 전 기준이에요.',
        '카메라로 위치를 비교해 이동 거리를 구해요. 두더지의 파기 힘은 움직임 세기로 계산한 모형 값이에요.',
      ]}
      logItems={Object.values(LAND_ANIMALS).map((a) => ({
        label: a.label,
        val: records[a.id] ? `${Math.round((records[a.id].effort ?? 1)*100)}% · ${records[a.id].distanceCm} cm · ${records[a.id].primaryLabel}` : '관찰 전',
      }))}
    />
  );
}

export function WaterAirAnimals3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  return (
    <Animal3DShell
      mountName="mountWaterAir3D" quest="water-air" closeLabel="동물 확대"
      ariaLabel="유리 수조 속 물고기, 수면 위 오리, 공중 나비와 관찰 카메라 3차원 관찰대"
      loadingText="수면 위·아래 생태 수조를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="동물을 눌러 물갈퀴와 날개를 보세요. 기록하려면 카메라를 동물 위로 끌어 놓고 다시 누르세요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" aria-label="관찰할 동물 선택" style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <EffortDial controls={controlsRef} value={value} />
          {Object.values(WATER_AIR_ANIMALS).map((a) => (
            <button
              key={a.id}
              type="button"
              className="button light small"
              onClick={() => controlsRef.current?.triggerAnimal?.(a.id)}
            >
              {a.label} 관찰{records[a.id] ? ' ✓' : ''}
            </button>
          ))}
        </div>
      )}
      guideItems={[
        '카메라를 놓고 동물을 누르면 고정된 시야 안에서 이동 거리를 재요. 나비의 작은 힘은 따로 확대했어요.',
        '카메라를 옮기거나 다른 동물을 선택하면 촬영이 끊겨요. 끝까지 촬영한 기록만 남아요. 힘은 모형으로 계산한 값이에요.',
        '카메라를 회전해 수면 아래에서 오리의 물갈퀴가 물을 미는 모습과 물고기의 꼬리지느러미를 자세히 볼 수 있어요.',
      ]}
      logItems={Object.values(WATER_AIR_ANIMALS).map((a) => ({
        label: a.label,
        val: records[a.id] ? `${Math.round((records[a.id].effort ?? 1)*100)}% · ${records[a.id].distCm} cm · ${a.id === 'butterfly' ? '상승 '+records[a.id].riseCm+' cm' : '모형 힘 '+records[a.id].pushMarks+'칸'}` : '관찰 전',
      }))}
    />
  );
}

export function AnimalHabitats3DLab({ value = {}, change }) {
  const scouted = value.scouted ?? [];
  return (
    <Animal3DShell
      mountName="mountHabitats3D" quest="habitats" closeLabel="발·귀 확대" resetTitle="세 동물을 꺼내 서식지 배치를 다시 해요."
      ariaLabel="바위산, 극지방, 사막 3차원 서식지 지형과 사막여우, 산양, 북극여우 모형"
      loadingText="3대 서식지 디오라마를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="앞쪽 받침대의 사막여우·산양·북극여우를 직접 들어 바위산·극지방·사막 중 알맞은 서식지에 놓아 보세요."
      guideItems={[
        '동물 모형을 마우스로 집어 올리면 손이 동물을 잡아 올려요. 원하는 지형 위에서 손을 놓으면 실제로 떨어져 안착해요.',
        '산양의 발굽(바위산), 북극여우의 두툼한 털과 작은 귀(극지방), 사막여우의 큰 귀와 굴(사막)을 관찰해 보세요.',
      ]}
      logItems={Object.values(HABITAT_SPECS).map((h) => ({
        label: `${h.label} (${h.animal})`,
        val: scouted.includes(h.id) ? '알맞은 서식지 확인 ✓' : '배치 전',
      }))}
    />
  );
}

export function AnimalInvention3DLab({ value = {}, change }) {
  const records = value.records ?? {};
  const [area, setArea] = useState(value.setting ?? 250);

  return (
    <Animal3DShell
      mountName="mountInvention3D" quest="invention" closeLabel="장갑 확대"
      ariaLabel="생체모방 수영 수조, 레일 썰매, 맨손과 물갈퀴 장갑 모형 3차원 시험대"
      loadingText="생체모방 수영 시험 수조를 준비하고 있어요…"
      value={value}
      change={change}
      defaultHint="맨손과 물갈퀴 장갑을 직접 끌어 수조 위 빨간 썰매에 끼운 뒤, 썰매 손잡이를 왼쪽으로 당겨 물을 젓는 힘을 비교해 보세요."
      toolbar={(controlsRef) => (
        <div className="g31-controls" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          <button type="button" className="button primary small" onClick={() => controlsRef.current?.startStroke?.()}>
            모터 켜기 (1 m/s)
          </button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
            <span>물갈퀴 넓이 · 돌리기</span>
            <InstrumentDial
              label="물갈퀴 넓이 조절" valueText={`${area} cm²`}
              min={150}
              max={350}
              step={25}
              value={area}
              onChange={(next) => {
                setArea(next);
                controlsRef.current?.setGloveArea?.(next);
              }}
            />
            <strong>{area} cm²</strong>
          </label>
        </div>
      )}
      guideItems={[
        '앞쪽 나무 거치대의 맨손이나 오리 물갈퀴 장갑을 끌어 수조 위 빨간 썰매에 가까이 놓으면 바로 끼워져요.',
        '썰매 손잡이를 좌우로 움직여 3.2초 동안 직접 저어 보세요. 같은 속도로 비교하려면 두 번 모두 모터를 켜세요. 1칸은 2.5 N이에요.',
      ]}
      logItems={[
        { label: '맨손 (100 cm²)', val: records.bare ? `${records.bare.manual ? "손" : "모터"} · 최대 ${records.bare.pushMarks}칸 · ${records.bare.distanceCm} cm` : '시험 전' },
        { label: `물갈퀴 장갑 (${records.webbed?.areaCm2 ?? area} cm²)`, val: records.webbed ? `${records.webbed.manual ? "손" : "모터"} · 최대 ${records.webbed.pushMarks}칸 · ${records.webbed.distanceCm} cm` : '시험 전' },
      ]}
    />
  );
}

