import assert from 'node:assert/strict';
import test from 'node:test';
import {drumMode, grainSpeed, echoAt, tipSample, soundRecord, recordSound, soundGoals,
  sampleLabel, soundPrompt, meterText, routePulse} from '../app/physics/soundEvidence.js';
import { impactStrength, noiseReading, rulerFrequency } from '../app/physics/soundUnit3d.js';

test('the membrane is tied at its rim and the fundamental mode couples both ends of the impact',()=>{
  assert.equal(drumMode(0),1);
  assert.ok(Math.abs(drumMode(.5)-.66993)<.0001);
  assert.equal(drumMode(1),0);
  assert.equal(grainSpeed(.6,1,.7),0);
  assert.ok(grainSpeed(.6,.1,.9)<grainSpeed(.6,.1,.2));
  const low=impactStrength(.64,.54), high=impactStrength(.98,.54);
  assert.ok(grainSpeed(low,.1,.2)<grainSpeed(high,.1,.2));
  assert.ok(grainSpeed(high,.8,.2)<grainSpeed(high,.1,.2));
});

test('incomplete or restored sound evidence never trusts a saved ready flag',()=>{
  for(const q of ['vibrate','volume','pitch','medium','noise']){
    assert.equal(soundRecord(q,{ready:true}).ready,false);
    assert.equal(soundRecord(q,{seen:['junk'],ready:true}).ready,false);
  }
  assert.equal(soundRecord('vibrate',{seen:['Drum','String','Metal']}).ready,true);
});
const play=(q,s,cm,power)=>{
  s={...s,length:cm,mount:'locked'};
  const n=tipSample(q,s,power);
  return recordSound(q,s,n.key,n);
};
test('changing length is possible for a loudness trial; keep only comparable evidence for the goal',()=>{
  let s=play('volume',soundRecord('volume'),8,.34);
  assert.equal(s.length,8);
  const a=s.samples.weak;
  s=play('volume',s,12,.95);
  assert.equal(s.ready,false);
  assert.match(soundPrompt('volume',s),/길이가 달라/);
  s=play('volume',s,8,.94);
  assert.equal(s.ready,true);
  assert.equal(a.hz,s.samples.strong.hz);
  assert.ok(s.samples.strong.strength>a.strength);
  assert.equal(s.samples.strong.hz,495);
  assert.deepEqual(soundRecord('volume',s),s);
});

test('pitch depends on length, and the comparison controls strength without blocking exploration',()=>{
  let s=soundRecord('pitch');
  assert.equal(tipSample('pitch',s,.83),null);
  for(const cm of [16,12,8])s=play('pitch',s,cm,.7);
  assert.equal(s.ready,true);
  assert.equal(s.samples[8].hz,4*s.samples[16].hz);
  s=play('pitch',s,8,.21);
  assert.equal(s.ready,false);
  assert.match(soundPrompt('pitch',s),/세기가 달라/);
  s=play('pitch',s,8,.7);
  s=play('pitch',s,10.7,.6);
  assert.equal(s.ready,true);
  assert.ok(s.trials.includes(10.7));
  assert.equal(s.length,10.7);
  assert.ok(rulerFrequency(s.length)>s.samples[12].hz);
  assert.deepEqual(soundRecord('pitch',s),s);
});

test('a pulse already beyond the new receiver is not recorded',()=>{
  const first=echoAt('Air',.9,.04);
  assert.equal(echoAt('Air',.9,.04,first.animationSeconds+.01),null);
  assert.equal(echoAt('Air',0,.04),null);
  assert.equal(echoAt('Air',1.01,.2,.09).elapsed,.09);
  assert.ok(echoAt('Air',.9,.20).seconds>first.seconds);
});
test('a saved microphone and three distance/time pairs survive reopening',()=>{
  let s=soundRecord('medium');
  for(const [key,x] of [['Water',0],['Air',.9],['Wood',-.9]]){
    const probe={key,x,z:.08,yaw:1.4};
    s=recordSound('medium',{...s,probe},key,probe);
  }
  assert.match(sampleLabel('medium',s,'Air'),/42 cm · 1.22 ms/);
  assert.match(sampleLabel('medium',s,'Wood'),/0.11 ms/);
  assert.equal(s.probe.key,'Wood');
  assert.equal(s.probe.yaw,1.4);
  assert.equal(s.ready,true);
  assert.deepEqual(soundRecord('medium',s),s);
  assert.equal(soundRecord('medium',{...s,probe:{...s.probe,x:0}}).probe,null);
});

test('same source pressure is required to compare panel measurements',()=>{
  let s=soundRecord('noise');
  for(const k of ['Mat','Foam','Empty','Curtain'])s=recordSound('noise',s,k);
  assert.equal(s.ready,true);
  assert.equal(noiseReading('Mat',72).db,62);
  assert.match(meterText(s),/72 → 67 dB/);
  s=recordSound('noise',{...s,sourceDb:57},'Curtain');
  assert.equal(soundGoals('noise',s).at(-1)[1],false);
  assert.equal(s.ready,false);
  assert.match(sampleLabel('noise',s,'Foam'),/58 dB/);
  assert.equal(recordSound('noise',{...s,sourceDb:72},'Curtain').ready,true);
});
test('moving a detector preserves the flight time and cannot receive the past',()=>{
  const far={key:'Air',x:.9,z:.24},near={...far,z:-.08};
  const air=routePulse('Air',null);
  assert.equal(air.receive,false);
  const now=routePulse(air.key,far,.25);
  assert.equal(now.receive,true);
  const lifted=routePulse(now.key,null,.5);
  assert.equal(lifted.receive,false);
  assert.equal(lifted.elapsed,.5);
  assert.equal(routePulse(now.key,near,1.3).receive,false);
  assert.equal(routePulse(now.key,far,1.3).receive,true);
  assert.equal(routePulse(now.key,far,3),null);
});

test('reopening or cancelling never suggests an unavailable action',()=>{
  const a=play('volume',soundRecord('volume'),12,.90);
  assert.match(soundPrompt('volume',{...a,length:8}),/12 cm.*8 cm/);
  let p=soundRecord('pitch');
  for(const length of [8,12,16])p=play('pitch',p,length,.7);
  assert.match(soundPrompt('pitch',{...p,mount:'tray'}),/기록.*제출/);
  p=play('pitch',p,8,.90);
  assert.match(soundPrompt('pitch',{...p,mount:'loose'}),/나사를 조/);
  assert.match(soundPrompt('pitch',{...p,mount:'tray'}),/받침/);
  const n=recordSound('noise',soundRecord('noise'),'Foam');
  assert.match(soundPrompt('noise',n,true),/재생 중/);
  assert.match(soundPrompt('noise',n,false),/켜면/);
});
