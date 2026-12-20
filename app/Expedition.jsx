import React from 'react';
import { Award, Flag, MapPinned, Star } from 'lucide-react';
import { Icon } from './icons.jsx';
import { questKey, unitArtFor } from './catalog.js';
import { baseXP, campaign, clueFor, nextMission, questXP, regionFor, resolveLevel } from './campaign.js';
import { dispatches } from './content/expedition.js';

export function BaseClues({ unit, records, openQuest }) {
  const collected=unit.quests.filter(q=>records[questKey(unit,q)]?.stage==='confirmed');
  return <div className="base-clues">
    <h3><MapPinned size={18}/> 조사 단서 {collected.length}/{unit.quests.length}</h3>
    {collected.map(q=><button type="button" key={q.id} onClick={()=>openQuest(q)}>
      <Icon name="check" size={16}/> {clueFor(unit,q)}
    </button>)}
    <p>{collected.length===unit.quests.length ? '단원 조사 완료 · '+baseXP+' XP 획득' : '모든 단서를 모으면 단원 조사 보상 '+baseXP+' XP'}</p>
    <a href={'#map/'+regionFor(unit).id}>사건 의뢰서 보기 <Icon name="right" size={17}/></a>
  </div>;
}

export function CaseBrief({ unit, quest, stage, ready, pending, observation }) {
  const file = regionFor(unit);
  const clue = clueFor(unit,quest);
  const step = stage==='confirmed'?3:stage!=='question'||pending?2:ready?1:0;
  return <div className="case-brief">
    <span className="chapter-label">{unit.grade}학년 {unit.term}학기 · {unit.storyTitle}</span>
    <a className="case-contact" href={'#map/'+file.id}>{file.client}의 의뢰 · {file.title} ›</a>
    <h1>{quest.title}</h1>
    {observation ? <p className="field-evidence"><strong>현장 수첩 · {observation.label}</strong>{observation.note}</p>
      : <p className="distress">{dispatches[unit.id].call}</p>}
    <div className="quest-order">
      <div><Flag size={16}/><strong>단서 목표 · {clue}</strong><b>{step===3?'확보 완료':questXP+' XP'}</b></div>
      {step!==3 && <p>{quest.mission}</p>}
      <ol aria-label="퀘스트 진행">
        {['실험하기','근거 설명','단서 보내기'].map((label,i)=><li key={label}
          className={i<step?'done':''} aria-current={step===i?'step':undefined}>
          {i<step?<Icon name="check" size={14}/>:<span>{i+1}</span>}
          {i===2 && step===2 ? pending?'확인 대기':stage==='practice'?'추가 도전':'다시 확인' :label}
        </li>)}
      </ol>
    </div>
  </div>;
}

export function QuestReward({ unit, quest, records, justWon, demo }) {
  const game=campaign(records);
  const count=game.counts[unit.id];
  const lit=count===unit.quests.length;
  const reward=questXP+(lit?baseXP:0);
  const levelUp=justWon && resolveLevel(game.xp-reward).level<game.level;
  const file=regionFor(unit);
  const next=nextMission(records,{unit:unit.id,quest:quest.id},file.bases);
  return <div className="quest-reward">
    <div className={'beacon'+(lit?' fully-lit':'')} aria-hidden="true">
      <img alt="" src={unitArtFor(unit.id)}/>
      <span className="lights">{unit.quests.map(q=>
        <i key={q.id} className={(records[questKey(unit,q)]?.stage==='confirmed'?'on':'')+(justWon&&q===quest?' new-light':'')}/>
      )}</span>
    </div>
    <h2>{!next ? '이 사건의 단서를 모두 찾았어요!' : lit ? '단원 조사 완료!' : '퀘스트 해결!'}</h2>
    <strong><Award size={21}/> {clueFor(unit,quest)} · 단서 {count}/{unit.quests.length}</strong>
    <p>{quest.guide}</p>
    {lit ? <p>{file.client}의 답장 · “{unit.ending}”</p> : <p>{dispatches[unit.id].reply} 남은 단서 {unit.quests.length-count}개!</p>}
    <div className="reward-xp"><Star size={17} fill="currentColor"/>
      {demo?'체험 ':''}{justWon?'+'+reward+' XP':'이미 받은 경험치'} · {levelUp?'레벨 상승! ':''}Lv.{game.level} 과학탐정
    </div>
    {next && (lit
      ? <a className="next-base" href={'#quest/'+questKey(next.unit,next.quest)}>다음 조사 · {next.unit.storyTitle} <Icon name="right" size={16}/></a>
      : <p className="next-dispatch">다음 요청 · {next.quest.title}</p>)}
    {!next && <a className="next-base" href={'#map/'+file.id}>{file.client}의 조사 보고와 엔딩 보기 <Icon name="right" size={16}/></a>}
  </div>;
}
