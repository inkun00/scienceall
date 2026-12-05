import * as T from 'three'
import {highlighted} from '../physics/g5Heart.js'

// Centre lines in the registered frame, mm. Only major branches shown.
const routes={
  breathing:[
    [0,3,[[0,1452,110],[0,1404,109],[0,1359,100],[0,1304,85]]],
    [0,2,[[0,1304,85],[-19,1280,83],[-35,1256,78],[-60,1215,70]]],
    [0,2,[[0,1304,85],[28,1281,86],[46,1261,84],[66,1217,73]]]],
  circulation:[
    [7,1,[[-15,1309,115],[-15,1274,115],[-14,1252,112]]],
    [7,3,[[-14,1096,115],[-14,1190,114],[-15,1214,112]]],
    [3,2,[[80,1228,92],[58,1246,93],[34,1251,98],[26,1246,107]]],
    [3,1,[[-36,1250,94],[-17,1242,101],[2,1242,107]]],
    [1,2,[[27,1258,146],[30,1283,127],[49,1275,85],[73,1232,64]]],
    [1,2,[[4,1276,100],[-28,1266,89],[-54,1231,70]]],
    [5,1,[[13,1237,120],[5,1267,125],[12,1298,109]]],
    [5,3,[[21,1240,61],[17,1203,69],[10,1130,89]]]]
}
const up=new T.Vector3(0,1,0)
export function flowMarkers(q,scene,extras){
  const air=q==='breathing'
  function shape(g,color,order){
    const m=new T.Mesh(g,new T.MeshBasicMaterial({color,depthTest:false,transparent:true}))
    m.renderOrder=order
    extras.push(m)
    scene.add(m)
    return m
  }
  const tracks=(routes[q]??[]).map(([edge,count,coords])=>{
    const curve=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p).multiplyScalar(.001)))
    const size=air?.011:.007
    const arrows=Array.from({length:count},()=>{
      const rim=shape(new T.ConeGeometry(size,2.35*size,16),0x122b49,10)
      const head=shape(new T.ConeGeometry(size*.69,size*1.58,16),air?0x91ffff:0xfff899,11)
      const dot=air?shape(new T.SphereGeometry(.005,12,8),0x004e73,10):null
      return {rim,head,dot}
    })
    return {curve,edge,arrows}
  })
  function update(s,breath,beat,inspect){
    const lit=beat?highlighted(s):[]
    for(const {curve,edge,arrows} of tracks){
      const flow=air?breath.flow:lit.includes(edge)?beat.flow[edge]:0
      const travel=air?s.lung*2:s.passed[edge]*.23
      arrows.forEach(({rim,head,dot},i)=>{
        const u=(i+T.MathUtils.euclideanModulo(.35+travel,1))/arrows.length
        rim.visible=head.visible=!inspect&&!!flow
        if(dot){
          dot.visible=head.visible
          dot.position.copy(curve.getPointAt((u+.5/arrows.length)%1))
        }
        rim.position.copy(curve.getPointAt(u))
        const direction=curve.getTangentAt(u).multiplyScalar(flow<0?-1:1)
        // Direct mode has a fixed frontal camera. Project the cone so a
        // vessel turning into depth still has a legible tip.
        if(!air)direction.set(direction.x,direction.y-.02*direction.z,0).normalize()
        rim.quaternion.setFromUnitVectors(up,direction)
        head.position.copy(rim.position)
        head.quaternion.copy(rim.quaternion)
      })
    }
    return lit
  }
  return {tracks,update}
}
