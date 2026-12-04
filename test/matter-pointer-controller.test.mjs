import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bindPointerController } from '../app/labs/matterUnit3dRuntime.js';

test('shared 3D pointer capture distinguishes release, cancellation and capture loss', () => {
  class Canvas extends EventTarget {
    style = {};
    captured = null;
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return this.captured === id; }
    releasePointerCapture(id) {
      this.captured = null;
      this.pointer('lostpointercapture', id);
    }
    pointer(type, pointerId, clientX = 50, clientY = 50) {
      this.dispatchEvent(Object.assign(new Event(type, { cancelable: true }),
        { pointerId, button: 0, clientX, clientY }));
    }
  }
  const canvas = new Canvas();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 10);
  camera.position.z = 4;
  camera.updateMatrixWorld();
  const target = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  target.userData.part = 'Probe';
  target.updateMatrixWorld();
  const grabs = [], endings = [], handModes = [];
  const unbind = bindPointerController(canvas, { camera, orbitBy() {}, panBy() {} }, [target], {
    onItemDown: ({ part }) => { grabs.push(part); },
    onItemUp: cancelled => endings.push(cancelled),
    onHandMode: mode => handModes.push(mode),
  });
  try {
    canvas.pointer('pointerdown', 1);
    canvas.pointer('pointercancel', 2);
    assert.deepEqual(endings, []);
    canvas.pointer('pointercancel', 1);
    assert.deepEqual(endings, [true]); // synthetic lost event from release is ignored
    assert.equal(handModes.at(-1), 'idle');
    canvas.pointer('pointerdown', 2);
    canvas.captured = null;
    canvas.pointer('lostpointercapture', 2);
    assert.deepEqual(endings, [true, true]);
    canvas.pointer('pointerdown', 3);
    canvas.pointer('pointerup', 3);
    assert.deepEqual(endings, [true, true, false]);
    assert.deepEqual(grabs, ['Probe', 'Probe', 'Probe']);
  } finally {
    unbind();
    target.geometry.dispose();
    target.material.dispose();
  }
});
