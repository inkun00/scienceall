import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => server.close());
const { firstGrade4MoreLabs } = await server.ssrLoadModule('/app/labs/Grade4FirstMore.jsx');
const { secondGrade4MoreLabs } = await server.ssrLoadModule('/app/labs/Grade4SecondMore.jsx');
const { advanceBench, conditions: currentSettings } = await server.ssrLoadModule('/app/labs/Grade4DirectBench.jsx');
const routes = Object.entries({ ...firstGrade4MoreLabs, ...secondGrade4MoreLabs });
const day = 86400, year = day * 365.25;

function trial(lab, run) {
  const { spec, Component } = lab;
  const value = { direct: true, points: {}, settings: {}, time: 0 };
  for (const p of spec.parts) value.points[p.id] = { x: p.x, y: p.y };
  for (const p of spec.controls ?? []) value.settings[p.key] = p.initial;
  const conditions = () => currentSettings(spec,value);
  const recordable = new Set();
  function step(dt = 0, held) {
    Object.assign(value,advanceBench(spec,value,dt,dt,held));
    const c = conditions();
    spec.evidence(value.sample, c, value.time, value).forEach((ok, i) => {
      if (ok) recordable.add(i);
    });
    return value.sample;
  }
  function move(id, x, y) {
    const tool = spec.parts.find(item => item.id === id);
    const [lo, hi, min, max] = tool.bounds;
    assert.ok(lo <= x && x <= hi && min <= y && y <= max);
    for (const event of ['onGrab', 'onMove', 'onDrop']) {
      const prev = conditions();
      if (event === 'onMove') value.points = { ...value.points, [id]: { x, y } };
      value.sample = spec[event]?.(value.sample, conditions(), id, prev) ?? value.sample;
      step();
    }
  }
  function render() {
    const html = renderToStaticMarkup(createElement(Component, { value, change() {} }));
    assert.equal((html.match(/data-grip=/g) ?? []).length, spec.parts.length);
    assert.doesNotMatch(html, /NaN|Infinity/);
  }
  render();
  step();
  run(move, step, value);
  render();
  assert.deepEqual(spec.stations.filter((_, i) => !recordable.has(i)), []);
}

function samples(move, step, v) {
  step(4 * day);
  if (v.points.pad) for (let i = 0; i < 10; i++) move('pad', 300 + i % 2 * 55, 80);
  [72,200,328].forEach(x => move('meter', x, 80));
}

const trials = {
  'magnetic-latch'(move,step) {
    move('magnet',108,95);
    step(2);
    move('spring',350,80);
    step(1);
  },
  'water-forms'(move,step,v) {
    move('jar',303,98);
    assert.equal(step(200,new Set(['jar'])).ice,100);
    step(.02);
    assert.ok(v.points.jar.y>98 && v.points.jar.y<103);
    assert.equal(v.sample.energy,-31.5);
    step(.03);
    assert.equal(v.points.jar.y,103);
    assert.ok(v.sample.energy>-31.5);
    step(40);
    step(270);
  },
  'vapor-route'(move,step) {
    move('jar',310,103);
    assert.ok(step(40).bubbling);
    move('jar',180,103);
    assert.ok(step(10).temperature<100);
  },
  'condensation-trail'(move,step) {
    move('pack',250,56);
    assert.equal(step().plate,24);
    step(50);
  },
  'collector-design'(move,step) {
    step(10);
    move('lid',132,32);
    const miss=step(8);
    assert.ok(miss.spill>0 && miss.cup===0);
    move('cup',252,164);
    const s=step(8);
    assert.ok(Math.abs(s.pool+s.mist+s.film+s.cup+s.spill+s.drop-20)<1e-8);
  },
  'volcano-model'(move,step,v) {
    for(let i=0;i<3;i++){ move('pump',53,88); move('pump',53,28); }
    const x=step(4).ash.x;
    v.settings.wind=0;
    assert.equal(step(1).ash.x,x);
  },
  'rock-samples'(move,step) {
    step(6000*year);
    for(const x of [109,287]){ move('lamp',x,54); move('lens',x,108); }
  },
  'ground-alert'(move,step) { move('person',319,110); move('thermo',83,162); step(8); },
  'fungi-cabinet'(move,step,v) {
    for(const [y,focus] of [[44,40],[128,61]]){ move('lens',72,y); v.settings.focus=focus; step(); }
  },
  'bacteria-cards':samples, 'microbe-impacts':samples, 'science-exhibit':samples,
  'moon-surface'(move,step) {
    move('scope',110,140);
    move('holder',250,62);
    const before=step(.5);
    assert.equal(before.depthTravel,.81*.5**2);
    assert.equal(before.diameter,0);
    step(2);
    move('scope',250,140);
  },
  'planet-map'(move,step) { for(let i=0;i<8;i++)move(String(i),36+47*i,105); step(year); },
  'polaris-route'(move) { move('screen',88,78); move('lens',49,78); move('lens',132,78); move('lens',294,97); },
  'pond-components'(move,step) {
    step(day);
    for (const p of [[323,30],[124,137],[288,128],[68,119],[178,80],[231,131]]) move('sensor',...p);
  },
  'pond-roles'(move,step) { step(day); for(const p of [[68,119],[231,131],[320,149]]) move('sensor',...p); },
  'pond-protection'(move,step) { move('bank',71,114); move('bin',199,112); move('path',325,114); step(4*day); },
  'climate-records'(move) { move('cursor',197,140); move('cursor',362,140); },
  'human-activities'(move,step) { move('plant',160,70); step(4*year); move('plant',160,149); move('forest',312,70); },
  'climate-impacts'(move,step,v) {
    v.settings.warming=3;
    move('cloud',300,36);
    step(60*day);
    for(const p of [[345,76],[100,115],[249,112]]) move('probe',...p);
  },
  'climate-plan'(move,step,v) {
    v.cards={'0-0':1,'0-1':1,'0-2':1,'1-0':2,'1-1':2,'1-2':2};
    move('roof',263,70); move('device',142,100); move('light',61,108); step(3);
  }
};

assert.equal(routes.length,Object.keys(trials).length);
for(const [key,lab] of routes) test(key+' renders and every observation is reachable',()=>trial(lab,trials[key.split('/')[1]]));
