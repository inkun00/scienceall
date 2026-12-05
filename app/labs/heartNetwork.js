import * as T from 'three'

// Illustrative extensions in BodyParts3D's registered millimetre frame.
// The two pulmonary loops meet the actual arterial and venous cut ends.
// Systemic branches share trunks and have separate exchange sites.
const arch=[17,1306,101],svc=[-15,1306,115],abd=[14,900,103],ivc=[-16,900,115]
const upper=[18,1340,99],neck=[-17,1340,114]
const segments=[
  [2,[[73,1233,62],[91,1245,60],[106,1243,74],[111,1224,87]]],
  [3,[[111,1224,87],[102,1209,95],[89,1211,103],[78,1224,107]]],
  [2,[[-55,1232,70],[-75,1209,70],[-97,1216,75],[-104,1241,80]]],
  [3,[[-104,1241,80],[-95,1263,92],[-62,1270,100],[-34,1256,101]]],
  [6,[arch,upper]],[7,[neck,svc]],
  [6,[[11,1133,89],[15,1010,94],abd]],[7,[ivc,[-15,1099,115]]],
  [6,[upper,[24,1480,96],[35,1550,100],[0,1580,101]]],
  [7,[[0,1580,101],[-35,1550,110],[-24,1480,114],neck]],
  [6,[abd,[-59,928,84],[-84,900,97]]],[7,[[-84,900,97],[-64,878,110],ivc]]
]
for(const sign of [-1,1]){
  const hand=[sign*323,701,123],foot=[sign*98,46,173]
  segments.push(
    [6,[upper,[sign*180,1334,93],[sign*255,1020,96],[sign*337,728,108],hand]],
    [7,[hand,[sign*304,726,134],[sign*224,1010,125],[sign*157,1300,121],neck]],
    [6,[abd,[sign*93+18,732,94],[sign*98+16,91,102],foot]],
    [7,[foot,[sign*98-16,91,124],[sign*93-18,731,124],ivc]])
}

export function heartNetwork(scene,extras){
  const paths=segments.map(([edge,coords])=>{
    const points=coords.map(p=>new T.Vector3(...p).multiplyScalar(.001))
    const curve=points.length===2?new T.LineCurve3(...points):new T.CatmullRomCurve3(points)
    const color=edge===3||edge===6?0xe24047:0x645de2
    const length=curve.getLength(),shift={value:0}
    const material=new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.66})
    const tube=new T.Mesh(new T.TubeGeometry(curve,64,edge<4?.0048:.0075,10),material)
    // TubeGeometry's longitudinal UV is arc length, in transport order.
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{shift,cycles:{value:Math.max(1,Math.round(length/.12))}})
      shader.vertexShader='varying float along;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nalong=uv.x;')
      shader.fragmentShader='varying float along;uniform float shift,cycles;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight+=vec3(.85)*smoothstep(.91,.99,cos(6.283185*(along*cycles-shift)));\n#include <opaque_fragment>')
    }
    scene.add(tube)
    extras.push(tube)
    const arrows=[]
    // Full-body view only. Frontal projection keeps tips legible when
    // a branch bends into depth. Hide them during free rotation.
    if(length>.15)for(const u of length>.55?[.42,.70]:[.53]){
      const dir=curve.getTangentAt(u)
      dir.set(dir.x,dir.y-.02*dir.z,0).normalize()
      const tip=new T.Mesh(new T.ConeGeometry(.015,.034,12),
        new T.MeshBasicMaterial({color:0xfff899,transparent:true,depthTest:false}))
      tip.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir)
      tip.position.copy(curve.getPointAt(u))
      tip.renderOrder=11
      scene.add(tip)
      arrows.push(tip)
      extras.push(tip)
    }
    return {tube,edge,shift,arrows,curve}
  })
  return {paths,update(s,inspect,selected){
    for(const {tube,edge,shift,arrows} of paths){
      tube.visible=!inspect||!selected||selected==='network'
      shift.value=s.forward[edge]*.28
      for(const tip of arrows)tip.visible=!inspect&&selected==='network'
    }
  }}
}
