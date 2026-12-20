import assert from 'node:assert/strict';
import { test } from 'node:test';
import { units } from '../app/content/index.js';
import { createUpperExperiment, initialParts } from '../app/labs/upperLabModel.js';
import { rampMotion } from '../app/physics/grade6Motion.js';
import { day, year, siderealDay } from '../app/physics/grade6Models.js';

const labs = Object.fromEntries(units.filter(u => u.grade === 6)
  .flatMap(u => u.quests.map(q => [q.id, q.lab])));
function experiment(id) {
  const lab = labs[id], e = createUpperExperiment(lab);
  let now = 0;
  return {
    ...e, lab,
    move(part, x, y, rotation = 0, fling = false) {
      e.grab(part, now);
      e.move(part, { x,y,rotation }, now+100);
      e.release(now + (fling ? 100 : 500));
      now += 1000;
    },
    rows: () => Object.fromEntries(lab.read(e.input())),
  };
}
const close = (a,b,tol=1e-8) => assert.ok(Math.abs(a-b) < tol, a+' ≠ '+b);

// Exercise the actual pointer/release and time path, including conditions
// requiring multiple tools, and reopening the experiment from JSON.
const setups = {
  indicator: [['dropper',20,57]], carbonate: [['chalk',20,59]], mixing: [['acid',24,64]],
  'daily-use': [['soap',76,60]], acidification: [['inlet',24,64],['meter',24,64]],
  'position-time': [['car',16,56,0,true]], 'speed-gates': [['car',16,56,0,true]],
  compare: [['gate',16,10]], braking: [['launch',21,46]],
  cells: [['leaf',29,58],['knob',48,59]], roots: [['root',25,65],['sealed',75,65]],
  stems: [['stem',32,65],['lens',32,60]], leaves: [['coverA',26,59],['coverB',74,59]],
  'flower-fruit': [['fruit',50,47,80]], 'sun-path': [['clock',50,89]], 'star-path': [['clock',40,83]],
  'day-night': [['handle',72,47]], orbit: [['earth',50,19]],
  'solar-shadow': [['sun',50,17]], daylength: [['earth',31,63]], 'heating-angle': [['lamp',52,22]],
  'axis-tilt': [['axis',30.836,85]], 'material-change': [['lens',28,54]], 'oxygen-cover': [['cover',65,44]],
  products: [['analyzer',73,52]], 'air-impact': [['solar',83,29]],
  'closed-loop': [['positive',76,60],['negative',76,32]], conductor: [['copper',50,35]],
  series: [['second',51,44]], electromagnet: [['long',68,45],['plug',85,72],['iron',68,64]],
  efficient: [['meter',50,58]], 'heat-survey': [['meter',20,52]], 'rain-design': [['garden',72,67]],
  'job-tools': [['water',72,52]], 'career-plan': [['rain',72,51]],
};

test('all 35 grade 6 quests can record results, restore, and start fresh', () => {
  assert.deepEqual(Object.keys(setups).sort(), Object.keys(labs).sort());
  for (const [id, poses] of Object.entries(setups)) {
    const e = experiment(id), lab = e.lab;
    const baseline = e.rows();
    for (const pose of poses) e.move(...pose);
    e.advance(30, lab.timeScales?.includes(60) ? 60 : 1);
    const { time } = e.input();
    const ready = lab.ready?.(e.input()) ??
      JSON.stringify(lab.read(e.input())) !== JSON.stringify(lab.read({parts: initialParts(lab), time}));
    assert.ok(ready, id);
    const stored = JSON.parse(JSON.stringify(e.snapshot()));
    const restored = createUpperExperiment(lab, stored);
    assert.deepEqual(lab.read(restored.input()), lab.read(e.input()), id);
    assert.deepEqual(experiment(id).rows(), baseline, id);
    for (const p of lab.output?.(e.input()) ?? []) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), id);
      assert.ok(p.to == null || p.to.every(Number.isFinite), id);
    }
  }
});

test('cart times both gate crossings in either direction, even between frames', () => {
  const e = experiment('speed-gates');
  e.move('car',16,56,0,true);
  e.advance(3);
  let c = e.input().state.car;
  close(c.crossed.end-c.crossed.start,41/30);
  close(c.x,90);
  e.move('end',32.1,34);
  assert.deepEqual(c.crossed,{});
  e.move('car',85,56,0,true);
  e.advance(2);
  c = e.input().state.car;
  close(c.crossed.start-c.crossed.end,.1/50);
  close(c.x,10);
});

test('height sets braking distance and ramp length changes descent time', () => {
  const a = {x:10,y:46}, b = {x:26,y:46};
  assert.equal(rampMotion(a,0.8).braking,false);
  assert.equal(rampMotion(b,0.8).braking,true);
  close(rampMotion(a,15).distance,9.81/3);
  close(rampMotion(b,15).v,Math.sqrt(19.62));
  assert.equal(rampMotion({...a,y:66},15).distance,0);
});

test('removing tools does not reverse depletion, acid inflow, or delivered volume', () => {
  const e = experiment('carbonate');
  e.move('chalk',20,59);
  e.advance(18);
  close(e.input().state.radius,.9);
  e.move('chalk',50,59);
  e.advance(30);
  close(e.input().state.radius,.9);
  e.move('chalk',20,59);
  e.advance(200);
  assert.equal(e.input().state.radius,0);
  const m = experiment('mixing');
  m.move('acid',24,54);
  m.move('acid',24,24);
  close(m.input().state.acid,15);
  const lake = experiment('acidification');
  lake.move('inlet',24,64);
  lake.advance(1,3600);
  lake.move('inlet',76,64);
  lake.advance(1,3600);
  close(lake.input().state.west,1);
  close(lake.input().state.east,1);
});

test('bulb heating, both ends of an angled sample, and reversed series polarity', () => {
  const e = experiment('conductor');
  e.move('copper',50,35,90);
  e.advance(1);
  close(e.input().state.heat,0);
  e.move('copper',50,35,180);
  e.advance(.05);
  const heat = 18*(1.5/19)**2*(1-Math.exp(-1));
  close(e.input().state.heat,heat);
  e.move('copper',30,50);
  e.advance(.05);
  close(e.input().state.heat,heat*Math.exp(-1));
  const s = experiment('series');
  s.move('second',51,44);
  close(Number(s.rows()['전압(모형)']),3);
  s.move('second',51,44,180);
  close(Number(s.rows()['전압(모형)']),0);
});

test('energized coil lifts a close piece but not a distant one, gravity returns it', () => {
  const e = experiment('electromagnet');
  e.move('long',68,45);
  e.move('plug',85,72);
  e.advance(.5);
  close(e.input().parts.iron.y,84);
  e.move('iron',68,70);
  e.advance(.5);
  close(e.input().parts.iron.y,61);
  e.move('plug',46,55);
  e.advance(.08);
  assert.ok(e.input().parts.iron.y>61 && e.input().parts.iron.y<84);
  e.advance(.5);
  close(e.input().parts.iron.y,84);
});

test('sensor and thermal memory survive changing locations, independent of frame rate', () => {
  const e = experiment('heat-survey');
  e.move('meter',80,54);
  e.advance(3);
  const first = 44-19/Math.E;
  close(e.input().state.temperature,first);
  e.move('meter',20,54);
  close(e.input().state.temperature,first);
  for (let i=0; i<90; i++) e.advance(1/30);
  close(e.input().state.temperature,28+(first-28)/Math.E);
  const h = experiment('heating-angle');
  h.move('lamp',58,21);
  h.advance(2,60);
  close(h.input().state.temperature,25-5/Math.E);
});

test('virtual flame stays out after ventilation returns and water balance closes', () => {
  const e = experiment('oxygen-cover');
  e.move('cover',65,44);
  e.advance(20);
  e.move('cover',29,44);
  e.advance(30);
  close(e.input().state.oxygen,1);
  assert.equal(e.input().state.burning,false);
  const r = experiment('rain-design');
  r.move('garden',72,67);
  r.advance(6,600);
  const water = r.rows();
  close(Number(water['내린 물의 부피']),30);
  close(Number(water['스며든 물'])+Number(water['흘러나간 물']),30,.0011);
});

test('one solar day, sidereal day or year moves each marker through one cycle', () => {
  for (const [id, period] of Object.entries({ 'day-night':day, 'star-path':siderealDay, orbit:year })) {
    const e = experiment(id);
    e.move(...setups[id][0]);
    const p = setups[id][0][0], initial = e.input().parts[p];
    e.advance(1,period);
    close(e.input().parts[p].x,initial.x);
    close(e.input().parts[p].y,initial.y);
  }
});
