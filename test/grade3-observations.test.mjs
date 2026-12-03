import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, seedling } from '../app/physics/biology-motion.js';
import { areaCount, incline, couponDepth, noiseMeter } from '../app/physics/materials-earth-sound.js';
import { butterflyChambers, warmButterflyPair, warmLarva, growPair, heatDish, meterIntensity, scanGrid, slideBox } from '../app/physics/grade3-observations.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);

test('lamp exposure and transition dates integrate across frame sizes and temperature changes',()=>{
  const one={t:0,dd:0,temp:15,dates:[0]}, many=structuredClone(one);
  for(const target of [24,16,22]) {
    warmLarva(one,10*DAY,target);one.t+=10*DAY;
    for(let n=0;n<1000;n++){warmLarva(many,.01*DAY,target);many.t+=.01*DAY;}
  }
  near(one.dd,many.dd);
  assert.equal(one.dates.length,4);
  one.dates.forEach((d,i)=>near(d,many.dates[i]));
});

test('moving the lamp changes future growth without rewriting previous days',()=>{
  const s={t:0,heights:[3,3]};
  growPair(s,DAY,[450,0]);s.t=DAY;
  near(s.heights[0],seedling(DAY,450));
  assert.ok(s.heights[0]>s.heights[1]);
  growPair(s,DAY,[0,450]);near(...s.heights);
});

test('a changing tilt preserves momentum until friction or the end stop arrests the box',()=>{
  const wood={sample:0,x:0,v:0}, rubber={...wood,sample:2};
  for(const s of [wood,rubber])slideBox(s,.25,Math.PI/6);
  near(wood.x,incline(0,30,.25).distance);
  near(rubber.x,0);
  const before=wood.x;
  slideBox(wood,1,0);
  assert.ok(wood.x>before);
  near(wood.v,0);
  slideBox(wood,10,Math.PI/6);
  near(wood.x,.8);near(wood.v,0);
});

test('the released coupon starts at the chosen depth, then responds to buoyancy',()=>{
  near(couponDepth(0,0,.12),.12);
  near(couponDepth(3,0,.11),.11);
  assert.ok(couponDepth(3,.05,.11)>.11);
  assert.ok(couponDepth(0,.05,.12)<.12);
});

test('meter integrates intensity continuously when a screen crosses the sound path',()=>{
  const f=(I,t,closed)=>meterIntensity(I,t,false,closed,3);
  const previous=f(1000,.125,false);
  near(10*Math.log10(previous),noiseMeter(1,false,false,.125,3).reading);
  near(f(previous,0,true),previous);
  near(f(previous,.125,true),f(f(previous,.05,true),.075,true));
  assert.ok(f(previous,.125,true)<previous);
});

test('a sparse pointer sweep surveys all intervening cells exactly once',()=>{
  const cells={};
  for(let i=0;i<10;i++) {
    const y=23+17*i;
    scanGrid(cells,{x:112,y},{x:288,y});
    scanGrid(cells,{x:288,y},{x:112,y});
  }
  assert.deepEqual(areaCount(Object.keys(cells).map(Number)),{land:29,sea:71,surveyed:100});
});

test('moving the heater preserves phase, cools the water and accounts for reheating',()=>{
  const dish={energy:0,temp:20}, single={...dish};
  heatDish(dish,100,35);
  assert.ok(dish.temp>20&&dish.temp<100);
  near(dish.energy,0);
  heatDish(dish,2500,35);
  heatDish(single,2600,35);
  near(dish.temp,100);
  near(dish.energy,single.energy);
  heatDish(dish,3600,0);
  assert.ok(dish.temp<50);
  heatDish(dish,100,35);
  near(dish.energy,single.energy);
  heatDish(dish,20000,35);
  near(dish.energy,226000);
});

test('same-time butterfly chambers agree at equal lamp distance and reverse when the lamp changes sides', () => {
  const initial = butterflyChambers();
  const centered = warmButterflyPair(initial, 0, 60*DAY, {x:200,y:45});
  assert.deepEqual(centered[0],centered[1]);
  assert.deepEqual(initial.map(c=>c.dates),[[0],[0]]);
  const early = warmButterflyPair(initial, 0, 10*DAY, {x:110,y:48});
  const left = warmButterflyPair(early, 10*DAY, 50*DAY, {x:110,y:48});
  const right = warmButterflyPair(initial, 0, 60*DAY, {x:290,y:48});
  assert.ok(left[0].temp > left[1].temp);
  for (let i=1;i<4;i++) {
    assert.ok(left[0].dates[i] < left[1].dates[i]);
    assert.ok(Math.abs(left[0].dates[i]-right[1].dates[i]) < 1e-7);
    assert.ok(Math.abs(left[1].dates[i]-right[0].dates[i]) < 1e-7);
  }
  const switched = warmButterflyPair(early, 10*DAY, 50*DAY, {x:290,y:48});
  assert.ok(switched[0].temp < switched[1].temp);
  assert.equal(switched[0].dates[1],early[0].dates[1], 'moving the lamp does not rewrite a stage already observed');
});
