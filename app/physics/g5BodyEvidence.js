import * as digestion from './g5BodyDigestion.js'
import * as excretion from './g5BodyExcretion.js'
import * as circulation from './g5BodyCirculation.js'
import * as breathing from './g5BodyBreathing.js'
import * as muscles from './g5BodyMuscles.js'

export const models = {digestion,excretion,circulation,breathing,muscles}
export const version = 'g5-body-motion-2'
export const sources = {
  digestion:['NIDDK · 소화 기관', 'https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works'],
  excretion:['NIDDK · 콩팥', 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work'],
  circulation:['NHLBI · 심장과 혈액의 흐름', 'https://www.nhlbi.nih.gov/health/heart/blood-flow'],
  breathing:['NHLBI · 호흡과 기체 교환', 'https://www.nhlbi.nih.gov/health/lungs/breathing-benefits'],
  muscles:['OpenStax · Anatomy & Physiology 2e 11.1', 'https://openstax.org/books/anatomy-and-physiology-2e/pages/11-1-interactions-of-skeletal-muscles-their-fascicle-arrangement-and-their-lever-systems'],
}

export const inputs={
  breathing:['vent','membrane'],circulation:['valve','pump','release'],
  muscles:['굽힘','폄','load'],digestion:['pestle','bag','zip','carry','cup','sock'],excretion:['tap',...excretion.groups]
}
export const clamp=x=>Math.max(0,Math.min(1,x))
export const start=q=>({...models[q].initial(),trace:[],ticks:0})
export function advance(model,s,n){
  for(let i=0;i<n;i++){
    const next=model.step?.(s,1/60)??s
    if(next===s)break
    s=next
  }
  return s
}
export function act(q,s,id,v=0,w=0){
  const model=models[q],time=id==='t'
  const event=time?[id,v]:[id,clamp(v),clamp(w)]
  const next=time?advance(model,s,v):model.move(s,...event)
  if(next===s)return s
  const ticks=s.ticks+(time?v:0)
  if(!s.trace||ticks>10800||s.trace.length>=2400)return {...next,trace:null,ticks}
  const trace=s.trace.slice(),last=trace.at(-1)
  if(time&&last?.[0]==='t')trace[trace.length-1]=['t',last[1]+v]
  else trace.push(event)
  return {...next,trace,ticks}
}
const revised=q=>q==='muscles'||q==='excretion'
export const archived=o=>!!o&&revised(o.q)&&o.apparatus===undefined
export function sample(q,s){
  const result=models[q].result(s)
  return result&&s.trace?.length?{q,version,...(revised(q)?{apparatus:2}:{}),trace:s.trace,condition:result[0],text:result[1]}:null
}
// Never trust a ready flag, a displayed number, or a legacy stroke count.
export function valid(q,o){
  if(o?.version!==version||o.q!==q||!Array.isArray(o.trace)||!o.trace.length||o.trace.length>2400)return false
  const m=models[q]
  let s=m.initial(),ticks=0
  for(const e of o.trace){
    if(!Array.isArray(e))return false
    const [id,v,w]=e
    if(id==='t'){
      if(e.length!==2||!Number.isInteger(v)||v<=0||(ticks+=v)>10800)return false
      s=advance(m,s,v)
    }else{
      if(e.length!==3||!inputs[q].includes(id)||![v,w].every(x=>Number.isFinite(x)&&x===clamp(x)))return false
      s=m.move(s,id,v,w)
    }
  }
  const matches=r=>!!r&&r[0]===o.condition&&r[1]===o.text
  // Replay archived spring and sieve records against their original readings.
  if(!archived(o))return (!revised(q)||o.apparatus===2)&&matches(m.result(s))
  return q==='muscles'&&matches(m.result(s,true))||
    q==='excretion'&&o.trace.every(([id])=>id==='tap'||id==='t')&&matches(m.legacyResult(s))
}
export function observations(q,s){
  const a=s?.observations
  if(s?.bodyVersion!==version||s.quest!==q||!Array.isArray(a)||a.length>2||!valid(q,a[0]))return []
  return a.length===2&&valid(q,a[1])&&archived(a[0])===archived(a[1])&&a[0].condition!==a[1].condition?a:[a[0]]
}
export const ready=(q,s)=>observations(q,s).length===2
export function record(q,previous,o){
  const a=observations(q,previous)
  if(!valid(q,o)||a.length&&archived(a[0])!==archived(o)||a.length===2||a[0]?.condition===o.condition)return previous
  const samples=[...a,o]
  return {...previous,bodyVersion:version,quest:q,observations:samples,
    entries:samples.map(x=>x.text),ready:samples.length===2}
}
