import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Vector3,Raycaster,DoubleSide} from 'three'
import {sectionAt,bowel} from '../app/labs/digestiveMotion.js'
import {motion,elbow,foodPoint} from '../app/labs/bodyMotion.js'
import * as organs from '../app/physics/g5Organs.js'
const {measure}=organs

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
  const {chamber}=mesh('heart').userData
  update('heart',.25)
  near(displacement('heart',i=>!chamber[i]),0)
  for(const group of [1,2])assert(displacement('heart',i=>chamber[i]===group)>.001)
  near(displacement('heart',(i,a)=>chamber[i]===2&&a.getY(i)<1.196),0)
  const s=update('heart',1)
  near(displacement('heart',i=>chamber[i]),0)
  assert(displacement('heart')>.007)
  near(displacement('heart',(i,a)=>a.getY(i)>=1.265),0)
  assert(s.forward[5]>0&&s.forward[1]>0)
  assert.notEqual(s.forward[1],s.forward[5])
  const tint=mesh('heart').geometry.getAttribute('color')
  assert.equal(new Set(Array.from(chamber,(_,i)=>tint.getX(i))).size,4)
  assert(update('release',0,90).forward[5]>=s.forward[5])
  near(displacement('heart'),0)
})
test('forearm is pinned to elbow and antagonists deform without moving the humerus',async()=>{
  const {update,mesh,displacement}=await setup('muscles')
  update('forearm',.67)
  near(elbow.clone().applyMatrix4(mesh('forearm').matrixWorld).distanceTo(elbow),0)
  near(displacement('humerus'),0)
  for(const id of ['biceps','triceps','forearm'])assert(displacement(id)>.01)
  function angle(s){
    const wrist=new Vector3(-.032,-.225,.043).add(elbow).applyMatrix4(mesh('forearm').matrixWorld)
    const actual=wrist.sub(elbow).angleTo(new Vector3(.06,.275,.004))*180/Math.PI
    near(actual,organs.elbowAngle(s),.00001)
    return actual
  }
  assert(angle(update('triceps',1,15))<150)
  near(angle(update(null,0,120)),180,.00001)
  assert(angle(update('forearm',.2))<160)
  near(angle(update('forearm',-1)),180,.00001)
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
  for(let i=0;i<10000;i++)assert(foodPoint(i/10000).distanceTo(foodPoint((i+1)/10000))<.002)
})
test('only the stimulated ureter lights up and an empty bladder shows no outflow',async()=>{
  const {mesh,update,rig,displacement}=await setup('excretion')
  update('bladder',.5)
  assert.equal(rig.extras[0].visible,false)
  update('bladder',0)
  update('right',1,136)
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
  update('bladder',0,24)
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
  function groupOf(face){
    return manifest.routes.digestion.small.findIndex(row=>(face-=row[6])<0)
  }
  assert(foodPoint(.09).z<.109)
  for(const [name,lo,hi] of [['throat',.18,.54],['stomach',.56,.78],['small',.802,.99]]){
    for(let t=lo;t<hi;t+=.005){
      const p=foodPoint(t)
      for(const sign of [-1,1]){
        const hits=cast(name,p,new Vector3(0,0,sign)).filter(h=>
          name!=='small'||groupOf(h.faceIndex)===sectionAt(t).id)
        assert(hits.length%2===1,name+' at '+t+' side '+sign)
      }
    }
  }
})

test('a narrowed duodenal cross-section travels behind the portion, with expansion ahead and reset',async()=>{
  const {mesh,rig,displacement}=await setup('digestion')
  const q='digestion',s=organs.initial(q),m=mesh('small')
  const {segment,position}=m.geometry.attributes,rest=m.userData.rest
  let state=organs.move(q,s,'food',1)
  for(const goal of [.796,.803]){
    for(let i=0;organs.portionPath(state,0)<goal&&i<1800;i++)state=organs.step(q,state,1/60)
    const t=organs.portionPath(state,0)
    assert(t>=goal)
    rig.update(state,false,.23)
    near(rig.portions[0].position.distanceTo(foodPoint(t)),0)
    for(const [dt,narrow] of [[-.00175,true],[.0005,false]]){
      const center=foodPoint(t+dt)
      const tangent=foodPoint(t+dt+.0001).sub(center).normalize()
      const ratios=[]
      for(let i=0;i<position.count;i++){
        if(segment.getX(i)>.19)continue
        const a=new Vector3().fromBufferAttribute(rest,i).sub(center)
        if(Math.abs(a.dot(tangent))>.003||a.length()>.016)continue
        ratios.push(new Vector3().fromBufferAttribute(position,i).distanceTo(center)/a.length())
      }
      const mean=ratios.reduce((a,b)=>a+b,0)/ratios.length
      assert(narrow?mean<.8:mean>1.06,String(mean))
    }
    near(displacement('small',i=>segment.getX(i)>.24),0)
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
    send('down');send('move',0,50)
    window.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'}))
    send('up',0,50)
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


const run=(q,s,n)=>{
  for(let i=0;i<n;i++)s=organs.step(q,s,1/60)
  return s
}
test('quiet breathing separates pleural suction, recoil and airspace pressure',()=>{
  const q='breathing',rest=organs.initial(q)
  const down=organs.move(q,rest,'diaphragm',.8),m=measure(down)
  assert(m.capacity>1&&m.pleural<measure(rest).pleural&&m.airspace<0&&m.flow>0)
  const held=run(q,down,240)
  near(measure(held).flow,0)
  assert(measure(held).volume>1)
  const up=run(q,organs.move(q,held,'release',0),15)
  assert(measure(up).airspace>0&&measure(up).flow<0&&measure(up).pleural<0)
  near(measure(run(q,up,260)).volume,1)
})

test('both tubes require a local opening difference to propel their contents',async()=>{
  const q='digestion',{rig,displacement}=await setup(q)
  let s=organs.move(q,organs.initial(q),'food',1)
  for(const [goal,mesh] of [[.2,'throat'],[.82,'small']]){
    for(let i=0;i<1800&&s.path<goal;i++)s=run(q,s,1)
    assert(s.path>=goal)
    const off=run(q,organs.move(q,s,'strength',0),30)
    const weak=run(q,organs.move(q,s,'strength',.5),30)
    const full=run(q,s,30)
    const pos=a=>organs.portionPath(a,0)
    near(pos(off),pos(s))
    assert(pos(weak)>pos(off)&&pos(full)>pos(weak))
    // Move only the wave away. The same food position and strength
    // cannot cause motion without a local gradient.
    const remote={...s,wave:.09,portions:s.portions.map(p=>({...p,wave:organs.mixed}))}
    near(pos(run(q,remote,1)),pos(s))
    rig.update(s,false,.23)
    assert(displacement(mesh)>.001)
    rig.update(off,false,.23)
    near(displacement(mesh),0)
    if(mesh==='small')assert(off.starch<s.starch)
  }
})

test('tension drives angular acceleration, co-contraction and both stops',()=>{
  const q='muscles'
  let s=organs.move(q,organs.initial(q),'forearm',.4)
  near(organs.torque(s),0)
  s=organs.move(q,s,'biceps',1)
  near(s.bend,.4)
  assert(run(q,s,1).velocity>0)
  near(run(q,s,120).bend,1)
  s=organs.move(q,s,'triceps',1)
  near(run(q,s,120).bend,.4)
  s=organs.move(q,s,'biceps',0)
  assert(run(q,s,1).velocity<0)
  near(run(q,s,120).bend,0)
  assert.deepEqual(organs.move(q,s,'forearm',.5),{...organs.initial(q),bend:.5})
})

test('distal muscle tips stay on the radius and ulna across the hinge range',async()=>{
  const {mesh,rig,update}=await setup('muscles')
  const bone=mesh('forearm'),indices=bone.geometry.index.array
  const split=manifest.routes.muscles.forearm[0][6]*3
  for(const bend of [0,.25,.5,.75,1]){
    update('forearm',bend)
    for(const [id,group] of [['biceps',indices.slice(split)],['triceps',indices.slice(0,split)]]){
      const {dot,tip}=rig.attachments[id],m=mesh(id),v=new Vector3()
      assert(group.some(i=>v.fromBufferAttribute(bone.geometry.attributes.position,i)
        .applyMatrix4(bone.matrixWorld).distanceTo(dot.position)<1e-6))
      const index=Array.from({length:m.userData.rest.count},(_,i)=>i)
        .find(i=>v.fromBufferAttribute(m.userData.rest,i).equals(tip))
      near(v.fromBufferAttribute(m.geometry.attributes.position,index).distanceTo(dot.position),0)
    }
  }
})

test('delayed tubule sorting conserves useful solute and waste, voiding needs both muscles',()=>{
  const q='excretion'
  for(const more of [0,1]){
    let s=organs.move(q,organs.initial(q),'recover',more)
    s=organs.move(q,s,'left',1)
    assert.deepEqual(s.left.blood,{water:0,glucose:0,waste:0,cells:1,protein:1})
    assert.equal(s.left.returned,0)
    assert.deepEqual(s.left.tubule,[{amount:10,glucose:1,waste:1,t:0}])
    assert.equal(organs.move(q,s,'left',.5),s)
    for(let i=0;i<300;i++){
      if(i===210){
        near(s.left.glucoseBack,1)
        near(s.stored,2-more)
        near(s.waste,1)
        near(organs.drain({...s,gate:1}),0)
        near(organs.drain({...s,detrusor:1}),0)
        s=organs.move(q,s,'bladder',1)
      }
      s=run(q,s,1)
      const {tubule,queue,glucoseBack}=s.left
      near(tubule.reduce((a,p)=>a+p.glucose,glucoseBack),1)
      near(tubule.concat(queue,s.urethra).reduce((a,p)=>a+p.waste,s.waste+s.wasteOut),1)
    }
    near(s.out,2-more)
    near(s.wasteOut,1)
    assert.deepEqual(s.left.blood,{water:8+more,glucose:1,waste:0,cells:1,protein:1})
  }
})

test('air dots and outlined cones advect together and reverse along both branches',async()=>{
  const {rig,update}=await setup('breathing')
  const tracks=rig.flow.tracks
  assert.equal(tracks.flatMap(t=>t.arrows).length,7)
  function check(sign){
    const before=tracks.map(t=>t.arrows[0].dot.position.clone())
    const s=update(null,0,1)
    tracks.forEach(({arrows,curve},i)=>{
      const {head,dot,rim}=arrows[0]
      assert(head.visible&&dot.visible&&rim.visible)
      const dir=new Vector3(0,1,0).applyQuaternion(head.quaternion)
      assert(dir.y*sign<0)
      assert(dot.position.clone().sub(before[i]).dot(dir)>0)
      const u=((.35+s.lung*2)%1)/arrows.length
      near(head.position.distanceTo(curve.getPointAt(u)),0)
    })
  }
  update('diaphragm',1,1)
  check(1)
  update(null,0,300)
  const still=tracks[0].arrows[0].dot
  const at=still.position.clone()
  update(null,0,60)
  assert(!still.visible&&still.position.equals(at))
  update('release',0,5)
  check(-1)
})

test('manual learning stops contract both registered atria then both sides of the ventricular wall',async()=>{
  const {mesh,update,displacement}=await setup('circulation')
  const {chamber}=mesh('heart').userData
  const wall=filter=>displacement('heart',filter)
  update('next',0,160)
  near(wall(i=>!chamber[i]),0)
  for(const group of [1,2])assert(wall(i=>chamber[i]===group)>.005)
  update('next',0,160)
  near(wall(i=>chamber[i]),0)
  for(const left of [true,false])assert(wall((i,p)=>!chamber[i]&&(p.getX(i)>.038)===left)>.010)
  update('next',0,160)
  near(wall(()=>true),0)
})

test('frontal heart arrows land on the registered vessel, with continuous exchange loops',async()=>{
  const {mesh,rig}=await setup('circulation')
  const axis=new Vector3(0,.02,1).normalize()
  const names={1:'pulmonary',3:'veins',5:'aorta',7:'cava'}
  function onVessel(point,name){
    const m=mesh(name)
    m.material.side=DoubleSide
    const ray=new Raycaster(point.clone().add(axis),axis.clone().negate())
    assert(ray.intersectObject(m).some(hit=>Math.abs(hit.distance-1)<.024),name+' '+point.toArray())
  }
  for(const {edge,curve} of rig.flow.tracks)
    for(let i=0;i<=20;i++)onVessel(curve.getPointAt(i/20),names[edge])
  const paths=rig.network.paths
  const point=(i,t)=>paths[i].curve.getPointAt(t)
  for(let i=0;i<8;i+=2){
    onVessel(point(i,0),i<4?'pulmonary':'aorta')
    onVessel(point(i+1,1),i<4?'veins':'cava')
  }
  for(let i=0;i<paths.length;i+=2){
    if(i===4||i===6)continue
    near(point(i,1).distanceTo(point(i+1,0)),0)
    if(i<4)continue
    assert([4,6].some(j=>point(i,0).distanceTo(point(j,1))<1e-6&&
      point(i+1,1).distanceTo(point(j+1,0))<1e-6))
  }
})

test('heart cones follow forward vessel transport and only the dominant open paths',async()=>{
  const {measure}=await import('../app/physics/g5Heart.js')
  const {rig,update}=await setup('circulation')
  const seen=new Set()
  for(let j=0;j<=100;j++){
    const s=j<=40?update('heart',j/40):update(j===41?'release':null,0,2)
    const active=new Set()
    let count=0
    for(const {edge,arrows,curve} of rig.flow.tracks){
      const rate=measure(s).flow[edge]
      for(const [i,{head,dot}] of arrows.entries()){
        if(!head.visible)continue
        count++
        active.add(edge);seen.add(edge)
        assert(rate>0)
        if(edge===1||edge===5)assert(rate>0)
        const u=(i+.5)/arrows.length
        const t=(i+((.35+s.forward[edge]*.17)%1))/arrows.length
        near(dot.position.distanceTo(curve.getPointAt(t)),0)
        near(head.position.distanceTo(curve.getPointAt(u)),0)
        const d=curve.getTangentAt(u)
        d.set(d.x,d.y-.02*d.z,0).normalize()
        near(new Vector3(0,1,0).applyQuaternion(head.quaternion).dot(d),Math.sign(rate))
      }
    }
    assert(active.size<=2&&count<=8)
    if(j===40)assert.equal(count,5)
  }
  assert.deepEqual([...seen].sort(),[1,3,5,7])
})

test('measured food mesh volumes, registered coils, four local wall crossings and retained residue',async()=>{
  const {rig,mesh}=await setup('digestion'),q='digestion'
  const {grains,portions,vessels}=rig.digestion
  const volume=m=>{
    const g=m.geometry,a=g.attributes.position
    const v=j=>new Vector3().fromBufferAttribute(a,g.index?.getX(j)??j).multiply(m.scale)
    let ml=0
    for(let i=0;i<(g.index?.count??a.count);i+=3)ml+=v(i).cross(v(i+1)).dot(v(i+2))*1e6/6
    return Math.abs(ml)
  }
  function check(s){
    rig.update(s,false,.32)
    const sum=[...grains,...portions].filter(m=>m.visible).reduce((n,m)=>n+volume(m),0)
    near(sum,1.2*(1-s.blood/18)+organs.juiceML(s))
  }
  let s=organs.initial(q)
  check(s)
  assert.equal(grains.filter(m=>m.visible).length,3)
  s=organs.move(q,s,'jaw',0)
  check(s)
  s=organs.move(q,s,'food',1)
  const visited=new Set(),transfers=new Set(),stopped=new Set()
  let preceding=0
  for(let j=0;s.path<1&&j<3000;j++){
    s=run(q,s,1)
    const juice=organs.juiceML(s)
    assert(juice>=preceding&&juice-preceding<.002)
    preceding=juice
    if(j%83===0)check(s)
    const p=s.portions[0]
    if(p.position<organs.intestine)continue
    const part=sectionAt(p.position)
    visited.add(part.id)
    const region=organs.region(p.position)
    if(!stopped.has(region)){
      stopped.add(region)
      const off=run(q,organs.move(q,s,'strength',0),90)
      near(off.portions[0].position,p.position)
      assert(run(q,off,1).portions[0].position===p.position)
    }
    if(p.parcel&&p.cross>.25&&!transfers.has(p.site)){
      transfers.add(p.site)
      check(s)
      const {bead,origin,entry,vessel}=vessels[p.site]
      assert(bead.visible&&vessel.visible)
      near(origin.distanceTo(foodPoint(p.position)),0)
      const d=bead.position.distanceTo(entry)
      const later=run(q,s,20)
      check(later)
      assert(bead.position.distanceTo(entry)<d)
      near(later.portions[0].blood,p.blood)
      near(run(q,s,60).portions[0].blood-p.blood,p.parcel)
    }
  }
  check(s)
  assert.equal(s.path,1)
  assert.equal(visited.size,56)
  assert.equal(transfers.size,4)
  assert.equal(stopped.size,3)
  assert(s.portions.every(p=>p.uptake.every(v=>v>0)&&p.starch>0))
  near(preceding,.6)
  assert(portions[0].visible)
  // Probe each closed source section independently of adjacent coils.
  const wall=mesh('small')
  wall.material.side=DoubleSide
  for(const {curve,id} of bowel){
    const start=manifest.routes.digestion.small.slice(0,id).reduce((n,row)=>n+row[6],0)
    const end=start+manifest.routes.digestion.small[id][6]
    for(const u of [.2,.5,.8]){
      const hits=new Raycaster(curve.getPointAt(u),new Vector3(0,0,1)).intersectObject(wall)
      assert.equal(hits.filter(h=>h.faceIndex>=start&&h.faceIndex<end).length%2,1,'part '+id+' at '+u)
    }
  }
})

test('three batches fill a bounded reservoir; urethral transit follows loss, then stops',async()=>{
  const {rig,update}=await setup('excretion')
  let radius=0,s
  for(let j=1;j<=3;j++){
    if(j>1)update('round',1)
    update('left',1)
    s=update('right',1,210)
    near(s.stored,4*j)
    near(s.waste,2*j)
    assert(rig.fluid.scale.x>radius)
    radius=rig.fluid.scale.x
    near(s.out,0)
  }
  assert.equal(update('round',1),s)
  s=update('bladder',1,12)
  near(s.stored,11.5)
  near(s.out,0)
  assert(rig.fluid.scale.x<radius&&rig.drops[0].visible)
  const y=rig.drops[0].position.y
  s=update('bladder',0,5)
  assert(rig.drops[0].position.y<y)
  s=update(null,0,60)
  near(s.stored,11.5)
  near(s.out,.5)
  s=update('bladder',1,310)
  near(s.out,12);near(s.wasteOut,6)
  assert(!rig.fluid.visible&&!rig.drops[0].visible)
})
