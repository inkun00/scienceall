import test from 'node:test';
import assert from 'node:assert/strict';
import { createMixturesApparatus } from '../app/labs/g5Mixtures3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';

function trial(quest,fn) {
  return async t=>{
    const lab=await createMixturesApparatus(quest);
    t.after(()=>lab.dispose());
    advance(lab,.5);
    await fn(lab);
  };
}

function advance(lab,seconds) {
  for(let i=0;i<Math.ceil(seconds/STEP);i++) lab.step(STEP);
}
const p=(lab,id)=>lab.items[id].body.translation();
function move(lab,x,y,z,seconds=1) {
  lab.move({x,y,z}); advance(lab,seconds);
}
// Lift clear of the other equipment before translating horizontally.
function carry(lab,id,x,y,z) {
  assert.ok(lab.grab(id));
  const start=p(lab,id);
  if(id.startsWith('Cup') || id==='Dish') {
    // Carry receivers beneath the fixed outlet.
    move(lab,start.x,y,start.z);
    move(lab,x,y,z);
    return;
  }
  move(lab,start.x,Math.max(y,1.06),start.z);
  move(lab,x,Math.max(y,1.06),z);
  move(lab,x,y,z);
}
function place(lab,id,x,y,z) {
  carry(lab,id,x,y,z); lab.release(); advance(lab,1);
}
function pour(lab,id,x,z,seconds=3) {
  carry(lab,id,x,1.12,z);
  lab.setTilt(id,1.25); advance(lab,seconds);
  lab.setTilt(id,0); advance(lab,.8);
  const home=lab.items[id].home;
  move(lab,home.x,1.12,home.z);
  move(lab,home.x,home.y+.015,home.z);
  lab.release(); advance(lab,.5);
}
const close=(actual,expected,tol=.02)=>assert.ok(Math.abs(actual-expected)<=tol,actual+' ≠ '+expected);

test('both solid grids can rest stacked on the stand and move freely in two axes',trial('sieve',lab=>{
  place(lab,'Fine',0,.52,-.2);
  place(lab,'Coarse',0,.64,-.2);
  assert.ok(p(lab,'Fine').y>.44 && p(lab,'Fine').y<.51);
  assert.ok(p(lab,'Coarse').y>p(lab,'Fine').y+.055);
  lab.grab('Coarse'); move(lab,.18,.76,.06);
  close(p(lab,'Coarse').x,.18); close(p(lab,'Coarse').z,.06);
  place(lab,'Coarse',.83,.16,.23);
  close(p(lab,'Coarse').x,.83,.06);
}));

test('a tilted sample releases CCD grains through the coarse mesh and retains gravel',trial('sieve',lab=>{
  place(lab,'Coarse',0,.52,-.2);
  pour(lab,'Sample',-.23,-.18);
  assert.equal(lab.grains.length,12);
  assert.deepEqual(lab.grains.map(g=>g.radius),[.012,.024,.06].flatMap(r=>Array(4).fill(r)));
  assert.ok(lab.grains.every(g=>g.body.isDynamic() && g.body.isCcdEnabled()));
  assert.ok(lab.grains.some(g=>g.radius<.06 && g.caught));
  assert.ok(lab.grains.every(g=>g.radius<.06 || !g.caught));
  assert.ok(lab.state.saved.entries[0]);
  lab.refill(); assert.equal(lab.grains.length,0);
  pour(lab,'Sample',.65,.38);
  assert.ok(lab.state.spilledGrains>0);
}));

test('iron follows the nearest pole in contact, drops into the bin and remains movable',trial('magnet-sort',lab=>{
  const start=p(lab,'Iron0'), plastic={...p(lab,'Plastic0')};
  carry(lab,'Magnet',start.x+.11,.235,start.z);
  const iron=lab.items.Iron0;
  assert.ok(p(lab,'Iron0').y>start.y+.035);
  assert.ok(lab.physics.hasContact(lab.items.Magnet.collider,iron.collider));
  move(lab,start.x+.11,.48,start.z);
  move(lab,1.06,.48,-.2,2.4);
  lab.release(); advance(lab,2);
  assert.ok(lab.state.saved.entries[0]);
  assert.ok(iron.body.isDynamic());
  assert.ok(Math.hypot(p(lab,'Iron0').x-.99,p(lab,'Iron0').z+.2)<.25);
  close(p(lab,'Plastic0').x,plastic.x); close(p(lab,'Plastic0').z,plastic.z);
}));

test('continuous stopcock spills and admits oil into the same water cup',trial('layers',lab=>{
  lab.setOpening(.5); lab.step();
  close(lab.state.spilledMl,24*.5*STEP,.0001);
  assert.equal(lab.state.warning,'컵이 없어 쟁반에 흘렸어요');
  lab.refill();
  place(lab,'Cup0',0,.095,-.2);
  lab.toggleValve(); advance(lab,10);
  close(lab.state.cups[0].water,60); close(lab.state.oilInWaterCup,40);
  assert.equal(lab.state.opening,1);
  assert.equal(lab.state.warning,'기름이 섞였어요! 경계면에서 꼭지를 닫으세요');
  assert.ok(!lab.state.saved.ready);
}));

test('closing at the interface and exchanging the cups yields two measured pure fractions',trial('layers',lab=>{
  place(lab,'Cup0',0,.095,-.2);
  lab.toggleValve();
  for(let i=0;i<600 && lab.state.water>0;i++) lab.step();
  lab.toggleValve();
  const remaining=lab.state.oil;
  place(lab,'Cup0',-.62,.095,.22);
  place(lab,'Cup1',0,.095,-.2);
  close(lab.state.oil,remaining);
  lab.setOpening(.82); advance(lab,9);
  assert.ok(lab.state.cups[0].water>=48 && lab.state.cups[0].oil<3);
  assert.ok(lab.state.cups[1].oil>=28 && lab.state.cups[1].water<3);
  assert.ok(lab.state.saved.ready);
}));

function conserved(state) {
  const masses=Object.values(state.mass);
  const sum=field=>masses.reduce((n,m)=>n+m[field],0);
  close(sum('saltSolid')+sum('saltDissolved'),8,.0001);
  close(sum('sand'),12,.0001); close(sum('water')+state.evaporated,50,.0001);
}
test('dry paper retains salt and sand, and moving the dish diverts brine onto the tray',trial('salt-sand',lab=>{
  pour(lab,'Sample',-.27,-.2);
  const m=lab.state.mass;
  close(m.Paper.saltSolid,8); close(m.Paper.sand,12); close(m.Dish.saltDissolved,0);
  assert.equal(lab.state.warning,'소금이 녹지 않아 거름종이에 같이 남았어요');
  conserved(lab.state);
  lab.reset();
  place(lab,'Dish',.85,.24,.24);
  pour(lab,'Bottle',-1.10,-.2);
  pour(lab,'Sample',-.27,-.2,4);
  close(lab.state.mass.bench.water,50);
  close(lab.state.mass.bench.saltDissolved,8);
  conserved(lab.state);
}));

test('dissolution, filtration and supported heating recover the original salt mass',trial('salt-sand',lab=>{
  pour(lab,'Bottle',-1.1,-.2,4);
  close(lab.state.mass.Sample.saltDissolved,8);
  pour(lab,'Sample',-.27,-.2,4);
  close(lab.state.mass.Dish.water,50); close(lab.state.mass.Paper.sand,12);
  assert.ok(lab.state.saved.entries[1]);
  carry(lab,'Dish',.95,.34,-.2); advance(lab,.4);
  assert.equal(lab.state.onHeater,false); close(lab.state.temperature,20);
  lab.release(); advance(lab,16);
  assert.ok(lab.state.onHeater && lab.state.temperature>99);
  close(lab.state.mass.Dish.saltSolid,8); close(lab.state.evaporated,50);
  assert.ok(lab.state.saved.ready); conserved(lab.state);
}));

test('actual cartridge stacks slow Darcy drainage and pass dissolved solute in either order',trial('clean-water',lab=>{
  const cases=[
    [[],100],[['Gravel'],65],[['Sand'],33],[['Cloth'],12],
    [['Cloth','Sand','Gravel'],6],[['Gravel','Sand','Cloth'],6],[['Sand','Gravel'],22],
  ];
  const times=[];
  for(const [stack,expected] of cases) {
    lab.reset();
    for(const id of stack) place(lab,id,0,.90,-.2);
    assert.deepEqual(lab.state.layers,stack);
    pour(lab,'Mud',-.28,-.2,1.4);
    advance(lab,10);
    close(lab.state.filtrate,100); close(lab.state.dissolved,2);
    assert.equal(Math.round(lab.state.turbidity),expected);
    if(stack.length===1) assert.ok(lab.state.saved.entries[['Gravel','Sand','Cloth'].indexOf(stack[0])]);
    if(stack.length>1) assert.ok(lab.state.reading.includes('탁도 '+expected));
    times.push(lab.state.filterTime);
  }
  assert.ok(times[1]<times[2] && times[2]<times[3] && times[3]<times[4]);
  close(times[4],times[5],.04);
  lab.refill();
  pour(lab,'Mud',.63,.4);
  close(lab.state.spilledMl,100); close(lab.state.spilledSolute,2);
  close(lab.state.filtrate,0);
}));

test('fine apertures pass small sand while retaining large sand and gravel',trial('sieve',lab=>{
  place(lab,'Fine',0,.52,-.2);
  pour(lab,'Sample',-.24,-.18);
  // Gently agitate both horizontal axes, keeping the grid over the receiver.
  lab.grab('Fine');
  for(let i=0;i<6;i++) move(lab,.028*Math.cos(i),.49,-.2+.035*Math.sin(i),.25);
  move(lab,0,.48,-.2); lab.release(); advance(lab,2);
  assert.ok(lab.grains.some(g=>g.radius===.012 && g.caught));
  assert.ok(lab.grains.every(g=>g.radius===.012 || !g.caught));
  assert.ok(lab.state.saved.entries[1]);
}));
