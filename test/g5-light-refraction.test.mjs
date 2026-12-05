import test from 'node:test';
import assert from 'node:assert/strict';
import { createLightApparatus } from '../app/labs/g5Light3dRuntime.js';
import { record } from '../app/physics/g5Term1AUnit3d.js';

const rad=Math.PI/180;
const close=(x,y,eps=.0001)=>assert.ok(Math.abs(x-y)<eps,`${x} vs ${y}`);
const settle=lab=>{for (let i=0;i<160;i++) lab.step(); return lab.trace();};
const pose=(degrees,medium=0,underwater=false,position={})=>({medium,underwater,
  poses:{Laser:{x:-.35,y:.30,z:underwater?-.30:.30,yaw:(underwater?-1:1)*(90-degrees)*rad,...position}}});
async function setup(t,options) {
  const lab=await createLightApparatus('refraction',options);
  t.after(()=>lab.dispose());
  return lab;
}

test('25° water and 45° acrylic remain a single water trial through save, reload and direction changes',async t=>{
  let saved;
  const lab=await setup(t,{onChange:value=>{saved=JSON.parse(JSON.stringify(value));}});
  const aim=a=>{lab.aim('Laser',(90-a)*rad);return settle(lab);};
  aim(25);
  const small=saved.trials[0];
  close(small.incidence,25,.01);
  assert.match(saved.entries[0],/공기 → 물 · 입사각 25.0° · 굴절각 18.5°/);
  lab.cycleMedium();
  assert.match(aim(45).message,/공기 → 아크릴 · 입사각 45.0° · 굴절각 28.1°/);
  assert.equal(saved.ready,false);
  assert.deepEqual(saved.trials,[small,null]);
  lab.reset(saved);
  lab.cycleMedium();
  lab.cycleMedium();
  settle(lab);
  assert.equal(saved.ready,false);
  aim(45);
  assert.match(saved.entries[1],/공기 → 물 · 입사각 45.0° · 굴절각 32.1°/);
  assert.equal(saved.ready,true);
  const trials=saved.trials;
  lab.toggleSide();
  settle(lab);
  lab.cycleMedium();
  lab.reset(saved);
  assert.deepEqual(saved.trials,trials);
  assert.equal(saved.ready,true);
  assert.equal(saved.medium,1);
  assert.equal(saved.underwater,true);
  lab.reset();
  assert.deepEqual(saved.trials,[null,null]);
});

test('only explicit, physically consistent water readings survive restore, independently in each slot',()=>{
  const trial=a=>({medium:0,underwater:false,incidence:a,refraction:Math.asin(Math.sin(a*rad)/1.33)/rad});
  const old={medium:0,underwater:false,entries:['입사각 25.0° · 굴절각 18.5°','45.0° → 32.1°'],ready:true};
  const read=trials=>record('refraction',{...old,trials});
  assert.deepEqual(read().entries,['','']);
  assert.equal(read().rereadWater,true);
  for (const bad of [{medium:1},{underwater:true},{medium:undefined},{incidence:'45'},
    {refraction:28.1},{refraction:NaN},trial(25)]) {
    const result=read([trial(25),{...trial(45),...bad}]);
    assert.deepEqual(result.trials,[trial(25),null]);
    assert.equal(result.ready,false);
  }
  assert.equal(read([trial(25),trial(45)]).rereadWater,false);
});

test('mission accepts both endpoints of each incidence range but excludes adjacent angles',async t=>{
  const lab=await setup(t);
  for (const [a,slot] of [[9.99,null],[10,0],[30,0],[30.01,null],[39.99,null],[40,1],[65,1],[65.01,null]]) {
    lab.reset(pose(a===30 || a===65?68:5));
    lab.aim('Laser',(90-a)*rad);
    settle(lab);
    assert.deepEqual(lab.state.saved.entries.map(Boolean),[slot===0,slot===1],a+'°');
  }
});

test('front-face normal and ray endpoints agree with independent planar geometry and Snell angles',async t=>{
  const lab=await setup(t);
  for (const [medium,n] of [1.33,1.50,1].entries()) for (const a of [0,25,45,65]) {
    lab.reset(pose(a,medium));
    const o=lab.trace(),r=Math.asin(Math.sin(a*rad)/n),x=-.35+.30*Math.tan(a*rad);
    close(o.incidence,a);
    close(o.refraction,r/rad);
    assert.deepEqual(o.normal.dir.toArray(),[0,0,1]);
    close(o.normal.point.x,x);
    close(o.normal.point.z,0);
    if (a===0 && n>1) {
      const reflected=o.rays.find(b=>b.kind==='reflected');
      close(reflected.to.z,.30-.1505);
    }
    const ray=o.rays.find(b=>b.kind==='transmitted');
    assert.deepEqual(ray.from,o.normal.point);
    const distance=Math.min(.63/Math.cos(r),(.725-x)/Math.sin(r));
    close(ray.to.x,x+distance*Math.sin(r));
    close(ray.to.z,-distance*Math.cos(r));
    close(ray.to.y,.30);
  }
  // Both rays meet the glass, but outside the fill's width or above its surface.
  for (const position of [{y:.35},{x:.59}]) {
    lab.reset(pose(25,0,false,position));
    assert.equal(lab.trace().observation,null);
    assert.equal(lab.trace().rays.length,1);
  }
});

test('at critical incidence the limiting refracted angle is 90° and above it only reflection remains',async t=>{
  const lab=await setup(t);
  for (const [medium,n] of [1.33,1.50].entries()) for (const delta of [-.01,0,.01]) {
    const a=Math.asin(1/n)/rad+delta;
    lab.reset(pose(a,medium,true));
    const o=lab.trace();
    assert.equal(o.tir,delta>0);
    assert.equal(o.observation,null);
    if (delta>0) assert.deepEqual(o.rays.map(r=>r.kind),['incident','reflected']);
    else if (delta===0) close(o.refraction,90);
    else close(o.refraction,Math.asin(n*Math.sin(a*rad))/rad,.001);
    if (delta>=0) assert.equal(o.reflectance,1);
  }
});
