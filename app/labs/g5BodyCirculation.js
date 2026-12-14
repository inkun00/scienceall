import {levels} from '../physics/g5BodyCirculation.js'
import {brass,orange,rubber} from './g5BodyScene.js'

export function build({scene,group,cup,shadow,turn,ring,cylinder,tube,grip,ball,box,print}){
  const p=group(scene,240,0,0)
  function liquid(parent,r,base){
    const m=cylinder(parent,0,base,0,r,1,'water')
    const edge=ring(parent,0,base,0,r-1,.87,'#ce5164')
    const glint=tube(parent,[[-.96*r,0,.26*r],[-.85*r,0,.5*r],[-.6*r,0,.78*r]],.72,'#fbdee2')
    return h=>{
      m.position.y=base+h/2
      m.scale.y=h
      glint.position.y=edge.position.y=base+h
    }
  }
  const jars=[-138,138].map(x=>{
    const g=group(p,x,35,0)
    cup(g,51,132,15,10)
    print(g,0,122,51,'mL')
    shadow(240+x,35.15,0,64)
    return liquid(g,48,6)
  })
  // Inverted cup under a PET bottle. A sealed dropper bulb pressurizes air.
  const stand=group(p,0,116,0)
  stand.rotation.z=Math.PI
  cup(stand,50,81,100)
  shadow(240,34,0,68)
  turn(p,[[0,116],[41,116],[48,123],[48,215],[45,224],[19,242],[16,246],[16,255]],'glass')
  for(const y of [123,132,213,220])ring(p,0,y,0,y===220?47:48,2,'glass')
  const tank=liquid(p,46,121)
  for(const v of [10,20,30,40]){
    const height=121+55*v/34
    print(p,-19,height,45,v)
    box(p,0,height,48,10,1.3,1,'#355164')
  }
  cylinder(p,0,251,0,18,15,brass)
  ring(p,0,245,0,18,2,'#c48b30')
  const bulb=grip('pump',turn(group(p,0,257),[[11,0],[12,10],[23,19],[29,29],[30,40],[27,50],[18,59],[0,64]],rubber))
  ring(p,0,258,0,13,2,'#155763')
  ring(p,0,248,0,18,1.5,'#e7af42')
  // Upper inlet sleeve inside bottle. Lower outlet sleeve outside.
  const flows=[]
  for(const [points,c] of [
    [[[-151,56,0],[-151,180,0],[-145,201,0],[-123,204,0],[-45,204,0],[-23,201,0],[-20,187,0]],orange],
    [[[21,135,0],[21,169,0],[27,181,0],[49,184,0],[98,184,0],[144,181,0],[150,168,0],[150,56,0]],'#277aae']
  ]){
    const shift={value:0}
    flows.push(shift)
    const fluid=tube(p,points,4.4,c===orange?'#df594d':'#b6486a')
    fluid.material.onBeforeCompile=shader=>{
      shader.uniforms.shift=shift
      shader.vertexShader='varying float path;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npath=uv.x;')
      shader.fragmentShader='varying float path;uniform float shift;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        diffuseColor.rgb+=vec3(.55,.29,.18)*smoothstep(.86,.96,cos(44.*(path-shift)));
      `)
    }
    tube(p,points,6,'glass')
  }
  for(const [x,y] of [[-46,204],[46,184]])ball(p,x,y,0,7,11,11,'#d9b27b')
  function sleeve(g,color){
    ring(g,0,0,0,7,1.6,color)
    ring(g,0,-32,0,7,1.6,color)
    return ball(g,0,-16,0,11,19,11,color)
  }
  const inlet=sleeve(group(p,-20,188,0),orange)
  const outlet=grip('valve',group(p,63,184,0))
  outlet.rotation.z=Math.PI/2
  for(const x of [-151,150])for(const y of [62,66])ring(p,x,y,0,6,.95,'#ae5367')
  const flap=sleeve(outlet,'#286cb4')
  const spacer=ring(outlet,0,-16,0,12,2.5,brass)
  return s=>{
    levels(s).forEach((ml,i)=>jars[i](ml*1.5))
    flows[0].value=s.drawn*.045
    flows[1].value=(s.sent-s.back)*.045
    tank(55*(34-10*s.depth)/34)
    bulb.scale.set(1+.09*s.depth,1-.51*s.depth,1+.09*s.depth)
    inlet.scale.x=s.direction<0&&s.depth>0&&levels(s)[0]>10?13:6
    flap.scale.x=s.open||s.direction>0&&s.depth?13:6
    spacer.visible=s.open
  }
}
