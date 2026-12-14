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
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-240,240,170,-170,1,2000)
  camera.position.set(240,q==='excretion'?475:350,1000)
  camera.lookAt(240,170,0)
  scene.add(new T.HemisphereLight(0xfff6e8,0xc8dce9,1.28))
  for(const [x,y,z,intensity] of [[-2,4,4,2.35],[2,1,-2,2.7]]){
    const light=new T.DirectionalLight(0xffffff,intensity)
    light.target.position.set(240,170,0)
    scene.add(light.target)
    light.position.set(240+100*x,170+100*y,100*z)
    if(z>0){
      light.castShadow=true
      Object.assign(light.shadow.camera,{left:-290,right:290,top:290,bottom:-290,far:1000})
      light.shadow.camera.updateProjectionMatrix()
      const resolution=canvas.clientWidth<=420?768:1024
      light.shadow.mapSize.set(resolution,resolution)
      light.shadow.normalBias=.85
      light.shadow.intensity=.54
    }
    scene.add(light)
  }
  const kit=bench(scene)
  kit.station({circulation:35,breathing:5,digestion:16,excretion:28,muscles:18}[q])
  const update=({digestion,excretion,breathing,muscles,circulation})[q](kit)
  // The reference camera and all hit bounds stay in unzoomed bench space.
  // A second frustum renders just the part under the loupe, at the full
  // backing-buffer resolution. Its lens shift matches the SVG transform.
  camera.updateMatrixWorld()
  const lens=camera.clone()
  const render=()=>renderer.render(scene,lens)
  const bounds=new T.Box3()
  let last
  function view(z,x,y){
    lens.left=-240-480*x/z
    lens.right=lens.left+480/z
    lens.top=170+340*y/z
    lens.bottom=lens.top-340/z
    lens.updateProjectionMatrix()
    render()
  }
  const observer=new ResizeObserver(()=>{
    if(!canvas.clientWidth)return
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    render()
  })
  observer.observe(canvas)
  const ray=new T.Raycaster(),point=new T.Vector3()
  return {
    view,
    draw(s,svg){
      if(last===s)return
      last=s
      update(s)
      render()
      for(const el of svg.querySelectorAll('[data-part]')){
        const {min,max}=bounds.setFromObject(kit.handles[el.dataset.part])
        const top=170*(1-point.set(min.x,max.y,min.z).project(camera).y)
        const bottom=170*(1-point.set(max.x,min.y,max.z).project(camera).y)
        for(const [key,val] of Object.entries({x:min.x-8,y:top-8,width:max.x-min.x+16,height:bottom-top+16}))
          el.setAttribute(key,val)
      }
    },
    pick(ids,x,y){
      if(q==='excretion')for(const id of ids.slice(1)){
        bounds.setFromObject(kit.handles[id]).getCenter(point).project(camera)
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
        if(!hit.object.material.transparent)break
      }
      // Offer a fingertip-size margin for thin levers without allowing
      // an unrelated foreground object to intercept a valid direct hit.
      let best=Infinity,key
      for(const id of ids){
        const box=bounds.setFromObject(kit.handles[id])
        const {min,max}=box
        const top=170*(1-point.set(min.x,max.y,min.z).project(camera).y)
        const bottom=170*(1-point.set(max.x,min.y,max.z).project(camera).y)
        const gap=Math.hypot(Math.max(0,min.x-480*x,480*x-max.x),Math.max(0,top-340*y,340*y-bottom))
        if(gap<best&&gap<=9){key=id;best=gap}
      }
      return key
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
