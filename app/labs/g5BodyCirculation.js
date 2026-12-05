import * as m from '../physics/g5BodyCirculation.js'
import {ink,rim,pale,white,water,gold,mint} from './g5BodyScene.js'

export function draw({box,pipe,label,hit,grip},s) {
  const poor='#842d50', rich='#c63438'
  box(240,49,460,88,white)
  label(50,50,'온몸')
  label(430,50,'폐')
  label(240,27,'→ 대정맥 → 오른심장 → 폐동맥 →',18,poor)
  label(240,71,'← 대동맥 ← 왼심장 ← 폐정맥 ←',18,rich)
  const filling=s.phase==='refill', pushing=s.phase==='press'&&s.depth>0
  const y=119+82*s.depth
  pipe([[80,265],[400,265]],20,rim,1)
  pipe([[80,265],[400,265]],13,water,2)
  m.levels(s).forEach((volume,i)=>{
    const x=i?406:74
    box(x,213,99,144,rim,3)
    box(x,212,88,133,pale,4)
    const height=volume*1.65
    box(x,278-height/2,86,height,water,5)
    label(x,121,i?'받는 통':'주는 통')
    label(x,310,Math.round(volume*10)/10+' mL')
  })
  box(240,227,87,112,rim,3)
  box(240,226,76,103,pale,4)
  const h=82*(1-s.depth)
  box(240,275-h/2,75,h,water,5)
  box(240,y+67,75,14,ink,6)
  box(240,y+30,14,66,rim,6)
  for (const stop of [119,201]) box(288,stop,16,3,rim,3)
  grip(240,y,'↓')
  if(s.phase==='press') hit('pump',240,y,94,66,'펌프 누르기',
    (p,dx,dy)=>m.press(p,s.depth+dy/82),m.release)
  for (const [x,opened,color] of [[159,filling,mint],[321,s.open||pushing,gold]]) {
    pipe([[x,255],opened?[x+18,256]:[x,274]],8,color,6)
  }
  label(159,196,'입구',17)
  label(320,196,'출구',17)
  label(159,229,filling?'→':'닫힘',18)
  label(321,229,pushing?'→':filling&&s.open?'←':s.open?'열림':'닫힘',18)
  label(240,307,s.open?'출구 판막 열어 둠':'출구 판막 작동')
  if(m.actionLabel(s)) hit('valve',321,247,71,84,'출구 판막 바꾸기',null,m.toggle)
}
