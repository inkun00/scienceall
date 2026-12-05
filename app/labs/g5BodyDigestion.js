import * as T from 'three'
import {cuts,biteCount} from '../physics/g5BodyDigestion.js'
import {steel,brass,rubber,clamp} from './g5BodyScene.js'

export function build({scene,group,mesh,box,ball,cylinder,ring,turn,tube,shadow,grip,cup,material}){
  const board=group(scene,128,75,0)
  board.rotation.x=-1.04
  box(board,0,0,0,184,144,13,'#bc8550')
  box(board,0,0,7,182,142,3,'#e3b77e')
  shadow(128,29,0,98)
  const bag=group(scene)
  bag.rotation.order='ZXY'
  // Welded edges, bowed film with creases and a double zip.
  for(const sign of [-1,1]){
    const g=new T.PlaneGeometry(162,120,40,30), a=g.attributes.position
    for(let i=0;i<a.count;i++){
      const x=a.getX(i)/81,y=a.getY(i)/60
      const f=(1-x**4)*(1-y**4)
      a.setZ(i,sign*f*(11+2*Math.sin(28*x+11*y)*Math.abs(x)))
    }
    g.computeVertexNormals()
    mesh(bag,g,'glass')
  }
  tube(bag,[[-81,60,0],[-81,0,0],[-80,-58,0],[-65,-60,0],[65,-60,0],[80,-58,0],[81,0,0],[81,60,0]],1.5,'#8db7c8')
  for(const y of [49,55])box(bag,0,y,0,163,3,3,rubber)
  const zip=box(bag,72,53,0,14,11,6,brass)
  const pestle=grip('pestle',group(board,0,0,0))
  pestle.rotation.x=Math.PI/2
  turn(pestle,[[0,0],[20,0],[25,4],[27,15],[25,29],[16,42],[12,55],[12,97],[16,113],[16,122],[10,128],[0,129]],'#b47543')
  for(const y of [100,104,109])ring(pestle,0,y,0,14,1.5,brass)
  const crackers=Array.from({length:6},()=>{
    const p=group(scene)
    box(p,0,0,0,1,1,7,'#ad662c')
    box(p,0,0,3,1,.99,3,'#eaa948')
    for(const x of [-.29,0,.29])for(const y of [-.26,.26])
      ball(p,x,y,4.6,.028,.039,.45,'#915628')
    return p
  })
  const p=group(scene,345,29,0)
  cup(p,84,90,14)
  shadow(345,28,0,88)
  const juice=cylinder(p,0,6,0,81,1,'#e5ad5f')
  const sock=grip('sock',group(p,0,141,0))
  const knit=material('#aa775a')
  knit.transparent=true
  knit.depthWrite=false
  knit.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 knitUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nknitUV=uv;')
    shader.fragmentShader='varying vec2 knitUV;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 k=abs(sin(knitUV*vec2(120.,80.)));
      diffuseColor.a=.16+.52*(1.-smoothstep(.1,.55,min(k.x,k.y)));
      #include <opaque_fragment>`)
  }
  const stocking=turn(sock,[[0,-91],[17,-88],[31,-80],[34,-65],[32,-40],[28,-11],[29,0]],knit)
  const pulp=ball(sock,0,-65,0,29,24,28,'#c69853')
  ring(p,0,142,0,29,3,brass)
  turn(p,[[25,126],[25,146],[70,189],[71,195],[67,195],[22,147],[22,126]],'#4ea8aa')
  ring(p,0,195,0,70,2.2,rubber)
  cylinder(p,89,96,-26,4,192,steel)
  box(p,84,4,-25,44,8,72,'#33495e')
  tube(p,[[89,150,-26],[54,150,-26],[26,150,-14]],4,steel)
  ring(p,0,150,0,31,3,steel)
  const stream=tube(scene,[[344,228,0],[344,211,0],[345,165,0],[345,108,0]],4,'#d99f58')
  const drip=ball(p,0,38,0,3,14,3,'#dc9951')
  return s=>{
    const pour=s.pour??0, lift=clamp(pour*2), fall=clamp(pour*2-1), squeeze=s.squeeze??0
    pestle.visible=!pour
    pestle.position.z=32+60*(1-s.jaw)
    bag.position.set(128+174*lift,92+192*lift,10+60*lift)
    bag.rotation.set(-1.04*(1-lift),1.05*lift,-1.9*lift,'ZXY')
    stream.visible=fall>.22&&fall<.95
    if(fall===1){
      bag.position.set(128,92,10)
      bag.rotation.set(-1.04,0,0)
    }
    zip.position.x=72-144*lift
    const [nx,ny]=cuts(biteCount(s))
    bag.updateMatrixWorld()
    crackers.forEach((c,i)=>{
      c.visible=i<nx*ny && fall<1
      if(!c.visible)return
      const t=clamp(fall*1.35-i*.06)
      const x=((i%nx+.5)/nx-.5)*119,y=((Math.floor(i/nx)+.5)/ny-.5)*80-5
      c.position.copy(bag.localToWorld(new T.Vector3(x,y,0)))
      c.position.lerp(new T.Vector3(344,228,0),clamp(t*2))
      c.position.y-=125*clamp(t*2-1)
      c.quaternion.copy(bag.quaternion)
      c.scale.set(112/nx,72/ny,1).multiplyScalar(1-.86*clamp(2*t))
    })
    pulp.visible=fall>.6
    pulp.scale.set(29*(1-.45*squeeze),24,28)
    stocking.scale.x=1-.42*squeeze
    juice.visible=squeeze>0
    juice.scale.y=28*squeeze
    juice.position.y=6+14*squeeze
    drip.visible=squeeze>0&&squeeze<1
  }
}
