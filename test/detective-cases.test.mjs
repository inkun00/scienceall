import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regions, evidenceCount, resumeCase, nextMission, campaign } from '../app/campaign.js';
import { questKey } from '../app/catalog.js';
import { dispatches } from '../app/content/expedition.js';

test('eight independent cases and no implicit first assignment', () => {
  for (const key of ['title','client','request','report']) {
    assert.equal(new Set(regions.map(file=>file[key])).size,8);
  }
  for (const last of [undefined,{}, {unit:'missing'}, {unit:regions[0].bases[0].id,quest:'missing'}]) {
    assert.deepEqual(resumeCase({},last),{});
  }
});

for (const region of regions) {
  test(region.id+' can be investigated first, in reverse order and to completion', () => {
    const records={};
    const entries=region.bases.flatMap(unit=>{
      assert.equal(dispatches[unit.id].call,unit.opening);
      assert.ok(dispatches[unit.id].reply.includes(region.client));
      return unit.quests.map(quest=>[unit,quest]);
    });
    const total=entries.length;
    assert.deepEqual(evidenceCount(region,records),{found:0,total});
    for (const [unit,quest] of entries.reverse()) {
      const last={unit:unit.id,quest:quest.id};
      const resumed=resumeCase(records,last);
      assert.equal(resumed.region,region);
      assert.deepEqual(resumed.mission,{unit,quest});
      records[questKey(unit,quest)]={stage:'confirmed'};
      const next=resumeCase(records,last).mission;
      if (next) assert.ok(region.bases.includes(next.unit));
      else assert.equal(Object.keys(records).length,total);
    }
    assert.deepEqual(evidenceCount(region,records),{found:total,total});
    assert.equal(nextMission(records,undefined,region.bases),null);
    assert.equal(campaign(records).xp,total*100+4*50);
    for (const other of regions.filter(r=>r!==region)) {
      assert.equal(evidenceCount(other,records).found,0);
      assert.equal(nextMission(records,undefined,other.bases).unit,other.bases[0]);
    }
  });
}
