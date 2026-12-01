import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scope = 'https://class.example/science/';
const source = await readFile(new URL('../scripts/offline-worker.js', import.meta.url), 'utf8');

function loadWorker() {
  const listeners = new Map();
  const files = [{ name: 'index.html' }, { name: 'models/gas-rig.glb' }];
  runInNewContext(source.replace('/* BUILD_ENTRIES */ []', JSON.stringify(files)), {
    URL,
    self: { registration: { scope }, addEventListener: (name, handle) => listeners.set(name, handle) },
    caches: { match: async (url) => url },
  });
  return (url, mode, method = 'GET') => {
    let response;
    listeners.get('fetch')({ request: { url, mode, method }, respondWith: (value) => { response = value; } });
    return response;
  };
}

test('an offline navigation with a query and a lab fragment loads the cached app shell', async () => {
  const serve = loadWorker();
  assert.equal(await serve(scope + '?pilot=4-2#lab/pressure', 'navigate'), scope + 'index.html');
  assert.equal(await serve(scope + 'models/gas-rig.glb', 'cors'), scope + 'models/gas-rig.glb');
});

test('the offline worker leaves API requests, remote assets and other pages to the browser', () => {
  const serve = loadWorker();
  assert.equal(serve(scope + 'api/status', 'cors'), undefined);
  assert.equal(serve(scope + 'api/diagnose', 'cors', 'POST'), undefined);
  assert.equal(serve('https://other.example/models/gas-rig.glb', 'cors'), undefined);
  assert.equal(serve(scope + 'another-page', 'navigate'), undefined);
});
