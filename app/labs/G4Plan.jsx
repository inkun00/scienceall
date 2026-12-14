import React from 'react';
import {
  PLAN_BUDGET, planAccepts, planCards, planCost, planLesson, planObservation, planReports,
} from '../physics/g4Plan.js';

export function PlanControls({state, act}) {
  const {entries, plan, drafts} = state;
  return <section aria-label="마을 계획 세우기" style={{flex: '1 1 100%', minWidth: 0, lineHeight: 1.5}}>
    <div>마을 모형을 눌러 주민의 말을 들어 보세요. 이유를 먼저 고르고 카드를 놓아도 돼요. 카드에 적힌 비용은 활동용이에요.</div>
    <div style={{display: 'flex', flexWrap: 'wrap', columnGap: '1em'}}>
      {Object.entries(planReports).map(([key, text]) => <span key={key}>“{text}”</span>)}
    </div>
    <div role="status" style={{marginBlock: '.35rem'}}>
      <strong>남은 동전 {PLAN_BUDGET - planCost(entries)}개</strong> · {planObservation(state)}
    </div>
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))', gap: '.6rem'}}>
      {Object.entries(planLesson.zones).map(([zone, title]) => {
        const rows = planLesson.rows.filter(row => row[2] === zone);
        return <fieldset key={zone} style={{minWidth: 0, margin: 0, padding: '.5rem', border: '1px solid #c3d6de', borderRadius: 10}}>
          <legend>{title}</legend>
          <div className="story-controls-row">
            {rows.map(([id, label]) => {
              const selected = Boolean(entries[id]);
              const affordable = planAccepts(id, entries);
              return <button type="button" key={id} aria-pressed={selected} disabled={!affordable}
                style={{minHeight: 44}}
                onClick={() => act({type: selected ? 'remove' : 'add', id})}>
                {label}{selected ? ' 빼기' : affordable ? '' : ' (동전 부족)'}
              </button>;
            })}
          </div>
          {rows.map(([id]) => {
            const {name, purpose, report} = planCards[id];
            return <div key={id} style={{marginTop: '.5rem'}}>
              <label>{name} 선택 이유
                <select style={{display: 'block', width: '100%', minHeight: 44, fontSize: '1rem'}}
                  value={plan[id] ?? drafts[id] ?? ''}
                  onChange={event => act({type: 'evidence', id, evidence: event.target.value})}>
                  <option value="" disabled>주민의 말을 골라요</option>
                  {Object.entries(planReports).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
                </select>
              </label>
              <div aria-live="polite">{drafts[id]?'예상 · 카드를 놓아 확인해요.':plan[id] && (plan[id] === report
                ? purpose : '이 일로 누구를 도울 수 있을까요? 주민의 말을 다시 골라요.')}</div>
            </div>;
          })}
        </fieldset>;
      })}
    </div>
  </section>;
}
