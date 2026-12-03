import React from 'react';
import { Activity } from '../Activities.jsx';
import { Icon } from '../icons.jsx';
import { ToolPicker } from '../Quest.jsx';
import { activityKeyFor, labFor } from './index.js';
import './gas-pilot-room.css';

const labels = { 'weigh-air': '기체 무게', temperature: '온도', pressure: '압력', 'gas-uses': '기체 쓰임', 'air-powered-device': '운반대' };

export function GasPilotRoom({ unit, selectedId, profile, activityStates, changeActivity, openQuest, openUnit, openFree, earned }) {
  const quest = unit.quests.find((item) => item.id === selectedId) ?? unit.quests.find((item) => item.id === 'temperature');
  const lab = labFor(unit, quest);
  const key = activityKeyFor(profile, unit, quest);
  const value = activityStates[key] ?? {};
  const toolIds = Array.isArray(value.tools) ? value.tools.filter((id) => earned.includes(id)) : [];
  return <div className="gas-pilot-room">
    <header className="gas-pilot-heading">
      <div><span className="chapter-label">4학년 2학기 · 여러 가지 기체</span><h1>기상 관측소 실험실</h1></div>
      <button type="button" className="button light small" onClick={openUnit}><Icon name="compass" size={17} /> 단원 미션 보기</button>
    </header>
    <nav className="gas-pilot-tabs" aria-label="기체 실험 고르기">
      {unit.quests.map((item) => {
        const entry = labFor(unit, item);
        return <a key={item.id} href={`#lab/${item.id}`} aria-current={item.id === quest.id ? 'page' : undefined}>
          <img src={`/art/gas-pilot/thumb-${item.id}.webp`} alt="" width="92" height="52" />
          <span className="gas-pilot-tab-label">{labels[item.id]} <small>{entry.mode}</small></span>
        </a>;
      })}
    </nav>
    {earned.length > 0 && <details className="tool-drawer"><summary><Icon name="backpack" size={19} /> 도구 꺼내기</summary>
      <ToolPicker earned={earned} selected={toolIds} onChange={(tools) => changeActivity(key, { ...value, tools })} compact />
    </details>}
    <div key={key} className="gas-pilot-workspace">
      <Activity activity={quest.activity} unitId={unit.id} lab={lab} value={value} change={(next) => changeActivity(key, next)} toolIds={toolIds} />
    </div>
    <div className="gas-pilot-links">
      <button type="button" className="button primary" onClick={() => openQuest(quest)}>{value.ready ? '관찰 결과 설명하기' : '퀘스트로 들어가기'} <Icon name="right" size={18} /></button>
      <button type="button" className="text-button" onClick={openFree}>자유 실험실 · 다른 실험 고르기</button>
    </div>
  </div>;
}
