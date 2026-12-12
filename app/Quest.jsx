import { fieldReady, recordedPoint } from './labs/fieldSites.js';
import React, { useEffect, useRef, useState } from 'react';
import { Activity } from './Activities.jsx';
import { GasLab } from './GasLab.jsx';
import { Icon } from './icons.jsx';
import { prerequisiteFor, tools } from './catalog.js';
import { labFor } from './labs/index.js';
import { newRecordId } from './storage.js';
import { CaseBrief, QuestReward } from './Expedition.jsx';

const emptyDraft = { choice: null, reason: '' };
const stages = { question: '발견 설명하기', transfer: '다른 상황에서 확인하기', practice: '추가 퀘스트', recheck: '배운 내용을 다시 써 보기' };

function demoEvaluation(evidence, quest) {
  const [first, transfer, recheck] = evidence;
  const correct = (answer) => answer.choice === (answer.item === 'recheck' ? quest.recheck ?? quest.transfer : quest[answer.item]).correct;
  if (recheck ? correct(recheck) : transfer && correct(first) && correct(transfer)) {
    return { status: 'confirmed', feedback: '예제에서 맞는 선택을 골랐어요.' };
  }
  if (!transfer) return { status: 'needs-transfer', feedback: '다른 예제에서도 선택해 봐요.' };
  return { status: 'needs-practice', feedback: '추가 활동을 한 뒤 한 번 더 골라 봐요.' };
}

function redact(value) {
  return value.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, '[가림]')
    .replace(/(?:\+82[ -]?|0)1[016789][ -]?\d{3,4}[ -]?\d{4}/gu, '[가림]')
    .replace(/\d{6}[ -]?\d{7}/gu, '[가림]')
    .replace(/[^\s.,!?]{1,30}(?:초등학교|초등교)/gu, '[가림]')
    .replace(/(이름|전화번호|학교)\s*[:：]\s*[^\s.,!?]+/gu, '$1 [가림]');
}

export function ToolPicker({ earned, selected = [], onChange, compact = false }) {
  if (!earned.length) return compact ? null : <p className="quiet-text">퀘스트에서 얻은 도구를 여기에 꺼낼 수 있어요.</p>;
  return <div className="tool-picker" aria-label="가지고 온 도구">
    {earned.map((id) => <button type="button" key={id} aria-pressed={selected.includes(id)} title={tools[id].detail}
      onClick={() => onChange(selected.includes(id) ? selected.filter((name) => name !== id) : [...selected, id])}><Icon name={tools[id].icon} size={16} /> {tools[id].name}</button>)}
  </div>;
}

function Choices({ item, choice, choose }) {
  return <div className="answer-options" role="radiogroup" aria-label="답 고르기">
    {item.options.map((option, index) => <label className={choice === index ? 'answer selected' : 'answer'} key={index}>
      <input type="radio" name="quiz-choice" required checked={choice === index} onChange={() => choose(index)} />
      <span>{option}</span>
    </label>)}
  </div>;
}

export function Quest({ unit, quest, record = {}, records, changeRecord, activityState, changeActivity, practiceState, changePractice,
  priorState, changePrior, visualLab, demo, apiReady, startDemo, earned, onNote, goNext, openLab }) {
  const [busy, setBusy] = useState(false);
  const [serviceMessage, setServiceMessage] = useState('');
  const [noted, setNoted] = useState(false);
  const working = useRef(false);
  const stage = record.stage ?? 'question';
  const panel = useRef(null);
  const lastStage = useRef(stage);
  useEffect(() => {
    window.scrollTo(0,0);
    if (panel.current) panel.current.scrollTop=0;
    if (lastStage.current !== stage) {
      panel.current?.querySelector('.response-heading h2, .success-panel')?.focus({preventScroll:true});
      lastStage.current=stage;
    }
  },[stage]);
  const completedOnEntry = useRef(stage === 'confirmed');
  const pending = record.pending;
  const item = stage === 'recheck' ? quest.recheck ?? quest.transfer : stage === 'practice' ? quest.remedy : quest[stage];
  const draft = record.draft ?? emptyDraft;
  const toolIds = Array.isArray(activityState?.tools) ? activityState.tools.filter((id) => earned.includes(id)) : [];
  const requiredPractice = stage === 'practice' && quest.activity?.kind === 'gas';
  const observation = recordedPoint(visualLab?.site,activityState);
  const activityReady = stage === 'question' ? !quest.activity || fieldReady(visualLab?.site,activityState) && (visualLab?.isReady?.(activityState) ?? activityState?.ready)
    : requiredPractice ? practiceState?.ready : true;
  const prior = prerequisiteFor(unit, quest);
  const suggestPrior = prior && (stage === 'practice' || stage === 'question' && !activityState?.ready && activityState?.checks >= 2);
  const work = quest.activity && <Activity activity={quest.activity} unitId={unit.id} lab={visualLab} value={activityState} change={changeActivity} toolIds={toolIds} />;
  const practiceWork = visualLab
    ? <Activity activity={quest.activity} unitId={unit.id} lab={visualLab} value={practiceState} change={changePractice} toolIds={toolIds} />
    : requiredPractice && <GasLab value={practiceState} change={changePractice} mode={quest.activity.mode} toolIds={toolIds} practice />;
  const setDraft = (delta) => changeRecord((previous) => ({ ...previous, draft: { ...emptyDraft, ...previous.draft, ...delta } }));

  async function diagnose(submission) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setServiceMessage('');
    try {
      const evidence = [...(record.evidence ?? []).filter((answer) => answer.item !== submission.item), submission];
      let result;
      if (demo) result = demoEvaluation(evidence, quest);
      else {
        const response = await fetch('/api/diagnose', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(28_000),
          body: JSON.stringify({ unitId: unit.id, questId: quest.id, evidence: evidence.map(({ item: name, choice, reason }) => ({ item: name, choice, reason: redact(reason) })) }),
        });
        if (!response.ok) throw new Error('Diagnosis unavailable');
        result = await response.json();
      }
      const next = { confirmed: 'confirmed', 'needs-transfer': 'transfer', 'needs-practice': 'practice' }[result.status];
      if (!next) throw new Error('Invalid diagnosis');
      changeRecord((previous) => {
        if (previous.pending?.id !== submission.id) return previous;
        return { ...previous, stage: next, draft: emptyDraft, evidence: evidence.map(({ item: name, choice, reason }) => ({ item: name, choice, reason })), feedback: result.feedback, pending: null };
      });
    } catch {
      setServiceMessage('답을 이 기기에 저장했어요. 연결을 확인한 뒤 같은 답으로 다시 분석할 수 있어요.');
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (working.current || !item || !Number.isInteger(draft.choice) || !activityReady) return;
    if (stage === 'practice') {
      const correct = draft.choice === item.correct;
      changeRecord((previous) => ({
        ...previous, stage: correct ? 'recheck' : 'practice', draft: correct ? emptyDraft : previous.draft,
        feedback: correct ? '관찰한 내용을 새 상황에도 써 볼까요?' : '퀘스트에서 본 내용을 떠올리며 선택지를 다시 비교해 봐요.',
        attempts: [...(previous.attempts ?? []), { item: 'remedy', choice: draft.choice, reason: '' }],
      }));
      return;
    }
    const reason = draft.reason.trim();
    if (!reason.length || !activityReady || pending) return;
    const submission = { item: stage, choice: draft.choice, reason, id: newRecordId() };
    changeRecord((previous) => ({ ...previous, stage, pending: submission, attempts: [...(previous.attempts ?? []), submission] }));
    if (apiReady || demo) diagnose(submission);
  }

  const toolbox = earned.length > 0 && <details className="tool-drawer"><summary><Icon name="backpack" size={19} /> 도구 꺼내기</summary>
    <ToolPicker earned={earned} selected={toolIds} onChange={(selected) => changeActivity({ ...activityState, tools: selected })} compact />
    <div className="lab-actions"><button type="button" className="text-button" onClick={openLab}>자유 실험실 열기</button>
      {toolIds.includes('notebook') && <button type="button" className="text-button" onClick={() => { onNote(`${quest.title} · ${observation ? observation.label+' · '+observation.note+' ' : ''}${draft.reason || quest.concept}`); setNoted(true); }}>{noted ? '수첩에 담았어요' : '이 관찰 수첩에 담기'}</button>}</div>
  </details>;

  return <div className={'quest-game '+(stage==='question'?'is-lab':stage==='confirmed'?'is-won':'is-review')}>
    {stage === 'question' && <div className="experiment-zone">{work}</div>}
    <div ref={panel} className="chart mission-notes">
    <div className="quest-heading"><CaseBrief unit={unit} quest={quest} stage={stage} ready={activityReady} pending={pending} observation={observation}/></div>
    {stage === 'confirmed' ? <><section className="success-panel" tabIndex={-1} aria-live="polite">
      <span className="success-icon"><Icon name="check" size={28} /></span><QuestReward unit={unit} quest={quest} records={records} justWon={!completedOnEntry.current} demo={demo}/><p>{record.feedback}</p>
      {quest.reward && <p className="reward-line"><Icon name={tools[quest.reward]?.icon} size={18} /> 도구 획득 · {tools[quest.reward]?.name}</p>}
      <button type="button" className="button primary" onClick={goNext}>이야기 이어가기 <Icon name="right" size={18} /></button>
    </section>
    {toolbox}
    {work && <details className="tool-drawer revisit"><summary><Icon name="reset" size={19} /> 활동 다시 해 보기</summary>{work}</details>}</> : <>
      {suggestPrior && <details className="tool-drawer revisit prior-activity"><summary><Icon name="sprout" size={20} /> 먼저 배운 개념 써 보기</summary>
        <p className="quiet-text">{prior.unit.title} · {prior.quest.title}</p><p>{prior.cue}</p>
        <Activity activity={prior.quest.activity} unitId={prior.unit.id} lab={labFor(prior.unit, prior.quest)} value={priorState} change={changePrior} toolIds={toolIds} />
      </details>}
      {requiredPractice && practiceWork}
      {stage === 'practice' && visualLab && !requiredPractice && <details className="tool-drawer revisit"><summary><Icon name="lab" size={19} /> {visualLab.evidenceActivity ? '자료를 다시 살펴보기' : '실험을 다시 조작하기'}</summary>
        {practiceWork}
      </details>}
      <section className="response-card" aria-label={stages[stage]}>
        <div className="response-heading"><Icon name={stage === 'practice' ? 'lab' : 'notebook'} size={19} /><h2 tabIndex={-1}>{stages[stage]}</h2></div>
        {record.feedback && <p className="feedback" role="status">{record.feedback}</p>}
        {demo && <p className="demo-flag">체험 모드 · 선택지를 기준으로 확인해요</p>}
        {!demo && apiReady === false && <div className="connection-note"><p>GPT 연결을 기다리는 동안에도 답을 저장할 수 있어요.</p><button type="button" className="button light small" onClick={startDemo}>체험 모드로 예제 풀기</button></div>}
        {pending ? <div className="pending-answer" aria-busy={busy}>
          <p>{busy ? '이해한 내용을 살펴보고 있어요…' : serviceMessage || '답을 이 기기에 저장했어요. 분석을 이어갈 수 있어요.'}</p>
          {!busy && <div className="lab-actions"><button type="button" className="button primary small" disabled={!apiReady && !demo} onClick={() => diagnose(pending)}>저장한 답 분석</button>
            <button type="button" className="button light small" onClick={() => { changeRecord((previous) => ({ ...previous, pending: null, draft: { choice: pending.choice, reason: pending.reason } })); setServiceMessage(''); }}>답 고치기</button></div>}
        </div> : <form onSubmit={submit}>
          <p className="quiz-prompt">{item.prompt}</p>
          <Choices item={item} choice={draft.choice} choose={(choice) => setDraft({ choice })} />
          {stage !== 'practice' && <label className="reason-field"><span>그렇게 생각한 이유</span><textarea required maxLength={450} value={draft.reason} placeholder={visualLab?.evidenceActivity ? '어떤 자료를 보고 골랐는지 적어 봐요.' : '실험에서 본 것과 고른 이유를 적어 봐요.'} onChange={(event) => setDraft({ reason: event.target.value })} /></label>}
          {activityReady && !pending && stage === 'question' && <p className="evidence-ready"><Icon name="check" size={16}/> 실험 성공! 관찰한 결과로 선택한 답을 설명하세요.</p>}
          {!activityReady && <p className="quiet-text">{stage==='question'&&!fieldReady(visualLab?.site,activityState)&&activityState?.ready?
            '실험 기록을 모았어요. 현장 복귀를 눌러 관찰 단서도 수첩에 담아요.':'관찰을 끝낸 뒤 답을 보낼 수 있어요.'}</p>}
          <button type="submit" className="button primary" disabled={!activityReady || !Number.isInteger(draft.choice) || stage !== 'practice' && !draft.reason.trim()}>
            {stage === 'practice' ? '추가 퀘스트 확인' : demo ? '예제 답 확인' : apiReady ? '내 설명 확인' : '답 저장'} <Icon name="right" size={18} />
          </button>
        </form>}
      </section>
      {toolbox}
    </>}
    </div>
  </div>;
}
