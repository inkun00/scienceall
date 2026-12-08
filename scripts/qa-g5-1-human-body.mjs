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
    port: { type: 'string', default: '3110' },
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
const allQuests = ['muscles', 'digestion', 'breathing', 'circulation', 'excretion'];
assert(args.only === undefined || allQuests.includes(args.only), '--only expects one of ' + allQuests.join(', '));
const quests = args.only === undefined ? allQuests : [args.only];
const unit = 'g5-1-human-body';
const errors = [];
const children = [];
let socket, profile, seq = 0;
const pending = new Map();
const requests = new Map();
let lastDrag = null;

function launch(file, argv, options = {}) {
  const child = spawn(file, argv, { stdio: 'ignore', windowsHide: true, ...options });
  child.on('error', (e) => { child.failure = e; });
  children.push(child);
  return child;
}
async function until(label, fn, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const child of children) {
      if (child.failure) throw child.failure;
      if (child.exitCode !== null || child.signalCode) throw Error('Process exited: ' + child.spawnfile);
    }
    const value = await fn();
    if (value) return value;
    await delay(60);
  }
  throw Error('Timeout: ' + label);
}
async function serves() {
  try { return (await fetch(base, { signal: AbortSignal.timeout(900) })).ok; } catch { return false; }
}
function startProjectServer() {
  launch(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' } });
}
async function connect() {
  if (args['existing-server']) assert(await serves(), 'Existing server unavailable');
  else if (args['start-server']) {
    assert(!await serves(), 'Use --existing-server on an occupied port');
    startProjectServer();
  } else if (!await serves()) {
    startProjectServer();
  }
  await until('HTTP server (current build required)', serves);
  profile = await mkdtemp(join(tmpdir(), 'scienceall-body-'));
  const chrome = args.chrome || process.env.CHROME_PATH || (process.platform === 'win32'
    ? join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe')
    : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  launch(chrome, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', 'about:blank']);
  const debug = await until('Chrome debugger', async () => {
    try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]; } catch { return false; }
  });
  const targets = await (await fetch('http://127.0.0.1:' + debug + '/json/list')).json();
  socket = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open', { signal: AbortSignal.timeout(8000) });
  socket.onmessage = ({ data }) => {
    const { method, params, id, result, error } = JSON.parse(data);
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
    if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push([params.entry.text, params.entry.url].filter(Boolean).join(' '));
    if (method === 'Network.responseReceived' && params.response.status >= 400)
      errors.push('HTTP ' + params.response.status + ' ' + params.response.url);
    if (method === 'Network.requestWillBeSent') requests.set(params.requestId, params.request.url);
    if (method === 'Network.loadingFailed' && !params.canceled)
      errors.push(params.errorText + ' ' + requests.get(params.requestId));
    if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') requests.delete(params.requestId);
    if (id) pending.get(id)?.(result, error);
  };
  for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable']) await send(method);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
}
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 15000);
    pending.set(id, (result, error) => {
      clearTimeout(timer); pending.delete(id);
      if (error) reject(Error(error.message)); else resolve(result);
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
async function navigate(hash) {
  await read((h) => { location.hash = h; }, hash);
}
async function mouse(type, p, button = 'left', buttons = 1) {
  await send('Input.dispatchMouseEvent', {
    type, x: p.x, y: p.y, button, buttons,
    clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0,
  });
}
async function clickCenter(selector, label) {
  const p = await until('button ' + (label || selector), () => read((sel, txt) => {
    const el = [...document.querySelectorAll(sel)].find((e) => !txt || e.textContent.trim() === txt);
    if (!el || el.disabled) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return r.width && r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, selector, label ?? ''));
  await mouse('mousePressed', p, 'left', 1);
  await mouse('mouseReleased', p, 'left', 0);
  await delay(80);
}
async function sceneRect() {
  return until('body-scene rect', () => read(() => {
    const el = document.querySelector('.body-scene');
    if (!el || el.hidden) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return r.width && r.height ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  }));
}
async function partCenter(part) {
  return until('part ' + part, () => read((id) => {
    const el = document.querySelector(`.body-scene svg [data-part="${id}"]`);
    if (!el) return null;
    el.closest('.body-scene').scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width, height: r.height } : null;
  }, part));
}
async function dragPart(part, dxSvg, dySvg, { steps = 10, holdMs = 0, release = true } = {}) {
  const sr = await sceneRect();
  const c = await partCenter(part);
  const dx = dxSvg * (sr.width / 480);
  const dy = dySvg * (sr.height / 340);
  const end = {
    x: Math.max(sr.left + 4, Math.min(sr.left + sr.width - 4, c.x + dx)),
    y: Math.max(sr.top + 4, Math.min(sr.top + sr.height - 4, c.y + dy)),
  };
  lastDrag = { part, start: { x: c.x, y: c.y }, end, dxSvg, dySvg };
  await mouse('mouseMoved', c, 'none', 0);
  await mouse('mousePressed', c, 'left', 1);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await mouse('mouseMoved', { x: c.x + (end.x - c.x) * t, y: c.y + (end.y - c.y) * t }, 'left', 1);
    await delay(25);
  }
  if (holdMs > 0) await delay(holdMs);
  if (release) await mouse('mouseReleased', end, 'left', 0);
  await delay(60);
  return end;
}
async function clickPart(part) {
  const c = await partCenter(part);
  lastDrag = { part, click: { x: c.x, y: c.y } };
  await mouse('mouseMoved', c, 'none', 0);
  await mouse('mousePressed', c, 'left', 1);
  await delay(40);
  await mouse('mouseReleased', c, 'left', 0);
  await delay(80);
}
const live = () => read(() => document.querySelector('.body-live')?.textContent?.trim() ?? null);
const statusText = () => read(() => document.querySelector('.body-lab [role="status"]')?.textContent?.trim() ?? '');
const logEntries = () => read(() => [...document.querySelectorAll('.body-lab .air-scale-log li')].map((li) => li.textContent.trim()));
const submitDisabled = () => read(() => !!document.querySelector('form button[type="submit"]')?.disabled);
const recordDisabled = () => read(() => {
  const b = [...document.querySelectorAll('.body-actions button')].find((e) => e.textContent.trim() === '결과 기록');
  return !b || b.disabled;
});

async function ready() {
  await until('body scene ready', () => read(() => {
    const s = document.querySelector('.body-scene');
    return s && !s.hidden && !!s.querySelector('svg [data-part]') && !!document.querySelector('.body-live');
  }), 25000);
  await delay(200);
}
async function prepareSaved(note) {
  await clickCenter('.answer-options label:nth-child(2)');
  await clickCenter('.reason-field textarea');
  await send('Input.insertText', { text: note });
  if (!(await read(() => document.querySelector('.tool-drawer')?.open))) await clickCenter('.tool-drawer summary');
  const pressed = await read(() => {
    const b = [...document.querySelectorAll('.tool-picker button')].find((e) => e.textContent.trim() === '관찰 수첩');
    return b?.getAttribute('aria-pressed');
  });
  if (pressed !== 'true') await clickCenter('.tool-picker button', '관찰 수첩');
  await clickCenter('.tool-drawer button', '이 관찰 수첩에 담기');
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
  await clickCenter('a[href="#collection"]');
  return until('notebook entry ' + note, () => read((text) =>
    [...document.querySelectorAll('.notebook-list li span')].map((e) => e.textContent).find((t) => t.endsWith(' · ' + text)) ?? null, note), 10000);
}

async function seedNotebookTool() {
  const owner = units.find((u) => u.id !== unit && u.quests.some((q) => q.reward === 'notebook'));
  const key = questKey(owner, owner.quests.find((q) => q.reward === 'notebook'));
  await send('Page.navigate', { url: base + '/#home' });
  await until('student profile', () => read(() => !!document.querySelector('#main-content h1')));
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
  await until('loaded profile', () => read(() => document.readyState === 'complete' && !!document.querySelector('#main-content h1')));
}

async function waitRecordReady() {
  await until('record button enabled', async () => !(await recordDisabled()), 25000);
}

async function runCounterexample(q) {
  if (q === 'muscles') {
    await dragPart('load', 80, 0);
    await dragPart('굽힘', 0, -90);
    assert(await recordDisabled(), 'muscles: moved load should keep record disabled');
  } else if (q === 'digestion') {
    await dragPart('bag', 200, 0);
    await until('cup appears', () => partCenter('cup').catch(() => null), 15000);
    await dragPart('cup', 0, 90);
    await until('spill > 0', async () => /흘림 [1-9]\d*\.\d mL|흘림 0\.[1-9] mL/.test((await live()) ?? ''), 10000);
    assert(await recordDisabled(), 'digestion: spill should keep record disabled');
  } else if (q === 'breathing') {
    await dragPart('membrane', 0, 35);
    await dragPart('vent', 45, 0);
    await until('breathing dirty status', async () => (await statusText()).includes('자유 탐색'), 10000);
    assert(await recordDisabled(), 'breathing: mid-pull vent change should keep record disabled');
  } else if (q === 'circulation') {
    await dragPart('pump', 0, 25);
    await clickPart('valve');
    await until('circulation dirty status', async () => (await statusText()).includes('자유 탐색'), 10000);
    assert(await recordDisabled(), 'circulation: mid-stroke valve toggle should keep record disabled');
  } else if (q === 'excretion') {
    await dragPart('tap', 0, 33);
    await delay(1200);
    assert(await recordDisabled(), 'excretion: half-open tap should keep record disabled');
  }
  assert(await submitDisabled(), q + ': submission should stay locked after counterexample');
  const obs = { reading: await live(), status: await statusText(), log: await logEntries(), submissionLocked: await submitDisabled() };
  await clickCenter('.body-actions button', '이번 관찰 다시');
  await delay(120);
  return obs;
}

async function runNormal(q) {
  if (q === 'muscles') {
    // Condition 1: 굽힘 full pull
    await dragPart('굽힘', 0, -90);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
    // Condition 2: 폄 full pull
    await dragPart('폄', 0, -90);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
  } else if (q === 'digestion') {
    // Condition 0: whole biscuit (no pestle)
    await dragPart('bag', 200, 0);
    await until('cup phase 0', () => partCenter('cup').catch(() => null), 15000);
    await dragPart('cup', 240, 0);
    await dragPart('cup', 0, 100);
    await until('water poured 0', async () => (await live())?.includes('물컵 0.0 /'), 15000);
    await dragPart('sock', 55, 0, { holdMs: 2200 });
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
    // Condition 1: crushed biscuit (>= 1 g fine)
    await dragPart('pestle', 0, 65, { release: false });
    const sr = await sceneRect();
    const p = lastDrag.end;
    for (const dx of [-55, 55, -45, 45]) {
      await mouse('mouseMoved', { x: Math.max(sr.left + 8, Math.min(sr.left + sr.width - 8, p.x + dx * (sr.width / 480))), y: p.y }, 'left', 1);
      await delay(50);
    }
    await mouse('mouseReleased', p, 'left', 0);
    await until('crushed >= 1 g', async () => {
      const m = /가루 (\d+\.\d) g/.exec((await live()) ?? '');
      return m && Number(m[1]) >= 1;
    }, 10000);
    await dragPart('bag', 200, 0);
    await until('cup phase 1', () => partCenter('cup').catch(() => null), 15000);
    await dragPart('cup', 240, 0);
    await dragPart('cup', 0, 100);
    await until('water poured 1', async () => (await live())?.includes('물컵 0.0 /'), 15000);
    await dragPart('sock', 55, 0, { holdMs: 2200 });
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
  } else if (q === 'breathing') {
    // Condition 0: vent closed (0), membrane pulled down fully
    await dragPart('membrane', 0, 70);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
    // Condition 1: vent open (1), membrane pulled down fully
    await dragPart('vent', 60, 0);
    await dragPart('membrane', 0, 70);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
  } else if (q === 'circulation') {
    // Condition 0: valve closed, pump full stroke & release
    await dragPart('pump', 0, 60);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
    // Condition 1: valve open, pump full stroke & release
    await clickPart('valve');
    await dragPart('pump', 0, 60);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
  } else if (q === 'excretion') {
    // Condition 0: water 5 to blood, water 2+1 & waste to urine
    await dragPart('tap', 0, 95);
    await until('12 beads caught 0', () => partCenter('포도당 2').catch(() => null), 20000);
    await dragPart('포도당 2', -200, 0);
    await dragPart('물 5', -200, 0);
    await dragPart('물 2', 200, 0);
    await dragPart('물 1', 200, 0);
    await dragPart('노폐물 2', 200, 0);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
    // Condition 1: water 5+2=7 to blood, water 1 & waste to urine
    await dragPart('tap', 0, 95);
    await until('12 beads caught 1', () => partCenter('포도당 2').catch(() => null), 20000);
    await dragPart('포도당 2', -200, 0);
    await dragPart('물 5', -200, 0);
    await dragPart('물 2', -200, 0);
    await dragPart('물 1', 200, 0);
    await dragPart('노폐물 2', 200, 0);
    await waitRecordReady();
    await clickCenter('.body-actions button', '결과 기록');
  }
  await until('submission unlocked', async () => !(await submitDisabled()), 10000);
  const reading = await live();
  const log = await logEntries();
  assert(!reading?.includes('-0.0') && log.every((line) => !line.includes('-0.0')), 'Signed zero -0.0 found in display');
  return { reading, log };
}

async function checkAnatomyAndZoom() {
  // Check zoom + '이번 관찰 다시' preserves logged observations and resets zoom
  const sr = await sceneRect();
  await send('Input.dispatchMouseEvent', {
    type: 'mouseWheel', x: sr.left + sr.width / 2, y: sr.top + sr.height / 2, deltaX: 0, deltaY: -240,
  });
  await delay(100);
  const zoomed = await read(() => document.querySelector('.body-scene canvas')?.style.transform ?? '');
  assert(zoomed.includes('scale(') && !zoomed.includes('scale(1)'), 'Wheel did not zoom body scene: ' + zoomed);
  await clickCenter('.body-actions button', '이번 관찰 다시');
  await delay(100);
  const restored = await read(() => document.querySelector('.body-scene canvas')?.style.transform ?? '');
  assert(restored.includes('scale(1)'), 'Trial reset did not restore zoom: ' + restored);
  const logsAfterZoom = await logEntries();
  assert(logsAfterZoom.every((t) => t !== '관찰 전'), 'Trial reset erased saved observations');

  // Switch to 인체 모형 tab and back
  await clickCenter('.body-tabs button', '인체 모형');
  await until('anatomy ready', () => read(() => document.querySelector('.anatomy-stage canvas')?.dataset.load === 'ready'), 20000);
  await clickCenter('.body-tabs button', '실험 도구');
  await ready();
  const logsAfterTab = await logEntries();
  assert.deepEqual(logsAfterTab, logsAfterZoom, 'Tab switch altered saved observations');
  return { zoomed, restored, anatomyLoaded: true };
}

const reports = [];
try {
  await connect();
  await seedNotebookTool();
  for (const q of quests) {
    const startErr = errors.length;
    const report = { activity: q, status: 'FAIL', observations: {}, errors: [] };
    lastDrag = null;
    try {
      const note = '우리 몸 QA ' + q;
      await navigate('quest/' + unit + '/' + q);
      await ready();
      await prepareSaved(note);
      await checkSaved(note);
      report.observations.counterexample = await runCounterexample(q);
      report.observations.normal = await runNormal(q);
      report.observations.viewAndAnatomy = await checkAnatomyAndZoom();

      // Full experiment reset ('실험 초기화')
      await clickCenter('button[aria-label="실험 초기화"]');
      await until('observations cleared after reset', async () => (await logEntries()).every((t) => t === '관찰 전'), 10000);
      await ready();
      assert(await submitDisabled(), 'Reset did not re-lock submission');
      report.observations.reset = { log: await logEntries(), submissionLocked: true };
      report.observations.preserved = await checkSaved(note);
      report.observations.notebook = await checkNotebook(note);

      // Retry
      await navigate('quest/' + unit + '/' + q);
      await ready();
      await checkSaved(note);
      report.observations.retry = await runNormal(q);
      report.observations.retryNotebook = await checkNotebook(note);
      report.status = 'PASS';
    } catch (e) {
      report.failure = e.message;
      report.lastDrag = lastDrag;
      report.observations.lastReading = await live().catch(() => null);
      report.observations.lastStatus = await statusText().catch(() => null);
      report.observations.lastLog = await logEntries().catch(() => null);
    } finally {
      report.errors = errors.slice(startErr);
      if (report.errors.length) report.status = 'FAIL';
      reports.push(report);
    }
  }
} catch (e) {
  for (const q of quests.slice(reports.length)) {
    reports.push({ activity: q, status: 'FAIL', failure: e.message, observations: { lastReading: null }, errors: [...errors] });
  }
} finally {
  if (socket?.readyState === 1) await send('Browser.close').catch(() => {});
  socket?.close();
  for (const child of children.reverse()) {
    if (child.exitCode === null && !child.signalCode && child.pid) {
      const exited = once(child, 'exit', { signal: AbortSignal.timeout(4000) }).catch(() => {});
      child.kill();
      await exited;
    }
  }
  if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch((e) => {
    process.exitCode = 1; console.error(e.message);
  });
}
for (const report of reports) {
  console.log(JSON.stringify(report));
  console.log(report.activity + ' ' + report.status + ' · ' + (report.failure ?? (report.errors[0] || '정상·반례·복구 검사, 오류 0건')));
}
const passed = reports.filter((r) => r.status === 'PASS').length;
console.log(unit + ' · ' + passed + '/' + quests.length + ' PASS · 콘솔/네트워크 오류 ' + errors.length + '건');
if (passed !== quests.length || errors.length) process.exitCode = 1;
