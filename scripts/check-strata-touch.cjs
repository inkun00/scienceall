/* Run from the repository root with node scripts/check-strata-touch.cjs [quest ...].
 * PLAYWRIGHT_MODULE and CHROME_PATH can point to external installations.
 * Vite adds read-only probes in memory. All 3D actions enter via Chrome touch events.
 */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// Injected in mount() so screen coordinates track the camera and the actual grab offset.
function observe() {
  function project(point) {
    const rect = canvas.getBoundingClientRect();
    const q = point.clone().project(bench.camera);
    return { x: rect.left + (1 + q.x) * rect.width / 2, y: rect.top + (1 - q.y) * rect.height / 2 };
  }
  window.strata = {
    state: () => state,
    held: () => held,
    scale: () => project(new THREE.Vector3(1,0,0)).x - project(new THREE.Vector3()).x,
    clayDented() {
      const vertices = node('Clay').geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const y = vertices.getY(i);
        if (y > 0 && y < .499) return true;
      }
      return false;
    },
    pick(id) {
      const center = new THREE.Box3().setFromObject(node(id)).getCenter(new THREE.Vector3());
      const start = project(center);
      const rect = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      // Lenses and handles can have open centers. Prefer an off-center grip.
      for (const d of [5, 2, 0, 10, 15, 20, 30, 40]) {
        for (const [dx,dy] of [[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d]]) {
          const x = start.x + dx, y = start.y + dy;
          if (document.elementFromPoint(x, y) !== canvas) continue;
          ray.setFromCamera({ x: (x - rect.left) * 2 / rect.width - 1,
            y: 1 - (y - rect.top) * 2 / rect.height }, bench.camera);
          if (ray.intersectObjects(targets, false)[0]?.object.userData.part === id) return { x, y };
        }
      }
      throw Error('No touch target for ' + id + ' near ' + JSON.stringify(start));
    },
    aim(point) {
      return project(typeof point === 'number'
        ? target.clone().setY(point).sub(offset)
        : new THREE.Vector3(point[0] - offset.x, -plane.constant, point[1] - offset.z));
    },
  };
}

const tests = {
  async deposition({ page, grab, move, end, drop, state, reset }) {
    const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 });
    await grab('Cup2');
    await move([.75, -.28]);
    await wait(() => window.strata.state().spilled[2] > 0);
    await move([.75, .20]);
    const upright = (await state()).remaining[2];
    await page.waitForTimeout(450); // More than two bundles at the maximum flow rate.
    assert.equal((await state()).remaining[2], upright);
    await end(true);
    const spill = await state();
    assert.equal(spill.remaining[2] + spill.spilled[2], 20);
    assert.equal(spill.layers.length, 0);
    assert.equal(spill.sinking.length, 0);
    await reset.tap();
    async function speed(n) {
      await page.getByRole('button', { name: n + '배', exact: true }).tap();
      assert.equal((await state()).speed, n);
    }
    await speed(600);
    // Try a different pouring order and keep the two fast materials separate.
    for (const i of [1,0,2]) {
      if (i === 2) await speed(1);
      await grab('Cup' + i);
      await move([0, -.28]);
      await wait(i => window.strata.state().remaining[i] <= 16, i);
      await end(i === 0);
      const remaining = (await state()).remaining[i];
      assert.ok(remaining > 0, 'Expect a partial pour');
      if (i === 2) {
        assert.equal((await state()).sinking.length + remaining, 20);
        await grab('Press', true);
        await end();
        await speed(600);
      }
      await wait(() => !window.strata.state().sinking.length);
      const s = await state();
      assert.equal(s.remaining[i], remaining);
      assert.equal(s.spilled[i], 0);
      const deposited = s.layers.filter(layer => layer.i === i).reduce((n, layer) => n + layer.n, 0);
      assert.equal(deposited + remaining, 20);
      assert.ok(s.entries[i]);
    }
    const settled = await state();
    assert.deepEqual([...new Set(settled.layers.map(layer => layer.i))], [1,0,2]);
    await drop('Press', .08, true);
    assert.deepEqual((await state()).layers, settled.layers);
    assert.equal((await state()).ready, false);
    await drop('Press', .08);
    const total = s => s.layers.reduce((sum, layer) => sum + layer.height, 0);
    assert.ok(total(await state()) < total(settled));
    const packed = await state();
    assert.equal(packed.ready, true);
    await grab('Cup0');
    await move([0, -.28]);
    await wait(n => window.strata.state().remaining[0] < n, packed.remaining[0]);
    await end();
    await wait(() => !window.strata.state().sinking.length);
    assert.equal((await state()).ready, false);
    assert.deepEqual((await state()).layers.slice(0, -1), packed.layers);
    await drop('Press', .08);
  },

  async layers({ drop, state, initial, page, cdp }) {
    await page.getByRole('button', { name: '눈높이에서 보기' }).tap();
    await page.getByRole('button', { name: '가로 보기', exact: true }).tap();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(400); // Allow the landscape resize animation to finish.
    const box = await page.locator('.air-scale-surface canvas').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const scale = () => page.evaluate(() => window.strata.scale());
    const before = await scale();
    for (const d of [80,85,90,95,100,0]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: !d ? 'touchEnd' : d === 80 ? 'touchStart' : 'touchMove',
        touchPoints: d ? [{ id: 1, x: x-d, y }, { id: 2, x: x+d, y }] : [],
      });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    assert.ok((await scale()) / before > 1.1, 'Pinch enlarged the model');
    await drop('Ruler', .57, true);
    assert.deepEqual(await state(), initial);
    await drop('Ruler', .30);
    assert.deepEqual((await state()).entries, initial.entries);
    for (const [i, y] of [.56, .42, .20].entries()) {
      await drop('Ruler', y);
      const s = await state();
      assert.ok(Math.abs(s.measured[i] - y) < .004);
      assert.ok(s.entries[i].includes(Number(((.76 - s.measured[i]) * 100).toFixed(1)) + ' cm'));
    }
  },

  async grains({ drop, state, initial }) {
    await drop('Tag0', [-.84, .045]);
    assert.deepEqual(await state(), initial);
    await drop('Lens', [-.84, -.25], true);
    assert.deepEqual(await state(), initial);
    for (const [i, x] of [-.84, 0, .84].entries()) {
      await drop('Lens', [x, -.25]);
      const seen = await state();
      assert.ok(seen.seen[i]);
      if (!i) {
        await drop('Tag1', [x, .045]);
        assert.deepEqual(await state(), seen);
        await drop('Tag0', [x, .045], true);
        assert.deepEqual(await state(), seen);
      }
      await drop('Tag' + i, [x, .045]);
      assert.ok((await state()).entries[i].includes(['이암', '사암', '역암'][i]));
    }
  },

  async mold({ drop, state, initial, page }) {
    const dent = () => page.evaluate(() => window.strata.clayDented());
    assert.equal(await dent(), false);
    await drop('Cover', [0, -.20]);
    assert.deepEqual(await state(), initial);
    await drop('Shell', [0, -.12], true);
    assert.deepEqual(await state(), initial);
    await drop('Shell', [0, -.12]);
    assert.ok((await state()).aligned);
    for (const [stage, id, where] of [[1,'Shell',.23], [2,'Shell',.50], [3,'Cover',[0,-.20]]]) {
      const before = await state();
      assert.equal(before.stage, stage - 1);
      await drop(id, where, true);
      assert.deepEqual(await state(), before);
      assert.equal(await dent(), stage > 1);
      await drop(id, where);
      assert.equal((await state()).stage, stage);
      assert.equal(await dent(), true);
    }
  },

  async clues({ grab, move, end, state, initial, page }) {
    const choices = page.locator('.air-scale-lab select');
    async function sweep(x, cancel) {
      await grab('Brush');
      for (const dx of [-.30,.30,-.30,.30]) await move([x + dx,-.13]);
      await end(cancel);
    }
    await sweep(-.89, true);
    assert.deepEqual(await state(), initial);
    const answers = ['바다나 그 주변', '습한 육지', '발자국이 남을 만큼 무른 땅'];
    for (const [i, x] of [-.89, 0, .89].entries()) {
      const choice = choices.nth(i);
      assert.ok(await choice.isDisabled());
      await sweep(x);
      assert.equal((await state()).dust[i], 1);
      // Chrome's native option popup is outside the canvas.
      await choice.selectOption(answers[(i + 1) % 3]);
      assert.equal((await state()).entries[i], '');
      await choice.selectOption(answers[i]);
      assert.equal((await state()).entries[i], answers[i]);
    }
  },
};

async function check(context, origin, quest) {
  const page = await context.newPage();
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/#quest/g5-1-strata/' + quest);
    const reset = page.getByRole('button', { name: '기구·기록 초기화', exact: true });
    await reset.waitFor();
    const canvas = page.locator('.air-scale-surface canvas');
    const cdp = await context.newCDPSession(page);
    const touch = async (type, point) => {
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    };
    const state = () => page.evaluate(() => window.strata.state());
    const initial = await state();
    assert.equal(initial.ready, false);
    const grab = async (id, locked = false) => {
      await canvas.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await touch('touchStart', await page.evaluate(id => window.strata.pick(id), id));
      assert.equal(await page.evaluate(() => window.strata.held()), locked ? null : id);
    };
    const move = async point => touch('touchMove', await page.evaluate(p => window.strata.aim(p), point));
    const end = async cancel => {
      await touch(cancel ? 'touchCancel' : 'touchEnd');
      assert.equal(await page.evaluate(() => window.strata.held()), null);
    };
    const drop = async (id, point, cancel) => {
      await grab(id);
      await move(point);
      await end(cancel);
    };
    await tests[quest]({ page, cdp, grab, move, end, drop, state, initial, reset });
    const complete = await state();
    assert.equal(complete.ready, true);
    await page.reload();
    await reset.waitFor();
    assert.deepEqual(await state(), complete, 'Restored after reload');
    await reset.tap();
    assert.deepEqual(await state(), initial);
    assert.deepEqual(errors, []);
    console.log('PASS', quest);
  } finally {
    await page.close();
  }
}

async function main() {
  const quests = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(tests);
  for (const quest of quests) assert.ok(Object.hasOwn(tests, quest), 'Unknown quest ' + quest);
  const { createServer } = await import('vite');
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false },
    plugins: [{
      name: 'strata-touch-test', enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/g5Term1AUnit3dRuntime.js')) return;
        const marker = 'reset(options.initialValue);';
        assert.ok(source.includes(marker), 'Update strata observation point');
        return source.replace(marker, marker + '\n(' + observe.toString() + ')();');
      },
    }],
  });
  let browser;
  try {
    await server.listen();
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    console.log('Chrome', browser.version(), '390 × 844, touch enabled');
    const context = await browser.newContext({
      serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { configured: false } });
      return route.continue();
    });
    for (const quest of quests) {
      try { await check(context, origin, quest); }
      catch (err) { console.error('FAIL', quest, err); process.exitCode = 1; }
    }
  } finally {
    await browser?.close();
    await server.close();
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
