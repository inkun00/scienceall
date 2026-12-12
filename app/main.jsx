import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { earnedTools, featured, prerequisiteFor, questKey, units } from './catalog.js';
import { Quest } from './Quest.jsx';
import { activityKeyFor, hasExperiment, labFor } from './labs/index.js';
import { GasPilotRoom } from './labs/GasPilotRoom.jsx';
import { Collection, Home, LabScreen, UnitScreen } from './Screens.jsx';
import { Report } from './Report.jsx';
import {
  addNotebookEntry, newProgress, newRecordId, notesFor, readProgress,
  removeNotebookEntry, updateExperiment, updateProgress,
} from './storage.js';
import { campaign, regions, nextMission, updateQuestRecord } from './campaign.js';
import { World, RegionBoard, CompassBar } from './Voyage.jsx';
import './style.css';
import './campaign.css';
import './voyage.css';

function currentRoute() {
  const [name = 'home', ...ids] = window.location.hash.slice(1).split('/');
  return { name: name || 'home', ids };
}

function App() {
  const [progress, setLocalProgress] = useState(null);
  const [storageIssue, setStorageIssue] = useState(false);
  const [route, setRoute] = useState(currentRoute);
  const [selectedSemester, selectSemester] = useState(null);
  const [apiReady, setApiReady] = useState(null);
  const sequence = useRef(0);
  const settled = useRef(0);
  const updates = useRef(null);

  useEffect(() => {
    readProgress().then(setLocalProgress).catch(() => { setStorageIssue(true); setLocalProgress(newProgress()); });
    const hashChange = () => { setRoute(currentRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', hashChange);
    let checkId = 0;
    async function checkConnection() {
      const id = ++checkId;
      let configured = false;
      if (navigator.onLine) {
        try {
          const result = await fetch('/api/status', { signal: AbortSignal.timeout(6000) });
          configured = result.ok && (await result.json()).configured === true;
        } catch { /* Keep the local draft available until the connection returns. */ }
      }
      if (id === checkId) setApiReady(configured);
    }
    checkConnection();
    window.addEventListener('online', checkConnection);
    window.addEventListener('offline', checkConnection);
    if (typeof BroadcastChannel === 'function') {
      updates.current = new BroadcastChannel('scienceall-progress');
      updates.current.onmessage = () => {
        const revision = sequence.current;
        if (settled.current !== revision) return;
        readProgress().then((next) => {
          if (sequence.current === revision) setLocalProgress(next);
        }).catch(() => setStorageIssue(true));
      };
    }
    return () => {
      checkId++;
      window.removeEventListener('online', checkConnection);
      window.removeEventListener('offline', checkConnection);
      window.removeEventListener('hashchange', hashChange);
      updates.current?.close();
      updates.current = null;
    };
  }, []);

  function setProgress(update) {
    const revision = ++sequence.current;
    setLocalProgress(update);
    updateProgress(update).then((next) => {
      settled.current = Math.max(settled.current, revision);
      if (sequence.current === revision) setLocalProgress(next);
      setStorageIssue(false);
      updates.current?.postMessage('saved');
    }).catch(() => setStorageIssue(true));
  }

  function navigate(path) {
    if (window.location.hash !== `#${path}`) window.location.hash = path;
    else window.scrollTo(0, 0);
  }

  function startQuest(unit, quest) {
    setProgress((previous) => ({ ...previous, [progress.demo ? 'demoLast' : 'last']: { unit: unit.id, quest: quest.id } }));
    navigate(`quest/${unit.id}/${quest.id}`);
  }

  function addNote(text) {
    const id = newRecordId();
    setProgress(previous => addNotebookEntry(previous, mode, { id, text }));
  }

  const mode = progress?.demo ? 'demoRecords' : 'records';
  const records = progress?.[mode] ?? {};
  const last = progress?.demo ? progress.demoLast : progress?.last;
  const game = campaign(records);
  const earned = earnedTools(records);
  const activeUnit = units.find((unit) => unit.id === route.ids[0]);
  const activeQuest = activeUnit?.quests.find((quest) => quest.id === route.ids[1]);
  const openUnit = (unit) => {
    selectSemester(`${unit.grade}-${unit.term}`);
    navigate(`unit/${unit.id}`);
  };
  const openLab = () => navigate('lab/free');
  const exitDemo = () => setProgress((previous) => ({ ...previous, demo: false }));
  const enterDemo = () => setProgress((previous) => ({
    ...previous, demo: true,
    demoLast: activeQuest ? { unit: activeUnit.id, quest: activeQuest.id } : previous.demoLast,
  }));

  function beginDemo() {
    const mission = nextMission(progress.demoRecords, progress.demoLast);
    if (!mission) {
      enterDemo();
      navigate('map');
      return;
    }
    const {unit, quest} = mission;
    setProgress((state) => ({ ...state, demo: true, demoLast: {unit:unit.id, quest:quest.id} }));
    navigate('quest/' + questKey(unit, quest));
  }

  function changeActivity(key, value) {
    const sourceRunId = progress?.activities[key]?.experimentRunId;
    setProgress((previous) => {
      const current = previous.activities[key];
      const activity = updateExperiment(current, sourceRunId, value);
      if (activity === current) return previous;
      return { ...previous, activities: { ...previous.activities, [key]: activity } };
    });
  }

  // Remember direct quest links too. Incoming saves from other tabs must
  // not trigger another navigation write.
  const profileReady = Boolean(progress);
  useEffect(() => {
    if (!profileReady || route.name !== 'quest' || route.ids.length!==2 || !activeQuest) return;
    if (last?.unit === activeUnit.id && last?.quest === activeQuest.id) return;
    setProgress(previous => ({
      ...previous, [mode === 'demoRecords' ? 'demoLast' : 'last']: {unit:activeUnit.id, quest:activeQuest.id},
    }));
  }, [route, profileReady]);

  const region = regions.find(r => r.id === route.ids[0]);
  const back = activeUnit && route.name === 'quest' ? 'unit/'+activeUnit.id
    : activeUnit && route.name === 'unit' ? 'map/'+activeUnit.grade+'-'+activeUnit.term
    : route.name==='lab' && route.ids.length ? 'lab' : 'home';
  let screen;
  if (!progress) screen = <p className="empty-panel" role="status">탐사 기록을 여는 중이에요…</p>;
  else switch (route.name) {
    case 'quest': {
      if (!activeQuest || route.ids.length!==2) break;
      const key = questKey(activeUnit, activeQuest);
      const originalKey = `${mode}/${key}`;
      const visualLab = labFor(activeUnit, activeQuest);
      const activityKey = activityKeyFor(mode, activeUnit, activeQuest);
      const practiceKey = visualLab?.version ? `${originalKey}/practice/${visualLab.version}` : `${activityKey}/practice`;
      const prior = prerequisiteFor(activeUnit, activeQuest);
      const priorLab = labFor(prior?.unit, prior?.quest);
      const priorKey = priorLab && prior.quest.activity.kind !== 'sound' ? `${originalKey}/prior/${priorLab.version ?? 'visual'}` : `${originalKey}/prior`;
      screen = <Quest key={`${mode}/${activityKey}`} unit={activeUnit} quest={activeQuest} record={records[key]} records={records} earned={earned}
        visualLab={visualLab}
        activityState={progress.activities[activityKey]} changeActivity={(value) => changeActivity(activityKey, value)}
        practiceState={progress.activities[practiceKey]} changePractice={(value) => changeActivity(practiceKey, value)}
        priorState={progress.activities[priorKey]} changePrior={(value) => changeActivity(priorKey, value)}
        changeRecord={(update) => setProgress((previous) => updateQuestRecord(previous, mode, key, update))}
        demo={progress.demo} apiReady={apiReady} startDemo={enterDemo} onNote={addNote} openLab={openLab}
        goNext={() => {
          const next = activeUnit.quests.find((quest) => records[questKey(activeUnit, quest)]?.stage !== 'confirmed');
          if (next) startQuest(activeUnit, next); else openUnit(activeUnit);
        }} />;
      break;
    }
    case 'home':
      if (route.ids.length) break;
      screen = <World records={records} game={game} last={last} demo={progress.demo} enterDemo={beginDemo} startQuest={startQuest}/>;
      break;
    case 'search':
      if (route.ids.length) break;
      screen = <Home records={records} last={last} openUnit={openUnit}
        selectedSemester={selectedSemester} selectSemester={selectSemester}/>;
      break;
    case 'map':
      if (route.ids.length && (!region || route.ids.length!==1)) break;
      screen = <RegionBoard records={records} selected={route.ids[0]} last={last}
        openUnit={openUnit} startQuest={startQuest}/>;
      break;
    case 'unit':
      if (activeUnit && route.ids.length===1) screen = <UnitScreen key={activeUnit.id} unit={activeUnit} records={records} demo={progress.demo}
        openQuest={(quest) => startQuest(activeUnit, quest)} report={() => navigate(`report/${activeUnit.id}`)} openPilot={() => navigate('lab')} />;
      break;
    case 'collection':
      if (route.ids.length) break;
      screen = <Collection key={mode} records={records} navigate={navigate} openUnit={openUnit}
        demo={progress.demo} notes={notesFor(progress, mode)}
        removeNote={id => setProgress(previous => removeNotebookEntry(previous, mode, id))} />;
      break;
    case 'lab': {
      if (route.ids[0] !== 'free' && featured) {
        if (route.ids.length && (route.ids.length!==1 || !featured.quests.some(q=>q.id===route.ids[0]))) break;
        screen = <GasPilotRoom key={mode} unit={featured} selectedId={route.ids[0]} profile={mode} activityStates={progress.activities} changeActivity={changeActivity} earned={earned}
          openQuest={(quest) => startQuest(featured, quest)} openUnit={() => openUnit(featured)} openFree={openLab} />;
        break;
      }
      const waterBench = route.ids[1] === 'water-bench';
      const unit = units.find((u) => u.id === (waterBench ? 'g4-1-water-states' : route.ids[1]));
      const quest = unit?.quests.find((q) => q.id === (waterBench ? 'freezing-measurement' : route.ids[2]) && hasExperiment(unit, q));
      if (route.ids.length>1 && (waterBench ? route.ids.length!==2 : !quest || route.ids.length!==3)) break;
      const key = quest && activityKeyFor(mode, unit, quest);
      screen = <LabScreen key={mode} value={progress.activities[`${mode}/free`]} change={(value) => changeActivity(`${mode}/free`, value)} earned={earned} addNote={addNote}
        unit={unit} quest={quest} waterBench={waterBench} experimentValue={progress.activities[key]} changeExperiment={(next) => changeActivity(key, next)}
        selectExperiment={(id) => navigate(id ? `lab/free/${id}` : 'lab/free')} back={() => {
        if (last?.unit && last?.quest) navigate(`quest/${last.unit}/${last.quest}`);
        else navigate('lab');
      }} />;
      break;
    }
    case 'report':
      if (route.ids.length && (!activeUnit || route.ids.length!==1)) break;
      screen = <Report key={activeUnit?.id ?? 'default'} initialUnit={activeUnit ?? units.find((unit) => unit.id === last?.unit)} records={records} demo={progress.demo}
        mode={progress.pdfMode} changeMode={(pdfMode) => setProgress((previous) => ({ ...previous, pdfMode }))} />;
      break;
  }
  const title = screen && ({
    home:'탐험 지도', map:region?.name ?? '기지 선택', search:'단원 찾기', unit:activeUnit?.storyTitle,
    quest:activeQuest?.title, lab:'실험실', collection:'도감', report:'학습 기록',
  })[route.name];
  useEffect(() => {
    if (!profileReady) return;
    document.title = (title || '길을 잃었어요')+' | 과학 탐사대';
    document.getElementById('main-content')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }, [route, profileReady, title, mode]);
  if (!screen) screen = <section className="chart lost">
    <h1>길을 잃었어요</h1><p>지도에 없는 주소예요. 탐험 지도에서 목적지를 다시 골라 주세요.</p>
    <a className="button primary" href="#home">탐험 지도 열기</a>
  </section>;

  return <div className={'voyage'+(title&&route.name==='home'?' on-map':'')}>
    <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content').focus(); }}>본문으로 건너뛰기</a>
    {progress&&<CompassBar name={route.name} game={game} demo={progress.demo} exitDemo={exitDemo} enterDemo={enterDemo}
      apiReady={apiReady} back={back} location={route}/>}
    <main id="main-content" className="voyage-stage" tabIndex={-1}>
      {storageIssue && <p className="storage-warning" role="status">브라우저에서 기록을 저장할 수 없어요. 저장 설정을 확인해 주세요.</p>}
      {screen}
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
