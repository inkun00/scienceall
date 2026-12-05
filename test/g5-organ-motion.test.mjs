import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Vector3,Raycaster,DoubleSide} from 'three'
import {motion,elbow,foodPoint} from '../app/labs/bodyMotion.js'
import * as organs from '../app/physics/g5Organs.js'
import {measure} from '../app/physics/g5BodyBreathing.js'

const read=file=>readFileSync(new URL('../public/models/bodyparts/'+file,import.meta.url))
const manifest=JSON.parse(read('sources.txt'))
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol)
async function setup(q){
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(read(q+'.glb')).buffer,'')
  const meshes=[]
  scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
  const rig=motion(q,meshes,scene,manifest)
  let s=organs.initial(q)
  function update(id,v,ticks=0){
    if(id)s=organs.move(q,s,id,v)
    while(ticks--)s=organs.step(q,s,1/60)
    rig.update(s,false,.5)
    scene.updateMatrixWorld(true)
    return s
  }
  update()
  const mesh=id=>scene.getObjectByName(id)
  function displacement(id,filter=()=>true){
    const m=mesh(id),{rest}=m.userData,a=m.geometry.attributes.position
    let max=0
    for(let i=0;i<a.count;i++){
      if(filter(i,rest))max=Math.max(max,new Vector3().fromBufferAttribute(rest,i)
        .distanceTo(new Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld)))
    }
    return max
  }
  return {update,mesh,displacement,rig}
}
test('local diaphragm displacement, fixed attachments and lung volume match the air model',async()=>{
  const {update,mesh,displacement}=await setup('breathing')
  const s=update('diaphragm',.72,25)
  assert(displacement('diaphragm')>.025)
  near(displacement('diaphragm',(_,a)=>a.getY(_)<1.02),0)
  for(const id of ['left','right']){
    const m=mesh(id)
    near((m.geometry.attributes.position.getX(0)/m.userData.rest.getX(0))**3,measure(s).volume)
  }
  const air=mesh('airway').userData
  const before=air.travel.value
  update('diaphragm',0,15)
  assert(air.travel.value<before)
  update(null,0,800)
  near(air.active.value,0)
})
test('ventricular squeeze leaves vessel roots fixed and drives only the valid circuit branches',async()=>{
  const {update,mesh,displacement}=await setup('circulation')
  const marker=k=>mesh(k).userData.travel.value
  update('heart',.6)
  assert(displacement('heart')>.007)
  near(displacement('heart',(i,a)=>a.getY(i)>=1.265),0)
  const forward=marker('aorta')
  assert(forward>0)
  near(marker('pulmonary'),forward)
  near(marker('veins'),0)
  update('release',0,90)
  near(marker('aorta'),forward)
  near(marker('veins'),forward)
  near(marker('cava'),forward)
  near(displacement('heart'),0)
})
test('forearm is pinned to elbow and antagonists deform without moving the humerus',async()=>{
  const {update,mesh,displacement}=await setup('muscles')
  update('forearm',.67)
  near(elbow.clone().applyMatrix4(mesh('forearm').matrixWorld).distanceTo(elbow),0)
  near(displacement('humerus'),0)
  for(const id of ['biceps','triceps','forearm'])assert(displacement(id)>.01)
  update('triceps',0)
  near(displacement('forearm'),0)
})
test('source triangle groups keep upper teeth fixed, lower teeth hinge and transit deforms the esophagus',async()=>{
  const {mesh,displacement,update,rig}=await setup('digestion')
  const {lower}=mesh('teeth').userData
  near(displacement('teeth',i=>!lower[i]),0)
  assert(displacement('teeth',i=>lower[i])>.01)
  update('jaw',0)
  near(displacement('teeth'),0)
  const s=update('food',.83,130)
  assert(displacement('throat')>.001)
  near(foodPoint(s.path).distanceTo(rig.food.position),0)
  for(let i=0;i<1000;i++)assert(foodPoint(i/1000).distanceTo(foodPoint((i+1)/1000))<.002)
})
test('only the stimulated ureter lights up and an empty bladder shows no outflow',async()=>{
  const {mesh,update,rig,displacement}=await setup('excretion')
  update('bladder',.5)
  assert.equal(rig.extras[0].visible,false)
  update('bladder',0)
  update('right',1,60)
  const {position,color}=mesh('ureters').geometry.attributes
  let lit=0
  for(let i=0;i<position.count;i++)if(color.getX(i)>1){
    assert(position.getX(i)<0)
    lit++
  }
  assert(lit>0)
  update(null,0,66)
  assert(displacement('bladder')>.004)
  update('bladder',.45,15)
  assert.equal(rig.extras[0].visible,true)
  update('bladder',0)
  assert.equal(rig.extras[0].visible,false)
})

test('bolus rests above the scanned tongue behind incisors and passes between front and back walls',async()=>{
  const {mesh,rig,update}=await setup('digestion')
  const cast=(name,point,dir)=>{
    const m=mesh(name)
    m.material.side=DoubleSide
    return new Raycaster(point,dir).intersectObject(m)
  }
  for(const jaw of [1,.5,0]){
    update('jaw',jaw)
    const p=rig.food.position
    const below=cast('mouth',p,new Vector3(0,-1,0))
      .find(h=>mesh('mouth').geometry.attributes.segment.getX(h.face.a))
    assert(below&&below.distance<.005)
    assert(p.z<.164&&Math.abs(p.x)<.01)
  }
  assert(foodPoint(.09).z<.109)
  for(const [name,lo,hi] of [['throat',.18,.54],['stomach',.56,.78],['small',.802,.99]]){
    for(let t=lo;t<hi;t+=.005){
      const p=foodPoint(t)
      for(const sign of [-1,1]){
        const hits=cast(name,p,new Vector3(0,0,sign)).filter(h=>
          name!=='small'||mesh(name).geometry.attributes.segment.getX(h.face.a))
        assert(hits.length%2===1,name+' at '+t+' side '+sign)
      }
    }
  }
})

test('a narrowed duodenal cross-section travels behind the portion, with expansion ahead and reset',async()=>{
  const {mesh,rig,displacement}=await setup('digestion')
  const q='digestion',s=organs.initial(q),m=mesh('small')
  const {segment,position}=m.geometry.attributes,rest=m.userData.rest
  for(const path of [.826,.853]){
    const state={...s,path},t=organs.portionPath(state,0)
    rig.update(state,false,.23)
    near(rig.portions[0].position.distanceTo(foodPoint(t)),0)
    for(const [dt,narrow] of [[-.021,true],[.006,false]]){
      const center=foodPoint(t+dt)
      const tangent=foodPoint(t+dt+.001).sub(center).normalize()
      const ratios=[]
      for(let i=0;i<position.count;i++){
        if(!segment.getX(i))continue
        const a=new Vector3().fromBufferAttribute(rest,i).sub(center)
        if(Math.abs(a.dot(tangent))>.003||a.length()>.016)continue
        ratios.push(new Vector3().fromBufferAttribute(position,i).distanceTo(center)/a.length())
      }
      const mean=ratios.reduce((a,b)=>a+b,0)/ratios.length
      assert(narrow?mean<.8:mean>1.06,String(mean))
    }
    near(displacement('small',i=>!segment.getX(i)),0)
  }
  rig.update(s,false,.119)
  near(displacement('small'),0)
  assert(!rig.portions.some(m=>m.visible))
})

test('only releasing a deliberate downward food drag swallows',async()=>{
  const {swallowGesture}=await import('../app/labs/g5AnatomyRenderer.js')
  const {gestures}=await import('../app/labs/bodyGestures.js')
  const el=Object.assign(new EventTarget(),{clientWidth:300,clientHeight:400,
    querySelector:()=>null,setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0,width:300,height:400})})
  const previous=globalThis.window
  globalThis.window=new EventTarget()
  let count=0
  const input=gestures(el,{begin:(_,p)=>swallowGesture(el,p,()=>count++),view(){}})
  function send(type,x=0,y=0,id=1){
    el.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerId:id,button:0,clientX:x,clientY:y}))
  }
  try{
    for(const [x,y] of [[0,0],[0,12],[45,22],[0,-40]]){
      send('down');send('up',x,y)
    }
    send('down');send('move',0,50);send('cancel')
    send('down');send('move',0,50);input.reset();send('up',0,50)
    send('down');send('move',0,50);send('down',80,50,2);send('up',0,50);send('up',80,50,2)
    send('down');send('move',3,42)
    assert.equal(count,0)
    send('up',3,42)
    assert.equal(count,1)
  }finally{
    input.dispose()
    if(previous===undefined)delete globalThis.window
    else globalThis.window=previous
  }
})
