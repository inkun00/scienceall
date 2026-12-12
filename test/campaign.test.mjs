import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questKey, units } from '../app/catalog.js';
import { campaign, clueFor, nextMission, regionFor, regions, totalQuests, updateQuestRecord } from '../app/campaign.js';
import { dispatches } from '../app/content/expedition.js';
import {
  addNotebookEntry, gasPilotKey, newProgress, notesFor, removeNotebookEntry,
} from '../app/storage.js';

const allKeys = units.flatMap(unit => unit.quests.map(quest => questKey(unit,quest)));
const won = { stage:'confirmed' };
const collect = keys => Object.fromEntries(keys.map(key=>[key,won]));

test('eight regions cover the registered 32 bases and 149 distinct science clues', () => {
  assert.equal(regions.length,8);
  assert.deepEqual(regions.flatMap(region=>region.bases),units);
  assert.equal(units.length,32);
  assert.equal(totalQuests,149);
  assert.deepEqual(Object.keys(dispatches).sort(),units.map(u=>u.id).sort());
  const clues=new Set();
  for (const unit of units) {
    const dispatch=dispatches[unit.id];
    assert.ok(regionFor(unit).bases.includes(unit));
    assert.ok(dispatch.call && dispatch.reply && unit.opening && unit.ending);
    assert.deepEqual(Object.keys(dispatch.clues).sort(),unit.quests.map(q=>q.id).sort());
    for (const quest of unit.quests) {
      const key=questKey(unit,quest);
      assert.ok(quest.activity && quest.mission && quest.guide && quest.question && quest.transfer && quest.remedy,key);
      assert.ok(clueFor(unit,quest)?.trim(),key);
      clues.add(clueFor(unit,quest));
    }
  }
  assert.equal(clues.size,149);
});

test('pending, unanswered, retry, non-catalogue and demo records cannot grant regular XP', () => {
  const profile = newProgress();
  profile.records = {
    ...Object.fromEntries(['question','transfer','practice','recheck'].map((stage,i)=>[allKeys[i],{stage}])),
    [allKeys[4]]:{pending:{id:'saved'}},
    'missing/quest':won
  };
  profile.demoRecords = collect(allKeys.slice(0,3));
  assert.equal(campaign(profile.records).xp,0);
  assert.equal(campaign(profile.demoRecords).level,2);
  assert.equal(campaign(profile.demoRecords).xp,300);
  assert.equal(campaign(profile.demoRecords).remaining,300);
});

test('confirmed historical records survive reopening, repeat submission, and stale writes', () => {
  const key = allKeys[0];
  const initial = newProgress();
  initial.notebook.push({text:'관찰 결과'});
  const updated = updateQuestRecord(initial,'records',key,()=>won);
  const restored = JSON.parse(JSON.stringify(updated));
  assert.deepEqual(restored.notebook,initial.notebook);
  assert.equal(campaign(restored.records).xp,100);
  assert.equal(campaign(restored.records).remaining,200);
  assert.equal(updateQuestRecord(restored,'records',key,()=>won),restored);
  assert.equal(updateQuestRecord(restored,'records',key,()=>({ stage:'question' })),restored);
  assert.equal(campaign(restored.records).xp,100);
  assert.equal(campaign(restored.demoRecords).xp,0);
});

test('resume unfinished quest, then the same base, then another base without imposing locks', () => {
  const unit=units[2];
  const quest=unit.quests[2];
  const last={unit:unit.id,quest:quest.id};
  const records={[questKey(unit,quest)]:{stage:'practice'}};
  assert.equal(nextMission(records,last).quest,quest);
  records[questKey(unit,quest)]=won;
  assert.equal(nextMission(records,last).quest,unit.quests[0]);
  assert.equal(nextMission(records,last,regions[7].bases).unit,regions[7].bases[0]);
  const full=collect(unit.quests.map(q=>questKey(unit,q)));
  assert.equal(nextMission(full,last,[unit]),null);
  assert.notEqual(nextMission(full,last).unit,unit);
  assert.equal(campaign(full).xp,unit.quests.length*100+50);
});

test('the final clue lights the last base once and unlocks the ending', () => {
  const before=campaign(collect(allKeys.slice(0,-1)));
  assert.equal(before.bases,31);
  assert.equal(before.complete,false);
  const records=collect(allKeys);
  const after=campaign(records);
  assert.equal(after.xp-before.xp,150);
  assert.equal(after.clues,149);
  assert.equal(after.bases,32);
  assert.equal(after.complete,true);
  assert.equal(after.xp,16500);
  assert.equal(after.level,56);
  assert.equal(after.title,'탐사대장');
  assert.equal(nextMission(records),null);
});

test('legacy notes stay in the regular notebook and each mode deduplicates independently', () => {
  const legacy = { notebook: [{id:'old', text:'관찰 결과'}], demo:true };
  assert.deepEqual(notesFor(legacy, 'demoRecords'), []);
  const migrated = { ...newProgress(), ...legacy };
  const saved = addNotebookEntry(migrated, 'demoRecords', {id:'demo', text:'관찰 결과'});
  assert.deepEqual(notesFor(saved, 'records'), legacy.notebook);
  assert.deepEqual(notesFor(saved, 'demoRecords'), [{id:'demo', text:'관찰 결과'}]);
  for (const mode of ['records','demoRecords']) {
    assert.equal(addNotebookEntry(saved, mode, {id:'duplicate', text:' 관찰 결과 '}), saved);
  }
  assert.equal(removeNotebookEntry(saved, 'records', 'demo'), saved);
  assert.equal(removeNotebookEntry(saved, 'demoRecords', 'old'), saved);
  const afterSwitch = { ...saved, demo:false };
  const clearedDemo = removeNotebookEntry(afterSwitch, 'demoRecords', 'demo');
  assert.deepEqual(clearedDemo.notebook, legacy.notebook);
  assert.deepEqual(clearedDemo.demoNotebook, []);
  const clearedReal = removeNotebookEntry(saved, 'records', 'old');
  assert.deepEqual(clearedReal.notebook, []);
  assert.deepEqual(clearedReal.demoNotebook, saved.demoNotebook);
});

test('gas pilot preserves original regular observations and isolates all demo instruments', () => {
  const unit = units.find(unit => unit.id === 'g4-2-gases');
  assert.equal(unit.quests.length,5);
  for (const quest of unit.quests) {
    const path = questKey(unit, quest);
    assert.equal(gasPilotKey('records', unit.id, quest.id), 'lab/' + path);
    assert.equal(gasPilotKey('demoRecords', unit.id, quest.id), 'demoRecords/' + path + '/gas-pilot');
  }
});
