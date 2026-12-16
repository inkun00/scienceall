export const capacity=12
// Reserve space for both kidneys before admitting a fresh batch. Solute counters are separate from water.
const kidney=()=>({base:0,filtered:0,returned:0,glucoseBack:0,blood:{water:10,glucose:1,waste:1,cells:1,protein:1},tubule:[],queue:[]})
export const initial=()=>({round:1,pulse:0,urethra:[],left:kidney(),right:kidney(),recover:8,stored:0,waste:0,out:0,wasteOut:0,gate:0,detrusor:0})
const sum=(list,key)=>list.reduce((a,b)=>a+b[key],0)
export const transit=k=>sum(k.queue,'amount')
export const pending=k=>sum(k.tubule,'amount')
export const drain=s=>s.stored>0?2.5*s.gate*s.detrusor:0
export const canRepeat=s=>s.stored<=capacity-4+1e-9&&!s.gate&&
  [s.left,s.right].every(k=>!k.queue.length&&!k.tubule.length)&&
  [s.left,s.right].some(k=>k.filtered>k.base)
export function move(s,id,v){
  if(id==='recover')return {...s,recover:v?9:8}
  if(id==='bladder')return {...s,gate:v,detrusor:v}
  if(id==='round'){
    if(!canRepeat(s))return s
    const renew=k=>({...k,base:k.filtered,blood:{...k.blood,water:k.blood.water+10,glucose:k.blood.glucose+1,waste:k.blood.waste+1}})
    return {...s,round:s.round+1,left:renew(s.left),right:renew(s.right)}
  }
  const k=s[id],amount=k.base+v*10-k.filtered
  if(amount<=0)return s
  // Cells and large proteins have no route through the filter.
  const packet={amount,glucose:amount/10,waste:amount/10,t:0}
  const blood={...k.blood,water:k.blood.water-amount,
    glucose:k.blood.glucose-packet.glucose,waste:k.blood.waste-packet.waste}
  return {...s,[id]:{...k,blood,filtered:k.base+v*10,tubule:[...k.tubule,packet]}}
}
export function step(s,dt){
  if(![s.left,s.right].some(k=>k.queue.length||k.tubule.length)&&!drain(s)&&!s.urethra.length)return s
  const loss=Math.min(s.stored,dt*drain(s)),waste=s.stored?s.waste*(loss/s.stored):0
  const next={...s,stored:s.stored-loss,waste:s.waste-waste,urethra:[]}
  for(const p of s.urethra){
    const t=p.t+dt/.35
    if(t>=1){next.out+=p.amount;next.wasteOut+=p.waste}
    else next.urethra.push({...p,t})
  }
  if(loss)next.urethra.push({amount:loss,waste,t:0,marked:next.pulse++%5===0})
  for(const id of ['left','right']){
    const k=next[id]={...s[id],queue:[],tubule:[]}
    for(const p of s[id].queue){
      const t=p.t+dt/2
      if(t>=1){next.stored+=p.amount;next.waste+=p.waste}
      else k.queue.push({...p,t})
    }
    for(const p of s[id].tubule){
      const t=p.t+dt/1.25
      if(t<1){k.tubule.push({...p,t});continue}
      const back=p.amount*s.recover/10
      k.returned+=back
      k.glucoseBack+=p.glucose
      k.blood={...k.blood,water:k.blood.water+back,glucose:k.blood.glucose+p.glucose}
      k.queue.push({amount:p.amount-back,waste:p.waste,t:0})
    }
  }
  return next
}
export const stage=s=>s.gate?'방광에서 오줌이 나가요':s.left.tubule.length||s.right.tubule.length?'콩팥에서 혈액을 걸러요':
  s.left.queue.length||s.right.queue.length?'방광으로 이동':s.urethra.length?'몸 밖으로 이동':s.stored?'방광에 모임 · 출구 닫힘':'출구 닫힘'
export function reading(s){
  const f=v=>v.toFixed(1)
  return ['콩팥에서 거른 노폐물이 오줌으로 나가요.',
    s.round+'회째 · 방광 '+f(s.stored)+' / '+capacity+'칸 · '+stage(s)+
    (s.stored>capacity-4+1e-9?' · 다음 회차 전에 방광을 비워요':'')].join('\n')
}
