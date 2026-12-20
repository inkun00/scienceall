import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlantBench } from '../app/physics/plantBench.js';
import * as s from '../app/physics/g6Term1BUnit3d.js';

test('guide clearance follows the object and opening, not a universal snap circle',()=>{
  for(const id of ['Slide0','Plant1','Stem','Lens','Cover0','Specimen2']){
    assert.equal(s.fits(id,.27,0),false,id);
    assert.equal(s.fits(id,.025,-.015),true,id);
  }
  assert.equal(s.fits('Slide0',.1,0),false);
  assert.equal(s.fits('Plant0',.1,0),true);
});
test('contact time advances independently, pauses and saturates',()=>{
  const a=s.contactTime(0,true,2.5), b=s.contactTime(0,false,2.5);
  assert.equal(s.waterLevel(false,a),82);
  assert.equal(s.waterLevel(true,b),100);
  assert.equal(s.contactTime(a,false,3),a);
  assert.equal(s.contactTime(a,true,3),5);
});

function advance(lab,steps){for(let k=0;k<steps;k++)lab.step(.01);}
function place(lab,id,x,z,y,cancel=false){
  lab.hold(id);lab.move(x,z,y);lab.drop(cancel);advance(lab,56);
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' / '+b);
test('release is a free fall, a rim collision is recoverable and cancellation keeps the original pose',()=>{
  const b=createPlantBench('roots');
  const initial={...b.state.tools.Plant0};
  place(b,'Plant0',-.37,-.22);
  assert.deepEqual(b.state.tools.Plant0,initial);
  place(b,'Plant0',0,.411,1,true);
  assert.deepEqual(b.state.tools.Plant0,initial);
  b.hold('Plant0');b.move(-.11,.28,1,Math.PI/3);b.drop();
  b.step(.1);close(b.state.tools.Plant0.y,1-.5*9.81*.1*.1);
  advance(b,54);close(b.state.tools.Plant0.x,-.11);
  close(b.state.tools.Plant0.yaw,Math.PI/3);
  assert.equal(b.active(),false);
  assert.deepEqual(b.state.slots,[-1,-1]);
});
test('either slide can come first, the field, objective, focus and the lamp all matter',()=>{
  let save;
  const b=createPlantBench('cells',{onChange:v=>save=v});
  place(b,'Slide1',0,-.18);
  b.turn({objective:40,focus:.72,light:0});
  assert.deepEqual(b.state.saved.entries,['','']);
  b.turn({light:.81,x:3000});assert.equal(b.state.field.visible,false);
  b.turn({x:0,focus:.78});assert.equal(b.state.field.sharp,false);
  b.dial('Fine');b.rotate(-.75);
  assert.ok(b.state.field.sharp);b.releaseDial(true);
  assert.equal(b.state.saved.entries[1],'');
  b.turn({focus:.72});assert.match(save.entries[1],/400×/);
  place(b,'Slide0',0,-.18);
  assert.deepEqual(b.state.slots,[-1,0]);
  place(b,'Slide1',.85,.4);place(b,'Slide0',0,-.18);
  assert.ok(!save.ready);
  b.turn({focus:.35,objective:10});assert.ok(save.ready);
  const c=createPlantBench('cells',{initialValue:save});
  assert.equal(c.state.field.magnification,100);assert.equal(c.state.field.id,'Slide0');
  assert.equal(c.state.field.sharp,true);
  c.dial('Turret');c.rotate(1);c.releaseDial(false);assert.equal(c.state.field.magnification,400);
  c.newTrial();assert.ok(c.state.saved.ready);assert.equal(c.state.field.id,null);
  c.reset();assert.deepEqual(c.state.saved.entries,['','']);
});
test('crossed root controls accumulate only while seated, and a pause survives a reload',()=>{
  let last;
  const b=createPlantBench('roots',{onChange:v=>last=v});
  b.setRate(0);
  place(b,'Plant1',-.625,-.249);place(b,'Plant0',.624,-.215);
  assert.deepEqual(b.state.slots,[1,0]);close(b.state.channels[0].loss,0);
  b.setRate(.5);advance(b,500);b.setRate(0);
  const c=createPlantBench('roots',{initialValue:last});
  advance(c,100);close(c.state.channels[0].loss,.5);close(c.state.channels[1].loss,18);
  place(c,'Plant0',-.056,.25);c.setRate(2);advance(c,200);
  assert.deepEqual(c.state.saved.entries,['','99 mL']);
  close(c.state.channels[1].loss,18);
  place(c,'Plant0',.62,-.22);advance(c,200);
  assert.deepEqual(c.state.saved.entries,['64 mL','99 mL']);
  assert.equal(c.state.progressing,false);
});
test('each cover conserves vapor, droplets and film and carries them with it',()=>{
  for(let step=0;step<=1000;step++){
    const mg=step/10,drop=s.condensation(mg);
    close(drop.vapor+drop.liquid,7.5+mg);
    assert.ok(drop.vapor<=11.3 && drop.count*3<=drop.liquid && drop.liquid-drop.count*3<3);
  }
  const b=createPlantBench('leaves');
  b.setRate(0);place(b,'Cover1',-.62,-.38);place(b,'Cover0',.62,-.38);
  b.setRate(1);advance(b,250);b.setRate(0);
  assert.equal(s.condensation(b.state.channels[1].loss).count,15);
  place(b,'Cover1',.08,.56);advance(b,250);
  close(b.state.channels[1].loss,50);close(b.state.channels[0].loss,.5);
  place(b,'Cover1',-.62,-.38);b.setRate(1);advance(b,250);
  assert.deepEqual(b.state.saved.entries,['32방울','0방울']);
  close(s.condensation(b.state.channels[1].loss).liquid,96.2);
  assert.equal(b.state.saved.ready,false);
  b.noteStarch(false);
  b.newTrial();assert.ok(b.state.saved.ready);
  assert.equal(b.state.saved.starch,'황갈색 / 청람색');
  b.reset();assert.equal(b.state.saved.starch,'');
  assert.ok(!b.state.channels.some(c=>c.t));
});
test('a mixed cup or cover cannot be used as evidence even across a reload',()=>{
  for(const leaves of [true,false]){
    const q=leaves?'leaves':'roots';
    let save;
    const b=createPlantBench(q,{onChange:v=>save=v});
    const id=leaves?'Cover0':'Plant0',z=leaves?-.38:-.22;
    b.setRate(0);place(b,id,-.62,z);b.setRate(1);
    advance(b,250);b.setRate(0);
    place(b,id,0,.57);
    if(leaves)place(b,id,.62,z);else place(b,'Plant1',-.62,z);
    b.setRate(1);advance(b,250);
    const c=createPlantBench(q,{initialValue:save});
    assert.equal(c.state.channels[0].mixed,true);assert.deepEqual(c.state.saved.entries,['','']);
    close(c.state.channels[0].loss,leaves?50.5:18.5);
    c.newTrial();assert.equal(c.state.channels[0].mixed,false);
  }
});
test('the loupe is free to inspect a dry slice, and dye does not travel out of water',()=>{
  const b=createPlantBench('stems');
  place(b,'Lens',-.837,.398,1.2);assert.equal(b.state.viewed,-1);
  place(b,'Lens',-.837,.398,.836);assert.equal(b.state.viewed,0);
  assert.equal(b.state.elapsed,0);
  b.setRate(0);place(b,'Stem',0,-.22);b.setRate(1);
  advance(b,125);close(b.state.height,.3);
  place(b,'Stem',.39,.33);advance(b,210);close(b.state.height,.3);
  place(b,'Stem',0,-.22);advance(b,400);
  assert.ok(b.state.saved.entries[0]&&!b.state.saved.ready);
  place(b,'Lens',0,-.22,.822);assert.equal(b.state.saved.ready,true);
});
test('a tomato section can rotate and can be returned without losing the saved comparison',()=>{
  const b=createPlantBench('flower-fruit');
  for(const i of [2,1,0]){
    const id='Specimen'+i;
    place(b,id,0,-.27);assert.equal(b.state.viewed,i);
    b.hold(id);b.move(0,-.27,.34,-1.32);b.drop();
    close(b.state.tools[id].yaw,-1.32);
    place(b,id,(i-1)*.853,.477);
    assert.equal(b.state.viewed,-1);
  }
  assert.deepEqual(b.state.saved.entries,s.sections);
});

test('a reading describes structures visible at that power and preserves the most detailed field',()=>{
  const b=createPlantBench('cells');
  place(b,'Slide1',0,-.18);b.turn({focus:.72});
  assert.match(b.state.saved.entries[1],/^40× .*기공/);
  assert.ok(!b.state.saved.entries[1].includes('잎의 작은 구멍'));
  b.turn({objective:10});assert.ok(!b.state.saved.entries[1].includes('잎의 작은 구멍'));
  b.turn({objective:40});assert.match(b.state.saved.entries[1],/^400× .*잎의 작은 구멍/);
  b.turn({objective:4});assert.match(b.state.saved.entries[1],/^400× /);
  assert.equal(s.plantEntry('cells',1,'40× · 기공과 공변세포의 엽록체'),false);
});
test('glass excludes the rotating ruler, stalk and protective wrap without blocking valid approaches',()=>{
  const b=createPlantBench('stems');
  for(const x of [-.11075,.12506,.35]){
    place(b,'Stem',x,-.22);advance(b,510);
    assert.equal(b.state.elapsed,0);close(b.state.tools.Stem.x,-.837);
  }
  assert.equal(s.cupContact('Stem',-.095,0,0),'wall');
  assert.equal(s.cupContact('Stem',-.095,0,Math.PI),'inside');
  b.hold('Stem');b.move(-.095,-.22,.51,Math.PI);b.drop();advance(b,510);
  assert.equal(b.state.slots[0],0);
  b.hold('Stem');b.move(-.095,-.22,.51,0);b.drop();advance(b,56);
  close(b.state.tools.Stem.yaw,Math.PI);
  const r=createPlantBench('roots');
  place(r,'Plant1',.740,-.22);advance(r,520);
  assert.equal(r.state.channels[1].loss,0);
  place(r,'Plant1',.73,-.22);advance(r,520);assert.equal(r.state.saved.entries[1],'99 mL');
});
test('each accepted approach fits the 0.209 bore for the full ruler rectangle',()=>{
  let yes=0,no=0;
  for(let angle=0;angle<360;angle+=5)for(let ix=-14;ix<=14;ix++)for(let iz=-14;iz<=14;iz++){
    const x=ix*.01,z=iz*.01,a=angle*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
    const inserted=s.fits('Stem',x,z,a);
    let far=Math.hypot(x,z)+.09;
    for(const u of [-.1495,-.0865])for(const w of [-.024,-.016]){
      far=Math.max(far,Math.hypot(x+u*c+w*sn,z-u*sn+w*c));
    }
    assert.equal(inserted,far<=.208);
    if(inserted)yes++;else no++;
  }
  assert.equal(yes+no,60552);assert.ok(yes>1000&&no>1000);
});
