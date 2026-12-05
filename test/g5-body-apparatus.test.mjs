import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {models,record,ready} from '../app/physics/g5BodyEvidence.js'
import {systems} from '../app/labs/g5Anatomy.js'

test('press, pour, squeeze and release before starting the separate digestion calculation',()=>{
  const m=models.digestion
  let s=m.initial()
  s=m.openJaw(m.closeJaw(s,.7))
  assert.equal(s.bites.length,0)
  for(let i=0;i<3;i++)s=m.openJaw(m.closeJaw(s,1))
  s=m.pour(s)
  assert.equal(m.swallow(s),s)
  assert.equal(m.squeeze(s,1),s)
  s=m.advance(s,2)
  s=m.squeeze(s,1)
  assert.equal(m.swallow(s),s)
  s=m.finishSqueeze(s)
  assert.equal(m.save(s),null)
  s=m.advance(m.swallow(s),12)
  const sample=m.save(s)
  assert.equal(sample.pieces,6)
  assert.equal(sample.blood,9)
  assert.ok(!m.valid({...sample,pieces:5}))
  const old=m.save(m.advance(m.swallow(m.initial()),12))
  assert.ok(!('pieces' in old))
  assert.ok(ready('digestion',record('digestion',record('digestion',{},old),sample)))
})

test('sieving alone cannot yield a renal result, the three return fractions keep the same input',()=>{
  const m=models.excretion
  let s=m.turnTap(m.initial(),.5)
  assert.equal(m.startFilter(s),s)
  s=m.startFilter(m.turnTap(s,1))
  assert.equal(m.simulate(s,m.travel),s)
  s=m.tick(s,3)
  assert.equal(m.save(s),null)
  for(const [d,n] of [[-1,2],[.25,4],[1,6]]){
    const done=m.tick(m.simulate(s,d*m.travel),m.duration)
    assert.equal(m.save(done),null)
    const result=m.save(m.tick(m.empty(done),2))
    assert.equal(result.returned,n)
    assert.equal(result.outWater,8-n)
    assert.equal(result.outWaste,4)
  }
})

const read=name=>readFileSync(new URL('../public/models/bodyparts/'+name,import.meta.url))
const manifest=JSON.parse(read('sources.txt'))
for(const q of Object.keys(models))test(q+' GLB contains the mapped BodyParts3D triangles in the original anatomical frame',()=>{
  const bytes=read(q+'.glb')
  assert.ok(bytes.length<1500000)
  assert.equal(bytes.toString('ascii',0,4),'glTF')
  assert.equal(bytes.readUInt32LE(8),bytes.length)
  const end=20+bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,end))
  assert.equal(doc.asset.copyright,manifest.credit)
  const keys=Object.keys(systems[q][1]).filter(k=>k!=='elbow')
  if(q==='digestion')keys.push('teeth')
  assert.deepEqual(doc.nodes.map(n=>n.name).sort(),keys.sort())
  for(const {mesh,name} of doc.nodes){
    const [{indices,attributes}]=doc.meshes[mesh].primitives
    const ids=doc.accessors[indices], pos=doc.accessors[attributes.POSITION]
    const records=manifest.routes[q][name]
    assert.ok(records.every(([archive,id,fma,,grid,input,output])=>
      manifest.sha256[archive] && id && fma && grid>=0 && input>=output && output>0))
    assert.equal(ids.count,3*records.reduce((n,row)=>n+row[6],0))
    assert.ok(ids.max[0]<pos.count && pos.min[1]>.7 && pos.max[1]<1.6)
    if(name==='right')assert.ok(pos.max[0]<0)
    if(name==='left')assert.ok(pos.min[0]>0)
    if(name==='ureters')assert.equal(records.length,2)
    const view=doc.bufferViews[ids.bufferView]
    assert.equal(view.byteLength,2*ids.count)
    assert.ok(end+8+view.byteOffset+view.byteLength<=bytes.length)
  }
})
