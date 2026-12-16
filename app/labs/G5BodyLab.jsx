import { wheelStroke } from '../physics/toolStroke.js'
import React,{useRef,useState,useEffect,useLayoutEffect,useMemo,useCallback} from 'react'
import {models,archived,observations,record,sources,start,act,sample,clamp} from '../physics/g5BodyEvidence.js'
import Anatomy from './G5Anatomy.jsx'
import {apparatus,limits} from './g5Anatomy.js'
import {gestures} from './bodyGestures.js'
import {useBodyClock} from './useBodyClock.js'
import './g5Body.css'

function setup(q,s){
  const targets=[],labels=[]
  const hit=(id,name,move,release)=>targets.push({id,name,move,release})
  const label=(x,y,text)=>labels.push({x,y,text})
  switch(q){
    case 'digestion':
      if(s.drop<1){
        if(!s.bag&&!s.drop)hit('pestle','공이',(x,y)=>[(75+s.x+x)/150,s.jaw+y/43],a=>act(q,a,'pestle',(75+a.x)/150,0))
        hit('zip','지퍼',(x,y)=>[s.zip+(s.bag>.5?y/78:x/144)])
        hit('carry','봉지 손잡이',(x,y)=>[s.bag+(x*148-y*154)/(148**2+154**2)])
        if(!s.bag)label(128,321,'봉지 ↗')
      }
      hit('cup','물컵',(x,y)=>[s.cup+x/278,s.tilt+y/68])
      hit('sock','스타킹',x=>[Math.abs(x)/36],a=>act(q,a,'sock',0))
      label(218,19,models[q].aligned(s)?'물컵 · 입구 위':'물컵 ↔ ↓')
      if(!s.bag&&!s.drop)label(232,198,'지퍼 →')
      if(!s.drop&&!s.bag)label(173,95,'공이 ↓')
      if(s.bag>.5&&s.drop<1&&!s.zip)label(410,71,'지퍼 ↓')
      if(s.drop===1){
        label(225,233,'스타킹 ↔')
        label(430,127,'깔때기')
      }
      break
    case 'breathing':
      hit('vent','옆마개',x=>[s.vent+x/29])
      hit('membrane','고무막',(x,y)=>[s.depth+y/38])
      label(314,28,'열린 빨대')
      label(399,129,'옆마개 ↔')
      label(146,293,'고무막 ↕')
      break
    case 'circulation':
      hit('valve','출구 덮개',null,a=>act(q,a,'valve'))
      hit('pump','압착구',(x,y)=>[s.depth+y/32],a=>act(q,a,'release'))
      label(151,55,'압착구 ↕')
      label(343,116,s.open?'출구 벌림':'출구 덮개')
      label(142,105,'입구')
      models[q].levels(s).forEach((ml,i)=>label(i?378:102,323,ml.toFixed(1)+' mL'))
      break
    case 'muscles':{
      for(const id of ['폄','굽힘']){
        hit(id,id+' 고리',(x,y)=>[s[id]-y/54])
        label(id==='폄'?97:319,87,id+' ↕')
      }
      const a=models[q].measure(s).angle*Math.PI/180
      hit('load','추',(x,y)=>[s.load+(x*Math.sin(a)-y*Math.cos(a)/.984)/82])
      label(397,197,'파란 추')
      break
    }
    case 'excretion':
      hit('tap','꼭지',(x,y)=>[s.turn+y/66])
      models[q].groups.forEach((id,i)=>
        models[q].gathered(s,i)&&hit(id,id.replace("포도당","영양소"),x=>[s.sort[i]+x/300],a=>act(q,a,id,Math.round(a.sort[i]*2)/2)))
      label(89,101,'① 거름체')
      label(107,172,'꼭지 ↕')
      label(70,226,'← 혈액')
      label(220,226,'② 옮기기')
      label(370,226,'오줌 →')
  }
  return {labels,targets}
}

const views={
  muscles:[['각도 눈금',218,185,1.54],['추와 실',232,146,2]],
  digestion:[['과자 봉지',133,222,1.8],['거름망',333,221,1.6]],
  breathing:[['공기 통로',254,108,1.65],['고무막',234,254,1.84]],
  circulation:[['덮개',264,157,2.4],['물 높이',240,223,1.12]],
  excretion:[['거름체',220,126,1.62],['가운데 컵',220,289,2.54]]
}

// Keep the caption at its anchor, but not magnified with the glassware.
// When its anchor exits the field, hide the whole label, never a fragment.
function projectLabels(svg,{x,y,z}){
  for(const text of svg.querySelectorAll('text')){
    const tx=Number(text.getAttribute('x')),ty=Number(text.getAttribute('y'))
    const px=480*x+tx*z,py=340*y+ty*z
    const visible=px>=0&&px<=480&&py>=0&&py<=340
    text.style.visibility=visible?'visible':'hidden'
    if(!visible)continue
    const halfWidth=7+text.textContent.length*10
    const a=Math.max(halfWidth,Math.min(480-halfWidth,px))
    const b=Math.max(17,Math.min(323,py))
    text.setAttribute('transform','translate('+((a-480*x)/z)+' '+((b-340*y)/z)+') scale('+(1/z)+') translate('+(-tx)+' '+(-ty)+')')
  }
}

function Scene({trial,q,s,set,busy}) {
  const lens=useRef({x:0,y:0,z:1})
  const board=setup(q,s)
  const frame=useRef(),canvas=useRef(),svg=useRef(),view=useRef(),input=useRef(),latest=useRef()
  latest.current={board,s,trial}
  const [status,load]=useState('loading')
  useEffect(()=>{
    let active=true
    import('./g5BodyRenderer.js').then(({mount})=>{
      if (!active) return
      view.current=mount(canvas.current,q)
      input.current=gestures(frame.current,{
        view(z,x,y){
          if(!svg.current||!view.current)return
          svg.current.style.transform='translate('+100*x+'%, '+100*y+'%) scale('+z+')'
          lens.current={x,y,z}
          projectLabels(svg.current,lens.current)
          view.current.view(z,x,y)
          frame.current.dataset.zoom=String(z)
        },
        begin(p){
          const {board,s,trial}=latest.current
          const id=view.current.pick(board.targets.map(t=>t.id),p.x,p.y)
          const t=board.targets.find(t=>t.id===id)
          if(!t)return
          busy(true)
          if(id==='pump')set(a=>act(q,a,id,s.depth))
        if(id==='pestle'){
          let frameId=0, lastY=p.y
          const stop=()=>{cancelAnimationFrame(frameId);frameId=0}
          const apply=(v,d)=>set(a=>act(q,a,id,v??(75+a.x)/150,Math.min(1,Math.max(0,a.jaw+d))))
          return {
            move(b){
              const dy=(b.y-lastY)*340/43
              lastY=b.y
              if(dy)stop()
              apply((75+s.x+(b.x-p.x)*480)/150,dy)
            },
            wheel(e){
              const stroke=wheelStroke(e)
              if(!stroke)return
              stop()
              const start=performance.now(),duration=240-110*stroke.effort
              let previous=0
              const tick=now=>{
                const fraction=Math.max(previous,Math.min(1,(now-start)/duration))
                if(fraction>previous)apply(null,-stroke.direction*(fraction-previous))
                previous=fraction
                if(fraction<1)frameId=requestAnimationFrame(tick)
              }
              frameId=requestAnimationFrame(tick)
            },
            end(){stop();busy(false);set(t.release)},
            cancel(){stop();busy(false);if(latest.current.trial===trial)set(s)}
          }
        }
          return {
            move(b){
              if(t.move)set(a=>act(q,a,id,...t.move((b.x-p.x)*480,(b.y-p.y)*340)))
            },
            end(moved,b){
              busy(false)
              if(t.release&&(t.move||!moved&&view.current.pick([id],b.x,b.y)===id))set(t.release)
            },
            cancel(){busy(false);if(latest.current.trial===trial)set(s)}
          }
        }
      })
      load('ready')
    }).catch(()=>{if(active)load('error')})
    return ()=>{active=false;input.current?.dispose();view.current?.dispose();view.current=null}
  },[q,set,busy])
  useLayoutEffect(()=>{input.current?.reset()},[trial])
  useLayoutEffect(()=>{
    if(!svg.current)return
    projectLabels(svg.current,lens.current)
    view.current?.draw(s,svg.current)
  })
  return <>
    <div ref={frame} className="lab-scene-3d body-scene" hidden={status==='error'}>
      <canvas ref={canvas} aria-hidden="true"/>
      <svg ref={svg} viewBox="0 0 480 340" aria-label={models[q].title}>
        {board.labels.map(({x,y,text},i)=><text key={i} x={x} y={y} fill="#244255"
          textAnchor="middle" dominantBaseline="central" fontSize="18">{text}</text>)}
        {board.targets.map(t=><rect key={t.id} data-part={t.id} aria-label={t.name}
          fill="transparent" style={{cursor:t.move?'grab':'pointer'}}><title>{t.name}</title></rect>)}
      </svg>
    </div>
    {status==='ready'&&<div className="body-optics" aria-label="관찰 위치">
      {views[q].map(([name,x,y,z])=><button type="button" key={name} onClick={()=>input.current?.frame(x/480,y/340,z)}>{name}</button>)}
      <button type="button" onClick={()=>input.current?.reset()}>시점 초기화</button>
    </div>}
    {status==='error'&&<p>3D를 열 수 없어요. 아래 눈금으로 실험해 보세요.</p>}
    <div key={trial} onFocus={e=>{e.currentTarget.dataset.open="true"}} className={status==='error'?'':'body-access'}>{board.targets.map(t=>t.move?
      <label key={t.id}>{t.name}{t.move(0,0).map((v,i)=><input key={i} type="range" min="0" max="1" step=".01"
        aria-label={t.name+(i?' 누르기 또는 기울이기':' 위치')} value={t.id==='sock'?s.squeeze:clamp(v)}
        onChange={e=>{const args=t.move(0,0);args[i]=+e.target.value;set(a=>act(q,a,t.id,...args))}}/> )}
      {t.release&&<button type="button" onClick={()=>set(t.release)}>놓기</button>}</label>:
      <button type="button" key={t.id} onClick={()=>set(t.release)}>{t.name}</button>)}</div>
  </>
}

// Chrome can omit the compatibility click just after a touch drag. Activate
// on touch release inside the button, and ignore the corresponding click.
function Action({onClick,disabled,children,...attrs}) {
  function touch(e) {
    if (disabled || !e.isPrimary || e.pointerType!=='touch') return
    const r=e.currentTarget.getBoundingClientRect()
    if (e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom)
      onClick()
  }
  return <button type="button" {...attrs} disabled={disabled} onPointerUp={touch} onClick={e=>{
    if (e.nativeEvent.pointerType!=='touch' && !e.nativeEvent.sourceCapabilities?.firesTouchEvents)
      onClick()
  }}>{children}</button>
}

// Keep the original trace labels and readings for saved-trial replay.
const bodyReading=text=>text.replaceAll('포도당','영양소').replace(/ · 바깥 [+\d.-]+ atm/,'')
const options={
  digestion:['그대로','가루 1 g 이상'],
  circulation:['역류 차단','출구 벌림'],
  breathing:['옆마개 닫힘','옆마개 열림'],
  muscles:['폄','굽힘'],
  excretion:['물 5개 회수','물 7개 회수']
}
function clue(q,s,m){
  if(!s.trace)return '기록할 수 있는 관찰 시간을 넘겼어요. 이번 관찰 다시를 눌러요.'
  switch(q){
    case 'muscles':
      if(s.load)return '파란 추를 축으로 밀어 42칸에 맞춰요.'
      if(s.굽힘&&s.폄)return '두 고리가 함께 올라갔어요. 하나를 맨 아래로 내려요.'
      return '고리 하나를 위로 끝까지 끌어요.'
    case 'digestion':
      if(s.spill)return '흘린 물이 있어요. 이번 관찰 다시를 눌러요.'
      if(s.early)return '물부터 부었어요. 비교할 때는 이번 관찰 다시를 눌러 과자를 먼저 부어요.'
      if(s.drop<1){
        if(!s.drop&&!s.bag&&!s.zip)return '공이로 부수거나 그대로 두고 노란 지퍼를 오른쪽으로 열어요.'
        if(s.zip<=.75)return s.bag>.5?'들어 올린 봉지의 노란 지퍼를 아래로 열어요.':'노란 지퍼를 끝까지 오른쪽으로 열어요.'
        if(s.bag<=.88)return '주황 손잡이를 깔때기 쪽으로 올려 과자를 부어요.'
        return '과자가 떨어지고 있어요.'
      }
      if(m.fine(s)>0&&m.fine(s)<1)return '가루가 1 g보다 적어요. 이번 관찰 다시를 누르고 조금 더 눌러요.'
      if(s.water)return m.aligned(s)?'물컵을 아래로 끌어 물을 부어요.':'물컵의 오른쪽 끝을 깔때기 위로 옮겨요.'
      return '스타킹을 옆으로 당겨 물을 짜요.'
    case 'breathing':
      if(s.dirty)return '막을 당긴 뒤 옆구멍이 바뀌었어요. 비교하려면 이번 관찰 다시를 눌러요.'
      if(s.vent>0&&s.vent<1)return '옆마개를 끝까지 밀거나 당겨요.'
      return s.depth<1?'아래 고무막의 노란 손잡이를 끝까지 내려요.':'공기 흐름이 멎을 때까지 기다려요.'
    case 'circulation':
      if(s.dirty||s.sent>10.00001||s.sent>0&&!s.depth&&s.peak<1)return '한 번의 완전한 압착만 비교해요. 이번 관찰 다시를 눌러요.'
      return s.returning&&s.depth?'압착구가 돌아오고 있어요.':'덮개를 정하고 압착구를 아래 끝까지 눌렀다 놓아요.'
    case 'excretion':{
      if(m.counts(s)[3]<12)return s.turn<=.6?'노란 꼭지를 아래로 더 끌어요. 모인 줄은 먼저 옮길 수 있어요.':'모인 줄부터 좌우로 옮겨요.'
      if(m.collected(s,0).sugar<2||m.collected(s,1).waste<2)return '초록은 왼쪽 혈액 컵, 노랑은 오른쪽 오줌 컵에 옮겨요.'
      return '파란색 물을 왼쪽에 5개 또는 7개, 나머지는 오른쪽에 옮겨요.'
    }
  }
}

export default function BodyLab({quest:q,value,change}) {
  const notebook=useRef(null)
  const m=models[q],samples=useMemo(()=>observations(q,value),[q,value])
  const [s,set]=useState(()=>start(q)),[held,busy]=useState(false)
  const [trial,restart]=useState(0),[anatomy,show]=useState(false)
  const tick=useCallback((s,n)=>act(q,s,'t',n),[q])
  useBodyClock(!anatomy&&!!m.step&&m.step(s,1/60)!==s,set,tick)
  const result=sample(q,s),done=samples.length===2,duplicate=result&&samples[0]?.condition===result.condition
  function reset(){restart(n=>n+1);set(start(q))}
  function log(){
    change(prev=>record(q,prev,result))
    if(!samples.length)reset()
  }
  const [source,url]=sources[q],[tool,link,notes]=apparatus[q]
  return <div className="body-lab">
    <nav className="body-tabs" aria-label="활동 화면">
      <Action aria-pressed={!anatomy} onClick={()=>show(false)}>실험 도구</Action>
      <Action aria-pressed={anatomy} onClick={()=>show(true)}>인체 모형</Action>
    </nav>
    {anatomy?<Anatomy q={q} notebook={notebook}/>:<>
      <div className="body-clues"><strong>단서 {samples.length}/2</strong>
        {options[q].map((name,i)=>{
          const has=samples.some(o=>o.condition===i)
          return <span key={name} data-found={has}>{has?'✓ ':''}{name}</span>
        })}
      </div>
      <div className="body-fixed">{m.guideItems[q==='excretion'&&m.counts(s)[3]===12?1:0]}</div>
      <p>{limits[q]}</p>
      <Scene trial={trial} q={q} s={s} set={set} busy={busy}/>
      <div className="body-live">모형 눈금 · {bodyReading(m.reading(s))}</div>
      <small>{q==='digestion'&&'공이를 잡고 휠을 아래로 굴려 내리치고 위로 굴려 올려요. '}빈 곳에서 휠·두 손가락으로 확대해요. 빈 곳을 끌어 이동하고 Esc로 잡은 동작을 취소해요.</small>
      <p><b>비교 기록</b> · {m.goal}</p>
      <p role="status" className="body-next">{archived(samples[0])?'이전 도구로 남긴 기록이에요. 새 도구로 비교하려면 실험 초기화를 눌러요.':done?'두 단서를 모았어요. 결과를 비교하고 까닭을 설명해요.':duplicate?'이미 기록한 조건이에요. 다른 조건을 살펴보세요.':result?held?'손을 놓으면 기록할 수 있어요.':'관찰을 마쳤어요. 결과를 기록하세요.':clue(q,s,m)}</p>
      <div className="body-actions">
        <Action onClick={reset}>이번 관찰 다시</Action>
        <Action disabled={held||archived(samples[0])||!result||duplicate||done} onClick={log}>결과 기록</Action>
      </div>
      <ol className="air-scale-log">{[0,1].map(i=><li key={i}>{bodyReading(samples[i]?.text??'관찰 전')}</li>)}</ol>
    </>}
    <details><summary>모형 설명과 자료 출처</summary>
      <p>{notes} <a href={link} target="_blank" rel="noreferrer">{tool}</a></p>
      <p>{m.guideItems[1]}</p>
      <p>기관의 역할을 확인한 자료예요. 수치와 시간은 수업용 모형의 계산값이에요. 사람의 건강 상태를 판단할 수 없어요.</p>
      {q==='excretion'&&<p><a href="https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works" target="_blank" rel="noreferrer">NIDDK · 배설 기관</a></p>}
      <a href={url} target="_blank" rel="noreferrer">{source}</a>
    </details>
  </div>
}
