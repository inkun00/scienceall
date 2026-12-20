import { readdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

import { packGlb } from './pack-glb.mjs';

const models = new URL('../dist/models/', import.meta.url);
for (const name of await readdir(models, { recursive: true })) {
  if (!name.endsWith('.glb')) continue;
  const url = new URL(name.replaceAll('\\', '/'), models);
  const original = await readFile(url);
  const packed = packGlb(original);
  if (packed !== original) await writeFile(url, packed);
}

// Vercel negotiates compression itself. Only server.mjs uses these sidecars.
const compress = promisify(gzip);
const assets = new URL('../dist/assets/', import.meta.url);

if (process.env.VERCEL !== '1') await Promise.all((await readdir(assets)).filter((file) => /\.(js|css)$/u.test(file)).map(async (file) => {
  const entry = new URL(file, assets);
  const compressed = await compress(await readFile(entry));
  await writeFile(new URL(`${file}.gz`, assets), compressed);
}));
