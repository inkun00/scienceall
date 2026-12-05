import * as T from 'three'
import {measure} from '../physics/g5BodyBreathing.js'
import {drain,rotation} from '../physics/g5Organs.js'
import {clamp} from '../physics/g5BodyEvidence.js'

import {digestiveMotion,jawPivot,tongueHeight} from './digestiveMotion.js'
export {foodPoint} from './digestiveMotion.js'
export const elbow=new T.Vector3(-.221,1.04,.071)
const axis=new T.Vector3(1,0,0)
const route=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p).multiplyScalar(.001)))
const arch=route([[11,1246,117],[9,1284,118],[18,1300,94],[22,1274,61],[19,1220,62],[10,1130,90]]).getSpacedPoints(64)
function pathAt(name,v){
  switch(name){
    case 'airway':return (1.42-v.y+Math.abs(v.x)*.6)*16
    case 'cava':return -Math.abs(v.y-1.24)*28
    case 'veins':return -Math.hypot(v.x-.023,v.z-.109,v.y-1.244)*38
    case 'pulmonary':return (.16-v.z+Math.abs(v.x-.02)*.65)*30
    case 'aorta':{
      let best=Infinity,u=0
      arch.forEach((p,i)=>{const d=p.distanceToSquared(v);if(d<best){best=d;u=i}})
      return u/9
    }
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
  for(const m of meshes){
    const g=m.geometry,a=g.attributes.position,d=m.userData
    d.rest=a.clone()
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
  let lastJaw
  function update(s,inspect,span,selected){
    const breath=q==='breathing'?measure(s):null
    digestion?.update(s,inspect,span,selected)
    if(digestion&&lastJaw===s.jaw)return
    lastJaw=s.jaw
    if(drop){
      drop.visible=!inspect&&drain(s)>0
      drop.position.set(0,.78-.025*((s.out*4)%1),.098)
      drop.scale.y=1.7
    }
    for(const m of meshes){
      const {rest,lower,path}=m.userData,g=m.geometry,a=g.attributes.position,k=m.name
      if(path){
        if(k!=='ureters'){
          const inward=k==='cava'||k==='veins'
          m.userData.travel.value=breath?s.lung*4:(inward?s.drawn:s.sent)*.36
          m.userData.active.value=+(breath?!!breath.flow:inward?s.drawn>0:s.sent>0)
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
        m.rotation.x=rotation(s)
        m.position.copy(elbow).sub(v.copy(elbow).applyAxisAngle(axis,rotation(s)))
        continue
      }
      if(digestion&&!lower||k==='humerus'||k==='liver'||k==='large'||q==='excretion'&&k!=='bladder')continue
      const scale=breath?Math.cbrt(breath.volume):1
      for(let i=0;i<a.count;i++){
        v.fromBufferAttribute(rest,i)
        const {x,y,z}=v
        if(breath){
          if(k==='diaphragm')v.y-=.054*s.depth*clamp((y-1.02)/.15)*(1-.38*(x/.125)**2)
          else v.set(x*scale,1.37+(y-1.37)*scale,.102+(z-.102)*scale)
        }else if(k==='heart'){
          const w=clamp((1.265-y)/.056)*s.depth
          v.set(x+(.021-x)*w*.3,y+.017*w,z+(.124-z)*w*.23)
        }else if(k==='biceps'||k==='triceps'){
          const front=k==='biceps',d=s.bend*(front?1:-1),belly=Math.sin(Math.PI*clamp((y-1.055)/.245))**2
          v.x+=(x-(-.216+.23*(y-1.04)))*.34*d*belly
          v.z+=(z-(front?.079:.056))*.5*d*belly
          v.y+=.018*d*belly
          const attach=clamp((1.105-y)/.065)
          if(attach)v.sub(elbow).applyAxisAngle(axis,rotation(s)*attach).add(elbow)
        }else if(lower){
          if(k==='mouth'&&g.attributes.segment.getX(i))tongueHeight(v,s.jaw)
          if(lower[i])v.sub(jawPivot).applyAxisAngle(axis,s.jaw*.39).add(jawPivot)
        }else if(k==='bladder'){
          const w=clamp((.829-y)/.024),fill=s.stored/2
          v.x*=1+w*(.4*fill-.18*s.gate)
          v.z+=(z-.094)*w*(.4*fill-.18*s.gate)
          v.y-=w*(.012*fill+.006*s.gate)
        }
        a.setXYZ(i,v.x,v.y,v.z)
      }
      a.needsUpdate=true
      g.computeVertexNormals()
      g.computeBoundingSphere()
      g.computeBoundingBox()
    }
  }
  return {extras,food,portions:digestion?.portions,update}
}
