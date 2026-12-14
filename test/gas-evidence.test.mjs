import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAirScaleAction, createAirScaleState, readAirScale } from '../app/physics/airScale.js';
import { carbonationReading, freshBottle, idealGasMass, balloonReading } from '../app/physics/gasWorkbench2d.js';
import { liftCharge, liftEvidence, equilibrateLift, measureLift } from '../app/physics/pilot-lift.js';
import { oxygenReading, sampleRackX } from '../app/labs/gasUseMeasurements.js';
import { hasBathComparison } from '../app/gas.js';
import { createCylinderState, readCylinder, stepCylinder } from '../app/physics/gas-cylinder.js';

const near = (a,b,tolerance = 1e-8) => assert.ok(Math.abs(a-b) < tolerance, a + ' vs ' + b);
const apply = (s,...actions) => actions.reduce((previous,[type,value]) => applyAirScaleAction(previous,{type,value}),s);

test('the isolated pressure sample can be weighed first, then vented without erasing the first measurement', () => {
  const charged = apply(createAirScaleState(),['connect',true],['valve',1],['handle',1],['handle',0],
    ['valve',0],['connect',false],['zero'],['support',true],['measure']);
  assert.equal(charged.before,null);
  assert.equal(charged.after.mass,184.5);
  assert.equal(readAirScale(charged).ready,false);
  const open = apply(charged,['valve',1],['tick',8],['measure']);
  assert.equal(open.before,null);
  const closed = apply(createAirScaleState(JSON.parse(JSON.stringify(open))),['valve',0],['measure']);
  assert.ok(readAirScale(closed).ready);
  assert.equal(closed.before.mass,184);
  assert.deepEqual(closed.after,charged.after);
  assert.equal(apply({...closed,after:null,addedGrams:.04},['measure']).after,null);
});

test('pressure vs volume and hot/cold bath records are independent of sample order', () => {
  const b = {bath:'room',temp:20,volume:80}, c = {bath:'cold',temp:18,volume:79.5}, h = {bath:'warm',temp:25,volume:81.4};
  for (const order of [[b,c,h],[b,h,c],[h,b,c],[c,b,h],[c,h,b],[h,c,b]]) assert.ok(hasBathComparison(order));
  assert.ok(!hasBathComparison([b,{...h,bath:'cold'},h]));
  let state = createCylinderState();
  for(const weights of [3,2,0,1,0]) {
    const control = {weights,onPlate:false};
    state = stepCylinder(state,control,25);
    const reading = readCylinder(state,control);
    near(reading.externalPressure,100+20*weights);
    near(reading.pressure * reading.volume/(reading.temp+273.15),8000/293.15);
    assert.ok(reading.stable && Math.abs(reading.temp-20)<.3);
  }
});

test('two-compartment CO2 transfer re-equilibrates on reseal and conserves residual mass', () => {
  const total = r => r.dissolved + idealGasMass('carbonDioxide',r.co2Pressure,.1,298.15);
  const open = carbonationReading(freshBottle,1,1);
  assert.ok(open.pressure < 108 && total(open)<total(freshBottle));
  const capped = carbonationReading(open,0,5);
  assert.ok(capped.pressure>open.pressure && capped.dissolved < open.dissolved);
  near(total(capped),total(open));
  for(const opening of [0,.01,.25,1]){
    let s=capped;
    for(let i=0;i<60;i++)s=carbonationReading(s,opening,1/60);
    const once = carbonationReading(capped,opening,1);
    for(const k of ['pressure','co2Pressure','dissolved','bubbleRate']) near(s[k],once[k]);
  }
});

test('balloon payload overcomes lift and removing it restores buoyancy', () => {
  for (const liters of [2,4,6,12]) {
    const sample = {gas:'helium',liters};
    assert.ok(balloonReading({...sample,payload:0}).floats);
    assert.ok(!balloonReading({...sample,payload:12}).floats);
  }
});

test('probe requires contact time and sample parking does not obstruct any other bottle', () => {
  const rack = { installed:'oxygen',installedAt:1000,poses:{} };
  assert.equal(oxygenReading({},1000),null);
  assert.equal(oxygenReading(rack,1000).percent,21);
  assert.equal(oxygenReading(rack,1999).stable,false);
  assert.equal(oxygenReading(rack,2000).stable,true);
  near(oxygenReading(rack,2350).percent,100,.01);
  for(const [other,x] of [['air',-2.45],['carbonDioxide',.2]]) {
    const position = sampleRackX(rack,'oxygen',x);
    assert.ok(Math.abs(position-x)>.45,other);
  }
});

test('closing a vent at any displacement cannot recreate lost gas or produce lift', () => {
  for(let displacement=0;displacement<=22;displacement++){
    const charge = liftCharge({sealed:false},true,displacement);
    const settings = {sealed:true,displacement,charge,load:5};
    near(measureLift(settings,0),100);
    near(equilibrateLift(settings).height,0);
    const refill = liftCharge(settings,true,0);
    assert.equal(refill,30);
    const full = {...settings,charge:refill};
    const atRest = equilibrateLift(full);
    near(atRest.pressure,measureLift(full,atRest.height));
    if (atRest.height>0 && atRest.height<8) near(atRest.pressure,125);
  }
});

test('delivery and matched leak data can be recorded in either order, never by mixing conditions', () => {
  function log(s,sealed,push,cargo='light',charge=30) {
    const state = {...s,sealed,push,cargo,charge};
    const reading = equilibrateLift({sealed,displacement:push,charge,load:cargo === 'light'?5:12});
    return {...state,...liftEvidence(state,{...reading,steady:true})};
  }
  for(const first of [true,false]) {
    const s=log({},first,18);
    assert.equal(s.delivered,false);
    assert.equal(log(s,!first,17).delivered,false);
    assert.equal(log(s,!first,18,'heavy').delivered,false);
    assert.ok(log(s,!first,18).delivered);
  }
  assert.ok(!log(log({},false,20),true,20,'light',10).paired);
  const heavy=log(log({},false,19,'heavy'),true,19,'heavy');
  assert.ok(heavy.paired && !heavy.delivered);
  assert.ok(log(heavy,true,18).delivered);
});
