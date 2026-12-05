import React, {useRef,useState,useEffect,useLayoutEffect} from 'react'
import {models,observations,record,sources} from '../physics/g5BodyEvidence.js'
import {diagram} from './g5BodyScene.js'
import {draw as digestion} from './g5BodyDigestion.js'
import {draw as circulation} from './g5BodyCirculation.js'
import {draw as breathing} from './g5BodyBreathing.js'
import {draw as excretion} from './g5BodyExcretion.js'
import {draw as muscles} from './g5BodyMuscles.js'
import './g5Body.css'

const draw={digestion,circulation,breathing,excretion,muscles}
const controls={
  digestion:'녹말 12칸 · 삼킨 뒤 12초',
  circulation:'물 40 mL씩 · 10 mL × 3회',
  breathing:'처음 부피 1배 · 아래로 3칸',
  muscles:'처음 100° · 같은 용수철 · 위로 5칸',
  excretion:'파란 물 8 · 노란 노폐물 4 · 빨간 혈구 4개',
}
const changeHint={
  digestion:'첫 기록과 씹는 횟수를 다르게 해 보세요.',
  circulation:'출구 판막을 첫 기록과 다르게 두세요.',
  breathing:'옆구멍을 첫 기록과 다르게 두세요.',
  muscles:'첫 기록과 반대쪽 근육을 당기세요.',
  excretion:'돌아온 물의 양이 달라지도록 덮개를 반대쪽 끝까지 미세요.',
}

function Scene({trial,board,s,set,title}) {
  const canvas=useRef(), view=useRef(), held=useRef()
  const [flat,setFlat]=useState(true)
  useEffect(()=>{
    let active=true
    import('./g5BodyRenderer.js').then(({mount})=>{
      if (!active) return
      view.current=mount(canvas.current)
      setFlat(false)
    }).catch(()=>{ /* Keep the interactive flat diagram when WebGL is unavailable. */ })
    return ()=>{active=false; view.current?.dispose(); view.current=null}
  },[])
  useLayoutEffect(()=>{held.current=null},[trial])
  useLayoutEffect(()=>{view.current?.draw(board.shapes)})
  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse())
  function down(e) {
    const part=board.targets.find(t=>t.id===e.target.dataset.part)
    if (!part || held.current || e.button!==0 || !e.isPrimary) return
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
      set(p.release)
    } else set(p.before)
    held.current=null
  }
  return <div className="lab-scene-3d body-scene">
    <canvas ref={canvas} aria-hidden="true"/>
    <svg key={trial} viewBox="0 0 480 340" aria-label={title} onPointerDown={down} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      {flat && [...board.shapes].sort((a,b)=>a.layer-b.layer).map(({kind,x,y,color,w,h,angle},i)=>{
        const props={fill:color,transform:`translate(${x} ${y}) rotate(${angle*180/Math.PI})`}
        return kind==='oval'?<ellipse key={i} {...props} rx={w/2} ry={h/2}/>
          :<rect key={i} {...props} x={-w/2} y={-h/2} width={w} height={h} rx={3}/>
      })}
      {board.labels.map(({x,y,size,color,text},i)=><text key={i} x={x} y={y} fill={color}
        textAnchor="middle" dominantBaseline="central" fontSize={size}>{text}</text>)}
      {board.targets.map(t=><rect key={t.id} data-part={t.id} aria-label={t.name}
        x={t.x-t.w/2} y={t.y-t.h/2} width={t.w} height={t.h} fill="transparent"
        style={{cursor:t.move?'grab':'pointer'}}><title>{t.name}</title></rect>)}
    </svg>
  </div>
}

// Chrome can omit the compatibility click just after a touch drag. Activate
// on touch release inside the button, and ignore the corresponding click.
function Action({onClick,disabled,children}) {
  function touch(e) {
    if (disabled || !e.isPrimary || e.pointerType!=='touch') return
    const r=e.currentTarget.getBoundingClientRect()
    if (e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom)
      onClick()
  }
  return <button type="button" disabled={disabled} onPointerUp={touch} onClick={e=>{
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
  const tick=m.advance??m.step??m.tick
  const running=tick && tick(s,.01)!==s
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
  const board=diagram()
  draw[q](board,s)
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
  return <div className="body-lab">
    <div className="body-fixed">같게 할 조건 · {controls[q]}</div>
    <Scene trial={trial} board={board} s={s} set={set} title={m.title}/>
    <div className="body-live">모형 눈금 · {m.reading(s)}</div>
    <p role="status">{duplicate?'같은 결과예요. 이번 관찰을 다시 시작하세요.':done?'두 조건을 기록했어요. 실험 초기화를 누르면 두 기록도 지워져요.':m.hint(s)}
      {samples.length===1 && ' '+changeHint[q]}</p>
    <div className="body-actions">
      {action&&<Action onClick={()=>set(m.swallow??m.toggle)}>{action}</Action>}
      <Action onClick={()=>reset()}>이번 관찰 다시</Action>
      <Action disabled={!result||duplicate||done} onClick={log}>결과 기록</Action>
    </div>
    <ol className="air-scale-log">{[0,1].map(i=><li key={i}>{samples[i]?m.describe(samples[i]):'관찰 전'}</li>)}</ol>
    <strong>{m.question}</strong>
    <details><summary>모형 설명과 자료 출처</summary>
      {m.guideItems.slice(1).map(line=><p key={line}>{line}</p>)}
      <p>기관의 역할을 확인한 자료예요. 모형의 수치와 속도는 수업용으로 정했어요.</p>
      <a href={url} target="_blank" rel="noreferrer">{source}</a>
    </details>
  </div>
}
