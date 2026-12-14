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
  ring(p,124,213,-40,11,2,steel)
  rod(p,[124,203,-40],[143,203,-35],3,steel)
  ball(p,145,203,-35,7,9,5,brass)
  const stop=grip('tap',group(p,0,139,24))
  // The red index turns with the plug. The gate above it opens to
  // twice the horizontal half-gap; each bead has to clear both edges.
  box(stop,18,0,10,16,3,1.2,'#a64320')
  ring(p,0,139,24,34,1.4,steel,true)
  for(let i=0;i<=10;i++){
    const a=i*Math.PI/20
    rod(p,[36*Math.cos(a),139-36*Math.sin(a),24],[(i%5?39:43)*Math.cos(a),139-(i%5?39:43)*Math.sin(a),24],1,'#264153')
  }
  const jaws=[-1,1].map(()=>box(p,0,161,0,11,4,22,'#bd8136'))
  const housing=cylinder(p,0,139,8,17,30,rubber)
  housing.rotation.x=Math.PI/2
  ball(stop,0,0,0,14,14,5,brass)
  box(stop,0,0,4,57,11,10,brass)
  for(const x of [-28,28])ball(stop,x,0,4,6,6,5,brass)
  for(const x of [-48,-16,16,48])ball(p,x,218,-32,12,12,12,'#cf3a47')
  // Row colours distinguish the three blue water groups on either side.
  const lanes=groups.map(id=>grip(id,group(p)))
  const laneId=i=>rows.findIndex(row=>row.includes(i))
  const beads=Array.from({length:12},(_,i)=>ball(lanes[laneId(i)],0,0,0,size(i)/2,size(i)/2,size(i)/2,['#008659','#1482da','#265cb5','#39b4e3','#edab16'][laneId(i)]))
  return s=>{
    stop.rotation.z=-s.turn*Math.PI/2
    jaws.forEach((jaw,i)=>{jaw.position.x=(i?1:-1)*(5.5+s.turn*10)})
    beads.forEach((b,i)=>{
      const x=(i%6-3)*16,z=i<6?0:48
      const t=s.beads[i],slide=clamp(t*2-1),fall=clamp((t-1)*1.20),roll=clamp((t-1.68)/.32)
      const lane=((i%6)-2.5)*14, row=i<6?-9:9
      const shelf=171+Math.abs(lane)*.55
      const col=laneId(i),shift=2*s.sort[col]-1
      const dest=(col-2)*25+150*shift
      // A released bead rolls to the throat, falls under gravity, then
      // rolls into its lane. Raised groups clear the 44-unit cup rims.
      const lift=76*Math.min(1,5*Math.abs(shift),5*(1-Math.abs(shift)))
      const travel=clamp((t-1)*5.5),base=6+size(i)/2
      const tube=clamp((fall-.22)/.78)
      const h=(1-travel)*shelf+travel*(167-(167-base)*tube**2)
      const arrival=roll**2*(3-2*roll)
      b.position.set((x+8*(1-clamp(t*8)))*(1-slide)+lane*slide*(1-travel)+dest*arrival,
        (208+size(i)/2)*(1-slide)+h*slide+lift,
        z*(1-slide)+row*slide*(1-travel)+(30+(rows[col].indexOf(i)-(rows[col].length-1)/2)*17)*arrival)
      b.rotation.z=-dest*arrival/(size(i)/2)
    })
  }
}
