export const title='줄과 팔꿈치'
export const guideItems=['두 고리를 따로 올리거나 내려요. 아래팔의 파란 추를 축에서 멀리 밀면 같은 당김에도 각도가 달라질까요?',
'폄 줄은 축에 고정한 실패에 감겨요. 줄이 지나가는 길이가 줄의 자연 길이를 넘을 때만 장력이 생겨요. 장력의 회전 효과, 추의 무게와 축의 복원력이 균형을 이루는 각도를 구해요. 마찰과 흔들림은 생략해요.']
export const goal='추는 처음 자리에 두고 한쪽 고리만 끝까지 올려요. 굽힘과 폄을 각각 기록하세요.'
export const initial=()=>({굽힘:0,폄:0,load:0})
export const move=(s,id,v)=>({...s,[id]:v})
export const radius=s=>42+82*s.load
const rad=Math.PI/180
export function forces(s,a,legacy=false){
  const sin=Math.sin(a),cos=Math.cos(a)
  let torque=1.2*(95*rad-a)+.005*radius(s)*sin
  const bands=[-1,1].map(side=>{
    if(side<0&&!legacy){
      // Cord unwinds tangentially from a 20-unit spool fixed to the forearm.
      const stretch=55*s.폄+20*(95*rad-a)-11,force=.85*Math.max(0,stretch)
      torque+=force*.20
      return {stretch,force}
    }
    const r=side*26,x=side*56,y=52+55*s[side>0?'굽힘':'폄']
    const length=Math.hypot(x-r*sin,y-r*cos)
    const stretch=length-(side>0?74:62),force=Math.max(0,stretch)*.11
    torque+=force*r*(x*cos-y*sin)/length*.01
    return {stretch,force}
  })
  return {angle:a/rad,bands,torque}
}
export function measure(s,legacy=false){
  let lo=35*rad,hi=(legacy?165:180)*rad
  for(let i=0;i<28;i++){
    const a=(hi+lo)/2
    if(forces(s,a,legacy).torque>0)lo=a
    else hi=a
  }
  return forces(s,(hi+lo)/2,legacy)
}
export function reading(s,legacy=false){
  const {angle,bands}=measure(s,legacy)
  return '안쪽 각도 '+angle.toFixed(1)+'° · 추 거리 '+radius(s).toFixed(0)+'칸 · '+bands.map(({force},i)=>(i?'굽힘':'폄')+' '+(force?force.toFixed(2)+' N':'느슨함')).join(' · ')
}
export function result(s,legacy=false){
  if(!s.load&&Math.abs(s.굽힘-s.폄)===1)return [s.굽힘,reading(s,legacy)]
}
