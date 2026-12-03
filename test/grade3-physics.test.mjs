import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, G, lensScan, landMotion, fluidForce, fluidMotion, cantilever, stemWind,
  pondPlant, storedWater, fastener, butterfly, nursery, seedling, seasons } from '../app/physics/biology-motion.js';
import { materials, materialTest, incline, surfaceScan, landCells, areaCount, saltDish, coastProfile,
  mudflat, soundPulse, noiseMeter, protection, community, handwash, washTimes } from '../app/physics/materials-earth-sound.js';

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} within ${tolerance} of ${expected}`);
}

test('magnification preserves observed morphology and narrows the field', () => {
  assert.deepEqual([0,1,2].map(i=>lensScan(i,2).legs), [6,0,4]);
  near(lensScan(0,4).fieldMm * 2, lensScan(0,2).fieldMm);
});

test('jump, digging resistance and segment wave have distinct trajectories', () => {
  const { flight, peak } = landMotion(1,0);
  near(landMotion(1,flight/2).y, peak);
  near(peak, 2.8**2/(2*G));
  near(landMotion(1,flight+1).y,0);
  near(landMotion(0,1,.2).x,0);
  assert.ok(landMotion(0,2).x > 0);
  assert.notDeepEqual(landMotion(2,.25).segments,landMotion(2,0).segments);
});

test('fluid force scales with area and squared stroke speed', () => {
  near(fluidForce(1000,1,.01,2),20);
  near(fluidMotion(3,5,1,.03).thrust, 3*fluidMotion(3,5,1,.01).thrust);
  assert.ok(fluidMotion(3,5,1,.03).velocity > fluidMotion(3,5,1,.01).velocity);
  near(fluidMotion(0,0).x,0);
  assert.ok(fluidMotion(2,1).lift > fluidMotion(2,1).weight);
});

test('cantilever deflection is cubic in length and inversely proportional to stiffness', () => {
  near(cantilever(2,2,4,1),8*cantilever(2,1,4,1));
  assert.ok(stemWind(1,3,2).bend > stemWind(0,3,2).bend);
  near(stemWind(1,3,0).bend,0);
});

test('floating organs displace their weight, rooted and sinking organs stay low', () => {
  for (const i of [1,2]) {
    const p=pondPlant(i,8);
    near(p.buoyancy,p.weight,.003);
    assert.ok(p.z>.6);
  }
  assert.ok(pondPlant(0,8).z<.25);
  assert.ok(pondPlant(3,8).z<.1);
});

test('transpiration conserves water, saturation stops evaporation', () => {
  const cactus=storedWater(0,7*DAY), leaf=storedWater(1,7*DAY);
  near(leaf.water+leaf.evaporated,100);
  assert.ok(cactus.water>leaf.water);
  near(storedWater(1,DAY,100).rate,0);
  near(storedWater(1,1e10).water,0);
});

test('hook detachment threshold is proportional to engaged hooks', () => {
  assert.equal(fastener(15,1,2).detached,false);
  assert.equal(fastener(5,1,2).detached,true);
  near(fastener(15,1,2).limit,3*fastener(5,1,2).limit);
});

test('degree days determine four observed dates at 20 degrees', () => {
  assert.deepEqual(butterfly(28*DAY,20).dates,[0,4,18,28]);
  assert.equal(butterfly(27*DAY,20).index,2);
  assert.equal(butterfly(100*DAY,10).index,0);
  assert.equal(butterfly(56*DAY,15).index,3);
});

test('nursery follows hatching, live birth and metamorphosis', () => {
  assert.equal(nursery(0,21*DAY).stage,1);
  assert.equal(nursery(1,62*DAY).stage,0);
  assert.equal(nursery(1,63*DAY).stage,1);
  assert.equal(nursery(2,84*DAY).stage,3);
});

test('light changes seedling growth and the perennial survives two winters', () => {
  near(seedling(0,450),seedling(0,0));
  assert.ok(seedling(7*DAY,450)>seedling(7*DAY,0));
  assert.ok(seasons(180*DAY).beanFruit);
  assert.equal(seasons((365+180)*DAY).beanFruit,false);
  assert.ok(seasons((365+180)*DAY).treeFruit);
  near(seasons(730*DAY).bean,0);
  assert.ok(seasons(730*DAY).tree>seasons(365*DAY).tree);
});

test('equal coupons show optical, elastic, density, magnetic and scratch differences', () => {
  assert.deepEqual(materials.map((_,i)=>materialTest(i,1).magnetic),[false,false,false,true]);
  assert.equal(materialTest(1,1).light,90);
  assert.equal(materialTest(1,1).scratch,false);
  assert.ok(materialTest(0,1).buoyancy>0);
  assert.ok(materialTest(3,1).buoyancy<0);
  assert.ok(materialTest(2,1).bend>materialTest(0,1).bend);
});

test('static friction holds rubber at a slope where wood slips', () => {
  assert.equal(incline(2,30,5).distance,0);
  assert.ok(incline(0,30,.4).distance>incline(0,30,.2).distance);
});

test('barometric and equal-area surveys', () => {
  near(surfaceScan(2,1).pressure,101.325);
  assert.ok(surfaceScan(0,1).pressure<surfaceScan(1,1).pressure);
  assert.equal(landCells.length,100);
  assert.deepEqual(areaCount(landCells.map((_,i)=>i)),{sea:71,land:29,surveyed:100});
  assert.equal(areaCount([1,1,2,-1,100]).surveyed,2);
});

test('both evaporation dishes lose water at the same rate and retain all solute', () => {
  for (const c of [35,.2]) {
    const start=saltDish(c,0), half=saltDish(c,start.dryTime/2), dry=saltDish(c,start.dryTime+1);
    near(half.water,start.water/2);
    near(half.dissolved+half.crystals,start.salt);
    near(dry.water,0);
    near(dry.crystals,c*.1);
  }
});

test('coastal profile and tidal habitat models respond to energy, slope and conservation', () => {
  near(coastProfile(1,10,2).energy,4*coastProfile(1,10,1).energy);
  assert.ok(coastProfile(0,15,1).height>coastProfile(2,15,1).height);
  near(mudflat(0,12.42*3600).tide,mudflat(0,0).tide);
  assert.ok(mudflat(2,7*DAY).habitat>mudflat(0,7*DAY).habitat);
});

test('sound arrival is resolved below frame duration, vacuum never receives', () => {
  for (const [i,v] of [3800,1480,343].entries()) {
    const arrival=10/v;
    near(soundPulse(i,arrival).distance,10);
    assert.equal(soundPulse(i,arrival).arrived,true);
    assert.equal(soundPulse(i,arrival*.999).arrived,false);
  }
  assert.deepEqual(soundPulse(3,1e9),{speed:0,distance:0,arrived:false,arrival:null});
});

test('independent noise sources add in intensity and mitigation lowers the meter', () => {
  const bare=noiseMeter(2,false,false,2), felt=noiseMeter(2,true,false,2), both=noiseMeter(2,true,true,2);
  assert.ok(bare.reading>felt.reading && felt.reading>both.reading);
  assert.ok(noiseMeter(4,false,false,2).reading>bare.reading);
  assert.ok(noiseMeter(2,false,false,2,4).reading<bare.reading);
});

test('trauma has no infection exposure and the fictional vaccine response builds over days', () => {
  near(protection(0,DAY).probability,0);
  near(protection(1,0).probability,protection(2,0).probability);
  assert.ok(protection(2,14*DAY).probability<protection(2,DAY).probability);
});

test('community supports reduce effective transmission and grow safety over time', () => {
  const actions={rest:true,sign:true,care:true};
  assert.ok(community({},0).effective>1 && community(actions,0).effective<1);
  assert.ok(community(actions,10*DAY).safety>community(actions,0).safety);
});

test('handwashing stages preserve particle count at transitions and time the full rub', () => {
  near(handwash(0,0),100);
  for (let i=0;i<3;i++) near(handwash(i,washTimes[i]),handwash(i+1,0));
  near(handwash(1,30),handwash(1,0)*Math.exp(-3));
  assert.ok(handwash(1,29)>handwash(1,30));
  near(handwash(1,300),handwash(1,30));
});

test('animal observation milestones appear at the modeled dates without inventing birth at day zero', () => {
  const bird = nursery(0, 20.99*DAY), dog = nursery(1, 83.99*DAY), frog = nursery(2, 41.99*DAY);
  assert.match(bird.origin,/알/);
  assert.equal(bird.milestones.length, 1);
  assert.match(dog.origin,/어미 몸속/);
  assert.deepEqual(dog.milestones.map(m=>m.day),[0,63]);
  assert.equal(nursery(1,84*DAY).milestones.at(-1).day - dog.milestones.at(-1).day,21);
  assert.deepEqual(frog.milestones.map(m=>m.day),[0,7]);
  assert.match(nursery(2,42*DAY).milestones.at(-1).name,/뒷다리/);
  assert.match(nursery(2,84*DAY).milestones.at(-1).name,/꼬리가 짧아진 어린/);
});
