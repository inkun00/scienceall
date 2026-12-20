import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const sha256 = (data) => createHash('sha256').update(data).digest('base64');
const paths = ['index.html'];
for (const dir of ['assets', 'art', 'fonts', 'models']) {
  const files = await readdir(join(dist, dir), { recursive: true });
  for (const file of files) {
    if (/\.(?:js|css|wasm|webp|png|jpg|svg|hdr|i16|geojson|glb|ttf|woff2?|txt)$/u.test(file)) {
      paths.push(dir + '/' + file.replaceAll('\\', '/'));
    }
  }
}
const entries = await Promise.all(paths.sort().map(async (name) => {
  const data = await readFile(join(dist, name));
  return { name, integrity: 'sha256-' + sha256(data) };
}));
const template = await readFile(new URL('./offline-worker.js', import.meta.url), 'utf8');
const version = createHash('sha256').update(JSON.stringify(entries)).update(template).digest('hex').slice(0, 20);
await writeFile(join(dist, 'offline-worker.js'), template
  .replace('/* BUILD_ENTRIES */ []', JSON.stringify(entries))
  .replace('/* BUILD_ID */ ""', JSON.stringify(version)));
