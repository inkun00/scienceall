// Node 22.12+. Build the current checkout before running the production server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { units, questKey } from '../app/catalog.js';

const { values: args } = parseArgs({
  options: {
    port: { type: 'string', default: '3111' },
    'start-server': { type: 'boolean' },
    'existing-server': { type: 'boolean' },
    chrome: { type: 'string' },
    only: { type: 'string' },
  },
});

const port = Number(args.port);
assert(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid port');
assert(!(args['start-server'] && args['existing-server']), 'Choose one server mode');
const base = 'http://127.0.0.1:' + port;
const allQuests = ['pond-components', 'pond-roles', 'pond-food-web', 'pond-protection'];
assert(args.only === undefined || allQuests.includes(args.only), '--only expects one of ' + allQuests.join(', '));
const quests = args.only === undefined ? allQuests : [args.only];
const unit = 'g4-2-ecosystems';
const errors = [];
const children = [];
let socket, profile, seq = 0;
const pending = new Map();
const requests = new Map();

function launch(file, argv, options = {}) {
  const child = spawn(file, argv, { stdio: 'ignore', windowsHide: true, ...options });
  child.on('error', (e) => { child.failure = e; });
  children.push(child);
  return child;
}

async function until(label, fn, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const child of children) {
      if (child.failure) throw child.failure;
      if (child.exitCode !== null || child.signalCode) throw Error('Process exited: ' + child.spawnfile);
    }
    const val = await fn();
    if (val) return val;
    await delay(70);
  }
  throw Error('Timeout: ' + label);
}

async function serves() {
  try { return (await fetch(base, { signal: AbortSignal.timeout(900) })).ok; } catch { return false; }
}

function startProjectServer() {
  launch(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' } });
}

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 15000);
    pending.set(id, (result, error) => {
      clearTimeout(timer);
      pending.delete(id);
      if (error) reject(Error(error.message));
      else resolve(result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function read(fn, ...a) {
  const expression = '(' + fn.toString() + ')(...' + JSON.stringify(a) + ')';
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

async function connect() {
  if (args['existing-server']) assert(await serves(), 'Existing server unavailable');
  else if (args['start-server']) {
    assert(!await serves(), 'Use --existing-server on an occupied port');
    startProjectServer();
  } else if (!await serves()) {
    startProjectServer();
  }
  await until('HTTP server', serves);
  profile = await mkdtemp(join(tmpdir(), 'scienceall-eco-qa-'));
  const chrome = args.chrome || process.env.CHROME_PATH || (process.platform === 'win32'
    ? join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe')
    : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  launch(chrome, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--window-size=1280,900', '--enable-webgl', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--no-first-run', 'about:blank',
  ]);
  const debug = await until('Chrome debugger', async () => {
    try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]; } catch { return false; }
  });
  const targets = await (await fetch('http://127.0.0.1:' + debug + '/json/list')).json();
  socket = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  socket.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id) {
      const cb = pending.get(msg.id);
      if (cb) cb(msg.result, msg.error);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push('JS: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push('Console: ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Network.requestWillBeSent') {
      requests.set(msg.params.requestId, msg.params.request.url);
    } else if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
      errors.push(`HTTP ${msg.params.response.status}: ${msg.params.response.url}`);
    } else if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) {
      errors.push(`Network failed: ${requests.get(msg.params.requestId) || msg.params.requestId} (${msg.params.errorText})`);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
}

async function mouse(type, p, button = 'left', buttons = 1) {
  await send('Input.dispatchMouseEvent', {
    type, x: p.x, y: p.y, button, buttons,
    clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0,
  });
}

async function clickBtn(label, selector = 'button') {
  const p = await until('button ' + label, () => read((sel, txt) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim() === txt);
    if (!el || el.disabled) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return r.width && r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, selector, label));
  await mouse('mousePressed', p, 'left', 1);
  await mouse('mouseReleased', p, 'left', 0);
  await delay(100);
}

async function clickSelector(selector) {
  const p = await until('selector ' + selector, () => read((sel) => {
    const el = document.querySelector(sel);
    if (!el || el.disabled) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return r.width && r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, selector));
  await mouse('mousePressed', p, 'left', 1);
  await mouse('mouseReleased', p, 'left', 0);
  await delay(100);
}

async function setRangeInput(labelPrefix, val) {
  const ok = await read((prefix, nextVal) => {
    const label = [...document.querySelectorAll('label')].find((l) => l.textContent.includes(prefix));
    const input = label?.querySelector('input[type="range"]');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, String(nextVal));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, labelPrefix, val);
  assert(ok, 'Range input not found: ' + labelPrefix);
  await delay(120);
}

async function dragCanvasNorm(x1, y1, x2, y2, steps = 16) {
  const rect = await until('canvas rect', () => read(() => {
    const c = document.querySelector('.air-scale-surface canvas');
    if (!c) return null;
    c.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = c.getBoundingClientRect();
    return r.width && r.height ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  }));
  const start = { x: rect.left + rect.width * x1, y: rect.top + rect.height * y1 };
  const end = { x: rect.left + rect.width * x2, y: rect.top + rect.height * y2 };
  await mouse('mouseMoved', start, 'none', 0);
  await mouse('mousePressed', start, 'left', 1);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await mouse('mouseMoved', {
      x: start.x + (end.x - start.x) * t,
      y: start.y + (end.y - start.y) * t,
    }, 'left', 1);
    await delay(22);
  }
  await mouse('mouseReleased', end, 'left', 0);
  await delay(180);
}

const logEntries = () => read(() => [...document.querySelectorAll('.air-scale-log dd')].map((d) => d.textContent.trim()));
const submitDisabled = () => read(() => Boolean(document.querySelector('.quest-submit, button[type="submit"]')?.disabled));
const liveReading = () => read(() => document.querySelector('.lab-3d-live-reading')?.textContent.trim() ?? '');

async function ready() {
  await until('3D lab ready', () => read(() => Boolean(document.querySelector('.lab-3d-overlay-btns button'))));
  await delay(300);
}

async function seedNotebookTool() {
  const owner = units.find((u) => u.quests.some((q) => q.reward === 'notebook'));
  const key = questKey(owner, owner.quests.find((q) => q.reward === 'notebook'));
  await send('Page.navigate', { url: base + '/#home' });
  await until('home loaded', () => read(() => Boolean(document.querySelector('#main-content h1'))));
  await read((k) => new Promise((resolve, reject) => {
    const req = indexedDB.open('scienceall', 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('progress', 'readwrite');
      const store = tx.objectStore('progress');
      const getReq = store.get('student');
      getReq.onsuccess = () => {
        const prev = getReq.result ?? {};
        store.put({ ...prev, records: { ...prev.records, [k]: { stage: 'confirmed' } } }, 'student');
      };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onabort = () => reject(tx.error);
    };
  }), key);
  await send('Page.reload', { ignoreCache: true });
  await until('reloaded home', () => read(() => document.readyState === 'complete' && Boolean(document.querySelector('#main-content h1'))));
}

async function prepareSaved(note) {
  await clickSelector('.answer-options label:nth-child(2)');
  await clickSelector('.reason-field textarea');
  await send('Input.insertText', { text: note });
  if (!(await read(() => Boolean(document.querySelector('.tool-drawer')?.open)))) {
    await clickSelector('.tool-drawer summary');
  }
  const pressed = await read(() => {
    const b = [...document.querySelectorAll('.tool-picker button')].find((e) => e.textContent.trim() === '관찰 수첩');
    return b?.getAttribute('aria-pressed');
  });
  if (pressed !== 'true') await clickBtn('관찰 수첩', '.tool-picker button');
  await clickBtn('이 관찰 수첩에 담기', '.tool-drawer button');
}

async function checkSaved(note) {
  const actual = await read(() => ({
    choice: [...document.querySelectorAll('[name=quiz-choice]')].findIndex((el) => el.checked),
    reason: document.querySelector('.reason-field textarea')?.value ?? '',
    tool: [...document.querySelectorAll('.tool-picker button')].find((b) => b.textContent.trim() === '관찰 수첩')?.getAttribute('aria-pressed'),
  }));
  assert.deepEqual(actual, { choice: 1, reason: note, tool: 'true' });
  return actual;
}

async function checkNotebook(note) {
  await clickSelector('a[href="#collection"]');
  return until('notebook entry ' + note, () => read((text) =>
    [...document.querySelectorAll('.notebook-list li span')].map((e) => e.textContent).find((t) => t.endsWith(' · ' + text)) ?? null, note), 10000);
}

async function runCounterexample(q) {
  if (q === 'pond-components') {
    await clickBtn('연못의 물 보기');
    await clickBtn('생물 요소로 분류'); // wrong! Water is abiotic
    const logs = await logEntries();
    assert(logs.every((t) => t === '관찰 전'), 'Wrong classification should not record: ' + JSON.stringify(logs));
    assert(await submitDisabled(), 'Submission must stay locked on counterexample');
    return { rejected: 'Water->Biotic', logs };
  }
  if (q === 'pond-roles') {
    await clickBtn('버섯(균류) 보기');
    await clickBtn('생산자로 분류'); // wrong! Fungus is decomposer
    const logs = await logEntries();
    assert(logs.every((t) => t === '관찰 전'), 'Wrong role should not record: ' + JSON.stringify(logs));
    assert(await submitDisabled(), 'Submission must stay locked on counterexample');
    return { rejected: 'Fungus->Producer', logs };
  }
  if (q === 'pond-food-web') {
    await clickBtn('참개구리');
    await clickBtn('벼메뚜기'); // reversed predator->prey
    const logs = await logEntries();
    assert(logs.every((t) => t === '관찰 전'), 'Reversed food link should not record: ' + JSON.stringify(logs));
    assert(await submitDisabled(), 'Submission must stay locked on counterexample');
    return { rejected: 'Frog->Grasshopper', logs };
  }
  if (q === 'pond-protection') {
    // Drag Deck (0.14, 0.68) onto wrong Drain zone (0.65, 0.38)
    await dragCanvasNorm(0.14, 0.68, 0.65, 0.38);
    const logs = await logEntries();
    assert(logs.every((t) => t === '관찰 전'), 'Wrong protection zone should not record: ' + JSON.stringify(logs));
    assert(await submitDisabled(), 'Submission must stay locked on counterexample');
    return { rejected: 'Deck->Drain', logs };
  }
}

async function runNormal(q) {
  if (q === 'pond-components') {
    await clickBtn('연못의 물 보기');
    await clickBtn('비생물 요소로 분류');
    await clickBtn('물가 돌 보기');
    await clickBtn('비생물 요소로 분류');
    await clickBtn('물가 풀·갈대 보기');
    await clickBtn('생물 요소로 분류');
    await clickBtn('참개구리 보기');
    await clickBtn('생물 요소로 분류');
    await setRangeInput('햇빛 세기', 30);
    await until('pond-components ready', async () => !(await submitDisabled()));
    return { log: await logEntries(), reading: await liveReading() };
  }
  if (q === 'pond-roles') {
    await clickBtn('갈대 보기');
    await clickBtn('생산자로 분류');
    await clickBtn('연못 달팽이 보기');
    await clickBtn('소비자로 분류');
    await clickBtn('낙엽 떨어뜨리기');
    await until('decomposition observed', async () => {
      await clickBtn('버섯(균류) 보기');
      await clickBtn('분해자로 분류');
      return !(await submitDisabled());
    }, 25000);
    return { log: await logEntries(), reading: await liveReading() };
  }
  if (q === 'pond-food-web') {
    await clickBtn('풀');
    await clickBtn('벼메뚜기');
    await clickBtn('벼메뚜기');
    await clickBtn('참개구리');
    await clickBtn('연못 나방');
    await clickBtn('참개구리');
    await clickBtn('참개구리');
    await clickBtn('물뱀');
    await clickBtn('메뚜기 감소 실험');
    await until('pond-food-web perturbation ready', async () => !(await submitDisabled()), 25000);
    return { log: await logEntries(), reading: await liveReading() };
  }
  if (q === 'pond-protection') {
    // Reset camera first to ensure deterministic home view coordinates
    await clickBtn('시점 초기화', '.lab-3d-overlay-btns button');
    await delay(150);
    // Deck (0.14, 0.68) -> Bank (0.70, 0.70)
    await dragCanvasNorm(0.14, 0.68, 0.70, 0.70);
    // Bin (0.31, 0.68) -> Drain (0.65, 0.38)
    await dragCanvasNorm(0.31, 0.68, 0.65, 0.38);
    // Sign (0.52, 0.70) -> Gate (0.85, 0.74)
    await dragCanvasNorm(0.52, 0.70, 0.85, 0.74);
    await until('pond-protection recovery ready', async () => !(await submitDisabled()), 25000);
    return { log: await logEntries(), reading: await liveReading() };
  }
}

const reports = [];
try {
  await connect();
  await seedNotebookTool();
  for (const q of quests) {
    const startErr = errors.length;
    const report = { activity: q, status: 'FAIL', observations: {}, errors: [] };
    try {
      const note = '생태계 QA ' + q;
      await read((h) => { location.hash = h; }, `quest/${unit}/${q}`);
      await ready();
      await prepareSaved(note);
      await checkSaved(note);

      report.observations.counterexample = await runCounterexample(q);
      report.observations.normal = await runNormal(q);

      // Camera reset preserves observations
      await clickBtn('시점 초기화', '.lab-3d-overlay-btns button');
      const logsAfterCam = await logEntries();
      assert(logsAfterCam.every((t) => t !== '관찰 전'), 'Camera reset erased observations');
      report.observations.cameraResetPreserved = true;

      // Full experiment reset ('실험 초기화')
      await clickSelector('button[aria-label="실험 초기화"]');
      await until('observations cleared after reset', async () => (await logEntries()).every((t) => t === '관찰 전'), 10000);
      await ready();
      assert(await submitDisabled(), 'Experiment reset did not re-lock submission');
      report.observations.reset = { log: await logEntries(), submissionLocked: true };
      report.observations.preserved = await checkSaved(note);

      // Retry after reset
      report.observations.retry = await runNormal(q);
      report.observations.notebook = await checkNotebook(note);
      report.errors = errors.slice(startErr);
      assert.equal(report.errors.length, 0, 'Runtime errors: ' + report.errors.join(' | '));
      report.status = 'PASS';
    } catch (e) {
      report.errors = [...errors.slice(startErr), e.message];
      process.exitCode = 1;
    }
    reports.push(report);
  }
} finally {
  console.log(JSON.stringify({ unit, port, reports }, null, 2));
  try { socket?.close(); } catch {}
  for (const c of children) { try { c.kill(); } catch {} }
  if (profile) await rm(profile, { recursive: true, force: true }).catch(() => {});
}
