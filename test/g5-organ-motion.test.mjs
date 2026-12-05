import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Vector3} from 'three'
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
  const s=update('food',.83,56)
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
