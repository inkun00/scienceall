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
        hit('bag','지퍼',(x)=>[s.bag+x/144])
        label(93,39,'공이 ↔ ↓')
        label(348,85,'깔때기')
        label(164,321,'지퍼 →')
      }else{
        hit('cup','물컵',(x,y)=>[s.cup+x/278,s.tilt+y/68])
        hit('sock','스타킹',x=>[Math.abs(x)/36],a=>act(q,a,'sock',0))
        label(115,195,'물컵 ↔ 기울이기 ↓')
        label(204,233,'스타킹 ↔')
        label(432,48,models[q].aligned(s)?'입구 위':'입구 밖')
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
      hit('valve','출구 판막',null,a=>act(q,a,'valve'))
      hit('pump','압착구',(x,y)=>[s.depth+y/32],a=>act(q,a,'release'))
      label(151,55,'압착구 ↕')
      label(343,116,s.open?'출구 벌림':'출구 판막')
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
      if(models[q].counts(s)[3]===12)models[q].groups.forEach((id,i)=>
        hit(id,id,x=>[s.sort[i]+x/300],a=>act(q,a,id,Math.round(a.sort[i]*2)/2)))
      label(89,101,'① 거름체')
      label(107,172,'꼭지 ↕')
      label(70,226,'← 혈액')
      label(220,226,'② 옮기기')
      label(370,226,'오줌 →')
  }
  return {labels,targets}
}

function Scene({trial,q,s,set,busy}) {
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
          for(const el of [canvas.current,svg.current])el.style.transform='translate('+100*x+'%, '+100*y+'%) scale('+z+')'
        },
        begin(p){
          const {board,s,trial}=latest.current
          const id=view.current.pick(board.targets.map(t=>t.id),p.x,p.y)
          const t=board.targets.find(t=>t.id===id)
          if(!t)return
          busy(true)
          if(id==='pump')set(a=>act(q,a,id,s.depth))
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
  useLayoutEffect(()=>{view.current?.draw(s,svg.current)})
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

export default function BodyLab({quest:q,value,change}) {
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
    {anatomy?<Anatomy q={q}/>:<>
      <div className="body-fixed">{m.guideItems[q==='excretion'&&m.counts(s)[3]===12?1:0]}</div>
      <p>{limits[q]}</p>
      <Scene trial={trial} q={q} s={s} set={set} busy={busy}/>
      <div className="body-live">모형 눈금 · {m.reading(s)}</div>
      <small>휠·두 손가락으로 확대, 확대 후 빈 곳을 끌어 이동해요.</small>
      <p><b>비교 기록</b> · {m.goal}</p>
      <p role="status">{archived(samples[0])?'이전 도구로 남긴 기록이에요. 새 도구로 비교하려면 실험 초기화를 눌러요.':done?'두 조건을 기록했어요. 계속 실험할 수 있어요.':!s.trace||s.dirty||s.spill||q==='circulation'&&s.sent>10.00001?'자유 탐색 중이에요. 비교하려면 이번 관찰을 다시 시작하세요.':duplicate?'이미 기록한 조건이에요.':result?'지금 기록할 수 있어요.':''}</p>
      <div className="body-actions">
        <Action onClick={reset}>이번 관찰 다시</Action>
        <Action disabled={held||archived(samples[0])||!result||duplicate||done} onClick={log}>결과 기록</Action>
      </div>
      <ol className="air-scale-log">{[0,1].map(i=><li key={i}>{samples[i]?.text??'관찰 전'}</li>)}</ol>
    </>}
    <details><summary>모형 설명과 자료 출처</summary>
      <p>{notes} <a href={link} target="_blank" rel="noreferrer">{tool}</a></p>
      <p>{m.guideItems[1]}</p>
      <p>기관의 역할을 확인한 자료예요. 수치와 시간은 수업용 모형의 계산값이에요. 사람의 건강 상태를 판단할 수 없어요.</p>
      {q==='excretion'&&<p><a href="https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works" target="_blank" rel="noreferrer">NIDDK · 방광과 요도</a></p>}
      <a href={url} target="_blank" rel="noreferrer">{source}</a>
    </details>
  </div>
}
