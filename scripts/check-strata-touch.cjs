/* Run from the repository root with node scripts/check-strata-touch.cjs [quest ...].
 * PLAYWRIGHT_MODULE and CHROME_PATH can point to external installations.
 * Vite adds read-only probes in memory. All 3D actions enter via Chrome touch or mouse events.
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
    cup() {
      const mesh = node(held);
      // Measure the visible GLB rim independently of the physics helper.
      const { x, y, z } = mesh.localToWorld(new THREE.Vector3(.14, .23, 0));
      return { x, y, z, tilt: -mesh.rotation.z * 180 / Math.PI };
    },
    surface: point => project(new THREE.Vector3(...point)),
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
      // Slim handles and the shell ribs may fall between grid points after a pinch.
      const object=node(id);
      const triangles=[];
      object.traverse(mesh=>{
        if(!mesh.isMesh || mesh.userData.part!==id)return;
        const geometry=mesh.geometry, vertices=geometry.attributes.position;
        const count=geometry.index?.count ?? vertices.count;
        for(let i=0;i<count;i+=3){
          const point=new THREE.Vector3();
          for(let j=i;j<i+3;j++)point.add(new THREE.Vector3().fromBufferAttribute(vertices,geometry.index?geometry.index.getX(j):j));
          triangles.push(mesh.localToWorld(point.multiplyScalar(1/3)));
        }
      });
      triangles.sort((a,b)=>a.distanceToSquared(center)-b.distanceToSquared(center));
      for(const candidate of triangles){
        const {x,y}=project(candidate);
        if(document.elementFromPoint(x,y)!==canvas)continue;
        ray.setFromCamera({x:(x-rect.left)*2/rect.width-1,y:1-(y-rect.top)*2/rect.height},bench.camera);
        if(ray.intersectObjects(targets,false)[0]?.object.userData.part===id)return {x,y};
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

// Rapier settles samples over the first frames, including after a reload.
function sameState(actual,expected,message) {
  if(!expected.positions)return assert.deepEqual(actual,expected,message);
  const {positions:observed,...rest}=actual;
  const {positions,...baseline}=expected;
  assert.deepEqual(rest,baseline,message);
  assert.equal(observed.length,positions.length);
  positions.forEach((p,i)=>assert(Math.hypot(...p.map((v,k)=>observed[i][k]-v))<.008,message+' / sample '+i));
}

const tests = {
  async deposition({ page, grab, move, end, touch, state, initial, reset }) {
    const { bedHeight, capacity, cellCenter, cellHeight, classroomSpeed, floorY, maxPourRate, waterY }
      = await import('../app/physics/g5Sediment.js');
    assert.deepEqual(initial.remaining, [60, 60, 60]);
    assert.equal(initial.speed, classroomSpeed);
    const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 });
    const button = name => page.getByRole('button', { name, exact: true });
    async function snapshot(name) {
      if (!process.env.STRATA_SCREENSHOT_DIR) return;
      const path = require('node:path').join(process.env.STRATA_SCREENSHOT_DIR, 'strata-' + name + '.png');
      await page.screenshot({ path, fullPage: true });
    }
    const mass = (stack, i) => stack.reduce((n, p) => n + (p.i === i ? p.n ?? 1 : 0), 0);
    async function inventory() {
      const s = await state();
      const rows = [0,1,2].map(i => {
        const moving = mass(s.sinking, i);
        const settled = mass(s.cells.flat(), i);
        assert.equal(s.spilled[i], mass(s.spills, i));
        assert.equal(s.remaining[i] + moving + settled + s.spilled[i], capacity);
        return [s.remaining[i], moving, settled, s.spilled[i]];
      });
      const values = await page.locator('.strata-inventory tbody td').allTextContents();
      assert.deepEqual(values.map(Number), rows.flat(), 'Inventory matches the tank');
      return s;
    }
    async function speed(n) {
      const control = button(n === classroomSpeed ? '수업용 빠르게' : n + '배');
      await control.tap();
      assert.equal(await control.getAttribute('aria-pressed'), 'true');
      assert.equal((await state()).speed, n);
    }
    // Touch a pile itself even when the hand is parked on another one.
    async function grabPile(i) {
      const s = await state();
      const k = s.cells.reduce((best, stack, j) =>
        mass(stack, i) > mass(s.cells[best], i) ? j : best, 0);
      const { x, z } = cellCenter(k);
      await page.locator('.air-scale-surface canvas').evaluate(el =>
        el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const point = await page.evaluate(p => window.strata.surface(p), [x, floorY + cellHeight(s, k), z]);
      await touch('touchStart', point);
      assert.equal(await page.evaluate(() => window.strata.held()), 'Hand');
      return { x, z };
    }
    assert.match(await page.locator('.air-scale-guide').textContent(), /손/);
    await snapshot('initial');
    await grab('Cup2');
    await move([.75, -.28]);
    await wait(() => window.strata.state().spilled[2] > 0);
    await move([.75, .20]);
    const upright = (await state()).remaining[2];
    assert.ok(upright > 0 && upright < capacity, 'Right the cup during a partial spill');
    await page.waitForTimeout(450); // More than two bundles at the maximum flow rate.
    assert.equal((await state()).remaining[2], upright);
    await end(true);
    const spill = await inventory();
    assert.equal(spill.remaining[2], upright, 'Touch cancel keeps all material already poured');
    assert.ok(spill.spills.every(p => p.n === 1/8));
    assert.deepEqual(spill.cells, initial.cells);
    assert.equal(spill.sinking.length, 0);
    await reset.tap();
    assert.deepEqual(await inventory(), initial);
    await speed(600);

    // Follow the stream across the tank, including a sideways drag after a wheel adjustment.
    const mobile = page.viewportSize();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const mouseTo = ({ x, y }) => page.mouse.move(x, y);
    await page.locator('.air-scale-surface canvas').evaluate(el =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await mouseTo(await page.evaluate(() => window.strata.pick('Cup0')));
    await page.mouse.down();
    assert.equal(await page.evaluate(() => window.strata.held()), 'Cup0');
    async function samplePour(x) {
      await mouseTo(await page.evaluate(x => window.strata.aim([x, -.28]), x));
      const left = await page.evaluate(() => window.strata.state().remaining[0]);
      // At least three new particles must have come out since this move.
      const sample = await wait(({ left, waterY }) => {
        const s = window.strata.state();
        if (s.remaining[0] > left - 3/8 && s.remaining[0]) return false;
        const air = s.sinking.filter(p => p.y > waterY).slice(-3);
        return { rim: window.strata.cup(), air: structuredClone(air) };
      }, { left, waterY });
      const { rim, air } = await sample.jsonValue();
      await sample.dispose();
      assert.equal(air.length, 3, 'A visible stream remains in the air at 600×');
      // Each bundle has eight grains. Air time is independent of the water speed.
      if (rim.tilt > 89.99) {
        assert.ok(Math.abs((air[1].v - air[2].v) / 9.81 - 1/(8 * maxPourRate)) < 1e-5,
          'Free fall still uses real seconds at 600×');
      }
      for (const p of air) {
        assert.equal(p.n, 1/8);
        const startY = p.y + p.v ** 2 / (2 * 9.81);
        assert.ok(Math.hypot(p.x - rim.x, startY - rim.y, p.z - rim.z) < 1e-6,
          'Each particle falls from the current cup rim');
      }
      return rim;
    }
    const first = await samplePour(-.63);
    await page.mouse.wheel(0, -100);
    await wait(tilt => window.strata.cup().tilt < tilt - 5, first.tilt);
    const wheelTilt = await page.evaluate(() => window.strata.cup().tilt);
    const last = await samplePour(.17);
    assert.ok(last.x - first.x > .7, 'Stream follows the moving cup');
    assert.ok(Math.abs(last.tilt - wheelTilt) < 2, 'Sideways drag retains wheel tilt');
    await snapshot('mouse');
    await wait(() => !window.strata.state().remaining[0] && !window.strata.state().sinking.length);
    await page.waitForTimeout(250);
    await page.mouse.up();
    const empty = await inventory();
    assert.equal(mass(empty.cells.flat(), 0), capacity, 'An empty cup stops emitting');
    await page.setViewportSize(mobile);
    await grab('Cup0', true);
    await end();
    await reset.tap();
    await speed(1);
    await speed(classroomSpeed);
    // Pour all three cups into the same corner. Measure wall time including
    // the last grain settling, and frame intervals without copying state per frame.
    for (const i of [2,0,1]) {
      await grab('Cup' + i);
      const timing = await page.evaluateHandle(({ i, capacity }) => {
        const result = {};
        const gaps = [];
        const start = performance.now();
        let previous;
        function frame(now) {
          if (previous !== undefined) gaps.push(now - previous);
          previous = now;
          const s = window.strata.state();
          const elapsed = Math.round(performance.now() - start);
          // Only this cup is moving. Each airborne or sinking grain is 1/8 bundle.
          if (s.remaining[i] + s.spilled[i] + s.sinking.length / 8 < capacity) result.firstMs ??= elapsed;
          if (!s.remaining[i]) result.pourMs ??= elapsed;
          if (s.remaining[i] || s.sinking.length) return requestAnimationFrame(frame);
          gaps.sort((a, b) => a - b);
          Object.assign(result, { totalMs: elapsed,
            frames: gaps.length + 1, p95Ms: Math.round(gaps[Math.floor(gaps.length * .95)]),
            maxMs: Math.round(gaps.at(-1)) });
        }
        requestAnimationFrame(frame);
        return result;
      }, { i, capacity });
      await move([.355, -.475]);
      await wait(t => t.pourMs, timing);
      await end();
      await wait(t => t.totalMs, timing);
      console.log('Corner cup', i, await timing.jsonValue());
      await timing.dispose();
      const s = await inventory();
      assert.equal(s.elapsed, 0);
      assert.ok(s.classroomElapsed > 0);
      assert.equal(mass(s.cells.flat(), i), capacity);
      assert.ok(s.cells.every((_, k) => floorY + cellHeight(s, k) <= waterY));
    }
    await snapshot('corner');
    await reset.tap();
    await speed(600);

    // At full tilt the right lip lands 23 cm from the cup's origin.
    // Sand on the left, gravel on the right, then mud over the gravel.
    for (const i of [1,0,2]) {
      if (i === 2) await speed(1);
      await grab('Cup' + i);
      await move([i === 1 ? -.63 : .17, -.28]);
      await wait(({ i, capacity }) => window.strata.state().remaining[i] <= capacity - 4, { i, capacity });
      await end(i === 0);
      const remaining = (await state()).remaining[i];
      assert.ok(remaining > 0 && remaining <= capacity - 4, 'Release or cancel keeps the partial pour');
      if (i === 2) {
        assert.equal(mass((await inventory()).sinking, i) + remaining, capacity);
        await grab('Hand', true);
        await end();
        await speed(600);
      }
      await wait(() => !window.strata.state().sinking.length);
      const s = await inventory();
      assert.equal(s.remaining[i], remaining);
      assert.equal(s.spilled[i], 0);
      assert.ok(s.entries[i]);
    }
    const settled = await state();
    const right = s => s.cells.filter((_, k) => cellCenter(k).x > .1);
    assert.equal(mass(right(settled).flat(), 1), 0);
    assert.equal(mass(right(settled).flat(), 0), capacity - settled.remaining[0]);
    assert.ok(right(settled).some(stack => stack[0]?.i === 0 && stack.at(-1).i === 2));
    assert.equal(settled.ready, false);

    await button('위에서 보기').tap();
    async function sweep(cancel) {
      const { x, z } = await grabPile(1);
      // Starting a drag slowly should still move loose soil without packing it.
      if (!cancel) await page.waitForTimeout(500);
      for (const d of [.07,.14,.21]) await move([x + d, z + d / 3]);
      const distribution = s => s.cells.map(stack => mass(stack, 1));
      assert.notDeepEqual(distribution(await state()), distribution(settled), 'Sand moves under the hand');
      await end(cancel);
    }
    await sweep(true);
    assert.deepEqual(await inventory(), settled, 'Cancel restores the pile and hand');
    await sweep(false);
    const swept = await inventory();
    assert.equal(swept.comparison.kind, 'sweep');
    assert.match(await page.locator('.strata-compare').innerText(), /밀기/);
    assert.notDeepEqual(swept.cells, settled.cells);
    assert.deepEqual(right(swept), right(settled), 'Distant pile is undisturbed');
    assert.ok(Math.abs(bedHeight(swept) - bedHeight(settled)) < 1e-9, 'Sweep preserves volume');
    assert.equal(swept.ready, false);

    async function tamp(cancel, usePalm = false) {
      const before = bedHeight(await state());
      if (usePalm) await grab('Hand');
      else await grabPile(2);
      await page.waitForTimeout(850);
      assert.ok(bedHeight(await state()) < before, 'Holding still packs the soil');
      await end(cancel);
    }
    await tamp(true);
    assert.deepEqual(await inventory(), swept, 'Cancel undoes compaction');
    await tamp(false);
    const packed = await inventory();
    assert.equal(packed.ready, false, 'An ungraded pile stays incomplete after tamping');
    assert.equal(packed.comparison.kind, 'tamp');
    assert.match(await page.locator('.strata-compare').innerText(), /다지기/);
    assert.match(await page.locator('.strata-inventory ol').innerText(), /진흙/);
    const bands = await page.locator('.strata-section span').evaluateAll(nodes => nodes.map(el => ({
      color: getComputedStyle(el).backgroundColor, y: el.getBoundingClientRect().top,
    })));
    assert.equal(bands.length, 2, 'Both materials show at the pressed spot');
    assert.notEqual(bands[0].color, bands[1].color);
    assert.ok(bands[0].y > bands[1].y, 'The earlier layer appears below the later one');
    assert.ok((await page.locator('.strata-inventory').innerText()).includes(packed.entries[3]));

    await button('시점 초기화').tap();
    await grab('Cup0');
    await move([.17, -.28]);
    await wait(n => window.strata.state().remaining[0] < n, packed.remaining[0]);
    await end();
    await wait(() => !window.strata.state().sinking.length);
    assert.equal((await inventory()).ready, false);
    await button('위에서 보기').tap();
    await tamp(false, true);
    await inventory();
    await button('시점 초기화').tap();
    await reset.tap();
    for(const i of [0,1,2]) {
      await grab('Cup'+i);
      await move([-.23,-.22]);
      await wait(({i,capacity})=>window.strata.state().remaining[i]<=capacity-3,{i,capacity});
      await end();
      await wait(()=>!window.strata.state().sinking.length);
    }
    await tamp(false,true);
    assert.equal((await inventory()).ready,false,'Ordered deposition alone lacks a mixed trial');
    await grab('Mixer');
    // Pass through the centre cell on each sweep; touchMove does not interpolate.
    for(let pass=0;pass<4;pass++) for(const x of [-.09,0,.09,0]) await move([x,-.22]);
    await end();
    await wait(()=>window.strata.state().sortArrival.length===3 && !window.strata.state().sinking.length);
    assert.deepEqual((await state()).sortArrival,[0,1,2]);
    await tamp(false,true);
    assert.equal((await inventory()).ready,true);
    await speed(1); // The shared reload check must preserve this non-default choice.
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
    await page.getByRole('button',{name:'시점 초기화',exact:true}).tap();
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
    for(const [id,where,field] of [['FoldGrip',[-.80,-.17],'peakFold'],['FaultGrip',.46,'peakFault']]) {
      const before=await state();
      await drop(id,where,true);
      assert.deepEqual(await state(),before);
      await drop(id,where);
      assert.ok((await state())[field]>.10);
    }
  },

  async grains({ page, grab, move, end, drop, state, initial }) {
    await drop('Tag0', [-1.02,.08]);
    sameState(await state(),initial,'Cancelled or rejected action');
    await drop('Lens', [-1.02,-.25], true);
    sameState(await state(),initial,'Cancelled or rejected action');
    for (const [i, x] of [-1.02,-.34,.34].entries()) {
      await drop('Lens', [x, -.25]);
      const seen = await state();
      assert.ok(seen.seen[i]);
      if (!i) {
        await drop('Tag1', [x,.08]);
        sameState(await state(),seen,'Tag did not change a sample');
        await drop('Tag0', [x,.08], true);
        sameState(await state(),seen,'Tag did not change a sample');
      }
      const rub=async cancel=>{
        await grab('RubPad');
        for(const dx of [-.11,.11,-.11,.11]) await move([x+dx,-.25]);
        await end(cancel);
      };
      await rub(true);
      assert.deepEqual((await state()).rub,seen.rub);
      await rub(false);
      assert.ok((await state()).rub[i]>=.10);
      await drop('Tag' + i, [x,.08]);
      assert.ok((await state()).entries[i].includes(['이암', '사암', '역암'][i]));
    }
    await drop('Lens',[1.02,-.25]);
    await drop('Dropper',[1.02,-.25],true);
    assert.deepEqual((await state()).drops,[0,0,0,0]);
    await drop('Dropper',[1.02,-.25]);
    await page.waitForFunction(()=>window.strata.state().entries[3].includes('60 µL'));
    assert.match((await state()).entries[3],/60 µL/);
  },

  async mold({ grab, move, end, drop, state, initial, page }) {
    const dent = () => page.evaluate(() => window.strata.clayDented());
    assert.equal(await dent(), false);
    await drop('Cover', [0, -.20]);
    assert.deepEqual(await state(), initial);
    await drop('Shell', [0, -.12], true);
    assert.deepEqual(await state(), initial);
    await drop('Shell', [0, -.12]);
    assert.ok((await state()).aligned);
    for (const [stage, id, where] of [[1,'Shell',.25],[2,'Shell',.50]]) {
      const before = await state();
      assert.equal(before.stage, stage - 1);
      await drop(id, where, true);
      assert.deepEqual(await state(), before);
      assert.equal(await dent(), stage > 1);
      await drop(id, where);
      assert.equal((await state()).stage, stage);
      assert.equal(await dent(), true);
    }
    await grab('Cover');
    await move([0,-.12]);
    await page.waitForFunction(()=>window.strata.state().stage>=3);
    await end();
    await page.waitForFunction(()=>window.strata.state().stage===4);
    const cured=await state();
    assert.equal(cured.poured,cured.capacity);
    assert.ok(cured.poured>0);
    await drop('Cast',.52,true);
    assert.deepEqual(await state(),cured);
    await drop('Cast',.52);
    assert.equal((await state()).stage,5);
  },

  async clues({ grab, move, end, drop, state, initial }) {
    async function sweep(x, cancel) {
      await grab('Brush');
      for (const dx of [-.30,.30,-.30,.30]) await move([x + dx,-.13]);
      await end(cancel);
    }
    await sweep(-.89, true);
    assert.deepEqual(await state(), initial);
    const cards=[.89,-.89,0], expected=[2,0,1];
    for (const [i,x] of [-.89,0,.89].entries()) {
      await sweep(x);
      const exposed=await state();
      assert.equal(exposed.dust[i],1);
      const id='Fossil'+i;
      await drop(id,[cards[(i+1)%3],.46]);
      assert.deepEqual(await state(),exposed);
      await drop(id,[cards[i],.46],true);
      assert.deepEqual(await state(),exposed);
      await drop(id,[cards[i],.46]);
      assert.equal((await state()).matches[i],expected[i]);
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
    await page.waitForFunction(()=>Boolean(window.strata));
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
    await tests[quest]({ page, cdp, grab, move, end, drop, touch, state, initial, reset });
    const complete = await state();
    assert.equal(complete.ready, true);
    await page.reload();
    await reset.waitFor();
    await page.waitForFunction(()=>Boolean(window.strata));
    sameState(await state(),complete,'Restored after reload');
    await reset.tap();
    sameState(await state(),initial,'Apparatus reset');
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
