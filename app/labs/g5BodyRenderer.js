import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function mount(canvas) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(0,480,0,-340,1,1000)
  camera.position.z=600
  const key=new T.DirectionalLight(0xfff5e7,1.85)
  key.position.set(-3,5,5)
  scene.add(key,new T.AmbientLight(0xffffff,1.95))
  const geometry={
    box:new RoundedBoxGeometry(1,1,1,3,.09),
    oval:new T.SphereGeometry(.5,28,20),
    rod:new T.CylinderGeometry(.5,.5,1,24).rotateZ(Math.PI/2),
  }
  const materials=new Map(), meshes=[]
  let current=[]
  function draw(shapes=current) {
    current=shapes
    const width=Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio))
    if (!width) return
    if (canvas.width!==width || canvas.height!==Math.round(width*340/480))
      renderer.setSize(width,Math.round(width*340/480),false)
    shapes.forEach(({kind,x,y,w,h,color,layer,angle},i)=>{
      if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.48}))
      const material=materials.get(color)
      if (!meshes[i]) {
        meshes[i]=new T.Mesh(geometry[kind],material)
        scene.add(meshes[i])
      }
      const m=meshes[i]
      m.visible=w>0 && h>0
      m.geometry=geometry[kind]
      m.material=material
      m.position.set(x,-y,layer*36)
      m.rotation.z=-angle
      m.scale.set(w,h,Math.min(kind==='rod'?h:Math.min(w,h),32))
    })
    for (let i=shapes.length;i<meshes.length;i++) meshes[i].visible=false
    renderer.render(scene,camera)
  }
  const observer=new ResizeObserver(()=>draw())
  observer.observe(canvas)
  return {draw,dispose(){
    observer.disconnect()
    Object.values(geometry).forEach(g=>g.dispose())
    materials.forEach(m=>m.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
