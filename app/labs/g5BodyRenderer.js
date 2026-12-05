import * as T from 'three'
import {bench} from './g5BodyScene.js'
import {build as digestion} from './g5BodyDigestion.js'
import {build as excretion} from './g5BodyExcretion.js'
import {build as breathing} from './g5BodyBreathing.js'
import {build as muscles} from './g5BodyMuscles.js'
import {build as circulation} from './g5BodyCirculation.js'

export function mount(canvas,q){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.shadowMap.enabled=true
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-240,240,170,-170,1,2000)
  camera.position.set(240,q==='excretion'?475:350,1000)
  camera.lookAt(240,170,0)
  scene.add(new T.HemisphereLight(0xfff6e8,0xc8dce9,1.6))
  for(const [x,y,z,intensity] of [[-2,4,4,2.35],[2,1,-2,2.7]]){
    const light=new T.DirectionalLight(0xffffff,intensity)
    light.target.position.set(240,170,0)
    scene.add(light.target)
    light.position.set(240+100*x,170+100*y,100*z)
    if(z>0){
      light.castShadow=true
      Object.assign(light.shadow.camera,{left:-290,right:290,top:290,bottom:-290,far:1000})
      light.shadow.camera.updateProjectionMatrix()
      light.shadow.mapSize.set(1024,1024)
      light.shadow.normalBias=.85
      light.shadow.intensity=.54
    }
    scene.add(light)
  }
  const kit=bench(scene)
  const update=({digestion,excretion,breathing,muscles,circulation})[q](kit)
  const render=()=>renderer.render(scene,camera)
  const observer=new ResizeObserver(()=>{
    if(!canvas.clientWidth)return
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    render()
  })
  observer.observe(canvas)
  const ray=new T.Raycaster(),point=new T.Vector3()
  return {
    draw(s,svg){
      update(s)
      render()
      for(const el of svg.querySelectorAll('[data-part]')){
        const {min,max}=new T.Box3().setFromObject(kit.handles[el.dataset.part])
        const top=170*(1-point.set(min.x,max.y,min.z).project(camera).y)
        const bottom=170*(1-point.set(max.x,min.y,max.z).project(camera).y)
        for(const [key,val] of Object.entries({x:min.x-8,y:top-8,width:max.x-min.x+16,height:bottom-top+16}))
          el.setAttribute(key,val)
      }
    },
    pick(ids,x,y){
      if(q==='excretion')for(const id of ids.slice(1)){
        new T.Box3().setFromObject(kit.handles[id]).getCenter(point).project(camera)
        if(Math.abs((point.x+1)*240-x*480)<12.4&&Math.abs((1-point.y)*170-y*340)<21)return id
      }
      ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera)
      // A transparent vessel is see-through, an opaque part blocks the ray.
      for(const hit of ray.intersectObjects(scene.children,true)){
        let id,hidden=false
        for(let o=hit.object;o;o=o.parent){
          if(!o.visible)hidden=true
          id??=ids.find(key=>kit.handles[key]===o)
        }
        if(hidden)continue
        if(id)return id
        if(!hit.object.material.transparent)return null
      }
    },
    dispose(){
      observer.disconnect()
      scene.traverse(o=>o.shadow?.dispose())
      kit.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
