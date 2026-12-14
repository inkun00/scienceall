import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {systems} from './g5Anatomy.js'
import {gestures} from './bodyGestures.js'
import {motion,elbow,foodPoint} from './bodyMotion.js'
import {move,initial,gastric,portionPath} from '../physics/g5Organs.js'

// Commit on release only. Pinch, pointercancel and lost capture discard
// the action without starting the clock, even after a long downward drag.
export function swallowGesture(canvas,start,swallow){
  let dy=0,dx=0
  return {
    move(_,p){dy=(p.y-start.y)*canvas.clientHeight;dx=(p.x-start.x)*canvas.clientWidth},
    end(){if(dy>=16&&dy>Math.abs(dx)*.75)swallow()}
  }
}

// Keep the texture in the registered anatomical frame. Stretching the
// same vertices now carries surface grain with the jaw, lung or muscle.
function tissue(mesh,q){
  const {geometry:g,material:m,name}=mesh
  const pos=mesh.userData.rest,n=g.attributes.normal
  const type=['biceps','triceps'].includes(name)?'muscle'
    :['humerus','forearm','teeth'].includes(name)?'bone'
    :q==='breathing'&&['left','right'].includes(name)?'lung':'soft'
  const idx=g.index,amount=new Float32Array(pos.count),count=new Uint16Array(pos.count)
  // Weight concave creases using neighbours in the source mesh, once.
  for(let k=0;k<idx.count;k++){
    const i=idx.getX(k),j=idx.getX(k%3===2?k-2:k+1)
    const x=pos.getX(j)-pos.getX(i),y=pos.getY(j)-pos.getY(i),z=pos.getZ(j)-pos.getZ(i)
    const depth=x*n.getX(i)+y*n.getY(i)+z*n.getZ(i)
    amount[i]+=Math.max(0,depth/Math.max(1e-6,Math.hypot(x,y,z)))
    count[i]++
  }
  const rest=new T.BufferAttribute(new Float32Array(4*pos.count),4)
  for(let i=0;i<pos.count;i++)rest.setXYZW(i,pos.getX(i),pos.getY(i),pos.getZ(i),
    1-Math.min(.45,1.85*amount[i]/Math.max(1,count[i])))
  g.setAttribute('tissueRest',rest)
  const prior=m.onBeforeCompile,previous=m.customProgramCacheKey()
  m.roughness={bone:.58,muscle:.46,lung:.52,soft:.44}[type]
  m.customProgramCacheKey=()=>previous+'-tissue-'+type
  m.onBeforeCompile=function(shader,gl){
    prior.call(this,shader,gl)
    shader.vertexShader='attribute vec4 tissueRest;varying vec4 tissueUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ntissueUV=tissueRest;')
    shader.fragmentShader='varying vec4 tissueUV;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      vec3 mm=tissueUV.xyz*1000.;
      float vein=sin(.15*mm.x+sin(.12*mm.y))*cos(.21*mm.z-.11*mm.y);
      float detail=1.-smoothstep(.6,2.7,length(fwidth(mm)));
      float fleck=sin(mm.x*1.87+mm.y+vein)*sin(mm.y*2.14+mm.z*1.91);
      diffuseColor.rgb*=tissueUV.w*(.94+.075*vein);
      ${type==='muscle'?`
        float strand=1.92*mm.z+.52*(mm.x-.23*mm.y)+.58*sin(mm.y*.066);
        float sheen=sin(strand)+.58*sin(1.9*strand+.035*mm.y);
        diffuseColor.rgb*=.92+.11*detail*sheen;
        float pale=1.-smoothstep(1022.,1087.,mm.y+sheen*detail*3.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.64,.42)*tissueUV.w,.66*pale);`
      :type==='lung'?`diffuseColor.rgb*=.93+.09*detail*fleck+.076*vein;`
      :type==='bone'?`diffuseColor.rgb*=1.+.05*fleck*detail;`:
      `diffuseColor.rgb*=.94+.055*detail*fleck;
        diffuseColor.gb*=.95+.058*vein;`}
    `)
  }
}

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
  let selected,following=false
  let alive=true,span=1,inspect=false,state=initial(q),rig,zoom=1,ox=0,oy=0
  const render=()=>renderer.render(scene,camera)
  function project(){
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h)return
    const height=span*Math.max(1,(selected==='network'?.5:1)*h/w),width=height*w/h
    camera.top=height*(.5+oy/zoom)
    camera.left=width*(-.5-ox/zoom)
    camera.bottom=camera.top-height/zoom
    camera.right=camera.left+width/zoom
    camera.updateProjectionMatrix()
    render()
  }
  function draw(s){
    if(q==='digestion'&&!inspect&&!state.destination&&s.destination){
      following=true
      input.reset()
    }
    state=s
    if(following){
      // Pull back from the tongue, then track the registered tract to the abdomen.
      const t=Math.min(gastric,s.path)
      const smooth=x=>T.MathUtils.smoothstep(x,0,1)
      const wide=smooth(t/.17),belly=smooth((t-.38)/.17)
      center.copy(foodPoint(t,s.jaw)).lerp(new T.Vector3(.018,1.068,.14),belly)
      span=.126+.18*wide-.074*belly
      const lower=smooth((s.path-.77)/.05)
      center.lerp(new T.Vector3(0,.958,.14),lower)
      span+=.082*lower
      camera.position.copy(center).add(new T.Vector3(1.65*(1-belly),.12,2))
      camera.lookAt(center)
    }
    rig?.update(s,inspect,span/zoom,selected)
    if(following)project()
    else render()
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
      const portion=!inspect&&rig.portions&&ray.intersectObjects(rig.portions.filter(m=>m.visible))[0]
      // Before swallowing, visible food wins over the jaw, but its larger
      // invisible grab area must not steal a drag on the lower teeth.
      const oral=!inspect&&rig.digestion&&!state.destination
      const grain=oral&&ray.intersectObjects(rig.digestion.grains.filter(m=>m.visible))[0]
      const jaw=oral&&hits.find(h=>h.object.userData.lower?.[h.face.a])
      const hit=portion||grain||jaw||!inspect&&rig.food?.visible&&ray.intersectObject(rig.food)[0]||
        hits.find(h=>h.object.material.opacity===1)||hits[0]
      if(!hit)return
      const {object,point,face}=hit,id=portion||grain?'food':object.name,before=state
      if(inspect)return {end:moved=>{if(!moved)pick(object.userData.id)}}
      const send=(part,v)=>set(s=>move(q,s,part,v))
      const height=camera.top-camera.bottom,width=camera.right-camera.left
      const vertical=(part,v,travel)=>b=>send(part,v+(b.y-p.y)*height/travel)
      let drag,end
      if(q==='breathing'&&id==='diaphragm'){
        drag=vertical(id,state.depth,.054)
        end=()=>send('release',0)
      }
      if(q==='circulation'&&id==='heart'&&!state.returning&&!state.play){
        drag=vertical(id,state.depth,Math.max(.045,52*height/canvas.clientHeight))
        end=()=>send('release',0)
      }
      if(q==='excretion'){
        if(id==='left'||id==='right')drag=vertical(id,(state[id].filtered-state[id].base)/10,.075)
        if(id==='bladder'){
          drag=vertical(id,0,.03)
          end=()=>send(id,0)
        }
      }
      if(q==='digestion'){
        if(id==='food'){
          if(state.path===1)return
          if(!state.destination)return swallowGesture(canvas,p,()=>send(id,1))
          else{
            // Drag a moving portion to set a nearer stopping point. Project
            // the tangent through the current camera, including oblique views.
            const t=portion?portionPath(state,rig.portions.indexOf(object)):state.portions.map((_,i)=>portionPath(state,i)).find(t=>t<1)
            const delta=foodPoint(Math.min(1,t+.006)).project(camera).sub(foodPoint(t).project(camera))
            const dir=new T.Vector2(delta.x*width,-delta.y*height).normalize()
            drag=b=>{
              const dx=(b.x-p.x)*width,dy=(b.y-p.y)*height
              send(id,state.path+Math.max(dx*dir.x+dy*dir.y,dy)/.53)
            }
          }
        }
        if(object.userData.lower?.[face.a])drag=vertical('jaw',state.jaw,.023)
      }
      if(q==='muscles'){
        if(id==='biceps'||id==='triceps')drag=vertical(id,state[id],-.13)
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
    following=false
    selected=id
    inspect=looking
    if(!rig)return
    const box=new T.Box3()
    for(const m of meshes){
      const active=!id||id==='network'||id===m.userData.id||id==='elbow'&&['humerus','forearm'].includes(m.name)
      if(active)box.expandByObject(m)
      const section=q==='digestion'&&(!looking||!id||!['liver','large'].includes(id))
      const faded=looking&&!active||section&&['liver','large'].includes(m.name)
      Object.assign(m.material,{transparent:faded||section,depthWrite:!faded&&(!section||m.userData.id==='mouth'),opacity:faded?(section?.07:.11):1})
      m.material.emissive.setHex(looking&&id&&active?0x351905:0)
    }
    box.getCenter(center)
    if(id==='elbow')center.copy(elbow)
    span=id==='elbow'?.16:Math.max(...box.getSize(new T.Vector3()).toArray())*1.24
    if(id==='network'){center.set(0,.815,.105);span=1.68}
    if(!looking){
      if(q==='muscles'){center.set(-.22,1.07,.155);span=.63}
      if(q==='excretion'){center.y=.923;span=.41}
      if(id==='mouth'){center.set(0,1.447,.15);span=.119}
      if(id==='stomach'){center.set(0,.993,.14);span=.36}
    }
    camera.position.copy(center).add(q==='muscles'?new T.Vector3(-2,0,0):new T.Vector3(q==='digestion'&&id==='mouth'?1.65:0,.04,2))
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
    ['digestion','circulation'].includes(q)?fetch('/models/bodyparts/sources.txt').then(r=>r.json()):null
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
    for(const mesh of meshes)tissue(mesh,q)
    if(q==='circulation'){
      // Both GLBs use the same registered frame. Keep the lungs translucent
      // and outside the picking set so the heart remains directly draggable.
      new GLTFLoader().loadAsync('/models/bodyparts/breathing.glb').then(({scene:thorax})=>{
        thorax.traverse(m=>{
          if(!m.isMesh)return
          if(!alive||!['right','left'].includes(m.name)){free(m);m.visible=false;return}
          m.material.dispose()
          m.geometry.computeVertexNormals()
          m.material=new T.MeshStandardMaterial({color:0xffaaa8,transparent:true,opacity:.18,depthWrite:false})
          rig.extras.push(m)
        })
        if(alive){scene.add(thorax);render()}
      }).catch(failed)
    }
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
