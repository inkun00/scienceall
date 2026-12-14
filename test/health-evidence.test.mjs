import assert from 'node:assert/strict';
import test from 'node:test';
import {grade3} from '../app/content/grade3.js';
import {dispatches} from '../app/content/expedition.js';
import {initialRecord, lessons, pickUp, turnWater, rub, readings} from '../app/physics/healthUnit3d.js';
import {healthGoals, healthCue, sideMarks, teachingDots, scrubSurface, soapContact, setTrial, siteOf} from '../app/physics/healthEvidence.js';

const pose={x:.014,z:-.02,angle:.34};
function orders(keys){
  return keys.length?keys.flatMap(first=>orders(keys.filter(k=>k!==first)).map(rest=>[first,...rest])):[[]];
}
for(const quest of Object.keys(lessons))test(quest+' tools are independent in every order; moving one preserves the rest',()=>{
  const keys=Object.keys(lessons[quest].items);
  if(quest==='infection')keys.push('VaccinePass');
  for(const order of orders(keys)){
    let s=initialRecord(quest,{ready:true});
    assert.equal(s.ready,false);
    for(const [i,id] of order.entries()){
      if(id==='VaccinePass')s=initialRecord(quest,{...s,vaccinated:true});
      else if(id==='Soap'&&quest==='habits')s=turnWater(rub(turnWater({...s,marks:Array(24).fill(.08)}),30,22));
      else s=setTrial(quest,s,id,lessons[quest].items[id][1],pose);
      assert.equal(s.ready,i===order.length-1);
      assert.deepEqual(initialRecord(quest,s),s);
      assert.equal(healthGoals(quest,s).every(row=>row[1]),s.ready);
    }
    for(const id of keys){
      if(id==='Soap'&&quest==='habits')continue;
      const t=pickUp(quest,s,id);
      assert.equal(t.ready,false);
      assert.equal(t.placed.length,s.placed.length-Number(id!=='VaccinePass'));
    }
  }
});

test('a mismatched tool stays on the stand until replaced, never counts, survives reload',()=>{
  for(const [quest,{items,sites}] of Object.entries(lessons))
    for(const [id,[,goal]] of Object.entries(items))for(const site of Object.keys(sites)){
      if(site===goal||(quest==='habits'&&(site==='Sink'||id==='Soap')))continue;
      let s=setTrial(quest,initialRecord(quest),id,site,pose);
      assert.equal(s.wrong[id],site);
      assert.equal(siteOf(quest,s,id),site);
      assert.deepEqual(s.locations[id],pose);
      assert.equal(s.placed.length,0);
      assert.deepEqual(initialRecord(quest,s),s);
      assert.match(healthCue(quest,s),/위치/);
      const right=Object.keys(items).find(k=>items[k][1]===site);
      s=setTrial(quest,s,right,site,pose);
      assert.deepEqual(s.placed,[right]);
      assert.equal(siteOf(quest,s,id),undefined);
      assert.equal(s.locations[id],undefined);
      s=setTrial(quest,s,id,goal,pose);
      assert.equal(s.placed.length,2);
    }
});

test('card can be the first comparison; category, card state and reading have no implied efficacy',()=>{
  const q='infection';
  let s=initialRecord(q,{vaccinated:true});
  assert.match(healthCue(q,s),/카드/);
  assert.doesNotMatch(readings(q,s).join(''),/25|75|%|방어력/);
  s=setTrial(q,s,'Flu','Other',pose);
  assert.equal(s.vaccinated,true);
  assert.equal(setTrial(q,s,'Flu','Infectious',{...pose,z:-.19}),s);
  assert.equal(pickUp(q,s,'VaccinePass').vaccinated,false);
});

test('the bar reaches only the upper surface, and both sides and the clock matter before rinsing',()=>{
  const dots=teachingDots(0,0);
  for(const back of [true,false]){
    let s=initialRecord('habits',{back,marks:Array(24).fill(1)});
    const pass=(a,b)=>{s={...s,marks:scrubSurface(s,dots,a,b,0,.1)}};
    pass(dots[0],dots[2]);
    assert.deepEqual(s.marks,Array(24).fill(1));
    s=turnWater(s);
    const scrub=()=>{
      for(let i=0;i<120;i++)pass({x:-.143,z:-.14+.048*(i%5)},{x:.143,z:-.14+.048*(i%5)});
    };
    scrub();
    assert.equal(sideMarks(s),0);
    assert.equal(sideMarks(s,!back),12);
    assert.equal(turnWater(rub(s,30,20)).rinsed,false);
    assert.match(healthCue('habits',s),/손목/);
    s=initialRecord('habits',{...s,back:!back});
    scrub();
    assert.equal(sideMarks(s),0);
    assert.equal(turnWater(rub(s,29.99,100)).rinsed,false);
    assert.equal(turnWater(rub(s,30,100)).rinsed,true);
  }
});
test('card first, then either classification, leaves exactly the missing model to name',()=>{
  const q='infection';
  for(const id of ['Allergy','Flu']) {
    const other=id==='Flu'?'Allergy':'Flu';
    const one=setTrial(q,initialRecord(q,{vaccinated:true}),id,lessons[q].items[id][1],pose);
    const message=healthCue(q,initialRecord(q,one));
    assert.ok(message.includes(lessons[q].items[other][0]));
    assert.doesNotMatch(message,/두 모형/);
  }
});

test('fluorescent point counts agree across both sides and rinsing removes residual dye permanently',()=>{
  const q='habits',dots=teachingDots(0,0);
  let s=initialRecord(q,{seconds:30,strokes:3,marks:Array(24).fill(.17)});
  for(let i=0;i<=24;i++){
    const visible=initialRecord(q,{...s,marks:s.marks.map((v,j)=>j<i?.26:.25)});
    assert.equal(sideMarks(visible,true)+sideMarks(visible,false),i);
    assert.ok(readings(q,visible)[1].endsWith(' '+i+' / 24'));
  }
  s=turnWater(s);
  assert.equal(s.rinsed,true);
  assert.deepEqual(s.marks,Array(24).fill(0));
  assert.equal(soapContact(s,dots,{x:1,z:2},{x:1.1,z:2},0,.1),null);
  const clean=soapContact(s,dots,dots[4],dots[5],0,.1);
  assert.deepEqual(clean,Array(24).fill(0));
  const soapy=rub({...s,marks:clean,rinsed:false},.1,2);
  assert.equal(soapy.rinsed,false);
  assert.equal(readings(q,soapy)[1],readings(q,s)[1]);
  assert.equal(turnWater(soapy).rinsed,true);
});
test('the four health missions and clues describe what the learner actually handles',()=>{
  const id='g3-2-health',unit=grade3.find(u=>u.id===id);
  const tools={infection:'접종 카드','community-impact':'표지판',routes:'모기장',habits:'비누'};
  assert.equal(unit.quests.length,4);
  for(const quest of unit.quests){
    assert.equal(quest.title,lessons[quest.id].title);
    assert.ok(quest.mission.includes(tools[quest.id]));
  }
  assert.equal(dispatches[id].clues.routes,'예방 도구 배치도');
});
