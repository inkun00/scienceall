import test from 'node:test';
import assert from 'node:assert/strict';
import {createLightApparatus,opticalViews} from '../app/labs/g5Light3dRuntime.js';
import {record,opticalReading,lessons} from '../app/physics/g5Term1AUnit3d.js';

const light=['visibility','straight','reflection','refraction','lens'];
const run=lab=>{for(let i=0;i<165;i++)lab.step(1/60);};
const near=(a,b,tolerance=.002)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function place(lab,id,p){
  lab.grab(id);
  lab.move({...lab.items[id].body.translation(),...p});
  lab.release();
  run(lab);
}

for(const q of light)test(q+' requires optical evidence, cancels and restores power',async t=>{
  const fake={entries:lessons[q][2].map(()=> '측정 전'),ready:true};
  assert.equal(record(q,fake).ready,false);
  const lab=await createLightApparatus(q,{directGrip:true});
  t.after(()=>lab.dispose());
  lab.togglePower();
  assert.deepEqual(lab.trace().spots,[]);
  assert.deepEqual(lab.trace().rays,[]);
  const part={visibility:'Lamp',straight:'Gate2',reflection:'Target',refraction:'Laser',lens:'Screen'}[q];
  place(lab,part,{x:q==='lens'?.861:-.32});
  const off=lab.state.saved;
  assert.equal(off.ready,false);
  assert.deepEqual(off.recent,[]);
  lab.togglePower();
  assert.equal(lab.state.saved.recent.length,1);
  if(q==='lens')assert.equal(lab.state.saved.ready,true);
  lab.reset(JSON.parse(JSON.stringify(off)));
  assert.equal(lab.state.powered,false);
  lab.grab(part);
  lab.move({x:.2,y:.45,z:.17});
  run(lab);
  lab.release(false);
  assert.deepEqual(lab.state.saved,off);
  lab.reset();
  assert.equal(lab.state.powered,true);
  assert.deepEqual(lab.state.saved.recent,[]);
});

test('all fifteen close-ups use only equipment present in that quest and face the receiver',async t=>{
  for(const q of light){
    const lab=await createLightApparatus(q);
    t.after(()=>lab.dispose());
    const meshes=Object.fromEntries(Object.entries(lab.items).map(([id,item])=>[id,{position:item.home.clone()}]));
    if(q==='reflection')meshes.Target.position.set(.23,.32,.55);
    const views=opticalViews(q,meshes,meshes.Lamp?'Lamp':meshes.Laser?'Laser':'Emitter');
    assert.equal(views.length,3);
    assert.equal(new Set(views.map(v=>v.join(','))).size,3);
    for(const view of views){
      assert.equal(view.length,6);
      assert.ok(view.every(Number.isFinite));
    }
    if(q==='reflection'){
      assert.deepEqual(views[1].slice(3),[.23,.32,.55]);
      assert.ok(Math.cos(views[1][0])<-.85);
    }
    if(q==='visibility')assert.ok(Math.cos(views[2][0])<-.45);
  }
});

test('short rail movements settle by five millimetres without cumulative rounding error',async t=>{
  const lab=await createLightApparatus('lens',{directGrip:true});
  t.after(()=>lab.dispose());
  for(const id of ['Screen','Emitter']){
    let expected=lab.items[id].home.x;
    for(const sign of [1,1,1,-1,-1,-1]){
      place(lab,id,{x:lab.items[id].body.translation().x+sign*.005});
      expected+=sign*.005;
      near(lab.state.saved.poses[id].x,expected,.000001);
    }
  }
});

test('moving the light above the sample misses it, then a panel can be observed before the clear path',async t=>{
  const lab=await createLightApparatus('visibility',{directGrip:true});
  t.after(()=>lab.dispose());
  place(lab,'Lamp',{y:.60,z:0});
  near(lab.state.saved.poses.Lamp.y,.60,.006);
  assert.equal(lab.trace().observation,null);
  place(lab,'Block',{z:0});
  place(lab,'Lamp',{y:.32});
  assert.ok(lab.state.saved.entries[1]);
  assert.equal(lab.trace().eyeIntensity,0);
  lab.toggleBlocker();
  const weak=lab.trace().eyeIntensity;
  place(lab,'Block',{z:-.35});
  assert.ok(weak>0);
  near(weak/lab.trace().eyeIntensity,.38);
  assert.equal(lab.state.saved.ready,true);
  assert.equal(lab.state.saved.recent.length,4);
});

test('gates can be aligned from the receiver end, regardless of guide order',async t=>{
  const lab=await createLightApparatus('straight',{directGrip:true});
  t.after(()=>lab.dispose());
  for(const i of [2,1,0]){
    place(lab,'Gate'+i,{y:.48});
    assert.equal(lab.state.saved.ready,i===0);
  }
  assert.match(lab.state.saved.recent[0],/통과 3\/3/);
});

test('both Fresnel branches sum to unity, valid water angles survive reverse order',async t=>{
  const lab=await createLightApparatus('refraction',{directGrip:true});
  t.after(()=>lab.dispose());
  for(const degrees of [45,25]){
    lab.grab('Laser');
    lab.aim('Laser',(90-degrees)*Math.PI/180);
    lab.release();
    run(lab);
    const o=lab.trace();
    near(o.incidence,degrees,.01);
    near(o.rays.slice(1).reduce((s,r)=>s+r.intensity,0),1);
    const fractions=Array.from(opticalReading('refraction',o).matchAll(/([\d.]+)%/g),m=>Number(m[1]));
    near(fractions[0]+fractions[1],100);
  }
  assert.equal(lab.state.saved.ready,true);
  lab.reset();
  lab.cycleMedium();
  assert.equal(lab.state.saved.ready,false);
  assert.deepEqual(lab.state.saved.trials,[null,null]);
});

test('transfer to the acrylic side records total reflection once, independently of goal slots',async t=>{
  const lab=await createLightApparatus('refraction',{directGrip:true});
  t.after(()=>lab.dispose());
  lab.cycleMedium();
  lab.aim('Laser',Math.PI/4);
  run(lab);
  assert.match(lab.state.saved.recent[0],/공기 → 아크릴/);
  lab.toggleSide();
  run(lab);
  assert.equal(lab.state.saved.recent.length,3);
  assert.match(lab.state.saved.recent[0],/전반사.*100.0% · 통과 0.0%/);
  const saved=lab.state.saved;
  lab.reset(JSON.parse(JSON.stringify(saved)));
  run(lab);
  assert.deepEqual(lab.state.saved.recent,saved.recent);
  assert.deepEqual(lab.state.saved.trials,[null,null]);
  lab.toggleSide();
  run(lab);
  assert.match(lab.state.saved.recent[0],/공기 → 아크릴/);
});

test('rounded geometric measures distinguish signs and real targets from error cases',()=>{
  for(const [q,entry] of [
    ['reflection','입사각 30.0° = 반사각 40.0° · 빛받이에 닿음'],
    ['reflection','입사각 35.0° = 반사각 35.0° · 빛받이 빗나감'],
    ['lens','오목 · 초점 부근 · 거리 84.0 cm · 반지름 0.0 cm'],
    ['lens','볼록 · 초점 부근 · 거리 84.0 cm · 반지름 5.4 cm'],
    ['lens','볼록 · 초점 부근 · 거리 90.0 cm · 반지름 0.0 cm']
  ])assert.equal(record(q,{entries:[entry]}).ready,false);
  assert.equal(record('lens',{entries:['렌즈에서 84.0 cm']}).ready,true);
});
