import * as T from 'three'
import {highlighted} from '../physics/g5Heart.js'

// Centre lines in the registered frame, mm. Only major branches shown.
const routes={
  breathing:[
    [0,3,[[0,1452,110],[0,1404,109],[0,1359,100],[0,1304,85]]],
    [0,2,[[0,1304,85],[-19,1280,83],[-35,1256,78],[-60,1215,70]]],
    [0,2,[[0,1304,85],[28,1281,86],[46,1261,84],[66,1217,73]]]],
  circulation:[
    [7,1,[[-15,1308,115],[-15,1276,115]]],
    [7,2,[[-15,1100,115],[-15,1189,116]]],
    [3,1,[[79,1224,107],[61,1241,97],[38,1254,85]]],
    [3,1,[[-35,1258,101],[-16,1239,92]]],
    [1,1,[[25,1262,146],[29,1282,125]]],
    [1,1,[[43,1276,92],[57,1261,69],[73,1233,62]]],
    [1,1,[[-28,1266,90],[-40,1259,84],[-55,1232,70]]],
    [5,1,[[6,1259,126],[5,1282,124],[13,1300,110]]],
    [5,1,[[14,1174,80],[11,1132,89]]]]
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
    const size=air?.011:.009
    const line=air?null:shape(new T.TubeGeometry(curve,20,.004,8),edge===1||edge===7?0x645de2:0xe24047,9)
    const arrows=Array.from({length:count},()=>{
      const rim=shape(new T.ConeGeometry(size,2.35*size,16),0x122b49,10)
      const head=shape(new T.ConeGeometry(size*.69,size*1.58,16),air?0x91ffff:0xfff899,11)
      const dot=shape(new T.SphereGeometry(air?.005:.0038,12,8),air?0x004e73:0xffffff,air?10:9.5)
      return {rim,head,dot}
    })
    return {curve,edge,arrows,line}
  })
  function update(s,breath,beat,inspect){
    const lit=beat?highlighted(s):[]
    for(const {curve,edge,arrows,line} of tracks){
      const flow=air?breath.flow:lit.includes(edge)?beat.flow[edge]:0
      const travel=air?s.lung*2:s.forward[edge]*.17
      if(line)line.visible=!inspect&&!!flow
      arrows.forEach(({rim,head,dot},i)=>{
        const t=T.MathUtils.euclideanModulo(.35+travel,1)
        // Blood arrows stay centred on the visible vessel. Only the white
        // tracer wraps, so a large arrow never appears to jump backwards.
        const u=(i+(air?t:.5))/arrows.length
        rim.visible=head.visible=dot.visible=!inspect&&!!flow
        dot.position.copy(curve.getPointAt(air?(u+.5/arrows.length)%1:(i+t)/arrows.length))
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
