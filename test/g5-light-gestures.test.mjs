import test from 'node:test';
import assert from 'node:assert/strict';
import {createLightApparatus} from '../app/labs/g5Light3dRuntime.js';

const run=(lab,fps=60)=>{ for(let i=0;i<2*fps;i++) lab.step(1/fps); };

test('a quick screen drag at 15, 60 and 120 fps scores its destination, not a crossed focus',async t=>{
  const lab=await createLightApparatus('lens');
  t.after(()=>lab.dispose());
  for (const fps of [15,60,120]) {
    lab.reset();
    for (const [x,expected] of [[1.18,false],[.861,true]]) {
      lab.grab('Screen');
      lab.move({x,y:.425,z:0});
      lab.release(); // no animation frame between move and release
      run(lab,fps);
      assert.ok(Math.abs(lab.state.saved.poses.Screen.x-x)<.002);
      assert.equal(lab.state.saved.ready,expected);
    }
  }
});

test('cancel restores the last released turn without writing preview trials, even across rapid grabs',async t=>{
  const writes=[];
  const lab=await createLightApparatus('refraction',{onChange:s=>writes.push(s)});
  t.after(()=>lab.dispose());
  lab.grab('Laser');
  lab.aim('Laser',65*Math.PI/180);
  lab.release();
  lab.grab('Laser'); // previous release must finish first
  const first=writes.at(-1), count=writes.length;
  assert.match(first.entries[0],/25.0°/);
  lab.aim('Laser',45*Math.PI/180);
  run(lab);
  assert.equal(lab.state.optics.observation.index,1);
  lab.release(false);
  run(lab);
  assert.equal(writes.length,count);
  assert.deepEqual(lab.state.saved,first);
  assert.ok(Math.abs(lab.trace().incidence-25)<.001);
  lab.grab('Laser');
  lab.aim('Laser',45*Math.PI/180);
  lab.release();
  lab.reset();
  run(lab);
  assert.deepEqual(lab.state.saved.entries,['','']);
});
