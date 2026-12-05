import test from 'node:test'
import assert from 'node:assert/strict'
import {models,version,record,ready,observations} from '../app/physics/g5BodyEvidence.js'
import {restartExperiment,updateExperiment} from '../app/storage.js'

const {digestion:d,circulation:p,breathing:b,muscles:m,excretion:k}=models
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8)

function digest(n) {
  let s=d.initial()
  for(let j=0;j<n;j++) s=d.openJaw(d.closeJaw(s,1))
  return d.advance(d.swallow(s),12)
}
function pump(open) {
  let s=p.initial()
  if(open) s=p.toggle(s)
  for(let i=0;i<3;i++) {
    s=p.release(p.press(s,.5))
    assert.equal(s.phase,'press')
    assert.equal(s,p.toggle(s))
    s=p.release(p.press(s,1))
    for(let j=0;j<11;j++){
      s=p.step(s,.1)
      const [left,right]=p.levels(s)
      near(left+right+10*(1-s.depth),90)
    }
  }
  return s
}
const breath=open=>b.release(b.pull(open?b.toggle(b.initial()):b.initial(),1))
const arm=side=>m.release(m.pull(m.initial(),side,1))
const kidney=gate=>k.tick(k.empty(k.tick(k.release(k.drag(k.initial(),gate)),8)),2)

test('starch equivalents conserved at every stage, even an intact portion digests',()=>{
  assert.equal(d.openJaw(d.closeJaw(d.initial(),.8)).bites.length,0)
  assert.equal(d.save(d.advance(d.swallow(d.initial()),11)),null)
  for(let n=0;n<4;n++){
    let last=0
    for(let t=0;t<=120;t++){
      const {starch,glucose,blood}=d.balance(n,t/10)
      assert.equal(starch+glucose+blood,12)
      assert.ok(glucose>=0 && blood>=last)
      last=blood
    }
  }
  const samples=[0,1,2,3].map(n=>d.save(digest(n)))
  assert.deepEqual(samples.map(o=>o.blood),[4,6,7,9])
  for(const bad of [{dose:11},{time:11},{blood:12},{bites:[.3]}])
    assert.ok(!d.valid({...samples[0],...bad}))
})

test('equal pump strokes conserve water and isolate outlet backflow',()=>{
  const a=pump(false),b=pump(true)
  near(a.sent,30); near(b.sent,30); near(a.back,0); near(b.back,15)
  near(p.levels(a)[1],70); near(p.levels(b)[1],55)
  assert.ok(!p.valid({...p.save(a),cycles:a.cycles.slice(1)}))
  assert.ok(!p.valid({...p.save(b),cycles:a.cycles}))
})

test('membrane displacement changes sealed pressure and volume reversibly',()=>{
  const half=b.pull(b.initial(),.5)
  assert.equal(b.toggle(half),half)
  assert.equal(b.save(b.release(half)),null)
  assert.deepEqual(b.measure(half),{pressure:-1,volume:2})
  assert.deepEqual(b.measure(breath(false)),{pressure:-2,volume:3})
  assert.deepEqual(b.measure(breath(true)),{pressure:0,volume:1})
  assert.equal(b.measure(b.pull(half,0)).volume,1)
  assert.ok(!b.valid({...b.save(breath(true)),pressure:-1}))
})

test('slack tendons carry no force; equal opposing pulls move against the same load',()=>{
  for(const side of [-1,1]){
    const slack=m.pull(m.initial(),side,.19)
    assert.deepEqual(m.measure(slack),{angle:100,flex:0,extend:0})
    assert.equal(m.pull(slack,-side,1),slack)
    assert.equal(m.save(m.release(slack)),null)
  }
  assert.deepEqual(m.measure(arm(1)),{angle:50,flex:2,extend:0})
  assert.deepEqual(m.measure(arm(-1)),{angle:150,flex:0,extend:2})
  assert.ok(!m.valid({...m.save(arm(-1)),flex:1}))
})

test('each renal bead stays accounted for through filtration, return, storage and outflow',()=>{
  for (const gate of [-.54,-.18,.18,.54]){
    let s=k.release(k.drag(k.initial(),gate))
    for(let i=0;i<102;i++){
      const n=k.counts(s)
      const pending={cell:0,water:0,waste:0}
      for(const bead of k.particles){
        const {stage}=k.locate(s,bead)
        if(bead.kind==='cell') assert.ok(['source','inlet','vessel','blood'].includes(stage))
        if(!['blood','bladder','urethra','outside'].includes(stage)) pending[bead.kind]++
      }
      assert.equal(n.cells+pending.cell,4)
      assert.equal(n.returned+n.bladderWater+n.movingWater+n.outWater+pending.water,8)
      assert.equal(n.bladderWaste+n.movingWaste+n.outWaste+pending.waste,4)
      if (s.drain==null) assert.equal(k.save(s),null)
      s=k.tick(k.empty(s),.1)
    }
    assert.ok(k.valid(k.save(s)))
  }
  assert.equal(k.save(kidney(-.54)).outWater,6)
  assert.equal(k.save(kidney(.54)).outWater,2)
  assert.ok(!k.compare(k.save(kidney(-.18)),k.save(kidney(.18))))
  assert.ok(!k.valid({...k.save(kidney(.54)),outWaste:3}))
})

const trials={digestion:[digest,0,3],circulation:[pump,false,true],breathing:[breath,false,true],
  muscles:[arm,1,-1],excretion:[kidney,-.54,.54]}
for(const [q,[run,x,y]] of Object.entries(trials)) test(q+' requires two valid results and rejects stale replay',()=>{
  const model=models[q], a=model.save(run(x)), b=model.save(run(y))
  const legacy={ready:true,entries:['옛 기록'],observations:[a,b]}
  assert.ok(!ready(q,legacy))
  assert.ok(!ready(q,{...legacy,bodyVersion:version,quest:q,observations:[{},{}]}))
  assert.ok(!model.valid(null))
  const first=record(q,{},a)
  assert.ok(!ready(q,first))
  assert.equal(record(q,first,a),first)
  const both=JSON.parse(JSON.stringify(record(q,first,b)))
  assert.ok(ready(q,both))
  assert.deepEqual(both.entries,observations(q,both).map(model.describe))
  assert.ok(ready(q,record(q,record(q,{},b),a)))
  const fresh=restartExperiment(both,'new')
  assert.equal(updateExperiment(fresh,undefined,both),fresh)
  assert.ok(!ready(q,fresh))
  assert.deepEqual(legacy.entries,['옛 기록'])
})
