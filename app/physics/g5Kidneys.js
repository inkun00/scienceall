// One example batch per kidney. Solute counters are separate from water.
const kidney=()=>({filtered:0,returned:0,glucoseBack:0,blood:{water:10,glucose:1,waste:1,cells:1,protein:1},tubule:[],queue:[]})
export const initial=()=>({left:kidney(),right:kidney(),recover:8,stored:0,waste:0,out:0,wasteOut:0,gate:0,detrusor:0})
const sum=(list,key)=>list.reduce((a,b)=>a+b[key],0)
export const transit=k=>sum(k.queue,'amount')
export const pending=k=>sum(k.tubule,'amount')
export const drain=s=>s.stored>0?2.5*s.gate*s.detrusor:0
export function move(s,id,v){
  if(id==='recover')return {...s,recover:v?9:8}
  if(id==='bladder')return {...s,gate:v,detrusor:v}
  const k=s[id],amount=v*10-k.filtered
  if(amount<=0)return s
  // Cells and large proteins have no route through the filter.
  const packet={amount,glucose:amount/10,waste:amount/10,t:0}
  const blood={...k.blood,water:k.blood.water-amount,
    glucose:k.blood.glucose-packet.glucose,waste:k.blood.waste-packet.waste}
  return {...s,[id]:{...k,blood,filtered:v*10,tubule:[...k.tubule,packet]}}
}
export function step(s,dt){
  if(![s.left,s.right].some(k=>k.queue.length||k.tubule.length)&&!drain(s))return s
  const loss=Math.min(s.stored,dt*drain(s)),waste=s.stored?s.waste*(loss/s.stored):0
  const next={...s,stored:s.stored-loss,out:s.out+loss,waste:s.waste-waste,wasteOut:s.wasteOut+waste}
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
export const stage=s=>s.gate?'출구 이완 · 방광벽 수축':s.left.tubule.length||s.right.tubule.length?'여과 → 세뇨관':
  s.left.queue.length||s.right.queue.length?'재흡수 → 오줌관':s.stored?'방광에 모임 · 출구 닫힘':'출구 닫힘'
export function reading(s){
  const f=v=>v.toFixed(2),both=fn=>f(fn(s.left)+fn(s.right))
  return ['혈액에 남음 · 혈구와 큰 단백질',
    '거른 물 · 오른쪽 '+f(s.right.filtered)+' / 왼쪽 '+f(s.left.filtered),
    '세뇨관 속 · 물 '+both(pending)+' / 포도당 '+both(k=>sum(k.tubule,'glucose'))+' / 노폐물 '+both(k=>sum(k.tubule,'waste')),
    '혈액으로 돌아감 · 물 '+both(k=>k.returned)+' / 포도당 '+both(k=>k.glucoseBack),
    '오줌 (물 / 노폐물) · 오줌관 '+both(transit)+' / '+both(k=>sum(k.queue,'waste'))+
    ' · 방광 '+f(s.stored)+' / '+f(s.waste)+' · 몸 밖 '+f(s.out)+' / '+f(s.wasteOut),
    stage(s)].join('\n')
}
