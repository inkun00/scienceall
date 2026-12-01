import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { createGasParticles, modelChamberHeight, modelChamberWidth, moveGasParticles, particleInset, particleSpeedRatio, representativeParticleCount } from '../physics/gasParticles.js';
import './gas-particles.css';

const width = 320;
const height = 182;
const bottom = 158;
const reduceMotion = '(prefers-reduced-motion: reduce)';

function drawParticles(context, particles, volume) {
  const chamberHeight = modelChamberHeight(volume);
  const left = (width - modelChamberWidth) / 2;
  const top = bottom - chamberHeight;
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#ebf6fa';
  context.fillRect(left, top, modelChamberWidth, chamberHeight);
  context.strokeStyle = '#476980';
  context.lineWidth = 3;
  context.strokeRect(left, top, modelChamberWidth, chamberHeight);
  context.fillStyle = '#68889c';
  context.fillRect(left - 5, top - 5, modelChamberWidth + 10, 8);
  context.fillStyle = '#236985';
  context.beginPath();
  for (const particle of particles) {
    const x = left + particleInset + particle.x * (modelChamberWidth - 2 * particleInset);
    const y = top + particleInset + particle.y * (chamberHeight - 2 * particleInset);
    context.moveTo(x + 3.2, y);
    context.arc(x, y, 3.2, 0, Math.PI * 2);
  }
  context.fill();
}

function ParticleCanvas({ temperatureC, volume, paused, description }) {
  const canvas = useRef(null);
  const model = useRef(null);
  const conditions = useRef({ temperatureC, volume });
  conditions.current = { temperatureC, volume };

  useEffect(() => {
    const surface = canvas.current;
    const context = surface.getContext('2d');
    if (!context) return undefined;
    if (!model.current) model.current = createGasParticles();
    const ratio = Math.max(1, Math.min(window.devicePixelRatio, 2));
    surface.width = width * ratio;
    surface.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    let request = 0;
    let last;

    function frame(now) {
      const seconds = Math.min(0.04, (now - (last ?? now)) / 1000);
      last = now;
      moveGasParticles(model.current, { ...conditions.current, seconds });
      drawParticles(context, model.current, conditions.current.volume);
      request = window.requestAnimationFrame(frame);
    }

    drawParticles(context, model.current, conditions.current.volume);
    if (!paused) request = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(request);
  }, [paused]);

  useEffect(() => {
    if (!paused || !model.current) return;
    const context = canvas.current?.getContext('2d');
    if (context) drawParticles(context, model.current, volume);
  }, [paused, volume]);

  return <canvas ref={canvas} className="gas-particle-canvas" width={width} height={height} role="img"
    aria-label={`밀폐된 실린더 속 대표 입자 ${representativeParticleCount}개, 모형 부피 ${volume}mL`} aria-describedby={description} />;
}

const prompts = {
  pressure: '온도가 같아 입자의 평균 빠르기는 같아요. 공간이 좁아지면 서로 더 가까이 있어요.',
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
        <p id={description}>실험에서는 실린더의 눈금을 읽어요. 이 그림은 실린더가 안정된 뒤를 입자로 나타낸 모형이에요. 점은 크게, 움직임은 느리게 그렸어요. 입자는 벽에 닿으면 튕겨요.</p>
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
