import React from 'react';
import { Award, Flag, MapPinned, Radio, Star, Trophy } from 'lucide-react';
import { Icon } from './icons.jsx';
import { questKey, unitArtFor, units } from './catalog.js';
import { baseXP, campaign, clueFor, nextMission, questXP, regionFor, regions, resolveLevel, totalQuests, xpStep } from './campaign.js';
import { dispatches } from './content/expedition.js';

export function PlayerBadge({ game, demo }) {
  return <a href="#map" className="player-badge"
    aria-label={(demo ? '체험 ' : '') + '레벨 ' + game.level + ', 경험치 ' + game.xp + ', 탐험 지도 열기'}>
    <span><Star size={15} fill="currentColor"/> Lv.{game.level}</span>
    <b>{game.xp.toLocaleString('ko-KR')} XP</b>
  </a>;
}

function LevelBar({ game }) {
  return <div className="level-bar">
    <div><span>Lv.{game.level} · {game.title}</span><strong>{game.xp.toLocaleString('ko-KR')} XP</strong></div>
    <progress aria-label="다음 레벨까지 경험치" value={game.complete ? xpStep : game.current} max={xpStep}/>
    <small>{game.complete ? '모든 기지의 불을 켰어요!' : '다음 레벨까지 ' + game.remaining + ' XP'}</small>
  </div>;
}

export function CampaignHero({ game, mission, returning, demo, enterDemo, apiReady, startQuest }) {
  const offline = !demo && apiReady === false;
  return <section className="home-hero expedition-hero" aria-labelledby="feature-title">
    <div className="hero-copy">
      <span className="hero-kicker"><Radio size={18}/> {demo ? '체험 모드 · ' : ''}탐사 본부 무전</span>
      <h1 id="feature-title">{game.complete ? '다시 빛나는 탐험 지도' : '사라진 탐험 지도'}</h1>
      <p>{game.complete ? '모든 기지가 신호를 보내고 있어요. 탐사대장님, 우리가 되찾은 이야기를 만나러 가요!'
        : '폭풍이 지나간 밤, 지도에서 기지의 불빛이 사라졌어요. 실험으로 단서를 모아 ' + units.length + '개 기지의 불을 켜 주세요.'}</p>
      {mission && <div className="dispatch-destination">
        <Flag size={16}/><span>{mission.unit.title} · {mission.quest.title}</span>
      </div>}
      <div className="home-lab-links">
        {mission && <button type="button" className={offline ? 'button alternate' : 'button lime'}
          onClick={() => startQuest(mission.unit, mission.quest)}>
          {returning ? '탐험 이어가기' : '첫 퀘스트 시작'} <Icon name="right" size={20}/>
        </button>}
        {!demo && <button type="button" className={'button play-demo ' + (offline ? 'lime' : 'alternate')}
          aria-describedby="mode-hint" onClick={enterDemo}>체험 모드로 시작</button>}
        <a href="#map">탐험 지도</a>
      </div>
      {!demo && <small id="mode-hint" className="campaign-mode">
        {offline ? '정식 모드에서는 답을 저장하고 연결 후 분석해요. 체험 모드에서 해결하면 체험용 경험치를 바로 받아요.'
          : '체험 모드에서는 선택한 답으로 퀘스트를 확인해요. 경험치와 수첩은 학습 기록과 따로 저장해요.'}
      </small>}
    </div>
    <a className="hero-progress" href="#map">
      <span className="beacon"><MapPinned size={20}/> 기지 복원 <b>{game.bases} / {units.length}</b></span>
      <LevelBar game={game}/>
    </a>
  </section>;
}

function Terrain() {
  return <svg className="world-terrain" viewBox="0 0 800 370" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id="ocean-grid" width="36" height="36" patternUnits="userSpaceOnUse">
        <path d="M0 36V0H36" fill="none" stroke="#97e0f6" strokeWidth="1" opacity=".2"/>
      </pattern>
      <path id="land-1" d="M-17 89Q-4 30 94 36T245 59Q309 19 372 50T489 69Q514 112 431 163T270 157Q202 185 158 153T-17 186Z"/>
      <path id="land-2" d="M806 29Q732 48 677 29T535 107Q532 157 607 171T579 229Q501 188 499 263T685 329Q743 298 804 351Z"/>
      <path id="land-3" d="M20 391Q8 319 49 273T205 248Q276 215 326 245T450 266Q515 306 441 368Z"/>
    </defs>
    <rect width="800" height="370" fill="url(#ocean-grid)"/>
    {['land-1','land-2','land-3'].map(id => <g key={id}>
      <use href={'#'+id} fill="#275775" stroke="#427595" strokeWidth="22" opacity=".45"/>
      <use href={'#'+id} fill="#295773" stroke="#5a9da7" strokeWidth="2"/>
    </g>)}
    <path d="M100 92C184 16 220 172 300 92S435 30 500 92S623 156 700 92Q795 182 700 278C637 357 579 216 500 278S362 336 300 278S166 206 100 278"
      fill="none" stroke="#d9edfc" opacity=".84" strokeWidth="3" strokeDasharray="6 8" strokeLinecap="round"/>
  </svg>;
}

export function ExpeditionMap({ records, demo, selected, last, openUnit, startQuest }) {
  const game = campaign(records);
  const current = units.find(u => u.id === last?.unit);
  const active = regions.find(r => r.id === selected) ?? (current && regionFor(current)) ?? regions[0];
  const restored = region => region.bases.filter(u => game.counts[u.id] === u.quests.length).length;
  const route = nextMission(records,last,active.bases);
  return <div className="campaign-page">
    <section className="campaign-summary">
      <div>
        <span className="chapter-label">{demo ? '체험 모드 · ' : ''}과학 탐사대 · 단서 {game.clues} / {totalQuests}</span>
        <h1>{game.complete ? '모든 기지에서 신호가 왔어요!' : '탐험 지도'}</h1>
        <p>{game.complete ? '산마루에서 미래 도시까지 모든 불빛이 하나의 지도를 완성했어요.' :
          '원하는 지역을 누르세요. 단서를 모두 모은 기지에는 불이 켜져요.'}</p>
      </div>
      <LevelBar game={game}/>
    </section>
    <div className="world-map" aria-label="탐험 지역" role="group">
      <Terrain/>
      {regions.map((region,i) => {
        const count = restored(region);
        const done = count === region.bases.length;
        return <a href={'#map/'+region.id} key={region.id}
          style={{gridRow: i<4?1:2,gridColumn:i<4?i+1:8-i}}
          className={done ? 'region is-lit' : 'region'}
          aria-label={region.semester+' '+region.name+' 기지 '+count+'개 복원'}
          aria-current={active === region ? 'location' : undefined}>
          <span><Icon name={done ? 'check' : region.icon} size={22}/></span>
          <strong>{region.name}</strong>
          <small>{region.id} · {count}/{region.bases.length}</small>
        </a>;
      })}
    </div>
    <section className="region-detail" aria-live="polite">
      <div className="section-title">
        <div><h2>{active.semester} · {active.name}</h2>
          <p>{route ? active.goal : game.complete ? '탐사대장님, 어느 기지든 돌아가 다시 탐험할 수 있어요.' : '이 지역의 기지를 모두 복원했어요. 다른 지역에도 신호를 보내세요.'}</p>
        </div>
        {route && <button type="button" className="button primary small" onClick={()=>startQuest(route.unit,route.quest)}>
          다음 퀘스트 <Icon name="right" size={17}/>
        </button>}
      </div>
      <div className="base-grid">
        {active.bases.map(unit=>{
          const n=game.counts[unit.id], done=n===unit.quests.length;
          return <button className={'base-stop'+(done?' is-lit':'')} key={unit.id} type="button" onClick={()=>openUnit(unit)}>
            <img src={unitArtFor(unit.id)} alt="" width="56" height="56"/>
            <span><strong>{unit.storyTitle}</strong><small>{unit.title} · 단서 {n}/{unit.quests.length}</small></span>
            {done?<Trophy size={21} aria-label="복원 완료"/>:<Icon name="right"/>}
          </button>;
        })}
      </div>
    </section>
    <p className="campaign-guide">퀘스트를 처음 해결하면 {questXP} XP, 기지 하나를 복원하면 {baseXP} XP를 더 받아요. {xpStep} XP마다 한 레벨씩 올라요. 다시 도전해도 얻은 경험치는 그대로예요.</p>
  </div>;
}

export function BaseClues({ unit, records, openQuest }) {
  const collected=unit.quests.filter(q=>records[questKey(unit,q)]?.stage==='confirmed');
  return <div className="base-clues">
    <h3><MapPinned size={18}/> 기지 단서 {collected.length}/{unit.quests.length}</h3>
    {collected.map(q=><button type="button" key={q.id} onClick={()=>openQuest(q)}>
      <Icon name="check" size={16}/> {clueFor(unit,q)}
    </button>)}
    <p>{collected.length===unit.quests.length ? '기지 복원 완료 · '+baseXP+' XP 획득' : '모든 단서를 모으면 기지 복원 보상 '+baseXP+' XP'}</p>
    <a href={'#map/'+regionFor(unit).id}>탐험 지도에서 보기 <Icon name="right" size={17}/></a>
  </div>;
}

export function CaseBrief({ unit, quest, stage, ready, pending }) {
  const clue = clueFor(unit,quest);
  const step = stage==='confirmed'?3:stage!=='question'||pending?2:ready?1:0;
  return <div className="case-brief">
    <span className="chapter-label">{unit.grade}학년 {unit.term}학기 · {unit.storyTitle}</span>
    <h1>{quest.title}</h1>
    <p>{dispatches[unit.id].call}</p>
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
  const next=nextMission(records,{unit:unit.id,quest:quest.id});
  return <div className="quest-reward">
    <h2>{game.complete ? '탐험 지도 완성!' : lit ? '기지 복원 완료!' : '퀘스트 해결!'}</h2>
    <strong><Award size={21}/> {clueFor(unit,quest)} · 단서 {count}/{unit.quests.length}</strong>
    <p>{quest.guide}</p>
    {lit ? <p>{unit.ending}</p> : <p>{dispatches[unit.id].reply} 남은 단서 {unit.quests.length-count}개!</p>}
    <div className="reward-xp"><Star size={17} fill="currentColor"/>
      {demo?'체험 ':''}{justWon?'+'+reward+' XP':'이미 받은 경험치'} · {levelUp?'레벨 상승! ':''}Lv.{game.level} {game.title}
    </div>
    {next && (lit
      ? <a className="next-base" href={'#quest/'+questKey(next.unit,next.quest)}>다음 기지로 · {next.unit.storyTitle} <Icon name="right" size={16}/></a>
      : <p className="next-dispatch">다음 요청 · {next.quest.title}</p>)}
    {game.complete && <a className="next-base" href="#map">완성한 지도 보기 <Icon name="right" size={16}/></a>}
  </div>;
}
