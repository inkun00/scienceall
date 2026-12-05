export const title='체와 꼭지'
export const guideItems=['노란 꼭지를 아래로 끌어 열고 위로 끌어 닫아요. 통로 폭에 따라 어떤 구슬이 멈출까요?',
'체의 틈은 14칸이에요. 빨강(지름 24)은 체에 남고 파랑(8)과 노랑(12)은 깔때기로 내려와요. 꼭지 틈보다 작은 구슬만 통과해요. 틈의 여유와 남은 구슬 높이에 따라 통과 속도가 달라진다고 가정해요. 끼임과 마찰은 생략해요. 체로 재흡수를 측정할 수 없어요.']
export const goal='꼭지 폭을 9~12칸 또는 최대 20칸으로 맞추고 통과할 구슬이 모두 도착하면 각각 기록하세요.'
export const size=i=>i%3===1?12:8
export const initial=()=>({turn:0,started:false,beads:Array(12).fill(0),credit:0})
export const move=(s,id,v)=>({...s,turn:v,started:s.started||v>0})
// 0 on screen, 0..1 above gate, 1 waiting, 1..2 falling, 2 caught.
export function step(s,dt){
  if(!s.started)return s
  const width=s.turn*20,waiting=s.beads.filter(b=>b===1).length
  const i=s.beads.findIndex((b,j)=>b===1&&width>size(j))
  let credit=i<0?0:s.credit+dt*Math.sqrt(waiting/12)*Math.sqrt(width-size(i))*2
  const beads=s.beads.map((b,j)=>b<1?Math.min(1,b+dt/(.55+j*.045)):
    b>1?Math.min(2,b+dt*2.2):i===j&&credit>=1?1.001:b)
  if(credit>=1)credit-=1
  return credit===s.credit&&beads.every((b,j)=>b===s.beads[j])?s:{...s,beads,credit}
}
export function counts(s){
  const count=fn=>s.beads.filter(fn).length
  return [4+count(b=>!b),count(b=>b>0&&b<=1),count(b=>b>1&&b<2),count(b=>b===2)]
}
export function reading(s){
  const [top,inside,fall,caught]=counts(s)
  return '꼭지 폭 '+(20*s.turn).toFixed(2)+'칸 · 체 '+top+' + 깔때기 '+inside+' + 낙하 '+fall+' + 비커 '+caught+' = 16개'
}
export function result(s){
  if(s.turn===1&&counts(s)[3]===12)return [1,reading(s)]
  if(s.turn>=.45&&s.turn<=.6&&s.beads.every((b,i)=>b===(size(i)===8?2:1)))return [0,reading(s)]
}
