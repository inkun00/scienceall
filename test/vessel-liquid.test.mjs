import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { vesselLiquid } from '../app/labs/vessel-liquid.js';
import { liquidShape, tiltedSurface } from '../app/physics/mix-pouring.js';

test('the tilted 3D liquid mesh retains the measured volume and a horizontal surface', () => {
  for (const kind of ['water', 'bowl']) {
    const group = new THREE.Group(), shape = liquidShape(kind);
    const fill = vesselLiquid(THREE, group, kind, '#557788');
    const mesh = group.children[0];
    function readVolume(volume, angle) {
      fill(volume, angle);
      const geometry = mesh.geometry, position = geometry.attributes.position;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const sin = Math.sin(angle), cos = Math.cos(angle), height = tiltedSurface(kind, angle, volume);
      let total = 0, onSurface = 0;
      for (let i = 0; i < geometry.drawRange.count; i += 3) {
        a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2);
        for (const point of [a, b, c]) {
          const y = sin * point.x + cos * point.y;
          assert.ok(y <= height + 1e-4);
          if (Math.abs(y - height) < 1e-4) onSurface++;
        }
        total += a.dot(b.cross(c)) / 6;
      }
      assert.ok(onSurface >= 3);
      return total;
    }
    const full = readVolume(shape.capacity, 0);
    for (const angle of [0, .5, 1.05, 1.57, 1.85]) {
      const requested = shape.capacity * .37;
      const measured = readVolume(requested, angle) * shape.capacity / full;
      assert.ok(Math.abs(measured - requested) <= 1, kind + ' at ' + angle + ' rad: ' + measured + ' mL');
    }
    fill(0, 1);
    assert.equal(mesh.visible, false);
  }
});
