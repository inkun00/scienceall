import {brass,steel,rubber,clamp} from './g5BodyScene.js'

// A size sieve only. No plumbing here can select water for reabsorption.
export function build({scene,group,cylinder,box,cup,shadow,ball,turn,ring,rod,grip}){
  const p=group(scene,220,28,0)
  shadow(245,24,-6,125,82)
  box(p,115,4,-35,82,8,89,'#34485d')
  cylinder(p,124,138,-40,5,272,steel)
  rod(p,[124,203,-40],[74,203,-26],5,steel)
  cylinder(p,124,203,-40,10,24,rubber)
  ring(p,0,203,0,79,4,steel)
  cup(p,70,116,15)
  turn(p,[[13,92],[13,161],[78,199],[78,247],[76,247],[76,201],[11,162],[11,92]],'glass')
  ring(p,0,247,0,77,2,'#76a4b1')
  ring(p,0,92,0,12,1.3,steel)
  ring(p,0,207,0,75,2,steel)
  for(let i=-56;i<=56;i+=16){
    const r=Math.sqrt(75**2-i**2)
    rod(p,[-r,207,i],[r,207,i],1,steel)
    rod(p,[i,207,-r],[i,207,r],1,steel)
  }
  const stop=grip('tap',group(p,0,139,24))
  const housing=cylinder(p,0,139,8,17,30,rubber)
  housing.rotation.x=Math.PI/2
  ball(stop,0,0,0,14,14,5,brass)
  box(stop,0,0,4,57,11,10,brass)
  for(const x of [-28,28])ball(stop,x,0,4,6,6,5,brass)
  for(const x of [-48,-16,16,48])ball(p,x,218,-32,12,12,12,'#cf3a47')
  const beads=Array.from({length:12},(_,i)=>ball(p,0,0,0,6,6,6,i%3===1?'#edab16':'#238de9'))
  return s=>{
    const f=s.filter??0
    stop.rotation.z=(s.turn??0)*Math.PI/2
    beads.forEach((b,i)=>{
      const x=(i%6-3)*16,z=i<6?0:48
      const t=clamp(f*2.3-i*.11), slide=clamp(t*4-1), roll=clamp(t*5-4)
      // Initially balanced on the wires, then roll into the openings.
      b.position.set((x+8*(1-clamp(t*10)))*(1-slide)+((i%6)-2.5)*17*roll,
        214-22*clamp((t-.1)/.15)-28*slide-152*clamp((t-.5)/.3),
        z*(1-slide)+(i<6?-30:30)*roll)
    })
  }
}
