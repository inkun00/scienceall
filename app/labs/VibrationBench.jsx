import React, { useEffect, useRef, useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
import { limit, useApparatusGrip } from './grade3Apparatus.js';
import './vibration-bench.css';

const instruments = {
  drum: { label: '북', part: '막', feedback: '북을 치자 막이 떨리며 종잇조각이 튀었어요.', tone: 94, duration: .32 },
  string: { label: '기타', part: '줄', feedback: '기타 줄을 놓자 줄이 제자리 양쪽으로 흔들리며 소리가 났어요.', tone: 246.94, duration: .48 },
  bell: { label: '종', part: '몸통', feedback: '종을 치자 종의 몸통이 떨리고 소리가 났어요.', tone: 568, duration: .79 },
};

export function VibrationBench({ value = {}, change }) {
  const stage = useRef(null);
  const audio = useRef(null);
  const latest = useRef(value);
  latest.current = value;
  const [revision, setRevision] = useState(0);
  const [deflection, setDeflection] = useState(0);
  const selected = value.instrument ?? 'drum';
  const sample = instruments[selected];
  const observations = value.instrumentObservations ?? [];

  useEffect(() => () => { audio.current?.close().catch(() => {}); }, []);
  function strike() {
    const current = latest.current;
    const instrumentObservations = [...new Set([...(current.instrumentObservations ?? []), selected])];
    change({ ...current, instrumentObservations, struckInstrument: selected, strikes: (current.strikes ?? 0) + 1,
      ready: Object.keys(instruments).every((id) => instrumentObservations.includes(id)) });
    try {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if (!Audio) return;
      audio.current ??= new Audio();
      const ctx = audio.current;
      ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const tone = ctx.createOscillator();
      const amp = ctx.createGain();
      tone.type = selected === 'bell' ? 'sine' : 'triangle';
      tone.frequency.setValueAtTime(sample.tone, now);
      if (selected === 'drum') tone.frequency.exponentialRampToValueAtTime(52, now + .15);
      amp.gain.setValueAtTime(.12, now);
      amp.gain.exponentialRampToValueAtTime(.001, now + sample.duration);
      tone.connect(amp).connect(ctx.destination);
      tone.start(now);
      tone.stop(now + sample.duration + .025);
      tone.onended = () => { tone.disconnect(); amp.disconnect(); };
    } catch { /* Vibrations remain visible without sound. */ }
  }
  const grip = useApparatusGrip(stage, () => 0, (_part, _from, _dx, dy) => {
    const bend = limit(dy, -18, 18);
    setDeflection(bend);
    return bend;
  }, (_part, bend) => {
    setDeflection(0);
    if (Math.abs(bend) >= 4) strike();
  }, () => setDeflection(0));
  const isString = selected === 'string';
  const active = value.struckInstrument === selected;
  return <div className="grade3-observation">
    <div className="segments-row" aria-label="살펴볼 악기">
      {Object.entries(instruments).map(([id, instrument]) => <button type="button" key={id}
        aria-pressed={id === selected} onClick={() => change({ ...value, instrument: id, struckInstrument: null })}>{instrument.label}</button>)}
    </div>
    <div ref={stage} className="vibration-bench" data-instrument={selected}>
      <div key={value.strikes ?? 0} className="vibration-instrument" data-ringing={active && !deflection}>
        {selected === 'drum' && <div className="vibration-drum" aria-hidden="true"><span /><i /><i /><i /></div>}
        {selected === 'bell' && <div className="vibration-bell" aria-hidden="true"><span /></div>}
        {isString && <div className="vibration-guitar" aria-hidden="true" />}
      </div>
      {isString ? <button type="button" className="vibration-string apparatus-grip" aria-label="기타 줄, 위나 아래로 당겼다가 놓기"
        style={{ '--deflection': `${deflection}cqh` }} {...grip('string')}>
        <span key={value.strikes ?? 0} data-ringing={active && !deflection} />
      </button> : <PhysicsBench label={`${sample.label}과 채`} hint={`채를 잡아 ${sample.label}의 ${sample.part}을 두드려요.`}
        resetKey={`${selected}:${revision}`}
        zones={[{ id: 'strike', label: sample.part, x: 222, y: 70, w: 140, h: 65 }]}
        items={[{ id: 'mallet', label: '채', x: 78, y: 145, w: 88, h: 34, content: <span className="vibration-mallet" /> }]}
        onDrop={(_, zone) => {
          setRevision((number) => number + 1);
          if (zone === 'strike') strike();
        }} />}
    </div>
    <p className="observation-result" role="status">{active ? sample.feedback : isString
      ? '기타 줄을 잡아 위나 아래로 당겼다가 놓으세요.' : `채를 집어 ${sample.label}의 ${sample.part}에 닿게 해 보세요.`}</p>
    <ul className="observation-checks" aria-label="악기별 관찰 기록">
      {Object.entries(instruments).map(([id, instrument]) => <li key={id} className={observations.includes(id) ? 'observed' : undefined}>
        <span aria-hidden="true">{observations.includes(id) ? '✓' : '○'}</span>{instrument.label}{observations.includes(id) ? ` · ${instrument.part}` : ''}
      </li>)}
    </ul>
  </div>;
}
