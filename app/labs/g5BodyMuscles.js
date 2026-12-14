import {measure,radius} from '../physics/g5BodyMuscles.js'
import {steel,brass,rubber,orange} from './g5BodyScene.js'

export function build({scene,group,box,ball,cylinder,ring,rod,grip,shadow,tube,print}){
  const p=group(scene,208,153,0), wood='#b67c4c', card='#e7bc79'
  box(p,0,-127,-24,190,16,76,wood)
  box(p,0,10,-41,24,260,19,wood)
  box(p,0,139,-22,150,18,34,wood)
  shadow(208,17,-23,119,58)
  const polar=(r,a,z)=>[r*Math.sin(a*Math.PI/180),r*Math.cos(a*Math.PI/180),z]
  const scale=cylinder(p,0,0,-17,99,4,'#f5f1da')
  scale.rotation.x=Math.PI/2
  ring(p,0,0,-13,99,1.7,steel,true)
  for(let a=0;a<=180;a+=5)rod(p,polar(a%10?89:82,a,-13),polar(96,a,-13),a%10?.65:1.1,'#35596b')
  for(let a=30;a<=150;a+=30)print(p,...polar(68,a,-13),a)
  function pin(g,x,y,z){
    const shaft=cylinder(g,x,y,z-7,3,16,steel)
    shaft.rotation.x=Math.PI/2
    ring(g,x,y,z,5,1,'#744b28',true)
    ball(g,x,y,z+1,5,5,2.4,brass)
  }
  function strip(g,y,h){
    box(g,0,y,0,32,h,4,card)
    box(g,0,y,2.1,31,h-1,.6,'#f4d69f')
  }
  strip(p,67,166)
  pin(p,0,138,4)
  const fore=group(p,0,0,6)
  strip(fore,49,172)
  box(fore,0,99,3,2,68,.7,rubber)
  pin(fore,0,0,5)
  for(const x of [-77,77]){
    cylinder(p,x,-135,-23,9,3,'#364555')
    ball(p,x,-118,-23,6,2,6,steel)
  }
  for(let i=0;i<=8;i++)
    box(fore,8,42+i*10,3.15,i%2?6:12,1,.8,'#564630')
  const weight=grip('load',group(fore,0,42,10))
  box(weight,0,0,0,35,16,12,'#286cb4')
  for(const x of [-15,15])box(weight,x,0,0,3,17,13,steel)
  box(weight,10,0,6.5,13,1.8,1,'#ebfbff')
  cylinder(weight,0,0,7,5.5,3,brass).rotation.x=Math.PI/2
  box(weight,0,0,8.8,7,1.4,.6,'#604936')
  const bands=[-1,1].map(side=>{
    const x=side<0?-20:56, end=side*26, color=side===1?orange:rubber
    if(side>0)pin(fore,0,end,6)
    else{
      cylinder(fore,0,0,8,19,7,wood).rotation.x=Math.PI/2
      ring(fore,0,0,8,20,1.3,'#604936',true)
      pin(fore,0,10,12)
    }
    pin(p,x,138,1)
    rod(p,[x,138,0],[x,51,0],2.4,steel)
    const handle=grip(side===1?'굽힘':'폄',group(p,x,0,21))
    box(handle,0,0,-10,18,20,22,color)
    ring(handle,0,0,2,14,4.5,color,true)
    ball(handle,0,0,3,10,10,4,brass)
    box(handle,0,0,7.1,11,1.6,.8,'#70472b')
    for(const height of [65,92.5,120])ring(p,x,height,0,3.1,1.35,'#4e6374')
    // Suspended rubber loop and cotton tie terminate on the moving pin.
    const elastic=group(p)
    tube(elastic,[[-1,0,0],[-5,4,0],[-6,19,0],[-3,38,0],[0,40,0],[3,38,0],[6,19,0],[5,4,0],[1,0,0]],2,color)
    const cord=Array.from({length:6},()=>rod(p,[0,0,0],[0,1,0],1.25,'#604936'))
    return (s,angle,band)=>{
      const d=s[side===1?'굽힘':'폄']
      handle.position.y=65+55*d
      const [u,v]=side<0?[-20,0]:polar(end,angle,0)
      const dy=handle.position.y-13-v, dx=x-u, len=Math.hypot(dx,dy)
      const t=17/len
      const a=[u+dx*t,v+dy*t,20]
      const slack=Math.max(0,-band.stretch)*.75
      let prev=[u,v,14]
      cord.forEach((place,i)=>{
        const k=(i+1)/cord.length
        const sag=slack*Math.sin(Math.PI*k)
        const next=[u+dx*t*k+side*sag,v+dy*t*k-.4*sag,14+6*k]
        place(prev,next)
        prev=next
      })
      elastic.position.set(...a)
      elastic.rotation.z=-Math.atan2(dx,dy)
      elastic.scale.set(1-.35*d,(len-17)/40,1)
    }
  })
  return s=>{
    const {angle,bands:tension}=measure(s)
    weight.position.y=radius(s)
    fore.rotation.z=-angle*Math.PI/180
    bands.forEach((fn,i)=>fn(s,angle,tension[i]))
  }
}
