import React,{useEffect,useRef,useState} from 'react'
import {systems} from './g5Anatomy.js'
import {balance} from '../physics/g5BodyDigestion.js'
import {counts,duration,travel} from '../physics/g5BodyExcretion.js'

export function Credit(){
  return <footer className="body-credit">
    <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noreferrer">BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International</a>
    <div>기관 선택 · 축과 단위 변환 · 일부 면 축소 · 교육용 색 적용<br/>
    <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html" target="_blank" rel="noreferrer">원본 4.0</a> · <a href="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/" target="_blank" rel="noreferrer">원본 3.0</a> · <a href="/models/bodyparts/sources.txt" target="_blank" rel="noreferrer">부위별 출처·변경 내역</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">이용 조건</a></div>
  </footer>
}

function Meter({values}){
  return <div className="body-meter" aria-hidden="true">{values.map((v,i)=>
    <span key={i} style={{flex:v,background:['#b96e1b','#237d80','#be4a57'][i]}}/>)}</div>
}

function Evidence({q,samples,select}){
  const [time,setTime]=useState(12)
  const gut=q==='digestion'
  const trials=samples.length===2?samples:gut?[{bites:[]},{bites:[1,1,1]}]:[{gate:-travel},{gate:travel}]
  return <div className="body-evidence">
    <b>{samples.length===2?'내 두 기록':'비교 예시'} · {gut?'포도당 흡수':'물의 재흡수'} 모의 계산</b>
    {gut&&<label>모형 시간 {time}/12 <input type="range" min="0" max="12" value={time} onChange={e=>{
      const t=Number(e.target.value)
      setTime(t)
      select(t===0?'mouth':t<2?'throat':t<4?'stomach':'small')
    }}/></label>}
    {trials.map((o,i)=>{
      if(gut){
        const n=balance(o.bites.length,time)
        return <div key={i}>{o.bites.length}회 · 녹말 {n.starch} + 장 속 포도당 {n.glucose} + 혈액으로 {n.blood} = 12칸
          <Meter values={[n.starch,n.glucose,n.blood]}/>
        </div>
      }
      const n=counts({gate:o.gate,time:duration})
      return <div key={i}>거른 물 8개 → 혈액 {n.returned}개 + 방광 {n.bladderWater}개<Meter values={[0,n.returned,n.bladderWater]}/></div>
    })}
    <small>수업용 규칙으로 계산했어요. 기관의 모양이나 실험 도구에서 측정한 값은 아니에요.</small>
  </div>
}

export default function Anatomy({q,samples=[],renal,gut,children,onBladder}){
  const [path,parts]=systems[q]
  const canvas=useRef(),view=useRef()
  const [id,select]=useState(''),[status,setStatus]=useState('loading')
  useEffect(()=>{
    let alive=true
    const fail=()=>{if(alive)setStatus('error')}
    import('./g5AnatomyRenderer.js').then(({mount})=>{
      if(alive)view.current=mount(canvas.current,q,id=>{select(id);if(id==='bladder')onBladder?.()},()=>setStatus('ready'),fail)
    }).catch(fail)
    return ()=>{alive=false;view.current?.dispose();view.current=null}
  },[q])
  const step=gut?(gut.time<.8?'mouth':gut.time<2?'throat':gut.time<4?'stomach':'small'):''
  const portions=gut&&balance(gut.bites.length,gut.time)
  useEffect(()=>{if(step)select(step)},[step])
  useEffect(()=>{view.current?.focus(id)},[id,status])
  useEffect(()=>{if(renal)view.current?.renal(renal)},[renal,status,id])
  return <section className="body-anatomy">
    <div className="anatomy-head">{path}</div>
    <div className="anatomy-stage">
      <canvas ref={canvas} data-load={status} aria-label={path}/>
      <span>{status==='ready'?(parts[id]?.[0]??(renal?'파랑 · 물 / 노랑 · 노폐물':'전체 보기')):status==='loading'?'모형 여는 중…':'3D를 열 수 없어요. 연결과 WebGL을 확인하세요.'}</span>
      <div>
        <button type="button" onClick={()=>{select('');view.current?.focus('',true)}}>전체</button>
        <button type="button" aria-label="확대" onClick={()=>view.current?.zoom(1.35)}>＋</button>
        <button type="button" aria-label="축소" onClick={()=>view.current?.zoom(1/1.35)}>－</button>
      </div>
    </div>
    {children}
    {gut&&<><Meter values={[portions.starch,portions.glucose,portions.blood]}/>
      <small>녹말(갈색) → 장 속 포도당(청록) → 혈액 속 포도당(빨강)</small></>}
    <p>끌어서 회전 · 두 손가락이나 휠로 확대 · 기관을 눌러 자세히 보기</p>
    <div className="organ-chips">{Object.entries(parts).map(([key,[name,color]])=>
      <button type="button" key={key} aria-pressed={key===id} style={{'--organ':color}} onClick={()=>select(key===id?'':key)}>{name}</button>)}</div>
    <p aria-live="polite">{parts[id]?.[2]??'어른의 몸에서 필요한 부분만 골랐어요. 좌우는 모형 속 사람 기준이에요.'}</p>
    {!renal&&!gut&&['digestion','excretion'].includes(q)&&<Evidence q={q} samples={samples} select={select}/>}
    <Credit/>
  </section>
}
