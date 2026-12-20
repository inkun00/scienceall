import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { firstScene, storyFor } from './content/caseStories.js';
import './caseStory.css';

const labels = { opening: '오프닝', ending: '엔딩' };
const seen = new Set();
const marker = (mode, id, kind) => `scienceall.story.${mode}.${id}.${kind}`;

function unseen(mode, id, kind) {
  if (!kind) return null;
  const key = marker(mode, id, kind);
  if (seen.has(key)) return null;
  try { return localStorage.getItem(key) ? null : kind; }
  catch { return kind; }
}

function Picture({ region, kind }) {
  const [failed, setFailed] = useState(false);
  const { alt } = storyFor(region, kind);
  return <div className={'story-picture ' + kind}>
    {failed ? <span>{alt}</span> : <img src={`/art/story/${region.id}.webp`} alt={alt} onError={() => setFailed(true)} />}
  </div>;
}

function Reader({ region, kind, dismiss }) {
  const dialog = useRef(null);
  const [page, setPage] = useState(0);
  const { lines } = storyFor(region, kind);
  const last = page === lines.length - 1;
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return <dialog className="story-reader" ref={dialog} aria-labelledby="story-title" onCancel={dismiss}>
    <header>
      <div><small>{region.semester} · {region.name} · {labels[kind]}</small>
        <h2 id="story-title">{region.title}</h2></div>
      <button type="button" onClick={dismiss}>건너뛰기 <X size={17}/></button>
    </header>
    <Picture region={region} kind={kind}/>
    <div className="story-script">
      <div className="story-speaker">{region.client} <small>{region.role}</small></div>
      <p aria-live="polite" aria-atomic="true">{lines[page]}</p>
      <footer>
        <button type="button" className="story-prev" disabled={!page} onClick={() => setPage(page - 1)} aria-label="이전 대사"><ChevronLeft/></button>
        <span>{page + 1} / {lines.length}</span>
        <button type="button" className="button primary" onClick={last ? dismiss : () => setPage(page + 1)}>
          {last ? kind === 'ending' ? '조사 보고 보기' : '의뢰서 보기' : '다음'} <ChevronRight size={19}/>
        </button>
      </footer>
    </div>
  </dialog>;
}

// Remount on a change of case, profile or unlock state. Viewing a scene
// never touches the student's progress, last quest or reward ledger.
export function CaseStory({ region, mode, found, total }) {
  const complete = found === total;
  const [kind, setKind] = useState(() => unseen(mode, region.id, firstScene({ found, total })));
  function dismiss() {
    const key = marker(mode, region.id, kind);
    seen.add(key);
    try { localStorage.setItem(key, '1'); } catch { /* Remember for this session. */ }
    setKind(null);
  }
  return <div className="story-cover">
    <Picture region={region} kind={complete ? 'ending' : 'opening'}/>
    <div className="story-letter">
      <small>{region.semester} · {region.name}</small>
      <h1>{region.title}</h1>
      <strong>{region.role} {region.client}의 의뢰</strong>
      <p>“{region.request}”</p>
      {complete && <div className="case-report"><b>조사 보고 · 단서 수집 완료</b><p>“{region.report}”</p></div>}
      <div className="story-replay">
        {['opening', 'ending'].map(scene => scene === 'ending' && !complete ? null :
          <button key={scene} type="button" onClick={() => setKind(scene)}><Play size={15} fill="currentColor"/>{labels[scene]} 보기</button>)}
      </div>
    </div>
    {kind && <Reader region={region} kind={kind} dismiss={dismiss}/>}
  </div>;
}
