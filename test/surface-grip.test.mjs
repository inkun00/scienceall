import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3, Group, Raycaster, Matrix4, InstancedMesh } from 'three'
import { surfacePick, captureGrip, releaseGrip, gripPoint, planarGrip } from '../app/labs/surfaceGrip.js'
import { wheelStroke, driveStroke, strokeBlocked, strokeContact, unobstructedFraction, impactPoint, startsInContact, supportStrip } from '../app/physics/toolStroke.js'

test('visible part wins over enlarged target, with edge fallback and both endpoints distinct',()=>{
  const root=new Group()
  const proxy=new Mesh(new BoxGeometry(5,2,2),new MeshBasicMaterial({opacity:0,transparent:true}))
  const tip=new Mesh(new BoxGeometry(4,1,1),new MeshBasicMaterial())
  proxy.userData.part=tip.userData.part='tool'
  root.add(proxy,tip)
  root.updateMatrixWorld()
  const at=x=>surfacePick(new Raycaster(new Vector3(x,.2,4),new Vector3(0,0,-1)).intersectObjects(root.children))
  const left=at(-1.7),right=at(1.8)
  assert.equal(left.hit.object,tip)
  assert.equal(at(2.3).hit.object,proxy)
  assert.ok(Math.abs(planarGrip(left.point,tip.position).x-1.7)<1e-6)
  const a={}, b={}, p=new Vector3(), q=new Vector3()
  captureGrip(a,left);captureGrip(b,right)
  root.rotation.y=Math.PI/2
  root.position.set(1,.7,2)
  tip.scale.set(2,2,2)
  assert.ok(gripPoint(a,p)&&gripPoint(b,q))
  assert.ok(Math.abs(p.z-q.z-7)<1e-6)
  releaseGrip(a)
  assert.equal(gripPoint(a,p),false)
  assert.ok(gripPoint(b,q))
})
test('an instanced part retains its own contact under local movement',()=>{
  const object=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),2)
  object.setMatrixAt(1,new Matrix4().makeTranslation(.5,1,0))
  const canvas={},p=new Vector3()
  captureGrip(canvas,{point:new Vector3(1,1,0),hit:{object,instanceId:1}})
  object.setMatrixAt(1,new Matrix4().makeTranslation(2,3,0))
  gripPoint(canvas,p)
  assert.deepEqual(p.toArray(),[2.5,3,0])
})
test('wheel signs, modifiers, trackpad and units',()=>{
  for(const deltaMode of [0,1,2]){
    assert.equal(wheelStroke({deltaMode,deltaY:-1}).direction,1)
    assert.equal(wheelStroke({deltaMode,deltaY:1}).direction,-1)
  }
  for(const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true},{deltaY:0},{deltaY:NaN},{deltaX:14},{deltaMode:9}])
    assert.equal(wheelStroke({deltaY:3,...extra}),null)
  assert.equal(wheelStroke({deltaY:Infinity}),null)
  assert.ok(wheelStroke({deltaY:1e6}).speed<=3.8+1e-9)
})
test('stroke is bounded, respects lateral velocity and needs an approaching head',()=>{
  let v={x:.1,y:0,z:.2}
  const body={translation:()=>({y:.11}),linvel:()=>v,setLinvel:n=>{v=n}}
  const s=wheelStroke({deltaY:103}),dt=1/60
  driveStroke(body,s,dt,.1,1.1)
  assert.ok(Math.abs(v.y+.6)<1e-6)
  assert.equal(v.x,.1);assert.equal(v.z,.2)
  assert.equal(strokeBlocked(s,.11,dt),true)
  assert.equal(strokeBlocked(s,.1,dt),false)
  for(const d of [-1,1]){
    const hit={normal1:{y:d}}
    assert.equal(strokeContact(d,.8,hit),true)
    assert.equal(strokeContact(-d,.8,hit),false)
    assert.equal(strokeContact(d,0,hit),false)
    assert.equal(strokeContact(d,.8,{normal1:{y:0}}),false)
    assert.equal(strokeContact(d,.8,null),false)
  }
})

test('a low mallet cannot be dragged through a drum or support, but clears both when lifted',async()=>{
  const {loadRapier}=await import('../app/physics/piston3d.js')
  const R=await loadRapier()
  const w=new R.World({x:0,y:-9.81,z:0})
  try{
    const drum=w.createCollider(R.ColliderDesc.cylinder(.185,.36).setTranslation(-.91,.25,-.16))
    const support=w.createCollider(R.ColliderDesc.cuboid(.35,.08,.215).setTranslation(0,.14,-.16))
    for(const y of [.145,.88]){
      const head=w.createCollider(R.ColliderDesc.ball(.085).setTranslation(-.35,y,.51))
      for(const x of [-.91,0]){
        const v=new Vector3(x+.35,0,-.67)
        const fraction=unobstructedFraction(head,v,[drum,support])
        if(y<.2)assert.ok(fraction>0 && fraction<.7)
        else assert.equal(fraction,1)
      }
    }
  }finally{w.free()}
})

test('a transient impact is recorded only for a positive impulse on the approaching face',()=>{
  const p={x:.5,y:.036,z:.36}
  const head={contactCollider:()=>null},strip={}
  let impulse=.1
  const world={contactPair(a,b,cb){
    assert.equal(a,head);assert.equal(b,strip)
    cb({normal:()=>({y:1}),numContacts:()=>1,contactImpulse:()=>impulse,
      numSolverContacts:()=>1,solverContactPoint:()=>p},true)
  }}
  assert.equal(impactPoint(world,head,strip,-1,3.8),p)
  assert.equal(impactPoint(world,head,strip,1,3.8),null)
  assert.equal(impactPoint(world,head,strip,-1,.04),null)
  impulse=0
  assert.equal(impactPoint(world,head,strip,-1,3.8),null)
})

test('a resting head may withdraw but may not strike again in place',async()=>{
  const {loadRapier}=await import('../app/physics/piston3d.js')
  const R=await loadRapier()
  const w=new R.World({x:0,y:-9.81,z:0})
  try{
    const strip=w.createCollider(R.ColliderDesc.cuboid(.17,.018,.05).setTranslation(0,.018,0))
    const head=w.createCollider(R.ColliderDesc.cuboid(.034,.035,.067).setTranslation(0,.0696,0))
    assert.equal(startsInContact(head,[strip],-1),true)
    assert.equal(startsInContact(head,[strip],1),false)
    head.setTranslation({x:0,y:.25,z:0})
    assert.equal(startsInContact(head,[strip],-1),false)
    const body=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(.15,.011,.1))
    body.setLinvel({x:.4,y:-.9,z:.1},true)
    supportStrip(body)
    assert.ok(Math.abs(body.translation().y-.018)<1e-6)
    assert.equal(body.linvel().y,0)
    assert.ok(Math.abs(body.linvel().x-.4)<1e-6)
    body.setRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2},true)
    supportStrip(body)
    assert.ok(Math.abs(body.translation().y-.17)<1e-6)
  }finally{w.free()}
})
