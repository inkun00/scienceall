import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { regions, evidenceCount } from '../app/campaign.js';
import { questKey } from '../app/catalog.js';
import { firstScene, storyFor } from '../app/content/caseStories.js';

test('all eight cases have independent opening and ending scripts', () => {
  assert.equal(regions.length, 8);
  const texts = regions.flatMap(region => ['opening','ending'].flatMap(kind => {
    const { alt, lines } = storyFor(region, kind);
    assert.equal(lines.length, 3);
    assert.ok(alt.includes(region.client));
    if (kind === 'opening') assert.equal(lines.at(-1), region.request);
    return lines;
  }));
  assert.equal(new Set(texts).size, 48);
});

for (const region of regions) {
  test(region.id + ' has art and unlocks the ending only on its own last confirmation', () => {
    const sheet = readFileSync(new URL('../public/art/story/' + region.id + '.webp', import.meta.url));
    assert.equal(sheet.toString('ascii', 8, 12), 'WEBP');
    const keys = r => r.bases.flatMap(unit => unit.quests.map(q => questKey(unit, q)));
    const records = {};
    const scene = () => firstScene(evidenceCount(region, records));
    for (const other of regions.filter(r => r !== region)) {
      for (const key of keys(other)) records[key] = {stage:'confirmed'};
    }
    assert.equal(scene(), 'opening');
    const [last, ...rest] = keys(region);
    for (const key of rest) records[key] = {stage:'confirmed'};
    for (const stage of ['question','transfer','practice','recheck']) {
      records[last] = {stage};
      assert.equal(scene(), null);
    }
    records[last] = {stage:'confirmed'};
    assert.equal(scene(), 'ending');
  });
}
