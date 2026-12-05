import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, OrthographicCamera, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { anchoredApparatusView, createBoardZoom, getApparatusZoom, homeApparatusView, registerApparatusZoom, attachProjectionZoom } from '../app/labs/apparatusZoom.js';
import { createLabCameraRig } from '../app/labs/labCamera3d.js';
import { frameApparatus } from '../app/labs/frameApparatus.js';

const canvasSize = () => ({ clientWidth: 375, clientHeight: 600 });
const envelope = () => new Box3(new Vector3(-2, -1, -.5), new Vector3(2, 1, .5));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b);
const screen = (point, camera) => {
  const p = point.clone().project(camera);
  return { x: (1 + p.x) / 2, y: (1 - p.y) / 2 };
};

test('wheel stays anchored, and pinch follows the moving midpoint', () => {
  const a = { x: .21, y: .68 };
  const b = { x: .31, y: .62 };
  const enlarged = anchoredApparatusView(homeApparatusView, 1.37, a);
  near(a.x * enlarged.scale + enlarged.x, a.x);
  near(a.y * enlarged.scale + enlarged.y, a.y);
  const smaller = anchoredApparatusView(enlarged, .81, a, b);
  near(a.x * smaller.scale + smaller.x, b.x);
  near(a.y * smaller.scale + smaller.y, b.y);
  near(anchoredApparatusView(homeApparatusView, 100, a).scale, 2.5);
  near(anchoredApparatusView(homeApparatusView, .001, a).scale, .64);
});

test('shared 3D zoom keeps the selected point fixed while retaining orbit, pan and resize', () => {
  const canvas = canvasSize();
  const rig = createLabCameraRig(canvas, envelope());
  const zoom = getApparatusZoom(canvas);
  rig.orbitBy(31, -24);
  rig.panBy(35, -42);
  const pose = rig.camera.position.clone();
  const point = new Vector3(.4, .15, .17);
  const initial = screen(point, rig.camera);
  zoom.zoomFrom(zoom.getView(), 1.7, initial);
  near(screen(point, rig.camera).x, initial.x);
  near(screen(point, rig.camera).y, initial.y);
  assert.deepEqual(rig.camera.position, pose);
  [canvas.clientWidth, canvas.clientHeight] = [844, 390];
  rig.resize();
  near(zoom.getView().scale, 1.7);
  rig.reset();
  assert.equal(zoom.getView(), homeApparatusView);
  rig.dispose();
  assert.equal(getApparatusZoom(canvas), undefined);
});

test('orthographic and perspective picking stay aligned with the shifted projection at any depth', () => {
  const model = envelope(), canvas = canvasSize(), direction = new Vector3(.2, .34, 1);
  const point = new Vector3(.62, .4, .08);
  const another = new Vector3(-.5, -.3, .27);
  for (const camera of [new OrthographicCamera(-1, 1, 1, -1, .05, 80), new PerspectiveCamera(35, 1, .05, 80)]) {
    frameApparatus(camera, model, direction, 375 / 600);
    const pose = camera.position.clone(), initial = screen(point, camera), oldOther = screen(another, camera);
    let renders = 0;
    const detach = attachProjectionZoom(canvas, camera, () => renders++);
    const zoom = getApparatusZoom(canvas), ending = { x: .52, y: .69 };
    zoom.zoomFrom(zoom.getView(), 1.6, initial, ending);
    near(renders, 1);
    near(camera.position.distanceTo(pose), 0);
    near(screen(point, camera).x, ending.x);
    near(screen(point, camera).y, ending.y);
    near(screen(another, camera).x - ending.x, 1.6 * (oldOther.x - initial.x));
    near(screen(another, camera).y - ending.y, 1.6 * (oldOther.y - initial.y));
    for (const aspect of [375 / 600, 844 / 390]) {
      frameApparatus(camera, model, direction, aspect);
      const p = point.clone().project(camera);
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(p.x, p.y), camera);
      near(ray.ray.distanceToPoint(point), 0);
    }
    zoom.reset();
    assert.equal(zoom.getView(), homeApparatusView);
    assert.equal(renders, 2);
    detach();
    assert.equal(getApparatusZoom(canvas), undefined);
  }
});

test('2D zoom transforms target geometry but returns a fixed gesture viewport', () => {
  const vars = new Map(), attrs = new Set();
  const box = { left: 50, top: 30, width: 300, height: 160 };
  const stage = {
    style: { setProperty: (k, v) => vars.set(k, v), removeProperty: k => vars.delete(k) },
    setAttribute: k => attrs.add(k), removeAttribute: k => attrs.delete(k),
    getBoundingClientRect() {
      const scale = vars.get('--board-view-scale') ?? 1;
      const percent = (name) => (parseFloat(vars.get('--board-view-' + name)) || 0) / 100;
      return { left: box.left + box.width * percent('x'), top: box.top + box.height * percent('y'),
        width: box.width * scale, height: box.height * scale };
    },
  };
  const zoom = createBoardZoom(stage);
  zoom.zoomFrom(zoom.getView(), 1.8, { x: .3, y: .65 });
  assert.ok(attrs.has('data-board-view'));
  for (const key of Object.keys(box)) near(zoom.viewport()[key], box[key]);
  zoom.reset();
  assert.equal(vars.size, 0);
  assert.equal(attrs.size, 0);
});

test('cleanup from a replaced canvas binding does not remove the active camera', () => {
  const canvas = canvasSize(), first = {}, second = {};
  const a = registerApparatusZoom(canvas, first);
  const b = registerApparatusZoom(canvas, second);
  a();
  assert.equal(getApparatusZoom(canvas), second);
  b();
  assert.equal(getApparatusZoom(canvas), undefined);
});
