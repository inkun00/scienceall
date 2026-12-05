import * as m from '../physics/g5BodyDigestion.js'
import {along, ink, white, gold, red, rose, mint} from './g5BodyScene.js'

export function draw({oval,box,pipe,label,hit,grip},s) {
  const n=m.biteCount(s), t=s.time??0, jaw=152-66*s.jaw
  const throat=[[83,76],[175,76],[270,76],[365,76]]
  const exit=[[365,76],[398,104],[408,161],[365,190],[288,191]]
  pipe(throat,26,rose)
  pipe(exit,26,rose)
  oval(371,84,111,88,rose,1,-.35)
  label(368,22,'위')
  label(225,45,'식도 →')
  box(83,36,116,29,red,2)
  box(83,jaw+16,116,29,red,2)
  for (let i=-2;i<=2;i++) {
    box(83+i*21,54,20,23,white,3)
    box(83+i*21,jaw,20,22,white,3)
  }
  label(82,15,'입')
  if (s.time===null && s.bites.length<3) {
    grip(83,jaw+29,'↑')
    hit('jaw',83,jaw+15,128,73,'아래턱 올리기',
      (p,dx,dy)=>m.closeJaw(p,-dy/66),m.openJaw)
  }
  box(278,198,233,81,'#ffe0cc',1)
  pipe([[169,240],[389,240]],10,rose,2)
  box(278,277,233,56,'#ac344c',1)
  label(250,137,'작은창자 안')
  label(83,237,'작은창자 벽')
  label(86,276,'혈액')
  label(240,324,'이후 큰창자에서 물을 더 흡수해요.',17)
  const {starch}=m.balance(n,t)
  const [cols,rows]=m.cuts(n)
  const [x,y]=t<1.6?along(throat,t/1.6):along(exit,(t-2.6)/1.4)
  const scale=Math.sqrt(starch/m.dose)
  for (let i=0;i<cols;i++) for (let j=0;j<rows;j++) {
    const w=60*scale/cols, h=27*scale/rows
    box(x+(i-(cols-1)/2)*(w+3),y+(j-(rows-1)/2)*(h+3),w,h,gold,5)
  }
  for(let i=0;i<m.dose-starch;i++){
    const f=(t-m.breakdownTime(n,i))/m.transferDelay
    const col=181+18*i
    const point=f<1
      ? along([[288,192],[col,214],[col,224],[col,240]],f)
      : along([[col,240],[col,277]],t===m.stopTime ? 1 : (f-1)*5)
    oval(...point,15,15,mint,6)
  }
  oval(181,103,13,13,gold,3)
  label(211,103,'녹말',16,ink)
  oval(245,103,13,13,mint,3)
  label(280,103,'포도당',16,ink)
}
