import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {systems,instructions} from './g5Anatomy.js'
import * as organs from '../physics/g5Organs.js'
import {Journey,JourneyControls} from './HeartJourney.jsx'
import {canRepeat,capacity} from '../physics/g5Kidneys.js'
import {useBodyClock} from './useBodyClock.js'

// Chrome can omit the compatibility click immediately after a canvas drag.
// Only accept a short, uncancelled touch on the same control.
function RecoveryButton({onClick,children}){
  const start=useRef(null)
  return <button type="button" onClick={onClick}
    onTouchStart={e=>{start.current=e.touches.length===1?e.touches[0]:null}}
    onPointerCancel={()=>{start.current=null}}
    onTouchCancel={()=>{start.current=null}}
    onTouchEnd={e=>{
      const a=start.current,b=e.changedTouches[0]
      start.current=null
      if(!a||e.touches.length||a.identifier!==b.identifier||
        Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)>8||
        document.elementFromPoint(b.clientX,b.clientY)!==e.currentTarget)return
      e.preventDefault()
      onClick()
    }}>{children}</button>
}

export function Credit(){
  return <footer className="body-credit">
    <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noreferrer">BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International</a>
    <div>기관 선택 · 축과 단위 변환 · 일부 면 축소 · 교육용 색·움직임 적용<br/>
    <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html" target="_blank" rel="noreferrer">원본 4.0</a> · <a href="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/" target="_blank" rel="noreferrer">원본 3.0</a> · <a href="/models/bodyparts/sources.txt" target="_blank" rel="noreferrer">부위별 출처·변경 내역</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">이용 조건</a></div>
  </footer>
}

// Equivalent keyboard inputs use the same pressure, torque and flow models.
function KeyboardControls({q,s,set}){
  const send=(id,v)=>set(a=>organs.move(q,a,id,v))
  let ranges
  switch(q){
    case 'muscles':ranges=[['forearm','팔 굽히기',s.bend],['biceps','두 갈래근 힘',s.biceps],['triceps','세 갈래근 힘',s.triceps]];break
    case 'digestion':ranges=s.destination?[]:[['jaw','턱 벌리기',s.jaw]];break
    case 'breathing':ranges=[['diaphragm','가로막 내리기',s.depth]];break
    case 'circulation':ranges=[['heart','심장 수축',s.depth]];break
    case 'excretion':ranges=[...['right','left'].map(id=>[id,systems[q][1][id][0]+' 여과',(s[id].filtered-s[id].base)/10]),['bladder','방광 비우기',s.gate]];break
  }
  return <div className="body-access" onFocus={e=>{e.currentTarget.dataset.open="true"}}>
    {ranges.map(([id,name,v])=><label key={id}>{name}<input type="range" min="0" max="1" step=".01" value={v}
      onChange={e=>send(id,+e.target.value)}/></label>)}
    {q==='digestion'&&!s.destination&&<button onClick={()=>send('food',1)} type="button">삼키기</button>}
    {['breathing','circulation','excretion'].includes(q)&&<button type="button"
      onClick={()=>send(q==='excretion'?'bladder':'release',0)}>놓기</button>}
  </div>
}

export default function Anatomy({q,notebook}){
  const [path,parts]=systems[q], [hint,notes]=instructions[q]
  const heart=q==='circulation'
  const [large,enlarge]=useState(false)
  const first=q==='digestion'?'mouth':''
  const canvas=useRef(),view=useRef()
  const [id,select]=useState(first),[status,setStatus]=useState('loading')
  const [inspect,look]=useState(false),[s,set]=useState(()=>notebook?.current??organs.initial(q))
  useLayoutEffect(()=>{if(notebook)notebook.current=s},[notebook,s])
  useEffect(()=>{
    let alive=true
    if(q==='circulation')canvas.current.closest('.body-lab')?.querySelector('.body-tabs')?.scrollIntoView({block:'start'})
    const fail=()=>{if(alive)setStatus('error')}
    import('./g5AnatomyRenderer.js').then(({mount})=>{
      if(alive)view.current=mount(canvas.current,q,select,()=>setStatus('ready'),fail,set)
    }).catch(fail)
    return ()=>{alive=false;view.current?.dispose();view.current=null}
  },[q])
  const tick=useCallback((s,n)=>{
    while(n--)s=organs.step(q,s,1/60)
    return s
  },[q])
  useBodyClock(heart?!!s.play||s.returning:organs.step(q,s,1/60)!==s,set,tick)
  useLayoutEffect(()=>{view.current?.focus(id,inspect)},[id,inspect,status])
  useLayoutEffect(()=>{view.current?.draw(s)},[s,status])
  function mode(looking,key=''){
    look(looking)
    select(key)
    view.current?.focus(key,looking)
  }
  const current=q==='digestion'&&!inspect&&s.destination
    ?(s.path<.09?'mouth':s.path<organs.gastric?'throat':s.path<organs.intestine?'stomach':'small'):id
  const reset=<RecoveryButton onClick={()=>{mode(false,first);enlarge(false);set(organs.initial(q))}}>모형 다시</RecoveryButton>
  const help=<div className="body-fixed">{inspect?'끌어서 돌리고 기관을 눌러 자세히 보세요.':hint}</div>
  const stage=<div className="anatomy-stage">
      <canvas ref={canvas} data-load={status} aria-label={path}/>
      {(!heart||status!=='ready')&&<span>{status==='ready'?(!inspect?organs.action(q,s):parts[id]?.[0]??'돌려 보기'):status==='loading'?'모형 여는 중…':'3D를 열 수 없어요. 연결과 WebGL을 확인하세요.'}</span>}
      {(!heart||large||inspect)&&<div>
        {heart&&<button type="button" onClick={()=>mode(inspect,'network')}>전신</button>}
        <button type="button" onClick={()=>mode(inspect)}>{heart?'가슴':'전체'}</button>
        <button type="button" aria-label="확대" onClick={()=>view.current?.zoom(1.35)}>＋</button>
        <button type="button" aria-label="축소" onClick={()=>view.current?.zoom(1/1.35)}>－</button>
      </div>}
    </div>
  const tools=<div className={heart?'organ-chips journey-tools':'organ-chips'}>
      {heart&&<button type="button" onClick={()=>{enlarge(!large&&!inspect);mode(false)}}>{large||inspect?'순환도 보기':'심장 크게'}</button>}
      <button type="button" aria-pressed={!inspect} onClick={()=>{if(id==='network')enlarge(true);mode(false,id==='network'?id:'')}}>직접 움직이기</button>
      <button type="button" aria-pressed={inspect} onClick={()=>mode(true,id==='network'?id:'')}>돌려 보기</button>
      {q==='digestion'&&<button type="button" onClick={()=>mode(false,'mouth')}>턱 가까이</button>}
      {q==='digestion'&&<button type="button" onClick={()=>mode(false,'stomach')}>위·작은창자 가까이</button>}
      {q==='digestion'&&s.destination>0&&s.path<1&&<button type="button" onClick={()=>set(a=>
        a.paused||a.path>=a.destination?organs.move(q,a,'food',1):organs.move(q,a,'pause',0))}>
        {s.paused||s.path>=s.destination?'계속 보기':'잠깐 멈춤'}</button>}
      {!heart&&reset}
    </div>
  return <section className="body-anatomy">
    {heart?<JourneyControls s={s} send={key=>set(a=>organs.move(q,a,key,0))} reset={reset}/>:tools}
    {!inspect&&q==='muscles'&&<div className="organ-chips">
      {['biceps','triceps'].map(key=><RecoveryButton key={key} onClick={()=>set(a=>organs.move(q,a,key,0))}>{key==='biceps'?'두':'세'} 갈래근 힘 빼기</RecoveryButton>)}
    </div>}
    {!inspect&&q==='digestion'&&<div className="organ-chips" aria-label="연동운동의 힘">
      {[1,.5,0].map((v,i)=><button type="button" key={v} aria-pressed={s.strength===v} onClick={()=>set(a=>organs.move(q,a,'strength',v))}>{['밀기','약하게','밀기 끄기'][i]}</button>)}
    </div>}
    {!inspect&&q==='excretion'&&<div className="organ-chips">
      <button type="button" disabled={!canRepeat(s)} onClick={()=>set(a=>organs.move(q,a,'round',1))}>다음 여과</button>
      {[8,9].map(n=><button type="button" key={n} aria-pressed={s.recover===n} onClick={()=>set(a=>organs.move(q,a,'recover',n-8))}>물 10칸 중 {n}칸 재흡수</button>)}
    </div>}
    {heart?<Journey s={s} expanded={large||inspect}>{stage}</Journey>:<>{help}{stage}</>}
    {heart&&<>
      <p className="journey-note"><b>실제 피는 모두 빨개요.</b> 순환도의 노란 고리는 폐와 다리를 지나는 예를 느리게 보여 줘요. 양쪽 심방이 함께, 이어 양쪽 심실이 함께 수축해요. 폐와 온몸에는 동시에 피가 흘러요.</p>
      {tools}{help}
    </>}
    {q==='excretion'&&<label>{s.round}회째 · 방광 {s.stored.toFixed(1)} / {capacity}칸 <meter value={s.stored} max={capacity}/></label>}
    <div className="body-live">모형 눈금 · {organs.reading(q,s)}</div>
    {!inspect&&<KeyboardControls q={q} s={s} set={set}/>}
    <small>휠·두 손가락으로 확대, 두 손가락이나 마우스 오른쪽 버튼으로 이동해요.</small>
    <p><b>{path}</b></p>
    <p>{notes} 손으로 움직이는 수업용 모형이에요. 양과 속도는 실제 측정값이 아니에요.</p>
    <div className="organ-chips">{Object.entries(parts).map(([key,[name,color]])=>
      <button type="button" key={key} aria-pressed={key===current} style={{'--organ':color}} onClick={()=>mode(true,key)}>{name}</button>)}</div>
    <p aria-live="polite">{parts[current]?.[2]??'어른의 몸에서 필요한 부분만 골랐어요. 좌우는 모형 속 사람 기준이에요.'}</p>
    <Credit/>
  </section>
}
