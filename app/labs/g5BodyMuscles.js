import * as m from '../physics/g5BodyMuscles.js'
import {ink,rim,white,red,water} from './g5BodyScene.js'

export function draw({oval,pipe,label,hit,grip},s) {
  const {angle,flex,extend}=m.measure(s)
  const a=angle*Math.PI/180, cx=218, cy=212
  const tip=[cx+129*Math.sin(a),cy-129*Math.cos(a)]
  pipe([[cx,41],[cx,cy],tip],24,'#d4bc8d',1)
  pipe([[cx,41],[cx,cy],tip],16,white,2)
  oval(cx,cy,90,90,rim,3)
  oval(cx,cy,77,77,'#b7cbda',4)
  pipe([[cx,cy],[cx+34*Math.sin(a),cy-34*Math.cos(a)]],7,ink,5)
  oval(cx,cy,16,16,white,6)
  for (const side of [-1,1]) {
    const color=side===1?red:water, x=cx+side*44
    const active=s.side===side, tension=side===1?flex:extend
    const bottom=137+(active?-72*s.depth:Math.abs(angle-100)*.45)
    const slack=active?Math.max(0,1-5*s.depth):1
    oval(x,(bottom+32)/2,34+6*tension,bottom-32,color,4)
    pipe([[x,bottom],[x-side*11*slack,(bottom+cy)/2],[x,cy]],6,tension?ink:rim,5)
    const name=side===1?'굽힘':'폄'
    label(x,16,name+' 근육',17)
    if (!s.side || active) {
      for (let i=0;i<=5;i++) {
        const y=137-72*i/5
        pipe([[x+side*34,y],[x+side*(i===5?48:41),y]],3,rim,2)
      }
      grip(x,bottom,'↑')
      hit(name,x,bottom,82,75,name+' 근육 당기기',
        (p,dx,dy)=>m.pull(p,side,s.depth-dy/72),m.release)
    }
  }
  label(74,164,'줄 = 힘줄')
  label(84,218,'팔꿈치 축')
  label(402,tip[1],'아래팔뼈')
  label(172,292,'안쪽 각도 '+Math.round(angle)+'°')
  label(380,60,'시작 100°')
}
