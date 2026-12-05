import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {locate,particles,counts} from '../physics/g5BodyExcretion.js'
import {systems} from './g5Anatomy.js'

export function mount(canvas,q,pick,ready,failed) {
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.01,10)
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.7
  controls.maxZoom=8
  controls.rotateSpeed=.7
  scene.add(new T.HemisphereLight(0xfff7ec,0xffdbc7,1.35))
  for(const [x,y,z,power] of [[-2,3,3,2.4],[2,1,-2,3]]) {
    const light=new T.DirectionalLight(0xfff9f3,power)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const meshes=[], ray=new T.Raycaster()
  // Both kidneys receive the same sequence. Tint the actual ureter surface
  // at the height of each travelling packet, including the left/right offset.
  const pulses=Array.from({length:8},()=>new T.Vector4(0,0,0,-2))
  let alive=true, selected='', start, span=1
  const render=()=>renderer.render(scene,camera)
  function resize(){
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h)return
    renderer.setSize(w,h,false)
    camera.top=span/2*Math.max(1,h/w)
    camera.right=camera.top*w/h
    camera.bottom=-camera.top
    camera.left=-camera.right
    camera.updateProjectionMatrix()
    render()
  }
  function focus(id,reset=false){
    selected=id
    if(!meshes.length)return
    const box=new T.Box3()
    for(const mesh of meshes){
      const active=!id || id===mesh.userData.id || id==='elbow' && ['humerus','forearm'].includes(mesh.name)
      if(active)box.expandByObject(mesh)
      const mat=mesh.material
      mat.transparent=!active
      mat.depthWrite=active
      mat.opacity=active?1:.09
      mat.emissive.setHex(id&&active?0x351905:0)
    }
    const center=box.getCenter(new T.Vector3())
    if(id==='elbow')center.set(-.221,1.04,.071)
    const offset=camera.position.clone().sub(controls.target)
    if(reset)offset.set(q==='muscles'?-2:0,.08,q==='muscles'?.85:2)
    controls.target.copy(center)
    camera.position.copy(center).add(offset)
    span=id==='elbow'?.16:Math.max(...box.getSize(new T.Vector3()).toArray())*1.19
    camera.zoom=1
    controls.update()
    resize()
  }
  function down(e){start=e.isPrimary?[e.clientX,e.clientY]:null}
  function move(e){if(start && Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)start=null}
  function up(e){
    if(!start || e.type==='pointercancel') {start=null;return}
    start=null
    const r=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
    const hits=ray.intersectObjects(meshes)
    const hit=hits.find(h=>!h.object.material.transparent)??hits[0]
    if(hit)pick(hit.object.userData.id)
  }
  const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up}
  for(const [k,fn] of Object.entries(events))canvas.addEventListener(k,fn)
  controls.addEventListener('change',render)
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  function free(mesh){mesh.geometry.dispose();mesh.material.dispose()}
  new GLTFLoader().loadAsync('/models/bodyparts/'+q+'.glb').then(({scene:model})=>{
    model.traverse(mesh=>{
      if(!mesh.isMesh)return
      if(!alive){free(mesh);return}
      const id=mesh.name==='teeth'?'mouth':mesh.name
      mesh.userData.id=id
      mesh.geometry.computeVertexNormals()
      mesh.material.dispose()
      mesh.material=new T.MeshStandardMaterial({color:mesh.name==='teeth'?0xffedcf:systems[q][1][id][1],
        roughness:.53,side:T.DoubleSide})
      if(mesh.name==='ureters')mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.pulses={value:pulses}
        shader.vertexShader='varying float pathFraction;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float inlet=position.x<0.?1.02:1.04;
          pathFraction=(inlet-position.y)/(inlet-.823);
        `)
        shader.fragmentShader='varying float pathFraction;uniform vec4 pulses[8];\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          for(int i=0;i<8;i++){
            float band=1.-smoothstep(.04,.08,abs(pathFraction-pulses[i].w));
            outgoingLight=mix(outgoingLight,pulses[i].rgb,band);
          }
          #include <opaque_fragment>
        `)
      }
      meshes.push(mesh)
    })
    if(!alive)return
    scene.add(model)
    focus(selected,true)
    ready()
  }).catch(()=>{if(alive)failed()})
  return {focus, renal(s){
    if(!meshes.length)return
    const n=counts(s)
    for(const [i,p] of pulses.entries()){
      const {stage,fraction}=locate(s,particles[i])
      p.set(...(particles[i].kind==='water'?[.03,.48,1]:[1,.81,.04]),stage==='ureter'?fraction:-2)
    }
    const bladder=meshes.find(m=>m.name==='bladder')
    bladder.material.emissive.setRGB(.035*n.bladderWaste,.025*n.bladderWater,.04*n.bladderWater)
    render()
  },zoom(f){
    camera.zoom=T.MathUtils.clamp(camera.zoom*f,.7,8)
    camera.updateProjectionMatrix()
    render()
  },dispose(){
    alive=false
    observer.disconnect()
    controls.dispose()
    for(const [k,fn] of Object.entries(events))canvas.removeEventListener(k,fn)
    meshes.forEach(free)
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
