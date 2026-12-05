export const title='물과 판막'
export const guideItems=['파란 판막을 눌러 벌리거나 닫아요. 초록 압착구를 아래로 누르고 멈추거나 되올려 보세요. 손을 떼면 천천히 복원돼요.',
'물이 찬 관과 압착구를 정량 펌프로 단순화했어요. 손으로 누른 만큼 물이 밀려 나고, 복원될 때 열린 관에서 물을 당겨요. 양쪽 관이 열리면 수면이 높은 쪽에서 더 많이 돌아와요. 관 끝 아래 10 mL는 빨아올리지 못해요. 정지 중 사이펀과 공기 압축은 생략해요.']
export const goal='판막을 먼저 정하고 압착구를 한 번 끝까지 눌렀다 놓으세요. 완전히 복원된 뒤 두 판막 조건을 기록하세요.'
export const initial=()=>({depth:0,open:false,sent:0,drawn:0,back:0,returning:false,dirty:false,peak:0,direction:0})
export const levels=s=>[40-s.drawn,40+s.sent-s.back]
export function stroke(s,v,heart=false){
  const diff=10*(v-s.depth)
  if(!diff)return s
  if(diff>0)return {...s,depth:v,sent:s.sent+diff,peak:Math.max(v,s.peak),direction:1}
  // Two identical intake resistances, fixed suction head plus available hydrostatic head.
  // For equal-area jars the head ratio stays constant during withdrawal.
  const [l,r]=levels(s), left=heart?40+10*s.depth:Math.max(0,l-10), right=s.open?Math.max(0,r-10):0
  const amount=Math.min(-diff,left+right)
  const back=right?Math.min(right,Math.max(amount-left,amount*(30+right)/(60+left+right))):0
  if(!amount)return s
  return {...s,depth:amount===-diff?v:s.depth-amount/10,drawn:s.drawn+amount-back,back:s.back+back,direction:-1}
}
export function move(s,id,v){
  if(id==='valve')return {...s,open:!s.open,dirty:s.sent>0}
  if(id==='release')return {...s,returning:true}
  return stroke({...s,returning:false},v)
}
export function step(s,dt,heart=false){
  if(!s.returning||!s.depth)return s
  return stroke(s,Math.max(0,s.depth-dt*1.1),heart)
}
const f=v=>v.toFixed(1)
export function reading(s){
  const [l,r]=levels(s)
  return (s.open?'출구 벌림':'역류 차단')+' · 왼쪽 '+f(l)+' + 펌프 '+f(34-10*s.depth)+' + 오른쪽 '+f(r)+' = 114 mL · 보냄 '+f(s.sent)+' − 역류 '+f(s.back)+' = 순이동 '+f(s.sent-s.back)+' mL'+(l<=10.001?' · 왼쪽 관 끝에 도달':'')
}
export function result(s){
  if(!s.dirty&&s.peak===1&&s.depth===0&&Math.abs(s.sent-10)<1e-7)
    return [+s.open,reading(s)]
}
