import * as T from 'three'
import {measure} from '../physics/g5BodyBreathing.js'
import {drain,rotation,intestine} from '../physics/g5Organs.js'
import {clamp} from '../physics/g5BodyEvidence.js'

export const elbow=new T.Vector3(-.221,1.04,.071)
const jawPivot=new T.Vector3(0,1.474,.114),axis=new T.Vector3(1,0,0)
const route=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p).multiplyScalar(.001)))
// Centre estimates from transverse slices of the offline meshes, in mm.
const throat=route([[17,1453,153],[0,1442,111],[0,1421,91],[0,1375,91],[0,1330,83],
  [0,1270,70],[0,1220,73],[4,1180,81],[6,1152,98],[17,1122,117]])
const stomach=route([[17,1122,117],[55,1115,129],[62,1080,157],[31,1059,170],[-22,1066,142]])
const small=route([[-22,1066,142],[-47,1052,120],[-50,1013,124],[-32,997,129],[3,1006,131],[20,1031,134]])
export function foodPoint(t){
  return t<.55?throat.getPointAt(t/.55):t<intestine?stomach.getPointAt((t-.55)/(intestine-.55)):
    small.getPointAt((t-intestine)/(1-intestine))
}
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
  const food=q==='digestion'?marker(0xffc739,.009):null
  const drop=q==='excretion'?marker(0xffcf55,.004):null
  let guide
  if(food){
    food.name='food'
    guide=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:101},(_,i)=>foodPoint(i/100))),
      new T.LineDashedMaterial({color:0xfff0ce,dashSize:.008,gapSize:.005,transparent:true,depthTest:false}))
    guide.computeLineDistances()
    guide.renderOrder=7
    scene.add(guide)
    extras.push(guide)
  }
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
  function update(s,inspect,span){
    const breath=q==='breathing'?measure(s):null
    const bolus=food&&foodPoint(s.path)
    const behind=food&&foodPoint(Math.max(0,s.path-.032))
    if(food){
      food.visible=!inspect
      guide.visible=!inspect&&span>.25
      food.position.copy(bolus)
      food.scale.setScalar(Math.max(.74,span*2.7)*(1-.2*s.blood/12))
      food.scale.y*=1-.35*s.broken
    }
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
      if(k==='humerus'||k==='liver'||k==='large'||q==='excretion'&&k!=='bladder')continue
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
          if(lower[i])v.sub(jawPivot).applyAxisAngle(axis,s.jaw*.39).add(jawPivot)
        }else if(food&&s.path>0&&s.path<1){
          const w=clamp(1-v.distanceTo(behind)/.032)
          v.lerp(behind,w*.47)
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
  return {extras,food,update}
}
