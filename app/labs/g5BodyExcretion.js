import {size,groups,rows} from '../physics/g5BodyExcretion.js'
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
  for(const x of [-150,0,150])cup(group(p,x,0,30),69,44,50)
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
  const jaws=[-1,1].map(()=>box(p,0,161,0,11,4,22,'#bd8136'))
  const housing=cylinder(p,0,139,8,17,30,rubber)
  housing.rotation.x=Math.PI/2
  ball(stop,0,0,0,14,14,5,brass)
  box(stop,0,0,4,57,11,10,brass)
  for(const x of [-28,28])ball(stop,x,0,4,6,6,5,brass)
  for(const x of [-48,-16,16,48])ball(p,x,218,-32,12,12,12,'#cf3a47')
  const lanes=groups.map(id=>grip(id,group(p)))
  const laneId=i=>rows.findIndex(row=>row.includes(i))
  const beads=Array.from({length:12},(_,i)=>ball(lanes[laneId(i)],0,0,0,size(i)/2,size(i)/2,size(i)/2,laneId(i)===0?'#008659':i%3===1?'#edab16':'#238de9'))
  return s=>{
    stop.rotation.z=-s.turn*Math.PI/2
    jaws.forEach((jaw,i)=>{jaw.position.x=(i?1:-1)*(5.5+s.turn*10)})
    beads.forEach((b,i)=>{
      const x=(i%6-3)*16,z=i<6?0:48
      const t=s.beads[i],slide=clamp(t*2-1),fall=clamp((t-1)*1.35),roll=clamp((t-1.74)/.26)
      const lane=((i%6)-2.5)*14, row=i<6?-9:9
      const shelf=171+Math.abs(lane)*.55
      const col=laneId(i),shift=2*s.sort[col]-1
      const dest=(col-2)*25+150*shift
      const lift=60*Math.min(1,6*Math.abs(shift),6*(1-Math.abs(shift)))
      b.position.set((x+8*(1-clamp(t*8)))*(1-slide)+lane*slide*(1-clamp(fall*4))+dest*roll,
        (208+size(i)/2)*(1-slide)+shelf*slide-(shelf-6-size(i)/2)*fall**2+lift,
        z*(1-slide)+row*slide*(1-clamp(fall*4))+(30+(rows[col].indexOf(i)-(rows[col].length-1)/2)*17)*roll)
    })
  }
}
