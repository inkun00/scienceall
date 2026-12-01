import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { pitchRange, readSound, stablePitch } from '../physics/sound-sensor.js';
import './sound-sensor.css';

const emptyReading = { value: null, quality: 'quiet', history: [] };
const pollMs = 125;
const historySize = 40;

function endTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function release(session) {
  if (!session) return;
  if (session.interval != null) window.clearInterval(session.interval);
  for (const track of session.stream?.getTracks() ?? []) track.removeEventListener('ended', session.ended);
  endTracks(session.stream);
  session.input?.disconnect();
  session.analyser?.disconnect();
  session.samples?.fill(0);
  if (session.context?.state !== 'closed') session.context?.close().catch(() => {});
}

async function failureStatus(error) {
  if (['NotAllowedError', 'SecurityError'].includes(error?.name)) return 'denied';
  try {
    const permission = await navigator.permissions?.query({ name: 'microphone' });
    if (permission?.state === 'denied') return 'denied';
  } catch { /* The permission query is optional on older browsers. */ }
  return 'unavailable';
}

export function useSoundSensor(mode, silenceVirtual) {
  const session = useRef(null);
  const [status, setStatus] = useState('off');
  const [reading, setReading] = useState(emptyReading);

  const stop = useCallback((next = 'off') => {
    const current = session.current;
    session.current = null;
    release(current);
    setStatus(next);
    setReading(emptyReading);
  }, []);

  useEffect(() => {
    const stopForPage = () => { if (session.current) stop('paused'); };
    const visibility = () => { if (document.hidden) stopForPage(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', stopForPage);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', stopForPage);
      const current = session.current;
      session.current = null;
      release(current);
    };
  }, [stop]);

  async function start() {
    if (session.current || document.hidden) return;
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !Audio) {
      setStatus('unavailable');
      return;
    }
    const current = {};
    session.current = current;
    silenceVirtual();
    setStatus('asking');
    setReading(emptyReading);

    try {
      current.context = new Audio();
      // Start on the tap so mobile browsers have the required user activation.
      const resumed = current.context.resume().then(() => true, () => false);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { channelCount: { ideal: 1 }, autoGainControl: false, noiseSuppression: false, echoCancellation: false },
      });
      if (session.current !== current || document.hidden) {
        endTracks(stream);
        if (session.current === current) stop('paused');
        return;
      }
      current.stream = stream;
      current.ended = () => { if (session.current === current) stop('unavailable'); };
      for (const track of stream.getTracks()) track.addEventListener('ended', current.ended, { once: true });
      if (!await resumed) {
        if (session.current === current) stop('unavailable');
        return;
      }
      if (session.current !== current) return;

      const analyser = current.context.createAnalyser();
      analyser.fftSize = 4096;
      const input = current.context.createMediaStreamSource(stream);
      input.connect(analyser);
      current.analyser = analyser;
      current.input = input;
      current.samples = new Float32Array(analyser.fftSize);
      let recent = [];
      let history = [];
      const begin = performance.now() + 250;
      setStatus('listening');
      current.interval = window.setInterval(() => {
        if (document.hidden) { stop('paused'); return; }
        if (performance.now() < begin) return;
        try {
          analyser.getFloatTimeDomainData(current.samples);
          const sample = readSound(current.samples, current.context.sampleRate, mode);
          recent = [...recent.slice(-2), sample.value];
          const pitch = mode === 'pitch';
          const value = pitch ? stablePitch(recent) : sample.value;
          const quality = pitch && sample.quality === 'readable' && value == null ? 'settling' : sample.quality;
          history = [...history.slice(1 - historySize), value];
          setReading({ value, quality, history });
        } catch {
          stop('unavailable');
        }
      }, pollMs);
    } catch (error) {
      if (session.current !== current) return;
      release(current);
      const reason = await failureStatus(error);
      if (session.current === current) {
        session.current = null;
        setStatus(reason);
        setReading(emptyReading);
      }
    }
  }

  return { status, reading, start, stop, hasInput: () => Boolean(session.current) };
}

function Trace({ mode, history }) {
  const plot = useRef(null);
  useLayoutEffect(() => {
    const canvas = plot.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.lineWidth = 1;
    context.strokeStyle = '#d3ddea';
    for (const y of [11, 34, 57, 80]) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    const span = Math.log(pitchRange[1] / pitchRange[0]);
    const scale = mode === 'pitch' ? (value) => Math.log(value / pitchRange[0]) / span : (value) => value / 100;
    const step = (width - 9) / (historySize - 1);
    let drawing = false;
    let endpoint;
    context.lineWidth = 2.3;
    context.lineJoin = 'round';
    context.strokeStyle = '#21675d';
    context.beginPath();
    for (const [index, value] of history.entries()) {
      if (value == null) { drawing = false; endpoint = null; continue; }
      const x = width - 5 - (history.length - 1 - index) * step;
      const y = 80 - scale(value) * 69;
      if (drawing) context.lineTo(x, y);
      else context.moveTo(x, y);
      endpoint = { x, y };
      drawing = true;
    }
    context.stroke();
    if (endpoint) {
      context.fillStyle = '#21675d';
      context.beginPath();
      context.arc(endpoint.x, endpoint.y, 3.2, 0, Math.PI * 2);
      context.fill();
    }
  }, [history, mode]);

  return <div className="sound-sensor-plot" aria-hidden="true">
    <div className="sound-sensor-axis"><span>{mode === 'pitch' ? '높은 음' : '큰 소리'}</span><span>{mode === 'pitch' ? '낮은 음' : '작은 소리'}</span></div>
    <canvas ref={plot} width="360" height="89" />
    <span className="sound-sensor-timeline">최근 5초</span>
  </div>;
}

const statusMessages = {
  asking: '브라우저에서 마이크 사용을 허용하면 측정을 시작해요.',
  denied: '마이크 사용이 허용되지 않았어요. 위의 가상 자 실험을 계속할 수 있어요.',
  unavailable: '이 환경에서는 마이크 측정을 사용할 수 없어요. 위의 가상 자 실험을 계속할 수 있어요.',
  paused: '화면을 떠나 마이크를 껐어요. 다시 측정하려면 마이크를 켜요.',
};

export function SoundSensor({ mode, sensor }) {
  const { status, reading, stop, start } = sensor;
  const working = status === 'asking' || status === 'listening';
  const pitch = mode === 'pitch';
  const instructions = pitch ? '한 가지 음을 잠시 일정하게 들려줘요.' : '같은 거리에서 작은 소리와 큰 소리를 내 보세요.';
  const currentStatus = reading.quality === 'quiet' ? '지금은 조용해요.'
    : reading.quality === 'unclear' ? '음이 여러 개 섞였거나 고르지 않아요.'
      : reading.quality === 'settling' ? '음의 높낮이가 일정해지는지 확인하고 있어요.' : instructions;

  return <section className="sound-sensor" aria-label="실제 소리 측정" data-status={status}>
    <header className="sound-sensor-head">
      <span className="sound-sensor-icon">{working ? <Mic size={20} aria-hidden="true" /> : <MicOff size={20} aria-hidden="true" />}</span>
      <div><h4>실제 소리 재기</h4><p>{pitch ? '소리의 높낮이' : '소리의 상대 크기'}</p></div>
      <button type="button" className={`button small ${working ? 'light' : 'primary'}`} onClick={working ? () => stop() : start}>
        {status === 'asking' ? '마이크 요청 취소' : working ? '마이크 끄기' : '마이크 켜기'}
      </button>
    </header>
    <p className="sound-sensor-local">소리는 이 기기에서만 분석하고 측정을 끝내면 값을 지워요.</p>
    {statusMessages[status] && <p className="sound-sensor-status" role="status">{statusMessages[status]}</p>}
    {status === 'listening' && <>
      <div className="sound-sensor-reading">
        <div>
          <span>{pitch ? '현재 음의 높이' : '현재 상대 눈금'}</span>
          <output aria-live="off">{reading.value ?? '–'}{pitch && reading.value != null && <small> Hz</small>}</output>
        </div>
        <p>{currentStatus}</p>
      </div>
      <Trace mode={mode} history={reading.history} />
      <p className="sound-sensor-tip">{pitch ? '비슷한 음을 연이어 내 보고 그래프에서 높은 쪽을 찾아요.' : '상대 눈금은 같은 기기, 같은 거리에서 두 소리를 비교할 때 써요.'}</p>
    </>}
  </section>;
}
