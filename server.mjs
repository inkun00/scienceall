import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import diagnosis from './api/diagnose.js';
import status from './api/status.js';

try {
  process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Unable to load the server environment file.');
}

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 8787);
const dist = fileURLToPath(new URL('dist/', import.meta.url));
const endpoints = new Map([['/api/status', status], ['/api/diagnose', diagnosis]]);
const mediaTypes = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.avif', 'image/avif'],
  ['.webp', 'image/webp'], ['.svg', 'image/svg+xml'], ['.ico', 'image/x-icon'],
  ['.ttf', 'font/ttf'], ['.otf', 'font/otf'], ['.woff', 'font/woff'], ['.woff2', 'font/woff2'],
  ['.glb', 'model/gltf-binary'], ['.gltf', 'model/gltf+json'], ['.wasm', 'application/wasm'],
]);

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

async function serveApi(request, response, endpoint) {
  const disconnected = new AbortController();
  const abort = () => disconnected.abort();
  response.once('close', abort);
  try {
    // Leave the socket open so even an oversized request can receive its JSON response.
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const input = new Request(new URL(request.url, 'http://localhost'), {
      method: request.method,
      headers: request.headers,
      body: hasBody ? request.iterator({ destroyOnReturn: false }) : undefined,
      duplex: 'half',
      signal: disconnected.signal,
    });
    const result = await endpoint.fetch(input);
    const data = await result.text();
    send(response, result.status, result.headers.get('content-type'), data, request.method === 'HEAD',
      Object.fromEntries(result.headers));
  } finally {
    request.resume();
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
    const endpoint = endpoints.get(pathname);
    if (endpoint) return await serveApi(request, response, endpoint);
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
