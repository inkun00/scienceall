import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { diagnose, prepareEvidence } from './server/diagnose.mjs';

try {
  process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Unable to load the server environment file.');
}

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 8787);
const apiKey = process.env.OPENAI_API_KEY?.trim();
const model = process.env.OPENAI_MODEL?.trim() || 'gpt-5-mini';
const dist = fileURLToPath(new URL('dist/', import.meta.url));
const bodyLimit = 12_000;
const mediaTypes = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.avif', 'image/avif'],
  ['.webp', 'image/webp'], ['.svg', 'image/svg+xml'], ['.ico', 'image/x-icon'],
  ['.ttf', 'font/ttf'], ['.otf', 'font/otf'], ['.woff', 'font/woff'], ['.woff2', 'font/woff2'],
  ['.glb', 'model/gltf-binary'], ['.gltf', 'model/gltf+json'], ['.wasm', 'application/wasm'],
]);

let activeRequests = 0;
let curriculum;

function loadCurriculum() {
  curriculum ??= import('./app/content/index.js').then(({ units }) => units);
  return curriculum;
}

function send(response, status, type, data, head = false, headers = {}) {
  if (response.destroyed) return;
  response.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  response.end(head ? undefined : data);
}

function json(response, status, data) {
  send(response, status, 'application/json; charset=utf-8', JSON.stringify(data));
}

async function readBody(request) {
  if (Number(request.headers['content-length']) > bodyLimit) {
    request.resume();
    return { status: 413 };
  }

  const buffers = [];
  let bytes = 0;
  for await (const buffer of request.iterator({ destroyOnReturn: false })) {
    bytes += buffer.length;
    if (bytes > bodyLimit) {
      request.resume();
      return { status: 413 };
    }
    buffers.push(buffer);
  }

  try {
    return { data: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(buffers))) };
  } catch {
    return { status: 400 };
  }
}

async function analyzeRequest(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    request.resume();
    return json(response, 405, { error: 'POST 요청을 사용해 주세요.' });
  }
  if (!apiKey) {
    request.resume();
    return json(response, 503, { error: 'GPT 분석에 아직 연결되지 않았어요.' });
  }
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    request.resume();
    return json(response, 415, { error: '응답 형식을 확인해 주세요.' });
  }

  const body = await readBody(request);
  if (body.status === 413) return json(response, 413, { error: '설명이 너무 길어요. 짧게 줄여 주세요.' });
  if (body.status) return json(response, 400, { error: '응답을 읽을 수 없어요. 다시 제출해 주세요.' });

  const evidence = prepareEvidence(body.data, await loadCurriculum());
  if (!evidence) return json(response, 400, { error: '문항과 답을 확인한 뒤 다시 제출해 주세요.' });

  if (response.destroyed) return;
  if (activeRequests >= 16) return json(response, 429, { error: '분석 요청이 많아요. 잠시 뒤 다시 시도해 주세요.' });
  const disconnected = new AbortController();
  const abort = () => disconnected.abort();
  response.once('close', abort);
  activeRequests += 1;

  try {
    const signal = AbortSignal.any([disconnected.signal, AbortSignal.timeout(25_000)]);
    const result = await diagnose(evidence, { apiKey, model, signal });
    if (result) return json(response, 200, result);
    return json(response, 502, { error: '이번 분석을 마치지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
  } catch {
    return json(response, 502, { error: '분석에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.' });
  } finally {
    activeRequests -= 1;
    response.off('close', abort);
  }
}

function inside(directory, file) {
  const fromDirectory = relative(directory, file);
  return fromDirectory !== '' && fromDirectory !== '..' && !fromDirectory.startsWith(`..${sep}`)
    && !isAbsolute(fromDirectory);
}

function acceptsGzip(header = '') {
  return header.split(',').some((encoding) => {
    const [name, ...options] = encoding.trim().toLowerCase().split(';');
    const quality = options.map((item) => item.trim()).find((item) => item.startsWith('q='));
    return name === 'gzip' && (quality === undefined || Number(quality.slice(2)) > 0);
  });
}

async function servePage(request, response, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    request.resume();
    return json(response, 405, { error: 'GET 또는 HEAD 요청을 사용해 주세요.' });
  }

  const head = request.method === 'HEAD';
  const missing = () => send(response, 404, 'text/plain; charset=utf-8', '페이지를 찾을 수 없어요.', head);
  const parts = pathname.split('/').filter(Boolean);
  if (pathname.includes('\\') || pathname.includes('\0') || pathname.includes(':')
    || parts.some((part) => part.startsWith('.'))) return missing();

  const filename = parts.length === 0 || !extname(pathname) ? 'index.html' : parts.join('/');
  const file = resolve(dist, filename);
  if (!inside(dist, file)) return missing();

  try {
    const [realDist, realFile] = await Promise.all([realpath(dist), realpath(file)]);
    if (!inside(realDist, realFile)) return missing();
    const extension = extname(file);
    const mime = mediaTypes.get(extension) || 'application/octet-stream';
    const headers = {};
    if (parts[0] === 'assets' && (extension === '.js' || extension === '.css')) {
      headers.Vary = 'Accept-Encoding';
      headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      if (acceptsGzip(request.headers['accept-encoding'])) {
        const compressed = await realpath(`${realFile}.gz`).catch(() => null);
        if (compressed && inside(realDist, compressed)) {
          return send(response, 200, mime, await readFile(compressed), head, { ...headers, 'Content-Encoding': 'gzip' });
        }
      }
    }
    return send(response, 200, mime, await readFile(realFile), head, headers);
  } catch {
    return missing();
  }
}

const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/api/status') {
      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');
        request.resume();
        return json(response, 405, { error: 'GET 요청을 사용해 주세요.' });
      }
      return json(response, 200, { configured: Boolean(apiKey) });
    }
    if (pathname === '/api/diagnose') return await analyzeRequest(request, response);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      request.resume();
      return json(response, 404, { error: '요청 경로를 찾을 수 없어요.' });
    }
    return await servePage(request, response, pathname);
  } catch {
    request.resume();
    if (!response.headersSent) return json(response, 500, { error: '요청을 처리할 수 없어요.' });
    response.end();
  }
});

server.listen(port, host, () => console.log(`Science All server listening on http://${host}:${server.address().port}`));
