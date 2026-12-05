import {measure} from '../physics/g5BodyBreathing.js'
import {brass,rubber} from './g5BodyScene.js'

export function build({scene,group,turn,ring,cylinder,ball,tube,grip,shadow}){
  const p=group(scene,233,0,0)
  turn(p,[[109,95],[109,204],[106,211],[109,216],[106,229],[98,242],[79,255],
    [32,270],[25,275],[25,293]],'glass')
  for(const [y,r] of [[100,109],[111,109],[209,107],[217,109],[276,27],[282,26]])
    ring(p,0,y,0,r,2,'glass')
  cylinder(p,0,290,0,27,16,rubber)
  ring(p,0,282,0,27,2,'#116167')
  // Open, hollow straw and a sealed neck. Both branches enter tied balloons.
  turn(p,[[6,230],[6,323],[4,323],[4,230]],'#65c4cb')
  ring(p,0,323,0,5,.95,'#13546a')
  const bulbs=[-1,1].map(sign=>{
    const x=sign*45
    tube(p,[[0,233,0],[x*.78,210,0],[x,203,0],[x,193,0]],6,'#65c4cb')
    const neck=group(p,x,194,0)
    for(const y of [0,3])ring(neck,0,y,0,8,1.4,brass)
    const color=sign>0?'#ee656d':'#e7556a'
    cylinder(neck,0,0,0,8,12,color)
    ring(neck,0,6,0,8,1.6,color)
    return turn(neck,[[0,-60],[10,-58],[19,-53],[25,-45],[27,-35],[25,-25],[20,-17],[9,-8],[5,-3]],color)
  })
  const port=group(p,105,167,20)
  port.rotation.z=-Math.PI/2
  turn(port,[[13,0],[13,16],[10,16],[10,0]],'#52889c')
  const cap=grip('vent',group(port,0,18,0))
  cylinder(cap,0,0,0,18,19,brass)
  for(const y of [-6,6])ring(cap,0,y,0,17.5,1.5,'#bb7422')
  // Only the sleeve touches the bottle. The center stretches downward.
  turn(p,[[110,94],[110,106]],rubber)
  ring(p,0,102,0,110,2.2,brass)
  const skin=turn(group(p,0,94,0),[[0,-1],[13,-1],[26,-.81],[72,-.31],[110,0]],rubber)
  const knot=grip('membrane',group(p))
  cylinder(knot,0,6,0,9,19,rubber)
  ball(knot,0,-3,0,24,12,14,brass)
  shadow(233,12,0,103,61)
  const air=[0,1,2].map(()=>ball(p,0,0,6,3,4,3,'#fff7b5'))
  return s=>{
    air.forEach((m,i)=>{
      m.visible=!!measure(s).flow
      m.position.y=323-90*((i/3+s.lung*2)%1)
    })
    cap.position.y=25.5+29*s.vent
    const size=Math.cbrt(measure(s).volume)
    bulbs.forEach(b=>b.scale.setScalar(size))
    skin.scale.y=18+39*s.depth
    knot.position.y=94-skin.scale.y-13
  }
}
