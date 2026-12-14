import test from 'node:test';
import assert from 'node:assert/strict';
import { createMixturesApparatus } from '../app/labs/g5Mixtures3dRuntime.js';
import { surfaceAt, radiusAt, profile, discharge, heatingStep, latent } from '../app/physics/g5Separator.js';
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
  lab.setTilt(id,1.61); advance(lab,seconds);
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
  lab.release(); advance(lab,1);
  assert.ok(lab.state.onHeater);close(lab.state.temperature,20);
  lab.setPower(1); advance(lab,16);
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

test('hand deposits and contact inside the bin cannot certify transport',trial('magnet-sort',lab=>{
  for(let i=0;i<4;i++) place(lab,'Iron'+i,.90+.18*(i%2),.45,-.29+.18*(i>>1));
  assert.equal(lab.state.saved.ready,false);
  carry(lab,'Magnet',.99,.28,-.2); lab.release(); advance(lab,1);
  assert.ok(!lab.state.saved.entries.some(Boolean));
}));

test('a 25 g batch records measured solvent and evaporation; refill cannot certify a dry dump',trial('salt-sand',lab=>{
  const s=lab.state;
  s.mass.Bottle.water-=25; s.mass.Sample.water+=25;
  advance(lab,4); pour(lab,'Sample',-.27,-.2); place(lab,'Dish',.95,.34,-.2); lab.setPower(1); advance(lab,12);
  conserved(s); close(s.evaporated,25); assert.ok(s.saved.ready);
  for(const i of [0,2]) assert.match(s.saved.entries[i],/25(?:[.]0+)? g/);
  lab.refill(); place(lab,'Dish',.52,.19,.46);
  const d=p(lab,'Dish'); pour(lab,'Sample',d.x-.27,d.z);
  conserved(s); close(s.mass.Dish.sand,12); assert.ok(!s.saved.entries.some(Boolean));
  lab.reset(); lab.step(); close(s.temperature,20);
}));

test('missing gravel invalidates the active sieve and is counted outside',trial('sieve',lab=>{
  place(lab,'Coarse',0,.52,-.2); pour(lab,'Sample',-.23,-.18);
  lab.grains.at(-1).body.setTranslation({x:.60,y:.2,z:.45},true);
  advance(lab,1);
  assert.equal(lab.state.saved.entries[0],'');
  assert.ok(lab.state.inventory.outside[2]>=1);
  for(let i=0;i<3;i++) close(Object.values(lab.state.inventory).reduce((n,a)=>n+a[i],0),4);
}));

test('sub-mL oil contamination and overturned cup losses are accounted by component',trial('layers',lab=>{
  const s=lab.state;
  place(lab,'Cup0',0,.095,-.2); lab.setOpening(.2);
  while(s.oil>39.15) lab.step();
  lab.setOpening(0);
  assert.ok(s.cups[0].oil<1 && s.cups[0].oil>.84);
  assert.equal(s.saved.entries[0],'');
  place(lab,'Cup0',-.75,.10,.25); carry(lab,'Cup0',-.75,.54,.25);
  lab.setTilt('Cup0',1.65); advance(lab,2);
  for(const [k,n] of [['water',60],['oil',40]]) {
    close(s.cups[0][k],0); close(s[k]+s.spill[k],n);
  }
  close(s.spilledMl,s.spill.water+s.spill.oil);
  lab.refill(); assert.ok(!s.saved.entries.some(Boolean));
}));

test('disturbed liquid discharges both components until settled',trial('layers',lab=>{
  place(lab,'Cup0',0,.095,-.2); lab.disturb(1); lab.setOpening(.4); advance(lab,.5);
  assert.ok(lab.state.cups[0].oil>0);
  lab.setOpening(0); advance(lab,10);
  const oil=lab.state.oil;
  lab.setOpening(.4); advance(lab,.5); close(lab.state.oil,oil);
}));

test('removing cloth preserves each drainage interval and weighted comparator',trial('clean-water',lab=>{
  place(lab,'Cloth',0,.9,-.2); carry(lab,'Mud',-.28,1.12,-.2);
  lab.setTilt('Mud',1.61); advance(lab,1.2); lab.release(); lab.grab('Cloth');
  move(lab,0,1.2,-.2); advance(lab,6);
  const s=lab.state,[first,last]=s.portions;
  assert.deepEqual(first.layers,['Cloth']); assert.deepEqual(last.layers,[]);
  close(first.volume+last.volume,100); close(first.end,last.start); close(last.end,s.filterTime);
  close(s.turbidity,(12*first.volume+100*last.volume)/100);
  assert.ok(!s.saved.entries.some(Boolean)); assert.match(s.reading,/천.*없음/);
}));

test('magnet observations survive contamination, but hand replacement loses credit',trial('magnet-sort',lab=>{
  const start=p(lab,'Iron0');
  carry(lab,'Magnet',start.x+.11,.235,start.z);
  move(lab,start.x+.11,.48,start.z); move(lab,1.06,.48,-.2,2.4);
  lab.release(); advance(lab,2);
  const s=lab.state;
  assert.ok(s.saved.entries[0]);
  place(lab,'Magnet',-.9,.2,.48);
  place(lab,'Plastic0',1.09,.45,-.12);
  assert.equal(s.plastic,1); assert.equal(s.saved.entries[0],'');
  place(lab,'Plastic0',-.8,.25,.22);
  assert.ok(s.saved.entries[0]);
  lab.grab('Iron0'); assert.equal(s.saved.entries[0],'');
  place(lab,'Iron0',.99,.45,-.2);
  assert.ok(s.past[0]); assert.equal(s.saved.entries[0],'');
  lab.reset(); assert.ok(!s.past.some(Boolean));
}));

test('too little solvent leaves salt on paper even when the dish dries',trial('salt-sand',lab=>{
  const s=lab.state;
  s.mass.Bottle.water-=10; s.mass.Sample.water+=10;
  advance(lab,4); pour(lab,'Sample',-.27,-.2);
  close(s.mass.Paper.saltSolid,4.4); close(s.mass.Paper.sand,12);
  assert.ok(s.evaporated>0 && s.temperature===20);
  place(lab,'Dish',.95,.34,-.2); lab.setPower(1); advance(lab,10);
  close(s.evaporated,10); close(s.mass.Dish.saltSolid,3.6);
  conserved(s); assert.ok(!s.saved.ready);
  lab.reset(); lab.step(); close(s.temperature,20);
}));

test('a partially tilted full cup spills the upper layer first and keeps the rest',trial('layers',lab=>{
  place(lab,'Cup0',0,.095,-.2); lab.setOpening(1); advance(lab,10);
  place(lab,'Cup0',-.75,.10,.25); carry(lab,'Cup0',-.75,.54,.25);
  lab.setTilt('Cup0',.30); advance(lab,1);
  const {cups,spill}=lab.state;
  assert.ok(spill.oil>0 && cups[0].oil>0); close(spill.water,0);
  close(cups[0].oil+spill.oil,40); close(cups[0].water,60);
}));

test('catching unsieved grains in the receiver does not prove mesh passage',trial('sieve',lab=>{
  pour(lab,'Sample',-.29,-.2);
  const s=lab.state;
  assert.ok(s.inventory.bin[2]>0);
  assert.ok(!s.saved.entries.some(Boolean));
  for(let i=0;i<3;i++) assert.equal(Object.values(s.inventory).reduce((n,a)=>n+a[i],0),4);
}));

test('a cancelled magnet drag restores the sample without certifying an accidental deposit',trial('magnet-sort',lab=>{
  const before=Object.entries(lab.items).map(([id])=>[id,p(lab,id)]);
  const start=p(lab,'Iron0');
  carry(lab,'Magnet',start.x+.11,.235,start.z);
  move(lab,start.x+.11,.48,start.z); move(lab,1.06,.48,-.2,2.4);
  const held=p(lab,'Iron0');
  assert.ok(held.y>.25 && Math.hypot(held.x-.99,held.z+.2)<.25);
  lab.release(true); advance(lab,2);
  assert.equal(lab.state.iron,0);
  assert.equal(lab.state.plastic,0);
  for(const [id,origin] of before){
    const actual=p(lab,id);
    close(Math.hypot(actual.x-origin.x,actual.y-origin.y,actual.z-origin.z),0,.005);
  }
  assert.ok(!lab.state.past.some(Boolean));
  assert.ok(!lab.state.saved.entries.some(Boolean));
}));

test('a fresh magnet sample restores eight pieces without moving the magnet',trial('magnet-sort',lab=>{
  place(lab,'Iron0',.99,.45,-.2);
  place(lab,'Plastic0',.97,.45,-.10);
  place(lab,'Magnet',.48,.30,.35);
  assert.equal(lab.state.iron,1); assert.equal(lab.state.plastic,1);
  const magnet=p(lab,'Magnet');
  lab.refill();advance(lab,1);
  close(p(lab,'Magnet').x,magnet.x);
  for(const id of Object.keys(lab.items).filter(id=>id!=='Magnet')) {
    close(p(lab,id).x,lab.items[id].home.x); close(p(lab,id).z,lab.items[id].home.z);
  }
  assert.equal(lab.state.iron+lab.state.plastic,0);
  assert.ok(!lab.state.saved.entries.some(Boolean));
}));

test('paper inlet and outlet move together and survive a refill',trial('salt-sand',lab=>{
  place(lab,'Paper',.48,.36,.24);
  pour(lab,'Bottle',-1.10,-.2);
  pour(lab,'Sample',.21,.24);
  const s=lab.state;
  close(s.mass.Paper.sand,12);close(s.mass.bench.saltDissolved,8);
  close(s.mass.Dish.water,0);assert.ok(!s.saved.entries[1]);conserved(s);
  lab.refill();close(p(lab,'Paper').x,.48);close(s.mass.Paper.sand,0);
  lab.reset();close(p(lab,'Paper').x,0);close(p(lab,'Paper').z,-.2);
}));

test('missing receiving beaker loses water and dissolved solute after the bed',trial('clean-water',lab=>{
  // Keep the receiver below the suspended column when drawing it sideways.
  lab.grab('Beaker'); move(lab,-.80,.10,.12); lab.release();advance(lab,.5);
  place(lab,'Cloth',0,.90,-.2);pour(lab,'Mud',-.28,-.2);advance(lab,6);
  const s=lab.state;
  close(s.spilledMl,100);close(s.spilledSolute,2);close(s.filtrate,0);close(s.dissolved,0);
  assert.ok(!s.saved.entries.some(Boolean));
  lab.refill();advance(lab,.5);close(s.mud,100);close(s.spilledMl,0);
  assert.deepEqual(s.layers,['Cloth']);close(p(lab,'Beaker').x,-.80);
  lab.reset();advance(lab,.5);close(p(lab,'Beaker').x,0);assert.deepEqual(s.layers,[]);
}));

for(const [q,id] of [['sieve','Coarse'],['clean-water','Cloth']]) {
  test(q+' refill preserves measured comparisons while full reset clears them',trial(q,lab=>{
    place(lab,id,0,q==='sieve'?.52:.90,-.2);
    if(q==='sieve') pour(lab,'Sample',-.23,-.18);
    else {pour(lab,'Mud',-.28,-.2);advance(lab,6);}
    const records=[...lab.state.saved.entries];
    assert.ok(records.some(Boolean));
    lab.refill(); advance(lab,.5);
    assert.deepEqual(lab.state.saved.entries,records); close(p(lab,id).x,0);
    lab.reset();advance(lab,.5);
    assert.ok(!lab.state.saved.entries.some(Boolean));
    close(p(lab,id).x,lab.items[id].home.x);
  }));
}

test('closing the stopcock in tenths stops even trace contamination',trial('layers',lab=>{
  for(let i=0;i<3;i++) lab.setOpening(lab.state.opening+.1);
  for(let i=0;i<3;i++) lab.setOpening(lab.state.opening-.1);
  assert.equal(lab.state.opening,0);
  advance(lab,2);
  assert.equal(lab.state.spilledMl,0);
  assert.equal(lab.state.water,60);
}));

test('a tilted filtrate beaker spills solvent and solute together',trial('clean-water',lab=>{
  place(lab,'Cloth',0,.90,-.2);pour(lab,'Mud',-.28,-.2);advance(lab,6);
  const s=lab.state,record=s.saved.entries[2];
  assert.ok(record);
  lab.grab('Beaker');move(lab,-.80,.10,.12);move(lab,-.80,.60,.12);
  lab.setTilt('Beaker',1.65);advance(lab,2);
  close(s.spilledMl,100);close(s.spilledSolute,2);close(s.filtrate,0);close(s.dissolved,0);
  assert.match(s.reading,/상대 탁도 – · 녹은 물질 0 g/);
  assert.equal(s.saved.entries[2],record);
}));

test('calibrated separator volume, glass and hydrostatic discharge agree',()=>{
  function volume(height){
    let v=0;
    for(let i=0;i<profile.length-1&&profile[i][0]<height;i++){
      const [y,r]=profile[i], h=Math.min(height,profile[i+1][0]), b=radiusAt(h);
      v+=Math.PI/3*(h-y)*(r*r+b*b+r*b);
    }
    return v;
  }
  for(let ml=0;ml<=120;ml+=.125){
    const {height,radius}=surfaceAt(ml);
    close(radiusAt(height),radius,1e-11);
    close(120*volume(height)/volume(profile.at(-1)[0]),ml,1e-9);
  }
  const funnel={opening:1,mixing:0,water:60,oil:40};
  close(discharge(funnel,.001),.024,1e-9);
  close(discharge({...funnel,opening:.3},.001),.0072,1e-9);
  assert.ok(discharge({...funnel,water:5,oil:0},.001)<.024);
});

test('sealed funnel stops at Boyle equilibrium, lifting the stopper resumes separation',trial('layers',lab=>{
  const s=lab.state;
  lab.movePlug(0);lab.setOpening(1);
  advance(lab,.6);
  assert.ok(s.airLock&&s.water>59&&s.water<60&&s.oil===40);
  const before=s.water;
  advance(lab,3);
  close(s.water,before,1e-8);
  lab.movePlug(1);advance(lab,.5);
  assert.ok(s.water<before-5&&!s.airLock);
  close(s.water+s.spill.water,60,1e-7);
  close(s.oil+s.spill.oil,40,1e-7);
  lab.reset();advance(lab,1);
  assert.equal(s.plug,1);assert.equal(s.opening,0);close(s.water,60);
}));

test('accelerated heating accounts for sensible, lost and latent heat through drying',()=>{
  const s={mass:{Dish:{water:50}},onHeater:true,temperature:20,power:.4,
    heatIn:0,heatOut:0,ambientHeat:0,evaporated:0};
  for(let i=0;i<1800;i++){
    if(i===100)s.onHeater=false;
    if(i===200){s.onHeater=true;s.power=1;}
    heatingStep(s,STEP);
    if(i===60)assert.ok(s.temperature>30&&s.temperature<100&&s.evaporated>0);
    const stored=4.184*(30+s.mass.Dish.water)*(s.temperature-20);
    close(s.heatIn+s.ambientHeat,s.heatOut+s.evaporated*latent+stored,1e-6);
  }
  close(s.evaporated,50);close(s.temperature,100);
});
test('shallow decant retains water below the lip and does not drain endlessly',trial('clean-water',lab=>{
  carry(lab,'Mud',-.27,1.12,-.2);
  lab.setTilt('Mud',.67);advance(lab,2);
  const remaining=lab.state.mud;
  assert.ok(remaining>10&&remaining<98);
  advance(lab,2);close(lab.state.mud,remaining,.1);
  lab.setTilt('Mud',1.61);advance(lab,2);
  close(lab.state.mud,0);close(lab.state.filtrate+lab.state.spilledMl,100);
}));
test('reopening restores measured components, ignores invented marks and rejects impossible volumes',async t=>{
  let snapshot;
  const lab=await createMixturesApparatus('layers',{onChange:s=>{snapshot=s;}});
  t.after(()=>lab.dispose());
  place(lab,'Cup0',0,.115,-.2);lab.setOpening(.5);
  while(lab.state.cups[0].water<50)lab.step();
  lab.setOpening(0);advance(lab,.7);
  const success=structuredClone(snapshot);
  success.entries[1]='unmeasured';
  lab.reset(success);advance(lab,.5);
  assert.ok(lab.state.saved.entries[0]);assert.ok(!lab.state.saved.entries[1]);
  close(lab.state.cups[0].water,success.bench.cups[0].water);
  success.bench.water=200;
  lab.reset(success);advance(lab,.5);
  close(lab.state.water,60);assert.ok(!lab.state.saved.entries.some(Boolean));
});

test('iron lifted by a passing pole recovers only its own earlier magnetic delivery',trial('magnet-sort',lab=>{
  const piece=lab.items.Iron0;
  const start=p(lab,'Iron0');
  carry(lab,'Magnet',start.x+.11,.235,start.z);
  move(lab,start.x+.11,.48,start.z);move(lab,1.06,.48,-.2,2.4);
  lab.release();advance(lab,2);
  assert.ok(lab.state.saved.entries[0]);
  place(lab,'Magnet',-.9,.2,.48);
  // Reproduce the observed excursion of 0.275 over the same bin.
  piece.body.setTranslation({x:.944,y:.275,z:-.207},true);lab.step();
  assert.equal(lab.state.saved.entries[0],'');
  advance(lab,.9);
  assert.ok(lab.state.saved.entries[0]);
  place(lab,'Iron0',.99,.42,-.2);
  assert.equal(lab.state.saved.entries[0],'');
}));
test('near-50 g restoration accepts numerical noise but no excess and no fabricated dish entry',async t=>{
  let saved;
  const lab=await createMixturesApparatus('salt-sand',{directGrip:true,onChange:value=>{saved=value;}});
  t.after(()=>lab.dispose());
  advance(lab,.5);
  pour(lab,'Bottle',-1.1,-.2,4);pour(lab,'Sample',-.27,-.2,4);
  place(lab,'Dish',.95,.24,-.2);lab.setPower(1);advance(lab,13);
  const done=structuredClone(saved);
  assert.ok(done.ready);
  done.bench.solution=50.00000000000004;
  lab.reset(done);advance(lab,.6);
  assert.ok(lab.state.saved.ready);
  close(lab.state.mass.Dish.saltSolid,8,1e-8);
  close(lab.state.evaporated,50,1e-8);
  done.bench.solution=50.01;
  lab.reset(done);advance(lab,.6);
  assert.ok(!lab.state.saved.entries.some(Boolean));
});
test('purposefully tipping the filtered dish spills solvent and salt in proportion',trial('salt-sand',lab=>{
  pour(lab,'Bottle',-1.1,-.2,4);pour(lab,'Sample',-.27,-.2,4);
  carry(lab,'Dish',.73,.24,.38);
  lab.setTilt('Dish',.32);advance(lab,1.5);
  const {mass}=lab.state;
  assert.ok(mass.bench.water>1&&mass.Dish.water>1);
  close(mass.bench.saltDissolved/mass.bench.water,8/50,.001);
  assert.ok(!lab.state.saved.ready);
  conserved(lab.state);
}));

test('a fast falling .048 grain cannot cross the .038 fine aperture between frames',async t=>{
  const lab=await createMixturesApparatus('sieve',{directGrip:true});
  t.after(()=>lab.dispose());
  for(const [x,z] of [[-.25,-.19],[-.245,-.19],[-.24,-.18],[-.23,-.17]]){
    lab.reset();advance(lab,.5);
    place(lab,'Fine',0,.52,-.2);
    carry(lab,'Sample',x,1.12,z);
    lab.setTilt('Sample',1.65);advance(lab,2.56);
    lab.setTilt('Sample',0);advance(lab,.5);
    assert.equal(lab.grains.length,12);
    for(const g of lab.grains.slice(4)){
      assert.equal(g.retainedOn,'Fine',JSON.stringify({x,z,radius:g.radius}));
      assert.ok(!g.caught);
    }
    close(lab.physics.world.timestep,STEP,1e-8);
  }
});
