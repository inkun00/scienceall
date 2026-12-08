export const title='과자와 스타킹'
export const guideItems=['공이를 좌우로 옮기며 아래로 눌러요. 봉지의 노란 지퍼를 오른쪽 끝으로 밀어 과자를 붓고, 물컵을 깔때기 위로 옮겨 아래로 기울이세요. 스타킹을 옆으로 당겨 짜 보세요.',
'과자를 같은 질량의 다섯 구역으로 나눴어요. 공이 밑면과 겹친 폭과 접촉 후 누른 깊이만큼 미세 부스러기가 생겨요. 같은 곳을 다시 누르면 부스러기 덩어리가 더 쪼개져요. 그림은 가루까지 모아서 크게 보여 줘요. 통과할 가루의 양은 구역마다 가장 세게 눌린 정도로 정해 중복해서 세지 않아요. 물은 컵 가장자리에서 수직으로 떨어져요. 스타킹을 통과하는 물의 양에 비례해 고운 가루가 빠져요. 실제 흡수량이나 포도당을 측정할 수는 없어요.']
export const goal='과자를 모두 부은 뒤 물 60 mL를 흘리지 않고 모두 걸러요. 그대로 둔 과자와 가루가 1 g 이상 생긴 과자를 비교하세요.'
export const initial=()=>({x:0,jaw:0,pieces:whole,parts:Array(5).fill(0),bag:0,drop:0,cup:0,tilt:0,water:60,wet:0,spill:0,catch:0,powder:0,squeeze:0})
export const fine=s=>2*s.parts.reduce((a,b)=>a+b,0)
export const spout=s=>106+278*s.cup
export const aligned=s=>Math.abs(spout(s)-345)<65
// The cup pivots at the lip. The liquid left below it falls with tilt.
const slices=Array.from({length:24},(_,i)=>{
  const x=(i+.5)*54/24-27
  return [28-x,Math.sqrt(27**2-x*x)]
})
const area=slices.reduce((a,b)=>a+b[1],0)
function below(tilt,h){
  const a=tilt*Math.PI/2,sin=Math.sin(a),height=63*Math.cos(a)
  return 75*slices.reduce((n,[x,w])=>n+w*Math.max(0,Math.min(1,1+(h-x*sin)/height)),0)/area
}
export const target=s=>below(s.tilt,0)
export function waterLine(s){
  let lo=-63,hi=56
  for(let i=0;i<12;i++){
    const mid=(lo+hi)/2
    if(below(s.tilt,mid)<s.water)lo=mid
    else hi=mid
  }
  return hi
}
// Partition each 2 g strip by oblique cuts. Both children share the cut,
// so area (and mass) is conserved. A bounded tree also bounds GPU storage.
const length=([x,y],[u,v])=>Math.hypot(x-u,y-v)
function piece(points,zone,seed,level=0){
  let [a,b,c,d]=points
  const area=points.reduce((n,[x,y],i)=>{
    const [u,v]=points[(i+1)%4]
    return n+x*v-y*u
  },0)/2
  const p={points,zone,level,mass:area/396,load:0,
    x:(a[0]+b[0]+c[0]+d[0])/4,y:(a[1]+b[1]+c[1]+d[1])/4}
  if(level<5&&area>35){
    if(length(a,b)+length(c,d)<length(b,c)+length(d,a))[a,b,c,d]=[b,c,d,a]
    const cut=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*(.5+.115*Math.sin(seed*7+k)))
    const u=cut(a,b,1),v=cut(d,c,4)
    p.children=[piece([a,u,v,d],zone,2*seed,level+1),piece([u,b,c,v],zone,2*seed+1,level+1)]
  }
  return p
}
const whole=Array.from({length:5},(_,i)=>{
  const x=i*22-55
  return piece([[x,-18],[x+22,-18],[x+22,18],[x,18]],i,i+5)
})
const compression=depth=>Math.max(0,(depth-.72)/.28)
// Integrate only rising local pressure, including a loaded sideways sweep.
function fracture(pieces,from,to,prev,next){
  const pressure=(p,x,depth)=>compression(depth)*Math.min(1,Math.max(0,
    (20+Math.sqrt(p.mass*396)*.38-Math.hypot(x-p.x,p.y))/10))
  const out=[]
  function press(p,work){
    if(!p.children||work<=0){out.push(p);return}
    const load=p.load+work,limit=p.level?.62:.24
    if(load<limit){out.push({...p,load});return}
    for(const child of p.children)press(child,Math.min(load-limit,pressure(child,to,next)))
  }
  for(const p of pieces)press(p,pressure(p,to,next)-pressure(p,from,prev))
  return out
}
export function move(s,id,v,w){
  if(id==='pestle'&&!s.bag&&!s.drop){
    const x=150*v-75
    const parts=s.parts.map((old,i)=>{
      // Sweep the contact patch between input samples, including a quick
      // sideways grind under load. Unloading cannot undo a fracture.
      const c=22*(i-2),steps=Math.max(1,Math.ceil(Math.abs(x-s.x)/2))
      for(let j=1;j<=steps;j++){
        const at=s.x+(x-s.x)*j/steps,depth=s.jaw+(w-s.jaw)*j/steps
        const width=Math.max(0,Math.min(at+20,c+11)-Math.max(at-20,c-11))
        old=Math.max(old,width/22*Math.max(0,(depth-.72)/.28))
      }
      return Math.min(1,old)
    })
    let pieces=s.pieces
    if(Math.max(w,s.jaw)>.72){
      const steps=Math.max(1,Math.ceil(Math.abs(x-s.x)/2))
      const at=j=>s.x+(x-s.x)*j/steps,depth=j=>s.jaw+(w-s.jaw)*j/steps
      for(let j=1;j<=steps;j++)pieces=fracture(pieces,at(j-1),at(j),depth(j-1),depth(j))
    }
    return {...s,x,jaw:w,parts,pieces}
  }
  if(id==='bag'&&s.drop<1)return {...s,bag:v,jaw:0}
  if(id==='cup'&&s.drop===1)return {...s,cup:v,tilt:w}
  if(id==='sock'&&s.drop===1)return {...s,squeeze:v}
  return s
}
export function step(s,dt){
  if(s.bag>.88&&s.drop<1)return {...s,drop:Math.min(1,s.drop+(s.bag-.88)*10*dt)}
  const pour=Math.min(Math.max(0,s.water-target(s)),42*s.tilt*dt)
  const wet=s.wet+(aligned(s)?pour:0)
  const out=Math.min(wet,(1.8+40*s.squeeze)*Math.sqrt(wet/60)*dt)
  if(!pour&&!out)return s
  return {...s,water:s.water-pour,wet:wet-out,spill:s.spill+(aligned(s)?0:pour),
    spillX:pour&&!aligned(s)?spout(s):s.spillX,catch:s.catch+out,powder:fine(s)*(s.catch+out)/60}
}
const f=x=>(Math.abs(x)<.05?0:x).toFixed(1)
export function reading(s){
  return '과자 10 g 중 가루 '+f(fine(s))+' g · 봉지 '+f(10*(1-s.drop))+' / 천 '+f(10*s.drop-s.powder)+' / 통과 '+f(s.powder)+' g · 물컵 '+f(s.water)+' / 천 '+f(s.wet)+' / 그릇 '+f(s.catch)+' / 흘림 '+f(s.spill)+' mL'
}
export function result(s){
  if(!s.spill&&s.drop===1&&s.water===0&&s.wet===0&&(!fine(s)||fine(s)>=1))
    return [+!!fine(s),'물 60 mL · 가루 '+f(fine(s))+' g · 통과 '+f(s.powder)+' g · 남음 '+f(10-s.powder)+' g']
}
