import * as T from 'three'
import sections from './bowelRoute.js'
import {foodML,juiceML,sites,gastric,mixed,intestine,mixing,portionPath,wallScale,distance} from '../physics/g5Organs.js'

const clamp=t=>Math.min(1,Math.max(0,t))
const axis=new T.Vector3(1,0,0)
export const jawPivot=new T.Vector3(0,1.474,.114)
const route=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p).multiplyScalar(.001)))
// Transverse triangle sections of digestion.glb, mm in the registered
// (x,z,-y) frame. +Z is anterior. Incisors reach 183, tongue dorsum 1463
// at z=158. FJ2563 is only ~10 mm deep through the chest.
const throat=route([[0,1466,158],[0,1470,139],[0,1465,121],[0,1449,107],[0,1420,99],
  [0,1388,94],[.4,1328,82.6],[.4,1278,72],[.5,1240,72],[1,1208,76.4],
  [3,1178,85.8],[7,1148,100.6],[14,1128,114.6],[17,1122,117]])
const stomach=route([[17,1122,117],[55,1115,129],[65,1092,149],[48,1069,166],[32,1064,170]])
const outlet=route([[32,1064,170],[9,1063,170],[-10,1064,163],[-24,1066,149]])
let length=0
export const bowel=sections.map(([id,points])=>{
  const curve=route(points),start=length
  length+=curve.getLength()
  return {id,curve,start,end:length}
})
export function sectionAt(t){
  const d=clamp((t-intestine)/(1-intestine))*length
  const part=bowel.find(s=>s.end>=d)??bowel.at(-1)
  return {...part,u:clamp((d-part.start)/(part.end-part.start))}
}
// The rigid tongue scan rises above the bite plane. Flatten its upper
// surface as the jaw closes, moving the bolus with that same surface.
export function tongueHeight(v,jaw){
  v.y-=.009*(1-jaw)*clamp((v.y-1.44)/.019)*clamp((v.z-.12)/.03)
  return v
}
export function foodPoint(t,jaw=0){
  if(t<gastric)return tongueHeight(throat.getPointAt(t/gastric),jaw).sub(jawPivot)
    .applyAxisAngle(axis,.39*jaw*clamp(1-t/.08)).add(jawPivot)
  if(t<mixed)return stomach.getPointAt((t-gastric)/(mixed-gastric))
  if(t<intestine)return outlet.getPointAt((t-mixed)/(intestine-mixed))
  const {curve,u}=sectionAt(t)
  return curve.getPointAt(u)
}

// Match vertices only within their own source part to avoid shortcuts
// between touching coils.
function register(m,curve,faces,start=0){
  const g=m.geometry,a=g.attributes.position,samples=curve.getSpacedPoints(160)
  const v=new T.Vector3(),map=new Map()
  for(const i of new Set(g.index.array.subarray(start*3,(start+faces)*3))){
    v.fromBufferAttribute(a,i)
    let best=0
    samples.forEach((p,j)=>{if(p.distanceToSquared(v)<samples[best].distanceToSquared(v))best=j})
    const u=best/160,tangent=curve.getTangentAt(u),radial=v.clone().sub(samples[best])
    radial.addScaledVector(tangent,-radial.dot(tangent))
    map.set(i,{u,radial})
  }
  return map
}

export function digestiveMotion(meshes,scene,manifest,extras){
  const find=k=>meshes.find(m=>m.name===k)
  const wall=find('small'),gut=new Map()
  let face=0
  manifest.routes.digestion.small.forEach((row,id)=>{
    const part=bowel.find(s=>s.id===id)
    for(const [i,item] of register(wall,part.curve,row[6],face)){
      item.u=(part.start+item.u*(part.end-part.start))/length
      gut.set(i,item)
    }
    face+=row[6]
  })
  const pipe=find('throat'),esophagus=register(pipe,throat,pipe.geometry.index.count/3)
  const sac=find('stomach'),v=new T.Vector3()
  const exit=register(sac,outlet,sac.geometry.index.count/3)
  for(const [i,{u,radial}] of exit)if(u<.12||radial.length()>.025)exit.delete(i)
  function solid(geometry,color){
    const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.42}))
    scene.add(m)
    extras.push(m)
    return m
  }
  // Invisible hit volume stays in anatomical space. Visible food uses
  // ordinary depth testing. Only the overlying walls are opened up.
  const food=solid(new T.SphereGeometry(1,16,12),0xffbd26)
  food.name='food'
  food.material.visible=false
  const grains=Array.from({length:18},(_,i)=>solid(new T.DodecahedronGeometry(1),[0xffbd23,0xda7911,0xffdf60][i%3]))
  const portions=Array.from({length:3},(_,i)=>{
    const g=new T.SphereGeometry(1,32,24),a=g.attributes.position
    for(let j=0;j<a.count;j++){
      v.fromBufferAttribute(a,j)
      v.multiplyScalar(1+.067*Math.sin(7*v.x+i)*Math.cos(5*v.y+3*v.z))
      a.setXYZ(j,v.x,v.y,v.z)
    }
    g.computeVertexNormals()
    const m=solid(g,0xe8a324)
    m.material.roughness=.24
    return m
  })
  // Normalize by signed triangle volume, including the irregular grain shapes.
  for(const m of [...grains,...portions]){
    const {index,attributes:{position:a}}=m.geometry
    const vertex=j=>new T.Vector3().fromBufferAttribute(a,index?index.getX(j):j)
    let volume=0
    for(let j=0;j<(index?.count??a.count);j+=3)
      volume+=vertex(j).dot(vertex(j+1).cross(vertex(j+2)))/6
    m.userData.ml=Math.abs(volume)*1e6
  }
  function size(m,ml,x,y,z){
    m.scale.set(x,y,z).multiplyScalar(Math.cbrt(ml/(x*y*z*m.userData.ml)))
  }
  const vessels=sites.map(t=>{
    const origin=foodPoint(t),tangent=foodPoint(t+.0001).sub(origin).normalize()
    const normal=new T.Vector3(-tangent.y,tangent.x,0).normalize()
    const entry=origin.clone().addScaledVector(normal,.021)
    const along=new T.Vector3(-normal.y,normal.x,0)
    const end=entry.clone().addScaledVector(along,.019)
    const curve=new T.LineCurve3(entry.clone().addScaledVector(along,-.012),end)
    const vessel=solid(new T.TubeGeometry(curve,8,.0028,12),0xb51842)
    const bead=solid(new T.SphereGeometry(.0038,16,12),0x13ffe9)
    for(const [i,m] of [vessel,bead].entries()){
      m.material.transparent=true
      m.material.depthTest=false
      m.renderOrder=6+i
    }
    return {origin,entry,end,vessel,bead}
  })
  const locations={value:new T.Vector3()}
  const juice=new T.Color(0xd89555),chyme=new T.Color(0xffba18)
  const focus={value:food.position},cut={value:1},coils={value:.045}
  // A view-dependent cutaway keeps the back wall and silhouette visible
  // when orbiting. The tongue itself remains solid beneath the food.
  for(const m of meshes){
    const k=m.name
    if(['large','liver'].includes(k))continue
    const g=m.geometry,tag=new Float32Array(g.attributes.position.count)
    if(k==='small')for(const [i,{u}] of gut)tag[i]=u*length
    if(k==='mouth'){
      const tongueFaces=manifest.routes.digestion.mouth.at(-1)[6]
      for(const i of g.index.array.slice(-3*tongueFaces))tag[i]=1
    }
    g.setAttribute('segment',new T.BufferAttribute(tag,1))
    m.material.customProgramCacheKey=()=>k
    m.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{focus,cut,coils,locations})
      shader.vertexShader='attribute float segment; varying float part; varying vec3 delta; uniform vec3 focus;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npart=segment; delta=mat3(modelViewMatrix)*(position-focus);')
      const oral=k==='mouth'||k==='teeth'
      shader.fragmentShader='varying float part; varying vec3 delta; uniform vec3 locations; uniform float cut,coils;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(cut>0.5){
            ${oral?`
              if(delta.z>0.) diffuseColor.a*=mix(.075,1.,smoothstep(.016,.024,length(delta.xy)));
            `:`
              float rim=pow(1.-abs(normal.z),2.);
              diffuseColor.a*=gl_FrontFacing ? .14+.8*rim : .94;
              if(!gl_FrontFacing) outgoingLight*=vec3(.48,.23,.26);
              ${k==='small'?'vec3 d=abs(vec3(part)-locations); float nearFood=min(d.x,min(d.y,d.z)); diffuseColor.a=mix(diffuseColor.a,coils,smoothstep(.035,.065,nearFood));':''}
            `}
          }
          #include <opaque_fragment>`)
    }
  }
  function deform(m,map,scale){
    const g=m.geometry,a=g.attributes.position
    for(const [i,{u,radial}] of map){
      v.fromBufferAttribute(m.userData.rest,i).addScaledVector(radial,scale(u)-1)
      a.setXYZ(i,v.x,v.y,v.z)
    }
    a.needsUpdate=true
    g.computeVertexNormals()
  }
  let previous=-1,lastStrength
  function update(s,inspect,span,selected){
    const t=s.path,mix=mixing(s),phase=mix*6*Math.PI
    const paths=portions.map((_,i)=>portionPath(s,i))
    const active=paths.find(p=>p<1)??1
    const show=!inspect||!selected||['mouth','throat','stomach','small'].includes(selected)
    locations.value.fromArray(paths.map(p=>p<intestine?-1:distance(p)))
    vessels.forEach(({vessel,bead,origin,entry,end},i)=>{
      const moving=s.portions.find(p=>p.site===i&&p.parcel)
      vessel.visible=show&&paths.some(t=>Math.abs(t-sites[i])<.004)
      bead.visible=show&&!!moving
      if(moving){
        const u=moving.cross
        if(u<.64)bead.position.lerpVectors(origin,entry,u/.64)
        else bead.position.lerpVectors(entry,end,(u-.64)/.36)
      }
    })
    cut.value=+show
    coils.value=inspect&&selected==='small'?.65:.066
    food.visible=show&&t<1
    food.position.copy(foodPoint(active,s.jaw))
    food.scale.setScalar(Math.max(t<.04?.016:.008,span*.027))
    const churn=Math.sin(Math.PI*mix)
    const pool=foodPoint(Math.min(t,mixed))
    pool.x+=.002*churn*Math.sin(phase)
    pool.y+=.002*churn*Math.cos(phase)
    if(t>=gastric&&t<mixed){
      food.position.copy(pool)
      food.scale.setScalar(.021)
    }
    const oral=t<.04,n=3+Math.round(15*s.broken)
    grains.forEach((m,i)=>{
      m.visible=show&&mix<1&&i<n
      if(!m.visible)return
      const angle=i*2.4+phase,r=n===1?.62*churn:Math.sqrt((i+.4)/n)
      m.position.copy(t<gastric?food.position:pool)
      const oralWeight=clamp(1-t/.05),tight=1-mix
      m.position.x+=r*(.002+.009*oralWeight+.004*churn)*Math.cos(angle)*tight
      m.position.y+=r*(.009*(1-oralWeight)+.001*oralWeight)*Math.sin(angle)*tight
      m.position.z+=r*.005*oralWeight*Math.sin(angle)
      if(oral&&n===3){
        m.position.x=food.position.x+(i-1)*.011*oralWeight
        m.position.z=food.position.z-(i-1)*.004*oralWeight
      }
      size(m,foodML*tight/n,1+.6*oralWeight,2.6-2*oralWeight,.72+.45*oralWeight)
      m.rotation.z=oral?.08*Math.sin(i+phase):0
    })
    // One viscous pool. As a wave starts, a lobe stretches away from it
    // and the remaining volume falls by one portion (cube-root scaling).
    const released=paths.map(p=>clamp((p-mixed)/.035))
    const remaining=3-released[0]-released[1]
    portions.forEach((m,i)=>{
      const p=paths[i],release=released[i],reservoir=i===2
      m.visible=show&&mix>0&&(reservoir||release>0)
      if(!m.visible)return
      m.position.copy(p<=mixed?pool:foodPoint(p))
      m.material.color.copy(juice).lerp(chyme,mix)
      const volume=(foodML*mix+juiceML(s))*(reservoir?remaining:release)/3
      const pulse=1+.1*churn*Math.sin(phase)
      size(m,volume-foodML*s.portions[i].blood/18,1.35*pulse,1/pulse,1)
      // Terminal contents merge into one visible remainder.
      if(p===1){
        m.visible=i===0
        if(!m.visible)return
        size(m,paths.reduce((v,pos,j)=>v+(pos===1?(foodML+juiceML(s))/3-foodML*s.portions[j].blood/18:0),0),1.4,1,1)
      }
      m.rotation.set(phase,0,.16*churn*Math.cos(phase))
      if(release){
        const tangent=foodPoint(Math.min(1,p+.0001)).sub(foodPoint(p-.0001)).normalize()
        tangent.negate()
        m.quaternion.setFromUnitVectors(axis,tangent)
      }
    })
    if(previous===t&&lastStrength===s.strength)return
    lastStrength=s.strength
    if(t<gastric||previous<gastric)deform(pipe,esophagus,u=>t>=.09&&t<gastric&&u>.10?
      wallScale(distance(u*gastric)-distance(s.wave),s.strength):1)
    const opening=t=>{
      let scale=1
      for(const p of s.portions)if(p.wave>mixed&&p.position<1)
        scale+=wallScale(distance(t)-distance(p.wave),s.strength)-1
      return scale
    }
    if(t>=mixed||previous>=mixed)deform(wall,gut,u=>opening(intestine+u*(1-intestine)))
    if(churn>0||previous>=gastric){
      const g=sac.geometry,a=g.attributes.position
      for(let i=0;i<a.count;i++){
        v.fromBufferAttribute(sac.userData.rest,i)
        const w=churn*clamp((v.x+.015)/.05)*Math.sin(phase+75*(v.y-1.1))
        a.setXYZ(i,v.x+(v.x-.055)*.18*w,v.y+.003*w,v.z+(v.z-.14)*.18*w)
      }
      a.needsUpdate=true
      g.computeVertexNormals()
    }
    if(t>=mixed)deform(sac,exit,u=>opening(mixed+u*(intestine-mixed)))
    previous=t
  }
  return {food,update,portions,grains,vessels}
}
