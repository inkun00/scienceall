import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';

const workerUrl = new URL(import.meta.env.BASE_URL + 'offline-worker.js', window.location.origin);
const supported = import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;

function workerStatus(worker, message) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => finish(false), message === 'prepare' ? 180_000 : 5_000);
    function finish(result) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(result);
    }
    channel.port1.onmessage = (event) => finish(event.data === true);
    try { worker.postMessage(message, [channel.port2]); } catch { finish(false); }
  });
}

function waitForInstall(worker) {
  return new Promise((resolve, reject) => {
    function changed() {
      if (worker.state === 'redundant') {
        worker.removeEventListener('statechange', changed);
        reject(new Error('Installation failed'));
      } else if (worker.state === 'activated') {
        worker.removeEventListener('statechange', changed);
        resolve();
      }
    }
    worker.addEventListener('statechange', changed);
    changed();
  });
}

export function OfflineLab() {
  const [phase, setPhase] = useState('idle');
  const pending = useRef(false);
  useEffect(() => {
    if (!supported) return;
    let open = true;
    navigator.serviceWorker.getRegistration(workerUrl).then(async (registration) => {
      const worker = registration?.active;
      if (worker?.scriptURL === workerUrl.href && await workerStatus(worker, 'status') && open && !pending.current) setPhase('ready');
    }).catch(() => {});
    return () => { open = false; };
  }, []);

  async function prepare() {
    if (pending.current) return;
    pending.current = true;
    setPhase('saving');
    try {
      const registration = await navigator.serviceWorker.register(workerUrl, { updateViaCache: 'none' });
      const worker = registration.active ?? registration.installing ?? registration.waiting;
      if (!worker || worker.scriptURL !== workerUrl.href) throw new Error('Worker unavailable');
      await waitForInstall(worker);
      if (!await workerStatus(worker, 'prepare')) throw new Error('Incomplete offline copy');
      setPhase('ready');
    } catch { setPhase('failed'); }
    finally { pending.current = false; }
  }

  return <details className="tool-drawer offline-lab"><summary><Icon name="download" size={17} /> 오프라인 실험 준비</summary>
    <p>인터넷이 연결된 동안 실험 도구와 그림을 이 기기에 저장하면, 다음에는 같은 주소에서 실험하고 PDF도 저장할 수 있어요. GPT 분석에는 인터넷 연결이 필요해요.</p>
    {supported ? <>
      {phase !== 'ready' && <button type="button" className="button light small" onClick={prepare} disabled={phase === 'saving'}>
        {phase === 'saving' ? '실험 자료 저장 중…' : phase === 'failed' ? '다시 저장하기' : '이 기기에 실험 자료 저장'}</button>}
      <p role="status">{phase === 'ready' ? '준비됐어요. 인터넷이 끊겨도 이 브라우저에서 실험을 열 수 있어요.'
        : phase === 'failed' ? '실험 자료를 다 받지 못했어요. 연결과 기기 저장 공간을 확인한 뒤 다시 저장해요.' : ''}</p>
    </> : <p>{import.meta.env.DEV ? '오프라인 자료는 빌드한 앱에서 저장할 수 있어요.' : 'HTTPS 주소나 이 컴퓨터의 localhost에서 열어 주세요. 오프라인 저장을 지원하는 브라우저가 필요해요.'}</p>}
  </details>;
}
