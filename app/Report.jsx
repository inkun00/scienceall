import React, { useState } from 'react';
import { hasGuideLessons, lessonLabel, questKey, units } from './catalog.js';
import { Icon } from './icons.jsx';

function statusOf(record, demo) {
  if (record?.stage === 'confirmed') return demo ? '체험 확인' : '이해 확인';
  if (record?.pending) return '분석 대기';
  if (['transfer', 'practice', 'recheck'].includes(record?.stage)) return '추가 확인';
  if (record?.stage) return '활동 중';
  return '아직 시작 전';
}

export function Report({ initialUnit, records, demo, mode, changeMode }) {
  const [unitId, setUnitId] = useState(initialUnit?.id ?? units[0].id);
  const [range, setRange] = useState('unit');
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const unit = units.find((entry) => entry.id === unitId);
  const guideLessons = hasGuideLessons(unit);
  const lessons = unit.lessons.filter((lesson) => selected.includes(lesson.id));
  const picked = range === 'unit' ? unit.quests : unit.quests.filter((quest) => lessons.some((lesson) => lesson.questIds.includes(quest.id)));

  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const { createReportPdf, saveReportPdf } = await import('./pdf.js');
      const scope = range === 'unit' ? '단원 전체' : lessons.map(lessonLabel).join(' · ');
      const bytes = await createReportPdf({ unit, quests: picked, records, includeResponses: mode === 'full', demo, scope });
      saveReportPdf(bytes, `${unit.grade}-${unit.term}_${unit.title}_과학탐사기록${demo ? '_체험' : ''}.pdf`);
      setNotice('PDF를 작성했어요. 브라우저 다운로드에서 찾을 수 있어요.');
    } catch {
      setNotice('PDF를 저장할 수 없었어요. 브라우저에서 다시 시도해 주세요.');
    } finally { setSaving(false); }
  }

  return <div className="narrow-page report-page">
    <div className="section-title page-title"><div><h1>나의 학습 기록</h1><p>확인하고 싶은 내용을 골라 PDF로 저장해요.</p></div></div>
    {demo && <p className="demo-flag">체험 기록 · 선택지로 확인한 예제 결과예요.</p>}
    <section className="response-card report-settings">
      <label className="reason-field"><span>단원</span><select value={unitId} onChange={(event) => { setUnitId(event.target.value); setSelected([]); setNotice(''); }}>
        {units.map((entry) => <option value={entry.id} key={entry.id}>{entry.grade}학년 {entry.term}학기 · {entry.title}</option>)}</select></label>
      <fieldset className="field"><legend>저장 범위</legend><div className="segments-row">
        {[['unit', '단원 전체'], ['single', guideLessons ? '차시 하나' : '주제 하나'], ['multiple', guideLessons ? '여러 차시' : '여러 주제']].map(([id, label]) => <button type="button" key={id} aria-pressed={range === id} onClick={() => { setRange(id); setSelected([]); setNotice(''); }}>{label}</button>)}
      </div></fieldset>
      {range !== 'unit' && <fieldset className="field topic-checks"><legend>{guideLessons ? '지도서 차시 고르기' : '학습 주제 고르기'}</legend>{unit.lessons.map(({ id, title }) => <label key={id}>
        <input type={range === 'single' ? 'radio' : 'checkbox'} name="report-topic" checked={selected.includes(id)} onChange={() => setSelected(range === 'single' ? [id] : selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id])} /> {lessonLabel({ id, title })}</label>)}</fieldset>}
      <fieldset className="field report-modes"><legend>PDF에 담을 내용</legend>
        <label><input type="radio" name="report-mode" checked={mode === 'analysis'} onChange={() => changeMode('analysis')} /> 분석 결과만</label>
        <label><input type="radio" name="report-mode" checked={mode === 'full'} onChange={() => changeMode('full')} /> 응답 전체와 분석 결과</label>
      </fieldset>
      <button type="button" className="button primary" disabled={saving || picked.length === 0} onClick={save}><Icon name="download" size={20} /> {saving ? 'PDF 만드는 중…' : 'PDF 저장'}</button>
      {notice && <p className="feedback inline" role="status">{notice}</p>}
    </section>
    <section aria-label="PDF에 포함할 학습 내용" className="report-list">
      <div className="section-title"><h2>고른 학습 내용</h2><span className="count-pill">{picked.length}개</span></div>
      {picked.length ? <><p className="quiet-text report-explanation">{guideLessons ? '지도서 차시' : '학습 주제'}와 연결된 퀘스트의 학습 기록이에요.</p><ul>{picked.map((quest) => <li key={quest.id}><span><strong>{quest.title}</strong><small>{quest.concept}</small></span><span className="count-pill">{statusOf(records[questKey(unit, quest)], demo)}</span></li>)}</ul></>
        : <p className="empty-panel">저장할 {guideLessons ? '차시' : '주제'}를 고르세요.</p>}
    </section>
  </div>;
}
