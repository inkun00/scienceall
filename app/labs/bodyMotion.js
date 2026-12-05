import * as T from 'three'
import {measure as heartbeat} from '../physics/g5Heart.js'
import {flowMarkers} from './flowMarkers.js'
import {heartNetwork} from './heartNetwork.js'
import {capacity} from '../physics/g5Kidneys.js'
import {measure,rotation} from '../physics/g5Organs.js'
import {clamp} from '../physics/g5BodyEvidence.js'

import {digestiveMotion,jawPivot,tongueHeight} from './digestiveMotion.js'
export {foodPoint} from './digestiveMotion.js'
export const elbow=new T.Vector3(-.221,1.04,.071)
const axis=new T.Vector3(1,0,0)
const straight=new T.Vector3(-60,-275,-4).normalize()
const restCorrection=new T.Quaternion().setFromUnitVectors(new T.Vector3(-32,-225,43).normalize(),straight)
const hinge=new T.Vector3(275,-60,0).normalize()
const route=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p).multiplyScalar(.001)))
function pathAt(name,v){
  switch(name){
    case 'airway':return (1.42-v.y+Math.abs(v.x)*.6)*16
    case 'ureters':{
      const inlet=v.x<0?1.02:1.04
      return clamp((inlet-v.y)/(inlet-.823))
    }
  }
}

export function motion(q,meshes,scene,manifest){
  const extras=[],v=new T.Vector3()
  function marker(color,r){
    const m=new T.Mesh(new T.SphereGeometry(r,24,16),new T.MeshStandardMaterial({color,depthTest:false,transparent:true}))
    m.renderOrder=8
    scene.add(m)
    extras.push(m)
    return m
  }
  const digestion=q==='digestion'?digestiveMotion(meshes,scene,manifest,extras):null
  const food=digestion?.food
  const drop=q==='excretion'?marker(0xffcf55,.004):null
  const flow=flowMarkers(q,scene,extras)
  const network=q==='circulation'?heartNetwork(scene,extras):null
  const outlet=route([[-2,793,88],[-2,770,91],[0,748,98]])
  const inlets={}
  let tube,fluid,drops
  if(drop){
    const a=meshes.find(m=>m.name==='ureters').geometry.attributes.position
    for(const [id,sign] of [['left',1],['right',-1]]){
      const points=[]
      for(let j=0;j<=24;j++){
        const point=new T.Vector3()
        let weight=0
        for(let i=0;i<a.count;i++){
          v.fromBufferAttribute(a,i)
          if(v.x*sign<=0)continue
          const w=Math.exp(-((pathAt('ureters',v)-j/24)**2)/.0009)
          weight+=w
          point.addScaledVector(v,w)
        }
        points.push(point.divideScalar(weight))
      }
      inlets[id]={curve:new T.CatmullRomCurve3(points),wave:marker(0xffcd24,.006)}
    }
    tube=new T.Mesh(new T.TubeGeometry(outlet,24,.006,12),new T.MeshStandardMaterial({color:0xb76554}))
    scene.add(tube)
    extras.push(tube)
    fluid=marker(0xf4b020,1)
    drops=[drop,...Array.from({length:5},()=>marker(0xffcf55,.004))]
  }
  // Registered surface vertices near the radial tuberosity and olecranon.
  const attachments={}
  if(q==='muscles'){
    const bone=meshes.find(m=>m.name==='forearm').geometry.attributes.position
    for(const [name,target,color] of [['biceps',[-225,1008,75],0xffd345],['triceps',[-214,1048,50],0x54defa]]){
      const goal=new T.Vector3(...target).multiplyScalar(.001),anchor=new T.Vector3()
      for(let i=0;i<bone.count;i++)
        if(v.fromBufferAttribute(bone,i).distanceTo(goal)<anchor.distanceTo(goal))anchor.copy(v)
      const muscle=meshes.find(m=>m.name===name).geometry.attributes.position,tip=new T.Vector3(0,2,0)
      for(let i=0;i<muscle.count;i++)if(muscle.getY(i)<tip.y)tip.fromBufferAttribute(muscle,i)
      attachments[name]={anchor,tip,shift:anchor.clone().sub(tip),dot:marker(color,.004)}
    }
  }
  for(const m of meshes){
    const g=m.geometry,a=g.attributes.position,d=m.userData
    d.rest=a.clone()
    if(m.name==='heart'){
      // Source groups are ventricular wall, left atrium and right atrium.
      d.chamber=new Uint8Array(a.count)
      let start=0
      manifest.routes.circulation.heart.forEach((row,group)=>{
        const end=start+3*row[6]
        for(let j=start;j<end;j++)d.chamber[g.index.getX(j)]=group
        start=end
      })
      // The source has a single ventricular wall. Tint its two sides
      // approximately; the separate atrial meshes use their source IDs.
      const colors=[0x685ce0,0xeb4554,0xff9398,0xa9acff].map(c=>new T.Color(c))
      const tint=new T.Float32BufferAttribute(new Float32Array(3*a.count),3)
      for(let i=0;i<a.count;i++){
        const side=a.getX(i)>.038+.32*(a.getZ(i)-.14)
        const c=colors[d.chamber[i]?d.chamber[i]+1:+side]
        tint.setXYZ(i,c.r,c.g,c.b)
      }
      g.setAttribute('color',tint)
      m.material.vertexColors=true
      m.material.color.setHex(0xffffff)
    }
    if(['mouth','teeth'].includes(m.name)){
      d.lower=new Uint8Array(a.count)
      let face=0
      for(const row of manifest.routes.digestion[m.name]){
        const end=face+row[6]*3
        if(/lower|Tongue/.test(row[3]))for(let j=face;j<end;j++)d.lower[g.index.getX(j)]=1
        face=end
      }
    }
    if(pathAt(m.name,v)!==undefined){
      d.path=Array.from({length:a.count},(_,i)=>pathAt(m.name,v.fromBufferAttribute(a,i)))
      if(m.name==='ureters'){
        g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(a.count*3),3))
        m.material.vertexColors=true
      }else{
        // Interpolate distance before drawing bands. Long triangles on a
        // straight vessel must show the same travel as finely meshed bends.
        g.setAttribute('route',new T.Float32BufferAttribute(d.path,1))
        d.travel={value:0}
        d.active={value:0}
        m.material.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{travel:d.travel,showBand:d.active})
          shader.vertexShader='attribute float route;varying float along;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nalong=route;')
          shader.fragmentShader='uniform float travel,showBand;varying float along;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
            outgoingLight+=vec3(.65,.62,.38)*showBand*smoothstep(.68,.97,cos(6.283185*(along-travel)));
            #include <opaque_fragment>`)
        }
      }
    }
  }
  const pose=new T.Quaternion(),blend=new T.Quaternion()
  let lastJaw
  function update(s,inspect,span,selected){
    const breath=q==='breathing'?measure(s):null
    const beat=q==='circulation'?heartbeat(s):null
    if(q==='muscles')pose.setFromAxisAngle(hinge,rotation(s)).multiply(restCorrection)
    for(const {anchor,dot} of Object.values(attachments))
      dot.position.copy(anchor).sub(elbow).applyQuaternion(pose).add(elbow)
    digestion?.update(s,inspect,span,selected)
    if(digestion&&lastJaw===s.jaw)return
    lastJaw=s.jaw
    flow.update(s,breath,beat,inspect)
    network?.update(s,inspect,selected)
    if(drop){
      tube.visible=!inspect||!selected||selected==='bladder'
      const fill=s.stored/capacity,r=Math.cbrt(fill)
      fluid.visible=tube.visible&&fill>0
      fluid.scale.set(.042*r,.038*r,.04*r)
      fluid.position.set(-.001,.795+.038*r,.092)
      for(const [id,{curve,wave}] of Object.entries(inlets)){
        const packet=s[id].queue[0]
        wave.visible=!inspect&&!!packet
        if(packet){
          wave.position.copy(curve.getPoint(packet.t))
          wave.scale.y=1.65
        }
      }
      const stream=s.urethra.filter(p=>p.marked)
      drops.forEach((m,i)=>{
        const p=stream[i]
        m.visible=tube.visible&&!!p
        if(p)m.position.copy(outlet.getPointAt(p.t))
      })
    }
    for(const m of meshes){
      const {rest,lower,path}=m.userData,g=m.geometry,a=g.attributes.position,k=m.name
      if(path){
        if(k!=='ureters'){
          m.userData.travel.value=s.lung*4
          m.userData.active.value=+!!breath.flow
          continue
        }
        const col=g.attributes.color
        for(let i=0;i<a.count;i++){
          const side=s[a.getX(i)<0?'right':'left']
          const light=+side.queue.some(p=>Math.abs(p.t-path[i])<.055)
          col.setXYZ(i,1+3*light,1+5*light,1+4*light)
        }
        col.needsUpdate=true
        continue
      }
      if(k==='forearm'){
        m.quaternion.copy(pose)
        m.position.copy(elbow).sub(v.copy(elbow).applyQuaternion(pose))
        continue
      }
      if(q==='excretion'&&(k==='right'||k==='left')&&!inspect)
        m.material.emissive.setHex(s[k].tubule.length?0x784807:s[k].queue.length?0x155852:0)
      if(beat&&k!=='heart'||digestion&&!lower||k==='humerus'||k==='liver'||k==='large'||q==='excretion'&&k!=='bladder')continue
      const scale=breath?Math.cbrt(breath.volume):1
      for(let i=0;i<a.count;i++){
        v.fromBufferAttribute(rest,i)
        const {x,y,z}=v
        if(breath){
          if(k==='diaphragm')v.y-=.054*s.depth*clamp((y-1.02)/.15)*(1-.38*(x/.125)**2)
          else v.set(x*scale,1.37+(y-1.37)*scale,.102+(z-.102)*scale)
        }else if(k==='heart'){
          const group=m.userData.chamber[i]
          if(group){
            // Keep the caval openings and posterior vein roots fixed.
            const w=beat.atrial*clamp((y-1.196)/.022)*clamp((1.265-y)/.015)*clamp((z-.099)/.02)
            v.x+=((group===1?.022:-.015)-x)*.35*w
            v.y+=(1.218-y)*.25*w
            v.z+=(.11-z)*.25*w
          }else{
            const w=beat.ventricular*clamp((1.234-y)/.047)
            v.set(x+(.021-x)*w*.3,y+.017*w,z+(.124-z)*w*.23)
          }
        }else if(k==='biceps'||k==='triceps'){
          const front=k==='biceps',d=.65*s.bend*(front?1:-1)+.45*s[k],belly=Math.sin(Math.PI*clamp((y-1.055)/.245))**2
          v.x+=(x-(-.216+.23*(y-1.04)))*.34*d*belly
          v.z+=(z-(front?.079:.056))*.5*d*belly
          v.y+=.018*d*belly
          const {tip,shift}=attachments[k]
          v.addScaledVector(shift,clamp(1-(y-tip.y)/.04))
          const attach=clamp((1.115-y)/.063)
          if(attach)v.sub(elbow).applyQuaternion(blend.identity().slerp(pose,attach)).add(elbow)
        }else if(lower){
          if(k==='mouth'&&g.attributes.segment.getX(i))tongueHeight(v,s.jaw)
          if(lower[i])v.sub(jawPivot).applyAxisAngle(axis,s.jaw*.39).add(jawPivot)
        }else if(k==='bladder'){
          const w=clamp((y-.790)/.022),fill=Math.cbrt(s.stored/capacity)
          v.x*=1+.56*w*fill
          v.z+=(z-.094)*.56*w*fill
          v.y+=.052*fill*clamp((y-.794)/.035)
        }
        a.setXYZ(i,v.x,v.y,v.z)
      }
      a.needsUpdate=true
      g.computeVertexNormals()
      g.computeBoundingSphere()
      g.computeBoundingBox()
    }
  }
  return {inlets,digestion,flow,network,fluid,drops,extras,attachments,food,portions:digestion?.portions,update}
}
