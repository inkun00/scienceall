import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { packGlb } from '../scripts/pack-glb.mjs';

function unpack(file) {
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + size));
  const data = file.subarray(28 + size);
  assert.equal(file.readUInt32LE(8), file.length);
  assert.equal(data.length, file.readUInt32LE(20 + size));
  assert.equal(data.length % 4, 0);
  assert.ok(data.length - json.buffers[0].byteLength < 4);
  delete json.buffers[0].byteLength;
  const views = json.bufferViews.map(view => {
    const offset = view.byteOffset ?? 0;
    assert.equal(offset % 4, 0);
    delete view.byteOffset;
    return data.subarray(offset, offset + view.byteLength);
  });
  return { json, views };
}

test('GLB packing preserves every view, scene, animation, material and accessor', async () => {
  const root = new URL('../public/models/', import.meta.url);
  let saved = 0;
  for (const name of await readdir(root, { recursive: true })) {
    if (!name.endsWith('.glb')) continue;
    const before = await readFile(new URL(name.replaceAll('\\', '/'), root));
    const after = packGlb(before);
    assert.ok(after.length <= before.length, name);
    if (before === after) continue;
    const original = unpack(before);
    const packed = unpack(after);
    assert.ok(isDeepStrictEqual(packed.json, original.json), name + ' metadata (including signed zero)');
    for (const [i, view] of original.views.entries()) {
      assert.ok(view.equals(packed.views[i]), name + ' bufferView ' + i);
    }
    assert.ok(packGlb(after).equals(after), name);
    saved += before.length - after.length;
  }
  assert.ok(saved > 0);
});

test('GLB packing leaves unsupported and truncated data untouched', async () => {
  const bytes = await readFile(new URL('../public/models/g3-force-hand.glb', import.meta.url));
  const truncated = bytes.subarray(0, bytes.length - 4);
  assert.equal(packGlb(truncated), truncated);
  bytes.writeUInt32LE(3, 4);
  assert.equal(packGlb(bytes), bytes);
});
