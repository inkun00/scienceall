import { readdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const compress = promisify(gzip);
const assets = new URL('../dist/assets/', import.meta.url);

await Promise.all((await readdir(assets)).filter((file) => /\.(js|css)$/u.test(file)).map(async (file) => {
  const entry = new URL(file, assets);
  const compressed = await compress(await readFile(entry));
  await writeFile(new URL(`${file}.gz`, assets), compressed);
}));
