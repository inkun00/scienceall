import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { unitArtFor } from '../catalog.js';
import './story-stage.css';

export const storyLocations = {
  'g3-1-force': { place: '산마루 기지 화물창고', tone: 'amber' },
  'g3-1-animals': { place: '동물 관찰실 · 야외 센서 구역', tone: 'moss' },
  'g3-1-plants': { place: '물길 정원 · 식물 관찰대', tone: 'leaf' },
  'g3-1-life-cycles': { place: '사계절 관찰소 · 생장실', tone: 'meadow' },
  'g3-2-matter': { place: '물건 수리점 · 재료 시험대', tone: 'slate' },
  'g3-2-earth-sea': { place: '푸른 섬 관측소 · 해안 기록실', tone: 'ocean' },
  'g3-2-sound': { place: '마을 방송국 · 음향 실험실', tone: 'indigo' },
  'g3-2-health': { place: '마을 축제 보건 안내소', tone: 'teal' },
  'g4-1-magnets': { place: '마을 공방 · 문틀 조립대', tone: 'copper' },
  'g4-1-water-states': { place: '연구 온실 · 물 순환 실험실', tone: 'aqua' },
  'g4-1-land-change': { place: '강가 탐사 기지 · 지질 관측실', tone: 'earth' },
  'g4-1-small-living-things': { place: '과학관 작은 생물 전시실', tone: 'emerald' },
  'g4-2-night-sky': { place: '천문대 관측 돔', tone: 'night' },
  'g4-2-ecosystems': { place: '연못 산책길 · 생태 관측대', tone: 'pond' },
  'g4-2-gases': { place: '기상 관측소 · 운반 장치실', tone: 'sky' },
  'g4-2-climate-change': { place: '해안 마을 기상 관측소', tone: 'coastal' },
};

export function useSimulationClock({ running, speed = 1, onTick }) {
  const tickRef = useRef();
  const last = useRef(null);
  const [error, setError] = useState(null);
  tickRef.current = { onTick, speed };

  // Settle time under the old conditions before a tool or the rate changes.
  const flushElapsed = useCallback((now = performance.now()) => {
    if (last.current === null || now <= last.current) return;
    const dtReal = (now - last.current) / 1000;
    last.current = now;
    try {
      tickRef.current.onTick(dtReal * tickRef.current.speed, dtReal);
    } catch (cause) {
      last.current = null;
      setError(cause);
    }
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    let frame = 0;
    function step(now) {
      flushElapsed(now);
      if (last.current !== null) frame = requestAnimationFrame(step);
    }
    function visibility() {
      cancelAnimationFrame(frame);
      if (document.hidden) {
        flushElapsed();
        last.current = null;
      } else {
        last.current = performance.now();
        frame = requestAnimationFrame(step);
      }
    }
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame);
      last.current = null;
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [running, flushElapsed]);
  if (error) throw error;
  return flushElapsed;
}

export function formatSimTime(seconds) {
  const s = Math.max(0, seconds);
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)}초`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rem = Math.floor(s % 60);
    return rem ? `${m}분 ${rem}초` : `${m}분`;
  }
  if (s < 86400) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return m ? `${h}시간 ${m}분` : `${h}시간`;
  }
  if (s < 86400 * 365) {
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    return h ? `${d}일 ${h}시간` : `${d}일`;
  }
  const y = s / (86400 * 365);
  return `${y >= 10 ? Math.round(y) : y.toFixed(1)}년`;
}

export function StoryLabShell({
  unitId,
  location,
  elapsedText,
  speed,
  onSpeedChange,
  speedOptions,
  readings = [],
  actions,
  status,
  toolNote,
  checklist = [],
  children,
}) {
  const info = storyLocations[unitId];
  const placeTitle = [info?.place, location].filter(Boolean).join(' · ') || '과학 탐사 실험실';
  const art = unitArtFor(unitId);

  return (
    <div className={`story-lab story-tone-${info?.tone ?? 'slate'}`}>
      <div className="story-location-bar" style={art ? { '--story-backdrop': `url('${art}')` } : undefined}>
        <div className="story-location-meta">
          <span className="story-place-pill">
            <Icon name="compass" size={14} /> {placeTitle}
          </span>
          {elapsedText && (
            <span className="story-clock-pill" aria-label="실험 경과 시간">
              경과 {elapsedText}
            </span>
          )}
        </div>
        {speedOptions?.length > 0 && onSpeedChange && (
          <div className="story-speed-group" role="group" aria-label="시간 진행 속도">
            {speedOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={speed === opt.value}
                onClick={() => onSpeedChange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="story-stage-body">{children}</div>

      {readings.length > 0 && (
        <dl className="story-readings">
          {readings.map((item) => (
            <div key={item.label} className={item.accent ? 'is-accent' : undefined}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {actions && <div className="story-actions">{actions}</div>}

      {toolNote && (
        <p className="story-tool-note">
          <Icon name="spark" size={15} /> {toolNote}
        </p>
      )}

      {checklist.length > 0 && (
        <ul className="story-checklist" aria-label="관찰 확인 목록">
          {checklist.map((item) => (
            <li key={item.id ?? item.label} className={item.done ? 'is-done' : undefined}>
              <span aria-hidden="true">{item.done ? '✓' : '○'}</span>
              <span>{item.label}</span>
              {item.detail && <strong>{item.detail}</strong>}
            </li>
          ))}
        </ul>
      )}

      {status && (
        <p className="story-status" role="status">
          {status}
        </p>
      )}
    </div>
  );
}

