import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLightApparatus} from '../app/labs/g5Light3dRuntime.js';

const near=(a,b,e=.0001)=>assert.ok(Math.abs(a-b)<e,`${a} ≠ ${b}`);
const pose=(x,y,z=0)=>({x,y,z});
async function setup(t,q) {
  const lab=await createLightApparatus(q);
  t.after(()=>lab.dispose());
  return lab;
}
function drag(lab,id,point) {
  lab.grab(id);
  lab.move(point);
  for (let i=0;i<100;i++) lab.step();
  lab.release();
  for (let i=0;i<100;i++) lab.step();
  return lab.trace();
}

test('light clears the opening shown by the GLB but stops on its inner wall',async t=>{
  const lab=await setup(t,'straight');
  const data=readFileSync(new URL('../public/models/g5-light-straight.glb',import.meta.url));
  const {nodes}=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
  const gate=nodes.find(n=>n.name==='Gate0');
  const [bottom,back]=gate.children.map(i=>nodes[i]);
  const hy=-bottom.translation[1]-bottom.scale[1]/2;
  const hz=-back.translation[2]-back.scale[2]/2;
  const heights=[.48+hy-.0005,.48,.48];
  lab.reset({heights,poses:{Gate0:pose(-.6,heights[0],hz-.0005)}});
  assert.ok(lab.trace().observation);
  lab.reset({heights,poses:{Gate0:pose(-.6,heights[0],hz+.0005)}});
  assert.equal(lab.trace().spots[0].id,'Gate0');
  // The ray passes the front and middle of the hole, then hits its ceiling.
  const pitch=Math.atan(.1);
  lab.reset({heights:[.48+.1*.63-hy+.001,.6,.66],poses:{Lamp:{...pose(-1.23,.48),pitch}}});
  const o=lab.trace();
  assert.equal(o.spots[0].id,'Gate0');
  near(o.rays[0].to.x,-.59);
  near(o.spots[0].normal.y,-1);
  assert.equal(o.observation,null);
});

test('screen hits, supports, bypassed gates and missed screens are distinct',async t=>{
  const lab=await setup(t,'straight');
  const heights=[.48,.48,.48];
  lab.reset({heights,poses:{Gate1:pose(0,.48,.35)}});
  assert.equal(lab.trace().spots[0].id,'Screen');
  assert.match(lab.trace().message,/2번 구멍/);
  assert.equal(lab.trace().observation,null);
  lab.reset({heights,poses:{Gate0:pose(-.6,.85)}});
  assert.equal(lab.trace().spots[0].id,'Support');
  near(lab.trace().rays[0].to.x,-.626);
  lab.reset({heights,poses:{Screen:pose(1,.48,.38)}});
  assert.match(lab.trace().message,/스크린을 옮겨/);
  assert.equal(lab.trace().observation,null);
});

test('parallel rays meet at the same focus for near and far emitter positions and cross beyond it',async t=>{
  const lab=await setup(t,'lens');
  drag(lab,'Screen',pose(.861,.8,.6));
  for (const x of [-.31,-1.12]) {
    const o=drag(lab,'Emitter',pose(x,.7,-.6));
    near(lab.items.Emitter.body.translation().z,0);
    near(lab.items.Screen.body.translation().z,0);
    near(lab.items.Emitter.body.translation().x,x,.002);
    assert.ok(o.focused);
    for (const r of o.rays) {
      if (r.kind==='incident') { near(r.to.y,r.from.y); near(r.to.z,r.from.z); }
      else { near(r.to.x,.84); near(r.to.y,.42); near(r.to.z,0); }
    }
  }
  const o=drag(lab,'Screen',pose(1.071,.42));
  near(o.spotRadius,.0425);
  near(o.rays[1].to.y,.42-.0425);
  assert.equal(o.focused,false);
  assert.match(o.message,/다시 퍼짐/);
});

test('a diverging light disk still fills the screen when its rim misses all four edges',async t=>{
  const lab=await setup(t,'lens');
  lab.reset({concave:true,poses:{Emitter:pose(-.72,.42,.13),Screen:pose(1.2,.425,.46)}});
  const o=lab.trace();
  assert.ok(o.clipped);
  assert.ok(o.spotRadius>Math.hypot(.27,.27));
  assert.equal(o.spots.length,1);
  near(o.spots[0].radius,o.spotRadius);
  near(o.rays.at(-1).to.x,1.179);
  near(o.rays[1].to.x,1.46);
  assert.match(o.message,/판 밖/);
  assert.equal(o.observation,null);
});
