import test from 'node:test';
import assert from 'node:assert/strict';
import { bindApparatusGestures } from '../app/labs/apparatusGestures.js';
import { anchoredApparatusView, homeApparatusView } from '../app/labs/apparatusZoom.js';

function fixture() {
  const captures = new Map();
  const make = () => {
    const handlers = new Map();
    const node = {
      addEventListener: (type, fn) => handlers.set(type, fn),
      dispatchEvent: (event) => handlers.get(event.type)?.(event),
      setPointerCapture: id => captures.set(id, node),
      hasPointerCapture: id => captures.get(id) === node,
      releasePointerCapture: id => captures.delete(id),
    };
    return node;
  };
  const win = make();
  win.PointerEvent = class { constructor(type, props) { Object.assign(this, props, { type }); } };
  win.performance = { now: () => 100 };
  const panel = make(), stage = make(), tool = make(), margin = make();
  stage.parentElement = panel;
  tool.parentElement = stage;
  stage.contains = node => node === stage || node === tool;
  panel.ownerDocument = { defaultView: win };
  const box = { left: 50, top: 20, width: 300, height: 350 };
  let view = homeApparatusView;
  let cancellations = 0;
  const zoom = {
    getView: () => view,
    zoomFrom: (start, multiplier, anchor, nextAnchor) => { view = anchoredApparatusView(start, multiplier, anchor, nextAnchor); },
  };
  tool.addEventListener('pointercancel', event => {
    win.dispatchEvent(event); // Simulate capture propagation of the synthetic event.
    tool.releasePointerCapture(event.pointerId);
    cancellations++;
  });
  const binding = bindApparatusGestures(panel, () => stage, () => ({ controller: zoom, viewport: () => box }));
  function fire(node, type, props) {
    const event = { type, target: stage, cancelable: true, flags: [],
      preventDefault() { this.flags.push('default'); },
      stopPropagation() { this.flags.push('propagation'); }, ...props };
    node.dispatchEvent(event);
    return event.flags;
  }
  const down = (id, x, y, target = stage, isPrimary = id === 1) => fire(panel, 'pointerdown',
    { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, target, isPrimary });
  const move = (id, x, y) => fire(win, 'pointermove', { pointerId: id, clientX: x, clientY: y });
  const up = id => fire(win, 'pointerup', { pointerId: id });
  const wheel = props => fire(panel, 'wheel', { clientX: 110, clientY: 265, deltaY: -100, ...props });
  return { panel, win, stage, tool, margin, zoom, down, move, up, wheel, binding, fire,
    cancellationCount: () => cancellations };
}

test('pinch cancels the held tool and consumes both releases without trapping the next touch', () => {
  const f = fixture();
  assert.deepEqual(f.down(1, 110, 210, f.tool), []);
  f.tool.setPointerCapture(1);
  assert.deepEqual(f.down(2, 170, 210), ['default', 'propagation']);
  assert.equal(f.cancellationCount(), 1);
  f.move(1, 80, 210);
  f.move(2, 200, 210);
  assert.equal(f.zoom.getView().scale, 2);
  assert.deepEqual(f.up(1), ['default', 'propagation']);
  assert.deepEqual(f.up(2), ['default', 'propagation']);
  assert.deepEqual(f.fire(f.panel, 'click', { pointerId: 1 }), ['default', 'propagation']);
  assert.deepEqual(f.down(3, 120, 210, f.tool, true), []);
  assert.deepEqual(f.up(3), []);
  f.binding.dispose();
});

test('a view reset cancels an active single-finger tool and does not commit its release', () => {
  const f = fixture();
  f.down(1, 135, 240, f.tool);
  f.tool.setPointerCapture(1);
  f.binding.cancel();
  assert.equal(f.cancellationCount(), 1);
  assert.deepEqual(f.up(1), ['default', 'propagation']);
  f.binding.dispose();
});

test('wheel only zooms inside the viewport, and not during tool rotation or browser zoom', () => {
  const f = fixture();
  assert.deepEqual(f.wheel({ target: f.margin }), []);
  assert.deepEqual(f.wheel({ clientX: 430 }), []);
  assert.deepEqual(f.wheel({ buttons: 1, shiftKey: true }), []);
  assert.deepEqual(f.wheel({ ctrlKey: true }), []);
  assert.deepEqual(f.wheel(), ['default', 'propagation']);
  const { scale, x, y } = f.zoom.getView();
  assert.ok(scale > 1);
  assert.ok(Math.abs(.2 * scale + x - .2) < 1e-8);
  assert.ok(Math.abs(.7 * scale + y - .7) < 1e-8);
  f.binding.dispose();
});
