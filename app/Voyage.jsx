import React, {useEffect, useRef, useState} from 'react';
import {ChevronLeft, Volume2, VolumeX, Settings, Maximize, Minimize, X, Play } from 'lucide-react';
import { FluidControl } from './FluidControl.jsx';
import { regions, nextMission, totalQuests, xpStep, questXP, baseXP } from './campaign.js';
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
const shortcuts=[['home',0,'탐험 지도'],['search',4,'단원 찾기'],['lab',1,'실험실'],['collection',2,'도감'],['report',3,'학습 기록']];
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
      <button type="button" className="player-badge" onClick={settings} aria-label={'탐사 대원 정보 · 레벨 '+game.level+' · '+game.xp+' XP'}>
        <Treasure index={6}/><span className="rank">Lv.{game.level} <em>{game.title}</em></span>
        <b>{game.xp.toLocaleString('ko-KR')} XP</b>
        <progress max={xpStep} value={game.complete?xpStep:game.current}/>
      </button>
      {home?<h1 className="game-logo" id="feature-title"><span>과학</span> 탐사대</h1>:<a className="home-key" href="#home" aria-label="탐험 지도"><Treasure index={0}/><span>탐험 지도</span></a>}
      <div className="coin-tray">
        <button type="button" onClick={settings} aria-label={'발견한 단서 '+game.clues+'개'}><Treasure index={5}/>{game.clues}<small> / {totalQuests}</small></button>
        <a href="#map" aria-label={'복원한 기지 '+game.bases+'곳'}><Treasure index={7}/>{game.bases}<small> / {units.length}</small></a>
      </div>
      {demo&&<button className="mode-toggle" type="button" onClick={exitDemo}>체험 종료</button>}
      <button className="round-key sound-switch" aria-pressed={sound} aria-label="효과음" onClick={toggle}>{sound?<Volume2/>:<VolumeX/>}</button>
      <button className="round-key" aria-label="설정 · 유체 구현 정도" onClick={settings}><Settings/></button>
    </header>
    <dialog ref={dialog} className="captain-log chart" aria-labelledby="config-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
      <div className="log-inner">
        <button className="round-key close-log" aria-label="닫기" onClick={()=>dialog.current.close()}><X/></button>
        <h2 id="config-title">탐사대 본부</h2>
        <div className="stats"><Treasure index={6}/><div><b>Lv.{game.level} {game.title} · {game.xp.toLocaleString('ko-KR')} XP</b>
          <p>{game.complete?'모든 기지를 복원했어요!':'다음 레벨까지 '+game.remaining+' XP'} · 단서 {game.clues}/{totalQuests} · 기지 {game.bases}/{units.length}</p></div></div>
        <p>퀘스트 첫 해결 +{questXP} XP · 기지 복원 +{baseXP} XP</p>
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
  const mission=nextMission(records,last);
  const current=mission?.unit;
  const returning=Boolean(last||game.clues);
  return <div className="world-scene">
    <div className="world-map" role="group" aria-label="탐험 지역">
      <div className="glints" aria-hidden="true">{[12,29,47,51,68,78,92].map((left,i)=>
        <i key={i} style={{left:left+'%',top:[45,63,39,81,44,28,77][i]+'%',animationDelay:(i*-.61)+'s'}}/>)}</div>
      {regions.map((r,i)=>{
        const n=r.bases.filter(u=>game.counts[u.id]===u.quests.length).length;
        const here=r.bases.includes(current);
        const [x,y]=wide[i],[tx,ty]=tall[i];
        return <a key={r.id} href={'#map/'+r.id} style={{'--x':x+'%','--y':y+'%','--tx':tx+'%','--ty':ty+'%'}}
          className={'landmark'+(here?' here':'')+(n===r.bases.length?' lit':'')}
          aria-label={r.semester+' '+r.name+' · 기지 '+n+'/'+r.bases.length+(here?' · 다음 목적지':'')}>
          {here&&<span className="objective" aria-hidden="true"/>}
          <span className="plaque"><small>{r.semester}</small><strong>{r.name}</strong>
            <span className="lights" aria-hidden="true">{r.bases.map(u=><i className={game.counts[u.id]===u.quests.length?'on':''} key={u.id}/>)}</span>
          </span>
        </a>;
      })}
    </div>
    <div className="launch-bar">
      <div className="radio-story">
        <img src="/art/voyage/owl.webp" alt="길잡이 부엉이"/>
        <div><b>{game.complete?'탐험 지도 완성!':returning?'다음 퀘스트':'사라진 탐험 지도'}</b>
          <p>{game.complete?'모든 기지가 빛나고 있어!':returning?mission.quest.title:'폭풍에 꺼진 기지의 불을 밝혀 줘!'}</p></div>
      </div>
      <Dock name="home"/>
      <div className="dispatch">
        {mission?<button className="launch button" type="button" onClick={()=>startQuest(current,mission.quest)}><Play fill="currentColor"/>{returning?'탐험 이어가기':'탐험 시작'}</button>
        :<a className="launch button" href="#collection">탐사 도감 열기</a>}
        {!demo&&<button type="button" className="play-demo" onClick={enterDemo}>체험 모드로 시작</button>}
        {demo&&<span>체험 모드</span>}
      </div>
    </div>
  </div>;
}

export function RegionBoard({records,selected,last,openUnit,startQuest}){
  const active=regions.find(r=>r.id===selected)??regions.find(r=>r.bases.some(u=>u.id===last?.unit))??regions[0];
  const mission=nextMission(records,last,active.bases);
  const i=regions.indexOf(active);
  return <section className="chart region-board">
    <div className="porthole" style={{backgroundPosition:[2,33,64,98,99,66,33,1][i]+'% '+[3,0,2,0,74,85,68,70][i]+'%'}}>
      <div><span>{active.semester}</span><h1>{active.name}</h1><p>{mission?active.goal:'네 기지가 다시 빛나고 있어요!'}</p></div>
    </div>
    <div className="station-menu">
      <div className="voyage-title"><a className="round-key" aria-label="이전 지역" href={'#map/'+regions[(i+7)%8].id}><ChevronLeft/></a>
        <h2>기지 선택</h2><a className="round-key" aria-label="다음 지역" href={'#map/'+regions[(i+1)%8].id}><ChevronLeft style={{transform:'rotate(180deg)'}}/></a></div>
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
      {mission?<button className="button primary" onClick={()=>startQuest(mission.unit,mission.quest)}>다음 퀘스트 · {mission.quest.title}</button>
      :<a className="button primary" href="#home">다른 지역으로</a>}
    </div>
  </section>;
}
