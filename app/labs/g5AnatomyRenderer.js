import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {systems} from './g5Anatomy.js'
import {gestures} from './bodyGestures.js'
import {motion,elbow,foodPoint} from './bodyMotion.js'
import {move,initial} from '../physics/g5Organs.js'

export function mount(canvas,q,pick,ready,failed,set) {
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.01,10)
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  scene.add(new T.HemisphereLight(0xfff7ec,0xffdbc7,1.35))
  for(const [x,y,z,power] of [[-2,3,3,2.4],[2,1,-2,3]]) {
    const light=new T.DirectionalLight(0xfff9f3,power)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const meshes=[],ray=new T.Raycaster(),center=new T.Vector3()
  let alive=true,span=1,inspect=false,state=initial(q),rig,zoom=1,ox=0,oy=0
  const render=()=>renderer.render(scene,camera)
  function project(){
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h)return
    const height=span*Math.max(1,h/w),width=height*w/h
    camera.top=height*(.5+oy/zoom)
    camera.left=width*(-.5-ox/zoom)
    camera.bottom=camera.top-height/zoom
    camera.right=camera.left+width/zoom
    camera.updateProjectionMatrix()
    render()
  }
  function draw(s){
    state=s
    rig?.update(s,inspect,span)
    render()
  }
  const input=gestures(canvas,{
    view(z,x,y){zoom=z;ox=x;oy=y;project()},
    orbit(dx,dy){
      if(!inspect)return false
      const a=new T.Spherical().setFromVector3(camera.position.clone().sub(center))
      a.theta-=dx*5
      a.phi-=dy*4
      a.makeSafe()
      camera.position.setFromSpherical(a).add(center)
      camera.lookAt(center)
      render()
      return true
    },
    begin(_,p){
      if(!rig)return
      ray.setFromCamera(new T.Vector2(2*p.x-1,1-2*p.y),camera)
      const hits=ray.intersectObjects(meshes)
      const hit=rig.food?.visible&&ray.intersectObject(rig.food)[0]||
        hits.find(h=>!h.object.material.transparent)||hits[0]
      if(!hit)return
      const {object,point,face}=hit,id=object.name,before=state
      if(inspect)return {end:moved=>{if(!moved)pick(object.userData.id)}}
      const send=(part,v)=>set(s=>move(q,s,part,v))
      const height=camera.top-camera.bottom,width=camera.right-camera.left
      const vertical=(part,v,travel)=>b=>send(part,v+(b.y-p.y)*height/travel)
      let drag,end
      if(q==='breathing'&&id==='diaphragm')drag=vertical(id,state.depth,.054)
      if(q==='circulation'&&id==='heart'&&point.y<1.255){
        drag=vertical(id,state.depth,.045)
        end=()=>send('release',0)
        if(state.returning)send(id,state.depth)
      }
      if(q==='excretion'){
        if(id==='left'||id==='right')drag=vertical(id,state[id].filtered/10,.075)
        if(id==='bladder'){
          drag=vertical(id,0,.03)
          end=()=>send(id,0)
        }
      }
      if(q==='digestion'){
        if(id==='food'){
          let progress=state.path,last=p
          drag=b=>{
            const dx=(b.x-last.x)*width,dy=(b.y-last.y)*height
            // A downward sweep guides swallowing. At bends the student can
            // also follow the local projected direction of the dotted route.
            const next=foodPoint(Math.min(1,progress+.012))
            const tangent=next.sub(foodPoint(progress))
            const length=Math.hypot(tangent.x,tangent.y)
            const along=length?(dx*tangent.x-dy*tangent.y)/length:0
            const travel=progress>=.55?Math.max(along,dy):dy
            progress=T.MathUtils.clamp(progress+travel/.53,state.path,1)
            send(id,progress)
            last=b
          }
        }
        if(object.userData.lower?.[face.a])drag=vertical('jaw',state.jaw,.023)
      }
      if(q==='muscles'){
        if(id==='biceps'||id==='triceps')drag=vertical(id,state.bend,id==='biceps'?-.13:.13)
        if(id==='forearm'&&point.distanceTo(elbow)>.026){
          const pivot=elbow.clone().project(camera)
          const angle=b=>Math.atan2((b.x-(pivot.x+1)/2)*width,(b.y-(1-pivot.y)/2)*height)
          let last=angle(p),bend=state.bend
          drag=b=>{
            const a=angle(b),delta=a-last
            bend=T.MathUtils.clamp(bend+Math.atan2(Math.sin(delta),Math.cos(delta))/2.18,0,1)
            last=a
            send(id,bend)
          }
        }
      }
      if(drag)return {move:(_,b)=>drag(b),end,cancel:()=>set(before)}
    }
  })
  function focus(id,looking=false){
    inspect=looking
    if(!rig)return
    const box=new T.Box3()
    for(const m of meshes){
      const active=!id||id===m.userData.id||id==='elbow'&&['humerus','forearm'].includes(m.name)
      if(active)box.expandByObject(m)
      const faded=looking&&!active||!looking&&q==='digestion'&&['liver','large'].includes(m.name)
      Object.assign(m.material,{transparent:faded,depthWrite:!faded,opacity:faded?.11:1})
      m.material.emissive.setHex(looking&&id&&active?0x351905:0)
    }
    box.getCenter(center)
    if(id==='elbow')center.copy(elbow)
    span=id==='elbow'?.16:Math.max(...box.getSize(new T.Vector3()).toArray())*1.24
    if(!looking){
      if(q==='muscles'){center.set(-.22,1.07,.155);span=.63}
      if(q==='excretion'){center.y=.923;span=.41}
      if(id==='mouth'){center.set(0,1.443,.15);span=.116}
    }
    camera.position.copy(center).add(q==='muscles'?new T.Vector3(-2,0,0):new T.Vector3(0,.04,2))
    camera.lookAt(center)
    input.reset()
    draw(state)
  }
  const observer=new ResizeObserver(()=>{
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    project()
  })
  observer.observe(canvas)
  function free(mesh){mesh.geometry.dispose();mesh.material.dispose()}
  Promise.all([new GLTFLoader().loadAsync('/models/bodyparts/'+q+'.glb'),
    q==='digestion'?fetch('/models/bodyparts/sources.txt').then(r=>r.json()):null
  ]).then(([{scene:model},manifest])=>{
    model.traverse(mesh=>{
      if(!mesh.isMesh)return
      if(!alive){free(mesh);return}
      const id=mesh.name==='teeth'?'mouth':mesh.name
      mesh.userData.id=id
      mesh.geometry.computeVertexNormals()
      mesh.material.dispose()
      mesh.material=new T.MeshStandardMaterial({color:mesh.name==='teeth'?0xffedcf:systems[q][1][id][1],
        roughness:.53,side:T.DoubleSide})
      meshes.push(mesh)
    })
    if(!alive)return
    scene.add(model)
    rig=motion(q,meshes,scene,manifest)
    focus(q==='digestion'?'mouth':'')
    ready()
  }).catch(()=>{if(alive)failed()})
  return {focus,draw,zoom:input.zoom,dispose(){
    alive=false
    observer.disconnect()
    input.dispose()
    meshes.forEach(free)
    rig?.extras.forEach(free)
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
