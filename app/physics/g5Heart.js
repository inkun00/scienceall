// Ring order: RA, RV, pulmonary artery/vein, LA, LV, systemic artery/vein.
const conductance=[45,14,3,25,45,10,1.6,25]
export const initial=()=>({phase:0,depth:0,returning:false,play:null,beats:0,hold:0,
  volume:[3,10,9,18,3,10,10,17],passed:Array(8).fill(0),forward:Array(8).fill(0)})
const pulse=(t,start,width)=>t>start&&t<start+width?Math.sin(Math.PI*(t-start)/width)**2:0
export function measure({phase,volume}){
  const atrial=pulse(phase,0,.22),ventricular=pulse(phase,.22,.38)
  const a=.4+.47*atrial
  const stiffness=[a,.125+1.35*ventricular,.34,.082,a,.125+2.3*ventricular,.51,.082]
  const pressure=volume.map((v,i)=>(v-(i%4===1?2:0))*stiffness[i])
  const flow=pressure.map((p,i)=>{
    const difference=p-pressure[(i+1)%8]
    // Only chamber exits have valves. Venous flow can briefly reverse.
    return conductance[i]*(i%4<2?Math.max(0,difference):difference)
  })
  return {atrial,ventricular,pressure,flow}
}
// Integrate even a single fast pointer move in small phase increments.
// Each edge debits exactly what its neighbour receives.
function advance(s,end){
  const volume=s.volume.slice(),passed=s.passed.slice(),forward=s.forward.slice()
  let phase=s.phase
  while(phase<end){
    const h=Math.min(.002,end-phase)
    const {flow}=measure({phase,volume})
    flow.forEach((rate,i)=>{
      const j=(i+1)%8
      const amount=Math.max(-volume[j],Math.min(volume[i],rate*h))
      volume[i]-=amount
      volume[j]+=amount
      passed[i]+=amount
      forward[i]+=Math.max(0,amount)
    })
    phase+=h
  }
  return {...s,volume,passed,forward,phase:end,hold:0,depth:Math.min(1,end/.42)}
}
// Two illustrative beats follow one marker. The four paired valves and
// both circuits still integrate simultaneously, including signed venous flow.
const stops=[.11,.39,.67,1]
export function example({phase,beats}){
  if(!phase&&beats)return {edge:beats%2?3:7,u:1}
  const i=stops.findIndex(t=>phase<=t)
  // Cross the chamber exits during their open windows only.
  const start=[0,.31,.39,.67][i]
  return {edge:4*(beats%2)+i,u:Math.max(0,(phase-start)/(stops[i]-start))}
}
export function move(s,id,v){
  if(id==='toggle')return {...s,play:s.play||s.returning?null:'auto',returning:false}
  if(id==='next')return s.play==='step'?s:{...s,play:'step',returning:false}
  if(s.play)return s
  if(id==='release')return {...s,returning:s.phase>0}
  if(s.returning||v<=s.depth)return s
  return {...advance(s,.42*v),depth:v}
}
export function step(s,dt){
  if(!s.play&&!s.returning)return s
  if(s.play==='auto'&&s.hold>0)return {...s,hold:Math.max(0,s.hold-dt)}
  const goal=s.play?stops.find(t=>t>s.phase):1
  const speed=!s.play?.42:goal===.11?.09:goal===.39?(s.phase<.30?.30:.09):.18
  const next=advance(s,Math.min(goal,s.phase+dt*speed))
  if(next.phase===goal&&s.play==='step')next.play=null
  if(next.phase===goal&&s.play==='auto')next.hold=.36
  return next.phase===1?{...next,phase:0,depth:0,beats:s.beats+1,returning:false}:next
}
export const phaseName=s=>!s.phase?'박동 준비':s.phase<.22?'심방 수축':s.phase<.47?'심실 수축':'심실 이완'
// Emphasise the dominant pair of vessel flows; smaller simultaneous
// flows still contribute to the pressure and volume calculation.
export function highlighted(s){
  const {flow:f}=measure(s)
  return (f[1]+f[5]>Math.max(0,f[7])+Math.max(0,f[3])?[1,5]:[7,3]).filter(i=>f[i]>.01)
}
export function reading(s){
  const {flow}=measure(s),f=v=>v.toFixed(1)
  const valve=(name,i)=>name+' '+(flow[i]>0?'열림':'닫힘')
  return [phaseName(s)+' · 혈액 합계 '+f(s.volume.reduce((a,b)=>a+b)),
    ...[0,4].flatMap(i=>{
      const side=i?'왼':'오른'
      return [side+'심방 '+f(s.volume[i])+' · '+valve(i?'승모판':'삼첨판',i),
        side+'심실 '+f(s.volume[i+1])+' · '+valve(i?'대동맥판':'폐동맥판',i+1)]
    }),
    '혈관 속 · 폐 '+f(s.volume[2]+s.volume[3])+' / 온몸 '+f(s.volume[6]+s.volume[7]),
    '보낸 양 합계 · 폐로 '+f(s.passed[1])+' / 온몸으로 '+f(s.passed[5])].join('\n')
}
