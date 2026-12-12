import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fluidQuality, chooseFluid, preference, hasTemporaryChoice, resolveQuality, frameBudget, detail } from '../app/physics/fluidQuality.js';
import { waveField, fillLevel, vesselWaves } from '../app/labs/liquidSurface.js';
import { referenceVolume, openFluidDevice } from '../app/physics/fluidMPM.js';
import { waterJet } from '../app/labs/waterFlow3d.js';
import { compute3DPourTrajectory } from '../app/physics/matterUnit3d.js';

test('invalid or unavailable local storage never blocks a lesson',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'localStorage',old);
    else delete globalThis.localStorage;
  });
  let value='wrong';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>value,setItem:(k,v)=>{value=v;}
  }});
  assert.equal(preference(),'auto');
  assert.equal(chooseFluid('high'),true);
  assert.equal(value,'high');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('disabled');}});
  assert.equal(preference(),'auto');
  assert.equal(chooseFluid('light'),false);
  assert.equal(preference(),'light');
  assert.ok(hasTemporaryChoice());
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem(){}}});
  chooseFluid('auto');assert.equal(hasTemporaryChoice(),false);
});

test('auto responds to device and sustained load, manual choices stay fixed',()=>{
  const fast={hardwareConcurrency:12,deviceMemory:8,gpu:{}};
  assert.equal(resolveQuality('auto',fast),'high');
  assert.equal(resolveQuality('auto',{...fast,gpu:null}),'standard');
  assert.equal(resolveQuality('auto',{...fast,deviceMemory:2}),'light');
  const step=frameBudget({level:'high',auto:true}),fixed=frameBudget({level:'high',auto:false});
  for(let i=0;i<47;i++)assert.equal(step(.04),'high');
  assert.equal(step(.04),'standard');
  for(let i=0;i<48;i++){step(.04);assert.equal(fixed(.04),'high');}
  assert.equal(step(.01),'light');
});

test('detail changes sampling and spray, never the ballistic destination',()=>{
  const ends=[];
  for(const [mode,n,samples] of [['light',0,8],['standard',12,14],['high',36,24]]){
    chooseFluid(mode);
    const profile=fluidQuality();
    assert.equal(profile.spray,n);
    assert.equal(detail(8,14,24),samples);
    const group=new THREE.Group(),draw=waterJet(group,'Lab');
    const spray=group.getObjectByName('ImpactSpray');
    assert.equal(group.children[0].geometry.attributes.position.count,(profile.rings+1)*(profile.sides+1));
    const p=new THREE.Vector3(0,.6,0);
    for(let i=0;i<32;i++)draw(p,0,i/60);
    if(n)assert.ok(spray.visible && spray.count<=n);
    else assert.equal(spray,undefined);
    draw(null);
    assert.ok(group.children.every(o=>!o.visible));
    const result=compute3DPourTrajectory({cupId:'wide',cupPos:{x:0,y:.68,z:0},
      targetPos:{x:1.1,z:0},angleDeg:64,targetRadius:.13,targetRimY:.6,targetWaterY:.38,segments:profile.segments});
    assert.equal(result.points.length,samples+1);
    ends.push(result.points.at(-1));
  }
  assert.deepEqual(ends[0],ends[1]);assert.deepEqual(ends[1],ends[2]);
  chooseFluid('auto');
});

test('a moving vessel produces damped, zero-mean waves even at 20 fps',()=>{
  for(const n of [9,17,33]){
    const field=waveField(n), advance=ax=>field.advance(.05,.12,.2,ax,0,null);
    advance(5);
    const peak=Math.max(...field.h);
    assert.ok(peak>0 && Math.abs(field.h.reduce((a,b)=>a+b))<1e-5);
    for(let i=0;i<100;i++)advance(0);
    assert.ok(Math.max(...field.h)<peak*.005);
    field.reset();assert.ok(field.h.every(h=>h===0));
  }
});

test('wet chord, symmetry, high-detail CPU fallback and reset',async()=>{
  assert.equal(fillLevel(.22,.21,.35,0),.22);
  const a=Math.PI/4;
  assert.ok(fillLevel(.02,.21,.35,a)<0);
  assert.ok(Math.abs(fillLevel(.175,.21,.35,a)-.175*Math.cos(a))<1e-6);
  const seed=referenceVolume();
  assert.equal(seed.length,4512*20);
  assert.ok(seed.every(Number.isFinite));
  if(!globalThis.navigator?.gpu)assert.equal(await openFluidDevice(),null);
  chooseFluid('high');
  const room={owned:[],scene:new THREE.Scene()},waves=vesselWaves(fluidQuality(),room);
  const update=waves.cup('A',.21,.38),mesh=room.owned[0],base=new THREE.Vector3();
  update(base,0,.13,.016,null);
  base.x=.04;
  update(base,0,.13,.016,null);
  const pos=mesh.geometry.attributes.position;
  assert.equal(pos.count,1089);
  assert.ok(Math.abs(pos.getY(0)-pos.getY(32))>.0001);
  update(base,a,.02,.016,null);
  assert.ok(pos.array.every(Number.isFinite));
  waves.reset();assert.ok(!mesh.visible);
  update(base,0,0,.016,null);assert.ok(!mesh.visible);
  waves.dispose();chooseFluid('auto');
});

test('finite flow leaves a shrinking wet cross-section at and beyond horizontal',()=>{
  const r=.212,length=.362;
  chooseFluid('light');
  const room={owned:[],scene:new THREE.Scene()},waves=vesselWaves(fluidQuality(),room);
  const update=waves.cup('Trial',r,length+.018),mesh=room.owned[0],p=new THREE.Vector3();
  for(const degrees of [-92,-90,-65,-20,0,20,65,90,92]){
    const a=degrees*Math.PI/180;
    let previous=-Infinity;
    for(const depth of [.02,.08,.16,.20]){
      waves.reset();
      const y=update(p,a,depth,.016,null)-.018*Math.cos(a);
      assert.ok(y>previous);previous=y;
      assert.ok(mesh.visible);
      const pos=mesh.geometry.attributes.position;
      assert.ok(pos.array.every(Number.isFinite));
      assert.ok(Math.abs(pos.getX(8)-pos.getX(0))>.015);
      // Independent quadrature across chords, including inverted cups.
      let wet=0,total=0;
      for(let i=0;i<200;i++){
        const x=((i+.5)/100-1)*r, width=Math.sqrt(r*r-x*x);
        for(let j=0;j<200;j++){
          if(length*(j+.5)/200*Math.cos(a)-x*Math.sin(a)<y)wet+=width;
          total+=width;
        }
      }
      assert.ok(Math.abs(wet/total-depth/length)<.005);
    }
  }
  waves.dispose();chooseFluid('auto');
});

test('automatic reduction rebuilds the real wave grid and the active jet',()=>{
  const room={owned:[],scene:new THREE.Scene()},p=new THREE.Vector3();
  const waves=vesselWaves({level:'standard',auto:true,grid:16},room);
  const update=waves.cup('Trial',.21,.38), mesh=room.owned[0];
  assert.equal(mesh.geometry.attributes.position.count,289);
  const group=new THREE.Group(),draw=waterJet(group,'Auto');
  for(let i=0;i<110;i++){
    waves.frame(.04);
    update(p,0,.12,.04,{x:.08,z:0,force:6});
    draw(p,-.5,i*.04);
  }
  assert.equal(mesh.geometry.attributes.position.count,81);
  assert.equal(mesh.userData.detail,'light');
  assert.equal(group.children[0].geometry.attributes.position.count,56);
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  waves.dispose();
});
