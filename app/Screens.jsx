import { BaseClues, CampaignHero } from './Expedition.jsx';
import { campaign, clueFor, nextMission, questXP } from './campaign.js';
import { FluidControl } from './FluidControl.jsx';
import React, { useState } from 'react';
import { earnedTools, featured, hasGuideLessons, lessonLabel, questKey, semesters, themeFor, tools, topicsFor, unitArtFor, unitProgress, units } from './catalog.js';
import { GasLab } from './GasLab.jsx';
import { WaterIceMixLab } from './labs/WaterIceMixLab.jsx';
import { Workbench } from './labs/Workbench.jsx';
import { Activity } from './Activities.jsx';
import { OfflineLab } from './OfflineLab.jsx';
import { Icon } from './icons.jsx';
import { ToolPicker } from './Quest.jsx';
import { hasExperiment, labFor } from './labs/index.js';

export function UnitIcon({ unit, variant = '' }) {
  const { icon, tone } = themeFor(unit.title);
  return <span className={`unit-icon ${tone} ${variant}`}><Icon name={icon} size={variant === 'large' ? 32 : 24} /></span>;
}

function UnitCard({ unit, index, records, open }) {
  const count = unitProgress(unit, records);
  const art = unitArtFor(unit.id);
  return <button type="button" className="unit-card" onClick={() => open(unit)}>
    {art ? <img className="unit-art" src={art} alt="" width="50" height="50" /> : <UnitIcon unit={unit} />}
    <span className="unit-card-copy"><span className="unit-number">{index + 1}단원 · {count===unit.quests.length?'기지 복원':'단서 '+count+'/'+unit.quests.length}</span><strong>{unit.title}</strong><span className="unit-story">{unit.storyTitle}</span></span>
    <span className="unit-card-end">{count === unit.quests.length ? <Icon name="check" size={20} /> : <Icon name="right" size={20} />}</span>
    {count > 0 && <span className="card-progress" style={{ '--progress': `${count / unit.quests.length * 100}%` }} />}
  </button>;
}

export function Home({ records, last, demo, enterDemo, apiReady, openUnit, startQuest, navigate, selectedSemester, selectSemester }) {
  const initial = units.find((unit) => unit.id === last?.unit);
  const semester = selectedSemester ?? (initial ? `${initial.grade}-${initial.term}` : semesters[0][0]);
  const [query, setQuery] = useState('');
  const visible = units.filter((unit) => query.trim() ? [unit.title, unit.storyTitle, `${unit.grade}학년 ${unit.term}학기`, ...unit.quests.flatMap((quest) => [quest.title, ...topicsFor(quest)])].some((value) => value.includes(query.trim())) : `${unit.grade}-${unit.term}` === semester);
  const game = campaign(records);
  const {clues:checked, bases:finished} = game;
  // Semester tabs filter the catalogue. They do not change the active story.
  const mission = nextMission(records, last);
  const returning = Boolean(last || checked);
  const earned = earnedTools(records);
  return <>
    <CampaignHero game={game} mission={mission} returning={returning} demo={demo}
      enterDemo={enterDemo} apiReady={apiReady} startQuest={startQuest}/>

    <FluidControl />
    <div className="home-body">
      <section className="unit-browser" aria-labelledby="browse-title">
        <div className="section-title"><div><h2 id="browse-title">어떤 과학을 탐험할까요?</h2><p>교과서에서 배우는 단원을 직접 골라요.</p></div></div>
        <div className="browse-controls">
          <div className="semester-tabs" aria-label="학년과 학기">
            {semesters.map(([id, label]) => <button key={id} type="button" aria-pressed={id === semester && !query} onClick={() => { selectSemester(id); setQuery(''); }}>{label}</button>)}
          </div>
          <label className="unit-search"><Icon name="search" size={18} /><input type="search" aria-label="단원이나 주제 찾기" placeholder="단원·주제 찾기" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        </div>
        <div className="unit-grid">
          {visible.map((unit) => <UnitCard key={unit.id} unit={unit} index={units.filter((entry) => entry.grade === unit.grade && entry.term === unit.term).indexOf(unit)} records={records} open={openUnit} />)}
        </div>
        {!visible.length && <p className="empty-panel">찾는 단원이 없어요. 교과서 단원명이나 짧은 낱말로 찾아 봐요.</p>}
      </section>

      <aside className="field-card" aria-label="내 탐사 기록">
        <div className="field-heading"><span className="field-icon"><Icon name="compass" size={25} /></span><div><h2>내 탐사 기록</h2><p>{demo?'체험 모드':'정식 모드'}</p></div></div>
        <div className="field-stats"><div><strong>{checked}</strong><span>발견</span></div><div><strong>{earned.length}</strong><span>도구</span></div><div><strong>{finished}</strong><span>완료 단원</span></div></div>
        {returning && mission && <p className="last-mission">{mission.unit.title} · {mission.quest.title}</p>}
        {returning && mission ? <button type="button" className="button field-action" onClick={() => startQuest(mission.unit, mission.quest)}>이어서 하기 <Icon name="right" size={18} /></button>
          : <button type="button" className="button field-action" onClick={() => navigate('collection')}>도감과 도구 보기 <Icon name="right" size={18} /></button>}
        <div className="field-links"><button type="button" onClick={() => navigate('lab')}>기체 실험 시작</button><a href="#lab/free">자유 실험실</a></div>
      </aside>
    </div>
  </>;
}

export function UnitScreen({ unit, records, demo, openQuest, home, report, openPilot }) {
  const [lessonId, setLessonId] = useState('');
  const count = unitProgress(unit, records);
  const done = count === unit.quests.length;
  const first = unit.quests.find((quest) => records[questKey(unit, quest)]?.stage !== 'confirmed');
  const { tone, icon } = themeFor(unit.title);
  const lesson = unit.lessons.find((entry) => entry.id === lessonId);
  const quests = lesson ? unit.quests.filter((quest) => lesson.questIds.includes(quest.id)) : unit.quests;
  const source = unit.source;
  const sourceLabel = source?.file ?? '자료 보기';
  const guideLessons = hasGuideLessons(unit);
  const sourceDetail = source?.pages ? guideLessons ? `${source.pages.replace(/쪽$/u, '')}쪽` : source.pages : '';
  return <div className="map-page">
    <button type="button" className="back-link" onClick={home}><Icon name="back" size={18} /> 단원 고르기</button>
    <section className={`unit-hero ${tone} ${unit === featured ? 'gas-hero' : ''}`}>
      <UnitIcon unit={unit} variant="large" />
      <div><span className="chapter-label">{unit.grade}학년 {unit.term}학기 · {unit.title}</span><h1>{unit.storyTitle}</h1><p>{unit.opening}</p>
        <div className="lab-actions">
          {first && <button type="button" className="button primary" onClick={() => openQuest(first)}>{count > 0 ? '이야기 이어가기' : '첫 퀘스트 시작'} <Icon name="right" size={18} /></button>}
          {unit === featured && <button type="button" className="button light" onClick={openPilot}><Icon name="lab" size={17} /> 기체 실험실 열기</button>}
        </div>
      </div>
    </section>
    <div className="map-content">
      <section aria-labelledby="map-title">
        <div className="section-title"><div><h2 id="map-title">퀘스트 지도</h2><p>교과서에서 배운 주제부터 시작해도 좋아요.</p></div><span className="count-pill">{count} / {unit.quests.length}</span></div>
        <label className="lesson-filter"><span>{guideLessons ? '지도서 차시로 찾기' : '학습 주제로 찾기'}</span><select value={lessonId} onChange={(event) => setLessonId(event.target.value)}>
          <option value="">모든 퀘스트</option>{unit.lessons.map((entry) => <option key={entry.id} value={entry.id}>{lessonLabel(entry)}</option>)}
        </select></label>
        <div className="quest-list">{quests.map((quest) => {
          const record = records[questKey(unit, quest)];
          const complete = record?.stage === 'confirmed';
          const index = unit.quests.indexOf(quest);
          const lab = labFor(unit, quest);
          const direct = lab || ['sound', 'gas', 'magnet'].includes(quest.activity?.kind);
          return <button type="button" key={quest.id} className="quest-tile" onClick={() => openQuest(quest)}>
            <span className={`quest-pin ${complete ? 'complete' : ''}`}>{complete ? <Icon name="check" size={19} /> : String(index + 1).padStart(2, '0')}</span>
            <span><strong>{quest.title}</strong><small>{topicsFor(quest).join(' · ')}</small><small className="clue-item">{complete?'확보한 단서':'목표'} · {clueFor(unit,quest)}{!complete && ' · '+questXP+' XP'}</small></span>
            <span className="tile-status">{complete ? '완료' : record?.pending ? '분석 대기' : record?.stage ? '진행 중' : lab?.mode ? `${lab.mode} 실험` : direct ? '직접 조작' : ''}</span><Icon name="right" size={20} />
          </button>;
        })}</div>
      </section>
      <aside className={`ending-card ${done ? 'unlocked' : ''}`}>
        <span className="ending-icon"><Icon name={done ? icon : 'lock'} size={25} /></span>
        <h2>{done ? '이야기의 결말' : '마지막 장면'}</h2>
        <p>{done ? unit.ending : '퀘스트에서 발견한 개념을 모두 확인하면 이야기가 끝나요.'}</p>
        <BaseClues unit={unit} records={records} openQuest={openQuest}/>
        {demo && done && <p className="demo-flag">체험 모드에서 연 결말이에요.</p>}
        <button type="button" className="button light small" onClick={report}><Icon name="download" size={17} /> 단원 결과 보기</button>
        {(source?.file || source?.url) && <details className="source-note"><summary>{guideLessons ? '지도서 출처' : '편성 참고 자료'}</summary>
          <p>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{sourceLabel}</a> : sourceLabel}{sourceDetail && ` · ${sourceDetail}`}</p>
        </details>}
      </aside>
    </div>
  </div>;
}

export function Collection({ records, demo, notes, navigate, openUnit, removeNote }) {
  const earned = earnedTools(records);
  const discoveries = units.flatMap((unit) => unit.quests.filter((quest) => records[questKey(unit, quest)]?.stage === 'confirmed').map((quest) => ({ quest, unit })));
  return <div className="map-page collection-page">
    <div className="section-title page-title"><div><h1>나의 탐사 도감</h1><p>실험에서 얻은 도구와 발견을 다시 보세요.</p></div></div>
    <section className="collection-section"><div className="section-title"><div><h2><Icon name="backpack" /> 공용 도구함</h2><p>얻은 도구는 다른 단원의 실험대에서도 꺼낼 수 있어요.</p></div><button type="button" className="button light small" onClick={() => navigate('lab/free')}>자유 실험실</button></div>
      <div className="inventory-grid">{Object.entries(tools).map(([id, tool]) => <article key={id} className={`inventory-item ${earned.includes(id) ? 'owned' : ''}`}>
        <span className="inventory-icon"><Icon name={tool.icon} size={24} /></span><div><h3>{tool.name}</h3><p>{earned.includes(id) ? tool.detail : '퀘스트에서 발견할 수 있어요.'}</p></div>{!earned.includes(id) && <Icon name="lock" size={15} />}
      </article>)}</div>
    </section>
    <section className="collection-section"><div className="section-title"><h2><Icon name="book" /> 발견 기록</h2><span className="count-pill">{discoveries.length}개</span></div>
      {discoveries.length ? <div className="inventory-grid">{discoveries.map(({ quest, unit }) => <button type="button" className="inventory-item owned" key={questKey(unit, quest)} onClick={() => openUnit(unit)}><UnitIcon unit={unit} /><span><strong>{quest.title}</strong><small>{quest.concept}</small></span><Icon name="right" size={18} /></button>)}</div>
        : <p className="empty-panel">퀘스트를 해결하면 첫 발견이 여기에 기록돼요.</p>}
    </section>
    {notes.length > 0 && <section className="collection-section"><div className="section-title"><h2><Icon name="notebook" /> {demo && '체험 모드 · '}관찰 수첩</h2></div>
      <ul className="notebook-list">{notes.map((note) => <li key={note.id}><span>{note.text}</span><button type="button" className="icon-button" aria-label="이 기록 지우기" onClick={() => removeNote(note.id)}><Icon name="close" size={16} /></button></li>)}</ul></section>}
  </div>;
}

const openExperiments = units.map((unit) => ({ unit, quests: unit.quests.filter((q) => hasExperiment(unit, q)) }));

export function LabScreen({ value, change, earned, addNote, back, unit, quest, experimentValue, changeExperiment, selectExperiment, waterBench }) {
  const [saved, setSaved] = useState(false);
  const toolIds = Array.isArray(value?.tools) ? value.tools.filter((id) => earned.includes(id)) : [];
  return <div className="narrow-page"><button type="button" className="back-link" onClick={back}><Icon name="back" size={18} /> 탐험으로 돌아가기</button>
      <div className="quest-heading"><h1>자유 실험실</h1><p>실험을 골라 도구를 움직여 보세요. 같은 조건으로 다시 해 보거나 한 가지 조건을 바꾸어 비교할 수 있어요.</p></div>
      <label className="experiment-select">실험 고르기<select value={waterBench ? 'water-bench' : quest ? `${unit.id}/${quest.id}` : ''} onChange={(event) => selectExperiment(event.target.value)}>
        <option value="">공기 실린더 · 온도와 압력을 함께 바꾸기</option>
        <option value="water-bench">물과 열 자유 실험대 · 급수, 가열, 혼합, 온도 측정</option>
        {openExperiments.map(({ unit: course, quests }) => <optgroup key={course.id} label={`${course.grade}-${course.term} · ${course.title}`}>
          {quests.map((q) => <option key={q.id} value={`${course.id}/${q.id}`}>{labFor(course, q)?.title ?? q.title}</option>)}
        </optgroup>)}
      </select></label>
      {waterBench ? <Workbench className="picture-workbench" headingClassName="picture-workbench-heading" label="물과 열 자유 실험대"
        value={experimentValue} change={changeExperiment} mixing
        heading={<div className="workbench-heading-content"><span className="workbench-label"><Icon name="lab" size={16} /> 자유 실험대</span><h3>물과 열</h3></div>}>
        <WaterIceMixLab value={experimentValue?.waterMixture} change={waterMixture => changeExperiment(current => ({ ...current, waterMixture }))} />
      </Workbench> : quest ? <Activity key={`${unit.id}/${quest.id}`} activity={quest.activity} unitId={unit.id} lab={labFor(unit, quest)} value={experimentValue} change={changeExperiment} toolIds={toolIds} />
        : <GasLab value={value} change={change} toolIds={toolIds} free />}
      {!quest && !waterBench && toolIds.includes('notebook') && <button type="button" className="button light" disabled={!value?.trials?.length} onClick={() => {
      const last = value.trials.at(-1);
      addNote(`자유 실험실 · ${last.temp} °C, 추 ${last.weights}개, ${last.volume} mL`);
      setSaved(true);
    }}><Icon name="notebook" size={19} /> {saved ? '수첩에 담았어요' : '최근 관찰을 수첩에 담기'}</button>}
      <section className="tool-drawer lab-toolbox"><h2><Icon name="backpack" size={19} /> 도구 꺼내기</h2>
        <ToolPicker earned={earned} selected={toolIds} onChange={(tools) => change({ ...value, tools })} />
      </section>
      <OfflineLab />
  </div>;
}
