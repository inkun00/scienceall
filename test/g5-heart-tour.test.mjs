import test from 'node:test'
import assert from 'node:assert/strict'
import * as H from '../app/physics/g5Heart.js'

test('eight animated stops, pause, forward valve crossings and continuous return over repeated tours',()=>{
  let s=H.initial()
  for(let i=0;i<24;i++){
    assert.equal(H.step(s,1),s)
    const before=s
    s=H.move(s,'next')
    assert.equal(H.move(s,'next'),s)
    let frames=0
    while(s.play&&frames++<300){
      const prev=s
      s=H.step(s,1/60)
      assert(s.forward.every((n,k)=>n>=prev.forward[k]))
      const {edge,u}=H.example(s)
      if(edge%4<2&&u>.01&&u<.99)assert(H.measure(s).flow[edge]>0)
      assert(Math.abs(s.volume.reduce((a,b)=>a+b)-80)<1e-8)
    }
    assert(frames>30&&frames<300)
    assert.notDeepEqual(s.volume,before.volume)
    assert.equal(H.example(s).edge,i%8)
    assert.equal(H.example(s).u,1)
  }
  s=H.step(H.move(s,'toggle'),.3)
  const paused=H.move(s,'toggle')
  assert.equal(H.step(paused,1),paused)
  assert.deepEqual(H.move(paused,'toggle'),s)
  assert.equal(H.move(s,'heart',1),s)
})
