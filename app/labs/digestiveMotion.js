import * as T from 'three'
import {gastric,mixed,intestine,mixing,portionPath,wallScale,distance} from '../physics/g5Organs.js'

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
const small=route([[-24,1066,149],[-38,1066,134],[-52,1051,116],[-54,1032,115],
  [-51,1011,119],[-39,999,126],[-21,997,135],[-4,1004,139],[10,1022,140],[21,1028,138]])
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
  return small.getPointAt((t-intestine)/(1-intestine))
}

// Register only the duodenum (FJ2573), never nearby coils. Scale the
// cross-section normal to its centreline, leaving axial distance unchanged.
function register(m,curve,faces){
  const g=m.geometry,a=g.attributes.position,samples=curve.getSpacedPoints(160)
  const v=new T.Vector3(),map=new Map()
  for(const i of new Set(g.index.array.subarray(0,3*faces))){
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
  const bowel=find('small'),gut=register(bowel,small,manifest.routes.digestion.small[0][6])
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
  const juice=new T.Color(0xd89555),chyme=new T.Color(0xffba18)
  const focus={value:food.position},cut={value:1},coils={value:.045}
  // A view-dependent cutaway keeps the back wall and silhouette visible
  // when orbiting. The tongue itself remains solid beneath the food.
  for(const m of meshes){
    const k=m.name
    if(['large','liver'].includes(k))continue
    const g=m.geometry,tag=new Float32Array(g.attributes.position.count)
    if(k==='small')for(const i of gut.keys())tag[i]=1
    if(k==='mouth'){
      const tongueFaces=manifest.routes.digestion.mouth.at(-1)[6]
      for(const i of g.index.array.slice(-3*tongueFaces))tag[i]=1
    }
    g.setAttribute('segment',new T.BufferAttribute(tag,1))
    m.material.customProgramCacheKey=()=>k
    m.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{focus,cut,coils})
      shader.vertexShader='attribute float segment; varying float part; varying vec3 delta; uniform vec3 focus;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npart=segment; delta=mat3(modelViewMatrix)*(position-focus);')
      const oral=k==='mouth'||k==='teeth'
      shader.fragmentShader='varying float part; varying vec3 delta; uniform float cut,coils;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(cut>0.5){
            ${oral?`
              if(delta.z>0.) diffuseColor.a*=mix(.075,1.,smoothstep(.009,.016,length(delta.xy)));
            `:`
              float rim=pow(1.-abs(normal.z),2.);
              diffuseColor.a*=gl_FrontFacing ? .14+.8*rim : .94;
              if(!gl_FrontFacing) outgoingLight*=vec3(.48,.23,.26);
              ${k==='small'?'if(part<.5) diffuseColor.a=coils;':''}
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
    cut.value=+show
    coils.value=inspect&&selected==='small'?.65:.045
    food.visible=show&&t<1
    food.position.copy(foodPoint(active,s.jaw))
    food.scale.setScalar(Math.max(.008,span*.027))
    const churn=Math.sin(Math.PI*mix)
    const pool=foodPoint(Math.min(t,mixed))
    pool.x+=.008*churn*Math.sin(phase)
    pool.y+=.007*churn*Math.cos(phase)
    if(t>=gastric&&t<mixed){
      food.position.copy(pool)
      food.scale.setScalar(.021)
    }
    const oral=t<.07,n=1+Math.round(17*s.broken)
    grains.forEach((m,i)=>{
      m.visible=show&&mix<1&&i<n
      if(!m.visible)return
      const angle=i*2.4+phase,r=n===1?.62*churn:Math.sqrt((i+.4)/n)
      m.position.copy(t<gastric?food.position:pool)
      const radius=oral?.006:.004
      m.position.x+=r*(radius+.017*churn)*Math.cos(angle)
      m.position.y+=r*((oral?.001:.006)+.012*churn)*Math.sin(angle)
      m.position.z+=r*(oral?.004:.001)*Math.sin(angle)+.013*churn
      const size=(1-mix**2)/Math.cbrt(n)
      m.scale.set(oral?.008:.005,oral?.0035:.009,oral?.005:.0033).multiplyScalar(size)
      m.rotation.z=.16*Math.sin(i+phase)
    })
    // One viscous pool. As a wave starts, a lobe stretches away from it
    // and the remaining volume falls by one portion (cube-root scaling).
    const released=paths.map(p=>clamp((p-mixed)/.035))
    const remaining=3-released[0]-released[1]
    portions.forEach((m,i)=>{
      const p=paths[i],release=released[i],reservoir=i===2
      m.visible=show&&mix>0&&p<1&&(reservoir||release>0)
      if(!m.visible)return
      m.position.copy(p<=mixed?pool:foodPoint(p))
      m.material.color.copy(juice).lerp(chyme,mix)
      const grow=clamp(mix*5)*clamp((1-p)/.009)*Math.cbrt(reservoir?remaining:release)
      const pulse=1+.16*churn*Math.sin(phase)
      m.scale.set((.015-.004*release)*pulse,(.009-.0028*release)/pulse,.009-.003*release).multiplyScalar(grow)
      m.rotation.set(phase,0,.16*churn*Math.cos(phase))
      if(release){
        const tangent=foodPoint(Math.min(1,p+.001)).sub(foodPoint(p)).normalize()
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
    if(t>=mixed||previous>=mixed)deform(bowel,gut,u=>opening(intestine+u*(1-intestine)))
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
  return {food,update,portions}
}
