import { detail as fluidDetail } from '../physics/fluidQuality.js';
import * as T from 'three'
import {spout,aligned,target,waterLine} from '../physics/g5BodyDigestion.js'
import {steel,brass,rubber,clamp} from './g5BodyScene.js'

export function build({scene,group,mesh,box,ball,cylinder,ring,turn,tube,shadow,grip,cup,material,rod}){
  const board=group(scene,128,75,0)
  board.rotation.x=-1.04
  box(board,0,0,0,184,144,13,'#bc8550')
  box(board,0,0,7,182,142,3,'#e3b77e')
  shadow(128,16.15,0,98)
  for(const x of [46,210])cylinder(scene,x,38,-55,5,44,steel)
  // A sliding clamp keeps the cup's rim at the same height when it tilts.
  cylinder(scene,25,152,-72,4,272,steel)
  box(scene,25,21,-72,45,10,45,'#34485d')
  rod(scene,[25,284,-72],[400,284,-72],3.35,steel)
  const pivot=group(scene)
  cylinder(pivot,0,0,-72,6,15,rubber).rotation.z=Math.PI/2
  cylinder(pivot,0,0,-39,3,67,steel).rotation.x=Math.PI/2
  ball(pivot,0,0,-4,6,6,4,brass)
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
  const zip=grip('zip',group(bag,-72,53,19))
  box(zip,0,0,-7,24,20,15,brass)
  ring(zip,0,0,3,8,3,'#904807',true)
  ball(zip,0,0,4,8,8,3,'#ffdc70')
  const carry=grip('carry',group(scene))
  ring(carry,0,0,0,13,4,'#b6421f',true)
  ball(carry,0,0,0,12,12,6,'#f06b29')
  const tie=rod(scene,[0,0,0],[0,1,0],3,'#9e411e')
  const cord=tie.mesh
  const pestle=grip('pestle',group(board,0,0,0))
  pestle.rotation.x=Math.PI/2
  turn(pestle,[[0,0],[20,0],[25,4],[27,15],[25,29],[16,42],[12,55],[12,97],[16,113],[16,122],[10,128],[0,129]],'#b47543')
  for(const y of [100,104,109])ring(pestle,0,y,0,14,1.5,brass)
  const crackers=new Map()
  function cracker(part){
    const {points,x,y,level}=part
    if(crackers.has(points))return crackers.get(points)
    const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(u-x,v-y)))
    const g=new T.ExtrudeGeometry(shape,{depth:6,bevelEnabled:false})
    g.translate(0,0,-3)
    const c=mesh(scene,g,'#eaa948')
    c.material=[material('#eaa948'),material('#864119')]
    if(!level)for(const dy of [-10,0,10])ball(c,0,dy,3,1.4,1.4,.35,'#915628')
    crackers.set(points,c)
    return c
  }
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
  const lip=grip('cup',group(scene)),beaker=group(lip,-28,-69,0)
  lip.scale.setScalar(.8)
  cup(beaker,30,69,14)
  ring(beaker,0,68,0,30,2,rubber)
  const fluid=cylinder(beaker,0,37.5,0,27,63,'#3da9e3')
  const line={value:0}
  fluid.material.onBeforeCompile=shader=>{
    shader.uniforms.line=line
    shader.vertexShader='varying float height;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n height=(modelMatrix*vec4(position,1.)).y;')
    shader.fragmentShader='uniform float line;varying float height;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n if(height>line)discard;')
  }
  fluid.castShadow=false
  const stream=cylinder(scene,0,0,0,3,1,'#59bbee',4.1)
  const glints=Array.from({length:fluidDetail(1,4,8)},()=>ball(scene,0,0,0,3,4,3,'#abe8ff'))
  const puddle=ball(scene,182,20,42,52,2,22,'#59bbee')
  const drip=ball(p,0,50,0,1,1,1,'#59bbee')
  const ripple=ring(p,0,6,0,1,.10,'#c4efff')
  const waterColor=new T.Color('#56bce5'),crumbColor=new T.Color('#c69853')
  return s=>{
    const lift=s.bag,fall=s.drop,squeeze=s.squeeze
    pestle.visible=!lift&&!fall
    pestle.position.set(s.x,-5,84-83*Math.min(.72,s.jaw)-13*Math.max(0,s.jaw-.72))
    bag.visible=fall<1
    zip.position.x=-72+144*s.zip
    carry.visible=cord.visible=bag.visible
    carry.position.set(48+148*lift,72+154*lift,89)
    tie(carry.position.toArray(),[128+160*lift,92+178*lift,10+25*lift])
    bag.position.set(128+160*lift,92+178*lift,10+25*lift)
    bag.rotation.set(-1.04*(1-lift),1.05*lift,-1.9*lift,'ZXY')
    bag.updateMatrixWorld()
    for(const c of crackers.values())c.visible=false
    for(const part of s.pieces){
      const {zone,x,y,level}=part,t=clamp(fall*2-zone*.22)
      if(t>=1)continue
      const c=cracker(part)
      c.visible=true
      // Open the fracture gaps so the separate solid faces read at phone size.
      c.position.copy(bag.localToWorld(new T.Vector3(x,y*(1+.17*level)-5,0)))
      c.position.lerp(new T.Vector3(344,228,0),clamp(t*2))
      c.position.y-=125*clamp(t*2-1)
      c.quaternion.copy(bag.quaternion)
      c.rotateZ(.06*level*Math.sin(x+y))
      c.scale.set(1-.055*level,1-.04*level,1-.14*level).multiplyScalar(1-.55*clamp(2*t))
    }
    pivot.position.set(spout(s),284,0)
    lip.position.set(spout(s),284,0)
    lip.rotation.z=-s.tilt*Math.PI/2
    fluid.visible=s.water>0
    line.value=284+.8*waterLine(s)
    stream.visible=s.water>target(s)
    const base=aligned(s)?220:18
    stream.position.set(spout(s),(284+base)/2,0)
    stream.scale.y=284-base
    const seconds=performance.now()/1000
    glints.forEach((m,i)=>{
      m.visible=stream.visible
      const t=(seconds*3.1+i/glints.length)%1
      m.position.set(spout(s),284-(284-base)*t*t,2.1)
      m.scale.set(3.3-t,3+3*t,2)
    })
    puddle.visible=s.spill>0
    puddle.position.x=s.spillX??182
    puddle.position.y=18
    puddle.scale.x=5+45*Math.sqrt(s.spill/60)
    pulp.visible=fall>0||s.wet>0
    pulp.material.color.copy(waterColor).lerp(crumbColor,clamp(fall*6))
    const fill=Math.cbrt(Math.max(0,fall-s.powder/10)+.25*s.wet/60)
    pulp.scale.set(29*(1-.45*squeeze)*fill,24*fill,28*fill)
    stocking.scale.x=1-.42*squeeze
    juice.visible=s.catch>0
    juice.material.color.copy(waterColor).lerp(crumbColor,clamp(s.powder*12/(s.catch||1)))
    juice.scale.y=28*s.catch/60
    juice.position.y=6+juice.scale.y/2
    // A drop detaches from the bottom of the cloth (141-91) and meets
    // the rising liquid. Squeezing shortens the interval between drops.
    const phase=(s.catch/2)%1, surface=6+juice.scale.y
    drip.visible=s.wet>0
    const t=Math.max(0,(phase-.32)/.68)
    const size=3.5*Math.min(1,.35+phase*2.1)
    drip.scale.set(size,size*(1.12+.8*t),size)
    drip.position.y=50-drip.scale.y-(50-surface-2*drip.scale.y)*t*t
    ripple.visible=s.wet>0&&s.catch>=2&&phase<.32
    ripple.position.y=surface+.5
    ripple.scale.setScalar(3+44*phase)
  }
}
