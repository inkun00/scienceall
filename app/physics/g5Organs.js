import * as heart from './g5Heart.js'
import * as kidneys from './g5Kidneys.js'
import {clamp} from './g5BodyEvidence.js'
export {transit,drain} from './g5Kidneys.js'

// Pressures relative to outside air. Elastic recoil balances pleural
// suction at rest; resistance makes lung filling lag chest expansion.
export function measure(s){
  const capacity=1+.25*s.depth,pleural=-1-s.depth
  const recoil=1+s.lung,airspace=pleural+recoil
  return {capacity,pleural,airspace,flow:-airspace,volume:1+.03*s.depth+.22*s.lung}
}
export const torque=s=>s.biceps-s.triceps // equal effective moment arms
export function initial(q){
  switch(q){
    case 'breathing':return {depth:0,lung:0,relax:false}
    case 'circulation':return heart.initial()
    case 'muscles':return {bend:0,velocity:0,biceps:0,triceps:0}
    case 'digestion':return {strength:1,wave:.09,jaw:1,broken:0,path:0,destination:0,paused:false,portions:Array.from({length:3},()=>({position:mixed,wave:mixed,site:0,cross:0,parcel:0,uptake:[0,0,0,0],starch:6,glucose:0,blood:0})),starch:18,glucose:0,blood:0}
    case 'excretion':return kidneys.initial()
  }
}
export const gastric=.55,mixed=.71,intestine=.79
export const mixing=s=>clamp((s.path-gastric)/(mixed-gastric))
export const portionPath=(s,i)=>s.path<=mixed?s.path:s.portions[i].position
// Distance along the registered tract in metres per unit of path.
export const bowelLength=2.179
export const sites=[.800,.844,.921,.974]
export const region=t=>t<.80905?'십이지장':t<.89878?'공장':'회장'
export const juiceML=s=>.6*mixing(s)
export const foodML=1.2
export const distance=t=>t<mixed?t*.733:(t-intestine)*(t<intestine?.793:bowelLength/(1-intestine))
export function wallScale(offset,strength=1){
  return 1+strength*(-.54*Math.exp(-(((offset+.017)/.009)**2))+.19*Math.exp(-(((offset-.004)/.014)**2)))
}
// A travelling muscle wave has its own phase. Contents respond to
// the difference in opening across them, not to elapsed time alone.
function propel(position,wave,strength,speed,dt){
  const offset=distance(position)-distance(wave)
  const push=Math.max(0,wallScale(offset+.006,strength)-wallScale(offset-.011,strength))
  return {wave:wave+speed*strength*dt,position:position+speed*push*dt/.5}
}
export function stage(s){
  if(!s.path)return '입 · 혀 위'
  if(s.path<.09)return '혀 → 인두'
  if(s.path>=gastric&&s.path<mixed)return '위 · 위액과 섞기 '+Math.floor(100*mixing(s))+'%'
  if(s.path===1)return '회장 끝 · 관찰 끝'
  const passing=s.portions.find(p=>p.parcel>0)
  if(passing)return region(passing.position)+' · 포도당 → 장벽 → 혈관'
  const where=s.path<gastric?'식도':s.path<intestine?'위 출구':region(s.portions.find(p=>p.position<1)?.position??1)
  return where+' · '+(!s.strength?'밀기 꺼짐':s.strength<1?'약하게 밀기':where==='위 출구'?'조금씩 내보내기':'연동운동')
}

function digest(s,dt){
  if(s.paused||s.path===1)return s
  if(s.destination>s.path){
    let {path,wave,portions,strength}=s
    if(path<.09)path=Math.min(.09,path+.08*dt)
    else if(path<gastric){
      const next=propel(path,wave,strength,.16,dt)
      path=Math.min(gastric,next.position)
      wave=next.wave
    }else if(path<mixed)path=Math.min(mixed,path+.024*dt)
    else{
      portions=portions.map((p,i)=>{
        if(p.position===1||p.position===sites[p.site]||i&&portions[i-1].position<intestine+.006)return p
        const next=propel(p.position,p.wave,strength,p.position<intestine?.038:.013,dt)
        const end=sites[p.site]??1
        return {...p,position:Math.min(end,next.position),wave:next.wave-Math.max(0,next.position-end)}
      })
      const lead=portions[0].position
      path=lead<intestine?lead:portions.every(p=>p.position===1)?1:
        intestine+(1-intestine)*(portions.reduce((a,p)=>a+p.position-mixed,0)-(intestine-mixed))/(3-2*mixed-intestine)
    }
    if(path>s.destination){
      const fraction=(s.destination-s.path)/(path-s.path)
      const lerp=(a,b)=>a+(b-a)*fraction
      wave=lerp(s.wave,wave)
      portions=portions.map((p,i)=>({...p,position:lerp(s.portions[i].position,p.position),wave:lerp(s.portions[i].wave,p.wave)}))
      path=s.destination
    }
    if(path!==s.path||strength)s={...s,path,wave,portions,jaw:Math.max(0,s.jaw-dt*1.6)}
  }
  if(s.path<intestine||s.path===1)return s
  let starch=0,glucose=0,blood=0,changed=false
  const portions=s.portions.map((p,i)=>{
    const t=portionPath(s,i)
    if(t>=intestine&&t<1&&(p.starch>1.000001||t===sites[p.site])){
      const split=(p.starch-1)*(1-Math.exp(-dt*(.055+.18*s.broken)))
      p={...p,starch:p.starch-split,glucose:p.glucose+split}
      // A parcel remains in the glucose account until it crosses the wall.
      if(t===sites[p.site]){
        const parcel=p.parcel||p.glucose*.62,cross=p.cross+dt/1.25
        if(cross<1)p={...p,parcel,cross}
        else{
          const uptake=p.uptake.slice()
          uptake[p.site]+=parcel
          p={...p,uptake,site:p.site+1,cross:0,parcel:0,glucose:p.glucose-parcel,blood:p.blood+parcel}
        }
      }
      changed=true
    }
    starch+=p.starch;glucose+=p.glucose;blood+=p.blood
    return p
  })
  return changed?{...s,portions,starch,glucose,blood}:s
}
export function move(q,s,id,value){
  const v=clamp(value)
  switch(q){
    case 'breathing':return id==='release'?{...s,relax:true}:{...s,depth:v,relax:false}
    case 'circulation':return heart.move(s,id,v)
    case 'muscles':return id==='forearm'?{...initial(q),bend:v}:{...s,[id]:v}
    case 'digestion':
      if(id==='strength')return {...s,strength:v}
      if(id==='jaw'&&!s.destination){
        const contact=Math.max(0,Math.min(.6,s.jaw)-v)
        return {...s,jaw:v,broken:s.path?s.broken:1-(1-s.broken)*Math.exp(-2*contact)}
      }
      if(id==='pause')return {...s,paused:!s.paused}
      return id==='food'?{...s,paused:false,destination:Math.max(s.path,v)}:s
    case 'excretion':return kidneys.move(s,id,v)
  }
}
export function step(q,s,dt){
  if(q==='breathing'){
    const depth=s.relax?Math.max(0,s.depth-dt):s.depth
    const {flow}=measure({...s,depth})
    const lung=Math.abs(flow)<.001?depth:s.lung+flow*(1-Math.exp(-2.6*dt))
    return lung===s.lung&&depth===s.depth?s:{...s,lung,depth}
  }
  if(q==='muscles'){
    const drag=6+4*Math.min(s.biceps,s.triceps)
    let velocity=(s.velocity+dt*6*torque(s))/(1+dt*drag)
    const bend=clamp(s.bend+dt*velocity)
    if(!bend||bend===1||Math.abs(velocity)<.00001)velocity=0
    return bend===s.bend&&velocity===s.velocity?s:{...s,velocity,bend}
  }
  if(q==='circulation')return heart.step(s,dt)
  if(q==='digestion')return digest(s,dt)
  if(q==='excretion')return kidneys.step(s,dt)
  return s
}
const f=v=>v.toFixed(2),pct=v=>Math.round(v*100)+'%'
// Shoulder and wrist centre lines in the shared BodyParts3D frame.
export const rotation=s=>-2.18*s.bend
export const elbowAngle=s=>180+rotation(s)*180/Math.PI
export function action(q,s){
  if(q==='digestion')return stage(s)
  if(q==='excretion')return kidneys.stage(s)
  if(q==='circulation')return heart.phaseName(s)
  if(q==='muscles')return s.biceps&&s.triceps?'두 근육 함께 힘줌':s.biceps?'굽히는 힘':s.triceps?'펴는 힘':'힘을 뺀 팔'
  const {flow}=measure(s)
  return flow>0?'들숨 · 공기 들어옴':flow<0?'날숨 · 공기 나감':'공기 흐름 멈춤'
}
export function reading(q,s){
  switch(q){
    case 'breathing':{
      const m=measure(s)
      return '가슴 공간 '+f(m.capacity)+' · 폐 크기 '+f(m.volume)+'\n바깥 공기압 0 · 폐 바깥(흉막) '+f(m.pleural)+' · 폐 속(폐포) '+m.airspace.toFixed(3)+'\n'+action(q,s)+' · 흐름 크기 '+Math.abs(m.flow).toFixed(3)
    }
    case 'circulation':return heart.reading(s)
    case 'muscles':return '팔꿈치 '+elbowAngle(s).toFixed(1)+'° · '+action(q,s)+'\n당기는 힘 · 두 갈래근 '+f(s.biceps)+' / 세 갈래근 '+f(s.triceps)
    case 'digestion':{
      // Round the two cumulative boundaries so the three displayed
      // intervals still sum to 18 and none can become negative.
      const remaining=Math.round(s.starch*100),inside=Math.round((s.starch+s.glucose)*100)
      const boundaries=[0,1,2].map(i=>Math.round(100*s.portions.reduce((n,p)=>n+p.uptake.slice(0,i).reduce((a,b)=>a+b,0),0)))
      boundaries.push(1800-inside)
      return '턱 벌림 '+pct(s.jaw)+' · 잘게 부순 비율 '+pct(s.broken)+'\n위에 넣는 양 · 음식 '+f(foodML)+' + 위액 '+f(juiceML(s))+' = '+f(foodML+juiceML(s))+' mL\n'+stage(s)+' · 녹말 '+f(remaining/100)+' + 장·장벽 포도당 '+f((inside-remaining)/100)+' + 혈액으로 '+f((1800-inside)/100)+' = 18칸\n혈관으로 옮긴 양 · '+['십이지장','공장','회장'].map((k,i)=>k+' '+f((boundaries[i+1]-boundaries[i])/100)).join(' · ')
    }
    case 'excretion':return kidneys.reading(s)
  }
}
