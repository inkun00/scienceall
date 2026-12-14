import test from 'node:test'
import assert from 'node:assert/strict'
import {models,version,start,act,advance,sample,valid,record,ready,observations} from '../app/physics/g5BodyEvidence.js'
import {measure as beat} from '../app/physics/g5Heart.js'
import {pending} from '../app/physics/g5Kidneys.js'
import * as organs from '../app/physics/g5Organs.js'
import {restartExperiment,updateExperiment} from '../app/storage.js'

const {digestion:d,circulation:p,breathing:b,muscles:m,excretion:k}=models
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const run=(q,...events)=>events.reduce((s,e)=>act(q,s,...e),start(q))
const trials={
  breathing:n=>[['vent',n],['membrane',1],['t',1200]],
  circulation:n=>[...(n?[['valve']]:[]),['pump',.45],['pump',1],['release'],['t',90]],
  muscles:n=>[[n?'굽힘':'폄',1]],
  digestion:n=>[['pestle',.5,n],['bag',1],['t',80],['cup',.85,1],['sock',1],['t',400]],
  excretion:n=>[['tap',1],['t',850],...k.groups.map((id,i)=>[id,[0,0,1-n,1,1][i]])]
}
for(const [q,events] of Object.entries(trials))test(q+' replays both matched observations, rejects tampering and stale resets',()=>{
  const [a,b]=[0,1].map(n=>sample(q,run(q,...events(n))))
  assert.ok(a&&b)
  const legacy={ready:true,entries:['옛 기록'],observations:[a,b],quest:q,bodyVersion:'g5-body-comparison-1'}
  assert.ok(!ready(q,legacy))
  assert.ok(!ready(q,{...legacy,bodyVersion:version,observations:[{},{}]}))
  for(const trace of [[],[['t',1]],[[q,1,1]],[[a.trace[0][0],NaN,0]],[['t',1e6]],b.trace])
    assert.ok(!valid(q,{...a,trace}))
  assert.ok(!valid(q,{...a,text:'edited'}))
  const first=record(q,{tools:[1]},a)
  assert.ok(!ready(q,first))
  assert.equal(record(q,first,a),first)
  const both=JSON.parse(JSON.stringify(record(q,first,b)))
  assert.ok(ready(q,both))
  assert.deepEqual(both.tools,[1])
  assert.deepEqual(both.entries,observations(q,both).map(x=>x.text))
  assert.ok(ready(q,record(q,record(q,{},b),a)))
  const fresh=restartExperiment(both,'new')
  assert.equal(updateExperiment(fresh,undefined,both),fresh)
  assert.ok(!ready(q,fresh))
  assert.deepEqual(legacy.entries,['옛 기록'])
})

test('two gas compartments satisfy PV, elastic recoil and signed mass exchange at every step',()=>{
  for(const vent of [0,.04,.5,1]){
    let s=b.move(b.initial(),'vent',vent)
    for(const depth of [.82,.13,.71,0]){
      s=b.move(s,'membrane',depth)
      for(let j=0;j<180;j++){
        const a=b.measure(s)
        near((1+a.air)*a.volume,s.lung)
        near((1+a.pressure)*(4+depth*1.2-a.volume),s.outer)
        near(a.air-a.pressure,.22*(a.volume-1))
        near(s.lung+s.outer+s.ambient,4)
        if(!vent)near(s.outer,3)
        s=b.step(s,1/60)
      }
    }
  }
})
test('same depth at different speeds or openings, reversal and settling',()=>{
  const pull=(vent,n)=>{
    let s=b.move(b.initial(),'vent',vent)
    for(let i=1;i<=n;i++)s=b.step(b.move(s,'membrane',i/n),1/60)
    return s
  }
  assert(b.measure(pull(.3,2)).flow>b.measure(pull(.3,150)).flow)
  const volumes=[0,.15,1].map(v=>b.measure(advance(b,pull(v,1),40)).volume)
  assert(volumes[0]>volumes[1]&&volumes[1]>volumes[2])
  const sealed=advance(b,pull(0,1),900)
  assert.equal(b.measure(sealed).flow,0)
  assert(b.measure(b.move(sealed,'membrane',0)).flow<0)
  assert(!b.result(advance(b,b.move(sealed,'vent',1),1200)))
})
test('trapping extra air on successive strokes reaches a mechanical stop without negative gas',()=>{
  for(const depth of [0,1]){
    let s=b.initial()
    for(let i=0;i<20;i++){
      s={...s,vent:1,depth}
      for(let j=0;j<60;j++){
        if((depth?1:-1)*b.measure(s).pressure>=0)break
        s=b.step(s,1/60)
      }
      s=advance(b,{...s,vent:0,depth:1-depth},600)
      assert(s.lung>0&&s.outer>0)
      near(s.lung+s.outer+s.ambient,4)
      assert(b.measure(s).volume>=.2&&b.measure(s).volume<=2.5)
    }
    if(depth)near(b.measure(s).volume,.2)
  }
})
test('pump partial reversal, hold, finite suction and outlet head',()=>{
  for(const open of [false,true]){
    let s={...p.initial(),open}
    for(let i=0;i<80;i++)for(const v of [.72,.28,1,0]){
      s=p.move(s,'pump',v)
      assert.equal(p.step(s,1/60),s)
      const [l,r]=p.levels(s)
      near(l+r+34-10*s.depth,114)
      assert(l>=9.999&&r<=80.001&&s.depth>=0)
      if(!open)near(s.back,0)
    }
    if(open)assert(s.back>0)
    else near(s.depth,1)
  }
  const a=run('circulation',['valve'],['pump',1],['pump',0])
  assert(a.back>5&&a.back<6)
  assert(!p.result(run('circulation',['pump',.4],['pump',0],['pump',.6],['pump',0])))
})
test('actual lengths, tension-only torque balance and movable load',()=>{
  const a=m.measure(m.initial())
  near(m.measure({...m.initial(),굽힘:.04}).angle,a.angle)
  const u={...m.initial(),굽힘:.6}
  assert(m.measure(u).angle<a.angle)
  assert(m.measure({...u,load:1}).angle>m.measure(u).angle)
  for(let i=0;i<=50;i++){
    const t=m.measure({굽힘:i/50,폄:1-i/50,load:i%2})
    if(t.angle>179.999)assert(t.torque>=0)
    else near(t.torque,0,2e-7)
    for(const [j,b] of t.bands.entries())near(b.force,(j?.11:.85)*Math.max(0,b.stretch))
  }
})
test('contact area and compression break only contacted portions; no repeated credit',()=>{
  const press=(x,y)=>d.move(d.move(d.initial(),'pestle',x,0),'pestle',x,y)
  near(d.fine(press(0,1)),0)
  near(d.fine(press(.4,.65)),0)
  const s=press(.2,.85)
  assert(s.parts[0]>0&&s.parts[4]===0)
  assert(d.fine(s)<d.fine(press(.2,1)))
  near(d.fine(s),d.fine(d.move(s,'pestle',.2,.85)))
  const swept=d.move(press(.2,1),'pestle',.8,1)
  near(d.fine(swept),10)
})
test('tilt, alignment, squeeze and dry separation conserve water and solids',()=>{
  const q='digestion'
  let s=run(q,['pestle',.5,1],['bag',1],['t',80],['cup',0,.5],['t',10])
  assert(s.spill>0&&s.catch===0)
  s=d.move(s,'cup',.86,.62)
  let wet=advance(d,s,55)
  assert(wet.water>0&&wet.wet>0)
  assert(advance(d,d.move(wet,'sock',.8),15).catch>advance(d,wet,15).catch)
  s=d.move(wet,'cup',.86,1)
  for(let i=0;i<1000;i++){
    s=d.step(s,1/60)
    near(s.water+s.wet+s.spill+s.catch,60)
    assert(s.powder<=d.fine(s)+1e-8)
  }
  assert(!d.result(s))
})
test('gate cutoff is strict, wider clearance speeds passage, closure lets falling beads land',()=>{
  const flow=(v,n)=>advance(k,k.move(k.initial(),'tap',v),n)
  assert.equal(k.counts(flow(.4,400))[3],0)
  assert.equal(k.counts(flow(.6,800))[3],8)
  assert(k.counts(flow(1,160))[3]>k.counts(flow(.45,160))[3])
  let s=flow(1,95),departed=s.beads.filter(x=>x>1).length
  s=k.move(s,'tap',0)
  for(let i=0;i<90;i++){
    s=k.step(s,1/60)
    assert.equal(k.counts(s).reduce((a,b)=>a+b),16)
  }
  assert.equal(k.counts(s)[3],departed)
})
test('all organs idle until stimulated',()=>{
  for(const q of Object.keys(models)){
    const s=organs.initial(q)
    assert.equal(organs.step(q,s,1/60),s)
  }
})
test('paired heart circuits conserve circulating volume over repeated partial contractions',()=>{
  const q='circulation'
  let s=organs.initial(q)
  const sum=s=>s.volume.reduce((a,b)=>a+b)
  const total=sum(s),initial=s.volume.slice()
  let closed=false
  for(let j=0;j<30;j++){
    s=organs.move(q,s,'heart',.25)
    assert(beat(s).atrial>0&&beat(s).ventricular===0)
    assert.equal(organs.move(q,s,'heart',.1),s)
    s=organs.move(q,s,'release',0)
    for(let tick=0;s.returning&&tick<180;tick++){
      s=organs.step(q,s,1/60)
      near(sum(s),total)
      const {flow,pressure}=beat(s),valves=[0,1,4,5]
      for(const i of valves){
        assert(flow[i]>=0)
        assert.equal(flow[i]>0,pressure[i]>pressure[i+1])
      }
      closed||=valves.every(i=>!flow[i])
      assert(s.volume[1]>2&&s.volume[5]>2)
      s.volume.forEach((v,i)=>near(v,initial[i]+s.passed[(i+7)%8]-s.passed[i]))
    }
    assert.equal(s.returning,false)
  }
  assert(closed&&s.passed.every(v=>v>total))
  assert.notEqual(s.passed[1],s.passed[5])
})
test('bolus has finite speed and absorption depends on fragmentation and residence',()=>{
  const q='digestion'
  function trial(jaw,stay){
    let s=organs.move(q,organs.initial(q),'jaw',jaw)
    s=organs.move(q,organs.move(q,s,'strength',stay?.5:1),'food',1)
    for(let i=0;i<4800;i++){
      const t=organs.step(q,s,1/60)
      assert(t.path-s.path<=.006001)
      if(t.path<organs.intestine)near(t.blood,0)
      near(t.starch+t.glucose+t.blood,18)
      s=t
    }
    return s.blood
  }
  assert(trial(0,true)>trial(1,true))
  assert(trial(0,true)>trial(0,false))
})
test('independent ureters, finite filtration, closed and empty bladder',()=>{
  const q='excretion'
  let s=organs.move(q,organs.initial(q),'bladder',1)
  near(organs.drain(s),0)
  for(let i=0;i<420;i++){
    if(i===0)s=organs.move(q,s,'right',.73)
    if(i===68)s=organs.move(q,s,'left',1)
    if(i===225)s=organs.move(q,s,'bladder',0)
    s=organs.step(q,s,1/60)
    near(s.left.filtered+s.right.filtered,s.left.returned+s.right.returned+
      pending(s.left)+pending(s.right)+organs.transit(s.left)+organs.transit(s.right)+s.stored+s.out+s.urethra.reduce((n,p)=>n+p.amount,0))
    if(i<119)near(s.out,0)
  }
  assert(s.stored>0&&s.out>0)
  near(organs.drain(s),0)
})

test('reloading locally subdivides irregular solids without duplicating powder or losing mass',()=>{
  const press=s=>d.move(d.move(s,'pestle',.2,0),'pestle',.2,1)
  const whole=d.initial(),first=press(whole)
  assert(first.pieces.length>whole.pieces.length)
  const mean=s=>2/s.pieces.filter(p=>p.zone===0).length
  let s=first
  for(let i=0;i<30;i++){
    const next=press(s)
    if(i<2)assert(mean(next)<mean(s))
    near(d.fine(next),d.fine(first))
    assert.equal(next.pieces.at(-1),whole.pieces[4])
    near(next.pieces.reduce((a,p)=>a+p.mass,0),10)
    assert(next.pieces.every(p=>p.mass>.025&&p.level<=5))
    s=next
  }
  assert(s.pieces.some(p=>p.points[0][1]!==p.points[1][1]&&p.points[0][0]!==p.points[1][0]))
  assert.deepEqual(press(s).pieces,s.pieces)
  assert.deepEqual(d.move(first,'pestle',.2,1).pieces,first.pieces)
  assert.deepEqual(d.initial(),whole)
})

test('gastric dwell precedes three peristaltic waves and portion-specific digestion',()=>{
  const q='digestion',start=organs.initial(q)
  let s=organs.move(q,organs.move(q,start,'jaw',0),'food',1)
  const entries=[],exits=[]
  let dwell=0
  for(let i=0;s.path<1&&i<3000;i++){
    s=organs.step(q,s,1/60)
    if(s.path>=organs.gastric&&s.path<organs.mixed)dwell++
    for(const [j,p] of s.portions.entries()){
      const t=organs.portionPath(s,j)
      near(p.starch+p.glucose+p.blood,6)
      if(t<organs.intestine)near(p.starch,6)
      else{
        near(organs.mixing(s),1)
        entries[j]??=i
        if(t===1)exits[j]??=i
      }
    }
    near(s.starch+s.glucose+s.blood,18)
    if(i===450){
      const paused=organs.move(q,s,'pause',0)
      assert.equal(organs.step(q,paused,2),paused)
    }
  }
  assert(dwell>300)
  assert(entries[1]-entries[0]>100&&entries[2]-entries[1]>100)
  assert(exits[0]<exits[1]&&exits[1]<exits[2])
  assert(s.starch>0&&s.blood>0)
  assert.equal(organs.step(q,s,1),s)
  assert.deepEqual(organs.initial(q),start)
})

test('spool torque straightens the rendered strips at the stop; resistance and short pulls differ',async()=>{
  const {Group,Vector3}=await import('three')
  const {build}=await import('../app/labs/g5BodyMuscles.js')
  const scene=new Group(),strips=[]
  const group=(parent,x=0,y=0,z=0)=>{
    const obj=new Group()
    parent.add(obj);obj.position.set(x,y,z)
    return obj
  }
  const box=(p,x,y,z,w,h,d)=>{
    const obj=group(p,x,y,z)
    if(w===32&&d===4)strips.push(obj)
    return obj
  }
  const noop=()=>{}
  const draw=build({scene,group,box,ball:group,cylinder:group,ring:noop,rod:()=>noop,
    grip:(_,obj)=>obj,shadow:noop,tube:noop,print:noop})
  function angle(폄,굽힘){
    const s={load:0,폄,굽힘}
    draw(s)
    scene.updateMatrixWorld()
    const [a,b]=strips.map(o=>new Vector3(0,1,0).transformDirection(o.matrixWorld))
    const degrees=a.angleTo(b)*180/Math.PI
    near(degrees,m.measure(s).angle,1e-5)
    return degrees
  }
  near(angle(1,0),180,1e-5)
  assert(angle(.5,0)<140&&angle(1,1)<179)
})

test('sieve alone cannot earn a new comparison; manual sorting is reversible and conserved',()=>{
  const q='excretion'
  let s=run(q,['포도당 2',0],['tap',1],['t',600])
  assert.equal(sample(q,s),null)
  assert.deepEqual(k.collected(s,0),{water:0,sugar:0,waste:0})
  for(const id of k.groups)s=act(q,s,id,1)
  assert.equal(sample(q,s),null)
  s=act(q,act(q,s,'포도당 2',0),'물 5',0)
  const a=sample(q,s)
  assert.deepEqual(k.collected(s,1),{water:3,sugar:0,waste:2})
  s=act(q,s,'물 2',0)
  assert.deepEqual(k.collected(s,0),{water:7,sugar:2,waste:0})
  assert.deepEqual(k.collected(s,1),{water:1,sugar:0,waste:2})
  assert(ready(q,record(q,record(q,{},a),sample(q,s))))
  const old=run(q,['tap',.55],['t',850])
  assert(valid(q,{q,version,trace:old.trace,condition:0,text:k.legacyResult(old)[1]}))
  const arm=run('muscles',['폄',1])
  assert(valid('muscles',{q:'muscles',version,trace:arm.trace,condition:0,text:m.reading(arm,true)}))
})

test('independent cup, zipper and handle only transmit the solids that actually arrived',()=>{
  const q='digestion'
  const lifted=run(q,['carry',1],['t',150])
  near(lifted.drop,0)
  const partial=act(q,act(q,lifted,'zip',1),'t',20)
  assert(partial.drop>0&&partial.drop<1)
  const shut=act(q,partial,'zip',0)
  near(advance(d,shut,150).drop,partial.drop)
  const resumed=act(q,act(q,shut,'zip',1),'t',100)
  near(resumed.drop,1)
  let s=run(q,['cup',.86,1],['sock',1],['t',500])
  near(s.catch,60)
  s=act(q,s,'pestle',.5,1)
  s=act(q,act(q,act(q,s,'zip',1),'carry',1),'t',100)
  assert(d.fine(s)>1)
  near(s.powder,0)
  assert(!sample(q,s))
  for(const v of [0,.4,1]){
    let a=run(q,['pestle',.5,1],['carry',1],['zip',.93],['cup',v,1],['sock',1])
    for(let n=0;n<480;n++){
      a=d.step(a,1/60)
      near(a.catch+a.wet+a.water+a.spill,60)
      assert(a.powder>=0&&a.powder<=d.fine(a)*a.drop+1e-9)
    }
  }
  for(const order of [[['zip',1],['carry',1]],[['carry',1],['zip',1]]]){
    const a=run(q,['cup',.86,0],...order,['t',110],['cup',.86,1],['sock',1],['t',430])
    assert(valid(q,sample(q,a)))
  }
})

test('collected rows can be sorted while large beads remain above the partially open stop',()=>{
  const q='excretion'
  let s=run(q,['tap',.55],['t',850])
  assert.deepEqual(k.counts(s),[4,4,0,8])
  assert.deepEqual(k.rows.map((_,i)=>k.gathered(s,i)),[false,true,true,true,false])
  s=act(q,s,'포도당 2',0)
  near(s.sort[0],.5)
  s=act(q,s,'물 5',0)
  assert.equal(k.collected(s,0).water,5)
  assert(!sample(q,s))
  s=act(q,act(q,s,'tap',.85),'t',860)
  s=act(q,s,'tap',0)
  for(const i of [3,4,2,0])s=act(q,s,k.groups[i],i?1:0)
  assert(valid(q,sample(q,s)))
  assert.deepEqual(k.collected(s,0),{water:5,sugar:2,waste:0})
  assert.deepEqual(k.collected(s,1),{water:3,sugar:0,waste:2})
})
