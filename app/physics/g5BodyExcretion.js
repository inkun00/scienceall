export const title='체와 세 컵'
export const guideItems=['노란 꼭지를 아래로 끌어 폭을 조절해요. 가운데 컵에 다 모인 줄부터 좌우로 옮겨요. 빨강 4개는 체에 남아요.',
'② 같은 줄의 구슬을 왼쪽(혈액)이나 오른쪽(오줌)으로 끌어요. 초록은 몸에 필요한 영양소, 노랑은 노폐물, 파랑은 물이에요. 잘못 옮기면 반대쪽으로 다시 끌어요. 혈액에 남길 것과 오줌으로 내보낼 것을 구슬로 나타냈어요.']
export const goal='영양소는 모두 혈액으로, 노폐물은 모두 오줌으로 옮겨요. 물 8개 중 5개를 돌려보낼 때와 7개를 돌려보낼 때를 기록해요.'
export const groups=['포도당 2','물 5','물 2','물 1','노폐물 2']
export const rows=[[1,4],[0,2,3,5,6],[8,9],[11],[7,10]]
export const size=i=>i%3===1?12:8
export const initial=()=>({turn:0,started:false,beads:Array(12).fill(0),credit:0,sort:groups.map(()=>.5)})
export const gathered=(s,i)=>!!rows[i]&&rows[i].every(j=>s.beads[j]===2)
export function move(s,id,v){
  if(id==='tap')return {...s,turn:v,started:s.started||v>0}
  if(!gathered(s,groups.indexOf(id)))return s
  return {...s,sort:s.sort.map((x,i)=>groups[i]===id?v:x)}
}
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
function sieve(s){
  const [top,inside,fall,caught]=counts(s)
  return '꼭지 폭 '+(20*s.turn).toFixed(2)+'칸 · 체 '+top+' + 깔때기 '+inside+' + 낙하 '+fall+' + 비커 '+caught+' = 16개'
}
export function collected(s,side){
  const n=rows.map((row,i)=>s.sort[i]===side?row.length:0)
  return {water:n[1]+n[2]+n[3],sugar:n[0],waste:n[4]}
}
export function reading(s){
  if(!s.beads.includes(2))return '① 크기로 거르기 · '+sieve(s)
  const line=side=>{
    const {water,sugar,waste}=collected(s,side)
    return '물 '+water+' · 포도당 '+sugar+' · 노폐물 '+waste
  }
  const waiting=rows.reduce((a,row,i)=>a+(s.sort[i]>0&&s.sort[i]<1?row.filter(j=>s.beads[j]===2).length:0),0)
  const status=counts(s)[3]===12?'① 체에 4개 · 통과 12개':sieve(s)
  return status+' · 옮길 구슬 '+waiting+'개\n② 혈액 컵 ← '+line(0)+'\n오줌 컵 → '+line(1)
}
export function result(s){
  const {water,sugar,waste}=collected(s,0)
  if(counts(s)[3]===12&&s.sort.every(x=>x===0||x===1)&&sugar===2&&!waste&&[5,7].includes(water))
    return [+(water===7),reading(s)]
}
export function legacyResult(s){
  if(s.turn===1&&counts(s)[3]===12)return [1,sieve(s)]
  if(s.turn>=.45&&s.turn<=.6&&s.beads.every((b,i)=>b===(size(i)===8?2:1)))return [0,sieve(s)]
}
