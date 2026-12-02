import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { frameApparatus } from '../app/labs/frameApparatus.js';

test('the apparatus stays within the camera on rotation and fullscreen or portrait resize', () => {
  const bounds = new Box3(new Vector3(-2.7, -1.45, -1.1), new Vector3(2.4, 2.35, 1.4));
  for (const camera of [new PerspectiveCamera(35, 1, .05, 120), new OrthographicCamera(-1, 1, 1, -1, .05, 120)]) {
    for (const aspect of [375 / 650, 640 / 248, 1892 / 700, 1]) {
      for (const azimuth of [0, .35, 1.4, 3.8, 5.5]) {
        const direction = new Vector3(Math.sin(azimuth), .45, Math.cos(azimuth));
        frameApparatus(camera, bounds, direction, aspect);
        for (const x of [bounds.min.x, bounds.max.x]) {
          for (const y of [bounds.min.y, bounds.max.y]) {
            for (const z of [bounds.min.z, bounds.max.z]) {
              const v = new Vector3(x, y, z).project(camera);
              assert.ok(Math.abs(v.x) < .94 && Math.abs(v.y) < .94 && Math.abs(v.z) < 1);
            }
          }
        }
      }
    }
  }
});
