import React, {useRef,useState,useEffect,useLayoutEffect} from 'react'
import {models,observations,record,sources} from '../physics/g5BodyEvidence.js'
import Anatomy from './G5Anatomy.jsx'
import {apparatus} from './g5Anatomy.js'
import './g5Body.css'

const controls={
  digestion:'과자 1장 · 같은 물 · 모형 시간 12칸',
  circulation:'물 40 mL씩 · 10 mL × 3회',
  breathing:'처음 부피 1배 · 아래로 3칸',
  muscles:'처음 100° · 같은 저항 · 위로 5칸',
  excretion:'파란 물 8 · 노란 노폐물 4 · 빨간 혈구 4개',
}
const changeHint={
  digestion:'공이로 누르는 횟수를 바꿔 보세요.',
  circulation:'출구 판막을 첫 기록과 다르게 두세요.',
  breathing:'옆구멍을 첫 기록과 다르게 두세요.',
  muscles:'반대쪽 고리를 당기세요.',
  excretion:'물의 재흡수 비율을 바꿔 보세요.',
}

function setup(q,s){
  const m=models[q], targets=[],labels=[]
  const hit=(id,name,release,move,dx=0,dy=100)=>targets.push({id,name,release,move,dx,dy})
  const label=(x,y,text)=>labels.push({x,y,text})
  switch(q){
    case 'digestion':
      if(s.pour==null){
        if(s.bites.length<3)hit('pestle','공이 내리기',m.openJaw,(a,x,y)=>m.closeJaw(a,y/45))
        label(62,118,'공이 ↓')
        label(128,321,'지퍼백')
        label(345,85,'깔때기')
      }else if(s.pour===1){
        if(!s.strained)hit('sock','스타킹 짜기',m.finishSqueeze,(a,x)=>m.squeeze(a,s.squeeze+Math.abs(x)/42),50)
        label(223,193,!s.strained?'스타킹 ↔':'건더기 →')
        label(208,282,'눈금 그릇')
      }
      break
    case 'breathing':
      if(!s.depth)hit('vent','옆마개',m.toggle)
      hit('membrane','고무막 내리기',m.release,(a,x,y)=>m.pull(a,s.depth+y/38))
      label(314,28,'열린 빨대')
      label(402,134,s.open?'옆구멍 열림':'옆구멍 막힘')
      label(146,293,'고무막 ↓')
      break
    case 'circulation':
      if(!s.sent)hit('valve','출구 판막',m.toggle)
      if(s.phase==='press')hit('pump','압착구 누르기',m.release,(a,x,y)=>m.press(a,s.depth+y/32))
      label(151,55,'압착구 ↓')
      label(343,116,s.phase==='refill'?(s.open?'← 역류':'역류 차단'):s.depth?'배출 →':s.open?'출구 열어 둠':'출구 판막')
      label(142,105,s.phase==='refill'?'유입 →':'입구')
      m.levels(s).forEach((ml,i)=>label(i?378:102,323,Math.round(ml)+' mL'))
      break
    case 'muscles':
      for(const side of [-1,1]){
        const id=side>0?'굽힘':'폄'
        if(!s.depth||s.side===side)hit(id,id+' 고리 당기기',m.release,(a,x,y)=>m.pull(a,side,s.depth-y/54),0,-80)
        label(208+side*111,87,id+' ↑')
      }
      label(391,196,Math.round(m.measure(s).angle)+'°')
      break
    case 'excretion':
      if(s.filter==null)hit('tap','꼭지 열기',m.startFilter,(a,x,y)=>m.turnTap(a,(s.turn??0)+y/34))
      label(89,101,'거름체')
      label(107,172,'꼭지 ↓')
      label(89,266,'비커')
  }
  return {labels,targets}
}

function Scene({trial,q,s,set,title}) {
  const board=setup(q,s)
  const canvas=useRef(),svg=useRef(), view=useRef(), held=useRef()
  const [status,load]=useState('loading')
  useEffect(()=>{
    let active=true
    import('./g5BodyRenderer.js').then(({mount})=>{
      if (!active) return
      view.current=mount(canvas.current,q)
      load('ready')
    }).catch(()=>{if(active)load('error')})
    return ()=>{active=false; view.current?.dispose(); view.current=null}
  },[q])
  useLayoutEffect(()=>{held.current=null},[trial])
  useLayoutEffect(()=>{view.current?.draw(s,svg.current)})
  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse())
  function down(e) {
    const part=board.targets.find(t=>t.id===e.target.dataset.part)
    if (!part || held.current || e.button!==0 || !e.isPrimary) return
    const {x,y}=point(e)
    if(!view.current?.hit(part.id,x,y))return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    held.current={...part,start:point(e),before:s,pointer:e.pointerId}
  }
  function move(e) {
    const p=held.current
    if (!p?.move || p.pointer!==e.pointerId) return
    const {x,y}=point(e)
    set(prev=>p.move(prev,x-p.start.x,y-p.start.y))
  }
  function end(e) {
    const p=held.current
    if (p?.pointer!==e.pointerId) return
    if (e.type==='pointerup') {
      move(e)
      const {x,y}=point(e)
      if(p.move||view.current?.hit(p.id,x,y))set(p.release)
    } else set(p.before)
    held.current=null
  }
  return <>
    <div className="lab-scene-3d body-scene" hidden={status==='error'}>
      <canvas ref={canvas} aria-hidden="true"/>
      <svg ref={svg} key={trial} viewBox="0 0 480 340" aria-label={title} onPointerDown={down} onPointerMove={move}
        onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        {board.labels.map(({x,y,text},i)=><text key={i} x={x} y={y} fill="#244255"
          textAnchor="middle" dominantBaseline="central" fontSize="18">{text}</text>)}
        {board.targets.map(t=><rect key={t.id} data-part={t.id} aria-label={t.name}
          fill="transparent" style={{cursor:t.move?'grab':'pointer'}}><title>{t.name}</title></rect>)}
      </svg>
    </div>
    {status==='error'&&<p>3D를 열 수 없어요. 버튼으로도 실험할 수 있어요.</p>}
    <div className={status==='error'?'':'body-access'}>{board.targets.map(t=>
      <button type="button" key={t.id} onClick={()=>set(a=>t.release(t.move?t.move(a,t.dx,t.dy):a))}>{t.name}</button>)}</div>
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

export default function BodyLab({quest:q,value,change}) {
  const m=models[q], samples=observations(q,value)
  function fresh(first) {
    const start=m.initial()
    return first && m.toggle && !first.open ? m.toggle(start) : start
  }
  const [s,set]=useState(()=>fresh(samples[0]))
  const [trial,restart]=useState(0)
  const [anatomy,show]=useState(false)
  const tick=m.advance??m.step??m.tick
  const running=!anatomy && tick && tick(s,.01)!==s
  useEffect(()=>{
    if (!running) return
    let last=performance.now(), id
    function frame(now) {
      const dt=Math.min(.1,(now-last)/1000)
      last=now
      set(prev=>tick(prev,dt))
      id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
  },[running,tick,trial])
  const result=m.save(s), done=samples.length===2
  const duplicate=result && samples.length===1 && !m.compare(samples[0],result)
  function reset(first=samples[0]) {
    restart(n=>n+1)
    set(fresh(first))
  }
  function log() {
    change(prev=>record(q,prev,result))
    if (!samples.length) reset(result)
  }
  const action=m.actionLabel?.(s) ?? (q==='breathing'&&!s.depth?(s.open?'옆구멍 막기':'옆구멍 열기'):null)
  const [source,url]=sources[q]
  const [tool,link,notes]=apparatus[q]
  const renal=q==='excretion'&&s.time!==null
  const gut=q==='digestion'&&s.time!==null
  return <div className="body-lab">
    <nav className="body-tabs" aria-label="활동 화면">
      <Action aria-pressed={!anatomy} onClick={()=>show(false)}>실험 도구</Action>
      <Action aria-pressed={anatomy} onClick={()=>show(true)}>인체 모형</Action>
    </nav>
    {anatomy?<Anatomy key="explore" q={q} samples={samples}/>:<>
    <div className="body-fixed">{renal?'재흡수 모의 계산':gut?'흡수 모의 계산':'같게 할 조건'} · {controls[q]}</div>
    {gut?<Anatomy key="gut" q={q} gut={s}>
      <div className="body-live">{m.reading(s)}</div>
    </Anatomy>:renal?<Anatomy key="trial" q={q} renal={s} onBladder={()=>set(m.empty)}>
      <div className="body-live">{m.reading(s)}</div>
      {s.time===m.duration&&s.drain==null&&<div className="organ-chips"><Action onClick={()=>set(m.empty)}>방광 비우기</Action></div>}
    </Anatomy>:<Scene trial={trial} q={q} s={s} set={set} title={m.title}/>}
    {q==='excretion'&&s.filter===1&&!renal&&<div className="organ-chips">
      {[-1,.25,1].map((d,i)=><Action key={d} onClick={()=>set(a=>m.simulate(a,d*m.travel))}>{[2,4,6][i]}/8 재흡수</Action>)}
    </div>}
    {!renal&&!gut&&<div className="body-live">모형 눈금 · {m.reading(s)}</div>}
    <p role="status">{duplicate?'같은 결과예요. 이번 관찰을 다시 시작하세요.':done?'두 조건을 기록했어요. 실험 초기화를 누르면 두 기록도 지워져요.':m.hint(s)}
      {samples.length===1 && ' '+changeHint[q]}</p>
    <div className="body-actions">
      {s.strained&&!gut&&<Action onClick={()=>set(m.swallow)}>흡수 모의 계산 시작</Action>}
      {action&&<Action onClick={()=>set(m.pour??m.toggle)}>{action}</Action>}
      <Action onClick={()=>reset()}>이번 관찰 다시</Action>
      <Action disabled={!result||duplicate||done} onClick={log}>결과 기록</Action>
    </div>
    <ol className="air-scale-log">{[0,1].map(i=><li key={i}>{samples[i]?m.describe(samples[i]):'관찰 전'}</li>)}</ol>
    <strong>{m.question}</strong>
    <details><summary>모형 설명과 자료 출처</summary>
      <p>{notes} <a href={link} target="_blank" rel="noreferrer">{tool}</a></p>
      {m.guideItems.slice(1).map(line=><p key={line}>{line}</p>)}
      <p>기관의 역할을 확인한 자료예요. 모형의 수치와 속도는 수업용으로 정했어요.</p>
      <a href={url} target="_blank" rel="noreferrer">{source}</a>
    </details></>}
  </div>
}
