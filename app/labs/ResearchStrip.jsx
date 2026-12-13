import React from 'react';
import { Check, Crosshair, RotateCcw, ScanSearch } from 'lucide-react';
import './research-strip.css';

export function ResearchStrip({ steps, controls, closeLabel, resetLabel, resetTitle = '관찰 기록을 남기고 기구만 되돌려요', badge }) {
  const count = steps.filter(([,done]) => done).length;
  return <>
    <div className="research-progress" aria-label="퀘스트 관찰 목표">
      <strong aria-label={`관찰 ${steps.length}개 중 ${count}개`}>{count}/{steps.length}</strong>
      {steps.map(([name,done]) => <span key={name} data-observed={Boolean(done)}>
        {done ? <Check size={14} aria-label="기록됨" /> : <i aria-hidden="true"/>}{name}
      </span>)}
    </div>
    <div className="research-readout">
      <b data-instrument="" aria-live="off" />
      {badge && <span aria-hidden="true">{badge}</span>}
    </div>
    <div className="research-view" role="group" aria-label="기구 살펴보기">
      <button type="button" onClick={()=>controls.current?.closeView?.()}><ScanSearch/>{closeLabel}</button>
      <button type="button" onClick={()=>controls.current?.resetCamera?.()}><Crosshair/>시점 초기화</button>
      {resetLabel && <button type="button" title={resetTitle}
        onClick={()=>controls.current?.resetApparatus?.()}><RotateCcw/>{resetLabel}</button>}
    </div>
  </>;
}
