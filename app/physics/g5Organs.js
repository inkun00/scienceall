import * as breath from './g5BodyBreathing.js'
import * as pump from './g5BodyCirculation.js'
import {clamp} from './g5BodyEvidence.js'

const kidney=()=>({filtered:0,returned:0,queue:[]})
export function initial(q){
  switch(q){
    case 'breathing':return breath.initial()
    case 'circulation':return pump.initial()
    case 'muscles':return {bend:0,active:''}
    case 'digestion':return {jaw:1,broken:0,path:0,destination:0,starch:12,glucose:0,blood:0}
    case 'excretion':return {left:kidney(),right:kidney(),stored:0,out:0,gate:0}
  }
}
export const intestine=.79
export const transit=k=>k.queue.reduce((a,b)=>a+b.amount,0)
export const drain=s=>s.gate*2*Math.sqrt(s.stored)
export function move(q,s,id,value){
  const v=clamp(value)
  switch(q){
    case 'breathing':return {...s,depth:v}
    case 'circulation':return id==='release'?{...s,returning:true}:pump.stroke({...s,returning:false},v,true)
    case 'muscles':return v===s.bend?s:{bend:v,active:v>s.bend?'굽힘':'폄'}
    case 'digestion':
      if(id==='jaw'){
        const contact=Math.max(0,Math.min(.6,s.jaw)-v)
        return {...s,jaw:v,broken:s.path?s.broken:1-(1-s.broken)*Math.exp(-2*contact)}
      }
      return {...s,destination:Math.max(s.path,v)}
    case 'excretion':{
      if(id==='bladder')return {...s,gate:v}
      const k=s[id],amount=v*10-k.filtered
      if(amount<=0)return s
      return {...s,[id]:{filtered:v*10,returned:v*9,
        queue:[...k.queue,{amount:amount/10,t:0}]}}
    }
  }
}
export function step(q,s,dt){
  if(q==='breathing')return breath.step(s,dt)
  if(q==='circulation')return pump.step(s,dt,true)
  if(q==='digestion'&&s.destination>s.path)
    s={...s,path:Math.min(s.destination,s.path+.36*dt)}
  if(q==='digestion'&&s.path>=intestine&&s.path<1&&s.blood<11.999){
    const split=s.starch*(1-Math.exp(-dt*(.09+.27*s.broken)))
    const absorbed=s.glucose*(1-Math.exp(-dt*.42))
    return {...s,starch:s.starch-split,glucose:s.glucose+split-absorbed,blood:s.blood+absorbed}
  }
  if(q==='excretion'&&(s.left.queue.length||s.right.queue.length||drain(s))){
    const loss=Math.min(s.stored,dt*drain(s)),next={...s,stored:s.stored-loss,out:s.out+loss}
    for(const id of ['left','right']){
      const queue=[]
      for(const packet of s[id].queue){
        const t=packet.t+dt/2
        if(t>=1)next.stored+=packet.amount
        else queue.push({...packet,t})
      }
      next[id]={...s[id],queue}
    }
    return next
  }
  return s
}
const f=v=>v.toFixed(2),pct=v=>Math.round(v*100)+'%'
// Shoulder and wrist centre lines in the shared BodyParts3D frame.
export const rotation=s=>-2.18*s.bend
export function elbowAngle(s){
  const a=rotation(s),c=Math.cos(a),t=Math.sin(a)
  return Math.acos((60*-32+275*(-225*c-43*t)+4*(-225*t+43*c))/
    (Math.hypot(60,275,4)*Math.hypot(32,225,43)))*180/Math.PI
}
export function reading(q,s){
  switch(q){
    case 'breathing':return breath.reading(s,true)
    case 'circulation':return '심실별 남은 양 '+f(10*(1-s.depth))+' · 폐동맥·대동맥으로 각각 '+f(s.sent)+' · 대정맥·폐정맥에서 각각 '+f(s.drawn)+' · 각 순환 구간 '+f(40+10*s.depth)
    case 'muscles':return '팔꿈치 '+elbowAngle(s).toFixed(1)+'° · '+(!s.active?'아래팔을 움직여 보세요':s.active==='굽힘'?'굽힘 · 두 갈래근 짧아짐 / 세 갈래근 늘어남':'폄 · 세 갈래근 짧아짐 / 두 갈래근 늘어남')
    case 'digestion':return '턱 벌림 '+pct(s.jaw)+' · 잘게 부순 비율 '+pct(s.broken)+' · '+(!s.path?'입':s.path<.55?'인두·식도':s.path<intestine?'위':s.path<1?'작은창자':'관찰 구간 끝')+' '+pct(s.path)+' · 녹말 '+f(s.starch)+' + 장 속 포도당 '+f(s.glucose)+' + 혈액으로 '+f(s.blood)+' = 12'
    case 'excretion':return ['right','left'].map(id=>(id==='right'?'오른':'왼')+'쪽 여과 '+f(s[id].filtered)+' / 혈액 복귀 '+f(s[id].returned)+' / 오줌관 '+f(transit(s[id]))).join(' · ')+' · 방광 '+f(s.stored)+' · 몸 밖 '+f(s.out)+' · 배출 '+f(drain(s))+'/초'
  }
}
export const instructions={
  breathing:['폐 아래 갈색 가로막을 내렸다 올려 보세요. 기관을 지나는 밝은 띠가 공기의 방향을 보여 줘요.','밀폐된 가슴과 탄성 폐를 풍선처럼 계산해요. 갈비뼈와 기체 교환은 생략해요.'],
  circulation:['심장 아래쪽을 아래로 눌러 두 심실을 수축시키세요. 멈추거나 손을 놓고 혈관 속 띠의 이동을 보세요.','두 심실이 같은 양을 보내고 되채워요. 폐와 온몸의 혈액을 각각 한 구간에 모았어요. 혈관 색은 경로를 구분해요. 밝은 띠는 이동 방향만 나타내며 산소량을 표시하지 않아요.'],
  muscles:['아래팔을 팔꿈치 둘레로 돌려요. 두 갈래근이나 세 갈래근을 위로 당기고 반대쪽을 관찰하세요.','팔꿈치 축 하나와 제한된 운동 범위를 사용해요. 근육 모양은 굽힘과 폄에 맞춰 변해요.'],
  digestion:['아랫니를 위아래로 움직여 씹어요. 전체 보기에서 노란 음식을 아래로 끌어 삼켜요. 위부터는 점선을 따라 옆으로 밀어도 돼요. 작은창자에서 잠시 멈춰 보세요.','아랫니·잇몸을 턱관절 둘레로 돌려요. 손은 근육 수축을 대신해요. 실제로는 기관 벽의 운동으로 음식이 이동해요. 점선은 기관 안의 대략적인 경로예요. 작은창자 앞부분에 머무는 동안 잘게 부순 정도에 따라 녹말이 분해되고 포도당이 흡수돼요. 끝에서 계산을 멈춰요. 양은 처음 녹말 기준이에요.'],
  excretion:['양쪽 콩팥을 각각 아래로 쓸어 여과할 물을 보내요. 방광이 차면 아래로 당겨 배출하고 손을 놓아 멈추세요.','각 콩팥에 물 10씩을 배정해 여과한 물의 90%를 즉시 혈액으로 돌려보내요. 나머지는 각각의 오줌관을 지나 방광에 모여요. 세뇨관과 요도 모양은 생략했어요. 방광 아래 표시는 배출 방향이에요.']
}
