import React, {useEffect, useRef, useState} from 'react';
import {ChevronLeft, Volume2, VolumeX, Settings, Maximize, Minimize, X, Play } from 'lucide-react';
import { FluidControl } from './FluidControl.jsx';
import { regions, resumeCase, evidenceCount, nextMission, totalQuests, xpStep, questXP, baseXP } from './campaign.js';
import { units, unitArtFor } from './catalog.js';

export function Treasure({index}){
  return <i className="treasure" aria-hidden="true" style={{backgroundPosition:(index%4)*100/3+'% '+(index>=4?100:0)+'%'}}/>;
}

let audio;
function ring(notes){
  if(!window.AudioContext)return;
  try {
    audio??=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
    notes.forEach((hz,i)=>{
      const t=audio.currentTime+i*.09,osc=audio.createOscillator(),v=audio.createGain();
      osc.type='sine';osc.frequency.value=hz;
      v.gain.setValueAtTime(.001,t);v.gain.exponentialRampToValueAtTime(.055,t+.012);
      v.gain.exponentialRampToValueAtTime(.001,t+.21);
      osc.connect(v).connect(audio.destination);osc.start(t);osc.stop(t+.22);
    });
  }catch{/* Audio is optional on classroom devices. */}
}
const shortcuts=[['home',0,'사건 지도'],['search',4,'단원 찾기'],['lab',1,'실험실'],['collection',2,'도감'],['report',3,'학습 기록']];
export function Dock({name}){
  return <nav className="voyage-dock" aria-label="주 메뉴">
    {shortcuts.map(([id,index,label])=><a key={id} href={'#'+id} aria-current={name===id?'page':undefined}><Treasure index={index}/><span>{label}</span></a>)}
  </nav>;
}
export function CompassBar({name,game,demo,exitDemo,enterDemo,apiReady,back,location}){
  const dialog=useRef(null),prev=useRef({xp:game.xp,demo});
  const [sound,setSound]=useState(()=>{try{return localStorage.getItem('scienceall.sfx')==='yes';}catch{return false;}});
  const [full,setFull]=useState(Boolean(document.fullscreenElement));
  const [notice,setNotice]=useState('');
  const home=name==='home';
  useEffect(()=>{
    function onClick(e){
      if(sound && e.target.closest('button:not(:disabled),a,summary,.fluid-options label'))ring([590,780]);
    }
    const sync=()=>setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('click',onClick,true);
    return ()=>{document.removeEventListener('click',onClick,true);document.removeEventListener('fullscreenchange',sync);};
  },[sound]);
  useEffect(()=>{
    if(sound&&prev.current.demo===demo&&game.xp>prev.current.xp)ring([523,659,784,1046]);
    prev.current={xp:game.xp,demo};
  },[sound,game.xp,demo]);
  useEffect(()=>{dialog.current?.close();},[location]);
  const settings=()=>dialog.current.showModal();
  const toggle=()=>{
    setSound(!sound);
    if(!sound)ring([660,880]);
    try{localStorage.setItem('scienceall.sfx',sound?'no':'yes');}catch{/* session only */}
  };
  async function toggleFull(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{setNotice('브라우저가 전체 화면을 허용하지 않아요.');}
  }
  return <>
    <header className="compass-bar">
      {!home&&<a className="round-key" href={'#'+back} aria-label="이전 장면"><ChevronLeft/></a>}
      <button type="button" className="player-badge" onClick={settings} aria-label={'과학탐정 정보 · 레벨 '+game.level+' · '+game.xp+' XP'}>
        <Treasure index={6}/><span className="rank">Lv.{game.level} <em>과학탐정</em></span>
        <b>{game.xp.toLocaleString('ko-KR')} XP</b>
        <progress max={xpStep} value={game.complete?xpStep:game.current}/>
      </button>
      {home?<h1 className="game-logo" id="feature-title"><span>과학</span>탐정</h1>:<a className="home-key" href="#home" aria-label="사건 지도"><Treasure index={0}/><span>사건 지도</span></a>}
      <div className="coin-tray">
        <button type="button" onClick={settings} aria-label={'발견한 단서 '+game.clues+'개'}><Treasure index={5}/>{game.clues}<small> / {totalQuests}</small></button>
        <a href="#map" aria-label={'사건 목록 · 조사한 단원 '+game.bases+'개'}><Treasure index={7}/>{game.bases}<small> / {units.length}</small></a>
      </div>
      {demo&&<button className="mode-toggle" type="button" onClick={exitDemo}>체험 종료</button>}
      <button className="round-key sound-switch" aria-pressed={sound} aria-label="효과음" onClick={toggle}>{sound?<Volume2/>:<VolumeX/>}</button>
      <button className="round-key" aria-label="설정 · 유체 구현 정도" onClick={settings}><Settings/></button>
    </header>
    <dialog ref={dialog} className="captain-log chart" aria-labelledby="config-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
      <div className="log-inner">
        <button className="round-key close-log" aria-label="닫기" onClick={()=>dialog.current.close()}><X/></button>
        <h2 id="config-title">과학탐정 사무소</h2>
        <div className="stats"><Treasure index={6}/><div><b>Lv.{game.level} 과학탐정 · {game.xp.toLocaleString('ko-KR')} XP</b>
          <p>{game.complete?'모든 단서를 모았어요!':'다음 레벨까지 '+game.remaining+' XP'} · 단서 {game.clues}/{totalQuests} · 단원 {game.bases}/{units.length}</p></div></div>
        <p>퀘스트 첫 해결 +{questXP} XP · 단원 조사 완료 +{baseXP} XP</p>
        <FluidControl/>
        <div className="lab-actions">
          <button className="button light small" aria-pressed={sound} onClick={toggle}>{sound?<Volume2/>:<VolumeX/>} 효과음 {sound?'켜짐':'꺼짐'}</button>
          {document.fullscreenEnabled&&<button className="button light small" onClick={toggleFull}>{full?<Minimize/>:<Maximize/>} 전체 화면{full?' 해제':''}</button>}
        </div>
        {notice&&<p role="status">{notice}</p>}
        <p>{demo?'체험 모드 · 선택한 답으로 확인해요.':apiReady?'정식 모드 · 실험을 마치면 설명을 분석해요.':'정식 모드 · 답을 이 기기에 저장하고 연결되면 분석해요.'} 체험 경험치와 수첩은 따로 저장해요.</p>
        <button className="button primary" onClick={()=>{dialog.current.close();if(demo)exitDemo();else enterDemo();}}>{demo?'체험 모드 끄기':'체험 모드로 시작'}</button>
        {!home&&<Dock name={name}/>}
      </div>
    </dialog>
  </>;
}

// Coordinates are shorelines, measured independently in each painting.
// The button also covers the corresponding building, above the nameplate.
const wide=[[14,39],[38,31],[61,40],[86,34],[86,73],[61,78],[38,72],[13,72]];
const tall=[[27,21],[73,19],[73,42],[27,42],[27,63],[73,64],[27,84],[73,84]];
export function World({records,game,last,demo,enterDemo,startQuest}){
  const {region,mission}=resumeCase(records,last);
  return <div className="world-scene">
    <div className="world-map" role="group" aria-label="학기별 사건">
      <div className="glints" aria-hidden="true">{[12,29,47,51,68,78,92].map((left,i)=>
        <i key={i} style={{left:left+'%',top:[45,63,39,81,44,28,77][i]+'%',animationDelay:(i*-.61)+'s'}}/>)}</div>
      {regions.map((r,i)=>{
        const n=r.bases.filter(u=>game.counts[u.id]===u.quests.length).length;
        const here=r===region;
        const [x,y]=wide[i],[tx,ty]=tall[i];
        return <a key={r.id} href={'#map/'+r.id} style={{'--x':x+'%','--y':y+'%','--tx':tx+'%','--ty':ty+'%'}}
          className={'landmark'+(here?' here':'')+(n===r.bases.length?' lit':'')}
          aria-label={r.semester+' '+r.title+' · 의뢰인 '+r.client+' · 단원 '+n+'/'+r.bases.length+(here?' · 최근 사건':'')}>
          {here&&<span className="objective" aria-hidden="true"/>}
          <span className="plaque"><small>{r.semester}</small><strong>{r.title}</strong>
            <span className="lights" aria-hidden="true">{r.bases.map(u=><i className={game.counts[u.id]===u.quests.length?'on':''} key={u.id}/>)}</span>
          </span>
        </a>;
      })}
    </div>
    <div className="launch-bar">
      <div className="radio-story">
        <img src="/art/voyage/owl.webp" alt="길잡이 부엉이"/>
        <div><b>{region?region.client+'의 의뢰 · '+region.title:'과학탐정 사무소'}</b>
          <p>{region?mission?.quest.title??'이 사건의 단서를 모두 찾았어요!':'탐정님, 누구를 먼저 도울까요?'}</p></div>
      </div>
      <Dock name="home"/>
      <div className="dispatch">
        {mission?<button className="launch button" type="button" onClick={()=>startQuest(mission.unit,mission.quest)}><Play fill="currentColor"/>조사 이어가기</button>
        :<a className="launch button" href={region?'#map/'+region.id:'#map'}>{region?'조사 보고 보기':'사건 고르기'}</a>}
        {!demo&&<button type="button" className="play-demo" onClick={enterDemo}>체험 모드로 시작</button>}
        {demo&&<span>체험 모드</span>}
      </div>
    </div>
  </div>;
}

function landscape(index, thumbnail = false) {
  const x = [2,33,64,98,99,66,33,1][index];
  const y = (thumbnail ? [17,10,19,13,57,60,55,55] : [3,0,2,0,74,85,68,70])[index];
  return {backgroundPosition: x+'% '+y+'%'};
}

function CaseList({records}){
  return <section className="chart case-list">
    <h1>어떤 사건을 맡을까요?</h1>
    <p>과학탐정에게 도착한 의뢰 8건 · 원하는 학기부터 조사하세요.</p>
    <div className="case-grid">
      {regions.map((r,i)=>{
        const {found,total}=evidenceCount(r,records);
        return <a key={r.id} href={'#map/'+r.id} className="case-letter">
          <small>{r.semester} · {r.name}</small>
          <i aria-hidden="true" className="case-landscape" style={landscape(i,true)}/>
          <strong>{r.title}</strong><span>{r.role} {r.client}</span>
          <progress value={found} max={total} aria-label={r.title+' 단서'}/>
          <b>{found===total?'조사 보고':'의뢰서 열기'} ›</b><small>단서 {found}/{total}</small>
        </a>;
      })}
    </div>
  </section>;
}

export function RegionBoard({records,selected,last,openUnit,startQuest}){
  const active=regions.find(r=>r.id===selected);
  if (!active) return <CaseList records={records}/>;
  const {found,total}=evidenceCount(active,records);
  const mission=nextMission(records,last,active.bases);
  const i=regions.indexOf(active);
  return <section className="chart region-board">
    <div className="porthole" style={landscape(i)}>
      <div><span>{active.semester} · {active.name}</span><h1>{active.title}</h1>
        <span>{active.role} {active.client}의 의뢰</span><p>“{active.request}”</p>
        {!mission&&<div className="case-report"><b>조사 보고 · 단서 수집 완료</b><p>“{active.report}”</p></div>}
      </div>
    </div>
    <div className="station-menu">
      <div className="voyage-title"><a className="button light small" href="#map">사건 목록</a>
        <h2>조사할 단원</h2><b>단서 {found}/{total}</b></div>
      <div className="base-route">
        {active.bases.map((unit,j)=>{
          const n=unit.quests.filter(q=>records[unit.id+'/'+q.id]?.stage==='confirmed').length;
          const done=n===unit.quests.length;
          return <button key={unit.id} className={'base-stop'+(done?' is-lit':'')+(unit===mission?.unit?' next':'')} onClick={()=>openUnit(unit)}>
            <img alt="" src={unitArtFor(unit.id)}/><span><small>{j+1}단원 · {unit.title}</small><strong>{unit.storyTitle}</strong>
            <span className="lights" aria-label={'단서 '+n+'/'+unit.quests.length}>{unit.quests.map((q,index)=><i key={q.id} className={index<n?'on':''}/>)}</span></span>
            {done?<Treasure index={6}/>:<ChevronLeft style={{transform:'rotate(180deg)'}}/>}
          </button>;
        })}
      </div>
      {mission?<button className="button primary" onClick={()=>startQuest(mission.unit,mission.quest)}>조사하기 · {mission.quest.title}</button>
      :<a className="button primary" href="#map">다른 의뢰 살펴보기</a>}
    </div>
  </section>;
}
