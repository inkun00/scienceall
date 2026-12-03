const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dist = process.argv[2] ?? 'dist';
const origin = 'http://127.0.0.1:4174';

function savedState(seed) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('scienceall');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('progress', seed ? 'readwrite' : 'readonly');
      const store = tx.objectStore('progress');
      const progress = seed ? store.put(seed, 'student') : store.get('student');
      tx.oncomplete = () => { db.close(); resolve(progress.result); };
      tx.onerror = () => reject(tx.error);
    };
  });
}

async function main() {
  const { units } = await import(pathToFileURL(path.resolve('app/content/index.js')));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 }, serviceWorkers: 'block', hasTouch: true });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const file = path.join(dist, url.pathname === '/' ? '/index.html' : url.pathname);
      if (url.pathname === '/api/status') return route.fulfill({ json: { configured: false } });
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
      return route.fulfill({ status: 404, body: 'Not found' });
    });
    const page = await context.newPage();
    const failures = [];
    page.on('pageerror', (err) => failures.push([page.url(), err.message]));
    page.setDefaultTimeout(8000);
    const reset = page.getByRole('button', { name: '실험 초기화', exact: true });
    await page.goto(origin + '/#lab/free');
    await reset.waitFor();
    const answers = { 'placeholder/step': { stage: 'confirmed', evidence: ['test'] } };
    const progress = {
      records: answers,
      notebook: [{ id: '1', text: 'observation' }],
      activities: { 'records/free': { trials: { length: 1 }, tools: ['notebook'] } },
    };
    await page.evaluate(savedState, progress);
    await page.reload();
    await page.getByRole('alert').waitFor();
    await reset.click();
    await page.locator('.lab-vessel').waitFor();
    const fresh = await page.evaluate(savedState);
    assert.ok(fresh.activities['records/free'].experimentRunId);
    assert.deepEqual(fresh.activities['records/free'].tools, ['notebook']);
    assert.equal(fresh.activities['records/free'].trials?.length ?? 0, 0);
    assert.deepEqual(fresh.records, answers);
    assert.deepEqual(fresh.notebook, progress.notebook);

    await page.getByRole('button', { name: '실험 화면 최대화', exact: true }).click();
    await page.locator('.workbench.is-maximized [data-focused-stage]').waitFor();
    const earlier = await page.locator('.lab-vessel').elementHandle();
    const dims = await reset.boundingBox();
    assert.ok(dims.x >= 0 && dims.x + dims.width <= 320);
    await reset.click();
    assert.ok(!await earlier.evaluate((node) => node.isConnected));
    await page.locator('.workbench.is-maximized [data-focused-stage]').waitFor();
    await page.getByRole('button', { name: '조작·기록', exact: true }).click();
    const restored = await reset.boundingBox();
    assert.ok(restored.x >= 0 && restored.x + restored.width <= 320);
    await page.getByRole('button', { name: '원래 크기로', exact: true }).click();
    await page.goto(origin + '/#lab/free/water-bench');
    await page.locator('.water-ice-mix').waitFor();
    await reset.click();
    await page.locator('.water-ice-mix').waitFor();
    console.log('free rigs, malformed saved data, fullscreen remount, answers & notebook OK');

    let count = 0;
    for (const unit of units) {
      for (const quest of unit.quests) {
        await page.goto(origin + '/#quest/' + unit.id + '/' + quest.id);
        await page.getByRole('heading', { name: quest.title, exact: true }).first().waitFor();
        assert.equal(await reset.count(), 1, unit.id + '/' + quest.id);
        await reset.click();
        if (await page.getByRole('alert').count()) failures.push([unit.id, quest.id, 'alert']);
        assert.equal(await page.locator('.workbench input[type=range]').count(), 0, unit.id + '/' + quest.id);
        count++;
      }
      console.log(unit.id, count);
    }
    const saved = await page.evaluate(savedState);
    assert.ok(Object.values(saved.activities).filter((value) => value.experimentRunId).length >= count + 1);
    assert.deepEqual(saved.records, answers);
    assert.deepEqual(failures, []);
    console.log('Reset succeeded through all quest routes: ' + count);
    await page.setViewportSize({ width: 1024, height: 960 });
    await page.goto(origin + '/#quest/g5-2-heat/thermometer');
    await reset.click();
    const stage = page.locator('.upper-lab-stage');
    await stage.scrollIntoViewIfNeeded();
    const probe = page.locator('[data-part="probe"]');
    const board = await stage.boundingBox();
    async function dragProbe(x, y) {
      const grip = await probe.boundingBox();
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
      await page.mouse.down();
      await page.mouse.move(board.x + board.width * x / 100, board.y + board.height * y / 100);
      await page.mouse.up();
    }
    const read = () => page.evaluate(() => ({
      time: performance.now(),
      temp: parseFloat(document.querySelectorAll('.upper-lab-measure > dl dd')[1].textContent),
      medium: document.querySelector('.upper-lab-measure > dl dd').textContent,
    }));
    await dragProbe(77, 44);
    await page.waitForTimeout(800);
    const before = await read();
    assert.equal(before.medium, '따뜻한 물');
    // Compare an actual wall-clock interval with the instrument's T90.
    await page.waitForTimeout(14500);
    const after = await read();
    const seconds = (after.time - before.time) / 1000;
    const expected = 49 + (before.temp - 49) * 10 ** (-seconds / 14.5);
    assert.ok(Math.abs(after.temp - expected) < .35, JSON.stringify({ before, after, expected }));
    await dragProbe(77, 18);
    const lifted = await read();
    assert.equal(lifted.medium, '공기 중');
    assert.ok(Math.abs(lifted.temp - after.temp) < .6);
    await reset.click();
    assert.equal((await read()).temp, 23);
    console.log({ seconds, measured: after.temp, expected, lifted: lifted.temp });
    await page.goto(origin + '/#quest/g5-1-strata/deposition');
    const cup = page.locator('[data-part="gravel"]');
    await cup.scrollIntoViewIfNeeded();
    const pos = await stage.boundingBox();
    const local = (id, x, y) => ({ id, x: pos.x + x * pos.width / 100, y: pos.y + y * pos.height / 100 });
    const cdp = await context.newCDPSession(page);
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const center = local(1, 66, 26);
    await touch('touchStart', local(1, 14, 22));
    await touch('touchMove', center);
    await touch('touchStart', center, local(2, 82, 26));
    await touch('touchMove', center, local(2, 66, 58));
    await touch('touchEnd');
    await cdp.detach();
    assert.ok(Math.abs(Number(await cup.getAttribute('data-rotation')) - 90) < 3);
    await page.waitForFunction(() => document.querySelectorAll('.upper-lab-measure > dl dd')[3].textContent.includes('1'));
    await reset.click();
    assert.equal(Number(await cup.getAttribute('data-rotation')), 0);
    await cup.scrollIntoViewIfNeeded();
    const rect = await cup.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.wheel(0, 800);
    await page.waitForFunction(() => Number(document.querySelector('[data-part=gravel]').dataset.rotation) > 90);
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelectorAll('.upper-lab-measure > dl dd')[2].textContent.includes('/ 20'));
    await reset.click();
    assert.match(await page.locator('.upper-lab-measure > dl dd').nth(2).innerText(), /0 \/ 0/);
    console.log('Two-finger pouring, spilling an entire cup with mouse rotation and refilling by reset OK');
    await page.goto(origin + '/#quest/g4-2-night-sky/moon-surface');
    const holder = page.locator('[data-grip="holder"]');
    await holder.scrollIntoViewIfNeeded();
    const lab = page.locator('.g4-direct-board svg');
    const box = await lab.boundingBox();
    await page.mouse.move(box.x + box.width * .61, box.y + box.height * .185);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .54, box.y + box.height * .31);
    await page.evaluate(() => {
      const rows = document.querySelectorAll('.story-readings dd');
      window.fallResult = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('No visible impact')), 4000);
        window.addEventListener('pointerup', () => {
          const start = performance.now();
          const watch = new MutationObserver(() => {
            if (parseFloat(rows[2].textContent) <= 0) return;
            watch.disconnect();
            clearTimeout(timer);
            resolve({ seconds: (performance.now()-start)/1000, height: parseFloat(rows[0].textContent) });
          });
          watch.observe(rows[2], { subtree: true, childList: true, characterData: true });
        }, { once: true, capture: true });
      });
    });
    await page.mouse.up();
    const fall = await page.evaluate(() => window.fallResult);
    const predicted = Math.sqrt(2 * fall.height / 1.62);
    assert.ok(Math.abs(fall.height - 1) < .02);
    assert.ok(Math.abs(fall.seconds - predicted) < .15, JSON.stringify(fall));
    console.log('Lunar free fall', fall, { predicted });
    assert.deepEqual(failures, []);
  } finally { await browser.close(); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
