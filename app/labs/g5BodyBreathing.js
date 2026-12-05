import * as m from '../physics/g5BodyBreathing.js'
import {rim,pale,rose,mint,gold} from './g5BodyScene.js'

export function draw({oval,box,pipe,label,hit,grip},s) {
  const y=211+92*s.depth, scale=Math.cbrt(m.measure(s).volume)
  box(230,130,236,162,'#dbedf5')
  pipe([[112,211],[112,50],[348,50],[348,98]],10,rim,1)
  pipe([[348,128],[348,211]],10,rim,1)
  pipe([[230,12],[230,76]],13,mint,2)
  for(const x of [176,284]) {
    pipe([[230,75],[x,95],[x,125]],11,mint,2)
    oval(x,99+37*scale,65*scale,74*scale,rose,3)
  }
  pipe([[112,211],[166,211+60*s.depth],[230,y],[294,211+60*s.depth],[348,211]],10,mint,3)
  grip(230,y+12,'↕')
  hit('membrane',230,y,160,74,'고무막 당기기',
    (p,dx,dy)=>m.pull(p,s.depth+dy/92),m.release)
  const cap=s.open?165:113
  box(355,cap,23,43,s.depth?pale:gold,4)
  if(!s.depth) hit('vent',380,135,85,112,'옆구멍 마개 바꾸기',null,m.toggle)
  label(415,84,'옆구멍')
  label(415,115,s.open?'열림':'막힘')
  label(305,23,'공기 통로')
  label(151,23,'바깥 기준 0',16)
  label(56,118,'풍선')
  label(56,144,'(폐)')
  label(66,245,'고무막')
  label(66,271,'(가로막)')
  for(let i=0;i<=3;i++) box(357,211+92*i/3,19,3,rim)
  label(407,301,'3칸')
}
