import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { particleSpeedRatio, representativeParticleCount } from '../physics/gasParticles.js';
import { SceneRetry } from './SceneRetry.jsx';
import './gas-particles.css';

const reduceMotion = '(prefers-reduced-motion: reduce)';
function ParticleCanvas({ temperatureC, volume, paused, description }) {
  const canvas = useRef(null);
  const scene = useRef(null);
  const conditions = useRef({});
  conditions.current = { temperatureC, volume, paused };
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    let active = true;
    import('./gasParticleScene.js').then(({ openParticleScene }) => {
      if (active) scene.current = openParticleScene(canvas.current, () => conditions.current, () => setFailed(true));
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; scene.current?.dispose(); scene.current = null; };
  }, [failed]);
  useEffect(() => { scene.current?.redraw(); }, [paused, temperatureC, volume]);
  return failed ? <SceneRetry onRetry={() => setFailed(false)} />
    : <canvas ref={canvas} className="gas-particle-canvas" role="img" aria-label={`밀폐된 입체 용기 안의 대표 입자 ${representativeParticleCount}개, 부피 ${volume} mL`} aria-describedby={description} />;
}

const prompts = {
  pressure: '공기를 빠르게 압축하면 공기 온도와 입자의 평균 빠르기가 잠시 올라가요. 주변과 열을 주고받으며 다시 실온에 가까워져요.',
  temperature: '온도가 올라가면 입자는 평균적으로 더 빠르게 움직여요. 실린더 부피도 함께 비교해요.',
  free: '온도는 입자의 평균 빠르기에, 부피는 입자가 퍼질 공간에 영향을 줘요. 한 조건씩 바꿔 비교해요.',
};

export function GasParticleViewer({ temperatureC, volume, mode = 'free' }) {
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(() => window.matchMedia(reduceMotion).matches);
  const panel = useId();
  const description = useId();
  const speedPercent = (particleSpeedRatio(temperatureC) * 100).toFixed(1);

  useEffect(() => {
    const preference = window.matchMedia(reduceMotion);
    function update(event) { if (event.matches) setPaused(true); }
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  return <div className="gas-particle-viewer">
    <button type="button" className="button light small" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((visible) => !visible)}>
      <Icon name="search" size={17} /> {open ? '입자 숨기기' : '입자 보기'}
    </button>
    <div id={panel} hidden={!open} className="gas-particle-panel" role="group" aria-label="실린더 속 입자 모형">
      {open && <>
        <div className="gas-particle-heading">
          <strong>입자 모형</strong>
          <button type="button" className="button light small" onClick={() => setPaused((previous) => !previous)}>
            {paused ? '움직임 재개' : '움직임 일시정지'}
          </button>
        </div>
        <p id={description}>실린더에서 지금 측정한 온도와 부피를 입자 모형으로 나타냈어요. 입자는 크게, 움직임은 느리게 그렸어요.</p>
        <ParticleCanvas temperatureC={temperatureC} volume={volume} paused={paused} description={description} />
        <dl className="gas-particle-readings">
          <div><dt>같은 양의 공기</dt><dd>대표 입자 {representativeParticleCount}개 그대로</dd></div>
          <div><dt>모형 부피</dt><dd>{volume} mL</dd></div>
          <div><dt>입자 평균 빠르기</dt><dd>{speedPercent}% <small>(20 °C 기준)</small></dd></div>
        </dl>
        <p>{prompts[mode] ?? prompts.free}</p>
      </>}
    </div>
  </div>;
}
