import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {models} from '../app/physics/g5BodyEvidence.js'
import {systems} from '../app/labs/g5Anatomy.js'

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
