import test from 'node:test';
import assert from 'node:assert/strict';
import {units} from '../app/catalog.js';
import {fieldSites, siteFor, fieldReady, recordedPoint} from '../app/labs/fieldSites.js';
import {restartExperiment, updateExperiment} from '../app/storage.js';

test('all curriculum activities have an explicit environment',()=>{
  const ids=units.flatMap(u=>u.quests.map(q=>u.id+'/'+q.id));
  assert.equal(units.length,32);
  assert.equal(ids.length,149);
  assert.deepEqual(fieldSites.map(s=>s.id).sort(),ids.sort());
  assert.equal(fieldSites.filter(s=>s.points).length,79);
  for(const site of fieldSites){
    assert.equal(site,siteFor(...site.id.split('/')));
    assert.equal(fieldReady(site),site.type==='room');
    if(site.type==='room')continue;
    assert.equal(site.points.length,2);
    assert.equal(new Set(site.points.map(p=>p.subject)).size,2);
    for (const p of site.points){
      assert.ok(p.label && p.note && p.subject);
      assert.equal(fieldReady(site,{ready:true,fieldObservation:{site:'other',subject:p.subject}}),false);
      assert.equal(recordedPoint(site,{fieldObservation:{site:site.id,subject:p.subject}}),p);
    }
  }
});

test('instruments preserve a valid field observation within one run only',()=>{
  const site=siteFor('g3-1-plants','field');
  const fieldObservation={site:site.id,subject:site.points[0].subject};
  const visit={fieldObservation};
  const measured=updateExperiment(visit,undefined,{values:[8,12]});
  assert.equal(fieldReady(site,measured),true);
  assert.deepEqual(measured.values,[8,12]);
  const reset=updateExperiment(measured,undefined,current=>restartExperiment(current,'new'));
  assert.equal(fieldReady(site,reset),false);
  assert.equal(updateExperiment(reset,undefined,measured),reset);
  const again=updateExperiment(reset,'new',visit);
  assert.equal(fieldReady(site,updateExperiment(again,'new',()=>({ready:true}))),true);
  assert.equal(fieldReady(site,{fieldObservation:{...fieldObservation,subject:'unknown'}}),false);
});
