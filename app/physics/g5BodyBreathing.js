export const title='막과 두 풍선'
export const guideItems=['옆마개를 좌우로 밀고 아래 고무막을 천천히 또는 빠르게 내려 보세요. 올리면 어떻게 될까요?',
'온도는 일정해요. 공기량은 대기압에서의 부피로 셉니다. 압력 × 부피는 공기량에 비례하고 풍선이 늘어날수록 탄성 압력이 커져요. 접힌 풍선과 관에 남는 공간, 병 벽 때문에 부피 범위를 0.20~2.50배로 두었어요. 두 통로의 흐름은 각 압력 차에 비례해요. 마개를 조금만 열어도 오래 기다리면 압력 차가 사라져요.']
export const goal='막을 움직이기 전에 옆마개를 완전히 닫거나 열어요. 막을 끝까지 내려 흐름이 멎으면 각각 기록하세요.'
export const initial=()=>({depth:0,vent:0,lung:1,outer:3,ambient:0,dirty:false,started:false})
export function move(s,id,v){
  return id==='vent'?{...s,vent:v,dirty:s.dirty||s.started&&v!==s.vent}
    :{...s,depth:v,started:s.started||v>0}
}
// P_l - P_o = k (V_l - 1) between the mechanical stops. At a stop
// the contact reaction takes the remaining pressure difference.
const bounded=v=>Math.max(.2,Math.min(2.5,v))
export function measure(s){
  const total=4+1.2*s.depth,k=.22
  let volume=bounded(total*s.lung/(s.lung+s.outer))
  for(let i=0;i<5;i++){
    const v=total-volume
    volume=bounded(volume+(s.lung/volume-s.outer/v-k*(volume-1))/(s.lung/volume**2+s.outer/v**2+k))
  }
  const pressure=s.outer/(total-volume)-1, air=s.lung/volume-1
  const quiet=Math.abs(air)<.00015&&(!s.vent||Math.abs(pressure)<.00015)
  return {volume,pressure,air,flow:quiet?0:-6*air,leak:quiet?0:-28*s.vent*pressure,quiet}
}
export function step(s,dt){
  const {flow,leak,quiet}=measure(s)
  if(quiet)return s
  const next={...s,lung:s.lung+flow*dt,outer:s.outer+leak*dt,ambient:s.ambient-(flow+leak)*dt}
  if(measure(next).quiet){
    // Finish the sub-resolution tail at the static solution; account for
    // the last exchange with the atmosphere in both compartments.
    const total=4+1.2*s.depth
    if(s.vent){next.lung=1;next.outer=total-1}
    else{
      const a=1.22+.22*total
      next.lung=bounded((a-Math.sqrt(a*a-.88*(1.22*total-next.outer)))/.44)
    }
    next.ambient=4-next.lung-next.outer
  }
  return next
}
const sign=x=>Math.abs(x)<.0005?'0.000':(x>0?'+':'')+x.toFixed(3)
export function reading(s,body=false){
  const a=measure(s)
  return (body?'가로막':'옆구멍 '+Math.round(100*s.vent)+'% · 막')+' '+Math.round(100*s.depth)+'% · '+(body?'폐':'풍선')+' '+a.volume.toFixed(3)+'배 · 대기 대비 압력 안 '+sign(a.air)+' / 밖 '+sign(a.pressure)+' atm · '+(a.flow>0?'들어옴':a.flow<0?'나감':'균형')+' '+sign(a.flow)+' 양/초'+(body?'':' · 옆구멍 '+sign(a.leak)+' 양/초')
}
export function result(s){
  const a=measure(s)
  if(!s.dirty&&s.depth===1&&[0,1].includes(s.vent)&&a.quiet)
    return [s.vent,(s.vent?'열림':'밀폐')+' · 바깥 '+sign(a.pressure)+' atm · 풍선 '+a.volume.toFixed(3)+'배']
}
